import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  const response = await page.goto("/components/switch?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src 'self' 'nonce-");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
test("SSR exposes independent icon prefix and medium aliases before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/switch?csp=strict&fixtures=1");
  await expect(
    page.getByRole("heading", { name: "尺寸、图标和原生 Reset", exact: true }),
  ).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "全局 Wave", exact: true })).toHaveCount(1);
  const spinner = page.locator('#switch-icon-loading [data-antgo-icon="loading"]');
  await expect(spinner).toHaveClass("glyph glyph-loading glyph-spin custom-switch-loading-icon");
  await expect(spinner).toHaveAttribute("role", "img");
  await expect(spinner).toHaveAttribute("aria-label", "loading");
  await expect(page.locator("#switch-size-middle")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator("#switch-size-middle")).toHaveAttribute("title", "title 与 tabindex");
  await expect(page.locator("#switch-icon-loading")).toHaveAttribute("data-antgo-small", "false");
  await expect(page.locator("#switch-size-input")).toHaveAttribute(
    "data-antgo-input-size",
    "medium",
  );
  await context.close();
});
test("plain HTML reset leaves uncontrolled Switch state and does not emit a change", async ({
  page,
}) => {
  const errors = await open(page),
    changes: boolean[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/actions/switch-change"))
      changes.push(request.postDataJSON().data.checked);
  });
  await page.locator("#switch-native-off").click();
  await page.locator("#switch-native-on").click();
  await page.locator("#switch-native-input").fill("edited");
  await expect(page.locator("#switch-native-off")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#switch-native-on")).toHaveAttribute("aria-checked", "false");
  await page.waitForLoadState("networkidle");
  expect(changes).toEqual([true, false]);
  changes.length = 0;
  await page.locator("#switch-native-reset").click();
  await expect(page.locator("#switch-native-input")).toHaveValue("initial");
  await expect(page.locator("#switch-native-off")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#switch-native-on")).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("#switch-native-controlled")).toHaveAttribute("aria-checked", "true");
  await page.waitForLoadState("networkidle");
  expect(changes).toEqual([]);
  expect(errors).toEqual([]);
});
test("AntGo Form resets its named Switch while preserving the unnamed Switch", async ({ page }) => {
  const errors = await open(page);
  await page.locator("#switch-contract-managed").click();
  await page.locator("#switch-contract-unmanaged").click();
  await expect(page.locator("#switch-contract-managed")).toHaveAttribute("aria-checked", "true");
  await page.locator("#switch-contract-reset").click();
  await expect(page.locator("#switch-contract-managed")).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("#switch-contract-unmanaged")).toHaveAttribute("aria-checked", "true");
  expect(errors).toEqual([]);
});
test("keydown activation follows React-normalized numeric keyCode, including mismatched key and which", async ({
  page,
}) => {
  const errors = await open(page),
    changes: boolean[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/actions/switch-change"))
      changes.push(request.postDataJSON().data.checked);
  });
  const cases = [
    { key: "ArrowRight", keyCode: 0, checked: false, emit: false },
    { key: "x", keyCode: 39, checked: true, emit: true },
    { key: "ArrowLeft", keyCode: 39, checked: true, emit: false },
    { key: "ArrowRight", keyCode: 37, checked: false, emit: true },
    { key: "ArrowLeft", keyCode: 39, which: 37, checked: true, emit: true },
    { key: "ArrowRight", keyCode: 37, which: 39, checked: false, emit: true },
  ];
  const expected: boolean[] = [];
  for (const item of cases) {
    await page.locator("#switch-native-off").evaluate((root, item) => {
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        key: item.key,
        keyCode: item.keyCode,
      });
      if (item.which !== undefined) Object.defineProperty(event, "which", { value: item.which });
      root.dispatchEvent(event);
    }, item);
    await expect(page.locator("#switch-native-off")).toHaveAttribute(
      "aria-checked",
      String(item.checked),
    );
    if (item.emit) expected.push(item.checked);
  }
  await expect.poll(() => changes).toEqual(expected);
  expect(errors).toEqual([]);
});
test("icon prefixes inherit independently from component prefix, size and theme.inherit", async ({
  page,
}) => {
  const errors = await open(page);
  for (const [id, prefix] of [
    ["switch-icon-loading", "glyph"],
    ["switch-icon-nested", "nested"],
    ["switch-icon-empty", "glyph"],
    ["switch-icon-default", "anticon"],
  ]) {
    const spinner = page.locator(`#${id} [data-antgo-icon="loading"]`);
    await expect(spinner).toHaveClass(
      new RegExp(`^${prefix} ${prefix}-loading ${prefix}-spin custom-switch-loading-icon$`),
    );
    await expect(spinner).toHaveAttribute("role", "img");
    await expect(spinner).toHaveAttribute("aria-label", "loading");
  }
  const heights = await page
    .locator("#switch-size-middle, #switch-size-medium")
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
  expect(heights).toEqual([22, 22]);
  await expect(page.locator("#switch-icon-button")).toHaveAttribute(
    "data-antgo-btn-size",
    "medium",
  );
  await expect(page.locator("#switch-size-input")).toHaveCSS("height", "32px");
  expect(errors).toEqual([]);
});
test("all default Form feedback icons use the scope prefix and semantic labels; feedback remains decorative", async ({
  page,
}) => {
  const errors = await open(page);
  for (const [status, label] of [
    ["success", "check-circle"],
    ["warning", "exclamation-circle"],
    ["error", "close-circle"],
    ["validating", "loading"],
  ]) {
    const root = page.locator(`#switch-icon-${status}-root`),
      slot = root.locator(`[data-antgo-feedback-slot="${status}"]`),
      icon = slot.locator("[data-antgo-icon]");
    await expect(icon).toHaveAttribute("aria-label", label);
    await expect(icon).toHaveClass(new RegExp(`^glyph glyph-${label}`));
    await expect(root.locator('[data-antgo-part="form-feedback"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(slot.locator(`[data-antgo-feedback-glyph="${status}"]`)).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});
for (const mode of ["normal", "reduced", "motion-false"]) {
  test(`shared loading and Form feedback honor their motion settings in ${mode}`, async ({
    page,
  }) => {
    const errors = await open(page);
    if (mode === "reduced") await page.emulateMedia({ reducedMotion: "reduce" });
    if (mode === "motion-false") await page.locator("#switch-icons-no-motion").click();
    for (const id of ["switch-icon-loading", "switch-icon-button", "switch-icon-validating-root"]) {
      const spinner = page.locator(`#${id} [data-antgo-icon-spin]`).filter({ visible: true });
      await expect(spinner).toHaveCount(1);
      if (mode === "reduced" && id === "switch-icon-validating-root") {
        await expect(spinner).toHaveCSS("animation-name", "none");
        expect(await spinner.evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(
          0,
        );
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await expect(spinner).toHaveCSS("animation-name", "loadingCircle");
      }
      const timing = await spinner.evaluate((node) =>
        node.getAnimations().map((animation) => ({
          duration: animation.effect?.getTiming().duration,
          iterations: String(animation.effect?.getTiming().iterations),
        })),
      );
      expect(timing).toEqual([{ duration: 1000, iterations: "Infinity" }]);
      expect(await spinner.locator("svg").evaluate((node) => node.getAnimations().length)).toBe(0);
    }
    if (mode === "reduced") await page.emulateMedia({ reducedMotion: "reduce" });
    const custom = page.locator("#switch-icon-custom [data-custom-icon]");
    await expect(custom).toHaveCSS("animation-name", "none");
    expect(await custom.evaluate((node) => node.getAnimations().length)).toBe(0);
    expect(errors).toEqual([]);
  });
}
test("an outside Region request restores icon prefix/medium and preserves checked through Loading", async ({
  page,
}) => {
  const errors = await open(page),
    root = page.locator("#switch-contract-region-control"),
    update = page.locator("#switch-contract-update");
  await update.fill("normal");
  await expect(root).toBeEnabled();
  await root.click();
  await expect(root).toHaveAttribute("aria-checked", "true");
  await update.fill("loading");
  await expect(root).toBeDisabled();
  await expect(root).toHaveAttribute("aria-checked", "true");
  await expect(root.locator("[data-antgo-icon]")).toHaveClass(
    "glyph glyph-loading glyph-spin custom-switch-loading-icon",
  );
  await expect(root).toHaveAttribute("data-antgo-small", "false");
  await update.fill("normal");
  await expect(root).toBeEnabled();
  await expect(root).toHaveAttribute("aria-checked", "true");
  expect(errors).toEqual([]);
});
test("a later failed mount restores the old icon owner, prefix, checked and focus", async ({
  page,
}) => {
  const errors = await open(page),
    root = page.locator("#switch-contract-region-control"),
    update = page.locator("#switch-contract-update");
  await update.fill("normal");
  await expect(root).toBeEnabled();
  await root.click();
  await page.evaluate(() => {
    const before = document.getElementById("switch-contract-region-control"),
      add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (
        this instanceof HTMLElement &&
        this.id === "switch-contract-region-control" &&
        this !== before &&
        type === "keydown"
      ) {
        EventTarget.prototype.addEventListener = add;
        throw Error("phase35 icon mount failure");
      }
      return add.call(this, type, listener, options);
    };
  });
  await update.fill("loading");
  await expect.poll(() => errors.join(" ")).toContain("phase35 icon mount failure");
  await expect(root).toHaveAttribute("title", "normal");
  await expect(root).toHaveAttribute("aria-checked", "true");
  await expect(root).toBeEnabled();
  await expect(update).toBeFocused();
  await expect(root.locator("[data-antgo-icon]")).toHaveCount(0);
  errors.length = 0;
  await update.fill("loading-again");
  await expect(root).toBeDisabled();
  await expect(root.locator("[data-antgo-icon]")).toHaveClass(
    "glyph glyph-loading glyph-spin custom-switch-loading-icon",
  );
  expect(errors).toEqual([]);
});
test("dynamic dark compact theme keeps the same icon prefix and changes medium geometry", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#switch-icons-dark").click();
  await expect(page.locator("#switch-contracts-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await expect(page.locator("#switch-icon-loading")).toHaveCSS("height", "20px");
  await expect(page.locator("#switch-icon-loading [data-antgo-icon]")).toHaveClass(
    "glyph glyph-loading glyph-spin custom-switch-loading-icon",
  );
  await expect(
    page.locator('#switch-size-medium [data-antgo-part="switch-unchecked"]'),
  ).toContainText("未开启通知");
  expect(await page.evaluate(() => document.querySelectorAll("[style]").length)).toBe(0);
  expect(errors).toEqual([]);
});
test("real touch operates the corrected Reset contract without horizontal overflow", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  await page.locator("#switch-native-off").tap();
  await page.locator("#switch-native-reset").tap();
  await expect(page.locator("#switch-native-off")).toHaveAttribute("aria-checked", "true");
  await page.locator("#switch-icons-dark").tap();
  await expect(page.locator("#switch-contracts-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});
