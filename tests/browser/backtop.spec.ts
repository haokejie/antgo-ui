import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "window" | "container" | "content";
type Environment = { css: Record<string, string>; x: number; y: number; lang: string };
type Entry = {
  type: string;
  targetID: string;
  currentTargetID: string;
  button: unknown;
  altKey: unknown;
  ctrlKey: unknown;
  metaKey: unknown;
  shiftKey: unknown;
};
type AuditWindow = Window & {
  backTopAudit: { errors: string[]; csp: string[] };
  backTopOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    target(): void;
    remove(): void;
  };
};
const ids: Record<Profile, string[]> = {
  window: ["backtop-window"],
  container: ["backtop-container"],
  content: ["backtop-text", "backtop-zero", "backtop-opaque", "backtop-prefixed"],
};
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
      contents: `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{BackTop,ConfigProvider,Input}from'antd';
const h=React.createElement,events=[];let setChanged,setAlive;
const onClick=e=>events.push({type:e.type,targetID:e.target.id||'',currentTargetID:e.currentTarget.id||'',button:e.button,altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey});
const scroll=id=>h('div',{key:id,id,style:{width:'260px',height:'160px',overflow:'auto'}},h('div',{style:{height:'1000px'}},'Scrollable content'));
function Opaque(){return h('em',{id:'backtop-opaque-node',className:''},'Go text');}
function View({profile}){const[changed,change]=React.useState(false),[alive,remove]=React.useState(true);setChanged=change;setAlive=remove;const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'backtop-audit'}}};let body;
if(profile==='window')body=[h(BackTop,{key:'backtop',id:'backtop-window',duration:80,onClick,'data-proof':'window',style:{insetInlineEnd:'24px',insetBlockEnd:'24px'}}),h('div',{key:'extent',style:{height:'2200px'}},'Window scroll extent')];
else if(profile==='container'){const target=changed?'backtop-scroll-b':'backtop-scroll-a',child=h('div',{id:'backtop-real-child',className:'backtop-custom-child','data-proof':'single-child',style:{display:'flex',alignItems:'center',gap:'8px',width:'160px',height:'40px',backgroundColor:'rgb(240, 240, 240)'}},h(Input,{id:'backtop-child-input',defaultValue:'child draft',style:{width:'100px'}}),h('span',{id:'backtop-up-label',className:''},'Up'));body=[scroll('backtop-scroll-a'),scroll('backtop-scroll-b'),h('div',{key:'region',id:'backtop-audit-region'},alive?h(BackTop,{id:'backtop-container',key:'container',target:()=>document.getElementById(target),visibilityHeight:changed?80:120,duration:80,onClick,'data-version':changed?'target':'initial',style:{position:'relative',inset:'auto',width:'160px'}},child):'removed')];}
else{provider.direction='rtl';body=[['backtop-text','Text child'],['backtop-zero',0],['backtop-opaque',h(Opaque)],['backtop-prefixed','Prefixed','audit-backtop','audit-backtop-css-var']].map(([id,child,prefixCls,className])=>h(BackTop,{key:id,id,prefixCls,className,visibilityHeight:0,duration:0,'data-proof':id,style:{position:'relative',inset:'auto',width:'160px',marginBottom:'12px'}},child));}
return h(ConfigProvider,provider,...body);}
window.backTopOracle={events,mount(profile,env){document.documentElement.lang=env.lang;const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);host.style.position='absolute';host.style.left=env.x+'px';host.style.top=env.y+'px';flushSync(()=>createRoot(host).render(h(View,{profile})));},target(){flushSync(()=>setChanged(true));},remove(){flushSync(()=>setAlive(false));}};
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
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    entries: Entry[] = [],
    rawEvents: unknown[] = [],
    statuses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (
      request.method() !== "POST" ||
      new URL(request.url()).pathname !== `/events/backtop/${profile}/click`
    )
      return;
    const raw = request.postDataJSON().data;
    rawEvents.push(raw);
    const property = (name: string) => {
      const value = raw.properties[name];
      if (value?.kind === "boolean") return value.scalar;
      if (value?.kind === "number") return Number(value.number);
      throw Error(`missing BackTop click property ${name}`);
    };
    entries.push({
      type: raw.type,
      targetID: raw.targetID,
      currentTargetID: raw.currentTargetID,
      button: property("button"),
      altKey: property("altKey"),
      ctrlKey: property("ctrlKey"),
      metaKey: property("metaKey"),
      shiftKey: property("shiftKey"),
    });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/events/backtop/${profile}/click`
    )
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).backTopAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/back-top?audit=backtop&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, entries, rawEvents, statuses };
}
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#backtop-audit-host").evaluate((host) => {
    const style = getComputedStyle(host),
      rect = host.getBoundingClientRect();
    const names = new Set([
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "color",
      "direction",
      "letter-spacing",
      "display",
      "width",
      "max-width",
      "text-align",
    ]);
    for (const name of style) if (name.startsWith("--")) names.add(name);
    return {
      css: Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
      x: rect.x,
      y: rect.y,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).backTopOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function stable(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.getAnimations().filter((animation) => {
            const timing = animation.effect?.getComputedTiming();
            return (
              timing &&
              Number.isFinite(timing.endTime) &&
              (animation.pending || animation.playState === "running")
            );
          }).length,
      ),
    )
    .toBe(0);
}
type NodeView = {
  classes?: string[];
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: NodeView[];
  [name: string]: unknown;
};
async function inspect(page: Page, profile: Profile): Promise<NodeView[]> {
  return page.evaluate((rootIDs) => {
    const css = (node: Element, pseudo?: string) => {
      const styles = getComputedStyle(node, pseudo);
      return Object.fromEntries([...styles].map((name) => [name, styles.getPropertyValue(name)]));
    };
    const svg = (node: Node): unknown => {
      if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
      return {
        tag: node.tagName,
        namespace: node.namespaceURI,
        attributes: [...node.attributes]
          .map((attr) => ({
            name: attr.name,
            namespace: attr.namespaceURI,
            localName: attr.localName,
            value: attr.value,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        children: [...node.childNodes].map(svg),
      };
    };
    const view = (node: Node): NodeView => {
      if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
      const rect = node.getBoundingClientRect();
      const children: NodeView[] = [];
      for (const child of node.childNodes) {
        if (
          child instanceof HTMLTemplateElement &&
          [...child.attributes].some((attr) => attr.name.startsWith("data-antgo-"))
        )
          continue;
        const next = view(child),
          previous = children.at(-1);
        if (child.nodeType === Node.TEXT_NODE && previous?.kind === Node.TEXT_NODE)
          previous.text = String(previous.text) + String(next.text);
        else children.push(next);
      }
      return {
        tag: node.tagName,
        namespace: node.namespaceURI,
        classes: [...node.classList].sort(),
        attributes: [...node.attributes]
          .filter(
            (attr) =>
              attr.name !== "class" &&
              attr.name !== "style" &&
              !attr.name.startsWith("data-antgo-"),
          )
          .map((attr) => ({
            name: attr.name,
            namespace: attr.namespaceURI,
            localName: attr.localName,
            value: attr.value,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        value: node instanceof HTMLInputElement ? node.value : null,
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
        svg: node instanceof SVGElement && node.tagName === "svg" ? svg(node) : null,
        children,
      };
    };
    return rootIDs.map((id) => {
      const node = document.getElementById(id);
      if (!node) throw Error(`missing BackTop ${id}`);
      return view(node);
    });
  }, ids[profile]);
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await stable(page);
  await stable(oracle);
  const actual = await inspect(page, profile),
    expected = await inspect(oracle, profile);
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    await test.info().attach(`backtop-${label}`, {
      body: JSON.stringify({ actual, expected }, null, 2),
      contentType: "application/json",
    });
  expect(actual, label).toEqual(expected);
}
async function healthy(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).backTopOracle.events,
  );
  await expect.poll(() => audit.entries).toEqual(expected);
  await expect.poll(() => audit.statuses.length).toBe(audit.entries.length);
  expect(audit.statuses.every((status) => status === 200)).toBe(true);
  expect(audit.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).backTopAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("head style")].every(
          (style) => style.nonce === config.nonce && style.sheet !== null && style.isConnected,
        )
      );
    }),
  ).toBe(true);
  await test.info().attach("backtop-clicks", {
    body: JSON.stringify({ actual: audit.rawEvents, expected }, null, 2),
    contentType: "application/json",
  });
}
async function scrollTarget(page: Page, id: string, top: number) {
  if (id === "window") await page.evaluate((top) => window.scrollTo(0, top), top);
  else
    await page.locator(`#${id}`).evaluate((node, top) => {
      node.scrollTop = top;
    }, top);
}
async function scrollValue(page: Page, id: string) {
  return id === "window"
    ? page.evaluate(() => window.scrollY)
    : page.locator(`#${id}`).evaluate((node) => node.scrollTop);
}

test("BackTop default window threshold, full icon and real click match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "window"),
    oracle = await native(page, "window");
  for (const side of [page, oracle]) await expect(side.locator("#backtop-window")).toBeHidden();
  for (const side of [page, oracle]) {
    await scrollTarget(side, "window", 399);
    await stable(side);
    await expect(side.locator("#backtop-window")).toBeHidden();
  }
  for (const side of [page, oracle]) await scrollTarget(side, "window", 400);
  for (const side of [page, oracle]) await expect(side.locator("#backtop-window")).toBeVisible();
  await compare(page, oracle, "window", "default visible icon");
  for (const side of [page, oracle]) {
    await side.locator("#backtop-window").click();
    await expect.poll(() => scrollValue(side, "window")).toBe(0);
    await expect(side.locator("#backtop-window")).toBeHidden();
  }
  await compare(page, oracle, "window", "after actual scrolling");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("BackTop target Region keeps the visible Go child and releases old scroll ownership", async ({
  page,
}) => {
  const audit = await open(page, "container"),
    oracle = await native(page, "container");
  for (const side of [page, oracle]) {
    await expect(side.locator("#backtop-container")).toBeHidden();
    await scrollTarget(side, "backtop-scroll-a", 160);
    await expect(side.locator("#backtop-container")).toBeVisible();
  }
  await compare(page, oracle, "container", "custom forwarded child");
  for (const side of [page, oracle]) {
    await side.locator("#backtop-child-input").fill("retained draft");
    await scrollTarget(side, "backtop-scroll-b", 200);
  }
  const revision = await page.locator("#backtop-audit-region").getAttribute("data-antgo-revision");
  // A server-driven update preserves the real child focus while changing Target and threshold.
  await page.locator("#backtop-target").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#backtop-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).backTopOracle.target());
  for (const side of [page, oracle]) {
    await expect(side.locator("#backtop-child-input")).toHaveValue("retained draft");
    await expect(side.locator("#backtop-child-input")).toBeFocused();
    await scrollTarget(side, "backtop-scroll-a", 0);
    await expect(side.locator("#backtop-container")).toBeVisible();
  }
  await compare(page, oracle, "container", "new target with retained draft");
  // Region restores the draft by stable field identity and retains one live child.
  await expect(page.locator("#backtop-real-child")).toHaveCount(1);
  await expect(page.locator("#backtop-child-input")).toHaveCount(1);
  for (const side of [page, oracle]) {
    await side.locator("#backtop-up-label").click();
    await expect.poll(() => scrollValue(side, "backtop-scroll-b")).toBe(0);
    // Native custom content has no fade stylesheet or transition end to finish leave.
    await expect(side.locator("#backtop-container")).toBeVisible();
    await expect(side.locator("#backtop-real-child")).toHaveClass(/\bant-fade-leave-active\b/);
  }
  await compare(page, oracle, "container", "custom child remains in native leave phase");
  const beforeRemove = await page
    .locator("#backtop-audit-region")
    .getAttribute("data-antgo-revision");
  await page.locator("#backtop-remove").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#backtop-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    beforeRemove ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).backTopOracle.remove());
  for (const side of [page, oracle]) {
    await expect(side.locator("#backtop-container")).toHaveCount(0);
    await scrollTarget(side, "backtop-scroll-a", 400);
    await scrollTarget(side, "backtop-scroll-b", 400);
    await stable(side);
  }
  await expect(page.locator('[data-antgo-backtop-source-owner="backtop-container"]')).toHaveCount(
    0,
  );
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("BackTop text, zero fallback and opaque Go content follow native RTL structure", async ({
  page,
}) => {
  const audit = await open(page, "content"),
    oracle = await native(page, "content");
  for (const side of [page, oracle]) {
    await expect(side.locator("#backtop-text")).toHaveText("Text child");
    await expect(side.locator("#backtop-zero .ant-back-top-content svg")).toHaveCount(1);
    await expect(side.locator("#backtop-opaque-node")).toHaveCount(1);
    await expect(side.locator("#backtop-opaque-node")).toHaveText("Go text");
    await expect(side.locator("#backtop-prefixed")).toHaveClass(/audit-backtop-css-var/);
    expect(
      await side
        .locator("#backtop-prefixed")
        .evaluate((node) =>
          getComputedStyle(node).getPropertyValue("--ant-back-top-z-index-popup"),
        ),
    ).toBe("10");
    expect(
      await side
        .locator("#backtop-text")
        .evaluate((node) =>
          getComputedStyle(node).getPropertyValue("--ant-back-top-z-index-popup"),
        ),
    ).toBe("");
  }
  await compare(page, oracle, "content", "RTL text and content roles");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("BackTop isolates custom media thresholds and restores them after theme changes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.setViewportSize({ width: 800, height: 850 });
  const response = await page.goto(
    "/components/back-top?audit=backtop&profile=breakpoints&csp=strict",
  );
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const position = async (outer: string, inner: string) => {
    await expect(page.locator("#backtop-standard-position")).toHaveCSS("inset-inline-end", outer);
    await expect(page.locator("#backtop-local-position")).toHaveCSS("inset-inline-end", inner);
  };
  await position("100px", "60px");
  await page.setViewportSize({ width: 535, height: 850 });
  await position("60px", "20px");
  await page.locator("#backtop-screens-reset").click();
  await position("60px", "60px");
  await page.locator("#backtop-screens-custom").click();
  await position("60px", "20px");
  await page.setViewportSize({ width: 536, height: 850 });
  await position("60px", "60px");
  await page.setViewportSize({ width: 851, height: 850 });
  await position("100px", "100px");
  expect(errors).toEqual([]);
});

test("both BackTop variants follow a replaced iframe document without scrolling their host", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.goto("/components/back-top?audit=backtop&profile=frame&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const content = page.frameLocator("#backtop-frame").locator("pre");
  const legacy = page.locator("#frame-legacy");
  const modern = page.locator("#frame-modern");
  await expect(content).toBeVisible();
  const outer = await page.evaluate(() => window.scrollY);
  for (const button of [legacy, modern]) {
    if (button === modern) {
      await page.locator("#backtop-frame").evaluate((element) => {
        if (!(element instanceof HTMLIFrameElement)) throw Error("missing frame");
        element.srcdoc = `<!doctype html><title>Next</title><pre>${"Next\n".repeat(150)}</pre>`;
      });
      await expect(content).toContainText("Next");
    }
    await content.evaluate((node) => node.ownerDocument.defaultView?.scrollTo(0, 240));
    await expect(legacy).toBeVisible();
    await expect(modern).toBeVisible();
    await button.click();
    await expect
      .poll(() => content.evaluate((node) => node.ownerDocument.documentElement.scrollTop))
      .toBe(0);
    await expect(legacy).toBeHidden();
    await expect(modern).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(outer);
  }
  expect(errors).toEqual([]);
});
