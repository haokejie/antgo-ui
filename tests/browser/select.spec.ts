import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Kind = "basic" | "search" | "multiple" | "tags" | "virtual";
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  css: Record<string, string>;
};
type NativeWindow = Window & {
  select83Oracle: { mount(kind: Kind, environment: Environment): void };
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("@rc-component/select/package.json").version).toBe("1.12.1");
  expect(require("@rc-component/virtual-list/package.json").version).toBe("1.6.0");
  expect(require("react/package.json").version).toBe("19.2.5");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Select,ConfigProvider} from 'antd';import zhCN from 'antd/locale/zh_CN';
const h=React.createElement;
const cities=[{label:'常用城市',options:[{value:'beijing',label:'北京'},{value:'shanghai',label:'上海'},{value:'hangzhou',label:'杭州',disabled:true}]},{value:'shenzhen',label:'深圳'}];
const large=Array.from({length:10000},(_,i)=>({value:'option-'+i,label:'选项 '+i}));
function Demo({kind}){
 const [value,setValue]=React.useState(['beijing']);
 const props={id:'select83-'+kind,style:{width:'100%',maxWidth:'100%'},options:kind==='virtual'?large:kind==='tags'?[]:cities};
 if(kind==='basic')Object.assign(props,{allowClear:true,placeholder:'请选择城市'});
 if(kind==='search')Object.assign(props,{showSearch:true,optionFilterProp:['label'],allowClear:true,placeholder:'输入城市名称'});
 if(kind==='multiple')Object.assign(props,{mode:'multiple',value,onChange:setValue,optionFilterProp:['label'],allowClear:true,placeholder:'选择多个城市'});
 if(kind==='tags')Object.assign(props,{mode:'tags',tokenSeparators:[',',';'],allowClear:true,placeholder:'输入标签'});
 if(kind==='virtual')Object.assign(props,{showSearch:true,placeholder:'选择选项'});
 return h(Select,props);
}
let root;
globalThis.select83Oracle={mount(kind,env){document.documentElement.lang=env.lang;const holder=document.getElementById('holder');for(const [name,value] of Object.entries(env.css))holder.style.setProperty(name,value);Object.assign(holder.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});root??=createRoot(holder);flushSync(()=>root.render(h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'select83-native'}}},h(Demo,{kind}))));}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing pinned Select oracle bundle");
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
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].reduce(
          (count, node) =>
            count +
            node.getAnimations({ subtree: true }).filter((animation) => {
              const timing = animation.effect?.getComputedTiming();
              return (
                timing &&
                Number.isFinite(timing.endTime) &&
                (animation.pending || animation.playState === "running")
              );
            }).length,
          0,
        ),
      ),
    )
    .toBe(0);
}

async function open(page: Page, example?: "basic" | "multiple" | "content") {
  const errors = health(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    (globalThis as unknown as { select83CSP: string[] }).select83CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const response = await page.goto(
    `/components/select?csp=strict&fixtures=1${example ? `&example=select-${example}` : ""}`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle(/Select/);
  await expect(page.getByRole("heading", { name: "Select 选择器", exact: true })).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
  return errors;
}

async function environment(page: Page, kind: Kind): Promise<Environment> {
  await page.locator(`#select83-${kind}-root`).scrollIntoViewIfNeeded();
  return page.locator(`#select83-${kind}-root`).evaluate((root) => {
    const parent = root.parentElement;
    if (!parent) throw Error("missing Select host");
    const css = getComputedStyle(parent);
    const rect = root.getBoundingClientRect();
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
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
      css: Object.fromEntries(names.map((name) => [name, css.getPropertyValue(name)])),
    };
  });
}

async function native(page: Page, kind: Kind, env: Environment) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><title>Pinned Select oracle</title><style>body{margin:0;min-height:20000px}</style></head><body><h1>Select 选择器</h1><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ kind, env }) => (window as unknown as NativeWindow).select83Oracle.mount(kind, env),
    { kind, env },
  );
  await settle(page);
  return errors;
}

async function state(page: Page, kind: Kind) {
  return page.locator(`#select83-${kind}`).evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("missing Select input");
    const root = node.closest(".ant-select");
    const content = root?.querySelector(".ant-select-content");
    if (!root || !content) throw Error("missing Select content");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (candidate) =>
        candidate.getClientRects().length && getComputedStyle(candidate).visibility !== "hidden",
    );
    const multiple = root.classList.contains("ant-select-multiple");
    return {
      search: node.value,
      expanded: node.getAttribute("aria-expanded"),
      readOnly: node.readOnly,
      disabled: node.disabled,
      selection: multiple
        ? [...content.querySelectorAll(".ant-select-selection-item-content")].map(
            (item) => item.textContent,
          )
        : content.querySelector(".ant-select-placeholder")
          ? []
          : [content.textContent],
      groups: popup
        ? [...popup.querySelectorAll(".ant-select-item-group")].map((item) => item.textContent)
        : [],
      options: popup
        ? [...popup.querySelectorAll(".ant-select-item-option")].map((item) => ({
            label: item.querySelector(".ant-select-item-option-content")?.textContent,
            disabled: item.classList.contains("ant-select-item-option-disabled"),
            selected: item.classList.contains("ant-select-item-option-selected"),
            active: item.classList.contains("ant-select-item-option-active"),
          }))
        : [],
    };
  });
}

async function compare(page: Page, oracle: Page, kind: Kind) {
  await settle(page);
  await settle(oracle);
  expect(await state(page, kind)).toEqual(await state(oracle, kind));
}

function selectRoot(page: Page, kind: Kind) {
  return page.locator(".ant-select").filter({ has: page.locator(`#select83-${kind}`) });
}

async function choose(page: Page, label: string) {
  const option = page.locator(".ant-select-dropdown:visible .ant-select-item-option").filter({
    has: page.locator(".ant-select-item-option-content", { hasText: new RegExp(`^${label}$`) }),
  });
  await expect(option).toHaveCount(1);
  await option.click();
}

async function healthy(
  page: Page,
  errors: string[],
  oracle: Page,
  nativeErrors: string[],
  kind: Kind,
) {
  await settle(page);
  await settle(oracle);
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  expect(
    await page.evaluate(() => (globalThis as unknown as { select83CSP: string[] }).select83CSP),
  ).toEqual([]);
  expect(
    await page
      .locator(
        `#select83-${kind}-root[style],#select83-${kind}-root [style],[data-antgo-select-popup] [style]`,
      )
      .count(),
  ).toBe(0);
}

test("Select chooses and clears the same single value as pinned React", { tag: "@smoke" }, async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "basic", await environment(page, "basic"));
  await compare(page, oracle, "basic");
  for (const target of [page, oracle]) await target.locator("#select83-basic").click();
  await compare(page, oracle, "basic");
  for (const target of [page, oracle]) await choose(target, "上海");
  await compare(page, oracle, "basic");
  expect((await state(oracle, "basic")).selection).toEqual(["上海"]);
  for (const target of [page, oracle])
    await selectRoot(target, "basic").getByRole("button", { name: "清除", exact: true }).click();
  await compare(page, oracle, "basic");
  expect((await state(oracle, "basic")).selection).toEqual([]);
  await healthy(page, errors, oracle, nativeErrors, "basic");
});

test("Select basic pointer toggles and outside click preserve the native open state", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "basic", await environment(page, "basic"));
  for (let click = 0; click < 3; click++) {
    for (const target of [page, oracle]) await target.locator("#select83-basic").click();
    await compare(page, oracle, "basic");
  }
  for (const target of [page, oracle])
    await target.getByRole("heading", { name: "Select 选择器", exact: true }).click();
  await compare(page, oracle, "basic");
  await healthy(page, errors, oracle, nativeErrors, "basic");
});

test("Select keyboard navigation skips groups and disabled choices with the native active option", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "basic", await environment(page, "basic"));
  for (const target of [page, oracle]) await target.locator("#select83-basic").focus();
  for (const key of ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp", "Enter"]) {
    for (const target of [page, oracle]) await target.locator("#select83-basic").press(key);
    await compare(page, oracle, "basic");
  }
  expect((await state(oracle, "basic")).selection).not.toContain("杭州");
  await healthy(page, errors, oracle, nativeErrors, "basic");
});

test("Select search filtering and disabled mouse selection match the same React instance", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "search", await environment(page, "search"));
  for (const query of ["常用", "上", "杭州", "不存在", ""]) {
    for (const target of [page, oracle]) await target.locator("#select83-search").fill(query);
    await compare(page, oracle, "search");
    if (query === "杭州") {
      for (const target of [page, oracle]) await choose(target, "杭州");
      await compare(page, oracle, "search");
      expect((await state(oracle, "search")).selection).toEqual([]);
    }
  }
  for (const target of [page, oracle]) await choose(target, "深圳");
  await compare(page, oracle, "search");
  await healthy(page, errors, oracle, nativeErrors, "search");
});

async function composition(page: Page, kind: Kind, stage: "start" | "end", value: string) {
  await page.locator(`#select83-${kind}`).evaluate(
    (node, { stage, value }) => {
      if (!(node instanceof HTMLInputElement)) throw Error("missing composition input");
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      if (!setter) throw Error("missing native input value setter");
      if (stage === "start") {
        node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
        setter.call(node, value);
        node.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: value,
            isComposing: true,
            inputType: "insertCompositionText",
          }),
        );
        node.dispatchEvent(
          new KeyboardEvent("keydown", {
            bubbles: true,
            key: "Enter",
            keyCode: 229,
            isComposing: true,
          }),
        );
      } else
        node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: value }));
    },
    { stage, value },
  );
}

async function compositionKeyUp(page: Page, kind: Kind) {
  await page.locator(`#select83-${kind}`).dispatchEvent("keyup", {
    key: "Enter",
    code: "Enter",
    keyCode: 229,
    which: 229,
    isComposing: false,
  });
}

test("Select IME Enter remains nonselecting until composition completes", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "search", await environment(page, "search"));
  for (const target of [page, oracle]) {
    await target.locator("#select83-search").focus();
    await composition(target, "search", "start", "上");
  }
  await compare(page, oracle, "search");
  expect((await state(oracle, "search")).selection).toEqual([]);
  for (const target of [page, oracle]) await composition(target, "search", "end", "上");
  await compare(page, oracle, "search");
  // Complete the IME-confirming key before the next physical Enter press.
  // The separate held-key regression below deliberately omits this release.
  for (const target of [page, oracle]) await compositionKeyUp(target, "search");
  await compare(page, oracle, "search");
  for (const target of [page, oracle]) await target.locator("#select83-search").press("Enter");
  await compare(page, oracle, "search");
  expect((await state(oracle, "search")).selection).toEqual(["上海"]);
  await healthy(page, errors, oracle, nativeErrors, "search");
});

test("Select held IME-confirming Enter remains locked until its matching keyup", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "search", await environment(page, "search"));
  for (const target of [page, oracle]) {
    await target.locator("#select83-search").focus();
    await composition(target, "search", "start", "上");
  }
  await compare(page, oracle, "search");
  expect((await state(oracle, "search")).selection).toEqual([]);
  for (const target of [page, oracle]) await composition(target, "search", "end", "上");
  await compare(page, oracle, "search");
  expect((await state(oracle, "search")).selection).toEqual([]);
  for (let repeat = 0; repeat < 2; repeat++) {
    for (const target of [page, oracle])
      await target.locator("#select83-search").dispatchEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        isComposing: false,
        repeat: true,
      });
    await compare(page, oracle, "search");
    expect((await state(oracle, "search")).selection).toEqual([]);
  }
  for (const target of [page, oracle]) await compositionKeyUp(target, "search");
  await compare(page, oracle, "search");
  expect((await state(oracle, "search")).selection).toEqual([]);
  for (const target of [page, oracle]) await target.locator("#select83-search").press("Enter");
  await compare(page, oracle, "search");
  expect((await state(oracle, "search")).selection).toEqual(["上海"]);
  await healthy(page, errors, oracle, nativeErrors, "search");
});

test("Select bound multiple choice, remove, Backspace and clear follow native selection order", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "multiple", await environment(page, "multiple"));
  await compare(page, oracle, "multiple");
  for (const target of [page, oracle]) {
    await target.locator("#select83-multiple").click();
    await choose(target, "上海");
  }
  await compare(page, oracle, "multiple");
  for (const target of [page, oracle])
    await selectRoot(target, "multiple")
      .locator(".ant-select-selection-item")
      .filter({ hasText: "北京" })
      .locator(".ant-select-selection-item-remove")
      .click();
  await compare(page, oracle, "multiple");
  for (const target of [page, oracle])
    await target.locator("#select83-multiple").press("Backspace");
  await compare(page, oracle, "multiple");
  expect((await state(oracle, "multiple")).selection).toEqual([]);
  for (const target of [page, oracle]) {
    await choose(target, "北京");
    await choose(target, "深圳");
    await selectRoot(target, "multiple").getByRole("button", { name: "清除", exact: true }).click();
  }
  await compare(page, oracle, "multiple");
  await healthy(page, errors, oracle, nativeErrors, "multiple");
});

test("Select tags separators, duplicate tokens and Enter preserve the native labels", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "tags", await environment(page, "tags"));
  for (const value of ["alpha,beta;", "alpha,", " 中文标签 "]) {
    for (const target of [page, oracle]) await target.locator("#select83-tags").fill(value);
    await compare(page, oracle, "tags");
  }
  for (const target of [page, oracle]) await target.locator("#select83-tags").press("Enter");
  await compare(page, oracle, "tags");
  for (const target of [page, oracle]) await target.locator("#select83-tags").press("Backspace");
  await compare(page, oracle, "tags");
  await healthy(page, errors, oracle, nativeErrors, "tags");
});

test("Select composition end tokenizes tags without requiring an extra input event", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "tags", await environment(page, "tags"));
  for (const target of [page, oracle]) {
    await target.locator("#select83-tags").focus();
    await composition(target, "tags", "start", "北京,");
  }
  await compare(page, oracle, "tags");
  expect((await state(oracle, "tags")).selection).toEqual([]);
  for (const target of [page, oracle]) await composition(target, "tags", "end", "北京,");
  await compare(page, oracle, "tags");
  expect((await state(oracle, "tags")).selection).toEqual(["北京"]);
  await healthy(page, errors, oracle, nativeErrors, "tags");
});

async function accessibility(page: Page, kind: Kind) {
  return page.locator(`#select83-${kind}`).evaluate((node) => {
    const active = node.getAttribute("aria-activedescendant");
    const controls = node.getAttribute("aria-controls");
    return {
      role: node.getAttribute("role"),
      expanded: node.getAttribute("aria-expanded"),
      autocomplete: node.getAttribute("aria-autocomplete"),
      haspopup: node.getAttribute("aria-haspopup"),
      controls,
      owns: node.getAttribute("aria-owns"),
      active,
      controlsRole: controls ? document.getElementById(controls)?.getAttribute("role") : null,
      activeRole: active ? document.getElementById(active)?.getAttribute("role") : null,
    };
  });
}

test("Select accessible controls and active descendants exist only for the native open lifetime", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "basic", await environment(page, "basic"));
  expect(await accessibility(page, "basic")).toEqual(await accessibility(oracle, "basic"));
  for (const key of ["ArrowDown", "ArrowDown", "Escape", "ArrowDown", "Tab"]) {
    for (const target of [page, oracle]) await target.locator("#select83-basic").press(key);
    await compare(page, oracle, "basic");
    expect(await accessibility(page, "basic")).toEqual(await accessibility(oracle, "basic"));
  }
  await healthy(page, errors, oracle, nativeErrors, "basic");
});

function windowLocator(page: Page) {
  return page
    .locator(".ant-select-dropdown:visible")
    .locator("[data-antgo-select-window],.ant-select-dropdown-list-holder");
}

test("Select virtual options continue scrolling after a real touch release", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage(),
      oracle = await context.newPage();
    await page.clock.install({ time: new Date("2026-12-16T08:00:00Z") });
    const errors = await open(page);
    const nativeErrors = await native(oracle, "virtual", await environment(page, "virtual"));
    for (const side of [page, oracle]) {
      await side.locator("#select83-virtual").tap();
      await expect(windowLocator(side)).toBeVisible();
      await settle(side);
    }
    // The clock is shared by both pages. Start the gestures in the same
    // frame, away from the boundary between RAF and the 16 ms decay timer.
    await page.clock.pauseAt(new Date("2026-12-16T08:01:00.004Z"));
    for (const side of [page, oracle]) {
      const holder = windowLocator(side);
      const viewport = await holder.boundingBox();
      if (!viewport) throw Error("missing virtual list viewport");
      const x = Math.round(viewport.x + viewport.width / 2),
        y = Math.round(viewport.y + viewport.height - 32);
      const session = await context.newCDPSession(side);
      const top = () => holder.evaluate((el) => el.scrollTop);
      try {
        expect(await top()).toBe(0);
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y - 68 }],
        });
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } finally {
        await session.detach();
      }
    }
    const offsets = () =>
      Promise.all([page, oracle].map((side) => windowLocator(side).evaluate((n) => n.scrollTop)));
    await page.clock.runFor(48);
    const [moved, referenceMoved] = await offsets();
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBe(referenceMoved);
    await page.clock.runFor(1600);
    const [settled, referenceSettled] = await offsets();
    expect(settled).toBeGreaterThan(moved);
    expect(settled).toBe(referenceSettled);
    await page.clock.runFor(300);
    expect(await offsets()).toEqual([settled, settled]);
    await page.clock.resume();
    await compare(page, oracle, "virtual");
    await healthy(page, errors, oracle, nativeErrors, "virtual");
  } finally {
    await context.close();
  }
});

test("Select 10000 options retain the same bounded virtual window through scroll and filtering", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "virtual", await environment(page, "virtual"));
  for (const target of [page, oracle]) await target.locator("#select83-virtual").click();
  await compare(page, oracle, "virtual");
  for (const target of [page, oracle])
    expect(
      await target.locator(".ant-select-dropdown:visible .ant-select-item-option").count(),
    ).toBeLessThan(50);
  for (const top of [320, 16000, 319744, 64]) {
    for (const target of [page, oracle])
      await windowLocator(target).evaluate((node, top) => {
        node.scrollTop = top;
      }, top);
    await compare(page, oracle, "virtual");
  }
  for (const target of [page, oracle])
    await target.locator("#select83-virtual").fill("option-9999");
  await compare(page, oracle, "virtual");
  for (const target of [page, oracle]) await target.locator("#select83-virtual").press("Enter");
  await compare(page, oracle, "virtual");
  expect((await state(oracle, "virtual")).selection).toEqual(["选项 9999"]);
  await healthy(page, errors, oracle, nativeErrors, "virtual");
});

async function alignment(page: Page, kind: Kind) {
  return page.locator(`#select83-${kind}`).evaluate((node) => {
    const root = node.closest(".ant-select");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (item) => item.getClientRects().length,
    );
    if (!root || !popup) throw Error("missing open Select geometry");
    const target = root.getBoundingClientRect(),
      rect = popup.getBoundingClientRect();
    return {
      x: rect.x - target.x,
      width: rect.width,
      targetWidth: target.width,
      side: rect.top >= target.bottom ? "below" : "above",
      gap: rect.top >= target.bottom ? rect.top - target.bottom : target.top - rect.bottom,
    };
  });
}

test("Select popup remains aligned after real page scroll and its own container scroll", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const nativeErrors = await native(oracle, "virtual", await environment(page, "virtual"));
  for (const target of [page, oracle]) await target.locator("#select83-virtual").click();
  await compare(page, oracle, "virtual");
  expect(await alignment(page, "virtual")).toEqual(await alignment(oracle, "virtual"));
  const delta = await page.evaluate(() => {
    const before = scrollY;
    scrollBy(0, -100);
    return scrollY - before;
  });
  await oracle.evaluate((delta) => scrollBy(0, delta), delta);
  await compare(page, oracle, "virtual");
  expect(await alignment(page, "virtual")).toEqual(await alignment(oracle, "virtual"));
  for (const target of [page, oracle]) {
    const window = windowLocator(target);
    await window.hover();
    await target.mouse.wheel(0, 320);
  }
  await compare(page, oracle, "virtual");
  await healthy(page, errors, oracle, nativeErrors, "virtual");
});

test("Select mobile touch selects and clears using actual taps", { tag: "@chromium-only" }, async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage(),
    oracle = await context.newPage();
  const errors = await open(page);
  const documentSize = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(documentSize.clientWidth).toBe(390);
  expect(documentSize.scrollWidth).toBeLessThanOrEqual(documentSize.clientWidth);
  const nativeErrors = await native(oracle, "basic", await environment(page, "basic"));
  for (const target of [page, oracle]) await target.locator("#select83-basic").tap();
  await compare(page, oracle, "basic");
  for (const target of [page, oracle])
    await target
      .locator(".ant-select-dropdown:visible .ant-select-item-option")
      .filter({ hasText: "上海" })
      .tap();
  await compare(page, oracle, "basic");
  for (const target of [page, oracle])
    await selectRoot(target, "basic").getByRole("button", { name: "清除", exact: true }).tap();
  await compare(page, oracle, "basic");
  await healthy(page, errors, oracle, nativeErrors, "basic");
  await context.close();
});

async function completeStyleView(page: Page, kind: Kind, nativeOnly: boolean) {
  return page.locator(`#select83-${kind}`).evaluate((input, nativeOnly) => {
    const root = input.closest(".ant-select");
    if (!root) throw Error("missing Select style root");
    // Each oracle page contains one Select. The docs page contains five, so
    // its popup is selected by its actual owner, including after it closes.
    if (nativeOnly && document.querySelectorAll(".ant-select").length !== 1)
      throw Error("ambiguous native Select style owner");
    const popups = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].filter(
      (popup) => nativeOnly || popup.dataset.antgoSelectPopup === root.id,
    );
    const inRoot = (selector: string) => [...root.querySelectorAll(selector)];
    const inPopup = (selector: string) =>
      popups.flatMap((popup) => [...popup.querySelectorAll(selector)]);
    const parts: Record<string, Element[]> = {
      root: [root],
      prefix: inRoot(".ant-select-prefix"),
      content: inRoot(".ant-select-content"),
      contentItem: inRoot(".ant-select-content-item"),
      contentSuffix: inRoot(".ant-select-content-item-suffix"),
      input: [input],
      placeholder: inRoot(".ant-select-placeholder"),
      item: inRoot(".ant-select-selection-item"),
      itemContent: inRoot(".ant-select-selection-item-content"),
      itemRemove: inRoot(".ant-select-selection-item-remove"),
      suffix: inRoot(".ant-select-suffix"),
      clear: inRoot(".ant-select-clear"),
      icons: inRoot(".anticon"),
      iconSVG: inRoot(".anticon svg"),
      iconPath: inRoot(".anticon svg path"),
      popup: popups,
      list: inPopup(".ant-select-dropdown-list"),
      holder: inPopup(".ant-select-dropdown-list-holder"),
      filler: inPopup(".ant-select-dropdown-list-holder > div"),
      listItems: inPopup(".ant-select-dropdown-list-holder-inner"),
      group: inPopup(".ant-select-item-group"),
      option: inPopup(".ant-select-item-option"),
      optionContent: inPopup(".ant-select-item-option-content"),
      optionState: inPopup(".ant-select-item-option-state"),
      popupIcons: inPopup(".anticon"),
      popupIconSVG: inPopup(".anticon svg"),
      popupIconPath: inPopup(".anticon svg path"),
      ariaList: inPopup(`[id="${CSS.escape(input.id)}_list"]`),
      ariaItems: inPopup(`[id="${CSS.escape(input.id)}_list"] > *`),
    };
    const css = (node: Element, pseudo: string | null = null) => {
      const computed = getComputedStyle(node, pseudo);
      // Keep every enumerated property, including custom properties. Any
      // representation mismatch must be diagnosed from the original sample.
      return Object.fromEntries(
        Array.from(computed).map((name) => [name, computed.getPropertyValue(name)]),
      );
    };
    return Object.fromEntries(
      Object.entries(parts).map(([part, nodes]) => [
        part,
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName,
            rect: {
              x: rect.x,
              y: rect.y,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            },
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
  }, nativeOnly);
}

test("Select basic and multiple retain complete native CSS, pseudos and physical rects", async ({
  page,
  context,
}, testInfo) => {
  const errors = await open(page);
  for (const kind of ["basic", "multiple"] as const) {
    const oracle = await context.newPage();
    const nativeErrors = await native(oracle, kind, await environment(page, kind));
    for (const stage of ["default", "open", "selected"] as const) {
      await test.step(`${kind}: ${stage}`, async () => {
        if (stage === "open")
          for (const target of [page, oracle]) await target.locator(`#select83-${kind}`).click();
        if (stage === "selected") for (const target of [page, oracle]) await choose(target, "上海");
        for (const target of [page, oracle]) {
          await target.mouse.move(0, 0);
          await settle(target);
        }
        const actual = await completeStyleView(page, kind, false);
        const expected = await completeStyleView(oracle, kind, true);
        try {
          expect(actual).toEqual(expected);
        } catch (error) {
          await testInfo.attach(`select-${kind}-${stage}-complete-styles`, {
            body: Buffer.from(JSON.stringify({ actual, native: expected }, null, 2)),
            contentType: "application/json",
          });
          throw error;
        }
      });
    }
    await healthy(page, errors, oracle, nativeErrors, kind);
    await oracle.close();
  }
});

for (const kind of ["basic", "multiple"] as const)
  test(`Select announces focused closed ${kind} values and clears them on blur`, async ({
    page,
    context,
  }) => {
    const errors = await open(page, kind);
    const oracle = await context.newPage();
    const nativeErrors = await native(oracle, kind, await environment(page, kind));
    for (const target of [page, oracle]) {
      const input = target.locator(`#select83-${kind}`);
      const live = selectRoot(target, kind).locator(
        'xpath=preceding-sibling::*[1][@aria-live="polite"]',
      );
      await expect(live).toHaveCount(0);
      await input.focus();
      await expect(live).toHaveText(kind === "basic" ? "" : "北京");
      await expect(live).toHaveCSS("width", "0px");
      await expect(live).toHaveCSS("height", "0px");
      await expect(live).toHaveCSS("position", "absolute");
      await expect(live).toHaveCSS("opacity", "0");
      await expect(live).toHaveCSS("overflow", "hidden");
      await input.press("ArrowDown");
      await expect(live).toHaveCount(0);
      await choose(target, "上海");
      if (kind === "multiple") await input.press("Escape");
      await expect(live).toHaveText(kind === "basic" ? "上海" : "北京, 上海");
      await selectRoot(target, kind).getByRole("button", { name: "清除", exact: true }).click();
      await expect(live).toHaveText("");
      // The standalone React root has only one tab stop. Move focus outside
      // both controls explicitly, including Firefox's single-stop cycle.
      await target.getByRole("heading", { name: "Select 选择器", exact: true }).click();
      await expect(input).not.toBeFocused();
      await expect(live).toHaveCount(0);
    }
    await healthy(page, errors, oracle, nativeErrors, kind);
    await oracle.close();
  });
test("Select announces the scalar for a managed label and stops when disabled", async ({
  page,
}) => {
  const errors = await open(page, "content");
  await page.locator("#select84-content").focus();
  const managed = page
    .locator("#select84-content-root")
    .locator('xpath=preceding-sibling::*[1][@aria-live="polite"]');
  await expect(managed).toHaveText("a");
  await expect(managed.locator("*")).toHaveCount(0);
  await page.goto("/components/select?fixture=integration&profile=semantics&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const combo = page.locator("#select86-semantics");
  await combo.focus();
  const disabledLive = page
    .locator("#select86-semantics-root")
    .locator('xpath=preceding-sibling::*[1][@aria-live="polite"]');
  await expect(disabledLive).toHaveCount(1);
  await page.locator("#select86-semantics-disable").dispatchEvent("click");
  await expect(combo).toBeDisabled();
  await expect(disabledLive).toHaveCount(0);
  expect(errors).toEqual([]);
});
