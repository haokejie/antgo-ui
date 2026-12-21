import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

test("Pagination custom size changer updates the model, clamps page and forwards both callbacks", async ({
  page,
}) => {
  const changes: { path: string; value: { current: number; pageSize: number } }[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/events/pagination/custom/"))
      changes.push({
        path: new URL(r.url()).pathname.split("/").pop() ?? "",
        value: r.postDataJSON().data,
      });
  });
  const health = await openComponent(
    page,
    "/components/pagination?fixtures=1&example=pagination-size",
  );
  const root = page.locator("#pages-custom-root"),
    native = root.locator("select"),
    active = root.locator(".ant-pagination-item-active"),
    value = root.locator("[data-antgo-pagination-size-value]");
  await expect(native).toHaveValue("10");
  await expect(active).toHaveText("8");
  await expect(root.locator("[data-antgo-component=selectbox]")).toHaveCount(0);
  await native.selectOption("25");
  await expect(active).toHaveText("4");
  await expect(value).toHaveText("25");
  await expect.poll(() => changes.length).toBe(2);
  expect(changes).toEqual([
    { path: "size", value: { current: 8, pageSize: 25 } },
    { path: "page", value: { current: 4, pageSize: 25, recommendPage: 3 } },
  ]);
  await page.locator("#pages-quick-size").click();
  await expect(native).toHaveValue("50");
  await expect(value).toHaveText("50");
  await expect(active).toHaveText("2");
  await expect.poll(() => changes.length).toBe(4);
  await expect(page.locator("#pages-locked-root select")).toBeDisabled();
  await page.locator("#pages-reset-size").click();
  await expect(native).toHaveValue("10");
  await expect(value).toHaveText("10");
  expect(changes.length).toBe(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await root.scrollIntoViewIfNeeded();
  await expect(native).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#pages-quick-size")).toBeInViewport({ ratio: 1 });
  expect(await root.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await native.selectOption("25");
  await expect(value).toHaveText("25");
  await expect.poll(() => changes.length).toBe(6);
  await health();
});

test("Table and its replacement page size control use the same row count", async ({ page }) => {
  const health = await openComponent(page, "/components/table?fixtures=1&example=table-page-size");
  const root = page.locator("#table-normal-page-size"),
    selector = root.locator("select"),
    rows = root.locator(".ant-table-tbody > tr[data-row-key]");
  await expect(rows).toHaveCount(2);
  await selector.selectOption("3");
  await expect(rows).toHaveCount(3);
  await expect(selector).toHaveValue("3");
  await selector.selectOption("6");
  await expect(rows).toHaveCount(6);
  await expect(selector).toHaveValue("6");
  await health();
});
