import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Attributes = Record<string, string>;
type Part = {
  target: string;
  index: number;
  tag: string;
  text: string;
  attributes: Attributes;
  computed: Attributes;
  before: Attributes;
  after: Attributes;
  rect: Record<string, number>;
  offset: { width: number | null; height: number | null };
};
type Case = {
  id: string;
  input: {
    props?: { prefixCls?: string; type?: string };
    items?: unknown[];
    provider?: { prefixCls?: string };
    viewport?: { width: number; height: number };
    openMore?: boolean;
  };
  referenceOnly?: string;
  moreAvailable?: boolean;
  expected: {
    prefix: string;
    rootHTML: string;
    parts: Part[];
    svg: { tag: string; attributes: Attributes }[];
    geometry: { host: Record<string, number>; root: Record<string, number>; viewport: object };
  };
  ssr: { html: string };
};
const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/tabs.json"), "utf8"),
) as {
  count: number;
  foundationMappedCount: number;
  foundationMappedParts: number;
  referenceOnlyCount: number;
  cases: Case[];
};
const cases = fixture.cases.filter((c) => !c.referenceOnly);
if (
  fixture.count !== 165 ||
  cases.length !== 160 ||
  fixture.foundationMappedCount !== 160 ||
  fixture.foundationMappedParts !== 2880 ||
  fixture.referenceOnlyCount !== 5
)
  throw Error("Tabs independent native mapping changed");

type CenteredCase = {
  id: string;
  rawBefore: Case["expected"];
  afterSameValue: Case["expected"];
  expected: Case["expected"];
  typedBefore: { values: Record<string, { type: string; value: string }> };
  typedExpected: { values: Record<string, { type: string; value: string }> };
  differences: { path: string; before: string; after: string }[];
  finalHTMLUnchanged: boolean;
  finalGeometryUnchanged: boolean;
};
const centeredFixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/tabs-centered-cssom.json"), "utf8"),
) as { cases: CenteredCase[] };
const centeredByID = new Map(centeredFixture.cases.map((c) => [c.id, c]));
const autoMargins = ["margin-left", "margin-right", "margin-inline-start", "margin-inline-end"];

async function open(page: Page, audit?: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  const response = await page.goto(
    `/components/tabs?csp=strict&fixtures=1${audit ? `&audit=${encodeURIComponent(audit)}` : ""}`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle("Tabs 标签页 · AntGo UI");
  if (!audit) await expect(page.locator("h1")).toHaveText("Tabs 标签页");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function settle(page: Page, id: string) {
  await page.locator(`#${id}`).evaluate(async (root) => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => {})),
    );
    let previous = "";
    let stable = 0;
    for (let frame = 0; frame < 150; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const signature = JSON.stringify(
        [...root.querySelectorAll("*"), root, ...document.querySelectorAll('[role="listbox"]')].map(
          (node) => node.getBoundingClientRect().toJSON(),
        ),
      );
      stable = signature === previous ? stable + 1 : 0;
      previous = signature;
      if (stable >= 5) return;
    }
    throw Error("Tabs layout did not settle");
  });
}
function attributes(value: Attributes, expected: Attributes, cssVars: string[], prefix: string) {
  const managedClasses = new Set(["native-tabs-scope", `${prefix}-css-var`, ...cssVars]);
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([name]) =>
          !name.startsWith("data-antgo-") &&
          name !== "style" &&
          name !== "lang" &&
          (name !== "id" || Object.hasOwn(expected, name)),
      )
      .map(([name, val]) => [
        name,
        name === "class"
          ? [...new Set(val.split(/\s+/).filter((c) => c && !managedClasses.has(c)))]
              .sort()
              .join(" ")
          : val,
      ])
      .filter(([name, val]) => name !== "class" || val !== ""),
  );
}
function comparePart(
  actual: Part,
  expected: Part,
  label: string,
  cssVars: string[],
  prefix: string,
) {
  expect(actual.target, label).toBe(expected.target);
  expect(actual.index, label).toBe(expected.index);
  expect(actual.tag, label).toBe(expected.tag);
  expect(actual.text, `${label} text`).toBe(expected.text);
  expect(
    attributes(actual.attributes, expected.attributes, cssVars, prefix),
    `${label} attributes`,
  ).toEqual(attributes(expected.attributes, expected.attributes, cssVars, prefix));
  for (const field of ["computed", "before", "after"] as const) {
    expect(Object.keys(actual[field]).sort(), `${label} ${field} keys`).toEqual(
      Object.keys(expected[field]).sort(),
    );
    for (const [name, wanted] of Object.entries(expected[field])) {
      const got = actual[field][name];
      if (got === wanted) continue;
      if (/^-?\d+(?:\.\d+)?px$/.test(got ?? "") && /^-?\d+(?:\.\d+)?px$/.test(wanted)) {
        expect(
          Math.abs(Number.parseFloat(got ?? "") - Number.parseFloat(wanted)),
          `${label} ${field}.${name}`,
        ).toBeLessThan(0.07);
      } else expect(got, `${label} ${field}.${name}`).toBe(wanted);
    }
  }
  for (const [name, wanted] of Object.entries(expected.rect))
    expect(Math.abs(Number(actual.rect[name]) - wanted), `${label} rect.${name}`).toBeLessThan(
      0.08,
    );
  expect(actual.offset, `${label} offsets`).toEqual(expected.offset);
}
async function healthy(page: Page, errors: string[]) {
  await expect(page.locator("[style]")).toHaveCount(0);
  const nonceState = await page.evaluate(() => {
    const config = document.getElementById("antgo-config");
    if (!(config instanceof HTMLScriptElement) || !config.nonce) throw Error("missing page nonce");
    return [...document.head.querySelectorAll("style")].map(
      (style) => style.nonce === config.nonce,
    );
  });
  expect(nonceState.length).toBeGreaterThan(0);
  expect(nonceState.every(Boolean)).toBe(true);
  expect(errors).toEqual([]);
}

async function measurements(page: Page, keys: string[], native = false) {
  return page.locator("#native-tabs-host").evaluate(
    (host, { keys, native }) => {
      const root = host.firstElementChild;
      if (!(root instanceof HTMLElement)) throw Error("Tabs root missing");
      const prefix = native ? "ant-tabs" : root.dataset.antgoPrefix;
      if (!prefix) throw Error("Tabs prefix missing");
      const rows = [{ target: "root", index: 0, node: root as Element }];
      for (const name of [
        "nav",
        "nav-wrap",
        "nav-list",
        "tab",
        "tab-btn",
        "tab-icon",
        "tab-remove",
        "tab-focus",
        "ink-bar",
        "body-holder",
        "body",
        "content",
        "extra-content",
        "nav-operations",
        "nav-more",
        "nav-add",
        "dropdown",
        "dropdown-menu",
        "dropdown-menu-item",
        "dropdown-menu-item-remove",
      ]) {
        const selector = `.${CSS.escape(`${prefix}-${name}`)}`;
        const nodes = name.startsWith("dropdown")
          ? [...document.querySelectorAll(selector)]
          : [...root.querySelectorAll(selector)];
        nodes.forEach((node, index) => {
          rows.push({ target: name, index, node });
        });
      }
      const attrs = (node: Element) =>
        Object.fromEntries([...node.attributes].map((a) => [a.name, a.value]));
      const css = (node: Element, pseudo?: string) =>
        Object.fromEntries(
          keys.map((k) => [k, getComputedStyle(node, pseudo).getPropertyValue(k)]),
        );
      const rect = (node: Element) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      };
      return {
        prefix,
        cssVars: [
          ...new Set(
            [...document.querySelectorAll<HTMLElement>("[data-antgo-css-var]")].map(
              (node) => node.dataset.antgoCssVar ?? "",
            ),
          ),
        ],
        parts: rows.map(({ target, index, node }) => ({
          target,
          index,
          tag: node.tagName,
          text: node.textContent ?? "",
          attributes: attrs(node),
          computed: css(node),
          before: css(node, "::before"),
          after: css(node, "::after"),
          rect: rect(node),
          offset: {
            width: node instanceof HTMLElement ? node.offsetWidth : null,
            height: node instanceof HTMLElement ? node.offsetHeight : null,
          },
        })),
        svg: [
          ...document.querySelectorAll(
            '#native-tabs-host svg,#native-tabs-host svg *,[role="listbox"] svg,[role="listbox"] svg *',
          ),
        ].map((node) => ({ tag: node.tagName, attributes: attrs(node) })),
        geometry: {
          host: rect(host),
          root: rect(root),
          viewport: { width: innerWidth, height: innerHeight },
        },
      };
    },
    { keys, native },
  );
}

// Recheck rc-tabs 2 scalar changes and the AntGo SVG fallback against live React.
// Keep the original captures, including rc-tabs' text-only × fallback, intact.
const liveLayout = new Set([
  "slot-icon-zero",
  "slot-closeIcon-zero",
  "extra-zero",
  "editable-remove-false",
  "provider-icons-precedence",
]);
const requireWeb = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
const nativeHost = {
  width: 600,
  fontFamily: "Courier",
  fontSize: 27,
  lineHeight: 2,
  color: "rgb(1,2,3)",
};
const nativeTheme = { hashed: false, cssVar: { key: "native-tabs-scope" } };
const nativeTabs = `
  const { props, items, provider } = input;
  const config = { ...provider, theme: ${JSON.stringify(nativeTheme)} };
  if (provider?.tabs) {
    const { addIcon, removeIcon } = provider.tabs;
    config.tabs = { ...provider.tabs, addIcon: h(addIcon.node, null, addIcon.text),
      removeIcon: h(removeIcon.node, null, removeIcon.text) };
  }
  const tabs = { id: "native-tabs-root", ...props, items };
  if (tabs.removeIcon === false) tabs.removeIcon = h(CloseOutlined);
  return h("div", { id: "native-tabs-host", style: ${JSON.stringify(nativeHost)} },
    h(ConfigProvider, config, h(Tabs, tabs)));
`;

function expectedSSR(c: Case): string {
  if (!liveLayout.has(c.id)) return c.ssr.html;
  const { createElement: h } = requireWeb("react");
  const { renderToString } = requireWeb("react-dom/server");
  const { ConfigProvider, Tabs } = requireWeb("antd");
  const { CloseOutlined } = requireWeb("@ant-design/icons");
  const render = new Function("input", "h", "ConfigProvider", "Tabs", "CloseOutlined", nativeTabs);
  return renderToString(render(c.input, h, ConfigProvider, Tabs, CloseOutlined));
}

let nativeBundle: Promise<string> | undefined;
async function currentLayout(page: Page, c: Case) {
  expect(requireWeb("antd/package.json").version).toBe("6.7.4");
  expect(requireWeb("@rc-component/tabs/package.json").version).toBe("2.0.0");
  nativeBundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
        import React from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {ConfigProvider,Tabs} from 'antd';
        import {CloseOutlined} from '@ant-design/icons';
        const h=React.createElement;
        const root=createRoot(document.body.appendChild(document.createElement("div")));
        const view=(input)=>{${nativeTabs}};
        globalThis.renderTabs=(input)=>flushSync(()=>root.render(view(input)));
      `,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const text = result.outputFiles[0]?.text;
    if (!text) throw Error("Missing native Tabs bundle");
    return text;
  });
  const oracle = await page.context().newPage();
  try {
    await oracle.setViewportSize(c.input.viewport ?? { width: 1280, height: 900 });
    await oracle.setContent("<!doctype html><html><body></body></html>");
    await oracle.addScriptTag({ content: await nativeBundle });
    await oracle.evaluate(
      (props) => (window as unknown as { renderTabs: (p: unknown) => void }).renderTabs(props),
      c.input,
    );
    await settle(oracle, "native-tabs-root");
    return await measurements(oracle, Object.keys(c.expected.parts[0]?.computed ?? {}), true);
  } finally {
    await oracle.close();
  }
}

let transitions: Promise<Attributes> | undefined;
async function expectedLayout(page: Page, c: Case) {
  if (liveLayout.has(c.id)) return currentLayout(page, c);
  const base = centeredByID.get(c.id)?.expected ?? c.expected;
  if (!["card", "editable-card"].includes(c.input.props?.type ?? "")) return base;
  // Only the card transition list changed. Measure it in React, preserving all
  // independent theme, placement, interaction and geometry checks for each case.
  const card = cases.find((item) => item.id === "default-card");
  if (!card) throw Error("Missing native card fixture");
  transitions ??= currentLayout(page, card).then(({ parts }) => {
    const tab = parts.find((part) => part.target === "tab");
    if (!tab) throw Error("Missing native card tab");
    return Object.fromEntries(
      Object.entries(tab.computed).filter(([key]) => key.startsWith("transition-")),
    );
  });
  const current = await transitions;
  return {
    ...base,
    parts: base.parts.map((part) =>
      part.target === "tab" ? { ...part, computed: { ...part.computed, ...current } } : part,
    ),
  };
}

const cssomFixture = { tag: "@chromium-fixture" };
for (const c of cases)
  test(`Tabs independent computed ${c.id}`, cssomFixture, async ({ page }) => {
    await page.setViewportSize(c.input.viewport ?? { width: 1280, height: 900 });
    const errors = await open(page, c.id);
    const centered = centeredByID.get(c.id),
      wanted = await expectedLayout(page, c);
    await settle(page, "native-tabs-root");
    if (c.input.openMore && c.moreAvailable) {
      await page.locator("#native-tabs-root-more").hover();
      await expect(page.locator('[role="listbox"]')).toBeVisible();
      await settle(page, "native-tabs-root");
    }
    const actual = await measurements(page, Object.keys(wanted.parts[0]?.computed ?? {}));
    try {
      expect(actual.prefix, c.id).toBe(wanted.prefix);
      if (centered) {
        const typed = await page
          .locator("#native-tabs-root .ant-tabs-nav-list")
          .evaluate((node, keys) => {
            const map = (
              node as Element & {
                computedStyleMap: () => {
                  get: (
                    key: string,
                  ) => { constructor: { name: string }; toString: () => string } | undefined;
                };
              }
            ).computedStyleMap();
            return Object.fromEntries(
              keys.map((k) => {
                const v = map.get(k);
                return [k, { type: v?.constructor.name, value: v?.toString() }];
              }),
            );
          }, autoMargins);
        expect(typed).toEqual(
          Object.fromEntries(autoMargins.map((k) => [k, centered.typedExpected.values[k]])),
        );
      }
      expect(actual.parts.length, `${c.id} complete part count`).toBe(wanted.parts.length);
      for (const [index, expected] of wanted.parts.entries()) {
        const got = actual.parts[index];
        if (!got) throw Error(`Tabs missing part ${index}`);
        comparePart(
          got,
          expected,
          `${c.id} ${expected.target}:${expected.index}`,
          actual.cssVars,
          actual.prefix,
        );
      }
      expect(actual.svg.length, `${c.id} SVG node count`).toBe(wanted.svg.length);
      for (const [index, expected] of wanted.svg.entries()) {
        const got = actual.svg[index];
        if (!got) throw Error(`Tabs missing SVG node ${index}`);
        expect(got.tag, `${c.id} SVG ${index}`).toBe(expected.tag);
        expect(
          attributes(got.attributes, expected.attributes, actual.cssVars, actual.prefix),
          `${c.id} SVG ${index}`,
        ).toEqual(
          attributes(expected.attributes, expected.attributes, actual.cssVars, actual.prefix),
        );
      }
      expect(actual.geometry.viewport, `${c.id} viewport`).toEqual(wanted.geometry.viewport);
      for (const part of ["root", "host"] as const)
        for (const [field, expectedValue] of Object.entries(wanted.geometry[part]))
          expect(
            Math.abs(
              Number(actual.geometry[part][field as keyof typeof actual.geometry.root]) -
                expectedValue,
            ),
            `${c.id} ${part}.${field}`,
          ).toBeLessThan(0.08);
      if (c.input.openMore)
        expect(
          await page.locator("#native-tabs-root-more").isVisible(),
          `${c.id} More availability`,
        ).toBe(c.moreAvailable);
      await healthy(page, errors);
    } catch (error) {
      await test.info().attach("native-tabs-actual.json", {
        body: JSON.stringify({ id: c.id, actual }),
        contentType: "application/json",
      });
      throw error;
    }
  });

test("Tabs native centered CSSOM refresh preserves raw oracle and all geometry", () => {
  expect(centeredFixture.cases).toHaveLength(3);
  for (const profile of centeredFixture.cases) {
    const original = cases.find((c) => c.id === profile.id);
    if (!original) throw Error("missing centered authority");
    for (const key of ["parts", "geometry", "svg", "rootHTML", "prefix"] as const)
      expect(profile.rawBefore[key]).toEqual(original.expected[key]);
    expect(profile.afterSameValue).toEqual(profile.rawBefore);
    expect(profile.typedBefore).toEqual(profile.typedExpected);
    const restored = structuredClone(profile.expected);
    for (const key of autoMargins) {
      const old = profile.rawBefore.parts[3],
        next = restored.parts[3];
      if (!old || !next) throw Error("missing centered list");
      next.computed[key] = old.computed[key] ?? "";
    }
    expect(restored).toEqual(profile.rawBefore);
    expect(profile.rawBefore.geometry).toEqual(profile.expected.geometry);
    expect(profile.rawBefore.svg).toEqual(profile.expected.svg);
    expect(profile.finalHTMLUnchanged).toBe(true);
    expect(profile.finalGeometryUnchanged).toBe(true);
    expect(profile.differences.map((d) => d.path).sort()).toEqual(
      autoMargins.map((k) => `parts.3.computed.${k}`).sort(),
    );
    for (const key of autoMargins) {
      expect(profile.typedBefore.values[key]).toEqual({ type: "CSSKeywordValue", value: "auto" });
      expect(profile.typedExpected.values[key]).toEqual(profile.typedBefore.values[key]);
    }
  }
});

for (let partition = 0; partition < 5; partition++)
  test(`Tabs independent SSR tree partition ${partition + 1}`, async ({ browser }) => {
    test.setTimeout(180000);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const diffs: unknown[] = [];
    try {
      for (const c of cases.filter((_, index) => index % 5 === partition)) {
        const response = await page.goto(
          `/components/tabs?csp=strict&audit=${encodeURIComponent(c.id)}`,
        );
        expect(response?.status(), c.id).toBe(200);
        const result = await page.locator("#native-tabs-host").evaluate((host, rawHTML) => {
          // Native inline declarations are compared through computed CSS. Strip them before
          // parsing so the expected tree cannot itself cause strict CSP violations.
          const html = rawHTML.replace(/\sstyle=("[^"]*"|'[^']*')/g, "");
          const expected = new DOMParser()
            .parseFromString(html, "text/html")
            .getElementById("native-tabs-host");
          if (!expected) throw Error("Independent Tabs native host missing");
          const actualRoot = host.firstElementChild;
          const nativeRoot = expected.firstElementChild;
          if (!(actualRoot instanceof HTMLElement) || !(nativeRoot instanceof HTMLElement))
            throw Error("missing Tabs comparison roots");
          const cssVars = new Set([
            "native-tabs-scope",
            `${actualRoot.dataset.antgoPrefix}-css-var`,
            ...[...document.querySelectorAll<HTMLElement>("[data-antgo-css-var]")].map(
              (n) => n.dataset.antgoCssVar ?? "",
            ),
          ]);
          type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
          const tree = (node: Node): Tree | null => {
            if (node.nodeType === Node.TEXT_NODE) return node.textContent || null;
            if (!(node instanceof Element) || ["TEMPLATE", "STYLE"].includes(node.tagName))
              return null;
            const attrs: Record<string, string> = {};
            for (const attr of node.attributes) {
              if (
                attr.name.startsWith("data-antgo-") ||
                attr.name === "style" ||
                attr.name === "lang"
              )
                continue;
              if (
                attr.name === "id" &&
                node.hasAttribute("data-antgo-component") &&
                node.id !== "native-tabs-root" &&
                !node.id.startsWith("native-tabs-")
              )
                continue;
              if (attr.name === "class") {
                const classes = [
                  ...new Set(attr.value.split(/\s+/).filter((name) => name && !cssVars.has(name))),
                ].sort();
                if (classes.length) attrs.class = classes.join(" ");
              } else attrs[attr.name] = attr.value;
            }
            return {
              tag: node.tagName.toLowerCase(),
              attrs,
              children: [...node.childNodes]
                .map(tree)
                .filter((n): n is Tree => n !== null)
                .reduce<Tree[]>((out, next) => {
                  const last = out.at(-1);
                  if (typeof last === "string" && typeof next === "string")
                    out[out.length - 1] = last + next;
                  else out.push(next);
                  return out;
                }, []),
            };
          };
          return { actual: tree(host), expected: tree(expected) };
        }, expectedSSR(c));
        try {
          expect(result.actual, c.id).toEqual(result.expected);
        } catch {
          diffs.push({ id: c.id, ...result });
        }
      }
      if (diffs.length)
        await test.info().attach("native-tabs-ssr-diffs.json", {
          body: JSON.stringify(diffs),
          contentType: "application/json",
        });
      expect(diffs).toEqual([]);
    } finally {
      await context.close();
    }
  });

const tab = (page: Page, root: string, key: string) => page.locator(`#${root}-tab-${key}`);

test("Tabs arrows move focus without selection and Enter or Space activates enabled items @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(tab(page, "tabs-basic", "a")).toHaveAttribute("aria-selected", "true");
  await tab(page, "tabs-basic", "a").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "tabs-basic", "b")).toBeFocused();
  await expect(tab(page, "tabs-basic", "a")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "tabs-basic", "b")).toHaveAttribute("aria-selected", "false");
  await page.keyboard.press("Enter");
  await expect(tab(page, "tabs-basic", "b")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "tabs-basic", "a")).toBeFocused();
  await expect(tab(page, "tabs-basic", "c")).not.toBeFocused();
  await expect(tab(page, "tabs-basic", "b")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(tab(page, "tabs-basic", "b")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(tab(page, "tabs-basic", "a")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(tab(page, "tabs-basic", "a")).toHaveAttribute("aria-selected", "true");
  await healthy(page, errors);
});

test("Tabs visits retain the same input and draft while unvisited panes remain absent", async ({
  page,
}) => {
  const errors = await open(page);
  const input = page.locator("#tabs-basic-input");
  await input.fill("visited draft");
  const original = await input.elementHandle();
  await expect(page.locator("#tabs-basic-panel-b")).toHaveCount(0);
  await expect(page.locator("#tabs-basic-panel-c")).toHaveCount(0);
  await tab(page, "tabs-basic", "b").click();
  await expect(page.locator("#tabs-basic-panel-b")).toHaveAttribute("aria-hidden", "false");
  await expect(page.locator("#tabs-basic-panel-a")).toHaveAttribute("aria-hidden", "true");
  await expect(input).toHaveValue("visited draft");
  await tab(page, "tabs-basic", "a").click();
  expect(
    await original?.evaluate((node) => node === document.getElementById("tabs-basic-input")),
  ).toBe(true);
  await expect(input).toHaveValue("visited draft");
  await healthy(page, errors);
});

test("Tabs destroyOnHidden removes the input and recreates its original default", async ({
  page,
}) => {
  const errors = await open(page);
  const input = page.locator("#tabs-destroy-input");
  await input.fill("destroyed draft");
  const original = await input.elementHandle();
  await tab(page, "tabs-destroy", "b").click();
  await expect(input).toHaveCount(0);
  await tab(page, "tabs-destroy", "a").click();
  await expect(input).toHaveValue("切换后保留草稿");
  expect(
    await original?.evaluate((node) => node === document.getElementById("tabs-destroy-input")),
  ).toBe(false);
  await healthy(page, errors);
});

test("Tabs forceRender keeps every pane even when global destroyOnHidden is true", async ({
  page,
}) => {
  const errors = await open(page, "force-destroy");
  const original = await page.locator("#native-tabs-root-panel-a").elementHandle();
  await expect(page.locator('#native-tabs-root [role="tabpanel"]')).toHaveCount(3);
  await tab(page, "native-tabs-root", "b").click();
  await expect(page.locator('#native-tabs-root [role="tabpanel"]')).toHaveCount(3);
  await expect(page.locator("#native-tabs-root-panel-a")).toHaveAttribute("aria-hidden", "true");
  await tab(page, "native-tabs-root", "a").click();
  expect(
    await original?.evaluate(
      (node) => node === document.getElementById("native-tabs-root-panel-a"),
    ),
  ).toBe(true);
  await healthy(page, errors);
});

test("Tabs controlled model follows public actions and user selection without affecting siblings", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#tabs-model-set").click();
  await expect(tab(page, "tabs-model", "b")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "tabs-basic", "a")).toHaveAttribute("aria-selected", "true");
  await tab(page, "tabs-model", "a").click();
  await expect(tab(page, "tabs-model", "a")).toHaveAttribute("aria-selected", "true");
  await page.locator("#tabs-model-set").click();
  await expect(tab(page, "tabs-model", "b")).toHaveAttribute("aria-selected", "true");
  await healthy(page, errors);
});

test("Tabs editable add and remove notify the model but never mutate Items themselves", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#tabs-editable");
  await expect(root.getByRole("tab")).toHaveCount(3);
  await root.locator('[data-node-key="a"] .ant-tabs-tab-remove').click();
  await expect(tab(page, "tabs-model", "b")).toHaveAttribute("aria-selected", "true");
  await expect(root.getByRole("tab")).toHaveCount(3);
  await expect(tab(page, "tabs-editable", "a")).toHaveAttribute("aria-selected", "true");
  await root.locator(".ant-tabs-nav-add:visible").click();
  await expect(root.getByRole("tab")).toHaveCount(3);
  await tab(page, "tabs-editable", "a").focus();
  await page.keyboard.press("Delete");
  await expect(root.getByRole("tab")).toHaveCount(3);
  await healthy(page, errors);
});

test("Tabs More uses the real listbox and Enter keeps it open until Escape", async ({ page }) => {
  const errors = await open(page);
  const more = page.locator("#tabs-overflow-more");
  await expect(more).toBeVisible();
  await more.focus();
  await expect(more).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const menu = page.locator(
    '#tabs-overflow-more-popup [role="listbox"], #tabs-overflow-more-popup[role="listbox"]',
  );
  await expect(menu).toBeVisible();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowDown");
  await expect(menu).toHaveAttribute("aria-activedescendant", /.+/);
  const optionID = await menu.getAttribute("aria-activedescendant");
  if (!optionID) throw Error("More active option missing");
  const key = optionID.slice("tabs-overflow-more-popup-".length);
  expect(key).toMatch(/^\d+$/);
  await page.keyboard.press("Enter");
  await expect(tab(page, "tabs-overflow", key)).toHaveAttribute("aria-selected", "true");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(menu).not.toBeVisible();
  await healthy(page, errors);
});

test("Tabs dynamic themes preserve draft identity and resolve the declared indicator scale", async ({
  page,
}) => {
  const errors = await open(page);
  const input = page.locator("#tabs-themed-input");
  await input.fill("theme draft");
  const original = await input.elementHandle();
  await page.locator("#tabs-dark").click();
  await expect(page.locator("#tabs-themed")).toHaveCSS("color", "rgba(255, 255, 255, 0.85)");
  await expect(page.locator("#tabs-themed")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await page.locator("#tabs-token").click();
  const ink = page.locator("#tabs-themed .ant-tabs-ink-bar");
  await expect(ink).toHaveCSS("background-color", "rgb(114, 46, 209)");
  await settle(page, "tabs-themed");
  const geometry = await page.locator("#tabs-themed").evaluate((root) => {
    const item = root.querySelector('.ant-tabs-tab[data-node-key="a"]');
    const ink = root.querySelector(".ant-tabs-ink-bar");
    if (!item || !ink) throw Error("indicator targets missing");
    return { item: item.getBoundingClientRect().width, ink: ink.getBoundingClientRect().width };
  });
  expect(Math.abs(geometry.ink - (geometry.item * 0.5 + 3))).toBeLessThan(0.08);
  expect(
    await original?.evaluate((node) => node === document.getElementById("tabs-themed-input")),
  ).toBe(true);
  await expect(input).toHaveValue("theme draft");
  await healthy(page, errors);
});

test("Tabs public double mount is idempotent and the final owner releases shared and owned styles", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#tabs-basic-input").fill("public draft");
  const result = await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script) throw Error("missing public runtime");
    const runtime = await import(script.src);
    const roots = [...document.querySelectorAll<HTMLElement>('[data-antgo-component="tabs"]')];
    const root = document.getElementById("tabs-basic");
    const input = document.getElementById("tabs-basic-input");
    if (!(root instanceof HTMLElement) || !(input instanceof HTMLInputElement))
      throw Error("missing Tabs caller");
    const shared = [
      ...document.head.querySelectorAll<HTMLStyleElement>("style[data-antgo-shared-style]"),
    ].filter((n) => n.id.startsWith("antgo-tabs-style-"));
    const ids = shared.map((n) => n.id);
    if (!ids.length) throw Error("Tabs shared style not observed");
    for (const owner of roots) await runtime.destroy(owner);
    const noShared = ids.every((id) => !document.getElementById(id));
    const noOwned = ![
      ...document.head.querySelectorAll<HTMLElement>("style[data-antgo-component-style]"),
    ].some((n) => roots.some((r) => n.dataset.antgoComponentStyle?.split(":")[0] === r.id));
    await runtime.mount(root);
    const once = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML);
    await runtime.mount(root);
    const twice = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML);
    const sameInput = input === document.getElementById("tabs-basic-input");
    const value = (document.getElementById("tabs-basic-input") as HTMLInputElement | null)?.value;
    await runtime.destroy(root);
    const finalNoShared = ids.every((id) => !document.getElementById(id));
    await runtime.mount(root);
    return { noShared, noOwned, finalNoShared, once, twice, sameInput, value };
  });
  expect(result.noShared).toBe(true);
  expect(result.noOwned).toBe(true);
  expect(result.finalNoShared).toBe(true);
  expect(result.twice).toEqual(result.once);
  expect(result.sameInput).toBe(true);
  expect(result.value).toBe("public draft");
  await tab(page, "tabs-basic", "b").click();
  await expect(tab(page, "tabs-basic", "b")).toHaveAttribute("aria-selected", "true");
  await healthy(page, errors);
});

test("Tabs pane insertion after-original failure restores model DOM nodes styles and legal retry", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#tabs-model-input").fill("atomic draft");
  await page
    .locator("#tabs-model-input")
    .evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 7, "backward"));
  await tab(page, "tabs-model", "b").focus();
  await settle(page, "tabs-model");
  await page.evaluate(() => {
    const root = document.getElementById("tabs-model");
    const body = root?.querySelector<HTMLElement>(".ant-tabs-body");
    const input = document.getElementById("tabs-model-input");
    if (!(root instanceof HTMLElement) || !body || !(input instanceof HTMLInputElement))
      throw Error("missing Tabs fault targets");
    const state = {
      root,
      body,
      input,
      html: root.outerHTML,
      head: [...document.head.querySelectorAll("style")].map((n) => n.outerHTML),
      hits: 0,
    };
    (globalThis as typeof globalThis & { __tabsFault?: typeof state }).__tabsFault = state;
    const original = body.insertBefore;
    body.insertBefore = function <T extends Node>(this: Node, node: T, child: Node | null): T {
      original.call(this, node, child);
      body.insertBefore = original;
      state.hits++;
      throw Error("tabs pane insert after-original fault");
    };
  });
  await page.keyboard.press("Enter");
  await expect
    .poll(() => errors.some((e) => e.includes("tabs pane insert after-original fault")))
    .toBe(true);
  const restored = await page.evaluate(() => {
    const state = (
      globalThis as typeof globalThis & {
        __tabsFault?: {
          root: HTMLElement;
          body: HTMLElement;
          input: HTMLInputElement;
          html: string;
          head: string[];
          hits: number;
        };
      }
    ).__tabsFault;
    if (!state) throw Error("missing injected probe");
    return {
      hits: state.hits,
      sameRoot: state.root === document.getElementById("tabs-model"),
      sameInput: state.input === document.getElementById("tabs-model-input"),
      html: state.root.outerHTML === state.html,
      head:
        JSON.stringify([...document.head.querySelectorAll("style")].map((n) => n.outerHTML)) ===
        JSON.stringify(state.head),
      value: state.input.value,
      selection: [
        state.input.selectionStart,
        state.input.selectionEnd,
        state.input.selectionDirection,
      ],
      focused: document.activeElement?.id,
    };
  });
  expect(restored).toEqual({
    hits: 1,
    sameRoot: true,
    sameInput: true,
    html: true,
    head: true,
    value: "atomic draft",
    selection: [2, 7, "backward"],
    focused: "tabs-model-tab-b",
  });
  await expect(tab(page, "tabs-model", "a")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "tabs-model", "b")).toHaveAttribute("aria-selected", "false");
  await tab(page, "tabs-model", "b").click();
  await expect(tab(page, "tabs-model", "b")).toHaveAttribute("aria-selected", "true");
  await tab(page, "tabs-model", "a").click();
  await expect(page.locator("#tabs-model-input")).toHaveValue("atomic draft");
  expect(errors.every((e) => e.includes("tabs pane insert after-original fault"))).toBe(true);
  await expect(page.locator("[style]")).toHaveCount(0);
});

test("Tabs 390 touch uses actual selection and theme actions without inline styles", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const errors = await open(page);
    await tab(page, "tabs-basic", "b").tap();
    await expect(tab(page, "tabs-basic", "b")).toHaveAttribute("aria-selected", "true");
    await page.locator("#tabs-dark").tap();
    await expect(page.locator("#tabs-themed")).toHaveCSS("color", "rgba(255, 255, 255, 0.85)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await healthy(page, errors);
  } finally {
    await context.close();
  }
});

test("Tabs missing default key preserves SSR absence then falls back without onChange", async ({
  page,
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const noJS = await context.newPage();
    await noJS.goto("/components/tabs?csp=strict&fixtures=1");
    await expect(noJS.locator('#tabs-fallback [role="tabpanel"]')).toHaveCount(0);
  } finally {
    await context.close();
  }
  const errors = await open(page);
  await expect(tab(page, "tabs-fallback", "a")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tabs-fallback-panel-a")).toHaveText("校正后的内容");
  await expect(tab(page, "tabs-model", "a")).toHaveAttribute("aria-selected", "true");
  await healthy(page, errors);
});

test("Showcase Tabs selects a new tab even after removing an inactive tab", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tabs?example=tabs-demo-editable-card");
  const sample = page.locator("#tabs-demo-editable-card .demo-stage");
  const active = sample.getByRole("tab", { selected: true });
  await sample.getByRole("tab", { name: "Tab 2" }).click();
  await sample.locator("[data-antgo-tabs-remove]").first().click();
  await expect(sample.getByRole("tab")).toHaveCount(2);
  await expect(active).toHaveText("Tab 2");
  await sample.locator("[data-antgo-tabs-add]:visible").click();
  await expect(active).toHaveText("New Tab");
  await healthy();
});

test("Showcase Tabs keeps edits and selection across size changes", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tabs?example=tabs-demo-size");
  const sample = page.locator("#tabs-demo-size .demo-stage");
  const line = sample.locator("#tabs-size-line");
  const card = sample.locator("#tabs-size-card");
  await line.getByRole("tab", { name: "Tab 2" }).click();
  await card.getByRole("tab", { name: "Tab 3" }).click();
  const editable = sample.locator("[data-antgo-component=tabs]").last();
  await editable.locator("[data-antgo-tabs-add]:visible").click();
  await expect(editable.getByRole("tab", { selected: true })).toHaveText("New Tab");
  await sample.getByText("Large", { exact: true }).click();
  await expect(line.getByRole("tab", { selected: true })).toHaveText("Tab 2");
  await expect(card.getByRole("tab", { selected: true })).toHaveText("Tab 3");
  await expect(editable).toHaveClass(/ant-tabs-large/);
  await expect(editable.getByRole("tab")).toHaveCount(4);
  await expect(editable.getByRole("tab", { selected: true })).toHaveText("New Tab");
  await healthy();
});

test("Showcase Tabs keeps the dropped position while the sorted panel is in flight", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/tabs?example=tabs-demo-custom-tab-bar-node",
  );
  const tabs = page.locator(".showcase-sort-tabs [role=tab]");
  const start = await tabs.first().boundingBox();
  const end = await tabs.nth(2).boundingBox();
  if (!start || !end) throw Error("missing tabs");
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const url = "**/actions/showcase/tabs-sort-example";
  await page.route(url, async (route) => {
    await pending;
    await route.continue();
  });
  try {
    const sent = page.waitForRequest(url);
    await page.mouse.move(start.x + start.width / 2, start.y + 12);
    await page.mouse.down();
    await page.mouse.move(end.x + end.width / 2, end.y + 12, { steps: 8 });
    await page.mouse.up();
    await sent;
    await expect(tabs.first()).toHaveText("Tab 1");
    await expect
      .poll(async () => Math.round((await tabs.first().boundingBox())?.x ?? -1))
      .toBe(Math.round(end.x));
  } finally {
    resume();
  }
  await expect(tabs).toHaveText(["Tab 2", "Tab 3", "Tab 1"]);
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  await healthy();
});
