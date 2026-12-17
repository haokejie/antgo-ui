import { parsePageConfig } from "../../internal/browser/generated/protocol";
import { expect, test } from "../../tools/web/testing";

test("docs render meaningful SSR HTML and only their required resources", {
  tag: "@smoke",
}, async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain("用 Go 构建 Ant Design 界面");
  expect(html).toContain("go get github.com/haokejie/antgo-ui@latest");
  const configText = /<script\b[^>]*\bid="antgo-config"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!configText) throw Error("missing SSR PageConfig");
  const config = parsePageConfig(JSON.parse(configText));
  const styles = ["base", "button", "slider", "tooltip", "switcher", "progress"];
  expect(config.resources).toEqual([...styles, "message"]);
  await page.goto("/");
  await expect(page).toHaveTitle("概览 · AntGo UI");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const stylesheets = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => new URL((link as HTMLLinkElement).href).pathname));
  const assetRoot = `${config.assetPrefix}${config.build}/`;
  const libraryStylesheets = stylesheets.filter((pathname) =>
    pathname.startsWith(config.assetPrefix),
  );
  expect(libraryStylesheets.every((pathname) => pathname.startsWith(assetRoot))).toBe(true);
  expect(libraryStylesheets.map((pathname) => pathname.slice(assetRoot.length))).toEqual(
    styles.map((id) => expect.stringMatching(new RegExp(`^${id}-[a-f0-9]{12}\\.css$`))),
  );
  await page.getByRole("link", { name: "Button 按钮" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Button 按钮");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(errors).toEqual([]);
});

test("homepage samples use the default component sizes and reset together under CSP", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/?csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const confirm = page.getByRole("button", { name: "确定", exact: true });
  const slider = page.getByRole("slider", { name: "滑动输入条示例" });
  const first = page.getByRole("switch", { name: "第一个开关" });
  const second = page.getByRole("switch", { name: "第二个开关" });
  const progress = page.getByRole("progressbar", { name: "示例进度" });
  await expect(confirm).toHaveCSS("height", "32px");
  await expect(first).toHaveCSS("height", "22px");
  await expect(progress).toHaveAttribute("aria-valuenow", "75");
  await slider.press("ArrowRight");
  await expect(page.getByRole("tooltip")).toHaveText("61");
  await first.click();
  await second.click();
  await expect(first).not.toBeChecked();
  await expect(second).toBeChecked();
  await confirm.click();
  await expect(progress).toHaveAttribute("aria-valuenow", "100");
  await expect(page.getByText("已确认，进度已完成")).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(progress).toHaveAttribute("aria-valuenow", "75");
  await expect(slider).toHaveAttribute("aria-valuenow", "60");
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("homepage directory filters components, searches guides and supports narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "浏览组件" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "快速开始" })).toHaveCount(0);
  const input = dialog.getByRole("searchbox");
  await input.fill("sWiTcH");
  await expect(dialog.getByRole("link")).toHaveText("Switch 开关");
  await input.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page.keyboard.press("Control+k");
  await input.fill("快速");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/getting-started$/);
});

test("button sizes, default color, disabled links and loading prevent activation", {
  tag: "@smoke",
}, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/components/button");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const sizes = page.locator("#button-sizes button");
  expect(await sizes.nth(0).evaluate((node) => node.getBoundingClientRect().height)).toBe(40);
  expect(await sizes.nth(1).evaluate((node) => node.getBoundingClientRect().height)).toBe(32);
  expect(await sizes.nth(2).evaluate((node) => node.getBoundingClientRect().height)).toBe(24);
  await expect(page.getByRole("button", { name: "Primary Button", exact: true })).toHaveCSS(
    "background-color",
    "rgb(22, 119, 255)",
  );
  await expect(page.getByRole("button", { name: "Primary disabled" })).toBeDisabled();
  const disabledLink = page.locator("#button-disabled a").filter({ hasText: "Disabled link" });
  await expect(disabledLink).toHaveAttribute("aria-disabled", "true");
  await expect(disabledLink).not.toHaveAttribute("href");
  await expect(disabledLink).toHaveAttribute("tabindex", "-1");
  // dispatchEvent deliberately exercises the library guard on an aria-disabled anchor.
  await disabledLink.dispatchEvent("click");
  await expect(page).toHaveURL(/\/components\/button$/);
  const delayed = page.locator("#delayed-button");
  await expect(delayed).toHaveAttribute("aria-busy", "true");
  await delayed.click();
  await expect(page).toHaveURL(/\/components\/button$/);
  await page.getByRole("link", { name: "Link Button", exact: true }).click();
  await expect(page).toHaveURL(/\/getting-started$/);
  expect(errors).toEqual([]);
});

test("all baseline exports are visible and responsive docs do not overflow", {
  tag: "@smoke",
}, async ({ page }) => {
  await page.goto("/conformance");
  await expect(page.locator("tbody tr")).toHaveCount(75);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/components/button");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole("link", { name: "开发文档", exact: true }).click();
  await expect(page).toHaveURL(/\/getting-started$/);
});

test("documentation renders a live first example and copies its Go source", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copied = text;
        },
      },
    });
  });
  await page.goto("/getting-started?csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.getByRole("button", { name: "点击体验" }).click();
  await expect(page.getByText("你好，AntGo UI！", { exact: true })).toBeVisible();
  const example = page.locator(".first-button");
  await example.getByRole("button", { name: "复制代码" }).click();
  const source = await example.locator("pre code").textContent();
  if (!source) throw Error("missing first example");
  expect(source).toContain("func main()");
  await expect(page.locator("html")).toHaveAttribute("data-copied", source);
  await page.locator("#docs-outline").getByRole("link", { name: "运行页面" }).click();
  await expect(page).toHaveURL(/#run$/);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog").getByRole("searchbox");
  await search.fill("局部主题");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/themes\/region$/);
  await expect(page.locator(".sidebar .active")).toHaveText("局部主题更新");
  expect(errors).toEqual([]);
});

test("component catalog links, local filtering and dark mode preserve the selected example", async ({
  page,
}) => {
  await page.goto("/components/overview");
  const main = page.getByRole("main");
  const query = main.getByRole("searchbox");
  await expect(main.locator(".catalog-grid a")).toHaveCount(71);
  await query.fill("不存在的组件");
  await expect(main.locator(".no-results")).toBeVisible();
  await query.fill("滑动输入条");
  await expect(main.locator(".catalog-grid a:visible")).toHaveCount(1);
  await main.getByRole("link", { name: "Slider 滑动输入条" }).click();
  const demo = page.locator("#slider-basic");
  await expect(demo.getByRole("slider")).toHaveAttribute("aria-valuenow", "30");
  const href = await demo.getByRole("link", { name: /单独查看/ }).getAttribute("href");
  expect(href).toBe("/components/slider?example=slider-basic");
  if (!href) throw Error("missing preview URL");
  await page.goto(href);
  await page.getByRole("button", { name: "切换到深色模式" }).click();
  await expect(page).toHaveURL(href);
  await expect(page.locator(".docsite")).toHaveClass(/dark/);
  await expect(page.locator(".demo-stage")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(240, 245, 255)");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await demo.getByRole("slider").press("ArrowRight");
  await expect(demo.getByRole("slider")).toHaveAttribute("aria-valuenow", "35");
});

test("mobile navigation and conformance filters use the same coverage catalog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/components/button");
  await page.getByRole("button", { name: "目录", exact: true }).click();
  await page
    .locator(".sidebar")
    .getByRole("link", { name: /组件总览/ })
    .click();
  await expect(page).toHaveURL(/\/components\/overview$/);
  await page.getByRole("button", { name: "本页", exact: true }).click();
  await page.locator("#docs-outline").getByRole("link", { name: "数据录入" }).click();
  await expect(page.locator("#docs-outline")).toBeHidden();
  await page.getByRole("button", { name: "导航菜单" }).click();
  await page.locator("#home-nav").getByRole("link", { name: "兼容性" }).click();
  const rows = page.locator(".coverage-table tbody tr:visible");
  await expect(rows).toHaveCount(75);
  await page.getByRole("searchbox", { name: "筛选兼容性清单" }).fill("selectbox");
  await expect(rows).toHaveCount(1);
  await expect(rows.locator("td").first()).toHaveText("Select");
  const status = await rows.getAttribute("data-status");
  await page
    .getByRole("combobox", { name: "覆盖状态" })
    .selectOption(status === "partial" ? "verified" : "partial");
  await expect(rows).toHaveCount(0);
  await expect(page.locator(".no-results")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("site theme follows the system until a manual choice, including on new pages", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?csp=strict");
  await expect(page.locator(".home")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("body")).toHaveCSS("--ant-color-bg-container", "#141414");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator(".home")).toHaveClass("home");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect((await context.cookies()).find((cookie) => cookie.name === "antgo_theme")).toBeUndefined();

  await page.getByRole("button", { name: "切换到深色模式" }).click();
  await expect(page.locator(".home")).toHaveClass(/dark/);
  await expect(page).toHaveURL("/?csp=strict");
  const saved = (await context.cookies()).find((cookie) => cookie.name === "antgo_theme");
  expect(saved).toMatchObject({ value: "dark", path: "/", sameSite: "Lax" });
  expect(saved?.expires).toBeGreaterThan(Date.now() / 1000);
  await expect(page.locator('a[href*="theme="]')).toHaveCount(0);

  const tab = await context.newPage();
  await tab.emulateMedia({ colorScheme: "light" });
  await tab.goto("/themes/css-vars?theme=light&csp=strict#examples");
  await expect(tab).toHaveURL("/themes/css-vars?csp=strict#examples");
  await expect(tab.locator(".docsite")).toHaveClass(/dark/);
  await expect(tab.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(tab.locator('a[href*="theme="]')).toHaveCount(0);
  await tab.getByRole("button", { name: "切换到浅色模式" }).click();
  await expect(tab.locator(".docsite")).toHaveClass("docsite");
  await expect(tab).toHaveURL("/themes/css-vars?csp=strict#examples");
  await tab.emulateMedia({ colorScheme: "dark" });
  await tab.reload();
  await expect(tab.locator(".docsite")).toHaveClass("docsite");
  await expect(tab.locator("body")).toHaveCSS("--ant-color-bg-container", "#ffffff");
  await tab.close();
});
