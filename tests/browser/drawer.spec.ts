import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Profile = "basic" | "nested" | "resize" | "model";
type Entry = { name: string; data: unknown };
type Environment = {
  css: Record<string, string>;
  bodyCSS: Record<string, string>;
  x: number;
  y: number;
  lang: string;
};
type AuditWindow = Window & {
  drawerAudit: { errors: string[]; csp: string[] };
  drawerNodes: Record<string, Element | null>;
  drawerOracle: { events: Entry[]; mount(profile: Profile, env: Environment): void };
};
const ids: Record<Profile, string[]> = {
  basic: ["drawer-basic"],
  nested: ["drawer-parent", "drawer-child"],
  resize: [
    "drawer-resize-left",
    "drawer-resize-right",
    "drawer-resize-top",
    "drawer-resize-bottom",
  ],
  model: ["drawer-kept", "drawer-destroyed", "drawer-loading"],
};
const nativeErrors = new WeakMap<Page, string[]>();
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/drawer", "1.4.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{ConfigProvider,Drawer,Input,Tooltip,Dropdown}from'antd';import zhCN from'antd/locale/zh_CN';
const h=React.createElement,events=[],style={font:'inherit',padding:'6px 12px',border:'1px solid rgb(217, 217, 217)',background:'rgb(255, 255, 255)'};
const log=(name,data)=>events.push({name,data:structuredClone(data)}),dom=e=>({type:e.type,targetID:e.target?.id||'',currentTargetID:e.currentTarget?.id||'',key:e.key??null,code:e.code??null,button:e.button??null,buttons:e.buttons??null,altKey:e.altKey??null,ctrlKey:e.ctrlKey??null,metaKey:e.metaKey??null,shiftKey:e.shiftKey??null,defaultPrevented:e.defaultPrevented});
const button=(id,text,onClick)=>h('button',{id,type:'button',style,onClick},text),input=(id,initial)=>h(Input,{id,defaultValue:initial,style:{width:'140px'}});
function View({profile}){const[opens,setOpens]=React.useState({}),[updated,setUpdated]=React.useState(false),[loaded,setLoaded]=React.useState(false);const set=(id,value)=>setOpens(old=>({...old,[id]:value}));
const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'drawer-audit'}},drawer:{className:'drawer-provider',style:{letterSpacing:'0.2px'},classNames:Object.fromEntries(['root','mask','header','title','extra','section','body','footer','wrapper','dragger','close','content'].map(p=>[p,'drawer-provider-'+p])),styles:{body:{padding:'18px'}}}};
const props=id=>({id:id+'-panel',rootClassName:id+'-owner','data-audit-drawer':id,title:id,defaultSize:320,open:opens[id]??false,onClose:e=>{log(id+'/close',dom(e));set(id,false);},afterOpenChange:v=>log(id+'/after',v)});let body;
if(profile==='basic'){const id='drawer-basic',p=props(id);p.closable={placement:'end'};p.closeIcon=h('span',{id:'drawer-basic-close-icon'},'×');p.mask={enabled:true,blur:true,closable:true};p.extra='Extra';p.footer=button('drawer-basic-footer','Footer');p.classNames=Object.fromEntries(['root','mask','header','title','extra','section','body','footer','wrapper','close'].map(part=>[part,'drawer-local-'+part]));p.styles={header:{padding:'14px 18px'},title:{fontWeight:500},extra:{color:'rgb(80, 60, 100)'},body:{padding:'22px'},footer:{padding:'12px 18px'},close:{color:'rgb(150, 50, 60)'}};body=[button(id+'-trigger','Open',()=>set(id,true)),button(id+'-outside','Outside'),h(Drawer,p,input('drawer-basic-draft','basic draft'),button('drawer-basic-last','Last'))];}
else if(profile==='nested'){const p=props('drawer-parent'),q=props('drawer-child');p.defaultSize=420;p.push={distance:96};q.defaultSize=300;body=[button('drawer-parent-trigger','Open parent',()=>set('drawer-parent',true)),h(Drawer,p,button('drawer-child-trigger','Open child',()=>set('drawer-child',true)),h(Drawer,q,h(Tooltip,{id:'drawer-tip-content',title:'Drawer tooltip',trigger:['click']},h('button',{id:'drawer-tip-trigger',type:'button'},'Tooltip')),h(Dropdown,{trigger:['click'],popupRender:()=>h('div',{id:'drawer-dropdown-content',style:{padding:'12px'}},'Drawer action')},h('button',{id:'drawer-dropdown-trigger',type:'button'},'Dropdown'))))];}
else if(profile==='resize'){const drawers=['left','right','top','bottom'].map(placement=>{const id='drawer-resize-'+placement,p=props(id);Object.assign(p,{placement,defaultSize:160,maxSize:260,mask:false,getContainer:()=>document.getElementById('drawer-resize-container'),rootStyle:{position:'absolute'},classNames:{dragger:'drawer-local-dragger'},styles:{dragger:{backgroundColor:'rgb(120, 150, 190)'}},resizable:{onResizeStart:v=>log(id+'/start',v),onResize:v=>log(id+'/resize',v),onResizeEnd:v=>log(id+'/end',v)}});return h(Drawer,{...p,key:id},'Resizable '+placement);});body=[...['left','right','top','bottom'].map(placement=>button('drawer-resize-'+placement+'-trigger',placement,()=>set('drawer-resize-'+placement,true))),h('div',{id:'drawer-resize-container',style:{width:'640px',height:'360px',position:'relative',overflow:'hidden',border:'1px solid rgb(217, 217, 217)'}},...drawers)];}
else{const p=props('drawer-kept'),q=props('drawer-destroyed'),r=props('drawer-loading');p.forceRender=true;p.title=updated?'Updated kept drawer':'drawer-kept';p.footer=button('drawer-refresh','Refresh',()=>setUpdated(true));q.destroyOnHidden=true;r.forceRender=true;r.loading=!loaded;r.footer=button('drawer-loaded','Loaded',()=>setLoaded(true));body=[...['kept','destroyed','loading'].map(name=>button('drawer-'+name+'-trigger',name[0].toUpperCase()+name.slice(1),()=>set('drawer-'+name,true))),h(Drawer,p,input('drawer-kept-draft','kept draft')),h(Drawer,q,input('drawer-destroyed-draft','destroyed draft')),h(Drawer,r,loaded?input('drawer-loaded-draft','loaded draft'):input('drawer-loading-hidden','must not render'))];}
return h(ConfigProvider,provider,...body);}
window.drawerOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);Object.assign(host.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:'640px'});flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}
type HTTPEntry = {
  name: string;
  callback: boolean;
  envelope: Record<string, unknown>;
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    ledger: HTTPEntry[] = [];
  const relevant = (url: string) => {
    const p = new URL(url).pathname;
    return p.startsWith(`/events/drawer/${profile}/`) || p.startsWith("/actions/drawer/");
  };
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  page.on("request", (r) => {
    if (r.method() !== "POST" || !relevant(r.url())) return;
    const p = new URL(r.url()).pathname;
    ledger.push({
      name: p.split(`/events/drawer/${profile}/`)[1] ?? p,
      callback: p.startsWith("/events/"),
      envelope: r.postDataJSON(),
      finished: false,
    });
  });
  const entry = (r: { postDataJSON(): unknown }) => {
    const raw = r.postDataJSON() as { request: string },
      e = ledger.find((e) => e.envelope.request === raw.request);
    if (!e) throw Error("missing Drawer HTTP request");
    return e;
  };
  page.on("response", async (r) => {
    if (r.request().method() !== "POST" || !relevant(r.url())) return;
    const e = entry(r.request());
    e.status = r.status();
    try {
      e.body = (await r.body()).toString();
    } catch (error) {
      e.failure = String(error);
    }
  });
  page.on("requestfinished", (r) => {
    if (r.method() === "POST" && relevant(r.url())) entry(r).finished = true;
  });
  page.on("requestfailed", (r) => {
    if (r.method() === "POST" && relevant(r.url()))
      entry(r).failure = r.failure()?.errorText ?? "missing request failure";
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).drawerAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(`/components/drawer?audit=drawer&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, ledger };
}
const portal = (page: Page, id: string) => page.locator(`.ant-drawer.${id}-owner`);
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#drawer-audit-host").evaluate((node): Environment => {
    const s = getComputedStyle(node),
      r = node.getBoundingClientRect(),
      names = [
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "letter-spacing",
        "color",
        "direction",
        "box-sizing",
        ...[...s].filter((n) => n.startsWith("--")),
      ];
    const body = getComputedStyle(document.body);
    const inherited = [
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "font-stretch",
      "font-variant",
      "font-feature-settings",
      "font-kerning",
      "font-variation-settings",
      "line-height",
      "letter-spacing",
      "word-spacing",
      "color",
      "direction",
      "text-align",
      "text-indent",
      "text-transform",
      "white-space",
      "writing-mode",
      "text-rendering",
      "tab-size",
      "quotes",
      "cursor",
      "visibility",
      ...[...body].filter((n) => n.startsWith("--")),
    ];
    return {
      css: Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n)])),
      bodyCSS: Object.fromEntries(inherited.map((n) => [n, body.getPropertyValue(n)])),
      x: r.x,
      y: r.y,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage(),
    errors: string[] = [];
  nativeErrors.set(oracle, errors);
  oracle.on("pageerror", (e) => errors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, errors));
  await oracle.setContent(
    '<!doctype html><html><head></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).drawerOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function stable(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.getAnimations().filter((a) => {
            const t = a.effect?.getComputedTiming();
            return t && Number.isFinite(t.endTime) && (a.pending || a.playState === "running");
          }).length,
      ),
    )
    .toBe(0);
  await expect(
    page.locator(
      ".ant-drawer-content-wrapper[class*='ant-drawer-panel-motion-'],.ant-drawer-mask[class*='ant-drawer-mask-motion-'],.ant-tooltip:visible[class*='-appear'],.ant-tooltip:visible[class*='-enter'],.ant-tooltip:visible[class*='-leave'],.ant-dropdown:visible[class*='-appear'],.ant-dropdown:visible[class*='-enter'],.ant-dropdown:visible[class*='-leave']",
    ),
  ).toHaveCount(0);
}
async function alignLoops(page: Page) {
  await page.evaluate(async () => {
    const loops = document
      .getAnimations()
      .filter(
        (a) => a instanceof CSSAnimation && a.effect?.getComputedTiming().iterations === Infinity,
      );
    for (const a of loops) {
      a.pause();
      a.currentTime = 480.25;
    }
    await Promise.all(loops.map((a) => a.ready));
  });
}
const inputExtras = [
  "--antgo-input-active-border",
  "--antgo-input-affix",
  "--antgo-input-border",
  "--antgo-input-filled-bg",
  "--antgo-input-filled-hover",
  "--antgo-input-filled-text",
  "--antgo-input-hover-border",
  "--antgo-input-shadow",
  "--antgo-input-status-text",
];
async function inspect(page: Page, profile: Profile) {
  return page.evaluate(
    ({ owners, inputExtras }) => {
      const partNames = [
          "root",
          "mask",
          "header",
          "title",
          "extra",
          "section",
          "body",
          "footer",
          "wrapper",
          "dragger",
          "close",
          "content",
        ],
        source = (id: string) => {
          const n = document.getElementById(id);
          return (
            n instanceof HTMLSpanElement &&
            n.hidden &&
            n.dataset.antgoComponent === "drawer" &&
            n.dataset.antgoDrawerSource === id &&
            n.children.length === 1 &&
            n.firstElementChild instanceof HTMLTemplateElement &&
            n.firstElementChild.dataset.antgoDrawerTemplate === id
          );
        },
        rootOwner = (n: Element) => owners.find((id) => n.classList.contains(`${id}-owner`)),
        inputIDs = [
          "drawer-basic-draft",
          "drawer-kept-draft",
          "drawer-destroyed-draft",
          "drawer-loaded-draft",
        ];
      const drawerRoots = [...document.querySelectorAll<HTMLElement>(".ant-drawer")].filter((n) =>
        rootOwner(n),
      );
      const titles = new Map<string, string>();
      for (const n of drawerRoots) {
        const id = rootOwner(n) as string,
          title = n.querySelector(".ant-drawer-title");
        if (title?.id) titles.set(title.id, `${id}-title`);
      }
      const canonicalID = (id: string) => titles.get(id) ?? id;
      const sourceTemplate = (n: Element) =>
        n instanceof HTMLTemplateElement &&
        ((n.id === "drawer-tip" &&
          n.dataset.antgoComponent === "tooltip" &&
          n.dataset.antgoTooltipSource === n.id) ||
          (n.id === "drawer-dropdown" &&
            n.dataset.antgoComponent === "dropdown" &&
            n.dataset.antgoDropdownSource === n.id));
      const tooltipPresentation = (boundary: Element, id: string) => {
        const source = document.getElementById(id);
        if (
          !(source instanceof HTMLTemplateElement) ||
          source.id !== id ||
          source.dataset.antgoComponent !== "tooltip" ||
          source.dataset.antgoTooltipSource !== id ||
          !(boundary instanceof HTMLElement)
        )
          return undefined;
        const key = source.dataset.antgoTooltipStyleKey,
          prefix = source.dataset.antgoPrefix;
        if (
          !key ||
          !prefix ||
          boundary.dataset.antgoTooltipPopup !== id ||
          boundary.dataset.antgoTooltipStyleKey !== key
        )
          return undefined;
        const owner = `${id}:presentation:${key}`;
        if (boundary.dataset.antgoSemanticOwner !== owner) return undefined;
        return { owner, prefix };
      };
      const input = (n: Element) =>
        n instanceof HTMLInputElement &&
        inputIDs.includes(n.id) &&
        n.type === "text" &&
        n.classList.contains("ant-input") &&
        n.parentElement?.classList.contains("ant-drawer-body");
      const shape = (
        node: Node,
        boundary: Element,
        id: string,
        kind: "drawer" | "tooltip" | "dropdown",
      ): unknown => {
        if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
        if ((owners.includes(node.id) && source(node.id)) || sourceTemplate(node)) return null;
        const html = node instanceof HTMLElement ? node : null,
          owner = kind === "drawer" && source(id),
          skeleton = node.closest<HTMLElement>(`.ant-skeleton.ant-drawer-body-skeleton`),
          skeletonOwned =
            !!skeleton &&
            skeleton.id === `${id}-skeleton` &&
            skeleton.dataset.antgoComponent === "skeleton" &&
            skeleton.parentElement?.classList.contains("ant-drawer-body"),
          semanticOwner = html?.dataset.antgoSemanticPartOwner,
          drawerPart =
            owner &&
            (node === boundary ||
              [
                html?.dataset.antgoDrawerWrapper,
                html?.dataset.antgoDrawerSection,
                html?.dataset.antgoDrawerMask,
                html?.dataset.antgoDrawerClose,
                html?.dataset.antgoDrawerDragger,
              ].includes(id) ||
              (semanticOwner === id && partNames.includes(html?.dataset.antgoSemanticPart ?? ""))),
          knownInput = input(node),
          business =
            html?.dataset.antgoComponent === "element" &&
            [
              "drawer-basic-footer",
              "drawer-basic-last",
              "drawer-basic-close-icon",
              "drawer-child-trigger",
              "drawer-refresh",
              "drawer-loaded",
              "drawer-dropdown-content",
            ].includes(node.id),
          trigger =
            (node.id === "drawer-tip-trigger" &&
              html?.dataset.antgoTooltipTrigger === "drawer-tip") ||
            (node.id === "drawer-dropdown-trigger" &&
              html?.dataset.antgoDropdownTrigger === "drawer-dropdown"),
          presentation = kind === "tooltip" ? tooltipPresentation(boundary, id) : undefined,
          tooltipPart =
            presentation !== undefined &&
            ((node === boundary && html?.dataset.antgoSemanticOwner === presentation.owner) ||
              (node.parentElement === boundary &&
                semanticOwner === presentation.owner &&
                ((html?.dataset.antgoSemanticPart === "container" &&
                  node.classList.contains(`${presentation.prefix}-container`) &&
                  node.id === `${id}-content` &&
                  node.getAttribute("role") === "tooltip") ||
                  (html?.dataset.antgoSemanticPart === "arrow" &&
                    node.classList.contains(`${presentation.prefix}-arrow`))))),
          floating =
            tooltipPart ||
            (kind === "dropdown" &&
              ((node === boundary && html?.dataset.antgoDropdownPopup === id) ||
                semanticOwner === id)),
          owned =
            drawerPart ||
            (knownInput && html?.dataset.antgoComponent === "input") ||
            business ||
            trigger ||
            floating ||
            (skeletonOwned && (node === skeleton || semanticOwner === skeleton.id));
        const close = node.parentElement,
          svg = node.firstElementChild,
          icon =
            owner &&
            node instanceof HTMLSpanElement &&
            node.dataset.antgoIcon === "close" &&
            close?.classList.contains("ant-drawer-close") &&
            close.dataset.antgoDrawerClose === id &&
            node.children.length === 1 &&
            svg instanceof SVGSVGElement &&
            svg.dataset.icon === "close" &&
            node.getAttribute("aria-label") === "close";
        const classes = [...node.classList].sort();
        if (knownInput) {
          const at = classes.indexOf("ant-input-css-var");
          if (at >= 0) classes.splice(at, 1);
        }
        const attrs = [...node.attributes]
          .filter((a) => {
            if (a.name === "class" || a.name === "style") return false;
            if (a.name === "data-antgo-icon" && icon) return false;
            if (a.name.startsWith("data-antgo-")) {
              if (!owned) throw Error(`unowned Drawer SDK attribute ${a.name}`);
              return false;
            }
            if (
              a.name === "id" &&
              ((kind !== "drawer" && node === boundary && a.value === `${id}-popup`) ||
                (skeletonOwned && node === skeleton && a.value === `${id}-skeleton`))
            )
              return false;
            return true;
          })
          .map((a) => ({
            name: a.name,
            namespace: a.namespaceURI,
            localName: a.localName,
            value: a.name === "id" || a.name === "aria-labelledby" ? canonicalID(a.value) : a.value,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        const css = (pseudo?: string) => {
          const s = getComputedStyle(node, pseudo),
            result = Object.fromEntries([...s].map((n) => [n, s.getPropertyValue(n)]));
          if (knownInput) {
            const privateKeys = Object.keys(result)
              .filter((n) => n.startsWith("--antgo-input-"))
              .sort();
            if (
              privateKeys.length &&
              JSON.stringify(privateKeys) !== JSON.stringify([...inputExtras].sort())
            )
              throw Error("unexpected Input private variables");
            for (const key of privateKeys) delete result[key];
          }
          return result;
        };
        const children: unknown[] = [];
        for (const child of node.childNodes) {
          const value = shape(child, boundary, id, kind);
          if (value === null) continue;
          const old = children.at(-1) as { kind?: number; text?: string } | undefined,
            next = value as { kind?: number; text?: string };
          if (old?.kind === 3 && next.kind === 3) old.text = (old.text ?? "") + (next.text ?? "");
          else children.push(value);
        }
        const r = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          namespace: node.namespaceURI,
          attrs,
          classes,
          value: node instanceof HTMLInputElement ? node.value : null,
          rect: { x: r.x, y: r.y, width: r.width, height: r.height },
          css: css(),
          before: css("::before"),
          after: css("::after"),
          children,
        };
      };
      const drawers = drawerRoots
        .map((node) => {
          const id = rootOwner(node) as string,
            wrapper = node.querySelector(":scope>.ant-drawer-content-wrapper");
          if (
            !wrapper ||
            wrapper.getAttribute("data-audit-drawer") !== id ||
            (source(id) && node.dataset.antgoDrawerPortal !== id)
          )
            throw Error("invalid Drawer portal ownership");
          return { id, tree: shape(node, node, id, "drawer") };
        })
        .sort((a, b) => a.id.localeCompare(b.id));
      const visible = (node: Element) => {
        const s = getComputedStyle(node),
          r = node.getBoundingClientRect();
        return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
      };
      const floating = [...document.querySelectorAll(".ant-tooltip,.ant-dropdown")]
        .filter(visible)
        .map((node) => {
          const tip = node.querySelector("#drawer-tip-content"),
            dropdown = node.querySelector("#drawer-dropdown-content");
          if (!tip && !dropdown) throw Error("unexpected Drawer floating content");
          const id = tip ? "drawer-tip" : "drawer-dropdown",
            kind = tip ? "tooltip" : "dropdown";
          return { id, tree: shape(node, node, id, kind) };
        })
        .sort((a, b) => a.id.localeCompare(b.id));
      const loops = document
        .getAnimations()
        .filter(
          (a) => a instanceof CSSAnimation && a.effect?.getComputedTiming().iterations === Infinity,
        )
        .map((a) => {
          const effect = a.effect as KeyframeEffect,
            target = effect.target as Element,
            skeleton = target.closest(".ant-skeleton") as Element;
          if (!skeleton?.classList.contains("ant-drawer-body-skeleton"))
            throw Error("unexpected infinite animation");
          return {
            name: (a as CSSAnimation).animationName,
            row: [...skeleton.querySelectorAll("*")].indexOf(target),
            pseudo: effect.pseudoElement,
            currentTime: a.currentTime,
            playbackRate: a.playbackRate,
            playState: a.playState,
            pending: a.pending,
          };
        })
        .sort((a, b) => a.row - b.row || (a.pseudo ?? "").localeCompare(b.pseudo ?? ""));
      const active = document.activeElement,
        activeDrawer = active?.closest(".ant-drawer");
      return {
        drawers,
        floating,
        loops,
        focus: {
          id: canonicalID(active?.id ?? ""),
          drawer: activeDrawer ? (rootOwner(activeDrawer) ?? null) : null,
          tag: active?.tagName,
        },
      };
    },
    { owners: ids[profile], inputExtras },
  );
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await stable(page);
  await stable(oracle);
  await alignLoops(page);
  await alignLoops(oracle);
  const actual = await inspect(page, profile),
    expected = await inspect(oracle, profile);
  await writeFile(
    test.info().outputPath(`drawer-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual, label).toEqual(expected);
}
function scalar(raw: unknown): unknown {
  if (raw === undefined) return null;
  const v = raw as { kind: string; scalar?: unknown; number?: string };
  if (v.kind === "number") return Number(v.number);
  if (v.kind === "string" || v.kind === "boolean") return v.scalar;
  if (v.kind === "undefined" || v.kind === "null") return null;
  throw Error("unexpected Drawer event property");
}
function normalize(entry: HTTPEntry): Entry {
  if (!entry.name.endsWith("/close")) return { name: entry.name, data: entry.envelope.data };
  const e = entry.envelope.data as Record<string, unknown>,
    p = e.properties as Record<string, unknown>,
    data: Record<string, unknown> = {
      type: e.type,
      targetID: e.targetID,
      currentTargetID: e.currentTargetID,
    };
  for (const key of [
    "key",
    "code",
    "button",
    "buttons",
    "altKey",
    "ctrlKey",
    "metaKey",
    "shiftKey",
    "defaultPrevented",
  ])
    data[key] = scalar(p[key]);
  return { name: entry.name, data };
}
async function healthy(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).drawerOracle.events,
  );
  await writeFile(
    test.info().outputPath("drawer-http-ledger.json"),
    JSON.stringify({ ledger: audit.ledger, expected }, null, 2),
  );
  await expect.poll(() => audit.ledger.filter((e) => e.callback).length).toBe(expected.length);
  await expect.poll(() => audit.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
  expect(audit.ledger.filter((e) => e.callback).map(normalize)).toEqual(expected);
  for (const e of audit.ledger) {
    expect(e.failure).toBeUndefined();
    expect(e.status).toBe(200);
    const response = JSON.parse(e.body as string);
    expect(response.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(response[key]).toEqual(e.envelope[key]);
  }
  expect(audit.errors).toEqual([]);
  expect(nativeErrors.get(oracle)).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).drawerAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("head style")].every(
          (s) => s.nonce === config.nonce && s.sheet !== null && s.isConnected,
        )
      );
    }),
  ).toBe(true);
  await writeFile(
    test.info().outputPath("drawer-http-ledger.json"),
    JSON.stringify({ ledger: audit.ledger, expected }, null, 2),
  );
}
async function show(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await side.locator(`#${id}-trigger`).click();
    await expect(portal(side, id)).toHaveClass(/ant-drawer-open/);
  }
  await stable(page);
  await stable(oracle);
}
async function closeButton(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await portal(side, id).locator(".ant-drawer-close").click();
  await stable(page);
  await stable(oracle);
}
async function remember(page: Page, id: string) {
  await page.evaluate((id) => {
    (window as unknown as AuditWindow).drawerNodes ??= {};
    (window as unknown as AuditWindow).drawerNodes[id] = document.getElementById(id);
  }, id);
}
async function retained(page: Page, id: string) {
  return page.evaluate(
    (id) => (window as unknown as AuditWindow).drawerNodes[id] === document.getElementById(id),
    id,
  );
}

test("Drawer Bind, close icon, mask, Escape and focus restore match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "basic"),
    oracle = await native(page, "basic");
  await show(page, oracle, "drawer-basic");
  await compare(page, oracle, "basic", "basic-open");
  for (const side of [page, oracle]) {
    await side.locator("#drawer-basic-outside").evaluate((n: HTMLElement) => n.focus());
    expect(
      await side.evaluate(() => !!document.activeElement?.closest(".drawer-basic-owner")),
    ).toBe(true);
    await side.locator("#drawer-basic-draft").fill("local draft");
    await remember(side, "drawer-basic-draft");
  }
  await closeButton(page, oracle, "drawer-basic");
  for (const side of [page, oracle])
    await expect(side.locator("#drawer-basic-trigger")).toBeFocused();
  await compare(page, oracle, "basic", "basic-close-icon");
  await show(page, oracle, "drawer-basic");
  for (const side of [page, oracle]) {
    await expect(side.locator("#drawer-basic-draft")).toHaveValue("local draft");
    expect(await retained(side, "drawer-basic-draft")).toBe(true);
    await portal(side, "drawer-basic")
      .locator(".ant-drawer-mask")
      .click({ position: { x: 20, y: 20 } });
  }
  await compare(page, oracle, "basic", "basic-mask-close");
  await show(page, oracle, "drawer-basic");
  for (const side of [page, oracle]) {
    await side.locator("#drawer-basic-draft").focus();
    await side.keyboard.press("Escape");
  }
  await compare(page, oracle, "basic", "basic-escape-close");
  for (const side of [page, oracle])
    await expect(side.locator("#drawer-basic-trigger")).toBeFocused();
  await healthy(page, oracle, audit);
  expect(audit.ledger.filter((e) => e.name.endsWith("/close"))).toHaveLength(3);
  await oracle.close();
});
test("Drawer nested push shares actual Tooltip and Dropdown portal layers", async ({ page }) => {
  const audit = await open(page, "nested"),
    oracle = await native(page, "nested");
  await show(page, oracle, "drawer-parent");
  await show(page, oracle, "drawer-child");
  await compare(page, oracle, "nested", "nested-pushed");
  for (const side of [page, oracle]) await side.locator("#drawer-tip-trigger").click();
  await compare(page, oracle, "nested", "nested-tooltip");
  for (const side of [page, oracle]) await side.locator("#drawer-tip-trigger").click();
  await stable(page);
  await stable(oracle);
  for (const side of [page, oracle]) await side.locator("#drawer-dropdown-trigger").click();
  await compare(page, oracle, "nested", "nested-dropdown");
  for (const side of [page, oracle]) await side.locator("#drawer-dropdown-trigger").click();
  await closeButton(page, oracle, "drawer-child");
  await compare(page, oracle, "nested", "nested-pulled");
  for (const side of [page, oracle])
    await expect(side.locator("#drawer-child-trigger")).toBeFocused();
  await closeButton(page, oracle, "drawer-parent");
  await healthy(page, oracle, audit);
  await oracle.close();
});
test("Drawer specified container resizes all four placements with three real callbacks", async ({
  page,
}) => {
  const audit = await open(page, "resize"),
    oracle = await native(page, "resize");
  for (const placement of ["left", "right", "top", "bottom"]) {
    const id = `drawer-resize-${placement}`;
    await show(page, oracle, id);
    await stable(page);
    await stable(oracle);
    for (const side of [page, oracle]) {
      const dragger = portal(side, id).locator(".ant-drawer-resizable-dragger"),
        box = await dragger.boundingBox();
      if (!box) throw Error("missing Drawer resize handle");
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2,
        direction = placement === "right" || placement === "bottom" ? -1 : 1;
      await side.mouse.move(x, y);
      await side.mouse.down();
      await side.mouse.move(
        x + (placement === "left" || placement === "right" ? 120 * direction : 0),
        y + (placement === "top" || placement === "bottom" ? 120 * direction : 0),
      );
    }
    if (placement === "left") await compare(page, oracle, "resize", "resize-active");
    for (const side of [page, oracle]) await side.mouse.up();
    await compare(page, oracle, "resize", `resize-${placement}`);
    await closeButton(page, oracle, id);
  }
  await healthy(page, oracle, audit);
  for (const id of ids.resize) {
    expect(audit.ledger.filter((e) => e.name === `${id}/start`)).toHaveLength(1);
    expect(audit.ledger.filter((e) => e.name === `${id}/end`)).toHaveLength(1);
  }
  await oracle.close();
});
test("Drawer force render, destroy and loading preserve real Go drafts through Region", async ({
  page,
}) => {
  const audit = await open(page, "model"),
    oracle = await native(page, "model");
  for (const side of [page, oracle]) {
    await expect(side.locator("#drawer-kept-draft")).toHaveCount(1);
    await expect(side.locator("#drawer-destroyed-draft")).toHaveCount(0);
    await expect(side.locator("#drawer-loading-hidden")).toHaveCount(0);
  }
  await compare(page, oracle, "model", "model-forced-closed");
  await show(page, oracle, "drawer-kept");
  for (const side of [page, oracle]) {
    await side.locator("#drawer-kept-draft").fill("kept local draft");
    await remember(side, "drawer-kept-draft");
  }
  await closeButton(page, oracle, "drawer-kept");
  await show(page, oracle, "drawer-kept");
  for (const side of [page, oracle]) {
    expect(await retained(side, "drawer-kept-draft")).toBe(true);
    await side.locator("#drawer-refresh").click();
  }
  for (const side of [page, oracle]) {
    await expect(portal(side, "drawer-kept").locator(".ant-drawer-title")).toHaveText(
      "Updated kept drawer",
    );
    await expect(side.locator("#drawer-kept-draft")).toHaveValue("kept local draft");
    await side.locator("#drawer-kept-draft").focus();
  }
  await compare(page, oracle, "model", "model-region-draft");
  await closeButton(page, oracle, "drawer-kept");
  await show(page, oracle, "drawer-destroyed");
  for (const side of [page, oracle]) {
    await side.locator("#drawer-destroyed-draft").fill("destroyed local draft");
    await remember(side, "drawer-destroyed-draft");
  }
  await closeButton(page, oracle, "drawer-destroyed");
  for (const side of [page, oracle])
    await expect(side.locator("#drawer-destroyed-draft")).toHaveCount(0);
  await show(page, oracle, "drawer-destroyed");
  for (const side of [page, oracle]) {
    await expect(side.locator("#drawer-destroyed-draft")).toHaveValue("destroyed draft");
    expect(await retained(side, "drawer-destroyed-draft")).toBe(false);
  }
  await closeButton(page, oracle, "drawer-destroyed");
  await show(page, oracle, "drawer-loading");
  await compare(page, oracle, "model", "model-loading-sampled-480ms");
  for (const side of [page, oracle]) {
    await side.locator("#drawer-loaded").click();
    await expect(side.locator("#drawer-loaded-draft")).toHaveValue("loaded draft");
  }
  await compare(page, oracle, "model", "model-loaded");
  await closeButton(page, oracle, "drawer-loading");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Drawer closes during enter, keeps destroyOnHidden content through leave and completes on the wrapper event", async ({
  page,
}) => {
  const audit = await open(page, "model"),
    oracle = await native(page, "model");
  for (const side of [page, oracle]) {
    const phases = await side.evaluate(async () => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const trigger = document.querySelector<HTMLButtonElement>("#drawer-destroyed-trigger");
      if (!trigger) throw Error("missing Drawer trigger");
      trigger.click();
      const panel = () =>
        document.querySelector<HTMLElement>(
          ".drawer-destroyed-owner > .ant-drawer-content-wrapper",
        );
      const until = async (stage: RegExp) => {
        const timeout = performance.now() + 3000;
        while (performance.now() < timeout) {
          const node = panel();
          if (node && stage.test(node.className)) return node;
          await frame();
        }
        throw Error(`missing Drawer motion ${stage} on ${panel()?.className}`);
      };
      const opening = await until(/-(?:appear|enter)-active/);
      const close = opening.querySelector<HTMLButtonElement>(".ant-drawer-close");
      if (!close) throw Error("missing Drawer close button");
      const child = document.getElementById("drawer-destroyed-draft");
      close.click();
      const leaving = await until(/-leave-active/);
      const retained = opening === leaving && !!child && leaving.contains(child);
      const transitions = leaving
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition);
      if (!transitions.length) throw Error("missing Drawer leave transitions");
      const ended = new Promise<void>((resolve) => {
        leaving.addEventListener("transitionend", (event) => {
          if (event.target === leaving) resolve();
        });
      });
      for (const transition of transitions) transition.finish();
      await ended;
      await frame();
      await frame();
      return { retained, removed: !leaving.isConnected };
    });
    expect(phases).toEqual({ retained: true, removed: true });
    await expect(side.locator("#drawer-destroyed-draft")).toHaveCount(0);
  }
  await healthy(page, oracle, audit);
  expect(
    audit.ledger.filter((entry) => entry.name === "drawer-destroyed/after").map(normalize),
  ).toEqual([{ name: "drawer-destroyed/after", data: false }]);
  await oracle.close();
});

test("Showcase Drawer completes its inline slide transition", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/drawer?example=drawer-demo-render-in-current",
  );
  const stage = page.locator(".demo-stage");
  const motion = await stage.evaluateHandle((root) => {
    const result = { entered: false };
    root.addEventListener("transitionend", (event) => {
      if (
        event instanceof TransitionEvent &&
        event.propertyName === "transform" &&
        event.target instanceof Element &&
        event.target.matches(".ant-drawer-content-wrapper")
      )
        result.entered = true;
    });
    return result;
  });
  await stage.getByRole("button").first().click();
  await expect(stage.locator(".ant-drawer-content-wrapper")).toBeVisible();
  await expect.poll(() => motion.evaluate(({ entered }) => entered)).toBe(true);
  await healthy();
});

test("Showcase Drawer preserves its panel while loading and stays closed after reload", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const healthy = await openComponent(page, "/components/drawer?example=drawer-demo-loading");
  await page.locator(".demo-stage .ant-btn").first().click();
  const panel = page.locator(".ant-drawer-content-wrapper");
  await expect(panel.locator(".ant-skeleton")).toBeVisible();
  const original = await panel.elementHandle();
  await panel.getByRole("button", { name: "Reload" }).click();
  expect(await original.evaluate((node) => node.isConnected)).toBe(true);
  await expect(panel.locator(".ant-skeleton")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(
    panel
      .locator("[data-antgo-component=stateview]")
      .filter({ has: page.locator(".ant-skeleton") }),
  ).toHaveAttribute("hidden", "");
  await expect(panel).toBeHidden();
  expect(posts).toEqual([]);
  await healthy();
});
