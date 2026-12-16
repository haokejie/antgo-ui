import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("Table ShouldCellUpdate retains keyed cell content and compares the last rendered record", async ({
  page,
}) => {
  const calls: string[] = [],
    errors: string[] = [];
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (request.method() === "POST") calls.push(new URL(request.url()).pathname);
  });
  await page.addInitScript(() => {
    const failures: string[] = [];
    Object.assign(window, { cellUpdateErrors: failures });
    document.addEventListener("antgo:error", (e) =>
      failures.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) => failures.push(e.violatedDirective));
  });
  await page.goto("/components/table?audit=table&profile=cell-update&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const table = page.locator(".tb-cell-update-root");
  const names = table.locator('tbody [data-antgo-table-cell="name"]');
  await expect(names).toHaveText(["Alice #0", "Bob #1", "Carol #2"]);
  const alice = await names.first().elementHandle();
  if (!alice) throw Error("Missing first cell");
  await table.locator("th.ant-table-column-has-sorters").click();
  await expect(names).toHaveText(["Bob #1", "Alice #0", "Carol #2"]);
  expect(await names.nth(1).evaluate((node, old) => node === old, alice)).toBe(true);
  const first = page.locator('#tb-cell-revision [data-row-key="a"] td');
  await expect(first).toHaveText(["Alice 0 #0", "32", "Team 0"]);
  await page.locator("#tb-cell-step-1").click();
  await expect(first).toHaveText(["Alice 0 #0", "33", "Team 0"]);
  await page.locator("#tb-cell-step-2").click();
  await expect(first).toHaveText(["Alice 2 #0", "34", "Team 0"]);
  await expect(page.locator('#tb-cell-revision [data-row-key="b"] td')).toHaveText([
    "Bob #1",
    "24",
    "product",
  ]);
  expect(calls).not.toContain("/actions/table/cell-update/render");
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => Reflect.get(window, "cellUpdateErrors"))).toEqual([]);
});
