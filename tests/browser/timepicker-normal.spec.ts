import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type HTTPEntry = {
  method: string;
  path: string;
  resource: string;
  envelope?: Record<string, unknown>;
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
type Run = {
  errors: string[];
  ledger: HTTPEntry[];
  screens: string[];
  health: unknown[];
  completed: string[];
  build?: string;
};
type NormalWindow = Window & { timepickerNormal: { errors: string[]; csp: string[] } };
const runs = new WeakMap<Page, Run>();

test.use({ screenshot: "off", timezoneId: "UTC" });
test.afterEach(async ({ page }, info) => {
  const run = runs.get(page);
  if (!run) return;
  if (info.status !== info.expectedStatus && !page.isClosed()) {
    const filename = info.outputPath("normal-failure.png");
    await page.screenshot({ path: filename, caret: "initial" });
    run.screens.push(filename);
  }
  await writeFile(
    info.outputPath("timepicker-normal.json"),
    JSON.stringify(
      {
        kind: "development-normal-demonstrations",
        browser: "Browser plugin not available; repository headless Playwright",
        scope: "TimePicker six normal scenes and DatePicker showTime only; not audit acceptance",
        status: info.status,
        ...run,
      },
      null,
      2,
    ),
  );
});

async function observe(page: Page) {
  const run: Run = { errors: [], ledger: [], screens: [], health: [], completed: [] };
  runs.set(page, run);
  const entries = new WeakMap<object, HTTPEntry>();
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    const entry: HTTPEntry = {
      method: request.method(),
      path: new URL(request.url()).pathname,
      resource: request.resourceType(),
      finished: false,
    };
    if (request.method() === "POST") entry.envelope = request.postDataJSON();
    entries.set(request, entry);
    run.ledger.push(entry);
  });
  page.on("response", async (response) => {
    const entry = entries.get(response.request());
    if (!entry) throw Error("missing normal HTTP entry");
    entry.status = response.status();
    if (entry.method === "POST") {
      try {
        entry.body = (await response.body()).toString();
      } catch (error) {
        entry.failure = String(error);
      }
    }
  });
  page.on("requestfinished", (request) => {
    const entry = entries.get(request);
    if (entry) entry.finished = true;
  });
  page.on("requestfailed", (request) => {
    const entry = entries.get(request);
    if (entry) entry.failure = request.failure()?.errorText ?? "unknown network failure";
  });
  await page.addInitScript(() => {
    const state = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as NormalWindow).timepickerNormal = state;
    document.addEventListener("antgo:error", (event) =>
      state.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      state.csp.push(event.violatedDirective),
    );
  });
  await page.clock.setFixedTime(new Date("2026-11-12T12:34:56.000Z"));
  return run;
}
async function openPage(page: Page, route: string, anchor: string, run: Run) {
  const response = await page.goto(`${route}?csp=strict&fixtures=1#${anchor}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const build = await page
    .locator("#antgo-config")
    .evaluate((node) => JSON.parse(node.textContent ?? "{}").build as string);
  expect(build).toBeTruthy();
  if (process.env.ANTGO_TIMEPICKER_BUILD) expect(build).toBe(process.env.ANTGO_TIMEPICKER_BUILD);
  if (run.build) expect(build).toBe(run.build);
  run.build = build;
}
const input = (page: Page, id: string) => page.locator(`#${id}`);
const root = (page: Page, id: string) => page.locator(`#${id}-root`);
const popup = (page: Page, id: string) =>
  page.locator(`[data-antgo-datepicker-popup="${id}-root"]:visible`);
const unit = (page: Page, id: string, column: string, value: number | string) =>
  popup(page, id).locator(`ul[data-type="${column}"] > li[data-value="${value}"]`);
async function activate(locator: ReturnType<Page["locator"]>, mobile: boolean) {
  if (mobile) await locator.tap();
  else {
    await locator.click();
    await locator.page().mouse.move(10, 10);
  }
}
async function selectUnit(
  page: Page,
  id: string,
  column: string,
  value: number | string,
  mobile: boolean,
) {
  const target = unit(page, id, column, value);
  const directTap = mobile && page.context().browser()?.browserType().name() === "firefox";
  if (directTap) {
    // Firefox can move the document between touchend and click when Playwright
    // scrolls an offscreen item into view. Scroll only the time column.
    await expect
      .poll(() =>
        target.evaluate((node) => {
          const column = node.parentElement;
          if (!column) throw Error("Time cell has no column");
          const first = column.querySelector<HTMLElement>("li");
          const selected = column.querySelector<HTMLElement>(
            ".ant-picker-time-panel-cell-selected",
          );
          return (
            !!first && (!selected || column.scrollTop === selected.offsetTop - first.offsetTop)
          );
        }),
      )
      .toBe(true);
    const point = await target.evaluate((node) => {
      const column = node.parentElement;
      if (!column) throw Error("Time cell has no column");
      const bounds = column.getBoundingClientRect();
      const before = node.getBoundingClientRect();
      if (before.top < bounds.top || before.bottom > bounds.bottom)
        column.scrollTop += before.top - bounds.top - (bounds.height - before.height) / 2;
      const box = node.getBoundingClientRect();
      const x = box.left + box.width / 2,
        y = box.top + box.height / 2;
      if (!node.contains(document.elementFromPoint(x, y))) throw Error("Time cell is obscured");
      return { x, y };
    });
    await page.touchscreen.tap(point.x, point.y);
  } else await activate(target, mobile);
  await expect(target).toHaveClass(/ant-picker-time-panel-cell-selected/);
  if (directTap) await page.mouse.move(10, 10);
}
async function openPicker(page: Page, id: string, mobile: boolean) {
  if (mobile)
    await input(page, id).evaluate((node) =>
      node.scrollIntoView({ block: "center", behavior: "instant" }),
    );
  await activate(input(page, id), mobile);
  await expect(popup(page, id)).toBeVisible();
  await expect(page.locator("[data-antgo-datepicker-popup]:visible")).toHaveCount(1);
  await expect(popup(page, id)).toBeInViewport();
  await expect(popup(page, id)).not.toHaveClass(/-slide-up-(appear|enter|leave)/);
  await expect(popup(page, id)).toHaveCSS("transform", "none");
}
async function confirm(page: Page, id: string, mobile: boolean) {
  await activate(popup(page, id).locator("button.ant-picker-ok"), mobile);
  await expect(popup(page, id)).toHaveCount(0);
}
function lastPost(run: Run, path: string) {
  const entry = [...run.ledger]
    .reverse()
    .find((entry) => entry.method === "POST" && entry.path === path);
  if (!entry?.envelope) throw Error(`missing typed normal request: ${path}`);
  return entry.envelope.data as Record<string, unknown>;
}
function localValue(
  value: unknown,
  day: number,
  hour: number,
  minute: number,
  second: number,
  millisecond = 0,
) {
  expect(value).toEqual({
    kind: "local-datetime",
    civil: { year: 2026, month: 11, day, hour, minute, second, millisecond },
  });
}
async function screenshot(page: Page, run: Run, name: string) {
  const columns = page.locator("[data-antgo-datepicker-popup]:visible ul[data-type]");
  await expect
    .poll(() =>
      columns.evaluateAll(
        (nodes) =>
          nodes.length > 0 &&
          nodes.every((column) => {
            const first = column.querySelector<HTMLElement>("li");
            const selected = column.querySelector<HTMLElement>(
              ".ant-picker-time-panel-cell-selected",
            );
            return (
              !!first && !!selected && column.scrollTop === selected.offsetTop - first.offsetTop
            );
          }),
      ),
    )
    .toBe(true);
  const filename = test.info().outputPath(`${name}.png`);
  await page.screenshot({ path: filename, caret: "initial" });
  run.screens.push(filename);
}
async function health(page: Page, run: Run) {
  await expect
    .poll(() =>
      run.ledger.every(
        (entry) => entry.finished && (entry.method !== "POST" || entry.body !== undefined),
      ),
    )
    .toBe(true);
  for (const entry of run.ledger) {
    expect(entry.failure, entry.path).toBeUndefined();
    expect(entry.status, entry.path).toBeGreaterThanOrEqual(200);
    expect(entry.status, entry.path).toBeLessThan(400);
    if (entry.method !== "POST") continue;
    expect(entry.status).toBe(200);
    const body = JSON.parse(entry.body as string);
    expect(body.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[key], `${entry.path}:${key}`).toEqual(entry.envelope?.[key]);
  }
  expect(run.errors).toEqual([]);
  const metrics = await page.evaluate(() => {
    const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
      counts = new Map<string, number>();
    for (const node of document.querySelectorAll<HTMLElement>("[id]"))
      if (node.id) counts.set(node.id, (counts.get(node.id) ?? 0) + 1);
    return {
      audit: (window as unknown as NormalWindow).timepickerNormal,
      inline: document.querySelectorAll("[style]").length,
      nonce:
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (style) => style.nonce === config.nonce && style.sheet !== null && style.isConnected,
        ),
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      duplicates: [...counts].filter(([, count]) => count > 1),
    };
  });
  expect(metrics.audit).toEqual({ errors: [], csp: [] });
  expect(metrics.inline).toBe(0);
  expect(metrics.nonce).toBe(true);
  expect(metrics.duplicates).toEqual([]);
  expect(metrics.scroll).toBe(metrics.width);
  run.health.push(metrics);
}
async function scrollSurface(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  dx: number,
  dy: number,
) {
  const box = await locator.boundingBox();
  if (!box) throw Error("missing real scroll surface");
  if (page.context().browser()?.browserType().name() === "firefox") {
    await locator.hover();
    await page.mouse.wheel(-dx, -dy);
    return;
  }
  const x = box.x + box.width / 2 - dx / 2,
    y = box.y + box.height / 2 - dy / 2;
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (let step = 1; step <= 5; step++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + (dx * step) / 5, y: y + (dy * step) / 5, id: 1 }],
      });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  const mobile = viewport.width === 390;
  test.describe(`TimePicker normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile });
    test("six Go demonstrations and DatePicker showTime keep typed state, real input and clean ownership", async ({
      page,
    }) => {
      test.setTimeout(45_000);
      const run = await observe(page);
      await openPage(page, "/components/time-picker", "timepicker-basic", run);
      const basic = "timepicker-normal-basic",
        result = page.locator("#timepicker-normal-result");
      await expect(input(page, basic)).toHaveValue("");
      await openPicker(page, basic, mobile);
      await input(page, basic).fill("09:20:30");
      await expect(result).toHaveValue("尚未选择");
      for (const [column, value] of [
        ["hour", 10],
        ["minute", 25],
        ["second", 35],
      ] as const)
        await selectUnit(page, basic, column, value, mobile);
      await expect(input(page, basic)).toHaveValue("10:25:35");
      await expect(result).toHaveValue("尚未选择");
      await confirm(page, basic, mobile);
      await expect(result).toHaveValue("2026-11-12 10:25:35.000");
      localValue(lastPost(run, "/events/timepicker/normal/change").value, 12, 10, 25, 35);
      await input(page, basic).hover();
      await activate(root(page, basic).locator(".ant-picker-clear"), mobile);
      await expect(result).toHaveValue("尚未选择");
      expect(lastPost(run, "/events/timepicker/normal/change").value).toEqual({ kind: "null" });
      run.completed.push("basic typed input, column confirmation and nullable clear");

      const twelve = "timepicker-normal-twelve",
        precise = "timepicker-normal-precise";
      await expect(input(page, twelve)).toHaveValue("02:30 下午");
      await openPicker(page, twelve, mobile);
      await selectUnit(page, twelve, "meridiem", "am", mobile);
      await selectUnit(page, twelve, "hour", 9, mobile);
      await selectUnit(page, twelve, "minute", 15, mobile);
      await confirm(page, twelve, mobile);
      await expect(input(page, twelve)).toHaveValue("09:15 上午");
      await openPicker(page, precise, mobile);
      await selectUnit(page, precise, "millisecond", 700, mobile);
      await selectUnit(page, precise, "second", 45, mobile);
      await expect(input(page, precise)).toHaveValue("14:30:45.700");
      await screenshot(page, run, `columns-${viewport.width}`);
      await confirm(page, precise, mobile);
      run.completed.push("12-hour meridiem and visible millisecond columns");

      const disabled = "timepicker-normal-disabled",
        readonly = "timepicker-normal-readonly";
      await openPicker(page, disabled, mobile);
      await expect(unit(page, disabled, "hour", 0)).toHaveCount(0);
      await expect(unit(page, disabled, "minute", 15)).toHaveCount(0);
      await selectUnit(page, disabled, "hour", 10, mobile);
      await selectUnit(page, disabled, "minute", 15, mobile);
      await confirm(page, disabled, mobile);
      await expect(input(page, disabled)).toHaveValue("10:15");
      await expect(input(page, readonly)).toHaveAttribute("readonly", "");
      await expect(root(page, readonly).locator(".ant-picker-clear")).toHaveCount(0);
      await openPicker(page, readonly, mobile);
      await selectUnit(page, readonly, "hour", 16, mobile);
      await selectUnit(page, readonly, "minute", 45, mobile);
      await confirm(page, readonly, mobile);
      await expect(input(page, readonly)).toHaveValue("16:45:40");
      run.completed.push("dependent disabled options and readonly panel selection");

      const scroll = "timepicker-normal-scroll";
      await openPicker(page, scroll, mobile);
      await expect(popup(page, scroll).locator(".ant-picker-ok")).toHaveCount(0);
      const minutes = popup(page, scroll).locator('ul[data-type="minute"]');
      await expect
        .poll(() =>
          minutes.evaluate((node) => {
            const selected = node.querySelector<HTMLElement>('li[data-value="30"]'),
              first = node.querySelector<HTMLElement>("li");
            return !!selected && !!first && node.scrollTop === selected.offsetTop - first.offsetTop;
          }),
        )
        .toBe(true);
      if (mobile) await scrollSurface(page, minutes, 0, -90);
      else {
        await minutes.hover();
        await page.mouse.wheel(0, 112);
      }
      await expect
        .poll(() =>
          minutes.locator("li.ant-picker-time-panel-cell-selected").getAttribute("data-value"),
        )
        .not.toBe("30");
      await page.mouse.move(10, 10);
      await expect(input(page, scroll)).not.toHaveValue("14:30:40");
      const changed = await input(page, scroll).inputValue();
      expect(changed).toMatch(/^14:\d{2}:40$/);
      await input(page, scroll).press("Enter");
      await expect(result).toHaveValue(`2026-11-12 ${changed}.200`);
      run.completed.push("real wheel/touch scroll and keyboard commit");

      const content = "timepicker-normal-content";
      await openPicker(page, content, mobile);
      await expect(root(page, content)).toHaveClass(/ant-picker-rtl/);
      await expect(root(page, content)).toHaveClass(/ant-picker-filled/);
      await expect(popup(page, content)).toHaveClass(/timepicker-demo-popup/);
      await expect(popup(page, content)).toHaveCSS("color", "rgb(30, 60, 90)");
      await expect(popup(page, content).getByLabel("建议时段")).toHaveCount(1);
      const note = popup(page, content).getByLabel("时间面板备注");
      await expect(note).toHaveValue("Go 时间备注");
      await note.fill("会前准备");
      const renders = () =>
        run.ledger.filter(
          (entry) => entry.path === "/actions/timepicker/normal/render" && entry.finished,
        ).length;
      const before = renders();
      await selectUnit(page, content, "hour", 15, mobile);
      await expect.poll(renders).toBeGreaterThan(before);
      await expect(popup(page, content).getByLabel("时间面板备注")).toHaveValue("会前准备");
      await expect(input(page, content)).toHaveValue("15:30");
      await screenshot(page, run, `go-content-${viewport.width}`);
      await confirm(page, content, mobile);
      run.completed.push("Go renderer, footer draft and local RTL Provider");

      const field = "timepicker-normal-form-field";
      await activate(page.locator("#timepicker-normal-form-submit"), mobile);
      await expect(page.locator("#timepicker-form .ant-form-item-explain-error")).toContainText(
        "请选择会议时间",
      );
      await openPicker(page, field, mobile);
      await input(page, field).fill("08:45:10");
      await confirm(page, field, mobile);
      await activate(page.locator("#timepicker-normal-form-submit"), mobile);
      await expect(page.locator("#timepicker-normal-form-output")).toHaveText(
        "已提交：2026-11-12 08:45:10.000 · local-datetime",
      );
      localValue(
        (lastPost(run, "/actions/timepicker/normal/form-finish").values as Record<string, unknown>)
          .meeting,
        12,
        8,
        45,
        10,
      );
      // Keep room below the field for the popup. Otherwise it can flip above
      // and cover the refresh button while the pointer is going down.
      await input(page, field).evaluate((node) =>
        node.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await input(page, field).fill("保留草稿");
      await expect(input(page, field)).toHaveValue("保留草稿");
      await activate(page.locator("#timepicker-normal-form-refresh"), mobile);
      await expect(page.locator("#timepicker-normal-form-revision")).toHaveText("内容版本：1");
      await expect(input(page, field)).toHaveValue("保留草稿");
      await activate(page.locator("#timepicker-normal-form-reset"), mobile);
      await expect(input(page, field)).toHaveValue("");
      await openPicker(page, field, mobile);
      await activate(page.locator("#timepicker-normal-form-remove"), mobile);
      await expect(page.locator("#timepicker-normal-form-removed")).toBeVisible();
      await expect(root(page, field)).toHaveCount(0);
      await expect(page.locator(`[data-antgo-datepicker-popup="${field}-root"]`)).toHaveCount(0);
      run.completed.push("typed Form submit, same-identity Region draft/reset/removal");
      await health(page, run);

      await openPage(page, "/components/date-picker", "datepicker-time", run);
      const datetime = "datepicker-normal-datetime";
      await openPicker(page, datetime, mobile);
      await activate(popup(page, datetime).locator('td[title="2026-11-18"]'), mobile);
      const surface = popup(page, datetime).locator(".ant-picker-panel-container");
      if (mobile) {
        // The seconds column is offscreen in the two-panel layout. Scroll the
        // panel itself before tapping, so the document stays under the popup.
        await scrollSurface(page, surface, -210, 0);
        await expect(popup(page, datetime).locator('ul[data-type="second"]')).toBeInViewport();
      }
      for (const [column, value] of [
        ["hour", 16],
        ["minute", 45],
        ["second", 20],
      ] as const)
        await selectUnit(page, datetime, column, value, mobile);
      await expect(input(page, datetime)).toHaveValue("2026-11-18 16:45:20");
      if (mobile) {
        await scrollSurface(page, surface, 210, 0);
        await expect.poll(() => surface.evaluate((node) => node.scrollLeft)).toBe(0);
      }
      const nextDate = popup(page, datetime).locator('td[title="2026-11-19"]');
      await activate(nextDate, mobile);
      await expect(nextDate).toHaveClass(/ant-picker-cell-selected/);
      // Move away from the calendar to end the hover preview.
      await page.mouse.move(10, 10);
      await expect(input(page, datetime)).toHaveValue("2026-11-19 16:45:20");
      if (mobile) {
        await scrollSurface(page, surface, -150, 0);
        await expect.poll(() => surface.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
        await page.mouse.move(10, 10);
        await expect(input(page, datetime)).toHaveValue("2026-11-19 16:45:20");
      }
      await screenshot(page, run, `showtime-${viewport.width}`);
      await confirm(page, datetime, mobile);
      await expect(page.locator("#datepicker-normal-datetime-result")).toHaveValue(
        "2026-11-19 16:45:20.000",
      );
      localValue(lastPost(run, "/events/datepicker/normal/datetime").value, 19, 16, 45, 20);
      run.completed.push("DatePicker showTime preserves clock across date selection");
      await health(page, run);
    });
  });
}

// Exercise real gutter space even on hosts that default to overlay scrollbars.
const scrollbarTest = test.extend({
  launchOptions: async ({ browserName, launchOptions }, use) => {
    if (browserName !== "chromium") return use(launchOptions);
    await use({
      ...launchOptions,
      ignoreDefaultArgs: ["--hide-scrollbars"],
      args: [
        ...(launchOptions.args ?? []),
        "--disable-features=OverlayScrollbar,FluentOverlayScrollbar",
      ],
    });
  },
});

scrollbarTest(
  "TimePicker keeps the selected time and both rounded edges clear of scrollbars",
  async ({ page, browserName }) => {
    const run = await observe(page);
    const id = "timepicker-normal-twelve";
    await openPage(page, "/components/time-picker", "timepicker-columns", run);
    await expect(input(page, id)).toHaveValue("02:30 下午");
    await openPicker(page, id, false);
    const cells = popup(page, id).locator(".ant-picker-time-panel-cell-selected");
    await expect(cells).toHaveText(["02", "30", "下午"]);
    await expect
      .poll(() =>
        cells.evaluateAll(
          (items, engine) =>
            items.map((item) => {
              const column = item.parentElement;
              const inner = item.firstElementChild;
              if (!column || !inner) throw Error("missing time column or cell");
              const box = inner.getBoundingClientRect();
              const row = item.getBoundingClientRect();
              const text = document.createRange();
              text.selectNodeContents(inner);
              const label = text.getBoundingClientRect();
              const style = getComputedStyle(inner);
              const rounded = Number.parseFloat(style.borderRadius) > 0;
              if (!rounded || label.left < box.left || label.right > box.right) return false;
              if (engine === "chromium" && column.offsetWidth - column.clientWidth <= 1)
                return false;
              if (style.paddingInlineStart !== "0px" || style.textAlign !== "center") return false;
              return (
                box.left === row.left &&
                box.right === row.right &&
                Math.abs(label.left + label.right - box.left - box.right) <= 1
              );
            }),
          browserName,
        ),
      )
      .toEqual([true, true, true]);
    await selectUnit(page, id, "minute", 45, false);
    await confirm(page, id, false);
    await expect(input(page, id)).toHaveValue("02:45 下午");
    await health(page, run);
  },
);

test("keyboard navigates available minutes, wraps and commits through the native footer buttons", async ({
  page,
}) => {
  const run = await observe(page);
  const id = "timepicker-normal-disabled";
  await openPage(page, "/components/time-picker", "timepicker-disabled", run);
  await openPicker(page, id, false);
  const panel = popup(page, id);
  const minutes = panel.getByRole("listbox", { name: "选择分", exact: true });
  const half = minutes.locator('[data-value="30"]');
  const whole = minutes.locator('[data-value="0"]');
  await expect(minutes.getByRole("option")).toHaveCount(2);
  await expect(half).toHaveAttribute("aria-selected", "true");
  await expect(half).toHaveAttribute("tabindex", "0");
  await expect(whole).toHaveAttribute("aria-disabled", "false");
  await expect(whole).toHaveAccessibleName(/0.*分钟/);
  await half.focus();
  await page.keyboard.press("ArrowDown");
  await expect(whole).toBeFocused();
  await expect(whole).toHaveAttribute("tabindex", "0");
  await expect(half).toHaveAttribute("tabindex", "-1");
  await expect(half).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await expect(half).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(whole).toHaveAttribute("aria-selected", "true");
  await expect(panel.locator("button.ant-picker-now")).toHaveAttribute("type", "button");
  const ok = panel.locator("button.ant-picker-ok");
  await expect(ok).toHaveAttribute("type", "button");
  await ok.press("Enter");
  await expect(panel).toHaveCount(0);
  await expect(input(page, id)).toHaveValue("14:00");
  await health(page, run);
});
