import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Entry = {
  path: string;
  data: Record<string, unknown>;
  finished: boolean;
  status?: number;
  body?: string;
  failure?: string;
};
type AuditWindow = Window & { tableAdvanced: { errors: string[]; csp: string[] } };

async function touchScroll(page: Page, selector: string, axis: "x" | "y") {
  const surface = page.locator(selector);
  await surface.scrollIntoViewIfNeeded();
  const box = await surface.boundingBox();
  if (!box) throw Error("missing actual Table scroll surface");
  const session = await page.context().newCDPSession(page),
    x = box.x + box.width * 0.8,
    y = box.y + box.height * 0.75;
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (let step = 1; step <= 8; step++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: x - (axis === "x" ? (box.width * 0.6 * step) / 8 : 0),
            y: y - (axis === "y" ? (box.height * 0.5 * step) / 8 : 0),
            id: 1,
          },
        ],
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
  test.describe(`Table advanced normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile, timezoneId: "UTC" });
    test("fixed scrolling, retained Go expansion and recursive tree demonstrations", async ({
      page,
      browserName,
    }) => {
      test.setTimeout(45_000);
      const errors: string[] = [],
        ledger: Entry[] = [],
        screenshots: string[] = [],
        entries = new WeakMap<object, Entry>();
      const root = (name: string) => page.locator(`#table-normal-${name}`);
      const row = (name: string, key: string) =>
        root(name).locator(`.ant-table-tbody > tr[data-row-key="${key}"]`);
      const activate = async (locator: ReturnType<Page["locator"]>) => {
        if (mobile) await locator.tap();
        else {
          await locator.click();
          await page.mouse.move(10, 10);
        }
      };
      const keysAre = async (name: string, keys: string[]) => {
        await expect
          .poll(() =>
            root(name)
              .locator(".ant-table-tbody > tr[data-row-key]")
              .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-row-key"))),
          )
          .toEqual(keys);
      };
      const snapshot = async (name: string) => {
        await page.locator(`#table-${name}`).scrollIntoViewIfNeeded();
        await expect(page.locator(`#table-${name} h2,#table-${name} h3`).first()).toBeInViewport();
        const filename = test.info().outputPath(`table-${name}-${viewport.width}.png`);
        await page.screenshot({ path: filename, caret: "initial" });
        screenshots.push(filename);
      };
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      page.on("request", (request) => {
        if (request.method() !== "POST") return;
        const entry: Entry = {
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
        (window as unknown as AuditWindow).tableAdvanced = state;
        document.addEventListener("antgo:error", (event) =>
          state.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          state.csp.push(event.violatedDirective),
        );
      });
      let passed = false,
        metrics: unknown,
        build: string | undefined;
      try {
        const response = await page.goto("/components/table?csp=strict&fixtures=1#table-scroll");
        expect(response?.status()).toBe(200);
        expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
        await expect(page.locator('html[data-antgo-ready="true"]')).toHaveCount(1);
        build = await page
          .locator("#antgo-config")
          .evaluate((node) => JSON.parse(node.textContent ?? "{}").build as string);
        expect(build).toBeTruthy();
        if (process.env.ANTGO_TABLE_BUILD) expect(build).toBe(process.env.ANTGO_TABLE_BUILD);

        // The transport projection changed; reuse old visuals and check this real typed callback once.
        await activate(
          root("data")
            .locator("th")
            .filter({ hasText: "Age" })
            .locator(".ant-table-column-sorters"),
        );
        await expect(page.locator("#table-normal-data-result")).toHaveValue("sort · 6条 · 第1页");
        const body = root("scroll").locator(".ant-table-body"),
          header = root("scroll").locator(".ant-table-header");
        await expect(body).toHaveCSS("max-height", "220px");
        await expect(header.locator("table")).toHaveCount(1);
        const fixed = await row("scroll", "s01").evaluate((node) => ({
          start: node.firstElementChild?.getBoundingClientRect().left,
          end: node.lastElementChild?.getBoundingClientRect().right,
        }));
        await body.scrollIntoViewIfNeeded();
        const top = await header.evaluate((node) => node.getBoundingClientRect().top);
        if (mobile && browserName === "chromium") {
          await touchScroll(page, "#table-normal-scroll .ant-table-body", "x");
          await touchScroll(page, "#table-normal-scroll .ant-table-body", "y");
        } else {
          await body.hover();
          await page.mouse.wheel(240, 120);
        }
        await expect.poll(() => body.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
        await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
        await expect
          .poll(() =>
            root("scroll").evaluate(
              (node) =>
                node.querySelector(".ant-table-header")?.scrollLeft ===
                node.querySelector(".ant-table-body")?.scrollLeft,
            ),
          )
          .toBe(true);
        expect(await header.evaluate((node) => node.getBoundingClientRect().top)).toBe(top);
        expect(
          await row("scroll", "s01").evaluate((node) => ({
            start: node.firstElementChild?.getBoundingClientRect().left,
            end: node.lastElementChild?.getBoundingClientRect().right,
          })),
        ).toEqual(fixed);
        await snapshot("scroll");

        const a = page.locator("#table-normal-expand-detail-a"),
          c = page.locator("#table-normal-expand-detail-c");
        await expect(a).toHaveValue("Alpha seed");
        await expect(c).toHaveCount(0);
        await a.fill("正常展开草稿");
        await activate(row("expand", "a").locator("button.ant-table-row-expand-icon"));
        await expect(a).toHaveCount(1);
        await expect(a).not.toBeVisible();
        await activate(row("expand", "a").locator("button.ant-table-row-expand-icon"));
        await expect(a).toHaveValue("正常展开草稿");
        await activate(row("expand", "c").locator("td").last());
        await expect(c).toHaveValue("Gamma seed");
        await c.fill("新展开草稿");
        await expect(page.locator("#table-normal-expand-result")).toHaveValue("展开：a, c");
        await activate(page.locator("#table-normal-expand-refresh"));
        await expect(page.locator("#table-normal-expand-revision")).toHaveText("展开内容版本：1");
        await expect(a).toHaveValue("正常展开草稿");
        await expect(c).toHaveValue("新展开草稿");
        await snapshot("expand");

        await keysAre("tree", ["a", "a1", "a2", "f"]);
        await activate(row("tree", "a2").locator("button.ant-table-row-expand-icon"));
        await keysAre("tree", ["a", "a1", "a2", "a21", "f"]);
        await activate(row("tree", "a").locator("button.ant-table-row-expand-icon"));
        await keysAre("tree", ["a", "f"]);
        await activate(row("tree", "a").locator("button.ant-table-row-expand-icon"));
        await keysAre("tree", ["a", "a1", "a2", "a21", "f"]);
        await activate(root("tree").locator(".ant-pagination-item-2"));
        await keysAre("tree", ["g"]);
        await expect(page.locator("#table-normal-tree-result")).toHaveValue("paginate · 3个根节点");
        await activate(row("tree", "g").locator("button.ant-table-row-expand-icon"));
        await keysAre("tree", ["g", "g1"]);
        await snapshot("tree");

        await expect
          .poll(() => ledger.every((entry) => entry.finished && entry.body !== undefined))
          .toBe(true);
        expect(
          ledger.filter((entry) => entry.path === "/actions/table/normal/expand-render").length,
        ).toBeGreaterThan(0);
        for (const entry of ledger) {
          expect(entry.failure, entry.path).toBeUndefined();
          expect(entry.status, entry.path).toBe(200);
          const body = JSON.parse(entry.body as string);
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
            expect(body[key], `${entry.path}:${key}`).toEqual(entry.data[key]);
        }
        expect(errors).toEqual([]);
        metrics = await page.evaluate(() => {
          const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
            ids = new Map<string, number>();
          for (const node of document.querySelectorAll("[id]"))
            ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
          return {
            audit: (window as unknown as AuditWindow).tableAdvanced,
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
        const width = metrics as { width: number; scroll: number };
        expect(width.scroll).toBe(width.width);
        passed = true;
      } finally {
        if (!passed && !page.isClosed())
          await page.screenshot({
            path: test.info().outputPath(`table-advanced-failure-${viewport.width}.png`),
          });
        await writeFile(
          test.info().outputPath("table-advanced-normal.json"),
          JSON.stringify(
            {
              kind: "development-normal-demonstrations",
              scope:
                "New fixed/scroll, expanded Go content and tree examples, plus the changed typed data callback; old four normal visual results reused",
              browser: "Browser plugin not available; repository headless Playwright",
              status: passed ? "passed" : "failed",
              viewport,
              build,
              errors,
              ledger,
              screenshots,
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
