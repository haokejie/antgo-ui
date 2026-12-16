import { writeFile } from "node:fs/promises";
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
    if (request.method() !== "POST" || !/^\/(events|queries|actions)\/table-cells\//.test(path))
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
        if (!response) throw Error("Table Cells response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { tableCellsHealth: health });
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
  const response = await page.goto(`/components/table?cells=${group}&csp=strict`);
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
          (window as unknown as { tableCellsHealth: Health }).tableCellsHealth.complete.includes(
            request,
          ),
        request,
      ),
    )
    .toBe(true);
}
async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/table-cells/content/${name}`,
  );
  await page.locator(`#table-cells-content-${name}`).click();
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
    () => (window as unknown as { tableCellsHealth: Health }).tableCellsHealth,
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
  const section = page.locator(`#table-cells-${group}`);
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
    path: test.info().outputPath(`table-cells-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { tableCellsHealth: Health }).tableCellsHealth,
  );
  await writeFile(
    test.info().outputPath("table-cells-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

test.describe("Table cell declarations touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("merged headers and body scopes keep omitted cells absent and emit actual touch and click snapshots", async ({
    page,
  }) => {
    const run = await open(page, "merged"),
      table = root(page, "table-cells-merged-table"),
      a = table.locator('tr[data-row-key="a"]'),
      b = table.locator('tr[data-row-key="b"]'),
      c = table.locator('tr[data-row-key="c"]'),
      group = page.locator("#table-cells-merged-department-a"),
      name = page.locator("#table-cells-merged-name-a"),
      header = page.locator("#table-cells-merged-name-header");
    await expect(table.locator(".ant-table-thead th")).toHaveCount(3);
    await expect(header).toHaveAttribute("colspan", "2");
    await expect(header).toHaveAttribute("title", "项目和收入共用表头");
    await expect(page.locator("#table-cells-merged-header-row")).toHaveAttribute(
      "aria-label",
      "项目收支列标题",
    );
    await expect(group).toHaveJSProperty("tagName", "TH");
    await expect(group).toHaveAttribute("scope", "rowgroup");
    await expect(group).toHaveAttribute("rowspan", "2");
    await expect(name).toHaveJSProperty("tagName", "TH");
    await expect(name).toHaveAttribute("scope", "row");
    await expect(a.locator(":scope > th,:scope > td")).toHaveCount(4);
    await expect(b.locator(":scope > th,:scope > td")).toHaveCount(3);
    await expect(b.locator('[data-antgo-table-cell="department"]')).toHaveCount(0);
    await expect(c.locator('[data-antgo-table-cell="income"]')).toHaveCount(0);
    await expect(c.locator('[data-antgo-table-cell="name"]')).toHaveAttribute("colspan", "2");
    await expect(
      table.locator('[data-antgo-table-cell="internal"],[data-antgo-table-header="internal"]'),
    ).toHaveCount(0);
    await name.tap();
    await expect(page.locator("#table-cells-merged-feedback")).toHaveValue(
      "cell · click · table-cells-merged-name-a",
    );
    await expect(page.locator("#table-cells-merged-touch-feedback")).toHaveValue(
      "touch \u00b7 touchend \u00b7 table-cells-merged-name-a",
    );
    await header.tap();
    await expect(page.locator("#table-cells-merged-feedback")).toHaveValue(
      "header · click · table-cells-merged-name-header",
    );
    await expect.poll(() => run.entries.length).toBe(3);
    expect(run.entries.map((entry) => entry.path)).toEqual([
      "/events/table-cells/merged/touch",
      "/events/table-cells/merged/cell",
      "/events/table-cells/merged/header",
    ]);
    expect(run.entries.map((entry) => entry.envelope.data)).toMatchObject([
      { type: "touchend", currentTargetID: "table-cells-merged-name-a" },
      { type: "click", currentTargetID: "table-cells-merged-name-a" },
      { type: "click", currentTargetID: "table-cells-merged-name-header" },
    ]);
    await healthy(page, run);
    await capture(page, "merged");
  });
});

test.describe("Table cell declarations desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("two by two merged cells stay in the fixed column boundary during real horizontal and vertical wheel scrolling", async ({
    page,
  }) => {
    const run = await open(page, "fixed"),
      table = root(page, "table-cells-fixed-table"),
      body = table.locator(".ant-table-body"),
      header = table.locator(".ant-table-header"),
      merged = page.locator("#table-cells-fixed-group-s01"),
      first = table.locator('tr[data-row-key="s01"]'),
      second = table.locator('tr[data-row-key="s02"]'),
      last = first.locator('[data-antgo-table-cell="balance"]');
    await expect(merged).toHaveAttribute("rowspan", "2");
    await expect(merged).toHaveAttribute("colspan", "2");
    await expect(merged).toHaveJSProperty("tagName", "TH");
    await expect(merged).toHaveAttribute("scope", "rowgroup");
    await expect(first.locator('[data-antgo-table-cell="name"]')).toHaveCount(0);
    await expect(
      second.locator('[data-antgo-table-cell="department"],[data-antgo-table-cell="name"]'),
    ).toHaveCount(0);
    await expect(first).toHaveClass(/table-cells-even/);
    await expect(first).toHaveClass(/table-cells-semantic-row/);
    await expect(second).toHaveClass(/table-cells-odd/);
    await expect(first).toHaveAttribute("data-business-index", "0");
    await expect(second).toHaveAttribute("data-business-index", "1");
    await expect(first).toHaveAttribute("aria-label", "项目 01收支");
    await expect(merged).toHaveCSS("position", "sticky");
    await expect(last).toHaveCSS("position", "sticky");
    const before = { merged: await merged.boundingBox(), last: await last.boundingBox() };
    await body.hover();
    await page.mouse.wheel(180, 80);
    await expect.poll(() => body.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    const left = await body.evaluate((node) => node.scrollLeft);
    await expect.poll(() => header.evaluate((node) => node.scrollLeft)).toBe(left);
    const after = { merged: await merged.boundingBox(), last: await last.boundingBox() };
    if (!before.merged || !before.last || !after.merged || !after.last)
      throw Error("actual fixed merged cells missing");
    expect(after.merged.x).toBeCloseTo(before.merged.x, 1);
    expect(after.last.x + after.last.width).toBeCloseTo(before.last.x + before.last.width, 1);
    run.observations.scrolling = {
      before,
      after,
      scrollLeft: left,
      scrollTop: await body.evaluate((node) => node.scrollTop),
    };
    expect(run.entries).toEqual([]);
    await healthy(page, run);
    await capture(page, "fixed");
  });

  test("cell, expand and row callbacks keep source order while Go drafts and focus survive sorting and Region refresh", async ({
    page,
  }) => {
    const run = await open(page, "content"),
      id = "table-cells-content-table",
      table = root(page, id),
      note = page.getByRole("textbox", { name: "成员备注 a", exact: true }),
      renderPath = "/queries/table-cells/content/render";
    await keysAre(page, id, ["a", "b", "c"]);
    await note.fill("成员 a 的核对草稿");
    await page.locator("#table-cells-content-name-a").click();
    await expect(
      table
        .locator("[data-antgo-table-expanded-row]")
        .filter({ hasText: "Alice \u7684\u6838\u5bf9\u8be6\u60c5" }),
    ).toHaveAttribute("data-antgo-table-expanded-open", "true");
    await expect(table.getByText("Alice 的核对详情", { exact: true })).toBeVisible();
    await expect(note).toHaveValue("成员 a 的核对草稿");
    await expect
      .poll(() => run.entries.filter((entry) => entry.path.startsWith("/events/")).length)
      .toBe(3);
    const events = run.entries.filter((entry) => entry.path.startsWith("/events/"));
    expect(events.map((entry) => entry.path)).toEqual([
      "/events/table-cells/content/cell",
      "/events/table-cells/content/expand",
      "/events/table-cells/content/row",
    ]);
    expect(events[0]?.envelope.data).toMatchObject({
      type: "click",
      currentTargetID: "table-cells-content-name-a",
    });
    expect(events[1]?.envelope.data).toMatchObject({ expanded: true });
    expect(events[2]?.envelope.data).toMatchObject({
      type: "click",
      currentTargetID: "table-cells-content-row-a",
    });
    const original = await note.elementHandle();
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
      await table.locator('[data-antgo-table-sort="age"]').click();
      await expect.poll(() => ready).toBe(true);
      await note.focus();
      await expect(note).toBeFocused();
      release();
      await keysAre(page, id, ["b", "a", "c"]);
      await expect(note).toHaveValue("成员 a 的核对草稿");
      await expect(note).toBeFocused();
      run.observations.inputIdentityAfterRenderer = await note.evaluate(
        (node, before) => node === before,
        original,
      );
    } finally {
      release();
      await page.unroute(match);
    }
    await expect(page.locator("#table-cells-content-row-a")).toHaveAttribute(
      "data-business-index",
      "1",
    );
    const beforeRefresh = await note.elementHandle();
    await action(page, "refresh");
    await expect(page.locator("#table-cells-content-revision")).toHaveText("内容版本：1");
    await keysAre(page, id, ["b", "a", "c"]);
    await expect(note).toHaveValue("成员 a 的核对草稿");
    await expect(table.getByText("Alice 的核对详情", { exact: true })).toBeVisible();
    run.observations.inputIdentityAfterRegion = await note.evaluate(
      (node, before) => node === before,
      beforeRefresh,
    );
    await healthy(page, run);
    await capture(page, "content");
    await action(page, "remove");
    await expect(page.locator("#table-cells-content-removed")).toBeVisible();
    await expect(table).toHaveCount(0);
    await expect(note).toHaveCount(0);
    await healthy(page, run);
  });
});
