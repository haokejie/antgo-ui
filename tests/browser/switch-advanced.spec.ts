import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { expect, type Page, test } from "../../tools/web/testing";

type Snapshot = {
  type: string;
  targetID: string;
  currentTargetID: string;
  relatedTargetID: string;
  properties: Record<string, ComputedValue>;
};
function errors(page: Page) {
  const log: string[] = [];
  page.on("pageerror", (e) => log.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") log.push(m.text());
  });
  return log;
}
async function open(page: Page, query = "") {
  await page.goto(`/components/switch?csp=strict&fixtures=1${query}`);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function events(page: Page) {
  const log: { event: string; data: Snapshot | { checked: boolean } }[] = [];
  page.on("request", (request) => {
    if (
      request.url().includes("/actions/switch-dom") ||
      request.url().includes("/actions/switch-change")
    ) {
      const body = request.postDataJSON();
      log.push({ event: body.event, data: body.data });
    }
  });
  return log;
}
async function update(page: Page, mode: string) {
  const before = Number(
    await page.locator("#switch-function-editor").getAttribute("data-antgo-revision"),
  );
  await page.locator("#switch-function-update").fill(mode);
  await expect(page.locator("#switch-function-editor")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
}

test("registered Provider functions merge per part, inherit or replace whole objects and track controlled checked", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const root = page.locator("#switch-function-model");
  await expect(root).toHaveClass(
    /provider-function.*provider-size-small.*provider-off.*local-function/,
  );
  await expect(root).toHaveCSS("outline-offset", "13px");
  for (const label of await root.locator('[data-antgo-semantic-part="content"]').all()) {
    await expect(label).toHaveClass(
      /provider-static-content provider-function-content local-static-content local-function-content/,
    );
    await expect(label).toHaveCSS("font-weight", "600");
  }
  await expect(page.locator("#switch-function-inherited")).toHaveClass(/provider-function/);
  await expect(page.locator("#switch-function-cleared")).not.toHaveClass(/provider-function/);
  await expect(page.locator("#switch-function-replaced")).not.toHaveClass(/provider-function/);
  await expect(page.locator("#switch-function-replaced")).toHaveCSS("outline-offset", "21px");
  await root.click();
  await expect(root).toHaveClass(/provider-on/);
  await expect(page.locator("#switch-function-mirror")).toHaveClass(/provider-on/);
  expect(log).toEqual([]);
});

test("an outside Region request restores the registered function and evaluates new props", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const root = page.locator("#switch-function-region");
  await expect(root).toHaveClass(/provider-size-small/);
  await expect(root).toHaveCSS("background-color", "rgb(0, 80, 179)");
  await update(page, "medium");
  await expect(root).toHaveClass(/provider-size-medium/);
  await expect(root).toHaveCSS("background-color", "rgb(83, 29, 171)");
  await update(page, "loading");
  await expect(root).toHaveClass(/provider-disabled/);
  await expect(root).toBeDisabled();
  await expect(root).toHaveCSS("background-color", "rgb(140, 140, 140)");
  await update(page, "small");
  await expect(root).toBeEnabled();
  await expect(root).toHaveClass(/provider-size-small/);
  expect(log).toEqual([]);
});

test("DOM capture, arrow change, bubble and keyup keep the pinned order with native fields", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  const root = page.locator("#switch-function-model");
  await root.focus();
  observed.length = 0;
  await root.press("ArrowRight");
  await expect
    .poll(() =>
      observed
        .filter((item) =>
          [
            "dom.keydown.capture",
            "switch.change",
            "dom.keydown.bubble",
            "dom.keyup.bubble",
          ].includes(item.event),
        )
        .map((item) => item.event),
    )
    .toEqual(["dom.keydown.capture", "switch.change", "dom.keydown.bubble", "dom.keyup.bubble"]);
  const snapshot = observed.find((item) => item.event === "dom.keydown.bubble")?.data as Snapshot;
  expect(snapshot.currentTargetID).toBe("switch-function-model");
  expect(snapshot.properties.key).toEqual({ kind: "string", scalar: "ArrowRight" });
  expect(snapshot.properties.code).toEqual({ kind: "string", scalar: "ArrowRight" });
  expect(snapshot.properties.repeat).toEqual({ kind: "boolean", scalar: false });
  expect(snapshot.properties.isTrusted).toEqual({ kind: "boolean", scalar: true });
  expect(log).toEqual([]);
});

test("declarative preventDefault suppresses native Space activation but follows the arrow change handler", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  const root = page.locator("#switch-events-prevent");
  await root.focus();
  observed.length = 0;
  await root.press("Space");
  await expect(root).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => observed.some((item) => item.event === "dom.keydown.bubble")).toBe(true);
  const prevented = observed.find((item) => item.event === "dom.keydown.bubble");
  if (!prevented || !("properties" in prevented.data))
    throw Error("missing prevented key snapshot");
  expect(prevented.data.properties.defaultPrevented).toEqual({ kind: "boolean", scalar: true });
  observed.length = 0;
  await root.press("ArrowRight");
  await expect(root).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() =>
      observed
        .filter((item) => ["switch.change", "dom.keydown.bubble"].includes(item.event))
        .map((item) => item.event),
    )
    .toEqual(["switch.change", "dom.keydown.bubble"]);
  expect(log).toEqual([]);
});

for (const id of ["switch-events-disabled", "switch-events-loading"]) {
  test(`${id} filters disabled mouse activation but preserves pointer, leave, contextmenu and dispatched keys`, async ({
    page,
  }) => {
    const log = errors(page),
      observed = events(page);
    await open(page);
    const root = page.locator(`#${id}`);
    await root.hover();
    const box = await root.boundingBox();
    if (!box) throw Error("missing disabled target");
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
    await page.mouse.move(0, 0);
    await root.evaluate((node) =>
      node.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", code: "ArrowRight", bubbles: true }),
      ),
    );
    await expect
      .poll(() => observed.some((item) => item.event === "dom.keydown.bubble"))
      .toBe(true);
    const native = observed
      .filter((item) => (item.data as Snapshot).currentTargetID === id)
      .map((item) => (item.data as Snapshot).type);
    expect(native).toEqual(
      expect.arrayContaining(["pointerdown", "pointerup", "contextmenu", "mouseleave", "keydown"]),
    );
    expect(
      native.some((type) =>
        ["mousedown", "mouseup", "mousemove", "mouseenter", "dblclick"].includes(type),
      ),
    ).toBe(false);
    expect(observed.some((item) => item.event === "switch.change")).toBe(false);
    expect(log).toEqual([]);
  });
}

test("clipboard metadata and DOM identity use a typed lossless snapshot", async ({ page }) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  await page.locator("#switch-function-model").evaluate((node) => {
    const clipboard = new DataTransfer();
    clipboard.setData("text/plain", "hello");
    node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, clipboardData: clipboard }));
  });
  await expect.poll(() => observed.some((item) => item.event === "dom.paste.bubble")).toBe(true);
  const snapshot = observed.find((item) => item.event === "dom.paste.bubble")?.data as Snapshot;
  expect(snapshot.targetID).toBe("switch-function-model");
  expect(snapshot.currentTargetID).toBe("switch-function-model");
  expect(snapshot.properties.clipboardData?.kind).toBe("object");
  expect(snapshot.properties.isTrusted).toEqual({ kind: "boolean", scalar: false });
  expect(log).toEqual([]);
});

for (const mode of ["enabled", "disabled", "loading"]) {
  test(`initial AutoFocus ${mode} uses the actual button focus behavior`, async ({ page }) => {
    const log = errors(page);
    await open(page, `&autofocus=${mode}`);
    if (mode === "enabled") await expect(page.locator("#switch-initial-focus")).toBeFocused();
    else await expect(page.locator("#switch-initial-focus")).not.toBeFocused();
    expect(log).toEqual([]);
  });
}

test("Region AutoFocus wins at successful mount; remount focuses once and repeated mount preserves outside focus", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await update(page, "auto");
  const root = page.locator("#switch-function-region");
  await expect(root).toBeFocused();
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src);
    const node = document.getElementById("switch-function-region");
    const outside = document.getElementById("switch-function-update");
    if (!node || !outside) throw Error("missing nodes");
    outside.focus();
    runtime.destroy(node);
    await runtime.mount(node);
    if (document.activeElement !== node) throw Error("remount did not autofocus");
    outside.focus();
    await runtime.mount(node);
    if (document.activeElement !== outside) throw Error("duplicate mount stole focus");
  });
  expect(log).toEqual([]);
});

test("a failed AutoFocus region mount restores old focus, function styles, state and listener ownership", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await update(page, "auto");
  await expect(page.locator("#switch-function-region")).toBeFocused();
  await page.locator("#switch-function-region").click();
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (this instanceof HTMLElement && this.id === "switch-function-late") {
        EventTarget.prototype.addEventListener = original;
        throw Error("phase33 late mount failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#switch-function-update").fill("medium");
  await expect.poll(() => log.join(" ")).toContain("phase33 late mount failure");
  await expect(page.locator("#switch-function-region")).toHaveClass(/provider-size-medium/);
  await expect(page.locator("#switch-function-update")).toBeFocused();
  await expect(page.locator("#switch-function-region")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#switch-function-region")).toHaveAttribute("autofocus", "");
  await expect(
    page.locator('style[data-antgo-component-style="switch-function-region"]'),
  ).toHaveCount(1);
  await update(page, "small");
  await expect(page.locator("#switch-function-region")).toHaveClass(/provider-size-small/);
});

test("custom component tokens and dark compact RTL update persistent roots and reset correctly", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const root = page.locator("#switch-token-control"),
    loading = page.locator("#switch-token-loading");
  await page.evaluate(() => {
    (globalThis as unknown as { phase33TokenNode: Element | null }).phase33TokenNode =
      document.getElementById("switch-token-control");
  });
  await page.locator("#switch-token-custom").click();
  await expect(root).toHaveCSS("height", "26px");
  await expect(root).toHaveCSS("min-width", "64px");
  await expect(root).toHaveCSS("direction", "rtl");
  await expect(root.locator('[data-antgo-semantic-part="indicator"]')).toHaveCSS("width", "20px");
  await expect(loading).toHaveCSS("height", "18px");
  await expect(loading).toHaveCSS("min-width", "40px");
  expect(
    await root.evaluate(
      (node) =>
        node === (globalThis as unknown as { phase33TokenNode: Element | null }).phase33TokenNode,
    ),
  ).toBe(true);
  await page.locator("#switch-token-reset").click();
  await expect(root).toHaveCSS("height", "22px");
  await expect(root).toHaveAttribute("aria-checked", "true");
  expect(log).toEqual([]);
});

test("real touchscreen tap reports trusted pointer/touch fields and mirrors controlled value", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const log = errors(page),
    observed = events(page);
  await open(page);
  const root = page.locator("#switch-function-model");
  await root.scrollIntoViewIfNeeded();
  await root.tap();
  await expect(root).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#switch-function-mirror")).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => observed.some((item) => item.event === "dom.touchend.bubble")).toBe(true);
  const touch = observed.find((item) => item.event === "dom.touchstart.bubble")?.data as Snapshot;
  expect(touch.properties.isTrusted).toEqual({ kind: "boolean", scalar: true });
  expect(touch.properties.touches?.kind).toBe("array");
  const pointer = observed.find((item) => item.event === "dom.pointerdown.bubble")
    ?.data as Snapshot;
  expect(pointer.properties.pointerType).toEqual({ kind: "string", scalar: "touch" });
  observed.length = 0;
  const disabled = page.locator("#switch-events-disabled");
  await disabled.scrollIntoViewIfNeeded();
  const box = await disabled.boundingBox();
  if (!box) throw Error("missing touch target");
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => observed.some((item) => item.event === "dom.touchend.bubble")).toBe(true);
  expect(observed.some((item) => item.event === "switch.change")).toBe(false);
  expect(log).toEqual([]);
  await context.close();
});

test("transition events serialize live Animation as metadata rather than rejecting the event", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  await page.locator("#switch-function-model").click();
  await expect
    .poll(() => observed.some((item) => item.event === "dom.transitionend.bubble"))
    .toBe(true);
  const snapshot = observed.find((item) => item.event === "dom.transitionend.bubble")
    ?.data as Snapshot;
  expect(snapshot.properties.propertyName?.kind).toBe("string");
  expect(snapshot.properties.elapsedTime?.kind).toBe("number");
  const animation = snapshot.properties.animation;
  expect(animation?.kind).toBe("object");
  if (animation?.kind !== "object") throw Error("missing animation metadata");
  expect(animation.object?.fields.kind).toEqual({ kind: "string", scalar: "css-transition" });
  expect(log).toEqual([]);
});

async function appendFocusOperations(page: Page, targets: string[]) {
  await page.route("**/actions/switch-provider-region", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.operations.push(
      ...targets.map((target) => ({ type: "component.focus", target, data: null })),
    );
    await route.fulfill({ response, json: body });
  });
}
async function failOutsideFocus(page: Page) {
  await page.evaluate(() => {
    const outside = document.getElementById("switch-function-update");
    const previous = document.getElementById("switch-function-region");
    if (!outside || !previous) throw Error("missing focus fixture");
    const original = outside.focus;
    outside.focus = (...args: Parameters<HTMLElement["focus"]>) => {
      if (document.getElementById("switch-function-region") !== previous && args.length === 0) {
        outside.focus = original;
        throw Error("phase33 final focus command failure");
      }
      return original.apply(outside, args);
    };
  });
}

test("late command failure discards new AutoFocus and restores focus without emitting HTTP", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  await page.locator("#switch-function-region").click();
  await expect(page.locator("#switch-function-region")).toHaveAttribute("aria-checked", "true");
  const revision = await page
    .locator("#switch-function-editor")
    .getAttribute("data-antgo-revision");
  await appendFocusOperations(page, ["switch-function-update"]);
  // Install failure only once the input already owns focus, before its response commits.
  await page.locator("#switch-function-update").focus();
  await failOutsideFocus(page);
  observed.length = 0;
  await page.locator("#switch-function-update").fill("auto");
  await expect.poll(() => log.join(" ")).toContain("phase33 final focus command failure");
  await expect(page.locator("#switch-function-editor")).toHaveAttribute(
    "data-antgo-revision",
    revision as string,
  );
  await expect(page.locator("#switch-function-update")).toBeFocused();
  await expect(page.locator("#switch-function-region")).not.toHaveAttribute("autofocus", "");
  await expect(page.locator("#switch-function-region")).toHaveAttribute("aria-checked", "true");
  await page.waitForLoadState("networkidle");
  expect(observed.some((item) => item.event === "dom.focus.bubble")).toBe(false);
});

test("successful explicit focus takes precedence over newly mounted AutoFocus", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  await appendFocusOperations(page, ["switch-function-update"]);
  observed.length = 0;
  await update(page, "auto");
  await expect(page.locator("#switch-function-update")).toBeFocused();
  await page.waitForLoadState("networkidle");
  expect(
    observed.some(
      (item) =>
        item.event === "dom.focus.bubble" &&
        (item.data as Snapshot).currentTargetID === "switch-function-region",
    ),
  ).toBe(false);
  expect(log).toEqual([]);
});

test("callbacks from a reversible explicit focus are discarded when a later command rolls back", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  await appendFocusOperations(page, ["switch-function-model", "switch-function-update"]);
  await page.locator("#switch-function-update").focus();
  await failOutsideFocus(page);
  observed.length = 0;
  await page.locator("#switch-function-update").fill("medium");
  await expect.poll(() => log.join(" ")).toContain("phase33 final focus command failure");
  await expect(page.locator("#switch-function-update")).toBeFocused();
  await page.waitForLoadState("networkidle");
  expect(observed.some((item) => item.event === "dom.focus.bubble")).toBe(false);
});

test("public destroy failure restores owner styles, checked state, focus and selection without leaking callbacks", async ({
  page,
}) => {
  const log = errors(page),
    observed = events(page);
  await open(page);
  await update(page, "outside");
  const root = page.locator("#switch-function-region");
  await root.click();
  await expect(root).toHaveAttribute("aria-checked", "true");
  observed.length = 0;
  const result = await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src);
    const input = document.getElementById("switch-function-update"),
      root = document.getElementById("switch-function-region"),
      target = document.getElementById("switch-function-model");
    if (!(input instanceof HTMLInputElement) || !root || !target)
      throw Error("missing destroy fixture");
    input.focus();
    input.setSelectionRange(1, 3);
    const original = Element.prototype.remove;
    Element.prototype.remove = function () {
      if (
        this instanceof HTMLStyleElement &&
        this.dataset.antgoComponentStyle === "switch-function-region"
      ) {
        Element.prototype.remove = original;
        target.focus();
        original.call(this);
        throw Error("phase33 destroy style cleanup failure");
      }
      return original.call(this);
    };
    let failure = "";
    try {
      runtime.destroy(root);
    } catch (error) {
      failure = String(error);
    } finally {
      Element.prototype.remove = original;
    }
    return {
      failure,
      focus: document.activeElement?.id,
      start: input.selectionStart,
      end: input.selectionEnd,
    };
  });
  expect(result).toEqual({
    failure: "Error: phase33 destroy style cleanup failure",
    focus: "switch-function-update",
    start: 1,
    end: 3,
  });
  await expect(root).toHaveAttribute("aria-checked", "true");
  await expect(root).toHaveCSS("background-color", "rgb(83, 29, 171)");
  await expect(
    page.locator('style[data-antgo-component-style="switch-function-region"]'),
  ).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  expect(observed.some((item) => item.event === "dom.focus.bubble")).toBe(false);
  await root.click();
  await expect(root).toHaveAttribute("aria-checked", "false");
  expect(log).toEqual([]);
});
