import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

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
  root(page, id).locator("[data-antgo-table-row]:not([data-antgo-table-virtual-extra-row])");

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
    if (request.method() !== "POST" || !/^\/(events|queries|actions)\/table-virtual\//.test(path))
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
        if (!response) throw Error("Table Virtual response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { tableVirtualHealth: health });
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
  const response = await page.goto(`/components/table?virtual=${group}&csp=strict`);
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
            window as unknown as { tableVirtualHealth: Health }
          ).tableVirtualHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
}
async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/table-virtual/content/${name}`,
  );
  await page.locator(`#table-virtual-content-${name}`).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  await completed(page, (await response.json()).request);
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
    () => (window as unknown as { tableVirtualHealth: Health }).tableVirtualHealth,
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
  const section = page.locator(`#table-virtual-${group}`);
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
    path: test.info().outputPath(`table-virtual-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { tableVirtualHealth: Health }).tableVirtualHealth,
  );
  await writeFile(
    test.info().outputPath("table-virtual-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

const table = (page: Page, group: string) => root(page, `table-virtual-${group}-table`);
const holder = (page: Page, group: string) =>
  table(page, group).locator("[data-antgo-table-virtual-holder]");
const row = (page: Page, group: string, key: string) =>
  table(page, group).locator(
    `[data-row-key="${key}"][data-antgo-table-row]:not([data-antgo-table-virtual-extra-row])`,
  );

async function inventory(page: Page, group: string) {
  return page.evaluate((id) => {
    const root = document.getElementById(id),
      bank = document.querySelector<HTMLTemplateElement>(
        `template[data-antgo-table-sources="${id}"]`,
      );
    if (!root || !bank) throw Error("actual virtual Table source bank missing");
    const rows = [...root.querySelectorAll<HTMLElement>("[data-antgo-table-row]")],
      bankKeys: string[] = [];
    let templates = 0;
    const walk = (parent: ParentNode) => {
      for (const child of parent.children) {
        if (child instanceof HTMLTemplateElement) {
          templates++;
          walk(child.content);
        } else {
          if (
            child instanceof HTMLInputElement &&
            child.getAttribute("aria-label")?.startsWith("虚拟备注 ")
          )
            bankKeys.push(child.getAttribute("aria-label")?.slice(5) ?? "");
          walk(child);
        }
      }
    };
    walk(bank.content);
    return {
      rows: rows.map((node) => node.getAttribute("data-row-key")),
      divRows: rows.every((node) => node.tagName === "DIV"),
      tbody: root.querySelectorAll("tbody").length,
      templates,
      bankKeys,
      liveKeys: [...root.querySelectorAll<HTMLInputElement>('input[aria-label^="虚拟备注 "]')].map(
        (node) => node.getAttribute("aria-label")?.slice(5),
      ),
    };
  }, `table-virtual-${group}-table`);
}
async function bounded(page: Page, group: string) {
  const actual = await inventory(page, group);
  expect(actual.tbody).toBe(0);
  expect(actual.divRows).toBe(true);
  expect(actual.rows.length).toBeGreaterThan(0);
  expect(actual.rows.length).toBeLessThan(60);
  expect(actual.templates).toBeLessThan(100);
  for (const key of [...actual.liveKeys, ...actual.bankKeys]) expect(actual.rows).toContain(key);
  return actual;
}
async function touchScroll(page: Page, axis: "x" | "y") {
  const surface = holder(page, "merged");
  await surface.scrollIntoViewIfNeeded();
  const box = await surface.boundingBox();
  if (!box) throw Error("actual virtual touch surface missing");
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
          { x: x - (axis === "x" ? step * 18 : 0), y: y - (axis === "y" ? step * 22 : 0), id: 1 },
        ],
      });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

test.describe("Table real Virtual desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("thousands of scalar records use a bounded div window, fixed columns, native bar drag and Ref far key", async ({
    page,
  }) => {
    const run = await open(page, "data"),
      root = table(page, "data"),
      surface = holder(page, "data"),
      header = root.locator(".ant-table-header"),
      name = row(page, "data", "s01").locator('[data-antgo-table-cell="name"]'),
      balance = row(page, "data", "s01").locator('[data-antgo-table-cell="balance"]');
    await expect(root.locator("[data-antgo-table-virtual-root]")).toHaveCount(1);
    run.observations.initial = await bounded(page, "data");
    await row(page, "data", "s01").locator('input[type="checkbox"]').check();
    await expect(page.locator("#table-virtual-data-result")).toHaveValue("已选择 1 项 · single");
    const before = { name: await name.boundingBox(), balance: await balance.boundingBox() };
    await surface.hover();
    await page.mouse.wheel(100, 0);
    await expect.poll(() => header.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    const after = { name: await name.boundingBox(), balance: await balance.boundingBox() };
    if (!before.name || !before.balance || !after.name || !after.balance)
      throw Error("actual virtual fixed cells missing");
    expect(after.name.x).toBeCloseTo(before.name.x, 1);
    expect(after.balance.x + after.balance.width).toBeCloseTo(
      before.balance.x + before.balance.width,
      1,
    );
    const thumb = root.locator(
        '[data-antgo-table-virtual-root] > [data-antgo-table-virtual-scrollbar="horizontal"] > [data-antgo-table-virtual-scrollbar-thumb]',
      ),
      box = await thumb.boundingBox(),
      left = await header.evaluate((node) => node.scrollLeft);
    if (!box || box.height <= 0) throw Error("native virtual horizontal thumb missing");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => header.evaluate((node) => node.scrollLeft)).toBeGreaterThan(left);
    run.observations.horizontal = {
      before,
      after,
      scrollLeft: await header.evaluate((node) => node.scrollLeft),
    };
    await surface.hover();
    await page.mouse.wheel(0, 280);
    await expect
      .poll(() => bodyRows(page, "table-virtual-data-table").first().getAttribute("data-row-key"))
      .not.toBe("s01");
    await page.locator("#table-virtual-data-far").click();
    await expect(row(page, "data", "s2501")).toBeInViewport();
    run.observations.far = await bounded(page, "data");
    await row(page, "data", "s2501").locator('input[type="checkbox"]').check();
    await expect(page.locator("#table-virtual-data-result")).toHaveValue("已选择 2 项 · single");
    await page.locator("#table-virtual-data-top").click();
    await expect(row(page, "data", "s01").locator('input[type="checkbox"]')).toBeChecked();
    await expect(root.locator("[data-antgo-table-sticky-scroll]")).toHaveCount(0);
    await healthy(page, run);
    expect(run.entries.map((entry) => entry.path)).toEqual([
      "/events/table-virtual/data/change",
      "/events/table-virtual/data/change",
    ]);
    await capture(page, "data");
  });

  test("only current Go window is prepared, with expanded heights, draft focus, sorting and Region cleanup", async ({
    page,
  }) => {
    const run = await open(page, "content"),
      root = table(page, "content"),
      note = page.getByRole("textbox", { name: "虚拟备注 s01", exact: true }),
      renderPath = "/queries/table-virtual/content/render";
    run.observations.initial = await bounded(page, "content");
    await note.fill("项目 01 的虚拟核对草稿");
    const initialRenderIndex = await note.getAttribute("data-virtual-render-index");
    expect(initialRenderIndex).toBe("1");
    await row(page, "content", "s01").locator("[data-antgo-table-expand]").click();
    const detail = root.getByText(/^项目 01 的核对说明：/);
    await expect(detail).toBeVisible();
    const expanded = detail.locator(".."),
      height = await expanded.evaluate((node) => node.getBoundingClientRect().height);
    expect(height).toBeGreaterThanOrEqual(112);
    await expect(note).toHaveValue("项目 01 的虚拟核对草稿");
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
      await root.locator('[data-antgo-table-sort="income"]').click();
      await expect.poll(() => ready).toBe(true);
      await note.focus();
      await expect(note).toBeFocused();
      release();
      await expect(bodyRows(page, "table-virtual-content-table").first()).toHaveAttribute(
        "data-row-key",
        "s01",
      );
      await expect(note).toHaveValue("项目 01 的虚拟核对草稿");
      await expect(note).toBeFocused();
      const currentRowIndex = await row(page, "content", "s01").getAttribute(
        "data-antgo-table-virtual-index",
      );
      if (currentRowIndex === null) throw Error("actual virtual row index missing after sorting");
      await expect(note).toHaveAttribute("data-virtual-render-index", currentRowIndex);
      const currentRenderIndex = await note.getAttribute("data-virtual-render-index");
      expect(currentRenderIndex).toBe("0");
      expect(currentRenderIndex).not.toBe(initialRenderIndex);
      run.observations.renderIndex = {
        before: initialRenderIndex,
        after: currentRenderIndex,
        row: currentRowIndex,
      };
      run.observations.inputIdentityAfterRenderer = await note.evaluate(
        (node, before) => node === before,
        original,
      );
    } finally {
      release();
      await page.unroute(match);
    }
    const beforeRefresh = await note.elementHandle();
    await action(page, "refresh");
    await expect(page.locator("#table-virtual-content-revision")).toHaveText("内容版本：1");
    await expect(note).toHaveValue("项目 01 的虚拟核对草稿");
    await expect(detail).toBeVisible();
    run.observations.inputIdentityAfterRegion = await note.evaluate(
      (node, before) => node === before,
      beforeRefresh,
    );
    await expect(root.locator("tfoot.ant-table-summary")).toHaveText(
      "本页共 300 项，备注按可见记录提供",
    );
    run.observations.refreshed = await bounded(page, "content");
    await healthy(page, run);
    await capture(page, "content");
    await page.locator("#table-virtual-content-far").click();
    await expect(page.getByRole("textbox", { name: "虚拟备注 s201", exact: true })).toBeVisible();
    await expect(note).toHaveCount(0);
    const far = await bounded(page, "content");
    expect(far.bankKeys).not.toContain("s01");
    expect(far.liveKeys).not.toContain("s01");
    await healthy(page, run);
    run.observations.far = await bounded(page, "content");
    const old = await holder(page, "content").elementHandle();
    await action(page, "remove");
    await expect(page.locator("#table-virtual-content-removed")).toBeVisible();
    await expect(root).toHaveCount(0);
    await expect(page.locator("[data-antgo-table-virtual-root]")).toHaveCount(0);
    expect(await old?.evaluate((node) => node.isConnected)).toBe(false);
    await healthy(page, run);
  });
});

test.describe("Table real Virtual touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("row spans crossing the window use extra div rows and hidden placeholders after real touch scrolling", async ({
    page,
  }) => {
    const run = await open(page, "merged"),
      root = table(page, "merged"),
      ordinary = bodyRows(page, "table-virtual-merged-table");
    run.observations.initial = await bounded(page, "merged");
    await expect(row(page, "merged", "s05").locator('[data-antgo-table-cell="income"]')).toHaveCSS(
      "visibility",
      "hidden",
    );
    await expect(
      root.locator("[data-antgo-table-virtual-extra-row] .table-virtual-batch").first(),
    ).toHaveCSS("visibility", "visible");
    await touchScroll(page, "y");
    await expect.poll(() => ordinary.first().getAttribute("data-row-key")).not.toBe("s01");
    await touchScroll(page, "x");
    await expect
      .poll(() => root.locator(".ant-table-header").evaluate((node) => node.scrollLeft))
      .toBeGreaterThan(0);
    const extra = root.locator("[data-antgo-table-virtual-extra-row]");
    await expect.poll(() => extra.count()).toBeGreaterThan(0);
    await expect(extra.first()).toHaveJSProperty("tagName", "DIV");
    await expect(extra.first().locator(".table-virtual-batch")).toHaveText(/批次 \d+/);
    run.observations.scrolled = await bounded(page, "merged");
    await healthy(page, run);
    expect(run.entries.some((entry) => entry.path === "/queries/table-virtual/merged/render")).toBe(
      true,
    );
    await capture(page, "merged");
  });
});

test("Virtual grouped headers retain row and column spans across downward and reverse wheel updates", async ({
  page,
}) => {
  const run = await open(page, "merged"),
    root = table(page, "merged"),
    viewport = holder(page, "merged");
  const ordinary = bodyRows(page, "table-virtual-merged-table");
  await expect(root.locator(".ant-table-thead > tr")).toHaveCount(2);
  await expect(root.locator('th[data-antgo-table-header="project"]')).toHaveAttribute(
    "colspan",
    "2",
  );
  await expect(root.locator('th[data-antgo-table-header="department"]')).toHaveAttribute(
    "rowspan",
    "2",
  );
  const original = await ordinary.first().getAttribute("data-row-key");
  await viewport.hover();
  for (const delta of [870, 980, -750, -1600]) {
    const before = await ordinary.first().getAttribute("data-row-key");
    const response = page.waitForResponse("**/queries/table-virtual/merged/render");
    await page.mouse.wheel(0, delta);
    expect((await response).status()).toBe(200);
    await expect.poll(() => ordinary.first().getAttribute("data-row-key")).not.toBe(before);
    await bounded(page, "merged");
    const current = await ordinary.evaluateAll((rows) =>
      rows.map((n) => n.getAttribute("data-row-key")),
    );
    expect(new Set(current).size).toBe(current.length);
    await expect(
      root.locator("[data-antgo-table-virtual-extra-row] .table-virtual-batch").first(),
    ).toBeVisible();
  }
  await expect(ordinary.first()).toHaveAttribute("data-row-key", original ?? "");
  await expect(row(page, "merged", "s05").locator('[data-antgo-table-cell="income"]')).toHaveCSS(
    "visibility",
    "hidden",
  );
  await healthy(page, run);
});

test("Virtual Table keeps each wheel frame filled without repainting retained records or headers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 979, height: 854 });
  const healthy = await openComponent(page, "/components/table?example=table-demo-virtual-list");
  const table = page.locator("#table-window");
  const viewport = table.locator("[data-antgo-table-virtual-holder]");
  await viewport.scrollIntoViewIfNeeded();
  const rows = viewport.locator("[data-antgo-table-row]");
  await expect(rows.first()).toHaveAttribute("data-row-key", "0");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  const trace = await viewport.evaluate(async (holder) => {
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const visible = () => [...holder.querySelectorAll<HTMLElement>("[data-antgo-table-row]")];
    const header = holder.closest("#table-window")?.querySelector("thead");
    if (!header) throw Error("missing virtual header");
    await nextFrame();
    await nextFrame();
    const retained = visible()[5];
    if (!retained) throw Error("missing overlapping row");
    let writes = 0;
    const observer = new MutationObserver((changes) => {
      writes += changes.length;
    });
    const options = { attributes: true, childList: true, subtree: true };
    observer.observe(header, options);
    observer.observe(retained, options);
    let gaps = 0,
      reused = false,
      maxRows = 0;
    for (const deltaY of [170, 530, 460, 360, -510, -250, 350, 420]) {
      holder.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY }));
      await nextFrame();
      const items = visible(),
        box = holder.getBoundingClientRect();
      if (deltaY === 170) reused = items.includes(retained);
      maxRows = Math.max(maxRows, items.length);
      const first = items[0],
        last = items.at(-1);
      if (
        !first ||
        !last ||
        first.getBoundingClientRect().top > box.top + 1 ||
        last.getBoundingClientRect().bottom < box.bottom - 1
      )
        gaps++;
    }
    await nextFrame();
    observer.disconnect();
    return { writes, reused, gaps, maxRows, top: holder.scrollTop };
  });
  expect(trace).toMatchObject({ writes: 0, reused: true, gaps: 0, top: 1530 });
  expect(trace.maxRows).toBeLessThanOrEqual(11);
  await viewport.hover();
  await page.mouse.wheel(360, 0);
  await expect
    .poll(() => table.locator(".ant-table-header").evaluate((node) => node.scrollLeft))
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Scroll To index 999" }).click();
  await expect(viewport.locator('[data-row-key="999"]')).toBeVisible();
  expect(requests).toEqual([]);
  await healthy();
});

for (const example of ["virtual-list", "fixed-columns", "fixed-columns-header"]) {
  test(`Table ${example} releases overlapping fixed columns on narrow containers and restores them`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 854 });
    const healthy = await openComponent(page, `/components/table?example=table-demo-${example}`);
    const table = page.locator(".demo-stage [data-antgo-component=table]").first();
    const row = table.locator("[data-antgo-table-row]").first();
    const header = table.locator("thead tr").first();
    const first = row.locator(".ant-table-cell").first(),
      last = row.locator(".ant-table-cell").last();
    const lastHeader = header.locator(".ant-table-cell-fix-end").last();
    const viewport = table
      .locator(
        "[data-antgo-table-virtual-holder], [data-antgo-table-content], [data-antgo-table-scroll-body]",
      )
      .first();
    await viewport.scrollIntoViewIfNeeded();
    await expect(first).toHaveCSS("position", "relative");
    await expect(last).toHaveCSS("position", "relative");
    await expect(lastHeader).toHaveCSS("position", "relative");
    await expect(first).toBeInViewport();
    const distance = async () => {
      const edge = await viewport.evaluate((n) => n.getBoundingClientRect().left + n.clientWidth);
      const right = await last.evaluate((n) => n.getBoundingClientRect().right);
      const head = await lastHeader.evaluate((n) => n.getBoundingClientRect().right);
      return Math.max(Math.abs(right - edge), Math.abs(right - head));
    };
    await viewport.hover();
    await page.mouse.wheel(5000, 0);
    await expect.poll(distance).toBeLessThanOrEqual(2);
    await expect(first).not.toBeInViewport();
    await page.setViewportSize({ width: 1280, height: 854 });
    await expect(first).toHaveCSS("position", "sticky");
    await expect(last).toHaveCSS("position", "sticky");
    await expect(lastHeader).toHaveCSS("position", "sticky");
    // The controls above this table wrap differently after the resize.
    await viewport.scrollIntoViewIfNeeded();
    await expect(first).toBeInViewport();
    await expect
      .poll(async () => {
        const edge = await viewport.evaluate((n) => n.getBoundingClientRect().left);
        return Math.abs((await first.evaluate((n) => n.getBoundingClientRect().left)) - edge);
      })
      .toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 390, height: 854 });
    await expect(first).toHaveCSS("position", "relative");
    await healthy();
  });
}
