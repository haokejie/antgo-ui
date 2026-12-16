import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("settings inherit by field and explicit false, size, locale and component prefix overrides work", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.goto("/configuration");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#config-parent-button")).toBeDisabled();
  await expect(page.locator("#config-parent-input")).toBeDisabled();
  await expect(page.locator("#config-parent-check")).toBeDisabled();
  await expect(page.locator("#config-theme-reset-button")).toBeDisabled();
  await expect(page.locator("#config-enabled-button")).toBeEnabled();
  await expect(page.locator("#config-enabled-button")).toHaveClass(/acme-btn-lg/);
  await expect(page.locator("#config-enabled-button")).toHaveCSS("height", "40px");
  await expect(page.locator("#config-enabled-button")).toHaveCSS("direction", "rtl");
  await expect(page.locator("#config-enabled-input-root")).not.toHaveAttribute("lang");
  await expect(page.locator("#config-enabled-input-root")).toHaveCSS("unicode-bidi", "normal");
  await expect(page.locator("#config-enabled-input-root")).toHaveCSS("direction", "rtl");
  await expect(page.locator("#config-enabled-input-root")).toHaveCSS("font-size", "16px");
  await expect(
    page.locator('#config-enabled-input-root [data-antgo-part="input-clear-icon"]'),
  ).toHaveAttribute("aria-label", "مسح");
  await expect(page.locator("#config-chinese-input-root")).not.toHaveAttribute("lang");
  await expect(page.locator("#config-chinese-input-root")).toHaveCSS("direction", "rtl");
  await expect(
    page.locator('#config-chinese-input-root [data-antgo-part="input-clear-icon"]'),
  ).toHaveAttribute("aria-label", "清空文本");
  await expect(page.locator("#config-chinese-input-root")).toHaveCSS("font-size", "14px");
  await expect(page.locator("#config-custom-prefix")).toHaveClass(/standalone-sm/);
  await expect(page.locator("#config-unicode-prefix")).toHaveClass(/界面-sm/);
  await expect(page.locator("#config-unicode-prefix")).toHaveCSS(
    "background-color",
    "rgb(22, 119, 255)",
  );
  await expect(page.locator("#config-custom-prefix")).toHaveCSS("height", "24px");
  await expect(page.locator("#config-custom-prefix")).toHaveCSS(
    "background-color",
    "rgb(22, 119, 255)",
  );
  await expect(page.locator("#config-reset-button")).toBeEnabled();
  await expect(page.locator("#config-reset-button")).toHaveCSS("height", "32px");
  await expect(page.locator("#config-reset-button")).toHaveCSS("direction", "ltr");
  await expect(
    page.locator('#config-reset-input-root [data-antgo-part="input-clear-icon"]'),
  ).toHaveAttribute("aria-label", "Clear");
  await expect(page.locator("#config-loading")).toHaveClass(/delayed-loading/);
  await expect(
    page.locator('#config-loading [data-antgo-part~="button-loading-icon"]'),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("custom-prefix controls retain local model, clear, checkbox and loading behavior", async ({
  page,
}) => {
  await page.goto("/configuration");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#config-enabled-input").fill("shared edit");
  await expect(page.locator("#config-chinese-input")).toHaveValue("shared edit");
  await page.locator('#config-chinese-input-root [data-antgo-part="input-clear-icon"]').click();
  await expect(page.locator("#config-enabled-input")).toHaveValue("");
  await expect(page.locator("#config-chinese-input")).toBeFocused();
  await page.locator("#config-enabled-check").check();
  await expect(
    page.locator('#config-enabled-check-root [data-antgo-part="checkbox-box"]'),
  ).toHaveClass(/acme-checkbox-checked/);
  await expect(
    page.locator('#config-enabled-check-root [data-antgo-part="checkbox-box"]'),
  ).toHaveAttribute("data-antgo-checkbox-checked", "true");
  await page.mouse.move(0, 0);
  await expect(
    page.locator('#config-enabled-check-root [data-antgo-part="checkbox-box"]'),
  ).toHaveCSS("background-color", "rgb(22, 119, 255)");
  await page.locator("#config-parent-dark").click();
  await expect(page.locator("#config-parent-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await expect(page.locator("#config-enabled-check")).toBeChecked();
  await expect(page.locator("#config-parent-button")).toBeDisabled();
  await expect(page.locator("#config-enabled-button")).toBeEnabled();
  await expect(page.locator("#config-enabled-button")).toHaveCSS("height", "40px");
});

test("message portals use the creator prefix, direction, locale and live theme", async ({
  page,
}) => {
  // Keep message lifetime independent of the time spent waiting for theme
  // compilation, especially on a busy Firefox worker.
  const epoch = Date.UTC(2026, 11, 15, 12);
  await page.clock.install({ time: epoch - 1000 });
  await page.clock.pauseAt(epoch);
  await page.goto("/configuration");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#config-portal").click();
  const message = page.locator('[data-antgo-message-key][role="alert"]');
  await expect(message).toHaveClass(/acme-message-notice/);
  const list = page.locator("[data-antgo-message-style]");
  await expect(list).toHaveClass(/acme-message-rtl/);
  await expect(list).toHaveAttribute("data-antgo-theme", "config-parent");

  await expect(message).toHaveAttribute("data-antgo-theme", "config-parent");
  await page.clock.runFor(1000);
  await page.locator("#config-parent-dark").click();
  await expect(message).toHaveCSS("background-color", "rgb(31, 31, 31)");
  await page.clock.runFor(2100);
  await expect(message).toHaveCount(0);
});

test("Region restores target common settings and loads a new locale and prefix scope", async ({
  page,
}) => {
  let context: Record<string, unknown> | undefined;
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/config-region")) context = request.postDataJSON().context;
  });
  await page.goto("/configuration?csp=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#config-region-draft").fill("kept draft");
  await page.locator("#config-region-request").fill("nested");
  await expect(page.locator("#config-region-label")).toHaveText("nested · acme · rtl · zh_CN");
  await expect(page.locator("#config-region-draft")).toHaveValue("kept draft");
  await expect(page.locator("#config-region-button")).toHaveCSS("height", "40px");
  await expect(page.locator("#config-added-button")).toHaveClass(/inner-btn-sm/);
  await expect(page.locator("#config-added-button")).toHaveCSS("height", "24px");
  const addedButton = page.locator("#config-added-button");
  await expect(addedButton).not.toHaveAttribute("dir");
  await expect(addedButton).not.toHaveAttribute("lang");
  await expect(addedButton).not.toHaveClass(/inner-btn-rtl/);
  await expect(addedButton).toHaveCSS("direction", "ltr");
  await expect(
    page.locator('#config-added-input-root [data-antgo-part="input-clear-icon"]'),
  ).toHaveAttribute("aria-label", "Clear");
  await page.locator('#config-added-input-root [data-antgo-part="input-clear-icon"]').click();
  await expect(page.locator("#config-added-input")).toHaveValue("");
  expect(context?.origin).toBe("antgo-theme-root");
  expect(JSON.stringify(context)).toContain('"prefixCls":"acme"');
  expect(JSON.stringify(context)).toContain("清空文本");
  await page.locator("#config-region-request").fill("initial");
  await expect(page.locator("#config-added-button")).toHaveCount(0);
  await expect(page.locator('[data-antgo-theme-style="config-added"]')).toHaveCount(0);
});

for (const invalid of [
  "prefix",
  "prefix control",
  "prefix unicode",
  "locale",
  "locale flat key",
] as const) {
  test(`invalid initial ${invalid} configuration cannot boot through a default`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      recordConsoleError(message, errors);
    });
    await page.route("**/configuration", async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace(
        /(<script[^>]*id="antgo-config"[^>]*>)([\s\S]*?)(<\/script>)/,
        (_all, open, json, close) => {
          const value = JSON.parse(json);
          const settings = value.themes.find(
            (scope: { definition: { id: string } }) => scope.definition.id === "config-parent",
          ).definition.config;
          if (invalid === "locale") settings.locale.data.global.close = false;
          else if (invalid === "locale flat key") settings.locale.data["global.close"] = "alias";
          else
            settings.prefixCls = {
              prefix: "bad space",
              "prefix control": "bad\u0085",
              "prefix unicode": "\ud800",
            }[invalid];
          return open + JSON.stringify(value) + close;
        },
      );
      await route.fulfill({ response, body: html });
    });
    await page.goto("/configuration");
    await expect
      .poll(() => errors.join(" "))
      .toContain(invalid.startsWith("locale") ? "locale: invalid" : "invalid prefixCls");
    expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
  });
}

test("invalid fragment configuration is rejected before DOM, state or scope styles change", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.route("**/actions/config-region", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    result.fragments[0].themes[0].definition.config.prefixCls = "bad prefix";
    await route.fulfill({ response, json: result });
  });
  await page.goto("/configuration");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#config-region-draft").fill("keep old");
  await page.locator("#config-region-request").fill("nested");
  await expect.poll(() => errors.join(" ")).toContain("invalid prefixCls");
  await expect(page.locator("#config-region-label")).toHaveText("initial · acme · rtl · zh_CN");
  await expect(page.locator("#config-region-draft")).toHaveValue("keep old");
  await expect(page.locator('[data-antgo-theme-style="config-added"]')).toHaveCount(0);
});

test("nested prefix inputs and their clear buttons keep independent ownership", async ({
  page,
}) => {
  await page.goto("/configuration");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#config-slot-inner").fill("44");
  await expect(page.locator("#config-slot-outer")).toHaveValue("12345678");
  await page
    .locator(
      '#config-slot-outer-root > [data-antgo-part="input-suffix"] > [data-antgo-part="input-clear-icon"]',
    )
    .click();
  await expect(page.locator("#config-slot-outer")).toHaveValue("");
  await expect(page.locator("#config-slot-inner")).toHaveValue("44");
  await expect(page.locator("#config-slot-outer")).toBeFocused();
  await page
    .locator(
      '#config-slot-inner-root > [data-antgo-part="input-suffix"] > [data-antgo-part="input-clear-icon"]',
    )
    .click();
  await expect(page.locator("#config-slot-inner")).toHaveValue("");
  await expect(page.locator("#config-slot-inner")).toBeFocused();
});
