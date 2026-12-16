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
const table = (page: Page, group: string) => page.locator(`#table-sticky-${group}-table`);
const totals = (page: Page, group: string) =>
  table(page, group).locator('tr[data-sticky-summary="totals"]');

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
    if (request.method() !== "POST" || !/^\/(queries|actions)\/table-sticky\//.test(path)) return;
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
        if (!response) throw Error("Table Sticky response missing");
        const text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { tableStickyHealth: health });
    document.addEventListener("antgo:error", (event) => {
      const describe = (error: unknown): string => {
        if (!(error instanceof Error)) return String(error);
        const nested = error instanceof AggregateError ? error.errors.map(describe) : [];
        return [error.message, error.stack, ...nested].join("\n");
      };
      health.errors.push(describe((event as CustomEvent).detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/table?sticky=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle(/Table/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator(`#table-sticky-${group} h2,#table-sticky-${group} h3`)).toBeVisible();
  const identity = await page.locator("#antgo-config").evaluate((node) => {
    const config = JSON.parse(node.textContent ?? "{}");
    return { build: config.build, protocol: config.protocol, resources: config.resources.length };
  });
  const run = { entries, errors, jobs, observations, identity };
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
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { tableStickyHealth: Health }).tableStickyHealth,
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

async function snapshot(page: Page, group: string) {
  const section = page.locator(`#table-sticky-${group}`);
  await page.mouse.move(2, 2);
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
    path: test.info().outputPath(`table-sticky-${group}.png`),
    caret: "initial",
  });
}

async function pinWindow(page: Page, group: string) {
  await page
    .locator(`#table-sticky-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  const before = await page.evaluate(() => scrollY);
  const distance = await table(page, group)
    .locator(".ant-table-body")
    .evaluate((node) =>
      Math.max(1, Math.min(360, node.getBoundingClientRect().bottom - innerHeight - 32)),
    );
  await page.mouse.move(900, 600);
  await page.mouse.wheel(0, distance);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
  const header = table(page, group).locator(".ant-table-header");
  await expect(header).toHaveClass(/ant-table-sticky-holder/);
  await expect(header).toHaveCSS("position", "sticky");
  await expect(header).toHaveCSS("top", "72px");
  await expect
    .poll(() => header.evaluate((node) => Math.round(node.getBoundingClientRect().top)))
    .toBe(72);
}

async function synced(page: Page, group: string) {
  const root = table(page, group),
    body = root.locator(".ant-table-body"),
    left = await body.evaluate((node) => node.scrollLeft);
  expect(left).toBeGreaterThan(0);
  for (const selector of [".ant-table-header", "div.ant-table-summary"])
    if (await root.locator(selector).count())
      await expect
        .poll(() =>
          root.evaluate((node, selector) => {
            const body = node.querySelector<HTMLElement>(".ant-table-body"),
              holder = node.querySelector<HTMLElement>(selector);
            if (!body || !holder) throw Error("missing real synchronized scroll targets");
            return Math.abs(holder.scrollLeft - body.scrollLeft);
          }, selector),
        )
        .toBeLessThan(1);
  return body.evaluate((node) => node.scrollLeft);
}

async function drag(page: Page, group: string) {
  const root = table(page, group),
    thumb = root.locator("[data-antgo-table-sticky-thumb]"),
    track = root.locator("[data-antgo-table-sticky-scroll]");
  await expect(thumb).toBeVisible();
  const box = await thumb.boundingBox();
  if (!box || box.height <= 0) throw Error("actual native sticky scrollbar has no draggable area");
  const before = await root.locator(".ant-table-body").evaluate((node) => node.scrollLeft);
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2);
  await page.mouse.down();
  await expect(thumb).toHaveClass(/ant-table-sticky-scroll-bar-active/);
  await page.mouse.move(box.x + box.width * 0.45 + 90, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(thumb).not.toHaveClass(/ant-table-sticky-scroll-bar-active/);
  await expect
    .poll(() => root.locator(".ant-table-body").evaluate((node) => node.scrollLeft))
    .toBeGreaterThan(before);
  const left = await synced(page, group);
  return {
    left,
    track: await track.boundingBox(),
    thumb: await thumb.boundingBox(),
    bodyWidth: await root.locator(".ant-table-body").evaluate((node) => node.clientWidth),
    scrollWidth: await root.locator(".ant-table-body").evaluate((node) => node.scrollWidth),
  };
}

async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/table-sticky/content/${name}`,
  );
  await page.locator(`#table-sticky-content-${name}`).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  const request = (await response.json()).request;
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (window as unknown as { tableStickyHealth: Health }).tableStickyHealth.complete.includes(
            request,
          ),
        request,
      ),
    )
    .toBe(true);
}

async function touchScroll(page: Page, selector: string, axis: "x" | "y") {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw Error("missing real Table touch surface");
  const session = await page.context().newCDPSession(page),
    x = box.x + Math.min(box.width * 0.8, 240),
    y = box.y + Math.min(box.height * 0.75, 240);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (let step = 1; step <= 8; step++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          { x: x - (axis === "x" ? step * 16 : 0), y: y - (axis === "y" ? step * 20 : 0), id: 1 },
        ],
      });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { tableStickyHealth: Health }).tableStickyHealth,
  );
  await writeFile(
    test.info().outputPath("table-sticky-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

test.describe("Table Sticky desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("window header, bottom Summary and fixed columns follow real wheel and scrollbar drag", async ({
    page,
  }) => {
    const run = await open(page, "window"),
      root = table(page, "window"),
      footer = root.locator("div.ant-table-summary");
    await expect(totals(page, "window").locator("td")).toHaveText([
      "本页合计",
      "24 项",
      "37800",
      "9960",
      "27840",
    ]);
    await pinWindow(page, "window");
    await expect(footer).toHaveCSS("position", "sticky");
    await expect(footer).toHaveCSS("bottom", "16px");
    const fixed = totals(page, "window").locator("td"),
      before = [await fixed.first().boundingBox(), await fixed.last().boundingBox()];
    run.observations.drag = await drag(page, "window");
    const after = [await fixed.first().boundingBox(), await fixed.last().boundingBox()];
    expect(after[0]?.x).toBeCloseTo(before[0]?.x ?? Number.NaN, 1);
    expect((after[1]?.x ?? 0) + (after[1]?.width ?? 0)).toBeCloseTo(
      (before[1]?.x ?? 0) + (before[1]?.width ?? 0),
      1,
    );
    run.observations.fixedCells = { before, after };
    expect(run.entries).toEqual([]);
    await healthy(page, run);
    await snapshot(page, "window");
  });

  test("sticky Go Summary draft and focus survive Renderer and Region, then removal cleans the scrollbar", async ({
    page,
  }) => {
    const run = await open(page, "content"),
      root = table(page, "content"),
      note = page.getByRole("textbox", { name: "Sticky 汇总备注", exact: true }),
      renderPath = "/queries/table-sticky/content/render";
    await expect(totals(page, "content").locator("td")).toHaveText([
      "本页合计",
      "16 项",
      "22000",
      "6000",
      "16000",
    ]);
    await note.fill("粘性汇总核对草稿");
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
      await root.locator(".ant-pagination-item-2").click();
      await expect.poll(() => ready).toBe(true);
      await note.click();
      await expect(note).toBeFocused();
      release();
      await expect(totals(page, "content").locator("td")).toHaveText([
        "本页合计",
        "16 项",
        "34800",
        "8560",
        "26240",
      ]);
      await expect(note).toHaveValue("粘性汇总核对草稿");
      await expect(note).toBeFocused();
      run.observations.inputIdentityAfterRenderer = await note.evaluate(
        (node, before) => node === before,
        original,
      );
    } finally {
      release();
      await page.unroute(match);
    }
    await pinWindow(page, "content");
    run.observations.drag = await drag(page, "content");
    const beforeRefresh = await note.elementHandle(),
      oldBar = await root.locator("[data-antgo-table-sticky-scroll]").elementHandle();
    await action(page, "refresh");
    await expect(page.locator("#table-sticky-content-revision")).toHaveText("内容版本：1");
    await expect(root.locator(".ant-pagination-item-2")).toHaveClass(/ant-pagination-item-active/);
    await expect(totals(page, "content").locator("td").nth(2)).toHaveText("34800");
    await expect(note).toHaveValue("粘性汇总核对草稿");
    run.observations.inputIdentityAfterRegion = await note.evaluate(
      (node, before) => node === before,
      beforeRefresh,
    );
    expect(await oldBar?.evaluate((node) => node.isConnected)).toBe(false);
    await pinWindow(page, "content");
    await expect(root.locator("[data-antgo-table-sticky-scroll]")).toHaveCount(1);
    run.observations.restoredScrollLeft = await synced(page, "content");
    await healthy(page, run);
    await snapshot(page, "content");
    const removedBar = await root.locator("[data-antgo-table-sticky-scroll]").elementHandle();
    await action(page, "remove");
    await expect(page.locator("#table-sticky-content-removed")).toBeVisible();
    await expect(root).toHaveCount(0);
    await expect(note).toHaveCount(0);
    await expect(page.locator("[data-antgo-table-sticky-scroll]")).toHaveCount(0);
    expect(await removedBar?.evaluate((node) => node.isConnected)).toBe(false);
    await page.mouse.wheel(0, -200);
    expect(run.entries.filter((entry) => entry.path === renderPath)).toHaveLength(2);
    await healthy(page, run);
  });
});

test.describe("Table Sticky touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("local container keeps zero and negative offsets and follows trusted vertical and horizontal gestures", async ({
    page,
  }) => {
    const run = await open(page, "container"),
      surface = page.locator("#table-sticky-scroll-container"),
      root = table(page, "container"),
      header = root.locator(".ant-table-header");
    await surface.scrollIntoViewIfNeeded();
    const pageY = await page.evaluate(() => scrollY);
    await touchScroll(page, "#table-sticky-scroll-container", "y");
    await expect.poll(() => surface.evaluate((node) => node.scrollTop)).toBeGreaterThan(96);
    await expect
      .poll(() => page.evaluate((pageY) => Math.abs(scrollY - pageY), pageY))
      .toBeLessThan(1);
    await expect(header).toHaveCSS("top", "0px");
    await expect(header).toHaveCSS("position", "sticky");
    await expect
      .poll(async () => {
        const outer = await surface.boundingBox(),
          pinned = await header.boundingBox();
        return Math.abs((pinned?.y ?? Number.NaN) - (outer?.y ?? Number.NaN) - 1);
      })
      .toBeLessThan(1);
    await expect(totals(page, "container").locator("td")).toHaveText([
      "本页合计",
      "18 项",
      "25650",
      "6930",
      "18720",
    ]);
    expect(
      await totals(page, "container").evaluate((node) => !!node.closest(".ant-table-header")),
    ).toBe(true);
    await touchScroll(page, "#table-sticky-scroll-container", "x");
    run.observations.scrollLeft = await synced(page, "container");
    const bar = root.locator("[data-antgo-table-sticky-scroll]");
    await expect(bar).toHaveCount(1);
    await expect(bar).toHaveCSS("bottom", "-2px");
    run.observations.scrollTop = await surface.evaluate((node) => node.scrollTop);
    run.observations.header = await header.boundingBox();
    run.observations.container = await surface.boundingBox();
    expect(run.entries).toEqual([]);
    await healthy(page, run);
    await snapshot(page, "container");
  });
});
