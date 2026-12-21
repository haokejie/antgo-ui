import { createRequire } from "node:module";
import path from "node:path";
import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type EventKind = "change" | "select" | "deselect" | "clear";
type EventVariant = "single" | "multiple" | "tags" | "labelled";
type CallbackRecord = {
  kind: EventKind;
  data: { value?: unknown; option?: ComputedValue };
};
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  css: Record<string, string>;
};
type NativeProfile = {
  id: string;
  mode?: "multiple" | "tags";
  initial?: unknown;
  labelInValue?: boolean;
  showSearch: boolean;
  virtual?: boolean;
  tokenSeparators?: string[];
  optionFilterProp?: string[];
  content?: { a: string; b: string; group: string };
};
type NativeWindow = Window & {
  select84Oracle: {
    events: CallbackRecord[];
    mount(profile: NativeProfile, environment: Environment): void;
  };
};

let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("react/package.json").version).toBe("19.2.5");
  expect(require("@rc-component/select/package.json").version).toBe("1.12.1");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Select,Checkbox,ConfigProvider} from 'antd';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[];
const options=[{value:'a',label:'Alpha'},{value:'b',label:'Beta'},{value:'d',label:'Disabled',disabled:true}];
// computedValue is the established transport codec, not the behavior oracle.
// Selection and callback order are produced by the locked React Select itself.
const bridge=value=>{
 if(React.isValidElement(value)){const id=value.props['data-select84-marker'];if(typeof id!=='string')throw Error('missing declared opaque label marker');return {content:id};}
 if(Array.isArray(value))return value.map(bridge);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,bridge(item)]));
 return value;
};
function Demo({profile}){
 const Label=({value,text})=>h('span',{'data-select84-label':value},h('strong',null,text),' ',h(Checkbox,null,'附加选项'));
 // Explicit prepared Go content is keyed by its declared source identity.
 // React's unkeyed same-position Fiber reuse is a separate, unclaimed boundary.
 const rows=profile.content?[{label:h('strong',{key:profile.content.group,'data-select84-marker':profile.content.group},'Go 选项'),options:['a','b'].map((value,i)=>({value,label:h(Label,{key:profile.content[value],value,text:i?'Beta':'Alpha','data-select84-marker':profile.content[value]})}))}]:options;
 const record=(kind,value,option)=>{
  if(kind==='clear'){events.push({kind,data:{}});return;}
  // Change[T].Value keeps T's JSON shape. Only clearing a nullable single
  // maps native undefined to Go null; Selection.Value and every Option retain
  // undefined via the existing lossless callback codec.
  const raw=bridge(value),changed=raw===undefined&&!profile.mode?null:raw;
  events.push({kind,data:{value:kind==='change'?changed:computedValue(raw),option:computedValue(bridge(option))}});
 };
 return h(Select,{id:profile.id,options:rows,style:{width:'100%',maxWidth:'100%'},allowClear:true,showSearch:profile.showSearch,mode:profile.mode,defaultValue:profile.initial,labelInValue:profile.labelInValue,virtual:profile.virtual,tokenSeparators:profile.tokenSeparators,optionFilterProp:profile.optionFilterProp,onChange:(value,option)=>record('change',value,option),onSelect:(value,option)=>record('select',value,option),onDeselect:(value,option)=>record('deselect',value,option),onClear:()=>record('clear')});
}
let root;
globalThis.select84Oracle={events,mount(profile,env){document.documentElement.lang=env.lang;const holder=document.getElementById('holder');Object.assign(holder.style,env.css,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});root??=createRoot(holder);flushSync(()=>root.render(h(ConfigProvider,{theme:{hashed:false,cssVar:{prefix:'ant',key:'select84-native'}}},h(Demo,{profile}))));}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing pinned Select content oracle");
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

async function environment(page: Page, id: string): Promise<Environment> {
  const root = page.locator(".ant-select").filter({ has: page.locator(`#${id}`) });
  await root.scrollIntoViewIfNeeded();
  return root.evaluate((node) => {
    const parent = node.parentElement;
    if (!parent) throw Error("missing Select content host");
    const style = getComputedStyle(parent),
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
    ];
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
      css: Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}

async function native(page: Page, profile: NativeProfile, env: Environment) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><title>Select content oracle</title><style>body{margin:0;min-height:20000px}</style></head><body><button id="outside">Outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, env }) => (window as unknown as NativeWindow).select84Oracle.mount(profile, env),
    { profile, env },
  );
  await settle(page);
  return errors;
}

type RecordedRequests = {
  events: CallbackRecord[];
  pending: Set<string>;
  responses: { url: string; status: number }[];
  failures: string[];
};
function requests(
  page: Page,
  variant: EventVariant,
  id = `select84-events-${variant}`,
): RecordedRequests {
  const result: RecordedRequests = { events: [], pending: new Set(), responses: [], failures: [] };
  const prefix = `/events/select84/${variant}/`;
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !path.startsWith(prefix)) return;
    const kind = path.slice(prefix.length) as EventKind;
    if (!["change", "select", "deselect", "clear"].includes(kind))
      throw Error(`unexpected Select callback path ${path}`);
    const envelope = request.postDataJSON();
    if (envelope.instance !== `${id}-root`) return;
    result.pending.add(envelope.request);
    result.events.push({ kind, data: envelope.data });
  });
  page.on("response", (response) => {
    const request = response.request(),
      path = new URL(response.url()).pathname;
    if (request.method() !== "POST" || !path.startsWith(prefix)) return;
    if (request.postDataJSON().instance !== `${id}-root`) return;
    result.responses.push({ url: path, status: response.status() });
  });
  const finish = (request: Awaited<ReturnType<Page["waitForRequest"]>>, failed: boolean) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !path.startsWith(prefix)) return;
    if (request.postDataJSON().instance !== `${id}-root`) return;
    result.pending.delete(request.postDataJSON().request);
    if (failed) result.failures.push(`${path}: ${request.failure()?.errorText}`);
  };
  page.on("requestfinished", (request) => finish(request, false));
  page.on("requestfailed", (request) => finish(request, true));
  return result;
}

async function compareEvents(actual: RecordedRequests, oracle: Page) {
  const expected = await oracle.evaluate(
    () => (window as unknown as NativeWindow).select84Oracle.events,
  );
  await expect.poll(() => actual.events).toEqual(expected);
  await expect.poll(() => actual.pending.size).toBe(0);
  expect(actual.events).toEqual(expected);
  expect(actual.responses).toHaveLength(actual.events.length);
  expect(actual.responses.every((response) => response.status === 200)).toBe(true);
  expect(actual.failures).toEqual([]);
  return expected;
}

function root(page: Page, id: string) {
  return page.locator(".ant-select").filter({ has: page.locator(`#${id}`) });
}

function popup(page: Page) {
  return page.locator(".ant-select-dropdown:visible");
}

async function open(page: Page, example: string) {
  const errors = health(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    (globalThis as unknown as { select84CSP: string[] }).select84CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  // Each callback scenario has an isolated route. Avoid mounting unrelated
  // controls and waiting for their animations on every comparison.
  const query = new URLSearchParams({ csp: "strict", example });
  const response = await page.goto(`/components/select?${query}`);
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
    await page.evaluate(() => (globalThis as unknown as { select84CSP: string[] }).select84CSP),
  ).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.getElementById("antgo-config");
      if (!(config instanceof HTMLScriptElement) || !config.nonce)
        throw Error("missing actual page nonce");
      // CSS attribute selectors hide nonce values. The reflected property is
      // authoritative, and every live style must match this response's nonce.
      return [...document.querySelectorAll("style")]
        .filter((style) => style.nonce !== config.nonce)
        .map((style) => style.id);
    }),
  ).toEqual([]);
}

async function show(page: Page, id: string) {
  const input = page.locator(`#${id}`);
  const expanded = (await input.getAttribute("aria-expanded")) === "true";
  if (!expanded) await input.click();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  if (!expanded) await settle(page);
}

async function choose(page: Page, id: string, label: string) {
  await show(page, id);
  const item = popup(page)
    .locator(".ant-select-item-option")
    .filter({
      has: page.locator(".ant-select-item-option-content", { hasText: new RegExp(`^${label}$`) }),
    });
  await expect(item).toHaveCount(1);
  // compare() waits for both trees after every choice, including repeated selections.
  await item.click();
}

async function chooseContent(page: Page, id: string, value: string) {
  await show(page, id);
  // Click the option text, not its independently interactive child Checkbox.
  await popup(page).locator(`[data-select84-label="${value}"] > strong`).click();
  await settle(page);
}

async function values(page: Page, id: string) {
  return root(page, id).evaluate((node) => ({
    search: node.querySelector<HTMLInputElement>("input[role=combobox]")?.value,
    labels: [
      ...node.querySelectorAll(".ant-select-content .ant-select-selection-item-content"),
    ].map((item) => item.textContent),
  }));
}

function profile(variant: EventVariant): NativeProfile {
  const id = `select84-events-${variant}`;
  if (variant === "single") return { id, showSearch: true };
  if (variant === "labelled") return { id, showSearch: false, labelInValue: true };
  return { id, mode: variant, initial: ["a"], showSearch: true, tokenSeparators: [","] };
}

async function compare(page: Page, oracle: Page, id: string, actual: RecordedRequests) {
  await Promise.all([settle(page), settle(oracle)]);
  const events = await compareEvents(actual, oracle);
  expect(await values(page, id)).toEqual(await values(oracle, id));
  return events;
}

function kinds(events: CallbackRecord[]) {
  return events.map((item) => item.kind);
}

for (const variant of ["single", "labelled"] as const) {
  test(`Select ${variant} callbacks preserve native value/option fields, repeat select and clear order`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, variant),
      errors = await open(page, `events-${variant}`);
    const config = profile(variant),
      id = config.id,
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, config, await environment(page, id));
      for (const target of [page, oracle]) {
        // Physical press includes its actual keyup; no synthetic lock reset.
        await target.locator(`#${id}`).press("ArrowDown");
        await target.locator(`#${id}`).press("ArrowDown");
        await target.locator(`#${id}`).press("Enter");
      }
      expect(kinds(await compare(page, oracle, id, actual))).toEqual(["change", "select"]);
      await choose(page, id, "Beta");
      await choose(oracle, id, "Beta");
      expect(kinds(await compare(page, oracle, id, actual))).toEqual([
        "change",
        "select",
        "select",
      ]);
      await root(page, id).locator(".ant-select-clear").click();
      await root(oracle, id).locator(".ant-select-clear").click();
      const events = await compare(page, oracle, id, actual);
      expect(kinds(events)).toEqual(["change", "select", "select", "clear", "change"]);
      expect(events.at(-1)?.data).toEqual({ value: null, option: { kind: "undefined" } });
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select multiple remove, option toggle and Backspace emit change before deselect; clear never deselects", async ({
  page,
  context,
  browserName,
}) => {
  // Eight interactions run on both pages. Firefox throttles animation frames
  // in the background page. Keep the normal limits on each individual check.
  if (browserName === "firefox") test.setTimeout(45_000);
  const variant = "multiple",
    actual = requests(page, variant),
    errors = await open(page, "events-multiple");
  const config = profile(variant),
    id = config.id,
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, config, await environment(page, id));
    for (let i = 0; i < 3; i++) {
      await Promise.all([choose(page, id, "Beta"), choose(oracle, id, "Beta")]);
      await compare(page, oracle, id, actual);
    }
    expect(kinds(actual.events)).toEqual([
      "change",
      "select",
      "change",
      "deselect",
      "change",
      "select",
    ]);
    const targets = [page, oracle];
    await Promise.all(
      targets.map((target) =>
        root(target, id)
          .locator(".ant-select-selection-item")
          .filter({
            has: target.locator(".ant-select-selection-item-content", { hasText: /^Alpha$/ }),
          })
          .locator(".ant-select-selection-item-remove")
          .click(),
      ),
    );
    expect(kinds(await compare(page, oracle, id, actual)).slice(-2)).toEqual([
      "change",
      "deselect",
    ]);
    await Promise.all(targets.map((target) => target.locator(`#${id}`).press("Backspace")));
    expect(kinds(await compare(page, oracle, id, actual)).slice(-2)).toEqual([
      "change",
      "deselect",
    ]);
    for (const label of ["Alpha", "Beta"]) {
      await Promise.all([choose(page, id, label), choose(oracle, id, label)]);
      await compare(page, oracle, id, actual);
    }
    await Promise.all(
      targets.map((target) => root(target, id).locator(".ant-select-clear").click()),
    );
    expect(kinds(await compare(page, oracle, id, actual)).slice(-2)).toEqual(["clear", "change"]);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

for (const variant of ["multiple", "tags"] as const) {
  test(`Select ${variant} separators preserve native repeated select callbacks and full option snapshots`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, variant),
      errors = await open(page, `events-${variant}`),
      config = profile(variant);
    const id = config.id,
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, config, await environment(page, id));
      const first = variant === "multiple" ? "Beta," : "b,b,";
      for (const target of [page, oracle]) await target.locator(`#${id}`).pressSequentially(first);
      const selected = await compare(page, oracle, id, actual),
        before = selected.length;
      expect(selected.some((event) => event.kind === "change")).toBe(true);
      // Existing values are selected again even when the next separator changes no value.
      for (const target of [page, oracle])
        await target.locator(`#${id}`).pressSequentially(variant === "multiple" ? "Alpha," : "a,");
      const repeated = (await compare(page, oracle, id, actual)).slice(before);
      expect(kinds(repeated)).toEqual(["select", "select"]);
      for (const target of [page, oracle])
        await target
          .locator(`#${id}`)
          .pressSequentially(variant === "multiple" ? "Disabled," : "d,");
      await compare(page, oracle, id, actual);
      // rc-select filters disabled separator values only in tags mode.
      // Multiple's labelOptions path still accepts the declared Disabled value.
      expect((await values(page, id)).labels).toEqual(
        variant === "multiple" ? ["Alpha", "Beta", "Disabled"] : ["Alpha", "Beta"],
      );
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select tags duplicate blur submits select without change and genuine Enter follows OptionList toggle", async ({
  page,
  context,
}) => {
  const actual = requests(page, "tags"),
    errors = await open(page, "events-tags"),
    config = profile("tags");
  const id = config.id,
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, config, await environment(page, id));
    const blur = async (target: Page) => {
      if (target === page)
        await target.getByRole("heading", { name: "Select 选择器", exact: true }).click();
      else await target.locator("#outside").click();
    };
    for (const target of [page, oracle]) {
      await target.locator(`#${id}`).fill("new-tag");
      await blur(target);
    }
    expect(kinds(await compare(page, oracle, id, actual))).toEqual(["change", "select"]);
    for (const target of [page, oracle]) {
      await target.locator(`#${id}`).fill("new-tag");
      await blur(target);
    }
    expect(kinds(await compare(page, oracle, id, actual))).toEqual(["change", "select", "select"]);
    for (const target of [page, oracle]) {
      await target.locator(`#${id}`).fill("new-tag");
      await target.locator(`#${id}`).press("Enter");
    }
    expect(kinds(await compare(page, oracle, id, actual)).slice(-2)).toEqual([
      "change",
      "deselect",
    ]);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

async function contentProfile(page: Page, id: string, multiple = false): Promise<NativeProfile> {
  const source = await page.locator(`#${id}-root`).evaluate((node) => {
    const sources = [
      ...node.querySelectorAll<HTMLTemplateElement>(
        ":scope > template[data-antgo-select-source-role='option']",
      ),
    ];
    const find = (value: string) =>
      sources.find((template) => template.content.querySelector(`[data-select84-label="${value}"]`))
        ?.dataset.antgoSelectSource;
    const a = find("a"),
      b = find("b");
    const group = sources.find((template) => template.content.textContent === "Go 选项")?.dataset
      .antgoSelectSource;
    if (!a || !b || !group) throw Error("missing declared content markers");
    return { a, b, group };
  });
  return {
    id,
    showSearch: true,
    virtual: false,
    initial: multiple ? ["a"] : "a",
    ...(multiple ? { mode: "multiple" as const } : {}),
    content: source,
  };
}

function selectionCheckbox(page: Page, id: string, value = "a") {
  return root(page, id).locator(
    `.ant-select-content [data-select84-label="${value}"] input[type=checkbox]`,
  );
}

function optionCheckbox(page: Page, value = "a") {
  return popup(page).locator(`[data-select84-label="${value}"] input[type=checkbox]`);
}

async function uniqueLiveIDs(page: Page) {
  expect(
    await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    }),
  ).toEqual([]);
}

test("Select prepared SSR uses the selection-role subtree once and ready preserves the actual child identity", async ({
  page,
}) => {
  const errors = health(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/runtime-*.js", async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/components/select?csp=strict&fixtures=1&example=select-content", {
      waitUntil: "commit",
    });
    const id = "select84-content";
    await expect(selectionCheckbox(page, id)).toHaveCount(1);
    expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
    const ssr = await page.locator(`#${id}-root`).evaluate((node) => {
      const child = node.querySelector<HTMLInputElement>(
        ".ant-select-content input[type=checkbox]",
      );
      if (!child) throw Error("missing SSR Checkbox");
      (globalThis as unknown as { select84SSR: HTMLInputElement }).select84SSR = child;
      const templates = [
        ...node.querySelectorAll<HTMLTemplateElement>(
          ":scope > template[data-antgo-select-source]",
        ),
      ];
      return {
        childID: child.id,
        sources: templates.map((source) => ({
          role: source.dataset.antgoSelectSourceRole,
          id: source.dataset.antgoSelectSource,
          checkbox:
            source.content.querySelector<HTMLInputElement>("input[type=checkbox]")?.id ?? null,
        })),
      };
    });
    expect(ssr.sources.filter((source) => source.role === "option")).toHaveLength(3);
    expect(ssr.sources.filter((source) => source.role === "selection")).toHaveLength(2);
    expect(ssr.sources.filter((source) => source.checkbox === ssr.childID)).toHaveLength(1);
    expect(
      new Set(ssr.sources.flatMap((source) => (source.checkbox ? [source.checkbox] : []))).size,
    ).toBe(4);
    release();
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    expect(
      await selectionCheckbox(page, id).evaluate(
        (node) => node === (globalThis as unknown as { select84SSR: HTMLInputElement }).select84SSR,
      ),
    ).toBe(true);
    await selectionCheckbox(page, id).check();
    await expect(selectionCheckbox(page, id)).toBeChecked();
    await uniqueLiveIDs(page);
    expect(errors).toEqual([]);
  } finally {
    release();
  }
});

for (const multiple of [false, true]) {
  test(`Select prepared ${multiple ? "multiple" : "single"} labels keep independent owned Checkbox state and opaque callback options`, async ({
    page,
    context,
  }) => {
    const id = multiple ? "select84-content-multiple" : "select84-content";
    const actual = requests(page, multiple ? "multiple" : "single", id),
      errors = await open(page, multiple ? "content-multiple" : "content");
    const config = await contentProfile(page, id, multiple),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, config, await environment(page, id));
      for (const target of [page, oracle]) {
        await selectionCheckbox(target, id).check();
        await show(target, id);
        await expect(optionCheckbox(target)).not.toBeChecked();
        // Real Checkbox click bubbles through the native option, so selecting
        // b and its resulting callbacks are part of this comparison.
        await optionCheckbox(target, "b").check();
      }
      // Associated controls complete their native change before the option
      // action commits. Confirm the whole action, then explicitly reopen.
      await compareEvents(actual, oracle);
      for (const target of [page, oracle]) {
        await expect(selectionCheckbox(target, id, "b")).toHaveCount(1);
        await show(target, id);
        await expect(optionCheckbox(target, "b")).toBeChecked();
        await target.locator(`#${id}`).press("Escape");
        await expect(target.locator(`#${id}`)).toHaveAttribute("aria-expanded", "false");
        await settle(target);
        await show(target, id);
        await expect(optionCheckbox(target, "b")).toBeChecked();
      }
      await compareEvents(actual, oracle);
      expect(await selectionCheckbox(page, id, "b").isChecked()).toBe(
        await selectionCheckbox(oracle, id, "b").isChecked(),
      );
      if (multiple) {
        await expect(selectionCheckbox(page, id, "a")).toBeChecked();
        await expect(selectionCheckbox(oracle, id, "a")).toBeChecked();
      } else {
        await expect(selectionCheckbox(page, id, "a")).toHaveCount(0);
        await expect(selectionCheckbox(oracle, id, "a")).toHaveCount(0);
      }
      const events = actual.events.filter((event) => event.kind !== "clear");
      expect(events.length).toBeGreaterThan(0);
      // The whole public option is compared above. Its top-level private source
      // field must not become an event field; only label uses the opaque bridge.
      for (const event of events) {
        const option = event.data.option;
        if (option?.kind === "object") expect(option.object?.fields).not.toHaveProperty("content");
        if (option?.kind === "array")
          for (const item of Object.values(option.array?.items ?? {}))
            if (item.kind === "object") expect(item.object?.fields).not.toHaveProperty("content");
      }
      await uniqueLiveIDs(page);
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

for (const multiple of [false, true]) {
  test(`Select prepared ${multiple ? "multiple" : "single"} Checkbox label text activates its native option exactly once`, async ({
    page,
    context,
  }) => {
    const id = multiple ? "select84-content-multiple" : "select84-content";
    const actual = requests(page, multiple ? "multiple" : "single", id),
      errors = await open(page, multiple ? "content-multiple" : "content");
    const config = await contentProfile(page, id, multiple),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, config, await environment(page, id));
      for (const target of [page, oracle]) {
        await show(target, id);
        // A real label-text click also causes the browser's associated input
        // click. Native Checkbox's bubble lock exposes only one option action.
        await popup(target)
          .locator('[data-select84-label="b"] .ant-checkbox-wrapper')
          .getByText("附加选项", { exact: true })
          .click();
        await settle(target);
      }
      expect(kinds(await compareEvents(actual, oracle))).toEqual(["change", "select"]);
      for (const target of [page, oracle]) {
        await show(target, id);
        await expect(optionCheckbox(target, "b")).toBeChecked();
        await expect(selectionCheckbox(target, id, "b")).not.toBeChecked();
      }
      if (multiple)
        expect((await values(page, "select84-content-model")).labels).toEqual(["Alpha", "Beta"]);
      await uniqueLiveIDs(page);
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select prepared search destroys only removed option-role children and remounts their declared state", async ({
  page,
  context,
}) => {
  const id = "select84-content",
    actual = requests(page, "single", id),
    errors = await open(page, "content");
  const config = await contentProfile(page, id),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, config, await environment(page, id));
    for (const target of [page, oracle]) {
      await selectionCheckbox(target, id).check();
      await show(target, id);
      await optionCheckbox(target).check();
    }
    await compareEvents(actual, oracle);
    for (const target of [page, oracle]) {
      // Group-first matching stringifies this opaque label as [object Object].
      // 'b' matches that group and keeps both options; retain that native sample
      // externally. These real searches exercise retained and removed children.
      await target.locator(`#${id}`).fill("a");
      await settle(target);
      await expect(optionCheckbox(target, "a")).toBeChecked();
      await expect(optionCheckbox(target, "b")).toHaveCount(0);
      await target.locator(`#${id}`).fill("z");
      await settle(target);
      await expect(optionCheckbox(target, "a")).toHaveCount(0);
      await expect(optionCheckbox(target, "b")).toHaveCount(0);
      await target.locator(`#${id}`).fill("");
      await settle(target);
      await expect(optionCheckbox(target, "a")).not.toBeChecked();
      await expect(optionCheckbox(target, "b")).not.toBeChecked();
      await expect(selectionCheckbox(target, id)).toBeChecked();
    }
    await compareEvents(actual, oracle);
    await uniqueLiveIDs(page);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select failed prepared selection mount restores Checkbox, public Bind mirror, DOM/styles and drops callbacks", async ({
  page,
  context,
}) => {
  const id = "select84-content-multiple",
    actual = requests(page, "multiple", id),
    errors = await open(page, "content-multiple");
  const oracle = await context.newPage();
  try {
    const config = await contentProfile(page, id, true);
    const nativeErrors = await native(oracle, config, await environment(page, id));
    await selectionCheckbox(page, id).check();
    await selectionCheckbox(oracle, id).check();
    await show(page, id);
    await show(oracle, id);
    await popup(page).locator('[data-select84-label="b"] > strong').hover();
    await popup(oracle).locator('[data-select84-label="b"] > strong').hover();
    await compareEvents(actual, oracle);
    expect((await values(page, "select84-content-model")).labels).toEqual(["Alpha"]);
    const before = await page.locator(`#${id}-root`).evaluate((node) => {
      const checkbox = node.querySelector<HTMLInputElement>(
        ".ant-select-content input[type=checkbox]",
      );
      if (!checkbox) throw Error("missing old selection Checkbox");
      (globalThis as unknown as { select84OldCheckbox: HTMLInputElement }).select84OldCheckbox =
        checkbox;
      return {
        html: node.outerHTML,
        styles: [...document.head.querySelectorAll("style")].map((style) => ({
          id: style.id,
          text: style.textContent,
          rules: [...((style as HTMLStyleElement).sheet?.cssRules ?? [])].map(
            (rule) => rule.cssText,
          ),
        })),
      };
    });
    await page.evaluate((id) => {
      const original = EventTarget.prototype.addEventListener;
      const state = { hits: 0 };
      (globalThis as unknown as { select84Fault: typeof state }).select84Fault = state;
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (
          type === "change" &&
          this instanceof HTMLInputElement &&
          this.type === "checkbox" &&
          this.closest(`[id="${id}-root"] .ant-select-content [data-select84-label="b"]`)
        ) {
          EventTarget.prototype.addEventListener = original;
          state.hits++;
          throw Error("select84 prepared child mount fault");
        }
        return original.call(this, type, listener, options);
      };
    }, id);
    await chooseContent(page, id, "b");
    await expect
      .poll(
        () =>
          errors.filter((error) => error.includes("select84 prepared child mount fault")).length,
      )
      .toBeGreaterThan(0);
    expect(
      await page.evaluate(
        () => (globalThis as unknown as { select84Fault: { hits: number } }).select84Fault.hits,
      ),
    ).toBe(1);
    expect(actual.events).toEqual([]);
    expect(actual.pending.size).toBe(0);
    expect(await page.locator(`#${id}-root`).evaluate((node) => node.outerHTML)).toBe(before.html);
    expect(
      await page.evaluate(() =>
        [...document.head.querySelectorAll("style")].map((style) => ({
          id: style.id,
          text: style.textContent,
          rules: [...((style as HTMLStyleElement).sheet?.cssRules ?? [])].map(
            (rule) => rule.cssText,
          ),
        })),
      ),
    ).toEqual(before.styles);
    expect(
      await selectionCheckbox(page, id).evaluate(
        (node) =>
          node ===
          (globalThis as unknown as { select84OldCheckbox: HTMLInputElement }).select84OldCheckbox,
      ),
    ).toBe(true);
    await expect(selectionCheckbox(page, id)).toBeChecked();
    await expect(optionCheckbox(page)).not.toBeChecked();
    expect((await values(page, "select84-content-model")).labels).toEqual(["Alpha"]);
    await chooseContent(page, id, "b");
    await chooseContent(oracle, id, "b");
    await compareEvents(actual, oracle);
    expect((await values(page, "select84-content-model")).labels).toEqual(["Alpha", "Beta"]);
    await expect(selectionCheckbox(page, id)).toBeChecked();
    await expect(selectionCheckbox(page, id, "b")).not.toBeChecked();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((error) => error.includes("select84 prepared child mount fault"))).toBe(
      true,
    );
    await healthy(page, [], nativeErrors);
    await uniqueLiveIDs(page);
  } finally {
    await oracle.close();
  }
});

test("Select nested Go Select keeps its own controller/input and parent selection cannot steal nested parts", async ({
  page,
}) => {
  const errors = await open(page, "content-nested"),
    id = "select84-content-nested";
  const parent = page.locator(`#${id}-root`);
  const child = parent.locator(".ant-select-content [data-antgo-component=selectbox]");
  await expect(child).toHaveCount(1);
  const childInput = child.locator("input[role=combobox]");
  const childID = await childInput.getAttribute("id");
  expect(childID).toBeTruthy();
  expect(childID).not.toBe(id);
  expect(
    await page
      .locator(`#${id}`)
      .evaluate((node) => node.closest("[data-antgo-component=selectbox]")?.id),
  ).toBe(`${id}-root`);
  await expect(child.locator(".ant-select-placeholder")).toHaveText("内部选择器");
  await childInput.press("ArrowDown");
  await childInput.press("ArrowDown");
  await childInput.press("Enter");
  await expect(child).toContainText("Beta");
  await expect(page.locator(`#${id}`)).toHaveAttribute("aria-expanded", "false");
  await show(page, id);
  await popup(page)
    .locator(".ant-select-item-option")
    .filter({ has: page.locator(".ant-select-item-option-content", { hasText: /^普通选项$/ }) })
    .click();
  await expect(child).toHaveCount(0);
  await expect(parent.locator(":scope > .ant-select-content")).toHaveText("普通选项");
  expect(
    await page
      .locator(`#${id}`)
      .evaluate((node) => node.closest("[data-antgo-component=selectbox]")?.id),
  ).toBe(`${id}-root`);
  await uniqueLiveIDs(page);
  await healthy(page, errors);
});

test("Select public destroy removes prepared child listeners/popups/styles and double mount installs one child listener", async ({
  page,
}) => {
  const id = "select84-content",
    actual = requests(page, "single", id),
    errors = await open(page, "content");
  await selectionCheckbox(page, id).check();
  await show(page, id);
  const result = await page.evaluate(async (id) => {
    const parent = document.getElementById(`${id}-root`);
    const checkbox = parent?.querySelector<HTMLInputElement>(
      ".ant-select-content input[type=checkbox]",
    );
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!parent || !checkbox || !url) throw Error("missing prepared lifecycle fixture");
    const child = checkbox.closest<HTMLElement>('[data-antgo-component="checkbox"]');
    if (!child) throw Error("missing owned Checkbox");
    const owners = [
      parent.id,
      ...[...parent.querySelectorAll<HTMLElement>("[data-antgo-component]")].map((node) => node.id),
    ];
    const runtime = await import(url);
    await runtime.destroy(parent);
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    const afterDestroy = {
      childValue: child.dataset.antgoCheckboxWrapperChecked,
      popups: document.querySelectorAll(`[data-antgo-select-popup="${parent.id}"]`).length,
      styles: [
        ...document.head.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]"),
      ].filter((style) =>
        owners.some(
          (owner) =>
            style.dataset.antgoComponentStyle === owner ||
            style.dataset.antgoComponentStyle?.startsWith(`${owner}:`),
        ),
      ).length,
    };
    let calls = 0;
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this !== checkbox || type !== "change" || !listener)
        return original.call(this, type, listener, options);
      const wrapped: EventListener = (event) => {
        calls++;
        if (typeof listener === "function") listener.call(this, event);
        else listener.handleEvent(event);
      };
      return original.call(this, type, wrapped, options);
    };
    try {
      await runtime.mount(parent);
      await runtime.mount(parent);
    } finally {
      EventTarget.prototype.addEventListener = original;
    }
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    return {
      afterDestroy,
      calls,
      checked: checkbox.checked,
      declared: child.dataset.antgoCheckboxWrapperChecked,
    };
  }, id);
  expect(result).toEqual({
    afterDestroy: { childValue: "true", popups: 0, styles: 0 },
    calls: 1,
    checked: true,
    declared: "true",
  });
  await expect(selectionCheckbox(page, id)).toBeChecked();
  await show(page, id);
  await expect(optionCheckbox(page)).not.toBeChecked();
  expect(actual.events).toEqual([]);
  await uniqueLiveIDs(page);
  await healthy(page, errors);
});

test("Showcase Select adds an option inside the popup and closes when it is chosen", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/select?example=select-demo-custom-dropdown-menu",
  );
  const select = page.locator("#select-extend-root");
  const editor = page.getByPlaceholder("Please enter item");
  await select.click();
  await editor.fill("Sample option");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("");
  const choice = page.getByRole("button", { name: "Sample option" });
  await choice.click();
  await expect(select).toContainText("Sample option");
  await expect(editor).toBeHidden();
  await select.click();
  await expect(choice).toBeVisible();
  await healthy();
});

for (const name of ["select", "tree-select", "cascader"]) {
  test(`Showcase ${name} changes placement without resetting the control`, async ({ page }) => {
    const healthy = await openComponent(page, `/components/${name}?example=${name}-demo-placement`);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    const stage = page.locator(".demo-stage");
    const select = stage.locator(".ant-select");
    const node = await select.elementHandle();
    await stage.getByText("bottomRight", { exact: true }).click();
    await select.click({ position: { x: 10, y: 12 } });
    await expect(page.locator(".ant-select-dropdown:visible")).toHaveClass(
      /-placement-bottomRight/,
    );
    expect(await node.evaluate((el) => el.isConnected)).toBe(true);
    expect(posts).toEqual([]);
    await healthy();
  });
}

test("Showcase Select hides selected options and restores them after removal", async ({ page }) => {
  const healthy = await openComponent(page, "/components/select?example=select-demo-hide-selected");
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const select = page.locator(".demo-stage .ant-select");
  await select.click({ position: { x: 10, y: 12 } });
  const option = page.locator(".ant-select-item-option-content", { hasText: "Apples" });
  await option.click();
  await expect(option).toHaveCount(0);
  await select.locator(".ant-select-selection-item-remove").click();
  await expect(option).toBeVisible();
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase select resizes each field without remounting", async ({ page }) => {
  const healthy = await openComponent(page, "/components/select?example=select-demo-size");
  const stage = page.locator(".demo-stage");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const input = await stage.locator("input:visible").first().elementHandle();
  await stage.getByText("large", { exact: true }).click();
  await expect(stage.locator(".ant-select-lg")).toHaveCount(3);
  await stage.getByText("small", { exact: true }).click();
  await expect(stage.locator(".ant-select-sm")).toHaveCount(3);
  await expect(stage.locator(".ant-select-lg")).toHaveCount(0);
  expect(await input?.evaluate((n) => n.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});
