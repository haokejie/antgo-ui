import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("AutoComplete legacy dataSource keeps display text separate from its committed value", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  await page.goto("/components/autocomplete?audit=autocomplete&profile=legacy&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const field = page.locator("#ac-legacy");
  await field.click();
  const items = page.locator(".ant-select-item-option:visible");
  await expect(items).toHaveText(["plain", "Alpha label", "Beta label"]);
  await expect(items.nth(2)).toHaveClass(/ant-select-item-option-disabled/);
  await items.nth(1).click();
  await expect(field).toHaveValue("alpha");
  await expect(items).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("AutoComplete forwards keyboard selection and focus through a custom input layout", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.goto("/components/autocomplete?audit=autocomplete&profile=legacy&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const field = page.locator("#ac-custom-layout #ac-custom-field");
  await expect(field).toHaveAttribute("role", "combobox");
  await field.pressSequentially("pr");
  await expect(field).toHaveValue("pr");
  await expect(page.locator(".ant-select-item-option:visible")).toHaveText("Project");
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(field).toHaveValue("project");
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-expanded", "false");
  expect(errors).toEqual([]);
});
