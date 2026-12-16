import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Entry = {
  path: string;
  envelope: Record<string, unknown>;
  status?: number;
  finished: boolean;
  failure?: string;
  text?: string;
  body?: Record<string, unknown>;
};
type Health = { errors: string[]; csp: string[]; complete: string[] };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
const root = (page: Page, id: string) => page.locator(`#${id}`);
const foot = (page: Page, id: string) => root(page, id).locator("tfoot.ant-table-summary");
const bodyRows = (page: Page, id: string) =>
  root(page, id).locator(".ant-table-tbody > tr[data-row-key]");

async function open(page: Page, group: string) {
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>(),
    observations: Record<string, unknown> = {};
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/(events|queries|actions)\/table-summary\//.test(path))
      return;
    const entry: Entry = { path, envelope: request.postDataJSON(), finished: false };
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
        if (!response) throw Error("Table Summary response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { tableSummaryHealth: health });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      health.errors.push(
        detail instanceof Error ? `${detail.message}\n${detail.stack}` : String(detail),
      );
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/table?summary=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const identity = await page.locator("#antgo-config").evaluate((node) => {
    const config = JSON.parse(node.textContent ?? "{}");
    return { build: config.build, protocol: config.protocol, resources: config.resources.length };
  });
  const run = { entries, errors, jobs, observations, identity };
  runs.set(page, run);
  return run;
}
async function completed(page: Page, request: string) {
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (
            window as unknown as { tableSummaryHealth: Health }
          ).tableSummaryHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
}
async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/table-summary/content/${name}`,
  );
  await page.locator(`#table-summary-content-${name}`).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  await completed(page, (await response.json()).request);
}
async function keysAre(page: Page, id: string, keys: string[]) {
  await expect
    .poll(() =>
      bodyRows(page, id).evaluateAll((rows) => rows.map((row) => row.getAttribute("data-row-key"))),
    )
    .toEqual(keys);
}
async function totals(page: Page, id: string, keys: string[], income: number, expense: number) {
  await keysAre(page, id, keys);
  const row = foot(page, id).locator('tr[data-summary-kind="totals"]');
  await expect(row).toHaveAttribute("data-page-keys", keys.join(","));
  await expect(row.locator("td")).toHaveText([
    `本页合计（${keys.length}条）`,
    String(income),
    String(expense),
    String(income - expense),
  ]);
}
async function healthy(page: Page, run: Run) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.jobs);
  for (const entry of run.entries) {
    expect(entry.failure, entry.path).toBeUndefined();
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { tableSummaryHealth: Health }).tableSummaryHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page.evaluate(() => {
      const nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce;
      return (
        !!nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (node) => node.nonce === nonce && !!node.sheet,
        )
      );
    }),
  ).toBe(true);
  const ids = await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
}
async function capture(page: Page, group: string) {
  await page.mouse.move(2, 2);
  const section = page.locator(`#table-summary-${group}`);
  await section.evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await expect
    .poll(() =>
      section.evaluate(
        (node) =>
          node
            .getAnimations({ subtree: true })
            .filter(
              (animation) =>
                animation.playState === "running" &&
                animation.effect?.getComputedTiming().iterations !== Infinity,
            ).length,
      ),
    )
    .toBe(0);
  await page.screenshot({
    path: test.info().outputPath(`table-summary-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { tableSummaryHealth: Health }).tableSummaryHealth,
  );
  await writeFile(
    test.info().outputPath("table-summary-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

test.describe("Table Summary touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("Summary receives real pageRows after sorting, pagination and filtering", async ({
    page,
  }) => {
    const run = await open(page, "page"),
      id = "table-summary-page-table";
    await totals(page, id, ["a", "b"], 2000, 450);
    await root(page, id).locator('.ant-table-column-sorters[data-antgo-table-sort="income"]').tap();
    await totals(page, id, ["d", "b"], 1400, 350);
    await root(page, id).locator(".ant-pagination-item-2").tap();
    await totals(page, id, ["e", "f"], 2000, 380);
    await root(page, id)
      .locator(".ant-table-thead th")
      .filter({ hasText: "部门" })
      .locator(".ant-table-filter-trigger")
      .tap();
    const popup = page.locator(".ant-table-filter-dropdown:visible");
    await expect(popup).toHaveCount(1);
    await popup.getByText("产品", { exact: true }).tap();
    await popup.locator("button.ant-btn-primary").tap();
    await expect(popup).toHaveCount(0);
    await totals(page, id, ["a", "c"], 2700, 800);
    await expect(root(page, id).locator(".ant-pagination-item-1")).toHaveClass(
      /ant-pagination-item-active/,
    );
    await expect(page.locator("#table-summary-page-result")).toHaveValue(
      "filter · 筛选后共2条 · 第1页",
    );
    await healthy(page, run);
    const changes = run.entries.filter(
      (entry) => entry.path === "/events/table-summary/page/change",
    );
    expect(
      changes.map((entry) => (entry.envelope.data as { extra: { action: string } }).extra.action),
    ).toEqual(["sort", "paginate", "filter"]);
    expect(
      run.entries.filter((entry) => entry.path === "/queries/table-summary/page/render"),
    ).toHaveLength(3);
    expect(
      readComputed(
        (changes[2].envelope.data as { filters: { department: unknown } }).filters.department,
      ),
    ).toEqual(["产品"]);
    await capture(page, "page");
  });
});

test.describe("Table Summary desktop", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });
  test("fixed top and bottom Summary keep native merged cells and synchronize both scroll axes", async ({
    page,
  }) => {
    const run = await open(page, "fixed");
    for (const position of ["top", "bottom"]) {
      const id = `table-summary-fixed-${position}`,
        table = root(page, id),
        body = table.locator(".ant-table-body"),
        footer = foot(page, id),
        totalsRow = footer.locator('tr[data-summary-kind="totals"]'),
        caption = totalsRow.locator("td").first(),
        last = totalsRow.locator("td").last();
      await expect(footer).toHaveCount(1);
      await expect(footer).toBeVisible();
      await expect(caption).toHaveAttribute("rowspan", "2");
      await expect(caption).toHaveAttribute("colspan", "2");
      const scrollbar = await table.locator(".ant-table-header .ant-table-cell-scrollbar").count();
      await expect(last).toHaveAttribute("colspan", String(1 + scrollbar));
      await expect(footer.locator('tr[data-summary-kind="count"] td')).toHaveAttribute(
        "colspan",
        String(3 + scrollbar),
      );
      expect(await footer.evaluate((node) => !!node.closest(".ant-table-header"))).toBe(
        position === "top",
      );
      const holder =
        position === "top"
          ? table.locator(".ant-table-header")
          : table.locator("div.ant-table-summary");
      await expect(holder).toHaveCount(1);
      await expect(caption).toHaveCSS("position", "sticky");
      await expect(last).toHaveCSS("position", "sticky");
      const before = await footer.evaluate((node) => {
        const row = node.querySelector('tr[data-summary-kind="totals"]'),
          first = row?.firstElementChild,
          last = row?.lastElementChild;
        if (!first || !last) throw Error("missing Summary fixed cells");
        return {
          top: node.getBoundingClientRect().top,
          left: first.getBoundingClientRect().left,
          right: last.getBoundingClientRect().right,
        };
      });
      await body.hover();
      await page.mouse.wheel(300, 140);
      await expect.poll(() => body.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
      await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      const left = await body.evaluate((node) => node.scrollLeft);
      await expect.poll(() => holder.evaluate((node) => node.scrollLeft)).toBe(left);
      await expect
        .poll(() => table.locator(".ant-table-header").evaluate((node) => node.scrollLeft))
        .toBe(left);
      const after = await footer.evaluate((node) => {
        const row = node.querySelector('tr[data-summary-kind="totals"]'),
          first = row?.firstElementChild,
          last = row?.lastElementChild;
        if (!first || !last) throw Error("missing Summary fixed cells");
        return {
          top: node.getBoundingClientRect().top,
          left: first.getBoundingClientRect().left,
          right: last.getBoundingClientRect().right,
        };
      });
      expect(after.top).toBeCloseTo(before.top, 1);
      expect(after.left).toBeCloseTo(before.left, 1);
      expect(after.right).toBeCloseTo(before.right, 1);
      run.observations[position] = {
        scrollbarColumns: scrollbar,
        before,
        after,
        scrollLeft: left,
        scrollTop: await body.evaluate((node) => node.scrollTop),
      };
    }
    expect(run.entries).toEqual([]);
    await healthy(page, run);
    await capture(page, "fixed");
  });

  test("real Go Summary Input keeps drafts and focus through Renderer and current-page Region refresh", async ({
    page,
  }) => {
    const run = await open(page, "content"),
      id = "table-summary-content-table",
      input = page.getByRole("textbox", { name: "汇总核对备注", exact: true }),
      renderPath = "/queries/table-summary/content/render";
    await totals(page, id, ["a", "b"], 2000, 450);
    await input.fill("本页核对草稿");
    const original = await input.elementHandle();
    let release = () => {},
      ready = false;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      match = (url: URL) => url.pathname === renderPath;
    await page.route(match, async (route) => {
      const response = await route.fetch();
      ready = true;
      await gate;
      await route.fulfill({ response });
    });
    try {
      await root(page, id).locator(".ant-pagination-item-2").click();
      await expect.poll(() => ready).toBe(true);
      await input.click();
      await expect(input).toBeFocused();
      release();
      await totals(page, id, ["c", "d"], 2100, 700);
      await expect(input).toHaveValue("本页核对草稿");
      await expect(input).toBeFocused();
      run.observations.inputIdentityAfterPage = await input.evaluate(
        (node, before) => node === before,
        original,
      );
    } finally {
      release();
      await page.unroute(match);
    }
    const beforeRefresh = await input.elementHandle();
    await action(page, "refresh");
    await expect(page.locator("#table-summary-content-revision")).toHaveText("内容版本：1");
    await totals(page, id, ["c", "d"], 2100, 700);
    await expect(input).toHaveValue("本页核对草稿");
    run.observations.inputIdentityAfterRegion = await input.evaluate(
      (node, before) => node === before,
      beforeRefresh,
    );
    await expect
      .poll(() => run.entries.filter((entry) => entry.path === renderPath).length)
      .toBe(2);
    await healthy(page, run);
    await capture(page, "content");
    await action(page, "remove");
    await expect(page.locator("#table-summary-content-removed")).toBeVisible();
    await expect(input).toHaveCount(0);
    await expect(root(page, id)).toHaveCount(0);
    await healthy(page, run);
  });
});
