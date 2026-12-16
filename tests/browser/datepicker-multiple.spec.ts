import { writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { expect, type Page, test } from "../../tools/web/testing";
import { alignAuditViewport } from "./fixtures/component-audit";
import {
  createDatePickerAudit,
  settlePickerPresentation,
  waitForPickerPopup,
} from "./fixtures/datepicker-audit";
import { datepickerMultipleNativeFactory } from "./fixtures/datepicker-multiple-native";

test.use({ timezoneId: "UTC" });
const { open, native, click, healthy, presentation, closeOracle } = createDatePickerAudit({
  nativeFactory: datepickerMultipleNativeFactory,
  query: "datepicker-multiple",
  httpName: "datepicker-multiple",
  artifactName: "datepicker-multiple",
});
const root = (side: Page, id: string) => side.locator(`.ant-picker.${id}-root`);
const hiddenInput = (side: Page, id: string) =>
  root(side, id).locator("input.ant-picker-multiple-input");
const popup = (side: Page, id: string) => side.locator(`.ant-picker-dropdown.${id}-owner:visible`);
const dates = (days: number[]) =>
  days.map((day) => ({ kind: "date-only", civil: { year: 2026, month: 11, day } }));
type MultipleOracle = Window & {
  datepickerOracle: {
    events: { name: string; data: unknown }[];
    logicalSubmits: unknown[];
    release(action: string): void;
  };
};

async function valueIs(page: Page, oracle: Page, id: string, days: number[]) {
  const value = days.map((day) => `2026-11-${String(day).padStart(2, "0")}`).join(",");
  for (const side of [page, oracle]) await expect(hiddenInput(side, id)).toHaveValue(value);
}
async function openPicker(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await root(side, id).click({ position: { x: 4, y: 4 } });
    await expect(popup(side, id)).toBeVisible();
    await expect(popup(side, id)).toHaveCount(1);
  }
  await waitForPickerPopup(page, oracle, id);
}
async function choose(page: Page, oracle: Page, id: string, day: number, result: number[]) {
  for (const side of [page, oracle]) {
    await popup(side, id)
      .locator(`td.ant-picker-cell[title="2026-11-${String(day).padStart(2, "0")}"]`)
      .click();
    await side.mouse.move(10, 10);
  }
  await valueIs(page, oracle, id, result);
}
async function outside(page: Page, oracle: Page, profile: string, id: string) {
  await click(page, oracle, `dpm-${profile}-outside`);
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

test("DatePicker multiple @smoke sorted selection, empty array, null clear, confirmation and controlled proposals", async ({
  page,
}) => {
  const run = await open(page, "selection"),
    oracle = await native(page, "selection"),
    id = "dpm-selection";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator(".ant-picker-selection-placeholder")).toHaveText(
        "Select dates",
      );
      await expect(hiddenInput(side, id)).toHaveAttribute("readonly", "");
      for (const name of ["id", "name", "disabled"])
        expect(await hiddenInput(side, id).getAttribute(name)).toBeNull();
    }
    await openPicker(page, oracle, id);
    await choose(page, oracle, id, 18, [18]);
    await choose(page, oracle, id, 12, [12, 18]);
    for (const side of [page, oracle]) {
      await expect(popup(side, id)).toBeVisible();
      await expect(popup(side, id).locator(".ant-picker-ok")).toHaveCount(0);
    }
    await outside(page, oracle, "selection", id);
    for (const day of [12, 18]) {
      for (const side of [page, oracle])
        await root(side, id)
          .locator(
            `.ant-picker-selection-item[title="2026-11-${day}"] .ant-picker-selection-item-remove`,
          )
          .click();
      await valueIs(page, oracle, id, day === 12 ? [18] : []);
    }
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/change`).at(-1)?.envelope.data)
      .toEqual({ value: [], dateString: { kind: "null" } });
    await openPicker(page, oracle, id);
    await choose(page, oracle, id, 17, [17]);
    await outside(page, oracle, "selection", id);
    for (const side of [page, oracle]) {
      await root(side, id).hover();
      await root(side, id).locator(".ant-picker-clear").click();
    }
    await valueIs(page, oracle, id, []);
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === `${id}/change`).at(-1)?.envelope.data)
      .toEqual({ value: null, dateString: { kind: "null" } });
    const confirmed = `${id}-confirmed`;
    await openPicker(page, oracle, confirmed);
    await choose(page, oracle, confirmed, 14, [18, 12, 14]);
    for (const side of [page, oracle])
      await popup(side, confirmed).locator(".ant-picker-ok button").click();
    await valueIs(page, oracle, confirmed, [18, 12, 14]);
    const controlled = `${id}-controlled`;
    await openPicker(page, oracle, controlled);
    await choose(page, oracle, controlled, 17, [12, 17]);
    await outside(page, oracle, "selection", controlled);
    await valueIs(page, oracle, controlled, [12, 17]);
    const configured = await root(page, controlled).getAttribute("data-antgo-props");
    if (!configured) throw Error("missing controlled multiple configuration");
    expect(JSON.parse(configured)).toMatchObject({ controlled: true, values: dates([12]) });
    await expect
      .poll(
        () =>
          run.ledger.filter((entry) => entry.name === `${controlled}/change`).at(-1)?.envelope.data,
      )
      .toMatchObject({ value: dates([12, 17]) });
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "selection-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact presentation differs; see datepicker-multiple-selection-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker multiple fixed and responsive Overflow, closed tag removal and disabled native control", async ({
  page,
}) => {
  const run = await open(page, "overflow"),
    oracle = await native(page, "overflow"),
    id = "dpm-overflow";
  try {
    await valueIs(page, oracle, id, [5, 12, 18, 21]);
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator(".ant-picker-selection-overflow-item-rest")).toHaveText(
        "+ 2 ...",
      );
      await expect(root(side, id).locator(".ant-picker-selection-item-remove:visible")).toHaveCount(
        2,
      );
      await expect(
        root(side, `${id}-disabled`).locator(".ant-picker-selection-item-remove"),
      ).toHaveCount(0);
      await expect(hiddenInput(side, `${id}-disabled`)).not.toHaveAttribute("disabled");
      await root(side, `${id}-disabled`).click();
      await expect(popup(side, `${id}-disabled`)).toHaveCount(0);
      await root(side, id)
        .locator('.ant-picker-selection-item[title="2026-11-05"] .ant-picker-selection-item-remove')
        .click();
      await expect(popup(side, id)).toHaveCount(0);
      await expect(root(side, id).locator(".ant-picker-selection-overflow-item-rest")).toHaveText(
        "+ 1 ...",
      );
    }
    await valueIs(page, oracle, id, [12, 18, 21]);
    const responsive = `${id}-responsive`;
    await valueIs(page, oracle, responsive, [5, 12, 18, 21]);
    const visible = (side: Page) =>
      root(side, responsive).locator(".ant-picker-selection-item[title]:visible").count();
    await expect.poll(() => visible(page)).toBe(await visible(oracle));
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "overflow-final");
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact presentation differs; see datepicker-multiple-overflow-final.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker multiple real Go tags, typed Form date array and Region draft lifecycle", async ({
  page,
}) => {
  const run = await open(page, "content-region"),
    oracle = await native(page, "content-region"),
    id = "dpm-content-region";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await valueIs(page, oracle, id, [12, 18]);
    for (const side of [page, oracle])
      await expect(root(side, id).locator("[data-dpm-tag]")).toHaveCount(2);
    await openPicker(page, oracle, id);
    for (const side of [page, oracle])
      await side.locator(`#${id}-root-footer-note`).fill("Retained footer draft");
    const renders = run.ledger.filter((entry) => entry.path.endsWith("/render")).length;
    await choose(page, oracle, id, 17, [12, 17, 18]);
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator('[data-dpm-tag="2026-11-17"]')).toBeVisible();
      await expect(side.locator(`#${id}-root-footer-note`)).toHaveValue("Retained footer draft");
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
      .toBeGreaterThan(renders);
    const rendered = run.ledger.filter((entry) => entry.path.endsWith("/render")).at(-1);
    expect(rendered?.envelope.data).toMatchObject({
      version: "datepicker-multiple-audit@1",
      values: dates([12, 17, 18]),
      valueKind: "date-only",
      disabled: false,
      mode: "date",
      now: dates([12])[0],
    });
    expect(Object.keys(rendered?.envelope.data as object).sort()).toEqual([
      "disabled",
      "mode",
      "now",
      "pickerValue",
      "valueKind",
      "values",
      "version",
    ]);
    await outside(page, oracle, "content-region", id);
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
      () => (window as unknown as MultipleOracle).datepickerOracle.logicalSubmits,
    );
    expect(logical).toEqual([dates([12, 17, 18])]);
    expect(run.ledger.find((entry) => entry.name === "finish")?.envelope.data).toEqual({
      values: { dates: dates([12, 17, 18]).map((value) => ({ value })) },
    });
    for (const action of ["refresh"] as const) {
      await oracle.locator(`#${id}-${action}`).click();
      const response = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
          `/actions/datepicker-multiple/content-region/${action}`,
      );
      await page.locator(`#${id}-${action}`).click();
      expect((await response).status()).toBe(200);
      await expect(page.locator(`#${id}-revision`)).toHaveText("1");
      await oracle.evaluate(
        (action) => (window as unknown as MultipleOracle).datepickerOracle.release(action),
        action,
      );
      await expect(oracle.locator(`#${id}-revision`)).toHaveText("1");
    }
    await valueIs(page, oracle, id, [12, 17, 18]);
    await openPicker(page, oracle, id);
    for (const side of [page, oracle])
      await expect(side.locator(`#${id}-root-footer-note`)).toHaveValue("Retained footer draft");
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
        new URL(response.url()).pathname === "/actions/datepicker-multiple/content-region/remove",
    );
    await page.locator(`#${id}-remove`).click();
    expect((await removed).status()).toBe(200);
    await expect(page.locator(`#${id}-removed`)).toHaveText("Removed");
    await oracle.evaluate(() =>
      (window as unknown as MultipleOracle).datepickerOracle.release("remove"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toHaveText("Removed");
      await expect(popup(side, id)).toHaveCount(0);
      await expect(root(side, id)).toHaveCount(0);
    }
    await writeFile(
      test.info().outputPath("datepicker-multiple-typed-submit.json"),
      JSON.stringify(
        {
          logical,
          protocol: "Form array slot projection; server validates []date.Value",
          typedHTTP: 200,
        },
        null,
        2,
      ),
    );
    await healthy(page, oracle, run);
    expect(
      isDeepStrictEqual(view.actual, view.expected),
      "Exact presentation differs; see datepicker-multiple-content-before-remove.json",
    ).toBe(true);
  } finally {
    await closeOracle(oracle, run);
  }
});
