import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/empty?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
const part = (page: Page, id: string, name: string) =>
  page.locator(`#${id} > [data-antgo-semantic-part="${name}"]`);
test("Empty SSR renders both exact illustrations and actionable documentation without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/empty?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Empty 空状态", exact: true })).toHaveCount(1);
  await expect(page.locator("pre code")).toContainText("empty.New");
  await expect(part(page, "empty-default", "image")).toHaveCSS("height", "100px");
  await expect(part(page, "empty-simple", "image")).toHaveCSS("height", "40px");
  await expect(page.locator("#empty-default svg")).toHaveAttribute("viewBox", "0 0 184 152");
  await expect(page.locator("#empty-simple svg")).toHaveAttribute("viewBox", "0 0 64 41");
  await expect(page.locator("#empty-default svg path")).toHaveCount(5);
  await context.close();
});
test("image identity, explicit empty image and description presence match native renderability @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(part(page, "empty-simple-view", "image")).toHaveCSS("height", "100px");
  await expect(page.locator("#empty-simple-view")).not.toHaveClass(/ant-empty-normal/);
  await expect(part(page, "empty-image-false", "image")).toBeEmpty();
  await expect(part(page, "empty-image-zero", "image")).toHaveText("0");
  await expect(page.locator("#empty-image-empty img")).toHaveCount(1);
  await expect(page.locator("#empty-image-empty img")).not.toHaveAttribute("src");
  for (const name of ["false", "null", "empty"])
    await expect(part(page, `empty-description-${name}`, "description")).toHaveCount(0);
  for (const name of ["true", "fragment"])
    await expect(part(page, `empty-description-${name}`, "description")).toBeEmpty();
  await expect(part(page, "empty-description-zero", "description")).toHaveText("0");
  await expect(part(page, "empty-footer-fragment", "footer")).toBeEmpty();
  await expect(part(page, "empty-footer-fragment", "footer")).toHaveCSS("margin-top", "16px");
  await expect(part(page, "empty-footer-hidden", "footer")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("Provider replacement and semantic priority preserve raw local Props", async ({ page }) => {
  const errors = await open(page);
  for (const id of ["empty-inherited", "empty-config-retained"]) {
    await expect(page.locator(`#${id} [data-empty-registered]`)).toHaveCount(1);
    await expect(part(page, id, "image")).toHaveCSS("height", "52px");
  }
  await expect(part(page, "empty-local-image", "image")).toBeEmpty();
  await expect(page.locator("#empty-provider-reset")).not.toHaveClass(/empty-provider-class/);
  await expect(part(page, "empty-provider-reset", "image")).toHaveCSS("height", "100px");
  await expect(page.locator("#empty-provider-reset svg")).toHaveCount(1);
  await expect(page.locator("#empty-semantics")).toHaveClass(/raw-unset/);
  await expect(page.locator("#empty-semantics")).toHaveClass(/empty-provider-semantic/);
  await expect(page.locator("#empty-semantics")).toHaveCSS("outline-offset", "8px");
  await expect(part(page, "empty-semantics", "image")).toHaveCSS("height", "66px");
  await expect(part(page, "empty-deprecated", "image")).toHaveCSS("height", "54px");
  expect(errors).toEqual([]);
});
test("locale title, URL alt, forwarded ARIA and inherited host color have native meaning", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#empty-english svg title")).toHaveText("No data");
  await expect(part(page, "empty-english", "description")).toHaveText("Custom description");
  await expect(page.locator("#empty-url img")).toHaveAttribute("alt", "没有匹配的项目");
  await expect(page.locator("#empty-url img")).toHaveAttribute("draggable", "false");
  await expect
    .poll(() =>
      page
        .locator("#empty-url img")
        .evaluate(
          (node) =>
            (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0,
        ),
    )
    .toBe(true);
  await expect(page.locator("#empty-default")).not.toHaveAttribute("role");
  await expect(page.locator("#empty-native-root")).toHaveAttribute("role", "status");
  await expect(page.locator("#empty-rtl-target")).toHaveClass(/ant-empty-rtl/);
  await expect(page.locator("#empty-rtl-target")).toHaveCSS("direction", "rtl");
  await expect(page.locator("#empty-host-default")).toHaveCSS("color", "rgb(20, 40, 60)");
  await expect(page.locator("#empty-host-simple")).toHaveCSS("color", "rgba(0, 0, 0, 0.45)");
  await expect(page.locator("#empty-host-default")).toHaveCSS("font-size", "14px");
  expect(errors).toEqual([]);
});
test("Empty component overrides change geometry while SVG palette stays global", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(part(page, "empty-size-independent", "image")).toHaveCSS("height", "100px");
  await expect(part(page, "empty-small", "image")).toHaveCSS("height", "35px");
  await expect(page.locator("#empty-small")).toHaveCSS("margin-block-start", "8px");
  await expect(part(page, "empty-overridden", "image")).toHaveCSS("height", "160px");
  await expect(part(page, "empty-overridden", "image")).toHaveCSS("opacity", "0.25");
  const colors = async (id: string) =>
    page
      .locator(`#${id} svg [data-antgo-empty-fill]`)
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fill));
  expect(await colors("empty-overridden")).toEqual(await colors("empty-default"));
  expect(await colors("empty-default")).toEqual([
    "rgb(240, 240, 240)",
    "rgb(191, 191, 191)",
    "rgb(245, 245, 245)",
    "rgb(217, 217, 217)",
    "rgb(217, 217, 217)",
    "rgb(255, 255, 255)",
  ]);
  expect(errors).toEqual([]);
});
test("theme transactions update SVG global palette and compact dimensions under strict CSP", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#empty-theme-dark").click();
  await expect(page.locator("#empty-live-default ellipse")).toHaveCSS("fill", "rgb(48, 48, 48)");
  await expect(page.locator("#empty-live-simple ellipse")).toHaveCSS("fill", "rgb(39, 39, 39)");
  await expect(part(page, "empty-live-default", "image")).toHaveCSS("opacity", "1");
  await page.locator("#empty-theme-compact").click();
  await expect(part(page, "empty-live-default", "image")).toHaveCSS("height", "87.5px");
  await expect(part(page, "empty-live-simple", "image")).toHaveCSS("height", "35px");
  await expect(page.locator("#empty-live-simple")).toHaveCSS("margin-block-start", "32px");
  await page.locator("#empty-theme-default").click();
  await page.locator("#empty-theme-palette").click();
  await expect(
    page.locator('#empty-live-default path[data-antgo-empty-fill="detail"]').first(),
  ).toHaveCSS("fill", "rgb(193, 233, 173)");
  await expect(
    page.locator("[data-antgo-component=empty][style], [data-antgo-semantic-part][style]"),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("registered Provider content, locale, namespace and draft survive successful Region transitions", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#empty-region-draft").fill("我的草稿");
  for (const mode of ["simple", "url", "hidden", "zero", "local", "default"]) {
    await page.locator("#empty-region-editor").fill(mode);
    await expect(page.locator("#empty-editor-region")).toHaveAttribute(
      "data-antgo-revision",
      String(["simple", "url", "hidden", "zero", "local", "default"].indexOf(mode) + 2),
    );
    await expect(page.locator("#empty-region-draft")).toHaveValue("我的草稿");
    if (mode === "simple")
      await expect(part(page, "empty-region-target", "image")).toHaveCSS("height", "40px");
    if (mode === "local") {
      await expect(page.locator("#empty-region-target")).toHaveClass(/local-empty/);
      await expect(part(page, "empty-region-target", "description")).toHaveText("No data");
    }
    if (mode === "default")
      await expect(page.locator("#empty-region-target [data-empty-registered]")).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});
test("native root events keep the real current target through remount", async ({ page }) => {
  const errors = await open(page);
  await page.locator("#empty-native-root").focus();
  await expect(page.locator("#empty-dom-result")).toHaveValue(/"type":"focus"/);
  await page.locator("#empty-native-root svg").click();
  await expect(page.locator("#empty-dom-result")).toHaveValue(/"type":"click"/);
  const snapshot = JSON.parse(await page.locator("#empty-dom-result").inputValue()) as {
    currentTargetID: string;
  };
  expect(snapshot.currentTargetID).toBe("empty-native-root");
  expect(errors).toEqual([]);
});
test("portable palette matches all eight native full-alpha and CSS variable vectors", async ({
  page,
}) => {
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/graphics.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing graphics bundle");
  await page.route("**/_empty-graphics.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async () => {
    const url = "/_empty-graphics.js";
    const { emptyColors } = await import(url);
    return [
      ["rgba(100,200,50,.4)", "#102030"],
      ["rgba(100,200,50,.4)", "rgba(10,20,30,.5)"],
      ["rgba(255,0,0,.5)", "blue"],
      ["rgba(0,0,0,0)", "rgba(0,0,0,0)"],
      ["var(--foreground)", "#fff"],
      ["rgba(1,2,3,.4)", "var(--background)"],
      ["#123456", "white"],
      ["#fff", "#000"],
    ].map(
      ([fg, bg]) =>
        emptyColors({
          colorFill: fg,
          colorFillTertiary: fg,
          colorTextQuaternary: fg,
          colorFillSecondary: fg,
          colorFillQuaternary: fg,
          colorBgContainer: bg,
        }).detail,
    );
  });
  expect(actual).toEqual([
    "#326331",
    "#3d7b29b3",
    "#800080",
    "#00000000",
    "var(--foreground)",
    "rgba(1,2,3,.4)",
    "#123456",
    "#ffffff",
  ]);
});
test("invalid Empty capability and image URLs are rejected before browser scope admission", async ({
  page,
}) => {
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/shared/configuration.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing config bundle");
  await page.route("**/_empty-config.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async () => {
    const url = "/_empty-config.js";
    const { configuration } = await import(url);
    const image = (node: unknown) => ({
      empty: { semantic: { class: "", style: {}, classNames: {}, styles: [] }, image: node },
    });
    return [
      { kind: "text", text: "javascript:alert(1)" },
      { kind: "text", text: "data:image/svg+xml,<svg/>" },
      { kind: "text", text: "https://x/\n" },
      { kind: "ref", ref: { name: "go:picture@1", registry: "0".repeat(64) } },
      { kind: "bool", boolean: false, text: "wrong" },
    ].map((node) => {
      try {
        configuration(image(node));
        return "accepted";
      } catch {
        return "rejected";
      }
    });
  });
  expect(actual).toEqual(Array(5).fill("rejected"));
});

for (const fault of ["state", "style", "root"] as const)
  test(`invalid Empty Region ${fault} preserves old DOM, styles, draft and focus`, async ({
    page,
  }) => {
    const errors = await open(page);
    await page.locator("#empty-region-draft").fill("旧草稿");
    await page.locator("#empty-region-target").evaluate((n) => {
      (window as unknown as Record<string, unknown>).emptyOld = n;
    });
    const before = await page.locator("style[data-antgo-theme-style]").allTextContents();
    const componentStyles = page.locator('style[data-antgo-component-style="empty-region-target"]');
    await expect(componentStyles).toHaveCount(0);
    await page.route("**/actions/empty-region", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      data.fragments[0].html = await page.evaluate(
        ({ html, fault }) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          const root = template.content.querySelector<HTMLElement>("#empty-region-target");
          if (!root) throw Error("missing root");
          const descriptor = JSON.parse(root.dataset.antgoProps ?? "");
          if (fault === "state") descriptor.semantics[0].key = "bad";
          else if (fault === "style")
            descriptor.semantics[0].styles[0].properties.height = "red;display:none";
          else root.dataset.antgoSemanticOwner = "wrong-owner";
          root.dataset.antgoProps = JSON.stringify(descriptor);
          return template.innerHTML;
        },
        { html: data.fragments[0].html, fault },
      );
      await route.fulfill({ response, json: data });
    });
    await page.locator("#empty-region-editor").fill("simple");
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(
      await page
        .locator("#empty-region-target")
        .evaluate((n) => n === (window as unknown as Record<string, unknown>).emptyOld),
    ).toBe(true);
    await expect(page.locator("#empty-region-draft")).toHaveValue("旧草稿");
    await expect(page.locator("#empty-region-editor")).toBeFocused();
    expect(await page.locator("style[data-antgo-theme-style]").allTextContents()).toEqual(before);
    await expect(componentStyles).toHaveCount(0);
  });

test("touch Empty demos have no horizontal overflow and support theme taps", async ({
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
  await page.locator("#empty-theme-dark").tap();
  await expect(page.locator("#empty-live-default ellipse")).toHaveCSS("fill", "rgb(48, 48, 48)");
  await page.locator("#empty-theme-compact").tap();
  await expect(part(page, "empty-live-simple", "image")).toHaveCSS("height", "35px");
  expect(errors).toEqual([]);
  await context.close();
});

test("image URL admission shares the exact Go policy corpus", async ({ page }) => {
  const cases = JSON.parse(
    await readFile(
      path.resolve(__dirname, "../../internal/contents/testdata/image-urls.json"),
      "utf8",
    ),
  ) as { value: string; valid: boolean }[];
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/shared/image-url.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing image gate");
  await page.route("**/_empty-image.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async (cases) => {
    const url = "/_empty-image.js";
    const { imageURL } = await import(url);
    return cases.map((item) => {
      try {
        imageURL(item.value);
        return true;
      } catch {
        return false;
      }
    });
  }, cases);
  expect(actual).toEqual(cases.map((item) => item.valid));
});

test("nested Empty semantic parts stay isolated while native normal and small structural rules cascade", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(part(page, "empty-nested-outer", "image")).toHaveCSS("height", "30px");
  await expect(part(page, "empty-nested-inner", "image")).toHaveCSS("height", "100px");
  await expect(part(page, "empty-nested-outer", "description")).toHaveCSS("font-weight", "600");
  await expect(part(page, "empty-nested-inner", "description")).toHaveCSS("font-weight", "400");
  await expect(part(page, "empty-nested-outer", "footer")).toHaveCSS("margin-top", "28px");
  await expect(part(page, "empty-nested-inner", "footer")).toHaveCSS("margin-top", "16px");
  expect(
    await page.locator('style[data-antgo-component-style="empty-nested-outer"]').textContent(),
  ).toContain(' > [data-antgo-semantic-part="image"]');
  await expect(part(page, "empty-normal-inner", "image")).toHaveCSS("height", "40px");
  await expect(part(page, "empty-small-inner", "image")).toHaveCSS("height", "35px");
  expect(errors).toEqual([]);
});
