import { expect, test } from "../../tools/web/testing";

test("initial library stylesheet failure prevents a false ready state", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/input-*.css", (route) => route.abort("failed"));
  await page.goto("/regions");
  await expect.poll(() => errors.join(" ")).toContain("initial stylesheet failed to load");
  await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
});
