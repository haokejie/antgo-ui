import { expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

const popup = (page: Page, id: string) =>
  page.locator(`[data-antgo-datepicker-popup="${id}-root"]:visible`);
const datePage = "/components/date-picker?fixtures=1&example=datepicker-display";

test("DatePicker shows selectable week numbers, custom navigation and persistent input", async ({
  page,
}) => {
  const health = await openComponent(page, datePage);
  const input = page.locator("#date-display"),
    panel = popup(page, "date-display");
  // Keep both the trigger and the changing panel below the sticky page header.
  await input.evaluate((node) =>
    window.scrollBy({ top: node.getBoundingClientRect().top - 140, behavior: "instant" }),
  );
  await input.click();
  await expect(panel.locator("thead th")).toHaveCount(8);
  await expect(panel.locator(".ant-picker-cell-week")).toHaveCount(6);
  await expect(panel.locator("[data-antgo-datepicker-header-label=empty]")).toHaveCSS(
    "opacity",
    "0",
  );
  const date = panel.locator('td[title="2026-11-18"]');
  await date.hover();
  await expect(input).toHaveValue("2026-11-12");
  await date.click();
  await expect(input).toHaveValue("2026-11-18");
  await input.click();
  const prev = panel.locator('[data-antgo-datepicker-header="prev"]'),
    next = panel.locator('[data-antgo-datepicker-header="next"]');
  await expect(prev).toHaveText("前月");
  await expect(next).toHaveText("后月");
  await expect(
    panel.locator('[data-antgo-datepicker-header="superPrev"] svg[data-icon="double-left"]'),
  ).toHaveCount(1);
  await expect(
    panel.locator('[data-antgo-datepicker-header="superNext"] svg[data-icon="double-right"]'),
  ).toHaveCount(1);
  await next.click();
  await expect(panel.locator('td[title="2026-12-15"]')).toBeVisible();
  await prev.click();
  await panel.locator(".ant-picker-year-btn").click();
  await expect(panel.locator(".ant-picker-year-panel")).toBeVisible();
  await panel.getByText("2026", { exact: true }).click();
  if (await panel.locator(".ant-picker-month-panel").count())
    await panel.locator("td.ant-picker-cell").nth(10).click();
  await expect(prev).toHaveText("前月");
  const week = panel.locator(".ant-picker-cell-week").nth(2);
  const civil = await week.evaluate(
    (node) => JSON.parse(node.getAttribute("data-antgo-datepicker-value") ?? "").civil,
  );
  await week.click();
  await expect(input).toHaveValue(
    [civil.year, civil.month, civil.day].map((v) => String(v).padStart(2, "0")).join("-"),
  );
  await page.locator("#date-week").click();
  const weekPicker = popup(page, "date-week");
  await expect(weekPicker.locator(".ant-picker-week-panel")).toBeVisible();
  await expect(weekPicker.locator("thead th")).toHaveCount(7);
  await expect(weekPicker.locator(".ant-picker-cell-week")).toHaveCount(0);
  await health();
});

test("DatePicker range and multiple keep the week column independent of input preview", async ({
  page,
}) => {
  const health = await openComponent(page, datePage);
  const start = page.locator("#date-range-display-start"),
    panel = popup(page, "date-range-display");
  await start.click();
  await expect(panel.locator(".ant-picker-cell-week")).toHaveCount(12);
  await expect(panel.locator("thead th")).toHaveCount(16);
  await expect(
    panel.locator('[data-antgo-datepicker-header="next"] svg[data-icon="right"]'),
  ).toHaveCount(2);
  const date = panel.locator('td[title="2026-11-17"]').first();
  await date.hover();
  await expect(start).toHaveValue("");
  await date.click();
  await expect(start).toHaveValue("2026-11-17");
  await panel.locator('td[title="2026-12-14"]').last().hover();
  await expect(page.locator("#date-range-display-end")).toHaveValue("");
  await panel.locator('td[title="2026-12-14"]').last().click();
  await expect(page.locator("#date-range-display-end")).toHaveValue("2026-12-14");
  await page.locator("#date-multiple-display-root").click();
  const multiple = popup(page, "date-multiple-display");
  await expect(multiple.locator(".ant-picker-cell-week")).toHaveCount(6);
  await multiple.locator('td[title="2026-11-18"]').click();
  await expect(page.locator("#date-multiple-display-root")).toContainText("2026-11-18");
  await health();
});

test("TimePicker single and range do not write hovered times into the inputs", async ({ page }) => {
  const health = await openComponent(
    page,
    "/components/time-picker?fixtures=1&example=timepicker-preview",
  );
  const single = page.locator("#time-preview");
  await single.click();
  const hour = popup(page, "time-preview").locator('ul[data-type="hour"] li[data-value="16"]');
  await hour.hover();
  await expect(single).toHaveValue("14:30:40");
  await hour.click();
  await expect(single).toHaveValue("16:30:40");
  await popup(page, "time-preview").locator("button.ant-picker-ok").click();
  const start = page.locator("#time-range-preview-start");
  await start.click();
  await popup(page, "time-range-preview")
    .locator('ul[data-type="hour"] li[data-value="14"]')
    .hover();
  await expect(start).toHaveValue("");
  await health();
});

test("Calendar and empty DatePicker cursors follow browser midnight after hydration", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-14T16:30:00Z"));
  const health = await openComponent(
    page,
    "/components/calendar?fixtures=1&example=calendar-clock",
  );
  await expect(page.locator("#calendar-browser .ant-picker-cell-today")).toHaveAttribute(
    "title",
    "2026-12-15",
  );
  await health();
  await page.goto("/components/date-picker?fixtures=1&example=datepicker-clock&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  for (const id of ["date-browser", "date-browser-range", "date-shanghai"]) {
    const input = page.locator(`#${id}${id.endsWith("-range") ? "-start" : ""}`);
    await input.click();
    const panel = popup(page, id);
    if (id === "date-shanghai") {
      await panel.locator('[data-antgo-part="datepicker-now"]').click();
      await expect(input).toHaveValue("2026-12-15");
    } else {
      await expect(panel.locator(".ant-picker-cell-today").first()).toHaveAttribute(
        "title",
        "2026-12-15",
      );
      await expect(input).toHaveValue("");
      await page.keyboard.press("Escape");
    }
  }
  await health();
});

test("TimePicker Now follows the IANA zone across a daylight saving change", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-03-08T06:59:00Z"));
  const health = await openComponent(
    page,
    "/components/time-picker?fixtures=1&example=timepicker-clock",
  );
  const input = page.locator("#time-new-york");
  const now = popup(page, "time-new-york").locator('[data-antgo-part="datepicker-now"]');
  await input.click();
  await now.click();
  await expect(input).toHaveValue("01:59:00");
  await page.clock.setFixedTime(new Date("2026-03-08T07:00:00Z"));
  await input.click();
  await now.click();
  await expect(input).toHaveValue("03:00:00");
  await health();
});
