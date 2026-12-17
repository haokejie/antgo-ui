import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Base =
  | "window"
  | "selection"
  | "mapped"
  | "labels"
  | "tags"
  | "popup-origin"
  | "popup-empty"
  | "popup-footer"
  | "theme"
  | "lifecycle"
  | "recovery"
  | "resource";
type Profile = `${Base}-${"cr" | "ff"}`;
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  documentHeight: number;
  scrollX: number;
  scrollY: number;
  css: Record<string, string>;
};
type Callback = { kind: string; data: unknown };
type Audit = {
  calls: Record<string, unknown>[];
  bodies: Record<string, number>;
  cancelled: number;
  held: boolean;
  rich: boolean;
};
type CompletedResponseGate = {
  captured: boolean;
  status: number | null;
  url: string;
  body: unknown;
  held: boolean;
  delivered: boolean;
  readAt: number | null;
  releasedAt: number | null;
  restored: boolean;
  release(): void;
  restore(): void;
};
type CompletedResponseWindow = Window & {
  select89CompletedResponseGate?: CompletedResponseGate;
};
type OracleWindow = Window & {
  select89RenderOracle: {
    events: Callback[];
    calls: Record<string, unknown>[];
    mount(base: Base, profile: Profile, environment: Environment): void;
    host(environment: Environment): void;
    scroll(index: number): void;
    refresh(): void;
    set(value: unknown): void;
    rich(value: boolean): void;
    unmount(): void;
  };
};
const idOf = (profile: Profile) => `select89-render-${profile}`;
const engineProfile = (base: Base): Profile =>
  `${base}-${test.info().project.name.startsWith("firefox") ? "ff" : "cr"}`;
function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  return errors;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].some((node) =>
          node
            .getAnimations({ subtree: true })
            .some(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ),
        ),
      ),
    )
    .toBe(false);
}
function root(page: Page, profile: Profile) {
  return page.locator(".ant-select").filter({ has: page.locator(`#${idOf(profile)}`) });
}
function popup(page: Page) {
  return page.locator(".ant-select-dropdown:visible");
}
async function open(page: Page, profile: Profile) {
  const errors = health(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    (globalThis as unknown as { select89CSP: string[] }).select89CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const response = await page.goto(`/audit/select-renderer?profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle(/Select/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(root(page, profile)).toHaveCount(1);
  await settle(page);
  return errors;
}
async function healthy(page: Page, errors: string[], nativeErrors: string[] = []) {
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const config = document.getElementById("antgo-config");
      if (!(config instanceof HTMLScriptElement) || !config.nonce)
        throw Error("missing page nonce");
      return {
        csp: (globalThis as unknown as { select89CSP: string[] }).select89CSP,
        inline: document.querySelectorAll("[style]").length,
        wrongNonce: [...document.querySelectorAll("style")]
          .filter((style) => style.nonce !== config.nonce)
          .map((style) => style.id),
      };
    }),
  ).toEqual({ csp: [], inline: 0, wrongNonce: [] });
}
async function environment(page: Page, profile: Profile): Promise<Environment> {
  await root(page, profile).scrollIntoViewIfNeeded();
  return root(page, profile).evaluate((node) => {
    const parent = node.parentElement;
    if (!parent) throw Error("missing search demo host");
    const style = getComputedStyle(parent),
      rect = node.getBoundingClientRect();
    const names = [
      "font-family",
      "font-size",
      "font-style",
      "font-weight",
      "line-height",
      "letter-spacing",
      "word-spacing",
      "text-align",
      "text-indent",
      "text-transform",
      "text-rendering",
      "white-space",
      "writing-mode",
      "direction",
      "color",
      "list-style-type",
      "user-select",
      "display",
      "align-items",
      "align-content",
      "justify-content",
      "flex-wrap",
      "flex-direction",
      "column-gap",
      "row-gap",
    ];
    return {
      x: rect.x + scrollX,
      y: rect.y + scrollY,
      width: rect.width,
      lang: document.documentElement.lang,
      scrollX,
      scrollY,
      documentHeight: document.documentElement.scrollHeight,
      css: Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}
function requests(page: Page, profile: Profile) {
  const events: Callback[] = [],
    pending = new Set<string>(),
    statuses: number[] = [],
    failures: string[] = [];
  const prefix = `/events/select89/render-${profile}/`;
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !pathname.startsWith(prefix)) return;
    const envelope = request.postDataJSON();
    if (envelope.instance !== `${idOf(profile)}-root` && !false) return;
    pending.add(envelope.request);
    events.push({ kind: pathname.slice(prefix.length), data: envelope.data });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(prefix)
    )
      statuses.push(response.status());
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(prefix))
      pending.delete(request.postDataJSON().request);
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(prefix)) {
      pending.delete(request.postDataJSON().request);
      failures.push(request.failure()?.errorText || "failed");
    }
  });
  return { events, pending, statuses, failures };
}
async function logical(page: Page, profile: Profile) {
  return page.locator(`#${idOf(profile)}`).evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("missing search input");
    const root = node.closest(".ant-select"),
      content = root?.querySelector(".ant-select-content");
    if (!root || !content) throw Error("missing search content");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden",
    );
    return {
      search: node.value,
      readonly: node.readOnly,
      disabled: node.disabled,
      expanded: node.getAttribute("aria-expanded"),
      active: node.getAttribute("aria-activedescendant"),
      selected: content.textContent,
      selectedTitle: content.getAttribute("title"),
      valueTitle: content.querySelector(".ant-select-content-value")?.getAttribute("title") ?? null,
      suffix: root.querySelector(".ant-select-suffix")?.textContent ?? null,
      clear: !!root.querySelector(".ant-select-clear"),
      ariaRows: [
        ...(popup
          ? (document
              .getElementById(`${node.id}_list`)
              ?.querySelectorAll('[role="option"],[role="presentation"]') ?? [])
          : []),
      ].map((item) => ({
        role: item.getAttribute("role"),
        id: item.id,
        label: item.getAttribute("aria-label"),
        selected: item.getAttribute("aria-selected"),
        disabled: item.getAttribute("aria-disabled"),
        text: item.textContent,
      })),
      groups: popup
        ? [...popup.querySelectorAll(".ant-select-item-group")].map((item) => item.textContent)
        : [],
      options: popup
        ? [...popup.querySelectorAll(".ant-select-item-option")].map((item) => ({
            text: item.querySelector(".ant-select-item-option-content")?.textContent,
            title: item.getAttribute("title"),
            attrs: Object.fromEntries(
              [...item.attributes]
                .filter(
                  (attribute) =>
                    !attribute.name.startsWith("data-antgo-") &&
                    !["class", "style"].includes(attribute.name),
                )
                .map((attribute) => [attribute.name, attribute.value]),
            ),
            disabled: item.classList.contains("ant-select-item-option-disabled"),
            active: item.classList.contains("ant-select-item-option-active"),
            selected: item.classList.contains("ant-select-item-option-selected"),
          }))
        : [],
    };
  });
}
async function styles(page: Page, profile: Profile) {
  const { view, styles } = await page.locator(`#${idOf(profile)}`).evaluate((input) => {
    const root = input.closest(".ant-select");
    if (!root) throw Error("missing search style root");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].filter(
      (node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden",
    );
    const parts: Record<string, Element[]> = {
      root: [root],
      input: [input],
      content: [...root.querySelectorAll(".ant-select-content")],
      suffix: [...root.querySelectorAll(".ant-select-suffix")],
      selection: [...root.querySelectorAll(".ant-select-selection-item")],
      popup,
      group: popup.flatMap((node) => [...node.querySelectorAll(".ant-select-item-group")]),
      option: popup.flatMap((node) => [...node.querySelectorAll(".ant-select-item-option")]),
      rendered: [root, ...popup].flatMap((node) => [
        ...node.querySelectorAll("[data-select89-rkind]"),
      ]),
      childInputs: [root, ...popup].flatMap((node) => [...node.querySelectorAll(".ant-input")]),
      childButtons: [root, ...popup].flatMap((node) => [...node.querySelectorAll(".ant-btn")]),
      childCheckboxes: [root, ...popup].flatMap((node) => [
        ...node.querySelectorAll(
          ".ant-checkbox-wrapper,.ant-checkbox,.ant-checkbox-inner,.ant-checkbox-input",
        ),
      ]),
    };
    // Only CSSOM strings share a dictionary on the wire. Playwright still
    // carries the original rectangles and numeric dimensions separately.
    const dictionaries = new Map<string, number>();
    const css = (node: Element, pseudo: string | null = null) => {
      const style = getComputedStyle(node, pseudo);
      const entries = Array.from(style, (name) => {
        const value = style.getPropertyValue(name);
        if (typeof name !== "string" || typeof value !== "string")
          throw Error("invalid CSSOM property");
        return [name, value];
      });
      const contents = JSON.stringify(Object.fromEntries(entries));
      const index = dictionaries.get(contents);
      if (index !== undefined) return index;
      const id = dictionaries.size;
      dictionaries.set(contents, id);
      return id;
    };
    const view = Object.fromEntries(
      Object.entries(parts).map(([part, nodes]) => [
        part,
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName,
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            clientWidth: node.clientWidth,
            clientHeight: node.clientHeight,
            scrollWidth: node.scrollWidth,
            scrollHeight: node.scrollHeight,
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
          };
        }),
      ]),
    );
    return { view, styles: [...dictionaries.keys()] };
  });
  // Decode each occurrence independently. comparableStyles removes approved
  // implementation properties from a specific element and pseudo-element.
  const read = (index: number) => {
    const contents = styles[index];
    if (contents === undefined) throw Error("missing Select renderer style dictionary");
    return JSON.parse(contents) as Record<string, string>;
  };
  return Object.fromEntries(
    Object.entries(view).map(([part, nodes]) => [
      part,
      nodes.map((node) => ({
        ...node,
        css: read(node.css),
        before: read(node.before),
        after: read(node.after),
      })),
    ]),
  );
}
async function show(page: Page, profile: Profile) {
  const input = page.locator(`#${idOf(profile)}`);
  if ((await input.getAttribute("aria-expanded")) !== "true") {
    const box = await input.boundingBox();
    if (box && box.height > 0 && box.width > 0) await input.click();
    else {
      // Native false/empty scalar labels can collapse the input to zero height.
      // Open via the visible root padding, exactly as a pointer user can.
      const bounds = await root(page, profile).boundingBox();
      if (!bounds) throw Error("missing visible Select bounds");
      await root(page, profile).click({ position: { x: 5, y: bounds.height / 2 } });
    }
  }
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await settle(page);
}
const factory = `
const h=React.createElement,events=[],calls=[],fields={value:'id',label:'text',options:'items',groupLabel:'heading'};
const nativeRef=React.createRef();let setModel,profile,base,version=0,rich=false;
function options(base){
 if(['window','selection','lifecycle','recovery','resource'].includes(base))return Array.from({length:10000},(_,i)=>({id:'v-'+String(i).padStart(5,'0'),text:'Value '+String(i).padStart(5,'0'),key:'key-'+String(i).padStart(5,'0'),rank:i,content:'public-content',styleKey:'public-style',props:false}));
 if(base==='mapped')return [{id:'before',text:'Before',title:'40',value:'literal-before'},{heading:'Group',items:[{id:'d',text:'Disabled',disabled:true,title:'5'},{id:'a',text:'Alpha',title:'30',value:'literal-a',content:'public-content',props:false},{id:'b',text:'Beta',title:'10',styleKey:'public-style',props:null}]},{id:'after',text:'After',title:'20'},{heading:'Empty',items:[]}];
 if(base==='labels')return [...['default','undefined','null','false','zero','empty'].map(name=>({id:name,text:'Business '+name,details:{name}})),{id:'array',text:['Array ',0,false,null],title:null}];
 if(base==='tags')return [{id:'a',text:'A😀Z',title:'Alpha title'},{id:'b',text:'Beta',disabled:true},{id:'c',text:['C',0,false,null]},{id:'d',text:'Delta'}];
 return [{id:'a',text:'Alpha'},{id:'b',text:'Beta'},{id:'c',text:'Charlie'}];
}
function nodeKind(node){return node===undefined?'':node===null?'null':typeof node==='string'?'text':typeof node==='number'?'number':typeof node==='boolean'?'bool':'view';}
function labelInfo(item,source,closable=false){return {value:computedValue(item?.value),key:computedValue(item?.key),title:computedValue(item?.title),option:computedValue(source),disabled:!!item?.disabled,closable,defaultKind:nodeKind(item?.label)};}
function ThemeChildren({id,value,label,rich}){const [draft,setDraft]=React.useState('draft-'+value),[checked,setChecked]=React.useState(true),stop=e=>e.stopPropagation();return h('div',{'data-select89-rkind':'option','data-select89-value':value,'data-select89-index':id.index},label,h('span',{id:id.root+'-check-stop-'+value,onMouseDown:stop,onClick:stop},h(Checkbox,{id:id.root+'-check-'+value,checked,onChange:e=>setChecked(e.target.checked)},'flag')),h(Input,{id:id.root+'-input-'+value,value:draft,onChange:e=>setDraft(e.target.value),onMouseDown:stop,onClick:stop,style:{width:'130px'}}),rich?h(Alert,{id:id.root+'-alert-'+value,title:'Resource '+value,type:'info',showIcon:false}):null);}
function Footer({id}){const [value,setValue]=React.useState('draft');return h('div',{'data-select89-rkind':'footer'},h(Input,{id:id+'-footer','aria-label':'Go footer',style:{width:'150px'},value,onChange:e=>setValue(e.target.value)}));}
function View(){
 const [value,update]=React.useState(()=>['selection','lifecycle','recovery','resource'].includes(base)?'v-00038':base==='labels'?'default':base==='tags'?['a','b','c']:undefined);setModel=update;
 const rows=options(base),parsed=useOptions(rows,undefined,fields,['text'],undefined);
 const original=value=>parsed.valueOptions.get(value);
 const p={id:'select89-render-'+profile,ref:nativeRef,fieldNames:fields,options:rows,showSearch:{optionFilterProp:['text']},allowClear:true,virtual:['window','selection','lifecycle','recovery','resource'].includes(base),placeholder:'选择渲染项',style:{width:'320px',maxWidth:'100%'},value,onChange:(value,option)=>{events.push({kind:'change',data:{value:computedValue(value),option:computedValue(option)}});update(value);},onSelect:(value,option)=>events.push({kind:'select',data:{value:computedValue(value),option:computedValue(option)}}),onDeselect:(value,option)=>events.push({kind:'deselect',data:{value:computedValue(value),option:computedValue(option)}}),onClear:()=>events.push({kind:'clear',data:{}}),onSearch:search=>events.push({kind:'search',data:{search}}),onOpenChange:open=>events.push({kind:'open',data:{open}})};
 if(base==='mapped')p.showSearch.filterSort=(a,b)=>Number(a.title??'')-Number(b.title??'');
 if(!['labels','tags'].includes(base))p.optionRender=(item,info)=>{calls.push({kind:'option',value:computedValue(item.value),key:computedValue(item.key),title:computedValue(item.data.title),option:computedValue(item.data),index:info.index,disabled:!!item.data.disabled,defaultKind:nodeKind(item.label)});if(['theme','recovery','resource'].includes(base))return h(ThemeChildren,{key:item.value,id:{root:p.id,index:info.index},value:item.value,label:item.label,rich:base==='resource'&&rich});return h('span',{'data-select89-rkind':'option','data-select89-value':String(item.value),'data-select89-index':info.index},h('strong',null,item.label),h('small',null,' #'+info.index));};
 const merged=new Map();
 if(['selection','labels','tags','lifecycle'].includes(base))p.labelRender=item=>{merged.set(item.value,item);calls.push({kind:'label',...labelInfo(item,original(item.value))});if(base==='labels'){if(item.value==='undefined')return undefined;if(item.value==='null')return null;if(item.value==='false')return false;if(item.value==='zero')return 0;if(item.value==='empty')return '';if(item.value==='array')return item.label;}if(base==='tags')return item.value==='a'?'L😀Z':item.label;return h('strong',{'data-select89-rkind':'label'},item.label);};
 if(base==='tags'){p.mode='multiple';p.maxTagCount=2;p.maxTagTextLength=2;p.maxTagPlaceholder=omitted=>{calls.push({kind:'rest',omitted:omitted.map(item=>labelInfo(item,original(item.value))),disabled:false,isMaxTag:true});return 'Rest '+omitted.length;};p.tagRender=info=>{calls.push({kind:'tag',...labelInfo(merged.get(info.value),original(info.value),!!info.closable),index:computedValue(info.index),isMaxTag:info.isMaxTag,hasClose:typeof info.onClose==='function',labelKind:nodeKind(info.label),labelText:typeof info.label==='string'?info.label:''});return h('span',{'data-select89-rkind':'tag','data-select89-value':String(info.value),'data-select89-rest':String(info.isMaxTag)},info.label,info.closable?h(Button,{id:p.id+'-close-'+String(info.value),htmlType:'button',type:'text',size:'small',onClick:info.onClose},'×'):null);};}
 if(base.startsWith('popup-')||['theme','lifecycle'].includes(base))p.popupRender=origin=>{calls.push({kind:'popup',search:document.getElementById(p.id)?.value||''});if(base==='popup-empty')return null;const body=h('div',{'data-select89-rkind':'popup'},base==='popup-origin'||['theme','lifecycle','recovery','resource'].includes(base)?origin:null,h(Footer,{key:'footer',id:p.id}));return base==='theme'?h(ConfigProvider,{theme:{hashed:false,token:{colorPrimary:'#722ed1',controlHeight:40,fontSize:18},cssVar:{prefix:'ant',key:'select89-popup-native'}}},body):body;};
 return h(ConfigProvider,{locale:zhCN,wave:{disabled:true},theme:{hashed:false,cssVar:{prefix:'ant',key:'select89-render-native'}}},h(Select,p));
}
`;
let bundle: Promise<string> | undefined;
async function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/select", "1.12.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Select,ConfigProvider,Input,Button,Checkbox,Alert}from'antd';import zhCN from'antd/locale/zh_CN';import useOptions from'@rc-component/select/lib/hooks/useOptions';import{computedValue}from'../../internal/browser/shared/computed.ts';${factory}
let root;
function host(env){const holder=document.getElementById('holder');document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';Object.assign(holder.style,env.css,{position:'absolute',left:'0px',top:'0px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);const rect=holder.querySelector('.ant-select')?.getBoundingClientRect();holder.style.left=(env.x-(rect?rect.x+scrollX:0))+'px';holder.style.top=(env.y-(rect?rect.y+scrollY:0))+'px';}
globalThis.select89RenderOracle={events,calls,host,mount(b,p,env){base=b;profile=p;host(env);root??=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{version})));},scroll(index){nativeRef.current.scrollTo({index,align:'top'});},refresh(){version++;flushSync(()=>root.render(h(View,{version})));},set(value){flushSync(()=>setModel(value));},rich(value){rich=value;version++;flushSync(()=>root.render(h(View,{version})));},unmount(){flushSync(()=>root.unmount());}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing locked renderer bundle");
    return code;
  });
  return bundle;
}
async function native(page: Page, base: Base, profile: Profile, env: Environment) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locked Select renderer oracle</title><style>body{margin:0}</style></head><body><button id="select89-render-outside" type="button">outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ base, profile, env }) =>
      (window as unknown as OracleWindow).select89RenderOracle.mount(base, profile, env),
    { base, profile, env },
  );
  await settle(page);
  return errors;
}
async function audit(page: Page, profile: Profile): Promise<Audit> {
  const response = await page.request.get(`/audit/select-renderer/stats?profile=${profile}`);
  expect(response.status()).toBe(200);
  return response.json();
}
async function control(page: Page, profile: Profile, command: Record<string, boolean>) {
  expect(
    (
      await page.request.post(`/audit/select-renderer/control?profile=${profile}`, {
        data: command,
      })
    ).status(),
  ).toBe(204);
}
async function waitRendered(page: Page, profile: Profile) {
  await expect
    .poll(() =>
      root(page, profile).evaluate((node) => {
        const menus = [...document.querySelectorAll(".ant-select-dropdown")].filter(
          (x) => x.getClientRects().length,
        );
        return [node, ...menus].some((part) => part.querySelector('[aria-busy="true"]'));
      }),
    )
    .toBe(false);
  await settle(page);
}
const inputImplementationVariables = [
  "--antgo-input-active-border",
  "--antgo-input-affix",
  "--antgo-input-border",
  "--antgo-input-filled-bg",
  "--antgo-input-filled-hover",
  "--antgo-input-filled-text",
  "--antgo-input-hover-border",
  "--antgo-input-shadow",
  "--antgo-input-status-text",
] as const;
function comparableStyles(
  received: Awaited<ReturnType<typeof styles>>,
  expected: Awaited<ReturnType<typeof styles>>,
) {
  const comparable = structuredClone(received);
  const extraSets: {
    part: string;
    index: number;
    pseudo: string;
    actual: string[];
    allowed: string[];
  }[] = [];
  for (const [part, nodes] of Object.entries(received)) {
    for (const [index, node] of nodes.entries()) {
      const native = expected[part]?.[index];
      const current = comparable[part]?.[index];
      if (!native || !current) continue;
      for (const pseudo of ["css", "before", "after"] as const) {
        const extra = Object.keys(node[pseudo])
          .filter((key) => !Object.hasOwn(native[pseudo], key))
          .sort();
        if (!extra.length) continue;
        const allowed = inputImplementationVariables
          .filter((key) => !Object.hasOwn(native[pseudo], key))
          .sort();
        extraSets.push({ part, index, pseudo, actual: extra, allowed });
        // Only confirmed Input implementation keys absent from the native map
        // are excluded from equality. The raw CSS and both pseudo maps remain
        // intact in diagnostics; native-present and unknown keys stay strict.
        for (const key of inputImplementationVariables)
          if (!Object.hasOwn(native[pseudo], key)) delete current[pseudo][key];
      }
    }
  }
  return { comparable, extraSets };
}
async function compare(
  page: Page,
  oracle: Page,
  profile: Profile,
  actual: ReturnType<typeof requests>,
  stage: string,
) {
  await waitRendered(page, profile);
  const env = await environment(page, profile);
  await oracle.evaluate(
    (env) => (window as unknown as OracleWindow).select89RenderOracle.host(env),
    env,
  );
  await settle(oracle);
  const received = await logical(page, profile),
    expected = await logical(oracle, profile),
    receivedStyles = await styles(page, profile),
    expectedStyles = await styles(oracle, profile);
  const { comparable, extraSets } = comparableStyles(receivedStyles, expectedStyles);
  const events = await oracle.evaluate(
    () => (window as unknown as OracleWindow).select89RenderOracle.events,
  );
  await expect.poll(() => actual.events.length).toBe(events.length);
  await expect.poll(() => actual.pending.size).toBe(0);
  expect(actual.events).toEqual(events);
  expect(actual.failures).toEqual([]);
  expect(actual.statuses.every((status) => status === 200)).toBe(true);
  if (
    !isDeepStrictEqual(received, expected) ||
    !isDeepStrictEqual(receivedStyles, expectedStyles)
  ) {
    const output = test.info().outputPath(`${profile}-${stage}.json`);
    await writeFile(
      output,
      JSON.stringify(
        {
          received,
          expected,
          receivedStyles,
          expectedStyles,
          inputImplementationExtraSets: extraSets,
        },
        null,
        2,
      ),
    );
    await test.info().attach(stage, { path: output, contentType: "application/json" });
  }
  expect(received, stage).toEqual(expected);
  for (const extra of extraSets)
    expect(
      extra.actual,
      `${stage}: exact Input implementation extras at ${extra.part}[${extra.index}].${extra.pseudo}`,
    ).toEqual(extra.allowed);
  expect(comparable, stage).toEqual(expectedStyles);
  const stats = await audit(page, profile),
    nativeCalls = await oracle.evaluate(
      () => (window as unknown as OracleWindow).select89RenderOracle.calls,
    );
  for (const call of stats.calls)
    expect(
      nativeCalls,
      `actual Go ${call.kind} parameters are present in the locked native callback log`,
    ).toContainEqual(call);
  return stats;
}
type RenderRequestRecord = {
  role: string;
  search: string;
  slots: unknown[];
  failed: boolean;
  failure?: string;
  status: number | null;
  request: unknown;
  responseBody?: unknown;
  bodyError?: string;
};
function renderRequests(page: Page, profile: Profile) {
  const calls = Object.defineProperty([] as RenderRequestRecord[], "reads", {
    value: [] as Promise<void>[],
    enumerable: false,
  }) as RenderRequestRecord[] & { reads: Promise<void>[] };
  const byRequest = new Map<object, RenderRequestRecord>();
  const matches = (request: { method(): string; url(): string }) =>
    request.method() === "POST" &&
    new URL(request.url()).pathname === `/actions/select89-render/${profile}`;
  page.on("request", (request) => {
    if (!matches(request)) return;
    const envelope = request.postDataJSON();
    const entry: RenderRequestRecord = {
      ...envelope.data,
      failed: false,
      status: null,
      request: envelope,
    };
    calls.push(entry);
    byRequest.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = byRequest.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    calls.reads.push(
      response.text().then(
        (body) => {
          try {
            entry.responseBody = JSON.parse(body);
          } catch {
            entry.responseBody = body;
          }
        },
        (error) => {
          entry.bodyError = String(error);
        },
      ),
    );
  });
  page.on("requestfailed", (request) => {
    const entry = byRequest.get(request);
    if (entry) {
      entry.failed = true;
      entry.failure = request.failure()?.errorText ?? "failed";
    }
  });
  return calls;
}
async function customDOM(page: Page, profile: Profile) {
  return root(page, profile).evaluate((node) => {
    const popup = [...document.querySelectorAll(".ant-select-dropdown")].filter(
      (x) => x.getClientRects().length,
    );
    return [node, ...popup]
      .flatMap((part) => [...part.querySelectorAll("[data-select89-rkind]")])
      .map((item) => ({
        kind: item.getAttribute("data-select89-rkind"),
        value: item.getAttribute("data-select89-value"),
        index: item.getAttribute("data-select89-index"),
        rest: item.getAttribute("data-select89-rest"),
        text: item.textContent,
      }));
  });
}

for (const base of ["window", "selection"] as Base[]) {
  test(`Select renderer ${base} renders only the actual 10000-option window and keeps selection independent${base === "window" ? " @smoke" : ""}`, async ({
    page,
    context,
  }) => {
    const profile = engineProfile(base),
      actual = requests(page, profile),
      transport = renderRequests(page, profile);
    await control(page, profile, { reset: true });
    const errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
      let stats = await compare(page, oracle, profile, actual, "closed");
      expect(stats.bodies.option ?? 0).toBe(0);
      expect(transport).toEqual([]);
      expect(stats.calls.filter((call) => call.kind === "option")).toEqual([]);
      const labelCount = base === "selection" ? 1 : 0;
      expect(stats.calls.filter((call) => call.kind === "label")).toHaveLength(labelCount);
      expect(stats.bodies.label ?? 0).toBe(labelCount);
      expect(await root(page, profile).locator('[data-select89-rkind="option"]').count()).toBe(0);
      for (const side of [page, oracle]) await show(side, profile);
      stats = await compare(page, oracle, profile, actual, "opened");
      expect(stats.bodies.option ?? 0).toBeGreaterThan(0);
      expect(stats.bodies.option ?? 0).toBeLessThan(100);
      expect(stats.calls.filter((call) => call.kind === "label")).toHaveLength(labelCount);
      expect(transport.every((call) => call.role === "window")).toBe(true);
      expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
      await page.locator(`#${idOf(profile)}-scroll`).dispatchEvent("click");
      await oracle.evaluate(() =>
        (window as unknown as OracleWindow).select89RenderOracle.scroll(5000),
      );
      await compare(page, oracle, profile, actual, "window5000");
      expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
      const requested = transport.filter((call) => call.role === "window");
      expect(requested.length).toBeGreaterThan(0);
      expect(requested.every((call) => call.slots.length < 100)).toBe(true);
      for (const side of [page, oracle]) {
        await side.locator(`#${idOf(profile)}`).fill("Value 099");
        await settle(side);
      }
      stats = await compare(page, oracle, profile, actual, "remote-filtered-window");
      expect(stats.bodies.option ?? 0).toBeLessThan(200);
      expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
      for (const side of [page, oracle])
        await popup(side).locator(".ant-select-item-option").first().click();
      await compare(page, oracle, profile, actual, "business-choice");
      expect(transport.filter((call) => call.role === "selection").length).toBe(
        base === "selection" ? 1 : 0,
      );
      const c = await root(page, profile).evaluate((node) =>
        JSON.parse(node.getAttribute("data-antgo-props") ?? ""),
      );
      expect(c.options).toHaveLength(10000);
      expect(c.options[0]).toEqual({
        id: "v-00000",
        text: "Value 00000",
        key: "key-00000",
        rank: 0,
        content: "public-content",
        styleKey: "public-style",
        props: false,
      });
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select renderer mapped filtering and sorting report native flat indices, literal keys and unmodified raw option metadata", async ({
  page,
  context,
}) => {
  const base: Base = "mapped",
    profile = engineProfile(base),
    actual = requests(page, profile);
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    let stats = await compare(page, oracle, profile, actual, "mapped-all");
    expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
    expect(
      stats.calls.some(
        (call) =>
          call.kind === "option" &&
          isDeepStrictEqual(call.value, { kind: "string", scalar: "a" }) &&
          isDeepStrictEqual(call.key, { kind: "string", scalar: "literal-a" }),
      ),
    ).toBe(true);
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).fill("a");
    stats = await compare(page, oracle, profile, actual, "mapped-filter");
    expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
    expect(
      stats.calls
        .filter((call) => call.kind === "option")
        .every((call) => typeof call.index === "number"),
    ).toBe(true);
    for (const side of [page, oracle])
      await popup(side).locator('[data-select89-value="a"]').click();
    await compare(page, oracle, profile, actual, "mapped-business");
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select label renderer preserves merged callback fields, nullish fallback, false zero empty and DefaultLabel arrays without changing business labels", async ({
  page,
  context,
}) => {
  const base: Base = "labels",
    profile = engineProfile(base),
    actual = requests(page, profile);
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    await compare(page, oracle, profile, actual, "label-initial");
    for (const value of ["undefined", "null", "false", "zero", "empty", "array"]) {
      for (const side of [page, oracle]) {
        await show(side, profile);
        const label = value === "array" ? "Array 0" : `Business ${value}`;
        await popup(side)
          .locator(".ant-select-item-option")
          .filter({
            has: side.locator(".ant-select-item-option-content", {
              hasText: new RegExp(`^${label}$`),
            }),
          })
          .click();
      }
      await compare(page, oracle, profile, actual, `label-${value}`);
    }
    const changes = actual.events.filter((event) => event.kind === "change");
    expect(changes.length).toBe(6);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select tag renderer receives the post-label UTF16 truncation and exact disabled, close and rest inputs", async ({
  page,
  context,
}) => {
  const base: Base = "tags",
    profile = engineProfile(base),
    actual = requests(page, profile);
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    const stats = await compare(page, oracle, profile, actual, "tags-initial");
    expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
    const rest = stats.calls.find((call) => call.kind === "tag" && call.isMaxTag === true);
    expect(rest).toBeDefined();
    expect(rest?.value).toEqual({ kind: "undefined" });
    expect(rest?.index).toEqual({ kind: "undefined" });
    expect(rest?.hasClose).toBe(false);
    expect(rest?.disabled).toBe(false);
    expect(rest?.closable).toBe(false);
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}-close-a`).click();
    await compare(page, oracle, profile, actual, "tag-close");
    expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

for (const base of ["popup-origin", "popup-empty", "popup-footer"] as Base[]) {
  test(`Select renderer ${base} keeps only the actual popup origin and real Go footer controls`, async ({
    page,
    context,
  }) => {
    const profile = engineProfile(base),
      actual = requests(page, profile);
    await control(page, profile, { reset: true });
    const errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
      for (const side of [page, oracle]) await show(side, profile);
      const stats = await compare(page, oracle, profile, actual, "popup-open");
      expect(await customDOM(page, profile)).toEqual(await customDOM(oracle, profile));
      expect(stats.bodies.popup ?? 0).toBe(base === "popup-empty" ? 0 : 1);
      expect(await popup(page).locator('[role="listbox"]').count()).toBe(
        base === "popup-origin" ? 1 : 0,
      );
      expect(await popup(page).locator(".ant-select-item-option").count()).toBe(
        base === "popup-origin" ? 3 : 0,
      );
      if (base !== "popup-empty") {
        for (const side of [page, oracle])
          await side.locator(`#${idOf(profile)}-footer`).fill("kept draft");
        await compare(page, oracle, profile, actual, "footer-draft");
        for (const side of [page, oracle])
          await side.locator(`#${idOf(profile)}-footer`).press("Escape");
        await compare(page, oracle, profile, actual, "footer-escape");
        for (const side of [page, oracle]) await show(side, profile);
        await compare(page, oracle, profile, actual, "footer-reopen");
        for (const side of [page, oracle])
          await expect(side.locator(`#${idOf(profile)}-footer`)).toHaveValue("kept draft");
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select popup Provider gives actual Go option Checkbox and Input children the native theme and preserves their keyed Bind state through Refresh", async ({
  page,
  context,
}) => {
  const base: Base = "theme",
    profile = engineProfile(base),
    actual = requests(page, profile);
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "popup-provider-children");
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${idOf(profile)}-input-a`)).toHaveValue("draft-a");
      await side.locator(`#${idOf(profile)}-input-a`).fill("kept child draft");
      await side.locator(`#${idOf(profile)}-check-a`).uncheck();
    }
    await compare(page, oracle, profile, actual, "keyed-child-models");
    await page.locator(`#${idOf(profile)}-refresh`).dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await compare(page, oracle, profile, actual, "keyed-child-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${idOf(profile)}-input-a`)).toHaveValue("kept child draft");
      await expect(side.locator(`#${idOf(profile)}-check-a`)).not.toBeChecked();
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

async function evidence(name: string, value: unknown) {
  const file = test.info().outputPath(`${name}.json`);
  await writeFile(file, JSON.stringify(value, null, 2));
  await test.info().attach(name, { path: file, contentType: "application/json" });
}
async function refresh(page: Page, profile: Profile) {
  await page.locator(`#${idOf(profile)}-refresh`).dispatchEvent("click");
}
async function mutateModel(
  page: Page,
  oracle: Page,
  profile: Profile,
  value: "v-00038" | "v-09000",
) {
  await page
    .locator(`#${idOf(profile)}-${value === "v-00038" ? "model38" : "model9000"}`)
    .dispatchEvent("click");
  await oracle.evaluate(
    (value) => (window as unknown as OracleWindow).select89RenderOracle.set(value),
    value,
  );
  await expect(
    page.locator(`#${idOf(profile)}-is-${value === "v-00038" ? "model38" : "model9000"}`),
  ).toBeDisabled();
}
async function parentRegion(page: Page, oracle: Page, profile: Profile) {
  const region = page.locator(`#${idOf(profile)}-region`),
    before = Number(await region.getAttribute("data-antgo-revision"));
  await page.locator(`#${idOf(profile)}-region-refresh`).dispatchEvent("click");
  await expect(region).toHaveAttribute("data-antgo-revision", String(before + 1));
  await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
  await waitRendered(page, profile);
}
async function visibleChildValue(page: Page, oracle: Page) {
  const selector = '[data-select89-rkind="option"]';
  const value = await popup(page).locator(selector).first().getAttribute("data-select89-value");
  if (value === null || value === "") throw Error("missing actual window option value");
  expect(await popup(oracle).locator(selector).first().getAttribute("data-select89-value")).toBe(
    value,
  );
  return value;
}
async function stateDigest(page: Page, profile: Profile) {
  return page.evaluate(
    async ({ id }) => {
      const root = document.getElementById(`${id}-root`);
      if (!root) throw Error("missing digest owner");
      const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].filter(
        (node) => node.getClientRects().length,
      );
      const digest = async (text: string) =>
        [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("");
      const sheets = [...document.querySelectorAll<HTMLStyleElement>("style")].map((node) => ({
        id: node.id,
        nonce: node.nonce,
        connected: node.isConnected,
        css: node.sheet ? [...node.sheet.cssRules].map((rule) => rule.cssText) : null,
      }));
      return {
        root: await digest(root.outerHTML),
        popup: await Promise.all(popup.map((node) => digest(node.outerHTML))),
        sheets: await digest(JSON.stringify(sheets)),
        focus: document.activeElement?.id ?? "",
        inputs: [root, ...popup]
          .flatMap((node) => [...node.querySelectorAll<HTMLInputElement>("input")])
          .map((node) => ({
            id: node.id,
            value: node.value,
            checked: node.checked,
            start: node.selectionStart,
            end: node.selectionEnd,
          })),
        owners: [...document.querySelectorAll<HTMLElement>("[data-antgo-component]")]
          .filter((node) => node.id.startsWith(id))
          .map((node) => ({
            id: node.id,
            type: node.dataset.antgoComponent,
            key: node.dataset.antgoKey ?? "",
            state: node.dataset.antgoStateKey ?? "",
          })),
      };
    },
    { id: idOf(profile) },
  );
}

// Each phase uses a real pending HTTP request as its barrier. Context cancellation
// and transport failure are asserted separately from the final displayed state.
test("Select renderer lifecycle cancels obsolete search scroll model Refresh close and destroyed-owner requests without publishing stale content", async ({
  page,
  context,
}) => {
  const base: Base = "lifecycle",
    profile = engineProfile(base),
    transport = renderRequests(page, profile),
    actual = requests(page, profile);
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  const phases = [
    "cancel-search",
    "cancel-scroll",
    "cancel-model",
    "cancel-refresh",
    "cancel-close",
    "destroy",
  ].map((name) => ({ name, status: "not-executed", requestStart: 0, requestEnd: 0 }));
  const startPhase = (name: string) => {
    const phase = phases.find((p) => p.name === name);
    if (!phase) throw Error("unknown lifecycle phase");
    phase.status = "running";
    phase.requestStart = transport.length;
    return phase;
  };
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "lifecycle-initial");
    let cancelled = (await audit(page, profile)).cancelled;
    const held = async (name: string, action: () => Promise<void>) => {
      startPhase(name);
      const before = transport.length;
      const beforeCalls = (await audit(page, profile)).calls.length;
      await control(page, profile, { hold: true });
      await action();
      await expect.poll(() => transport.length).toBeGreaterThan(before);
      await expect
        .poll(async () => (await audit(page, profile)).calls.length)
        .toBeGreaterThan(beforeCalls);
      expect((await audit(page, profile)).held).toBe(true);
      return before;
    };
    const released = async (stage: string) => {
      await expect
        .poll(async () => (await audit(page, profile)).cancelled)
        .toBeGreaterThan(cancelled);
      cancelled = (await audit(page, profile)).cancelled;
      await control(page, profile, { release: true });
      await compare(page, oracle, profile, actual, stage);
      const phase = phases.find((p) => p.name === stage);
      if (!phase) throw Error("unknown released phase");
      phase.status = "passed";
      phase.requestEnd = transport.length;
    };
    await held("cancel-search", async () => {
      for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).fill("Value 000");
    });
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).fill("Value 099");
    await released("cancel-search");
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).fill("");
    await compare(page, oracle, profile, actual, "cancel-search-reset");
    await held("cancel-scroll", async () => {
      await page.locator(`#${idOf(profile)}-scroll`).dispatchEvent("click");
      await oracle.evaluate(() =>
        (window as unknown as OracleWindow).select89RenderOracle.scroll(5000),
      );
    });
    await page.locator(`#${idOf(profile)}-scroll8000`).dispatchEvent("click");
    await oracle.evaluate(() =>
      (window as unknown as OracleWindow).select89RenderOracle.scroll(8000),
    );
    await released("cancel-scroll");
    await held("cancel-model", () => mutateModel(page, oracle, profile, "v-09000"));
    await mutateModel(page, oracle, profile, "v-00038");
    await released("cancel-model");
    await held("cancel-refresh", () => refresh(page, profile));
    await refresh(page, profile);
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await released("cancel-refresh");
    await held("cancel-close", async () => {
      for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).fill("Value 088");
    });
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("Escape");
    await released("cancel-close");
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "before-destroy");
    const destroyRequestStart = await held("destroy", () => refresh(page, profile));
    const liveURL = page.url(),
      ownership = await page.evaluate((id) => {
        const parent = document.getElementById(`${id}-region`);
        if (!parent) throw Error("missing parent Region");
        const trees = [parent, ...document.querySelectorAll(".ant-select-dropdown")];
        const components = [
          ...new Set(
            trees.flatMap((tree) =>
              [...tree.querySelectorAll<HTMLElement>("[data-antgo-component]")].map(
                (node) => node.id,
              ),
            ),
          ),
        ];
        return {
          components,
          styles: [
            ...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]"),
          ]
            .filter((node) => components.includes(node.dataset.antgoComponentStyle ?? ""))
            .map((node) => node.id),
        };
      }, idOf(profile));
    expect(ownership.components).toContain(`${idOf(profile)}-root`);
    expect(ownership.components.every(Boolean)).toBe(true);
    expect(ownership.styles.length).toBeGreaterThan(0);
    const parent = page.locator(`#${idOf(profile)}-region`),
      revision = Number(await parent.getAttribute("data-antgo-revision"));
    await page.locator(`#${idOf(profile)}-destroy`).dispatchEvent("click");
    await expect(parent).toHaveAttribute("data-antgo-revision", String(revision + 1));
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.unmount());
    await expect
      .poll(async () => (await audit(page, profile)).cancelled)
      .toBeGreaterThan(cancelled);
    await control(page, profile, { release: true });
    await expect(page.locator(`#${idOf(profile)}-root`)).toHaveCount(0);
    await expect(page.locator(".ant-select-dropdown")).toHaveCount(0);
    await expect(oracle.locator(".ant-select,.ant-select-dropdown")).toHaveCount(0);
    expect(
      await page.evaluate(
        (ids) => ids.filter((id) => document.getElementById(id)),
        ownership.components,
      ),
      "all components actually owned by the removed Select tree are gone",
    ).toEqual([]);
    await expect(page.locator(`#${idOf(profile)}-destroy`)).toHaveCount(1);
    await expect(page.locator(`#${idOf(profile)}-refresh`)).toHaveCount(1);
    await expect(
      page.locator(`[data-antgo-region][id^="${idOf(profile)}-root-render-"]`),
    ).toHaveCount(0);
    for (const style of ownership.styles) await expect(page.locator(`#${style}`)).toHaveCount(0);
    await evidence(`${profile}-destroyed-ownership`, ownership);
    expect(page.url(), "SDK owner is destroyed while the same document remains alive").toBe(
      liveURL,
    );
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await expect
      .poll(() => transport.slice(destroyRequestStart).some((call) => call.failed))
      .toBe(true);
    expect(
      transport.filter((call) => call.role === "window").every((call) => call.slots.length < 100),
    ).toBe(true);
    const destroyed = phases.find((p) => p.name === "destroy");
    if (!destroyed) throw Error("missing destruction phase");
    destroyed.status = "passed";
    destroyed.requestEnd = transport.length;
    await healthy(page, errors, nativeErrors);
  } finally {
    for (const phase of phases) if (phase.status === "running") phase.status = "failed";
    await evidence(`${profile}-http-context-cancellation`, {
      transport,
      phases,
      finalStats: "not-yet-collected",
    });
    await control(page, profile, { release: true });
    await Promise.all(transport.reads);
    await evidence(`${profile}-http-context-cancellation`, {
      transport,
      phases,
      stats: await audit(page, profile),
    });
    await oracle.close();
  }
});

test("Select renderer recovery preserves keyed real child models and Ref across parent Region and rejects a completed obsolete response", async ({
  page,
  context,
}) => {
  const base: Base = "recovery",
    profile = engineProfile(base),
    transport = renderRequests(page, profile),
    actual = requests(page, profile);
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  const phases = [
    "real child Bind models",
    "stable parent Region",
    "completed obsolete response",
    "Ref after restoration",
  ].map((name) => ({ name, status: "not-executed" }));
  const phase = (name: string) => {
    const value = phases.find((p) => p.name === name);
    if (!value) throw Error("unknown recovery phase");
    return value;
  };
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "recovery-initial");
    phase("real child Bind models").status = "running";
    const visible = await visibleChildValue(page, oracle);
    const child = `#${idOf(profile)}-input-${visible}`;
    for (const side of [page, oracle]) {
      await side.locator(child).fill("retained across Region");
      await side.locator(`#${idOf(profile)}-check-${visible}`).uncheck();
    }
    await compare(page, oracle, profile, actual, "recovery-models");
    phase("real child Bind models").status = "passed";
    phase("stable parent Region").status = "running";
    await parentRegion(page, oracle, profile);
    await compare(page, oracle, profile, actual, "recovery-parent-region");
    for (const side of [page, oracle]) {
      await expect(side.locator(child)).toHaveValue("retained across Region");
      await expect(side.locator(`#${idOf(profile)}-check-${visible}`)).not.toBeChecked();
    }
    phase("stable parent Region").status = "passed";
    phase("completed obsolete response").status = "running";
    await page.evaluate(
      ({ pathname, bank }) => {
        const descriptor = Object.getOwnPropertyDescriptor(Response.prototype, "json");
        if (!descriptor || typeof descriptor.value !== "function")
          throw Error("missing native Response.json descriptor");
        const original = descriptor.value;
        let release!: () => void;
        const barrier = new Promise<void>((resolve) => {
          release = resolve;
        });
        const record: CompletedResponseGate = {
          captured: false,
          status: null,
          url: "",
          body: null,
          held: false,
          delivered: false,
          readAt: null,
          releasedAt: null,
          restored: false,
          release() {
            if (record.releasedAt !== null) return;
            record.releasedAt = performance.now();
            release();
          },
          restore() {
            if (record.restored) return;
            Object.defineProperty(Response.prototype, "json", descriptor);
            const restored = Object.getOwnPropertyDescriptor(Response.prototype, "json");
            if (
              !restored ||
              restored.value !== descriptor.value ||
              restored.writable !== descriptor.writable ||
              restored.configurable !== descriptor.configurable ||
              restored.enumerable !== descriptor.enumerable
            )
              throw Error("Response.json descriptor was not restored");
            record.restored = true;
          },
        };
        (window as unknown as CompletedResponseWindow).select89CompletedResponseGate = record;
        Object.defineProperty(Response.prototype, "json", {
          ...descriptor,
          value: async function (this: Response) {
            // This is the browser fetch's own Response, not route.fetch's API response.
            // Reading native json to completion before the barrier makes later abort
            // unable to turn this assertion into a mere cancellation observation.
            const body = (await Reflect.apply(original, this, [])) as {
              fragments?: { region?: string }[];
            };
            if (
              record.captured ||
              new URL(this.url).pathname !== pathname ||
              !body.fragments?.some((fragment) => fragment.region === bank)
            )
              return body;
            record.captured = true;
            record.status = this.status;
            record.url = this.url;
            record.body = body;
            record.readAt = performance.now();
            record.held = true;
            await barrier;
            record.held = false;
            record.delivered = true;
            return body;
          },
        });
      },
      {
        pathname: `/actions/select89-render/${profile}`,
        bank: `${idOf(profile)}-root-render-window`,
      },
    );
    await refresh(page, profile);
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as CompletedResponseWindow).select89CompletedResponseGate?.held,
        ),
      )
      .toBe(true);
    const held = await page.evaluate(() => {
      const gate = (window as unknown as CompletedResponseWindow).select89CompletedResponseGate;
      if (!gate) throw Error("missing completed response gate");
      const { release, restore, ...record } = gate;
      return record;
    });
    expect(held.status).toBe(200);
    expect(held.captured).toBe(true);
    expect(held.delivered).toBe(false);
    expect(held.readAt).not.toBeNull();
    expect(held.releasedAt).toBeNull();
    const oldRequest = transport.find(
      (call) =>
        (call.request as { request: string }).request ===
        (held.body as { request: string }).request,
    );
    expect(oldRequest, "held body belongs to the actual browser request ledger").toBeDefined();
    await expect.poll(() => oldRequest?.status).toBe(200);
    await expect.poll(() => oldRequest?.responseBody).toEqual(held.body);
    expect(oldRequest?.failed).toBe(false);
    expect(oldRequest?.bodyError).toBeUndefined();
    await parentRegion(page, oracle, profile);
    expect(
      await page.evaluate(
        () => (window as unknown as CompletedResponseWindow).select89CompletedResponseGate?.held,
      ),
      "the fully read body remains held until the newer parent Region has committed",
    ).toBe(true);
    const before = await stateDigest(page, profile);
    await page.evaluate(() =>
      (window as unknown as CompletedResponseWindow).select89CompletedResponseGate?.release(),
    );
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as CompletedResponseWindow).select89CompletedResponseGate?.delivered,
        ),
      )
      .toBe(true);
    await settle(page);
    expect(
      oldRequest?.failed,
      "the stale request body completed before its owner was replaced",
    ).toBe(false);
    expect(await stateDigest(page, profile)).toEqual(before);
    await compare(page, oracle, profile, actual, "completed-old-response-not-published");
    await page.evaluate(() =>
      (window as unknown as CompletedResponseWindow).select89CompletedResponseGate?.restore(),
    );
    await evidence(
      `${profile}-completed-old-response`,
      await page.evaluate(() => {
        const gate = (window as unknown as CompletedResponseWindow).select89CompletedResponseGate;
        if (!gate) throw Error("missing completed response gate");
        const { release, restore, ...record } = gate;
        return record;
      }),
    );
    phase("completed obsolete response").status = "passed";
    phase("Ref after restoration").status = "running";
    await refresh(page, profile);
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await compare(page, oracle, profile, actual, "ref-still-valid");
    phase("Ref after restoration").status = "passed";
    await healthy(page, errors, nativeErrors);
  } finally {
    for (const phase of phases) if (phase.status === "running") phase.status = "failed";
    const completedResponseBeforeCleanup = await page.evaluate(() => {
      const gate = (window as unknown as CompletedResponseWindow).select89CompletedResponseGate;
      if (!gate) return null;
      const { release, restore, ...record } = gate;
      return record;
    });
    await evidence(`${profile}-http-region-ownership`, {
      transport,
      phases,
      finalStats: "not-yet-collected",
      completedResponseBeforeCleanup,
    });
    await page.evaluate(() => {
      const gate = (window as unknown as CompletedResponseWindow).select89CompletedResponseGate;
      gate?.release();
      gate?.restore();
    });
    await Promise.all(transport.reads);
    await evidence(`${profile}-http-region-ownership`, {
      transport,
      phases,
      stats: await audit(page, profile),
      completedResponseBeforeCleanup,
      completedResponseAfterCleanup: await page.evaluate(() => {
        const gate = (window as unknown as CompletedResponseWindow).select89CompletedResponseGate;
        if (!gate) return null;
        const { release, restore, ...record } = gate;
        return record;
      }),
    });
    await oracle.close();
  }
});

// HTTP callback failure, response validation, actual component mount, and
// independent asset loading are four separate failure points in this test.
test("Select renderer resource transactions distinguish callback validation mount and new Alert asset failure and recover only on explicit Refresh", async ({
  page,
  context,
}) => {
  const base: Base = "resource",
    profile = engineProfile(base),
    transport = renderRequests(page, profile),
    actual = requests(page, profile),
    expectedFailures: unknown[] = [];
  await control(page, profile, { reset: true });
  const errors = await open(page, profile),
    oracle = await context.newPage();
  const phases = [
    "Go callback500",
    "response validation before mount",
    "actual child mount",
    "real new Alert asset503",
    "new resource success",
    "new resource parent Region",
    "new focus intent cancels pending child restoration",
  ].map((name) => ({ name, status: "not-executed" }));
  const phase = (name: string) => {
    const value = phases.find((p) => p.name === name);
    if (!value) throw Error("unknown resource phase");
    return value;
  };
  let focusIntent: Record<string, unknown> | null = null;
  const restoreFault = () =>
    page.evaluate(() => {
      const g = globalThis as unknown as { select89MountFault?: { restore: () => void } };
      g.select89MountFault?.restore();
    });
  try {
    const nativeErrors = await native(oracle, base, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "resource-initial");
    const visible = await visibleChildValue(page, oracle);
    const child = `#${idOf(profile)}-input-${visible}`;
    for (const side of [page, oracle]) await side.locator(child).fill("transaction draft");
    await compare(page, oracle, profile, actual, "resource-draft");
    const reject = async (
      stage: string,
      pattern: RegExp,
      before: Awaited<ReturnType<typeof stateDigest>>,
      trigger: () => Promise<void>,
      verify: () => Promise<void>,
    ) => {
      const phase = phases.find((p) => p.name === stage);
      if (!phase) throw Error("unknown failure stage");
      phase.status = "running";
      const errorStart = errors.length,
        requestStart = transport.length;
      await trigger();
      await expect
        .poll(() => errors.slice(errorStart).some((message) => pattern.test(message)))
        .toBe(true);
      await verify();
      await settle(page);
      const emitted = errors.slice(errorStart);
      expect(
        emitted.every(
          (message) =>
            pattern.test(message) ||
            message ===
              "Failed to load resource: the server responded with a status of 500 (Internal Server Error)" ||
            message ===
              "Failed to load resource: the server responded with a status of 503 (Service Unavailable)",
        ),
      ).toBe(true);
      expect(await stateDigest(page, profile), stage).toEqual(before);
      expectedFailures.push({ stage, errors: emitted, requests: transport.slice(requestStart) });
      errors.splice(errorStart);
      phase.status = "passed";
    };
    // The virtual scrollbar hides independently of the renderer transaction.
    // Capture both complete DOM and stylesheet digests after this change.
    const scrollbar = popup(page).locator("[data-antgo-select-scrollbar]");
    await expect(scrollbar).toHaveCount(1);
    await expect(scrollbar).toHaveCSS("visibility", "hidden");
    let before = await stateDigest(page, profile);
    await control(page, profile, { fail: true });
    await reject(
      "Go callback500",
      /event request failed \(500\).*requested failure/s,
      before,
      () => refresh(page, profile),
      async () => {
        expect(transport.at(-1)?.status).toBe(500);
      },
    );
    await control(page, profile, { fail: false });
    let oldCount = transport.length;
    await settle(page);
    expect(transport.length, "no automatic retry after Go callback failure").toBe(oldCount);
    await refresh(page, profile);
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await compare(page, oracle, profile, actual, "explicit-recovery-after500");
    before = await stateDigest(page, profile);
    let invalidResponse: unknown,
      validationInjected = false;
    await page.route(`**/actions/select89-render/${profile}`, async (route) => {
      if (validationInjected || route.request().postDataJSON().data.role !== "window") {
        await route.continue();
        return;
      }
      validationInjected = true;
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      const body = await response.json();
      body.fragments[0].region += "-undeclared";
      invalidResponse = body;
      await route.fulfill({ response, json: body });
    });
    await reject(
      "response validation before mount",
      /invalid fragment target or revision/,
      before,
      () => refresh(page, profile),
      async () => {
        expect(transport.at(-1)?.status).toBe(200);
      },
    );
    await page.unroute(`**/actions/select89-render/${profile}`);
    expectedFailures.push({ invalidResponse });
    await refresh(page, profile);
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await compare(page, oracle, profile, actual, "explicit-recovery-after-validation");
    before = await stateDigest(page, profile);
    await page.evaluate(
      ({ targetID }) => {
        const previous = document.getElementById(targetID),
          original = EventTarget.prototype.addEventListener;
        const record = {
          fired: false,
          targetConnected: false,
          message: "",
          stack: "",
          restore: () => {
            EventTarget.prototype.addEventListener = original;
          },
        };
        (globalThis as unknown as { select89MountFault: typeof record }).select89MountFault =
          record;
        EventTarget.prototype.addEventListener = function (
          ...args: Parameters<EventTarget["addEventListener"]>
        ) {
          if (
            this instanceof HTMLElement &&
            this.id === targetID &&
            this !== previous &&
            args[0] === "input"
          ) {
            record.fired = true;
            record.targetConnected = this.isConnected;
            const fault = new Error("select89 child mount fault");
            record.message = fault.message;
            record.stack = fault.stack ?? "";
            record.restore();
            throw fault;
          }
          return original.apply(this, args);
        };
      },
      { targetID: `${idOf(profile)}-input-${visible}` },
    );
    await reject(
      "actual child mount",
      /select89 child mount fault/,
      before,
      () => refresh(page, profile),
      async () => {
        const fault = await page.evaluate(() => {
          const f = (
            globalThis as unknown as {
              select89MountFault: {
                fired: boolean;
                targetConnected: boolean;
                message: string;
                stack: string;
              };
            }
          ).select89MountFault;
          return {
            fired: f.fired,
            connected: f.targetConnected,
            message: f.message,
            stack: f.stack,
          };
        });
        expect(fault.fired).toBe(true);
        expect(fault.connected).toBe(true);
        expect(fault.message).toBe("select89 child mount fault");
        expect(fault.stack).toContain("addEventListener");
        expect(fault.stack).toContain("mountPrepared");
        expectedFailures.push({ mountEvidence: fault });
      },
    );
    await restoreFault();
    await refresh(page, profile);
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await compare(page, oracle, profile, actual, "explicit-recovery-after-mount");
    const loaded = await page.evaluate(() => ({
      initial: JSON.parse(document.getElementById("antgo-config")?.textContent ?? "").resources,
      urls: performance.getEntriesByType("resource").map((entry) => entry.name),
      alerts: document.querySelectorAll('[data-antgo-component="alert"]').length,
    }));
    expect(loaded.initial).not.toContain("alert");
    expect(loaded.urls.some((url) => /\/alert-[^/]+\.css$/.test(url))).toBe(false);
    expect(loaded.alerts).toBe(0);
    before = await stateDigest(page, profile);
    const assetFailures: string[] = [],
      assetResponses: { url: string; status: number; body?: string; error?: string }[] = [],
      assetReads: Promise<void>[] = [];
    page.on("response", (response) => {
      if (!/\/alert-[^/]+\.css$/.test(new URL(response.url()).pathname)) return;
      const entry: (typeof assetResponses)[number] = {
        url: response.url(),
        status: response.status(),
      };
      assetResponses.push(entry);
      assetReads.push(
        response.text().then(
          (body) => {
            entry.body = body;
          },
          (error) => {
            entry.error = String(error);
          },
        ),
      );
    });
    expectedFailures.push({ loadedBefore: loaded, assetFailures, assetResponses });
    await page.route("**/alert-*.css", async (route) => {
      assetFailures.push(route.request().url());
      await route.fulfill({
        status: 503,
        contentType: "text/css",
        body: "select89 resource failure",
      });
    });
    await control(page, profile, { rich: true });
    await reject(
      "real new Alert asset503",
      /antgo: stylesheet failed to load(?:\n|$)/,
      before,
      () => refresh(page, profile),
      async () => {
        expect(assetFailures.length).toBeGreaterThan(0);
        expect(assetFailures.every((url) => /\/alert-[^/]+\.css$/.test(url))).toBe(true);
        await expect.poll(() => assetResponses.length).toBe(assetFailures.length);
        await Promise.all(assetReads);
        expect(assetResponses.every((response) => response.status === 503)).toBe(true);
        expect(
          assetResponses.every((response) => response.body === "select89 resource failure"),
        ).toBe(true);
        expect(assetResponses.every((response) => response.error === undefined)).toBe(true);
        expect(await page.locator('[data-antgo-component="alert"]').count()).toBe(0);
      },
    );
    await page.unroute("**/alert-*.css");
    phase("new resource success").status = "running";
    oldCount = transport.length;
    await settle(page);
    expect(transport.length, "asset failure does not schedule a blind retry").toBe(oldCount);
    await refresh(page, profile);
    await oracle.evaluate(() =>
      (window as unknown as OracleWindow).select89RenderOracle.rich(true),
    );
    await compare(page, oracle, profile, actual, "new-Alert-resource-success");
    await Promise.all(assetReads);
    expect(
      assetResponses.some((response) => response.status === 200 && Boolean(response.body)),
    ).toBe(true);
    await expect(page.locator('[data-antgo-component="alert"]')).not.toHaveCount(0);
    expect(
      await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((entry) => /\/alert-[^/]+\.css$/.test(entry.name)),
      ),
    ).toBe(true);
    phase("new resource success").status = "passed";
    phase("new resource parent Region").status = "running";
    await parentRegion(page, oracle, profile);
    await compare(page, oracle, profile, actual, "new-resource-parent-region");
    for (const side of [page, oracle])
      await expect(side.locator(child)).toHaveValue("transaction draft");
    phase("new resource parent Region").status = "passed";
    phase("new focus intent cancels pending child restoration").status = "running";
    const requestStart = transport.length,
      callsBefore = (await audit(page, profile)).calls.length,
      region = page.locator(`#${idOf(profile)}-region`),
      revisionBefore = Number(await region.getAttribute("data-antgo-revision"));
    focusIntent = { requestStart, callsBefore, revisionBefore };
    await control(page, profile, { hold: true });
    await page.locator(`#${idOf(profile)}-region-refresh`).dispatchEvent("click");
    await expect(region).toHaveAttribute("data-antgo-revision", String(revisionBefore + 1));
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89RenderOracle.refresh());
    await expect
      .poll(async () => (await audit(page, profile)).calls.length)
      .toBeGreaterThan(callsBefore);
    expect((await audit(page, profile)).held).toBe(true);
    await expect
      .poll(() =>
        transport
          .slice(requestStart)
          .some((call) => call.role === "window" && call.status === null && !call.failed),
      )
      .toBe(true);
    focusIntent.revisionAfter = revisionBefore + 1;
    focusIntent.heldRequests = transport.slice(requestStart);
    // The new header already exists, while the old focused Go child is absent
    // until its real window response arrives. This focusin is a newer intent.
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(profile)}`).focus();
      await expect(side.locator(`#${idOf(profile)}`)).toBeFocused();
    }
    focusIntent.selectedFocus = {
      go: await page.evaluate(() => document.activeElement?.id),
      native: await oracle.evaluate(() => document.activeElement?.id),
    };
    await control(page, profile, { release: true });
    await compare(page, oracle, profile, actual, "new-focus-intent-before-late-Go-body");
    const delivered = transport.slice(requestStart).filter((call) => call.role === "window");
    expect(delivered.length).toBeGreaterThan(0);
    expect(delivered.every((call) => call.status === 200 && !call.failed)).toBe(true);
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${idOf(profile)}`)).toBeFocused();
      await expect(side.locator(child)).not.toBeFocused();
      await expect(side.locator(child)).toHaveValue("transaction draft");
    }
    focusIntent.delivered = true;
    phase("new focus intent cancels pending child restoration").status = "passed";
    await healthy(page, errors, nativeErrors);
  } finally {
    for (const phase of phases) if (phase.status === "running") phase.status = "failed";
    await evidence(`${profile}-four-failure-stages-assets`, {
      transport,
      expectedFailures,
      phases,
      observedErrors: errors,
      focusIntent,
      finalStats: "not-yet-collected",
    });
    await restoreFault();
    await control(page, profile, { release: true, fail: false });
    await Promise.all(transport.reads);
    await evidence(`${profile}-four-failure-stages-assets`, {
      transport,
      expectedFailures,
      phases,
      observedErrors: errors,
      focusIntent,
      stats: await audit(page, profile),
    });
    await oracle.close();
  }
});
