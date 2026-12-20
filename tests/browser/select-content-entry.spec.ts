import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readComputed } from "../../internal/browser/shared/computed";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Base =
  | "single"
  | "multiple"
  | "responsive"
  | "values"
  | "region"
  | "group-default"
  | "group-mapped"
  | "group-filter-sort"
  | "group-virtual"
  | "group-tags"
  | "motion-region"
  | "motion-flip";
type Profile = string;
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  scrollX: number;
  scrollY: number;
  documentHeight: number;
  css: Record<string, string>;
};
type Business = { kind: string; data: unknown };
type Audit = { bodies: Record<string, number>; calls: Record<string, unknown>[] };
type SSRInput = {
  id: string;
  html: string;
  value: string;
  selection: [
    HTMLInputElement["selectionStart"],
    HTMLInputElement["selectionEnd"],
    HTMLInputElement["selectionDirection"],
  ];
};
type Oracle = Window & {
  select90Oracle: {
    events: Business[];
    calls: Record<string, unknown>[];
    mount(base: Base, profile: Profile, env: Environment): void;
    host(env: Environment): void;
    ssrInputs(ids: string[]): SSRInput[];
    refresh(): void;
    scroll(index: number): void;
  };
};
const scalarNames = [
  "nil",
  "empty-string",
  "undefined-node",
  "null-node",
  "false-node",
  "zero-node",
  "fragment",
];
const baseOf = (p: Profile) => p.replace(/-(cr|ff)$/, "") as Base;
const profileOf = (b: Base): Profile =>
  `${b}-${test.info().project.name.startsWith("firefox") ? "ff" : "cr"}`;
const idOf = (p: Profile) => `select90-${p}`;
const primaryID = (p: Profile) => idOf(p) + (baseOf(p) === "values" ? "-nil" : "");
const root = (page: Page, p: Profile, id = primaryID(p)) =>
  page.locator(".ant-select").filter({ has: page.locator(`#${id}`) });
const popup = (page: Page) => page.locator(".ant-select-dropdown:visible");
function errorsFor(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  return errors;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let n = 0; n < 2; n++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const active = (node: Element): boolean => {
          for (let current: Element | null = node; current; current = current.parentElement) {
            const style = getComputedStyle(current);
            if (style.display === "none" || style.visibility === "hidden") return false;
          }
          return true;
        };
        return [...document.querySelectorAll(".ant-select,.ant-select-dropdown")]
          .filter(active)
          .some(
            (node) =>
              [...node.querySelectorAll('[aria-busy="true"]')].some(active) ||
              node
                .getAnimations({ subtree: true })
                .some(
                  (animation) =>
                    Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                    (animation.pending || animation.playState === "running"),
                ),
          );
      }),
    )
    .toBe(false);
}
async function stats(page: Page, p: Profile): Promise<Audit> {
  const r = await page.request.get(`/audit/select90/${p}/stats`);
  expect(r.status()).toBe(200);
  return r.json();
}
async function open(page: Page, p: Profile) {
  expect(
    (await page.request.post(`/audit/select90/${p}/control`, { data: { reset: true } })).status(),
  ).toBe(204);
  const errors = errorsFor(page);
  await page.addInitScript(() => {
    const a: string[] = [];
    (window as unknown as { select90CSP: string[] }).select90CSP = a;
    document.addEventListener("securitypolicyviolation", (e) =>
      a.push(`${e.violatedDirective}:${e.blockedURI}`),
    );
  });
  const r = await page.goto(`/audit/select-content-entry?profile=${p}&csp=strict`);
  expect(r?.status()).toBe(200);
  expect(r?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
  return errors;
}
async function healthy(page: Page, errors: string[], nativeErrors: string[]) {
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const c = document.getElementById("antgo-config");
      if (!(c instanceof HTMLScriptElement) || !c.nonce) throw Error("missing nonce");
      return {
        csp: (window as unknown as { select90CSP: string[] }).select90CSP,
        inline: document.querySelectorAll("[style]").length,
        nonce: [...document.querySelectorAll("style")]
          .filter((n) => n.nonce !== c.nonce)
          .map((n) => n.id),
      };
    }),
  ).toEqual({ csp: [], inline: 0, nonce: [] });
}
function requests(page: Page, p: Profile) {
  const events: Business[] = [],
    pending = new Set<string>(),
    statuses: number[] = [],
    failures: string[] = [],
    prefix = `/events/select90/${p}/`;
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() !== "POST" || !path.startsWith(prefix)) return;
    const e = r.postDataJSON();
    events.push({ kind: path.slice(prefix.length), data: e.data });
    pending.add(e.request);
  });
  page.on("response", (r) => {
    if (r.request().method() === "POST" && new URL(r.url()).pathname.startsWith(prefix))
      statuses.push(r.status());
  });
  page.on("requestfinished", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname.startsWith(prefix))
      pending.delete(r.postDataJSON().request);
  });
  page.on("requestfailed", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname.startsWith(prefix)) {
      pending.delete(r.postDataJSON().request);
      failures.push(r.failure()?.errorText || "failed");
    }
  });
  return { events, pending, statuses, failures };
}
async function environment(page: Page, p: Profile): Promise<Environment> {
  return root(page, p).evaluate((node) => {
    const parent = node.parentElement;
    if (!parent) throw Error("missing host");
    const r = node.getBoundingClientRect(),
      s = getComputedStyle(parent),
      names = [
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "color",
        "direction",
        "letter-spacing",
        "text-align",
        "display",
        "align-items",
        "flex-direction",
        "column-gap",
        "row-gap",
      ];
    return {
      x: r.x + scrollX,
      y: r.y + scrollY,
      width: r.width,
      lang: document.documentElement.lang,
      scrollX,
      scrollY,
      documentHeight: document.documentElement.scrollHeight,
      css: Object.fromEntries(names.map((k) => [k, s.getPropertyValue(k)])),
    };
  });
}
// Only fixture inputs are repeated. antd/rc-select itself chooses placeholder
// lifetimes, filters/flattens/sorts data and computes every GroupOption/index.
const factory = [
  "const h=React.createElement,events=[],calls=[],nativeRef=React.createRef();let base,profile,changeVersion,sourceVersion='initial';",
  "function rows(){if(base==='group-virtual')return [{value:'top',label:'Top',groupOption:true},...Array.from({length:20},(_,g)=>({label:'Group '+String(g).padStart(2,'0'),options:Array.from({length:50},(_,j)=>{const n=g*50+j;return {value:'v-'+String(n).padStart(4,'0'),label:'Value '+String(n).padStart(4,'0'),groupOption:false,rank:n};})}))];",
  "if(base==='group-default'||base==='group-tags')return [{value:'top',label:'Top',groupOption:true},{label:'Group',options:[{value:'a',label:'Alpha',groupOption:false,content:'public-content',styleKey:'public-style',props:false},{value:'b',label:'Beta',groupOption:true,disabled:true}]},{label:'Empty',options:[]},{value:'tail',label:'Tail',groupOption:false}];",
  "if(base.startsWith('group-'))return [{id:'top',text:'Top',value:'literal-top',options:['public-metadata'],groupOption:true,title:'30'},{caption:'Group',title:'10',items:[{id:'a',text:'Alpha',groupOption:false,title:'20',content:'public-content',styleKey:'public-style',props:false,items:['opaque',null,{unrendered:true}]},{id:'b',text:'Beta',groupOption:true,disabled:true,title:'10'}]},{caption:'Empty',title:'20',items:[]},{id:'tail',text:'Tail',value:'literal-tail',groupOption:false,title:'40'}];",
  "const r=[{value:'a',label:'Alpha'},{value:'b',label:'Beta'},{value:'d',label:'Disabled',disabled:true}];if(base==='responsive')for(let i=0;i<5;i++)r.push({value:'extra-'+i,label:'Extra option '+i});return r;}",
  "function Placeholder({id,version,bound,setBound,checked,setChecked}){const draft={id:id+'-draft',size:'small',style:{width:'72px',pointerEvents:'auto'},'aria-label':'Placeholder draft'};if(base==='region'||base.startsWith('motion-'))draft.value='server-'+version;else draft.defaultValue='draft';return h('span',{'data-select90-placeholder':'content'},h('strong',{'data-select90-version':version},'Placeholder '+version),h(Input,draft),h(Input,{id:id+'-bound',size:'small',style:{width:'72px',pointerEvents:'auto'},'aria-label':'Placeholder model',value:bound,onChange:e=>setBound(e.target.value)}),h('span',{style:{pointerEvents:'auto'}},h(Checkbox,{id:id+'-flag',checked,onChange:e=>setChecked(e.target.checked)},'flag')));}",
  "function Choice({id,placeholder,version}){const [value,setValue]=React.useState(undefined);const p={id,ref:nativeRef,options:rows(),showSearch:{optionFilterProp:['label']},allowClear:true,virtual:base==='group-virtual'||base==='single',style:{width:base.startsWith('motion-')&&version==='refresh'?'280px':'320px',maxWidth:'100%'},value,placeholder,onChange:(value,option)=>{events.push({kind:'change',data:{value:computedValue(value),option:computedValue(option)}});setValue(value);},onSelect:(value,option)=>events.push({kind:'select',data:{value:computedValue(value),option:computedValue(option)}}),onDeselect:(value,option)=>events.push({kind:'deselect',data:{value:computedValue(value),option:computedValue(option)}}),onSearch:search=>events.push({kind:'search',data:{search}}),onClear:()=>events.push({kind:'clear',data:{}})};",
  "if(['multiple','responsive','group-tags'].includes(base))p.mode='multiple';if(base==='responsive')p.maxTagCount='responsive';if(base==='group-tags'){p.mode='tags';p.showSearch={filterOption:false};}if(['group-mapped','group-filter-sort'].includes(base)){p.fieldNames={value:'id',label:'text',options:'items',groupLabel:'caption'};p.showSearch={optionFilterProp:['text']};}if(base==='group-filter-sort')p.filterSort=(a,b)=>Number(a.title??'')-Number(b.title??'');if(base==='group-virtual')p.listHeight=128;",
  "if(base.startsWith('group-'))p.optionRender=(item,info)=>{calls.push({value:computedValue(item.value),key:computedValue(item.key),title:computedValue(item.data.title),option:computedValue(item.data),index:info.index,disabled:!!item.data.disabled,groupOption:!!item.groupOption});return h('span',{'data-select90-option':String(item.value),'data-select90-index':info.index,'data-select90-group':String(!!item.groupOption)},h('strong',null,item.label),h('small',null,' #'+info.index+' '+!!item.groupOption));};return h(Select,p);}",
  "function View(){const [version,setVersion]=React.useState('initial'),[bound,setBound]=React.useState('bound'),[checked,setChecked]=React.useState(false);sourceVersion=version;changeVersion=setVersion;const id='select90-'+profile;let body;if(base==='values'){const values=[['nil',null],['empty-string',''],['undefined-node',undefined],['null-node',null],['false-node',false],['zero-node',0],['fragment',h(React.Fragment,null,'Fragment ',h('strong',null,'0'))]];body=h(React.Fragment,null,...values.map(([name,value])=>h('div',{key:name,'data-select90-scalar':name},h(Choice,{id:id+'-'+name,placeholder:value}))));}else body=h('div',{'data-select90-owner':version},h(Choice,{id,version,placeholder:base.startsWith('group-')?undefined:h(Placeholder,{id,version,bound,setBound,checked,setChecked})}),base.startsWith('group-')?null:h(Input,{id:id+'-mirror',readOnly:true,value:bound,style:{width:'120px'}}),base.startsWith('group-')?null:h(Checkbox,{id:id+'-mirror-flag',checked,onChange:e=>setChecked(e.target.checked)},'model'));return h(ConfigProvider,{locale:zhCN,wave:{disabled:true},theme:{hashed:base.startsWith('motion-'),cssVar:{prefix:'ant',key:'select90-native'}}},body);}",
  "let rr;function host(env){const holder=document.getElementById('holder');document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';Object.assign(holder.style,env.css,{position:'absolute',left:'0px',top:'0px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);const r=holder.querySelector('.ant-select')?.getBoundingClientRect();holder.style.left=(env.x-(r?r.x+scrollX:0))+'px';holder.style.top=(env.y-(r?r.y+scrollY:0))+'px';}",
  "globalThis.select90Oracle={events,calls,host,ssrInputs(ids){return ids.map(id=>{const props={id,size:'small',style:{width:'72px',pointerEvents:'auto'}};if(id==='select90-'+profile+'-draft'){if(base==='region'||base.startsWith('motion-'))props.value='server-'+sourceVersion;else props.defaultValue='draft';}else if(id==='select90-'+profile+'-bound')props.value='bound';else throw Error('unknown SSR source Input');const html=renderToString(h(ConfigProvider,{locale:zhCN,wave:{disabled:true},theme:{hashed:base.startsWith('motion-'),cssVar:{prefix:'ant',key:'select90-native'}}},h(Input,props)));const node=new DOMParser().parseFromString(html,'text/html').getElementById(id);if(!(node instanceof HTMLInputElement))throw Error('native SSR Input absent');return {id,html,value:node.value,selection:[node.selectionStart,node.selectionEnd,node.selectionDirection]};});},mount(b,p,e){base=b;profile=p;host(e);rr=createRoot(document.getElementById('holder'));flushSync(()=>rr.render(h(View)));},refresh(){flushSync(()=>changeVersion('refresh'));},scroll(index){nativeRef.current.scrollTo({index,align:'top'});}};",
].join("\n");
let bundle: Promise<string> | undefined;
async function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [n, v] of [
    ["antd", "6.7.4"],
    ["@rc-component/select", "1.12.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${n}/package.json`).version).toBe(v);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents:
        "import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Select,ConfigProvider,Input,Checkbox}from'antd';import{renderToString}from'react-dom/server.browser';import zhCN from'antd/locale/zh_CN';import{computedValue}from'../../internal/browser/shared/computed.ts';\n" +
        factory,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((r) => {
    const code = r.outputFiles[0]?.text;
    if (!code) throw Error("missing native bundle");
    return code;
  });
  return bundle;
}
async function native(page: Page, b: Base, p: Profile, env: Environment) {
  const errors = errorsFor(page);
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body><button id="select90-outside" type="button" style="position:fixed;bottom:16px;right:16px;z-index:10">outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ b, p, env }) => (window as unknown as Oracle).select90Oracle.mount(b, p, env),
    { b, p, env },
  );
  await settle(page);
  return errors;
}
async function show(page: Page, p: Profile, touch = false) {
  const i = page.locator(`#${primaryID(p)}`);
  if ((await i.getAttribute("aria-expanded")) !== "true") {
    if (touch) await i.tap();
    else {
      // Interactive placeholder children can cover the input's pointer center.
      await i.focus();
      await i.press("ArrowDown");
    }
  }
  await expect(i).toHaveAttribute("aria-expanded", "true");
  await settle(page);
}
async function choose(page: Page, p: Profile, label: string, touch = false) {
  await show(page, p, touch);
  const rows = popup(page).locator(".ant-select-item-option");
  const row = rows.filter({
    has: page.locator(".ant-select-item-option-content", { hasText: label }),
  });
  if (touch) await row.tap();
  else await row.click();
  await settle(page);
}
async function clear(page: Page, p: Profile, touch = false) {
  const b = root(page, p).locator(".ant-select-clear");
  if (touch) await b.tap();
  else await b.click();
  await settle(page);
}
async function view(page: Page, p: Profile, id = primaryID(p)) {
  return page.locator(`#${id}`).evaluate((input) => {
    const r = input.closest(".ant-select");
    if (!r || !(input instanceof HTMLInputElement)) throw Error("missing Select");
    const ph = r.querySelector(".ant-select-placeholder"),
      menu = [...document.querySelectorAll(".ant-select-dropdown")].find(
        (n) => n.getClientRects().length && getComputedStyle(n).visibility !== "hidden",
      );
    return {
      search: input.value,
      expanded: input.getAttribute("aria-expanded"),
      placeholder: ph
        ? {
            text: ph.textContent,
            elementChildren: ph.children.length,
            visibility: getComputedStyle(ph).visibility,
          }
        : null,
      content: r.querySelector(".ant-select-content")?.textContent,
      inputs: [...r.querySelectorAll<HTMLInputElement>(".ant-input")].map((n) => ({
        id: n.id,
        value: n.value,
        focused: document.activeElement === n,
        selection: [n.selectionStart, n.selectionEnd, n.selectionDirection],
      })),
      checks: [...r.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map((n) => ({
        id: n.id,
        checked: n.checked,
      })),
      mirror:
        (document.getElementById(`${input.id}-mirror`) as HTMLInputElement | null)?.value ?? null,
      mirrorChecked:
        (document.getElementById(`${input.id}-mirror-flag`) as HTMLInputElement | null)?.checked ??
        null,
      groups: menu
        ? [...menu.querySelectorAll(".ant-select-item-group")].map((n) => n.textContent)
        : [],
      rows: menu
        ? [...menu.querySelectorAll(".ant-select-item-option")].map((n) => ({
            text: n.textContent,
            selected: n.getAttribute("aria-selected"),
            disabled: n.getAttribute("aria-disabled"),
            grouped: n.classList.contains("ant-select-item-option-grouped"),
            rendered: [...n.querySelectorAll("[data-select90-option]")].map((x) =>
              Object.fromEntries(
                [...x.attributes]
                  .filter((a) => a.name.startsWith("data-select90-"))
                  .map((a) => [a.name, a.value]),
              ),
            ),
          }))
        : [],
    };
  });
}
async function styles(page: Page, p: Profile, id = primaryID(p), includeHiddenPopup = false) {
  return page.locator(`#${id}`).evaluate((input, includeHiddenPopup) => {
    const r = input.closest(".ant-select");
    if (!r) throw Error("missing style root");
    const menus = [...document.querySelectorAll(".ant-select-dropdown")].filter(
      (n) =>
        includeHiddenPopup ||
        (n.getClientRects().length && getComputedStyle(n).visibility !== "hidden"),
    );
    const parts: Record<string, Element[]> = {
      root: [r],
      input: [input],
      content: [...r.querySelectorAll(".ant-select-content")],
      placeholder: [...r.querySelectorAll(".ant-select-placeholder")],
      placeholderNodes: [...r.querySelectorAll(".ant-select-placeholder *")],
      selection: [...r.querySelectorAll(".ant-select-selection-item")],
      popup: menus,
      rows: menus.flatMap((m) => [...m.querySelectorAll(".ant-select-item")]),
    };
    const declaredCustomProperties = new Set<string>();
    const visitedSheets = new Set<CSSStyleSheet>();
    const collectRules = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if ("style" in rule && rule.style instanceof CSSStyleDeclaration)
          for (const name of Array.from(rule.style))
            if (name.startsWith("--")) declaredCustomProperties.add(name);
        if ("cssRules" in rule) collectRules((rule as CSSGroupingRule).cssRules);
        if (rule instanceof CSSImportRule && rule.styleSheet) collectSheet(rule.styleSheet);
      }
    };
    const collectSheet = (sheet: CSSStyleSheet) => {
      if (visitedSheets.has(sheet)) return;
      visitedSheets.add(sheet);
      collectRules(sheet.cssRules);
    };
    for (const sheet of Array.from(document.styleSheets)) collectSheet(sheet);
    const css = (node: Element, pseudo: string | null = null) => {
      const s = getComputedStyle(node, pseudo);
      const values = Object.fromEntries(Array.from(s).map((k) => [k, s.getPropertyValue(k)]));
      for (const name of declaredCustomProperties) {
        const value = s.getPropertyValue(name);
        if (value !== "") values[name] = value;
      }
      return values;
    };
    const result = Object.fromEntries(
      Object.entries(parts).map(([part, nodes]) => [
        part,
        nodes.map((n) => {
          const b = n.getBoundingClientRect();
          return {
            tag: n.tagName,
            rect: { x: b.x, y: b.y, width: b.width, height: b.height },
            clientWidth: n.clientWidth,
            clientHeight: n.clientHeight,
            scrollWidth: n.scrollWidth,
            scrollHeight: n.scrollHeight,
            css: css(n),
            before: css(n, "::before"),
            after: css(n, "::after"),
          };
        }),
      ]),
    );
    const shared = new Map<string, Record<string, string>>();
    for (const nodes of Object.values(result))
      for (const node of nodes)
        for (const role of ["css", "before", "after"] as const) {
          const v = node[role],
            k = JSON.stringify(v),
            old = shared.get(k);
          if (old) node[role] = old;
          else shared.set(k, v);
        }
    return result;
  }, includeHiddenPopup);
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
function comparable(
  actual: Awaited<ReturnType<typeof styles>>,
  expected: Awaited<ReturnType<typeof styles>>,
) {
  const copy = structuredClone(actual),
    extras: { part: string; index: number; role: string; extra: string[]; allowed: string[] }[] =
      [];
  for (const [part, nodes] of Object.entries(actual))
    for (const [index, node] of nodes.entries())
      for (const role of ["css", "before", "after"] as const) {
        const native = expected[part]?.[index],
          target = copy[part]?.[index];
        if (!native || !target) continue;
        const extra = Object.keys(node[role])
          .filter((k) => !Object.hasOwn(native[role], k))
          .sort();
        if (extra.length) {
          const allowed = inputExtras.filter((k) => !Object.hasOwn(native[role], k)).sort();
          extras.push({ part, index, role, extra, allowed });
          for (const k of allowed) delete target[role][k];
        }
      }
  return { copy, extras };
}
const lifecycleAudit = new Map<string, unknown[]>();
test.afterEach(async () => {
  const records = lifecycleAudit.get(test.info().testId);
  if (!records) return;
  const file = test.info().outputPath("native-SSR-source-input-ranges.json");
  await writeFile(file, JSON.stringify(records, null, 2));
  await test
    .info()
    .attach("SSR source range lifecycle", { path: file, contentType: "application/json" });
  lifecycleAudit.delete(test.info().testId);
});
const sourceIDs = (profile: Profile, ...roles: ("draft" | "bound")[]) =>
  roles.map((role) => `${idOf(profile)}-${role}`);
async function compare(
  page: Page,
  oracle: Page,
  p: Profile,
  ledger: ReturnType<typeof requests>,
  stage: string,
  options: { id?: string; ssrInputs?: string[]; motion?: "paused" | "settled" } = {},
) {
  const id = options.id ?? primaryID(p);
  if (options.motion !== "paused") await settle(page);
  if (!options.motion) {
    const env = await environment(page, p);
    await oracle.evaluate((e) => (window as unknown as Oracle).select90Oracle.host(e), env);
  }
  if (options.motion !== "paused") await settle(oracle);
  const actual = await view(page, p, id),
    expected = await view(oracle, p, id),
    comparableExpected = structuredClone(expected),
    rawStyles = await styles(page, p, id, !!options.motion),
    nativeStyles = await styles(oracle, p, id, !!options.motion),
    normalized = comparable(rawStyles, nativeStyles);
  const sources = await oracle.evaluate(
    (ids) => (window as unknown as Oracle).select90Oracle.ssrInputs(ids),
    options.ssrInputs ?? [],
  );
  const rangeChecks = sources.map((source) => ({
    source,
    go: actual.inputs.find((input) => input.id === source.id),
    csr: expected.inputs.find((input) => input.id === source.id),
  }));
  let lifecycleMismatch = false;
  if (rangeChecks.length) {
    const record = { stage, explicitlyPristineSourceIDs: options.ssrInputs, rangeChecks };
    const records = lifecycleAudit.get(test.info().testId) ?? [];
    records.push(record);
    lifecycleAudit.set(test.info().testId, records);
  }
  for (const { source, go, csr } of rangeChecks) {
    const target = comparableExpected.inputs.find((input) => input.id === source.id);
    const csrRange = [source.value.length, source.value.length, source.selection[2]];
    if (
      !go ||
      !csr ||
      !target ||
      go.focused ||
      csr.focused ||
      go.value !== source.value ||
      csr.value !== source.value ||
      !isDeepStrictEqual(go.selection, source.selection) ||
      !isDeepStrictEqual(csr.selection, csrRange)
    )
      lifecycleMismatch = true;
    if (target) target.selection = source.selection;
  }
  const events = await oracle.evaluate(() => (window as unknown as Oracle).select90Oracle.events);
  await expect.poll(() => ledger.events.length).toBe(events.length);
  await expect.poll(() => ledger.pending.size).toBe(0);
  expect(ledger.events).toEqual(events);
  expect(ledger.failures).toEqual([]);
  expect(ledger.statuses.every((status) => status === 200)).toBe(true);
  if (
    lifecycleMismatch ||
    !isDeepStrictEqual(actual, comparableExpected) ||
    !isDeepStrictEqual(normalized.copy, nativeStyles) ||
    normalized.extras.some((entry) => !isDeepStrictEqual(entry.extra, entry.allowed))
  ) {
    const file = test.info().outputPath(`${stage}.json`);
    await writeFile(
      file,
      JSON.stringify(
        {
          actual,
          expected,
          comparableExpected,
          rangeChecks,
          rawStyles,
          nativeStyles,
          inputExtras: normalized.extras,
        },
        null,
        2,
      ),
    );
    await test.info().attach(stage, { path: file, contentType: "application/json" });
  }
  for (const { source, go, csr } of rangeChecks) {
    expect(go, `${stage} parsed SSR source Input`).toBeDefined();
    expect(csr, `${stage} native CSR Input`).toBeDefined();
    if (!go || !csr) throw Error("declared source Input absent");
    expect(go.focused, `${source.id} source has not been interacted with`).toBe(false);
    expect(csr.focused).toBe(false);
    expect(go.value).toBe(source.value);
    expect(csr.value).toBe(source.value);
    expect(go.selection, "native productionSSR parsed range").toEqual(source.selection);
    expect(csr.selection, "separate native CSR initial range").toEqual([
      source.value.length,
      source.value.length,
      source.selection[2],
    ]);
  }
  expect(actual, stage).toEqual(comparableExpected);
  for (const entry of normalized.extras)
    expect(entry.extra, "exact known Input implementation extras").toEqual(entry.allowed);
  expect(normalized.copy, `${stage} complete CSS/pseudo/geometry`).toEqual(nativeStyles);
}
async function probeNode(page: Page, p: Profile) {
  await page.evaluate((id) => {
    (window as unknown as { select90Old: Node | null }).select90Old = document.getElementById(
      `${id}-draft`,
    );
  }, idOf(p));
}
async function nodeIdentity(page: Page, p: Profile) {
  return page.evaluate((id) => {
    const old = (window as unknown as { select90Old: Node | null }).select90Old;
    return {
      same: old === document.getElementById(`${id}-draft`),
      oldConnected: old?.isConnected ?? false,
      current: !!document.getElementById(`${id}-draft`),
    };
  }, idOf(p));
}
async function localDraft(page: Page, p: Profile) {
  await page.locator(`#${idOf(p)}-draft`).click();
  await page.locator(`#${idOf(p)}-draft`).fill("local draft");
  await page.locator(`#${idOf(p)}-bound`).fill("shared model");
  await page.locator(`#${idOf(p)}-flag`).check();
  await expect(page.locator(`#${idOf(p)}-mirror`)).toHaveValue("shared model");
  await expect(page.locator(`#${idOf(p)}-mirror-flag`)).toBeChecked();
}
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
async function metadata(page: Page, oracle: Page, p: Profile, stage: string) {
  const actual = (await stats(page, p)).calls,
    expected = await oracle.evaluate(() => (window as unknown as Oracle).select90Oracle.calls);
  const unique = (entries: Record<string, unknown>[]) =>
    [...new Set(entries.map(canonical))].sort();
  const f = test.info().outputPath(`${stage}-callbacks.json`);
  await writeFile(f, JSON.stringify({ actual, expected }, null, 2));
  await test.info().attach(`${stage} callbacks`, { path: f, contentType: "application/json" });
  expect(unique(actual), `${stage} raw Option and trusted GroupOption`).toEqual(unique(expected));
  expect(
    actual.every((c) => (c.value as { kind: string }).kind !== "undefined"),
    "headers never invoke Option",
  ).toBe(true);
}

for (const base of ["single", "multiple"] as const) {
  test(
    "Select " +
      base +
      " placeholder matches native node lifetime draft reset model persistence and one Go Render",
    async ({ page, context }) => {
      const p = profileOf(base),
        ledger = requests(page, p),
        errors = await open(page, p),
        oracle = await context.newPage();
      try {
        const nativeErrors = await native(oracle, base, p, await environment(page, p));
        expect((await stats(page, p)).bodies).toEqual({ initial: 1 });
        await compare(page, oracle, p, ledger, "initial", {
          ssrInputs: sourceIDs(p, "draft", "bound"),
        });
        for (const side of [page, oracle]) {
          await localDraft(side, p);
          await probeNode(side, p);
        }
        await compare(page, oracle, p, ledger, "real-child-interaction");
        for (const side of [page, oracle]) await side.locator(`#${idOf(p)}`).fill("a");
        await compare(page, oracle, p, ledger, "search");
        for (const side of [page, oracle]) {
          if (base === "single") {
            expect(await nodeIdentity(side, p)).toEqual({
              same: true,
              oldConnected: true,
              current: true,
            });
            await expect(root(side, p).locator(".ant-select-placeholder")).toHaveCSS(
              "visibility",
              "hidden",
            );
          } else {
            expect(await nodeIdentity(side, p)).toEqual({
              same: false,
              oldConnected: false,
              current: false,
            });
            await expect(root(side, p).locator(".ant-select-placeholder")).toHaveCount(0);
          }
        }
        for (const side of [page, oracle]) await side.locator(`#${idOf(p)}`).fill("");
        const searchSources: string[] = [];
        if (base === "multiple") searchSources.push(...sourceIDs(p, "draft"));
        await compare(page, oracle, p, ledger, "search-cleared", { ssrInputs: searchSources });
        for (const side of [page, oracle]) {
          await expect(side.locator(`#${idOf(p)}-draft`)).toHaveValue(
            base === "single" ? "local draft" : "draft",
          );
          await expect(side.locator(`#${idOf(p)}-bound`)).toHaveValue("shared model");
          await expect(side.locator(`#${idOf(p)}-flag`)).toBeChecked();
          await probeNode(side, p);
          await choose(side, p, "Alpha");
          await expect(root(side, p).locator(".ant-select-placeholder")).toHaveCount(0);
          expect((await nodeIdentity(side, p)).oldConnected).toBe(false);
        }
        await compare(page, oracle, p, ledger, "chosen");
        for (const side of [page, oracle]) await clear(side, p);
        await compare(page, oracle, p, ledger, "clear-remount", {
          ssrInputs: sourceIDs(p, "draft"),
        });
        for (const side of [page, oracle]) {
          expect(await nodeIdentity(side, p)).toEqual({
            same: false,
            oldConnected: false,
            current: true,
          });
          await expect(side.locator(`#${idOf(p)}-draft`)).toHaveValue("draft");
          await expect(side.locator(`#${idOf(p)}-bound`)).toHaveValue("shared model");
          await expect(side.locator(`#${idOf(p)}-flag`)).toBeChecked();
          await choose(side, p, "Beta");
        }
        await compare(page, oracle, p, ledger, "choose-again");
        expect((await stats(page, p)).bodies).toEqual({ initial: 1 });
        await healthy(page, errors, nativeErrors);
      } finally {
        await oracle.close();
      }
    },
  );
}
test("Select placeholder nil null false zero empty string and fragment retain the native empty container", async ({
  page,
  context,
}) => {
  const p = profileOf("values"),
    ledger = requests(page, p),
    errors = await open(page, p),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, "values", p, await environment(page, p));
    for (const name of scalarNames) {
      const id = `${idOf(p)}-${name}`;
      await compare(page, oracle, p, ledger, `scalar-${name}`, { id });
      await expect(root(page, p, id).locator(".ant-select-placeholder")).toHaveCount(1);
      let expected = "";
      if (name === "zero-node") expected = "0";
      else if (name === "fragment") expected = "Fragment 0";
      await expect(root(page, p, id).locator(".ant-select-placeholder")).toHaveText(expected);
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});
test.describe("Select placeholder responsive touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 });
  test("Select responsive placeholder survives real tap selection overflow and clear at390px", async ({
    page,
    context,
  }) => {
    const p = profileOf("responsive"),
      ledger = requests(page, p),
      errors = await open(page, p),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, "responsive", p, await environment(page, p));
      await compare(page, oracle, p, ledger, "responsive-empty", {
        ssrInputs: sourceIDs(p, "draft", "bound"),
      });
      for (const label of ["Alpha", "Beta", "Extra option 0", "Extra option 1", "Extra option 2"])
        for (const side of [page, oracle]) await choose(side, p, label, true);
      await compare(page, oracle, p, ledger, "responsive-rest");
      await expect(root(page, p).locator(".ant-select-content-item-rest")).toBeVisible();
      for (const side of [page, oracle]) await clear(side, p, true);
      await compare(page, oracle, p, ledger, "responsive-clear", {
        ssrInputs: sourceIDs(p, "draft", "bound"),
      });
      expect(
        await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          viewport: innerWidth,
          scale: visualViewport?.scale,
        })),
      ).toEqual({ width: 390, viewport: 390, scale: 1 });
      expect((await stats(page, p)).bodies).toEqual({ initial: 1 });
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
});

for (const base of ["group-default", "group-mapped", "group-filter-sort", "group-tags"] as const) {
  test(
    "Select " +
      base +
      " exposes trusted GroupOption independently of raw metadata and filtered flat indices",
    async ({ page, context }) => {
      const p = profileOf(base),
        ledger = requests(page, p),
        errors = await open(page, p),
        oracle = await context.newPage();
      try {
        const nativeErrors = await native(oracle, base, p, await environment(page, p));
        expect((await stats(page, p)).calls).toEqual([]);
        for (const side of [page, oracle]) await show(side, p);
        await compare(page, oracle, p, ledger, "group-open");
        await metadata(page, oracle, p, "group-open");
        const raw = (await stats(page, p)).calls;
        const top = raw.find((c) => readComputed(c.value) === "top"),
          alpha = raw.find((c) => readComputed(c.value) === "a");
        expect(top).toBeDefined();
        expect(alpha).toBeDefined();
        if (!top || !alpha) throw Error("missing real option callback");
        expect(top.groupOption).toBe(false);
        expect((readComputed(top.option) as Record<string, unknown>).groupOption).toBe(true);
        expect(alpha.groupOption).toBe(true);
        expect((readComputed(alpha.option) as Record<string, unknown>).groupOption).toBe(false);
        // rc sorter recurses literal options, not the mapped items field.
        let alphaIndex = 2;
        if (base === "group-filter-sort") alphaIndex = 1;
        expect(alpha.index).toBe(alphaIndex);
        expect(
          await popup(page)
            .locator('[data-select90-option="top"]')
            .getAttribute("data-select90-group"),
        ).toBe("false");
        for (const side of [page, oracle])
          await side.locator(`#${idOf(p)}`).fill(base === "group-tags" ? "Fresh tag" : "a");
        await compare(page, oracle, p, ledger, "group-search");
        await metadata(page, oracle, p, "group-search");
        if (base === "group-tags") {
          for (const side of [page, oracle]) {
            await expect(popup(side).locator('[data-select90-option="Fresh tag"]')).toHaveAttribute(
              "data-select90-group",
              "false",
            );
            await side.locator(`#${idOf(p)}`).press("Enter");
          }
          await compare(page, oracle, p, ledger, "synthetic-selected");
          await metadata(page, oracle, p, "synthetic-selected");
        } else {
          for (const side of [page, oracle]) await choose(side, p, "Alpha");
          await compare(page, oracle, p, ledger, "group-chosen");
          await metadata(page, oracle, p, "group-chosen");
        }
        await healthy(page, errors, nativeErrors);
      } finally {
        await oracle.close();
      }
    },
  );
}
test("Select grouped virtual1000 exposes only the real window and preserves trusted paths after filtering", async ({
  page,
  context,
}) => {
  const p = profileOf("group-virtual"),
    ledger = requests(page, p),
    errors = await open(page, p),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, "group-virtual", p, await environment(page, p));
    expect((await stats(page, p)).bodies).toEqual({});
    for (const side of [page, oracle]) await show(side, p);
    await compare(page, oracle, p, ledger, "virtual-initial");
    await metadata(page, oracle, p, "virtual-initial");
    const first = await stats(page, p),
      mounted = await popup(page).locator("[data-select90-option]").count();
    expect(first.calls.length).toBe(mounted);
    expect(first.bodies.option).toBe(mounted);
    expect(mounted).toBeLessThan(1000);
    await page.locator(`#${idOf(p)}-scroll`).click();
    // The public control is outside Select; mirror its trusted outside click
    // before calling the locked native Ref, then reopen both for window checks.
    await oracle.locator("#select90-outside").click();
    await oracle.evaluate(() => (window as unknown as Oracle).select90Oracle.scroll(520));
    for (const side of [page, oracle]) await show(side, p);
    await compare(page, oracle, p, ledger, "virtual-scrolled");
    await metadata(page, oracle, p, "virtual-scrolled");
    for (const side of [page, oracle]) await side.locator(`#${idOf(p)}`).fill("Value 0999");
    await compare(page, oracle, p, ledger, "virtual-filtered");
    await metadata(page, oracle, p, "virtual-filtered");
    await expect(popup(page).locator('[data-select90-option="v-0999"]')).toHaveAttribute(
      "data-select90-group",
      "true",
    );
    await expect(popup(page).locator('[data-select90-option="v-0999"]')).toHaveAttribute(
      "data-select90-index",
      "1",
    );
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});
async function digest(page: Page, p: Profile) {
  return page.evaluate((id) => {
    const region = document.getElementById(`${id}-region`);
    if (!region) throw Error("missing Region");
    return {
      html: region.innerHTML,
      revision: region.dataset.antgoRevision,
      inputs: [...region.querySelectorAll<HTMLInputElement>("input")].map((n) => ({
        id: n.id,
        value: n.value,
        checked: n.checked,
        selection: [n.selectionStart, n.selectionEnd, n.selectionDirection],
      })),
      focus: document.activeElement?.id,
      styles: [...document.head.querySelectorAll("style")].map((n) => ({
        id: n.id,
        type: n.type,
        nonce: n.nonce,
        text: n.textContent,
      })),
      links: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((n) => ({
        href: n.href,
        integrity: n.integrity,
        nonce: n.nonce,
      })),
      theme: [...region.querySelectorAll<HTMLElement>("[data-antgo-theme]")].map((n) => [
        n.id,
        n.dataset.antgoTheme,
      ]),
    };
  }, idOf(p));
}
type FailureBody = Window & {
  select90FailBody?: {
    status: number;
    body: { request: string; fragments: unknown[]; operations: unknown[]; resources: unknown[] };
    readAt: number;
  };
  select90RestoreJSON?: () => void;
};
test("Select placeholder Region uses new props and atomically rolls back a real new resource failure with models and focus", async ({
  page,
  context,
}) => {
  const p = profileOf("region"),
    ledger = requests(page, p),
    errors = await open(page, p),
    oracle = await context.newPage();
  const assetFailures: string[] = [],
    assetResponses: { url: string; status: number; body: string; error?: string }[] = [],
    reads: Promise<void>[] = [];
  try {
    const nativeErrors = await native(oracle, "region", p, await environment(page, p));
    await compare(page, oracle, p, ledger, "region-initial", {
      ssrInputs: sourceIDs(p, "draft", "bound"),
    });
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(p)}-bound`).fill("region model");
      await side.locator(`#${idOf(p)}-flag`).check();
      await side.locator(`#${idOf(p)}-bound`).focus();
      await side
        .locator(`#${idOf(p)}-bound`)
        .evaluate((n) => (n as HTMLInputElement).setSelectionRange(1, 5, "backward"));
    }
    const region = page.locator(`#${idOf(p)}-region`),
      revision = Number(await region.getAttribute("data-antgo-revision"));
    // Programmatic Region update preserves the child focus/selection being tested.
    await page.locator(`#${idOf(p)}-refresh`).dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as Oracle).select90Oracle.refresh());
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
    await compare(page, oracle, p, ledger, "region-new-props", {
      ssrInputs: sourceIDs(p, "draft"),
    });
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${idOf(p)}-draft`)).toHaveValue("server-refresh");
      await expect(side.locator(`#${idOf(p)}-bound`)).toHaveValue("region model");
      await expect(side.locator(`#${idOf(p)}-bound`)).toBeFocused();
      await expect(side.locator(`#${idOf(p)}-flag`)).toBeChecked();
      await expect(root(side, p).locator("[data-select90-version]")).toHaveAttribute(
        "data-select90-version",
        "refresh",
      );
    }
    expect((await stats(page, p)).bodies).toEqual({ initial: 1, refresh: 1 });
    expect(await page.locator('link[rel="stylesheet"][href*="/alert-"]').count()).toBe(0);
    const failPath = `/actions/select90/${p}/fail`;
    await page.evaluate((path) => {
      const descriptor = Object.getOwnPropertyDescriptor(Response.prototype, "json");
      if (!descriptor || typeof descriptor.value !== "function")
        throw Error("missing Response.json");
      const original = descriptor.value;
      const global = window as unknown as FailureBody;
      global.select90RestoreJSON = () => {
        Object.defineProperty(Response.prototype, "json", descriptor);
        const current = Object.getOwnPropertyDescriptor(Response.prototype, "json");
        if (
          !current ||
          current.value !== original ||
          current.writable !== descriptor.writable ||
          current.enumerable !== descriptor.enumerable ||
          current.configurable !== descriptor.configurable
        )
          throw Error("Response.json descriptor not restored");
      };
      Object.defineProperty(Response.prototype, "json", {
        ...descriptor,
        value: function (this: Response, ...args: []) {
          const result = Reflect.apply(original, this, args) as Promise<unknown>;
          if (new URL(this.url).pathname !== path) return result;
          return result.then((body) => {
            global.select90FailBody = {
              status: this.status,
              body: body as NonNullable<FailureBody["select90FailBody"]>["body"],
              readAt: performance.now(),
            };
            return body;
          });
        },
      });
    }, failPath);
    page.on("response", (response) => {
      if (!/\/alert-[^/]+\.css$/.test(new URL(response.url()).pathname)) return;
      const entry = {
        url: response.url(),
        status: response.status(),
        body: "",
        error: undefined as string | undefined,
      };
      assetResponses.push(entry);
      reads.push(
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
    await page.route("**/alert-*.css", async (route) => {
      assetFailures.push(route.request().url());
      await route.fulfill({
        status: 503,
        contentType: "text/css",
        body: "select90 deliberate asset failure",
      });
    });
    const before = await digest(page, p),
      errorStart = errors.length;
    // Keep the same focused child and selection across this rejected Region update.
    await page.locator(`#${idOf(p)}-fail`).dispatchEvent("click");
    await expect
      .poll(() => page.evaluate(() => (window as unknown as FailureBody).select90FailBody?.status))
      .toBe(200);
    await expect
      .poll(() =>
        errors.slice(errorStart).some((e) => /antgo: stylesheet failed to load(?:\n|$)/.test(e)),
      )
      .toBe(true);
    await expect.poll(() => assetResponses.length).toBe(assetFailures.length);
    await Promise.all(reads);
    expect(assetFailures.length).toBeGreaterThan(0);
    expect(
      assetResponses.every(
        (r) =>
          r.status === 503 &&
          r.body === "select90 deliberate asset failure" &&
          r.error === undefined,
      ),
    ).toBe(true);
    expect(
      errors
        .slice(errorStart)
        .every(
          (e) =>
            /antgo: stylesheet failed to load(?:\n|$)/.test(e) ||
            e ===
              "Failed to load resource: the server responded with a status of 503 (Service Unavailable)",
        ),
    ).toBe(true);
    const responseBody = await page.evaluate(
      () => (window as unknown as FailureBody).select90FailBody,
    );
    expect(responseBody?.readAt).toEqual(expect.any(Number));
    expect(responseBody?.body.fragments).toHaveLength(1);
    expect(responseBody?.body.operations.length).toBeGreaterThan(0);
    expect(responseBody?.body.resources.length).toBeGreaterThan(0);
    expect(
      await digest(page, p),
      "whole prior DOM models theme style resources and focus remain",
    ).toEqual(before);
    expect(await page.locator('[data-antgo-component="alert"]').count()).toBe(0);
    const proof = test.info().outputPath("region-resource-failure.json");
    await writeFile(
      proof,
      JSON.stringify(
        {
          before,
          responseBody,
          assetFailures,
          assetResponses,
          errors: errors.slice(errorStart),
          after: await digest(page, p),
        },
        null,
        2,
      ),
    );
    await test.info().attach("real resource failure and rollback", {
      path: proof,
      contentType: "application/json",
    });
    errors.splice(errorStart);
    await page.unroute("**/alert-*.css");
    await page.evaluate(() => {
      (window as unknown as FailureBody).select90RestoreJSON?.();
    });
    await compare(page, oracle, p, ledger, "region-rollback", { ssrInputs: sourceIDs(p, "draft") });
    for (const side of [page, oracle])
      await side.locator(`#${idOf(p)}-bound`).fill("after rollback");
    await compare(page, oracle, p, ledger, "region-still-interactive", {
      ssrInputs: sourceIDs(p, "draft"),
    });
    expect((await stats(page, p)).bodies).toEqual({ initial: 1, refresh: 1, fail: 1 });
    await healthy(page, errors, nativeErrors);
  } finally {
    await page.evaluate(() => (window as unknown as FailureBody).select90RestoreJSON?.());
    await page.unroute("**/alert-*.css");
    await oracle.close();
  }
});

type MotionPage = Window & {
  select90Width?: {
    stop: () => void;
    previous: Element;
    root?: Element;
    animation?: CSSTransition;
    error?: string;
  };
  select90Motion?: {
    observer: MutationObserver;
    animation?: CSSAnimation;
    error?: string;
  };
};
async function armMotionPause(page: Page, kind: "in" | "leave") {
  await page.evaluate((kind) => {
    const global = window as unknown as MotionPage;
    global.select90Motion?.observer.disconnect();
    const observer = new MutationObserver(() => pause());
    const state: NonNullable<MotionPage["select90Motion"]> = { observer };
    global.select90Motion = state;
    const pause = () => {
      if (state.animation || state.error) return;
      const menu = [...document.querySelectorAll(".ant-select-dropdown")].find((node) =>
        [...node.classList].some((name) =>
          kind === "leave" ? /-leave-active$/.test(name) : /-(appear|enter)-active$/.test(name),
        ),
      );
      if (!menu) return;
      const animations = menu
        .getAnimations()
        .filter(
          (animation): animation is CSSAnimation =>
            animation instanceof CSSAnimation &&
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target === menu,
        );
      if (!animations.length) return;
      const animation = animations[0],
        timing = animation.effect?.getTiming();
      if (
        animations.length !== 1 ||
        !animation ||
        !timing ||
        typeof timing.duration !== "number" ||
        !Number.isFinite(timing.duration) ||
        timing.duration <= 0 ||
        timing.delay !== 0 ||
        timing.iterations !== 1
      ) {
        state.error =
          "expected exactly one finite popup CSSAnimation with zero delay and one iteration";
        observer.disconnect();
        return;
      }
      state.animation = animation;
      observer.disconnect();
      animation.pause();
      animation.currentTime = timing.duration / 2;
    };
    observer.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden"],
    });
    pause();
  }, kind);
}
async function waitPausedMotion(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const state = (window as unknown as MotionPage).select90Motion;
        return (
          state?.error ?? (state?.animation ? "paused" : "waiting for real active CSSAnimation")
        );
      }),
    )
    .toBe("paused");
  await page.evaluate(async () => {
    const animation = (window as unknown as MotionPage).select90Motion?.animation;
    if (!animation) throw Error("missing observed CSSAnimation");
    await animation.ready;
  });
}
async function motionSnapshot(page: Page, p: Profile) {
  return root(page, p).evaluate((select) => {
    const menu = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (node) => !node.dataset.antgoSelectPopup || node.dataset.antgoSelectPopup === select.id,
    );
    if (!menu) throw Error("missing real motion popup");
    const style = getComputedStyle(menu),
      rect = (node: Element) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, bottom: r.bottom };
      },
      clocks = menu
        .getAnimations()
        .filter(
          (a): a is CSSAnimation =>
            a instanceof CSSAnimation &&
            a.effect instanceof KeyframeEffect &&
            a.effect.target === menu,
        )
        .map((a) => ({
          name: a.animationName,
          currentTime: a.currentTime,
          startTime: a.startTime,
          playState: a.playState,
          pending: a.pending,
          playbackRate: a.playbackRate,
          timing: a.effect?.getTiming(),
          computed: a.effect?.getComputedTiming(),
          keyframes: (a.effect as KeyframeEffect).getKeyframes(),
        }));
    return {
      className: menu.className,
      phase:
        /-(appear|enter|leave)-(prepare|start|active)(?:\s|$)/
          .exec(menu.className)
          ?.slice(1)
          .join("-") ?? "none",
      placement: /ant-select-dropdown-placement-(\S+)/.exec(menu.className)?.[1],
      clocks,
      rawDocumentTimelineTime: document.timeline.currentTime,
      viewport: {
        width: innerWidth,
        height: innerHeight,
        scrollX,
        scrollY,
        scale: visualViewport?.scale,
      },
      rootRect: rect(select),
      popupRect: rect(menu),
      css: Object.fromEntries(
        [
          "left",
          "right",
          "top",
          "bottom",
          "width",
          "height",
          "--arrow-x",
          "--arrow-y",
          "display",
          "transform",
          "opacity",
        ].map((k) => [k, style.getPropertyValue(k)]),
      ),
      clientWidth: menu.clientWidth,
      clientHeight: menu.clientHeight,
      scrollTop: menu.scrollTop,
      scrollLeft: menu.scrollLeft,
      source: {
        select: select.outerHTML,
        ownerVersion: select.parentElement?.getAttribute("data-select90-owner"),
        regionRevision: select.closest("[data-antgo-region]")?.getAttribute("data-antgo-revision"),
      },
    };
  });
}
async function compareMotion(
  page: Page,
  oracle: Page,
  p: Profile,
  ledger: ReturnType<typeof requests>,
  stage: string,
  mode: "paused" | "settled",
  ssrInputs: string[],
) {
  for (const side of [page, oracle]) await settle(side);
  const actual = await motionSnapshot(page, p),
    expected = await motionSnapshot(oracle, p);
  const file = test.info().outputPath(`${stage}-motion.json`);
  await writeFile(file, JSON.stringify({ actual, expected }, null, 2));
  await test
    .info()
    .attach(`${stage} actual motion and sources`, { path: file, contentType: "application/json" });
  // The initial real holder remains 320px; only Select props stretch to 280px.
  // Paused comparisons retain every CSS/geometry sample without waiting for end.
  await compare(page, oracle, p, ledger, stage, { motion: mode, ssrInputs });
  expect(actual.phase, stage).toBe(expected.phase);
  expect(actual.placement, stage).toBe(expected.placement);
  expect(actual.clocks, `${stage} actual effect clock and keyframes`).toEqual(expected.clocks);
  if (mode === "paused") {
    for (const sample of [actual, expected]) {
      expect(sample.phase).toMatch(/^(appear|enter|leave)-active$/);
      expect(sample.clocks).toHaveLength(1);
      const clock = sample.clocks[0];
      expect(clock?.playState).toBe("paused");
      expect(clock?.pending).toBe(false);
      expect(clock?.startTime).toBe(null);
      expect(typeof clock?.timing?.duration).toBe("number");
      expect(clock?.currentTime).toBe(Number(clock?.timing?.duration) / 2);
    }
  }
  return { actual, expected };
}
async function scrollMotionRoot(page: Page, p: Profile, position: "bottom" | "center") {
  await root(page, p).evaluate(async (node, position) => {
    const r = node.getBoundingClientRect(),
      documentY = r.top + scrollY;
    const desiredTop =
      position === "bottom" ? innerHeight - r.height - 8 : (innerHeight - r.height) / 2;
    scrollTo(scrollX, documentY - desiredTop);
    for (let n = 0; n < 2; n++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }, position);
}
async function finishMotionWatchers(...pages: Page[]) {
  for (const page of pages)
    await page.evaluate(() =>
      (window as unknown as MotionPage).select90Motion?.observer.disconnect(),
    );
}

async function armWidthPause(page: Page, p: Profile) {
  await page.evaluate((id) => {
    const global = window as unknown as MotionPage;
    global.select90Width?.stop();
    const previous = document.getElementById(id)?.closest(".ant-select");
    if (!previous) throw Error("missing original width owner");
    const observer = new MutationObserver(() => pause());
    const stop = () => {
      observer.disconnect();
      document.removeEventListener("transitionrun", pause, true);
    };
    const state: NonNullable<MotionPage["select90Width"]> = { previous, stop };
    global.select90Width = state;
    const pause = () => {
      if (state.animation || state.error) return;
      const root = document.getElementById(id)?.closest(".ant-select");
      if (!root?.closest('[data-select90-owner="refresh"]')) return;
      const transitions = root
        .getAnimations()
        .filter(
          (animation): animation is CSSTransition =>
            animation instanceof CSSTransition &&
            animation.transitionProperty === "width" &&
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target === root,
        );
      if (!transitions.length) return;
      const animation = transitions[0],
        timing = animation.effect?.getTiming();
      if (
        transitions.length !== 1 ||
        !timing ||
        typeof timing.duration !== "number" ||
        !Number.isFinite(timing.duration) ||
        timing.duration <= 0 ||
        timing.delay !== 0 ||
        timing.iterations !== 1
      ) {
        state.error =
          "expected one real root width CSSTransition with finite duration, zero delay and one iteration";
        stop();
        return;
      }
      state.root = root;
      state.animation = animation;
      stop();
      animation.pause();
      animation.currentTime = timing.duration / 2;
    };
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["style", "class", "data-select90-owner", "data-antgo-revision"],
    });
    // transitionrun also observes CSSOM-driven transitions with no style attribute mutation.
    document.addEventListener("transitionrun", pause, true);
    pause();
  }, primaryID(p));
}
async function widthSnapshot(page: Page, p: Profile) {
  return root(page, p).evaluate((root) => {
    const state = (window as unknown as MotionPage).select90Width;
    const clock = (animation: CSSTransition) => ({
      property: animation.transitionProperty,
      currentTime: animation.currentTime,
      startTime: animation.startTime,
      playState: animation.playState,
      pending: animation.pending,
      playbackRate: animation.playbackRate,
      timing: animation.effect?.getTiming(),
      computed: animation.effect?.getComputedTiming(),
      keyframes: (animation.effect as KeyframeEffect).getKeyframes(),
    });
    const live = root
      .getAnimations()
      .filter(
        (a): a is CSSTransition =>
          a instanceof CSSTransition &&
          a.transitionProperty === "width" &&
          a.effect instanceof KeyframeEffect &&
          a.effect.target === root,
      );
    const rect = root.getBoundingClientRect(),
      style = getComputedStyle(root);
    return {
      error: state?.error,
      nodeSameAsOriginal: state?.previous === root,
      originalConnected: state?.previous.isConnected,
      observedIsCurrent: state?.root === root,
      effectOwnsCurrent:
        state?.animation?.effect instanceof KeyframeEffect &&
        state.animation.effect.target === root,
      observedEffectIsLive: state?.animation ? live.includes(state.animation) : false,
      clock: state?.animation ? clock(state.animation) : null,
      liveClocks: live.map(clock),
      cssWidth: style.width,
      width: rect.width,
      clientWidth: root.clientWidth,
      source: root.outerHTML,
      ownerVersion: root.parentElement?.getAttribute("data-select90-owner"),
      rawDocumentTimelineTime: document.timeline.currentTime,
    };
  });
}
async function waitWidthPaused(page: Page, p: Profile, side: string) {
  try {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const state = (window as unknown as MotionPage).select90Width;
          return (
            state?.error ??
            (state?.animation ? "paused" : "waiting for current owner's real width CSSTransition")
          );
        }),
      )
      .toBe("paused");
    await page.evaluate(async () => {
      const animation = (window as unknown as MotionPage).select90Width?.animation;
      if (!animation) throw Error("missing real width CSSTransition");
      await animation.ready;
      // Deliver each document's actual ResizeObserver work at this fixed effect time.
      for (let n = 0; n < 2; n++)
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
  } catch (error) {
    const file = test.info().outputPath(`width-transition-${side}-failure.json`);
    await writeFile(file, JSON.stringify(await widthSnapshot(page, p), null, 2));
    await test.info().attach(`${side} actual width transition failure`, {
      path: file,
      contentType: "application/json",
    });
    throw error;
  }
}
async function compareWidthClock(page: Page, oracle: Page, p: Profile, stage: string) {
  const actual = await widthSnapshot(page, p),
    expected = await widthSnapshot(oracle, p);
  const file = test.info().outputPath(`${stage}-root-width.json`);
  await writeFile(file, JSON.stringify({ actual, expected }, null, 2));
  await test
    .info()
    .attach(`${stage} real root width curve`, { path: file, contentType: "application/json" });
  expect(actual.clock, `${stage} actual root width timing and keyframes`).toEqual(expected.clock);
  for (const sample of [actual, expected]) {
    expect(sample.error).toBeUndefined();
    expect(sample.ownerVersion).toBe("refresh");
    expect(sample.observedIsCurrent).toBe(true);
    expect(sample.effectOwnsCurrent).toBe(true);
    expect(sample.observedEffectIsLive).toBe(true);
    expect(sample.liveClocks).toHaveLength(1);
    expect(sample.clock?.property).toBe("width");
    expect(sample.clock?.playState).toBe("paused");
    expect(sample.clock?.pending).toBe(false);
    expect(sample.clock?.startTime).toBe(null);
    expect(sample.clock?.timing?.duration).toBe(300);
    expect(sample.clock?.currentTime).toBe(Number(sample.clock?.timing?.duration) / 2);
    expect(sample.width).toBeGreaterThan(280);
    expect(sample.width).toBeLessThan(320);
  }
  return { actual, expected };
}
async function finishWidthTransition(page: Page) {
  return page.evaluate(async () => {
    const state = (window as unknown as MotionPage).select90Width,
      animation = state?.animation;
    if (!state?.root || !animation || !state.root.isConnected || animation.playState !== "paused")
      throw Error("missing paused live width transition to finish");
    animation.finish();
    await animation.finished;
    for (let n = 0; n < 2; n++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    return {
      property: animation.transitionProperty,
      currentTime: animation.currentTime,
      playState: animation.playState,
      pending: animation.pending,
      timing: animation.effect?.getTiming(),
      computed: animation.effect?.getComputedTiming(),
    };
  });
}
async function stopWidthWatchers(...pages: Page[]) {
  for (const page of pages)
    await page.evaluate(() => (window as unknown as MotionPage).select90Width?.stop());
}

test("Select real paused appear preserves prepared alignment while Parent Region changes width and restores the actual effect clock", async ({
  page,
  context,
}) => {
  const p = profileOf("motion-region"),
    ledger = requests(page, p),
    errors = await open(page, p),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, "motion-region", p, await environment(page, p));
    await compare(page, oracle, p, ledger, "motion-initial", {
      ssrInputs: sourceIDs(p, "draft", "bound"),
    });
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(p)}-bound`).fill("motion model");
      await side.locator(`#${idOf(p)}-flag`).check();
      await armMotionPause(side, "in");
      await side.locator(`#${idOf(p)}`).focus();
      await side.locator(`#${idOf(p)}`).press("ArrowDown");
      await expect(side.locator(`#${idOf(p)}`)).toHaveAttribute("aria-expanded", "true");
      await waitPausedMotion(side);
    }
    const before = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "appear-paused-before-region",
      "paused",
      sourceIDs(p, "draft"),
    );
    for (const sample of [before.actual, before.expected]) {
      expect(sample.phase).toBe("appear-active");
      expect(sample.placement).toBe("bottomLeft");
      expect(sample.css.width).toBe("320px");
      expect(sample.clientWidth).toBe(320);
    }
    const region = page.locator(`#${idOf(p)}-region`),
      revision = Number(await region.getAttribute("data-antgo-revision"));
    const responsePromise = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === `/actions/select90/${p}/refresh` &&
        r.request().method() === "POST",
    );
    for (const side of [page, oracle]) await armWidthPause(side, p);
    // A programmatic Parent Region action retains the selected header focus.
    await page.locator(`#${idOf(p)}-refresh`).dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as Oracle).select90Oracle.refresh());
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.fragments).toHaveLength(1);
    const responseFile = test.info().outputPath("motion-region-real-response.json");
    await writeFile(
      responseFile,
      JSON.stringify({ status: response.status(), url: response.url(), body }, null, 2),
    );
    await test.info().attach("motion Parent Region actual response", {
      path: responseFile,
      contentType: "application/json",
    });
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
    for (const [index, side] of [page, oracle].entries())
      await waitWidthPaused(side, p, index === 0 ? "go" : "native");
    const width = await compareWidthClock(page, oracle, p, "region-width-paused-midpoint");
    const midpoint = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "appear-paused-region-width-midpoint",
      "paused",
      sourceIDs(p, "draft"),
    );
    for (const [surface, curve] of [
      [midpoint.actual, width.actual],
      [midpoint.expected, width.expected],
    ] as const) {
      expect(surface.rootRect.width).toBe(curve.width);
      expect(surface.popupRect.width, "cached stretch follows the real paused root curve").toBe(
        curve.width,
      );
      expect(surface.css.width).toBe(curve.cssWidth);
    }
    // Finish the real width effect, not a synthetic transitionend. The popup's
    // own CSSAnimation remains paused at its original midpoint throughout.
    const finishedWidth = [];
    for (const side of [page, oracle]) {
      finishedWidth.push(await finishWidthTransition(side));
      await expect(root(side, p)).toHaveCSS("width", "280px");
      await expect(popup(side)).toHaveCSS("width", "280px");
    }
    const finishedFile = test.info().outputPath("root-width-real-finish.json");
    await writeFile(finishedFile, JSON.stringify(finishedWidth, null, 2));
    await test
      .info()
      .attach("real root width finish", { path: finishedFile, contentType: "application/json" });
    expect(finishedWidth[0]).toEqual(finishedWidth[1]);
    for (const clock of finishedWidth) {
      expect(clock.property).toBe("width");
      expect(clock.playState).toBe("finished");
      expect(clock.pending).toBe(false);
      expect(clock.currentTime).toBe(clock.computed?.endTime);
    }
    // Do not pause or seek the replacement effect: its paused clock must come
    // solely from the renderer's real snapshot/restore transaction.
    const after = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "appear-paused-after-region",
      "paused",
      sourceIDs(p, "draft"),
    );
    for (const [old, next] of [
      [before.actual, after.actual],
      [before.expected, after.expected],
    ]) {
      expect(next.css.width).toBe("280px");
      expect(next.clientWidth).toBe(280);
      for (const key of ["left", "top", "--arrow-x", "--arrow-y"])
        expect(next.css[key], key).toBe(old.css[key]);
      expect(next.placement).toBe(old.placement);
      expect(next.clocks).toEqual(old.clocks);
      expect(next.source.ownerVersion).toBe("refresh");
    }
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${idOf(p)}-bound`)).toHaveValue("motion model");
      await expect(side.locator(`#${idOf(p)}-flag`)).toBeChecked();
      await side.locator(`#${idOf(p)}`).press("Escape");
      await expect(side.locator(`#${idOf(p)}`)).toHaveAttribute("aria-expanded", "false");
    }
    await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "appear-region-natural-leave-ended",
      "settled",
      sourceIDs(p, "draft"),
    );
    await healthy(page, errors, nativeErrors);
  } finally {
    await stopWidthWatchers(page, oracle);
    await finishMotionWatchers(page, oracle);
    await oracle.close();
  }
});

test("Select logical close clears a real top flip before paused leave is interrupted by reopen with room below", async ({
  page,
  context,
}) => {
  const p = profileOf("motion-flip"),
    ledger = requests(page, p),
    errors = await open(page, p),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, "motion-flip", p, await environment(page, p));
    for (const side of [page, oracle]) {
      await scrollMotionRoot(side, p, "bottom");
      await armMotionPause(side, "in");
      await side.locator(`#${idOf(p)}`).focus();
      await side.locator(`#${idOf(p)}`).press("ArrowDown");
      await expect(side.locator(`#${idOf(p)}`)).toHaveAttribute("aria-expanded", "true");
      await waitPausedMotion(side);
    }
    const top = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "flip-top-appear-paused",
      "paused",
      sourceIDs(p, "draft", "bound"),
    );
    for (const sample of [top.actual, top.expected]) {
      expect(sample.phase).toBe("appear-active");
      expect(sample.placement).toBe("topLeft");
      expect(sample.viewport.scrollY).toBeGreaterThan(0);
      expect(sample.rootRect.bottom).toBeLessThanOrEqual(sample.viewport.height);
      expect(sample.viewport.height - sample.rootRect.bottom).toBeLessThan(sample.clientHeight);
    }
    for (const side of [page, oracle]) {
      await armMotionPause(side, "leave");
      await side.locator(`#${idOf(p)}`).press("Escape");
      await expect(side.locator(`#${idOf(p)}`)).toHaveAttribute("aria-expanded", "false");
      await waitPausedMotion(side);
    }
    const leaving = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "flip-top-leave-paused",
      "paused",
      sourceIDs(p, "draft", "bound"),
    );
    for (const sample of [leaving.actual, leaving.expected]) {
      expect(sample.phase).toBe("leave-active");
      expect(sample.placement).toBe("topLeft");
    }
    for (const side of [page, oracle]) await scrollMotionRoot(side, p, "center");
    const centered = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "flip-leave-paused-after-real-scroll",
      "paused",
      sourceIDs(p, "draft", "bound"),
    );
    for (const sample of [centered.actual, centered.expected]) {
      expect(sample.rootRect.top).toBeGreaterThan(sample.clientHeight);
      expect(sample.viewport.height - sample.rootRect.bottom).toBeGreaterThan(sample.clientHeight);
    }
    for (const side of [page, oracle]) {
      await armMotionPause(side, "in");
      await side.locator(`#${idOf(p)}`).focus();
      await side.locator(`#${idOf(p)}`).press("ArrowDown");
      await expect(side.locator(`#${idOf(p)}`)).toHaveAttribute("aria-expanded", "true");
      await waitPausedMotion(side);
    }
    const reopened = await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "flip-reopened-enter-paused",
      "paused",
      sourceIDs(p, "draft", "bound"),
    );
    for (const sample of [reopened.actual, reopened.expected]) {
      expect(sample.phase).toBe("enter-active");
      expect(sample.placement).toBe("bottomLeft");
    }
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(p)}`).press("Escape");
      await expect(side.locator(`#${idOf(p)}`)).toHaveAttribute("aria-expanded", "false");
    }
    await compareMotion(
      page,
      oracle,
      p,
      ledger,
      "flip-natural-final-leave-ended",
      "settled",
      sourceIDs(p, "draft", "bound"),
    );
    await healthy(page, errors, nativeErrors);
  } finally {
    await finishMotionWatchers(page, oracle);
    await oracle.close();
  }
});

type ThemeWidthWindow = Window & {
  select90ThemeWidth: { mount(profile: string, env: Environment): void };
  select90ThemeCurve?: {
    original: Element;
    animation?: CSSTransition;
    ready: boolean;
    seek?: { requested: number; accepted: number };
    stop: () => void;
    error?: string;
  };
};
let themeWidthBundle: Promise<string> | undefined;
async function nativeThemeWidth(page: Page, p: Profile, env: Environment) {
  const errors = errorsFor(page);
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/select", "1.12.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  themeWidthBundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: [
        "import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Select,ConfigProvider,Input,Button}from'antd';import zhCN from'antd/locale/zh_CN';",
        "const h=React.createElement;let profile;function View(){const[height,setHeight]=React.useState(32),[value,setValue]=React.useState('a'),id='select90-'+profile;return h(ConfigProvider,{locale:zhCN,wave:{disabled:true},theme:{hashed:true,cssVar:{prefix:'ant',key:'select90-native'},token:{controlHeight:height}}},h(React.Fragment,null,h(Select,{id,value,onChange:setValue,options:[{value:'a',label:'Alpha'},{value:'b',label:'Beta'},{value:'d',label:'Disabled',disabled:true}],placeholder:'Theme curve',showSearch:false,allowClear:false,virtual:false,style:{width:'var(--ant-control-height)'}}),h(Input,{id:id+'-mirror',readOnly:true,value,style:{width:'120px'}}),h(Button,{id:id+'-grow',onClick:()=>setHeight(40)},'grow'),h(Button,{id:id+'-shrink',onClick:()=>setHeight(32)},'shrink')));}",
        "globalThis.select90Oracle={events:[],calls:[],ssrInputs(ids){if(ids.length)throw Error('theme fixture has no prepared source Inputs');return[];}};globalThis.select90ThemeWidth={mount(p,e){profile=p;document.documentElement.lang=e.lang;document.body.style.minHeight=e.documentHeight+'px';const holder=document.getElementById('holder');Object.assign(holder.style,e.css,{position:'absolute',left:e.x+'px',top:e.y+'px',width:'320px',maxWidth:'100%'});scrollTo(e.scrollX,e.scrollY);const root=createRoot(holder);flushSync(()=>root.render(h(View)));}};",
      ].join("\n"),
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing theme width native bundle");
    return code;
  });
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await themeWidthBundle });
  await page.evaluate(
    ({ p, env }) => (window as unknown as ThemeWidthWindow).select90ThemeWidth.mount(p, env),
    { p, env },
  );
  await settle(page);
  return errors;
}
async function armThemeWidth(page: Page, p: Profile, target: number) {
  await root(page, p).evaluate((root, target) => {
    const global = window as unknown as ThemeWidthWindow,
      previous = global.select90ThemeCurve;
    previous?.stop();
    const original = previous?.original ?? root;
    const excluded = new Set(
      root
        .getAnimations()
        .filter((a) => a instanceof CSSTransition && a.transitionProperty === "width"),
    );
    const observer = new MutationObserver(() => pause());
    const stop = () => {
      observer.disconnect();
      document.removeEventListener("transitionrun", pause, true);
    };
    const state: NonNullable<ThemeWidthWindow["select90ThemeCurve"]> = {
      original,
      ready: false,
      stop,
    };
    global.select90ThemeCurve = state;
    const pause = () => {
      if (state.animation || state.error) return;
      if (!root.isConnected || root !== original) {
        state.error = "theme-only operation replaced its root";
        stop();
        return;
      }
      if (getComputedStyle(root).getPropertyValue("--ant-control-height").trim() !== `${target}px`)
        return;
      const curves = root
        .getAnimations()
        .filter(
          (a): a is CSSTransition =>
            a instanceof CSSTransition &&
            a.transitionProperty === "width" &&
            !excluded.has(a) &&
            a.effect instanceof KeyframeEffect &&
            a.effect.target === root,
        );
      if (!curves.length) return;
      const animation = curves[0],
        timing = animation.effect?.getTiming();
      if (
        curves.length !== 1 ||
        !timing ||
        typeof timing.duration !== "number" ||
        !Number.isFinite(timing.duration) ||
        timing.duration <= 0
      ) {
        state.error = "missing unique real finite theme width transition";
        stop();
        return;
      }
      state.animation = animation;
      stop();
      const duration = timing.duration;
      animation.pause();
      void animation.ready
        .then(() => {
          const requested = duration / 2;
          animation.currentTime = requested;
          const accepted = animation.currentTime;
          if (
            !Number.isFinite(requested) ||
            typeof accepted !== "number" ||
            !Number.isFinite(accepted)
          )
            throw Error("theme width seek requires finite native time readback");
          state.seek = { requested, accepted };
          state.ready = true;
        })
        .catch((error: unknown) => {
          state.error = String(error);
        });
    };
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    document.addEventListener("transitionrun", pause, true);
    pause();
  }, target);
}
async function themeWidthSnapshot(page: Page, p: Profile) {
  return root(page, p).evaluate((root) => {
    const state = (window as unknown as ThemeWidthWindow).select90ThemeCurve,
      animation = state?.animation;
    const rect = root.getBoundingClientRect();
    return {
      error: state?.error,
      sameRoot: state?.original === root,
      originalConnected: state?.original.isConnected,
      actualRootOwnEffect:
        animation?.effect instanceof KeyframeEffect && animation.effect.target === root,
      live: animation ? root.getAnimations().includes(animation) : false,
      token: getComputedStyle(root).getPropertyValue("--ant-control-height").trim(),
      width: rect.width,
      seek: state?.seek,
      clock: animation
        ? {
            property: animation.transitionProperty,
            currentTime: animation.currentTime,
            startTime: animation.startTime,
            playState: animation.playState,
            pending: animation.pending,
            playbackRate: animation.playbackRate,
            timing: animation.effect?.getTiming(),
            computed: animation.effect?.getComputedTiming(),
            keyframes: (animation.effect as KeyframeEffect).getKeyframes(),
          }
        : null,
      root: root.outerHTML,
      rawDocumentTimelineTime: document.timeline.currentTime,
    };
  });
}
async function waitThemeWidth(page: Page, p: Profile, side: string) {
  try {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const state = (window as unknown as ThemeWidthWindow).select90ThemeCurve;
          return (
            state?.error ??
            (state?.ready ? "paused" : "waiting for new real theme width transition")
          );
        }),
      )
      .toBe("paused");
    await page.evaluate(async () => {
      const animation = (window as unknown as ThemeWidthWindow).select90ThemeCurve?.animation;
      if (!animation) throw Error("missing observed theme transition");
      await animation.ready;
      for (let n = 0; n < 2; n++)
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
  } catch (error) {
    const file = test.info().outputPath(`theme-width-${side}-failure.json`);
    await writeFile(file, JSON.stringify(await themeWidthSnapshot(page, p), null, 2));
    await test
      .info()
      .attach(`${side} real theme width failure`, { path: file, contentType: "application/json" });
    throw error;
  }
}
async function compareThemeWidth(
  page: Page,
  oracle: Page,
  p: Profile,
  ledger: ReturnType<typeof requests>,
  stage: string,
  target: number,
) {
  for (const side of [page, oracle]) await settle(side);
  const actual = await themeWidthSnapshot(page, p),
    expected = await themeWidthSnapshot(oracle, p);
  const file = test.info().outputPath(`${stage}-theme-width.json`);
  await writeFile(file, JSON.stringify({ actual, expected }, null, 2));
  await test
    .info()
    .attach(`${stage} real theme curve`, { path: file, contentType: "application/json" });
  await compare(page, oracle, p, ledger, stage, { motion: "paused" });
  expect(actual.clock, `${stage} complete actual shortening curve`).toEqual(expected.clock);
  expect(actual.seek, `${stage} exact requested and accepted native times`).toEqual(expected.seek);
  for (const sample of [actual, expected]) {
    expect(sample.error).toBeUndefined();
    expect(sample.sameRoot).toBe(true);
    expect(sample.originalConnected).toBe(true);
    expect(sample.actualRootOwnEffect).toBe(true);
    expect(sample.live).toBe(true);
    expect(sample.token).toBe(`${target}px`);
    expect(sample.clock?.property).toBe("width");
    expect(sample.clock?.playState).toBe("paused");
    expect(sample.clock?.pending).toBe(false);
    expect(sample.clock?.startTime).toBe(null);
    expect(sample.seek?.requested).toBe(Number(sample.clock?.timing?.duration) / 2);
    expect(sample.clock?.currentTime).toBe(sample.seek?.accepted);
    expect(sample.clock?.keyframes.at(-1)?.width).toBe(`${target}px`);
  }
  return { actual, expected };
}
async function publicThemeAction(
  page: Page,
  p: Profile,
  action: "grow" | "shrink",
  height: number,
) {
  const pathname = `/actions/select90/${p}/${action}`;
  const requestPromise = page.waitForRequest(
    (r) => new URL(r.url()).pathname === pathname && r.method() === "POST",
  );
  const responsePromise = page.waitForResponse(
    (r) => new URL(r.url()).pathname === pathname && r.request().method() === "POST",
  );
  await page.locator(`#${idOf(p)}-${action}`).click();
  const request = await requestPromise,
    response = await responsePromise,
    body = await response.json(),
    sent = request.postDataJSON();
  const file = test.info().outputPath(`theme-${action}-real-response.json`);
  await writeFile(
    file,
    JSON.stringify({ url: response.url(), status: response.status(), sent, body }, null, 2),
  );
  await test
    .info()
    .attach(`real theme-only ${action}`, { path: file, contentType: "application/json" });
  expect(response.status()).toBe(200);
  expect(body.outcome).toBe("ok");
  expect(body.request).toBe(sent.request);
  expect(body.sequence).toBe(sent.sequence);
  expect(body.fragments).toEqual([]);
  expect(body.resources).toEqual([]);
  expect(body.operations).toHaveLength(1);
  expect(body.operations[0].type).toBe("theme.token");
  expect(body.operations[0].target).toBe(`${idOf(p)}-theme`);
  expect(body.operations[0].data).toEqual({ name: "controlHeight", value: height });
}

test("Select same-root theme-only width reversal preserves the actual native shortening curve and selected model", async ({
  page,
  context,
}) => {
  const p: Profile = `theme-width-${test.info().project.name.startsWith("firefox") ? "ff" : "cr"}`,
    ledger = requests(page, p),
    errors = await open(page, p),
    oracle = await context.newPage();
  try {
    const nativeErrors = await nativeThemeWidth(oracle, p, await environment(page, p));
    await compare(page, oracle, p, ledger, "theme-width-initial", { motion: "settled" });
    for (const side of [page, oracle]) {
      await expect(root(side, p)).toHaveCSS("width", "32px");
      await choose(side, p, "Beta");
      await expect(side.locator(`#${idOf(p)}-mirror`)).toHaveValue("b");
    }
    await compare(page, oracle, p, ledger, "theme-width-selected-model", { motion: "settled" });
    for (const side of [page, oracle]) await armThemeWidth(side, p, 40);
    await publicThemeAction(page, p, "grow", 40);
    await oracle.locator(`#${idOf(p)}-grow`).click();
    for (const [i, side] of [page, oracle].entries())
      await waitThemeWidth(side, p, i === 0 ? "go-forward" : "native-forward");
    const forward = await compareThemeWidth(
      page,
      oracle,
      p,
      ledger,
      "theme-width-forward-paused",
      40,
    );
    for (const sample of [forward.actual, forward.expected]) {
      expect(sample.clock?.timing?.duration).toBe(300);
      expect(sample.clock?.keyframes[0]?.width).toBe("32px");
    }
    for (const side of [page, oracle]) await armThemeWidth(side, p, 32);
    await publicThemeAction(page, p, "shrink", 32);
    await oracle.locator(`#${idOf(p)}-shrink`).click();
    for (const [i, side] of [page, oracle].entries())
      await waitThemeWidth(side, p, i === 0 ? "go-reverse" : "native-reverse");
    const reverse = await compareThemeWidth(
      page,
      oracle,
      p,
      ledger,
      "theme-width-real-reverse-paused",
      32,
    );
    const factors = {
      go:
        Number(reverse.actual.clock?.timing?.duration) /
        Number(forward.actual.clock?.timing?.duration),
      native:
        Number(reverse.expected.clock?.timing?.duration) /
        Number(forward.expected.clock?.timing?.duration),
    };
    const factorFile = test.info().outputPath("theme-width-actual-shortening-factor.json");
    await writeFile(
      factorFile,
      JSON.stringify(
        {
          factors,
          forward: { go: forward.actual.clock, native: forward.expected.clock },
          reverse: { go: reverse.actual.clock, native: reverse.expected.clock },
        },
        null,
        2,
      ),
    );
    await test.info().attach("actual native shortening factor", {
      path: factorFile,
      contentType: "application/json",
    });
    expect(factors.native).toBeGreaterThan(0);
    expect(factors.native).toBeLessThan(1);
    expect(factors.go).toBe(factors.native);
    const finished = [];
    for (const side of [page, oracle]) {
      finished.push(
        await side.evaluate(async () => {
          const state = (window as unknown as ThemeWidthWindow).select90ThemeCurve,
            animation = state?.animation;
          if (!animation || !state.original.isConnected || animation.playState !== "paused")
            throw Error("missing live real reverse curve");
          animation.finish();
          await animation.finished;
          return {
            currentTime: animation.currentTime,
            playState: animation.playState,
            pending: animation.pending,
            timing: animation.effect?.getTiming(),
            computed: animation.effect?.getComputedTiming(),
          };
        }),
      );
      await expect(root(side, p)).toHaveCSS("width", "32px");
      await expect(side.locator(`#${idOf(p)}-mirror`)).toHaveValue("b");
      expect(
        await root(side, p).evaluate(
          (root) => (window as unknown as ThemeWidthWindow).select90ThemeCurve?.original === root,
        ),
      ).toBe(true);
    }
    expect(finished[0]).toEqual(finished[1]);
    const pausedClocks = [reverse.actual.clock, reverse.expected.clock];
    for (const [index, clock] of finished.entries()) {
      expect(clock.playState).toBe("finished");
      expect(clock.pending).toBe(false);
      expect(typeof clock.currentTime).toBe("number");
      expect(Number.isFinite(clock.currentTime)).toBe(true);
      expect(clock.currentTime).toBe(clock.computed?.localTime);
      expect(clock.computed?.endTime).toBe(pausedClocks[index]?.computed?.endTime);
    }
    await compare(page, oracle, p, ledger, "theme-width-natural-final-state", {
      motion: "settled",
    });
    expect((await stats(page, p)).bodies).toEqual({ initial: 1 });
    await healthy(page, errors, nativeErrors);
  } finally {
    for (const side of [page, oracle])
      await side.evaluate(() => (window as unknown as ThemeWidthWindow).select90ThemeCurve?.stop());
    await oracle.close();
  }
});

type ThemeRollbackWindow = Window & {
  select90ThemeRollback?: {
    original: Element;
    fired: number;
    injection?: {
      styleID: string;
      token: string;
      duration: number;
      requested: number;
      accepted: number;
      progress: number;
      keyframes: ComputedKeyframe[];
      pending: boolean;
      playState: AnimationPlayState;
    };
    reports: {
      name: string;
      message: string;
      stack?: string;
      sameRoot: boolean;
      connected: boolean;
      token: string;
      ownWidth: unknown[];
      focus: string;
    }[];
    completions: { request: string; sequence: number }[];
    themeChanges: string[][];
    restoreSetter: () => boolean;
    dispose: () => boolean;
  };
};
async function installThemeRollbackFault(page: Page, p: Profile, marker: string) {
  await root(page, p).evaluate(
    (original, { scope, marker }) => {
      const prototype = CSSStyleDeclaration.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(prototype, "setProperty");
      if (!descriptor || typeof descriptor.value !== "function")
        throw Error("missing native setProperty descriptor");
      const nativeSet = prototype.setProperty;
      const ownWidth = () =>
        original
          .getAnimations()
          .filter(
            (a): a is CSSTransition =>
              a instanceof CSSTransition &&
              a.transitionProperty === "width" &&
              a.effect instanceof KeyframeEffect &&
              a.effect.target === original,
          );
      const restoreSetter = () => {
        Object.defineProperty(prototype, "setProperty", descriptor);
        const current = Object.getOwnPropertyDescriptor(prototype, "setProperty");
        if (
          !current ||
          current.value !== descriptor.value ||
          current.writable !== descriptor.writable ||
          current.enumerable !== descriptor.enumerable ||
          current.configurable !== descriptor.configurable
        )
          throw Error("native setProperty descriptor not restored exactly");
        return true;
      };
      const state: NonNullable<ThemeRollbackWindow["select90ThemeRollback"]> = {
        original,
        fired: 0,
        reports: [],
        completions: [],
        themeChanges: [],
        restoreSetter,
        dispose: () => {
          document.removeEventListener("antgo:error", onError);
          document.removeEventListener("antgo:event-complete", onComplete);
          document.removeEventListener("antgo:theme-change", onTheme);
          return restoreSetter();
        },
      };
      const onError = (event: Event) => {
        const error = (event as CustomEvent<Error>).detail;
        state.reports.push({
          name: error.name,
          message: error.message,
          stack: error.stack,
          sameRoot: document.getElementById(original.id) === original,
          connected: original.isConnected,
          token: getComputedStyle(original).getPropertyValue("--ant-control-height").trim(),
          // Capture at the error report, before a residual curve could finish naturally.
          ownWidth: ownWidth().map((a) => ({
            currentTime: a.currentTime,
            pending: a.pending,
            playState: a.playState,
            timing: a.effect?.getTiming(),
            computed: a.effect?.getComputedTiming(),
            keyframes: (a.effect as KeyframeEffect).getKeyframes(),
          })),
          focus: document.activeElement?.id ?? "",
        });
      };
      const onComplete = (event: Event) => {
        const detail = (event as CustomEvent<{ request: string; sequence: number }>).detail;
        state.completions.push({ ...detail });
      };
      const onTheme = (event: Event) => {
        state.themeChanges.push([...(event as CustomEvent<{ scopes: string[] }>).detail.scopes]);
      };
      (window as unknown as ThemeRollbackWindow).select90ThemeRollback = state;
      document.addEventListener("antgo:error", onError);
      document.addEventListener("antgo:event-complete", onComplete);
      document.addEventListener("antgo:theme-change", onTheme);
      // A token-only change patches the existing CSS rule in place.
      Object.defineProperty(prototype, "setProperty", {
        ...descriptor,
        value(this: CSSStyleDeclaration, name: string, value: string | null, priority?: string) {
          const style = this.parentRule?.parentStyleSheet?.ownerNode;
          const result = Reflect.apply(nativeSet, this, [name, value, priority]);
          if (
            state.fired ||
            name !== "--ant-control-height" ||
            value !== "40px" ||
            !(style instanceof HTMLStyleElement) ||
            style.dataset.antgoThemeStyle !== scope
          )
            return result;
          state.fired++;
          const curves = ownWidth();
          if (curves.length !== 1) throw Error("fault requires one actual own width transition");
          const animation = curves[0],
            timing = animation.effect?.getTiming();
          if (timing?.duration !== 300)
            throw Error("fault requires the native 300ms width transition");
          const requested = timing.duration / 2;
          animation.currentTime = requested;
          const accepted = animation.currentTime,
            progress = animation.effect?.getComputedTiming().progress;
          if (
            typeof accepted !== "number" ||
            !Number.isFinite(accepted) ||
            typeof progress !== "number" ||
            !Number.isFinite(progress) ||
            progress <= 0 ||
            progress >= 1
          )
            throw Error("fault requires actual positive native width progress");
          state.injection = {
            styleID: style.id,
            token: getComputedStyle(original).getPropertyValue("--ant-control-height").trim(),
            duration: timing.duration,
            requested,
            accepted,
            progress,
            keyframes: (animation.effect as KeyframeEffect).getKeyframes(),
            pending: animation.pending,
            playState: animation.playState,
          };
          // The write and real positive curve precede the one deliberate failure.
          // This synchronous fault path never reads ready or finished promises.
          throw Error(marker);
        },
      });
    },
    { scope: `${idOf(p)}-theme`, marker },
  );
}
async function themeRollbackAudit(page: Page) {
  return page.evaluate(() => {
    const state = (window as unknown as ThemeRollbackWindow).select90ThemeRollback;
    if (!state) throw Error("missing theme rollback audit");
    return {
      fired: state.fired,
      injection: state.injection,
      reports: state.reports,
      completions: state.completions,
      themeChanges: state.themeChanges,
    };
  });
}
async function themeRollbackSnapshot(page: Page, p: Profile) {
  const presentation = await styles(page, p, primaryID(p), true);
  const dom = await page.evaluate((id) => {
    const root = document.getElementById(`${id}-root`),
      config = document.getElementById("antgo-config"),
      state = (window as unknown as ThemeRollbackWindow).select90ThemeRollback;
    if (!root || !(config instanceof HTMLScriptElement) || !state)
      throw Error("missing rollback root, config or audit");
    return {
      body: document.body.innerHTML,
      sameRoot: state.original === root,
      connected: root.isConnected,
      token: getComputedStyle(root).getPropertyValue("--ant-control-height").trim(),
      focus: document.activeElement?.id,
      inputs: [...document.querySelectorAll<HTMLInputElement>("input")].map((n) => ({
        id: n.id,
        value: n.value,
        checked: n.checked,
        selection: [n.selectionStart, n.selectionEnd, n.selectionDirection],
      })),
      styles: [...document.head.querySelectorAll("style")].map((n) => ({
        id: n.id,
        type: n.type,
        nonce: n.nonce,
        text: n.textContent,
      })),
      links: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((n) => ({
        href: n.href,
        integrity: n.integrity,
        nonce: n.nonce,
      })),
      scopes: [...document.querySelectorAll<HTMLElement>("[data-antgo-theme]")].map((n) => ({
        id: n.id,
        theme: n.dataset.antgoTheme,
        cssVar: n.dataset.antgoCssVar,
      })),
      ownWidth: root
        .getAnimations()
        .filter(
          (a) =>
            a instanceof CSSTransition &&
            a.transitionProperty === "width" &&
            a.effect instanceof KeyframeEffect &&
            a.effect.target === root,
        )
        .map((a) => ({ currentTime: a.currentTime, pending: a.pending, playState: a.playState })),
    };
  }, idOf(p));
  return { ...dom, presentation };
}
async function realRollbackGrow(page: Page, p: Profile, phase: string) {
  const pathname = `/actions/select90/${p}/grow`,
    requestPromise = page.waitForRequest(
      (r) => r.method() === "POST" && new URL(r.url()).pathname === pathname,
    ),
    responsePromise = page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === pathname,
    );
  await page.locator(`#${idOf(p)}-grow`).click();
  const request = await requestPromise,
    response = await responsePromise,
    sent = request.postDataJSON(),
    body = await response.json();
  const observed = { url: response.url(), status: response.status(), sent, body },
    file = test.info().outputPath(`${phase}-real-theme-response.json`);
  await writeFile(file, JSON.stringify(observed, null, 2));
  await test.info().attach(`${phase} actual HTTP and theme command`, {
    path: file,
    contentType: "application/json",
  });
  expect(response.status()).toBe(200);
  expect(body.outcome).toBe("ok");
  for (const key of ["request", "sequence", "protocol", "build", "scope"])
    expect(body[key], `${phase} actual envelope ${key}`).toBe(sent[key]);
  expect(body.fragments).toEqual([]);
  expect(body.resources).toEqual([]);
  expect(body.operations).toEqual([
    { type: "theme.token", target: `${idOf(p)}-theme`, data: { name: "controlHeight", value: 40 } },
  ]);
  return observed;
}

test("Select same-node theme CSS failure restores static native width, complete state and graph before recovery", async ({
  page,
}) => {
  const p: Profile = `theme-rollback-${test.info().project.name.startsWith("firefox") ? "ff" : "cr"}`,
    marker = "select90 deliberate theme CSS write failure",
    errors = await open(page, p);
  let installed = false;
  try {
    await choose(page, p, "Beta");
    await expect(page.locator(`#${idOf(p)}-mirror`)).toHaveValue("b");
    const grow = page.locator(`#${idOf(p)}-grow`);
    await grow.hover();
    await grow.focus();
    await settle(page);
    await installThemeRollbackFault(page, p, marker);
    installed = true;
    const before = await themeRollbackSnapshot(page, p);
    expect(before.token).toBe("32px");
    expect(before.sameRoot).toBe(true);
    expect(before.focus).toBe(`${idOf(p)}-grow`);
    expect(before.ownWidth).toEqual([]);
    expect((await stats(page, p)).bodies).toEqual({ initial: 1 });
    const failed = await realRollbackGrow(page, p, "injected");
    await expect.poll(async () => (await themeRollbackAudit(page)).reports.length).toBe(1);
    const audit = await themeRollbackAudit(page);
    const faultFile = test.info().outputPath("theme-write-fault-reported.json");
    await writeFile(faultFile, JSON.stringify({ before, failed, audit, errors }, null, 2));
    await test.info().attach("fault report before rollback invariant assertions", {
      path: faultFile,
      contentType: "application/json",
    });
    expect(audit.fired).toBe(1);
    expect(audit.injection).toMatchObject({
      token: "40px",
      duration: 300,
      requested: 150,
      accepted: 150,
    });
    expect(audit.injection?.progress).toBeGreaterThan(0);
    expect(audit.injection?.progress).toBeLessThan(1);
    expect(audit.injection?.keyframes[0]?.width).toBe("32px");
    expect(audit.injection?.keyframes.at(-1)?.width).toBe("40px");
    expect(audit.reports).toHaveLength(1);
    expect(audit.reports[0]).toMatchObject({
      name: "Error",
      message: marker,
      sameRoot: true,
      connected: true,
      token: "32px",
      ownWidth: [],
      focus: `${idOf(p)}-grow`,
    });
    expect(audit.completions.filter((c) => c.request === failed.sent.request)).toEqual([]);
    expect(audit.themeChanges).toEqual([]);
    await expect.poll(() => errors.length).toBe(1);
    await expect.poll(() => errors[0]).toContain(marker);
    await settle(page);
    const after = await themeRollbackSnapshot(page, p);
    const rollbackFile = test.info().outputPath("theme-write-rollback-state.json");
    await writeFile(
      rollbackFile,
      JSON.stringify({ before, failed, audit, after, errors }, null, 2),
    );
    await test.info().attach("complete state before rollback comparison", {
      path: rollbackFile,
      contentType: "application/json",
    });
    expect(after, "whole DOM, model, CSS, styles, scopes and focus rollback").toEqual(before);
    await expect(page.locator(`#${idOf(p)}-mirror`)).toHaveValue("b");
    expect(
      await page.evaluate(() =>
        (window as unknown as ThemeRollbackWindow).select90ThemeRollback?.restoreSetter(),
      ),
    ).toBe(true);
    await armThemeWidth(page, p, 40);
    const recovered = await realRollbackGrow(page, p, "recovered");
    expect(
      recovered.sent.context.scopes,
      "the real next request observes the rolled-back graph",
    ).toEqual(failed.sent.context.scopes);
    const scope = recovered.sent.context.scopes.find(
      (s: { id: string }) => s.id === `${idOf(p)}-theme`,
    );
    expect(scope?.spec).toEqual({ hashed: true, token: { controlHeight: 32 } });
    await waitThemeWidth(page, p, "rollback-recovered");
    const recoveredCurve = await themeWidthSnapshot(page, p);
    expect(recoveredCurve.sameRoot).toBe(true);
    expect(recoveredCurve.token).toBe("40px");
    expect(recoveredCurve.clock?.keyframes[0]?.width).toBe("32px");
    expect(recoveredCurve.clock?.keyframes.at(-1)?.width).toBe("40px");
    const finished = await page.evaluate(async () => {
      const state = (window as unknown as ThemeWidthWindow).select90ThemeCurve,
        animation = state?.animation;
      if (!state || !animation || state.original !== document.getElementById(state.original.id))
        throw Error("missing live recovered root width animation");
      animation.finish();
      await animation.finished;
      return {
        currentTime: animation.currentTime,
        playState: animation.playState,
        pending: animation.pending,
      };
    });
    expect(finished.playState).toBe("finished");
    expect(finished.pending).toBe(false);
    expect(typeof finished.currentTime).toBe("number");
    expect(Number.isFinite(finished.currentTime)).toBe(true);
    await expect(root(page, p)).toHaveCSS("width", "40px");
    await expect(page.locator(`#${idOf(p)}-mirror`)).toHaveValue("b");
    await expect
      .poll(
        async () =>
          (await themeRollbackAudit(page)).completions.filter(
            (c) => c.request === recovered.sent.request,
          ).length,
      )
      .toBe(1);
    const finalAudit = await themeRollbackAudit(page);
    expect(finalAudit.reports).toHaveLength(1);
    expect(finalAudit.fired).toBe(1);
    expect(finalAudit.completions.filter((c) => c.request === failed.sent.request)).toEqual([]);
    expect(finalAudit.themeChanges).toHaveLength(1);
    expect(finalAudit.themeChanges[0]).toContain(`${idOf(p)}-theme`);
    expect((await stats(page, p)).bodies).toEqual({ initial: 1 });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(marker);
    await healthy(page, errors.slice(1), []);
    const file = test.info().outputPath("theme-write-fault-rollback-and-recovery.json");
    await writeFile(
      file,
      JSON.stringify(
        { before, failed, audit, after, recovered, recoveredCurve, finished, finalAudit, errors },
        null,
        2,
      ),
    );
    await test.info().attach("real CSS write failure atomic rollback and recovery", {
      path: file,
      contentType: "application/json",
    });
  } finally {
    if (installed) {
      const restored = await page.evaluate(() => {
        (window as unknown as ThemeWidthWindow).select90ThemeCurve?.stop();
        return (window as unknown as ThemeRollbackWindow).select90ThemeRollback?.dispose();
      });
      const file = test.info().outputPath("theme-write-native-descriptor-restored.json");
      await writeFile(file, JSON.stringify({ restored }, null, 2));
      await test.info().attach("exact native setProperty descriptor restored", {
        path: file,
        contentType: "application/json",
      });
      expect(restored).toBe(true);
    }
  }
});
