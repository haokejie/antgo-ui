import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Profile = "buttons" | "groups" | "backtop";
const auditNamespace = "float-audit";
type Entry = { kind: string; data: unknown };
type FloatWindow = Window & {
  floatAudit: { errors: string[]; csp: string[] };
  floatOracle: {
    events: Entry[];
    mount(profile: Profile, css: Record<string, string>): void;
    back(version: "threshold" | "target"): void;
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
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{FloatButton,ConfigProvider,Checkbox}from'antd';
const h=React.createElement,events=[];let root,backControl;
const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:${JSON.stringify(auditNamespace)}}}};
const click=(kind)=>(event)=>events.push({kind,data:{altKey:event.altKey,ctrlKey:event.ctrlKey,metaKey:event.metaKey,shiftKey:event.shiftKey,button:event.button}});
const items=id=>[h(FloatButton,{key:'a',id:id+'-a',icon:'A'}),h(FloatButton,{key:'b',id:id+'-b',icon:'B'})];
function View({profile}){
 const[open,setOpen]=React.useState(false);
 const[backVersion,setBackVersion]=React.useState('initial');backControl=setBackVersion;
 if(profile==='buttons')return h(ConfigProvider,{...provider,button:{className:'provider-button',style:{letterSpacing:'1px'},classNames:{root:'forbidden-button-semantic'},styles:{root:{backgroundColor:'rgb(255, 0, 0)'}}}},h('div',{style:{display:'flex',gap:'24px',alignItems:'center'}},
 h(FloatButton,{id:'float-basic',className:'ant-float-btn-pure',tooltip:0,badge:{count:9},onClick:click('buttons/click')}),
 h(FloatButton,{id:'float-square',className:'ant-float-btn-pure',shape:'square',type:'primary',content:'Help'}),
 h(FloatButton,{id:'float-zero',className:'ant-float-btn-pure',shape:'square',content:0,icon:false}),
 h(FloatButton,{id:'float-disabled',className:'ant-float-btn-pure',shape:'square',content:'Link',href:'/getting-started',target:'_blank',disabled:true})));
 if(profile==='groups')return h(ConfigProvider,provider,h(React.Fragment,null,...['click','bind','hover'].map(name=>{
  const id='float-group-'+name,p={key:name,trigger:'click',ref:ref=>{if(ref)ref.nativeElement.id=id;},style:{position:'relative',inset:'auto',marginTop:'160px',marginLeft:'160px'},onOpenChange:value=>{events.push({kind:'groups/'+name+'/open',data:value});if(name==='bind')setOpen(value);},onClick:click('groups/'+name+'/click')};
  if(name==='bind')Object.assign(p,{id:id+'-trigger',shape:'square',type:'primary',placement:'right',content:'Menu',icon:false,open,onClick:event=>{click('groups/bind/click')(event);events.push({kind:'groups/bind/domClick',data:{type:event.type,currentTargetID:event.currentTarget.id}});}});
  if(name==='hover')Object.assign(p,{trigger:'hover',placement:'left',disabled:false});
  const node=h(FloatButton.Group,p,...items(id));return name==='hover'?h(ConfigProvider,{key:name,componentDisabled:true},node):node;
 }),h(Checkbox,{id:'float-group-external',checked:open,onChange:event=>setOpen(event.target.checked)},'External open'),h('button',{id:'float-outside',type:'button'},'Outside')));
 if(profile==='backtop'){
  const target=backVersion==='target'?'float-scroll-second':'float-scroll';let visibilityHeight=120;
  if(backVersion==='threshold')visibilityHeight=600;
  if(backVersion==='target')visibilityHeight=80;
  return h(ConfigProvider,provider,h(React.Fragment,null,h('div',{id:'float-scroll',style:{width:'240px',maxWidth:'100%',height:'160px',overflow:'auto'}},h('div',{id:'float-scroll-content',style:{height:'1000px'}},'Scrollable content')),h('div',{id:'float-scroll-second',style:{width:'240px',maxWidth:'100%',height:'160px',overflow:'auto'}},h('div',{id:'float-scroll-second-content',style:{height:'1800px'}},'Second scroll target')),h(FloatButton.BackTop,{id:'float-back',className:'ant-float-btn-pure',target:()=>document.getElementById(target),visibilityHeight,duration:80,showProgress:true,onClick:click('backtop/click')})));
 }
 throw Error('unknown FloatButton profile');
}
globalThis.floatOracle={events,mount(profile,css){Object.assign(document.getElementById('holder').style,css);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},back(version){flushSync(()=>backControl(version));},stop(){flushSync(()=>root.unmount());}};
`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const file = result.outputFiles[0];
    if (!file) throw Error("missing FloatButton oracle");
    return file.text;
  });
  return bundle;
}

async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    entries: Entry[] = [],
    pending = new Set<string>(),
    statuses: number[] = [];
  const relevant = (url: string) => new URL(url).pathname.startsWith("/events/floatbutton/");
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (request.method() === "POST" && relevant(request.url())) {
      const body = request.postDataJSON(),
        kind = new URL(request.url()).pathname.slice("/events/floatbutton/".length);
      entries.push({
        kind,
        data: kind.endsWith("/domClick")
          ? { type: body.data.type, currentTargetID: body.data.currentTargetID }
          : body.data,
      });
      pending.add(body.request);
    }
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && relevant(request.url()))
      pending.delete(request.postDataJSON().request);
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && relevant(request.url())) {
      pending.delete(request.postDataJSON().request);
      errors.push(request.failure()?.errorText ?? "event request failed");
    }
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && relevant(response.url()))
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as FloatWindow).floatAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/float-button?audit=floatbutton&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, entries, pending, statuses };
}

async function native(page: Page, profile: Profile) {
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  const css = await page.locator(`#floatbutton-${profile}-demo .demo-stage`).evaluate((node) => {
    const style = getComputedStyle(node);
    return Object.fromEntries(
      [
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "color",
        "direction",
        "letter-spacing",
      ].map((name) => [name, style.getPropertyValue(name)]),
    );
  });
  await oracle.evaluate(
    ({ profile, css }) => (window as unknown as FloatWindow).floatOracle.mount(profile, css),
    { profile, css },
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
        .map((animation) =>
          animation.finished.catch((error: unknown) => {
            if (!(error instanceof DOMException) || error.name !== "AbortError") throw error;
          }),
        ),
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as FloatWindow).floatAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}
async function comparedEvents(page: Page, oracle: Page, sent: Awaited<ReturnType<typeof open>>) {
  await expect.poll(() => sent.pending.size).toBe(0);
  expect(sent.entries).toEqual(
    await oracle.evaluate(() => (window as unknown as FloatWindow).floatOracle.events),
  );
  expect(sent.statuses).toEqual(sent.entries.map(() => 200));
  await healthy(page, sent.errors);
}

async function buttons(page: Page) {
  return page
    .locator("#float-basic,#float-square,#float-zero,#float-disabled")
    .evaluateAll((nodes) =>
      nodes.map((root) => {
        const style = getComputedStyle(root);
        return {
          id: root.id,
          tag: root.tagName,
          text: root.textContent,
          classes: [...root.classList]
            .filter(
              (name) =>
                (name.startsWith("ant-btn") ||
                  name.startsWith("ant-float-btn") ||
                  name === "provider-button") &&
                !name.endsWith("-css-var"),
            )
            .sort(),
          css: Object.fromEntries(
            [
              "display",
              "position",
              "width",
              "height",
              "min-height",
              "padding-top",
              "padding-bottom",
              "gap",
              "font-size",
              "line-height",
              "color",
              "background-color",
              "border-radius",
              "letter-spacing",
              "word-break",
              "white-space",
            ].map((name) => [name, style.getPropertyValue(name)]),
          ),
          icon: root.querySelector(".anticon")?.getAttribute("aria-label") ?? null,
        };
      }),
    );
}
async function groupState(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((root, namespace) => {
    const list = root.querySelector(".ant-float-btn-group-list"),
      trigger = root.querySelector(".ant-float-btn-group-trigger");
    return {
      list: Boolean(list),
      listClasses: list
        ? [...list.classList]
            .filter(
              (name) =>
                !name.startsWith("css-") &&
                !name.endsWith("-css-var") &&
                name !== namespace &&
                !name.includes("-motion"),
            )
            .sort()
        : null,
      items: list
        ? [...list.querySelectorAll(".ant-float-btn")].map((node) => ({
            tag: node.tagName,
            disabled: node instanceof HTMLButtonElement && node.disabled,
            shape: node.classList.contains("ant-float-btn-square") ? "square" : "circle",
          }))
        : [],
      icon: trigger?.querySelector(".anticon")?.getAttribute("aria-label") ?? null,
    };
  }, auditNamespace);
}

test("FloatButton @smoke composes native Button, Tooltip, badge and numeric content", async ({
  page,
}) => {
  const sent = await open(page, "buttons"),
    oracle = await native(page, "buttons");
  expect(await buttons(page)).toEqual(await buttons(oracle));
  for (const side of [page, oracle]) {
    await side.locator("#float-basic").hover();
    await expect(side.getByRole("tooltip")).toHaveText("0");
    await side.locator("#float-square").hover();
    await expect(side.getByRole("tooltip")).toHaveCount(0);
    await side.locator("#float-basic").click();
  }
  await comparedEvents(page, oracle, sent);
  await expect(page.locator("#float-basic")).not.toHaveClass(/forbidden-button-semantic/);
  await expect(page.locator("#float-disabled")).not.toHaveAttribute("href");
});

for (const [label, suffix, width] of [
  ["full page", "", 1440],
  ["standalone mobile demo", "?example=float-button-demo-controlled", 390],
] as const) {
  test(`FloatButton controlled groups only follow the switch in the ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 940 });
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    const healthy = await openComponent(page, `/components/float-button${suffix}`);
    const stage = page.locator("#float-button-demo-controlled .demo-stage");
    const toggle = stage.getByRole("switch");
    const triggers = stage.locator(".ant-float-btn-group-trigger");
    const lists = stage.locator(".ant-float-btn-group-list");
    const check = async (open: boolean) => {
      await expect(toggle).toHaveAttribute("aria-checked", String(open));
      await expect(stage.locator(`[data-antgo-float-open="${open}"]`)).toHaveCount(2);
      await expect(lists).toHaveCount(open ? 2 : 0);
      if (open) {
        await expect(lists.locator("button")).toHaveCount(6);
        await expect(lists.first()).toHaveCSS("opacity", "1");
      }
    };

    await check(true);
    await stage.click({ position: { x: 110, y: 100 } });
    await check(true);
    await triggers.first().click();
    await triggers.last().click();
    await lists.first().locator("button").first().click();
    await check(true);
    await toggle.click();
    await check(false);
    await triggers.first().click();
    await check(false);
    await triggers.last().click();
    await check(false);
    await toggle.press("Space");
    await check(true);

    const square = lists.last().locator("button");
    await expect(square.first()).toHaveCSS("border-bottom-left-radius", "0px");
    await expect(square.nth(1)).toHaveCSS("border-radius", "0px");
    await expect(square.last()).toHaveCSS("border-top-left-radius", "0px");
    await expect(square.last()).not.toHaveCSS("border-bottom-left-radius", "0px");
    expect(posts).toEqual([]);
    await healthy();
  });
}

test("FloatButton menus retain native click, hover, controlled bindings and disabled children", async ({
  page,
}) => {
  const sent = await open(page, "groups"),
    oracle = await native(page, "groups");
  for (const side of [page, oracle]) {
    await side.locator("#float-group-click .ant-float-btn-group-trigger").click();
    await settle(side);
  }
  expect(await groupState(page, "float-group-click")).toEqual(
    await groupState(oracle, "float-group-click"),
  );
  for (const side of [page, oracle]) {
    await side.locator("#float-outside").click();
    await settle(side);
    await side.locator("#float-group-external").check();
    await settle(side);
  }
  expect(await groupState(page, "float-group-click")).toEqual(
    await groupState(oracle, "float-group-click"),
  );
  expect(await groupState(page, "float-group-bind")).toEqual(
    await groupState(oracle, "float-group-bind"),
  );
  for (const side of [page, oracle]) {
    await side.locator("#float-group-bind .ant-float-btn-group-trigger").click();
    await settle(side);
    await side.locator("#float-group-hover .ant-float-btn-group-trigger").hover();
    await settle(side);
  }
  expect(await groupState(page, "float-group-bind")).toEqual(
    await groupState(oracle, "float-group-bind"),
  );
  expect(await groupState(page, "float-group-hover")).toEqual(
    await groupState(oracle, "float-group-hover"),
  );
  await expect(page.locator("#float-group-hover-a")).toBeDisabled();
  for (const side of [page, oracle]) {
    await side.locator("#float-outside").hover();
    await settle(side);
  }
  await comparedEvents(page, oracle, sent);
  expect(
    sent.entries.filter((entry) => entry.kind === "groups/click/open").map((entry) => entry.data),
  ).toEqual([true, false]);
  expect(
    sent.entries.filter((entry) => entry.kind === "groups/bind/open").map((entry) => entry.data),
  ).toEqual([false]);
  expect(sent.entries.filter((entry) => entry.kind.startsWith("groups/bind/"))).toEqual([
    { kind: "groups/bind/open", data: false },
    {
      kind: "groups/bind/click",
      data: { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, button: 0 },
    },
    {
      kind: "groups/bind/domClick",
      data: { type: "click", currentTargetID: "float-group-bind-trigger" },
    },
  ]);
  expect(
    sent.entries.filter((entry) => entry.kind === "groups/hover/open").map((entry) => entry.data),
  ).toEqual([true, false]);
});

test("FloatButton BackTop follows the real element target and releases scroll listeners", async ({
  page,
}) => {
  const sent = await open(page, "backtop"),
    oracle = await native(page, "backtop");
  for (const side of [page, oracle]) {
    await expect(side.locator("#float-back")).toHaveCount(0);
    await side.locator("#float-scroll").evaluate((node) => {
      const content = node.firstElementChild;
      if (!content) throw Error("missing BackTop scroll content");
      content.textContent = "Scrollable".repeat(120);
      node.scrollLeft = 110;
      node.scrollTop = 400;
    });
    await expect(side.locator("#float-back")).toBeVisible();
    await settle(side);
  }
  const progress = (side: Page) =>
    side
      .locator("#float-back")
      .evaluate((node) =>
        getComputedStyle(node).getPropertyValue("--ant-float-btn-progress").trim(),
      );
  expect(await progress(page)).toBe(await progress(oracle));
  for (const side of [page, oracle]) {
    const button = side.locator("#float-back");
    const ring = () => button.evaluate((node) => getComputedStyle(node).borderTopWidth);
    expect(await ring()).toBe("2px");
    await button.hover();
    await settle(side);
    expect(await ring()).toBe("2px");
    expect(await side.locator("#float-scroll").evaluate((node) => node.scrollLeft)).toBe(110);
    await button.click();
    await expect
      .poll(() => side.locator("#float-scroll").evaluate((node) => node.scrollTop))
      .toBe(0);
    await expect(side.locator("#float-back")).toHaveCount(0);
    expect(await side.locator("#float-scroll").evaluate((node) => node.scrollLeft)).toBe(110);
  }
  await comparedEvents(page, oracle, sent);
  for (const side of [page, oracle]) {
    await side.locator("#float-scroll").evaluate((node) => {
      node.scrollTop = 400;
    });
    await side.locator("#float-scroll-second").evaluate((node) => {
      node.scrollTop = 200;
    });
    await expect(side.locator("#float-back")).toBeVisible();
    await settle(side);
  }
  const threshold = page.waitForResponse("**/actions/floatbutton/backtop/threshold");
  await page.locator("#float-back-threshold").dispatchEvent("click");
  expect((await threshold).status()).toBe(200);
  await expect(page.locator("#float-back-region")).toHaveAttribute("data-antgo-revision", "2");
  await oracle.evaluate(() => (window as unknown as FloatWindow).floatOracle.back("threshold"));
  for (const side of [page, oracle]) {
    await settle(side);
    await expect(side.locator("#float-back")).toHaveCount(0);
  }
  const retarget = page.waitForResponse("**/actions/floatbutton/backtop/target");
  await page.locator("#float-back-target").dispatchEvent("click");
  expect((await retarget).status()).toBe(200);
  await expect(page.locator("#float-back-region")).toHaveAttribute("data-antgo-revision", "3");
  await oracle.evaluate(() => (window as unknown as FloatWindow).floatOracle.back("target"));
  for (const side of [page, oracle]) {
    await expect(side.locator("#float-back")).toBeVisible();
    await settle(side);
  }
  expect(await progress(page)).toBe(await progress(oracle));
  for (const side of [page, oracle]) {
    await side.locator("#float-back").click();
    await expect
      .poll(() => side.locator("#float-scroll-second").evaluate((node) => node.scrollTop))
      .toBe(0);
    expect(await side.locator("#float-scroll").evaluate((node) => node.scrollTop)).toBe(400);
    await expect(side.locator("#float-back")).toHaveCount(0);
  }
  await comparedEvents(page, oracle, sent);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>(
        'script[type="module"][src*="/runtime-"]',
      ),
      owner = document.getElementById("float-back-backtop");
    if (!script || !owner) throw Error("missing BackTop owner");
    await (await import(script.src)).destroy(owner);
  });
  await oracle.evaluate(() => (window as unknown as FloatWindow).floatOracle.stop());
  const before = sent.entries.length;
  await page.locator("#float-scroll-second").evaluate((node) => {
    node.scrollTop = 400;
  });
  await settle(page);
  await expect(page.locator("#float-back")).toHaveCount(0);
  expect(sent.entries).toHaveLength(before);
  await healthy(page, sent.errors);
});

for (const { label, query, scrollID, buttonID, top } of [
  {
    label: "documentation fixture",
    query: "fixtures=1&csp=strict",
    scrollID: "float-normal-scroll",
    buttonID: "float-normal-backtop",
    top: 90,
  },
  {
    label: "standalone BackTop",
    query: "audit=floatbutton&profile=backtop&csp=strict",
    scrollID: "float-scroll",
    buttonID: "float-back",
    top: 400,
  },
]) {
  test(`FloatButton BackTop fades in without a flash in the ${label}`, async ({ page }) => {
    const response = await page.goto(`/components/float-button?${query}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const scroll = page.locator(`#${scrollID}`);
    await scroll.scrollIntoViewIfNeeded();
    const { opacity, keptFading } = await scroll.evaluate(
      async (container, { buttonID, top }) => {
        const opacity: number[] = [];
        let keptFading: boolean | undefined;
        container.scrollTop = top;
        for (;;) {
          await new Promise(requestAnimationFrame);
          const button = document.getElementById(buttonID);
          if (!button) continue;
          opacity.push(Number(getComputedStyle(button).opacity));
          if (keptFading === undefined && button.classList.contains("ant-fade-enter-active")) {
            button.dispatchEvent(new TransitionEvent("transitionend", { propertyName: "color" }));
            keptFading = button.classList.contains("ant-fade-enter-active");
          }
          if (!button.classList.contains("ant-fade-enter")) return { opacity, keptFading };
        }
      },
      { buttonID, top },
    );
    expect(opacity[0]).toBe(0);
    expect(opacity).toEqual([...opacity].sort((a, b) => a - b));
    expect(opacity.at(-1)).toBe(1);
    expect(keptFading).toBe(true);
  });
}

test.describe("FloatButton changing themes", () => {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  const { theme } = require("antd");
  const primary = theme.getDesignToken({
    algorithm: [theme.darkAlgorithm, theme.compactAlgorithm],
    token: { colorPrimary: "#722ed1", colorBgElevated: "#211c30" },
  }).colorPrimary;

  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("rapid reversals and a theme swap retain one menu, the same trigger and its event owner", async ({
    page,
  }) => {
    const sent = await open(page, "groups");
    const group = page.locator("#float-group-click");
    const trigger = group.locator(".ant-float-btn-group-trigger");
    const first = await trigger.elementHandle();
    if (!first) throw Error("missing menu trigger");
    const list = group.locator(".ant-float-btn-group-list");
    const shade = () =>
      trigger.evaluate((n) => getComputedStyle(n).getPropertyValue("--ant-color-primary"));
    const initial = await shade();
    await trigger.tap();
    await expect(list).toHaveCount(1);
    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>(
        "#float-group-click .ant-float-btn-group-trigger",
      );
      const dark = document.getElementById("float-dark");
      if (!button || !dark) throw Error("missing float controls");
      button.click();
      dark.click();
      button.click();
    });
    await settle(page);
    await expect.poll(shade).toBe(primary);
    await expect(list).toHaveCount(1);
    expect(await first.evaluate((n) => n.isConnected)).toBe(true);
    await expect(list.locator(".ant-float-btn")).toHaveCount(2);
    await trigger.tap();
    await page.locator("#float-default").tap();
    await settle(page);
    await expect.poll(shade).toBe(initial);
    await expect(list).toHaveCount(0);
    await expect
      .poll(() => sent.entries.filter((e) => e.kind === "groups/click/open").map((e) => e.data))
      .toEqual([true, false, true, false]);
    await expect.poll(() => sent.pending.size).toBe(0);
    expect(sent.statuses).toEqual(sent.entries.map(() => 200));
    await healthy(page, sent.errors);
  });
  test("a theme change during a back-to-top run keeps the scroll target and progress owner", async ({
    page,
  }) => {
    const sent = await open(page, "backtop");
    const target = page.locator("#float-scroll"),
      button = page.locator("#float-back");
    await target.evaluate((n) => (n.scrollTop = 400));
    await expect(button).toBeVisible();
    await settle(page);
    await page.locator("#float-scroll-second").evaluate((n) => (n.scrollTop = 148));
    await button.evaluate((n) => {
      const dark = document.getElementById("float-dark");
      if (!(n instanceof HTMLButtonElement) || !dark)
        throw Error("missing back-to-top or theme action");
      n.click();
      dark.click();
    });
    await expect.poll(() => target.evaluate((n) => n.scrollTop)).toBe(0);
    await expect(button).toHaveCount(0);
    expect(await page.locator("#float-scroll-second").evaluate((n) => n.scrollTop)).toBe(148);
    await target.evaluate((n) => (n.scrollTop = 361));
    await expect(button).toBeVisible();
    await expect
      .poll(() =>
        button.evaluate((n) => getComputedStyle(n).getPropertyValue("--ant-color-primary")),
      )
      .toBe(primary);
    await button.tap();
    await expect.poll(() => target.evaluate((n) => n.scrollTop)).toBe(0);
    await expect(button).toHaveCount(0);
    await expect.poll(() => sent.statuses).toEqual([200, 200]);
    await healthy(page, sent.errors);
  });
});
