import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile =
  | "basic"
  | "bordered"
  | "vertical"
  | "vertical-bordered"
  | "responsive"
  | "rtl"
  | "semantic"
  | "region-cr"
  | "region-ff";
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  css: Record<string, string>;
};
type OracleWindow = Window & {
  descriptionsOracle: {
    mount(profile: Profile, environment: Environment): void;
    host(environment: Environment): void;
    refresh(): void;
    changeXL(): void;
    layouts(keys: string[]): unknown;
  };
};
type Health = { errors: string[]; runtime: string[]; violations: string[] };
const id = (profile: Profile) => `descriptions-${profile}`;
const factory = `
const h=React.createElement;
function item(key,span){return {key,label:'Label '+key,children:h('strong',{'data-description-item':key},'Value '+key),span};}
function Editor({name}){const [value,setValue]=React.useState('bound');return h('span',{'data-description-editor':'true'},h(Input,{id:name+'-draft',defaultValue:'draft',style:{width:'92px'},'aria-label':'Description draft'}),h(Input,{id:name+'-bound',value,onChange:e=>setValue(e.target.value),style:{width:'92px'},'aria-label':'Description model'}));}
let latestProps;
function View({profile,version,screenXL}){
 const p={id:'descriptions-'+profile,title:'Account details',extra:h('a',{href:'#description-details','data-description-extra':'true'},'Details'),'aria-label':'Account details','data-description-owner':version,items:['a','b','c','d'].map(key=>item(key))};
 const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'descriptions-audit'}}};
 switch(profile){
 case 'basic':p.colon=false;p.items=[item('a'),{key:'zero',label:0,children:0},{key:'false',label:false,children:false},{key:'empty',label:'',children:''},{key:'null',label:null,children:null},{key:'fragment',label:h(React.Fragment),children:true}];break;
 case 'bordered':Object.assign(p,{bordered:true,column:3,items:[item('a',2),item('b',2),item('c','filled'),item('d',1)]});break;
 case 'vertical':case 'vertical-bordered':Object.assign(p,{layout:'vertical',bordered:profile==='vertical-bordered',colon:false,items:[item('a',2),item('b',1),item('c','filled')]});break;
 case 'responsive':Object.assign(p,{bordered:true,column:{xs:1,sm:2,md:3,lg:4,xl:4,xxl:5,xxxl:6},items:[item('a',{xs:1,sm:2,md:3,lg:2,xl:1,xxl:3,xxxl:4}),item('b',1),item('c','filled'),item('d')]});break;
 case 'rtl':provider.direction='rtl';provider.componentSize='medium';Object.assign(p,{bordered:true,size:'small',dir:'rtl'});break;
 case 'semantic':provider.componentSize='medium';provider.descriptions={className:'provider-root',classNames:{header:'provider-header'},styles:{label:{color:'rgb(255, 165, 0)'}}};Object.assign(p,{bordered:true,column:{xs:1,md:3},classNames:({props})=>({root:'resolved-column-'+props.column,label:'resolved-size-'+props.size,title:'local-title'}),styles:{title:{letterSpacing:'1px'},label:{color:'rgb(0, 0, 255)'},content:{paddingInlineStart:'7px'}},labelStyle:{color:'rgb(255, 0, 0)'},contentStyle:{fontWeight:'500'}});Object.assign(p.items[0],{className:'item-class',style:{backgroundColor:'rgb(245, 245, 245)'},labelStyle:{color:'rgb(128, 0, 128)'},contentStyle:{fontWeight:'600'},classNames:{label:'item-label',content:'item-content'},styles:{label:{color:'rgb(0, 128, 0)'},content:{fontWeight:'700'}}});break;
 default:if(!profile.startsWith('region-'))throw Error('unknown Descriptions profile');Object.assign(p,{column:3,bordered:true,items:[{key:'a',label:'Editor',children:h(Editor,{key:'editor',name:p.id})},item('b'),item('c')]});if(version!=='initial'){p.title='Updated details';[p.items[1],p.items[2]]=[p.items[2],p.items[1]];}break;
 }
 if(screenXL)provider.theme.token={screenXL};
 latestProps=p;return h(ConfigProvider,provider,h(Descriptions,p));
}
let current,root;
function host(environment){const holder=document.getElementById('holder');document.documentElement.lang=environment.lang;Object.assign(holder.style,environment.css,{position:'absolute',left:environment.x+'px',top:environment.y+'px',width:environment.width+'px'});}
function layouts(keys){return keys.map(key=>{const order=['xs','sm','md','lg','xl','xxl','xxxl'],screens={};if(key!=='ssr'&&key!=='none'){const point=key.endsWith('-xs')?key.slice(0,-3):key,index=order.indexOf(point);if(index<0||point==='xs'&&key!=='xs')throw Error('unknown native responsive point '+key);order.forEach((name,i)=>screens[name]=name==='xs'?key==='xs'||key.endsWith('-xs'):i<=index);}let captured;function Probe(){const items=useItems(screens,latestProps.items),column=typeof latestProps.column==='number'?latestProps.column:matchScreen(screens,latestProps.column)??matchScreen(screens,defaultColumns)??3;const rows=useRow(column,items);captured={key,column,rows:rows.map(row=>({items:row.map(item=>({index:latestProps.items.findIndex(source=>source.key===item.key),span:item.span===undefined?1:item.span}))}))};return null;}renderToStaticMarkup(h(Probe));return captured;});}
globalThis.descriptionsOracle={host,layouts,changeXL(){flushSync(()=>root.render(h(View,{profile:current,version:'initial',screenXL:1500})));},mount(profile,environment){current=profile;host(environment);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile,version:'initial'})));},refresh(){flushSync(()=>root.render(h(View,{profile:current,version:'refresh'})));}};
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {renderToStaticMarkup} from 'react-dom/server.browser';import {flushSync} from 'react-dom';import {ConfigProvider,Descriptions,Input} from 'antd';import useItems from 'antd/es/descriptions/hooks/useItems';import useRow from 'antd/es/descriptions/hooks/useRow';import defaultColumns from 'antd/es/descriptions/constant';import {matchScreen} from 'antd/es/_util/responsiveObserver';${factory}`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const output = result.outputFiles[0];
    if (!output) throw Error("missing locked native bundle");
    return output.text;
  });
  return bundle;
}
async function open(page: Page, profile: Profile) {
  const health: Health = { errors: [], runtime: [], violations: [] };
  page.on("pageerror", (error) => health.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, health.errors));
  await page.addInitScript(() => {
    const events = { runtime: [] as string[], violations: [] as string[] };
    (window as unknown as { descriptionsHealth: typeof events }).descriptionsHealth = events;
    document.addEventListener("antgo:error", (event) => {
      const error = (event as CustomEvent<unknown>).detail;
      events.runtime.push(error instanceof Error ? error.message : String(error));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      events.violations.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/descriptions?audit=descriptions&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator(`#${id(profile)}`)).toBeVisible();
  return health;
}
async function environment(page: Page, profile: Profile): Promise<Environment> {
  return page.locator(`#${id(profile)}`).evaluate((root) => {
    const parent = root.parentElement;
    if (!parent) throw Error("missing actual Descriptions host");
    const style = getComputedStyle(parent),
      names = new Set([
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "color",
        "direction",
        "letter-spacing",
        "text-align",
      ]);
    for (const name of style) if (name.startsWith("--")) names.add(name);
    const rect = root.getBoundingClientRect();
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
      css: Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}
async function native(page: Page, profile: Profile) {
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, environment }) =>
      (window as unknown as OracleWindow).descriptionsOracle.mount(profile, environment),
    { profile, environment: await environment(page, profile) },
  );
  return oracle;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    );
  });
}
async function view(page: Page, profile: Profile) {
  return page.locator(`#${id(profile)}`).evaluate((root) => {
    const classes = (node: Element) =>
      [...node.classList]
        .filter((name) => !name.startsWith("css-") && !name.endsWith("-css-var"))
        .sort();
    const attrs = (node: Element) =>
      Object.fromEntries(
        [...node.attributes]
          .filter(
            (attr) =>
              !attr.name.startsWith("data-antgo-") &&
              !["class", "style", "id", "lang"].includes(attr.name),
          )
          .map((attr) => [attr.name, attr.value]),
      );
    const shape = (node: Element): unknown => {
      if (node.hasAttribute("data-description-editor"))
        return {
          tag: node.tagName,
          attrs: attrs(node),
          inputs: [...node.querySelectorAll<HTMLInputElement>("input")].map((input) => ({
            id: input.id,
            value: input.value,
            focused: document.activeElement === input,
            selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
          })),
        };
      return {
        tag: node.tagName,
        classes: classes(node),
        attrs: attrs(node),
        text: [...node.childNodes]
          .filter((child) => child.nodeType === Node.TEXT_NODE)
          .map((child) => child.textContent)
          .join(""),
        children: [...node.children].map(shape),
      };
    };
    const header = root.querySelector(":scope > .ant-descriptions-header"),
      table = root.querySelector(":scope > .ant-descriptions-view > table");
    if (!table) throw Error("missing actual Descriptions table");
    return {
      classes: classes(root),
      attrs: attrs(root),
      header: header ? shape(header) : null,
      table: shape(table),
    };
  });
}
async function cssView(page: Page, profile: Profile) {
  return page.locator(`#${id(profile)}`).evaluate((root) => {
    const custom = new Set<string>();
    function rules(list: CSSRuleList) {
      for (const rule of list) {
        if ("style" in rule)
          for (const name of (rule as CSSStyleRule).style)
            if (name.startsWith("--")) custom.add(name);
        if ("cssRules" in rule) rules((rule as CSSGroupingRule).cssRules);
      }
    }
    for (const sheet of document.styleSheets) rules(sheet.cssRules);
    function css(node: Element, pseudo?: string) {
      const style = getComputedStyle(node, pseudo),
        names = new Set([...style]);
      for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
      return Object.fromEntries(
        [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
      );
    }
    const parts = [
      root,
      ...root.querySelectorAll(
        ":scope > .ant-descriptions-header, :scope > .ant-descriptions-header > *, :scope > .ant-descriptions-view, :scope > .ant-descriptions-view > table, :scope > .ant-descriptions-view > table > tbody, :scope > .ant-descriptions-view > table > tbody > tr, :scope > .ant-descriptions-view > table > tbody > tr > *, .ant-descriptions-item-container, .ant-descriptions-item-label, .ant-descriptions-item-content",
      ),
    ];
    const origin = root.getBoundingClientRect(),
      shared = new Map<string, Record<string, string>>();
    function intern(value: Record<string, string>) {
      const key = JSON.stringify(value),
        old = shared.get(key);
      if (old) return old;
      shared.set(key, value);
      return value;
    }
    return parts.map((node) => {
      const box = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        rect: { x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height },
        css: intern(css(node)),
        before: intern(css(node, "::before")),
        after: intern(css(node, "::after")),
      };
    });
  });
}
async function compare(page: Page, oracle: Page, profile: Profile, fullCSS = false) {
  await oracle.evaluate(
    (environment) => (window as unknown as OracleWindow).descriptionsOracle.host(environment),
    await environment(page, profile),
  );
  await Promise.all([settle(page), settle(oracle)]);
  const actual = await view(page, profile),
    expected = await view(oracle, profile);
  const [actualCSS, expectedCSS] = fullCSS
    ? await Promise.all([cssView(page, profile), cssView(oracle, profile)])
    : [null, null];
  if (!isDeepStrictEqual(actual, expected) || !isDeepStrictEqual(actualCSS, expectedCSS)) {
    const file = test
      .info()
      .outputPath(`descriptions-${profile}-${test.info().attachments.length}.json`);
    await writeFile(file, JSON.stringify({ actual, expected, actualCSS, expectedCSS }, null, 2));
    await test
      .info()
      .attach("Descriptions native difference", { path: file, contentType: "application/json" });
  }
  expect(actual).toEqual(expected);
  if (fullCSS) expect(actualCSS).toEqual(expectedCSS);
}
async function healthy(page: Page, health: Health) {
  const observed = await page.evaluate(() => {
    const { runtime, violations } = (window as unknown as { descriptionsHealth: Health })
      .descriptionsHealth;
    return {
      runtime,
      violations,
      inline: document.querySelectorAll("[style]").length,
      styles: [...document.querySelectorAll<HTMLStyleElement>("head style")].map((style) => ({
        nonce: Boolean(style.nonce),
        sheet: Boolean(style.sheet),
        connected: style.isConnected,
      })),
      scale: visualViewport?.scale,
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
    };
  });
  expect(health.errors).toEqual([]);
  expect(observed.runtime).toEqual([]);
  expect(observed.violations).toEqual([]);
  expect(observed.inline).toBe(0);
  expect(observed.styles.length).toBeGreaterThan(0);
  for (const style of observed.styles)
    expect(style).toEqual({ nonce: true, sheet: true, connected: true });
  expect(observed.scale).toBe(1);
  expect(observed.width).toBe(observed.viewport);
}

test("Descriptions @smoke normal scalar content and native table", async ({ page }) => {
  const health = await open(page, "basic"),
    oracle = await native(page, "basic");
  await compare(page, oracle, "basic", true);
  await expect(page.locator(`#${id("basic")} .ant-descriptions-item-no-colon`)).toHaveCount(3);
  await expect(page.locator(`#${id("basic")}-renders`)).toHaveText("1");
  await healthy(page, health);
});
for (const profile of ["bordered", "vertical", "vertical-bordered", "rtl", "semantic"] as const)
  test(`Descriptions ${profile} layout, native parts and full stable CSS`, async ({ page }) => {
    const health = await open(page, profile),
      oracle = await native(page, profile);
    await compare(page, oracle, profile, true);
    if (profile === "semantic") {
      await expect(page.locator(`#${id(profile)}`)).toHaveClass(/resolved-column-3/);
      await expect(page.locator(`#${id(profile)} .item-label`)).toHaveCSS(
        "color",
        "rgb(0, 128, 0)",
      );
      await expect(page.locator(`#${id(profile)} .item-content`)).toHaveCSS("font-weight", "700");
    }
    await healthy(page, health);
  });

test("Descriptions responsive screens move the same Go children and preserve native spans", async ({
  page,
}) => {
  const health = await open(page, "responsive"),
    oracle = await native(page, "responsive");
  const produced = await page.locator(`#${id("responsive")}`).evaluate((root) => {
    const props = JSON.parse(root.getAttribute("data-antgo-props") ?? "null") as {
      profiles: { key: string; column: number; rows: unknown }[];
    };
    return props.profiles.map(({ key, column, rows }) => ({ key, column, rows }));
  });
  expect(produced).toEqual(
    await oracle.evaluate(
      (keys) => (window as unknown as OracleWindow).descriptionsOracle.layouts(keys),
      produced.map(({ key }) => key),
    ),
  );
  await page.evaluate(() => {
    (window as unknown as { descriptionsIdentity: Element | null }).descriptionsIdentity =
      document.querySelector('[data-description-item="a"]');
  });
  for (const width of [1440, 900, 390, 2200, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await oracle.setViewportSize({ width, height: 900 });
    await compare(page, oracle, "responsive", width === 390);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { descriptionsIdentity: Element | null }).descriptionsIdentity ===
          document.querySelector('[data-description-item="a"]'),
      ),
    ).toBe(true);
    await expect(page.locator(`#${id("responsive")}-renders`)).toHaveText("1");
  }
  await page.locator("#descriptions-screen-xl").dispatchEvent("click");
  await oracle.evaluate(() => (window as unknown as OracleWindow).descriptionsOracle.changeXL());
  await expect(page.locator("#descriptions-responsive")).toHaveAttribute(
    "data-antgo-semantic-state",
    "lg",
  );
  await compare(page, oracle, "responsive");
  await expect(page.locator("#descriptions-responsive-renders")).toHaveText("1");
  await healthy(page, health);
});

test("Descriptions SSR responsive maps start at three columns before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    expect(
      (
        await page.goto("/components/descriptions?audit=descriptions&profile=responsive&csp=strict")
      )?.status(),
    ).toBe(200);
    const rows = await page
      .locator(`#${id("responsive")} > .ant-descriptions-view > table > tbody > tr`)
      .evaluateAll((nodes) =>
        nodes.map((node) =>
          [...node.children].map((cell) => [
            cell.tagName,
            cell.getAttribute("colspan") ?? "1",
            cell.textContent,
          ]),
        ),
      );
    expect(rows).toEqual([
      [
        ["TH", "1", "Label a"],
        ["TD", "1", "Value a"],
        ["TH", "1", "Label b"],
        ["TD", "1", "Value b"],
        ["TH", "1", "Label c"],
        ["TD", "1", "Value c"],
      ],
      [
        ["TH", "1", "Label d"],
        ["TD", "5", "Value d"],
      ],
    ]);
    await expect(page.locator(`#${id("responsive")}-renders`)).toHaveText("1");
  } finally {
    await context.close();
  }
});

test("Descriptions Region new props preserve keyed Go drafts, models and atomic resource rollback", async ({
  page,
}, info) => {
  const profile: Profile = info.project.name.includes("firefox") ? "region-ff" : "region-cr";
  const health = await open(page, profile),
    oracle = await native(page, profile),
    prefix = id(profile);
  for (const side of [page, oracle]) {
    await side.locator(`#${prefix}-draft`).fill("local draft");
    await side.locator(`#${prefix}-bound`).fill("edited model");
  }
  await expect(page.locator(`#${prefix}-mirror`)).toHaveValue("edited model");
  const response = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/descriptions/${profile}/refresh`,
  );
  // Programmatic Region update keeps the real editor focus/selection for restoration.
  await page.locator(`#${prefix}-refresh`).dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as OracleWindow).descriptionsOracle.refresh());
  await expect(page.locator(`#${prefix}-region`)).toHaveAttribute("data-antgo-revision", "2");
  await expect(page.locator(`#${prefix} .ant-descriptions-title`)).toHaveText("Updated details");
  for (const side of [page, oracle]) {
    await expect(side.locator(`#${prefix}-draft`)).toHaveValue("local draft");
    await expect(side.locator(`#${prefix}-bound`)).toHaveValue("edited model");
  }
  await compare(page, oracle, profile);
  await healthy(page, health);
  await page.locator(`#${prefix}-draft`).focus();
  await page
    .locator(`#${prefix}-draft`)
    .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 5, "backward"));
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  const before = await checkpoint(page, profile);
  expect(
    await page.evaluate(() => {
      const config = JSON.parse(document.getElementById("antgo-config")?.textContent ?? "null") as {
        resources: string[];
      };
      return config.resources;
    }),
  ).not.toContain("alert");
  const assets: { url: string; status: number; body: string }[] = [];
  const marker = "descriptions-asset-rejected";
  await page.route(/\/_antgo\/.*(?:alert|chunk-).*\.(?:js|css)$/, async (route) => {
    assets.push({ url: route.request().url(), status: 503, body: marker });
    await route.fulfill({ status: 503, contentType: "text/plain", body: marker });
  });
  const failure = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/descriptions/${profile}/fail`,
  );
  // Preserve the editor as the actual rollback focus owner.
  await page.locator(`#${prefix}-fail`).dispatchEvent("click");
  const rejected = await failure;
  expect(rejected.status()).toBe(200);
  const body = await rejected.json();
  expect(body.fragments.length).toBe(1);
  expect(body.resources.some((resource: { id: string }) => resource.id === "alert")).toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { descriptionsHealth: Health }).descriptionsHealth.runtime,
      ),
    )
    .toEqual(["antgo: resource request failed (503)"]);
  expect(assets.length).toBeGreaterThan(0);
  const evidence = info.outputPath("descriptions-resource-rollback.json");
  await writeFile(evidence, JSON.stringify({ body, assets, errors: health.errors }, null, 2));
  await info.attach("real rejected resource response", {
    path: evidence,
    contentType: "application/json",
  });
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  expect(await checkpoint(page, profile)).toEqual(before);
  expect(
    health.errors.filter(
      (error) =>
        !error.includes("antgo: resource request failed (503)") &&
        !error.includes("503 (Service Unavailable)"),
    ),
  ).toEqual([]);
});

async function checkpoint(page: Page, profile: Profile) {
  return page.evaluate((prefix) => {
    const root = document.getElementById(prefix),
      region = document.getElementById(`${prefix}-region`);
    if (!root || !region) throw Error("missing Region checkpoint");
    return {
      html: region.innerHTML,
      revision: region.getAttribute("data-antgo-revision"),
      focused: (document.activeElement as HTMLElement | null)?.id,
      inputs: [...region.querySelectorAll<HTMLInputElement>("input")].map((node) => ({
        id: node.id,
        value: node.value,
        selection: [node.selectionStart, node.selectionEnd, node.selectionDirection],
      })),
      styles: [...document.querySelectorAll("head style, head link[rel=stylesheet]")].map(
        (node) => node.outerHTML,
      ),
      model: (document.getElementById(`${prefix}-mirror`) as HTMLInputElement | null)?.value,
    };
  }, id(profile));
}
