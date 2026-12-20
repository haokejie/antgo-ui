import { writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { expect, type Page, test } from "../../tools/web/testing";
import { alignAuditViewport } from "./fixtures/component-audit";
import {
  createDatePickerAudit,
  settlePickerPresentation,
  waitForPickerPopup,
} from "./fixtures/datepicker-audit";
import { datepickerRangeNativeFactory } from "./fixtures/datepicker-range-native";

test.use({ timezoneId: "UTC" });
const { open, native, click, healthy, presentation, closeOracle } = createDatePickerAudit({
  nativeFactory: datepickerRangeNativeFactory,
  query: "datepicker-range",
  httpName: "datepicker-range",
  artifactName: "datepicker-range",
});
const root = (side: Page, id: string) => side.locator(`.ant-picker.${id}-root`);
const input = (side: Page, id: string, index: number) =>
  root(side, id).locator(".ant-picker-input input").nth(index);
const popup = (side: Page, id: string) => side.locator(`.ant-picker-dropdown.${id}-owner:visible`);
const cell = (side: Page, id: string, day: number) =>
  popup(side, id).locator(
    `td.ant-picker-cell.ant-picker-cell-in-view[title="2026-11-${String(day).padStart(2, "0")}"]`,
  );
const dates = (days: number[]) =>
  days.map((day) => ({ kind: "date-only", civil: { year: 2026, month: 11, day } }));
type RangeOracle = Window & {
  datepickerOracle: {
    events: { name: string; data: unknown }[];
    logicalSubmits: unknown[];
    release(action: string): void;
  };
};
async function valueIs(page: Page, oracle: Page, id: string, values: [string, string]) {
  for (const side of [page, oracle])
    for (let index = 0; index < 2; index++)
      await expect(input(side, id, index)).toHaveValue(values[index]);
}
async function activate(page: Page, oracle: Page, id: string, index: number) {
  for (const side of [page, oracle]) {
    await input(side, id, index).click();
    await expect(popup(side, id)).toHaveCount(1);
  }
  await waitForPickerPopup(page, oracle, id);
}
async function choose(page: Page, oracle: Page, id: string, day: number) {
  for (const side of [page, oracle]) {
    await cell(side, id, day).click();
    await side.mouse.move(10, 10);
  }
}
async function outside(page: Page, oracle: Page, profile: string, id: string) {
  await click(page, oracle, `dpr-${profile}-outside`);
  for (const side of [page, oracle]) await expect(popup(side, id)).toHaveCount(0);
}
async function fullTail(page: Page, oracle: Page, id: string, stage: string) {
  await settlePickerPresentation(page, oracle);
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

test("DatePicker Range @smoke dual panels, hover preview, native alternate input, clear, confirmation and Ref", async ({
  page,
}) => {
  const run = await open(page, "selection"),
    oracle = await native(page, "selection"),
    id = "dpr-selection";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await valueIs(page, oracle, id, ["", ""]);
    await activate(page, oracle, id, 0);
    for (const side of [page, oracle])
      await expect(popup(side, id).locator(".ant-picker-panel")).toHaveCount(2);
    await choose(page, oracle, id, 12);
    await activate(page, oracle, id, 1);
    for (const side of [page, oracle]) {
      await cell(side, id, 17).hover();
      await expect(input(side, id, 1)).toHaveValue("2026-11-17");
      await expect(cell(side, id, 15)).toHaveClass(/ant-picker-cell-in-range/);
      await expect(cell(side, id, 17)).toHaveClass(/ant-picker-cell-range-end/);
    }
    await choose(page, oracle, id, 17);
    await valueIs(page, oracle, id, ["2026-11-12", "2026-11-17"]);
    for (const side of [page, oracle]) {
      await expect(popup(side, id)).toHaveCount(0);
      await root(side, id).hover();
      await root(side, id).locator(".ant-picker-clear").click();
    }
    await valueIs(page, oracle, id, ["", ""]);
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/change`).at(-1)?.envelope.data)
      .toEqual({
        value: null,
        dateString: { kind: "null" },
      });
    // The native popup measures its arrow on an active field change.
    // Finish opening before Enter hands focus to the second input.
    for (const side of [page, oracle]) await input(side, id, 0).fill("2026/11/13");
    await waitForPickerPopup(page, oracle, id);
    for (const side of [page, oracle]) {
      await input(side, id, 0).press("Enter");
      await expect(input(side, id, 1)).toBeFocused();
      await input(side, id, 1).fill("2026/11/18");
      // The popup keeps its last measured arrow when closed. Let both
      // implementations position it at the end input before confirming.
      const end = root(side, id).locator(".ant-picker-input").nth(1);
      const wrapper = popup(side, id).locator(".ant-picker-range-wrapper");
      await expect(wrapper).toBeVisible();
      const left = await end.evaluate((node) => node.getBoundingClientRect().left);
      await expect
        .poll(() =>
          wrapper.evaluate((node) => {
            const arrow = node.querySelector(".ant-picker-range-arrow");
            if (!arrow) throw Error("missing RangePicker arrow");
            // Compare both edges in layout coordinates. CSSOM serializes left
            // with fewer significant digits than the layout engine uses.
            return arrow.getBoundingClientRect().left;
          }),
        )
        .toBe(left);
      await input(side, id, 1).press("Enter");
    }
    await valueIs(page, oracle, id, ["2026-11-13", "2026-11-18"]);
    await outside(page, oracle, "selection", id);
    const confirmed = `${id}-confirmed`;
    await activate(page, oracle, confirmed, 0);
    await choose(page, oracle, confirmed, 13);
    for (const side of [page, oracle]) {
      await popup(side, confirmed).locator("button.ant-picker-ok").click();
      await expect(popup(side, confirmed)).toBeVisible();
      await expect(input(side, confirmed, 1)).toBeFocused();
    }
    await choose(page, oracle, confirmed, 18);
    for (const side of [page, oracle]) {
      await expect(popup(side, confirmed)).toBeVisible();
      await popup(side, confirmed).locator("button.ant-picker-ok").click();
      await expect(popup(side, confirmed)).toHaveCount(0);
    }
    await valueIs(page, oracle, confirmed, ["2026-11-13", "2026-11-18"]);
    await click(page, oracle, `${id}-focus-end`);
    for (const side of [page, oracle]) await expect(input(side, id, 1)).toBeFocused();
    await click(page, oracle, `${id}-blur`);
    for (const side of [page, oracle]) {
      await expect(input(side, id, 0)).not.toBeFocused();
      await expect(input(side, id, 1)).not.toBeFocused();
    }
    await outside(page, oracle, "selection", id);
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "selection-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Range presentation differs; see datepicker-range-selection-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker Range endpoint emptiness, disabled-side clear, From limits and real Provider layers", async ({
  page,
}) => {
  const run = await open(page, "constraints"),
    oracle = await native(page, "constraints"),
    id = "dpr-constraints";
  try {
    await valueIs(page, oracle, id, ["2026-11-12", ""]);
    for (const side of [page, oracle]) {
      await expect(input(side, id, 0)).toBeDisabled();
      await expect(input(side, id, 1)).toBeEnabled();
      await expect(root(side, id)).toHaveClass(/range-provider/);
      await expect(root(side, id)).toHaveClass(/ant-picker-underlined/);
      await expect(root(side, id)).toHaveCSS("letter-spacing", "0.35px");
      await expect(root(side, id).locator(".ant-picker-range-separator")).toHaveText("to");
      await expect(root(side, id).locator(".ant-picker-suffix")).toHaveText("D");
    }
    await activate(page, oracle, id, 1);
    await choose(page, oracle, id, 17);
    await valueIs(page, oracle, id, ["2026-11-12", "2026-11-17"]);
    for (const side of [page, oracle]) {
      await root(side, id).hover();
      await expect(root(side, id).locator(".ant-picker-clear")).toHaveText("C");
      await root(side, id).locator(".ant-picker-clear").click();
    }
    await valueIs(page, oracle, id, ["2026-11-12", ""]);
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/change`).at(-1)?.envelope.data)
      .toMatchObject({ value: [dates([12])[0], { kind: "null" }] });
    const limited = `${id}-limited`;
    await activate(page, oracle, limited, 0);
    await choose(page, oracle, limited, 12);
    await activate(page, oracle, limited, 1);
    for (const side of [page, oracle]) {
      await expect(popup(side, limited)).toHaveClass(/range-date-popup/);
      for (const day of [4, 19, 26])
        await expect(cell(side, limited, day)).toHaveClass(/ant-picker-cell-disabled/);
      await expect(cell(side, limited, 17)).not.toHaveClass(/ant-picker-cell-disabled/);
    }
    await choose(page, oracle, limited, 17);
    await valueIs(page, oracle, limited, ["2026-11-12", "2026-11-17"]);
    await outside(page, oracle, "constraints", limited);
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "constraints-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Range presentation differs; see datepicker-range-constraints-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker Range physical Go cells, typed fixed pair submit and Region lifecycle", async ({
  page,
}) => {
  const run = await open(page, "content-region"),
    oracle = await native(page, "content-region"),
    id = "dpr-content-region";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await valueIs(page, oracle, id, ["2026-11-12", "2026-11-17"]);
    await activate(page, oracle, id, 0);
    for (const side of [page, oracle]) {
      const inputs = popup(side, id).locator('[data-range-cell="2026-11-30"] input');
      await expect(inputs).toHaveCount(2);
      const ids = await inputs.evaluateAll((nodes) => nodes.map((node) => node.id));
      expect(ids.every(Boolean)).toBe(true);
      expect(new Set(ids).size).toBe(2);
      await inputs.nth(0).fill("Left draft");
      await inputs.nth(1).fill("Right draft");
      await side.locator(`#${id}-root-range-footer`).fill("Retained range footer");
    }
    const before = run.ledger.filter((entry) => entry.path.endsWith("/render")).length;
    // Exercise a real slow first-panel query. Its response must not replace
    // the closed picker or cancel callbacks for the selected end date.
    let releasePanel!: () => void;
    const holdPanel = new Promise<void>((resolve) => {
      releasePanel = resolve;
    });
    const renderPath = "/actions/datepicker-range/content-region/render";
    await page.route(
      `**${renderPath}`,
      async (route) => {
        const response = await route.fetch();
        await holdPanel;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    const pendingPanel = page.waitForRequest(
      (request) => request.method() === "POST" && new URL(request.url()).pathname === renderPath,
    );
    const original = await root(page, id).elementHandle();
    await choose(page, oracle, id, 13);
    await activate(page, oracle, id, 1);
    await pendingPanel;
    await choose(page, oracle, id, 18);
    await valueIs(page, oracle, id, ["2026-11-13", "2026-11-18"]);
    releasePanel();
    await outside(page, oracle, "content-region", id);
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
    await expect
      .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
      .toBe(true);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(await original.evaluate((node) => node.isConnected)).toBe(true);
    await click(page, oracle, `${id}-submit`);
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) => entry.name === "finish" && entry.status === 200 && entry.finished,
          ).length,
      )
      .toBe(1);
    const logical = await oracle.evaluate(
      () => (window as unknown as RangeOracle).datepickerOracle.logicalSubmits,
    );
    expect(logical).toEqual([dates([13, 18])]);
    expect(run.ledger.find((entry) => entry.name === "finish")?.envelope.data).toEqual({
      values: { period: dates([13, 18]).map((value) => ({ value })) },
    });
    await oracle.locator(`#${id}-refresh`).click();
    const refreshed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/datepicker-range/content-region/refresh",
    );
    await page.locator(`#${id}-refresh`).click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator(`#${id}-revision`)).toHaveText("1");
    await oracle.evaluate(() =>
      (window as unknown as RangeOracle).datepickerOracle.release("refresh"),
    );
    await expect(oracle.locator(`#${id}-revision`)).toHaveText("1");
    await activate(page, oracle, id, 0);
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-root-range-footer`)).toHaveValue("Retained range footer");
      const inputs = popup(side, id).locator('[data-range-cell="2026-11-30"] input');
      await expect(inputs.nth(0)).toHaveValue("Left draft");
      await expect(inputs.nth(1)).toHaveValue("Right draft");
    }
    // Retained footer inputs can already be visible while the new server panel is pending.
    await expect(popup(page, id)).not.toHaveAttribute("aria-busy", "true");
    for (const side of [page, oracle]) {
      await expect(cell(side, id, 13)).toHaveClass(/ant-picker-cell-range-start/);
      await expect(cell(side, id, 16)).toHaveClass(/ant-picker-cell-in-range/);
      await expect(cell(side, id, 18)).toHaveClass(/ant-picker-cell-range-end/);
    }
    const beforeClose = run.ledger.length;
    await outside(page, oracle, "content-region", id);
    // Removing the Region destroys the owner and cancels any unfinished callbacks.
    await expect
      .poll(() =>
        run.ledger
          .slice(beforeClose)
          .filter((entry) => entry.name === `${id}/open` && entry.finished && entry.status === 200)
          .map((entry) => entry.envelope.data),
      )
      .toEqual([{ open: false }]);
    const view = await fullTail(page, oracle, id, "content-before-remove");
    await oracle.locator(`#${id}-remove`).click();
    const removed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/datepicker-range/content-region/remove",
    );
    await page.locator(`#${id}-remove`).click();
    expect((await removed).status()).toBe(200);
    await expect(page.locator(`#${id}-removed`)).toHaveText("Removed");
    await oracle.evaluate(() =>
      (window as unknown as RangeOracle).datepickerOracle.release("remove"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toHaveText("Removed");
      await expect(root(side, id)).toHaveCount(0);
      await expect(side.locator(`.ant-picker-dropdown.${id}-owner`)).toHaveCount(0);
    }
    await writeFile(
      test.info().outputPath("datepicker-range-typed-submit.json"),
      JSON.stringify(
        {
          logical,
          protocol:
            "Fixed length two date array retains Form slot projection; server validates *RangeValue",
          typedHTTP: 200,
        },
        null,
        2,
      ),
    );
    await healthy(page, oracle, run);
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact Range presentation differs; see datepicker-range-content-before-remove.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});
