import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "layout" | "variants" | "region";
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  css: Record<string, string>;
};
type AuditWindow = Window & {
  timelineOracle: {
    mount(profile: Profile, env: Environment): void;
    host(env: Environment): void;
    refresh(): void;
    theme(): void;
  };
  timelineCSP: string[];
  timelineIdentity: Element | null;
};
const roots = {
  layout: [
    "timeline-layout-plain",
    "timeline-layout-title",
    "timeline-layout-alternate",
    "timeline-layout-horizontal",
  ],
  variants: [
    "timeline-variants-reverse",
    "timeline-variants-legacy",
    "timeline-variants-responsive",
  ],
  region: ["timeline-region"],
};
const factory = `
const h=React.createElement;
let setUpdated,setTheme;
function items(){return [{key:'a',content:'Created'},{key:'b',content:'Reviewed'},{key:'c',content:'Published'}];}
const layout={display:'flex',flexDirection:'column',gap:'24px',width:'720px',maxWidth:'100%'};
function View({profile}){
 const [updated,update]=React.useState(false),[themed,theme]=React.useState(false);setUpdated=update;setTheme=theme;
 const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'timeline-audit'},...(themed?{token:{colorPrimary:'#722ed1',fontSize:16,controlHeight:40}}:{})},timeline:{classNames:{itemContent:'timeline-provider-content'},styles:{itemContent:{color:'rgb(89, 89, 89)'}}}};
 let body;
 if(profile==='layout')body=['plain','title','alternate','horizontal'].map(name=>{const p={id:'timeline-layout-'+name,items:items()};if(name==='title'){p.titleSpan=2;p.items.forEach((item,i)=>item.title=['09:00','10:00','11:00'][i]);}if(name==='alternate'){p.mode='alternate';p.titleSpan='45%';p.items.forEach((item,i)=>item.title=['First','Second','Third'][i]);}if(name==='horizontal'){p.orientation='horizontal';p.items.forEach((item,i)=>item.title=['First','Second','Third'][i]);}return h(Timeline,{...p,key:name});});
 else if(profile==='variants'){provider.direction='rtl';body=[
 h(Timeline,{id:'timeline-variants-reverse',key:'reverse',mode:'alternate',reverse:true,pending:'Pending',pendingDot:'…',items:[{key:'a',title:'First',content:'Blue',color:'blue'},{key:'b',title:'Second',content:'Loading',color:'red',loading:true},{key:'c',title:'Third',content:'Custom',color:'#722ed1',style:{'--ant-cmp-steps-item-icon-dot-color':'orange'}},{key:'d',title:'Fourth',content:'Gray',color:'gray',placement:'end'}]}),
 h(Timeline,{id:'timeline-variants-legacy',key:'legacy',mode:'left',titleSpan:'32%'},h(React.Fragment,null,h(Timeline.Item,{key:'a',title:0,label:'Ignored',content:'',children:'Ignored'}),h(Timeline.Item,{key:'b',label:'Legacy time',children:'Old entry',position:'end',dot:'•',color:'green'}))),
 h(Timeline,{id:'timeline-variants-responsive',key:'responsive',orientation:'horizontal',titleSpan:'40%',items:items().map((item,i)=>({...item,title:['First','Second','Third'][i]}))})];}
 else if(profile==='region'){const p={id:'timeline-region',titleSpan:2,items:items().map((item,i)=>({...item,title:['09:00','10:00','11:00'][i]})),classNames:({props})=>({root:'timeline-mode-'+props.mode})};if(updated){p.mode='end';p.reverse=true;p.orientation='horizontal';p.titleSpan='28%';p.items[1].color='red';p.items[1].content='Updated review';}body=[h(Timeline,{...p,key:'region'})];}
 else throw Error('unknown Timeline profile');
 return h(ConfigProvider,provider,h('div',{style:layout},...body));
}
let root;
function host(env){document.documentElement.lang=env.lang;Object.assign(document.getElementById('holder').style,env.css,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});}
window.timelineOracle={host,mount(profile,env){host(env);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},refresh(){flushSync(()=>setUpdated(true));},theme(){flushSync(()=>setTheme(true));}};
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.6.7"],
    ["@rc-component/steps", "1.2.3"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Timeline,ConfigProvider} from 'antd';${factory}`,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}
async function open(page: Page, profile: Profile) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.addInitScript(() => {
    (window as unknown as AuditWindow).timelineCSP = [];
    document.addEventListener("securitypolicyviolation", (event) =>
      (window as unknown as AuditWindow).timelineCSP.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/timeline?audit=timeline&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator(`#${roots[profile][0]}`)).toBeVisible();
  return errors;
}
async function environment(page: Page, id: string): Promise<Environment> {
  return page.locator(`#${id}`).evaluate((root) => {
    if (!root.parentElement) throw Error("missing Timeline parent");
    const style = getComputedStyle(root.parentElement),
      names = new Set([
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "color",
        "direction",
        "letter-spacing",
        "text-align",
      ]),
      rect = root.getBoundingClientRect();
    for (const name of style) if (name.startsWith("--")) names.add(name);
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
    ({ profile, env }) => (window as unknown as AuditWindow).timelineOracle.mount(profile, env),
    { profile, env: await environment(page, roots[profile][0]) },
  );
  return oracle;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map((animation) => animation.finished.catch(() => {})),
    );
  });
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
}
async function view(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((root) => {
    const classes = (node: Element) =>
      [...node.classList]
        .filter(
          (name) =>
            !/^css-(?:dev-only-do-not-override-)?[a-z0-9]+$/.test(name) && !/^css-var-/.test(name),
        )
        .sort();
    const attrs = (node: Element) =>
      Object.fromEntries(
        [...node.attributes]
          .filter((attr) => !attr.name.startsWith("data-antgo-") && attr.name !== "style")
          .map((attr) => [attr.name, attr.value])
          .sort(([a], [b]) => a.localeCompare(b)),
      );
    const style = getComputedStyle(root);
    return {
      tag: root.tagName,
      classes: classes(root),
      headSpan: style.getPropertyValue("--ant-timeline-head-span"),
      headPercent: style.getPropertyValue("--ant-timeline-head-span-ptg"),
      items: [...root.querySelectorAll(":scope > .ant-steps-item")].map((item) => ({
        tag: item.tagName,
        classes: classes(item),
        title: item.querySelector(".ant-steps-item-title")?.textContent ?? null,
        content: item.querySelector(".ant-steps-item-content")?.textContent ?? null,
        iconText: item.querySelector(".ant-steps-item-icon")?.textContent ?? null,
        rails: [...item.querySelectorAll(".ant-steps-item-rail")].map(classes),
        svg: [...item.querySelectorAll("svg,path")].map((node) => ({
          tag: node.tagName,
          attrs: attrs(node),
        })),
      })),
    };
  });
}
async function styles(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((root) => {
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
    const shared = new Map<string, Record<string, string>>();
    function css(node: Element, pseudo?: string) {
      const style = getComputedStyle(node, pseudo),
        keys = new Set([...style]);
      for (const key of custom) if (style.getPropertyValue(key) !== "") keys.add(key);
      const value = Object.fromEntries(
          [...keys].sort().map((key) => [key, style.getPropertyValue(key)]),
        ),
        text = JSON.stringify(value),
        old = shared.get(text);
      if (old) return old;
      shared.set(text, value);
      return value;
    }
    const origin = root.getBoundingClientRect(),
      nodes = [
        root,
        ...root.querySelectorAll(
          ".ant-steps-item, .ant-steps-item-wrapper, .ant-steps-item-section, .ant-steps-item-header, .ant-steps-item-title, .ant-steps-item-subtitle, .ant-steps-item-content, .ant-steps-item-rail, .ant-steps-item-icon, .ant-steps-item-icon-dot, .ant-steps-item-icon .anticon, svg, circle",
        ),
      ];
    return nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        rect: {
          x: rect.x - origin.x,
          y: rect.y - origin.y,
          width: rect.width,
          height: rect.height,
        },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
      };
    });
  });
}
async function compare(page: Page, oracle: Page, profile: Profile, cssIDs: string[] = []) {
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).timelineOracle.host(env),
    await environment(page, roots[profile][0]),
  );
  await Promise.all([settle(page), settle(oracle)]);
  for (const id of roots[profile]) {
    const actual = await view(page, id),
      expected = await view(oracle, id);
    const actualCSS = cssIDs.includes(id) ? await styles(page, id) : null;
    const expectedCSS = cssIDs.includes(id) ? await styles(oracle, id) : null;
    if (!isDeepStrictEqual(actual, expected) || !isDeepStrictEqual(actualCSS, expectedCSS)) {
      const file = test.info().outputPath(`${id}-${test.info().attachments.length}.json`);
      await writeFile(file, JSON.stringify({ actual, expected, actualCSS, expectedCSS }, null, 2));
      await test
        .info()
        .attach("Timeline native difference", { path: file, contentType: "application/json" });
    }
    expect(actual).toEqual(expected);
    if (actualCSS) expect(actualCSS).toEqual(expectedCSS);
  }
}
async function healthy(page: Page, errors: string[]) {
  const value = await page.evaluate(() => {
    const script = document.getElementById("antgo-config") as HTMLScriptElement;
    return {
      csp: (window as unknown as AuditWindow).timelineCSP,
      inline: document.querySelectorAll("[style]").length,
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      scale: visualViewport?.scale,
      nonce: Boolean(script.nonce),
      styles: [...document.querySelectorAll<HTMLStyleElement>("head style")].map((node) => ({
        nonce: node.nonce === script.nonce,
        sheet: Boolean(node.sheet),
        connected: node.isConnected,
      })),
    };
  });
  expect(errors).toEqual([]);
  expect(value.csp).toEqual([]);
  expect(value.inline).toBe(0);
  expect(value.documentWidth).toBe(value.width);
  expect(value.scale).toBe(1);
  expect(value.nonce).toBe(true);
  expect(value.styles.length).toBeGreaterThan(0);
  for (const style of value.styles)
    expect(style).toEqual({ nonce: true, sheet: true, connected: true });
}

test("Timeline @smoke vertical, titled, alternate and horizontal layouts preserve native structure and key CSS", async ({
  page,
}) => {
  const errors = await open(page, "layout"),
    oracle = await native(page, "layout");
  await compare(page, oracle, "layout", ["timeline-layout-plain", "timeline-layout-horizontal"]);
  for (const id of roots.layout) {
    await expect(page.locator(`#${id}`)).toHaveJSProperty("tagName", "OL");
    await expect(page.locator(`#${id} > li`)).toHaveCount(3);
  }
  await expect(page.locator("#timeline-layout-title")).toHaveClass(/ant-timeline-layout-alternate/);
  await expect(page.locator("#timeline-layout-horizontal")).toHaveClass(/ant-steps-horizontal/);
  await healthy(page, errors);
});

test("Timeline reverse, loading, pending, legacy color and real xs layout retain item identity", async ({
  page,
}) => {
  const errors = await open(page, "variants"),
    oracle = await native(page, "variants");
  await compare(page, oracle, "variants");
  const reversed = page.locator("#timeline-variants-reverse > li");
  await expect(reversed).toHaveCount(5);
  await expect(reversed.first().locator(".ant-steps-item-content")).toHaveText("Pending");
  await expect(reversed.last().locator(".ant-steps-item-title")).toHaveText("First");
  await expect(page.locator("#timeline-variants-reverse .anticon-loading")).toHaveCount(1);
  for (const side of [page, oracle]) await side.setViewportSize({ width: 575, height: 1000 });
  await expect(page.locator("#timeline-variants-responsive")).toHaveClass(/ant-steps-vertical/);
  await expect(oracle.locator("#timeline-variants-responsive")).toHaveClass(/ant-steps-vertical/);
  await compare(page, oracle, "variants", ["timeline-variants-responsive"]);
  for (const side of [page, oracle]) await side.setViewportSize({ width: 576, height: 1000 });
  await expect(page.locator("#timeline-variants-responsive")).toHaveClass(/ant-steps-horizontal/);
  await expect(oracle.locator("#timeline-variants-responsive")).toHaveClass(/ant-steps-horizontal/);
  await compare(page, oracle, "variants");
  await healthy(page, errors);
});

test("Timeline real Region replacement applies new items and same-root theme updates", async ({
  page,
}) => {
  const errors = await open(page, "region"),
    oracle = await native(page, "region");
  await compare(page, oracle, "region");
  const response = page.waitForResponse(
    (value) => new URL(value.url()).pathname === "/actions/timeline/region/refresh",
  );
  await page.locator("#timeline-region-refresh").click();
  const reply = await response;
  expect(reply.status()).toBe(200);
  const payload = await reply.json();
  expect(payload.fragments).toHaveLength(1);
  expect(payload.fragments[0].region).toBe("timeline-audit-region");
  await oracle.evaluate(() => (window as unknown as AuditWindow).timelineOracle.refresh());
  await expect(page.locator("#timeline-audit-region")).toHaveAttribute("data-antgo-revision", "2");
  await compare(page, oracle, "region");
  await expect(page.locator("#timeline-region > li .ant-steps-item-content")).toHaveText([
    "Published",
    "Updated review",
    "Created",
  ]);
  await expect(page.locator("#timeline-region")).toHaveClass(/timeline-mode-end/);
  await page.evaluate(
    () =>
      ((window as unknown as AuditWindow).timelineIdentity =
        document.getElementById("timeline-region")),
  );
  await page.locator("#timeline-region-theme").click();
  await oracle.evaluate(() => (window as unknown as AuditWindow).timelineOracle.theme());
  await compare(page, oracle, "region", ["timeline-region"]);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as AuditWindow).timelineIdentity ===
        document.getElementById("timeline-region"),
    ),
  ).toBe(true);
  await healthy(page, errors);
});
