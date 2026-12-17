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
    if (request.method() !== "POST" || !/^\/(events|queries|actions)\/table-selection\//.test(path))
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
        if (!response) throw Error("Table Selection response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { tableSelectionHealth: health });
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
  const response = await page.goto(`/components/table?selection=${group}&csp=strict`);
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
            window as unknown as { tableSelectionHealth: Health }
          ).tableSelectionHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
}
async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/table-selection/content/${name}`,
  );
  await page.locator(`#table-selection-content-${name}`).click();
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
    () => (window as unknown as { tableSelectionHealth: Health }).tableSelectionHealth,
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
  const section = page.locator(`#table-selection-${group}`);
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
    path: test.info().outputPath(`table-selection-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { tableSelectionHealth: Health }).tableSelectionHealth,
  );
  await writeFile(
    test.info().outputPath("table-selection-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

const row = (page: Page, group: string, key: string) =>
  root(page, `table-selection-${group}-table`).locator(`tr[data-row-key="${key}"]`);
const check = (page: Page, group: string, key: string) =>
  row(page, group, key).locator('input[type="checkbox"],input[type="radio"]');

test.describe("Table radio selection touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("actual radios keep disabled props and call OnSelect before Change with the native event", async ({
    page,
  }) => {
    const run = await open(page, "radio"),
      a = check(page, "radio", "a"),
      b = check(page, "radio", "b"),
      c = check(page, "radio", "c");
    await expect(a).toHaveAttribute("name", "preferred-member");
    await expect(a).toHaveAttribute("aria-label", "Alice");
    await expect(b).toBeDisabled();
    await a.tap();
    await expect(a).toBeChecked();
    await expect(c).not.toBeChecked();
    await expect(page.locator("#table-selection-radio-selected")).toHaveValue("Alice · click");
    await expect(page.locator("#table-selection-radio-feedback")).toHaveValue("single · a");
    const disabled = await b.boundingBox();
    if (!disabled) throw Error("actual disabled radio missing");
    await page.touchscreen.tap(disabled.x + disabled.width / 2, disabled.y + disabled.height / 2);
    await expect(a).toBeChecked();
    await expect(b).not.toBeChecked();
    await c.tap();
    await expect(c).toBeChecked();
    await expect(a).not.toBeChecked();
    await expect(page.locator("#table-selection-radio-selected")).toHaveValue("Carol · click");
    await expect(page.locator("#table-selection-radio-feedback")).toHaveValue("single · c");
    await expect.poll(() => run.entries.length).toBe(4);
    expect(run.entries.map((entry) => entry.path)).toEqual([
      "/events/table-selection/radio/select",
      "/events/table-selection/radio/change",
      "/events/table-selection/radio/select",
      "/events/table-selection/radio/change",
    ]);
    for (const [index, key] of ["a", "c"].entries()) {
      const selected = run.entries[index * 2]?.envelope.data as {
          record: unknown;
          selected: boolean;
          nativeEvent: { type: string; targetID: string };
        },
        changed = run.entries[index * 2 + 1]?.envelope.data as {
          selectedRowKeys: string[];
          info: { type: string };
        };
      expect(readComputed(selected.record)).toMatchObject({ key });
      expect(selected.selected).toBe(true);
      expect(selected.nativeEvent.type).toBe("click");
      expect(selected.nativeEvent.targetID).toBe(
        await check(page, "radio", key).getAttribute("id"),
      );
      expect(changed.selectedRowKeys).toEqual([key]);
      expect(changed.info.type).toBe("single");
    }
    await healthy(page, run);
    await capture(page, "radio");
  });
});

test.describe("Table selection and Ref desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("non-strict tree checks keep disabled boundaries and use builtin plus Go business menu actions", async ({
    page,
  }) => {
    const run = await open(page, "tree"),
      table = root(page, "table-selection-tree-table"),
      parent = check(page, "tree", "a"),
      child = check(page, "tree", "a1"),
      archived = check(page, "tree", "a2"),
      other = check(page, "tree", "b"),
      frozen = check(page, "tree", "c");
    await expect(archived).toBeDisabled();
    await expect(frozen).toBeDisabled();
    await expect(table.locator('thead input[type="checkbox"]')).toHaveAttribute(
      "aria-label",
      "选择所有可用项目",
    );
    await parent.check();
    await expect(child).toBeChecked();
    await expect(archived).not.toBeChecked();
    const menu = async (index: number) => {
      const trigger = page.locator("#table-selection-tree-table-selection-menu-trigger");
      await trigger.evaluate((n) => n.scrollIntoView({ block: "center" }));
      await expect(trigger).toHaveAttribute("role", "button");
      await expect(trigger).toHaveAttribute("aria-label", "选择菜单");
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      if (index === 0) await trigger.press("Space");
      else if (index === 1) await trigger.press("Enter");
      else await trigger.hover();
      const popup = page.locator(".ant-dropdown:not(.ant-dropdown-hidden)");
      await expect(popup).toHaveCount(1);
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      const items = popup.getByRole("menuitem");
      await expect(items).toHaveCount(4);
      await expect(items.nth(3)).toHaveText("选择首个子项目");
      await items.nth(index).click();
      await page.mouse.move(2, 2);
      await expect(popup).toHaveCount(0);
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
    };
    await menu(0);
    await expect(parent).toBeChecked();
    await expect(child).toBeChecked();
    await expect(other).toBeChecked();
    await expect(archived).not.toBeChecked();
    await expect(frozen).not.toBeChecked();
    await menu(1);
    await expect(other).not.toBeChecked();
    await menu(2);
    for (const control of [parent, child, archived, other, frozen])
      await expect(control).not.toBeChecked();
    await menu(3);
    await expect(child).toBeChecked();
    await expect(other).not.toBeChecked();
    await expect(page.locator("#table-selection-tree-feedback")).toHaveValue(/首个子项目 · 可选：/);
    await healthy(page, run);
    const changes = run.entries.filter(
      (entry) => entry.path === "/events/table-selection/tree/change",
    );
    expect(
      changes.map((entry) => (entry.envelope.data as { info: { type: string } }).info.type),
    ).toEqual(["single", "all", "invert", "none"]);
    const selected = run.entries.filter(
      (entry) => entry.path === "/events/table-selection/tree/custom",
    );
    expect(selected).toHaveLength(1);
    const customEntry = selected[0];
    if (!customEntry) throw Error("actual selection business callback missing");
    const keys = (customEntry.envelope.data as { changeableRowKeys: string[] }).changeableRowKeys;
    expect(keys).toContain("a1");
    expect(keys).not.toContain("a2");
    expect(keys).not.toContain("c");
    run.observations.customChangeableKeys = keys;
    await capture(page, "tree");
  });

  test("real Ref row positioning, root capture and scroll callbacks survive Renderer and Region with the Go draft", async ({
    page,
  }) => {
    const run = await open(page, "content"),
      id = "table-selection-content-table",
      table = root(page, id),
      body = table.locator(".ant-table-body"),
      note = page.getByRole("textbox", { name: "滚动备注 s08", exact: true }),
      renderPath = "/queries/table-selection/content/render";
    await page.locator("#table-selection-content-top").click();
    await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBe(0);
    await page.locator("#table-selection-content-key").click();
    await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    await expect(row(page, "content", "s08")).toBeInViewport();
    run.observations.key = {
      scrollTop: await body.evaluate((node) => node.scrollTop),
      row: await row(page, "content", "s08").boundingBox(),
      body: await body.boundingBox(),
    };
    await page.locator("#table-selection-content-index").click();
    await expect(row(page, "content", "s10")).toBeInViewport();
    run.observations.index = {
      scrollTop: await body.evaluate((node) => node.scrollTop),
      row: await row(page, "content", "s10").boundingBox(),
    };
    await page.locator("#table-selection-content-capture").click();
    await expect(page.locator("#table-selection-native-id")).toHaveValue(id);
    await expect(page.locator("#table-selection-native-component")).toHaveValue("table");
    await expect(page.locator("#table-selection-scroll-result")).toHaveValue("已收到 scroll 回调");
    await note.fill("Member 8 核对草稿");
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
      await keysAre(
        page,
        id,
        Array.from({ length: 12 }, (_, index) => `s${String(index + 1).padStart(2, "0")}`),
      );
      await expect(note).toHaveValue("Member 8 核对草稿");
      await expect(note).toBeFocused();
      run.observations.inputIdentityAfterRenderer = await note.evaluate(
        (node, before) => node === before,
        original,
      );
    } finally {
      release();
      await page.unroute(match);
    }
    await expect(check(page, "content", "s08")).toBeChecked();
    await page.locator("#table-selection-content-key").click();
    const beforeRefresh = await note.elementHandle(),
      scrollTop = await body.evaluate((node) => node.scrollTop);
    await action(page, "refresh");
    await expect(page.locator("#table-selection-content-revision")).toHaveText("内容版本：1");
    await expect(note).toHaveValue("Member 8 核对草稿");
    await expect(check(page, "content", "s08")).toBeChecked();
    await expect
      .poll(async () => Math.abs((await body.evaluate((node) => node.scrollTop)) - scrollTop))
      .toBeLessThan(1);
    run.observations.inputIdentityAfterRegion = await note.evaluate(
      (node, before) => node === before,
      beforeRefresh,
    );
    run.observations.restoredScrollTop = await body.evaluate((node) => node.scrollTop);
    const scrollEvents = run.entries.filter(
      (entry) => entry.path === "/events/table-selection/content/scroll",
    );
    expect(scrollEvents.length).toBeGreaterThan(0);
    for (const entry of scrollEvents)
      expect(entry.envelope.data).toMatchObject({
        type: "scroll",
        currentTargetID: (await body.getAttribute("id")) ?? "",
      });
    run.observations.scrollSnapshots = scrollEvents.map((entry) => entry.envelope.data);
    await healthy(page, run);
    await capture(page, "content");
    const oldBody = await body.elementHandle();
    await action(page, "remove");
    await expect(page.locator("#table-selection-content-removed")).toBeVisible();
    await expect(table).toHaveCount(0);
    await expect(note).toHaveCount(0);
    expect(await oldBody?.evaluate((node) => node.isConnected)).toBe(false);
    const count = run.entries.filter(
      (entry) => entry.path === "/events/table-selection/content/scroll",
    ).length;
    await oldBody?.evaluate((node) => node.dispatchEvent(new Event("scroll")));
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(
      run.entries.filter((entry) => entry.path === "/events/table-selection/content/scroll"),
    ).toHaveLength(count);
    await healthy(page, run);
  });
});
