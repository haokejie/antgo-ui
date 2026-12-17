import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  const response = await page.goto("/themes/css-vars?csp=strict");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}

async function expectCenteredHandle(page: Page, id: string) {
  await expect
    .poll(() =>
      page.locator(`#${id}`).evaluate((track) => {
        const handle = track.querySelector('[data-antgo-semantic-part="indicator"]');
        if (!handle) throw new Error("Missing switch indicator");
        const outer = track.getBoundingClientRect();
        const inner = handle.getBoundingClientRect();
        return [inner.top - outer.top, outer.bottom - inner.bottom];
      }),
    )
    .toEqual([2, 2]);
}

test("CSSVar SSR exposes actual namespaces and its own documentation before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/themes/css-vars?csp=strict");
  await expect(page.getByRole("heading", { name: "CSS 变量命名空间", exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Go 用法", exact: true })).toHaveCount(1);
  await expect(page.locator("pre code")).toContainText("CSSVar: &theme.CSSVar");
  await expect(page.getByText("HTMLType", { exact: true })).toHaveCount(0);
  for (const id of ["cssvar-switch", "cssvar-input", "cssvar-check-root"])
    await expect(page.locator(`#${id}`)).toHaveAttribute("data-antgo-css-var", "brand-theme");
  await expect(page.locator("#cssvar-switch")).toHaveCSS("height", "28px");
  await expectCenteredHandle(page, "cssvar-switch");
  await expectCenteredHandle(page, "cssvar-sibling");
  await expect(page.locator("#cssvar-switch")).toHaveCSS("background-color", "rgb(114, 46, 209)");
  const css = await page.locator("#antgo-theme-style-cssvar-a").textContent();
  expect(css).toContain(
    "--my-brand-switch-track-height:28px;--ant-switch-track-height:var(--my-brand-switch-track-height)",
  );
  await context.close();
});
test("consumer changes to public variables drive real Switch color and geometry", async ({
  page,
}) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.id = "phase37-consumer-public-variables";
    style.nonce = (document.getElementById("antgo-config") as HTMLScriptElement).nonce;
    style.textContent =
      '.brand-theme{--my-brand-color-primary:#cf1322}[data-antgo-component="switcher"].brand-theme{--my-brand-switch-track-height:34px}';
    document.head.append(style);
  });
  await expect(page.locator("#cssvar-switch")).toHaveCSS("height", "34px");
  await expect(page.locator("#cssvar-switch")).toHaveCSS("background-color", "rgb(207, 19, 34)");
  await expect(page.locator("#cssvar-sibling")).toHaveCSS("height", "30px");
  expect(errors).toEqual([]);
});
test("empty prefix and component global overrides retain native variable names and neighbor isolation", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#cssvar-sibling")).toHaveCSS("height", "30px");
  await expect(page.locator("#cssvar-sibling")).toHaveCSS("background-color", "rgb(212, 56, 13)");
  await expect(page.locator("#cssvar-sibling-button")).toHaveCSS(
    "background-color",
    "rgb(19, 135, 82)",
  );
  const css = await page.locator("#antgo-theme-style-cssvar-b").textContent();
  expect(css).toContain("--switch-track-height:30px;");
  expect(css).toContain("--color-primary:#d4380d;");
  expect(css).not.toContain("--switch-color-primary");
  expect(errors).toEqual([]);
});
test("nil theme inherits key while empty and inherit=false themes create independent keys and preserve prefix", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#cssvar-inherited")).toHaveAttribute(
    "data-antgo-css-var",
    "brand-theme",
  );
  await expect(page.locator("#cssvar-inherited")).toHaveAttribute(
    "data-antgo-prefix",
    "custom-switch",
  );
  await expect(page.locator("#cssvar-fresh")).toHaveAttribute(
    "data-antgo-css-var",
    "css-var-cssvar-empty",
  );
  await expect(page.locator("#cssvar-reset")).toHaveAttribute(
    "data-antgo-css-var",
    "css-var-cssvar-isolated",
  );
  await expect(page.locator("#cssvar-reset")).toHaveCSS("height", "22px");
  expect(await page.locator("#antgo-theme-style-cssvar-isolated").textContent()).toContain(
    "--my-brand-color-primary:#1677ff",
  );
  expect(errors).toEqual([]);
});
test("materializing a nil theme with an empty object propagates its new key through unchanged descendants", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#cssvar-inherited-leaf")).toHaveAttribute(
    "data-antgo-css-var",
    "brand-theme",
  );
  await page.locator("#cssvar-materialize").click();
  for (const id of ["cssvar-inherited", "cssvar-inherited-leaf"]) {
    await expect(page.locator(`#${id}`)).toHaveAttribute(
      "data-antgo-css-var",
      "css-var-cssvar-implicit",
    );
    await page.locator(`#${id}`).click();
    expect(
      await page.locator(`#${id}`).evaluate((node) => node.classList.contains("brand-theme")),
    ).toBe(false);
  }
  expect(errors).toEqual([]);
});
test("dynamic prefix/key and algorithms preserve node, input and local state without stale classes", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-switch").click();
  await page.locator("#cssvar-input").fill("edited");
  await page.evaluate(() => {
    (globalThis as unknown as { phase37Root: Element | null }).phase37Root =
      document.getElementById("cssvar-switch");
  });
  await page.locator("#cssvar-dark").click();
  await expect(page.locator("#cssvar-switch")).toHaveAttribute("data-antgo-css-var", "night-theme");
  await expect(page.locator("#cssvar-panel")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await expect(page.locator("#cssvar-switch")).toHaveAttribute("aria-checked", "false");
  await expectCenteredHandle(page, "cssvar-switch");
  await expect(page.locator("#cssvar-input")).toHaveValue("edited");
  expect(
    await page.evaluate(
      () =>
        (globalThis as unknown as { phase37Root: Element }).phase37Root ===
        document.getElementById("cssvar-switch"),
    ),
  ).toBe(true);
  await page.locator("#cssvar-switch").click();
  expect(
    await page.locator("#cssvar-switch").evaluate((node) => node.classList.contains("brand-theme")),
  ).toBe(false);
  expect(
    await page.locator("#cssvar-switch").evaluate((node) => node.classList.contains("night-theme")),
  ).toBe(true);
  expect(await page.locator("#antgo-theme-style-cssvar-a").textContent()).toContain(
    "--sky-brand-color-primary",
  );
  expect(await page.locator("#antgo-theme-style-cssvar-a").textContent()).not.toContain(
    "--my-brand-",
  );
  expect(errors).toEqual([]);
});
test("dynamic namespace removes only managed classes and preserves explicit caller and semantic classes", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-dark").click();
  for (const id of [
    "cssvar-user-class",
    "cssvar-input",
    "cssvar-check-root",
    "cssvar-user-switch",
  ]) {
    const root = page.locator(`#${id}`);
    await expect(root).toHaveAttribute("data-antgo-css-var", "night-theme");
    expect(await root.evaluate((node) => node.classList.contains("brand-theme"))).toBe(true);
    expect(await root.evaluate((node) => node.classList.contains("night-theme"))).toBe(true);
  }
  expect(
    await page
      .locator("#cssvar-user-class")
      .evaluate((node) => node.classList.contains("consumer-semantic")),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("namespace ownership preserves component Primary, size and selected classes", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-library-change").click();
  for (const [id, key, owned] of [
    ["cssvar-library-button-target", "next-button", "audit-btn-primary"],
    ["cssvar-library-input-target", "next-input", "audit-input-lg"],
    ["cssvar-library-check-target-root", "next-check", "audit-checkbox-wrapper-checked"],
    ["cssvar-library-switch-target", "next-switch", "audit-switch-checked"],
  ]) {
    const root = page.locator(`#${id}`);
    await expect(root).toHaveAttribute("data-antgo-css-var", key);
    expect(await root.evaluate((node, owned) => node.classList.contains(owned), owned)).toBe(true);
  }
  expect(errors).toEqual([]);
});
test("dynamic state classes share the active namespace token until that key is replaced", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-library-check-target").uncheck();
  await page.locator("#cssvar-library-switch-target").click();
  for (const [id, key] of [
    ["cssvar-library-check-target-root", "audit-checkbox-wrapper-checked"],
    ["cssvar-library-switch-target", "audit-switch-checked"],
  ])
    expect(
      await page.locator(`#${id}`).evaluate((node, key) => node.classList.contains(key), key),
    ).toBe(true);
  await page.locator("#cssvar-library-change").click();
  for (const [id, key] of [
    ["cssvar-library-check-target-root", "audit-checkbox-wrapper-checked"],
    ["cssvar-library-switch-target", "audit-switch-checked"],
  ])
    expect(
      await page.locator(`#${id}`).evaluate((node, key) => node.classList.contains(key), key),
    ).toBe(false);
  expect(errors).toEqual([]);
});
for (const clearFirst of [false, true])
  test(`Form input status ownership ${clearFirst ? "clears without losing current key" : "preserves active error through key change"}`, async ({
    page,
  }) => {
    const errors = await open(page);
    const root = page.locator("#cssvar-status-target");
    await page.locator("#cssvar-status-error").click();
    await expect(root).toHaveAttribute("data-antgo-field-status", "error");
    if (clearFirst) {
      await page.locator("#cssvar-status-clear").click();
      await expect(root).toHaveAttribute("data-antgo-field-status", "");
      expect(
        await root.evaluate((node) => node.classList.contains("statusaudit-input-status-error")),
      ).toBe(true);
    }
    await page.locator("#cssvar-status-key").click();
    await expect(root).toHaveAttribute("data-antgo-css-var", "next-status");
    expect(
      await root.evaluate((node) => node.classList.contains("statusaudit-input-status-error")),
    ).toBe(!clearFirst);
    if (!clearFirst) {
      await page.locator("#cssvar-status-clear").click();
      await expect(root).toHaveAttribute("data-antgo-field-status", "");
      expect(
        await root.evaluate((node) => node.classList.contains("statusaudit-input-status-error")),
      ).toBe(false);
    }
    expect(errors).toEqual([]);
  });
test("Region restoration uses current namespace and destroys removed local namespace styles", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-dark").click();
  await page.locator("#cssvar-region-switch").click();
  await page.locator("#cssvar-update").fill("local");
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute(
    "data-antgo-css-var",
    "local-theme",
  );
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#antgo-theme-style-cssvar-added")).toHaveCount(1);
  await page.locator("#cssvar-update").fill("inherited");
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute("title", "inherited");
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute(
    "data-antgo-css-var",
    "night-theme",
  );
  await expect(page.locator("#antgo-theme-style-cssvar-added")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("same key shares variables and most recently changed theme wins over unchanged siblings", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["a", "b"])
    await expect(page.locator(`#cssvar-dup-switch-${id}`)).toHaveCSS(
      "background-color",
      "rgb(0, 255, 0)",
    );
  await page.locator("#cssvar-dup-change").click();
  for (const id of ["a", "b"])
    await expect(page.locator(`#cssvar-dup-switch-${id}`)).toHaveCSS(
      "background-color",
      "rgb(114, 46, 209)",
    );
  expect(errors).toEqual([]);
});
test("portal message namespace follows its creator through dynamic key changes", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-message").click();
  const message = page.locator("[data-antgo-message-style]");
  await expect(message).toHaveAttribute("data-antgo-css-var", "brand-theme");
  await page.locator("#cssvar-dark").click();
  await expect(message).toHaveAttribute("data-antgo-css-var", "night-theme");
  expect(await message.evaluate((node) => node.classList.contains("brand-theme"))).toBe(false);
  expect(errors).toEqual([]);
});
test("late Region failure restores old namespace, checked value, focus and stylesheet order", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#cssvar-region-switch").click();
  const before = await page
    .locator("style[data-antgo-theme-style]")
    .evaluateAll((nodes) => nodes.map((node) => node.id));
  await page.evaluate(() => {
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this instanceof HTMLElement && this.id === "cssvar-region-switch" && type === "keydown") {
        EventTarget.prototype.addEventListener = add;
        throw Error("phase37 late CSSVar mount failure");
      }
      return add.call(this, type, listener, options);
    };
  });
  await page.locator("#cssvar-update").fill("local");
  await expect.poll(() => errors.join(" ")).toContain("phase37 late CSSVar mount failure");
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute(
    "data-antgo-css-var",
    "brand-theme",
  );
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#cssvar-update")).toBeFocused();
  expect(
    await page
      .locator("style[data-antgo-theme-style]")
      .evaluateAll((nodes) => nodes.map((node) => node.id)),
  ).toEqual(before);
  errors.length = 0;
  await page.locator("#cssvar-update").fill("local-again");
  await expect(page.locator("#cssvar-region-switch")).toHaveAttribute("title", "local-again");
  expect(errors).toEqual([]);
});
test("failed Region keeps theme styles before the consumer nonce override at its original head position", async ({
  page,
}) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const configuration = document.getElementById("antgo-config") as HTMLScriptElement;
    const style = document.createElement("style");
    style.id = "phase37-consumer-style";
    style.nonce = configuration.nonce;
    style.textContent = ".brand-theme{--my-brand-color-primary:#cf1322}";
    document.head.append(style);
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this instanceof HTMLElement && this.id === "cssvar-region-switch" && type === "keydown") {
        EventTarget.prototype.addEventListener = add;
        throw Error("phase37 ordered rollback failure");
      }
      return add.call(this, type, listener, options);
    };
  });
  await expect(page.locator("#cssvar-switch")).toHaveCSS("background-color", "rgb(207, 19, 34)");
  await page.locator("#cssvar-update").fill("local");
  await expect.poll(() => errors.join(" ")).toContain("phase37 ordered rollback failure");
  await expect(page.locator("#cssvar-switch")).toHaveCSS("background-color", "rgb(207, 19, 34)");
  expect(
    await page.evaluate(() => {
      const custom = document.getElementById("phase37-consumer-style");
      return (
        !!custom &&
        [...document.querySelectorAll("style[data-antgo-theme-style]")].every(
          (node) => !!(node.compareDocumentPosition(custom) & Node.DOCUMENT_POSITION_FOLLOWING),
        )
      );
    }),
  ).toBe(true);
});
test("real touch and strict CSP keep public namespace interaction responsive in compact theme", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  await page.locator("#cssvar-switch").tap();
  await page.locator("#cssvar-compact").tap();
  await expectCenteredHandle(page, "cssvar-switch");
  await expect(page.locator("#cssvar-switch")).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => document.querySelectorAll("[style]").length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});

for (const [name, variable] of [
  ["i", "--i\u0307-color-primary"],
  ["sigma", "--ος-color-primary"],
  ["cjk", "--中文-color-primary"],
  ["combining", "--e\u0301-color-primary"],
  ["emoji", "--🌊-color-primary"],
] as const)
  test(`Unicode namespace ${name} keeps SSR and browser CSS identical`, async ({ page }) => {
    const errors = await open(page);
    const root = page.locator(`#cssvar-unicode-${name}-control`);
    await expect(root).toHaveCSS("background-color", "rgb(114, 46, 209)");
    expect(await page.locator(`#antgo-theme-style-cssvar-unicode-${name}`).textContent()).toContain(
      `${variable}:#722ed1;`,
    );
    expect(
      await root.evaluate(
        (node, variable) => getComputedStyle(node).getPropertyValue(variable).trim(),
        variable,
      ),
    ).toBe("#722ed1");
    expect(errors).toEqual([]);
  });

test("existing punctuation in a component prefix derives escaped CSS variable names safely", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#cssvar-class-prefix-control");
  await expect(root).toHaveAttribute("data-antgo-prefix", "a:b-switch");
  await expect(root).toHaveCSS("background-color", "rgb(114, 46, 209)");
  expect(await page.locator("#antgo-theme-style-cssvar-class-prefix").textContent()).toContain(
    "--a\\:b-color-primary",
  );
  await root.click();
  await expect(root).toHaveAttribute("aria-checked", "false");
  expect(errors).toEqual([]);
});
