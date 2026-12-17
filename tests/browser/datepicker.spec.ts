import { expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { alignAuditViewport } from "./fixtures/component-audit";
import {
  createDatePickerAudit,
  settlePickerPresentation,
  waitForPickerPopup,
} from "./fixtures/datepicker-audit";
import { datepickerNativeFactory } from "./fixtures/datepicker-native";
import { removeOpenPicker } from "./fixtures/field-presentation";

test.use({ timezoneId: "UTC" });
const { open, native, click, closeOracle, healthy, presentation } = createDatePickerAudit({
  nativeFactory: datepickerNativeFactory,
});

const root = (page: Page, id: string) => page.locator(`.ant-picker.${id}-root`);
const nativeInput = (page: Page, id: string) => root(page, id).locator("input").first();
const popup = (page: Page, id: string) => page.locator(`.ant-picker-dropdown.${id}-owner:visible`);
const cell = (page: Page, id: string, date: string) =>
  popup(page, id).locator(`td.ant-picker-cell[title="${date}"]`);

async function openPicker(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await nativeInput(side, id).click();
    await expect(popup(side, id)).toBeVisible();
  }
  await waitForPickerPopup(page, oracle, id);
}

async function valueIs(page: Page, oracle: Page, id: string, text: string) {
  for (const side of [page, oracle]) await expect(nativeInput(side, id)).toHaveValue(text);
}

async function choose(page: Page, oracle: Page, id: string, date: string) {
  for (const side of [page, oracle]) await cell(side, id, date).click();
}

async function settled(side: Page) {
  await expect
    .poll(() =>
      side.evaluate(
        () =>
          [...document.querySelectorAll(".ant-picker, .ant-picker-dropdown")]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
}

async function ime(side: Page, id: string, text: string) {
  await nativeInput(side, id).focus();
  const cdp = await side.context().newCDPSession(side);
  try {
    await cdp.send("Input.imeSetComposition", {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
    await cdp.send("Input.insertText", { text });
  } finally {
    await cdp.detach();
  }
  await expect(nativeInput(side, id)).toHaveValue(text);
}

test("DatePicker @smoke empty Now, strict input, native IME, clear and Ref callbacks", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic"),
    id = "dp-basic";
  try {
    await valueIs(page, oracle, id, "");
    await click(page, oracle, `${id}-focus`);
    for (const side of [page, oracle]) await expect(nativeInput(side, id)).toBeFocused();
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await nativeInput(side, id).fill("2026-11-18");
      await expect(cell(side, id, "2026-11-18")).toHaveClass(/ant-picker-cell-selected/);
      await nativeInput(side, id).press("Enter");
      await expect(popup(side, id)).toHaveCount(0);
    }
    await valueIs(page, oracle, id, "2026-11-18");
    for (const side of [page, oracle]) {
      await root(side, id).hover();
      await root(side, id).locator(".ant-picker-clear").click();
    }
    await valueIs(page, oracle, id, "");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await ime(side, id, "2026-11-19");
      await expect(cell(side, id, "2026-11-19")).toHaveClass(/ant-picker-cell-selected/);
      await nativeInput(side, id).press("Enter");
    }
    await valueIs(page, oracle, id, "2026-11-19");
    await click(page, oracle, `${id}-blur`);
    for (const side of [page, oracle]) await expect(nativeInput(side, id)).not.toBeFocused();
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    const view = await presentation(page, oracle, id, "basic-final");
    expect(view.actual, "DatePicker full native input and popup presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker limits, strict alternate formats, confirmation and controlled proposals", async ({
  page,
}) => {
  const run = await open(page, "limits"),
    oracle = await native(page, "limits"),
    id = "dp-limits";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await valueIs(page, oracle, id, "2026/11/12");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await expect(cell(side, id, "2026-11-04")).toHaveClass(/ant-picker-cell-disabled/);
      await expect(cell(side, id, "2026-11-15")).toHaveClass(/ant-picker-cell-disabled/);
      await expect(popup(side, id).locator(".ant-picker-header-prev-btn")).toBeDisabled();
    }
    await choose(page, oracle, id, "2026-11-14");
    for (const side of [page, oracle]) {
      await expect(popup(side, id)).toBeVisible();
      await popup(side, id).locator("button.ant-picker-ok").click();
      await expect(popup(side, id)).toHaveCount(0);
    }
    await valueIs(page, oracle, id, "2026/11/14");
    for (const side of [page, oracle]) {
      await nativeInput(side, id).fill("2026/02/30");
      await nativeInput(side, id).press("Tab");
      await expect(nativeInput(side, id)).toHaveValue("2026/02/30");
      await expect(root(side, id)).toHaveClass(/ant-picker-invalid/);
    }
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await nativeInput(side, id).fill("2026-11-22");
      await expect(cell(side, id, "2026-11-22")).toHaveClass(/ant-picker-cell-selected/);
      await popup(side, id).locator("button.ant-picker-ok").click();
    }
    await valueIs(page, oracle, id, "2026/11/22");
    await openPicker(page, oracle, `${id}-controlled`);
    await choose(page, oracle, `${id}-controlled`, "2026-11-17");
    await valueIs(page, oracle, `${id}-controlled`, "2026-11-12");
    await openPicker(page, oracle, `${id}-controlled`);
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    await settlePickerPresentation(page, oracle);
    const view = await presentation(page, oracle, id, "limits-final");
    expect(view.actual, "DatePicker complete constrained and controlled presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker continuous Go cells/footer, Provider aliases, popup dictionary and zIndex", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content"),
    id = "dp-content";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await expect(root(side, id)).toHaveClass(/ant-picker-rtl/);
      for (const name of ["provider-popup", "local-popup", "chosen-popup"])
        await expect(popup(side, id)).toHaveClass(new RegExp(name));
      await expect(popup(side, id)).not.toHaveClass(/ignored-popup/);
      await expect(popup(side, id)).toHaveCSS("border-top-width", "0px");
      await expect(popup(side, id)).toHaveCSS("color", "rgb(90, 60, 30)");
      await expect(popup(side, id)).toHaveCSS("z-index", "1357");
      await popup(side, id).locator('[data-dp-draft="footer"]').fill("Footer edited");
      await cell(side, id, "2026-11-12").locator('[data-dp-draft="cell"]').fill("Cell edited");
      await popup(side, id).locator(".ant-picker-header-next-btn").click();
      await expect(cell(side, id, "2026-12-12")).toBeVisible();
      await expect(popup(side, id).locator('[data-dp-draft="footer"]')).toHaveValue(
        "Footer edited",
      );
      await expect(cell(side, id, "2026-12-12").locator('[data-dp-draft="cell"]')).toHaveValue(
        "Cell seed",
      );
      // November is prepared during SSR. Navigate again to exercise a
      // second Go query without relying on a redundant hydration request.
      await popup(side, id).locator(".ant-picker-header-next-btn").click();
      await expect(cell(side, id, "2027-01-12").locator('[data-dp-draft="cell"]')).toHaveValue(
        "Cell seed",
      );
      await expect(popup(side, id).locator('[data-dp-draft="footer"]')).toHaveValue(
        "Footer edited",
      );
    }
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) => entry.path === "/actions/datepicker/content/render" && entry.finished,
          ).length,
      )
      .toBeGreaterThanOrEqual(2);
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    const view = await presentation(page, oracle, id, "content-final");
    expect(view.actual, "DatePicker complete Go content and local Provider presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("DatePicker Form date normalization, typed submit, Region draft and portal removal", async ({
  page,
}) => {
  const run = await open(page, "form-region"),
    oracle = await native(page, "form-region"),
    id = "dp-form-region";
  try {
    await alignAuditViewport(page, oracle, "#datepicker-audit-host");
    await valueIs(page, oracle, id, "");
    await openPicker(page, oracle, id);
    await choose(page, oracle, id, "2026-11-14");
    await valueIs(page, oracle, id, "2026-11-16");
    await click(page, oracle, `${id}-submit`);
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) => entry.name === "finish" && entry.finished && entry.status === 200,
          ).length,
      )
      .toBe(1);
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) await nativeInput(side, id).fill("2026-11-");
    await click(page, oracle, `${id}-refresh`);
    for (const side of [page, oracle])
      await expect(side.locator(`#${id}-revision`)).toHaveText("1");
    await valueIs(page, oracle, id, "2026-11-");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await nativeInput(side, id).fill("2026-11-16");
      await nativeInput(side, id).press("Enter");
    }
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) await settled(side);
    await settlePickerPresentation(page, oracle);
    const view = await presentation(page, oracle, id, "form-region-before-remove");
    await removeOpenPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toBeVisible();
      await expect(root(side, id)).toHaveCount(0);
      await expect(side.locator(".ant-picker-dropdown")).toHaveCount(0);
      await expect(side.locator('[data-dp-draft="footer"]')).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(
      view.actual,
      "DatePicker complete Form and open Region presentation before removal",
    ).toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Showcase date-picker resizes each field without remounting", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/date-picker?example=date-picker-demo-size",
  );
  const stage = page.locator(".demo-stage");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const input = await stage.locator("input:visible").first().elementHandle();
  await stage.getByText("large", { exact: true }).click();
  await expect(stage.locator(".ant-picker-large")).toHaveCount(4);
  await stage.getByText("small", { exact: true }).click();
  await expect(stage.locator(".ant-picker-small")).toHaveCount(4);
  await expect(stage.locator(".ant-picker-large")).toHaveCount(0);
  expect(await input?.evaluate((n) => n.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});
