import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Entry = {
  path: string;
  envelope: Record<string, unknown>;
  status?: number;
  finished: boolean;
  failure?: string;
  body?: Record<string, unknown>;
};
type Health = { errors: string[]; csp: string[]; complete: string[] };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
const root = (page: Page, name: string) => page.locator(`#datepicker-period-${name}-root`);
const input = (page: Page, name: string, index: number) =>
  root(page, name).locator(".ant-picker-input input").nth(index);
const popup = (page: Page, name: string) =>
  page.locator(`[data-antgo-datepicker-popup="datepicker-period-${name}-root"]:visible`);

async function open(page: Page, profile: string) {
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>();
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (request.method() !== "POST") return;
    const entry: Entry = {
      path: new URL(request.url()).pathname,
      envelope: request.postDataJSON(),
      finished: false,
    };
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = requests.get(response.request());
    if (entry) entry.status = response.status();
  });
  page.on("requestfailed", (request) => {
    const entry = requests.get(request);
    if (entry) entry.failure = request.failure()?.errorText;
  });
  page.on("requestfinished", (request) => {
    const entry = requests.get(request);
    if (!entry) return;
    jobs.push(
      (async () => {
        const response = await request.response();
        if (!response) throw Error("DatePicker period response missing");
        if (response.ok()) entry.body = await response.json();
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { datepickerPeriodHealth: health });
    document.addEventListener("antgo:error", (event) => {
      const error = (event as CustomEvent).detail;
      health.errors.push(error instanceof Error ? (error.stack ?? error.message) : String(error));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/date-picker?periods=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("h1")).toContainText("DatePicker");
  const identity = await page.locator("#antgo-config").evaluate((node) => {
    const c = JSON.parse(node.textContent ?? "{}");
    return { build: c.build, protocol: c.protocol };
  });
  const run = { entries, errors, jobs, identity };
  runs.set(page, run);
  return run;
}

async function healthy(page: Page, run: Run) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.jobs);
  for (const entry of run.entries) {
    expect(entry.failure, entry.path).toBeUndefined();
    expect(entry.status, entry.path).toBe(200);
    expect(entry.body?.outcome, entry.path).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[key], `${entry.path}:${key}`).toEqual(entry.envelope[key]);
    await expect
      .poll(() =>
        page.evaluate(
          (request) =>
            (
              window as unknown as { datepickerPeriodHealth: Health }
            ).datepickerPeriodHealth.complete.includes(request),
          String(entry.envelope.request),
        ),
      )
      .toBe(true);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { datepickerPeriodHealth: Health }).datepickerPeriodHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  const layout = await page.evaluate(() => ({
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    ids: [...document.querySelectorAll("[id]")].map((node) => node.id),
    nonce: document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce,
    styles: [...document.querySelectorAll<HTMLStyleElement>("style")].map((node) => ({
      nonce: node.nonce,
      sheet: !!node.sheet,
    })),
  }));
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.width);
  expect(new Set(layout.ids).size).toBe(layout.ids.length);
  expect(layout.nonce).toBeTruthy();
  expect(layout.styles.every((style) => style.nonce === layout.nonce && style.sheet)).toBe(true);
}

async function capture(page: Page, scene: string, name: string) {
  await page
    .locator(`#datepicker-period-${scene}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.mouse.move(2, 2);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-picker,.ant-picker-dropdown")]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), caret: "initial" });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { datepickerPeriodHealth: Health }).datepickerPeriodHealth,
  );
  await writeFile(
    test.info().outputPath("datepicker-period-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

const tags = (page: Page, name: string) =>
  root(page, name).locator(".ant-picker-selection-item-content");
const cell = (page: Page, name: string, title: string) =>
  popup(page, name).locator(`td.ant-picker-cell.ant-picker-cell-in-view[title="${title}"]`);
const periods = [
  { name: "month", first: "2026-09", second: "2026-03", start: "2026-03", end: "2026-09" },
  { name: "quarter", first: "2026-Q3", second: "2026-Q1", start: "2026-Q1", end: "2026-Q3" },
  { name: "year", first: "2028", second: "2027", start: "2027", end: "2028" },
  { name: "week", first: "2026-11-27", second: "2026-11-13", start: "2026-46周", end: "2026-48周" },
];

for (const width of [1440, 390]) {
  test.describe(`DatePicker period Range ${width}`, () => {
    const mobile = width === 390;
    test.use({
      viewport: { width, height: mobile ? 844 : 1050 },
      hasTouch: mobile,
      isMobile: mobile,
      timezoneId: "UTC",
    });
    test("four range grains sort, display original dual panels and clear atomic pairs", async ({
      page,
    }) => {
      const run = await open(page, "range");
      const activate = async (locator: ReturnType<Page["locator"]>) =>
        mobile ? locator.tap() : locator.click();
      for (const period of periods) {
        const name = `range-${period.name}`;
        await activate(input(page, name, 0));
        await expect(popup(page, name).locator(".ant-picker-panel")).toHaveCount(2);
        await activate(cell(page, name, period.first));
        await activate(input(page, name, 1));
        await activate(cell(page, name, period.second));
        await expect(popup(page, name)).toHaveCount(0);
        await expect(input(page, name, 0)).toHaveValue(period.start);
        await expect(input(page, name, 1)).toHaveValue(period.end);
        await expect(page.locator(`#datepicker-period-${name}-result`)).toHaveValue(
          new RegExp(`^${period.start} → ${period.end} · `),
        );
      }
      if (!mobile) {
        await input(page, "range-month", 0).fill("2026-02");
        await input(page, "range-month", 0).press("Enter");
        await input(page, "range-month", 1).fill("2026-05");
        await input(page, "range-month", 1).press("Enter");
        await expect(input(page, "range-month", 0)).toHaveValue("2026-02");
        await expect(input(page, "range-month", 1)).toHaveValue("2026-05");
        await expect(page.locator("#datepicker-period-range-month-result")).toHaveValue(
          /^2026-02 → 2026-05 · /,
        );
      }
      await activate(input(page, "range-week", 0));
      await expect(popup(page, "range-week").locator(".ant-picker-week-panel")).toHaveCount(2);
      await expect(popup(page, "range-week").locator("thead th")).toHaveCount(16);
      await healthy(page, run);
      await capture(page, "range", `period-range-${width}`);
      await activate(page.locator("h1"));
      for (const period of periods) {
        const name = `range-${period.name}`;
        if (mobile) {
          await input(page, name, 0).evaluate((node) => node.scrollIntoView({ block: "center" }));
          await activate(input(page, name, 0));
        } else await root(page, name).hover();
        await activate(root(page, name).locator('[data-antgo-part="datepicker-clear"]'));
        await expect(input(page, name, 0)).toHaveValue("");
        await expect(input(page, name, 1)).toHaveValue("");
        await expect(page.locator(`#datepicker-period-${name}-result`)).toHaveValue(
          "已清空（null）",
        );
      }
      await healthy(page, run);
    });
  });
}

for (const width of [1440, 390]) {
  test.describe(`DatePicker period Multiple ${width}`, () => {
    const mobile = width === 390;
    test.use({
      viewport: { width, height: mobile ? 844 : 1050 },
      hasTouch: mobile,
      isMobile: mobile,
      timezoneId: "UTC",
    });
    test("four multiple grains toggle periods, sort labels and remove tags", async ({ page }) => {
      const run = await open(page, "multiple");
      const activate = async (locator: ReturnType<Page["locator"]>) =>
        mobile ? locator.tap() : locator.click();
      for (const period of periods) {
        const name = `multiple-${period.name}`;
        await activate(root(page, name));
        await activate(cell(page, name, period.first));
        await activate(cell(page, name, period.second));
        await expect(tags(page, name)).toHaveText([period.start, period.end]);
        await activate(page.locator("h1"));
        await expect(page.locator(`#datepicker-period-${name}-result`)).toHaveValue(
          new RegExp(`^\\[${period.start}, ${period.end}\\] · `),
        );
        await activate(root(page, name).locator(".ant-picker-selection-item-remove").first());
        await expect(tags(page, name)).toHaveText([period.end]);
        await expect(page.locator(`#datepicker-period-${name}-result`)).toHaveValue(
          new RegExp(`^\\[${period.end}\\] · `),
        );
      }
      await activate(root(page, "multiple-week"));
      await expect(
        popup(page, "multiple-week").locator("tr.ant-picker-week-panel-row-selected"),
      ).toHaveCount(1);
      await healthy(page, run);
      await capture(page, "multiple", `period-multiple-${width}`);
      await activate(page.locator("h1"));
      for (const period of periods) {
        const name = `multiple-${period.name}`;
        await activate(root(page, name).locator(".ant-picker-selection-item-remove"));
        await expect(tags(page, name)).toHaveCount(0);
        await expect(page.locator(`#datepicker-period-${name}-result`)).toHaveValue("[] · []");
        if (mobile) continue;
        await activate(root(page, name));
        await activate(cell(page, name, period.first));
        await activate(page.locator("h1"));
        if (mobile) await activate(root(page, name));
        else await root(page, name).hover();
        await activate(root(page, name).locator('[data-antgo-part="datepicker-clear"]'));
        await expect(tags(page, name)).toHaveCount(0);
        await expect(page.locator(`#datepicker-period-${name}-result`)).toHaveValue(
          "已清空（null）",
        );
      }
      await healthy(page, run);
    });
  });
}

test.describe("DatePicker period Form", () => {
  test.use({ viewport: { width: 1440, height: 1050 }, timezoneId: "UTC" });
  test("Week range and confirmed Quarter array survive Region and typed Go submit/reset", async ({
    page,
  }) => {
    const run = await open(page, "form");
    await page.locator("#datepicker-period-form-submit").click();
    await expect(root(page, "form-range")).toHaveClass(/ant-picker-status-error/);
    await input(page, "form-range", 0).click();
    const footer = popup(page, "form-range").getByRole("textbox", { name: "日期面板备注" });
    await expect(footer).toHaveClass(/ant-input-status-error/);
    await footer.fill("周期范围 Go 草稿");
    await cell(page, "form-range", "2026-11-13").click();
    await input(page, "form-range", 1).click();
    await cell(page, "form-range", "2026-11-27").click();
    await expect(input(page, "form-range", 0)).toHaveValue("2026-46周");
    await expect(input(page, "form-range", 1)).toHaveValue("2026-48周");
    await root(page, "form-multiple").click();
    await cell(page, "form-multiple", "2026-Q3").click();
    await cell(page, "form-multiple", "2026-Q1").click();
    await expect(tags(page, "form-multiple")).toHaveText(["2026-Q1", "2026-Q3"]);
    await popup(page, "form-multiple")
      .getByRole("button", { name: /^确\s*定$/ })
      .click();
    await expect(popup(page, "form-multiple")).toHaveCount(0);
    await page.locator("#datepicker-period-form-refresh").click();
    await expect(page.locator("#datepicker-period-form-revision")).toHaveText("内容版本：1");
    await expect(input(page, "form-range", 0)).toHaveValue("2026-46周");
    await expect(input(page, "form-range", 1)).toHaveValue("2026-48周");
    await expect(tags(page, "form-multiple")).toHaveText(["2026-Q1", "2026-Q3"]);
    await input(page, "form-range", 0).click();
    await expect(footer).toHaveValue("周期范围 Go 草稿");
    await page.locator("h1").click();
    await page.locator("#datepicker-period-form-submit").click();
    await expect(page.locator("#datepicker-period-form-output")).toHaveText(
      /^Go 收到周范围：\[2026-11-13, 2026-11-27\]；季度数组：\[2026-01-12, 2026-07-12\]$/,
    );
    await healthy(page, run);
    await capture(page, "form", "period-form");
    await page.locator("#datepicker-period-form-reset").click();
    await expect(input(page, "form-range", 0)).toHaveValue("");
    await expect(input(page, "form-range", 1)).toHaveValue("");
    await expect(tags(page, "form-multiple")).toHaveCount(0);
    await healthy(page, run);
  });
});
