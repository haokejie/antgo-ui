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
type NormalWindow = Window & { tableNormal: { errors: string[]; csp: string[] } };
const root = (page: Page, name: string) => page.locator(`#table-normal-${name}`);
const rows = (page: Page, name: string) =>
  root(page, name).locator(".ant-table-tbody > tr[data-row-key]");
const row = (page: Page, name: string, key: string) =>
  root(page, name).locator(`.ant-table-tbody > tr[data-row-key="${key}"]`);

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  const mobile = viewport.width === 390;
  test.describe(`Table normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile, timezoneId: "UTC" });
    test("four Go table demonstrations keep native controls, typed state and current Go content", {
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
        (window as unknown as NormalWindow).tableNormal = state;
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
      const keysAre = async (name: string, expected: string[]) => {
        await expect
          .poll(() =>
            rows(page, name).evaluateAll((nodes) =>
              nodes.map((node) => node.getAttribute("data-row-key")),
            ),
          )
          .toEqual(expected);
      };
      const pageTo = async (name: string, number: number) =>
        activate(root(page, name).locator(`.ant-pagination-item-${number}`));
      const filterPopup = () => page.locator(".ant-table-filter-dropdown:visible");
      const snapshot = async (name: string) => {
        if (name !== "failure") {
          await page.locator(`#table-${name}`).scrollIntoViewIfNeeded();
          const header = root(page, name).locator(".ant-table-thead");
          await header.scrollIntoViewIfNeeded();
          await expect(header).toBeInViewport();
        }
        const filename = test.info().outputPath(`table-${name}-${viewport.width}.png`);
        await page.screenshot({ path: filename, caret: "initial" });
        screenshots.push(filename);
      };
      let passed = false,
        metrics: unknown,
        build: string | undefined;
      try {
        const response = await page.goto(
          "/components/table?csp=strict&examples=normal#table-basic",
        );
        expect(response?.status()).toBe(200);
        expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
        await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
        build = await page
          .locator("#antgo-config")
          .evaluate((node) => JSON.parse(node.textContent ?? "{}").build as string);
        expect(build).toBeTruthy();
        if (process.env.ANTGO_TABLE_BUILD) expect(build).toBe(process.env.ANTGO_TABLE_BUILD);
        await expect(root(page, "basic").locator(".ant-table-thead > tr")).toHaveCount(2);
        await expect(
          root(page, "basic").locator("th").filter({ hasText: "Details" }),
        ).toHaveAttribute("colspan", "2");
        await keysAre("basic", ["a", "b", "c"]);
        await expect(root(page, "empty").locator(".ant-empty")).toBeVisible();
        completed.push("real table, recursive grouped headers and real Empty");
        await snapshot("basic");

        // Filtering and paginating the bound table must not repaint a sibling
        // whose inputs are unchanged, even on the HTTP model refresh.
        const sibling = await row(page, "basic", "a").evaluateHandle((node) => {
          let paints = 0;
          const observer = new MutationObserver((records) => {
            paints += records.length;
          });
          observer.observe(node, {
            attributes: true,
            attributeFilter: ["data-antgo-table-present"],
          });
          return () => {
            observer.disconnect();
            return { connected: node.isConnected, paints };
          };
        });
        await activate(
          root(page, "data")
            .locator(".ant-table-thead th")
            .filter({ hasText: "Age" })
            .locator(".ant-table-column-sorters"),
        );
        await keysAre("data", ["e", "b"]);
        await expect(page.locator("#table-normal-data-result")).toHaveValue("sort · 6条 · 第1页");
        await pageTo("data", 2);
        await keysAre("data", ["d", "a"]);
        await expect(page.locator("#table-normal-data-result")).toHaveValue(
          "paginate · 6条 · 第2页",
        );
        await activate(
          root(page, "data")
            .locator(".ant-table-thead th")
            .filter({ hasText: "Team" })
            .locator(".ant-table-filter-trigger"),
        );
        await expect(filterPopup()).toHaveCount(1);
        await activate(filterPopup().getByText("Platform", { exact: true }));
        await activate(filterPopup().locator("button.ant-btn-primary"));
        await expect(filterPopup()).toHaveCount(0);
        await keysAre("data", ["e", "a"]);
        await expect(page.locator("#table-normal-data-result")).toHaveValue("filter · 3条 · 第1页");
        expect(await sibling.evaluate((read) => read())).toEqual({ connected: true, paints: 0 });
        await sibling.dispose();
        completed.push(
          "local sort, bound Pagination, real Dropdown/Checkbox/Button filter and reset-to-page-one typed callback",
        );
        await snapshot("data");

        await expect(row(page, "selection", "a").locator('input[type="checkbox"]')).toBeChecked();
        await expect(row(page, "selection", "b").locator('input[type="checkbox"]')).toBeDisabled();
        await activate(root(page, "selection").locator('thead input[type="checkbox"]'));
        await expect(page.locator("#table-normal-selection-result")).toHaveValue("已选择：");
        await activate(row(page, "selection", "a").locator('input[type="checkbox"]'));
        await expect(page.locator("#table-normal-selection-result")).toHaveValue("已选择：a");
        await pageTo("selection", 2);
        await keysAre("selection", ["c", "d"]);
        await activate(row(page, "selection", "c").locator('input[type="checkbox"]'));
        if (mobile) await activate(row(page, "selection", "d").locator('input[type="checkbox"]'));
        else {
          await row(page, "selection", "d")
            .locator('input[type="checkbox"]')
            .click({ modifiers: ["Shift"] });
          await page.mouse.move(10, 10);
        }
        await expect(page.locator("#table-normal-selection-result")).toHaveValue("已选择：a, c, d");
        await expect(row(page, "selection", "c").locator('input[type="checkbox"]')).toBeChecked();
        await expect(row(page, "selection", "d").locator('input[type="checkbox"]')).toBeChecked();
        completed.push(
          "one typed selection model, disabled row, cross-page preservation and desktop Shift selection",
        );
        await snapshot("selection");

        await keysAre("content", ["a", "b"]);
        await expect(root(page, "content").locator(".ant-table-title")).toHaveText("Visible: a, b");
        const note = page.locator("#table-normal-content-note-a"),
          footer = page.locator("#table-normal-content-footer-note");
        await note.fill("正常表格草稿");
        await footer.fill("表格页脚草稿");
        await expect(page.locator("#table-normal-content-note-c")).toHaveCount(0);
        await activate(page.locator("#table-normal-refresh"));
        await expect(page.locator("#table-normal-revision")).toHaveText("内容版本：1");
        await expect(note).toHaveValue("正常表格草稿");
        await expect(footer).toHaveValue("表格页脚草稿");
        const before = ledger.filter(
          (entry) => entry.path === "/actions/table/normal/render",
        ).length;
        await pageTo("content", 2);
        await keysAre("content", ["c", "d"]);
        await expect(root(page, "content").locator(".ant-table-title")).toHaveText("Visible: c, d");
        await expect(page.locator("#table-normal-content-note-c")).toHaveValue("Gamma seed");
        await expect(page.locator("#table-normal-content-note-a")).toHaveCount(0);
        await expect
          .poll(
            () =>
              ledger.filter(
                (entry) =>
                  entry.path === "/actions/table/normal/render" &&
                  entry.status === 200 &&
                  entry.finished,
              ).length,
          )
          .toBeGreaterThan(before);
        await snapshot("content");
        await activate(page.locator("#table-normal-remove"));
        await expect(page.locator("#table-normal-removed")).toHaveText("表格已移除");
        await expect(root(page, "content")).toHaveCount(0);
        completed.push(
          "only current Go cells, Title/Footer Role, stable same-page Region drafts, real renderer HTTP and removal",
        );

        await expect
          .poll(() => ledger.every((entry) => entry.finished && entry.body !== undefined))
          .toBe(true);
        for (const entry of ledger) {
          expect(entry.failure, entry.path).toBeUndefined();
          expect(entry.status, entry.path).toBe(200);
          const body = JSON.parse(entry.body as string),
            request = entry.data as Record<string, unknown>;
          expect(body.outcome).toBe("ok");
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
            audit: (window as unknown as NormalWindow).tableNormal,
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
          test.info().outputPath("table-normal.json"),
          JSON.stringify(
            {
              kind: "development-normal-demonstrations",
              scope:
                "Four ordinary Table examples; fixed/expanded/virtual and full Table acceptance remain open",
              browser: "Browser plugin not available; repository headless Playwright",
              status: passed ? "passed" : "failed",
              viewport,
              build,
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
