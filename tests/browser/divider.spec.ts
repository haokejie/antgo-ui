import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

test("Divider scalar title presence, numeric margin and native attributes @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["divider-title-true", "divider-title-fragment"]) {
    await expect(page.locator(`#${id}`)).toHaveAttribute("data-antgo-divider-title", "true");
    await expect(page.locator(`#${id} > [data-antgo-semantic-part=content]`)).toHaveText("");
    await expect(page.locator(`#${id} > [data-antgo-divider-rail]`)).toHaveCount(2);
  }
  await expect(
    page.locator("#divider-title-number > [data-antgo-semantic-part=content]"),
  ).toHaveText("0");
  await expect(
    page.locator("#divider-margin-number > [data-antgo-semantic-part=content]"),
  ).toHaveCSS("margin-inline-start", "2.5px");
  expect(await page.locator("#divider-native").getAttribute("dir")).toBeNull();
  expect(await page.locator("#divider-native").getAttribute("lang")).toBeNull();
  expect(errors).toEqual([]);
});

test("Divider clears a provider shorthand color through its local empty longhand", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#divider-cssom-clear")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  expect(errors).toEqual([]);
});

test("Divider explicit static styles serve zero-runtime without activating its hook", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#divider-static-sample");
  await expect(root).toHaveCSS("display", "flex");
  await expect(root).not.toHaveClass(/css-(?:dev-only-do-not-override-)?13xtzji/);
  const resources = await page.evaluate(() => {
    const config = JSON.parse(document.getElementById("antgo-config")?.textContent ?? "{}");
    return config.resources;
  });
  expect(resources).toContain("divider-static");
  expect(errors).toEqual([]);
});

test("Divider preserves nested component roots and part pseudo box models", async ({ page }) => {
  const errors = await open(page);
  const button = page.locator("#divider-theme-dark");
  await expect(button).toHaveAttribute("data-antgo-component", "button");
  const boxes = (root: Element) =>
    [root, ...root.querySelectorAll("[data-antgo-part]")].map((node) => ({
      part: node.getAttribute("data-antgo-part") ?? "root",
      box: getComputedStyle(node).boxSizing,
      before: getComputedStyle(node, "::before").boxSizing,
      after: getComputedStyle(node, "::after").boxSizing,
    }));
  const before = await button.evaluate(boxes);
  expect(before.some((part) => part.part === "button-content")).toBe(true);
  await button.evaluate((node) => {
    const title = document.querySelector("#divider-center > [data-antgo-semantic-part=content]");
    if (!title) throw Error("missing Divider title");
    title.append(node);
  });
  expect(await button.evaluate(boxes)).toEqual(before);
  expect(errors).toEqual([]);
});

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/divider?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
test("Divider SSR renders its own docs, title rails and empty root before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/divider?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Divider 分割线", exact: true })).toHaveCount(1);
  await expect(page.locator("pre code")).toContainText("divider.New");
  await expect(page.locator("#divider-empty")).toHaveClass(/ant-divider-rail/);
  await expect(page.locator("#divider-empty > *")).toHaveCount(0);
  await expect(page.locator("#divider-center > [data-antgo-divider-rail]")).toHaveCount(2);
  await expect(page.locator("#divider-center > [data-antgo-semantic-part=content]")).toHaveText(
    "居中标题",
  );
  await expect(page.locator("#divider-empty")).toHaveCSS("border-top-width", "1px");
  await context.close();
});
test("horizontal sizes and plain titles use the pinned margin and typography", async ({ page }) => {
  const errors = await open(page);
  for (const [id, margin] of [
    ["small", "8px"],
    ["medium", "16px"],
    ["large", "16px"],
  ]) {
    await expect(page.locator(`#divider-${id}`)).toHaveCSS("margin-top", margin as string);
    await expect(page.locator(`#divider-${id}`)).toHaveCSS("margin-bottom", margin as string);
  }
  await expect(page.locator("#divider-center")).toHaveCSS("font-size", "16px");
  await expect(page.locator("#divider-center")).toHaveCSS("font-weight", "500");
  await expect(page.locator("#divider-plain")).toHaveCSS("font-size", "14px");
  await expect(page.locator("#divider-plain")).toHaveCSS("font-weight", "400");
  expect(errors).toEqual([]);
});
test("rail variants and vertical borders have no unwanted horizontal line", async ({ page }) => {
  const errors = await open(page);
  for (const variant of ["dashed", "dotted"]) {
    await expect(page.locator(`#divider-${variant}`)).toHaveCSS("border-top-width", "0px");
    await expect(page.locator(`#divider-${variant} > [data-antgo-divider-rail]`).first()).toHaveCSS(
      "border-top-style",
      variant,
    );
    await expect(page.locator(`#divider-v-${variant}`)).toHaveCSS("border-left-style", variant);
    await expect(page.locator(`#divider-v-${variant}`)).toHaveCSS("border-left-width", "1px");
    await expect(page.locator(`#divider-v-${variant}`)).toHaveCSS("border-top-width", "0px");
  }
  await expect(page.locator("#divider-v")).toHaveCSS("display", "inline-block");
  await expect(page.locator("#divider-v")).toHaveCSS("margin-left", "8px");
  expect(errors).toEqual([]);
});
test("logical start and physical left place the title correctly in RTL", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#divider-rtl-start")).toHaveAttribute(
    "data-antgo-divider-placement",
    "start",
  );
  await expect(page.locator("#divider-rtl-left")).toHaveAttribute(
    "data-antgo-divider-placement",
    "end",
  );
  for (const [id, nearRight] of [
    ["divider-start", false],
    ["divider-end", true],
    ["divider-rtl-start", true],
    ["divider-rtl-left", false],
  ] as const) {
    const root = await page.locator(`#${id}`).boundingBox();
    const title = await page.locator(`#${id} [data-antgo-semantic-part=content]`).boundingBox();
    if (!root || !title) throw Error("missing divider geometry");
    expect(title.x + title.width / 2 > root.x + root.width / 2).toBe(nearRight);
  }
  expect(errors).toEqual([]);
});
test("semantic provider, function and final ordinary style are consumed under strict CSP", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#divider-semantic-target")).toHaveClass(/divider-provider/);
  const content = page.locator("#divider-semantic-target [data-antgo-semantic-part=content]");
  await expect(content).toHaveClass(/resolved-start/);
  await expect(content).toHaveCSS("padding-left", "20px");
  await expect(content).toHaveCSS("color", "rgb(114, 46, 209)");
  await expect(page.locator("#divider-semantic-empty")).toHaveClass(/root-is-rail/);
  await expect(page.locator("#divider-semantic-empty")).toHaveCSS(
    "border-top-color",
    "rgb(0, 128, 0)",
  );
  await expect(page.locator("[data-antgo-component=divider][style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("ordinary root style and rail semantic style override structural state specificity", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#divider-style-priority");
  await expect(root).toHaveCSS("font-size", "30px");
  await expect(root).toHaveCSS("font-weight", "300");
  await expect(root).toHaveCSS("margin-top", "3px");
  await expect(root.locator("[data-antgo-divider-rail]").first()).toHaveCSS(
    "border-top-style",
    "double",
  );
  await expect(root.locator("[data-antgo-divider-rail]").first()).toHaveCSS(
    "border-top-width",
    "3px",
  );
  expect(errors).toEqual([]);
});
type ThemeMode = "default" | "dark" | "compact" | "dark-compact";

async function mountThemeOracle(page: Page) {
  const result = await build({
    stdin: {
      contents: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { flushSync } from "react-dom";
        import { ConfigProvider, Divider, theme } from "antd";
        const root = createRoot(document.getElementById("oracle"));
        const modes = {
          default: [theme.defaultAlgorithm],
          dark: [theme.darkAlgorithm],
          compact: [theme.compactAlgorithm],
          "dark-compact": [theme.darkAlgorithm, theme.compactAlgorithm],
        };
        window.renderDividerTheme = (mode) => flushSync(() => root.render(
          React.createElement(ConfigProvider, { theme: {
            algorithm: modes[mode],
            cssVar: { prefix: "DividerBrand", key: "divider-theme" },
            components: { Divider: { textPaddingInline: "1.5em", orientationMargin: 0.1, verticalMarginInline: 12 } },
          } }, React.createElement(Divider, { id: "divider-themed", titlePlacement: "start" }, "主题标题")),
        ));
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const bundle = result.outputFiles[0];
  if (!bundle) throw Error("Divider theme oracle bundle is missing");
  await page.setContent('<div id="oracle"></div>');
  await page.addScriptTag({ content: bundle.text });
}

async function themeAppearance(page: Page) {
  return page.locator("#divider-themed").evaluate((root) => {
    const appearance = (node: Element | null, names: string[]) => {
      if (!node) throw Error("Divider theme part is missing");
      const css = getComputedStyle(node);
      return names.map((name) => css.getPropertyValue(name));
    };
    return {
      root: appearance(root, [
        "display",
        "color",
        "font-size",
        "font-weight",
        "line-height",
        "margin-block-start",
        "margin-block-end",
      ]),
      rail: appearance(root.querySelector(":scope > .ant-divider-rail-start"), [
        "border-block-start-color",
        "border-block-start-style",
        "border-block-start-width",
      ]),
      content: appearance(root.querySelector(":scope > .ant-divider-inner-text"), [
        "color",
        "padding-inline-start",
        "padding-inline-end",
      ]),
    };
  });
}

test("dynamic default dark and compact reuse the element and real public variables", {
  tag: "@smoke",
}, async ({ page, context }) => {
  const errors = await open(page);
  const native = await context.newPage();
  await mountThemeOracle(native);
  const compareTheme = async (mode: ThemeMode) => {
    await native.evaluate((mode) => {
      (window as unknown as { renderDividerTheme: (mode: ThemeMode) => void }).renderDividerTheme(
        mode,
      );
    }, mode);
    const expected = await themeAppearance(native);
    await expect.poll(() => themeAppearance(page), { message: mode }).toEqual(expected);
  };
  await compareTheme("default");
  await page.locator("#divider-themed").evaluate((node) => {
    (window as unknown as Record<string, unknown>).dividerOriginal = node;
  });
  const before = await page
    .locator("#divider-themed")
    .evaluate((node) => getComputedStyle(node).borderTopColor);
  await page.locator("#divider-theme-dark").click();
  await expect
    .poll(() =>
      page.locator("#divider-themed").evaluate((node) => getComputedStyle(node).borderTopColor),
    )
    .not.toBe(before);
  await compareTheme("dark");
  const darkText = await page
    .locator("#divider-theme-panel")
    .evaluate((node) => getComputedStyle(node).color);
  await expect(page.locator("#divider-region-target [data-antgo-semantic-part=content]")).toHaveCSS(
    "color",
    darkText,
  );
  await page.locator("#divider-theme-compact").click();
  await expect(page.locator("#divider-themed")).toHaveCSS("font-size", "14px");
  await compareTheme("compact");
  await page.locator("#divider-theme-dark-compact").click();
  await compareTheme("dark-compact");
  expect(
    await page
      .locator("#divider-themed")
      .evaluate((node) => node === (window as unknown as Record<string, unknown>).dividerOriginal),
  ).toBe(true);
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = (document.getElementById("antgo-config") as HTMLScriptElement).nonce;
    style.textContent =
      '[data-antgo-component="divider"].divider-theme{--divider-brand-divider-text-padding-inline:30px}';
    document.head.append(style);
  });
  await expect(page.locator("#divider-themed [data-antgo-semantic-part=content]")).toHaveCSS(
    "padding-left",
    "30px",
  );
  expect(errors).toEqual([]);
  await native.close();
});
test("Region replaces Divider styles without leaks and preserves input focus", async ({ page }) => {
  const errors = await open(page);
  const input = page.locator("#divider-editor");
  for (const title of ["区域新标题", "第二次更新", ""]) {
    await input.fill(title);
    await expect(page.locator("#divider-region-target")).toHaveAttribute(
      "data-antgo-divider-title",
      String(Boolean(title)),
    );
    if (title)
      await expect(
        page.locator("#divider-region-target [data-antgo-semantic-part=content]"),
      ).toHaveText(title);
    await expect(input).toBeFocused();
    await expect(
      page.locator('style[data-antgo-component-style="divider-region-target"]'),
    ).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});
test("touch layout keeps rails inside the viewport and labels readable", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: browser.browserType().name() === "chromium",
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const line = await page.locator("#divider-center").boundingBox();
  if (!line) throw Error("missing line");
  expect(line.width).toBeGreaterThan(150);
  expect(line.x).toBeGreaterThanOrEqual(0);
  expect(line.x + line.width).toBeLessThanOrEqual(390);
  const control = page.locator("#divider-theme-dark");
  const themed = page.locator("#divider-themed");
  const initial = await themed.evaluate((node) => getComputedStyle(node).borderTopColor);
  await control.evaluate((node) => {
    node.addEventListener("touchstart", () => node.setAttribute("data-test-tapped", "true"), {
      once: true,
    });
  });
  await control.tap();
  await expect(control).toHaveAttribute("data-test-tapped", "true");
  await expect
    .poll(() => themed.evaluate((node) => getComputedStyle(node).borderTopColor))
    .not.toBe(initial);
  expect(errors).toEqual([]);
  await context.close();
});

test("orientation priority, legacy margins, templ children and native Ref use one DOM contract", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#divider-priority")).toHaveAttribute(
    "data-antgo-divider-orientation",
    "horizontal",
  );
  await expect(page.locator("#divider-vertical-title")).toHaveText("");
  await expect(page.locator("#divider-margin [data-antgo-semantic-part=content]")).toHaveCSS(
    "margin-left",
    "12px",
  );
  await expect(
    page.locator("#divider-margin-override [data-antgo-semantic-part=content]"),
  ).toHaveCSS("margin-right", "24px");
  await expect(page.locator("#divider-margin [data-antgo-divider-rail=start]")).toHaveCSS(
    "width",
    "0px",
  );
  await expect(page.locator("#divider-both [data-antgo-divider-rail]").first()).toHaveCSS(
    "border-top-style",
    "dashed",
  );
  await expect(page.locator("#divider-native")).toHaveClass(/paper-horizontal/);
  await expect(page.locator("#divider-native")).toHaveClass(/root-caller/);
  await expect(page.locator("#divider-native")).toHaveAttribute("title", "Native Divider");
  await page.locator("#divider-native").focus();
  await expect(page.locator("#divider-native")).toBeFocused();
  await expect(page.locator("#divider-zero [data-antgo-semantic-part=content]")).toHaveText("0");
  await expect(page.locator("#divider-templ strong")).toHaveCount(1);
  await expect(page.locator("#divider-templ strong")).toHaveText("templ 标题");
  expect(errors).toEqual([]);
});

for (const fault of ["state", "style", "ownership"] as const)
  test(`failed Divider Region ${fault} validation retains the old tree and styles`, async ({
    page,
  }) => {
    const errors = await open(page);
    await page.locator("#divider-region-target").evaluate((node) => {
      (window as unknown as Record<string, unknown>).dividerOld = node;
    });
    const before = await page
      .locator('style[data-antgo-component-style="divider-region-target"]')
      .textContent();
    await page.route("**/actions/divider-region", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      const html = data.fragments[0].html as string;
      const template = await page.evaluate(
        ({ html, fault }) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          const root = template.content.querySelector<HTMLElement>("#divider-region-target");
          if (!root) throw Error("missing Divider in fragment");
          const descriptor = JSON.parse(root.dataset.antgoProps ?? "");
          if (fault === "state") descriptor.semantics[0].key = "invalid";
          else if (fault === "style")
            descriptor.semantics[0].styles[0].properties.color = "red;display:none";
          else root.dataset.antgoSemanticOwner = "foreign";
          root.dataset.antgoProps = JSON.stringify(descriptor);
          return template.innerHTML;
        },
        { html, fault },
      );
      data.fragments[0].html = template;
      await route.fulfill({ response, json: data });
    });
    await page.locator("#divider-editor").fill(`failure-${fault}`);
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(
      await page
        .locator("#divider-region-target")
        .evaluate((node) => node === (window as unknown as Record<string, unknown>).dividerOld),
    ).toBe(true);
    await expect(
      page.locator("#divider-region-target [data-antgo-semantic-part=content]"),
    ).toHaveText("可更新标题");
    expect(
      await page.locator('style[data-antgo-component-style="divider-region-target"]').textContent(),
    ).toBe(before);
    await expect(page.locator("#divider-editor")).toBeFocused();
  });
