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
    if (
      request.method() !== "POST" ||
      !/^\/(events|queries|actions)\/table-selection-content\//.test(path)
    )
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
        if (!response) throw Error("Table Selection Content response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { tableSelectionContentHealth: health });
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
  const response = await page.goto(`/components/table?selectionContent=${group}&csp=strict`);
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
            window as unknown as { tableSelectionContentHealth: Health }
          ).tableSelectionContentHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
}
async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/actions/table-selection-content/virtual/${name}`,
  );
  await page.locator(`#table-selection-content-virtual-${name}`).click();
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
    () =>
      (window as unknown as { tableSelectionContentHealth: Health }).tableSelectionContentHealth,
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
  const section = page.locator(`#table-selection-content-${group}`);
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
    path: test.info().outputPath(`table-selection-content-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () =>
      (window as unknown as { tableSelectionContentHealth: Health }).tableSelectionContentHealth,
  );
  await writeFile(
    test.info().outputPath("table-selection-content-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

const table = (page: Page, group: string) => root(page, `table-selection-content-${group}-table`);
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
            child.getAttribute("aria-label")?.startsWith("选择备注 ")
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
      liveKeys: [...root.querySelectorAll<HTMLInputElement>('input[aria-label^="选择备注 "]')].map(
        (node) => node.getAttribute("aria-label")?.slice(5),
      ),
    };
  }, `table-selection-content-${group}-table`);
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

const wrapper = (page: Page, group: string, key: string) =>
  table(page, group).locator(`[data-choice-wrapper="${key}"]`);
const choice = (page: Page, group: string, key: string) =>
  wrapper(page, group, key).locator('input[type="checkbox"],input[type="radio"]');
const checkedText = (page: Page, group: string, key: string) =>
  wrapper(page, group, key).locator("[data-choice-checked]");

const virtualRenderPath = "/queries/table-selection-content/virtual/render";
const notePath = "/events/table-selection-content/virtual/note";
const firstNote = (page: Page) => page.getByRole("textbox", { name: "选择备注 s01", exact: true });
const noteResult = (page: Page) => page.getByRole("textbox", { name: "备注保存结果" });

// Let the actual HTTP response reach the browser, then hold its decoded body.
// This also tests cancellation when aborting fetch can no longer stop delivery.
async function holdReply(page: Page, path: string, focusTarget?: string) {
  return page.evaluateHandle(
    ({ path, focusTarget }) => {
      const fetch = window.fetch;
      let release = () => {};
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      const gate = {
        request: "",
        delivered: false,
        get aborted() {
          return signal?.aborted ?? false;
        },
        release() {
          window.fetch = fetch;
          release();
        },
      };
      let signal: AbortSignal | null | undefined;
      window.fetch = async (url, init) => {
        const pathname = new URL(url instanceof Request ? url.url : url, location.href).pathname;
        if (pathname !== path) return fetch(url, init);
        window.fetch = fetch;
        signal = init?.signal;
        const response = await fetch(url, init);
        const json = response.json.bind(response);
        response.json = async () => {
          const body = await json();
          if (focusTarget)
            body.operations.push({
              type: "input.control",
              target: focusTarget,
              data: { action: "focus" },
            });
          gate.request = body.request;
          await barrier;
          gate.delivered = true;
          return body;
        };
        return response;
      };
      return gate;
    },
    { path, focusTarget },
  );
}

test.describe("Table selection Go content desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("tree selection adopts each native Origin once, updates Go checked text and keeps typed cell spans and events", async ({
    page,
  }) => {
    const run = await open(page, "checkbox"),
      root = table(page, "checkbox"),
      header = root.locator("thead input[type=checkbox]"),
      cell = page.locator("#table-selection-content-checkbox-table-cell-a");
    await expect(header).toHaveCount(1);
    await expect(root.locator('[data-choice-header="checkbox"]')).toHaveText("选择项目");
    await expect(cell).toHaveAttribute("rowspan", "2");
    await expect(cell).toHaveAttribute("title", "平台项目");
    await expect(row(page, "checkbox", "a1").locator(".ant-table-selection-column")).toHaveCount(0);
    await expect(wrapper(page, "checkbox", "a1")).toHaveCount(0);
    await expect(root.locator('input[type="checkbox"]')).toHaveCount(4);
    for (const key of ["a", "a2", "b"]) await expect(choice(page, "checkbox", key)).toHaveCount(1);
    await expect(choice(page, "checkbox", "a2")).toBeDisabled();
    await expect(checkedText(page, "checkbox", "a")).toHaveText("未选");
    const renderPath = "/queries/table-selection-content/checkbox/render",
      initialQueries = run.entries.filter((entry) => entry.path === renderPath).length,
      match = (url: URL) => url.pathname === "/events/table-selection-content/checkbox/change";
    let release = () => {},
      held = false;
    let handlerComplete = Promise.resolve();
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      match,
      async (route) => {
        let finishHandler = () => {};
        handlerComplete = new Promise<void>((resolve) => {
          finishHandler = resolve;
        });
        try {
          const response = await route.fetch();
          expect(response.status()).toBe(200);
          expect((await response.json()).outcome).toBe("ok");
          held = true;
          await gate;
          await route.fulfill({ response });
        } finally {
          finishHandler();
        }
      },
      { times: 1 },
    );
    try {
      await choice(page, "checkbox", "a").check();
      await expect.poll(() => held).toBe(true);
      await expect(row(page, "checkbox", "a")).toHaveClass(/ant-table-row-selected/);
      await expect(row(page, "checkbox", "a1")).toHaveClass(/ant-table-row-selected/);
      await expect(header).toHaveJSProperty("indeterminate", true);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const duringQueries = run.entries.filter((entry) => entry.path === renderPath).length;
      run.observations.changeGate = {
        initialQueries,
        duringQueries,
        parentClass: await row(page, "checkbox", "a").getAttribute("class"),
        childClass: await row(page, "checkbox", "a1").getAttribute("class"),
        replyHeld: held,
      };
      expect(duringQueries).toBe(initialQueries);
    } finally {
      release();
      await handlerComplete;
      await page.unroute(match);
    }
    await expect(checkedText(page, "checkbox", "a")).toHaveText("已选");
    await expect(checkedText(page, "checkbox", "a")).toHaveAttribute("data-choice-checked", "true");
    await expect(checkedText(page, "checkbox", "b")).toHaveText("未选");
    await expect(choice(page, "checkbox", "a2")).not.toBeChecked();
    await expect(header).toHaveJSProperty("indeterminate", true);
    await checkedText(page, "checkbox", "a").click();
    await expect(page.locator("#table-selection-content-cell-result")).toHaveValue(
      "click · table-selection-content-checkbox-table-cell-a",
    );
    await expect
      .poll(() => run.entries.filter((entry) => entry.path.endsWith("/change")).length)
      .toBe(1);
    const changed = run.entries.find((entry) => entry.path.endsWith("/change"));
    if (!changed) throw Error("actual tree selection callback missing");
    const keys = (changed.envelope.data as { selectedRowKeys: string[] }).selectedRowKeys;
    expect([...keys].sort()).toEqual(["a", "a1"]);
    await expect(page.locator("#table-selection-content-checkbox-result")).toHaveValue(
      `已选：${keys.join(",")}`,
    );
    await header.check();
    await expect(choice(page, "checkbox", "b")).toBeChecked();
    await expect(checkedText(page, "checkbox", "b")).toHaveText("已选");
    await expect(choice(page, "checkbox", "a2")).not.toBeChecked();
    await expect(header).not.toHaveJSProperty("indeterminate", true);
    await expect(root.locator('input[type="checkbox"]')).toHaveCount(4);
    await healthy(page, run);
    const cells = run.entries.filter((entry) => entry.path.endsWith("/cell"));
    expect(cells).toHaveLength(1);
    expect(cells[0]?.envelope.data).toMatchObject({
      type: "click",
      currentTargetID: "table-selection-content-checkbox-table-cell-a",
    });
    expect(
      run.entries.filter(
        (entry) => entry.path === "/queries/table-selection-content/checkbox/render",
      ).length,
    ).toBeGreaterThanOrEqual(2);
    await capture(page, "checkbox");
  });

  test("virtual Go selection wrappers preserve drafts and focus through checked HTML, sorting and Region before cleanup", async ({
    page,
  }) => {
    const run = await open(page, "virtual"),
      root = table(page, "virtual"),
      note = page.getByRole("textbox", { name: "选择备注 s01", exact: true }),
      renderPath = "/queries/table-selection-content/virtual/render";
    await expect(note).toBeVisible();
    run.observations.initial = await bounded(page, "virtual");
    await expect(wrapper(page, "virtual", "s01")).toHaveAttribute("data-choice-render-index", "1");
    await note.fill("选择列核对草稿");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await healthy(page, run);
    const beforeChecked = await note.elementHandle();
    let release = () => {},
      ready = false;
    let handlerComplete = Promise.resolve();
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      match = (url: URL) => url.pathname === renderPath;
    await page.route(
      match,
      async (route) => {
        let finishHandler = () => {};
        handlerComplete = new Promise<void>((resolve) => {
          finishHandler = resolve;
        });
        try {
          const response = await route.fetch();
          ready = true;
          await gate;
          await route.fulfill({ response });
        } finally {
          finishHandler();
        }
      },
      { times: 1 },
    );
    try {
      await choice(page, "virtual", "s01").check();
      await expect.poll(() => ready).toBe(true);
      await note.focus();
      await expect(note).toBeFocused();
      release();
      await handlerComplete;
      await expect(checkedText(page, "virtual", "s01")).toHaveText("已选");
      await expect(note).toHaveValue("选择列核对草稿");
      await expect(note).toBeFocused();
      run.observations.inputIdentityAfterChecked = await note.evaluate(
        (node, before) => node === before,
        beforeChecked,
      );
      expect(run.observations.inputIdentityAfterChecked).toBe(true);
    } finally {
      release();
      await handlerComplete;
      await page.unroute(match);
    }
    await root.locator('[data-antgo-table-sort="age"]').click();
    await expect(bodyRows(page, "table-selection-content-virtual-table").first()).toHaveAttribute(
      "data-row-key",
      "s01",
    );
    await expect(wrapper(page, "virtual", "s01")).toHaveAttribute("data-choice-render-index", "0");
    await expect(note).toHaveValue("选择列核对草稿");
    await expect(choice(page, "virtual", "s01")).toBeChecked();
    await expect(checkedText(page, "virtual", "s01")).toHaveText("已选");
    const beforeRefresh = await note.elementHandle();
    await action(page, "refresh");
    await expect(page.locator("#table-selection-content-virtual-revision")).toHaveText(
      "内容版本：1",
    );
    await expect(note).toHaveValue("选择列核对草稿");
    await expect(choice(page, "virtual", "s01")).toBeChecked();
    await expect(checkedText(page, "virtual", "s01")).toHaveText("已选");
    run.observations.inputIdentityAfterRegion = await note.evaluate(
      (node, before) => node === before,
      beforeRefresh,
    );
    expect(run.observations.inputIdentityAfterRegion).toBe(false);
    const extra = root.locator('[data-antgo-table-virtual-extra-row] [data-choice-wrapper="s03"]');
    await expect(extra).toHaveCount(1);
    await expect(extra.locator('input[type="checkbox"]')).toHaveCount(1);
    await expect(wrapper(page, "virtual", "s04")).toHaveCount(0);
    run.observations.refreshed = await bounded(page, "virtual");
    await healthy(page, run);
    await capture(page, "virtual");
    await page.locator("#table-selection-content-virtual-far").click();
    await expect(page.getByRole("textbox", { name: "选择备注 s201", exact: true })).toBeVisible();
    await expect(note).toHaveCount(0);
    await healthy(page, run);
    const far = await bounded(page, "virtual");
    expect(far.bankKeys).not.toContain("s01");
    expect(far.liveKeys).not.toContain("s01");
    run.observations.far = far;
    const old = await holder(page, "virtual").elementHandle();
    await action(page, "remove");
    await expect(page.locator("#table-selection-content-virtual-removed")).toBeVisible();
    await expect(root).toHaveCount(0);
    expect(await old?.evaluate((node) => node.isConnected)).toBe(false);
    await healthy(page, run);
  });

  test("virtual selection Renderer leaves real IME on the original Go Input @chromium-only", async ({
    page,
  }) => {
    const run = await open(page, "virtual"),
      note = firstNote(page),
      cdp = await page.context().newCDPSession(page);
    const compose = async (refresh?: () => Promise<void>) => {
      await note.focus();
      await note.press("End");
      const original = await note.elementHandle();
      if (!original) throw Error("s01 Go Input is missing");
      const events = await original.evaluateHandle((node) => {
        const log: unknown[][] = [];
        for (const type of [
          "compositionstart",
          "compositionupdate",
          "compositionend",
          "input",
          "blur",
        ])
          node.addEventListener(type, (event) => {
            log.push([
              event.type,
              "data" in event ? event.data : null,
              "isComposing" in event ? event.isComposing : null,
              (node as HTMLInputElement).value,
            ]);
          });
        return log;
      });
      const from = run.entries.length;
      await cdp.send("Input.imeSetComposition", { text: "ni", selectionStart: 2, selectionEnd: 2 });
      await expect(note).toHaveValue("初稿ni");
      await refresh?.();
      await cdp.send("Input.insertText", { text: "你" });
      await expect(note).toBeFocused();
      await expect(note).toHaveValue("初稿你");
      await expect(noteResult(page)).toHaveValue("已保存：初稿你");
      expect(await note.evaluate((node, before) => node === before, original)).toBe(true);
      return {
        events: await events.jsonValue(),
        callbacks: run.entries
          .slice(from)
          .filter((entry) => entry.path === notePath)
          .map((entry) => entry.envelope.data),
      };
    };

    await note.fill("初稿");
    await expect(noteResult(page)).toHaveValue("已保存：初稿");
    const baseline = await compose();
    expect(baseline.events.map(([type]) => type)).toContain("compositionend");
    expect(baseline.callbacks).toContainEqual({ value: "初稿你" });
    await note.fill("初稿");
    await expect(noteResult(page)).toHaveValue("已保存：初稿");
    const frame = await holdReply(page, virtualRenderPath);
    try {
      await choice(page, "virtual", "s01").check();
      await expect.poll(() => frame.evaluate((gate) => gate.request)).not.toBe("");
      const refreshed = await compose(async () => {
        await frame.evaluate((gate) => gate.release());
        await expect(checkedText(page, "virtual", "s01")).toHaveText("已选");
      });
      expect(refreshed).toEqual(baseline);
      run.observations.ime = refreshed;
      await healthy(page, run);
    } finally {
      await frame.evaluate((gate) => gate.release());
      await cdp.detach();
    }
  });

  test("virtual selection Renderer lets a retained Input finish an old reply and cancels a removed Input", async ({
    page,
  }) => {
    const run = await open(page, "virtual"),
      note = firstNote(page),
      result = noteResult(page);
    const kept = await holdReply(page, notePath);
    try {
      await note.fill("仍可保存");
      await expect.poll(() => kept.evaluate((gate) => gate.request)).not.toBe("");
      await choice(page, "virtual", "s01").check();
      await expect(checkedText(page, "virtual", "s01")).toHaveText("已选");
      expect(await kept.evaluate((gate) => gate.aborted)).toBe(false);
      const request = await kept.evaluate((gate) => gate.request);
      const oldRevision = run.entries.find((entry) => entry.envelope.request === request)?.envelope
        .revision;
      expect(
        await note.evaluate((node) =>
          Number(node.closest<HTMLElement>("[data-antgo-region]")?.dataset.antgoRevision),
        ),
      ).toBeGreaterThan(Number(oldRevision));
      await kept.evaluate((gate) => gate.release());
      await expect(result).toHaveValue("已保存：仍可保存");
      await completed(page, request);
    } finally {
      await kept.evaluate((gate) => gate.release());
    }

    const target = await note.getAttribute("id");
    if (!target) throw Error("s01 Go Input ID is missing");
    const stale = await holdReply(page, notePath, target);
    try {
      await note.fill("旧回包含焦点动作");
      await expect.poll(() => stale.evaluate((gate) => gate.request)).not.toBe("");
      await choice(page, "virtual", "s01").uncheck();
      await expect(checkedText(page, "virtual", "s01")).toHaveText("未选");
      expect(await stale.evaluate((gate) => gate.aborted)).toBe(false);
      await stale.evaluate((gate) => gate.release());
      await expect.poll(() => stale.evaluate((gate) => gate.delivered)).toBe(true);
      await expect(note).not.toBeFocused();
      await expect(result).toHaveValue("已保存：仍可保存");
    } finally {
      await stale.evaluate((gate) => gate.release());
    }

    const gone = await holdReply(page, notePath);
    try {
      await note.fill("已离开可见窗口");
      await expect.poll(() => gone.evaluate((gate) => gate.request)).not.toBe("");
      await page.locator("#table-selection-content-virtual-far").click();
      await expect(page.getByRole("textbox", { name: "选择备注 s201", exact: true })).toBeVisible();
      await expect(note).toHaveCount(0);
      expect(await gone.evaluate((gate) => gate.aborted)).toBe(true);
      const request = await gone.evaluate((gate) => {
        gate.release();
        return gate.request;
      });
      await expect.poll(() => gone.evaluate((gate) => gate.delivered)).toBe(true);
      await expect(result).toHaveValue("已保存：仍可保存");
      const complete = await page.evaluate(
        () =>
          (window as unknown as { tableSelectionContentHealth: Health }).tableSelectionContentHealth
            .complete,
      );
      expect(complete).not.toContain(request);
      await healthy(page, run);
    } finally {
      await gone.evaluate((gate) => gate.release());
    }
  });
});

test.describe("Table selection Go content touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("radio header receives no Checkbox Origin and each real radio updates its Go checked wrapper", async ({
    page,
  }) => {
    const run = await open(page, "radio"),
      root = table(page, "radio");
    await expect(root.locator('[data-choice-header="radio"]')).toHaveText("仅选一项");
    await expect(
      root.locator('thead input[type="checkbox"],thead input[type="radio"]'),
    ).toHaveCount(0);
    await expect(root.locator('input[type="radio"]')).toHaveCount(3);
    await expect(choice(page, "radio", "b")).toBeDisabled();
    await choice(page, "radio", "a").tap();
    await expect(choice(page, "radio", "a")).toBeChecked();
    await expect(checkedText(page, "radio", "a")).toHaveText("已选");
    await expect(page.locator("#table-selection-content-radio-result")).toHaveValue("已选：a");
    await choice(page, "radio", "c").tap();
    await expect(choice(page, "radio", "c")).toBeChecked();
    await expect(choice(page, "radio", "a")).not.toBeChecked();
    await expect(checkedText(page, "radio", "c")).toHaveText("已选");
    await expect(checkedText(page, "radio", "a")).toHaveText("未选");
    await expect(page.locator("#table-selection-content-radio-result")).toHaveValue("已选：c");
    for (const key of ["a", "b", "c"]) await expect(choice(page, "radio", key)).toHaveCount(1);
    await healthy(page, run);
    const changes = run.entries.filter((entry) => entry.path.endsWith("/change"));
    expect(
      changes.map(
        (entry) => (entry.envelope.data as { selectedRowKeys: string[] }).selectedRowKeys,
      ),
    ).toEqual([["a"], ["c"]]);
    await capture(page, "radio");
  });
});
