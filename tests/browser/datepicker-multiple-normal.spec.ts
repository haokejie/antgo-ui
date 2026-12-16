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
type NormalWindow = Window & { datepickerMultipleNormal: { errors: string[]; csp: string[] } };
const root = (page: Page, name: string) => page.locator(`#datepicker-normal-multiple-${name}-root`);
const input = (page: Page, name: string) =>
  root(page, name).locator("input.ant-picker-multiple-input");
const popup = (page: Page, name: string) =>
  page.locator(`[data-antgo-datepicker-popup="datepicker-normal-multiple-${name}-root"]:visible`);

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  const mobile = viewport.width === 390;
  test.describe(`DatePicker multiple normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile, timezoneId: "UTC" });
    test("three new Go demonstrations keep complete dates, real tags and Region ownership", {
      tag: mobile ? "@chromium-only" : [],
    }, async ({ page }) => {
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
        (window as unknown as NormalWindow).datepickerMultipleNormal = state;
        document.addEventListener("antgo:error", (event) =>
          state.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          state.csp.push(event.violatedDirective),
        );
      });
      const activate = async (
        locator: ReturnType<Page["locator"]>,
        position?: { x: number; y: number },
      ) => {
        if (mobile) await locator.tap({ position });
        else {
          await locator.click({ position });
          await page.mouse.move(10, 10);
        }
      };
      const openPicker = async (name: string) => {
        await activate(root(page, name), { x: 4, y: 4 });
        await expect(popup(page, name)).toHaveCount(1);
      };
      const choose = async (name: string, day: number) =>
        activate(
          popup(page, name).locator(
            `td.ant-picker-cell[title="2026-11-${String(day).padStart(2, "0")}"]`,
          ),
        );
      const outside = async (name: "basic" | "content") => {
        const heading = page.getByRole("heading", { level: 1 });
        await heading.evaluate((node) => node.scrollIntoView({ block: "center" }));
        await activate(heading);
        await expect(popup(page, name)).toHaveCount(0);
      };
      const snapshot = async (name: string) => {
        if (name !== "failure") {
          await page.locator(`#datepicker-multiple-${name}`).scrollIntoViewIfNeeded();
          let anchor = page.locator("#datepicker-normal-multiple-revision");
          if (name === "basic") anchor = page.getByText("默认排序，点击外部提交", { exact: true });
          else if (name === "overflow")
            anchor = page.getByText("最多显示两个标签", { exact: true });
          await anchor.scrollIntoViewIfNeeded();
          await expect(anchor).toBeInViewport();
        }
        const filename = test.info().outputPath(`multiple-${name}-${viewport.width}.png`);
        await page.screenshot({ path: filename, caret: "initial" });
        screenshots.push(filename);
      };
      let metrics: unknown;
      let passed = false;
      try {
        const response = await page.goto(
          "/components/date-picker?csp=strict&examples=multiple#datepicker-multiple-basic",
        );
        expect(response?.status()).toBe(200);
        expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
        await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
        await expect(input(page, "basic")).toHaveValue("");
        await openPicker("basic");
        await choose("basic", 18);
        await choose("basic", 12);
        await expect(input(page, "basic")).toHaveValue("2026-11-12,2026-11-18");
        await outside("basic");
        await expect(page.locator("#datepicker-normal-multiple-result")).toHaveValue(
          "[2026-11-12, 2026-11-18]",
        );
        for (const day of [12, 18])
          await activate(
            root(page, "basic").locator(
              `.ant-picker-selection-item[title="2026-11-${day}"] .ant-picker-selection-item-remove`,
            ),
          );
        await expect(page.locator("#datepicker-normal-multiple-result")).toHaveValue("[]");
        await openPicker("basic");
        await choose("basic", 17);
        await outside("basic");
        await root(page, "basic").hover();
        await activate(root(page, "basic").locator(".ant-picker-clear"));
        await expect(page.locator("#datepicker-normal-multiple-result")).toHaveValue(
          "null（已清空）",
        );
        await openPicker("confirmed");
        await choose("confirmed", 14);
        await activate(popup(page, "confirmed").locator(".ant-picker-ok button"));
        await expect(popup(page, "confirmed")).toHaveCount(0);
        await expect(input(page, "confirmed")).toHaveValue("2026-11-18,2026-11-12,2026-11-14");
        completed.push(
          "sorted typed Bind, empty array vs null and explicit unordered confirmation",
        );
        await snapshot("basic");

        await root(page, "fixed").scrollIntoViewIfNeeded();
        await expect(
          root(page, "fixed").locator(".ant-picker-selection-overflow-item-rest"),
        ).toHaveText("+ 2 ...");
        for (const name of ["fixed", "responsive", "disabled"])
          await expect(input(page, name)).toHaveValue(
            "2026-11-05,2026-11-12,2026-11-18,2026-11-21",
          );
        await expect(
          root(page, "disabled").locator(".ant-picker-selection-item-remove"),
        ).toHaveCount(0);
        await expect
          .poll(async () => {
            const visible = await root(page, "responsive")
              .locator(
                ".ant-picker-selection-overflow-item:not([aria-hidden='true']):not(.ant-picker-selection-overflow-item-rest) .ant-picker-selection-item[title]",
              )
              .count();
            const rest = root(page, "responsive").locator(
              ".ant-picker-selection-overflow-item-rest:not([aria-hidden='true'])",
            );
            const text = (await rest.count()) ? ((await rest.textContent()) ?? "") : "+ 0 ...";
            const count = /^\+ (\d+) \.\.\.$/.exec(text)?.[1];
            if (count === undefined) throw Error(`unexpected actual Overflow text ${text}`);
            return visible + Number(count);
          })
          .toBe(4);
        const shown = await root(page, "responsive")
          .locator(
            ".ant-picker-selection-overflow-item:not([aria-hidden='true']):not(.ant-picker-selection-overflow-item-rest) .ant-picker-selection-item[title]",
          )
          .evaluateAll((items) => items.map((item) => item.getAttribute("title")));
        expect(shown).toEqual(
          ["2026-11-05", "2026-11-12", "2026-11-18", "2026-11-21"].slice(0, shown.length),
        );
        const remainder = root(page, "responsive").locator(
          ".ant-picker-selection-overflow-item-rest:not([aria-hidden='true'])",
        );
        if (shown.length < 4) await expect(remainder).toHaveText(`+ ${4 - shown.length} ...`);
        else await expect(remainder).toHaveCount(0);
        await expect(input(page, "responsive")).toHaveValue(
          "2026-11-05,2026-11-12,2026-11-18,2026-11-21",
        );
        completed.push(
          "fixed and responsive Overflow retain four values, disabled tags have no close",
        );
        await snapshot("overflow");

        await openPicker("content");
        const footer = page.locator("#datepicker-normal-multiple-content-root-footer-note");
        await footer.fill("正常演示草稿");
        await choose("content", 17);
        await expect(root(page, "content").locator('[data-dpm-tag="2026-11-17"]')).toBeVisible();
        await expect(footer).toHaveValue("正常演示草稿");
        await outside("content");
        await activate(page.locator("#datepicker-normal-multiple-submit"));
        await expect(page.locator("#datepicker-normal-multiple-form-output")).toHaveText(
          "Go 收到：[2026-11-12, 2026-11-17, 2026-11-18]",
        );
        await activate(page.locator("#datepicker-normal-multiple-refresh"));
        await expect(page.locator("#datepicker-normal-multiple-revision")).toHaveText(
          "内容版本：1",
        );
        await expect(input(page, "content")).toHaveValue("2026-11-12,2026-11-17,2026-11-18");
        await openPicker("content");
        await expect(footer).toHaveValue("正常演示草稿");
        await snapshot("content");
        await outside("content");
        await activate(page.locator("#datepicker-normal-multiple-remove"));
        await expect(page.locator("#datepicker-normal-multiple-removed")).toHaveText(
          "多选表单已移除",
        );
        await expect(root(page, "content")).toHaveCount(0);
        await expect(popup(page, "content")).toHaveCount(0);
        completed.push(
          "Go tags and footer, typed date-array submit, same-identity Region draft and cleanup",
        );

        await expect
          .poll(() => ledger.every((entry) => entry.finished && entry.body !== undefined))
          .toBe(true);
        for (const entry of ledger) {
          expect(entry.failure, entry.path).toBeUndefined();
          expect(entry.status, entry.path).toBe(200);
          expect(JSON.parse(entry.body as string).outcome).toBe("ok");
        }
        expect(errors).toEqual([]);
        metrics = await page.evaluate(() => {
          const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
            ids = new Map<string, number>();
          for (const node of document.querySelectorAll("[id]"))
            ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
          return {
            audit: (window as unknown as NormalWindow).datepickerMultipleNormal,
            inline: document.querySelectorAll("[style]").length,
            nonce:
              !!config?.nonce &&
              [...document.querySelectorAll("style")].every(
                (node) => node.nonce === config.nonce && node.sheet !== null,
              ),
            scroll: document.documentElement.scrollWidth,
            width: innerWidth,
            duplicates: [...ids].filter(([, count]) => count > 1),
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
          test.info().outputPath("datepicker-multiple-normal.json"),
          JSON.stringify(
            {
              kind: "development-normal-demonstrations",
              scope:
                "DatePicker three added multiple scenes only; old single and TimePicker results reused",
              browser: "Browser plugin not available; repository headless Playwright",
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
  });
}
