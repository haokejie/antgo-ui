import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Health = { errors: string[]; pageErrors: string[] };
type Part = {
  target: string;
  tag: string;
  classes: string[];
  attrs: Record<string, string>;
  computed: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  rect: Record<string, number>;
};
type Input = { props: Record<string, unknown>; child?: { kind: string }; antPrefix?: string };
type Vector = {
  id: string;
  input: Input;
  expected: { parts: Part[]; bodyTooltipCount: number; text: string | null };
};
type Fixture = {
  capture: { viewport: { width: number; height: number } };
  ssr: { count: number; cases: { id: string; rawHTML: string }[] };
  computed: { count: number; partCount: number; cases: Vector[] };
  geometry: { cases: Vector[] };
};
const url = "/components/tooltip?csp=strict&fixtures=1";
const node = (page: Page, id: string) => page.locator(`#${id}`);
const content = (page: Page, owner: string) => node(page, `${owner}-content`);
const popup = (page: Page, owner: string) => node(page, `${owner}-popup`);
const trigger = (page: Page, owner: string) => node(page, `${owner}-trigger`);
const fixture = async () =>
  JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tooltip.json"), "utf8"),
  ) as Fixture;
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
async function open(page: Page) {
  const log = watch(page),
    response = await page.goto(url);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return log;
}
async function audit(page: Page, id: string, ready = true) {
  expect(
    (await page.goto(`/components/tooltip?audit=${encodeURIComponent(id)}&csp=strict`))?.status(),
  ).toBe(200);
  if (ready) await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(node(page, "native-host")).toHaveCount(1);
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((elements) =>
      elements.map((element) => ({ id: element.id, text: element.textContent })),
    );
}
async function frames(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}
async function runtime(page: Page, action: "mount" | "destroy", id: string) {
  await page.evaluate(
    async ({ action, id }) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
        root = document.getElementById(id);
      if (!script || !root) throw Error("missing public Tooltip runtime/controller");
      const module = await import(script.src);
      await module[action](root);
    },
    { action, id },
  );
}
async function replace(page: Page, mode: string) {
  const region = node(page, "tooltip-region"),
    revision = Number(await region.getAttribute("data-antgo-revision")),
    response = page.waitForResponse("**/actions/tooltip-region");
  await node(page, "tooltip-region-replace").fill(mode);
  expect((await response).status()).toBe(200);
  await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
}
async function show(page: Page, owner: string, action: "hover" | "click" | "focus" = "hover") {
  await trigger(page, owner)[action]();
  await expect(content(page, owner)).toBeVisible();
  await expect(trigger(page, owner)).toHaveAttribute("aria-describedby", `${owner}-content`);
}

async function ensureRegionOpen(page: Page) {
  if (!(await content(page, "tooltip-region-kept").isVisible()))
    await trigger(page, "tooltip-region-kept").click();
  await expect(content(page, "tooltip-region-kept")).toBeVisible();
  await expect(trigger(page, "tooltip-region-kept")).toHaveAttribute(
    "aria-describedby",
    "tooltip-region-kept-content",
  );
}

async function parts(page: Page, expected: Part[]) {
  return page.evaluate((expected) => {
    const host = document.getElementById("native-host"),
      actualTrigger = [...(host?.children ?? [])].find(
        (element) => !["TEMPLATE", "STYLE"].includes(element.tagName),
      ),
      container = document.getElementById("native-tooltip"),
      actualPopup = container?.parentElement;
    return expected.map((part) => {
      const element =
        part.target === "trigger"
          ? actualTrigger
          : part.target === "popup"
            ? actualPopup
            : part.target === "container"
              ? container
              : actualPopup?.querySelector('[data-antgo-semantic-part="arrow"]');
      if (!element) return { target: part.target, missing: true };
      const css = getComputedStyle(element),
        attrs: Record<string, string> = {};
      for (const attr of [...element.attributes]) {
        if (attr.name.startsWith("data-antgo-") || ["class", "style"].includes(attr.name)) continue;
        // Go exposes known IDs for its transparent controller/popup/forwarded trigger.
        if (part.target === "popup" && attr.name === "id" && attr.value === "native-owner-popup")
          continue;
        if (
          part.target === "trigger" &&
          attr.name === "id" &&
          attr.value === "native-trigger" &&
          !Object.hasOwn(part.attrs, "id")
        )
          continue;
        attrs[attr.name] = attr.value;
      }
      return {
        target: part.target,
        tag: element.tagName.toLowerCase(),
        classes: [...element.classList]
          .filter((value) => !value.startsWith("css-dev-only-"))
          .sort(),
        attrs,
        computed: Object.fromEntries(
          Object.keys(part.computed).map((key) => [key, css.getPropertyValue(key)]),
        ),
        ...(part.before
          ? {
              before: Object.fromEntries(
                Object.keys(part.before).map((key) => [
                  key,
                  getComputedStyle(element, "::before").getPropertyValue(key),
                ]),
              ),
            }
          : {}),
        ...(part.after
          ? {
              after: Object.fromEntries(
                Object.keys(part.after).map((key) => [
                  key,
                  getComputedStyle(element, "::after").getPropertyValue(key),
                ]),
              ),
            }
          : {}),
      };
    });
  }, expected);
}
function comparable(part: Part) {
  return {
    target: part.target,
    tag: part.tag,
    classes: [...part.classes].sort(),
    attrs: part.attrs,
    computed: part.computed,
    ...(part.before ? { before: part.before } : {}),
    ...(part.after ? { after: part.after } : {}),
  };
}

test("all158 pinned Tooltip SSR trees retain native triggers and ARIA without rendering portals", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const data = await fixture(),
    context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: data.capture.viewport,
    }),
    page = await context.newPage(),
    log = watch(page);
  try {
    expect(data.ssr.count).toBe(158);
    expect(data.ssr.cases).toHaveLength(158);
    for (const vector of data.ssr.cases) {
      await audit(page, vector.id, false);
      const result = await node(page, "native-host").evaluate((host, html) => {
        // Expected-only inline styles are compared by the independent CSS vectors, never executed
        // in this strict-CSP document. Actual health/CSP errors remain unfiltered.
        const doc = new DOMParser().parseFromString(
            html.replace(/\sstyle="[^"]*"/g, ""),
            "text/html",
          ),
          expected = doc.getElementById("native-host")?.firstElementChild,
          actual = [...host.children].find(
            (element) => !["TEMPLATE", "STYLE"].includes(element.tagName),
          );
        if (!actual || !expected) throw Error("missing actual/native Tooltip trigger");
        type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
        const tree = (current: Node, nativeRoot = false): Tree | null => {
          if (current.nodeType === Node.TEXT_NODE) return current.textContent || null;
          if (!(current instanceof Element) || current.tagName === "TEMPLATE") return null;
          const attrs: Record<string, string> = {};
          for (const attr of [...current.attributes].sort((a, b) => a.name.localeCompare(b.name))) {
            if (attr.name.startsWith("data-antgo-") || attr.name === "style") continue;
            if (
              nativeRoot &&
              attr.name === "id" &&
              attr.value === "native-trigger" &&
              !expected.hasAttribute("id")
            )
              continue;
            if (attr.name === "class") {
              const classes = attr.value
                .split(/\s+/)
                .filter((value) => value && !value.startsWith("css-dev-only-"))
                .sort();
              if (classes.length) attrs.class = classes.join(" ");
            } else attrs[attr.name] = attr.value;
          }
          return {
            tag: current.tagName.toLowerCase(),
            attrs,
            children: [...current.childNodes]
              .map((child) => tree(child))
              .filter((child): child is Tree => child !== null),
          };
        };
        return { actual: tree(actual, true), expected: tree(expected, true) };
      }, vector.rawHTML);
      expect(result.actual, vector.id).toEqual(result.expected);
      await expect(page.getByRole("tooltip", { includeHidden: true })).toHaveCount(0);
    }
    healthy(log);
  } finally {
    await context.close();
  }
});

for (const group of ["base", "dark", "compact", "extra"] as const)
  test(`independent ${group} Tooltip CSS vectors retain every selected native part, attribute and pseudo-element`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const data = await fixture(),
      vectors = data.computed.cases.filter((vector) => {
        if (group === "extra") return vector.id.startsWith("extra-");
        if (group === "base")
          return !["extra-", "dark-", "compact-"].some((prefix) => vector.id.startsWith(prefix));
        return vector.id.startsWith(`${group}-`);
      }),
      log = watch(page);
    expect(data.computed.count).toBe(158);
    expect(data.computed.partCount).toBe(531);
    expect(vectors).toHaveLength(group === "base" ? 131 : group === "extra" ? 13 : 7);
    await page.setViewportSize(data.capture.viewport);
    for (const vector of vectors) {
      await audit(page, vector.id);
      const expected = vector.expected.parts.map(comparable);
      await expect
        .poll(() => parts(page, vector.expected.parts), { message: vector.id })
        .toEqual(expected);
      await expect(page.getByRole("tooltip", { includeHidden: true })).toHaveCount(
        vector.expected.bodyTooltipCount,
      );
      if (vector.expected.bodyTooltipCount)
        await expect(node(page, "native-tooltip")).toHaveText(vector.expected.text ?? "");
      await expect(page.locator('[data-antgo-semantic-part="arrow"]')).toHaveCount(
        vector.expected.parts.filter((part) => part.target === "arrow").length,
      );
      await expect(page.locator("[style]")).toHaveCount(0);
    }
    healthy(log);
  });

test("all27 pinned geometry vectors preserve trigger coordinates, flip/shift and custom align", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const data = await fixture(),
    log = watch(page);
  await page.setViewportSize(data.capture.viewport);
  expect(data.geometry.cases).toHaveLength(27);
  for (const vector of data.geometry.cases) {
    await audit(page, `g:${vector.id}`);
    await expect(node(page, "native-tooltip")).toBeVisible();
    const expected = vector.expected.parts.filter((part) =>
      ["trigger", "popup"].includes(part.target),
    );
    for (const part of expected) {
      const element =
        part.target === "trigger" ? node(page, "native-trigger") : node(page, "native-owner-popup");
      for (const property of ["x", "y", "width", "height"])
        await expect
          .poll(
            async () => {
              const bounds = await element.boundingBox();
              if (!bounds) return Infinity;
              return Math.abs(
                bounds[property as keyof typeof bounds] - (part.rect[property] ?? NaN),
              );
            },
            { message: `${vector.id} ${part.target}.${property}` },
          )
          .toBeLessThan(0.02);
    }
    const expectedPlacement = vector.expected.parts
      .find((part) => part.target === "popup")
      ?.classes.find((name) => name.includes("-placement-"));
    if (expectedPlacement) {
      await expect(node(page, "native-owner-popup")).toHaveClass(
        new RegExp(`(?:^|\\s)${expectedPlacement}(?:\\s|$)`),
      );
    } else {
      // Custom align points can match no builtin placement; native deliberately emits no class.
      await expect
        .poll(() =>
          node(page, "native-owner-popup").evaluate((element) =>
            [...element.classList].filter((name) => name.includes("-placement-")),
          ),
        )
        .toEqual([]);
    }
  }
  healthy(log);
});

test("default hover ignores focus, waits enter/leave delay and preserves the described-by chain @smoke", async ({
  page,
}) => {
  await page.clock.install();
  const log = await open(page),
    target = trigger(page, "tooltip-hover");
  // Focusability belongs to the supplied native child; adding it does not enable the focus action.
  await target.evaluate((element) => element.setAttribute("tabindex", "0"));
  await target.focus();
  await expect(target).toBeFocused();
  await expect(content(page, "tooltip-hover")).toHaveCount(0);
  const bounds = await target.boundingBox();
  if (!bounds) throw Error("missing hover trigger bounds");
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 50));
  // Coordinate input avoids a locator's RAF stability wait while the JS clock is paused.
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.clock.runFor(99);
  await expect(target).not.toHaveAttribute("aria-describedby", /tooltip-hover-content/);
  await expect(content(page, "tooltip-hover")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(target).toHaveAttribute("aria-describedby", "tooltip-hover-content");
  await page.clock.resume();
  await expect(content(page, "tooltip-hover")).toBeVisible();
  // Keep the pointer over the trigger while the popup enters. A hover retry
  // must not scroll the visible tooltip under the sticky site header.
  await content(page, "tooltip-hover").hover({ scroll: "none" });
  await expect(content(page, "tooltip-hover")).toBeVisible();
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 50));
  await page.mouse.move(1, 1);
  await page.clock.runFor(99);
  await expect(target).toHaveAttribute("aria-describedby", "tooltip-hover-content");
  await page.clock.runFor(1);
  await expect(target).not.toHaveAttribute("aria-describedby", /tooltip-hover-content/);
  await page.clock.resume();
  await expect(content(page, "tooltip-hover")).toBeHidden();
  await expect(content(page, "tooltip-hover")).toHaveCount(1);
  healthy(log);
});

test("focus action opens on focus and closes on blur without changing the trigger", async ({
  page,
}) => {
  const log = await open(page),
    original = await trigger(page, "tooltip-focus").elementHandle();
  await show(page, "tooltip-focus", "focus");
  await trigger(page, "tooltip-click").focus();
  await expect(content(page, "tooltip-focus")).toBeHidden();
  expect(
    await original?.evaluate(
      (element) => element === document.getElementById("tooltip-focus-trigger"),
    ),
  ).toBe(true);
  healthy(log);
});

test("click popup remains open, outside click and native portal Escape close it", async ({
  page,
}) => {
  const log = await open(page);
  await show(page, "tooltip-click", "click");
  await content(page, "tooltip-click").click();
  await expect(content(page, "tooltip-click")).toBeVisible();
  await page.locator("h1").click();
  await expect(content(page, "tooltip-click")).toBeHidden();
  await show(page, "tooltip-click", "click");
  await page.keyboard.press("Escape");
  await expect(content(page, "tooltip-click")).toBeHidden();
  healthy(log);
});

test("bound open and title keep closed cached text until a legitimate reopen", async ({ page }) => {
  const log = await open(page),
    editor = node(page, "tooltip-title-editor");
  await editor.fill("first bound tooltip");
  await node(page, "tooltip-live-toggle").click();
  await expect(content(page, "tooltip-live")).toHaveText("first bound tooltip");
  await node(page, "tooltip-live-toggle").click();
  await expect(content(page, "tooltip-live")).toBeHidden();
  await editor.fill("updated while hidden");
  await expect(content(page, "tooltip-live")).toHaveText("first bound tooltip");
  await node(page, "tooltip-live-toggle").click();
  await expect(content(page, "tooltip-live")).toBeVisible();
  await expect(content(page, "tooltip-live")).toHaveText("updated while hidden");
  healthy(log);
});

test("fresh updates hidden bound content while the default cache retains its old title", async ({
  page,
}) => {
  const log = await open(page),
    editor = node(page, "tooltip-title-editor");
  await editor.fill("shared first title");
  await node(page, "tooltip-live-toggle").click();
  await node(page, "tooltip-fresh-toggle").click();
  await expect(content(page, "tooltip-live")).toHaveText("shared first title");
  await expect(content(page, "tooltip-fresh")).toHaveText("shared first title");
  await node(page, "tooltip-live-toggle").click();
  await node(page, "tooltip-fresh-toggle").click();
  await expect(content(page, "tooltip-live")).toBeHidden();
  await expect(content(page, "tooltip-fresh")).toBeHidden();
  await editor.fill("shared update while hidden");
  await expect(content(page, "tooltip-live")).toHaveText("shared first title");
  await expect(content(page, "tooltip-fresh")).toHaveText("shared update while hidden");
  await node(page, "tooltip-live-toggle").click();
  await node(page, "tooltip-fresh-toggle").click();
  await expect(content(page, "tooltip-live")).toBeVisible();
  await expect(content(page, "tooltip-fresh")).toBeVisible();
  await expect(content(page, "tooltip-live")).toHaveText("shared update while hidden");
  await expect(content(page, "tooltip-fresh")).toHaveText("shared update while hidden");
  healthy(log);
});

test("cached owned content preserves draft, DOM identity and caret across hide/show", async ({
  page,
}) => {
  const log = await open(page);
  await node(page, "tooltip-cache-toggle").click();
  const input = node(page, "tooltip-cache-draft");
  await expect(input).toBeVisible();
  const original = await input.elementHandle();
  await input.fill("cached tooltip draft");
  await input.evaluate((element) =>
    (element as HTMLInputElement).setSelectionRange(2, 7, "backward"),
  );
  await node(page, "tooltip-cache-toggle").click();
  await expect(content(page, "tooltip-cache")).toBeHidden();
  await expect(input).toHaveCount(1);
  await node(page, "tooltip-cache-toggle").click();
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("cached tooltip draft");
  expect(
    await original?.evaluate(
      (element) => element === document.getElementById("tooltip-cache-draft"),
    ),
  ).toBe(true);
  expect(
    await input.evaluate((element) => [
      (element as HTMLInputElement).selectionStart,
      (element as HTMLInputElement).selectionEnd,
      (element as HTMLInputElement).selectionDirection,
    ]),
  ).toEqual([2, 7, "backward"]);
  healthy(log);
});

test("destroyOnHidden removes owned input and recreates its initial state", async ({ page }) => {
  const log = await open(page);
  await node(page, "tooltip-destroy-toggle").click();
  const input = node(page, "tooltip-destroy-draft");
  await expect(input).toBeVisible();
  const original = await input.elementHandle(),
    initial = await input.inputValue();
  await input.fill("discard on hidden");
  await node(page, "tooltip-destroy-toggle").click();
  await expect(input).toHaveCount(0);
  expect(await original?.evaluate((element) => element.isConnected)).toBe(false);
  await node(page, "tooltip-destroy-toggle").click();
  await expect(input).toHaveValue(initial);
  expect(
    await original?.evaluate(
      (element) => element === document.getElementById("tooltip-destroy-draft"),
    ),
  ).toBe(false);
  await input.fill("recreated owned input works");
  await expect(input).toHaveValue("recreated owned input works");
  healthy(log);
});

test("custom popup container owns the portal without losing trigger or theme", async ({ page }) => {
  const log = await open(page);
  await show(page, "tooltip-container");
  expect(
    await popup(page, "tooltip-container").evaluate((element) =>
      document.getElementById("tooltip-host")?.contains(element),
    ),
  ).toBe(true);
  expect(
    await trigger(page, "tooltip-container").evaluate((element) =>
      document.getElementById("tooltip-host")?.contains(element),
    ),
  ).toBe(true);
  await expect(popup(page, "tooltip-container")).toHaveAttribute(
    "data-antgo-theme",
    (await node(page, "tooltip-container").getAttribute("data-antgo-theme")) ?? "",
  );
  healthy(log);
});

test("a portal tracks a trigger when its parent becomes scrollable after mount", async ({
  page,
}) => {
  const log = await open(page);
  const target = trigger(page, "tooltip-click");
  const tip = popup(page, "tooltip-click");
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce ?? "";
    style.textContent = `
      #tooltip-basic-demo .spin-demo-list {
        display: block; height: 180px; padding-top: 80px; overflow: auto;
      }
      #tooltip-basic-demo .spin-demo-list::after { content: ""; display: block; height: 200px; }
    `;
    document.head.append(style);
  });
  await show(page, "tooltip-click", "click");
  await expect(tip).toHaveCSS("transform", "none");
  await frames(page);
  const top = () =>
    tip.evaluate((node) => {
      if (!(node instanceof HTMLElement)) throw Error("Missing tooltip layout box");
      return node.offsetTop;
    });
  const before = await top();
  await target.evaluate((node) => {
    if (!node.parentElement) throw Error("Missing scroll container");
    node.parentElement.scrollBy(0, 24);
  });
  await expect.poll(top).toBe(before - 24);
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  healthy(log);
});

test("position-only movement waits for public ForceAlign while target resizing is observed", async ({
  page,
}) => {
  const log = await open(page);
  await expect(content(page, "tooltip-force")).toBeVisible();
  // The first visible native popup is still scaled by its enter animation. Measure final geometry.
  await expect(popup(page, "tooltip-force")).toHaveCSS("transform", "none");
  await frames(page);
  const initial = await popup(page, "tooltip-force").boundingBox();
  expect(initial).not.toBeNull();
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.id = "tooltip-consumer-move";
    style.nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce ?? "";
    style.textContent = "#tooltip-force-trigger{transform:translateX(60px)}";
    document.head.append(style);
  });
  await frames(page);
  await expect
    .poll(async () => (await popup(page, "tooltip-force").boundingBox())?.x)
    .toBe(initial?.x);
  await node(page, "tooltip-force-align").click();
  await expect
    .poll(async () => (await popup(page, "tooltip-force").boundingBox())?.x)
    .toBeCloseTo((initial?.x ?? NaN) + 60, 1);
  await page.evaluate(() => {
    const style = document.getElementById("tooltip-consumer-move");
    if (style) style.textContent += "#tooltip-force-trigger{width:220px}";
  });
  await expect
    .poll(async () => (await popup(page, "tooltip-force").boundingBox())?.x)
    .not.toBeCloseTo((initial?.x ?? NaN) + 60, 1);
  healthy(log);
});

test("UniqueProvider replaces one shared tooltip owner and preserves its container colors and semantics", async ({
  page,
}) => {
  const log = await open(page),
    back = page.locator(".ant-tooltip-unique-container");
  // Independent locked AntD native probe: the same containerStyle/ClassNames are forwarded
  // to both the foreground container and the single physical unique background.
  const expected = [
    {
      owner: "tooltip-unique-a",
      cls: "container-a",
      background: "rgb(255, 255, 255)",
      color: "rgb(0, 0, 0)",
      weight: "700",
      borderWidth: "3px",
      borderColor: "rgb(255, 0, 0)",
      radius: "13px",
    },
    {
      owner: "tooltip-unique-b",
      cls: "container-b",
      background: "rgb(18, 52, 86)",
      color: "rgb(255, 255, 255)",
      weight: "400",
      borderWidth: "4px",
      borderColor: "rgb(0, 255, 255)",
      radius: "9px",
    },
  ];
  await show(page, "tooltip-unique-a", "click");
  await expect(back).toHaveCount(1);
  const originalBack = await back.elementHandle();
  for (const [index, row] of expected.entries()) {
    if (index > 0) await show(page, row.owner, "click");
    await expect(back).toHaveCount(1);
    await expect(back).toHaveClass(new RegExp(`(?:^|\\s)${row.cls}(?:\\s|$)`));
    await expect(content(page, row.owner)).toHaveClass(new RegExp(`(?:^|\\s)${row.cls}(?:\\s|$)`));
    for (const [property, value] of Object.entries({
      "background-color": row.background,
      color: row.color,
      "font-weight": row.weight,
      "border-top-width": row.borderWidth,
      "border-top-style": "solid",
      "border-top-color": row.borderColor,
      "border-radius": row.radius,
    })) {
      await expect(back).toHaveCSS(property, value);
      await expect(content(page, row.owner)).toHaveCSS(property, value);
    }
    expect(
      await originalBack?.evaluate(
        (element) => element === document.querySelector(".ant-tooltip-unique-container"),
      ),
    ).toBe(true);
    await expect(popup(page, row.owner).locator(".ant-tooltip-arrow")).toHaveCount(0);
  }
  await expect(content(page, "tooltip-unique-a")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(content(page, "tooltip-unique-b")).toBeHidden();
  healthy(log);
});

test("keyed Region restores current popup draft while reset creates fresh title content", async ({
  page,
}) => {
  const log = await open(page);
  await ensureRegionOpen(page);
  const input = node(page, "tooltip-region-draft"),
    initial = await input.inputValue();
  await input.fill("region tooltip draft");
  await replace(page, "same");
  await ensureRegionOpen(page);
  await expect(input).toHaveValue("region tooltip draft");
  await replace(page, "reset");
  await ensureRegionOpen(page);
  await expect(input).toHaveValue(initial);
  await input.fill("reset popup remains usable");
  await expect(input).toHaveValue("reset popup remains usable");
  healthy(log);
});

test("Region title replacement and controlled closed mode retain the live trigger", async ({
  page,
}) => {
  const log = await open(page);
  await replace(page, "title");
  await ensureRegionOpen(page);
  await expect(content(page, "tooltip-region-kept")).not.toBeEmpty();
  await replace(page, "closed");
  await trigger(page, "tooltip-region-kept").click();
  await expect(content(page, "tooltip-region-kept")).toBeHidden();
  await expect(trigger(page, "tooltip-region-kept")).not.toHaveAttribute(
    "aria-describedby",
    /tooltip-region-kept-content/,
  );
  healthy(log);
});

test("a closed same-key Region title replacement replaces cached content on the next open", async ({
  page,
}) => {
  const log = await open(page);
  await ensureRegionOpen(page);
  const oldInput = await node(page, "tooltip-region-draft").elementHandle();
  await trigger(page, "tooltip-region-kept").click();
  await expect(content(page, "tooltip-region-kept")).toBeHidden();
  await replace(page, "title");
  await expect(content(page, "tooltip-region-kept")).toBeHidden();
  await trigger(page, "tooltip-region-kept").click();
  await expect(content(page, "tooltip-region-kept")).toBeVisible();
  await expect(content(page, "tooltip-region-kept")).toHaveText("替换后的标题");
  await expect(content(page, "tooltip-region-kept").locator("input")).toHaveCount(0);
  await expect(node(page, "tooltip-region-draft")).toHaveCount(0);
  expect(await oldInput?.evaluate((element) => element.isConnected)).toBe(false);
  healthy(log);
});

for (const mode of ["bad", "late"] as const)
  test(`server ${mode} Region failure preserves revision, live nodes, draft, focus and exact head styles`, async ({
    page,
  }) => {
    const log = await open(page);
    await ensureRegionOpen(page);
    const input = node(page, "tooltip-region-draft"),
      editor = node(page, "tooltip-region-replace");
    await input.fill("failure window draft");
    await input.evaluate((element) =>
      (element as HTMLInputElement).setSelectionRange(2, 7, "backward"),
    );
    await editor.focus();
    await expect(editor).toBeFocused();
    await expect(popup(page, "tooltip-region-kept")).not.toHaveClass(
      /zoom-big-fast-(?:appear|enter|leave)(?:-start|-active)?(?:\s|$)/,
    );
    await frames(page);
    const css = await styles(page),
      region = node(page, "tooltip-region"),
      revision = await region.getAttribute("data-antgo-revision"),
      originalTrigger = await trigger(page, "tooltip-region-kept").elementHandle(),
      originalInput = await input.elementHandle(),
      originalPopup = await popup(page, "tooltip-region-kept").elementHandle(),
      response = page.waitForResponse("**/actions/tooltip-region");
    await editor.fill(mode);
    const failure = await response;
    expect(failure.status()).toBe(500);
    expect(await failure.text()).toBe(
      `event: handler failed: tooltip region deliberate failure: ${mode}\n`,
    );
    await expect
      .poll(() =>
        log.errors.some((message) => message.includes("antgo: event request failed (500)")),
      )
      .toBe(true);
    expect(await region.getAttribute("data-antgo-revision")).toBe(revision);
    expect(await styles(page)).toEqual(css);
    expect(
      await originalTrigger?.evaluate(
        (element) => element === document.getElementById("tooltip-region-kept-trigger"),
      ),
    ).toBe(true);
    expect(
      await originalInput?.evaluate(
        (element) => element === document.getElementById("tooltip-region-draft"),
      ),
    ).toBe(true);
    expect(
      await originalPopup?.evaluate(
        (element) => element === document.getElementById("tooltip-region-kept-popup"),
      ),
    ).toBe(true);
    await expect(input).toHaveValue("failure window draft");
    expect(
      await input.evaluate((element) => [
        (element as HTMLInputElement).selectionStart,
        (element as HTMLInputElement).selectionEnd,
        (element as HTMLInputElement).selectionDirection,
      ]),
    ).toEqual([2, 7, "backward"]);
    await expect(editor).toBeFocused();
    await expect(content(page, "tooltip-region-kept")).toBeVisible();
    await replace(page, "same");
    await ensureRegionOpen(page);
    await expect(input).toHaveValue("failure window draft");
    expect(log.pageErrors).toEqual([]);
    expect(
      log.errors.every(
        (message) =>
          message.includes("antgo: event request failed (500)") ||
          /Failed to load resource.*500/.test(message),
      ),
    ).toBe(true);
  });

test("public destroy/remount recovers owned cached content and disposes its floating portal", async ({
  page,
}) => {
  const log = await open(page);
  await node(page, "tooltip-cache-toggle").click();
  await node(page, "tooltip-cache-draft").fill("public lifecycle draft");
  await runtime(page, "destroy", "tooltip-cache");
  await expect(popup(page, "tooltip-cache")).toHaveCount(0);
  await expect(node(page, "tooltip-cache-draft")).toHaveCount(0);
  await runtime(page, "mount", "tooltip-cache");
  await expect(node(page, "tooltip-cache-draft")).toBeVisible();
  await expect(node(page, "tooltip-cache-draft")).toHaveValue("public lifecycle draft");
  await node(page, "tooltip-cache-toggle").click();
  await expect(content(page, "tooltip-cache")).toBeHidden();
  healthy(log);
});

test("a rejected retained-ID remount preserves the retired portal, input draft and caret for retry", async ({
  page,
}) => {
  const log = await open(page);
  await node(page, "tooltip-cache-toggle").click();
  const input = node(page, "tooltip-cache-draft");
  await expect(input).toBeVisible();
  await input.fill("retired ownership draft");
  await input.evaluate((element) =>
    (element as HTMLInputElement).setSelectionRange(2, 7, "backward"),
  );
  const originalInput = await input.elementHandle(),
    originalPopup = await popup(page, "tooltip-cache").elementHandle();
  await runtime(page, "destroy", "tooltip-cache");
  await expect(input).toHaveCount(0);
  await expect(popup(page, "tooltip-cache")).toHaveCount(0);
  await frames(page);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  const css = await styles(page),
    controllerHTML = await node(page, "tooltip-cache").evaluate((element) => element.outerHTML);
  await page.evaluate(() => {
    const dummy = document.createElement("input");
    dummy.id = "tooltip-cache-draft";
    dummy.value = "outside sentinel";
    document.body.append(dummy);
  });
  const dummy = await input.elementHandle();
  let error = "";
  try {
    await runtime(page, "mount", "tooltip-cache");
  } catch (failure) {
    error = String(failure);
  }
  expect(error).toContain("tooltip: retained ID conflicts with document: tooltip-cache-draft");
  expect(await node(page, "tooltip-cache").evaluate((element) => element.outerHTML)).toBe(
    controllerHTML,
  );
  expect(await styles(page)).toEqual(css);
  expect(
    await dummy?.evaluate((element) => ({
      same: element === document.getElementById("tooltip-cache-draft"),
      value: (element as HTMLInputElement).value,
    })),
  ).toEqual({ same: true, value: "outside sentinel" });
  expect(
    await originalInput?.evaluate((element) => ({
      connected: element.isConnected,
      value: (element as HTMLInputElement).value,
      selection: [
        (element as HTMLInputElement).selectionStart,
        (element as HTMLInputElement).selectionEnd,
        (element as HTMLInputElement).selectionDirection,
      ],
    })),
  ).toEqual({ connected: false, value: "retired ownership draft", selection: [2, 7, "backward"] });
  expect(await originalPopup?.evaluate((element) => element.isConnected)).toBe(false);
  await expect(popup(page, "tooltip-cache")).toHaveCount(0);
  await dummy?.evaluate((element) => element.remove());
  await runtime(page, "mount", "tooltip-cache");
  await expect(input).toBeVisible();
  expect(
    await originalInput?.evaluate(
      (element) => element === document.getElementById("tooltip-cache-draft"),
    ),
  ).toBe(true);
  expect(
    await originalPopup?.evaluate(
      (element) => element === document.getElementById("tooltip-cache-popup"),
    ),
  ).toBe(true);
  await expect(input).toHaveValue("retired ownership draft");
  expect(
    await input.evaluate((element) => [
      (element as HTMLInputElement).selectionStart,
      (element as HTMLInputElement).selectionEnd,
      (element as HTMLInputElement).selectionDirection,
    ]),
  ).toEqual([2, 7, "backward"]);
  await input.fill("retired retry remains usable");
  await expect(input).toHaveValue("retired retry remains usable");
  healthy(log);
});

test("late outer theme failure cannot replace the retained portal record or its input selection", async ({
  page,
}) => {
  const log = await open(page);
  await node(page, "tooltip-cache-toggle").click();
  const input = node(page, "tooltip-cache-draft");
  await expect(input).toBeVisible();
  await input.fill("late retired ownership draft");
  await input.evaluate((element) =>
    (element as HTMLInputElement).setSelectionRange(2, 7, "backward"),
  );
  const originalInput = await input.elementHandle(),
    originalPopup = await popup(page, "tooltip-cache").elementHandle();
  await runtime(page, "destroy", "tooltip-cache");
  await expect(input).toHaveCount(0);
  await expect(popup(page, "tooltip-cache")).toHaveCount(0);
  await frames(page);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  // A remounted controller can already have its scope class. Force a fresh publication.
  await node(page, "tooltip-cache").evaluate((element) => {
    const key = element.getAttribute("data-antgo-css-var");
    if (!key) throw Error("missing Tooltip scope");
    element.classList.remove(key);
  });
  const css = await styles(page),
    controllerHTML = await node(page, "tooltip-cache").evaluate((element) => element.outerHTML),
    observation = await page.evaluateHandle(
      ({ originalInput, originalPopup }) => {
        const root = document.getElementById("tooltip-cache");
        if (!root) throw Error("missing Tooltip controller");
        const list = root.classList,
          add = list.add,
          observed = {
            calls: 0,
            sameInput: false,
            samePopup: false,
            connected: false,
            value: "",
            selection: [] as (number | string | null)[],
          };
        list.add = function (...tokens: string[]) {
          add.apply(this, tokens);
          list.add = add;
          const input = document.getElementById("tooltip-cache-draft") as HTMLInputElement | null,
            popup = document.getElementById("tooltip-cache-popup");
          observed.calls++;
          observed.sameInput = input === originalInput;
          observed.samePopup = popup === originalPopup;
          observed.connected = !!input?.isConnected && !!popup?.isConnected;
          observed.value = input?.value ?? "";
          observed.selection = input
            ? [input.selectionStart, input.selectionEnd, input.selectionDirection]
            : [];
          throw Error("Tooltip outer theme class add after-original fault");
        };
        return observed;
      },
      { originalInput, originalPopup },
    );
  let error = "";
  try {
    await runtime(page, "mount", "tooltip-cache");
  } catch (failure) {
    error = String(failure);
  }
  expect(error).toContain("Tooltip outer theme class add after-original fault");
  expect(await observation.jsonValue()).toEqual({
    calls: 1,
    sameInput: true,
    samePopup: true,
    connected: true,
    value: "late retired ownership draft",
    selection: [2, 7, "backward"],
  });
  await observation.dispose();
  expect(await node(page, "tooltip-cache").evaluate((element) => element.outerHTML)).toBe(
    controllerHTML,
  );
  expect(await styles(page)).toEqual(css);
  await expect(input).toHaveCount(0);
  await expect(popup(page, "tooltip-cache")).toHaveCount(0);
  expect(await originalInput?.evaluate((element) => element.isConnected)).toBe(false);
  expect(await originalPopup?.evaluate((element) => element.isConnected)).toBe(false);
  await runtime(page, "mount", "tooltip-cache");
  await expect(input).toBeVisible();
  expect(
    await originalInput?.evaluate(
      (element) => element === document.getElementById("tooltip-cache-draft"),
    ),
  ).toBe(true);
  expect(
    await originalPopup?.evaluate(
      (element) => element === document.getElementById("tooltip-cache-popup"),
    ),
  ).toBe(true);
  await expect(input).toHaveValue("late retired ownership draft");
  expect(
    await input.evaluate((element) => [
      (element as HTMLInputElement).selectionStart,
      (element as HTMLInputElement).selectionEnd,
      (element as HTMLInputElement).selectionDirection,
    ]),
  ).toEqual([2, 7, "backward"]);
  await input.fill("late retry remains usable");
  await expect(input).toHaveValue("late retry remains usable");
  healthy(log);
});

test("portal append after-original failure restores controller, trigger and full head styles before retry", async ({
  page,
}) => {
  const log = await open(page),
    css = await styles(page),
    original = await trigger(page, "tooltip-click").elementHandle(),
    html = await trigger(page, "tooltip-click").evaluate((element) => element.outerHTML),
    controllerHTML = await node(page, "tooltip-click").evaluate((element) => element.outerHTML);
  await page.evaluate(() => {
    const append = Element.prototype.append;
    Element.prototype.append = function (...items: (Node | string)[]) {
      append.apply(this, items);
      if (
        items.some(
          (item) =>
            item instanceof HTMLElement &&
            item.isConnected &&
            (item.dataset.antgoTooltipPortal === "tooltip-click" ||
              item.querySelector("#tooltip-click-popup")),
        )
      ) {
        Element.prototype.append = append;
        throw Error("Tooltip portal append after-original fault");
      }
    };
  });
  await trigger(page, "tooltip-click").click();
  await expect
    .poll(() =>
      log.errors.some((message) => message.includes("Tooltip portal append after-original fault")),
    )
    .toBe(true);
  await frames(page);
  await expect(popup(page, "tooltip-click")).toHaveCount(0);
  await expect(page.locator('[data-antgo-tooltip-portal="tooltip-click"]')).toHaveCount(0);
  expect(await node(page, "tooltip-click").evaluate((element) => element.outerHTML)).toBe(
    controllerHTML,
  );
  expect(await trigger(page, "tooltip-click").evaluate((element) => element.outerHTML)).toBe(html);
  expect(
    await original?.evaluate(
      (element) => element === document.getElementById("tooltip-click-trigger"),
    ),
  ).toBe(true);
  await expect.poll(() => styles(page)).toEqual(css);
  await show(page, "tooltip-click", "click");
  await expect(content(page, "tooltip-click")).toBeVisible();
  expect(log.errors).toHaveLength(1);
  expect(log.errors[0]).toContain("Tooltip portal append after-original fault");
  expect(log.pageErrors).toEqual([]);
});

for (const fault of ["placement", "prefix", "trigger-owner"] as const)
  test(`invalid ${fault} public admission cannot publish styles or borrow another trigger`, async ({
    page,
  }) => {
    const log = await open(page),
      owner = node(page, "tooltip-click"),
      original = await owner.getAttribute("data-antgo-props");
    await runtime(page, "destroy", "tooltip-click");
    const css = await styles(page),
      before = await trigger(page, "tooltip-focus").evaluate((element) => element.outerHTML);
    await owner.evaluate((element, fault) => {
      const props = JSON.parse((element as HTMLElement).dataset.antgoProps ?? "");
      if (fault === "placement") props.placement = "sideways";
      if (fault === "prefix") props.prefix = "two classes";
      if (fault === "trigger-owner") props.triggerId = "tooltip-focus-trigger";
      (element as HTMLElement).dataset.antgoProps = JSON.stringify(props);
    }, fault);
    let error = "";
    try {
      await runtime(page, "mount", "tooltip-click");
    } catch (failure) {
      error = String(failure);
    }
    expect(error).not.toBe("");
    expect(await styles(page)).toEqual(css);
    expect(await trigger(page, "tooltip-focus").evaluate((element) => element.outerHTML)).toBe(
      before,
    );
    await owner.evaluate((element, value) => {
      (element as HTMLElement).dataset.antgoProps = value;
    }, original ?? "");
    await runtime(page, "mount", "tooltip-click");
    await show(page, "tooltip-click", "click");
    healthy(log);
  });

for (const theme of ["default", "dark", "compact"] as const)
  test(`real ${theme} theme action follows the logical Tooltip owner into its body portal`, async ({
    page,
  }) => {
    const log = await open(page),
      data = await fixture(),
      vector = data.computed.cases.find(
        (vector) => vector.id === (theme === "default" ? "default" : `${theme}-default`),
      ),
      expected = vector?.expected.parts.find((part) => part.target === "container");
    expect(expected).toBeDefined();
    await node(page, `tooltip-theme-${theme}`).click();
    await show(page, "tooltip-theme-root");
    for (const property of [
      "background-color",
      "color",
      "font-size",
      "line-height",
      "min-height",
      "padding-top",
      "padding-left",
    ])
      await expect(content(page, "tooltip-theme-root")).toHaveCSS(
        property,
        expected?.computed[property] ?? "",
      );
    await expect(popup(page, "tooltip-theme-root")).toHaveAttribute(
      "data-antgo-theme",
      (await node(page, "tooltip-theme-root").getAttribute("data-antgo-theme")) ?? "",
    );
    await expect(page.locator("[style]")).toHaveCount(0);
    healthy(log);
  });

test("390 touch opens by real tap, edits owned content and preserves strict nonce and viewport bounds", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage();
  try {
    const log = await open(page);
    await trigger(page, "tooltip-click").tap();
    await expect(content(page, "tooltip-click")).toBeVisible();
    const bounds = await popup(page, "tooltip-click").boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? NaN) + (bounds?.width ?? NaN)).toBeLessThanOrEqual(390.1);
    await node(page, "tooltip-cache-toggle").tap();
    await node(page, "tooltip-cache-draft").tap();
    await node(page, "tooltip-cache-draft").fill("touch tooltip draft");
    await expect(node(page, "tooltip-cache-draft")).toBeFocused();
    await expect(node(page, "tooltip-cache-draft")).toHaveValue("touch tooltip draft");
    const metrics = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      inline: document.querySelectorAll("[style]").length,
      nonce: document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce,
      styles: [...document.querySelectorAll<HTMLStyleElement>("head style")].map(
        (style) => style.nonce,
      ),
    }));
    expect(metrics.width).toBe(390);
    expect(metrics.scroll).toBe(390);
    expect(metrics.inline).toBe(0);
    expect(metrics.nonce).toBeTruthy();
    expect(metrics.styles.every((nonce) => nonce === metrics.nonce)).toBe(true);
    const image = await page.screenshot();
    expect(image.readUInt32BE(16)).toBe(390);
    await test.info().attach("tooltip-touch-raw", { body: image, contentType: "image/png" });
    healthy(log);
  } finally {
    await context.close();
  }
});

test("Showcase Tooltip toggles the arrow on the same popup locally", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tooltip?example=tooltip-demo-arrow");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const demo = page.locator(".demo-stage");
  const button = demo.getByRole("button", { name: "TL", exact: true });
  const popup = page.locator(".ant-tooltip:visible");
  await button.hover();
  await expect(popup.locator(".ant-tooltip-arrow")).toBeVisible();
  const original = await popup.elementHandle();
  await demo.getByText("Hide", { exact: true }).click();
  await button.hover();
  await expect(popup).toBeVisible();
  await expect(popup.locator(".ant-tooltip-arrow")).toHaveCount(0);
  await demo.getByText("Center", { exact: true }).click();
  await button.hover();
  await expect(popup.locator(".ant-tooltip-arrow")).toBeVisible();
  expect(await original?.evaluate((n) => n.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});
