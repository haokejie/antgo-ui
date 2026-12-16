import { readComputed } from "../../internal/browser/shared/computed";
import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("TreeSelect supplies only the collapsed selection to the Go max tag placeholder", async ({
  page,
}) => {
  const errors: string[] = [],
    queries: string[][] = [],
    responses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  page.on("request", (r) => {
    if (!r.url().endsWith("/queries/treeselect/collapsed/render")) return;
    const data = readComputed(r.postDataJSON().data.renderContext.object.fields.omitted);
    if (!Array.isArray(data)) throw Error("missing collapsed tags");
    queries.push(data);
  });
  page.on("response", (r) => {
    if (r.url().endsWith("/queries/treeselect/collapsed/render")) responses.push(r.status());
  });
  await page.goto("/components/tree-select?audit=treeselect&profile=collapsed&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const root = page.locator("#ts-collapsed-root");
  const rest = root.locator('[data-antgo-part="select-rest"]');
  await expect(rest).toHaveText("Hidden [b c]");
  await page.locator("#ts-collapsed-two").click();
  await expect(rest).toHaveText("Hidden [c]");
  await page.locator("#ts-collapsed-one").click();
  await expect(rest).toHaveCount(0);
  await expect(root.locator(".ant-select-selection-item-content")).toHaveText("Alpha");
  await expect.poll(() => responses).toEqual([200, 200]);
  expect(queries).toEqual([["c"], []]);
  expect(errors).toEqual([]);
});
