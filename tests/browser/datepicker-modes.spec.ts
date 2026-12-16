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
const root = (page: Page, name: string) => page.locator(`#datepicker-modes-${name}-root`);
const field = (page: Page, name: string) => page.locator(`#datepicker-modes-${name}`);
const popup = (page: Page, name: string) =>
  page.locator(`[data-antgo-datepicker-popup="datepicker-modes-${name}-root"]:visible`);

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
        if (!response) throw Error("DatePicker modes response missing");
        if (response.ok()) entry.body = await response.json();
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { datepickerModesHealth: health });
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
  const response = await page.goto(`/components/date-picker?modes=${profile}&csp=strict`);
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
              window as unknown as { datepickerModesHealth: Health }
            ).datepickerModesHealth.complete.includes(request),
          String(entry.envelope.request),
        ),
      )
      .toBe(true);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { datepickerModesHealth: Health }).datepickerModesHealth,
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
    .locator(`#datepicker-modes-${scene}`)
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
    () => (window as unknown as { datepickerModesHealth: Health }).datepickerModesHealth,
  );
  await writeFile(
    test.info().outputPath("datepicker-modes-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

for (const width of [1440, 390]) {
  test.describe(`DatePicker modes ${width}`, () => {
    const mobile = width === 390;
    test.use({
      viewport: { width, height: mobile ? 844 : 1050 },
      hasTouch: mobile,
      isMobile: mobile,
      timezoneId: "UTC",
    });
    test("month quarter year and week commit their own grain and retain original week rows", async ({
      page,
    }) => {
      const run = await open(page, "basic");
      const activate = async (locator: ReturnType<Page["locator"]>) =>
        mobile ? locator.tap() : locator.click();
      for (const [name, title, text] of [
        ["month", "2026-03", "2026-03"],
        ["quarter", "2026-Q2", "2026-Q2"],
        ["year", "2027", "2027"],
        ["week", "2026-11-13", "2026-46周"],
      ]) {
        await activate(field(page, name));
        await expect(popup(page, name)).toBeVisible();
        await expect(popup(page, name).locator(".ant-picker-now")).toHaveCount(0);
        await activate(popup(page, name).locator(`td.ant-picker-cell[title="${title}"]`));
        await expect(popup(page, name)).toHaveCount(0);
        await expect(field(page, name)).toHaveValue(text);
        await expect(page.locator(`#datepicker-modes-${name}-result`)).toHaveValue(
          new RegExp(`^${text} · 日期值：`),
        );
      }
      if (!mobile) {
        await field(page, "month").fill("2027-02");
        await field(page, "month").press("Enter");
        await expect(field(page, "month")).toHaveValue("2027-02");
        await expect(page.locator("#datepicker-modes-month-result")).toHaveValue(
          /^2027-02 · 日期值：/,
        );
        await field(page, "quarter").fill("2027-Q3");
        await field(page, "quarter").press("Enter");
        await expect(field(page, "quarter")).toHaveValue("2027-Q3");
        await expect(page.locator("#datepicker-modes-quarter-result")).toHaveValue(
          /^2027-Q3 · 日期值：/,
        );
      }
      await activate(field(page, "week"));
      await expect(popup(page, "week").locator(".ant-picker-week-panel")).toBeVisible();
      await expect(
        popup(page, "week").locator("tr.ant-picker-week-panel-row-selected"),
      ).toHaveCount(1);
      await expect(popup(page, "week").locator("thead th")).toHaveCount(8);
      await expect(
        popup(page, "week").locator("[data-antgo-datepicker-header-label=empty]"),
      ).toHaveCSS("opacity", "0");
      await healthy(page, run);
      await capture(page, "basic", `picker-modes-basic-${width}`);
      await activate(page.locator("h1"));
      for (const name of ["month", "quarter", "year", "week"]) {
        if (mobile) {
          await field(page, name).evaluate((node) => node.scrollIntoView({ block: "center" }));
          await activate(field(page, name));
        } else await root(page, name).hover();
        await activate(root(page, name).locator('[data-antgo-part="datepicker-clear"]'));
        await expect(field(page, name)).toHaveValue("");
        await expect(page.locator(`#datepicker-modes-${name}-result`)).toHaveValue("已清空");
      }
      await healthy(page, run);
    });
  });
}

test.describe("DatePicker modes controlled and Form", () => {
  test.use({ viewport: { width: 1440, height: 1050 }, timezoneId: "UTC" });
  test("temporary year panel, model updates, Go footer and typed Week Form survive Region", async ({
    page,
  }) => {
    const run = await open(page, "normal");
    await field(page, "controlled").click();
    await expect(popup(page, "controlled").locator(".ant-picker-year-panel")).toBeVisible();
    const footer = popup(page, "controlled").getByRole("textbox", { name: "日期面板备注" });
    await footer.fill("季度 Go 页脚草稿");
    await popup(page, "controlled").locator('td[title="2027"]').click();
    await expect(popup(page, "controlled").locator(".ant-picker-quarter-panel")).toBeVisible();
    await expect(footer).toHaveValue("季度 Go 页脚草稿");
    await capture(page, "control", "picker-modes-control");
    await expect(page.locator("#datepicker-modes-control-result")).toHaveValue(
      "选年只改变面板，选季度才提交",
    );
    expect(
      run.entries.filter((entry) => entry.path === "/events/datepicker/modes/control/change"),
    ).toHaveLength(0);
    await popup(page, "controlled").locator('td[title="2027-Q2"]').click();
    await expect(field(page, "controlled")).toHaveValue("2027-Q2");
    await expect(page.locator("#datepicker-modes-control-result")).toHaveValue(
      /^2027-Q2 · 日期值：/,
    );
    await page.locator("#datepicker-modes-control-clear").click();
    await expect(field(page, "controlled")).toHaveValue("");
    await page.locator("#datepicker-modes-control-set").click();
    await expect(field(page, "controlled")).toHaveValue("2027-Q2");

    await field(page, "form-week").click();
    await popup(page, "form-week").locator('td[title="2026-11-13"]').click();
    await expect(field(page, "form-week")).toHaveValue("2026-46周");
    await page.locator("#datepicker-modes-form-refresh").click();
    await expect(page.locator("#datepicker-modes-form-revision")).toHaveText("内容版本：1");
    await expect(field(page, "form-week")).toHaveValue("2026-46周");
    await page.locator("#datepicker-modes-form-submit").click();
    await expect(page.locator("#datepicker-modes-form-output")).toHaveText(
      /^Go 收到日期值：2026-11-\d{2} · date-only$/,
    );
    await capture(page, "form", "picker-modes-form");
    await page.locator("#datepicker-modes-form-reset").click();
    await expect(field(page, "form-week")).toHaveValue("");
    await healthy(page, run);
  });
});
