import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { canvasOracle, canvasStyleKeys } from "./fixtures/canvas-native";

type Profile = "text" | "images" | "mutation" | "lifecycle";
type Environment = { css: Record<string, string>; lang: string };
type AuditWindow = Window & {
  watermarkErrors: { runtime: string[]; csp: string[] };
  watermarkNode?: HTMLElement;
  watermarkOracle: {
    mount(profile: Profile, env: Environment): Promise<void>;
    host(env: Environment): void;
    theme(): void;
    version(value: string): void;
    removes: number;
  };
};
const svg =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='8'%20height='8'%3E%3Crect%20width='8'%20height='8'%20fill='%2300ffff'/%3E%3Crect%20width='4'%20height='4'%20fill='%23ff00ff'/%3E%3C/svg%3E";
const ids: Record<Profile, string[]> = {
  text: ["basic", "mixed", "linear", "radial", "conic", "pattern"].map(
    (name) => `watermark-text-${name}`,
  ),
  images: ["watermark-image-good", "watermark-image-broken"],
  mutation: ["watermark-mutation"],
  lifecycle: ["watermark-lifecycle"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const name of ["antd", "react", "react-dom"])
    expect(require(`${name}/package.json`).version).toBe(name === "antd" ? "6.7.4" : "19.2.5");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Watermark,ConfigProvider,Input,Checkbox} from 'antd';
const h=React.createElement,svg=${JSON.stringify(svg)};let root,setVersion,setTheme,pattern;
const api={removes:0,host(env){document.documentElement.lang=env.lang;for(const [name,value] of Object.entries(env.css))document.getElementById('holder').style.setProperty(name,value);},theme(){flushSync(()=>setTheme(true));},version(v){flushSync(()=>setVersion(v));},async mount(profile,env){api.host(env);const image=new Image();image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=svg;});pattern=image;root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));}};
function children(id){return h('div',{style:{padding:12}},h(Input,{id:id+'-input',defaultValue:'draft'}),h(Checkbox,{id:id+'-checkbox'},'Choice'));}
function props(id){return {key:id,ref:ref=>{if(ref)ref.nativeElement.id=id;},content:'Ant Design',onRemove:()=>api.removes++,style:{width:360,height:150,maxWidth:'100%'}};}
function paint(name){const ctx=document.createElement('canvas').getContext('2d');let color;if(name==='linear')color=ctx.createLinearGradient(0,0,240,0);else if(name==='radial')color=ctx.createRadialGradient(90,20,2,90,20,90);else if(name==='conic')color=ctx.createConicGradient(.5,90,20);else {color=ctx.createPattern(pattern,'repeat');color.setTransform(new DOMMatrix([1,0,0,1,2,3]));return color;}color.addColorStop(0,'#f5222d');color.addColorStop(1,'#1677ff');return color;}
function View({profile}){const [version,update]=React.useState('initial'),[changed,theme]=React.useState(false);setVersion=update;setTheme=theme;
const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'watermark-audit'},...(changed?{token:{colorFill:'rgba(114,46,209,0.3)',fontSizeLG:24,zIndexPopupBase:1500}}:{})},watermark:{className:'watermark-provider',style:{borderTop:'1px solid rgb(200,200,200)'}}};let body;
if(profile==='text')body=h('div',{style:{display:'flex',flexDirection:'column',gap:12}},...['basic','mixed','linear','radial','conic','pattern'].map(name=>{const p=props('watermark-text-'+name);if(name==='mixed'){p.content=['Top',{text:'Italic',font:{fontSize:'20',fontWeight:700,fontStyle:'italic',fontFamily:'serif',textAlign:'start'}}];p.font={fontSize:18};p.rotate=0;p.gap=[32,18];p.offset=[70,-20];}else if(name!=='basic'){p.content=name==='pattern'?'Pattern':'Gradient';p.font={color:paint(name),...(name==='pattern'?{fontSize:24}:{})};}return h(Watermark,p,name);}));
else if(profile==='images')body=h(React.Fragment,null,...['good','broken'].map(name=>{const p=props('watermark-image-'+name);p.image=name==='good'?svg:'data:image/png;base64,bm90LXBuZw==';p.content='Fallback';p.rotate=13.5;p.font={fontSize:20};if(name==='good'){p.width=137;p.height=37;}return h(Watermark,p,name);}));
else if(profile==='mutation'){const p=props('watermark-mutation');p.content='MutationObserver';body=h(Watermark,p,children('watermark-mutation'));}
else if(profile==='lifecycle'){const p=props('watermark-lifecycle');p.content=version==='refresh'?['Updated','Watermark']:'Lifecycle';if(version==='refresh'){p.rotate=8;p.gap=[45,70];p.offset=[10,90];}body=version==='hidden'?h('div',{'data-watermark-version':'hidden'},'hidden'):h(Watermark,p,children('watermark-lifecycle'));}
else throw Error('invalid profile');return h(ConfigProvider,provider,body);}
window.watermarkOracle=api;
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
async function open(page: Page, profile: Profile | "panels") {
  const errors: string[] = [],
    removes: unknown[] = [],
    statuses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const removePath = `/events/watermark/${profile}/remove`;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === removePath)
      removes.push(request.postDataJSON().data);
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === removePath)
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { runtime: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).watermarkErrors = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.runtime.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/watermark?audit=watermark&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, removes, statuses };
}
async function environment(page: Page, id: string): Promise<Environment> {
  return page.locator(`#${id}`).evaluate((root) => {
    if (!root.parentElement) throw Error("missing Watermark parent");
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
        "display",
        "flex-direction",
        "flex-wrap",
        "align-items",
        "justify-content",
        "align-content",
        "gap",
        "row-gap",
        "column-gap",
      ]);
    for (const name of style) if (name.startsWith("--")) names.add(name);
    return {
      lang: document.documentElement.lang,
      css: Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}
async function native(page: Page, profile: Profile) {
  const oracle = await canvasOracle(page, "watermark");
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).watermarkOracle.mount(profile, env),
    { profile, env: await environment(page, ids[profile][0]) },
  );
  return oracle;
}
async function ready(page: Page, roots: string[]) {
  for (const id of roots)
    await expect
      .poll(() =>
        page.locator(`#${id}`).evaluate((root) => {
          const node = root.lastElementChild;
          return (
            node instanceof HTMLElement &&
            getComputedStyle(node).backgroundImage.startsWith('url("data:image/png;base64,')
          );
        }),
      )
      .toBe(true);
}
async function inspect(page: Page, roots: string[], keys: string[]) {
  return page.evaluate(
    ({ roots, keys }) =>
      roots.map((id) => {
        const root = document.getElementById(id),
          node = root?.lastElementChild;
        if (!(root instanceof HTMLElement) || !(node instanceof HTMLElement))
          throw Error("missing native watermark overlay");
        const styles = (element: HTMLElement) => {
          const style = getComputedStyle(element);
          return Object.fromEntries(
            [...style, ...keys].map((name) => [name, style.getPropertyValue(name)]),
          );
        };
        return { id, root: styles(root), overlay: styles(node), children: root.childElementCount };
      }),
    { roots, keys },
  );
}
async function compare(page: Page, oracle: Page, roots: string[]) {
  await ready(page, roots);
  await ready(oracle, roots);
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).watermarkOracle.host(env),
    await environment(page, roots[0]),
  );
  const keys = await canvasStyleKeys(page, oracle, roots);
  expect(await inspect(page, roots, keys)).toEqual(await inspect(oracle, roots, keys));
}
async function frame(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).watermarkErrors)).toEqual({
    runtime: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}

test.use({ deviceScaleFactor: 2 });

test("Watermark @smoke text, per-line font and native paints match real DPR canvas", async ({
  page,
}) => {
  const sent = await open(page, "text"),
    oracle = await native(page, "text");
  await compare(page, oracle, ids.text);
  expect(sent.removes).toEqual([]);
  await healthy(page, sent.errors);
});

test("Watermark repairs the same overlay and preserves real child controls", async ({ page }) => {
  const sent = await open(page, "mutation"),
    oracle = await native(page, "mutation");
  await compare(page, oracle, ids.mutation);
  for (const side of [page, oracle]) {
    await side.locator("#watermark-mutation-input").fill("local draft");
    await side.locator("#watermark-mutation-checkbox").check();
    await side.locator("#watermark-mutation").evaluate((root) => {
      (window as unknown as AuditWindow).watermarkNode = root.lastElementChild as HTMLElement;
    });
    await frame(side);
    await side.locator("#watermark-mutation").evaluate((root) => {
      const node = root.lastElementChild as HTMLElement;
      node.className = "tampered";
      node.style.visibility = "hidden";
    });
    await expect
      .poll(() =>
        side
          .locator("#watermark-mutation")
          .evaluate((root) => (root.lastElementChild as HTMLElement).getAttribute("class")),
      )
      .toBe(null);
    await frame(side);
    await side
      .locator("#watermark-mutation")
      .evaluate((root) => (root.lastElementChild as HTMLElement).remove());
    await expect
      .poll(() =>
        side
          .locator("#watermark-mutation")
          .evaluate(
            (root) => root.lastElementChild === (window as unknown as AuditWindow).watermarkNode,
          ),
      )
      .toBe(true);
    await expect(side.locator("#watermark-mutation-input")).toHaveValue("local draft");
    await expect(side.locator("#watermark-mutation-checkbox")).toBeChecked();
    await frame(side);
    await side.locator("#watermark-mutation").evaluate((root) => {
      (root as HTMLElement).style.position = "fixed";
      (root as HTMLElement).style.overflow = "visible";
    });
    await expect(side.locator("#watermark-mutation")).toHaveCSS("position", "relative");
    await expect(side.locator("#watermark-mutation")).toHaveCSS("overflow", "hidden");
  }
  await expect.poll(() => sent.statuses.length).toBe(1);
  expect(sent.removes).toEqual([{}]);
  expect(sent.statuses).toEqual([200]);
  expect(
    await oracle.evaluate(() => (window as unknown as AuditWindow).watermarkOracle.removes),
  ).toBe(1);
  await compare(page, oracle, ids.mutation);
  await frame(page);
  await page.locator("#watermark-mutation").evaluate((root) => {
    const node = root.lastElementChild as HTMLElement;
    node.removeAttribute("data-antgo-watermark-owner");
    node.removeAttribute("data-antgo-watermark-slot");
  });
  await expect(
    page.locator('#watermark-mutation > [data-antgo-watermark-owner="watermark-mutation"]'),
  ).toHaveCount(1);
  expect(sent.removes).toEqual([{}]);
  await healthy(page, sent.errors);
});

test("Watermark image priority and native load-error text fallback match", async ({ page }) => {
  const sent = await open(page, "images"),
    oracle = await native(page, "images");
  await compare(page, oracle, ids.images);
  expect(sent.removes).toEqual([]);
  await healthy(page, sent.errors);
});

test("Watermark theme and Region refresh preserve children, then destroy cleanly", async ({
  page,
}) => {
  const sent = await open(page, "lifecycle"),
    oracle = await native(page, "lifecycle");
  await compare(page, oracle, ids.lifecycle);
  for (const side of [page, oracle]) {
    await side.locator("#watermark-lifecycle-input").fill("kept draft");
    await side.locator("#watermark-lifecycle-checkbox").check();
  }
  await page.locator("#watermark-theme").click();
  await oracle.evaluate(() => (window as unknown as AuditWindow).watermarkOracle.theme());
  await expect(page.locator("#watermark-lifecycle > [data-antgo-watermark-owner]")).toHaveCSS(
    "z-index",
    "1499",
  );
  await compare(page, oracle, ids.lifecycle);
  for (const version of ["refresh", "hidden", "show"]) {
    const response = page.waitForResponse(`**/actions/watermark/${version}`);
    await page.locator(`#watermark-${version}`).click();
    expect((await response).status()).toBe(200);
    await oracle.evaluate(
      (version) => (window as unknown as AuditWindow).watermarkOracle.version(version),
      version,
    );
    await expect(page.locator("#watermark-audit-region")).toHaveAttribute(
      "data-antgo-revision",
      String(version === "refresh" ? 2 : version === "hidden" ? 3 : 4),
    );
    if (version === "hidden") {
      await expect(page.locator("#watermark-lifecycle")).toHaveCount(0);
      continue;
    }
    await compare(page, oracle, ids.lifecycle);
    for (const side of [page, oracle]) {
      await expect(side.locator("#watermark-lifecycle-input")).toHaveValue(
        version === "refresh" ? "kept draft" : "draft",
      );
      if (version === "refresh")
        await expect(side.locator("#watermark-lifecycle-checkbox")).toBeChecked();
      else await expect(side.locator("#watermark-lifecycle-checkbox")).not.toBeChecked();
    }
  }
  expect(sent.removes).toEqual([]);
  expect(
    await oracle.evaluate(() => (window as unknown as AuditWindow).watermarkOracle.removes),
  ).toBe(0);
  await healthy(page, sent.errors);
});

test.describe("Watermark nested overlays", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("a modal and nested drawer share the watermark while open and detach on each close", async ({
    page,
  }) => {
    const sent = await open(page, "panels");
    const overlays = page.locator('[data-antgo-watermark-owner="wm-document"]');
    const seen = async (count: number) => {
      await expect(overlays).toHaveCount(count);
      await expect
        .poll(() =>
          overlays.evaluateAll((nodes) => {
            const images = nodes.map((n) => getComputedStyle(n).backgroundImage);
            return images.every((v) => v.startsWith('url("data:image/png;') && v === images[0]);
          }),
        )
        .toBe(true);
    };
    await seen(1);
    await page.locator("#wm-open").tap();
    await expect(page.locator("#wm-modal-panel")).toBeVisible();
    await seen(2);
    await page.locator("#wm-draft").fill("outer draft");
    for (const text of ["inner one", "inner two"]) {
      await page.locator("#wm-more").tap();
      const drawer = page.locator("#wm-drawer-panel");
      await expect(drawer).toBeVisible();
      await seen(3);
      await expect(page.locator("#wm-inner-draft")).toHaveValue("");
      await page.locator("#wm-inner-draft").fill(text);
      const mark = drawer.locator('[data-antgo-watermark-owner="wm-document"]');
      await frame(page);
      await mark.evaluate((node) => node.remove());
      await seen(3);
      await expect(page.locator("#wm-inner-draft")).toHaveValue(text);
      await drawer.locator(".ant-drawer-close").tap();
      await expect(drawer).toHaveCount(0);
      await seen(2);
      await expect(page.locator("#wm-draft")).toHaveValue("outer draft");
    }
    await page.locator('[data-antgo-modal-close="wm-modal"]').tap();
    await expect(page.locator("#wm-modal-panel")).toHaveCount(0);
    await seen(1);
    await expect.poll(() => sent.statuses).toEqual([200, 200]);
    expect(sent.removes).toEqual([{}, {}]);
    await healthy(page, sent.errors);
  });
});

test("Watermark rolls back the overlay, observer and draft on a failed Region remount", async ({
  page,
}) => {
  const log = await open(page, "lifecycle");
  await ready(page, ids.lifecycle);
  const owner = page.locator("#watermark-lifecycle"),
    input = owner.locator("#watermark-lifecycle-input");
  const previous = await owner.elementHandle();
  await input.fill("retained");
  const image = () =>
    owner
      .locator("[data-antgo-watermark-owner]")
      .evaluate((e) => getComputedStyle(e).backgroundImage);
  const original = await image();
  await page.evaluate(() => {
    const register = EventTarget.prototype.addEventListener;
    const old = document.getElementById("watermark-lifecycle-input");
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      register.call(this, type, listener, options);
      if (
        this instanceof HTMLInputElement &&
        this !== old &&
        this.id === "watermark-lifecycle-input" &&
        type === "input"
      ) {
        EventTarget.prototype.addEventListener = register;
        throw Error("watermark child remount fault");
      }
    };
  });
  await page.locator("#watermark-refresh").click();
  const audit = () => page.evaluate(() => (window as unknown as AuditWindow).watermarkErrors);
  await expect
    .poll(async () => (await audit()).runtime)
    .toContainEqual(expect.stringContaining("watermark child remount fault"));
  await expect(page.locator("#watermark-audit-region")).toHaveAttribute("data-antgo-revision", "1");
  expect(
    await previous?.evaluate(
      (n) => n.isConnected && n === document.getElementById("watermark-lifecycle"),
    ),
  ).toBe(true);
  await expect(input).toHaveValue("retained");
  await expect.poll(image).toBe(original);
  await frame(page);
  await owner.locator("[data-antgo-watermark-owner]").evaluate((n) => n.remove());
  await expect.poll(() => log.statuses).toEqual([200]);
  await expect.poll(image).toBe(original);
  await page.locator("#watermark-refresh").click();
  await expect(page.locator("#watermark-audit-region")).toHaveAttribute("data-antgo-revision", "2");
  await ready(page, ids.lifecycle);
  await expect(input).toHaveValue("retained");
  expect(await image()).not.toBe(original);
  expect(await audit()).toEqual({
    runtime: [expect.stringContaining("watermark child remount fault")],
    csp: [],
  });
  expect(log.errors.filter((s) => !s.includes("watermark child remount fault"))).toEqual([]);
});

test("Showcase Watermark updates the preview without replacing the controls", async ({ page }) => {
  const healthy = await openComponent(page, "/components/watermark?example=watermark-demo-custom");
  const stage = page.locator(".demo-stage");
  const layer = stage.locator("#watermark-custom > [data-antgo-watermark-owner]");
  const tile = () => layer.evaluate((node) => getComputedStyle(node).backgroundImage);
  const width = () => layer.evaluate((node) => parseFloat(getComputedStyle(node).backgroundSize));
  const original = await tile();
  const content = stage.getByRole("textbox", { name: "Content" });
  await content.fill("AntGo");
  await expect.poll(tile).not.toBe(original);
  await expect(content).toBeFocused();
  const updated = await tile();
  await stage.getByRole("slider", { name: "zIndex" }).press("ArrowRight");
  await expect(layer).toHaveCSS("z-index", "12");
  expect(await tile()).toBe(updated);
  const before = await width();
  await stage.getByPlaceholder("gapX").fill("88");
  await stage.getByPlaceholder("gapX").press("Enter");
  await expect.poll(width).toBe(before - 24);
  await stage.getByPlaceholder("offsetTop").fill("15");
  await stage.getByPlaceholder("offsetTop").press("Enter");
  await expect(layer).toHaveCSS("background-position", "0px -35px");
  await stage.getByPlaceholder("offsetTop").fill("");
  await stage.getByPlaceholder("offsetTop").press("Enter");
  await expect(layer).toHaveCSS("background-position", "0px 0px");
  await stage.getByRole("slider", { name: "FontSize" }).press("ArrowRight");
  await expect.poll(width).toBeGreaterThan(before - 24);
  const beforeColor = await tile();
  await stage.locator(".ant-color-picker-trigger").click();
  await page
    .locator(".ant-color-picker-select")
    .first()
    .click({ position: { x: 170, y: 70 } });
  await expect.poll(tile).not.toBe(beforeColor);
  await expect(content).toHaveValue("AntGo");
  await healthy();
});

test("Watermark follows a live drag without POSTs and retains the last angle in a frame", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/watermark?example=watermark-demo-custom");
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const slider = page.getByRole("slider", { name: "Rotate" });
  const preview = page.locator("#watermark-custom");
  const layer = preview.locator(":scope > [data-antgo-watermark-owner]");
  await expect(layer).toBeVisible();
  const trace = await layer.evaluateHandle((node) => {
    const record = {
      node,
      image: node.parentElement?.querySelector("img"),
      tiles: new Set<string>(),
      done: false,
    };
    function sample() {
      if (record.done || !node.isConnected) return;
      record.tiles.add(getComputedStyle(node).backgroundImage);
      requestAnimationFrame(sample);
    }
    sample();
    return record;
  });
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw Error("missing Rotate slider");
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 77, y, { steps: 10 });
  await page.mouse.move(x - 60, y, { steps: 12 });
  const tiles = await trace.evaluate((record) => {
    record.done = true;
    return record.tiles.size;
  });
  await page.mouse.up();
  expect(tiles).toBeGreaterThan(4);
  expect(await trace.evaluate(({ node, image }) => node.isConnected && image?.isConnected)).toBe(
    true,
  );
  const tile = () => layer.evaluate((n) => getComputedStyle(n).backgroundImage);
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuenow", "-180");
  await frame(page);
  const start = await tile();
  // The final Home in the same task must win even if the first key took the frame lock.
  await slider.evaluate((node) => {
    for (const [key, keyCode] of [
      ["ArrowRight", 39],
      ["Home", 36],
    ] as const) {
      for (const type of ["keydown", "keyup"])
        node.dispatchEvent(
          new KeyboardEvent(type, { key, keyCode, bubbles: true, cancelable: true }),
        );
    }
  });
  await expect(slider).toHaveAttribute("aria-valuenow", "-180");
  await frame(page);
  await expect.poll(tile).toBe(start);
  expect(posts).toEqual([]);
  await healthy();
});
