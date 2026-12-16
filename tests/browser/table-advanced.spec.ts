import { isDeepStrictEqual } from "node:util";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, test } from "../../tools/web/testing";
import { createComponentAudit } from "./fixtures/component-audit";
import { waitForTransitions } from "./fixtures/settled-transitions";
import { tableNativeFactory } from "./fixtures/table-native";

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
const root = (page: Page, id: string) => page.locator(`.ant-table-wrapper.${id}-root`);
const row = (page: Page, id: string, key: string) =>
  root(page, id).locator(`.ant-table-tbody > tr[data-row-key="${key}"]`);
async function keysAre(page: Page, id: string, keys: string[]) {
  await expect
    .poll(() =>
      root(page, id)
        .locator(".ant-table-tbody > tr[data-row-key]")
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-row-key"))),
    )
    .toEqual(keys);
}
async function exactTail(page: Page, oracle: Page, id: string, stage: string) {
  for (const side of [page, oracle]) {
    await side.mouse.move(10, 10);
    await waitForTransitions(side, ["#table-audit-host"]);
    await expect(side.locator("#table-audit-host .ant-wave")).toHaveCount(0);
  }
  for (const [name, side] of [
    ["go", page],
    ["native", oracle],
  ] as const)
    await side.screenshot({ path: test.info().outputPath(`${stage}-${name}.png`) });
  const view = await presentation(page, oracle, id, stage);
  expect(
    isDeepStrictEqual(view.actual, view.expected),
    `Exact Table presentation differs; see table-${stage}.json`,
  ).toBe(true);
}

test("Table native fixed header, start/end columns and physical two-axis scrolling", async ({
  page,
}) => {
  const run = await open(page, "scroll"),
    oracle = await native(page, "scroll"),
    id = "tb-scroll";
  try {
    for (const side of [page, oracle]) {
      const table = root(side, id),
        body = table.locator(".ant-table-body"),
        header = table.locator(".ant-table-header");
      await expect(header.locator("table")).toHaveCount(1);
      await expect(body.locator("table")).toHaveCount(1);
      await expect(body).toHaveCSS("max-height", "220px");
      await expect(row(side, id, "s01").locator("td").first()).toHaveCSS("position", "sticky");
      await expect(row(side, id, "s01").locator("td").last()).toHaveCSS("position", "sticky");
      await body.scrollIntoViewIfNeeded();
      const before = await row(side, id, "s01").evaluate((node) => ({
        start: node.firstElementChild?.getBoundingClientRect().left,
        end: node.lastElementChild?.getBoundingClientRect().right,
      }));
      const headerTop = await header.evaluate((node) => node.getBoundingClientRect().top);
      await body.hover();
      await side.mouse.wheel(240, 120);
      await expect.poll(() => body.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
      await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      await expect
        .poll(() => header.evaluate((node) => node.scrollLeft))
        .toBe(await body.evaluate((node) => node.scrollLeft));
      expect(await header.evaluate((node) => node.getBoundingClientRect().top)).toBe(headerTop);
      expect(
        await row(side, id, "s01").evaluate((node) => ({
          start: node.firstElementChild?.getBoundingClientRect().left,
          end: node.lastElementChild?.getBoundingClientRect().right,
        })),
      ).toEqual(before);
      const unobscured = await body.evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        return ["start", "end"].map((edge) => {
          const cell = [
            ...node.querySelectorAll<HTMLElement>(`tbody td.ant-table-cell-fix-${edge}`),
          ].find((cell) => {
            const rect = cell.getBoundingClientRect();
            return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
          });
          if (!cell) return false;
          const rect = cell.getBoundingClientRect(),
            hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return hit !== null && cell.contains(hit);
        });
      });
      expect(unobscured).toEqual([true, true]);
      await side.mouse.wheel(10_000, 0);
      await expect
        .poll(() => body.evaluate((node) => node.scrollLeft))
        .toBe(await body.evaluate((node) => node.scrollWidth - node.clientWidth));
      await expect(table.locator(".ant-table")).toHaveClass(/ant-table-fix-start-shadow-show/);
      await expect(table.locator(".ant-table")).not.toHaveClass(/ant-table-fix-end-shadow-show/);
      await side.mouse.wheel(-10_000, -10_000);
      await expect
        .poll(() => body.evaluate((node) => [node.scrollLeft, node.scrollTop]))
        .toEqual([0, 0]);
      await side.mouse.move(10, 10);
    }
    await healthy(page, oracle, run);
    await exactTail(page, oracle, id, "scroll-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Table forceRender mounts eligible collapsed details before first expansion", async ({
  page,
}) => {
  const id = "tb-force-render";
  const run = await open(page, "force-render");
  const detail = page.locator(`#${id}-detail-c`);
  const toggle = row(page, id, "c").locator("button.ant-table-row-expand-icon");
  await expect(page.locator(`#${id}-detail-a`)).toBeVisible();
  await expect(page.locator(`#${id}-detail-b`)).toHaveCount(0);
  await expect(detail).toHaveValue("Gamma seed");
  await expect(detail).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(detail).toBeVisible();
  await detail.fill("Edited after force render");
  await toggle.click();
  await expect(detail).toBeHidden();
  await expect(detail).toHaveValue("Edited after force render");
  await toggle.click();
  await expect(detail).toBeVisible();
  await expect(detail).toHaveValue("Edited after force render");
  await expect(page.locator(`#${id}-detail-b`)).toHaveCount(0);
  await expect
    .poll(() => run.ledger.filter((entry) => entry.name === `${id}/expand`).length)
    .toBe(3);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  for (const entry of run.ledger) {
    expect(entry.failure, entry.path).toBeUndefined();
    expect(entry.status, entry.path).toBe(200);
    expect(JSON.parse(entry.body as string).outcome).toBe("ok");
  }
  expect(run.errors).toEqual([]);
  expect(await page.evaluate(() => Reflect.get(window, "tableAudit"))).toEqual({
    errors: [],
    csp: [],
  });
});

test("Table expanded Go Input persists while collapsed and across real Renderer and Region refresh", async ({
  page,
}) => {
  const run = await open(page, "expand"),
    oracle = await native(page, "expand"),
    id = "tb-expand";
  try {
    for (const side of [page, oracle]) {
      const input = side.locator(`#${id}-detail-a`);
      await expect(input).toHaveValue("Alpha seed");
      await expect(side.locator(`#${id}-detail-c`)).toHaveCount(0);
      await input.fill("Expanded A draft");
      const retained = await input.elementHandle();
      if (!retained) throw Error("missing initially expanded input");
      await row(side, id, "a").locator("button.ant-table-row-expand-icon").click();
      await expect(input).toHaveCount(1);
      await expect(input).not.toBeVisible();
      await expect(input).toHaveValue("Expanded A draft");
      expect(await retained.evaluate((node) => node.isConnected)).toBe(true);
      await row(side, id, "a").locator("button.ant-table-row-expand-icon").click();
      await expect(input).toBeVisible();
      expect(await retained.evaluate((node) => node.isConnected)).toBe(true);
      await retained.dispose();
      await row(side, id, "b").locator("td").last().click();
      await expect(side.locator(`#${id}-detail-b`)).toHaveCount(0);
      await row(side, id, "c").locator("td").last().click();
      await expect(side.locator(`#${id}-detail-c`)).toHaveValue("Gamma seed");
      await side.locator(`#${id}-detail-c`).fill("Expanded C draft");
      await side.mouse.move(10, 10);
    }
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) =>
              entry.path === "/actions/table/expand/render" &&
              entry.finished &&
              entry.body !== undefined,
          ).length,
      )
      .toBeGreaterThan(0);
    await oracle.locator(`#${id}-refresh`).click();
    const refreshed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/table/expand/refresh",
    );
    await page.locator(`#${id}-refresh`).click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator(`#${id}-revision`)).toHaveText("1");
    await oracle.evaluate(() =>
      (window as unknown as { tableOracle: { release(action: string): void } }).tableOracle.release(
        "refresh",
      ),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-revision`)).toHaveText("1");
      await expect(side.locator(`#${id}-detail-a`)).toHaveValue("Expanded A draft");
      await expect(side.locator(`#${id}-detail-c`)).toHaveValue("Expanded C draft");
      for (const key of ["a", "c"])
        await expect(
          row(side, id, key).locator("button.ant-table-row-expand-icon"),
        ).toHaveAttribute("aria-expanded", "true");
    }
    await healthy(page, oracle, run);
    await exactTail(page, oracle, id, "expand-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Table recursive tree records, retained descendant expansion and root-only pagination", async ({
  page,
}) => {
  const run = await open(page, "tree"),
    oracle = await native(page, "tree"),
    id = "tb-tree";
  try {
    for (const side of [page, oracle]) {
      await keysAre(side, id, ["a", "a1", "a2", "f"]);
      await row(side, id, "a2").locator("button.ant-table-row-expand-icon").click();
      await keysAre(side, id, ["a", "a1", "a2", "a21", "f"]);
      await expect(row(side, id, "a21")).toHaveClass(/ant-table-row-level-2/);
      await expect(row(side, id, "a21").locator(".ant-table-row-indent")).toHaveCSS(
        "padding-left",
        "30px",
      );
      await row(side, id, "a").locator("button.ant-table-row-expand-icon").click();
      await keysAre(side, id, ["a", "f"]);
      await row(side, id, "a").locator("button.ant-table-row-expand-icon").click();
      await keysAre(side, id, ["a", "a1", "a2", "a21", "f"]);
      await root(side, id).locator(".ant-pagination-item-2").click();
      await keysAre(side, id, ["g"]);
      await row(side, id, "g").locator("button.ant-table-row-expand-icon").click();
      await keysAre(side, id, ["g", "g1"]);
      await side.mouse.move(10, 10);
    }
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/change`).length)
      .toBe(1);
    const change = run.ledger.filter((entry) => entry.name === `${id}/change`).at(-1)?.envelope
      .data as { extra: { currentDataSource: unknown; action: string } };
    expect(change.extra.action).toBe("paginate");
    const records = readComputed(change.extra.currentDataSource) as {
      key: string;
      children?: { key: string; children?: { key: string }[] }[];
    }[];
    expect(records.map((record) => record.key)).toEqual(["a", "f", "g"]);
    expect(records[0].children?.map((record) => record.key)).toEqual(["a1", "a2"]);
    expect(records[0].children?.[1].children?.map((record) => record.key)).toEqual(["a21"]);
    await healthy(page, oracle, run);
    await exactTail(page, oracle, id, "tree-final");
  } finally {
    await closeOracle(oracle, run);
  }
});
