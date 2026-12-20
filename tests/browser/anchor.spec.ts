import { createRequire } from "node:module";
import path from "node:path";
import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "scroll" | "horizontal" | "legacy";
type Entry = { kind: string; data: unknown };
type AuditWindow = Window & {
  anchorErrors: { runtime: string[]; csp: string[] };
  anchorOracle: {
    events: Entry[];
    mount(profile: Profile, css: Record<string, string>): void;
    update(): void;
    stop(): void;
  };
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Anchor,ConfigProvider,Input}from'antd';
const h=React.createElement,events=[];let root,update;
const titleValue=value=>React.isValidElement(value)?'__go__':Array.isArray(value)?value.map(titleValue):value;
const targets=()=>['one','two','three'].map(name=>h('section',{key:name,id:'anchor-target-'+name,style:{height:'260px',paddingTop:'10px',borderBottom:'1px solid #ddd'}},name));
function View({profile}){const[changed,setChanged]=React.useState(false);update=setChanged;
 const provider={getTargetContainer:()=>document.getElementById('anchor-scroll'),anchor:{className:'anchor-provider',style:{paddingLeft:'3px'},classNames:{indicator:'anchor-provider-indicator'},styles:{item:{paddingLeft:'18px'}}},theme:{hashed:false,cssVar:{prefix:'ant',key:'anchor-audit'},components:{Anchor:{linkPaddingBlock:6,linkPaddingInlineStart:15}}}};
 const p={affix:false,showInkInFixed:true,targetOffset:20,bounds:5,offsetTop:12,onChange:value=>events.push({kind:'change',data:value}),onClick:(event,link)=>{if(profile==='horizontal')event.preventDefault();events.push({kind:'click',data:{href:link.href,title:titleValue(link.title),type:event.type,prevented:event.defaultPrevented}});},items:[{key:'one',href:'#anchor-target-one',title:'One',targetOffset:0},{key:'two',href:'#anchor-target-two',title:['Two ',2],replace:true,targetOffset:60,children:[{key:'three',href:'#anchor-target-three',title:h(Input,{id:'anchor-title-input',defaultValue:'real Go title'})}]}],style:{width:'220px'},classNames:{itemTitle:'anchor-local-title'},styles:{root:{paddingLeft:'9px'}}};
 let nav;if(profile==='horizontal'){p.direction='horizontal';p.getCurrentAnchor=value=>value==='#anchor-target-one'?'#anchor-target-two':value;nav=h(Anchor,p);}else if(profile==='legacy'){delete p.items;p.affix=true;p.offsetTop=0;nav=h(Anchor,p,h(Anchor.Link,{key:'first',href:'#anchor-target-one',title:'First'}),h('div',{id:'anchor-links-region'},h(Anchor.Link,{key:'second',href:changed?'#anchor-target-three':'#anchor-target-two',title:changed?'Changed':'Second',targetOffset:30})));}else nav=h(Anchor,p);
 const scrollStyle={height:'220px',width:'380px',overflow:'auto',position:'relative',border:'1px solid #ddd'};
 const body=profile==='legacy'?h('div',{id:'anchor-scroll',style:scrollStyle},h('div',{style:{height:'40px'}}),nav,...targets()):h('div',{style:{display:'flex',gap:'24px',alignItems:'flex-start'}},nav,h('div',{id:'anchor-scroll',style:scrollStyle},...targets()));
 return h(ConfigProvider,provider,body);}
window.anchorOracle={events,mount(profile,css){Object.assign(document.getElementById('holder').style,css);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},update(){flushSync(()=>update(true));},stop(){flushSync(()=>root.unmount());}};
`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}

function decoded(value: ComputedValue): unknown {
  switch (value.kind) {
    case "undefined":
      return "__go__";
    case "null":
      return null;
    case "string":
    case "boolean":
      return value.scalar;
    case "number":
      return Number(value.number);
    case "array": {
      const array = value.array;
      if (!array) throw Error("missing array title");
      return Array.from({ length: array.length }, (_, index) => {
        const item = array.items[String(index)];
        if (!item) throw Error("missing title item");
        return decoded(item);
      });
    }
    default:
      throw Error("unexpected title value");
  }
}
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    entries: Entry[] = [],
    pending = new Set<string>(),
    statuses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname.startsWith(`/events/anchor/${profile}/`)
    ) {
      const body = request.postDataJSON(),
        kind = new URL(request.url()).pathname.split("/").at(-1) as string;
      entries.push({
        kind,
        data:
          kind === "click"
            ? {
                href: body.data.href,
                title: decoded(body.data.title),
                type: body.data.event.type,
                prevented: decoded(body.data.event.properties.defaultPrevented),
              }
            : body.data,
      });
      pending.add(body.request);
    }
  });
  page.on("requestfinished", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname.startsWith(`/events/anchor/${profile}/`)
    )
      pending.delete(request.postDataJSON().request);
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(`/events/anchor/${profile}/`)
    )
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const errors = { runtime: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).anchorErrors = errors;
    document.addEventListener("antgo:error", (event) =>
      errors.runtime.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      errors.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(`/components/anchor?audit=anchor&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const oracle = await page.context().newPage();
  await oracle.setContent('<!doctype html><html><body><div id="holder"></div></body></html>');
  await oracle.addScriptTag({ content: await nativeBundle() });
  const css = await page.locator(`#anchor-${profile}-demo .demo-stage`).evaluate((node) => {
    const style = getComputedStyle(node);
    return Object.fromEntries(
      ["font-family", "font-size", "font-weight", "line-height", "color", "direction"].map(
        (name) => [name, style.getPropertyValue(name)],
      ),
    );
  });
  await oracle.evaluate(
    ({ profile, css }) => (window as unknown as AuditWindow).anchorOracle.mount(profile, css),
    { profile, css },
  );
  await page.clock.install({ time: new Date("2026-11-06T10:00:00.000Z") });
  await page.clock.pauseAt(new Date("2026-11-06T10:00:01.000Z"));
  return { oracle, errors, entries, pending, statuses };
}
async function settle(page: Page, oracle: Page, milliseconds = 500) {
  await page.clock.runFor(milliseconds);
  for (const side of [page, oracle])
    await side.evaluate(() => {
      for (const animation of document.getAnimations())
        if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
    });
}
async function state(page: Page) {
  return page.locator(".ant-anchor-wrapper").evaluate((root) => {
    const ink = root.querySelector<HTMLElement>(".ant-anchor-ink");
    if (!ink) throw Error("missing ink");
    const style = getComputedStyle(ink),
      wrapper = getComputedStyle(root);
    return {
      classes: [...root.classList]
        .filter((name) => !name.startsWith("css-") && name !== "anchor-audit")
        .sort(),
      active: [...root.querySelectorAll<HTMLAnchorElement>(".ant-anchor-link-title-active")].map(
        (node) => node.getAttribute("href"),
      ),
      links: [...root.querySelectorAll<HTMLAnchorElement>(".ant-anchor-link-title")].map(
        (node) => ({
          href: node.getAttribute("href"),
          title: node.getAttribute("title"),
          classes: [...node.classList].sort(),
        }),
      ),
      ink: Object.fromEntries(
        ["top", "left", "width", "height", "display", "background-color"].map((name) => [
          name,
          style.getPropertyValue(name),
        ]),
      ),
      wrapper: Object.fromEntries(
        ["max-height", "padding-left", "padding-top"].map((name) => [
          name,
          wrapper.getPropertyValue(name),
        ]),
      ),
    };
  });
}
async function compare(page: Page, sent: Awaited<ReturnType<typeof open>>) {
  await expect.poll(() => sent.pending.size).toBe(0);
  expect(sent.entries).toEqual(
    await sent.oracle.evaluate(() => (window as unknown as AuditWindow).anchorOracle.events),
  );
  expect(sent.statuses).toEqual(sent.entries.map(() => 200));
  expect(sent.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).anchorErrors)).toEqual({
    runtime: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}
const link = (side: Page, href: string) =>
  side.locator(`.ant-anchor-link-title[href="${href}"]`).first();

test("Anchor @smoke matches native per-link offsets, scroll cadence, ink, history and real Go titles", async ({
  page,
}) => {
  const sent = await open(page, "scroll"),
    oracle = sent.oracle;
  await settle(page, oracle, 40);
  expect(await state(page)).toEqual(await state(oracle));
  const before = await Promise.all(
    [page, oracle].map((side) => side.evaluate(() => history.length)),
  );
  for (const side of [page, oracle]) await link(side, "#anchor-target-two").click();
  await settle(page, oracle, 160);
  expect(await page.locator("#anchor-scroll").evaluate((node) => node.scrollTop)).toBe(
    await oracle.locator("#anchor-scroll").evaluate((node) => node.scrollTop),
  );
  for (const side of [page, oracle]) await link(side, "#anchor-target-two").click();
  await settle(page, oracle, 310);
  expect(await page.locator("#anchor-scroll").evaluate((node) => node.scrollTop)).toBe(
    await oracle.locator("#anchor-scroll").evaluate((node) => node.scrollTop),
  );
  expect(await state(page)).toEqual(await state(oracle));
  for (const side of [page, oracle]) {
    await side.locator("#anchor-title-input").fill("kept title");
    await link(side, "#anchor-target-three").click();
  }
  await settle(page, oracle);
  expect(await state(page)).toEqual(await state(oracle));
  await expect(page.locator("#anchor-title-input")).toHaveValue("kept title");
  const after = await Promise.all(
    [page, oracle].map((side) => side.evaluate(() => history.length)),
  );
  expect(after.map((length, index) => length - (before[index] as number))).toEqual([1, 1]);
  expect(new URL(page.url()).hash).toBe(new URL(oracle.url()).hash);
  await compare(page, sent);
});

test("Anchor horizontal maps active href while onChange keeps raw href and prevention preserves history", async ({
  page,
}) => {
  const sent = await open(page, "horizontal"),
    oracle = sent.oracle;
  await settle(page, oracle, 40);
  for (const side of [page, oracle])
    await expect(side.locator(".ant-anchor-link-title")).toHaveCount(2);
  const before = await Promise.all(
    [page, oracle].map((side) =>
      side.evaluate(() => ({ length: history.length, hash: location.hash })),
    ),
  );
  for (const href of ["#anchor-target-one", "#anchor-target-two"]) {
    for (const side of [page, oracle]) await link(side, href).click();
    await settle(page, oracle);
    expect(await state(page)).toEqual(await state(oracle));
  }
  for (const [index, side] of [page, oracle].entries())
    expect(await side.evaluate(() => ({ length: history.length, hash: location.hash }))).toEqual(
      before[index],
    );
  expect((await state(page)).active).toEqual(["#anchor-target-two"]);
  await compare(page, sent);
});

test("Anchor reuses real Affix and legacy Link Region context, then releases scrolling", async ({
  page,
}) => {
  const sent = await open(page, "legacy"),
    oracle = sent.oracle;
  // Scroll dispatch follows the browser's rendering cycle. Let both
  // Affix listeners receive it before advancing the shared RAF clock.
  for (const side of [page, oracle])
    await side.locator("#anchor-scroll").evaluate(async (node) => {
      const scrolled = new Promise<void>((resolve) =>
        node.addEventListener("scroll", () => resolve(), { once: true }),
      );
      node.scrollTop = 180;
      await scrolled;
    });
  await settle(page, oracle);
  for (const side of [page, oracle]) await expect(side.locator(".ant-affix")).toHaveCount(1);
  expect(await state(page)).toEqual(await state(oracle));
  const response = page.waitForResponse("**/actions/anchor/links");
  await page.locator("#anchor-update-links").dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await expect(page.locator("#anchor-links-region")).toHaveAttribute("data-antgo-revision", "2");
  await oracle.evaluate(() => (window as unknown as AuditWindow).anchorOracle.update());
  for (const side of [page, oracle]) await link(side, "#anchor-target-three").click();
  await settle(page, oracle);
  expect(await state(page)).toEqual(await state(oracle));
  await compare(page, sent);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      root = document.getElementById("anchor-audit-affix");
    if (!script || !root) throw Error("missing Anchor owner");
    await (await import(script.src)).destroy(root);
  });
  await oracle.evaluate(() => (window as unknown as AuditWindow).anchorOracle.stop());
  const before = sent.entries.length;
  await page.locator("#anchor-scroll").evaluate((node) => {
    node.scrollTop = 0;
  });
  await settle(page, oracle);
  expect(sent.entries).toHaveLength(before);
  expect(sent.errors).toEqual([]);
});

test("Anchor cancels the old scroll owner and tracks a replacement during history navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  await page.goto("/components/anchor?audit=anchor&profile=replacement&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const scroll = page.locator("#anchor-scroll");
  // Start both scroll runs on the same clock. Switching mid-animation can
  // move the previous frame backwards after its rounded offset reaches 60.
  await page.clock.install({ time: new Date("2026-11-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-11-01T12:00:01Z"));
  const old = await scroll.elementHandle();
  const initial = await page.evaluate(() => history.length);
  await link(page, "#anchor-target-one").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#anchor-target-one$/);
  await link(page, "#anchor-target-two").click();
  await expect(page).toHaveURL(/#anchor-target-two$/);
  expect(await page.evaluate(() => history.length)).toBe(initial + 1);
  await page.clock.runFor(480);
  await expect
    .poll(() =>
      scroll.evaluate((n) => {
        const target = n.querySelector("#anchor-target-two");
        if (!target) throw Error("missing scroll target");
        return target.getBoundingClientRect().top - n.getBoundingClientRect().top;
      }),
    )
    .toBe(60);
  await link(page, "#anchor-target-one").press("Enter");
  await page.clock.runFor(128);
  expect(await scroll.evaluate((n) => n.scrollTop)).toBeGreaterThan(0);
  await page.locator("#anchor-replace-target").dispatchEvent("click");
  await expect(page.locator("#anchor-target-region")).toHaveAttribute("data-antgo-revision", "2");
  expect(await old?.evaluate((n) => n.isConnected)).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(/#anchor-target-two$/);
  await page.clock.runFor(32);
  // Browser history also restores the outer scroller. Capture it after traversal.
  const outer = page.locator("#anchor-outer");
  const before = await outer.evaluate((n) => n.scrollTop);
  await scroll.evaluate(async (node) => {
    const changed = new Promise((resolve) =>
      node.addEventListener("scroll", resolve, { once: true }),
    );
    node.scrollTop = 240;
    await changed;
  });
  expect((await state(page)).active).toEqual(["#anchor-target-two"]);
  await page.clock.runFor(500);
  expect(await scroll.evaluate((n) => n.scrollTop)).toBe(240);
  expect(await outer.evaluate((n) => n.scrollTop)).toBe(before);
  expect(errors).toEqual([]);
});
