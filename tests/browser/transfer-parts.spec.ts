import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("Transfer standalone sections share selected keys, operations and search without extra columns", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  await page.goto("/components/transfer?audit=transfer&profile=parts&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const left = page.locator("#tf-standalone-source");
  const right = page.locator("#tf-standalone-target");
  for (const section of [left, right]) {
    await expect(section.locator("[data-antgo-transfer-section]")).toHaveCount(1);
    await expect(section.locator("[data-antgo-transfer-action]")).toHaveCount(0);
  }
  const rows = (side: typeof left) => side.locator("[data-antgo-transfer-item]");
  await expect(rows(left)).toHaveText(["Alpha", "Gamma"]);
  await expect(rows(right)).toHaveText(["Beta"]);
  await rows(left).first().click();
  await page.locator("#tf-standalone-controls-action-right").click();
  await expect(rows(right)).toHaveText(["Alpha", "Beta"]);
  await expect(rows(left)).toHaveText(["Gamma"]);
  const filter = right.locator("input[type=text]");
  await filter.fill("Alpha");
  await expect(rows(right)).toHaveText(["Alpha"]);
  await rows(right).first().click();
  await page.locator("#tf-standalone-controls-action-left").click();
  await expect(rows(left)).toHaveText(["Alpha", "Gamma"]);
  await filter.fill("");
  await expect(rows(right)).toHaveText(["Beta"]);
  const input = page.locator("#tf-standalone-search");
  await input.fill("query");
  await page.locator("#tf-standalone-search-root .ant-input-clear-icon").click();
  await expect(input).toHaveValue("");
  expect(errors).toEqual([]);
});
