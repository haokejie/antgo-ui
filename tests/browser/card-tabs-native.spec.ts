import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";
import { displayReference } from "./display-reference";

type Attrs = Record<string, string>;
type Part = {
  target: string;
  index: number;
  tag: string;
  attributes: Attrs;
  text: string;
  computed: Attrs;
  before: Attrs;
  after: Attrs;
  rect: Record<string, number>;
  offset: { width: number | null; height: number | null };
};
type Case = {
  referenceOnly?: string;
  id: string;
  input: {
    viewport?: { width: number; height: number };
    openMore?: boolean;
    props?: { tabProps?: { id?: string; type?: string } };
  };
  ssr: { html: string };
  expected: {
    cardPrefix: string;
    tabsPrefix: string;
    parts: Part[];
    svg: { tag: string; attributes: Attrs }[];
    geometry: {
      host: Record<string, number>;
      root: Record<string, number>;
      viewport: { width: number; height: number };
    };
  };
};
const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/card-tabs.json"), "utf8"),
) as {
  count: number;
  partCount: number;
  foundationMappedCount: number;
  foundationMappedParts: number;
  referenceOnlyCount: number;
  computedKeys: string[];
  cases: Case[];
};
const cases = fixture.cases.filter((c) => !c.referenceOnly);
if (
  fixture.count !== 50 ||
  fixture.partCount !== 1084 ||
  fixture.foundationMappedCount !== 49 ||
  fixture.foundationMappedParts !== 1063 ||
  fixture.referenceOnlyCount !== 1 ||
  cases.length !== 49 ||
  cases.reduce((n, c) => n + c.expected.parts.length, 0) !== 1063
)
  throw Error("Card Tabs independent native coverage changed");

async function open(page: Page, c: Case) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const response = await page.goto(
    `/components/card?csp=strict&tabs-audit=${encodeURIComponent(c.id)}`,
  );
  expect(response?.status(), c.id).toBe(200);
  await expect(page).toHaveTitle("Card 卡片 · AntGo UI");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
    let before = "",
      stable = 0;
    for (let i = 0; i < 150; i++) {
      await new Promise(requestAnimationFrame);
      const root = document.getElementById("native-card-root");
      if (!root) throw Error("missing actual Card root");
      const next = JSON.stringify(
        [root, ...root.querySelectorAll("*"), ...document.querySelectorAll("[role=listbox]")].map(
          (n) => n.getBoundingClientRect().toJSON(),
        ),
      );
      if (next === before) stable++;
      else stable = 0;
      before = next;
      if (stable >= 5) return;
    }
    throw Error("Card Tabs geometry did not settle");
  });
}
// Generated IDs are paired aliases; explicit IDs and all native attributes remain.
// Inline semantic styles are compared as complete computed/pseudo CSS under CSP.
function attrValue(name: string, value: string): string {
  if (name === "class")
    return [
      ...new Set(
        value.split(/\s+/).filter((n) => n && !n.endsWith("-css-var") && !n.startsWith("css-var-")),
      ),
    ]
      .sort()
      .join(" ");
  if (
    ["id", "aria-controls", "aria-labelledby", "aria-activedescendant", "data-menu-id"].includes(
      name,
    )
  )
    return value.replace(/^(?:rc-tabs-\d+|native-card-root-tabs)-/, "managed-tabs-");
  return value;
}
function attrs(value: Attrs): Attrs {
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([k, v]) =>
          !k.startsWith("data-antgo-") &&
          k !== "style" &&
          k !== "lang" &&
          !(
            k === "id" &&
            (v === "native-card-root-tabs" || /^antgo-[a-f0-9]+-skeleton-\d+$/.test(v))
          ),
      )
      .map(([k, v]) => [k, attrValue(k, v)])
      .filter(([k, v]) => k !== "class" || v !== ""),
  );
}
for (const c of cases)
  test(`Card Tabs independent computed ${c.id}`, async ({ page, browserName }) => {
    await page.setViewportSize(c.input.viewport ?? { width: 1280, height: 900 });
    const errors = await open(page, c);
    await settle(page);
    if (c.input.openMore) {
      const more = page.locator("#native-card-root [data-antgo-tabs-more]");
      await expect(more).toBeVisible();
      await more.hover();
      await expect(page.getByRole("listbox")).toBeVisible();
      await settle(page);
    }
    const measure = (surface: Page) =>
      surface.locator("#native-card-root").evaluate(
        (root, { cardPrefix, tabsPrefix, keys }) => {
          const rect = (n: Element) => {
            const r = n.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          };
          const attributes = (n: Element) =>
            Object.fromEntries([...n.attributes].map((a) => [a.name, a.value]));
          const css = (n: Element, pseudo?: string) =>
            Object.fromEntries(
              keys.map((k) => [k, getComputedStyle(n, pseudo).getPropertyValue(k)]),
            );
          const rows: { target: string; index: number; node: Element }[] = [
            { target: "root", index: 0, node: root },
          ];
          for (const name of ["head", "head-wrapper", "head-title", "extra", "body"])
            [...root.querySelectorAll(`.${CSS.escape(`${cardPrefix}-${name}`)}`)].forEach(
              (node, index) => {
                rows.push({ target: `card-${name}`, index, node });
              },
            );
          for (const name of [
            "root",
            "nav",
            "nav-wrap",
            "nav-list",
            "tab",
            "tab-btn",
            "tab-icon",
            "tab-remove",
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
            const selector = `.${CSS.escape(`${tabsPrefix}${name === "root" ? "" : `-${name}`}`)}`;
            const nodes = name.startsWith("dropdown")
              ? document.querySelectorAll(selector)
              : root.querySelectorAll(selector);
            [...nodes].forEach((node, index) => {
              rows.push({ target: `tabs-${name}`, index, node });
            });
          }
          for (const [selector, target] of [
            [".ant-skeleton", "skeleton"],
            [".ant-skeleton-paragraph", "skeleton-paragraph"],
            [".ant-skeleton-paragraph>li", "skeleton-line"],
          ]) {
            if (!selector || !target) throw Error("missing native collector selector");
            [...root.querySelectorAll(selector)].forEach((node, index) => {
              rows.push({ target, index, node });
            });
          }
          const host = document.getElementById("native-card-tabs-host");
          if (!host) throw Error("native host missing");
          return {
            parts: rows.map(({ target, index, node }) => ({
              target,
              index,
              tag: node.tagName,
              attributes: attributes(node),
              text: node.textContent ?? "",
              computed: css(node),
              before: css(node, "::before"),
              after: css(node, "::after"),
              rect: rect(node),
              offset: {
                width: node instanceof HTMLElement ? node.offsetWidth : null,
                height: node instanceof HTMLElement ? node.offsetHeight : null,
              },
            })),
            geometry: {
              host: rect(host),
              root: rect(root),
              viewport: { width: innerWidth, height: innerHeight },
            },
            svg: [
              ...document.querySelectorAll(
                "#native-card-root svg,#native-card-root svg *,[role=listbox] svg,[role=listbox] svg *",
              ),
            ].map((n) => ({ tag: n.tagName, attributes: attributes(n) })),
          };
        },
        {
          cardPrefix: c.expected.cardPrefix,
          tabsPrefix: c.expected.tabsPrefix,
          keys: fixture.computedKeys,
        },
      );
    const actual = await measure(page);
    let reference: typeof actual | undefined;
    // The recorded 6.6.7 card transition used "all". Measure the actual
    // transition list from the locked antd build for card-style tabs.
    const cardTabs = ["card", "editable-card"].includes(c.input.props?.tabProps?.type ?? "");
    if (browserName === "firefox" || cardTabs) {
      const oracle = await displayReference(page, { family: "card-tabs", input: c.input });
      await settle(oracle);
      if (c.input.openMore) {
        await oracle.locator(`#native-card-root .${c.expected.tabsPrefix}-nav-more`).hover();
        await expect(oracle.getByRole("listbox")).toBeVisible();
        await settle(oracle);
      }
      reference = await measure(oracle);
      await test.info().attach("react-card-tabs.json", {
        body: JSON.stringify(reference),
        contentType: "application/json",
      });
      expect(
        reference.parts.map(({ target, index, tag, text }) => ({ target, index, tag, text })),
      ).toEqual(
        c.expected.parts.map(({ target, index, tag, text }) => ({ target, index, tag, text })),
      );
      expect(reference.svg).toEqual(c.expected.svg);
    }
    const visual = reference ?? c.expected;
    await test.info().attach("actual-card-tabs.json", {
      body: JSON.stringify(actual),
      contentType: "application/json",
    });
    expect(actual.parts, c.id).toHaveLength(c.expected.parts.length);
    for (let i = 0; i < c.expected.parts.length; i++) {
      const a = actual.parts[i],
        w = c.expected.parts[i],
        cssPart = visual.parts[i];
      if (!a || !w || !cssPart) throw Error("missing actual native comparison part");
      const label = `${c.id} ${w.target}:${w.index}`;
      expect({ target: a.target, index: a.index, tag: a.tag, text: a.text }, label).toEqual({
        target: w.target,
        index: w.index,
        tag: w.tag,
        text: w.text,
      });
      expect(attrs(a.attributes), `${label} attrs`).toEqual(attrs(w.attributes));
      for (const field of ["computed", "before", "after"] as const)
        for (const [k, v] of Object.entries(cssPart[field])) {
          const got = a[field][k];
          if (got === v) continue;
          if (got?.endsWith("px") && v.endsWith("px"))
            expect(
              Math.abs(Number.parseFloat(got) - Number.parseFloat(v)),
              `${label} ${field}.${k}`,
            ).toBeLessThan(0.08);
          else expect(got, `${label} ${field}.${k}`).toBe(v);
        }
      for (const [k, v] of Object.entries(cssPart.rect))
        expect(
          Math.abs(Number((a.rect as Record<string, number>)[k]) - v),
          `${label} rect.${k}`,
        ).toBeLessThan(0.08);
      expect(a.offset, `${label} offsets`).toEqual(cssPart.offset);
    }
    for (const target of ["host", "root"] as const)
      for (const [k, v] of Object.entries(visual.geometry[target]))
        expect(
          Math.abs(Number(actual.geometry[target][k as "x" | "y" | "width" | "height"]) - v),
          `${c.id} geometry ${target}.${k}`,
        ).toBeLessThan(0.08);
    expect(actual.geometry.viewport).toEqual(c.expected.geometry.viewport);
    expect(actual.svg).toEqual(c.expected.svg);
    expect(errors).toEqual([]);
  });

test("Card Tabs independent SSR trees preserve all 49 mapped native profiles", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    for (const c of cases) {
      const response = await page.goto(
        `/components/card?csp=strict&tabs-audit=${encodeURIComponent(c.id)}`,
      );
      expect(response?.status(), c.id).toBe(200);
      const actual = await page.locator("#native-card-root").evaluate((root) => root.outerHTML);
      const trees = await page.evaluate(
        ({ actual, native }) => {
          const clean = (html: string) => html.replace(/\sstyle=("[^"]*"|'[^']*')/g, "");
          const parse = (html: string) =>
            new DOMParser()
              .parseFromString(clean(html), "text/html")
              .getElementById("native-card-root");
          type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
          const tree = (n: Node): Tree | null => {
            if (n.nodeType === Node.TEXT_NODE) return n.textContent || null;
            if (!(n instanceof Element) || ["TEMPLATE", "STYLE"].includes(n.tagName)) return null;
            const values: Record<string, string> = {};
            for (const a of n.attributes) {
              if (a.name.startsWith("data-antgo-") || ["style", "lang"].includes(a.name)) continue;
              if (
                ["id", "aria-controls", "aria-labelledby"].includes(a.name) &&
                (a.value === "native-card-root-tabs" ||
                  a.value.startsWith("native-card-root-tabs-") ||
                  a.value === "null-more" ||
                  a.value === "null-more-popup" ||
                  /^antgo-[a-f0-9]+-skeleton-\d+$/.test(a.value))
              )
                continue;
              if (a.name === "class") {
                const v = [
                  ...new Set(
                    a.value
                      .split(/\s+/)
                      .filter((x) => x && !x.endsWith("-css-var") && !x.startsWith("css-var-")),
                  ),
                ]
                  .sort()
                  .join(" ");
                if (v) values[a.name] = v;
              } else values[a.name] = a.value;
            }
            const children: Tree[] = [];
            for (const child of [...n.childNodes].map(tree)) {
              if (child === null) continue;
              const last = children[children.length - 1];
              if (typeof child === "string" && typeof last === "string")
                children[children.length - 1] = last + child;
              else children.push(child);
            }
            return { tag: n.tagName, attrs: values, children };
          };
          const a = parse(actual),
            w = parse(native);
          if (!a || !w) throw Error("Card SSR roots missing");
          return { actual: tree(a), expected: tree(w) };
        },
        { actual, native: c.ssr.html },
      );
      expect(trees.actual, c.id).toEqual(trees.expected);
    }
  } finally {
    await context.close();
  }
});
