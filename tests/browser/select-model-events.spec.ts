import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile =
  | "nullable-default"
  | "nullable-controlled"
  | "nullable-null-option"
  | "dynamic-single"
  | "dynamic-negative-zero"
  | "dynamic-labelled"
  | "dynamic-multiple"
  | "labelled-multiple"
  | "form-labelled"
  | "events-single"
  | "events-multiple"
  | "events-tags"
  | "events-stop"
  | "active-group"
  | "popup-scroll"
  | "portal-focus"
  | "autofocus";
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
type Callback = { kind: string; data: unknown; sensor?: { inputPhase?: number } };
type OracleWindow = Window & {
  select89Oracle: {
    events: Callback[];
    mount(profile: Profile, environment: Environment, markers?: Record<string, unknown>): void;
    host(environment: Environment): void;
    refresh(version: string): void;
    set(action: string): void;
    model(): unknown;
    scroll(): void;
  };
};
const idOf = (profile: Profile) => `select89-${profile}`;
const factory = `
const h=React.createElement,events=[];let markerMap={},currentProfile,currentVersion='initial',setModel,modelValue,formInstance;
const phases=new Map();
const fields={value:'id',label:'text',options:'items',groupLabel:'heading'};
const choices=()=>[{id:0,text:'Number zero','data-select89-row':'number',content:'public-number',props:false},{id:'0',text:'String zero','data-select89-row':'string',styleKey:'public-string',props:null},{id:null,text:'Null choice','data-select89-row':'null'},{id:'a',text:'Alpha','data-select89-row':'a',details:{revision:1}},{id:'b',text:'Beta','data-select89-row':'b',title:'Beta title'},{id:'d',text:'Disabled',disabled:true,'data-select89-row':'disabled'},{text:'Missing','data-select89-row':'missing'}];
const named=profile=>profile.startsWith('events-')||['active-group','popup-scroll','portal-focus','autofocus'].includes(profile);
const bridge=value=>{if(React.isValidElement(value)){const marker=value.props['data-select89-marker'];if(typeof marker!=='string'||!(marker in markerMap))throw Error('undeclared Go source bridge');return markerMap[marker];}if(Array.isArray(value))return value.map(bridge);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,bridge(item)]));return value;};
const typedLabel=value=>value==null?null:{value:computedValue(value.value),label:computedValue(bridge(value.label))};
const changeValue=(profile,value)=>profile==='labelled-multiple'?(value||[]).map(typedLabel):profile.startsWith('nullable-')||['dynamic-labelled','form-labelled'].includes(profile)?typedLabel(value):computedValue(bridge(value));
function eventRecord(kind,event,origin,profile){const raw=event.nativeEvent||event;const root=origin||event.currentTarget;const data=domSnapshot(root,raw);if(!data.currentTargetID&&root?.classList?.contains('ant-select'))data.currentTargetID='select89-'+profile+'-root';if(kind==='focus'||kind==='blur')data.type=kind;events.push({kind,data,...(kind==='input-keydown'?{sensor:{inputPhase:phases.get(raw.timeStamp)}}:{})});}
function modelInitial(profile){if(profile==='dynamic-labelled')return {value:'a',label:undefined};if(profile==='labelled-multiple')return [{value:0,label:undefined},{value:'0',label:null}];if(profile==='dynamic-negative-zero')return -0;if(profile==='portal-focus')return 'a';if(profile.includes('multiple')||profile==='events-tags')return [];return undefined;}
function actionValue(profile,action){if(profile==='dynamic-labelled'){if(action==='clear-model')return null;const labels={missing:undefined,null:null,false:false,zero:0,empty:'',array:['Array ',0,false,null]};return {value:'a',label:labels[action.slice(6)]};}if(profile==='labelled-multiple')return action==='null'?null:[];return {undefined:undefined,null:null,zero:0,'string-zero':'0',empty:[]}[action];}
function GoLabel({name,text}){return h('span',{'data-select89-label':name},text+' ',h('button',{type:'button','data-select89-child':name},'child'));}
const nativeRef=React.createRef();
function View({profile,version}){
 const [model,update]=React.useState(()=>modelInitial(profile));const [form]=Form.useForm();setModel=update;modelValue=model;formInstance=form;
 const id='select89-'+profile,p={id,ref:nativeRef,fieldNames:fields,options:choices(),showSearch:true,allowClear:true,placeholder:'选择模型值',virtual:false,style:{width:'320px',maxWidth:'100%'},onChange:(value,option)=>{events.push({kind:'change',data:{value:changeValue(profile,value),option:computedValue(bridge(option))}});if(!profile.startsWith('nullable-')&&profile!=='form-labelled')update(value);},onSelect:(value,option)=>events.push({kind:'select',data:{value:computedValue(bridge(value)),option:computedValue(bridge(option))}}),onDeselect:(value,option)=>events.push({kind:'deselect',data:{value:computedValue(bridge(value)),option:computedValue(bridge(option))}}),onClear:()=>events.push({kind:'clear',data:{}}),onSearch:search=>events.push({kind:'search',data:{search}}),onOpenChange:open=>events.push({kind:'open',data:{open}})};
 if(profile.startsWith('nullable-')){p.labelInValue=true;p.options=[{id:'a',text:'Alpha','data-select89-row':'a'},{id:'b',text:'Beta','data-select89-row':'b'}];if(profile==='nullable-null-option')p.options.push({id:null,text:'Null choice','data-select89-row':'null'});if(profile==='nullable-controlled')p.value=version==='set-b'?{value:'b',label:undefined}:null;else p.defaultValue=null;}
 else if(profile!=='form-labelled')p.value=model;
 if(profile==='dynamic-labelled'||profile==='labelled-multiple'||profile==='form-labelled')p.labelInValue=true;
 if(profile.includes('multiple'))p.mode='multiple';
 if(profile==='events-tags'){p.mode='tags';p.tokenSeparators=[','];}
 if(profile==='active-group'){p.labelInValue=true;p.defaultActiveFirstOption=false;p.options=[{heading:'Group',items:[{id:'d',text:'Disabled',disabled:true,'data-select89-row':'disabled'},{id:'a',text:'Alpha','data-select89-row':'a'},{id:'b',text:'Beta','data-select89-row':'b'},{id:null,text:'Null choice','data-select89-row':'null'},{text:'Missing','data-select89-row':'missing'}]}];}
 if(profile==='autofocus'){p.autoFocus=true;p.defaultOpen=true;}
 if(profile==='popup-scroll'){p.virtual=true;p.options=Array.from({length:1000},(_,i)=>({id:'v-'+i,text:'Value '+i,key:'key-'+i}));}
 if(profile==='portal-focus'){p.optionFilterProp=['search'];p.options=[{id:'a',search:'Alpha',content:'public-a',props:false,text:h(GoLabel,{key:'a',name:'a',text:'Alpha','data-select89-marker':'a'})},{id:'b',search:'Beta',styleKey:'public-b',props:null,text:h(GoLabel,{key:'b',name:'b',text:'Beta','data-select89-marker':'b'})}];}
 if(named(profile)){
  p.onFocus=e=>eventRecord('focus',e,e.currentTarget,profile);p.onBlur=e=>eventRecord('blur',e,e.currentTarget,profile);p.onInputKeyDown=e=>eventRecord('input-keydown',e,e.currentTarget,profile);p.onActive=value=>events.push({kind:'active',data:{value:computedValue(value)}});
  p.onPopupScroll=e=>{const node=e.currentTarget;events.push({kind:'popup-scroll',data:{event:domSnapshot(node,e.nativeEvent||e),scrollTop:node.scrollTop,scrollLeft:node.scrollLeft,clientHeight:node.clientHeight,clientWidth:node.clientWidth,scrollHeight:node.scrollHeight,scrollWidth:node.scrollWidth}});};
  for(const [name,kind]of [['onKeyDownCapture','root-keydown-capture'],['onKeyDown','root-keydown'],['onKeyUp','root-keyup'],['onMouseDownCapture','root-mousedown-capture'],['onMouseDown','root-mousedown'],['onClick','root-click']])p[name]=e=>{const actualRoot=document.getElementById(id)?.closest('.ant-select');if(e.currentTarget!==actualRoot||!actualRoot.contains(e.target))return;if(profile==='events-stop'&&kind==='root-keydown-capture'){e.preventDefault();e.stopPropagation();}eventRecord(kind,e,e.currentTarget,profile);};
 }
 React.useLayoutEffect(()=>{const input=document.getElementById(id);if(input)input.closest('.ant-select').id=id+'-root';});
 let content=h(Select,p);
 if(profile==='form-labelled')content=h(Form,{form,layout:'vertical',name:'select89-form',initialValues:{city:null},onValuesChange:(changed,all)=>events.push({kind:'form-values',data:{changedValues:computedValue(bridge(changed)),allValues:computedValue(bridge(all))}}),onFinish:values=>events.push({kind:'form-finish',data:{values:{city:typedLabel(values.city)}}})},h(Form.Item,{name:'city',label:'City',validateTrigger:'onBlur',rules:[{required:true,message:'请选择城市'}]},content));
 return h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'select89-native'}}},content);
}
function installSensors(){
 document.addEventListener('keydown',event=>{const target=event.target;if(target instanceof HTMLInputElement&&target.id?.startsWith('select89-'))target.addEventListener('keydown',e=>phases.set(e.timeStamp,e.eventPhase),{once:true});},true);
 for(const type of ['focus','blur'])document.addEventListener(type,event=>{const target=event.target,root=target instanceof Element?target.closest('.ant-select'):null,input=root?.querySelector('input[id^="select89-"]');if(root&&input&&named(currentProfile))eventRecord('root-'+type+'-capture',event,root,currentProfile);},true);
}
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.6.7"],
    ["@rc-component/select", "1.10.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `import React from 'react';import {createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Select,ConfigProvider,Form}from'antd';import zhCN from'antd/locale/zh_CN';import{computedValue}from'../../internal/browser/shared/computed.ts';import{domSnapshot}from'../../internal/browser/shared/dom-events.ts';
${factory}
let root;
function host(env){const holder=document.getElementById('holder');document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';Object.assign(holder.style,env.css,{position:'absolute',left:'0px',top:'0px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);const rect=holder.querySelector('.ant-select')?.getBoundingClientRect();holder.style.left=(env.x-(rect?rect.x+scrollX:0))+'px';holder.style.top=(env.y-(rect?rect.y+scrollY:0))+'px';}
installSensors();
globalThis.select89Oracle={events,host,mount(profile,env,markers){currentProfile=profile;markerMap=markers||{};host(env);root??=createRoot(document.getElementById('holder'));flushSync(()=>root.render(React.createElement(View,{profile,version:currentVersion})));},refresh(version){currentVersion=version;flushSync(()=>root.render(React.createElement(View,{profile:currentProfile,version})));},set(action){flushSync(()=>{if(currentProfile==='form-labelled'){if(action==='reset')formInstance.resetFields();else if(action==='submit')formInstance.submit();else formInstance.setFieldValue('city',action==='null'?null:{value:'b',label:undefined});}else setModel(actionValue(currentProfile,action));});},model(){return currentProfile==='form-labelled'?formInstance.getFieldValue('city'):modelValue;},scroll(){nativeRef.current.scrollTo({top:96});}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing native model bundle");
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
    (globalThis as unknown as { select89CSP: string[] }).select89CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const response = await page.goto(`/audit/select-model-events?profile=${profile}&csp=strict`);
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
async function native(
  page: Page,
  profile: Profile,
  env: Environment,
  markers: Record<string, unknown> = {},
) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locked Select model events oracle</title><style>body{margin:0}</style></head><body><button id="select89-outside" type="button">outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, env, markers }) =>
      (window as unknown as OracleWindow).select89Oracle.mount(profile, env, markers),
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
  const prefix = `/events/select89/${profile}/`;
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !pathname.startsWith(prefix)) return;
    const envelope = request.postDataJSON();
    if (
      envelope.instance !== `${idOf(profile)}-root` &&
      !(profile === "form-labelled" && envelope.instance === "select89-form")
    )
      return;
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
  await oracle.evaluate((env) => (window as unknown as OracleWindow).select89Oracle.host(env), env);
  await settle(page);
  await settle(oracle);
  const received = await logical(page, profile),
    expected = await logical(oracle, profile);
  const events = await oracle.evaluate(
    () => (window as unknown as OracleWindow).select89Oracle.events,
  );
  await compareCallbacks(page, oracle, actual, events, profile);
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
function eventComparable(
  record: Callback,
  side: "go" | "native",
  screenOrigin: { x: number; y: number },
) {
  const copy = structuredClone(record) as Callback & { data: Record<string, unknown> };
  delete copy.sensor;
  const normalize = (data: unknown) => {
    if (!data || typeof data !== "object" || !("properties" in data)) return;
    const snapshot = data as { properties: Record<string, { kind: string; number?: string }> };
    const stamp = snapshot.properties.timeStamp;
    expect(stamp?.kind, "native timestamp remains present").toBe("number");
    expect(Number.isFinite(Number(stamp.number))).toBe(true);
    expect(Number(stamp.number)).toBeGreaterThanOrEqual(0);
    // Browser monotonic clocks differ between pages. Preserve the raw packet and
    // all property names; only the non-comparable numeric clock is canonicalized.
    snapshot.properties.timeStamp = { kind: "number", number: "0" };
    // Firefox can create pages at different top-level screen origins. Compare
    // screen coordinates in each measured window frame, retaining both fields
    // and their original packets; client coordinates remain unmodified.
    for (const [name, origin] of [
      ["screenX", screenOrigin.x],
      ["screenY", screenOrigin.y],
    ] as const) {
      const coordinate = snapshot.properties[name];
      if (!coordinate) continue;
      expect(coordinate.kind).toBe("number");
      expect(Number.isFinite(Number(coordinate.number))).toBe(true);
      snapshot.properties[name] = {
        kind: "number",
        number: String(Number(coordinate.number) - origin),
      };
    }
    if (record.kind === "input-keydown") {
      expect(snapshot.properties.eventPhase).toEqual({
        kind: "number",
        number: side === "go" ? "2" : "3",
      });
      if (side === "native") {
        expect(
          record.sensor?.inputPhase,
          "same real native key event observed at its input target",
        ).toBe(2);
        // Go SDK input handlers run at the actual native target. React invokes
        // its public input callback from delegation. This is the declared bridge.
        snapshot.properties.eventPhase = { kind: "number", number: "2" };
      }
    }
  };
  normalize(copy.data);
  if (record.kind === "popup-scroll") normalize(copy.data.event);
  return { kind: copy.kind, data: copy.data };
}
async function compareCallbacks(
  page: Page,
  oracle: Page,
  actual: ReturnType<typeof requests>,
  expected: Callback[],
  profile: Profile,
) {
  let countError: unknown;
  try {
    await expect.poll(() => actual.events.length).toBe(expected.length);
  } catch (error) {
    countError = error;
  }
  const measureOrigin = (page: Page) =>
    page.evaluate(() => ({ x: window.screenX, y: window.screenY }));
  const [goOrigin, nativeOrigin] = await Promise.all([measureOrigin(page), measureOrigin(oracle)]);
  for (const origin of [goOrigin, nativeOrigin]) {
    expect(Number.isFinite(origin.x)).toBe(true);
    expect(Number.isFinite(origin.y)).toBe(true);
  }
  const received = actual.events.map((event) => eventComparable(event, "go", goOrigin)),
    wanted = expected.map((event) => eventComparable(event, "native", nativeOrigin));
  if (countError || !isDeepStrictEqual(received, wanted)) {
    const output = test.info().outputPath(`${profile}-callback-raw.json`);
    await writeFile(
      output,
      JSON.stringify(
        {
          receivedRaw: actual.events,
          expectedRaw: expected,
          screenOrigins: { go: goOrigin, native: nativeOrigin },
          receivedComparable: received,
          expectedComparable: wanted,
        },
        null,
        2,
      ),
    );
    await test.info().attach("callback-raw", { path: output, contentType: "application/json" });
  }
  expect(received).toEqual(wanted);
}
async function profileWire(page: Page, profile: Profile) {
  return root(page, profile).evaluate((node) =>
    JSON.parse(node.getAttribute("data-antgo-props") ?? ""),
  );
}
async function markers(page: Page) {
  const c = await profileWire(page, "portal-focus");
  return { a: c.options[0].text, b: c.options[1].text };
}
async function row(page: Page, profile: Profile, name: string) {
  await show(page, profile);
  await popup(page).locator(`.ant-select-item-option[data-select89-row="${name}"]`).click();
  await settle(page);
}
async function search(page: Page, profile: Profile, value: string) {
  await show(page, profile);
  await page.locator(`#${idOf(profile)}`).fill(value);
  await settle(page);
}
async function setValue(page: Page, oracle: Page, profile: Profile, action: string) {
  await page.locator(`#select89-${profile}-${action}`).dispatchEvent("click");
  await oracle.evaluate(
    (action) => (window as unknown as OracleWindow).select89Oracle.set(action),
    action,
  );
  await settle(page);
  await settle(oracle);
}
async function probe(page: Page, profile: Profile, name: string) {
  await expect(page.locator(`#select89-${profile}-is-${name}`)).toBeDisabled();
}
async function region(page: Page, oracle: Page, profile: Profile, version: string) {
  const target = page.locator(`#select89-${profile}-region`),
    before = Number(await target.getAttribute("data-antgo-revision"));
  await page.locator(`#select89-${profile}-${version}`).dispatchEvent("click");
  await expect(target).toHaveAttribute("data-antgo-revision", String(before + 1));
  await oracle.evaluate(
    (version) => (window as unknown as OracleWindow).select89Oracle.refresh(version),
    version,
  );
  await settle(page);
  await settle(oracle);
}
async function mirrorMatches(page: Page, oracle: Page, profile: Profile) {
  // The disabled mirror has no placeholder. Compare the selected value nodes,
  // while the primary control's full presentation still includes its placeholder.
  const valueText = (page: Page, selector: string) =>
    page.locator(selector).evaluate((content) => {
      const copy = content.cloneNode(true);
      if (!(copy instanceof Element)) throw Error("missing mirror value content");
      for (const placeholder of copy.querySelectorAll(".ant-select-placeholder"))
        placeholder.remove();
      return copy.textContent;
    });
  const received = await valueText(page, `#select89-${profile}-mirror-root .ant-select-content`);
  expect(received).toBe(await valueText(oracle, `#${idOf(profile)}-root .ant-select-content`));
}

for (const profile of [
  "nullable-default",
  "nullable-controlled",
  "nullable-null-option",
] as Profile[]) {
  test(`Select model ${profile} keeps literal outer null and native labelled callbacks`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, profile),
      errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const c = await profileWire(page, profile);
      expect(c.value).toBeNull();
      expect(c.valueCodec.kind).toBe("object");
      expect(c.valueCodec.nullable).toBe(true);
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, actual, "nullable-initial", true);
      for (const side of [page, oracle]) await row(side, profile, "a");
      await compare(page, oracle, profile, actual, "nullable-choice", true);
      if (profile === "nullable-controlled") {
        expect((await logical(page, profile)).selected).toBe("选择模型值");
        await region(page, oracle, profile, "set-b");
        await compare(page, oracle, profile, actual, "nullable-controlled-b", true);
        await region(page, oracle, profile, "restore-null");
        await compare(page, oracle, profile, actual, "nullable-controlled-null", true);
      } else {
        for (const side of [page, oracle])
          await root(side, profile).locator(".ant-select-clear").click();
        await compare(page, oracle, profile, actual, "nullable-clear", true);
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

for (const profile of ["dynamic-single", "dynamic-negative-zero"] as Profile[]) {
  test(`Select model ${profile} preserves stored computed envelopes, scalar identity and clear-to-undefined${profile === "dynamic-single" ? " @smoke" : ""}`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, profile),
      errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const c = await profileWire(page, profile);
      expect(c.valueCodec).toEqual({ kind: "value" });
      expect(c.value).toEqual(
        profile === "dynamic-negative-zero"
          ? { kind: "number", number: "-0" }
          : { kind: "undefined" },
      );
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, actual, "dynamic-initial", true);
      if (profile === "dynamic-negative-zero") await probe(page, profile, "negative-zero");
      else await probe(page, profile, "undefined");
      for (const name of ["number", "string", "null", "missing"]) {
        for (const side of [page, oracle]) await row(side, profile, name);
        await compare(page, oracle, profile, actual, `dynamic-${name}`, true);
        if (name === "number")
          await probe(
            page,
            profile,
            profile === "dynamic-negative-zero" ? "negative-zero" : "zero",
          );
        if (name === "string") await probe(page, profile, "string-zero");
        if (name === "null" || name === "missing") await probe(page, profile, "null");
      }
      for (const side of [page, oracle])
        await root(side, profile).locator(".ant-select-clear").click();
      await compare(page, oracle, profile, actual, "dynamic-cleared", true);
      await probe(page, profile, "undefined");
      for (const action of ["zero", "string-zero", "null", "undefined"]) {
        await setValue(page, oracle, profile, action);
        await compare(page, oracle, profile, actual, `dynamic-set-${action}`, true);
        await probe(page, profile, action);
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select model typed dynamic label fields keep missing, null, false, zero, empty and array labels through Bind and callbacks", async ({
  page,
  context,
}) => {
  const profile: Profile = "dynamic-labelled",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const c = await profileWire(page, profile);
    expect(c.value).toEqual({
      value: { kind: "string", scalar: "a" },
      label: { kind: "undefined" },
    });
    expect(c.valueCodec.properties.value.kind).toBe("value");
    expect(c.valueCodec.properties.label.kind).toBe("value");
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await compare(page, oracle, profile, actual, "typed-initial", true);
    await mirrorMatches(page, oracle, profile);
    for (const name of ["missing", "null", "false", "zero", "empty", "array"]) {
      await setValue(page, oracle, profile, `label-${name}`);
      await compare(page, oracle, profile, actual, `typed-label-${name}`, true);
      await probe(page, profile, `label-${name}`);
      await mirrorMatches(page, oracle, profile);
    }
    for (const side of [page, oracle]) await row(side, profile, "b");
    await compare(page, oracle, profile, actual, "typed-choice-b", true);
    await probe(page, profile, "chosen-b");
    await mirrorMatches(page, oracle, profile);
    await setValue(page, oracle, profile, "clear-model");
    await compare(page, oracle, profile, actual, "typed-null-model", true);
    await probe(page, profile, "clear-model");
    await mirrorMatches(page, oracle, profile);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select model dynamic multiple stores arrays once and preserves numeric/string values through select, remove and clear", async ({
  page,
  context,
}) => {
  const profile: Profile = "dynamic-multiple",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await probe(page, profile, "empty");
    for (const name of ["number", "string"]) {
      for (const side of [page, oracle]) await row(side, profile, name);
      await compare(page, oracle, profile, actual, `multiple-${name}`, true);
      await probe(page, profile, name === "number" ? "list-number" : "list-both");
    }
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("Backspace");
    await compare(page, oracle, profile, actual, "multiple-backspace", true);
    await probe(page, profile, "list-number");
    for (const side of [page, oracle])
      await root(side, profile).locator(".ant-select-clear").click();
    await compare(page, oracle, profile, actual, "multiple-clear", true);
    await probe(page, profile, "empty");
    await setValue(page, oracle, profile, "null");
    await compare(page, oracle, profile, actual, "multiple-null-model", true);
    await probe(page, profile, "null");
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select model typed labelled array callbacks preserve both nested field codecs and explicit null versus empty array", async ({
  page,
  context,
}) => {
  const profile: Profile = "labelled-multiple",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await compare(page, oracle, profile, actual, "label-array-initial", true);
    await mirrorMatches(page, oracle, profile);
    for (const side of [page, oracle]) await row(side, profile, "a");
    await compare(page, oracle, profile, actual, "label-array-add", true);
    await mirrorMatches(page, oracle, profile);
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("Backspace");
    await compare(page, oracle, profile, actual, "label-array-remove", true);
    for (const action of ["null", "empty"]) {
      await setValue(page, oracle, profile, action);
      await compare(page, oracle, profile, actual, `label-array-${action}`, true);
      await probe(page, profile, action);
      await mirrorMatches(page, oracle, profile);
    }
    for (const side of [page, oracle]) await row(side, profile, "b");
    await compare(page, oracle, profile, actual, "label-array-after-null", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select model nullable labelled Form values retain stored codecs through user change, silent SetFieldValue, submit and Reset", async ({
  page,
  context,
}) => {
  const profile: Profile = "form-labelled",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await compare(page, oracle, profile, actual, "form-initial", true);
    await probe(page, profile, "null-model");
    for (const side of [page, oracle]) await row(side, profile, "a");
    await compare(page, oracle, profile, actual, "form-user-a", true);
    await probe(page, profile, "chosen-a");
    await page.locator("#select89-form-labelled-submit").dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89Oracle.set("submit"));
    await compare(page, oracle, profile, actual, "form-submit", true);
    for (const action of ["set", "null", "reset"]) {
      await setValue(page, oracle, profile, action);
      await compare(page, oracle, profile, actual, `form-${action}`, true);
      await probe(page, profile, action === "set" ? "set-b" : "null-model");
    }
    for (const side of [page, oracle]) {
      await show(side, profile);
      await side.locator(`#${idOf(profile)}`).press("Escape");
      await side.locator("#select89-outside").focus();
    }
    await expect(page.locator(".ant-form-item-explain-error")).toHaveText("请选择城市");
    await expect(oracle.locator(".ant-form-item-explain-error")).toHaveText("请选择城市");
    await compare(page, oracle, profile, actual, "form-blur-required", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

for (const profile of ["events-single", "events-multiple", "events-tags"] as Profile[]) {
  test(`Select public ${profile} matches native callback order, full DOM snapshots and root phases`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, profile),
      errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, actual, "events-initial", true);
      for (const side of [page, oracle]) {
        await show(side, profile);
        const input = side.locator(`#${idOf(profile)}`);
        await input.press("ArrowDown");
        if (profile === "events-single") {
          // Single selection closes via MessageChannel. Release Enter after
          // that task on both pages so keyup has the same ordering.
          await expect(input).toBeFocused();
          await side.keyboard.down("Enter");
          try {
            await expect(input).toHaveAttribute("aria-expanded", "false");
            await expect(input).toBeFocused();
          } finally {
            await side.keyboard.up("Enter");
          }
        } else await input.press("Enter");
      }
      await compare(page, oracle, profile, actual, "events-key-select", true);
      for (const side of [page, oracle])
        await search(side, profile, profile === "events-tags" ? "New tag" : "a");
      await compare(page, oracle, profile, actual, "events-search", true);
      for (const side of [page, oracle]) await side.locator("#select89-outside").focus();
      await compare(page, oracle, profile, actual, "events-blur", true);
      if (profile === "events-tags") {
        for (const side of [page, oracle]) {
          await show(side, profile);
          await expect(
            popup(side).locator(".ant-select-item-option").filter({ hasText: "New tag" }),
          ).toHaveCount(1);
          await expect(
            root(side, profile)
              .locator(".ant-select-selection-item")
              .filter({ hasText: "New tag" }),
          ).toHaveCount(1);
        }
        await compare(page, oracle, profile, actual, "events-tag-before-remove", true);
        const nativeBefore = await oracle.evaluate(
          () => (window as unknown as OracleWindow).select89Oracle.events.length,
        );
        const rowsBefore = await popup(oracle).locator(".ant-select-item-option").count();
        for (const side of [page, oracle]) {
          await root(side, profile)
            .locator(".ant-select-selection-item")
            .filter({ hasText: "New tag" })
            .locator(".ant-select-selection-item-remove")
            .click();
          await expect(
            popup(side).locator(".ant-select-item-option").filter({ hasText: "New tag" }),
          ).toHaveCount(0);
          await expect(popup(side).locator(".ant-select-item-option")).toHaveCount(rowsBefore - 1);
        }
        // Compare the real native callback sequence and every root capture DTO,
        // including the stopped remove click; do not fabricate an Active event.
        await compare(page, oracle, profile, actual, "events-tag-default-remove", true);
        const nativeRemoval = await oracle.evaluate(
          (start) => (window as unknown as OracleWindow).select89Oracle.events.slice(start),
          nativeBefore,
        );
        for (const kind of ["change", "deselect", "active"])
          expect(nativeRemoval.filter((event) => event.kind === kind)).toHaveLength(1);
        for (const side of [page, oracle])
          await side.locator(`#${idOf(profile)}`).press("ArrowDown");
        await compare(page, oracle, profile, actual, "events-tag-continued-keyboard", true);
      }
      for (const side of [page, oracle]) {
        await show(side, profile);
        if (profile !== "events-tags") await side.locator(`#${idOf(profile)}`).fill("");
        await row(side, profile, "b");
      }
      await compare(page, oracle, profile, actual, "events-pointer-select", true);
      for (const side of [page, oracle])
        await root(side, profile).locator(".ant-select-clear").click();
      await compare(page, oracle, profile, actual, "events-clear", true);
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select root capture DOMEvents apply synchronous preventDefault and stopPropagation before the input and BaseSelect stages", async ({
  page,
  context,
}) => {
  const profile: Profile = "events-stop",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "stop-open", true);
    const count = actual.events.filter((e) => e.kind === "input-keydown").length;
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("ArrowDown");
    await compare(page, oracle, profile, actual, "stop-key", true);
    expect(actual.events.filter((e) => e.kind === "input-keydown")).toHaveLength(count);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select Active is raw under LabelInValue, skips groups/disabled rows and coalesces the last same-task value including null and undefined", async ({
  page,
  context,
}) => {
  const profile: Profile = "active-group",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "active-empty-initial", true);
    for (const side of [page, oracle]) await side.locator(`#${idOf(profile)}`).press("ArrowDown");
    await compare(page, oracle, profile, actual, "active-first-enabled", true);
    const before = actual.events.filter((e) => e.kind === "active").length;
    for (const side of [page, oracle])
      await side.locator(`#${idOf(profile)}`).evaluate((input) => {
        for (let i = 0; i < 2; i++)
          input.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "ArrowDown",
              code: "ArrowDown",
              keyCode: 40,
              which: 40,
              bubbles: true,
              cancelable: true,
            }),
          );
      });
    await compare(page, oracle, profile, actual, "active-coalesced", true);
    expect(actual.events.filter((e) => e.kind === "active").length - before).toBe(1);
    for (const side of [page, oracle])
      await popup(side).locator('[data-select89-row="missing"]').hover();
    await compare(page, oracle, profile, actual, "active-undefined", true);
    await region(page, oracle, profile, "refresh");
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "active-region", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select PopupScroll captures the real virtual holder metrics once per native scroll and keeps scroll state across Region restore", async ({
  page,
  context,
}) => {
  const profile: Profile = "popup-scroll",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "scroll-initial", true);
    await page.locator("#select89-popup-scroll-scroll").dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as OracleWindow).select89Oracle.scroll());
    await compare(page, oracle, profile, actual, "scroll-ref", true);
    for (const side of [page, oracle])
      await popup(side)
        .locator(".ant-select-dropdown-list-holder")
        .evaluate((node) => {
          node.scrollTop = 192;
        });
    await compare(page, oracle, profile, actual, "scroll-native-setter", true);
    await region(page, oracle, profile, "refresh");
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "scroll-region", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select named focus/blur stay on the SelectInput branch while popup children and physical root DOMEvents match native behavior", async ({
  page,
  context,
}) => {
  const profile: Profile = "portal-focus",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(
      oracle,
      profile,
      await environment(page, profile),
      await markers(page),
    );
    await compare(page, oracle, profile, actual, "portal-initial", true);
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "portal-open", true);
    const capture = actual.events.filter((e) => e.kind === "root-focus-capture").length;
    for (const side of [page, oracle])
      await popup(side).locator('[data-select89-child="a"]').focus();
    await compare(page, oracle, profile, actual, "portal-child-focus", true);
    expect(actual.events.filter((e) => e.kind === "root-focus-capture")).toHaveLength(capture);
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${idOf(profile)}`)).toHaveAttribute("aria-expanded", "true");
      await side.locator("#select89-outside").focus();
    }
    await compare(page, oracle, profile, actual, "portal-outside-focus", true);
    await region(page, oracle, profile, "refresh");
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, actual, "portal-region", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select AutoFocus and defaultOpen expose native focus before coalesced Active without an invented initial OpenChange", async ({
  page,
  context,
}) => {
  const profile: Profile = "autofocus",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await compare(page, oracle, profile, actual, "autofocus-initial", true);
    expect(actual.events.some((e) => e.kind === "open")).toBe(false);
    await expect(page.locator(`#${idOf(profile)}`)).toBeFocused();
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select model SSR keeps codec-tagged value snapshots and native nullable/array presentation before runtime", async ({
  browser,
}) => {
  const context = await browser.newContext(),
    page = await context.newPage(),
    oracle = await context.newPage();
  await page.route("**/runtime-*.js", (route) => route.abort());
  try {
    for (const profile of [
      "nullable-default",
      "nullable-controlled",
      "nullable-null-option",
      "dynamic-single",
      "dynamic-negative-zero",
      "dynamic-labelled",
      "dynamic-multiple",
      "labelled-multiple",
    ] as Profile[]) {
      const response = await page.goto(`/audit/select-model-events?profile=${profile}&csp=strict`);
      expect(response?.status()).toBe(200);
      expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
      const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json")),
        React = require("react"),
        { Select, ConfigProvider, Form } = require("antd"),
        { renderToString } = require("react-dom/server"),
        locale = require("antd/locale/zh_CN");
      const element = new Function(
        "React",
        "Select",
        "ConfigProvider",
        "Form",
        "zhCN",
        "computedValue",
        "domSnapshot",
        "profile",
        `${factory};currentProfile=profile;return React.createElement(View,{profile,version:'initial'});`,
      )(
        React,
        Select,
        ConfigProvider,
        Form,
        locale.default ?? locale,
        () => {
          throw Error("SSR callback");
        },
        () => {
          throw Error("SSR event");
        },
        profile,
      );
      await oracle.setContent(
        `<!doctype html><html><body>${renderToString(element)}</body></html>`,
      );
      expect(await logical(page, profile), profile).toEqual(await logical(oracle, profile));
      const c = await profileWire(page, profile);
      expect(c.valueCodec).toBeDefined();
      if (profile === "dynamic-single") expect(c.value).toEqual({ kind: "undefined" });
      if (profile === "dynamic-negative-zero")
        expect(c.value).toEqual({ kind: "number", number: "-0" });
    }
  } finally {
    await context.close();
  }
});

test("Select model real narrow-screen taps keep named and root callbacks, tagged values and strict CSP @chromium-only", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage(),
    oracle = await context.newPage();
  const profile: Profile = "events-single",
    actual = requests(page, profile),
    errors = await open(page, profile);
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) {
      await side.locator(`#${idOf(profile)}`).tap();
      await popup(side).locator('[data-select89-row="number"]').tap();
    }
    await compare(page, oracle, profile, actual, "touch-model", true);
    await probe(page, profile, "zero");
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
