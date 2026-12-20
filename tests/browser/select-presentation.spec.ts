import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { sampleSelectStyle } from "./fixtures/select-style-sample";

type Profile = {
  name: string;
  multiple?: boolean;
  emptyOptions?: boolean;
  initialEmpty?: boolean;
  styled?: boolean;
  emptyStyle?: boolean;
  props?: Record<string, unknown>;
};
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  scrollX: number;
  scrollY: number;
  documentHeight: number;
  documentWidth: number;
  css: Record<string, string>;
};
type NativeWindow = Window & {
  select85Oracle: {
    mount(profile: Profile, env: Environment): void;
    host(env: Environment): void;
    refresh(): void;
  };
};
const profiles: Profile[] = [
  {
    name: "adornments",
    props: { prefix: "城市", suffixIcon: "↓", allowClear: { clearIcon: "×", label: "清空城市" } },
  },
  { name: "numeric", multiple: true, props: { maxTagCount: 2, maxTagTextLength: 6 } },
  { name: "responsive", multiple: true, props: { maxTagCount: "responsive" } },
  { name: "loading", props: { loading: true } },
  {
    name: "empty",
    emptyOptions: true,
    initialEmpty: true,
    props: { showSearch: true, placeholder: "搜索选项", allowClear: false },
  },
  {
    name: "styled",
    styled: true,
    props: {
      showSearch: true,
      popupMatchSelectWidth: 440,
      popupClassName: "select85-popup",
      popupStyle: { "background-color": "rgb(250, 252, 255)" },
      styles: { popup: { listItem: { color: "rgb(20, 50, 100)" } } },
    },
  },
  { name: "suffix-null", props: { suffixIcon: null } },
  { name: "suffix-dynamic", props: { showSearch: true } },
  { name: "suffix-dynamic-loading", props: { showSearch: true, loading: true } },
  { name: "suffix-provider", props: { showSearch: true } },
  { name: "suffix-false", props: { suffixIcon: false, loading: true } },
  { name: "suffix-zero", props: { suffixIcon: 0 } },
  { name: "arrow-hidden", props: { showArrow: false } },
  { name: "suffix-null-arrow", props: { suffixIcon: null, showArrow: true } },
  { name: "loading-custom", props: { loading: true, loadingIcon: "WAIT" } },
  { name: "search-custom", props: { showSearch: { searchIcon: "FIND" } } },
  { name: "clear-object", props: { allowClear: {} } },
  { name: "clear-zero", props: { allowClear: { clearIcon: 0, label: "" } } },
  { name: "empty-null", emptyOptions: true, props: { notFoundContent: null } },
  { name: "empty-zero", emptyOptions: true, props: { notFoundContent: 0 } },
  {
    name: "empty-custom",
    emptyOptions: true,
    props: { notFoundContent: { $tag: "strong", text: "没有匹配项" } },
  },
  { name: "style-empty", emptyStyle: true },
  { name: "width-false", props: { popupMatchSelectWidth: false } },
  { name: "width-zero", props: { popupMatchSelectWidth: 0 } },
  { name: "prefix-zero", props: { prefix: 0 } },
  { name: "tags-zero", multiple: true, props: { maxTagCount: 0 } },
  { name: "tags-negative", multiple: true, props: { maxTagCount: -1, maxTagTextLength: -1 } },
  { name: "tags-fraction", multiple: true, props: { maxTagCount: 1.5, maxTagPlaceholder: 0 } },
  {
    name: "tags-placeholder",
    multiple: true,
    props: { maxTagCount: 1, maxTagPlaceholder: { $tag: "strong", text: "其余选项" } },
  },
  {
    name: "tags-icons",
    multiple: true,
    props: { removeIcon: "REMOVE", menuItemSelectedIcon: "YES" },
  },
  {
    name: "tags-icons-null",
    multiple: true,
    props: { removeIcon: null, menuItemSelectedIcon: null },
  },
  { name: "tags-icons-zero", multiple: true, props: { removeIcon: 0, menuItemSelectedIcon: 0 } },
  {
    name: "prefix-child",
    props: { prefix: { $checkbox: "Go 前缀", id: "select85-prefix-checkbox" } },
  },
  { name: "tags-utf16", multiple: true, props: { maxTagTextLength: 6 } },
];
const getProfile = (name: string) => {
  const profile = profiles.find((value) => value.name === name);
  if (!profile) throw Error(`missing independent presentation profile ${name}`);
  return profile;
};
const idOf = (profile: Profile) => `select85-${profile.name}`;

// Only props/opaque finite Go content are mapped here. Layout, icon defaults,
// overflow, filtering and all DOM/CSS are produced by the locked native Select.
const factory = `
const h=React.createElement;
const names=['a','b','c','d','e','f'];
const labels=['Alpha extended','Beta','中文标签','Delta','Emoji😀Label','Foxtrot'];
function node(value){
 if(Array.isArray(value))return value.map(node);
 if(value&&typeof value==='object'){
  if(value.$tag)return h(value.$tag,null,value.text);
  if(value.$checkbox)return h(Checkbox,{id:value.id},value.$checkbox);
  return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,node(item)]));
 }
 return value;
}
function dynamicSuffix({loading,searchValue,open,focused,showSearch}){
 if(loading)return 'WAIT';
 if(searchValue==='hide')return null;
 if(searchValue)return 0;
 if(open)return 'OPEN';
 if(focused)return 'FOCUS';
 if(showSearch)return 'READY';
 return null;
}
function nativeProps(profile){
 const options=profile.emptyOptions?[]:names.map((value,index)=>({value,label:labels[index]}));
 if(profile.styled)Object.assign(options[0],{className:'select85-option',style:{color:'rgb(120, 32, 90)','font-weight':'600',visibility:'visible'}});
 if(profile.emptyStyle)options[0].style={};
 return {id:'select85-'+profile.name,options,defaultValue:profile.initialEmpty?undefined:profile.multiple?names:'a',mode:profile.multiple?'multiple':undefined,allowClear:true,style:{width:'320px',maxWidth:'100%'},...node(profile.props||{}),
   // AntGo renders the stock SVG when the remove slot is null.
   ...(profile.props?.removeIcon===null?{removeIcon:h(CloseOutlined)}:{}),...(profile.name.startsWith('suffix-dynamic')?{suffix:dynamicSuffix}:{})};
}
function view(profile){return h(ConfigProvider,{locale:zhCN,select:profile.name==='suffix-provider'?{suffix:dynamicSuffix}:undefined,theme:{hashed:false,cssVar:{prefix:'ant',key:'select85-native'}}},h(Select,nativeProps(profile)));}
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["@rc-component/select", "1.12.1"],
    ["@rc-component/overflow", "1.0.1"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import {CloseOutlined} from '@ant-design/icons';import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Select,Checkbox,ConfigProvider} from 'antd';import zhCN from 'antd/locale/zh_CN';
${factory}
let root,currentProfile;
function host(env){
 const holder=document.getElementById('holder');
 const box=()=>{const r=holder.getBoundingClientRect();return[r.x+scrollX,r.y+scrollY,r.width,r.height];};
 const before=box();
 document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';holder.style.cssText='';for(const [key,value] of Object.entries(env.css))holder.style.setProperty(key,value);Object.assign(holder.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);
 const after=box();
 // Only the oracle host is moved by this harness. Notify native rc-trigger of
 // that external geometry change; the real Go page receives no resize signal.
 if(root&&before.some((value,index)=>value!==after[index]))dispatchEvent(new Event('resize'));
}
globalThis.select85Oracle={host,refresh(){if(!root||!currentProfile)throw Error('missing stable native root');flushSync(()=>root.render(view(currentProfile)));},mount(profile,env){currentProfile=profile;host(env);root??=createRoot(document.getElementById('holder'));flushSync(()=>root.render(view(profile)));}};
`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing pinned presentation oracle");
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
async function frames(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}
async function settle(page: Page) {
  await frames(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-select,.ant-select-dropdown")]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
  // Observe each side independently after its real RO/microtask/channel work.
  // Never poll Go/native equality or replace a transient mismatch with a retry.
  await page.evaluate(async () => {
    let previous = "",
      stable = 0;
    for (let frame = 0; frame < 40; frame++) {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => {
            channel.port1.close();
            channel.port2.close();
            resolve();
          };
          channel.port2.postMessage(null);
        }),
      );
      const signature = JSON.stringify(
        [
          ...document.querySelectorAll(
            ".ant-select,.ant-select-content,.ant-select-content-item,.ant-select-dropdown,.ant-select-item-option",
          ),
        ].map((node) => {
          const rect = node.getBoundingClientRect(),
            style = getComputedStyle(node);
          return [
            node.className,
            node.textContent,
            node.getAttribute("aria-hidden"),
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            style.opacity,
            style.visibility,
            style.position,
            style.order,
            style.insetInlineStart,
          ];
        }),
      );
      const moving = [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].some(
        (node) =>
          node
            .getAnimations({ subtree: true })
            .some(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ),
      );
      stable = signature === previous && !moving ? stable + 1 : 0;
      if (stable >= 3) return;
      previous = signature;
    }
    throw Error("presentation layout did not reach three stable rendered frames");
  });
}
async function open(page: Page, profile?: string) {
  const errors = health(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    (globalThis as unknown as { select85CSP: string[] }).select85CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const query = new URLSearchParams({ fixture: "presentation", csp: "strict" });
  if (profile) query.set("example", profile);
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
    await page.evaluate(() => {
      const script = document.getElementById("antgo-config");
      if (!(script instanceof HTMLScriptElement) || !script.nonce)
        throw Error("missing real page nonce");
      return {
        csp: (globalThis as unknown as { select85CSP: string[] }).select85CSP,
        inline: document.querySelectorAll("[style]").length,
        wrongNonce: [...document.querySelectorAll("style")]
          .filter((node) => node.nonce !== script.nonce)
          .map((node) => node.id),
      };
    }),
  ).toEqual({ csp: [], inline: 0, wrongNonce: [] });
}
function root(page: Page, profile: Profile) {
  return page.locator(".ant-select").filter({ has: page.locator(`#${idOf(profile)}`) });
}
async function environment(page: Page, profile: Profile): Promise<Environment> {
  const node = root(page, profile);
  await node.scrollIntoViewIfNeeded();
  return node.evaluate((node) => {
    const parent = node.parentElement;
    if (!parent) throw Error("missing presentation host");
    const css = getComputedStyle(parent),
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
      ...[...css].filter((name) => name.startsWith("--") && !name.startsWith("--ant-")),
    ];
    return {
      x: rect.x + scrollX,
      y: rect.y + scrollY,
      width: rect.width,
      lang: document.documentElement.lang,
      scrollX,
      scrollY,
      documentHeight: document.documentElement.scrollHeight,
      documentWidth: document.documentElement.scrollWidth,
      css: Object.fromEntries(names.map((name) => [name, css.getPropertyValue(name)])),
    };
  });
}
async function native(page: Page, profile: Profile, env: Environment) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body><button id="outside">Outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, env }) => (window as unknown as NativeWindow).select85Oracle.mount(profile, env),
    { profile, env },
  );
  await settle(page);
  return errors;
}
async function pauseInfinite(page: Page) {
  await page.evaluate(async () => {
    const animations = [
      ...new Set(
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].flatMap((node) =>
          node.getAnimations({ subtree: true }),
        ),
      ),
    ].filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity);
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 0;
    }
    await Promise.all(animations.map((animation) => animation.ready));
  });
  await frames(page);
}
async function state(page: Page, profile: Profile, nativeOnly = false) {
  return page.locator(`#${idOf(profile)}`).evaluate((input, nativeOnly) => {
    const root = input.closest(".ant-select"),
      content = root?.querySelector(".ant-select-content");
    if (!root || !content || !(input instanceof HTMLInputElement))
      throw Error("missing presentation state");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (node) => nativeOnly || node.dataset.antgoSelectPopup === root.id,
    );
    const read = (node: Element | null) =>
      node
        ? { tag: node.tagName, text: node.textContent, title: node.getAttribute("title") }
        : null;
    const wrappers = [...content.querySelectorAll(":scope > .ant-select-content-item")];
    return {
      search: input.value,
      readOnly: input.readOnly,
      expanded: input.getAttribute("aria-expanded"),
      contentText: content.textContent,
      contentValue: read(content.querySelector(".ant-select-content-value")),
      hasOptionStyle: content.classList.contains("ant-select-content-has-option-style"),
      prefix: read(root.querySelector(".ant-select-prefix")),
      suffix: read(root.querySelector(".ant-select-suffix")),
      clear: root.querySelector(".ant-select-clear")
        ? {
            ...read(root.querySelector(".ant-select-clear")),
            label: root.querySelector(".ant-select-clear")?.getAttribute("aria-label"),
          }
        : null,
      items: wrappers.map((node) => ({
        rest: node.classList.contains("ant-select-content-item-rest"),
        suffix: node.classList.contains("ant-select-content-item-suffix"),
        prefix: node.classList.contains("ant-select-content-item-prefix"),
        hidden: node.getAttribute("aria-hidden"),
        text: node.textContent,
        title: node.querySelector(".ant-select-selection-item")?.getAttribute("title"),
      })),
      empty: popup?.querySelector(".ant-select-item-empty")?.textContent ?? null,
      options: popup
        ? [...popup.querySelectorAll(".ant-select-item-option")].map((node) => ({
            text: node.querySelector(".ant-select-item-option-content")?.textContent,
            selected: node.classList.contains("ant-select-item-option-selected"),
            state: read(node.querySelector(".ant-select-item-option-state")),
          }))
        : [],
    };
  }, nativeOnly);
}
async function completeStyleView(page: Page, profile: Profile, nativeOnly: boolean) {
  return sampleSelectStyle(page.locator(`#${idOf(profile)}`), nativeOnly, "presentation");
}
async function compare(page: Page, oracle: Page, profile: Profile, stage: string) {
  // Match document coordinates and the real scroll range, not just the root's
  // viewport rect. Otherwise a later audit row creates a false popup.top diff.
  const env = await environment(page, profile);
  await oracle.evaluate((env) => (window as unknown as NativeWindow).select85Oracle.host(env), env);
  await Promise.all([settle(page), settle(oracle)]);
  const coordinates = async (target: Page) => target.evaluate(() => ({ scrollX, scrollY }));
  expect(await coordinates(oracle)).toEqual(await coordinates(page));
  await Promise.all([pauseInfinite(page), pauseInfinite(oracle)]);
  const actual = {
      state: await state(page, profile),
      style: await completeStyleView(page, profile, false),
    },
    expected = {
      state: await state(oracle, profile, true),
      style: await completeStyleView(oracle, profile, true),
    };
  if (!isDeepStrictEqual(actual, expected)) {
    const output = test.info().outputPath(`${profile.name}-${stage}-raw.json`);
    await writeFile(
      output,
      JSON.stringify(
        {
          actual,
          expected,
          coordinates: {
            go: await coordinates(page),
            native: await coordinates(oracle),
            host: env,
          },
        },
        null,
        2,
      ),
    );
    await test
      .info()
      .attach(`${profile.name}-${stage}-raw`, { path: output, contentType: "application/json" });
  }
  expect(actual).toEqual(expected);
}

for (const profile of profiles) {
  test(`Select presentation ${profile.name} retains native full CSS, pseudos, rect and slot structure`, async ({
    page,
    context,
  }) => {
    const errors = await open(page),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, "initial");
      if (page.viewportSize()?.width === 1440)
        expect(
          await root(page, profile).evaluate((node) => node.getBoundingClientRect().width),
        ).toBe(320);
      for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).click();
      await compare(page, oracle, profile, "opened");
      if (profile.name === "suffix-dynamic" || profile.name === "suffix-provider") {
        for (const query of ["a", "hide", ""]) {
          for (const target of [page, oracle])
            await target.locator(`#${idOf(profile)}`).fill(query);
          await compare(page, oracle, profile, `suffix-${query || "empty"}`);
        }
        for (const target of [page, oracle]) {
          const input = target.locator(`#${idOf(profile)}`);
          await input.press("Escape");
          await expect(root(target, profile).locator(".ant-select-suffix")).toHaveText("FOCUS");
          await input.blur();
          await expect(root(target, profile).locator(".ant-select-suffix")).toHaveText("READY");
        }
        await compare(page, oracle, profile, "blurred");
      }
      if (profile.name === "styled") {
        for (const target of [page, oracle]) {
          await expect(target.locator(".ant-select-dropdown:visible")).toHaveCSS(
            "background-color",
            "rgb(250, 252, 255)",
          );
          await expect(target.locator(".ant-select-dropdown:visible .select85-option")).toHaveCSS(
            "color",
            "rgb(120, 32, 90)",
          );
          await expect(
            target
              .locator(".ant-select-dropdown:visible .ant-select-item-option")
              .filter({ hasText: /^Beta$/ }),
          ).toHaveCSS("color", "rgb(20, 50, 100)");
        }
        for (const query of ["a", "b", ""]) {
          for (const target of [page, oracle])
            await target.locator(`#${idOf(profile)}`).fill(query);
          await compare(page, oracle, profile, `search-${query || "cleared"}`);
        }
      }
      if (await root(page, profile).locator(".ant-select-clear").count()) {
        for (const target of [page, oracle]) {
          await root(target, profile).locator(".ant-select-clear").click();
          await expect(root(target, profile).locator(".ant-select-clear")).toHaveCount(0);
        }
        await compare(page, oracle, profile, "real-clear");
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

function nativeSSR(profile: Profile): string {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  const React = require("react"),
    { Select, Checkbox, ConfigProvider } = require("antd");
  const locale = require("antd/locale/zh_CN");
  const element = new Function(
    "React",
    "CloseOutlined",
    "Select",
    "Checkbox",
    "ConfigProvider",
    "zhCN",
    "profile",
    `${factory};return view(profile);`,
  )(
    React,
    require("@ant-design/icons").CloseOutlined,
    Select,
    Checkbox,
    ConfigProvider,
    locale.default ?? locale,
    profile,
  );
  const html = require("react-dom/server").renderToString(element);
  // A real Node HTTP response encodes its UTF-16 string as UTF-8. This retains
  // the SSR scalar boundary independently of the later DOM's UTF-16 text nodes.
  return Buffer.from(html, "utf8").toString("utf8");
}

test("Select presentation SSR preserves native structure, responsive unknown width and UTF-8 surrogate boundary", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw Error("missing QA base URL");
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage(),
    oracle = await context.newPage();
  try {
    const response = await page.goto("/components/select?fixture=presentation&csp=strict");
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
    for (const profile of profiles) {
      // No Go HTML is re-parsed in a live page with a different CSP nonce.
      await oracle.setContent(
        `<!doctype html><html lang="zh-CN"><body>${nativeSSR(profile)}</body></html>`,
      );
      const actual = await state(page, profile),
        expected = await state(oracle, profile, true);
      if (!isDeepStrictEqual(actual, expected)) {
        const output = test.info().outputPath(`${profile.name}-ssr-raw.json`);
        await writeFile(output, JSON.stringify({ actual, expected }, null, 2));
        await test
          .info()
          .attach(`${profile.name}-ssr-raw`, { path: output, contentType: "application/json" });
      }
      expect.soft(actual, profile.name).toEqual(expected);
      if (profile.name === "tags-utf16") expect(actual.contentText).toContain("Emoji�...");
      if (profile.name === "responsive")
        expect(
          actual.items.filter((item) => !item.rest && !item.prefix && !item.suffix),
        ).toHaveLength(0);
    }
  } finally {
    await context.close();
  }
});

async function choose(page: Page, profile: Profile, label: string) {
  const input = page.locator(`#${idOf(profile)}`);
  if ((await input.getAttribute("aria-expanded")) !== "true") await input.click();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await settle(page);
  await page
    .locator(".ant-select-dropdown:visible .ant-select-item-option")
    .filter({
      has: page.locator(".ant-select-item-option-content", { hasText: new RegExp(`^${label}$`) }),
    })
    .click();
  await settle(page);
}

test("Select numeric hidden values remain selected; real remove, search and clear follow native", async ({
  page,
  context,
}) => {
  const profile = getProfile("numeric"),
    errors = await open(page),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await compare(page, oracle, profile, "numeric-start");
    for (const target of [page, oracle])
      await root(target, profile).locator(".ant-select-selection-item-remove").first().click();
    await compare(page, oracle, profile, "removed-visible");
    for (const target of [page, oracle]) {
      await target.locator(`#${idOf(profile)}`).fill("f");
      await settle(target);
      await expect(
        target.locator(".ant-select-dropdown:visible .ant-select-item-option-selected"),
      ).toHaveCount(1);
    }
    await compare(page, oracle, profile, "hidden-value-filter");
    for (const target of [page, oracle]) {
      await root(target, profile).locator(".ant-select-clear").click();
      await expect(root(target, profile).locator(".ant-select-clear")).toHaveCount(0);
    }
    await compare(page, oracle, profile, "cleared-all");
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

async function physicalHidden(page: Page, profile: Profile, hidden: boolean, isNative: boolean) {
  await root(page, profile).evaluate(
    (node, { hidden, isNative }) => {
      if (!node.parentElement) throw Error("missing physical Select host");
      let sheet = document.getElementById("select85-test-hidden");
      if (!sheet) {
        const style = document.createElement("style");
        style.id = "select85-test-hidden";
        if (!isNative) {
          const config = document.getElementById("antgo-config");
          if (!(config instanceof HTMLScriptElement) || !config.nonce)
            throw Error("missing real hiding nonce");
          style.nonce = config.nonce;
        }
        style.textContent = "[data-select85-physical-hidden]{display:none!important}";
        document.head.append(style);
        sheet = style;
      }
      node.parentElement.toggleAttribute("data-select85-physical-hidden", hidden);
    },
    { hidden, isNative },
  );
}

test("Select responsive measurements retain native history through container resize, hidden and viewport changes", async ({
  page,
  context,
}) => {
  const profile = getProfile("responsive"),
    errors = await open(page, profile.name),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    await page.locator(`#${idOf(profile)}-root`).evaluate((node) => {
      const host = node.parentElement,
        config = document.getElementById("antgo-config");
      if (!host || !(config instanceof HTMLScriptElement))
        throw Error("missing resize container/nonce");
      host.dataset.select85Resize = "host";
      const style = document.createElement("style");
      style.id = "select85-test-resize";
      style.nonce = config.nonce;
      document.head.append(style);
    });
    for (const width of [320, 240, 140, 70, 260, 320]) {
      await page.evaluate((width) => {
        const style = document.getElementById("select85-test-resize");
        if (!style) throw Error("missing resize sheet");
        style.textContent = `[data-select85-resize="host"]{width:${width}px!important;max-width:100%!important;}`;
      }, width);
      await settle(page);
      await oracle.evaluate(
        (env) => (window as unknown as NativeWindow).select85Oracle.host(env),
        await environment(page, profile),
      );
      await compare(page, oracle, profile, `width-${width}`);
    }
    for (const target of [page, oracle]) {
      await physicalHidden(target, profile, true, target === oracle);
      expect(
        await root(target, profile).evaluate((node) => node.getBoundingClientRect().width),
      ).toBe(0);
    }
    await frames(page);
    await frames(oracle);
    for (const target of [page, oracle])
      await physicalHidden(target, profile, false, target === oracle);
    await compare(page, oracle, profile, "shown-history");
    for (const width of [390, 900, 390]) {
      await Promise.all([page, oracle].map((side) => side.setViewportSize({ width, height: 844 })));
      await settle(page);
      await oracle.evaluate(
        (env) => (window as unknown as NativeWindow).select85Oracle.host(env),
        await environment(page, profile),
      );
      await compare(page, oracle, profile, `viewport-${width}`);
    }
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select loading default glyph spins naturally before same-time full-style sampling", async ({
  page,
  context,
}) => {
  const profile = getProfile("loading"),
    errors = await open(page),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) {
      const motion = await root(target, profile).evaluate(async (node) => {
        const animations = node
          .getAnimations({ subtree: true })
          .filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity);
        await Promise.all(animations.map((animation) => animation.ready));
        const before = animations.map((animation) => animation.currentTime);
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        return animations.map((animation, index) => ({
          before: before[index],
          after: animation.currentTime,
          duration: animation.effect?.getTiming().duration,
          easing: animation.effect?.getTiming().easing,
          playState: animation.playState,
        }));
      });
      expect(motion).toHaveLength(1);
      for (const item of motion) {
        expect(typeof item.before).toBe("number");
        expect(typeof item.after).toBe("number");
        expect(item.after as number).toBeGreaterThan(item.before as number);
        expect(item.duration).toBe(1000);
        expect(item.easing).toBe("linear");
        expect(item.playState).toBe("running");
      }
    }
    await compare(page, oracle, profile, "loading-at-zero");
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select prefix owned Checkbox survives open/close, physical hiding and unrelated public model notifications", async ({
  page,
  context,
}) => {
  const profile = getProfile("prefix-child"),
    errors = await open(page),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) {
      await target.locator("#select85-prefix-checkbox").check();
      await target
        .locator("#select85-prefix-checkbox")
        .evaluate(
          (node) =>
            ((globalThis as unknown as { select85PrefixNode: Element }).select85PrefixNode = node),
        );
      await target.locator(`#${idOf(profile)}`).press("ArrowDown");
      await target.locator(`#${idOf(profile)}`).press("Escape");
      await expect(target.locator(`#${idOf(profile)}`)).toHaveAttribute("aria-expanded", "false");
      await settle(target);
      await physicalHidden(target, profile, true, target === oracle);
      expect(
        await root(target, profile).evaluate((node) => node.getBoundingClientRect().width),
      ).toBe(0);
      await frames(target);
      await physicalHidden(target, profile, false, target === oracle);
      await expect(target.locator("#select85-prefix-checkbox")).toBeChecked();
      expect(
        await target
          .locator("#select85-prefix-checkbox")
          .evaluate(
            (node) =>
              node ===
              (globalThis as unknown as { select85PrefixNode: Element }).select85PrefixNode,
          ),
      ).toBe(true);
    }
    await page.locator("#select85-model-tick").check();
    await oracle.locator("#outside").click();
    await oracle.evaluate(() => (window as unknown as NativeWindow).select85Oracle.refresh());
    await expect(page.locator("#select85-prefix-checkbox")).toBeChecked();
    expect(
      await page
        .locator("#select85-prefix-checkbox")
        .evaluate(
          (node) =>
            node === (globalThis as unknown as { select85PrefixNode: Element }).select85PrefixNode,
        ),
    ).toBe(true);
    await compare(page, oracle, profile, "prefix-retained");
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select prefix public destroy releases its owned slot and double mount installs one Checkbox change listener", async ({
  page,
}) => {
  const profile = getProfile("prefix-child"),
    errors = await open(page);
  await page.locator("#select85-prefix-checkbox").check();
  await page.locator(`#${idOf(profile)}`).click();
  await settle(page);
  const result = await page.evaluate(async (id) => {
    const parent = document.getElementById(`${id}-root`),
      checkbox = parent?.querySelector<HTMLInputElement>("#select85-prefix-checkbox"),
      url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    const child = checkbox?.closest<HTMLElement>('[data-antgo-component="checkbox"]');
    if (!parent || !checkbox || !child || !url)
      throw Error("missing public prefix lifecycle fixture");
    const owners = [
      parent.id,
      ...[...parent.querySelectorAll<HTMLElement>("[data-antgo-component]")].map((node) => node.id),
    ];
    const runtime = await import(url);
    await runtime.destroy(parent);
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    const afterDestroy = {
      declared: child.dataset.antgoCheckboxWrapperChecked,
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
      if (
        !(this instanceof HTMLInputElement) ||
        this.id !== "select85-prefix-checkbox" ||
        type !== "change" ||
        !listener
      )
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
    const live = parent.querySelector<HTMLInputElement>("#select85-prefix-checkbox"),
      liveChild = live?.closest<HTMLElement>('[data-antgo-component="checkbox"]');
    if (!live || !liveChild) throw Error("missing remounted prefix");
    live.checked = true;
    live.dispatchEvent(new Event("change", { bubbles: true }));
    return {
      afterDestroy,
      calls,
      checked: live.checked,
      declared: liveChild.dataset.antgoCheckboxWrapperChecked,
    };
  }, idOf(profile));
  expect(result).toEqual({
    afterDestroy: { declared: "true", popups: 0, styles: 0 },
    calls: 1,
    checked: true,
    declared: "true",
  });
  await expect(page.locator("#select85-prefix-checkbox")).toBeChecked();
  await choose(page, profile, "Beta");
  await expect(root(page, profile).locator(".ant-select-content")).toHaveText("Beta");
  await healthy(page, errors);
});

test("Select local paint failure restores its original prefix Checkbox and full DOM/styles before a successful retry", async ({
  page,
  context,
}) => {
  const profile = getProfile("prefix-child"),
    errors = await open(page),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) await target.locator("#select85-prefix-checkbox").check();
    const input = page.locator(`#${idOf(profile)}`);
    if ((await input.getAttribute("aria-expanded")) !== "true") await input.click();
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await settle(page);
    await page
      .locator(".ant-select-dropdown:visible .ant-select-item-option")
      .filter({ hasText: /^Beta$/ })
      .hover();
    const before = await root(page, profile).evaluate((node) => {
      const child = node.querySelector("#select85-prefix-checkbox");
      if (!child) throw Error("missing prefix");
      (globalThis as unknown as { select85PrefixNode: Element }).select85PrefixNode = child;
      return {
        html: node.outerHTML,
        styles: [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
          id: style.id,
          text: style.textContent,
          rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
        })),
      };
    });
    await page.evaluate((id) => {
      const content = document.getElementById(`${id}-root`)?.querySelector(".ant-select-content"),
        descriptor = Object.getOwnPropertyDescriptor(CharacterData.prototype, "data");
      if (!content || !descriptor?.set) throw Error("missing real scalar data writer");
      const state = { hits: 0 };
      (globalThis as unknown as { select85PaintFault: typeof state }).select85PaintFault = state;
      Object.defineProperty(CharacterData.prototype, "data", {
        ...descriptor,
        set(value: string) {
          if (this instanceof Text && this.parentElement === content && value === "Beta") {
            Object.defineProperty(CharacterData.prototype, "data", descriptor);
            state.hits++;
            throw Error("select85 scalar data fault");
          }
          descriptor.set?.call(this, value);
        },
      });
    }, idOf(profile));
    await page
      .locator(".ant-select-dropdown:visible .ant-select-item-option")
      .filter({ hasText: /^Beta$/ })
      .click();
    await settle(page);
    await expect
      .poll(() => errors.filter((value) => value.includes("select85 scalar data fault")).length)
      .toBeGreaterThan(0);
    expect(
      await page.evaluate(
        () =>
          (globalThis as unknown as { select85PaintFault: { hits: number } }).select85PaintFault
            .hits,
      ),
    ).toBe(1);
    expect(await root(page, profile).evaluate((node) => node.outerHTML)).toBe(before.html);
    expect(
      await page.evaluate(() =>
        [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
          id: style.id,
          text: style.textContent,
          rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
        })),
      ),
    ).toEqual(before.styles);
    await expect(page.locator("#select85-prefix-checkbox")).toBeChecked();
    expect(
      await page
        .locator("#select85-prefix-checkbox")
        .evaluate(
          (node) =>
            node === (globalThis as unknown as { select85PrefixNode: Element }).select85PrefixNode,
        ),
    ).toBe(true);
    await choose(page, profile, "Beta");
    await choose(oracle, profile, "Beta");
    await compare(page, oracle, profile, "paint-retry");
    expect(errors.every((value) => value.includes("select85 scalar data fault"))).toBe(true);
    await healthy(page, [], nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select presentation mobile responsive tags and custom clear use real taps without horizontal overflow", {
  tag: "@chromium-only",
}, async ({ browser, baseURL }) => {
  if (!baseURL) throw Error("missing QA base URL");
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    baseURL,
  });
  const page = await context.newPage(),
    oracle = await context.newPage();
  try {
    const profile = getProfile("adornments"),
      errors = await open(page),
      nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).tap();
    await compare(page, oracle, profile, "touch-open");
    for (const target of [page, oracle])
      await root(target, profile).locator(".ant-select-clear").tap();
    for (const target of [page, oracle])
      await expect(root(target, profile).locator(".ant-select-clear")).toHaveCount(0);
    await compare(page, oracle, profile, "touch-clear");
    for (const target of [page, oracle]) {
      await target.locator(`#${idOf(profile)}`).press("Escape");
      await expect(target.locator(`#${idOf(profile)}`)).toHaveAttribute("aria-expanded", "false");
    }
    const responsive = getProfile("responsive"),
      responsiveOracle = await context.newPage();
    try {
      const responsiveErrors = await native(
        responsiveOracle,
        responsive,
        await environment(page, responsive),
      );
      await compare(page, responsiveOracle, responsive, "touch-responsive-initial");
      for (const target of [page, responsiveOracle]) {
        await target.locator(`#${idOf(responsive)}`).tap();
        await settle(target);
        await target
          .locator(".ant-select-dropdown:visible .ant-select-item-option")
          .filter({ hasText: /^Foxtrot$/ })
          .tap();
        await expect(
          target
            .locator(".ant-select-dropdown:visible .ant-select-item-option-selected")
            .filter({ hasText: /^Foxtrot$/ }),
        ).toHaveCount(0);
      }
      await compare(page, responsiveOracle, responsive, "touch-responsive-remove");
      await healthy(page, errors, responsiveErrors);
    } finally {
      await responsiveOracle.close();
    }
    const size = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      scale: visualViewport?.scale,
    }));
    expect(size.client).toBe(390);
    expect(size.scroll).toBeLessThanOrEqual(390);
    expect(size.scale).toBe(1);
    await healthy(page, errors, nativeErrors);
  } finally {
    await context.close();
  }
});
