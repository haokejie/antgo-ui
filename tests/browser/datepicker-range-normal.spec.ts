import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type RequestEntry = {
  path: string;
  data: unknown;
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
type NormalWindow = Window & { datepickerRangeNormal: { errors: string[]; csp: string[] } };
const root = (page: Page, name: string) => page.locator(`#datepicker-normal-range-${name}-root`);
const input = (page: Page, name: string, index: number) =>
  root(page, name).locator(".ant-picker-input input").nth(index);
const popup = (page: Page, name: string) =>
  page.locator(`[data-antgo-datepicker-popup="datepicker-normal-range-${name}-root"]:visible`);

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  const mobile = viewport.width === 390;
  test.describe(`DatePicker Range normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile, timezoneId: "UTC" });
    const scenarios = [
      ["basic", "typed date, date-time and clock pairs"],
      ["constraints", "disabled and optional endpoints with local configuration"],
      ["content", "Go panels and the Region refresh"],
    ] as const;
    for (const [group, title] of scenarios) {
      test(`Go range demonstrates ${title}`, { tag: mobile ? "@chromium-only" : [] }, async ({
        page,
        browserName,
      }) => {
        test.setTimeout(45_000);
        const errors: string[] = [],
          ledger: RequestEntry[] = [],
          screenshots: string[] = [],
          completed: string[] = [];
        const entries = new WeakMap<object, RequestEntry>();
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => recordConsoleError(message, errors));
        page.on("request", (request) => {
          if (request.method() !== "POST") return;
          const entry: RequestEntry = {
            path: new URL(request.url()).pathname,
            data: request.postDataJSON(),
            finished: false,
          };
          entries.set(request, entry);
          ledger.push(entry);
        });
        page.on("response", async (response) => {
          const entry = entries.get(response.request());
          if (!entry) return;
          entry.status = response.status();
          try {
            entry.body = (await response.body()).toString();
          } catch (error) {
            entry.failure = String(error);
          }
        });
        page.on("requestfinished", (request) => {
          const entry = entries.get(request);
          if (entry) entry.finished = true;
        });
        page.on("requestfailed", (request) => {
          const entry = entries.get(request);
          if (entry) entry.failure = request.failure()?.errorText ?? "unknown request failure";
        });
        await page.addInitScript(() => {
          const state = { errors: [] as string[], csp: [] as string[] };
          (window as unknown as NormalWindow).datepickerRangeNormal = state;
          document.addEventListener("antgo:error", (event) =>
            state.errors.push(String((event as CustomEvent).detail)),
          );
          document.addEventListener("securitypolicyviolation", (event) =>
            state.csp.push(event.violatedDirective),
          );
        });
        const activate = async (locator: ReturnType<Page["locator"]>) => {
          if (mobile) await locator.tap();
          else {
            await locator.click();
            await page.mouse.move(10, 10);
          }
        };
        const openPicker = async (name: string, index: number) => {
          await activate(input(page, name, index));
          await expect(popup(page, name)).toHaveCount(1);
          await expect(popup(page, name)).not.toHaveAttribute("aria-busy", "true");
        };
        const cell = (name: string, date: string, panel?: number) => {
          const panels =
            panel === undefined
              ? popup(page, name)
              : popup(page, name).locator(".ant-picker-panel").nth(panel);
          return panels.locator(`td.ant-picker-cell.ant-picker-cell-in-view[title="${date}"]`);
        };
        const pairIs = async (name: string, start: string, end: string) => {
          await expect(input(page, name, 0)).toHaveValue(start);
          await expect(input(page, name, 1)).toHaveValue(end);
        };
        const outside = async (name: "basic" | "content") => {
          const heading = page.getByRole("heading", { level: 1 });
          await heading.evaluate((node) => node.scrollIntoView({ block: "center" }));
          await activate(heading);
          await expect(popup(page, name)).toHaveCount(0);
        };
        const snapshot = async (name: string) => {
          if (name !== "failure") {
            const group = name === "basic-time" ? "basic" : name;
            await page.locator(`#datepicker-range-${group}`).scrollIntoViewIfNeeded();
            let anchor = page.locator("#datepicker-normal-range-revision");
            if (name === "basic") anchor = page.getByText("选择开始与结束日期", { exact: true });
            else if (name === "basic-time")
              anchor = page.getByText("日期与时间范围", { exact: true });
            else if (name === "constraints")
              anchor = page.getByText("开始日期锁定，结束日期可空", { exact: true });
            await anchor.scrollIntoViewIfNeeded();
            await expect(anchor).toBeInViewport();
          }
          const filename = test.info().outputPath(`range-${name}-${viewport.width}.png`);
          await page.screenshot({ path: filename, caret: "initial" });
          screenshots.push(filename);
        };
        const swipePanels = async (name: string) => {
          const container = popup(page, name).locator(".ant-picker-panel-container");
          const box = await container.boundingBox();
          if (!box) throw Error("missing real range panel scroll surface");
          const session = await page.context().newCDPSession(page);
          const x = box.x + box.width - 30,
            y = box.y + box.height / 2;
          try {
            await session.send("Input.dispatchTouchEvent", {
              type: "touchStart",
              touchPoints: [{ x, y, id: 1 }],
            });
            for (let step = 1; step <= 5; step++)
              await session.send("Input.dispatchTouchEvent", {
                type: "touchMove",
                touchPoints: [{ x: x - step * 42, y, id: 1 }],
              });
            await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          } finally {
            await session.detach();
          }
          await expect.poll(() => container.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
        };
        let passed = false,
          metrics: unknown;
        try {
          const response = await page.goto(
            `/components/date-picker?csp=strict&examples=range#datepicker-range-${group}`,
          );
          expect(response?.status()).toBe(200);
          expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
          await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
          if (group === "basic") {
            await expect(input(page, "basic", 0)).toHaveId("booking-arrival");
            await expect(input(page, "basic", 1)).toHaveId("booking-departure");
            await expect(input(page, "clock", 0)).toHaveId("shift-from");
            await expect(input(page, "clock", 1)).toHaveId("datepicker-normal-range-clock-end");
            await pairIs("basic", "", "");
            await openPicker("basic", 0);
            await expect(popup(page, "basic").locator(".ant-picker-panel")).toHaveCount(2);
            await activate(cell("basic", "2026-11-12"));
            await openPicker("basic", 1);
            if (mobile) await swipePanels("basic");
            await activate(cell("basic", "2026-12-05", 1));
            await pairIs("basic", "2026-11-12", "2026-12-05");
            await expect(popup(page, "basic")).toHaveCount(0);
            await expect(page.locator("#datepicker-normal-range-result")).toHaveValue(
              "[2026-11-12, 2026-12-05]",
            );
            await root(page, "basic").hover();
            await activate(root(page, "basic").locator(".ant-picker-clear"));
            await pairIs("basic", "", "");
            await expect(page.locator("#datepicker-normal-range-result")).toHaveValue(
              "null（已清空）",
            );
            await openPicker("confirmed", 0);
            await activate(cell("confirmed", "2026-11-13"));
            await activate(popup(page, "confirmed").locator("button.ant-picker-ok"));
            await expect(popup(page, "confirmed")).toBeVisible();
            await expect(input(page, "confirmed", 1)).toBeFocused();
            await activate(cell("confirmed", "2026-11-18"));
            await activate(popup(page, "confirmed").locator("button.ant-picker-ok"));
            await expect(popup(page, "confirmed")).toHaveCount(0);
            await pairIs("confirmed", "2026-11-13", "2026-11-18");
            completed.push(
              "two date inputs, dual panels across months, real touch scroll, nullable clear and confirmation",
            );
            await snapshot("basic");

            await pairIs("datetime", "2026-11-12 14:30", "2026-11-13 16:45");
            await openPicker("datetime", 1);
            await expect(popup(page, "datetime").locator(".ant-picker-date-panel")).toHaveCount(1);
            await expect(popup(page, "datetime").locator(".ant-picker-time-panel")).toHaveCount(1);
            await activate(cell("datetime", "2026-11-14"));
            if (mobile) await swipePanels("datetime");
            const minute = popup(page, "datetime").locator(
              'ul[data-type="minute"] > li[data-value="15"]',
            );
            await activate(minute);
            await expect(minute).toHaveClass(/ant-picker-time-panel-cell-selected/);
            await input(page, "datetime", 1).hover();
            await expect(input(page, "datetime", 1)).toHaveValue("2026-11-14 16:15");
            await activate(popup(page, "datetime").locator("button.ant-picker-ok"));
            await expect(popup(page, "datetime")).toBeVisible();
            await expect(input(page, "datetime", 0)).toBeFocused();
            await activate(popup(page, "datetime").locator("button.ant-picker-ok"));
            await expect(popup(page, "datetime")).toHaveCount(0);
            await pairIs("datetime", "2026-11-12 14:30", "2026-11-14 16:15");
            await expect(page.locator("#datepicker-normal-range-datetime-result")).toHaveValue(
              "2026-11-12 14:30 → 2026-11-14 16:15",
            );

            await pairIs("clock", "14:30", "16:45");
            await openPicker("clock", 1);
            await expect(popup(page, "clock").locator(".ant-picker-date-panel")).toHaveCount(0);
            await expect(popup(page, "clock").locator(".ant-picker-time-panel")).toHaveCount(1);
            await expect
              .poll(() =>
                popup(page, "clock")
                  .locator("ul[data-type]")
                  .evaluateAll((columns) =>
                    columns.map((column) => {
                      const first = column.querySelector<HTMLElement>("li");
                      const selected = column.querySelector<HTMLElement>(
                        ".ant-picker-time-panel-cell-selected",
                      );
                      if (!first || !selected) throw Error("Missing selected time unit");
                      return [
                        selected.dataset.value,
                        column.scrollTop - (selected.offsetTop - first.offsetTop),
                      ];
                    }),
                  ),
              )
              .toEqual([
                ["16", 0],
                ["45", 0],
              ]);
            const hour = popup(page, "clock").locator('ul[data-type="hour"] > li[data-value="17"]');
            await activate(hour);
            await expect(hour).toHaveClass(/ant-picker-time-panel-cell-selected/);
            await input(page, "clock", 1).hover();
            await activate(popup(page, "clock").locator("button.ant-picker-ok"));
            await expect(popup(page, "clock")).toBeVisible();
            await expect(input(page, "clock", 0)).toBeFocused();
            await activate(popup(page, "clock").locator("button.ant-picker-ok"));
            await expect(popup(page, "clock")).toHaveCount(0);
            await pairIs("clock", "14:30", "17:45");
            await expect(page.locator("#datepicker-normal-range-clock-result")).toHaveValue(
              "14:30 → 17:45",
            );
            const local = (day: number, hour: number, minute: number) => ({
              kind: "local-datetime",
              civil: { year: 2026, month: 11, day, hour, minute, second: 0, millisecond: 0 },
            });
            const datetimeEvent = ledger
              .filter((entry) => entry.path === "/events/datepicker/normal/range-datetime")
              .at(-1)?.data as { data: unknown };
            const clockEvent = ledger
              .filter((entry) => entry.path === "/events/datepicker/normal/range-clock")
              .at(-1)?.data as { data: unknown };
            expect(datetimeEvent.data).toMatchObject({
              value: [local(12, 14, 30), local(14, 16, 15)],
            });
            expect(clockEvent.data).toMatchObject({
              value: [local(12, 14, 30), local(12, 17, 45)],
            });
            completed.push(
              "ShowTime date and minute selection plus TimePicker.Range hour selection commit typed local-datetime pairs",
            );
            await snapshot("basic-time");
          } else if (group === "constraints") {
            await expect(input(page, "partial", 0)).toBeDisabled();
            await expect(input(page, "partial", 1)).toBeEnabled();
            await expect(root(page, "partial")).toHaveClass(/range-provider/);
            await expect(root(page, "partial")).toHaveClass(/ant-picker-underlined/);
            await expect(root(page, "partial")).toHaveCSS("letter-spacing", "0.35px");
            await expect(root(page, "partial").locator(".ant-picker-range-separator")).toHaveText(
              "至",
            );
            await expect(
              root(page, "partial").locator('.ant-picker-suffix svg[data-icon="calendar"]'),
            ).toHaveCount(1);
            await openPicker("partial", 1);
            await activate(cell("partial", "2026-11-17"));
            await pairIs("partial", "2026-11-12", "2026-11-17");
            await root(page, "partial").hover();
            await expect(
              root(page, "partial").locator('.ant-picker-clear svg[data-icon="close-circle"]'),
            ).toHaveCount(1);
            await activate(root(page, "partial").locator(".ant-picker-clear"));
            await pairIs("partial", "2026-11-12", "");
            await openPicker("limited", 0);
            await activate(cell("limited", "2026-11-12"));
            await openPicker("limited", 1);
            await expect(cell("limited", "2026-11-19")).toHaveClass(/ant-picker-cell-disabled/);
            await expect(cell("limited", "2026-11-17")).not.toHaveClass(/ant-picker-cell-disabled/);
            await activate(cell("limited", "2026-11-17"));
            await pairIs("limited", "2026-11-12", "2026-11-17");
            await expect(popup(page, "limited")).toHaveCount(0);
            completed.push(
              "optional end and disabled start survive clear; From limit and independent Range Provider layers",
            );
            await snapshot("constraints");
          } else {
            await openPicker("content", 0);
            const footer = page.locator("#datepicker-normal-range-content-root-range-footer");
            await footer.fill("范围页脚草稿");
            const drafts = popup(page, "content").locator('[data-range-cell="2026-11-30"] input');
            await expect(drafts).toHaveCount(2);
            const ids = await drafts.evaluateAll((nodes) => nodes.map((node) => node.id));
            expect(new Set(ids).size).toBe(2);
            await drafts.nth(0).fill("左面板草稿");
            await drafts.nth(1).fill("右面板草稿");
            if (!mobile) {
              const rendered = ledger.filter((entry) =>
                entry.path.endsWith("/range-render"),
              ).length;
              await cell("content", "2026-11-13").hover();
              await expect(popup(page, "content")).not.toHaveAttribute("aria-busy", "true");
              expect(ledger.filter((entry) => entry.path.endsWith("/range-render"))).toHaveLength(
                rendered,
              );
            }
            await activate(cell("content", "2026-11-13"));
            await expect(input(page, "content", 0)).toHaveValue("2026-11-13");
            await expect(popup(page, "content")).not.toHaveAttribute("aria-busy", "true");
            await openPicker("content", 1);
            await activate(cell("content", "2026-11-18"));
            await pairIs("content", "2026-11-13", "2026-11-18");
            await outside("content");
            await activate(page.locator("#datepicker-normal-range-submit"));
            await expect(page.locator("#datepicker-normal-range-form-output")).toHaveText(
              "Go 收到：[2026-11-13, 2026-11-18]",
            );
            await activate(page.locator("#datepicker-normal-range-refresh"));
            await expect(page.locator("#datepicker-normal-range-revision")).toHaveText(
              "内容版本：1",
            );
            await openPicker("content", 0);
            await expect(footer).toHaveValue("范围页脚草稿");
            await expect(drafts.nth(0)).toHaveValue("左面板草稿");
            await expect(drafts.nth(1)).toHaveValue("右面板草稿");
            await snapshot("content");
            await outside("content");
            await activate(page.locator("#datepicker-normal-range-remove"));
            await expect(page.locator("#datepicker-normal-range-removed")).toHaveText(
              "范围表单已移除",
            );
            await expect(root(page, "content")).toHaveCount(0);
            await expect(
              page.locator('[data-antgo-datepicker-popup="datepicker-normal-range-content-root"]'),
            ).toHaveCount(0);
            completed.push(
              "two physical Go cells, footer, typed fixed pair, same-identity Region drafts and real removal",
            );
          }

          await expect
            .poll(() => ledger.every((entry) => entry.finished && entry.body !== undefined))
            .toBe(true);
          for (const entry of ledger) {
            expect(entry.failure, entry.path).toBeUndefined();
            expect(entry.status, entry.path).toBe(200);
            const body = JSON.parse(entry.body as string);
            expect(body.outcome).toBe("ok");
            const request = entry.data as Record<string, unknown>;
            for (const key of [
              "protocol",
              "build",
              "scope",
              "request",
              "sequence",
              "region",
              "revision",
            ])
              expect(body[key], `${entry.path}:${key}`).toEqual(request[key]);
          }
          expect(errors).toEqual([]);
          metrics = await page.evaluate(() => {
            const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
              ids = new Map<string, number>();
            for (const node of document.querySelectorAll("[id]"))
              ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
            return {
              audit: (window as unknown as NormalWindow).datepickerRangeNormal,
              inline: document.querySelectorAll("[style]").length,
              nonce:
                !!config?.nonce &&
                [...document.querySelectorAll("style")].every(
                  (node) => node.nonce === config.nonce && node.sheet !== null,
                ),
              duplicates: [...ids].filter(([, count]) => count > 1),
              width: innerWidth,
              scroll: document.documentElement.scrollWidth,
            };
          });
          expect(metrics).toMatchObject({
            audit: { errors: [], csp: [] },
            inline: 0,
            nonce: true,
            duplicates: [],
          });
          const width = metrics as { scroll: number; width: number };
          expect(width.scroll).toBe(width.width);
          passed = true;
        } finally {
          if (!passed && !page.isClosed()) await snapshot("failure");
          await writeFile(
            test.info().outputPath("datepicker-range-normal.json"),
            JSON.stringify(
              {
                kind: "development-normal-demonstrations",
                scenario: group,
                browser: browserName,
                status: passed ? "passed" : "failed",
                viewport,
                errors,
                ledger,
                screenshots,
                completed,
                metrics,
              },
              null,
              2,
            ),
          );
        }
      });
    }
  });
}

test("Showcase RangePicker validates typed dates outside the prepared panel and preserves focus", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/components/date-picker?csp=strict&example=date-picker-demo-select-in-range");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const fields = page.locator("#date-picker-demo-select-in-range .demo-stage input");
  const first = fields.nth(0);
  const second = fields.nth(1);
  const panel = page.locator('[data-antgo-datepicker-popup="picker-limit-date-root"]:visible');
  const date = (text: string) => panel.locator(`td.ant-picker-cell-in-view[title="${text}"]`);
  await first.click();
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute("aria-busy", "true");
  await first.pressSequentially("2024-02-26");
  await expect(first).toHaveValue("2024-02-26");
  await expect(date("2024-02-26")).toBeVisible();
  await expect(first).toBeFocused();
  await expect(first).toHaveAttribute("aria-invalid", "false");
  await first.press("Enter");
  await expect(second).toBeFocused();
  await expect(date("2024-03-04")).toHaveClass(/ant-picker-cell-disabled/);
  await expect(date("2024-03-03")).not.toHaveClass(/ant-picker-cell-disabled/);
  await second.fill("2024-03-04");
  await expect(second).toHaveAttribute("aria-invalid", "true");
  await second.fill("2024-03-03");
  await expect(second).toHaveAttribute("aria-invalid", "false");
  await second.press("Enter");
  await expect(panel).toHaveCount(0);
  await expect(first).toHaveValue("2024-02-26");
  await expect(second).toHaveValue("2024-03-03");
  expect(errors).toEqual([]);
});
