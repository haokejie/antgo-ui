import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("Cascader passes collapsed paths to MaxTagPlaceholder and renders the custom rest tag", async ({
  page,
}) => {
  const errors: string[] = [];
  const responses: number[] = [];
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (r) => errors.push(r.failure()?.errorText ?? "failed request"));
  page.on("response", (r) => {
    if (r.url().endsWith("/queries/cascader/collapsed/render")) responses.push(r.status());
  });
  await page.goto("/components/cascader?audit=cascader&profile=collapsed&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const rest = page.locator('#ca-collapsed-root [data-antgo-part="select-rest"]');
  await expect(rest.locator("[data-antgo-select-custom-tag]")).toHaveText(
    "Paths Hidden [[root b] [other c]]",
  );
  await page.locator("#ca-collapsed-two").click();
  await expect(rest).toHaveText("Paths Hidden [[other c]]");
  await page.locator("#ca-collapsed-one").click();
  await expect(rest).toHaveCount(0);
  await expect.poll(() => responses).toEqual([200, 200]);
  expect(errors).toEqual([]);
});
