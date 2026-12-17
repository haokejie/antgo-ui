import { expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/flex?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
test("Flex SSR owns its documentation and native direct-child layout before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/flex?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Flex 弹性布局", exact: true })).toHaveCount(1);
  await expect(page.locator("pre code")).toContainText("flex.New");
  await expect(page.locator("#flex-horizontal")).toHaveCSS("display", "flex");
  await expect(page.locator("#flex-horizontal > [data-flex-item]")).toHaveCount(3);
  await expect(page.locator("#flex-horizontal > *")).toHaveCount(3);
  await expect(page.locator("#flex-horizontal")).toHaveCSS("gap", "8px");
  expect(await page.locator("#flex-custom-root").evaluate((n) => n.tagName)).toBe("ARTICLE");
  await context.close();
});
test("native orientation priority and whole Provider replacement preserve false and theme independence @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["flex-vertical", "flex-inherited", "flex-provider-inherit-false"]) {
    await expect(page.locator(`#${id}`)).toHaveCSS("flex-direction", "column");
    await expect(page.locator(`#${id}`)).toHaveCSS("align-items", "stretch");
  }
  for (const id of [
    "flex-horizontal",
    "flex-local-false",
    "flex-orientation",
    "flex-provider-reset",
  ]) {
    await expect(page.locator(`#${id}`)).toHaveCSS("flex-direction", "row");
  }
  await expect(page.locator("#flex-provider-reset")).not.toHaveClass(/flex-parent-class/);
  await expect(page.locator("#flex-provider-reset")).toHaveCSS("gap", "normal");
  await expect(page.locator("#flex-inherited")).toHaveCSS("gap", "6px");
  await expect(page.locator("#flex-align-explicit")).toHaveCSS("align-items", "normal");
  await expect(page.locator("#flex-align-explicit")).not.toHaveClass(/align-stretch/);
  expect(errors).toEqual([]);
});
test("all twelve justify values render in LTR and RTL, including physical left and right", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#flex-align-audit summary").click();
  const values = [
    "flex-start",
    "flex-end",
    "start",
    "end",
    "center",
    "space-between",
    "space-around",
    "space-evenly",
    "stretch",
    "normal",
    "left",
    "right",
  ];
  for (const dir of ["ltr", "rtl"])
    for (const value of values) {
      const root = page.locator(`#flex-justify-${dir}-${value}`);
      await expect(root).toHaveCSS("justify-content", value);
      await expect(root).toHaveCSS("direction", dir);
    }
  for (const [value, expected] of [
    ["flex-start", [0, 40, 80]],
    ["flex-end", [280, 320, 360]],
    ["center", [140, 180, 220]],
    ["space-between", [0, 180, 360]],
    ["space-evenly", [70, 180, 290]],
  ] as const) {
    const root = page.locator(`#flex-justify-ltr-${value}`);
    const box = await root.boundingBox();
    if (!box) throw Error("missing box");
    const xs = await root
      .locator(":scope > [data-flex-item]")
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().x));
    xs.forEach((x, i) => {
      expect(x - box.x).toBeCloseTo(expected[i] as number, 1);
    });
  }
  for (const axis of ["horizontal", "vertical"])
    for (const value of [
      "center",
      "start",
      "end",
      "flex-start",
      "flex-end",
      "self-start",
      "self-end",
      "baseline",
      "normal",
      "stretch",
    ]) {
      await expect(page.locator(`#flex-align-${axis}-${value}`)).toHaveCSS(
        "align-items",
        value === "stretch" ? "normal" : value,
      );
    }
  const rtl = page.locator("#flex-rtl");
  const children = await rtl
    .locator(":scope > *")
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().x));
  expect(children[0]).toBeGreaterThan(children[2] as number);
  expect(errors).toEqual([]);
});
test("wrap true, false and reverse use actual native layout while Style overrides class rules", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["flex-wrap", "flex-nowrap"]) {
    await expect(page.locator(`#${id}`)).toHaveCSS("flex-wrap", "wrap");
    const ys = await page
      .locator(`#${id} > *`)
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().y));
    expect(ys[2]).toBeGreaterThan(ys[0] as number);
  }
  await expect(page.locator("#flex-nowrap")).not.toHaveClass(/wrap-nowrap/);
  await expect(page.locator("#flex-nowrap-explicit")).toHaveCSS("flex-wrap", "nowrap");
  const nowrapYs = await page
    .locator("#flex-nowrap-explicit > *")
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().y));
  expect(new Set(nowrapYs).size).toBe(1);
  await expect(page.locator("#flex-wrap-reverse")).toHaveCSS("flex-wrap", "wrap-reverse");
  const ys = await page
    .locator("#flex-wrap-reverse > *")
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().y));
  expect(ys[0]).toBeGreaterThan(ys[2] as number);
  expect(errors).toEqual([]);
});
test("preset gap, numeric gap and flex follow native property precedence", async ({ page }) => {
  const errors = await open(page);
  for (const [id, value] of [
    ["small", "8px"],
    ["middle", "16px"],
    ["large", "24px"],
    ["style", "20px"],
    ["number", "12px"],
    ["css", "21px"],
  ])
    await expect(page.locator(`#flex-gap-${id}`)).toHaveCSS("gap", value as string);
  await expect(page.locator("#flex-gap-number")).toHaveCSS("flex", "0 1 0%");
  await expect(page.locator("#flex-gap-numeric-string")).toHaveCSS("gap", "normal");
  await expect(page.locator("#flex-gap-empty-string")).toHaveCSS("gap", "normal");
  await expect(page.locator("[data-antgo-component=flex][style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("Flex skips shared font and box resets and preserves native root UA styling", async ({
  page,
  browserName,
}) => {
  const errors = await open(page);
  const root = page.locator("#flex-font");
  for (const [property, value] of [
    ["font-size", "27px"],
    ["line-height", "45px"],
    ["font-weight", "600"],
    ["color", "rgb(20, 40, 60)"],
    ["box-sizing", "content-box"],
  ])
    await expect(root).toHaveCSS(property as string, value as string);
  await expect(root).toHaveCSS("font-family", '"Courier New", monospace');
  const button = page.locator("#flex-font-button");
  const nativeFont =
    browserName === "chromium"
      ? { size: "13.3333px", family: "Arial" }
      : await button.evaluate((node) => {
          const reference = document.createElement("button");
          reference.type = "button";
          node.after(reference);
          try {
            const { fontSize, fontFamily } = getComputedStyle(reference);
            return { size: fontSize, family: fontFamily };
          } finally {
            reference.remove();
          }
        });
  await expect(button).toHaveCSS("font-size", nativeFont.size);
  await expect(button).toHaveCSS("font-family", nativeFont.family);
  await expect(button).toHaveCSS("box-sizing", "border-box");
  await expect(page.locator("#flex-font-heading")).toHaveCSS("font-size", "27px");
  await expect(page.locator("#flex-font-heading")).toHaveCSS("font-weight", "700");
  expect(errors).toEqual([]);
});
test("empty DOM, whitespace and zero use :empty rather than argument or trimmed-text presence", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#flex-empty")).toHaveCSS("display", "none");
  await expect(page.locator("#flex-space")).toHaveCSS("display", "flex");
  expect((await page.locator("#flex-space").boundingBox())?.height).toBe(0);
  await expect(page.locator("#flex-zero")).toHaveText("0");
  await expect(page.locator("#flex-zero")).toHaveCSS("display", "flex");
  await expect(page.locator("#flex-empty-visible")).toHaveCSS("display", "flex");
  await expect(page.locator("#flex-empty-visible")).toHaveCSS("height", "20px");
  expect(errors).toEqual([]);
});
test("custom templ root forwards ref and real DOM events without wrappers or duplicate mount listeners", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#flex-custom-root");
  expect(await root.evaluate((n) => n.tagName)).toBe("ARTICLE");
  await expect(root).toHaveAttribute("title", "Flex article");
  await page.locator("#flex-native-child").click();
  const output = page.locator("#flex-dom-result");
  await expect.poll(async () => JSON.parse((await output.inputValue()) || "{}").type).toBe("click");
  const event = JSON.parse(await output.inputValue());
  expect(event.targetID).toBe("flex-native-child");
  expect(event.currentTargetID).toBe("flex-custom-root");
  await page.locator("#flex-ref-focus").click();
  await expect(root).toBeFocused();
  await expect.poll(async () => JSON.parse((await output.inputValue()) || "{}").type).toBe("focus");
  await page.locator("#flex-ref-blur").click();
  await expect(root).not.toBeFocused();
  let requests = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/flex-dom") requests++;
  });
  await page.evaluate(async () => {
    const src = (document.querySelector('script[type="module"][src]') as HTMLScriptElement).src;
    const runtime = await import(src);
    const root = document.getElementById("flex-custom-root");
    runtime.destroy(root);
    await runtime.mount(root);
    await runtime.mount(root);
  });
  await page.locator("#flex-native-child").click();
  await expect.poll(() => requests).toBe(1);
  expect(errors).toEqual([]);
});
test("dynamic theme and component variables drive gap while keeping the same native root", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#flex-themed");
  await root.evaluate((n) => {
    (window as unknown as Record<string, unknown>).flexOriginal = n;
  });
  await expect(root).toHaveCSS("gap", "16px");
  await page.locator("#flex-theme-dark").click();
  await expect(root).toHaveCSS("gap", "16px");
  await page.locator("#flex-theme-compact").click();
  await expect(root).toHaveCSS("gap", "8px");
  await expect(page.locator("#flex-themed-large")).toHaveCSS("gap", "32px");
  await expect(page.locator("#flex-themed-isolated")).toHaveCSS("gap", "16px");
  await page.locator("#flex-theme-token").click();
  await expect(root).toHaveCSS("gap", "24px");
  expect(
    await root.evaluate((n) => n === (window as unknown as Record<string, unknown>).flexOriginal),
  ).toBe(true);
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = (document.getElementById("antgo-config") as HTMLScriptElement).nonce;
    style.textContent = "#flex-themed{--flex-brand-padding:30px}";
    document.head.append(style);
  });
  await expect(root).toHaveCSS("gap", "30px");
  await expect(page.locator("#flex-gap-middle")).toHaveCSS("gap", "16px");
  expect(errors).toEqual([]);
});
test("Region changes root element and scopes while preserving stable input and Switch state", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#flex-region-draft").fill("用户草稿");
  await page.locator("#flex-region-switch").click();
  const editor = page.locator("#flex-editor");
  for (const mode of ["column", "custom", "local", "default"]) {
    await editor.fill(mode);
    await expect(page.locator("#flex-region-target")).toContainText(mode);
    await expect(page.locator("#flex-region-draft")).toHaveValue("用户草稿");
    await expect(page.locator("#flex-region-switch")).toHaveAttribute("aria-checked", "true");
    await expect(editor).toBeFocused();
    await expect(
      page.locator('style[data-antgo-component-style="flex-region-target"]'),
    ).toHaveCount(1);
  }
  await editor.fill("custom");
  await expect
    .poll(() => page.locator("#flex-region-target").evaluate((n) => n.tagName))
    .toBe("SECTION");
  await editor.fill("empty");
  await expect(page.locator("#flex-region-target")).toHaveCSS("display", "none");
  await expect(page.locator("#flex-region-draft")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("touch layout has no overflow and supports real theme taps and Region input", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#flex-theme-dark").tap();
  await page.locator("#flex-theme-compact").tap();
  await expect(page.locator("#flex-themed")).toHaveCSS("gap", "8px");
  await page.locator("#flex-editor").fill("custom");
  await expect
    .poll(() => page.locator("#flex-region-target").evaluate((n) => n.tagName))
    .toBe("SECTION");
  expect(errors).toEqual([]);
  await context.close();
});
for (const fault of ["state", "style", "root"] as const)
  test(`invalid Flex Region ${fault} preserves old DOM, styles, draft and focus`, async ({
    page,
  }) => {
    const errors = await open(page);
    await page.locator("#flex-region-draft").fill("旧草稿");
    await page.locator("#flex-region-target").evaluate((n) => {
      (window as unknown as Record<string, unknown>).flexOld = n;
    });
    const before = await page
      .locator('style[data-antgo-component-style="flex-region-target"]')
      .textContent();
    await page.route("**/actions/flex-region", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      data.fragments[0].html = await page.evaluate(
        ({ html, fault }) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          const root = template.content.querySelector<HTMLElement>("#flex-region-target");
          if (!root) throw Error("missing root");
          const descriptor = JSON.parse(root.dataset.antgoProps ?? "");
          if (fault === "state") descriptor.semantics[0].key = "bad";
          else if (fault === "style")
            descriptor.semantics[0].styles[0].properties.gap = "red;display:none";
          else root.dataset.antgoReset = "true";
          root.dataset.antgoProps = JSON.stringify(descriptor);
          return template.innerHTML;
        },
        { html: data.fragments[0].html, fault },
      );
      await route.fulfill({ response, json: data });
    });
    await page.locator("#flex-editor").fill("custom");
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(
      await page
        .locator("#flex-region-target")
        .evaluate((n) => n === (window as unknown as Record<string, unknown>).flexOld),
    ).toBe(true);
    await expect(page.locator("#flex-region-draft")).toHaveValue("旧草稿");
    await expect(page.locator("#flex-editor")).toBeFocused();
    expect(
      await page.locator('style[data-antgo-component-style="flex-region-target"]').textContent(),
    ).toBe(before);
  });

test("Showcase Flex applies custom spacing without replacing the buttons", async ({ page }) => {
  const healthy = await openComponent(page, "/components/flex?example=flex-demo-gap");
  const sample = page.locator("#flex-demo-gap .demo-stage");
  const row = sample.locator("#flex-gap");
  const primary = row.getByRole("button", { name: "Primary" });
  const original = await primary.elementHandle();
  const slider = sample.getByRole("slider");
  await expect(slider).toBeHidden();
  await sample.getByText("customize", { exact: true }).click();
  await expect(slider).toBeVisible();
  await slider.press("ArrowRight");
  await expect(row).toHaveCSS("column-gap", "1px");
  await sample.getByText("large", { exact: true }).click();
  await expect(slider).toBeHidden();
  await expect(row).toHaveCSS("column-gap", "24px");
  expect(await primary.evaluate((node, before) => node === before, original)).toBe(true);
  await healthy();
});
