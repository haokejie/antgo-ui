import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; pageErrors: string[] };
type NativePart = {
  target: string;
  tag: string;
  classTokens: string[];
  attributes: Record<string, string | null>;
  computed: Record<string, string>;
};
type NativeCase = {
  id: string;
  theme: string;
  input: { props: Record<string, unknown> & { prefixCls?: string } };
  parts: NativePart[];
  childTags: string[];
  text: string;
};
const part = (page: Page, id: string, name: string) =>
  page.locator(
    `#${id} [data-antgo-semantic-part="${name}"][data-antgo-semantic-part-owner="${id}"]`,
  );
const controller = (page: Page, id: string) => page.locator(`#${id}-controller`);
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (
      text !==
        "[antgo: Alert] `closeText` is deprecated. Please use `closable.closeIcon` instead." &&
      text !== "[antgo: Alert] `message` is deprecated. Please use `title` instead."
    )
      recordConsoleError(message, log.errors);
  });
  return log;
}
async function navigate(page: Page, suffix = "") {
  const response = await page.goto(`/components/alert?csp=strict&fixtures=1${suffix}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function open(page: Page) {
  const log = watch(page);
  await navigate(page);
  return log;
}
function healthy(log: Health) {
  expect(log.errors).toEqual([]);
  expect(log.pageErrors).toEqual([]);
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent })));
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  await page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const root = document.getElementById(`${id}-controller`);
      if (!entry || !root) throw Error("missing Alert runtime root");
      const module = await import(entry.src);
      await module[action](root);
    },
    { id, action },
  );
}
async function active(page: Page, id: string, pause = false) {
  await expect(page.locator(`#${id}`)).toHaveClass(/ant-alert-motion-leave-active/);
  if (pause)
    await page.locator(`#${id}`).evaluate((node) => {
      for (const animation of node.getAnimations()) animation.pause();
    });
}
async function end(page: Page, id: string) {
  await page.locator(`#${id}`).dispatchEvent("transitionend", {
    propertyName: "opacity",
    bubbles: true,
  });
}
async function revision(page: Page) {
  return Number(await page.locator("#alert-region-target").getAttribute("data-antgo-revision"));
}
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/alert-region");
  await page.locator("#alert-region-editor").fill(mode);
  return response;
}
async function update(page: Page, mode: string) {
  const before = await revision(page);
  expect((await replace(page, mode)).status()).toBe(200);
  await expect(page.locator("#alert-region-target")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
}

test("Alert SSR keeps a native div, seven semantic parts and a layout-free private controller", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/alert?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Alert 警告提示", exact: true })).toHaveCount(1);
  await expect(controller(page, "alert-close")).toHaveCSS("display", "contents");
  await expect(controller(page, "alert-close")).not.toHaveAttribute("role");
  await expect(page.locator("div#alert-close")).toHaveCount(1);
  await expect(page.locator("#alert-close")).toHaveAttribute("role", "alert");
  await expect(part(page, "alert-close", "close").and(page.locator("button"))).toHaveCount(1);
  await expect(part(page, "alert-close", "close")).toHaveAttribute("type", "button");
  await expect(part(page, "alert-close", "close")).toHaveAttribute("aria-label", "关闭提示");
  await expect(part(page, "alert-global-disabled", "close")).not.toHaveAttribute("aria-label");
  await expect(page.locator("#alert-banner")).toHaveClass(/ant-alert-warning/);
  await expect(part(page, "alert-banner", "icon")).toHaveCount(1);
  await expect(page.locator("#alert-banner")).toHaveCSS("border-top-width", "0px");
  await expect(page.locator("[style]")).toHaveCount(0);
  await context.close();
});

test("close uses real CSS transitions, ignores descendant transitionend and removes the native owned tree @smoke", async ({
  page,
}) => {
  const log = await open(page);
  await part(page, "alert-close", "close").click();
  await active(page, "alert-close", true);
  await expect(page.locator("#alert-event-reply")).toHaveValue("已触发关闭");
  await expect(page.locator("#alert-close")).toHaveAttribute("data-show", "false");
  const motion = await page.locator("#alert-close").evaluate((node) => {
    const css = getComputedStyle(node);
    return {
      properties: css.transitionProperty.split(",").map((s) => s.trim()),
      durations: css.transitionDuration.split(",").map((s) => s.trim()),
      animations: node.getAnimations().map((a) => a.constructor.name),
      inline: document.querySelectorAll("[style]").length,
    };
  });
  expect(motion.properties).toEqual([
    "max-height",
    "opacity",
    "padding-top",
    "padding-bottom",
    "margin-bottom",
  ]);
  expect(motion.durations).toEqual(Array(5).fill("0.3s"));
  expect(motion.animations).toContain("CSSTransition");
  expect(motion.inline).toBe(0);
  await part(page, "alert-close", "title").dispatchEvent("transitionend", { bubbles: true });
  await expect(page.locator("#alert-close")).toHaveCount(1);
  await expect(page.locator("#alert-event-reply")).toHaveValue("已触发关闭");
  await end(page, "alert-close");
  await expect(page.locator("#alert-close")).toHaveCount(0);
  await expect(controller(page, "alert-close")).toHaveAttribute("data-antgo-alert-closed", "true");
  await expect(page.locator("#alert-event-reply")).toHaveValue("动画结束");
  await expect(page.locator('style[data-antgo-component-style="alert-close:motion"]')).toHaveCount(
    0,
  );
  healthy(log);
});

for (const key of ["Enter", "Space"])
  test(`native close button supports ${key} and finishes only after leaving`, async ({ page }) => {
    const log = await open(page);
    await part(page, "alert-close", "close").press(key);
    await expect(page.locator("#alert-close")).toHaveCount(0);
    await expect(page.locator("#alert-event-reply")).toHaveValue("动画结束");
    healthy(log);
  });

test("preventDefault does not cancel closing and the same click still bubbles through the native root", async ({
  page,
}) => {
  const log = await open(page);
  await page.evaluate(() => {
    const root = document.getElementById("alert-close");
    const close = root?.querySelector("button");
    if (!root || !close) throw Error("missing Alert close proof nodes");
    const events: Event[] = [];
    (globalThis as unknown as { alertCloseEvents: Event[] }).alertCloseEvents = events;
    close.addEventListener("click", (event) => event.preventDefault(), { capture: true });
    root.addEventListener("click", (event) => events.push(event));
  });
  await part(page, "alert-close", "close").click();
  expect(
    await page.evaluate(() =>
      (globalThis as unknown as { alertCloseEvents: Event[] }).alertCloseEvents.map(
        (event) => event.defaultPrevented,
      ),
    ),
  ).toEqual([true]);
  await expect(page.locator("#alert-close")).toHaveCount(0);
  await expect(page.locator("#alert-event-reply")).toHaveValue("动画结束");
  healthy(log);
});

test("close aliases preserve false plus truthy text, numeric zero, empty icon and local disabled priority", async ({
  page,
}) => {
  const log = await open(page);
  await expect(part(page, "alert-close-text", "close")).toHaveText("知道了");
  await expect(part(page, "alert-close-zero", "close")).toHaveText("0");
  await expect(part(page, "alert-close-empty", "close")).toHaveCount(1);
  await expect(part(page, "alert-close-empty", "close")).toBeEmpty();
  await expect(part(page, "alert-close-disabled", "close")).toBeDisabled();
  await expect(part(page, "alert-global-disabled", "close")).toBeEnabled();
  await part(page, "alert-close-disabled", "close").scrollIntoViewIfNeeded();
  const box = await part(page, "alert-close-disabled", "close").boundingBox();
  if (!box) throw Error("missing disabled Alert button bounds");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#alert-close-disabled")).toHaveAttribute("data-show", "true");
  await part(page, "alert-global-disabled", "close").click();
  await expect(page.locator("#alert-global-disabled")).toHaveCount(0);
  await part(page, "alert-close-empty", "close").focus();
  await part(page, "alert-close-empty", "close").press("Enter");
  await expect(page.locator("#alert-close-empty")).toHaveCount(0);
  healthy(log);
});

test("Provider whole-object reset and explicit error-state display keep their documented boundaries", async ({
  page,
  browserName,
}) => {
  const log = await open(page);
  await expect(page.locator("#alert-provider-item")).toHaveClass(/alert-provider-class/);
  await expect(page.locator("#alert-provider-item")).toHaveClass(/ant-alert-filled/);
  await expect(
    part(page, "alert-provider-item", "icon").locator('svg[data-icon="info-circle"]'),
  ).toHaveCount(1);
  await expect(part(page, "alert-provider-item", "title")).toHaveCSS("font-weight", "600");
  await expect(page.locator("#alert-provider-reset")).toHaveClass(/ant-alert-outlined/);
  await expect(page.locator("#alert-provider-reset")).not.toHaveClass(/alert-provider-class/);
  await expect(part(page, "alert-provider-reset", "close")).toHaveCount(0);
  await expect(part(page, "alert-error-view", "title")).toContainText("请求处理失败");
  await expect(part(page, "alert-error-view", "description").locator("pre")).toHaveText(
    "service.Save\nhandler.Update",
  );
  await expect(part(page, "alert-error-view", "description").locator("pre")).toHaveCSS(
    "font-size",
    browserName === "firefox" ? await nativeBoundaryStyle(page) : "12.6px",
  );
  const boundary = page.locator("#alert-boundary-demo .demo-alert-list");
  await expect(boundary).toBeVisible();
  expect(
    await boundary.evaluate((node) =>
      [...node.childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent),
    ),
  ).toEqual(["nil 错误：正常内容"]);
  healthy(log);
});

test("an Alert action does not recolor or resize a nested Tag and final removal cleans its managed style", async ({
  page,
}) => {
  const log = await open(page);
  const tag = page.locator("#alert-action-tag");
  await expect(tag).toHaveCSS("font-size", "12px");
  await expect(tag).toHaveCSS("line-height", "20px");
  await expect(tag).toHaveCSS("background-color", "rgb(230, 244, 255)");
  await expect(tag).toHaveCSS("color", "rgb(9, 88, 217)");
  await expect(part(page, "alert-action-tag", "icon")).toHaveCSS("color", "rgb(9, 88, 217)");
  await expect(part(page, "alert-action-tag", "close")).toHaveCSS("font-size", "10px");
  await expect(part(page, "alert-action-tag", "close")).toHaveCSS("line-height", "0px");
  await part(page, "alert-action-tag", "close").click();
  await expect(tag).toHaveAttribute("data-antgo-tag-hidden", "true");
  await expect(page.locator("#alert-action")).toHaveAttribute("data-show", "true");
  await part(page, "alert-action", "close").click();
  await expect(page.locator("#alert-action")).toHaveCount(0);
  await expect(page.locator("#alert-retry")).toHaveCount(0);
  await expect(tag).toHaveCount(0);
  await expect(page.locator('style[data-antgo-component-style="alert-action-tag"]')).toHaveCount(0);
  healthy(log);
});

test("same-prefix nested structure cascades while a custom prefix stays isolated and releases its last hook", async ({
  page,
}) => {
  const log = await open(page);
  for (const [id, font, margin] of [
    ["alert-nested-same-outer", "24px", "12px"],
    ["alert-nested-same-inner", "24px", "12px"],
    ["alert-nested-custom-outer", "24px", "12px"],
    ["alert-nested-custom-inner", "14px", "8px"],
  ]) {
    await expect(part(page, id as string, "icon")).toHaveCSS("font-size", font as string);
    await expect(part(page, id as string, "icon")).toHaveCSS("margin-inline-end", margin as string);
  }
  const hooks = () =>
    page
      .locator("head style[data-antgo-shared-style]")
      .evaluateAll(
        (nodes) => nodes.filter((node) => node.textContent?.includes("custom-alert-icon")).length,
      );
  expect(await hooks()).toBe(1);
  await runtime(page, "alert-nested-custom-inner", "destroy");
  expect(await hooks()).toBe(0);
  await runtime(page, "alert-nested-custom-inner", "mount");
  await runtime(page, "alert-nested-custom-inner", "mount");
  expect(await hooks()).toBe(1);
  await expect(part(page, "alert-nested-custom-inner", "icon")).toHaveCSS("font-size", "14px");
  healthy(log);
});

test("Region same preserves open child drafts while final close suppresses new AutoFocus and HTTP until reset", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#alert-region-child").fill("内部草稿");
  await page.locator("#alert-region-draft").fill("外部编辑");
  await update(page, "same");
  await expect(page.locator("#alert-region-child")).toHaveValue("内部草稿");
  await expect(page.locator("#alert-region-draft")).toHaveValue("外部编辑");
  await part(page, "alert-region-kept", "close").click();
  await expect(page.locator("#alert-region-kept")).toHaveCount(0);
  await expect(page.locator("#alert-region-child")).toHaveCount(0);
  const calls: unknown[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/alert-child-focus")
      calls.push(request.postDataJSON());
  });
  await update(page, "autofocus");
  await expect(page.locator("#alert-region-kept")).toHaveCount(0);
  await expect(page.locator("#alert-region-child")).toHaveCount(0);
  await expect(controller(page, "alert-region-kept")).toHaveAttribute(
    "data-antgo-alert-closed",
    "true",
  );
  await expect(page.locator("#alert-region-editor")).toBeFocused();
  await expect(page.locator("#alert-region-draft")).toHaveValue("外部编辑");
  expect(calls).toEqual([]);
  const response = page.waitForResponse("**/actions/alert-child-focus");
  await update(page, "reset");
  expect((await response).status()).toBe(200);
  await expect(page.locator("#alert-region-child")).toBeFocused();
  await expect(page.locator("#alert-region-child")).toHaveValue("提示内草稿");
  await expect(page.locator("#alert-focus-reply")).toHaveValue("focus:alert-region-child");
  expect(calls).toHaveLength(1);
  await update(page, "empty");
  await expect(controller(page, "alert-region-kept")).toHaveCount(0);
  await update(page, "same");
  await expect(page.locator("#alert-region-kept")).toHaveAttribute("data-show", "true");
  healthy(log);
});

test("Region replans closed content after an old leave step restores open state while its first resource loads", async ({
  page,
}) => {
  const log = await open(page);
  const focusCalls: unknown[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/alert-child-focus")
      focusCalls.push(request.postDataJSON());
  });
  const initialFocus = page.waitForResponse("**/actions/alert-child-focus");
  await page.locator("#alert-region-child").fill("资源等待前的内部草稿");
  expect((await initialFocus).status()).toBe(200);
  await page.locator("#alert-region-draft").fill("资源等待前的外部草稿");
  const originalFocusCalls = focusCalls.length;
  expect(originalFocusCalls).toBe(1);
  // Skeleton styles live in the theme. Its first dynamically loaded resource
  // is the module entry declared by the active build.
  const manifest = JSON.parse(
    await readFile(
      path.resolve(__dirname, "../../internal/assets/antgo_assets/manifest.json"),
      "utf8",
    ),
  );
  const entry = manifest.resources.skeleton.js.at(-1) as string;
  expect(entry).toBeTruthy();
  const resource = `/_antgo/${manifest.build}/${entry}`;
  expect(
    await page.evaluate(
      (path) =>
        performance
          .getEntriesByType("resource")
          .some((item) => new URL(item.name).pathname === path),
      resource,
    ),
  ).toBe(false);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let loading = false;
  await page.route(
    (url) => url.pathname === resource,
    async (route) => {
      loading = true;
      await gate;
      await route.continue();
    },
  );
  await page.evaluate(() => {
    const root = document.getElementById("alert-region-kept");
    if (!root) throw Error("missing two-phase Alert root");
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback) => {
      if (root.dataset.show === "false" && root.classList.contains("ant-alert-motion-leave")) {
        window.requestAnimationFrame = original;
        (globalThis as unknown as { alertReleasePreviewStep: () => void }).alertReleasePreviewStep =
          () => callback(performance.now());
        return original.call(window, () => {});
      }
      return original.call(window, callback);
    };
  });
  await part(page, "alert-region-kept", "close").click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          typeof (globalThis as unknown as { alertReleasePreviewStep?: unknown })
            .alertReleasePreviewStep,
      ),
    )
    .toBe("function");
  const before = await revision(page);
  try {
    expect((await replace(page, "slow")).status()).toBe(200);
    await expect.poll(() => loading).toBe(true);
    expect(await revision(page)).toBe(before);
    await expect(page.locator("#alert-region-kept")).toHaveAttribute("data-show", "false");
    await page.evaluate(() => {
      const root = document.getElementById("alert-region-kept");
      if (!root) throw Error("missing old Alert before resource release");
      const original = DOMTokenList.prototype.toggle;
      DOMTokenList.prototype.toggle = function (token, force) {
        const result = original.call(this, token, force);
        if (
          this === root.classList &&
          token === "ant-alert-motion-leave-active" &&
          force === true
        ) {
          DOMTokenList.prototype.toggle = original;
          throw Error("alert preview active-step fault");
        }
        return result;
      };
      (globalThis as unknown as { alertReleasePreviewStep: () => void }).alertReleasePreviewStep();
    });
    await expect
      .poll(() => log.errors.some((message) => message.includes("alert preview active-step fault")))
      .toBe(true);
    await expect(page.locator("#alert-region-kept")).toHaveAttribute("data-show", "true");
    await expect(page.locator("#alert-region-child")).toHaveValue("资源等待前的内部草稿");
    expect(await revision(page)).toBe(before);
  } finally {
    release();
  }
  await expect(page.locator("#alert-region-target")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
  await expect(page.locator("#alert-region-kept")).toHaveAttribute("data-show", "true");
  await expect(controller(page, "alert-region-kept")).toHaveAttribute(
    "data-antgo-alert-closed",
    "false",
  );
  await expect(page.locator("#alert-region-skeleton")).toBeVisible();
  await expect(page.locator("#alert-region-child")).toHaveValue("资源等待前的内部草稿");
  await expect(page.locator("#alert-region-child")).toBeEditable();
  await expect(page.locator("#alert-region-draft")).toHaveValue("资源等待前的外部草稿");
  expect(focusCalls).toHaveLength(originalFocusCalls);
  const nextFocus = page.waitForResponse("**/actions/alert-child-focus");
  await page.locator("#alert-region-child").fill("提交后继续编辑");
  expect((await nextFocus).status()).toBe(200);
  await expect(page.locator("#alert-region-child")).toHaveValue("提交后继续编辑");
  expect(focusCalls).toHaveLength(originalFocusCalls + 1);
  expect(log.errors.length).toBeGreaterThan(0);
  expect(log.errors.every((message) => message.includes("alert preview active-step fault"))).toBe(
    true,
  );
  expect(log.pageErrors).toEqual([]);
});

for (const mode of ["bad", "late"])
  test(`server ${mode} Region rejection retains native/controller identity, drafts, focus and style order`, async ({
    page,
  }) => {
    const log = await open(page);
    await page.locator("#alert-region-child").fill("旧内部");
    await page.locator("#alert-region-draft").fill("旧外部");
    const old = await page.locator("#alert-region-kept").elementHandle();
    const before = await revision(page);
    const css = await styles(page);
    expect((await replace(page, mode)).status()).toBe(500);
    await expect.poll(() => log.errors.length).toBeGreaterThan(0);
    expect(
      await old?.evaluate((node) => node === document.getElementById("alert-region-kept")),
    ).toBe(true);
    expect(await revision(page)).toBe(before);
    await expect(page.locator("#alert-region-child")).toHaveValue("旧内部");
    await expect(page.locator("#alert-region-draft")).toHaveValue("旧外部");
    await expect(page.locator("#alert-region-editor")).toBeFocused();
    expect(await styles(page)).toEqual(css);
    expect(log.pageErrors).toEqual([]);
  });

test("public destroy during leave cancels the old generation and remount initializes a usable open native div", async ({
  page,
}) => {
  const log = await open(page);
  const originalClasses = await page
    .locator("#alert-close")
    .evaluate((node) => [...node.classList].sort());
  await part(page, "alert-close", "close").click();
  await active(page, "alert-close", true);
  await runtime(page, "alert-close", "destroy");
  await runtime(page, "alert-close", "mount");
  await runtime(page, "alert-close", "mount");
  await expect(page.locator("#alert-close")).toHaveAttribute("data-show", "true");
  expect(await page.locator("#alert-close").evaluate((node) => [...node.classList].sort())).toEqual(
    originalClasses,
  );
  await page.waitForTimeout(350);
  await expect(page.locator("#alert-close")).toHaveCount(1);
  await expect(page.locator("#alert-event-reply")).toHaveValue("已触发关闭");
  await part(page, "alert-close", "close").click();
  await expect(page.locator("#alert-close")).toHaveCount(0);
  await expect(page.locator("#alert-event-reply")).toHaveValue("动画结束");
  healthy(log);
});

for (const fault of ["style", "frame", "active-step"] as const)
  test(`after-original ${fault} startup fault restores open state, style order and callback eligibility`, async ({
    page,
  }) => {
    const log = await open(page);
    const before = await styles(page);
    await page.evaluate((fault) => {
      const root = document.getElementById("alert-close");
      if (!root) throw Error("missing Alert startup fault root");
      if (fault === "style") {
        const original = Element.prototype.append;
        Element.prototype.append = function (...nodes: (Node | string)[]) {
          original.apply(this, nodes);
          if (
            nodes.some(
              (node) =>
                node instanceof HTMLStyleElement &&
                node.dataset.antgoComponentStyle === "alert-close:motion",
            )
          ) {
            Element.prototype.append = original;
            throw Error("alert style startup fault");
          }
        };
      } else if (fault === "frame") {
        const original = window.requestAnimationFrame;
        window.requestAnimationFrame = (callback) => {
          const id = original.call(window, callback);
          if (root.classList.contains("ant-alert-motion-leave")) {
            window.requestAnimationFrame = original;
            throw Error("alert frame startup fault");
          }
          return id;
        };
      } else {
        const original = DOMTokenList.prototype.toggle;
        DOMTokenList.prototype.toggle = function (token, force) {
          const result = original.call(this, token, force);
          if (
            this === root.classList &&
            token === "ant-alert-motion-leave-active" &&
            force === true
          ) {
            DOMTokenList.prototype.toggle = original;
            throw Error("alert active-step startup fault");
          }
          return result;
        };
      }
    }, fault);
    await part(page, "alert-close", "close").click();
    await expect
      .poll(() => log.errors.some((text) => text.includes(`alert ${fault} startup fault`)))
      .toBe(true);
    await expect(page.locator("#alert-close")).toHaveAttribute("data-show", "true");
    await expect(page.locator("#alert-close")).not.toHaveClass(/ant-alert-motion-leave/);
    await expect(controller(page, "alert-close")).toHaveAttribute(
      "data-antgo-alert-closed",
      "false",
    );
    expect(await styles(page)).toEqual(before);
    const expectedReply = fault === "active-step" ? "已触发关闭" : "等待关闭";
    await expect(page.locator("#alert-event-reply")).toHaveValue(expectedReply);
    await part(page, "alert-close", "close").click();
    await expect(page.locator("#alert-close")).toHaveCount(0);
    await expect(page.locator("#alert-event-reply")).toHaveValue("动画结束");
    expect(log.pageErrors).toEqual([]);
  });

test("a key changed during leave survives an active-step fault and releases the colliding class on the next real theme commit", async ({
  page,
}) => {
  const log = await open(page);
  await page.evaluate(() => {
    const root = document.getElementById("alert-themed");
    if (!root) throw Error("missing key collision root");
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback) => {
      if (root.dataset.show === "false" && root.classList.contains("ant-alert-motion-leave")) {
        window.requestAnimationFrame = original;
        (globalThis as unknown as { alertReleaseStep: () => void }).alertReleaseStep = () =>
          callback(performance.now());
        return original.call(window, () => {});
      }
      return original.call(window, callback);
    };
  });
  await part(page, "alert-themed", "close").click();
  await expect
    .poll(() =>
      page.evaluate(
        () => typeof (globalThis as unknown as { alertReleaseStep?: unknown }).alertReleaseStep,
      ),
    )
    .toBe("function");
  await page.locator("#alert-theme-key-collision").click();
  await expect(page.locator("#alert-themed")).toHaveAttribute(
    "data-antgo-css-var",
    "ant-alert-motion-leave-active",
  );
  await page.evaluate(() => {
    const root = document.getElementById("alert-themed");
    if (!root) throw Error("missing held key collision root");
    const original = DOMTokenList.prototype.toggle;
    DOMTokenList.prototype.toggle = function (token, force) {
      const result = original.call(this, token, force);
      if (this === root.classList && token === "ant-alert-motion-leave-active" && force === true) {
        DOMTokenList.prototype.toggle = original;
        throw Error("alert key active-step fault");
      }
      return result;
    };
    (globalThis as unknown as { alertReleaseStep: () => void }).alertReleaseStep();
  });
  await expect
    .poll(() => log.errors.some((error) => error.includes("alert key active-step fault")))
    .toBe(true);
  await expect(page.locator("#alert-themed")).toHaveAttribute("data-show", "true");
  await expect(page.locator("#alert-themed")).toHaveClass(/ant-alert-motion-leave-active/);
  await expect(page.locator("#alert-themed")).not.toHaveClass(/ant-alert-motion-leave-start/);
  await expect(page.locator('style[data-antgo-component-style="alert-themed:motion"]')).toHaveCount(
    0,
  );
  await expect(page.locator("#alert-theme-reply")).toHaveValue("等待关闭");
  await page.locator("#alert-theme-key-safe").click();
  await expect(page.locator("#alert-themed")).toHaveAttribute(
    "data-antgo-css-var",
    "alert-safe-key",
  );
  await expect(page.locator("#alert-themed")).not.toHaveClass(/ant-alert-motion-leave-active/);
  await expect(page.locator("#alert-themed")).toHaveCSS("opacity", "1");
  await part(page, "alert-themed", "close").click();
  await expect(page.locator("#alert-themed")).toHaveCount(0);
  await expect(page.locator("#alert-theme-reply")).toHaveValue("动画结束");
  expect(log.pageErrors).toEqual([]);
});

test("native remove after-original failure restores owned controls, draft, focus and a later successful close", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#alert-region-child").fill("移除回滚草稿");
  const before = await styles(page);
  const old = await page.locator("#alert-region-kept").elementHandle();
  await page.evaluate(() => {
    const original = Element.prototype.remove;
    Element.prototype.remove = function () {
      original.call(this);
      if (this.id === "alert-region-kept") {
        Element.prototype.remove = original;
        throw Error("alert remove after-original fault");
      }
    };
  });
  await part(page, "alert-region-kept", "close").click();
  await expect
    .poll(() => log.errors.some((text) => text.includes("alert remove after-original fault")))
    .toBe(true);
  expect(await old?.evaluate((node) => node === document.getElementById("alert-region-kept"))).toBe(
    true,
  );
  await expect(page.locator("#alert-region-kept")).toHaveAttribute("data-show", "true");
  await expect(page.locator("#alert-region-child")).toHaveValue("移除回滚草稿");
  await expect(part(page, "alert-region-kept", "close")).toBeFocused();
  expect(await styles(page)).toEqual(before);
  await page.locator("#alert-region-child").fill("恢复后继续输入");
  await part(page, "alert-region-kept", "close").click();
  await expect(page.locator("#alert-region-kept")).toHaveCount(0);
  await expect(page.locator("#alert-region-child")).toHaveCount(0);
  expect(log.pageErrors).toEqual([]);
});

for (const fault of ["owner", "closed", "close-disabled"] as const)
  test(`invalid ${fault} admission leaves no style or listener and a valid public mount recovers`, async ({
    page,
  }) => {
    const log = await open(page);
    const result = await page.evaluate(async (fault) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const owner = document.getElementById("alert-close-controller");
      const root = document.getElementById("alert-close");
      const close = root?.querySelector<HTMLButtonElement>("button");
      if (!entry || !owner || !root || !close) throw Error("missing admission probe");
      const module = await import(entry.src);
      await module.destroy(owner);
      const before = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
      const original = root.dataset.antgoAlertNative ?? "";
      if (fault === "owner") root.dataset.antgoAlertNative = "wrong";
      else if (fault === "closed") owner.dataset.antgoAlertClosed = "true";
      else close.disabled = true;
      let message = "";
      try {
        await module.mount(owner);
      } catch (error) {
        message = String(error);
      }
      const after = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
      root.dataset.antgoAlertNative = original;
      owner.dataset.antgoAlertClosed = "false";
      close.disabled = false;
      await module.mount(owner);
      await module.mount(owner);
      return { message, before, after };
    }, fault);
    const errors = {
      owner: "alert: invalid native structure",
      closed: "alert: closed controller has a native root",
      "close-disabled": "alert: invalid close button",
    };
    expect(result.message).toContain(errors[fault]);
    expect(result.before).toEqual(result.after);
    await part(page, "alert-close", "close").click();
    await expect(page.locator("#alert-event-reply")).toHaveValue("动画结束");
    healthy(log);
  });

for (const mode of ["reduce", "motion-false", "duration-zero"] as const)
  test(`native ${mode} motion semantics retain their distinct removal and AfterClose behavior`, async ({
    page,
  }) => {
    if (mode === "reduce") await page.emulateMedia({ reducedMotion: "reduce" });
    const log = await open(page);
    if (mode !== "reduce") await page.locator(`#alert-theme-${mode}`).click();
    const root = page.locator("#alert-themed");
    if (mode === "motion-false" || mode === "duration-zero") {
      await expect
        .poll(() =>
          root.evaluate((n) =>
            getComputedStyle(n).getPropertyValue("--ant-motion-duration-slow").trim(),
          ),
        )
        .toBe("0s");
    }
    await part(page, "alert-themed", "close").click();
    if (mode === "motion-false") {
      await expect(root).toHaveCount(0);
      await expect(page.locator("#alert-theme-reply")).toHaveValue("等待关闭");
    } else {
      await active(page, "alert-themed", true);
      const durations = await root.evaluate((node) =>
        getComputedStyle(node)
          .transitionDuration.split(",")
          .map((s) => s.trim()),
      );
      expect(durations).toEqual(Array(5).fill(mode === "reduce" ? "0.3s" : "0s"));
      if (mode === "duration-zero") {
        await page.waitForTimeout(350);
        await expect(root).toHaveCount(1);
        await expect(root).toHaveAttribute("data-show", "false");
        await expect(page.locator("#alert-theme-reply")).toHaveValue("等待关闭");
      }
      await end(page, "alert-themed");
      await expect(root).toHaveCount(0);
      await expect(page.locator("#alert-theme-reply")).toHaveValue("动画结束");
    }
    healthy(log);
  });

test("theme buttons and real390 touch preserve native identity, responsive content and strict nonce styles", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const log = await open(page);
  const old = await page.locator("#alert-themed").elementHandle();
  for (const [mode, padding, icon, bg] of [
    ["dark", "20px 24px", "24px", "rgb(22, 35, 18)"],
    ["compact", "16px", "20px", "rgb(246, 255, 237)"],
    ["default", "20px 24px", "24px", "rgb(246, 255, 237)"],
  ]) {
    await page.locator(`#alert-theme-${mode}`).tap();
    await expect(page.locator("#alert-themed")).toHaveCSS("padding", padding as string);
    await expect(part(page, "alert-themed", "icon")).toHaveCSS("font-size", icon as string);
    await expect(page.locator("#alert-themed")).toHaveCSS("background-color", bg as string);
    expect(await old?.evaluate((node) => node === document.getElementById("alert-themed"))).toBe(
      true,
    );
  }
  await part(page, "alert-global-disabled", "close").tap();
  await expect(page.locator("#alert-global-disabled")).toHaveCount(0);
  const metrics = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    inline: document.querySelectorAll("[style]").length,
    nonce: [...document.querySelectorAll<HTMLStyleElement>("style")].every(
      (n) => n.nonce === document.getElementById("antgo-config")?.nonce && n.sheet !== null,
    ),
  }));
  expect(metrics).toEqual({ width: 390, scroll: 390, inline: 0, nonce: true });
  healthy(log);
  await context.close();
});

// The pinned fixture records Chromium's font serialization. Measure the
// same React inputs in Firefox and retain all fixture DOM and ARIA checks.
async function alertReference(page: Page) {
  const bundle = await build({
    stdin: {
      contents: `
        import {createElement as h, Fragment} from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {Alert,ConfigProvider,theme} from 'antd';
        const host=document.getElementById("oracle");
        const glyph=()=>h('svg',{'data-native-icon':'true',width:16,height:16},h('path',{d:'M1 1h14v14H1z'}));
        window.renderAlert=({input,theme:mode})=>{
          const props={...input.props};
          for (const key of ['title','description','action']) {
            if (props[key]?.node==='empty-fragment') props[key]=h(Fragment);
          }
          if(input.icon==='svg')props.icon=glyph();
          if(input.closeIcon==='svg')props.closeIcon=glyph();
          if(input.action==='button')props.action=h('button',{type:'button','data-native-action':'true'},'Action');
          let node=h(Alert,props);
          if(input.innerProvider)node=h(ConfigProvider,input.innerProvider,node);
          if(input.provider)node=h(ConfigProvider,input.provider,node);
          const settings={algorithm:theme[mode+'Algorithm'],cssVar:{key:'native-alert'}};
          const tree=createRoot(host);
          flushSync(()=>tree.render(h(ConfigProvider,{theme:settings},node)));
          return ()=>tree.unmount();
        };
        window.renderBoundary=()=>{
          function BrokenChild(){throw Error('Alert boundary probe')}
          const tree=createRoot(host);
          flushSync(()=>tree.render(h(Alert.ErrorBoundary,{description:'service.Save'},h(BrokenChild))));
        };
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = bundle.outputFiles[0];
  if (!file) throw Error("missing Alert React oracle");
  const oracle = await page.context().newPage();
  await oracle.setViewportSize({ width: 1000, height: 800 });
  await oracle.setContent(
    '<!doctype html><html lang="zh-CN"><div id="oracle" style="width:600px;font:27px/2 &quot;Courier New&quot;;color:rgb(1,2,3)"></div></html>',
  );
  await oracle.addScriptTag({ content: file.text });
  return oracle;
}
async function nativeBoundaryStyle(page: Page) {
  const oracle = await alertReference(page);
  try {
    await oracle.evaluate(() =>
      (window as unknown as { renderBoundary: () => void }).renderBoundary(),
    );
    return await oracle
      .locator("#oracle .ant-alert-error pre")
      .evaluate((node) => getComputedStyle(node).fontSize);
  } finally {
    await oracle.close();
  }
}
async function nativeAlertParts(page: Page, cases: NativeCase[]) {
  const oracle = await alertReference(page);
  try {
    return await oracle.evaluate(
      (rows) =>
        rows.map((row) => {
          const unmount = (
            window as unknown as { renderAlert: (value: NativeCase) => () => void }
          ).renderAlert(row);
          try {
            const root = document.querySelector("#oracle > div");
            if (!root) throw Error("missing React Alert");
            const prefix = row.input.props.prefixCls ?? "ant-alert";
            return row.parts.map((part) => {
              const glyph = part.target.endsWith("-glyph");
              const name = glyph ? part.target.slice(0, -6) : part.target;
              const suffix = name === "close" ? "close-icon" : name;
              let node: Element | null = root;
              if (name !== "root") node = root.querySelector(`.${prefix}-${suffix}`);
              if (glyph) node = node?.querySelector('[role="img"],svg[data-native-icon]') ?? null;
              if (!node) throw Error(`missing React Alert ${part.target}`);
              const css = getComputedStyle(node);
              return {
                ...part,
                computed: Object.fromEntries(
                  Object.keys(part.computed).map((k) => [k, css.getPropertyValue(k)]),
                ),
              };
            });
          } finally {
            unmount();
          }
        }),
      cases,
    );
  } finally {
    await oracle.close();
  }
}
for (const theme of ["default", "dark", "compact"])
  test(`all46 native ${theme} Alert vectors compare every computed field, class, role and part`, async ({
    page,
    browserName,
  }) => {
    test.setTimeout(120_000);
    const log = watch(page);
    const fixture = JSON.parse(
      await readFile(path.resolve(__dirname, "../conformance/alert.json"), "utf8"),
    ) as { cases: NativeCase[] };
    const cases = fixture.cases.filter((row) => row.theme === theme);
    expect(cases).toHaveLength(46);
    const parts =
      browserName === "firefox"
        ? await nativeAlertParts(page, cases)
        : cases.map((row) => row.parts);
    for (const [index, row] of cases.entries()) {
      await page.setViewportSize({ width: 1000, height: 800 });
      await navigate(page, `&audit=${encodeURIComponent(row.id)}`);
      await page.mouse.move(0, 0);
      const actual = await page.locator("#alert-audit-root").evaluate((root, row) => {
        function target(name: string): Element {
          if (name === "root") return root;
          let part = name;
          const glyph = name.endsWith("-glyph");
          if (glyph) part = name.slice(0, -6);
          let node = root.querySelector(
            `[data-antgo-semantic-part="${part}"][data-antgo-semantic-part-owner="${root.id}"]`,
          );
          if (glyph) node = node?.querySelector('[role="img"],svg[data-native-icon]') ?? null;
          if (!node) throw Error(`missing Alert part ${name}`);
          return node;
        }
        return {
          parts: row.parts.map((expected) => {
            const node = target(expected.target),
              css = getComputedStyle(node);
            return {
              target: expected.target,
              tag: node.tagName.toLowerCase(),
              classTokens: [...node.classList]
                .filter((c) => c !== root.getAttribute("data-antgo-structural-hash"))
                .sort(),
              attributes: Object.fromEntries(
                Object.keys(expected.attributes).map((k) => [k, node.getAttribute(k)]),
              ),
              computed: Object.fromEntries(
                Object.keys(expected.computed).map((k) => [k, css.getPropertyValue(k)]),
              ),
            };
          }),
          childTags: [...root.children].map((n) => n.tagName.toLowerCase()),
          text: root.textContent,
        };
      }, row);
      await expect(page.locator("#alert-audit-root")).toHaveClass(
        /\bcss-(?:dev-only-do-not-override-)?13xtzji\b/,
      );
      expect(actual, row.id).toEqual({
        parts: parts[index],
        childTags: row.childTags,
        text: row.text,
      });
    }
    healthy(log);
  });
