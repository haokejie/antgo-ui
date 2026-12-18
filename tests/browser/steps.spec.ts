import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Profile = "types" | "events-cr" | "events-ff" | "responsive" | "model" | "item-only";
type Entry = { kind: "item" | "change"; data: unknown };
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  css: Record<string, string>;
};
type AuditWindow = Window & {
  stepsOracle: {
    events: Entry[];
    errors: { name: string; message: string; events: Entry[] }[];
    mount(profile: Profile, env: Environment): void;
    host(env: Environment): void;
    refresh(): void;
    theme(): void;
  };
  stepsAudit: { errors: { name: string; message: string }[]; csp: string[] };
};
type Transport = { entries: Entry[]; pending: Set<string>; statuses: number[]; failed: string[] };
const primary = (profile: Profile) =>
  profile === "types" ? "steps-types-standard" : `steps-${profile}`;
const factory = `
const h=React.createElement,events=[],errors=[];let changeVersion,changeTheme;
window.addEventListener('error',event=>errors.push({name:event.error?.name??'Error',message:event.message,events:events.slice()}));
function items(prefix,count){return Array.from({length:count},(_,i)=>({key:i,id:prefix+'-item-'+i,title:'Step '+i,content:'Details '+i}));}
const onItem=event=>events.push({kind:'item',data:{type:event.type,currentTargetID:event.currentTarget.id}});
function View({profile}){
 const [version,setVersion]=React.useState('initial'),[current,setCurrent]=React.useState(10),[themed,setTheme]=React.useState(false);changeVersion=setVersion;changeTheme=setTheme;
 const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'steps-audit'},...(themed?{token:{colorPrimary:'#722ed1',controlHeight:40}}:{})}};
 const layout={display:'flex',flexDirection:'column',gap:'24px',width:'720px',maxWidth:'100%'};
 let body;
 if(profile==='types')body=h('div',{style:layout},...['standard','navigation','dot','inline','panel'].map(name=>{const id='steps-types-'+name,p={id,current:1,percent:60,responsive:false,items:items(id,3)};p.items[0].subTitle=0;p.items[2].title=false;p.items[2].content='';p.items[2].status='error';if(name==='navigation'){p.type='navigation';p.titlePlacement='vertical';}if(name==='dot'){p.type='dot';p.initial=2;p.current=3;p.iconRender=(_,info)=>h(info.components.Icon,{className:'custom-index','data-step-index':String(info.index),'data-step-active':String(info.active),'data-step-status':info.item.status},String(info.index));}if(name==='inline'){p.type='inline';p.offset=1.5;}if(name==='panel'){p.type='panel';p.orientation='vertical';p.variant='outlined';}return h(Steps,{...p,key:name});}));
 else if(profile.startsWith('events-')||profile==='item-only'){const id='steps-'+profile,p={id,initial:2,current:3,responsive:false,items:items(id,4)};p.items.forEach(item=>item.onClick=onItem);p.items[2].disabled=true;if(profile!=='item-only')p.onChange=value=>events.push({kind:'change',data:value});body=h('div',{style:{width:'720px',maxWidth:'100%'}},h(Steps,p));}
 else if(profile==='responsive'){provider.steps={classNames:{itemTitle:'provider-title'},styles:{itemTitle:{color:'rgb(114, 46, 209)'}}};body=h('div',{style:layout},h(Steps,{id:'steps-responsive',items:items('steps-responsive',3),classNames:({props})=>({root:'layout-'+props.orientation})}),h(Steps,{id:'steps-responsive-inline',type:'inline',percent:50,offset:1.5,responsive:false,items:[{title:'Inline',content:'Inline details'},{title:'Zero',content:0},{title:'False',content:false}]}));}
 else if(profile==='model'){const id='steps-model',p={id,current,initial:version==='initial'?10:20,maxCount:version==='initial'?3:4,percent:35,responsive:false,items:items(id,7),onChange:value=>{events.push({kind:'change',data:value});setCurrent(value);}};if(version!=='initial'){p.orientation='vertical';p.items.forEach((item,i)=>item.title='Updated '+i);}body=h('div',{style:{width:'720px',maxWidth:'100%'}},h(Steps,p),h(Progress,{id:id+'-mirror',percent:current,showInfo:true}));}
 else throw Error('unknown Steps profile');
 return h(ConfigProvider,provider,body);
}
let root;
function host(env){document.documentElement.lang=env.lang;const style=document.getElementById('holder').style;for(const [name,value] of Object.entries(env.css))style.setProperty(name,value);Object.assign(style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});}
globalThis.stepsOracle={events,errors,host,mount(profile,env){host(env);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},refresh(){flushSync(()=>changeVersion('refresh'));},theme(){flushSync(()=>changeTheme(true));}};
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/steps", "1.2.5"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Steps,Progress,ConfigProvider} from 'antd';${factory}`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const file = result.outputFiles[0];
    if (!file) throw Error("missing locked Steps bundle");
    return file.text;
  });
  return bundle;
}
function transport(page: Page, profile: Profile): Transport {
  const result: Transport = { entries: [], pending: new Set(), statuses: [], failed: [] },
    prefix = `/events/steps/${profile}/`;
  page.on("request", (request) => {
    if (request.method() !== "POST" || !new URL(request.url()).pathname.startsWith(prefix)) return;
    const body = request.postDataJSON();
    if (new URL(request.url()).pathname.endsWith("/change"))
      result.entries.push({ kind: "change", data: body.data });
    else
      result.entries.push({
        kind: "item",
        data: { type: body.data.type, currentTargetID: body.data.currentTargetID },
      });
    result.pending.add(body.request);
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(prefix)
    )
      result.statuses.push(response.status());
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(prefix))
      result.pending.delete(request.postDataJSON().request);
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(prefix)) {
      result.pending.delete(request.postDataJSON().request);
      result.failed.push(request.failure()?.errorText ?? "request failed");
    }
  });
  return result;
}
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    sent = transport(page, profile);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.addInitScript(() => {
    const audit = { errors: [] as { name: string; message: string }[], csp: [] as string[] };
    (window as unknown as AuditWindow).stepsAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const error = (event as CustomEvent<unknown>).detail;
      audit.errors.push(
        error instanceof Error
          ? { name: error.name, message: error.message }
          : { name: "unknown", message: String(error) },
      );
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(`/components/steps?audit=steps&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator(`#${primary(profile)}`)).toBeVisible();
  return { errors, sent };
}
async function environment(page: Page, id: string): Promise<Environment> {
  return page.locator(`#${id}`).evaluate((root) => {
    if (!root.parentElement) throw Error("missing Steps parent");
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
    `<!doctype html><html><head><meta charset="utf-8"></head><body><button id="steps-${profile}-before" type="button" style="position:fixed;bottom:16px;right:16px;z-index:10">before</button><div id="holder"></div><button id="steps-responsive-outside" type="button" style="position:fixed;bottom:16px;left:16px;z-index:10">outside</button></body></html>`,
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).stepsOracle.mount(profile, env),
    { profile, env: await environment(page, primary(profile)) },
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
  await expect(page.locator("[data-antgo-wave],.ant-wave")).toHaveCount(0);
}
async function view(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((root) => {
    const classes = (node: Element) =>
      [...node.classList]
        .filter((name) => !name.startsWith("css-") && !name.endsWith("-css-var"))
        .sort();
    const attrs = (node: Element) =>
      Object.fromEntries(
        [...node.attributes]
          .filter((attr) => !attr.name.startsWith("data-antgo-") && attr.name !== "style")
          .map((attr) => [attr.name, attr.name === "class" ? classes(node).join(" ") : attr.value])
          .filter(([name, value]) => name !== "class" || value !== ""),
      );
    return {
      tag: root.tagName,
      classes: classes(root),
      offset: getComputedStyle(root).getPropertyValue("--ant-cmp-steps-items-offset"),
      items: [...root.querySelectorAll(":scope > .ant-steps-item")].map((item) => ({
        classes: classes(item),
        role: item.getAttribute("role"),
        tabindex: item.getAttribute("tabindex"),
        focused: document.activeElement === item,
        title: item.querySelector(".ant-steps-item-title")?.textContent ?? null,
        subtitle: item.querySelector(".ant-steps-item-subtitle")?.textContent ?? null,
        subtitleTitle:
          item.querySelector(".ant-steps-item-subtitle")?.getAttribute("title") ?? null,
        content: item.querySelector(".ant-steps-item-content")?.textContent ?? null,
        iconText: item.querySelector(".ant-steps-item-icon")?.textContent ?? null,
        custom: [...item.querySelectorAll("[data-step-index]")].map(attrs),
        rails: [...item.querySelectorAll(".ant-steps-item-rail")].map(classes),
        svg: [...item.querySelectorAll("svg,path,circle")].map((node) => ({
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
          ".ant-steps-item, .ant-steps-item-wrapper, .ant-steps-item-section, .ant-steps-item-header, .ant-steps-item-title, .ant-steps-item-subtitle, .ant-steps-item-content, .ant-steps-item-rail, .ant-steps-item-icon, .ant-steps-item-icon .anticon, svg, circle",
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
async function compare(
  page: Page,
  oracle: Page,
  profile: Profile,
  sent: Transport,
  ids = [primary(profile)],
  cssIDs: string[] = [],
) {
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).stepsOracle.host(env),
    await environment(page, primary(profile)),
  );
  await Promise.all([settle(page), settle(oracle)]);
  await expect.poll(() => sent.pending.size).toBe(0);
  for (const id of ids) {
    const actual = await view(page, id),
      expected = await view(oracle, id),
      actualCSS = cssIDs.includes(id) ? await styles(page, id) : null,
      expectedCSS = cssIDs.includes(id) ? await styles(oracle, id) : null;
    if (!isDeepStrictEqual(actual, expected) || !isDeepStrictEqual(actualCSS, expectedCSS)) {
      const file = test.info().outputPath(`${id}-${test.info().attachments.length}.json`);
      await writeFile(file, JSON.stringify({ actual, expected, actualCSS, expectedCSS }, null, 2));
      await test
        .info()
        .attach("Steps native difference", { path: file, contentType: "application/json" });
    }
    expect(actual).toEqual(expected);
    if (actualCSS) expect(actualCSS).toEqual(expectedCSS);
  }
  expect(sent.entries).toEqual(
    await oracle.evaluate(() => (window as unknown as AuditWindow).stepsOracle.events),
  );
  expect(sent.statuses).toEqual(sent.entries.map(() => 200));
  expect(sent.failed).toEqual([]);
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  const health = await page.evaluate(() => ({
    ...(window as unknown as AuditWindow).stepsAudit,
    inline: document.querySelectorAll("[style]").length,
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    scale: visualViewport?.scale,
    styles: [...document.querySelectorAll<HTMLStyleElement>("head style")].map((style) => ({
      nonce: Boolean(style.nonce),
      sheet: Boolean(style.sheet),
      connected: style.isConnected,
    })),
  }));
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(health.inline).toBe(0);
  expect(health.width).toBe(health.viewport);
  expect(health.scale).toBe(1);
  for (const style of health.styles)
    expect(style).toEqual({ nonce: true, sheet: true, connected: true });
}

test("Steps @smoke five types, renderer mapping and key stable CSS", async ({ page }) => {
  const { errors, sent } = await open(page, "types"),
    oracle = await native(page, "types"),
    ids = ["standard", "navigation", "dot", "inline", "panel"].map((name) => `steps-types-${name}`);
  await compare(page, oracle, "types", sent, ids, [ids[0] as string, ids[4] as string]);
  await expect(page.locator("#steps-types-inline [role=progressbar]")).toHaveCount(0);
  await expect(page.locator("#steps-types-panel")).toHaveClass(/ant-steps-horizontal/);
  await healthy(page, errors);
});

test("Steps actual clicks, Tab, Enter and Space preserve disabled behavior and callback order", async ({
  page,
}, info) => {
  const profile: Profile = info.project.name.includes("firefox") ? "events-ff" : "events-cr",
    id = `steps-${profile}`,
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  for (const side of [page, oracle]) {
    await side.locator(`#${id}-item-1`).click();
    await side.locator(`#${id}-item-3`).click();
    await side.locator(`#${id}-before`).click();
    await side.keyboard.press("Tab");
    await expect(side.locator(`#${id}-item-0`)).toBeFocused();
    await side.keyboard.press("Enter");
    await side.keyboard.press("Space");
    await side.locator(`#${id}-item-2`).click();
  }
  await compare(page, oracle, profile, sent);
  expect(
    sent.entries.filter((entry) => entry.kind === "change").map((entry) => entry.data),
  ).toEqual([5, 2, 2]);
  await expect(page.locator(`#${id}-item-2`)).not.toHaveAttribute("role", "button");
  await healthy(page, errors);
});

test("Steps real xs layout and inline Tooltip keep the native content rules", async ({ page }) => {
  const profile = "responsive",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile),
    ids = ["steps-responsive", "steps-responsive-inline"];
  await compare(page, oracle, profile, sent, ids, ["steps-responsive-inline"]);
  for (const width of [575, 576]) {
    await page.setViewportSize({ width, height: 1000 });
    await oracle.setViewportSize({ width, height: 1000 });
    await compare(page, oracle, profile, sent, ids);
    await expect(page.locator("#steps-responsive")).toHaveClass(
      new RegExp(width === 575 ? "ant-steps-vertical" : "ant-steps-horizontal"),
    );
  }
  for (const side of [page, oracle]) {
    await side.locator("#steps-responsive-inline > .ant-steps-item").first().hover();
    await expect(side.getByRole("tooltip")).toHaveText("Inline details");
    await side.locator("#steps-responsive-outside").hover();
    await expect(side.getByRole("tooltip")).toHaveCount(0);
  }
  await healthy(page, errors);
});

async function checkpoint(page: Page) {
  return page.evaluate(() => {
    const region = document.getElementById("steps-model-region");
    if (!region) throw Error("missing Steps Region");
    return {
      html: region.innerHTML,
      revision: region.getAttribute("data-antgo-revision"),
      focus: document.activeElement?.id,
      mirror: document.getElementById("steps-model-mirror")?.getAttribute("aria-valuenow"),
      styles: [...document.querySelectorAll("head style,head link[rel=stylesheet]")].map(
        (node) => ({
          html: node.outerHTML,
          rules:
            node instanceof HTMLStyleElement
              ? [...(node.sheet?.cssRules ?? [])].map((rule) => rule.cssText)
              : null,
        }),
      ),
    };
  });
}
test("Steps model, new Region inputs, same-root theme and rejected resources stay consistent", async ({
  page,
}, info) => {
  const { errors, sent } = await open(page, "model"),
    oracle = await native(page, "model");
  for (const side of [page, oracle]) await side.locator("#steps-model-item-6").click();
  await compare(page, oracle, "model", sent);
  await expect(page.locator("#steps-model-mirror")).toHaveAttribute("aria-valuenow", "16");
  for (const side of [page, oracle]) {
    await side.locator("#steps-model-item-0").focus();
    await expect(side.locator("#steps-model-item-0")).toBeFocused();
  }
  const response = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/actions/steps/model/refresh",
  );
  // Source 0 keeps its native display key across this server-driven update.
  await page.locator("#steps-model-refresh").dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).stepsOracle.refresh());
  await expect(page.locator("#steps-model-region")).toHaveAttribute("data-antgo-revision", "2");
  await compare(page, oracle, "model", sent);
  await expect(page.locator("#steps-model .ant-steps-item-active")).toHaveCount(0);
  await expect(page.locator("#steps-model-mirror")).toHaveAttribute("aria-valuenow", "16");
  for (const side of [page, oracle]) await side.locator("#steps-model-item-1").click();
  await compare(page, oracle, "model", sent);
  await expect(page.locator("#steps-model-mirror")).toHaveAttribute("aria-valuenow", "21");
  await page.evaluate(() => {
    (window as unknown as { stepsIdentity: Element | null }).stepsIdentity =
      document.getElementById("steps-model");
  });
  await page.locator("#steps-model-theme").dispatchEvent("click");
  await oracle.evaluate(() => (window as unknown as AuditWindow).stepsOracle.theme());
  const nativeWidth = await oracle
    .locator("#steps-model .ant-steps-item-icon")
    .first()
    .evaluate((node) => getComputedStyle(node).width);
  await expect(page.locator("#steps-model .ant-steps-item-icon").first()).toHaveCSS(
    "width",
    nativeWidth,
  );
  await compare(page, oracle, "model", sent, ["steps-model"], ["steps-model"]);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { stepsIdentity: Element | null }).stepsIdentity ===
        document.getElementById("steps-model"),
    ),
  ).toBe(true);
  await healthy(page, errors);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  const before = await checkpoint(page),
    assets: { url: string; body: string }[] = [];
  expect(
    await page.evaluate(
      () => JSON.parse(document.getElementById("antgo-config")?.textContent ?? "null").resources,
    ),
  ).not.toContain("alert");
  await page.route(/\/_antgo\/.*(?:alert|chunk-).*\.(?:js|css)$/, async (route) => {
    assets.push({ url: route.request().url(), body: "steps-asset-rejected" });
    await route.fulfill({ status: 503, contentType: "text/plain", body: "steps-asset-rejected" });
  });
  const failure = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/actions/steps/model/fail",
  );
  await page.locator("#steps-model-fail").dispatchEvent("click");
  const failed = await failure,
    body = await failed.json();
  expect(failed.status()).toBe(200);
  expect(body.fragments).toHaveLength(1);
  expect(body.resources.some((resource: { id: string }) => resource.id === "alert")).toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as AuditWindow).stepsAudit.errors.map((error) => error.message),
      ),
    )
    .toEqual(["antgo: resource request failed (503)"]);
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  expect(assets.length).toBeGreaterThan(0);
  await writeFile(
    info.outputPath("steps-resource-rollback.json"),
    JSON.stringify({ body, assets, errors }, null, 2),
  );
  expect(await checkpoint(page)).toEqual(before);
  expect(
    errors.filter(
      (error) =>
        !error.includes("antgo: resource request failed (503)") &&
        !error.includes("503 (Service Unavailable)"),
    ),
  ).toEqual([]);
});

test("Steps item-only click emits once without a group callback", async ({ page }) => {
  const { errors, sent } = await open(page, "item-only"),
    oracle = await native(page, "item-only");
  for (const side of [page, oracle]) await side.locator("#steps-item-only-item-1").click();
  await expect.poll(() => sent.entries.length).toBe(1);
  await expect.poll(() => sent.pending.size).toBe(0);
  expect(sent.entries).toEqual(
    await oracle.evaluate(() => (window as unknown as AuditWindow).stepsOracle.events),
  );
  expect(sent.entries).toEqual([
    { kind: "item", data: { type: "click", currentTargetID: "steps-item-only-item-1" } },
  ]);
  const actual = await page.evaluate(() => (window as unknown as AuditWindow).stepsAudit.errors),
    expected = await oracle.evaluate(() => (window as unknown as AuditWindow).stepsOracle.errors);
  expect(expected).toEqual([]);
  expect(actual).toEqual(expected);
  expect(sent.statuses).toEqual([200]);
  expect(sent.failed).toEqual([]);
  expect(errors).toEqual([]);
});

test("Showcase Steps animates navigation and recenters when the step count changes", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/steps?example=steps-demo-max-count");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const steps = page.locator("#steps-count[data-antgo-component=steps]");
  const original = await steps.elementHandle();
  const active = steps.locator(".ant-steps-item-process .ant-steps-item-title");
  await expect(active).toHaveText("Step 4");
  const motion = await steps.evaluateHandle((node) => {
    const state = { animated: false };
    node.addEventListener("transitionrun", (event) => {
      if (
        event instanceof TransitionEvent &&
        event.propertyName === "background-color" &&
        event.target instanceof Element &&
        event.target.classList.contains("ant-steps-item-icon")
      )
        state.animated = true;
    });
    return state;
  });
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(active).toHaveText("Step 5");
  await expect.poll(() => motion.evaluate((state) => state.animated)).toBe(true);
  const count = page.getByLabel("Number of Steps");
  await count.fill("5");
  await count.press("Enter");
  await expect(active).toHaveText("Step 3");
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(active).toHaveText("Step 2");
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(page.getByRole("button", { name: "Previous", exact: true })).toBeDisabled();
  await expect(steps.locator(".ant-steps-item")).toHaveCount(5);
  await expect(steps).not.toHaveClass(/ant-steps-max-count/);
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});
