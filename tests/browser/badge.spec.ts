import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { displayReference, engineCSS } from "./display-reference";

type Health = { errors: string[]; pageErrors: string[] };
type Input = {
  kind: "badge" | "ribbon";
  props: { prefixCls?: string; scrollNumberPrefixCls?: string; [name: string]: unknown };
  antPrefix?: string;
};
type Part = {
  target: string;
  tag: string;
  classes: string[];
  attrs: Record<string, string>;
  computed: Record<string, string>;
  after: Record<string, string>;
};
type Vector = { html: string; id: string; input: Input; parts: Part[] };
type SSR = { id: string; input: Input; rawHTML: string };
type Fixture = {
  environment: { viewport: { width: number; height: number } };
  ssr: SSR[];
  computed: Vector[];
};
const fixturePath = path.resolve(__dirname, "../conformance/badge.json");
const root = (page: Page, id: string) => page.locator(`#${id}`);
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") log.errors.push(message.text());
  });
  return log;
}
function healthy(log: Health) {
  expect(log.errors).toEqual([]);
  expect(log.pageErrors).toEqual([]);
}
async function fixture(): Promise<Fixture> {
  return JSON.parse(await readFile(fixturePath, "utf8")) as Fixture;
}
async function open(page: Page) {
  const log = watch(page),
    response = await page.goto("/components/badge?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return log;
}
async function audit(page: Page, id: string, ready = true) {
  const response = await page.goto(`/components/badge?audit=${encodeURIComponent(id)}&csp=strict`);
  expect(response?.status()).toBe(200);
  if (ready) await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(root(page, "native-host")).toHaveCount(1);
  await expect(root(page, "native-host").locator(":scope > :first-child")).toBeAttached();
}
async function replace(page: Page, mode: string) {
  const region = root(page, "badge-region"),
    revision = Number(await region.getAttribute("data-antgo-revision")),
    response = page.waitForResponse("**/actions/badge-region");
  await root(page, "badge-region-replace").fill(mode);
  expect((await response).status()).toBe(200);
  await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
}
async function runtime(page: Page, action: "mount" | "destroy", id: string) {
  await page.evaluate(
    async ({ action, id }) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
        node = document.getElementById(id);
      if (!script || !node) throw Error("missing public Badge runtime/root");
      const module = await import(script.src);
      await module[action](node);
    },
    { action, id },
  );
}

test("all130 independent Badge and Ribbon SSR trees preserve live structure, titles and digit units", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const data = await fixture();
  expect(data.ssr).toHaveLength(130);
  const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: data.environment.viewport,
    }),
    page = await context.newPage(),
    log = watch(page);
  try {
    for (const vector of data.ssr) {
      await audit(page, `ssr-${vector.id}`, false);
      const result = await root(page, "native-host").evaluate(
        (host, { html, ribbon }) => {
          // Expected inline styles are excluded below and tested independently by the 401 CSS vectors.
          // Strip before parsing so the expected-only inert document does not violate this page's CSP.
          const parsed = new DOMParser().parseFromString(
              html.replace(/\sstyle="[^"]*"/g, ""),
              "text/html",
            ),
            expected = parsed.getElementById("native-host")?.firstElementChild,
            actual = host.firstElementChild;
          if (!actual || !expected) throw Error("missing actual or native primary Badge root");
          type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
          const tree = (node: Node, isRoot = false): Tree | null => {
            if (node.nodeType === Node.TEXT_NODE) return node.textContent || null;
            if (!(node instanceof Element) || node.tagName === "TEMPLATE") return null;
            const attrs: Record<string, string> = {};
            for (const attr of [...node.attributes].sort((a, b) => a.name.localeCompare(b.name))) {
              // Managed attributes/styles and inert sources are Go runtime adapters, not native live nodes.
              if (attr.name.startsWith("data-antgo-") || attr.name === "style") continue;
              // Native Ribbon exposes wrapper through ref.nativeElement but does not forward id.
              if (isRoot && ribbon && attr.name === "id") continue;
              if (attr.name === "class") {
                const classes = attr.value
                  .split(/\s+/)
                  .filter((value) => value && !value.startsWith("css-"))
                  .sort();
                if (classes.length) attrs.class = classes.join(" ");
              } else attrs[attr.name] = attr.value;
            }
            return {
              tag: node.tagName.toLowerCase(),
              attrs,
              children: [...node.childNodes]
                .map((child) => tree(child))
                .filter((child): child is Tree => child !== null),
            };
          };
          return { actual: tree(actual, true), expected: tree(expected, true) };
        },
        { html: vector.rawHTML, ribbon: vector.input.kind === "ribbon" },
      );
      expect(result.actual, vector.id).toEqual(result.expected);
    }
    healthy(log);
  } finally {
    await context.close();
  }
});

const groups = ["default", "dark", "compact", "extra"] as const;
const partitions = groups.flatMap((group) => {
  const total = group === "extra" ? 1 : 3;
  return Array.from({ length: total }, (_, index) => ({ group, total, index }));
});
for (const { group, total, index } of partitions) {
  const suffix = total === 1 ? "" : ` (part ${index + 1}/${total})`;
  test(`independent ${group} Badge and Ribbon vectors compare every selected native part and CSS property${suffix}`, async ({
    page,
    browserName,
  }) => {
    test.setTimeout(90_000);
    const data = await fixture();
    expect(data.computed).toHaveLength(401);
    await page.setViewportSize(data.environment.viewport);
    const vectors = data.computed.filter((vector) => {
      if (group !== "extra") return vector.id.startsWith(`${group}-`);
      return !["default-", "dark-", "compact-"].some((prefix) => vector.id.startsWith(prefix));
    });
    expect(vectors).toHaveLength(group === "extra" ? 11 : 130);
    const log = watch(page);
    for (const vector of vectors.filter((_, position) => position % total === index)) {
      const [oracle] = await Promise.all([
        browserName === "firefox"
          ? displayReference(page, { family: "badge", input: vector.input, html: vector.html })
          : undefined,
        audit(page, vector.id),
      ]);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const measure = (surface: Page) =>
        root(surface, "native-host").evaluate(
          (host, { input, expected }) => {
            const current = host.firstElementChild;
            if (!current) throw Error("missing Badge native primary root");
            const prefix =
                input.props.prefixCls ||
                `${input.antPrefix || "ant"}-${input.kind === "ribbon" ? "ribbon" : "badge"}`,
              scroll =
                input.props.scrollNumberPrefixCls || `${input.antPrefix || "ant"}-scroll-number`,
              cls = (name: string) => `.${CSS.escape(name)}`;
            const indicatorSelector = [
              `${prefix}-count`,
              `${prefix}-dot`,
              `${prefix}-status-dot`,
              `${scroll}-custom-component`,
            ]
              .map(cls)
              .join(",");
            return expected.map((part) => {
              let node: Element | null = null;
              if (part.target === "root") node = current;
              else if (part.target === "indicator")
                node = current.querySelector(
                  input.kind === "ribbon" ? `:scope > ${cls(prefix)}` : indicatorSelector,
                );
              else if (part.target === "text")
                node = current.querySelector(cls(`${prefix}-status-text`));
              else if (part.target === "content")
                node = current.querySelector(cls(`${prefix}-content`));
              else if (part.target === "corner")
                node = current.querySelector(cls(`${prefix}-corner`));
              else if (part.target.startsWith("digit-"))
                node =
                  current.querySelectorAll(cls(`${scroll}-only`))[Number(part.target.slice(6))] ??
                  null;
              if (!node) throw Error(`missing Badge native part ${part.target}`);
              const css = getComputedStyle(node),
                after = getComputedStyle(node, "::after"),
                attrs: Record<string, string> = {};
              for (const attr of [...node.attributes]) {
                if (["style", "class"].includes(attr.name) || attr.name.startsWith("data-antgo-"))
                  continue;
                if (part.target === "root" && input.kind === "ribbon" && attr.name === "id")
                  continue;
                attrs[attr.name] = attr.value;
              }
              return {
                target: part.target,
                tag: node.tagName.toLowerCase(),
                classes: [...node.classList].filter((name) => !name.startsWith("css-")).sort(),
                attrs,
                computed: Object.fromEntries(
                  Object.keys(part.computed).map((key) => [key, css.getPropertyValue(key)]),
                ),
                after: Object.fromEntries(
                  Object.keys(part.after).map((key) => [key, after.getPropertyValue(key)]),
                ),
              };
            });
          },
          { input: vector.input, expected: vector.parts },
        );
      const actual = await measure(page);
      const visual = oracle ? await measure(oracle) : vector.parts;
      const expected = vector.parts.map((part, index) => {
        const reference = visual[index];
        if (!reference) throw Error("missing Badge style reference");
        return {
          ...part,
          computed: engineCSS(part.computed, reference.computed),
          after: engineCSS(part.after, reference.after),
          classes: [...part.classes].sort(),
        };
      });
      expect(actual, vector.id).toEqual(expected);
      // A missing expected part must not be hidden by selecting only the known vector entries.
      const counts = await root(page, "native-host").evaluate((host, input) => {
        const primary = host.firstElementChild;
        if (!primary) throw Error("missing primary Badge root");
        const prefix =
            input.props.prefixCls ||
            `${input.antPrefix || "ant"}-${input.kind === "ribbon" ? "ribbon" : "badge"}`,
          scroll = input.props.scrollNumberPrefixCls || `${input.antPrefix || "ant"}-scroll-number`,
          cls = (name: string) => `.${CSS.escape(name)}`;
        return {
          indicators: primary.querySelectorAll(
            input.kind === "ribbon"
              ? `:scope > ${cls(prefix)}`
              : [
                  `${prefix}-count`,
                  `${prefix}-dot`,
                  `${prefix}-status-dot`,
                  `${scroll}-custom-component`,
                ]
                  .map(cls)
                  .join(","),
          ).length,
          digits: primary.querySelectorAll(cls(`${scroll}-only`)).length,
        };
      }, vector.input);
      expect(counts, vector.id).toEqual({
        indicators: vector.parts.filter((part) => part.target === "indicator").length,
        digits: vector.parts.filter((part) => part.target.startsWith("digit-")).length,
      });
    }
    healthy(log);
  });
}

test("Badge document has its own component heading and live Badge and Ribbon owners", async ({
  page,
}) => {
  const log = await open(page);
  await expect(page.getByRole("heading", { level: 1, name: /^Badge / })).toHaveCount(1);
  await expect(root(page, "badge-live")).toHaveCount(1);
  await expect(root(page, "ribbon-live")).toHaveCount(1);
  await expect(root(page, "badge-region")).toHaveCount(1);
  healthy(log);
});

test("bound Badge rolls nine to ten and back, preserving its root through zero and clear @smoke", async ({
  page,
}) => {
  const log = await open(page),
    badge = root(page, "badge-live"),
    original = await badge.elementHandle(),
    count = badge.locator(".ant-badge-count");
  await expect(count).toHaveAttribute("title", "9");
  await expect(count).toHaveText("9");
  await root(page, "badge-count-up").click();
  await expect(count).toHaveAttribute("title", "10");
  await expect(count).toHaveText("10");
  await expect(count.locator(".ant-scroll-number-only")).toHaveCount(2);
  await root(page, "badge-count-down").click();
  await expect(count).toHaveAttribute("title", "9");
  await expect(count).toHaveText("9");
  await expect(count.locator(".ant-scroll-number-only")).toHaveCount(1);
  await root(page, "badge-count-zero").click();
  await expect(count).toHaveCount(0);
  await root(page, "badge-count-clear").click();
  await expect(count).toHaveCount(0);
  expect(await original?.evaluate((node) => node === document.getElementById("badge-live"))).toBe(
    true,
  );
  healthy(log);
});

test("Badge keeps the latest count when a digit stays unchanged before reversing", async ({
  page,
}) => {
  const log = await open(page);
  const badge = root(page, "badge-live");
  const digits = badge.locator(".ant-scroll-number-only");
  await root(page, "badge-count-nineteen").click();
  await expect(digits).toHaveCount(2);
  await expect(digits.last()).toHaveText("9");
  const down = await root(page, "badge-count-eighteen").evaluate((button) => {
    (button as HTMLElement).click();
    const ones = document.querySelector("#badge-live .ant-scroll-number-only:last-child");
    if (!ones) throw Error("missing ones digit");
    return [ones.getAttribute("data-antgo-badge-shift"), ones.textContent, ones.childElementCount];
  });
  expect(down).toEqual(["-1", "89", 2]);
  await expect(digits.last()).toHaveText("8");
  await expect(digits.last()).toHaveCSS("transition-property", "none");
  healthy(log);
});

test("Region updates consume new count props and preserve independent body drafts until reset", async ({
  page,
}) => {
  const log = await open(page),
    badge = root(page, "badge-region-kept"),
    draft = root(page, "badge-region-draft");
  await expect(badge.locator(".ant-badge-count")).toHaveText("9");
  await draft.fill("正文区域草稿");
  await replace(page, "zero");
  await expect(badge.locator(".ant-badge-count")).toHaveCount(0);
  await expect(draft).toHaveValue("正文区域草稿");
  await replace(page, "same");
  await expect(badge.locator(".ant-badge-count")).toHaveText("9");
  await expect(draft).toHaveValue("正文区域草稿");
  await replace(page, "reset");
  await expect(badge.locator(".ant-badge-count")).toHaveText("9");
  await expect(draft).toHaveValue("区域草稿");
  healthy(log);
});

test("a custom count owns its Input separately from the body and releases it when numeric count returns", async ({
  page,
}) => {
  const log = await open(page),
    body = root(page, "badge-region-draft"),
    custom = root(page, "badge-region-custom-draft");
  await body.fill("独立正文草稿");
  await replace(page, "custom");
  await expect(custom).toHaveValue("计数草稿");
  await expect(body).toHaveValue("独立正文草稿");
  await custom.fill("独立计数草稿");
  await replace(page, "same");
  await expect(custom).toHaveCount(0);
  await expect(body).toHaveValue("独立正文草稿");
  await replace(page, "custom");
  await expect(custom).toHaveValue("计数草稿");
  await expect(body).toHaveValue("独立正文草稿");
  await replace(page, "zero");
  await expect(custom).toHaveCount(0);
  await expect(body).toHaveValue("独立正文草稿");
  healthy(log);
});

test("an empty Badge Provider clears inherited class and indicator styles as a whole object", async ({
  page,
}) => {
  const log = await open(page);
  await expect(root(page, "badge-provider")).toHaveClass(/(?:^|\s)badge-provider-class(?:\s|$)/);
  await expect(root(page, "badge-provider").locator(".ant-badge-count")).toHaveCSS(
    "font-weight",
    "700",
  );
  await expect(root(page, "badge-provider-clear")).not.toHaveClass(
    /(?:^|\s)badge-provider-class(?:\s|$)/,
  );
  await expect(root(page, "badge-provider-clear").locator(".ant-badge-count")).toHaveCSS(
    "font-weight",
    "400",
  );
  healthy(log);
});

test("Ribbon exposes its wrapper separately from the end indicator, content and corner", async ({
  page,
}) => {
  const log = await open(page),
    ribbon = root(page, "ribbon-live");
  await expect(ribbon).toHaveClass(/(?:^|\s)ant-ribbon-wrapper(?:\s|$)/);
  const indicator = ribbon.locator(":scope > .ant-ribbon");
  await expect(indicator).toHaveClass(/(?:^|\s)ant-ribbon-placement-end(?:\s|$)/);
  await expect(indicator.locator(":scope > .ant-ribbon-content")).toHaveText("推荐");
  await expect(indicator.locator(":scope > .ant-ribbon-corner")).toHaveCount(1);
  await expect(ribbon).toHaveCSS("position", "relative");
  await expect(indicator).toHaveCSS("position", "absolute");
  healthy(log);
});

test("actual theme buttons update local Badge metrics without remounting count or changing outside owners", async ({
  page,
}) => {
  const log = await open(page),
    badge = root(page, "badge-theme-root"),
    count = badge.locator(".ant-badge-count"),
    original = await count.elementHandle(),
    vectors = (await fixture()).computed;
  const dark = vectors
      .find((vector) => vector.id === "dark-count-number-5")
      ?.parts.find((part) => part.target === "indicator"),
    compact = vectors
      .find((vector) => vector.id === "compact-count-number-5")
      ?.parts.find((part) => part.target === "indicator");
  if (!dark || !compact) throw Error("missing independent native default metrics");
  await root(page, "badge-theme-dark").click();
  await expect(root(page, "badge-theme-panel")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await expect(count).toHaveCSS("background-color", dark.computed["background-color"] ?? "");
  await root(page, "badge-theme-compact").click();
  await expect(count).toHaveCSS("height", compact.computed.height ?? "");
  await expect(root(page, "badge-live").locator(".ant-badge-count")).toHaveCSS("height", "20px");
  await root(page, "badge-theme-token").click();
  await expect(count).toHaveCSS("height", "28px");
  await expect(count).toHaveAttribute("title", "18");
  expect(
    await original?.evaluate(
      (node) => node === document.querySelector("#badge-theme-root .ant-badge-count"),
    ),
  ).toBe(true);
  await root(page, "badge-theme-default").click();
  await expect(count).toHaveCSS("height", "20px");
  healthy(log);
});

test("public destroy and remount leave one bound count and a working owner", async ({ page }) => {
  const log = await open(page),
    badge = root(page, "badge-live"),
    original = await badge.elementHandle();
  await root(page, "badge-count-up").click();
  await expect(badge.locator(".ant-badge-count")).toHaveText("10");
  await runtime(page, "destroy", "badge-live");
  await runtime(page, "mount", "badge-live");
  await expect(badge.locator(".ant-badge-count")).toHaveCount(1);
  await expect(badge.locator(".ant-badge-count")).toHaveText("10");
  await root(page, "badge-count-down").click();
  await expect(badge.locator(".ant-badge-count")).toHaveText("9");
  expect(await original?.evaluate((node) => node === document.getElementById("badge-live"))).toBe(
    true,
  );
  healthy(log);
});

test("390px real touches operate counts, custom input and compact scope with strict CSP", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage(),
    log = await open(page);
  try {
    await root(page, "badge-count-up").tap();
    await expect(root(page, "badge-live").locator(".ant-badge-count")).toHaveText("10");
    await root(page, "badge-count-down").tap();
    await expect(root(page, "badge-live").locator(".ant-badge-count")).toHaveText("9");
    await replace(page, "custom");
    const input = root(page, "badge-region-custom-draft");
    await input.tap();
    await expect(input).toBeFocused();
    await input.fill("触摸计数草稿");
    await expect(input).toHaveValue("触摸计数草稿");
    await root(page, "badge-theme-compact").tap();
    const compact = (await fixture()).computed
      .find((vector) => vector.id === "compact-count-number-5")
      ?.parts.find((part) => part.target === "indicator");
    if (!compact) throw Error("missing native compact Badge metric");
    await expect(root(page, "badge-theme-root").locator(".ant-badge-count")).toHaveCSS(
      "height",
      compact.computed.height ?? "",
    );
    expect(
      await page.evaluate(() => ({
        viewport: innerWidth,
        page: document.documentElement.scrollWidth,
      })),
    ).toEqual({ viewport: 390, page: 390 });
    await expect(page.locator("[style]")).toHaveCount(0);
    expect(
      await page.locator("head style").evaluateAll((nodes) => {
        const nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce;
        return (
          Boolean(nonce) &&
          nodes.every(
            (node) =>
              node instanceof HTMLStyleElement && node.nonce === nonce && Boolean(node.sheet),
          )
        );
      }),
    ).toBe(true);
    const info = test.info();
    await info.attach("390px local compact Badge viewport", {
      body: await page.screenshot({ caret: "initial" }),
      contentType: "image/png",
    });
    healthy(log);
  } finally {
    await context.close();
  }
});

test("dot and showZero remain independent when numeric zero suppresses a dot", async ({ page }) => {
  const log = await open(page),
    badge = root(page, "badge-live");
  await root(page, "badge-count-zero").click();
  await expect(badge.locator(".ant-badge-count,.ant-badge-dot")).toHaveCount(0);
  await root(page, "badge-dot-toggle").click();
  await expect(badge.locator(".ant-badge-count,.ant-badge-dot")).toHaveCount(0);
  await root(page, "badge-zero-toggle").click();
  await expect(badge.locator(".ant-badge-count")).toHaveText("0");
  await expect(badge.locator(".ant-badge-dot")).toHaveCount(0);
  await root(page, "badge-count-up").click();
  await expect(badge.locator(".ant-badge-dot")).toHaveCount(1);
  await expect(badge.locator(".ant-badge-count")).toHaveCount(0);
  await root(page, "badge-count-clear").click();
  await expect(badge.locator(".ant-badge-dot")).toHaveCount(1);
  await root(page, "badge-dot-toggle").click();
  await expect(badge.locator(".ant-badge-count,.ant-badge-dot")).toHaveCount(0);
  healthy(log);
});

test("Badge count fragments retain both children through a public remount", async ({ page }) => {
  const log = await open(page);
  const owner = root(page, "badge-fragment");
  const grouped = owner.locator(':scope > [data-antgo-badge-custom="badge-fragment"]');
  await expect(grouped).toHaveCSS("display", "contents");
  await expect(grouped.locator(":scope > strong")).toHaveText("3");
  await expect(grouped.locator(":scope > span")).toHaveText("条新消息");
  await runtime(page, "destroy", "badge-fragment");
  await runtime(page, "mount", "badge-fragment");
  await expect(grouped.locator(":scope > *")).toHaveCount(2);
  await expect(owner.locator("sup")).toHaveCount(0);
  healthy(log);
});

test("Showcase Badge toggles counts in place and animates hidden indicators", async ({ page }) => {
  const healthy = await openComponent(page, "/components/badge?example=badge-demo-no-wrapper");
  const sample = page.locator("#badge-demo-no-wrapper .demo-stage");
  const badges = sample.locator(".ant-badge");
  const toggle = sample.getByRole("switch");
  const motion = await badges.nth(1).evaluateHandle((node) => {
    const state = { node, leaving: false };
    node.addEventListener("animationstart", (event) => {
      if (event instanceof AnimationEvent && event.animationName.endsWith("badge-alone-out"))
        state.leaving = true;
    });
    return state;
  });
  await toggle.click();
  await expect
    .poll(() => motion.evaluate((state) => state.leaving && state.node.isConnected))
    .toBe(true);
  await expect(badges).toHaveText(["0", "", "", ""]);
  await expect(badges.nth(2).locator('svg[data-icon="clock-circle"]')).toBeHidden();
  await toggle.click();
  await expect(badges).toHaveText(["11", "25", "", "99+"]);
  await expect(badges.nth(2).locator('svg[data-icon="clock-circle"]')).toBeVisible();
  await healthy();
});
