import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";
import { displayReference, engineCSS } from "./display-reference";

type Part = {
  target: string;
  index: number;
  tag: string;
  attributes: Record<string, string>;
  computed: Record<string, string>;
  after?: Record<string, string>;
};
type Case = {
  rawNativeHTML: string;
  id: string;
  input: {
    referenceOnly?: boolean;
    viewport?: { width: number; height: number };
    reducedMotion?: "reduce" | "no-preference";
  };
  expected: { prefix: string; parts: Part[] };
};
const root = (page: Page, id: string) => page.locator(`#${id}`);
async function open(page: Page, query = "") {
  const response = await page.goto(`/components/progress?csp=strict&fixtures=1${query}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !m.text().startsWith("Warning: [antd: Progress]") &&
      !m.text().startsWith("[antgo: Progress]")
    )
      errors.push(m.text());
  });
  return errors;
}
const computedBatches = 12;
for (let batch = 0; batch < computedBatches; batch++)
  test(`Progress independent native computed batch ${batch + 1}`, async ({ page, browserName }) => {
    const fixture = JSON.parse(
      await readFile(path.resolve(__dirname, "../conformance/progress.json"), "utf8"),
    ) as { computed: { cases: Case[] } };
    const cases = fixture.computed.cases.filter(
        (c, index) => !c.input.referenceOnly && index % computedBatches === batch,
      ),
      errors = health(page);
    let media: "reduce" | "no-preference" | undefined;
    for (const c of cases) {
      await test.step(c.id, async () => {
        const size = c.input.viewport ?? { width: 1280, height: 720 };
        const previous = page.viewportSize();
        if (size.width !== previous?.width || size.height !== previous.height)
          await page.setViewportSize(size);
        const reducedMotion = c.input.reducedMotion ?? "no-preference";
        if (media !== reducedMotion) {
          await page.emulateMedia({ reducedMotion });
          media = reducedMotion;
        }
        const [oracle] = await Promise.all([
          browserName === "firefox"
            ? displayReference(page, { family: "progress", input: c.input, html: c.rawNativeHTML })
            : undefined,
          open(page, `&audit=${encodeURIComponent(c.id)}`),
        ]);
        await page.evaluate(async () => {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          await Promise.all(
            document
              .getAnimations()
              .filter((a) => a instanceof CSSTransition)
              .map((a) => a.finished),
          );
        });
        const measure = (surface: Page) =>
          surface.evaluate(
            ({ expected, prefix }) => {
              const component = document.getElementById("native-progress-root");
              if (!component) throw Error("missing progress root");
              return expected.map((p) => {
                let node: Element | undefined;
                if (p.target === "root") node = component;
                else if (p.target === "body")
                  node = Array.from(component.children).find(
                    (n) =>
                      n.classList.contains(`${prefix}-body`) ||
                      n.classList.contains(`${prefix}-steps-body`),
                  );
                else {
                  const selectors =
                    p.target === "rail"
                      ? [`${prefix}-rail`, `${prefix}-circle-rail`]
                      : p.target === "track"
                        ? [`${prefix}-track`, `${prefix}-steps-item`, `${prefix}-circle-path`]
                        : [`${prefix}-indicator`];
                  node = component.querySelectorAll(
                    selectors.map((c) => `.${CSS.escape(c)}`).join(","),
                  )[p.index];
                }
                if (!node) throw Error(`missing ${p.target}/${p.index}`);
                const css = getComputedStyle(node);
                return {
                  tag: node.tagName,
                  computed: Object.fromEntries(
                    Object.keys(p.computed).map((k) => [k, css.getPropertyValue(k)]),
                  ),
                  after: p.after
                    ? Object.fromEntries(
                        Object.keys(p.after).map((k) => [
                          k,
                          getComputedStyle(node, "::after").getPropertyValue(k),
                        ]),
                      )
                    : undefined,
                };
              });
            },
            { expected: c.expected.parts, prefix: c.expected.prefix },
          );
        const actual = await measure(page);
        const visual = oracle ? await measure(oracle) : c.expected.parts;
        expect.soft(actual, c.id).toEqual(
          c.expected.parts.map((p, index) => {
            const reference = visual[index];
            if (!reference) throw Error("missing Progress style reference");
            return {
              tag: p.tag,
              computed: engineCSS(p.computed, reference.computed),
              after: p.after && reference.after ? engineCSS(p.after, reference.after) : p.after,
            };
          }),
        );
        expect(errors, c.id).toEqual([]);
      });
    }
  });
test("local numbers preserve root identity, clamped ARIA and independent success while drawing clamped values @smoke", async ({
  page,
}) => {
  const errors = health(page);
  await open(page);
  const bar = root(page, "progress-bound-line"),
    original = await bar.elementHandle();
  await root(page, "progress-set-120").click();
  await expect(bar).toHaveAttribute("aria-valuenow", "100");
  await expect(root(page, "progress-bound-dashboard")).toHaveAttribute("aria-valuenow", "100");
  await expect(
    root(page, "progress-bound-dashboard-indicator").locator("[aria-label=check]"),
  ).toHaveCount(1);
  await root(page, "progress-success-set").click();
  await expect(bar).toHaveAttribute("aria-valuenow", "100");
  await expect(root(page, "progress-bound-format-indicator")).toHaveText("完成 100%，成功 0%");
  await root(page, "progress-set--20").click();
  await expect(root(page, "progress-bound-dashboard")).toHaveAttribute("aria-valuenow", "0");
  await expect(root(page, "progress-bound-dashboard-indicator")).toHaveText("0%");
  expect(
    await original?.evaluate((n) => n === document.getElementById("progress-bound-line")),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("mini circle owns a real Tooltip and preserves its mounted managed draft while hidden", async ({
  page,
}) => {
  const errors = health(page);
  await open(page);
  await expect(root(page, "progress-mini-child")).toHaveCount(0);
  await root(page, "progress-mini-widget").hover();
  await expect(root(page, "progress-mini-child")).toBeVisible();
  await expect(root(page, "progress-mini-widget-indicator")).toHaveCSS("color", "rgb(18, 52, 86)");
  await root(page, "progress-mini-child").fill("live draft");
  await page.mouse.move(0, 0);
  await expect(root(page, "progress-mini-child")).toBeHidden();
  await root(page, "progress-mini-widget").hover();
  await expect(root(page, "progress-mini-child")).toHaveValue("live draft");
  expect(errors).toEqual([]);
});
test("theme and Provider use current component tokens without inheriting ComponentSize", async ({
  page,
}) => {
  const errors = health(page);
  await open(page);
  await expect(root(page, "progress-provider")).toHaveClass(/progress-provider-class/);
  await expect(root(page, "progress-provider-clear")).not.toHaveClass(/progress-provider-class/);
  await expect(root(page, "progress-provider").locator(".ant-progress-rail")).toHaveCSS(
    "height",
    "8px",
  );
  const track = root(page, "progress-theme-line").locator(".ant-progress-track"),
    before = await root(page, "progress-theme-circle").elementHandle();
  await root(page, "progress-theme-token").click();
  await expect(track).toHaveCSS("background-color", "rgb(114, 46, 209)");
  await expect(root(page, "progress-theme-circle-indicator")).toHaveCSS("font-size", "19px");
  await root(page, "progress-theme-dark").click();
  await expect(root(page, "progress-theme-circle-indicator")).toHaveCSS(
    "color",
    "rgba(255, 255, 255, 0.85)",
  );
  expect(
    await before?.evaluate((n) => n === document.getElementById("progress-theme-circle")),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("real Go Region reexecutes format and retains its keyed managed draft", async ({ page }) => {
  const errors = health(page);
  await open(page);
  await root(page, "progress-region-child").fill("kept draft");
  const response = page.waitForResponse("**/actions/progress-region");
  await root(page, "progress-region-editor").fill("80");
  expect((await response).status()).toBe(200);
  await expect(root(page, "progress-region-kept-indicator")).toContainText("80.0 / 12.0");
  await expect(root(page, "progress-region-child")).toHaveValue("kept draft");
  expect(errors).toEqual([]);
});

async function runtime(page: Page, id: string, action: "destroy" | "mount") {
  await page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
        node = document.getElementById(id);
      if (!entry || !node) throw Error("missing Progress runtime/root");
      const module = await import(entry.src);
      await module[action](node);
    },
    { id, action },
  );
}
async function region(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/progress-region");
  await root(page, "progress-region-editor").fill(mode);
  return response;
}
async function openProgressExamples(page: Page) {
  const errors = health(page);
  page.on("request", (request) => {
    if (request.method() === "POST") errors.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const response = await page.goto("/components/progress?csp=strict");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}

test("dynamic Progress animates both existing tracks on increase and decrease", async ({
  page,
}) => {
  const errors = await openProgressExamples(page);
  const demo = page.locator("#progress-demo-dynamic .demo-stage");
  const less = demo.getByRole("button", { name: "减少进度", exact: true });
  const more = demo.getByRole("button", { name: "增加进度", exact: true });
  const bars = demo.getByRole("progressbar");
  await expect(bars).toHaveCount(2);
  await expect(less).toBeDisabled();
  const tracks = '[data-antgo-progress-piece="track0"], [data-antgo-progress-piece="path0"]';
  await expect(demo.locator(tracks)).toHaveCount(2);
  // Listen on the original elements so a replacement cannot satisfy the assertions.
  const ended = await demo.evaluateHandle((container, selector) => {
    const counts = { width: 0, "stroke-dashoffset": 0 };
    for (const node of container.querySelectorAll(selector)) {
      node.addEventListener("transitionend", (event) => {
        const property = (event as TransitionEvent).propertyName;
        if (event.target === node && (property === "width" || property === "stroke-dashoffset"))
          counts[property]++;
      });
    }
    return counts;
  }, tracks);
  for (const [control, value, count] of [
    [more, "10", 1],
    [less, "0", 2],
  ] as const) {
    await control.click();
    await expect(bars.first()).toHaveAttribute("aria-valuenow", value);
    await expect(bars.last()).toHaveAttribute("aria-valuenow", value);
    await expect
      .poll(() => ended.jsonValue())
      .toEqual({ width: count, "stroke-dashoffset": count });
  }
  await expect(less).toBeDisabled();
  expect(errors).toEqual([]);
});

test("Progress preserves matching circle steps and dashboard motion across local updates", async ({
  page,
}) => {
  const errors = await openProgressExamples(page);

  const steps = page.locator("#progress-demo-circle-steps .demo-stage");
  const fixed = steps.getByRole("progressbar").first();
  const reference = await fixed.elementHandle();
  const dynamic = steps.getByRole("progressbar").last();
  const paths = dynamic.locator(".ant-progress-circle-path");
  const sliders = steps.getByRole("slider");
  const dashboard = page.locator("#progress-demo-dashboard .demo-stage");
  const retained = await paths.first().elementHandle();
  const motion = await steps.evaluateHandle((stage) => {
    const segments = new Set<EventTarget>();
    stage.addEventListener("transitionend", (event) => {
      if (
        event.target instanceof SVGCircleElement &&
        (event as TransitionEvent).propertyName === "stroke-dashoffset"
      ) {
        segments.add(event.target);
      }
    });
    return segments;
  });
  await expect(paths).toHaveCount(5);
  await expect(fixed).toHaveAttribute("aria-valuenow", "50");
  for (const [index, key, count] of [
    [1, "ArrowRight", 5],
    [0, "ArrowRight", 6],
    [0, "ArrowLeft", 5],
  ] as const) {
    await motion.evaluate((segments) => segments.clear());
    await sliders.nth(index).press(key);
    await expect(paths).toHaveCount(count);
    // As in antd, the five retained paths animate. The added path starts at its final size.
    await expect.poll(() => motion.evaluate((segments) => segments.size)).toBe(5);
    expect(await paths.first().evaluate((node, old) => node === old, retained)).toBe(true);
    expect(await fixed.evaluate((node, old) => node === old, reference)).toBe(true);
  }
  await expect(dynamic).toHaveAttribute("aria-valuenow", "100");

  const changed = await dashboard.evaluateHandle((stage) => {
    const properties = new Set<string>();
    stage.addEventListener("transitionend", (event) => {
      if (event.target instanceof SVGCircleElement)
        properties.add((event as TransitionEvent).propertyName);
    });
    return properties;
  });
  await dashboard.getByText("100", { exact: true }).click();
  await expect
    .poll(() => changed.evaluate((properties) => [...properties].sort()))
    .toEqual(["stroke-dasharray", "stroke-dashoffset"]);
  expect(errors).toEqual([]);
});

test("circle first effect, fast updates, exact100ms boundary and remount follow native duration lists", async ({
  page,
}) => {
  const errors = health(page);
  await page.clock.install({ time: new Date("2026-10-28T00:00:00Z") });
  await open(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const paths = root(page, "progress-bound-dashboard").locator(".ant-progress-circle-path"),
    duration = () =>
      paths.evaluateAll((ns) => ns.map((n) => getComputedStyle(n).transitionDuration));
  expect(await duration()).toEqual(["0.3s, 0.3s, 0.3s, 0.06s", "0.3s, 0.3s, 0.3s, 0.06s"]);
  // Dispatch the already-mounted real button action with a paused clock, excluding pointer-action waits from the native 100ms interval.
  const press = async (id: string) => root(page, id).dispatchEvent("click");
  await press("progress-set-75");
  await page.clock.runFor(50);
  await press("progress-set-25");
  expect(await duration()).toEqual(["0s, 0s", "0s, 0s"]);
  await page.clock.runFor(100);
  await press("progress-set-75");
  expect(await duration()).toEqual(["0.3s, 0.3s, 0.3s, 0.06s", "0.3s, 0.3s, 0.3s, 0.06s"]);
  await runtime(page, "progress-bound-dashboard", "destroy");
  await runtime(page, "progress-bound-dashboard", "mount");
  expect(await duration()).toEqual(["0.3s, 0.3s, 0.3s, 0.06s", "0.3s, 0.3s, 0.3s, 0.06s"]);
  expect(errors).toEqual([]);
});
test("failed Go Region preparations preserve current geometry, nonce styles and managed draft", async ({
  page,
}) => {
  await open(page);
  await root(page, "progress-region-child").fill("rollback draft");
  const bar = await root(page, "progress-region-kept").elementHandle(),
    before = await page
      .locator("head style")
      .evaluateAll((ns) => ns.map((n) => ({ id: n.id, text: n.textContent })));
  for (const mode of ["bad", "late"]) {
    expect((await region(page, mode)).status()).toBe(500);
    await expect(root(page, "progress-region-child")).toHaveValue("rollback draft");
    expect(await bar?.evaluate((n) => n === document.getElementById("progress-region-kept"))).toBe(
      true,
    );
    expect(
      await page
        .locator("head style")
        .evaluateAll((ns) => ns.map((n) => ({ id: n.id, text: n.textContent }))),
    ).toEqual(before);
  }
  expect((await region(page, "empty")).status()).toBe(200);
  await expect(root(page, "progress-region-kept")).toHaveCount(0);
  await expect(root(page, "progress-region-child")).toHaveCount(0);
  expect(
    await page
      .locator(
        'style[data-antgo-component-style="progress-region-kept"],style[data-antgo-component-style^="progress-region-kept:"]',
      )
      .count(),
  ).toBe(0);
});
test("Unique mini Tooltip retains independent caption styles through owner teardown and releases them at provider teardown", async ({
  page,
}) => {
  const errors = health(page);
  await open(page);
  await root(page, "progress-mini-unique").hover();
  const caption = root(page, "progress-mini-unique-indicator");
  await expect(caption).toBeVisible();
  await expect(caption).toHaveCSS("color", "rgb(250, 219, 20)");
  await expect(caption.locator('[aria-label="check"]')).toHaveCount(1);
  await runtime(page, "progress-mini-unique", "destroy");
  await expect(caption).toHaveCSS("color", "rgb(250, 219, 20)");
  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      marker = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-antgo-component="tooltip"][data-antgo-tooltip-provider]',
        ),
      ).find((n) => n.dataset.antgoTooltipProvider?.includes("progress-mini-unique-scope"));
    if (!entry || !marker) throw Error("missing unique provider marker");
    const module = await import(entry.src);
    await module.destroy(marker);
  });
  await expect(caption).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("real390 touch keeps controls, mini Tooltip and token actions available under strict CSP", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
  });
  try {
    const page = await context.newPage(),
      errors = health(page);
    await open(page);
    await root(page, "progress-set-75").tap();
    await expect(root(page, "progress-bound-dashboard")).toHaveAttribute("aria-valuenow", "75");
    await root(page, "progress-theme-token").tap();
    await expect(root(page, "progress-theme-circle-indicator")).toHaveCSS("font-size", "19px");
    expect(await page.locator('[data-antgo-component="progress"][style]').count()).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("explicit nil ARIA omission stays absent at mount and after bound model updates", async ({
  page,
}) => {
  const errors = health(page);
  await open(page);
  const bar = root(page, "progress-aria-omitted");
  await expect(bar).not.toHaveAttribute("aria-valuenow");
  await expect(bar).toHaveAttribute("aria-label", "自定义进度声明");
  await root(page, "progress-set-75").click();
  await expect(root(page, "progress-aria-omitted-indicator")).toHaveText("75%");
  await expect(bar).not.toHaveAttribute("aria-valuenow");
  await runtime(page, "progress-aria-omitted", "destroy");
  await runtime(page, "progress-aria-omitted", "mount");
  await expect(bar).not.toHaveAttribute("aria-valuenow");
  expect(errors).toEqual([]);
});

test("Region switching to mini Circle commits its 20px body before any deferred animation frame", async ({
  page,
}) => {
  const errors = health(page);
  await page.clock.install({ time: new Date("2026-10-28T02:00:00Z") });
  await open(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  expect((await region(page, "mini")).status()).toBe(200);
  const bar = root(page, "progress-region-kept"),
    body = bar.locator(":scope>.ant-progress-body");
  await expect(bar).toHaveClass(/ant-progress-inline-circle/);
  await expect(body).toHaveCSS("width", "20px");
  await expect(body).toHaveCSS("height", "20px");
  await page.clock.runFor(100);
  await expect(body).toHaveCSS("width", "20px");
  expect(errors).toEqual([]);
});

test("Showcase Progress redraws the existing circle throughout a drag with no POSTs", async ({
  page,
}) => {
  const errors = await openProgressExamples(page);
  const stage = page.locator("#progress-demo-circle-steps .demo-stage");
  const handle = stage.getByRole("slider", { name: "Custom count" });
  const circle = stage.getByRole("progressbar").last();
  const first = await circle.locator(".ant-progress-circle-path").first().elementHandle();
  const counts = await circle.evaluateHandle((node) => {
    const sizes = new Set<number>();
    const observer = new MutationObserver(() =>
      sizes.add(node.querySelectorAll(".ant-progress-circle-path").length),
    );
    observer.observe(node, { childList: true, subtree: true });
    return { sizes, observer };
  });
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  const rail = await stage.locator(".ant-slider-rail").first().boundingBox();
  if (!box || !rail) throw Error("missing circle controls");
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(rail.x + rail.width - 1, y, { steps: 15 });
  await expect(circle.locator(".ant-progress-circle-path")).toHaveCount(10);
  await page.mouse.move(rail.x + 1, y, { steps: 20 });
  await expect(circle.locator(".ant-progress-circle-path")).toHaveCount(2);
  await page.mouse.up();
  expect(
    await counts.evaluate(({ sizes, observer }) => {
      observer.disconnect();
      return sizes.size;
    }),
  ).toBeGreaterThan(4);
  expect(await first.evaluate((n) => n.isConnected)).toBe(true);
  expect(errors).toEqual([]);
});
