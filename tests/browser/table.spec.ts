import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, test } from "../../tools/web/testing";
import { alignAuditViewport, createComponentAudit } from "./fixtures/component-audit";
import { waitForTransitions } from "./fixtures/settled-transitions";
import { tableNativeFactory } from "./fixtures/table-native";

const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
expect(
  require(path.resolve(path.dirname(require.resolve("@rc-component/table")), "../package.json"))
    .version,
).toBe("1.12.1");
test.use({ timezoneId: "UTC" });
const { open, native, healthy, presentation, closeOracle } = createComponentAudit({
  nativeFactory: tableNativeFactory,
  query: "table",
  httpName: "table",
  artifactName: "table",
  route: "/components/table",
  host: "#table-audit-host",
  root: ".ant-table-wrapper.__ID__-root",
  roots: "#table-audit-host .ant-table-wrapper",
  popups: ".ant-dropdown,.ant-tooltip",
  auditWindow: "tableAudit",
  oracleWindow: "tableOracle",
  title: "Table",
});
const root = (side: Page, id: string) => side.locator(`.ant-table-wrapper.${id}-root`);
const rows = (side: Page, id: string) =>
  root(side, id).locator(".ant-table-tbody > tr[data-row-key]");
const row = (side: Page, id: string, key: string) =>
  root(side, id).locator(`.ant-table-tbody > tr[data-row-key="${key}"]`);
const filterPopup = (side: Page) => side.locator(".ant-table-filter-dropdown:visible");
type TableOracle = Window & {
  tableOracle: { events: { name: string; data: unknown }[]; release(action: string): void };
};
async function keysAre(page: Page, oracle: Page, id: string, expected: string[]) {
  for (const side of [page, oracle])
    await expect
      .poll(() =>
        rows(side, id).evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("data-row-key")),
        ),
      )
      .toEqual(expected);
}
async function pageTo(page: Page, oracle: Page, id: string, number: number) {
  for (const side of [page, oracle]) {
    await root(side, id).locator(`.ant-pagination-item-${number}`).click();
    await side.mouse.move(10, 10);
  }
}
async function sortAge(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    const sorter = root(side, id)
      .locator(".ant-table-thead th")
      .filter({ hasText: "Age" })
      .locator(".ant-table-column-sorters");
    // Materialize the tooltip on both pages before comparing the retained portals.
    await sorter.hover();
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(1);
    await sorter.click();
    await side.mouse.move(10, 10);
  }
}
async function filter(page: Page, oracle: Page, id: string, column: string, label: string) {
  for (const side of [page, oracle]) {
    await root(side, id)
      .locator(".ant-table-thead th")
      .filter({ hasText: column })
      .locator(".ant-table-filter-trigger")
      .click();
    await expect(filterPopup(side)).toHaveCount(1);
    await filterPopup(side).getByText(label, { exact: true }).click();
    await filterPopup(side).locator("button.ant-btn-primary").click();
    await expect(filterPopup(side)).toHaveCount(0);
    await side.mouse.move(10, 10);
  }
}
async function fullTail(page: Page, oracle: Page, id: string, stage: string) {
  for (const side of [page, oracle]) {
    await side.mouse.move(10, 10);
    await waitForTransitions(side, ["#table-audit-host"]);
    await expect(side.locator("#table-audit-host .ant-wave")).toHaveCount(0);
  }
  for (const [name, side] of [
    ["go", page],
    ["native", oracle],
  ] as const)
    await side.screenshot({
      path: test.info().outputPath(`${stage}-${name}.png`),
      caret: "initial",
    });
  return presentation(page, oracle, id, stage);
}

test("Table @smoke grouped native headers, rows, Empty and Provider semantic aliases", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic"),
    id = "tb-basic";
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator("table")).toHaveCount(1);
      await expect(root(side, id).locator("thead > tr")).toHaveCount(2);
      await expect(root(side, id).locator("th").filter({ hasText: "Details" })).toHaveAttribute(
        "colspan",
        "2",
      );
      await expect(root(side, id).locator("th").filter({ hasText: "Name" })).toHaveAttribute(
        "rowspan",
        "2",
      );
      await expect(root(side, id).locator("thead")).toHaveClass(/provider-header/);
      await expect(root(side, id).locator("tbody td").first()).toHaveClass(/provider-cell/);
      await expect(root(side, id).locator("tbody td").first()).toHaveClass(/local-cell/);
      await expect(root(side, id).locator("th").first()).toHaveCSS("color", "rgb(30, 60, 90)");
      await expect(root(side, `${id}-empty`).locator(".ant-empty")).toBeVisible();
      await expect(root(side, id).locator(".ant-spin-container")).toHaveCount(1);
    }
    await keysAre(page, oracle, id, ["a", "b", "c"]);
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "basic-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Table presentation differs; see table-basic-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Table native sort, model pagination, string and boolean filters, controlled proposals", async ({
  page,
}) => {
  const run = await open(page, "data"),
    oracle = await native(page, "data"),
    id = "tb-data";
  try {
    await alignAuditViewport(page, oracle, "#table-audit-host");
    await keysAre(page, oracle, id, ["a", "b"]);
    await sortAge(page, oracle, id);
    await keysAre(page, oracle, id, ["e", "b"]);
    await pageTo(page, oracle, id, 2);
    await keysAre(page, oracle, id, ["d", "a"]);
    await filter(page, oracle, id, "Team", "Platform");
    await keysAre(page, oracle, id, ["e", "a"]);
    for (const side of [page, oracle])
      await expect(root(side, id).locator(".ant-pagination-item-1")).toHaveClass(
        /ant-pagination-item-active/,
      );
    await filter(page, oracle, id, "Active", "Enabled");
    await keysAre(page, oracle, id, ["e", "a"]);
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/change`).length)
      .toBe(4);
    const data = run.ledger.filter((entry) => entry.name === `${id}/change`).at(-1)?.envelope
      .data as {
      pagination: unknown;
      extra: { action: string; currentDataSource: unknown };
    };
    expect(readComputed(data.pagination)).toMatchObject({ current: 1, pageSize: 2, total: 6 });
    expect(data.extra.action).toBe("filter");
    expect(
      (readComputed(data.extra.currentDataSource) as { key: string }[]).map((record) => record.key),
    ).toEqual(["e", "a", "c"]);
    const controlled = `${id}-controlled`;
    await keysAre(page, oracle, controlled, ["e", "b", "d", "a", "c", "f"]);
    await sortAge(page, oracle, controlled);
    await keysAre(page, oracle, controlled, ["e", "b", "d", "a", "c", "f"]);
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${controlled}/change`).length)
      .toBe(1);
    const proposal = run.ledger.find((entry) => entry.name === `${controlled}/change`)?.envelope
      .data as { sorter: unknown; extra: { currentDataSource: unknown } };
    expect(readComputed(proposal.sorter)).toMatchObject({
      columnKey: "age",
      order: "descend",
      field: "age",
    });
    expect(
      (readComputed(proposal.extra.currentDataSource) as { key: string }[]).map(
        (record) => record.key,
      ),
    ).toEqual(["f", "c", "a", "d", "b", "e"]);
    await healthy(page, oracle, run);
    await alignAuditViewport(page, oracle, "#table-audit-host");
    for (const side of [page, oracle])
      await expect(side.locator(".ant-dropdown .ant-wave")).toHaveCount(0);
    const view = await fullTail(page, oracle, id, "data-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Table presentation differs; see table-data-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Table one typed selection authority, disabled row, current-page all and Shift range", async ({
  page,
}) => {
  const run = await open(page, "selection"),
    oracle = await native(page, "selection"),
    id = "tb-selection";
  try {
    for (const side of [page, oracle]) {
      await expect(row(side, id, "a").locator('input[type="checkbox"]')).toBeChecked();
      await expect(row(side, id, "b").locator('input[type="checkbox"]')).toBeDisabled();
      await expect(root(side, id).locator('thead input[type="checkbox"]')).toBeChecked();
      await root(side, id).locator('thead input[type="checkbox"]').click();
      await expect(row(side, id, "a").locator('input[type="checkbox"]')).not.toBeChecked();
      await row(side, id, "a").locator('input[type="checkbox"]').click();
    }
    await pageTo(page, oracle, id, 2);
    await keysAre(page, oracle, id, ["c", "d"]);
    for (const side of [page, oracle]) {
      await row(side, id, "c").locator('input[type="checkbox"]').click();
      await row(side, id, "d")
        .locator('input[type="checkbox"]')
        .click({ modifiers: ["Shift"] });
      await side.mouse.move(10, 10);
      await expect(row(side, id, "c").locator('input[type="checkbox"]')).toBeChecked();
      await expect(row(side, id, "d").locator('input[type="checkbox"]')).toBeChecked();
    }
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/select`).at(-1)?.envelope.data)
      .toMatchObject({ selectedRowKeys: ["a", "c", "d"], info: { type: "multiple" } });
    await pageTo(page, oracle, id, 1);
    for (const side of [page, oracle]) {
      await expect(row(side, id, "a").locator('input[type="checkbox"]')).toBeChecked();
      await expect(row(side, id, "b").locator('input[type="checkbox"]')).toBeDisabled();
    }
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "selection-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Table presentation differs; see table-selection-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Table current visible Go cells, Title/Footer, real Renderer HTTP and Region cleanup", async ({
  page,
}) => {
  const run = await open(page, "content-region"),
    oracle = await native(page, "content-region"),
    id = "tb-content-region";
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator(".ant-table-title")).toHaveText("Visible: a, b");
      await expect(side.locator(`#${id}-note-c`)).toHaveCount(0);
      await side.locator(`#${id}-note-a`).fill("Current row draft");
      await side.locator(`#${id}-footer-note`).fill("Current footer draft");
    }
    await oracle.locator(`#${id}-refresh`).click();
    const refreshed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/table/content-region/refresh",
    );
    await page.locator(`#${id}-refresh`).click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator(`#${id}-revision`)).toHaveText("1");
    await oracle.evaluate(() => (window as unknown as TableOracle).tableOracle.release("refresh"));
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-revision`)).toHaveText("1");
      await expect(side.locator(`#${id}-note-a`)).toHaveValue("Current row draft");
      await expect(side.locator(`#${id}-footer-note`)).toHaveValue("Current footer draft");
    }
    const before = run.ledger.filter((entry) => entry.path.endsWith("/render")).length;
    await pageTo(page, oracle, id, 2);
    await keysAre(page, oracle, id, ["c", "d"]);
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator(".ant-pagination-item-2 a")).toBeFocused();
      await expect(root(side, id).locator(".ant-table-title")).toHaveText("Visible: c, d");
      await expect(side.locator(`#${id}-note-c`)).toHaveValue("Gamma seed");
      await expect(side.locator(`#${id}-note-a`)).toHaveCount(0);
    }
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) =>
              entry.path.endsWith("/render") &&
              entry.status === 200 &&
              entry.finished &&
              entry.body !== undefined,
          ).length,
      )
      .toBeGreaterThan(before);
    const request = run.ledger.filter((entry) => entry.path.endsWith("/render")).at(-1)?.envelope
      .data as { version: string; state: unknown; renderContext: unknown };
    expect(Object.keys(request).sort()).toEqual(["renderContext", "state", "version"]);
    expect(request.version).toBe("table-audit@1");
    expect(readComputed(request.state)).toMatchObject({ version: 1, memory: expect.any(Object) });
    expect(readComputed(request.renderContext)).toEqual({
      pagination: { current: 2, pageSize: 2 },
      expandedKeys: [],
    });
    const view = await fullTail(page, oracle, id, "content-before-remove");
    await oracle.locator(`#${id}-remove`).click();
    const removed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/table/content-region/remove",
    );
    await page.locator(`#${id}-remove`).click();
    expect((await removed).status()).toBe(200);
    await expect(page.locator(`#${id}-removed`)).toHaveText("Removed");
    await oracle.evaluate(() => (window as unknown as TableOracle).tableOracle.release("remove"));
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toHaveText("Removed");
      await expect(root(side, id)).toHaveCount(0);
      await expect(side.locator(`.ant-dropdown.${id}-owner`)).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Table presentation differs; see table-content-before-remove.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});
