import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

test("Table custom sort icon follows mouse and keyboard changes with a working tooltip", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/table?fixtures=1&example=table-sort-icon");
  const root = page.locator("#table-normal-sort-icon"),
    header = root.locator('th[data-antgo-table-header="age"]'),
    icon = header.locator(".age-direction"),
    first = root.locator(".ant-table-tbody > tr[data-row-key]").first();
  await expect(icon.locator('svg[data-icon="column-height"]')).toHaveCount(1);
  await expect(first).toHaveAttribute("data-row-key", "a");
  await expect(header).toHaveAttribute("aria-description", "可排序");
  await expect(header.locator(".ant-table-column-sorter-up")).toHaveCount(0);
  await icon.hover();
  await expect(page.locator(".ant-tooltip:visible")).toHaveCount(1);
  await icon.click();
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await expect(first).toHaveAttribute("data-row-key", "e");
  await expect(icon.locator('svg[data-icon="arrow-up"]')).toHaveCount(1);
  await expect(icon).toHaveCSS("color", "rgb(21, 88, 165)");
  await header.press("Enter");
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await expect(first).toHaveAttribute("data-row-key", "f");
  await expect(icon.locator('svg[data-icon="arrow-down"]')).toHaveCount(1);
  await header.click();
  await expect(icon.locator('svg[data-icon="column-height"]')).toHaveCount(1);
  await expect(header).not.toHaveAttribute("aria-sort", /.+/);
  await expect(first).toHaveAttribute("data-row-key", "a");
  await health();
});

test("Table root sortDirections reaches nested columns and cycles back to source order", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/table?fixtures=1&example=table-basic");
  const table = page.locator("#table-normal-basic");
  const age = table.locator('th[data-antgo-table-header="age"]');
  const keys = () =>
    table
      .locator(".ant-table-tbody > tr[data-row-key]")
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-row-key")));
  await expect(table.locator(".ant-table-thead > tr")).toHaveCount(2);
  await age.click();
  await expect(age).toHaveAttribute("aria-sort", "descending");
  expect(await keys()).toEqual(["c", "a", "b"]);
  await age.press("Enter");
  await expect(age).toHaveAttribute("aria-sort", "ascending");
  expect(await keys()).toEqual(["b", "a", "c"]);
  await age.press("Enter");
  await expect(age).not.toHaveAttribute("aria-sort", /.+/);
  expect(await keys()).toEqual(["a", "b", "c"]);
  await health();
});
