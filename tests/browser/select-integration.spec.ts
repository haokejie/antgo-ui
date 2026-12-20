import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { sampleSelectStyle } from "./fixtures/select-style-sample";

type Profile = {
  name: string;
  multiple?: boolean;
  target?: string;
  form?: boolean;
  compact?: boolean;
};
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  scrollX: number;
  scrollY: number;
  documentHeight: number;
  documentWidth: number;
  css: Record<string, string>;
};
type NativeWindow = Window & {
  select86Oracle: {
    mount(profile: Profile, env: Environment): void;
    host(env: Environment): void;
    command(name: string, arg?: unknown): void;
  };
};
const profiles: Profile[] = [
  ...[
    "provider-default",
    "provider-multiple",
    "provider-inherit",
    "provider-empty",
    "provider-local",
    "provider-false",
    "provider-null",
    "provider-loading",
    "provider-suffix-null",
    "provider-clear-object",
    "provider-clear-label",
    "global-virtual",
    "global-width",
    "local-virtual",
  ].map((name) => ({ name })),
  { name: "semantics", form: true },
  { name: "form", form: true },
];
const idOf = (profile: Profile) => profile.target ?? `select86-${profile.name}`;

// Only public finite Go nodes/props are mapped. Every default, icon branch,
// Form context, Compact class and popup/virtual layout comes from locked antd.
const factory = `
const h=React.createElement;
const choices=[{value:'a',label:'Alpha'},{value:'b',label:'Beta'},{value:'d',label:'Disabled',disabled:true}];
let formInstance,selectRef,changeVariant,changeDisabled;
const providerDefaults={showSearch:{searchIcon:'FIND'},allowClear:true,clearIcon:'CLR',loadingIcon:'LOAD',menuItemSelectedIcon:'YES',removeIcon:'REMOVE',suffixIcon:'DOWN'};
function semanticClasses(p){return {root:'select86-provider-'+p.variant+'-'+(p.status||'')+'-'+!!p.disabled+'-'+(p.size||'unset')+' raw-search-'+(p.showSearch===undefined?'unset':String(p.showSearch))+' raw-clear-'+(p.allowClear===undefined?'unset':String(p.allowClear)),suffix:'select86-provider-suffix'};}
function single(id){return {id,options:choices,defaultValue:'a',style:{width:'320px',maxWidth:'100%'}};}
function App({profile}){
 const [form]=Form.useForm();formInstance=form;
 const [variant,setVariant]=React.useState(profile.name==='form'?'borderless':undefined),[disabled,setDisabled]=React.useState(false);changeVariant=setVariant;changeDisabled=setDisabled;
 const nativeRef=React.useRef(null);selectRef=nativeRef;
 let body,p=single(profile.target||'select86-'+profile.name),settings={select:{...providerDefaults}};
 if(['global-virtual','global-width','local-virtual'].includes(profile.name))p.options=[...choices,...Array.from({length:64},(_,i)=>({value:'extra-'+i,label:'Extra '+i}))];
 switch(profile.name){
 case 'provider-multiple':p.mode='multiple';p.defaultValue=['a','b'];break;
 case 'provider-inherit':body=h(ConfigProvider,null,h(Select,p));break;
 case 'provider-empty':body=h(ConfigProvider,{select:{}},h(Select,p));break;
 case 'provider-local':Object.assign(p,{showSearch:true,suffixIcon:'LOCAL',clearIcon:'LCLR',removeIcon:'LREMOVE',menuItemSelectedIcon:'LYES'});break;
 case 'provider-false':Object.assign(p,{showSearch:false,allowClear:false});break;
 // An empty clear slot uses AntGo's SVG fallback, overriding the provider icon.
 case 'provider-null':Object.assign(p,{suffixIcon:null,clearIcon:h(CloseCircleFilled),loadingIcon:null,showSearch:{searchIcon:null},menuItemSelectedIcon:null,removeIcon:null});break;
 case 'provider-loading':p.loading=true;break;
 case 'provider-suffix-null':p.suffixIcon=null;p.showArrow=true;break;
 case 'provider-clear-object':p.allowClear={};break;
 case 'provider-clear-label':p.allowClear={clearIcon:'OBJECT',label:'清空集成选项'};break;
 case 'global-virtual':settings.virtual=false;break;
 case 'global-width':settings.popupMatchSelectWidth=false;break;
 case 'local-virtual':settings.virtual=false;settings.popupMatchSelectWidth=false;p.virtual=true;p.popupMatchSelectWidth=true;break;
 case 'semantics':{
  settings.select={...providerDefaults,variant:'filled',className:'select86-provider-class',style:{fontWeight:'600',padding:'4px 12px'},classNames:({props})=>({root:'select86-provider-root '+semanticClasses(props).root,suffix:semanticClasses(props).suffix}),styles:()=>({root:{fontWeight:'500',letterSpacing:'0.3px'},suffix:{opacity:'0.8'}})};
  Object.assign(p,{disabled,style:{...p.style,fontWeight:'700'},classNames:({props})=>({root:'select86-local-root select86-local-'+props.variant+'-'+(props.status||'')+'-'+!!props.disabled,popup:{root:'select86-popup-'+props.variant+'-'+!!props.disabled}}),styles:({props})=>({root:{fontWeight:'650',paddingLeft:'',outlineOffset:'2px'},suffix:{opacity:'0.9'},popup:{root:{outlineOffset:props.disabled?'8px':props.variant==='underlined'?'4px':'2px'}}})});
  body=h(Form,{form,variant},h(Form.Item,{hasFeedback:true},h(Select,p)));break;
 }
 case 'form':{
  settings={variant:'underlined',select:{variant:'filled'}};
  const name=profile.target==='select86-form-multiple'?'cities':profile.target==='select86-form-override'?'override':'city';
  delete p.defaultValue;p.allowClear=name!=='override';
  if(name==='cities')p.mode='multiple';
  if(name==='override')Object.assign(p,{variant:'outlined',status:'warning',suffixIcon:null,showArrow:false});
  body=h(Form,{form,layout:'vertical',variant,initialValues:{city:'a',cities:['a'],override:'a'}},h(Form.Item,{name,hasFeedback:true,rules:name==='city'?[{required:true,message:'请选择城市'}]:undefined},h(Select,p)));break;
 }
 case 'compact':{
  settings={componentSize:'small',direction:'rtl'};
  const item=(name,size)=>h(Select,{...single('select86-compact-'+name),size,style:{width:'100px'}});
  body=h(React.Fragment,null,h(Space.Compact,{size:'large'},item('first'),item('middle','small'),item('last')),h(Space.Compact,{size:'large'},item('outer'),h(Space.Compact,null,item('nested'))),h(Space.Compact,{size:'large'},h(NoCompactStyle,null,item('no-style'))));break;
 }
 case 'ref':p={id:'select86-ref',ref:nativeRef,options:Array.from({length:10000},(_,i)=>({value:'option-'+i,label:'选项 '+i})),showSearch:true,style:{width:'320px',maxWidth:'100%'}};settings={};break;
 }
 return h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'select86-native'}}},h(ConfigProvider,settings,body||h(Select,p)));
}
function view(profile){return h(App,{profile});}
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["@rc-component/select", "1.12.1"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import {CloseCircleFilled} from '@ant-design/icons';import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Select,Form,Space,ConfigProvider} from 'antd';import zhCN from 'antd/locale/zh_CN';import {NoCompactStyle} from 'antd/es/space/Compact';
${factory}
let root,currentProfile;
function host(env){const holder=document.getElementById('holder');const box=()=>{const r=holder.getBoundingClientRect();return[r.x+scrollX,r.y+scrollY,r.width,r.height]};const before=box();document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';for(const [name,value] of Object.entries(env.css))holder.style.setProperty(name,value);Object.assign(holder.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);if(root&&before.some((value,index)=>value!==box()[index]))dispatchEvent(new Event('resize'));}
globalThis.select86Oracle={host,mount(profile,env){currentProfile=profile;host(env);root??=createRoot(document.getElementById('holder'));flushSync(()=>root.render(view(profile)));},command(name,arg){flushSync(()=>{
 if(name==='semantics-disable')changeDisabled(value=>!value);
 else if(name==='semantics-variant'||name==='form-variant')changeVariant('underlined');
 else if(name==='semantics-inherit'||name==='form-inherit')changeVariant(undefined);
 else if(name==='form-set')formInstance.setFieldsValue({city:'b',cities:['a','b'],override:'a'});
 else if(name==='form-error')formInstance.setFields([{name:'city',errors:['服务器错误'],touched:true},{name:'override',errors:['服务器错误'],touched:true}]);
 else if(name==='form-warning')formInstance.setFields([{name:'city',errors:[],warnings:['服务器警告'],touched:true}]);
 else if(name==='form-validating')formInstance.setFields([{name:'city',errors:[],warnings:[],validating:true}]);
 else if(name==='form-success')formInstance.setFields([{name:'city',errors:[],warnings:[],validating:false,touched:true}]);
 else if(name==='form-reset')formInstance.resetFields();
 else if(name==='ref-refresh')root.render(view(currentProfile));
 else if(name==='ref-focus')selectRef.current.focus();else if(name==='ref-prevent')selectRef.current.focus({preventScroll:true});else if(name==='ref-visible-false')selectRef.current.focus({focusVisible:false});else if(name==='ref-visible-true')selectRef.current.focus({focusVisible:true});else if(name==='ref-blur')selectRef.current.blur();
 else if(name==='ref-index')selectRef.current.scrollTo(5000);else if(name==='ref-key')selectRef.current.scrollTo({key:'option-9990',align:'bottom',offset:7});else if(name==='ref-top')selectRef.current.scrollTo({top:64});else if(name==='ref-bottom')selectRef.current.scrollTo({index:9999,align:'bottom'});else if(name==='ref-closed')selectRef.current.scrollTo(100);else throw Error('unknown native command '+name);
 });}};
`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing pinned integration oracle");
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
async function frames(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}
async function settle(page: Page) {
  await frames(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-select,.ant-select-dropdown")]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
  // Observe each side independently after its real RO/microtask/channel work.
  // Never poll Go/native equality or replace a transient mismatch with a retry.
  await page.evaluate(async () => {
    let previous = "",
      stable = 0;
    for (let frame = 0; frame < 40; frame++) {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => {
            channel.port1.close();
            channel.port2.close();
            resolve();
          };
          channel.port2.postMessage(null);
        }),
      );
      const signature = JSON.stringify(
        [
          ...document.querySelectorAll(
            ".ant-select,.ant-select-content,.ant-select-content-item,.ant-select-dropdown,.ant-select-item-option",
          ),
        ].map((node) => {
          const rect = node.getBoundingClientRect(),
            style = getComputedStyle(node);
          return [
            node.className,
            node.textContent,
            node.getAttribute("aria-hidden"),
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            style.opacity,
            style.visibility,
            style.position,
            style.order,
            style.insetInlineStart,
          ];
        }),
      );
      const moving = [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].some(
        (node) =>
          node
            .getAnimations({ subtree: true })
            .some(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ),
      );
      stable = signature === previous && !moving ? stable + 1 : 0;
      if (stable >= 3) return;
      previous = signature;
    }
    throw Error("integration layout did not reach three stable rendered frames");
  });
}
async function open(page: Page, profile: Profile) {
  const errors = health(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    (globalThis as unknown as { select86CSP: string[] }).select86CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const response = await page.goto(
    `/components/select?fixture=integration&profile=${profile.name}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
  return errors;
}
async function healthy(page: Page, errors: string[], nativeErrors: string[] = []) {
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const script = document.getElementById("antgo-config");
      if (!(script instanceof HTMLScriptElement) || !script.nonce)
        throw Error("missing real page nonce");
      return {
        csp: (globalThis as unknown as { select86CSP: string[] }).select86CSP,
        inline: document.querySelectorAll("[style]").length,
        wrongNonce: [...document.querySelectorAll("style")]
          .filter((node) => node.nonce !== script.nonce)
          .map((node) => node.id),
      };
    }),
  ).toEqual({ csp: [], inline: 0, wrongNonce: [] });
}
function root(page: Page, profile: Profile) {
  return page.locator(".ant-select").filter({ has: page.locator(`#${idOf(profile)}`) });
}
async function environment(page: Page, profile: Profile): Promise<Environment> {
  const node = root(page, profile);
  await node.scrollIntoViewIfNeeded();
  return node.evaluate((node, compact) => {
    if (compact) node = node.closest<HTMLElement>("#select86-compact-host") ?? node;
    const parent = compact ? node : node.parentElement;
    if (!parent) throw Error("missing integration host");
    const css = getComputedStyle(parent),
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
      ...Array.from(css).filter((name) => name.startsWith("--")),
    ];
    return {
      x: rect.x + scrollX,
      y: rect.y + scrollY,
      width: rect.width,
      lang: document.documentElement.lang,
      scrollX,
      scrollY,
      documentHeight: document.documentElement.scrollHeight,
      documentWidth: document.documentElement.scrollWidth,
      css: Object.fromEntries(names.map((name) => [name, css.getPropertyValue(name)])),
    };
  }, !!profile.compact);
}
async function native(page: Page, profile: Profile, env: Environment) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body><button id="outside" style="position:fixed;bottom:16px;right:16px;z-index:10">Outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, env }) => (window as unknown as NativeWindow).select86Oracle.mount(profile, env),
    { profile, env },
  );
  await settle(page);
  return errors;
}
async function pauseInfinite(page: Page) {
  await page.evaluate(async () => {
    const animations = [
      ...new Set(
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].flatMap((node) =>
          node.getAnimations({ subtree: true }),
        ),
      ),
    ].filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity);
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 0;
    }
    await Promise.all(animations.map((animation) => animation.ready));
  });
  await frames(page);
}
async function state(page: Page, profile: Profile, nativeOnly = false) {
  return page.locator(`#${idOf(profile)}`).evaluate((input, nativeOnly) => {
    const root = input.closest(".ant-select"),
      content = root?.querySelector(".ant-select-content");
    if (!root || !content || !(input instanceof HTMLInputElement))
      throw Error("missing integration state");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (node) => nativeOnly || node.dataset.antgoSelectPopup === root.id,
    );
    const read = (node: Element | null) =>
      node
        ? { tag: node.tagName, text: node.textContent, title: node.getAttribute("title") }
        : null;
    const wrappers = [...content.querySelectorAll(":scope > .ant-select-content-item")];
    return {
      // The oracle's explicit cssVar.key is an internal namespace, not a
      // className/classNames result. Keep every public provider/local class.
      classes: [...root.classList].filter(
        (name) =>
          (name.startsWith("select86-") || name.startsWith("raw-")) &&
          !(nativeOnly && name === "select86-native"),
      ),
      status: ["success", "warning", "error", "validating"].filter((name) =>
        root.classList.contains(`ant-select-status-${name}`),
      ),
      feedback: root.classList.contains("ant-select-has-feedback"),
      popupClasses: popup
        ? [...popup.classList].filter((name) => name.startsWith("select86-popup-"))
        : [],
      search: input.value,
      readOnly: input.readOnly,
      expanded: input.getAttribute("aria-expanded"),
      contentText: content.textContent,
      contentValue: read(content.querySelector(".ant-select-content-value")),
      hasOptionStyle: content.classList.contains("ant-select-content-has-option-style"),
      prefix: read(root.querySelector(".ant-select-prefix")),
      suffix: read(root.querySelector(".ant-select-suffix")),
      clear: root.querySelector(".ant-select-clear")
        ? {
            ...read(root.querySelector(".ant-select-clear")),
            label: root.querySelector(".ant-select-clear")?.getAttribute("aria-label"),
          }
        : null,
      items: wrappers.map((node) => ({
        rest: node.classList.contains("ant-select-content-item-rest"),
        suffix: node.classList.contains("ant-select-content-item-suffix"),
        prefix: node.classList.contains("ant-select-content-item-prefix"),
        hidden: node.getAttribute("aria-hidden"),
        text: node.textContent,
        title: node.querySelector(".ant-select-selection-item")?.getAttribute("title"),
      })),
      empty: popup?.querySelector(".ant-select-item-empty")?.textContent ?? null,
      options: popup
        ? [...popup.querySelectorAll(".ant-select-item-option")].map((node) => ({
            text: node.querySelector(".ant-select-item-option-content")?.textContent,
            selected: node.classList.contains("ant-select-item-option-selected"),
            state: read(node.querySelector(".ant-select-item-option-state")),
          }))
        : [],
    };
  }, nativeOnly);
}
async function completeStyleView(page: Page, profile: Profile, nativeOnly: boolean) {
  return sampleSelectStyle(page.locator(`#${idOf(profile)}`), nativeOnly, "integration");
}
async function compare(page: Page, oracle: Page, profile: Profile, stage: string) {
  // Match document coordinates and the real scroll range, not just the root's
  // viewport rect. Otherwise a later audit row creates a false popup.top diff.
  const env = await environment(page, profile);
  await oracle.evaluate((env) => (window as unknown as NativeWindow).select86Oracle.host(env), env);
  await settle(page);
  await settle(oracle);
  const coordinates = async (target: Page) => target.evaluate(() => ({ scrollX, scrollY }));
  expect(await coordinates(oracle)).toEqual(await coordinates(page));
  await pauseInfinite(page);
  await pauseInfinite(oracle);
  const actual = {
      state: await state(page, profile),
      style: await completeStyleView(page, profile, false),
    },
    expected = {
      state: await state(oracle, profile, true),
      style: await completeStyleView(oracle, profile, true),
    };
  if (!isDeepStrictEqual(actual, expected)) {
    const output = test.info().outputPath(`${profile.name}-${stage}-raw.json`);
    await writeFile(
      output,
      JSON.stringify(
        {
          actual,
          expected,
          coordinates: {
            go: await coordinates(page),
            native: await coordinates(oracle),
            host: env,
          },
        },
        null,
        2,
      ),
    );
    await test
      .info()
      .attach(`${profile.name}-${stage}-raw`, { path: output, contentType: "application/json" });
  }
  expect(actual).toEqual(expected);
}

async function show(page: Page, profile: Profile) {
  const input = page.locator(`#${idOf(profile)}`);
  if ((await input.getAttribute("aria-expanded")) !== "true") await input.click();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await settle(page);
}
async function choose(page: Page, profile: Profile, label: string) {
  await show(page, profile);
  await page
    .locator(".ant-select-dropdown:visible .ant-select-item-option")
    .filter({ hasText: new RegExp(`^${label}$`) })
    .click();
  await settle(page);
}
async function command(page: Page, oracle: Page, name: string) {
  await page.locator(`#select86-${name}`).click();
  // This is a real pointer focus change on both sides before the same public action.
  if (name.startsWith("ref-") && !["ref-focus", "ref-prevent", "ref-blur"].includes(name)) {
    await oracle.evaluate(() =>
      document.getElementById("outside")?.addEventListener(
        "mousedown",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
        },
        { once: true },
      ),
    );
  }
  await oracle.locator("#outside").click();
  await oracle.evaluate(
    (name) => (window as unknown as NativeWindow).select86Oracle.command(name),
    name,
  );
  await settle(page);
  await settle(oracle);
}

for (const profile of profiles.filter(
  (profile) => profile.name !== "form" && profile.name !== "semantics",
)) {
  test(`Select integration ${profile.name} resolves Provider defaults and exact native root/popup CSS`, async ({
    page,
    context,
  }) => {
    const errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, "closed");
      for (const target of [page, oracle]) await show(target, profile);
      await compare(page, oracle, profile, "opened");
      if (
        !(await page
          .locator(`#${idOf(profile)}`)
          .evaluate((input) => (input as HTMLInputElement).readOnly))
      ) {
        for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).fill("b");
        await compare(page, oracle, profile, "searched");
        for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).fill("");
        await compare(page, oracle, profile, "search-reset");
      }
      for (const target of [page, oracle])
        await target.locator(`#${idOf(profile)}`).press("Escape");
      await compare(page, oracle, profile, "closed-again");
      if (await root(page, profile).locator(".ant-select-clear").count()) {
        for (const target of [page, oracle])
          await root(target, profile).locator(".ant-select-clear").click();
        await compare(page, oracle, profile, "actual-clear");
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select registered/local semantic callbacks retain raw props, layer order and dynamic finite variant/disabled states", async ({
  page,
  context,
}) => {
  const profile: Profile = { name: "semantics", form: true },
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await expect(root(page, profile)).toHaveClass(/raw-search-unset/);
    await expect(root(page, profile)).toHaveClass(/raw-clear-unset/);
    await compare(page, oracle, profile, "semantic-initial");
    const close = async (side: Page) => {
      await side.locator(`#${idOf(profile)}`).press("Escape");
      await expect(side.locator(`#${idOf(profile)}`)).toHaveAttribute("aria-expanded", "false");
      await settle(side);
    };
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, "semantic-popup-initial");
    for (const side of [page, oracle]) await close(side);
    await compare(page, oracle, profile, "semantic-popup-retained");
    for (const name of [
      "semantics-variant",
      "semantics-disable",
      "semantics-disable",
      "semantics-inherit",
    ]) {
      await command(page, oracle, name);
      // The already-created hidden popup is still a live native object. Compare
      // its complete CSS/pseudos/rect and public semantic class without opening
      // it first, so an open-time refresh cannot conceal stale finite state.
      await compare(page, oracle, profile, `${name}-hidden-popup`);
      if (!(await page.locator(`#${idOf(profile)}`).isDisabled())) {
        for (const side of [page, oracle]) await show(side, profile);
        await compare(page, oracle, profile, `${name}-reopened`);
        for (const side of [page, oracle]) await close(side);
        await compare(page, oracle, profile, `${name}-closed-again`);
      }
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

for (const target of ["select86-form", "select86-form-multiple", "select86-form-override"]) {
  test(`Select Form ${target} shares field value, status/feedback, variant and reset with native Form`, async ({
    page,
    context,
  }) => {
    const profile: Profile = {
        name: "form",
        target,
        form: true,
        multiple: target.endsWith("multiple"),
      },
      errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, "form-initial");
      for (const name of [
        "form-set",
        "form-error",
        "form-warning",
        "form-validating",
        "form-success",
        "form-variant",
        "form-inherit",
      ]) {
        await command(page, oracle, name);
        await compare(page, oracle, profile, name);
      }
      for (const side of [page, oracle]) await choose(side, profile, "Beta");
      await compare(page, oracle, profile, "form-real-choice");
      await command(page, oracle, "form-reset");
      await compare(page, oracle, profile, "form-reset");
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select Compact uses local then nearest Compact then Provider size and genuine RTL boundary classes", async ({
  page,
  context,
}) => {
  const profile: Profile = { name: "compact", target: "select86-compact-first", compact: true },
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    const read = async (side: Page) =>
      side.locator('[id^="select86-compact-"][role="combobox"]').evaluateAll((inputs) =>
        inputs.map((input) => {
          const root = input.closest(".ant-select");
          if (!root) throw Error("missing Compact Select");
          return {
            id: input.id,
            classes: [...root.classList].filter(
              (name) =>
                name.includes("compact") ||
                name === "ant-select-sm" ||
                name === "ant-select-lg" ||
                name === "ant-select-rtl",
            ),
          };
        }),
      );
    expect(await read(page)).toEqual(await read(oracle));
    // CSS geometry compares the whole group at one physical origin. Each nested
    // target is additionally measured relative to the first actual control.
    const group = async (side: Page) =>
      side.locator('[id^="select86-compact-"][role="combobox"]').evaluateAll((inputs) => {
        const first = inputs[0]?.closest(".ant-select")?.getBoundingClientRect();
        if (!first) throw Error("empty Compact group");
        return inputs.map((input) => {
          const r = input.closest(".ant-select")?.getBoundingClientRect();
          if (!r) throw Error("missing Compact root");
          return {
            id: input.id,
            x: r.x - first.x,
            y: r.y - first.y,
            width: r.width,
            height: r.height,
          };
        });
      });
    expect(await group(page)).toEqual(await group(oracle));
    await compare(page, oracle, profile, "compact-first-full");
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select Ref focus/blur and virtual scrollTo preserve native number/index/key/top semantics and closed no-op", async ({
  page,
  context,
}) => {
  const profile: Profile = { name: "ref" },
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await command(page, oracle, "ref-closed");
    for (const target of [page, oracle])
      await expect(target.locator(`#${idOf(profile)}`)).toHaveAttribute("aria-expanded", "false");
    await command(page, oracle, "ref-focus");
    for (const side of [page, oracle])
      await expect(side.locator(`#${idOf(profile)}`)).toBeFocused();
    await compare(page, oracle, profile, "ref-focused");
    // A standard DOM button.click has no mousedown focus transfer. This proves
    // Ref.Blur itself delegates to the live input, independently of pointer blur.
    for (const side of [page, oracle])
      await side.locator("#select86-ref").evaluate((input) => {
        const events: string[] = [];
        (globalThis as unknown as { select86BlurEvents: string[] }).select86BlurEvents = events;
        input.addEventListener("blur", () => events.push("blur"), { once: true });
      });
    await page
      .locator("#select86-ref-blur")
      .evaluate((button) => (button as HTMLButtonElement).click());
    await oracle.evaluate(() =>
      (window as unknown as NativeWindow).select86Oracle.command("ref-blur"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("#select86-ref")).not.toBeFocused();
      expect(
        await side.evaluate(
          () => (globalThis as unknown as { select86BlurEvents: string[] }).select86BlurEvents,
        ),
      ).toEqual(["blur"]);
    }
    // Blur first and invoke a standard DOM click without mousedown. Native
    // focusVisible support is engine-specific; compare its actual result rather
    // than assuming that both engines implement or ignore the option alike.
    for (const flag of [false, true]) {
      await page
        .locator("#select86-ref-blur")
        .evaluate((button) => (button as HTMLButtonElement).click());
      await oracle.evaluate(() =>
        (window as unknown as NativeWindow).select86Oracle.command("ref-blur"),
      );
      for (const side of [page, oracle])
        await expect(side.locator("#select86-ref")).not.toBeFocused();
      await page
        .locator(`#select86-ref-visible-${flag}`)
        .evaluate((button) => (button as HTMLButtonElement).click());
      await oracle.evaluate(
        (name) => (window as unknown as NativeWindow).select86Oracle.command(name),
        `ref-visible-${flag}`,
      );
      for (const side of [page, oracle]) await expect(side.locator("#select86-ref")).toBeFocused();
      const visible = (side: Page) =>
        side.locator("#select86-ref").evaluate((input) => input.matches(":focus-visible"));
      expect(await visible(page), `FocusOptions.focusVisible=${flag}`).toBe(await visible(oracle));
      await compare(page, oracle, profile, `ref-focus-visible-${flag}`);
    }
    await command(page, oracle, "ref-focus");

    await command(page, oracle, "ref-blur");
    await compare(page, oracle, profile, "ref-blurred");
    for (const side of [page, oracle]) await show(side, profile);
    const scrollView = async (side: Page) =>
      side.locator(".ant-select-dropdown:visible").evaluate((popup) => {
        const holder = popup.querySelector<HTMLElement>(".ant-select-dropdown-list-holder");
        if (!holder) throw Error("missing virtual scroll holder");
        return {
          top: holder.scrollTop,
          client: holder.clientHeight,
          height: holder.scrollHeight,
          options: [...popup.querySelectorAll(".ant-select-item-option-content")].map(
            (node) => node.textContent,
          ),
        };
      });
    for (const name of ["ref-index", "ref-key", "ref-top", "ref-bottom"]) {
      // Ref actions must not hide an already open list. A real driver button may
      // blur both controls, so reopen only before the action, never afterwards.
      await command(page, oracle, name);
      expect(await scrollView(page)).toEqual(await scrollView(oracle));
      await compare(page, oracle, profile, name);
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

// SSR is a separate real HTTP phase; no cross-response nonce DOMParser is used.
test("Select integration SSR keeps Provider false/null/object distinctions and Form/semantic declarations before runtime", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: test.info().project.use.baseURL as string,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage(),
    oracle = await context.newPage();
  try {
    const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json")),
      React = require("react"),
      { Select, Form, Space, ConfigProvider } = require("antd"),
      { NoCompactStyle } = require("antd/lib/space/Compact"),
      locale = require("antd/locale/zh_CN");
    for (const profile of profiles) {
      const response = await page.goto(
        `/components/select?fixture=integration&profile=${profile.name}&csp=strict`,
      );
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
      const element = new Function(
        "React",
        "CloseCircleFilled",
        "Select",
        "Form",
        "Space",
        "ConfigProvider",
        "NoCompactStyle",
        "zhCN",
        "profile",
        `${factory};return view(profile);`,
      )(
        React,
        require("@ant-design/icons").CloseCircleFilled,
        Select,
        Form,
        Space,
        ConfigProvider,
        NoCompactStyle,
        locale.default ?? locale,
        profile,
      );
      const html = Buffer.from(
        require("react-dom/server").renderToString(element),
        "utf8",
      ).toString("utf8");
      await oracle.setContent(`<!doctype html><html lang="zh-CN"><body>${html}</body></html>`);
      expect
        .soft(await state(page, profile), profile.name)
        .toEqual(await state(oracle, profile, true));
    }
  } finally {
    await context.close();
  }
});

test("Select Ref preventScroll focuses the real offscreen input without moving either native viewport", async ({
  page,
  context,
}) => {
  const profile: Profile = { name: "ref" },
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    const bottom = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect(bottom).toBeGreaterThan(1000);
    for (const side of [page, oracle]) await side.evaluate((y) => scrollTo(0, y), bottom);
    await frames(page);
    await frames(oracle);
    const before = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    expect(await oracle.evaluate(() => ({ x: scrollX, y: scrollY }))).toEqual(before);
    expect(
      await page.locator("#select86-ref").evaluate((input) => input.getBoundingClientRect().bottom),
    ).toBeLessThan(0);
    await command(page, oracle, "ref-prevent");
    for (const side of [page, oracle]) {
      await expect(side.locator("#select86-ref")).toBeFocused();
      expect(await side.evaluate(() => ({ x: scrollX, y: scrollY }))).toEqual(before);
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select Ref survives a true same-key HTTP Region refresh and rejects malformed replacement without changing DOM/rules/value/revision", async ({
  page,
  context,
}) => {
  const profile: Profile = { name: "ref" },
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) await choose(side, profile, "选项 3");
    const beforeRevision = Number(
      await page.locator("#select86-ref-region").getAttribute("data-antgo-revision"),
    );
    const response = page.waitForResponse(
      (response) =>
        response.url().endsWith("/actions/select-integration-ref") &&
        response.request().method() === "POST",
    );
    await command(page, oracle, "ref-refresh");
    expect((await response).status()).toBe(200);
    await expect(page.locator("#select86-ref-region")).toHaveAttribute(
      "data-antgo-revision",
      String(beforeRevision + 1),
    );
    // A real Go Region replaces the physical controller and releases its owned
    // portal. Stable Key restores the declared public state; it does not promise
    // React's private closed-portal cache identity across an HTTP replacement.
    await expect(page.locator('[id="select86-ref"]')).toHaveCount(1);
    await expect(page.locator('[id="select86-ref-root"]')).toHaveCount(1);
    await expect(root(page, profile).locator(".ant-select-content")).toHaveText("选项 3");
    await expect(page.locator("#select86-ref")).toHaveValue("");
    await expect(page.locator("#select86-ref")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator('[data-antgo-select-popup="select86-ref-root"]')).toHaveCount(0);
    // Reopen through the same public pointer action on both implementations,
    // then retain the full CSS/pseudo/rect/options comparison without filtering.
    for (const side of [page, oracle]) await show(side, profile);
    await compare(page, oracle, profile, "same-key-http-refresh-reopened");
    for (const side of [page, oracle]) {
      await side.locator("#select86-ref").press("Escape");
      await expect(side.locator("#select86-ref")).toHaveAttribute("aria-expanded", "false");
      await settle(side);
    }
    await compare(page, oracle, profile, "same-key-http-refresh-closed-again");
    // Put focus on the real refresh driver before the immutable failure baseline;
    // the next physical click must not introduce an unrelated input blur.
    await page.locator("#select86-ref-refresh").focus();
    await oracle.locator("#outside").focus();
    await settle(page);
    await settle(oracle);
    const capture = () =>
      page.evaluate(() => ({
        html: document.getElementById("select86-ref-region")?.outerHTML,
        popups: [...document.querySelectorAll('[data-antgo-select-popup="select86-ref-root"]')].map(
          (node) => node.outerHTML,
        ),
        focus: {
          id: document.activeElement?.id ?? "",
          selection:
            document.activeElement instanceof HTMLInputElement
              ? [
                  document.activeElement.selectionStart,
                  document.activeElement.selectionEnd,
                  document.activeElement.selectionDirection,
                ]
              : null,
        },
        styles: [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
          id: style.id,
          text: style.textContent,
          rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
        })),
      }));
    const before = await capture();
    await page.route(
      "**/actions/select-integration-ref",
      async (route) => {
        const response = await route.fetch(),
          body = await response.json();
        expect(body.fragments).toHaveLength(1);
        const fragment = body.fragments[0];
        expect(fragment.html.match(/data-antgo-prefix="ant-select"/g)).toHaveLength(1);
        fragment.html = fragment.html.replace(
          'data-antgo-prefix="ant-select"',
          'data-antgo-prefix=""',
        );
        await route.fulfill({ response, json: body });
      },
      { times: 1 },
    );
    await page.locator("#select86-ref-refresh").click();
    await expect
      .poll(() => errors.filter((value) => /prefix/i.test(value)).length)
      .toBeGreaterThan(0);
    expect(await capture()).toEqual(before);
    await expect(root(page, profile).locator(".ant-select-content")).toHaveText("选项 3");
    expect(errors.every((value) => /prefix/i.test(value))).toBe(true);
    await command(page, oracle, "ref-focus");
    for (const side of [page, oracle]) await expect(side.locator("#select86-ref")).toBeFocused();
    await compare(page, oracle, profile, "ref-after-rejection");
    await healthy(page, [], nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select integration public destroy/double mount leaves one Ref target and one actual focus call", async ({
  page,
}) => {
  const profile: Profile = { name: "ref" },
    errors = await open(page, profile);
  const result = await page.evaluate(async () => {
    const root = document.getElementById("select86-ref-root"),
      config = document.getElementById("antgo-config");
    if (!root || !(config instanceof HTMLScriptElement))
      throw Error("missing Ref lifecycle fixture");
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (typeof url !== "string") throw Error("missing actual base ESM entry");
    const runtime = await import(url);
    await runtime.destroy(root);
    await runtime.mount(root);
    await runtime.mount(root);
    const input = document.getElementById("select86-ref");
    if (!(input instanceof HTMLInputElement)) throw Error("missing live Ref input");
    let calls = 0;
    const original = input.focus;
    input.focus = function (options) {
      calls++;
      return original.call(this, options);
    };
    (globalThis as unknown as { select86FocusCalls: () => number }).select86FocusCalls = () =>
      calls;
    return { owned: document.querySelectorAll('[id="select86-ref-root"]').length };
  });
  expect(result).toEqual({ owned: 1 });
  await page.locator("#select86-ref-focus").click();
  await expect(page.locator("#select86-ref")).toBeFocused();
  expect(
    await page.evaluate(() =>
      (globalThis as unknown as { select86FocusCalls: () => number }).select86FocusCalls(),
    ),
  ).toBe(1);
  await healthy(page, errors);
});

test("Select Ref rolls back an already committed ScrollTo when the following Focus throws, including pending RAF work", async ({
  page,
  context,
}) => {
  const profile: Profile = { name: "ref" },
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const side of [page, oracle]) {
      await choose(side, profile, "选项 3");
      await show(side, profile);
    }
    await compare(page, oracle, profile, "before-ref-transaction");
    const driver = page.locator("#select86-ref-rollback");
    await driver.hover();
    await settle(page);
    // The native scrollbar has a real three-second hide timer. Establish a
    // quiescent baseline so its expected expiry cannot look like a rollback leak.
    await expect(
      page.locator('[data-antgo-select-popup="select86-ref-root"] [data-antgo-select-scrollbar]'),
    ).not.toHaveClass(/ant-select-dropdown-list-scrollbar-visible/);
    const snapshot = () =>
      page.evaluate(() => {
        const root = document.getElementById("select86-ref-root"),
          input = document.getElementById("select86-ref"),
          popup = document.querySelector<HTMLElement>(
            '[data-antgo-select-popup="select86-ref-root"]',
          ),
          holder = popup?.querySelector<HTMLElement>(".ant-select-dropdown-list-holder");
        if (!root || !(input instanceof HTMLInputElement) || !popup || !holder)
          throw Error("missing open Ref transaction fixture");
        const rect = (node: Element) => {
          const r = node.getBoundingClientRect();
          return {
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            left: r.left,
          };
        };
        return {
          root: root.outerHTML,
          popup: popup.outerHTML,
          value: input.value,
          selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
          focused: document.activeElement === input,
          viewport: { x: scrollX, y: scrollY },
          holder: {
            top: holder.scrollTop,
            left: holder.scrollLeft,
            height: holder.scrollHeight,
            width: holder.scrollWidth,
          },
          rects: { root: rect(root), popup: rect(popup), holder: rect(holder) },
          regions: [...document.querySelectorAll<HTMLElement>("[data-antgo-revision]")].map(
            (node) => ({ id: node.id, revision: node.dataset.antgoRevision }),
          ),
          styles: [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
            id: style.id,
            text: style.textContent,
            rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
          })),
        };
      });
    const before = await snapshot();
    await page.locator("#select86-ref").evaluate((input) => {
      if (!(input instanceof HTMLInputElement)) throw Error("missing Ref focus method");
      const original = input.focus,
        state: { hits: number; scrollAtFocus: number | null } = { hits: 0, scrollAtFocus: null };
      (globalThis as unknown as { select86CommitFault: typeof state }).select86CommitFault = state;
      input.focus = (options) => {
        // Restore immediately: the rollback may itself legitimately restore focus.
        input.focus = original;
        const holder = document.querySelector<HTMLElement>(
          '[data-antgo-select-popup="select86-ref-root"] .ant-select-dropdown-list-holder',
        );
        if (!holder) throw Error("missing committed Ref scroll holder");
        state.hits++;
        state.scrollAtFocus = holder.scrollTop;
        void options;
        throw Error("select86 Ref focus commit fault");
      };
    });
    await driver.click();
    await expect
      .poll(
        () => errors.filter((value) => value.includes("select86 Ref focus commit fault")).length,
      )
      .toBeGreaterThan(0);
    const fault = await page.evaluate(
      () =>
        (
          globalThis as unknown as {
            select86CommitFault: { hits: number; scrollAtFocus: number | null };
          }
        ).select86CommitFault,
    );
    expect(fault.hits).toBe(1);
    expect(fault.scrollAtFocus).not.toBeNull();
    // The first pixel-position command commits immediately; the following
    // index command may legitimately defer its target to RAF. Both precede Focus.
    expect(fault.scrollAtFocus as number).toBeGreaterThan(before.holder.top);
    expect(fault.scrollAtFocus).toBe(64);
    // Check immediately, then every real frame across the native retry bound.
    // No equality polling or retry can conceal a late cancelled-scroll effect.
    for (let frame = 0; frame <= 12; frame++) {
      if (frame)
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
        );
      const actual = await snapshot();
      if (!isDeepStrictEqual(actual, before)) {
        const output = test.info().outputPath(`ref-commit-rollback-frame-${frame}-raw.json`);
        await writeFile(output, JSON.stringify({ actual, before, fault, frame }, null, 2));
        await test.info().attach(`ref-commit-rollback-frame-${frame}-raw`, {
          path: output,
          contentType: "application/json",
        });
      }
      expect(actual, `Ref rollback frame ${frame}`).toEqual(before);
    }
    await driver.click();
    await oracle.evaluate(() =>
      document.getElementById("outside")?.addEventListener(
        "mousedown",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
        },
        { once: true },
      ),
    );
    await oracle.locator("#outside").click();
    await oracle.evaluate(() => {
      const api = (window as unknown as NativeWindow).select86Oracle;
      api.command("ref-index");
      api.command("ref-focus");
    });
    for (const side of [page, oracle]) await expect(side.locator("#select86-ref")).toBeFocused();
    await compare(page, oracle, profile, "ref-transaction-successful-retry");
    expect(errors.every((value) => value.includes("select86 Ref focus commit fault"))).toBe(true);
    await healthy(page, [], nativeErrors);
  } finally {
    await oracle.close();
  }
});
