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
  expect(html).toContain("原生的 Go 体验。");
  const configText = /<script\b[^>]*\bid="antgo-config"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!configText) throw Error("missing SSR PageConfig");
  const config = parsePageConfig(JSON.parse(configText));
  expect(config.resources).toEqual(["base", "message"]);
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
  expect(libraryStylesheets.map((pathname) => pathname.slice(assetRoot.length))).toEqual([
    expect.stringMatching(/^base-[a-f0-9]{12}\.css$/),
  ]);
  await page.getByRole("link", { name: "查看组件" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Button 按钮");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(errors).toEqual([]);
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
