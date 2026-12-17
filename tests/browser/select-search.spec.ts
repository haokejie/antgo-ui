import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile =
  | "empty-object"
  | "legacy-override"
  | "filter-sort"
  | "group-match"
  | "search-sort"
  | "tags-sort"
  | "provider-object"
  | "provider-local-bool"
  | "controlled"
  | "multiple-retain"
  | "legacy-false";
const profiles: Profile[] = [
  "empty-object",
  "legacy-override",
  "filter-sort",
  "group-match",
  "search-sort",
  "tags-sort",
  "provider-object",
  "provider-local-bool",
  "controlled",
  "multiple-retain",
  "legacy-false",
];
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  documentHeight: number;
  scrollX: number;
  scrollY: number;
  css: Record<string, string>;
};
type Callback = { kind: string; data: unknown };
type OracleWindow = Window & {
  select87Oracle: {
    events: Callback[];
    mount(profile: Profile, environment: Environment): void;
    host(environment: Environment): void;
    refresh(): void;
  };
};
const idOf = (profile: Profile) => `select87-${profile}`;
const factory = `
const h=React.createElement,events=[];
const choices=[{label:'Group',title:'group',options:[{value:'b',label:'Beta',title:'2'},{value:'a',label:'Alpha',title:'1'},{value:'d',label:'Disabled',disabled:true,title:'4'}]},{value:'z',label:'Zulu',title:'0'},{value:'e',label:'Echo',title:'3'}];
const record=(kind,value,option)=>{
 if(kind==='search'||kind==='legacy-search'){events.push({kind,data:{search:value}});return;}
 if(kind==='clear'){events.push({kind,data:{}});return;}
 events.push({kind,data:{value:kind==='change'?(value===undefined?null:value):computedValue(value),option:computedValue(option)}});
};
const labelFilter=(query,option)=>String(option.label).toLowerCase().includes(query.toLowerCase());
const titleSort=(a,b)=>Number(a.title??'')-Number(b.title??'');
function view(profile){
 const p={id:'select87-'+profile,options:choices,virtual:false,placeholder:'输入文字搜索',style:{width:'320px',maxWidth:'100%'},allowClear:true,onSearch:value=>record('search',value),onChange:(value,option)=>record('change',value,option),onSelect:(value,option)=>record('select',value,option),onClear:()=>record('clear')};
 let provider={};
 switch(profile){
 case 'empty-object':p.showSearch={};break;
 case 'legacy-override':Object.assign(p,{searchValue:'legacy',filterOption:false,filterSort:(a,b)=>titleSort(a,b)*-1,optionFilterProp:['value'],autoClearSearchValue:true,onSearch:value=>record('legacy-search',value),showSearch:{searchValue:'a',filterOption:true,filterSort:titleSort,optionFilterProp:['label'],autoClearSearchValue:false,onSearch:value=>record('search',value)}});break;
 case 'filter-sort':p.showSearch={filterOption:(query,option)=>'options' in option?false:labelFilter(query,option),filterSort:titleSort};break;
 case 'group-match':p.showSearch={filterOption:labelFilter};break;
 case 'search-sort':p.showSearch={filterOption:false,filterSort:(a,b,info)=>titleSort(a,b)*(info.searchValue==='reverse'?-1:1)};break;
 case 'tags-sort':Object.assign(p,{mode:'tags',tokenSeparators:[','],showSearch:{filterOption:false,filterSort:(a,b)=>String(a.label).length-String(b.label).length}});break;
 case 'provider-object':p.onSearch=value=>record('legacy-search',value);provider={select:{showSearch:{optionFilterProp:['label'],searchIcon:'FIND',onSearch:value=>record('search',value)}}};break;
 case 'provider-local-bool':provider={select:{showSearch:{optionFilterProp:['label'],searchIcon:'FIND'}}};p.showSearch=true;break;
 case 'controlled':p.showSearch={searchValue:'a',optionFilterProp:['label']};break;
 case 'multiple-retain':Object.assign(p,{mode:'multiple',showSearch:{autoClearSearchValue:false,optionFilterProp:['label']}});break;
 case 'legacy-false':Object.assign(p,{showSearch:false,searchValue:'a'});break;
 }
 return h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'select87-native'}}},h(ConfigProvider,provider,h(Select,p)));
}
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
    ["@rc-component/select", "1.12.1"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Select,ConfigProvider} from 'antd';import zhCN from 'antd/locale/zh_CN';import {computedValue} from '../../internal/browser/shared/computed.ts';
${factory}
let root,current;
function host(env){const holder=document.getElementById('holder');document.documentElement.lang=env.lang;document.body.style.minHeight=env.documentHeight+'px';Object.assign(holder.style,env.css,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});scrollTo(env.scrollX,env.scrollY);}
globalThis.select87Oracle={events,host,mount(profile,env){current=profile;host(env);root??=createRoot(document.getElementById('holder'));flushSync(()=>root.render(view(profile)));},refresh(){flushSync(()=>root.render(view(current)));}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing locked Select search oracle");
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
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].some((node) =>
          node
            .getAnimations({ subtree: true })
            .some(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ),
        ),
      ),
    )
    .toBe(false);
}
function root(page: Page, profile: Profile) {
  return page.locator(".ant-select").filter({ has: page.locator(`#${idOf(profile)}`) });
}
function popup(page: Page) {
  return page.locator(".ant-select-dropdown:visible");
}
async function open(page: Page, profile: Profile) {
  const errors = health(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    (globalThis as unknown as { select87CSP: string[] }).select87CSP = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
    );
  });
  const response = await page.goto(`/audit/select-search?profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle(/Select/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(root(page, profile)).toHaveCount(1);
  await settle(page);
  return errors;
}
async function healthy(page: Page, errors: string[], nativeErrors: string[] = []) {
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const config = document.getElementById("antgo-config");
      if (!(config instanceof HTMLScriptElement) || !config.nonce)
        throw Error("missing page nonce");
      return {
        csp: (globalThis as unknown as { select87CSP: string[] }).select87CSP,
        inline: document.querySelectorAll("[style]").length,
        wrongNonce: [...document.querySelectorAll("style")]
          .filter((style) => style.nonce !== config.nonce)
          .map((style) => style.id),
      };
    }),
  ).toEqual({ csp: [], inline: 0, wrongNonce: [] });
}
async function environment(page: Page, profile: Profile): Promise<Environment> {
  await root(page, profile).scrollIntoViewIfNeeded();
  return root(page, profile).evaluate((node) => {
    const parent = node.parentElement;
    if (!parent) throw Error("missing search demo host");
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
      x: rect.x + scrollX,
      y: rect.y + scrollY,
      width: rect.width,
      lang: document.documentElement.lang,
      scrollX,
      scrollY,
      documentHeight: document.documentElement.scrollHeight,
      css: Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}
async function native(page: Page, profile: Profile, env: Environment) {
  const errors = health(page);
  await page.setContent(
    '<!doctype html><html><head><title>Locked Select search oracle</title><style>body{margin:0}</style></head><body><button id="outside" type="button">outside</button><div id="holder"></div></body></html>',
  );
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, env }) => (window as unknown as OracleWindow).select87Oracle.mount(profile, env),
    { profile, env },
  );
  await settle(page);
  return errors;
}
function requests(page: Page, profile: Profile) {
  const events: Callback[] = [],
    pending = new Set<string>(),
    statuses: number[] = [],
    failures: string[] = [];
  const prefix = `/events/select87/${profile}/`;
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !pathname.startsWith(prefix)) return;
    const envelope = request.postDataJSON();
    if (envelope.instance !== `${idOf(profile)}-root`) return;
    pending.add(envelope.request);
    events.push({ kind: pathname.slice(prefix.length), data: envelope.data });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(prefix)
    )
      statuses.push(response.status());
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(prefix))
      pending.delete(request.postDataJSON().request);
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(prefix)) {
      pending.delete(request.postDataJSON().request);
      failures.push(request.failure()?.errorText || "failed");
    }
  });
  return { events, pending, statuses, failures };
}
async function logical(page: Page, profile: Profile) {
  return page.locator(`#${idOf(profile)}`).evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("missing search input");
    const root = node.closest(".ant-select"),
      content = root?.querySelector(".ant-select-content");
    if (!root || !content) throw Error("missing search content");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].find(
      (node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden",
    );
    return {
      search: node.value,
      readonly: node.readOnly,
      disabled: node.disabled,
      expanded: node.getAttribute("aria-expanded"),
      active: node.getAttribute("aria-activedescendant"),
      selected: content.textContent,
      suffix: root.querySelector(".ant-select-suffix")?.textContent ?? null,
      clear: !!root.querySelector(".ant-select-clear"),
      groups: popup
        ? [...popup.querySelectorAll(".ant-select-item-group")].map((item) => item.textContent)
        : [],
      options: popup
        ? [...popup.querySelectorAll(".ant-select-item-option")].map((item) => ({
            text: item.querySelector(".ant-select-item-option-content")?.textContent,
            title: item.getAttribute("title"),
            disabled: item.classList.contains("ant-select-item-option-disabled"),
            active: item.classList.contains("ant-select-item-option-active"),
            selected: item.classList.contains("ant-select-item-option-selected"),
          }))
        : [],
    };
  });
}
async function styles(page: Page, profile: Profile) {
  return page.locator(`#${idOf(profile)}`).evaluate((input) => {
    const root = input.closest(".ant-select");
    if (!root) throw Error("missing search style root");
    const popup = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].filter(
      (node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden",
    );
    const parts: Record<string, Element[]> = {
      root: [root],
      input: [input],
      content: [...root.querySelectorAll(".ant-select-content")],
      suffix: [...root.querySelectorAll(".ant-select-suffix")],
      selection: [...root.querySelectorAll(".ant-select-selection-item")],
      popup,
      group: popup.flatMap((node) => [...node.querySelectorAll(".ant-select-item-group")]),
      option: popup.flatMap((node) => [...node.querySelectorAll(".ant-select-item-option")]),
    };
    const css = (node: Element, pseudo: string | null = null) => {
      const style = getComputedStyle(node, pseudo);
      return Object.fromEntries(
        Array.from(style).map((name) => [name, style.getPropertyValue(name)]),
      );
    };
    return Object.fromEntries(
      Object.entries(parts).map(([part, nodes]) => [
        part,
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName,
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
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
  });
}
async function compare(
  page: Page,
  oracle: Page,
  profile: Profile,
  actual: ReturnType<typeof requests>,
  stage: string,
  appearance = false,
) {
  const env = await environment(page, profile);
  await oracle.evaluate((env) => (window as unknown as OracleWindow).select87Oracle.host(env), env);
  await settle(page);
  await settle(oracle);
  const received = await logical(page, profile),
    expected = await logical(oracle, profile);
  const events = await oracle.evaluate(
    () => (window as unknown as OracleWindow).select87Oracle.events,
  );
  await expect.poll(() => actual.events).toEqual(events);
  await expect.poll(() => actual.pending.size).toBe(0);
  expect(actual.statuses).toHaveLength(actual.events.length);
  expect(actual.statuses.every((status) => status === 200)).toBe(true);
  expect(actual.failures).toEqual([]);
  const receivedStyles = appearance ? await styles(page, profile) : undefined,
    expectedStyles = appearance ? await styles(oracle, profile) : undefined;
  if (
    !isDeepStrictEqual(received, expected) ||
    !isDeepStrictEqual(receivedStyles, expectedStyles)
  ) {
    const output = test.info().outputPath(`${profile}-${stage}.json`);
    await writeFile(
      output,
      JSON.stringify({ received, expected, receivedStyles, expectedStyles }, null, 2),
    );
    await test
      .info()
      .attach(`${profile}-${stage}`, { path: output, contentType: "application/json" });
  }
  expect(received, stage).toEqual(expected);
  if (appearance) expect(receivedStyles, stage).toEqual(expectedStyles);
  return received;
}
async function show(page: Page, profile: Profile) {
  const input = page.locator(`#${idOf(profile)}`);
  if ((await input.getAttribute("aria-expanded")) !== "true") await input.click();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await settle(page);
}
async function choose(page: Page, profile: Profile, label: string) {
  await show(page, profile);
  await popup(page)
    .locator(".ant-select-item-option")
    .filter({
      has: page.locator(".ant-select-item-option-content", { hasText: new RegExp(`^${label}$`) }),
    })
    .click();
  await settle(page);
}

for (const profile of profiles) {
  test(`Select local search ${profile} matches locked native configuration, ordering and callbacks`, async ({
    page,
    context,
  }) => {
    const actual = requests(page, profile),
      errors = await open(page, profile),
      oracle = await context.newPage();
    try {
      const nativeErrors = await native(oracle, profile, await environment(page, profile));
      await compare(page, oracle, profile, actual, "initial", true);
      for (const target of [page, oracle]) await show(target, profile);
      await compare(page, oracle, profile, actual, "opened", true);
      if (profile === "legacy-false") {
        expect(await page.locator(`#${idOf(profile)}`).getAttribute("readonly")).not.toBeNull();
      } else {
        const queries =
          profile === "group-match"
            ? ["Group", "Beta", "missing", ""]
            : profile === "search-sort"
              ? ["reverse", ""]
              : profile === "tags-sort"
                ? ["XY", ""]
                : ["a", "Beta", ""];
        for (const query of queries) {
          for (const target of [page, oracle])
            await target.locator(`#${idOf(profile)}`).fill(query);
          const snapshot = await compare(
            page,
            oracle,
            profile,
            actual,
            `query-${query || "empty"}`,
            query === "Beta" || query === "reverse",
          );
          if (profile === "group-match" && query === "Group")
            expect(snapshot.options.map((item) => item.text)).toEqual([
              "Beta",
              "Alpha",
              "Disabled",
            ]);
          if (profile === "filter-sort" && query === "a")
            expect(snapshot.options.map((item) => item.text)).toEqual([
              "Alpha",
              "Beta",
              "Disabled",
            ]);
        }
      }
      await healthy(page, errors, nativeErrors);
    } finally {
      await oracle.close();
    }
  });
}

test("Select modern search object keeps controlled input and overrides the legacy search callback", async ({
  page,
  context,
}) => {
  const profile: Profile = "legacy-override",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) {
      await show(target, profile);
      await target.locator(`#${idOf(profile)}`).fill("attempt");
    }
    const snapshot = await compare(page, oracle, profile, actual, "controlled-attempt");
    expect(snapshot.search).toBe("a");
    // Full callback identity/order/count already matched the locked native above.
    // Firefox's trusted fill uses compositionend + input in the same task and
    // legitimately emits the attempted value twice before controlled restoration.
    expect(actual.events[0]).toEqual({ kind: "search", data: { search: "" } });
    expect(actual.events.at(-1)).toEqual({ kind: "search", data: { search: "attempt" } });
    expect(actual.events.every((event) => event.kind === "search")).toBe(true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select multiple object autoClear=false preserves search through select, IME and token input @smoke", async ({
  page,
  context,
}) => {
  const profile: Profile = "multiple-retain",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) {
      await show(target, profile);
      await target.locator(`#${idOf(profile)}`).fill("a");
      await choose(target, profile, "Alpha");
    }
    expect(
      (await compare(page, oracle, profile, actual, "selection-retains-search", true)).search,
    ).toBe("a");
    for (const target of [page, oracle]) {
      const input = target.locator(`#${idOf(profile)}`);
      await input.dispatchEvent("compositionstart", { data: "B" });
      await input.fill("Beta");
      await input.dispatchEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        isComposing: true,
      });
      await input.dispatchEvent("keyup", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        isComposing: true,
      });
      await input.dispatchEvent("compositionend", { data: "Beta" });
    }
    await compare(page, oracle, profile, actual, "composition-end");
    for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).press("Enter");
    await compare(page, oracle, profile, actual, "real-enter", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select tags search inserts new entries before synchronous sorting and preserves native token event order", async ({
  page,
  context,
}) => {
  const profile: Profile = "tags-sort",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) {
      await show(target, profile);
      await target.locator(`#${idOf(profile)}`).fill("XY");
    }
    expect(
      (await compare(page, oracle, profile, actual, "temporary-tag", true)).options[0]?.text,
    ).toBe("XY");
    for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).press("Enter");
    await compare(page, oracle, profile, actual, "tag-selected");
    for (const target of [page, oracle]) await target.locator(`#${idOf(profile)}`).fill("AB,CD,");
    await compare(page, oracle, profile, actual, "token-split", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

function nativeSSR(profile: Profile): string {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json")),
    React = require("react"),
    { renderToString } = require("react-dom/server"),
    { Select, ConfigProvider } = require("antd"),
    locale = require("antd/locale/zh_CN");
  const component = new Function(
    "React",
    "Select",
    "ConfigProvider",
    "zhCN",
    "computedValue",
    "profile",
    `${factory};return view(profile);`,
  )(
    React,
    Select,
    ConfigProvider,
    locale.default ?? locale,
    () => {
      throw Error("SSR must not emit user callbacks");
    },
    profile,
  );
  return renderToString(component);
}
test("Select modern search SSR has the native initial value, readonly and icon branches before runtime starts", async ({
  browser,
}) => {
  const context = await browser.newContext(),
    page = await context.newPage(),
    oracle = await context.newPage();
  await page.route("**/runtime-*.js", (route) => route.abort());
  try {
    for (const profile of profiles) {
      const response = await page.goto(`/audit/select-search?profile=${profile}&csp=strict`);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
      await oracle.setContent(`<!doctype html><html><body>${nativeSSR(profile)}</body></html>`);
      expect(await logical(page, profile), profile).toEqual(await logical(oracle, profile));
    }
  } finally {
    await context.close();
  }
});

test("Select local search keeps search and sorted choice state through a same-identity Region refresh", async ({
  page,
  context,
}) => {
  const profile: Profile = "filter-sort",
    actual = requests(page, profile),
    errors = await open(page, profile),
    oracle = await context.newPage();
  try {
    const nativeErrors = await native(oracle, profile, await environment(page, profile));
    for (const target of [page, oracle]) {
      await show(target, profile);
      await target.locator(`#${idOf(profile)}`).fill("a");
    }
    await compare(page, oracle, profile, actual, "before-region", true);
    // The audit popup physically covers the refresh driver. Dispatch the actual
    // driver click without a blur so this HTTP Region test preserves open search.
    await page.locator("#select87-refresh").dispatchEvent("click");
    await oracle.evaluate(() => (window as unknown as OracleWindow).select87Oracle.refresh());
    await expect(page.locator("#select87-region")).toHaveAttribute("data-antgo-revision", "1");
    for (const target of [page, oracle]) await show(target, profile);
    await compare(page, oracle, profile, actual, "after-region", true);
    await healthy(page, errors, nativeErrors);
  } finally {
    await oracle.close();
  }
});

test("Select search paint failure restores exact old DOM, CSSOM, input and focus before a valid retry", async ({
  page,
}) => {
  const profile: Profile = "filter-sort",
    actual = requests(page, profile),
    errors = await open(page, profile);
  await choose(page, profile, "Alpha");
  await show(page, profile);
  const input = page.locator(`#${idOf(profile)}`);
  await input.fill("a");
  await settle(page);
  await popup(page)
    .locator(".ant-select-item-option")
    .filter({ hasText: /^Beta$/ })
    .hover();
  await expect.poll(() => actual.pending.size).toBe(0);
  const beforeEvents = structuredClone(actual.events);
  const before = await root(page, profile).evaluate((node) => ({
    html: node.outerHTML,
    popup: document.querySelector(".ant-select-dropdown")?.outerHTML,
    styles: [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
      id: style.id,
      text: style.textContent,
      rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
    })),
    focused: document.activeElement?.id,
  }));
  await page.evaluate((id) => {
    const content = document
        .getElementById(id)
        ?.closest(".ant-select")
        ?.querySelector(".ant-select-content"),
      descriptor = Object.getOwnPropertyDescriptor(CharacterData.prototype, "data");
    if (!content || !descriptor?.set) throw Error("missing native text writer");
    const fault = { hits: 0 };
    (globalThis as unknown as { select87Fault: typeof fault }).select87Fault = fault;
    Object.defineProperty(CharacterData.prototype, "data", {
      ...descriptor,
      set(value: string) {
        if (this instanceof Text && this.parentElement === content && value === "Beta") {
          Object.defineProperty(CharacterData.prototype, "data", descriptor);
          fault.hits++;
          throw Error("select87 text fault");
        }
        descriptor.set?.call(this, value);
      },
    });
  }, idOf(profile));
  await popup(page)
    .locator(".ant-select-item-option")
    .filter({ hasText: /^Beta$/ })
    .click();
  await expect
    .poll(() => errors.filter((message) => message.includes("select87 text fault")).length)
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { select87Fault: { hits: number } }).select87Fault.hits,
    ),
  ).toBe(1);
  expect(
    await root(page, profile).evaluate((node) => ({
      html: node.outerHTML,
      popup: document.querySelector(".ant-select-dropdown")?.outerHTML,
      styles: [...document.head.querySelectorAll<HTMLStyleElement>("style")].map((style) => ({
        id: style.id,
        text: style.textContent,
        rules: [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
      })),
      focused: document.activeElement?.id,
    })),
  ).toEqual(before);
  expect(actual.events).toEqual(beforeEvents);
  await choose(page, profile, "Beta");
  expect((await logical(page, profile)).selected).toBe("Beta");
  expect(errors.every((message) => message.includes("select87 text fault"))).toBe(true);
});

test("Select local search permits real narrow-screen touch search and sorted selection @chromium-only", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage();
  const profile: Profile = "filter-sort",
    errors = await open(page, profile);
  try {
    await page.locator(`#${idOf(profile)}`).tap();
    await page.locator(`#${idOf(profile)}`).fill("a");
    await popup(page)
      .locator(".ant-select-item-option")
      .filter({ hasText: /^Beta$/ })
      .tap();
    expect((await logical(page, profile)).selected).toBe("Beta");
    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        scale: visualViewport?.scale,
      })),
    ).toEqual({ width: 390, client: 390, scale: 1 });
    await healthy(page, errors);
  } finally {
    await context.close();
  }
});
