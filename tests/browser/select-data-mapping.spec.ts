import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile =
  | "mapped"
  | "group-label"
  | "empty-null"
  | "mixed-values"
  | "numeric"
  | "labelled"
  | "collisions"
  | "arrays"
  | "duplicates"
  | "style-clear"
  | "sort-literal"
  | "token-literal"
  | "literal-quirks"
  | "tags"
  | "virtual"
  | "go-content"
  | "cache"
  | "cache-multiple"
  | "memo-cap";
const profiles: Profile[] = [
  "mapped",
  "group-label",
  "empty-null",
  "mixed-values",
  "numeric",
  "labelled",
  "collisions",
  "arrays",
  "duplicates",
  "style-clear",
  "sort-literal",
  "token-literal",
  "literal-quirks",
  "tags",
];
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
type OracleWindow = Window & {
  select88Oracle: {
    events: Callback[];
    mount(profile: Profile, environment: Environment, markers?: Record<string, unknown>): void;
    host(environment: Environment): void;
    refresh(version: string): void;
    scrollKey(): void;
  };
};
const idOf = (profile: Profile) => `select88-${profile}`;
const factory = `
const h=React.createElement,events=[];let markerMap={};
const mappedFields={value:'id',label:'text',options:'items',groupLabel:'heading'};
const baseChoices=()=>[{text:'FilterAlias',heading:'Displayed heading',rank:0,items:[{id:'b',text:'Beta',rank:2,aliases:['Bee','Beta'],title:'B title',details:{revision:1}},{id:'a',text:'Alpha',title:'A title',content:'user-content-a',styleKey:'user-style-a',props:null,details:[1,2]},{id:'d',text:'Disabled',disabled:true,rank:4}]},{id:'z',text:'Zulu',rank:3}];
const bridge=value=>{
 if(React.isValidElement(value)){const marker=value.props['data-select88-marker'];if(typeof marker!=='string'||!(marker in markerMap))throw Error('undeclared native Go label bridge');return markerMap[marker];}
 if(Array.isArray(value))return value.map(bridge);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,bridge(item)]));
 return value;
};
const record=(kind,value,option)=>{
 if(kind==='search'){events.push({kind,data:{search:value}});return;}
 if(kind==='clear'){events.push({kind,data:{}});return;}
 const raw=bridge(value),changed=raw===undefined?null:raw;
 events.push({kind,data:{value:kind==='change'?JSON.parse(JSON.stringify(changed)):computedValue(raw),option:computedValue(bridge(option))}});
};
function GoLabel({name,text}){return h('span',{'data-select88-label':name},h('strong',null,text),' ',h(Checkbox,null,'附加选项'));}
function GoGroup(){return h('strong',{'data-select88-group':'true'},'Go group');}
function cacheData(version){
 const opaque=['opaque',null,{unrendered:'metadata',content:'public-only'}];
 const a={id:'a',text:'Alpha original',title:null,content:'public-a',styleKey:'public-style-a',props:null,details:{revision:0},items:opaque};
 const b={id:'b',text:'Beta',title:'Beta title'};
 const group=items=>({heading:'Cache group',text:'Cache source',items});
 if(version==='drop')return {options:[group([b])],fields:mappedFields};
 if(version==='readd')Object.assign(a,{text:'Alpha replacement',props:false,details:{revision:2}});
 if(version==='missing-label'){delete a.text;a.details={revision:3};}
 if(version==='null-label')Object.assign(a,{text:null,details:{revision:4}});
 if(version==='rename')return {fields:{value:'code',label:'display',options:'children',groupLabel:'caption'},options:[{caption:'Cache group',display:'Cache source',children:[{code:'a',display:'Alpha renamed',content:'renamed-public',styleKey:'renamed-style',props:false,details:{revision:5},children:opaque},{code:'b',display:'Beta renamed'}]}]};
 return {options:[group([a,b])],fields:mappedFields};
}
let nativeRef=React.createRef();
function view(profile,version='initial'){
 const p={id:'select88-'+profile,fieldNames:mappedFields,options:baseChoices(),virtual:false,showSearch:true,allowClear:true,placeholder:'选择原始选项',style:{width:'320px',maxWidth:'100%'},onChange:(value,option)=>record('change',value,option),onSelect:(value,option)=>record('select',value,option),onDeselect:(value,option)=>record('deselect',value,option),onClear:()=>record('clear'),onSearch:value=>record('search',value)};
 switch(profile){
 case 'mapped':p.optionFilterProp=['text','aliases'];p.defaultValue='a';break;
 case 'group-label':break;
 case 'empty-null':p.options=[{heading:'Empty group',text:'Empty source',items:[]},{heading:'Null group',text:'Null source',items:null},{id:'plain',text:'Plain leaf'}];break;
 case 'mixed-values':delete p.onChange;p.options=[{id:0,text:'Number zero','data-select88-row':'number'},{id:'0',text:'String zero','data-select88-row':'string'},{id:null,text:'Null value','data-select88-row':'null'},{text:'Missing value','data-select88-row':'missing'}];break;
 case 'numeric':p.options=[{id:0,text:'Zero','data-select88-row':'zero'},{id:1.25,text:'Fraction','data-select88-row':'fraction'},{id:null,text:null,'data-select88-row':'null'},{text:'Missing','data-select88-row':'missing'}];break;
 case 'labelled':Object.assign(p,{labelInValue:true,optionLabelProp:'selected',defaultValue:{value:'a'},options:[{id:'a',text:'Popup Alpha',selected:'Selected Alpha',title:null,content:'user-content',styleKey:'user-style',props:false},{id:'b',text:'Popup Beta',selected:'Selected Beta',title:'Explicit title',props:{keep:true}}]});break;
 case 'collisions':p.fieldNames={value:'code',label:'content',options:'props',groupLabel:'styleKey'};p.options=[{styleKey:'User group heading',content:'Group filter',props:[{code:'a',content:'Literal content Alpha',styleKey:'public-style-a',props:false,label:{content:'must-not-render'},'data-user':'raw-a','aria-label':'Accessible Alpha',tabIndex:-1,title:null},{code:'b',content:'Literal content Beta',styleKey:'public-style-b',props:null,onClick:'must-not-run','data-user':'raw-b'}]}];break;
 case 'arrays':p.optionFilterProp=['text'];p.defaultValue='a';p.options=[{id:'a',text:['Array ',0,false,null,['nested',' label']],title:null,'data-select88-row':'array'},{id:'b',text:false,'data-select88-row':'false'},{id:'c',text:0,'data-select88-row':'zero-label'},{id:'d',text:'','data-select88-row':'empty-label'}];break;
 case 'duplicates':p.options=[{id:'same',text:'First duplicate',details:{source:'first'}},{id:'same',text:'Last duplicate',details:{source:'last'}}];break;
 case 'style-clear':p.defaultValue='a';p.styles={popup:{listItem:{color:'rgb(255, 0, 0)',outlineOffset:'2px'}}};p.options=[{id:'a',text:'Clear semantic color',style:{color:'','background-color':'rgb(244, 232, 255)'},styleKey:'user-style-a',className:'select88-raw-option',content:'public-a',props:null},{id:'b',text:'Inherited semantic color',styleKey:'public-b',style:{}}];break;
 case 'sort-literal':p.options=[{text:'Sort group',heading:'Mapped children stay original',rank:0,items:[{id:'b',text:'Beta',rank:2},{id:'a',text:'Alpha',rank:1}],options:[{rank:2},{rank:1}]},{id:'z',text:'Zulu',rank:3}];p.showSearch={filterOption:false,filterSort:(a,b)=>Number(a.rank??0)-Number(b.rank??0)};break;
 case 'token-literal':p.mode='multiple';p.tokenSeparators=[','];p.optionFilterProp=['text'];p.options=[{id:'a',value:'literal-a',text:'Alpha',content:'raw-a',props:false},{id:'b',text:'Beta',styleKey:'raw-b'}];break;
 case 'literal-quirks':p.mode='multiple';p.maxCount=1;p.defaultValue=['a'];p.options=[{id:'a',text:'Alpha',value:'literal-a'},{id:'b',text:'Beta',value:'literal-b'}];break;
 case 'tags':p.mode='tags';p.tokenSeparators=[','];p.optionFilterProp=['text'];p.showSearch={filterOption:false,filterSort:(a,b)=>String(a.text).length-String(b.text).length};break;
 case 'memo-cap':p.mode='multiple';p.maxCount=1;delete p.onChange;p.options=[{id:0,value:0,text:'Number'},{id:'0',value:'0',text:'String'}];if(version==='controlled')p.value=['0'];break;
 case 'virtual':p.virtual=true;p.ref=nativeRef;p.options=Array.from({length:1000},(_,i)=>({id:'id-'+i,text:'Mapped option '+i,key:'virtual-key-'+i,content:'public-'+i,styleKey:'public-style-'+i,props:false,'data-row':String(i)}));break;
 case 'cache':case 'cache-multiple':{const data=cacheData(version);p.options=data.options;p.fieldNames=data.fields;p.defaultValue=profile==='cache'? 'a':['a'];if(profile==='cache-multiple')p.mode='multiple';break;}
 case 'go-content':p.defaultValue='a';p.optionFilterProp=['search'];p.options=[{text:'Go filter group',title:'Go group title',content:'public-group',revision:version,heading:h(GoGroup,{key:'group','data-select88-marker':'group'}),items:[{id:'a',search:'Alpha',content:'public-a',styleKey:'public-style-a',props:null,revision:version,text:h(GoLabel,{key:'a',name:'a',text:'Alpha','data-select88-marker':'a'})},{id:'b',search:'Beta',content:'public-b',styleKey:'public-style-b',props:false,revision:version,text:h(GoLabel,{key:'b',name:'b',text:'Beta','data-select88-marker':'b'})}]}];break;
 }
 return h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'select88-native'}}},h(Select,p));
}
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
    ["@rc-component/select", "1.12.1"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Select,ConfigProvider,Checkbox} from 'antd';import zhCN from 'antd/locale/zh_CN';import {computedValue} from '../../internal/browser/shared/computed.ts';
${factory}
let root,current;
function host(env){const holder=document.getElementById('holder');document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';Object.assign(holder.style,env.css,{position:'absolute',left:'0px',top:'0px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);const node=holder.querySelector('.ant-select');const rect=node?.getBoundingClientRect();holder.style.left=(env.x-(rect?rect.x+scrollX:0))+'px';holder.style.top=(env.y-(rect?rect.y+scrollY:0))+'px';}
globalThis.select88Oracle={events,host,mount(profile,env,markers){current=profile;markerMap=markers||{};host(env);root??=createRoot(document.getElementById('holder'));flushSync(()=>root.render(view(profile)));},refresh(version){flushSync(()=>root.render(view(current,version)));},scrollKey(){nativeRef.current.scrollTo({key:'virtual-key-777',align:'top'});}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing locked Select data mapping oracle");
    return code;
  });
  return bundle;
}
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
    (globalThis as unknown as { select88CSP: string[] }).select88CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const response = await page.goto(`/audit/select-data-mapping?profile=${profile}&csp=strict`);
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
        csp: (globalThis as unknown as { select88CSP: string[] }).select88CSP,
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
async function native(
  page: Page,
  profile: Profile,
  env: Environment,
  markers: Record<string, unknown> = {},
) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locked Select data mapping oracle</title><style>body{margin:0}</style></head><body><button id="outside" type="button">outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, env, markers }) =>
      (window as unknown as OracleWindow).select88Oracle.mount(profile, env, markers),
    { profile, env, markers },
  );
  await settle(page);
  return errors;
}
function requests(page: Page, profile: Profile) {
  const events: Callback[] = [],
    pending = new Set<string>(),
    statuses: number[] = [],
    failures: string[] = [];
  const prefix = `/events/select88/${profile}/`;
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !pathname.startsWith(prefix)) return;
    const envelope = request.postDataJSON();
    if (envelope.instance !== `${idOf(profile)}-root`) return;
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
        size: item.getAttribute("aria-setsize"),
        position: item.getAttribute("aria-posinset"),
        group:
          item.parentElement?.getAttribute("role") === "group"
            ? item.parentElement.getAttribute("aria-label")
            : null,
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
  return page.locator(`#${idOf(profile)}`).evaluate((input) => {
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
    };
    const css = (node: Element, pseudo: string | null = null) => {
      const style = getComputedStyle(node, pseudo);
      return Object.fromEntries(
        Array.from(style).map((name) => [name, style.getPropertyValue(name)]),
      );
    };
    return Object.fromEntries(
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
  });
}
async function compare(
  page: Page,
  oracle: Page,
  profile: Profile,
  actual: ReturnType<typeof requests>,
  stage: string,
  appearance = false,
) {
  const env = await environment(page, profile);
  await oracle.evaluate((env) => (window as unknown as OracleWindow).select88Oracle.host(env), env);
  await settle(page);
  await settle(oracle);
  const received = await logical(page, profile),
    expected = await logical(oracle, profile);
  const events = await oracle.evaluate(
    () => (window as unknown as OracleWindow).select88Oracle.events,
  );
  await expect.poll(() => actual.events).toEqual(events);
  await expect.poll(() => actual.pending.size).toBe(0);
  expect(actual.statuses).toHaveLength(actual.events.length);
  expect(actual.statuses.every((status) => status === 200)).toBe(true);
  expect(actual.failures).toEqual([]);
  const receivedStyles = appearance ? await styles(page, profile) : undefined,
    expectedStyles = appearance ? await styles(oracle, profile) : undefined;
  if (
    !isDeepStrictEqual(received, expected) ||
    !isDeepStrictEqual(receivedStyles, expectedStyles)
  ) {
    const output = test.info().outputPath(`${profile}-${stage}.json`);
    await writeFile(
      output,
      JSON.stringify({ received, expected, receivedStyles, expectedStyles }, null, 2),
    );
    await test
      .info()
      .attach(`${profile}-${stage}`, { path: output, contentType: "application/json" });
  }
  expect(received, stage).toEqual(expected);
  if (appearance) expect(receivedStyles, stage).toEqual(expectedStyles);
  return received;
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
async function choose(page: Page, profile: Profile, label: string) {
  await show(page, profile);
  await popup(page)
    .locator(".ant-select-item-option")
    .filter({
      has: page.locator(".ant-select-item-option-content", { hasText: new RegExp(`^${label}$`) }),
    })
    .click();
  await settle(page);
}

// The oracle executes the locked packages. These records are declared independently
// of the Go wire; only opaque prepared Go content identities cross the bridge.
function declared(profile: Profile, markers: Record<string, unknown> = {}) {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json")),
    React = require("react"),
    { renderToString } = require("react-dom/server"),
    { Select, ConfigProvider, Checkbox } = require("antd"),
    locale = require("antd/locale/zh_CN");
  const result = new Function(
    "React",
    "Select",
    "ConfigProvider",
    "Checkbox",
    "zhCN",
    "computedValue",
    "profile",
    "markers",
    `${factory};markerMap=markers;const element=view(profile);const props=element.props.children.props;return {element,options:bridge(props.options),fieldNames:props.fieldNames};`,
  )(
    React,
    Select,
    ConfigProvider,
    Checkbox,
    locale.default ?? locale,
    () => {
      throw Error("SSR emitted a callback");
    },
    profile,
    markers,
  );
  return {
    html: renderToString(result.element),
    options: result.options,
    fieldNames: result.fieldNames,
  };
}
async function wire(page: Page, profile: Profile) {
  return root(page, profile).evaluate((node) =>
    JSON.parse(node.getAttribute("data-antgo-props") ?? ""),
  );
}
async function goMarkers(page: Page) {
  const source = await wire(page, "go-content"),
    group = source.options[0];
  const markers = { group: group.heading, a: group.items[0].text, b: group.items[1].text };
  for (const marker of Object.values(markers)) {
    expect(Object.keys(marker)).toEqual(["content"]);
    expect(typeof marker.content).toBe("string");
    expect(marker.content.length).toBeGreaterThan(0);
  }
  return markers;
}
async function chooseRow(page: Page, profile: Profile, row: string) {
  await show(page, profile);
  await popup(page).locator(`.ant-select-item-option[data-select88-row="${row}"]`).click();
  await settle(page);
}
async function enterSearch(page: Page, profile: Profile, query: string) {
  await show(page, profile);
  await page.locator(`#${idOf(profile)}`).fill(query);
  await settle(page);
}
async function refresh(
  page: Page,
  oracle: Page,
  profile: "cache" | "cache-multiple" | "go-content" | "memo-cap",
  version: string,
  revision: number,
) {
  await page.locator(`#select88-${profile}-${version}`).dispatchEvent("click");
  await expect(page.locator(`#select88-${profile}-region`)).toHaveAttribute(
    "data-antgo-revision",
    String(revision + 1),
  );
  await oracle.evaluate(
    (version) => (window as unknown as OracleWindow).select88Oracle.refresh(version),
    version,
  );
  await settle(page);
  await settle(oracle);
}

for (const profile of profiles) {
  test(`Select mapped data ${profile} keeps locked native raw records, display, ARIA and callbacks${profile === "mapped" ? " @smoke" : ""}`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, profile),
      errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const input = declared(profile),
        source = await wire(page, profile);
      expect(
        source.options,
        "Go producer preserves the independently declared original records",
      ).toEqual(input.options);
      expect(source.fieldNames).toEqual(input.fieldNames);
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, actual, "initial", true);
      for (const side of [page, oracle]) await show(side, profile);
      await compare(page, oracle, profile, actual, "opened", true);
      switch (profile) {
        case "mapped":
          for (const side of [page, oracle]) await enterSearch(side, profile, "Bee");
          expect(
            (
              await compare(page, oracle, profile, actual, "arbitrary-array-filter", true)
            ).options.map((row) => row.text),
          ).toEqual(["Beta"]);
          for (const side of [page, oracle]) await choose(side, profile, "Beta");
          await compare(page, oracle, profile, actual, "mapped-choice", true);
          for (const side of [page, oracle])
            await root(side, profile).locator(".ant-select-clear").click();
          await compare(page, oracle, profile, actual, "cleared", true);
          break;
        case "group-label":
          for (const query of ["Displayed heading", "FilterAlias", "b"]) {
            for (const side of [page, oracle]) await enterSearch(side, profile, query);
            const state = await compare(
              page,
              oracle,
              profile,
              actual,
              `group-query-${query}`,
              true,
            );
            if (query === "Displayed heading") expect(state.options).toEqual([]);
            if (query === "FilterAlias")
              expect(state.options.map((row) => row.text)).toEqual(["Beta", "Alpha", "Disabled"]);
          }
          for (const side of [page, oracle]) await choose(side, profile, "Beta");
          await compare(page, oracle, profile, actual, "group-value-choice", true);
          break;
        case "empty-null":
          expect((await logical(page, profile)).groups).toEqual(["Empty group", "Null group"]);
          expect((await logical(page, profile)).options.map((row) => row.text)).toEqual([
            "Plain leaf",
          ]);
          for (const query of ["Empty source", "Null source", "plain"]) {
            for (const side of [page, oracle]) await enterSearch(side, profile, query);
            await compare(page, oracle, profile, actual, `empty-null-${query}`, true);
          }
          for (const side of [page, oracle]) await choose(side, profile, "Plain leaf");
          await compare(page, oracle, profile, actual, "plain-after-empty-groups", true);
          break;
        case "mixed-values":
        case "numeric": {
          const rows =
            profile === "numeric"
              ? ["zero", "fraction", "null", "missing"]
              : ["number", "string", "null", "missing"];
          for (const row of rows) {
            for (const side of [page, oracle]) await chooseRow(side, profile, row);
            await compare(page, oracle, profile, actual, `scalar-identity-${row}`, true);
            for (const side of [page, oracle]) await show(side, profile);
            await compare(page, oracle, profile, actual, `scalar-reopened-${row}`, true);
            if (profile === "mixed-values" && row === "string") {
              // Native CSS selection memo omits search, while ARIA's memo
              // includes it; 0(number) and "0"(string) share the joined key.
              for (const side of [page, oracle]) await enterSearch(side, profile, "0");
              await compare(
                page,
                oracle,
                profile,
                actual,
                "scalar-search-refreshes-only-aria",
                true,
              );
              for (const side of [page, oracle]) await enterSearch(side, profile, "");
              await compare(page, oracle, profile, actual, "scalar-clear-keeps-css-memo", true);
            }
          }
          const selected = actual.events.filter((event) => event.kind === "select");
          expect(selected).toHaveLength(3);
          break;
        }
        case "labelled":
          for (const label of ["Popup Beta", "Popup Alpha"]) {
            for (const side of [page, oracle]) await choose(side, profile, label);
            await compare(page, oracle, profile, actual, `label-source-${label}`, true);
          }
          for (const side of [page, oracle])
            await root(side, profile).locator(".ant-select-clear").click();
          await compare(page, oracle, profile, actual, "labelled-clear", true);
          break;
        case "collisions":
          expect(await page.locator("[data-antgo-select-source]").count()).toBe(0);
          expect((await logical(page, profile)).groups).toEqual(["User group heading"]);
          for (const label of ["Literal content Alpha", "Literal content Beta"]) {
            for (const side of [page, oracle]) await choose(side, profile, label);
            await compare(page, oracle, profile, actual, `literal-collision-${label}`, true);
          }
          break;
        case "arrays":
          for (const row of ["zero-label", "false", "empty-label", "array"]) {
            for (const side of [page, oracle]) await chooseRow(side, profile, row);
            await compare(page, oracle, profile, actual, `array-scalar-${row}`, true);
          }
          for (const side of [page, oracle]) await enterSearch(side, profile, "nested");
          await compare(page, oracle, profile, actual, "recursive-array-filter", true);
          break;
        case "duplicates":
          for (const side of [page, oracle]) await choose(side, profile, "First duplicate");
          expect(
            (await compare(page, oracle, profile, actual, "duplicate-map-last-wins", true))
              .selected,
          ).toBe("Last duplicate");
          for (const side of [page, oracle]) await show(side, profile);
          await compare(page, oracle, profile, actual, "both-duplicate-rows-selected", true);
          break;
        case "style-clear":
          for (const label of ["Inherited semantic color", "Clear semantic color"]) {
            for (const side of [page, oracle]) await choose(side, profile, label);
            await compare(page, oracle, profile, actual, `empty-style-${label}`, true);
          }
          break;
        case "sort-literal":
          expect((await logical(page, profile)).options.map((row) => row.text)).toEqual([
            "Beta",
            "Alpha",
            "Zulu",
          ]);
          for (const side of [page, oracle]) await enterSearch(side, profile, "ignored");
          await compare(page, oracle, profile, actual, "literal-options-recursion", true);
          for (const side of [page, oracle]) await choose(side, profile, "Alpha");
          await compare(page, oracle, profile, actual, "sorted-raw-option-callback", true);
          break;
        case "token-literal":
          for (const side of [page, oracle]) await enterSearch(side, profile, "Alpha,Beta,");
          await compare(page, oracle, profile, actual, "token-literal-value", true);
          for (const side of [page, oracle])
            await side.locator(`#${idOf(profile)}`).press("Backspace");
          await compare(page, oracle, profile, actual, "token-removal", true);
          break;
        case "literal-quirks":
          for (const side of [page, oracle]) {
            await side.locator(`#${idOf(profile)}`).press("ArrowDown");
            await side.locator(`#${idOf(profile)}`).press("Enter");
          }
          await compare(page, oracle, profile, actual, "max-count-literal-navigation", true);
          for (const side of [page, oracle])
            await side.locator(`#${idOf(profile)}`).press("Backspace");
          await compare(page, oracle, profile, actual, "max-count-remove", true);
          for (const side of [page, oracle]) await choose(side, profile, "Beta");
          await compare(page, oracle, profile, actual, "max-count-remapped-click", true);
          break;
        case "tags":
          for (const side of [page, oracle]) await enterSearch(side, profile, "XY");
          await compare(page, oracle, profile, actual, "remapped-temporary-tag", true);
          for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("Enter");
          await compare(page, oracle, profile, actual, "remapped-tag-choice", true);
          for (const side of [page, oracle]) await enterSearch(side, profile, "AB,CD,");
          await compare(page, oracle, profile, actual, "remapped-tags-split", true);
          break;
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select mapped data SSR preserves raw missing/null/array values and native selected labels before runtime starts", async ({
  browser,
}) => {
  const context = await browser.newContext(),
    page = await context.newPage(),
    oracle = await context.newPage();
  await page.route("**/runtime-*.js", (route) => route.abort());
  try {
    for (const profile of [...profiles, "cache", "go-content"] as Profile[]) {
      const response = await page.goto(`/audit/select-data-mapping?profile=${profile}&csp=strict`);
      expect(response?.status()).toBe(200);
      expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
      const markers = profile === "go-content" ? await goMarkers(page) : {};
      const expected = declared(profile, markers),
        source = await wire(page, profile);
      expect(source.options, profile).toEqual(expected.options);
      expect(source.fieldNames, profile).toEqual(expected.fieldNames);
      await oracle.setContent(`<!doctype html><html><body>${expected.html}</body></html>`);
      expect(await logical(page, profile), profile).toEqual(await logical(oracle, profile));
    }
  } finally {
    await context.close();
  }
});

test("Select mapped data rejects an undeclared object label and conflicting typed/raw fields before output", async ({
  request,
}) => {
  for (const profile of ["object-label-invalid", "typed-conflict"]) {
    const response = await request.get(`/audit/select-data-mapping?profile=${profile}&csp=strict`);
    expect(response.status(), profile).toBe(500);
    expect(await response.text()).not.toContain('data-antgo-component="selectbox"');
  }
});

test("Select mapped data cache follows current raw options through removal, missing/null labels and changed FieldNames in real Regions", async ({
  page,
  context,
}) => {
  const profile: Profile = "cache",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const source = await wire(page, profile),
      input = declared(profile);
    expect(source.options).toEqual(input.options);
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await compare(page, oracle, profile, actual, "cache-initial", true);
    let revision = 0;
    for (const version of ["same", "drop", "readd", "missing-label", "null-label", "rename"]) {
      await refresh(page, oracle, profile, version, ++revision);
      await compare(page, oracle, profile, actual, `cache-${version}-closed`, true);
      for (const side of [page, oracle]) await show(side, profile);
      await compare(page, oracle, profile, actual, `cache-${version}-opened`, true);
      // Keep the original selection through every replacement: current records
      // override cached records, undefined keeps the cached label, null clears it.
      // The final clear checks the remapped selection's callback shape.
      if (version === "rename") {
        for (const side of [page, oracle])
          await root(side, profile).locator(".ant-select-clear").click();
        await compare(page, oracle, profile, actual, "cache-renamed-clear", true);
      }
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

function selectionCheckbox(page: Page, value: string) {
  return root(page, "go-content").locator(
    `.ant-select-content [data-select88-label="${value}"] input[type=checkbox]`,
  );
}
function optionCheckbox(page: Page, value: string) {
  return popup(page).locator(`[data-select88-label="${value}"] input[type=checkbox]`);
}
async function uniqueIDs(page: Page) {
  expect(
    await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    }),
  ).toEqual([]);
}

test("Select mapped Go labels use only declared content, retain child identity during filtering and preserve original option callbacks through Region restore", async ({
  page,
  context,
}) => {
  const profile: Profile = "go-content",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const markers = await goMarkers(page),
      source = await wire(page, profile);
    expect(source.options).toEqual(declared(profile, markers).options);
    const nativeErrors = await native(oracle, profile, await environment(page, profile), markers);
    await compare(page, oracle, profile, actual, "go-initial", true);
    for (const side of [page, oracle]) {
      await selectionCheckbox(side, "a").check();
      await show(side, profile);
      await optionCheckbox(side, "a").check();
      // The real Checkbox click also selects its option and closes single mode.
      // Await that commit before reopening; Go content preparation can defer it.
      await expect(side.locator(`#${idOf(profile)}`)).toHaveAttribute("aria-expanded", "false");
      await show(side, profile);
      await optionCheckbox(side, "a").evaluate((node) => {
        (globalThis as unknown as { select88OptionNode: Element }).select88OptionNode = node;
      });
      await enterSearch(side, profile, "Alpha");
      expect(
        await optionCheckbox(side, "a").evaluate(
          (node) =>
            node === (globalThis as unknown as { select88OptionNode: Element }).select88OptionNode,
        ),
      ).toBe(true);
      await expect(optionCheckbox(side, "a")).toBeChecked();
    }
    await compare(page, oracle, profile, actual, "go-retained-filter", true);
    for (const side of [page, oracle]) {
      await enterSearch(side, profile, "Beta");
      await expect(optionCheckbox(side, "a")).toHaveCount(0);
    }
    await compare(page, oracle, profile, actual, "go-removed-filter", true);
    for (const side of [page, oracle]) {
      await enterSearch(side, profile, "Alpha");
      expect(
        await optionCheckbox(side, "a").evaluate(
          (node) =>
            node === (globalThis as unknown as { select88OptionNode: Element }).select88OptionNode,
        ),
      ).toBe(false);
      await expect(optionCheckbox(side, "a")).not.toBeChecked();
      await expect(selectionCheckbox(side, "a")).toBeChecked();
      await enterSearch(side, profile, "");
      await popup(side).locator('[data-select88-label="b"] > strong').click();
    }
    await compare(page, oracle, profile, actual, "go-choice-b", true);
    await refresh(page, oracle, profile, "same", 1);
    await compare(page, oracle, profile, actual, "go-same-region", true);
    for (const side of [page, oracle]) {
      await show(side, profile);
      await popup(side).locator('[data-select88-label="a"] > strong').click();
    }
    await compare(page, oracle, profile, actual, "go-choice-after-restore", true);
    await uniqueIDs(page);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

async function regionState(page: Page, profile: "cache" | "go-content") {
  return page.locator(`#select88-${profile}-region`).evaluate((node) => ({
    html: node.outerHTML,
    popups: [...document.querySelectorAll(".ant-select-dropdown")].map((popup) => popup.outerHTML),
    styles: [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
      id: style.id,
      text: style.textContent,
      rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
    })),
    focus: document.activeElement?.id ?? "",
  }));
}

async function assertRegionUnchanged(
  page: Page,
  profile: "cache" | "go-content",
  before: Awaited<ReturnType<typeof regionState>>,
) {
  const after = await regionState(page, profile);
  if (!isDeepStrictEqual(after, before)) {
    const output = test.info().outputPath("region-rollback-state.json");
    await writeFile(output, JSON.stringify({ before, after }, null, 2));
    await test
      .info()
      .attach("region-rollback-state", { path: output, contentType: "application/json" });
  }
  expect(after).toEqual(before);
}

test("Select mapped Go metadata preflight rejects a corrupt Region and preserves old DOM, CSS, focus, child state and callback cache before recovery", async ({
  page,
  context,
}) => {
  const profile: Profile = "go-content",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(
      oracle,
      profile,
      await environment(page, profile),
      await goMarkers(page),
    );
    for (const side of [page, oracle]) {
      await selectionCheckbox(side, "a").check();
      await enterSearch(side, profile, "Alpha");
    }
    await compare(page, oracle, profile, actual, "metadata-before-failure", true);
    await page.locator(`#${idOf(profile)}`).focus();
    await expect.poll(() => actual.pending.size).toBe(0);
    const before = await regionState(page, profile),
      events = structuredClone(actual.events);
    await selectionCheckbox(page, "a").evaluate((node) => {
      (globalThis as unknown as { select88SelectionNode: Element }).select88SelectionNode = node;
    });
    await page.route(
      "**/actions/select88/go-content/fail",
      async (route) => {
        const response = await route.fetch(),
          body = await response.json();
        expect(body.fragments).toHaveLength(1);
        const doc = await page.evaluate((html) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          const node = template.content.querySelector<HTMLElement>(
            '[data-antgo-component="selectbox"]',
          );
          if (!node) throw Error("missing Region Select");
          const data = JSON.parse(node.dataset.antgoProps ?? "");
          if (!data.optionMetadata?.length) throw Error("missing Region metadata");
          data.optionMetadata[0].path = [999];
          node.dataset.antgoProps = JSON.stringify(data);
          return template.innerHTML;
        }, body.fragments[0].html);
        body.fragments[0].html = doc;
        await route.fulfill({ response, json: body });
      },
      { times: 1 },
    );
    await page.locator("#select88-go-content-fail").dispatchEvent("click");
    await expect
      .poll(() => errors.filter((error) => /metadata.*target|target.*missing/i.test(error)).length)
      .toBeGreaterThan(0);
    await assertRegionUnchanged(page, profile, before);
    expect(actual.events).toEqual(events);
    expect(
      await selectionCheckbox(page, "a").evaluate(
        (node) =>
          node ===
          (globalThis as unknown as { select88SelectionNode: Element }).select88SelectionNode,
      ),
    ).toBe(true);
    await expect(selectionCheckbox(page, "a")).toBeChecked();
    await refresh(page, oracle, profile, "same", 1);
    await compare(page, oracle, profile, actual, "metadata-valid-recovery", true);
    for (const side of [page, oracle]) {
      await enterSearch(side, profile, "Beta");
      await popup(side).locator('[data-select88-label="b"] > strong').click();
    }
    await compare(page, oracle, profile, actual, "metadata-callback-after-recovery", true);
    expect(errors.every((error) => /metadata.*target|target.*missing/i.test(error))).toBe(true);
    await healthy(page, [], nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select mapped virtual data honors literal keys, bounded windows, native hidden ARIA and raw metadata callbacks", async ({
  page,
  context,
}) => {
  const profile: Profile = "virtual",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    expect((await wire(page, profile)).options).toEqual(declared(profile).options);
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "virtual-initial", true);
    expect(await popup(page).locator(".ant-select-item-option").count()).toBeLessThan(30);
    await page.locator("#select88-virtual-key").dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as OracleWindow).select88Oracle.scrollKey());
    for (const side of [page, oracle])
      await expect(popup(side).locator('.ant-select-item-option[data-row="777"]')).toBeVisible();
    await compare(page, oracle, profile, actual, "virtual-key-scroll", true);
    for (const side of [page, oracle])
      await popup(side).locator('.ant-select-item-option[data-row="777"]').click();
    await compare(page, oracle, profile, actual, "virtual-raw-choice", true);
    for (const side of [page, oracle]) await enterSearch(side, profile, "id-999");
    await compare(page, oracle, profile, actual, "virtual-mapped-value-filter", true);
    for (const side of [page, oracle]) await choose(side, profile, "Mapped option 999");
    await compare(page, oracle, profile, actual, "virtual-filtered-choice", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select mapped data allows real narrow-screen touch filtering and selection @chromium-only", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage(),
    oracle = await context.newPage();
  const profile: Profile = "mapped",
    actual = requests(page, profile),
    errors = await open(page, profile);
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(profile)}`).tap();
      await side.locator(`#${idOf(profile)}`).fill("Bee");
    }
    await compare(page, oracle, profile, actual, "touch-filter", true);
    for (const side of [page, oracle])
      await popup(side)
        .locator(".ant-select-item-option")
        .filter({ hasText: /^Beta$/ })
        .tap();
    expect((await compare(page, oracle, profile, actual, "touch-selection", true)).selected).toBe(
      "Beta",
    );
    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        scale: visualViewport?.scale,
      })),
    ).toEqual({ width: 390, client: 390, scale: 1 });
    await healthy(page, errors, nativeErrors);
  } finally {
    await context.close();
  }
});

// Removal snapshots must retain the entire leaf even when its mapped options
// property is unrelated JSON; this is different from a root option group.
test("Select mapped cached child survives removal and deselection returns its original opaque data", async ({
  page,
  context,
}) => {
  const profile: Profile = "cache-multiple",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    expect((await wire(page, profile)).options).toEqual(declared(profile).options);
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await refresh(page, oracle, profile, "drop", 1);
    await compare(page, oracle, profile, actual, "removed-leaf-cache", true);
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("Backspace");
    await compare(page, oracle, profile, actual, "removed-leaf-deselect", true);
    expect(actual.events.filter((event) => event.kind === "deselect")).toHaveLength(1);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

// Finite Go rendering cannot redirect a cached source to a different mapped
// value. Native React can retain the old element; this explicit boundary must
// reject the replacement atomically until a renderer can supply that old source.
test("Select mapped cached Go label rejects positional source reassignment and preserves the exact old tree before recovery", async ({
  page,
  context,
}) => {
  const profile: Profile = "go-content",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const markers = await goMarkers(page),
      nativeErrors = await native(oracle, profile, await environment(page, profile), markers);
    for (const side of [page, oracle]) {
      await selectionCheckbox(side, "a").check();
      await show(side, profile);
    }
    await compare(page, oracle, profile, actual, "source-before-reassignment", true);
    await page.locator(`#${idOf(profile)}`).focus();
    await expect.poll(() => actual.pending.size).toBe(0);
    await selectionCheckbox(page, "a").evaluate((node) => {
      (globalThis as unknown as { select88OldGoSource: Element }).select88OldGoSource = node;
    });
    const before = await regionState(page, profile),
      events = structuredClone(actual.events);
    const replacement = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/select88/go-content/replace-source",
    );
    await page.locator("#select88-go-content-replace-source").dispatchEvent("click");
    const response = await replacement;
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.fragments).toHaveLength(1);
    const next = await page.evaluate((html) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      const node = template.content.querySelector<HTMLElement>(
        '[data-antgo-component="selectbox"]',
      );
      if (!node) throw Error("missing replacement Select");
      return JSON.parse(node.dataset.antgoProps ?? "").options;
    }, body.fragments[0].html);
    expect(next[0].items).toHaveLength(1);
    expect(next[0].items[0].id).toBe("b");
    expect(next[0].items[0].text).toEqual(markers.a);
    await expect
      .poll(
        () =>
          errors.filter((error) => /cached Go label source changed.*renderer/i.test(error)).length,
      )
      .toBeGreaterThan(0);
    await assertRegionUnchanged(page, profile, before);
    expect(actual.events).toEqual(events);
    expect(
      await selectionCheckbox(page, "a").evaluate(
        (node) =>
          node === (globalThis as unknown as { select88OldGoSource: Element }).select88OldGoSource,
      ),
    ).toBe(true);
    await expect(selectionCheckbox(page, "a")).toBeChecked();
    await refresh(page, oracle, profile, "same", 1);
    await compare(page, oracle, profile, actual, "source-valid-recovery", true);
    for (const side of [page, oracle]) {
      await show(side, profile);
      await popup(side).locator('[data-select88-label="b"] > strong').click();
    }
    await compare(page, oracle, profile, actual, "source-callback-after-recovery", true);
    expect(errors.every((error) => /cached Go label source changed.*renderer/i.test(error))).toBe(
      true,
    );
    await healthy(page, [], nativeErrors);
  } finally {
    await oracle.close();
  }
});

// A mixed local draft is valid without a Go model or OnChange. The replacement
// introduces a public []string controlled value while retaining native memo state.
test("Select mapped memo maxCount separates current keyboard capacity from the memoized pointer row guard", async ({
  page,
  context,
}) => {
  const profile: Profile = "memo-cap",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    expect((await wire(page, profile)).options).toEqual(declared(profile).options);
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) await choose(side, profile, "Number");
    await compare(page, oracle, profile, actual, "memo-cap-local-number", true);
    await refresh(page, oracle, profile, "controlled", 1);
    const controlled = await compare(
      page,
      oracle,
      profile,
      actual,
      "memo-cap-controlled-string",
      true,
    );
    expect(controlled.selected).toContain("String");
    expect(
      controlled.options.map((row) => ({
        text: row.text,
        selected: row.selected,
        disabled: row.disabled,
      })),
    ).toEqual([
      { text: "Number", selected: true, disabled: false },
      { text: "String", selected: false, disabled: true },
    ]);
    const before = structuredClone(actual.events);
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(profile)}`).press("ArrowDown");
      await side.locator(`#${idOf(profile)}`).press("Enter");
    }
    await compare(page, oracle, profile, actual, "memo-cap-keyboard-current-limit", true);
    expect(actual.events).toEqual(before);
    for (const side of [page, oracle]) await choose(side, profile, "Number");
    expect(
      (await compare(page, oracle, profile, actual, "memo-cap-pointer-memo-limit", true)).selected,
    ).toContain("String");
    expect(actual.events.filter((event) => event.kind === "select")).toHaveLength(2);
    expect(actual.events.some((event) => event.kind === "change")).toBe(false);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});
