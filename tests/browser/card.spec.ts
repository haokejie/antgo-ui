import fs from "node:fs";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { displayReference } from "./display-reference";

type Part = {
  target: string;
  index: number;
  tag: string;
  text: string;
  attributes: Record<string, string>;
  computed: Record<string, string>;
  before: Record<string, string>;
  after: Record<string, string>;
  rect: Record<string, number>;
  offset: { width: number | null; height: number | null };
};
type Case = {
  id: string;
  input: {
    props?: { prefixCls?: string };
    provider?: { prefixCls?: string };
    viewport?: { width: number; height: number };
  };
  referenceOnly?: string;
  expected: { parts: Part[] };
  ssr: { html: string };
  hover?: { shadow: string; zIndex: string; borderColor: string; cursor: string };
};
const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/card.json"), "utf8"),
) as { cases: Case[]; foundationMappedCount: number };
const cases = fixture.cases.filter((c) => !c.referenceOnly);
if (cases.length !== 129 || fixture.foundationMappedCount !== 129)
  throw Error("Card native case mapping changed");
async function open(page: Page, audit?: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  const r = await page.goto(
    `/components/card?csp=strict&fixtures=1${audit ? `&audit=${encodeURIComponent(audit)}` : ""}`,
  );
  expect(r?.status()).toBe(200);
  expect(r?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(await page.title()).toBe("Card 卡片 · AntGo UI");
  return errors;
}
for (const c of cases)
  test(`Card independent computed ${c.id}`, async ({ page, browserName }) => {
    if (c.input.viewport) await page.setViewportSize(c.input.viewport);
    const errors = await open(page, c.id);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    const measure = (surface: Page, native = false) =>
      surface.locator("#native-card-host").evaluate(
        (host, { parts, keys, nativePrefix }) => {
          const root = host.firstElementChild;
          if (!root) throw Error("Card root missing");
          const prefix = nativePrefix ?? root.getAttribute("data-antgo-prefix") ?? "";
          const rows = [{ target: "root", index: 0, node: root }];
          for (const name of [
            "head",
            "head-wrapper",
            "head-title",
            "extra",
            "cover",
            "body",
            "actions",
            "grid",
            "meta",
            "meta-avatar",
            "meta-section",
            "meta-title",
            "meta-description",
          ]) {
            [...root.querySelectorAll(`.${CSS.escape(`${prefix}-${name}`)}`)].forEach(
              (node, index) => {
                rows.push({ target: name, index, node });
              },
            );
          }
          for (const [selector, target] of [
            [".ant-skeleton", "skeleton"],
            [".ant-skeleton-paragraph", "skeleton-paragraph"],
            [".ant-skeleton-paragraph>li", "skeleton-line"],
            [".ant-card-actions>li", "action-li"],
            [".ant-card-actions>li>span", "action-span"],
          ]) {
            if (!selector || !target) throw Error("selector missing");
            [...root.querySelectorAll(selector)].forEach((node, index) => {
              rows.push({ target, index, node });
            });
          }
          if (rows.length !== parts) throw Error(`Card parts ${rows.length} != ${parts}`);
          const css = (n: Element, pseudo?: string) =>
            Object.fromEntries(
              keys.map((k) => [k, getComputedStyle(n, pseudo).getPropertyValue(k)]),
            );
          return rows.map(({ target, index, node }) => {
            const r = node.getBoundingClientRect();
            return {
              target,
              index,
              tag: node.tagName,
              text: node.textContent ?? "",
              attributes: Object.fromEntries([...node.attributes].map((a) => [a.name, a.value])),
              computed: css(node),
              before: css(node, "::before"),
              after: css(node, "::after"),
              rect: { x: r.x, y: r.y, width: r.width, height: r.height },
              offset: {
                width: node instanceof HTMLElement ? node.offsetWidth : null,
                height: node instanceof HTMLElement ? node.offsetHeight : null,
              },
            };
          });
        },
        {
          nativePrefix: native
            ? (c.input.props?.prefixCls ?? `${c.input.provider?.prefixCls ?? "ant"}-card`)
            : undefined,
          parts: c.expected.parts.length,
          keys: Object.keys(c.expected.parts[0]?.computed ?? {}),
        },
      );
    const actual = await measure(page);
    const visual =
      browserName === "firefox"
        ? await measure(
            await displayReference(page, { family: "card", input: c.input, html: c.ssr.html }),
            true,
          )
        : c.expected.parts;
    for (const [i, w] of c.expected.parts.entries()) {
      const reference = visual[i];
      if (!reference) throw Error("missing Card visual reference");
      const a = actual[i];
      if (!a) throw Error("Card missing part");
      const label = `${c.id} ${w.target}:${w.index}`;
      expect(a.target, label).toBe(w.target);
      expect(a.index, label).toBe(w.index);
      expect(a.tag, label).toBe(w.tag);
      expect(a.text, label).toBe(w.text);
      const attrs = (v: Record<string, string>, expected: Record<string, string>) =>
        Object.fromEntries(
          Object.entries(v)
            .filter(
              ([k]) =>
                !k.startsWith("data-antgo-") &&
                k !== "style" &&
                k !== "lang" &&
                (k !== "id" || Object.hasOwn(expected, k)),
            )
            .map(([k, v]) => [
              k,
              k === "class"
                ? [
                    ...new Set(
                      v
                        .split(/\s+/)
                        .filter(
                          (x) =>
                            x &&
                            !x.endsWith("-css-var") &&
                            !x.startsWith("css-var-") &&
                            x !== "native-card-scope",
                        ),
                    ),
                  ]
                    .sort()
                    .join(" ")
                : v,
            ])
            .filter(([k, v]) => k !== "class" || v !== ""),
        );
      expect(attrs(a.attributes, w.attributes), `${label} attributes`).toEqual(
        attrs(w.attributes, w.attributes),
      );
      for (const field of ["computed", "before", "after"] as const)
        for (const [k, v] of Object.entries(reference[field])) {
          const got = a[field][k];
          if (got === v) continue;
          if (got?.endsWith("px") && v.endsWith("px")) {
            expect(
              Math.abs(Number.parseFloat(got) - Number.parseFloat(v)),
              `${label} ${field}.${k}`,
            ).toBeLessThan(0.07);
          } else expect(got, `${label} ${field}.${k}`).toBe(v);
        }
      for (const [k, v] of Object.entries(reference.rect))
        expect(
          Math.abs(Number((a.rect as Record<string, number>)[k]) - v),
          `${label} rect.${k}`,
        ).toBeLessThan(0.08);
      expect(a.offset, `${label} offset`).toEqual(reference.offset);
    }
    if (c.hover) {
      const target =
        c.id === "hoverable"
          ? page.locator("#native-card-root")
          : page.locator(".ant-card-grid").first();
      await target.hover();
      await expect(target).toHaveCSS("box-shadow", c.hover.shadow);
      await expect(target).toHaveCSS("cursor", c.hover.cursor);
      await expect(target).toHaveCSS("z-index", c.hover.zIndex);
      await expect(target).toHaveCSS("border-color", c.hover.borderColor);
    }
    await expect(page.locator("[style]")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
for (let partition = 0; partition < 5; partition++)
  test(`Card independent SSR tree partition ${partition + 1}`, async ({ browser }) => {
    test.setTimeout(180000);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const diffs: unknown[] = [];
    try {
      for (const c of cases.filter((_, i) => i % 5 === partition)) {
        const r = await page.goto(`/components/card?csp=strict&audit=${encodeURIComponent(c.id)}`);
        expect(r?.status(), c.id).toBe(200);
        const result = await page.locator("#native-card-host").evaluate((host, html) => {
          const expected = new DOMParser()
            .parseFromString(html, "text/html")
            .getElementById("native-card-host");
          if (!expected) throw Error("Independent native host missing");
          type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
          const tree = (n: Node): Tree | null => {
            if (n.nodeType === Node.TEXT_NODE) return n.textContent || null;
            if (!(n instanceof Element) || ["STYLE", "TEMPLATE"].includes(n.tagName)) return null;
            const attrs: Record<string, string> = {};
            for (const a of [...n.attributes]) {
              if (
                a.name.startsWith("data-antgo-") ||
                a.name === "style" ||
                a.name === "lang" ||
                (a.name === "id" &&
                  n.hasAttribute("data-antgo-component") &&
                  n.id !== "native-card-root" &&
                  n.id !== "native-grid-a")
              )
                continue;
              if (a.name === "class") {
                const classes = [
                  ...new Set(
                    a.value
                      .split(/\s+/)
                      .filter(
                        (v) =>
                          v &&
                          !v.endsWith("-css-var") &&
                          !v.startsWith("css-var-") &&
                          v !== "native-card-scope",
                      ),
                  ),
                ].sort();
                if (classes.length) attrs.class = classes.join(" ");
              } else attrs[a.name] = a.value;
            }
            return {
              tag: n.tagName.toLowerCase(),
              attrs,
              children: [...n.childNodes].map(tree).filter((x): x is Tree => x !== null),
            };
          };
          return { actual: tree(host), expected: tree(expected) };
        }, c.ssr.html);
        try {
          expect(result.actual, c.id).toEqual(result.expected);
        } catch {
          diffs.push({ id: c.id, ...result });
        }
      }
      expect(diffs).toEqual([]);
    } finally {
      await context.close();
    }
  });
test("Card themes preserve child identity and action widths @smoke", async ({ page }) => {
  const errors = await open(page);
  const child = page.locator("#card-theme-input");
  await child.fill("kept");
  await child.evaluate((n) => {
    n.dataset.identity = "original";
  });
  await page.locator("#card-set-dark").click();
  await expect(page.locator("#card-theme-item")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await page.locator("#card-set-compact").click();
  await expect(child).toHaveValue("kept");
  await expect(child).toHaveAttribute("data-identity", "original");
  await page.locator("#card-set-token").click();
  await expect(page.locator("#card-theme-item > .ant-card-head")).toHaveCSS("min-height", "80px");
  await expect(page.locator("#card-theme-item > .ant-card-body")).toHaveCSS("padding-top", "32px");
  expect(errors).toEqual([]);
  await expect(page.locator("[style]")).toHaveCount(0);
});
async function region(page: Page, mode: string, status = 200) {
  const target = page.locator("#card-region-target"),
    rev = Number(await target.getAttribute("data-antgo-revision"));
  const response = page.waitForResponse("**/actions/card-region");
  await page.locator("#card-region-mode").fill(mode);
  expect((await response).status()).toBe(status);
  await expect(target).toHaveAttribute(
    "data-antgo-revision",
    String(rev + (status === 200 ? 1 : 0)),
  );
}
test("Card Region retains drafts, replaces loading children and rejects invalid CSS atomically", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#card-region-input").fill("kept draft");
  await region(page, "small");
  await expect(page.locator("#card-region-kept")).toHaveClass(/ant-card-small/);
  await expect(page.locator("#card-region-input")).toHaveValue("kept draft");
  await region(page, "loading");
  await expect(page.locator("#card-region-input")).toHaveCount(0);
  await expect(page.locator("#card-region-kept .ant-skeleton-paragraph > li")).toHaveCount(4);
  await region(page, "initial");
  await expect(page.locator("#card-region-input")).toHaveValue("卡片中的草稿");
  await page.locator("#card-region-input").fill("second draft");
  await region(page, "bad", 500);
  await expect(page.locator("#card-region-input")).toHaveValue("second draft");
  await region(page, "grid");
  await expect(page.locator("#card-region-kept")).toHaveClass(/ant-card-contain-grid/);
  await region(page, "reset");
  await expect(page.locator("#card-region-input")).toHaveValue("卡片中的草稿");
  await region(page, "empty");
  await expect(page.locator("#card-region-kept")).toHaveCount(0);
  expect(errors.filter((x) => !x.includes("500") && !x.includes("HTTP 500"))).toEqual([]);
});
test("Card literal prefix replacement is safe and remains distinct from native invalid selector reference", async ({
  page,
}) => {
  const errors = await open(page, "prefix-literal-dollar");
  await expect(page.locator("#native-card-root")).toHaveClass(/r\$&/);
  await expect(page.locator("#native-card-root")).toHaveCSS("border-top-width", "1px");
  expect(errors).toEqual([]);
});
test("Card mobile touch exposes the same real content and theme actions", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const errors = await open(page);
    await page.locator("#card-set-dark").tap();
    await expect(page.locator("#card-theme-item")).toHaveCSS("background-color", "rgb(20, 20, 20)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("Card public mount admits action styles only for actual owned contiguous items", async ({
  page,
}) => {
  const errors = await open(page);
  const results = await page.evaluate(async () => {
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!url) throw Error("missing runtime module");
    const runtime = await import(url);
    const root = document.getElementById("card-meta-card");
    if (!(root instanceof HTMLElement)) throw Error("missing Card");
    const original = root.dataset.antgoProps;
    if (!original) throw Error("missing Card descriptor");
    const item = root.querySelector<HTMLElement>(
      ':scope > [data-antgo-semantic-part="actions"] > li',
    );
    if (!item) throw Error("missing action");
    const list = item.parentElement;
    if (!list) throw Error("missing action list");
    const owner = item.dataset.antgoSemanticPartOwner,
      part = item.dataset.antgoSemanticPart;
    await runtime.destroy(root);
    const before = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML);
    const results = [];
    for (const tamper of [
      "count-mismatch",
      "large-count",
      "unsafe-count",
      "wrong-owner",
      "wrong-index",
      "wrong-container",
    ]) {
      const c = JSON.parse(original);
      if (tamper === "count-mismatch") c.actionCount = 4;
      if (tamper === "large-count") c.actionCount = 1_000_000_000;
      if (tamper === "unsafe-count") c.actionCount = Number.MAX_SAFE_INTEGER;
      if (tamper === "wrong-owner") item.dataset.antgoSemanticPartOwner = "other";
      if (tamper === "wrong-index") item.dataset.antgoSemanticPart = "action-1";
      let replacement: HTMLElement | undefined;
      if (tamper === "wrong-container") {
        replacement = document.createElement("div");
        for (const attr of list.attributes) replacement.setAttribute(attr.name, attr.value);
        replacement.append(...list.childNodes);
        list.replaceWith(replacement);
      }
      root.dataset.antgoProps = JSON.stringify(c);
      let error = "";
      try {
        await runtime.mount(root);
      } catch (e) {
        error = String(e);
      }
      results.push({
        tamper,
        error,
        unchanged:
          JSON.stringify(before) ===
          JSON.stringify([...document.head.querySelectorAll("style")].map((n) => n.outerHTML)),
      });
      if (replacement) {
        list.append(...replacement.childNodes);
        replacement.replaceWith(list);
      }
      if (owner !== undefined) item.dataset.antgoSemanticPartOwner = owner;
      if (part !== undefined) item.dataset.antgoSemanticPart = part;
      root.dataset.antgoProps = original;
    }
    await runtime.mount(root);
    await runtime.mount(root);
    return results;
  });
  for (const r of results) {
    expect(r.error, r.tamper).toContain("card:");
    expect(r.unchanged, r.tamper).toBe(true);
  }
  await expect(page.locator("#card-meta-card > .ant-card-actions > li")).toHaveCount(3);
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
