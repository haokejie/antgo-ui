import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { canvasOracle, canvasStyleKeys } from "./fixtures/canvas-native";

type Profile = "render" | "status" | "region" | "icons";
type Environment = { css: Record<string, string>; lang: string };
type AuditWindow = Window & {
  qrcodeErrors: { runtime: string[]; csp: string[] };
  qrcodeOracle: {
    mount(profile: Profile, env: Environment): void;
    host(env: Environment): void;
    theme(): void;
    refresh(): void;
    refreshes: number;
  };
};
const roots: Record<Profile, string[]> = {
  render: ["svg", "canvas", "segments", "icon", "icon-canvas", "colors"].map(
    (name) => `qrcode-render-${name}`,
  ),
  status: ["expired", "loading", "scanned", "custom"].map((name) => `qrcode-status-${name}`),
  region: ["qrcode-region"],
  icons: ["plain", "broken", "valid"].map((name) => `qrcode-icons-${name}`),
};
const icon =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='8'%20height='8'%3E%3Crect%20width='8'%20height='8'%20fill='%2300ffff'/%3E%3Crect%20width='4'%20height='4'%20fill='%23ff00ff'/%3E%3C/svg%3E";
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/qrcode", "2.0.0"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {QRCode,ConfigProvider,Button,Input} from 'antd';import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,icon=${JSON.stringify(icon)};let root,setUpdated,setTheme;
const api={refreshes:0,host(env){document.documentElement.lang=env.lang;for(const [key,value] of Object.entries(env.css))document.getElementById('holder').style.setProperty(key,value);},mount(profile,env){api.host(env);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},refresh(){flushSync(()=>setUpdated(true));},theme(){flushSync(()=>setTheme(true));}};
const onRefresh=()=>api.refreshes++;
function custom(info){return h('div',null,h(Input,{id:'qrcode-custom-input',defaultValue:'draft'}),h(Button,{id:'qrcode-custom-refresh',type:'link',onClick:info.onRefresh},'Custom: '+info.locale.refresh));}
function View({profile}){const [updated,update]=React.useState(false),[changed,theme]=React.useState(false);setUpdated=update;setTheme=theme;
const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'qrcode-audit'},...(changed?{token:{colorText:'#722ed1',colorBgContainer:'#fffbe6',borderRadiusLG:14}}:{})},qrcode:{className:'qrcode-provider',classNames:{cover:'qrcode-provider-cover'},styles:{cover:{color:'rgb(13, 92, 62)'}}}};let body;
if(profile==='render')body=['svg','canvas','segments','icon','icon-canvas','colors'].map(name=>{const p={id:'qrcode-render-'+name,key:name,value:'https://ant.design',type:'svg'};
if(name==='canvas')p.type='canvas';else if(name==='segments'){p.value=['123456789','lower','中文😀'];p.size=185.5;p.marginSize=3.9;p.errorLevel='H';p.boostLevel=false;p.role='presentation';p['aria-label']='segmented QR';p['data-business']='root';p.title='QR title';}
else if(name==='icon'||name==='icon-canvas'){p.icon=icon;p.size=180;p.iconSize={width:37.5,height:25};p.marginSize=2;if(name==='icon-canvas')p.type='canvas';}
else if(name==='colors'){p.color='#722ed1';p.bgColor='#f0f0f0';p.bordered=false;p.size=144;p.style={width:180,height:132};}return h(QRCode,p);});
else if(profile==='icons')body=h(ConfigProvider,{theme:{hashed:false,cssVar:{key:'qr-icon-scope',prefix:'qr'},token:{colorText:'#722ed1'}}},...['plain','broken','valid'].map(name=>{const props={key:name,id:'qrcode-icons-'+name,value:'nested-icon'};if(name==='broken')props.icon='data:image/png;base64,bm90LXBuZw==';if(name==='valid')props.icon=icon;return h(QRCode,props);}));
else if(profile==='status')body=[...['expired','loading','scanned'].map(status=>h(QRCode,{id:'qrcode-status-'+status,key:status,value:'status',type:'svg',status,onRefresh})),h(QRCode,{id:'qrcode-status-custom',key:'custom',value:'custom',status:'expired',onRefresh,statusRender:custom}),
h(QRCode,{id:'qrcode-status-prefixed',key:'prefixed',prefixCls:'shop-code',value:'status',type:'svg',status:'scanned'})];
else if(profile==='region'){const p={id:'qrcode-region',value:updated?['Updated','QRCode']:'initial',status:'expired',onRefresh,statusRender:custom};if(updated){p.type='svg';p.icon=icon;p.iconSize={width:32,height:24};p.size=180;p.marginSize=2;}body=h(QRCode,p);}
else throw Error('unknown QRCode profile');return h(ConfigProvider,provider,...(Array.isArray(body)?body:[body]));}
window.qrcodeOracle=api;`,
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
  const errors: string[] = [],
    refreshes: unknown[] = [],
    statuses: number[] = [];
  const endpoint = `/events/qrcode/${profile}/refresh`;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === endpoint)
      refreshes.push(request.postDataJSON().data);
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === endpoint)
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { runtime: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).qrcodeErrors = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.runtime.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/qr-code?audit=qrcode&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, refreshes, statuses };
}
async function environment(page: Page, id: string): Promise<Environment> {
  return page.locator(`#${id}`).evaluate((root) => {
    const parent = root.parentElement;
    if (!parent) throw Error("missing QRCode parent");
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
        "display",
        "flex-direction",
        "flex-wrap",
        "gap",
      ]);
    for (const name of style) if (name.startsWith("--")) names.add(name);
    return {
      lang: document.documentElement.lang,
      css: {
        ...Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
        width: style.width,
      },
    };
  });
}
async function native(page: Page, profile: Profile) {
  const oracle = await canvasOracle(page, "qrcode");
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).qrcodeOracle.mount(profile, env),
    { profile, env: await environment(page, roots[profile][0]) },
  );
  return oracle;
}
async function ready(page: Page, ids: string[]) {
  for (const id of ids)
    await expect
      .poll(() =>
        page
          .locator(`#${id}`)
          .evaluate((root) =>
            [...root.querySelectorAll("img")].every(
              (image) => image.complete && image.naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
}
async function inspect(page: Page, ids: string[], keys: string[]) {
  return page.evaluate(
    ({ ids, keys }) =>
      ids.map((id) => {
        const root = document.getElementById(id);
        if (!(root instanceof HTMLElement)) throw Error("missing QRCode");
        const code = [...root.children].find(
            (node) => node instanceof HTMLCanvasElement || node instanceof SVGSVGElement,
          ),
          cover = [...root.children].find((node) => node.classList.contains("ant-qrcode-cover"));
        if (!(code instanceof HTMLCanvasElement) && !(code instanceof SVGSVGElement))
          throw Error("missing code");
        const attributes = (node: Element) =>
          Object.fromEntries(
            [...node.attributes]
              .filter((attr) => !attr.name.startsWith("data-antgo-") && attr.name !== "style")
              .map((attr) => [
                attr.name,
                attr.name === "class"
                  ? attr.value.split(/\s+/).filter(Boolean).sort().join(" ")
                  : attr.value,
              ])
              .sort(([a], [b]) => a.localeCompare(b)),
          );
        const outline = (node: Element): unknown => ({
          tag: node.tagName,
          attributes: attributes(node),
          children: [...node.children].map(outline),
        });
        const style = (node: Element) => {
          const css = getComputedStyle(node);
          return Object.fromEntries(
            [...css, ...keys].map((name) => [name, css.getPropertyValue(name)]),
          );
        };
        return {
          id,
          attributes: attributes(root),
          root: style(root),
          code: style(code),
          bitmap: code instanceof HTMLCanvasElement ? code.toDataURL() : outline(code),
          cover: cover
            ? {
                css: style(cover),
                text: cover.textContent,
                buttons: [...cover.querySelectorAll("button")].map((button) => button.textContent),
                spin: cover.querySelectorAll(".ant-spin").length,
              }
            : null,
        };
      }),
    { ids, keys },
  );
}
async function compare(page: Page, oracle: Page, ids: string[]) {
  await ready(page, ids);
  await ready(oracle, ids);
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).qrcodeOracle.host(env),
    await environment(page, ids[0]),
  );
  const keys = await canvasStyleKeys(page, oracle, ids);
  expect(await inspect(page, ids, keys)).toEqual(await inspect(oracle, ids, keys));
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).qrcodeErrors)).toEqual({
    runtime: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}

test.use({ deviceScaleFactor: 2 });
test.describe("QRCode initial HTML", () => {
  test.use({ javaScriptEnabled: false });
  test("only server mode provides a complete QR code before scripts run", async ({ page }) => {
    const response = await page.goto("/components/qr-code?csp=strict");
    expect(response?.ok()).toBe(true);
    const type = page.locator("#qr-code-demo-type .demo-stage");
    await expect(type.locator("canvas[data-antgo-qrcode-code]")).toBeVisible();
    const server = type.locator("svg[data-antgo-qrcode-code]");
    await expect(server).toBeVisible();
    await expect(server).toHaveAttribute("viewBox", /^0 0 \d+ \d+$/);
    await expect(server.locator("path[d]")).toHaveCount(2);
    await expect(server.locator("path").last()).toHaveAttribute("d", /^M.{100,}/);
    const browser = page.locator("#qr-code-demo-download .demo-stage svg[data-antgo-qrcode-code]");
    await expect(browser).toHaveCount(1);
    await expect(browser.locator("path[d]")).toHaveCount(0);
  });
});

test("QRCode @smoke real SVG paths, DPR canvas, icon excavation and segments match native", async ({
  page,
}) => {
  const sent = await open(page, "render"),
    oracle = await native(page, "render");
  await compare(page, oracle, roots.render);
  await expect(page.locator("#qrcode-render-segments")).toHaveAttribute("title", "QR title");
  await expect(page.locator("#qrcode-render-segments > svg")).toHaveAttribute(
    "aria-label",
    "segmented QR",
  );
  expect(sent.refreshes).toEqual([]);
  await healthy(page, sent.errors);
});
test("QRCode status cover, locale and real refresh buttons match native", async ({ page }) => {
  const sent = await open(page, "status"),
    oracle = await native(page, "status");
  await compare(page, oracle, roots.status);
  for (const side of [page, oracle]) {
    await expect(side.locator("#qrcode-status-prefixed .shop-code-cover")).toHaveCSS(
      "box-sizing",
      "border-box",
    );
    await side.locator("#qrcode-status-expired button").click();
    await side.locator("#qrcode-custom-input").fill("local draft");
    await side.locator("#qrcode-custom-refresh").click();
    await expect(side.locator("#qrcode-custom-input")).toHaveValue("local draft");
  }
  await expect.poll(() => sent.statuses.length).toBe(2);
  expect(sent.refreshes).toEqual([{}, {}]);
  expect(sent.statuses).toEqual([200, 200]);
  expect(
    await oracle.evaluate(() => (window as unknown as AuditWindow).qrcodeOracle.refreshes),
  ).toBe(2);
  await healthy(page, sent.errors);
});
test("QRCode controlled Region and theme update keep Go child drafts and use new props", async ({
  page,
}) => {
  const sent = await open(page, "region"),
    oracle = await native(page, "region");
  await compare(page, oracle, roots.region);
  for (const side of [page, oracle]) await side.locator("#qrcode-custom-input").fill("kept draft");
  await page.locator("#qrcode-theme").click();
  await expect(page.locator("#qrcode-region")).toHaveCSS("color", "rgb(114, 46, 209)");
  await oracle.evaluate(() => (window as unknown as AuditWindow).qrcodeOracle.theme());
  await compare(page, oracle, roots.region);
  const response = page.waitForResponse("**/actions/qrcode/refresh");
  await page.locator("#qrcode-region-refresh").click();
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).qrcodeOracle.refresh());
  await expect(page.locator("#qrcode-audit-region")).toHaveAttribute("data-antgo-revision", "2");
  await compare(page, oracle, roots.region);
  for (const side of [page, oracle]) {
    await expect(side.locator("#qrcode-custom-input")).toHaveValue("kept draft");
    await side.locator("#qrcode-custom-refresh").click();
  }
  await expect.poll(() => sent.statuses.length).toBe(1);
  expect(sent.refreshes).toEqual([{}]);
  expect(
    await oracle.evaluate(() => (window as unknown as AuditWindow).qrcodeOracle.refreshes),
  ).toBe(1);
  await healthy(page, sent.errors);
});

test("QRCode keeps original modules on icon decode failure in a nested theme", async ({ page }) => {
  const sent = await open(page, "icons"),
    oracle = await native(page, "icons");
  try {
    for (const side of [page, oracle]) {
      const broken = side.locator("#qrcode-icons-broken img");
      await expect(broken).toHaveAttribute("crossorigin", "anonymous");
      await expect
        .poll(() =>
          broken.evaluate(
            (img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth === 0,
          ),
        )
        .toBe(true);
      await ready(side, ["qrcode-icons-valid"]);
      const bitmap = (id: string) =>
        side
          .locator(`#qrcode-icons-${id} canvas`)
          .evaluate((el) => (el as HTMLCanvasElement).toDataURL());
      await expect.poll(() => bitmap("broken")).toBe(await bitmap("plain"));
      await expect.poll(() => bitmap("valid")).not.toBe(await bitmap("plain"));
    }
    const keys = await canvasStyleKeys(page, oracle, roots.icons);
    const expected = await inspect(oracle, roots.icons, keys);
    // The library's scoped --ant-* aliases must resolve to the nested
    // provider's public --qr-* values, not the outer provider's colors.
    for (const code of expected) {
      for (const style of [code.root, code.code]) {
        for (const name of [
          "color-text",
          "color-text-heading",
          "color-icon-hover",
          "qr-code-qr-code-cover-background-color",
        ]) {
          const value = style[`--qr-${name}`];
          expect(value).toBeTruthy();
          style[`--ant-${name}`] = value;
        }
      }
    }
    expect(await inspect(page, roots.icons, keys)).toEqual(expected);
    await healthy(page, sent.errors);
  } finally {
    await oracle.close();
  }
});

test("Showcase QRCode animates the segmented selector and updates the canvas in place", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/qr-code?example=qr-code-demo-errorlevel");
  const stage = page.locator(".demo-stage");
  const selector = stage.locator(".ant-segmented");
  const preview = stage.locator("canvas");
  const pixels = () => preview.evaluate((node) => (node as HTMLCanvasElement).toDataURL());
  const before = await pixels();
  const original = await preview.elementHandle();
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const motion = await selector.evaluateHandle((node) => {
    const result = { node, moving: false };
    node.addEventListener("transitionrun", (event) => {
      if (event.target instanceof Element && event.target.classList.contains("ant-segmented-thumb"))
        result.moving = true;
    });
    return result;
  });
  await selector.getByText("H", { exact: true }).click();
  await expect(selector.locator(".ant-segmented-item-selected")).toHaveText("H");
  await expect.poll(pixels).not.toBe(before);
  expect(await original.evaluate((n) => n.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await expect
    .poll(() => motion.evaluate((state) => state.moving && state.node.isConnected))
    .toBe(true);
  await healthy();
});

test("Showcase QRCode responds locally to typing, size, refresh and download format", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/qr-code");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const stage = (key: string) => page.locator(`#qr-code-demo-${key} .demo-stage`);
  const text = stage("base").getByRole("textbox");
  const canvas = stage("base").locator("canvas");
  const original = await canvas.elementHandle();
  const pixels = () => canvas.evaluate((n) => (n as HTMLCanvasElement).toDataURL());
  const initial = await pixels();
  await text.fill("");
  await expect.poll(pixels).not.toBe(initial);
  const empty = await pixels();
  await text.pressSequentially("https://ant.design/");
  await expect.poll(pixels).toBe(initial);
  await text.fill("-");
  await expect.poll(pixels).toBe(empty);
  await expect(text).toBeFocused();
  expect(await original.evaluate((n) => n.isConnected)).toBe(true);

  const size = stage("customSize"),
    preview = size.locator(".ant-qrcode");
  await size.getByRole("button", { name: /Larger/ }).click();
  await expect(preview).toHaveCSS("width", "170px");
  await size.getByRole("button", { name: /Smaller/ }).click();
  await expect(preview).toHaveCSS("height", "160px");

  for (const id of ["status", "customStatusRender"]) {
    const refresh = stage(id).locator("[data-antgo-qrcode-refresh]");
    await refresh.click();
    await expect(refresh).toBeHidden();
    await expect(stage(id).locator(".ant-qrcode:visible")).toHaveCount(3);
  }
  const download = stage("download");
  await download.getByText("svg", { exact: true }).click();
  const svg = download.locator("svg[data-antgo-qrcode-code]");
  await expect(svg).toBeVisible();
  const server = stage("type").locator("svg[data-antgo-qrcode-code]");
  const path = await server.locator("path").last().getAttribute("d");
  expect(path).toMatch(/^M.{100,}/);
  expect(await svg.locator("path").last().getAttribute("d")).toBe(path);
  await expect(download.locator("canvas")).toBeHidden();
  expect(posts).toEqual([]);
  await healthy();
});
