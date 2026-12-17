import { isDeepStrictEqual } from "node:util";
import { logicalSubmission } from "../../components/form/projection";
import { type JSONValue, parseCodec } from "../../internal/browser/generated/protocol";
import { expect, type Page, test } from "../../tools/web/testing";
import { alignAuditViewport, createComponentAudit } from "./fixtures/component-audit";
import { treeselectNativeFactory } from "./fixtures/treeselect-native";

const { open, native, healthy, presentation, closeOracle } = createComponentAudit({
  nativeFactory: treeselectNativeFactory,
  query: "treeselect",
  httpName: "treeselect",
  artifactName: "treeselect",
  route: "/components/tree-select",
  host: "#treeselect-audit-host",
  root: ".__ID__-root",
  roots: "#treeselect-audit-host .ant-tree-select",
  popups: ".ant-tree-select-dropdown",
  auditWindow: "treeselectAudit",
  oracleWindow: "treeselectOracle",
  title: "TreeSelect",
});

const root = (page: Page, id: string) => page.locator(`.${id}-root`);
const popup = (page: Page) => page.locator(".ant-tree-select-dropdown:visible");
const row = (page: Page, title: string) =>
  popup(page)
    .locator(".ant-select-tree-treenode")
    .filter({ hasText: new RegExp(`^${title}$`) });

async function openTree(page: Page, id: string) {
  await expect(popup(page)).toHaveCount(0);
  await page.locator(`#${id}`).click();
  await expect(popup(page)).toHaveCount(1);
}

async function outside(page: Page) {
  await page.locator("#ts-outside").click();
  await expect(popup(page)).toHaveCount(0);
}

async function choose(page: Page, id: string, parent: string, child: string) {
  await openTree(page, id);
  // During popup entry an expanded branch can still have invisible rows.
  // Read its actual expansion state before deciding whether to toggle it.
  const branch = row(page, parent).locator(".ant-select-tree-switcher");
  await expect(branch).toHaveClass(/ant-select-tree-switcher_(?:open|close)/);
  if (await branch.evaluate((node) => node.classList.contains("ant-select-tree-switcher_close")))
    await branch.click();
  await expect(branch).toHaveClass(/ant-select-tree-switcher_open/);
  const target = row(page, child).locator(".ant-select-tree-title");
  await expect(target).toBeVisible();
  // Expanded rows move out of the motion container on completion. Click the
  // final row so pointer down and pointer up reach the same title.
  await expect(popup(page).locator(".ant-select-tree-treenode-motion")).toHaveCount(0);
  await target.click();
  await expect(popup(page)).toHaveCount(0);
}

async function settle(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].reduce(
          (total, node) =>
            total +
            node.getAnimations({ subtree: true }).filter((animation) => {
              const timing = animation.effect?.getComputedTiming();
              return (
                timing &&
                Number.isFinite(timing.endTime) &&
                (animation.pending || animation.playState === "running")
              );
            }).length,
          0,
        ),
      ),
    )
    .toBe(0);
}

async function exact(page: Page, oracle: Page, id: string, stage: string) {
  for (const [name, side] of [
    ["go", page],
    ["native", oracle],
  ] as const) {
    await settle(side);
    await side.screenshot({
      caret: "initial",
      path: test.info().outputPath(`${stage}-${name}.png`),
    });
  }
  return presentation(page, oracle, id, stage);
}

function precision(view: { actual: unknown; expected: unknown }, stage: string) {
  expect(
    isDeepStrictEqual(view.actual, view.expected),
    `Exact TreeSelect presentation differs; see treeselect-${stage}.json`,
  ).toBe(true);
}

test("TreeSelect mounts the popup in the specified host across searches", async ({ page }) => {
  await page.goto("/components/tree-select?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const host = page.locator("#treeselect-search-host");
  const search = host.locator("#treeselect-normal-search");
  await openTree(page, "treeselect-normal-search");
  await expect(host.locator(".ant-tree-select-dropdown:visible")).toHaveCount(1);
  await search.fill("指南");
  await expect(host.locator(".ant-select-tree-title")).toHaveText(["项目", "使用指南"]);
  await row(page, "使用指南").locator(".ant-select-tree-title").click();
  await expect(popup(page)).toHaveCount(0);
  await expect(host.locator(".ant-select-content")).toHaveText("使用指南");
  await openTree(page, "treeselect-normal-single");
  await expect(host.locator(".ant-tree-select-dropdown:visible")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(popup(page)).toHaveCount(0);
});

test("TreeSelect @smoke single keyboard, clear, controlled and labeled values retain original descriptors", async ({
  page,
}) => {
  const run = await open(page, "single"),
    oracle = await native(page, "single");
  try {
    await alignAuditViewport(page, oracle, "#treeselect-audit-host");
    for (const side of [page, oracle]) {
      await expect(root(side, "ts-single")).toHaveClass(/ts-provider-root/);
      await expect(root(side, "ts-single")).toHaveClass(/ts-local-root/);
      await expect(root(side, "ts-single")).toHaveCSS("letter-spacing", "0.2px");
      await expect(root(side, "ts-single").locator(".ant-select-content")).toHaveText("Alpha");
      await openTree(side, "ts-single");
      await expect(popup(side)).toHaveClass(/ts-local-popup/);
      await expect(row(side, "Alpha").locator(".ant-select-tree-title")).toHaveClass(
        /ts-provider-title/,
      );
      await expect(row(side, "Alpha").locator(".ant-select-tree-title")).toHaveClass(
        /ts-local-title/,
      );
      await expect(row(side, "Alpha").locator(".ant-select-tree-title")).toHaveCSS(
        "font-weight",
        "500",
      );
      await side.locator("#ts-single").press("ArrowDown");
      await side.locator("#ts-single").press("Enter");
      await expect(popup(side)).toHaveCount(0);
      await expect(root(side, "ts-single").locator(".ant-select-content")).toHaveText("Beta");
      await root(side, "ts-single").hover();
      await root(side, "ts-single").locator(".ant-select-clear").click();
      await expect(root(side, "ts-single").locator(".ant-select-placeholder")).toBeVisible();
      await expect(popup(side)).toHaveCount(0);
      await choose(side, "ts-controlled", "Other", "Gamma");
      await expect(root(side, "ts-controlled").locator(".ant-select-content")).toHaveText("Beta");
      await expect(root(side, "ts-labeled").locator(".ant-select-content")).toHaveText(
        "Cached Alpha",
      );
      await choose(side, "ts-labeled", "Projects", "Beta");
      await expect(root(side, "ts-labeled").locator(".ant-select-content")).toHaveText("Beta");
      await outside(side);
      await side.mouse.move(10, 10);
    }
    await alignAuditViewport(page, oracle, "#treeselect-audit-host");
    await healthy(page, oracle, run);
    precision(await exact(page, oracle, "ts-single", "single-final"), "single-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TreeSelect conduction, strict checked values, simpleMode search and RTL", async ({
  page,
}) => {
  const run = await open(page, "checked-search"),
    oracle = await native(page, "checked-search");
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, "ts-check")).toHaveClass(/ant-select-rtl/);
      await openTree(side, "ts-check");
      await expect(row(side, "Projects").locator(".ant-select-tree-checkbox")).toHaveClass(
        /checkbox-indeterminate/,
      );
      await row(side, "Beta").locator(".ant-select-tree-checkbox").click();
      await expect(row(side, "Projects").locator(".ant-select-tree-checkbox")).toHaveClass(
        /checkbox-checked/,
      );
      await expect(row(side, "Disabled")).toHaveClass(/treenode-disabled/);
      await expect(row(side, "Checkbox disabled").locator(".ant-select-tree-checkbox")).toHaveClass(
        /checkbox-disabled/,
      );
      await outside(side);
      await expect(root(side, "ts-check").locator(".ant-select-selection-item-content")).toHaveText(
        "Projects",
      );
      await root(side, "ts-check").locator(".ant-select-selection-item-remove").click();
      await expect(root(side, "ts-check").locator(".ant-select-selection-item")).toHaveCount(0);
      await expect(popup(side)).toHaveCount(0);
      await openTree(side, "ts-strict");
      await row(side, "Beta").locator(".ant-select-tree-checkbox").click();
      await expect(row(side, "Projects").locator(".ant-select-tree-checkbox")).not.toHaveClass(
        /checkbox-checked/,
      );
      await outside(side);
      await expect(
        root(side, "ts-strict").locator(".ant-select-selection-item-content"),
      ).toHaveText(["Alpha", "Beta"]);
      await root(side, "ts-strict").locator(".ant-select-selection-item-remove").last().click();
      await side.locator("#ts-simple").fill("bEtA");
      await expect(popup(side)).toHaveCount(1);
      await expect(popup(side).locator(".ant-select-tree-title")).toHaveText(["Projects", "Beta"]);
      await row(side, "Beta").locator(".ant-select-tree-title").click();
      await expect(popup(side)).toHaveCount(0);
      await expect(root(side, "ts-simple").locator(".ant-select-content")).toHaveText("Beta");
      await outside(side);
      await side.mouse.move(10, 10);
    }
    await healthy(page, oracle, run);
    precision(
      await exact(page, oracle, "ts-check", "checked-search-final"),
      "checked-search-final",
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TreeSelect real Tree virtual scroll, Ref and asynchronous Region-loaded branches", async ({
  page,
}) => {
  const run = await open(page, "virtual-load"),
    oracle = await native(page, "virtual-load");
  try {
    for (const side of [page, oracle]) {
      await openTree(side, "ts-virtual");
      await expect(row(side, "Resource 000")).toBeInViewport();
      const rows = popup(side).locator('.ant-select-tree-treenode:not([aria-hidden="true"])');
      await expect.poll(() => rows.count()).toBeGreaterThan(0);
      expect(await rows.count()).toBeLessThan(120);
      const holder = popup(side).locator(".ant-select-tree-list-holder");
      await holder.hover();
      await side.mouse.wheel(0, 480);
      await expect.poll(() => holder.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      // Activate the Ref without an outside pointerdown closing the virtual
      // list. Verify the requested row and alignment while it is mounted.
      await side.locator("#ts-scroll").dispatchEvent("click");
      await expect(row(side, "Resource 079")).toBeInViewport();
      await expect
        .poll(() =>
          row(side, "Resource 079").evaluate((node) => {
            const holder = node.closest(".ant-select-tree-list-holder");
            if (!holder) throw Error("missing virtual tree holder");
            return node.getBoundingClientRect().top - holder.getBoundingClientRect().top;
          }),
        )
        .toBe(0);
      await outside(side);
      await side.mouse.move(10, 10);
      await openTree(side, "ts-lazy");
      await settle(side);
      await expect(row(side, "Load branch")).toHaveClass(/ant-select-tree-treenode-active/);
    }
    await row(oracle, "Load branch").locator(".ant-select-tree-switcher").click();
    const loaded = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/events/treeselect/virtual-load/ts-lazy/load",
    );
    await row(page, "Load branch").locator(".ant-select-tree-switcher").click();
    expect((await loaded).status()).toBe(200);
    await oracle.evaluate(() =>
      (
        window as unknown as { treeselectOracle: { release(action: string): void } }
      ).treeselectOracle.release("load"),
    );
    for (const side of [page, oracle]) {
      await expect(row(side, "Loaded child")).toBeVisible();
      await row(side, "Loaded child").locator(".ant-select-tree-title").click();
      await expect(popup(side)).toHaveCount(0);
      await expect(root(side, "ts-lazy").locator(".ant-select-content")).toHaveText("Loaded child");
      await outside(side);
      await side.mouse.move(10, 10);
    }
    await healthy(page, oracle, run);
    await alignAuditViewport(page, oracle, "#treeselect-audit-host");
    precision(await exact(page, oracle, "ts-virtual", "virtual-load-final"), "virtual-load-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

type QueryEntry = {
  envelope: Record<string, unknown>;
  finished: boolean;
  status?: number;
  body?: string;
  bodyError?: string;
  failure?: string;
};

test("TreeSelect Bind, Form codec, physical Go titles, Renderer queries and Region lifecycle", async ({
  page,
}) => {
  const queries: QueryEntry[] = [],
    path = "/queries/treeselect/content-region/render";
  const entry = (request: { postDataJSON(): unknown }) => {
    const envelope = request.postDataJSON() as Record<string, unknown>,
      result = queries.find((item) => item.envelope.request === envelope.request);
    if (!result) throw Error("missing actual TreeSelect renderer request");
    return result;
  };
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path)
      queries.push({ envelope: request.postDataJSON(), finished: false });
  });
  page.on("response", async (response) => {
    if (response.request().method() !== "POST" || new URL(response.url()).pathname !== path) return;
    const item = entry(response.request());
    item.status = response.status();
    try {
      item.body = (await response.body()).toString();
    } catch (error) {
      // A superseded request can receive headers and then be aborted.
      // Keep the transport reason from requestfailed even if CDP rejects
      // response.body() later.
      item.bodyError = String(error);
    }
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path)
      entry(request).finished = true;
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path)
      entry(request).failure = request.failure()?.errorText;
  });
  const run = await open(page, "content-region"),
    oracle = await native(page, "content-region");
  const formCodec = parseCodec(
    await page.locator("#ts-form-owner").evaluate((node) => {
      const raw = node.getAttribute("data-antgo-props");
      if (raw === null) throw Error("missing actual TreeSelect Form configuration");
      return JSON.parse(raw).codec;
    }),
  );
  try {
    for (const side of [page, oracle]) {
      await side.locator("#ts-set").click();
      await expect(root(side, "ts-bound").locator(".ant-select-content")).toHaveText("Gamma");
      await side.locator("#ts-focus").click();
      await expect(side.locator("#ts-bound")).toBeFocused();
      await side.locator("#ts-blur").click();
      await expect(side.locator("#ts-bound")).not.toBeFocused();
      await openTree(side, "ts-content");
      await side.getByLabel("TreeSelect Go draft", { exact: true }).fill("Retained Go draft");
      await outside(side);
      await choose(side, "ts-form", "Other", "Gamma");
      await side.locator("#ts-submit").click();
    }
    await oracle.locator("#ts-refresh").click();
    const refreshed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/treeselect/content-region/refresh",
    );
    await page.locator("#ts-refresh").click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator("#ts-revision")).toHaveText("1");
    await oracle.evaluate(() =>
      (
        window as unknown as { treeselectOracle: { release(action: string): void } }
      ).treeselectOracle.release("refresh"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("#ts-revision")).toHaveText("1");
      await expect(root(side, "ts-form").locator(".ant-select-content")).toHaveText("Gamma");
      await openTree(side, "ts-content");
      await expect(side.getByLabel("TreeSelect Go draft", { exact: true })).toHaveValue(
        "Retained Go draft",
      );
      await outside(side);
      await side.locator("#ts-reset").click();
      await expect(root(side, "ts-form").locator(".ant-select-content")).toHaveText("Alpha");
      await side.mouse.move(10, 10);
    }
    await alignAuditViewport(page, oracle, "#treeselect-audit-host");
    const view = await exact(page, oracle, "ts-bound", "content-before-remove");
    await oracle.locator("#ts-remove").click();
    const removed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/treeselect/content-region/remove",
    );
    await page.locator("#ts-remove").click();
    expect((await removed).status()).toBe(200);
    await oracle.evaluate(() =>
      (
        window as unknown as { treeselectOracle: { release(action: string): void } }
      ).treeselectOracle.release("remove"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("#ts-removed")).toHaveText("Removed");
      await expect(side.getByLabel("TreeSelect Go draft", { exact: true })).toHaveCount(0);
      await expect(popup(side)).toHaveCount(0);
    }
    await healthy(page, oracle, run, (item) => {
      if (item.name !== "finish") return item;
      if (!item.data || typeof item.data !== "object" || !("values" in item.data))
        throw Error("missing actual TreeSelect Form submission values");
      return {
        ...item,
        data: { ...item.data, values: logicalSubmission(formCodec, item.data.values as JSONValue) },
      };
    });
    expect(queries.length).toBeGreaterThan(0);
    await expect
      .poll(() =>
        queries.every(
          (item) => item.failure !== undefined || (item.finished && item.body !== undefined),
        ),
      )
      .toBe(true);
    for (const item of queries) {
      // The renderer cancels a pending request when the next intent wins.
      // Require a completed successor in the very same Region revision.
      if (item.failure) {
        expect(item.failure).toMatch(/^(net::ERR_ABORTED|NS_BINDING_ABORTED)$/);
        expect(item.finished).toBe(false);
        if (item.status !== undefined) expect(item.status).toBe(200);
        const successor = queries.find(
          (other) =>
            other.envelope.region === item.envelope.region &&
            other.envelope.revision === item.envelope.revision &&
            Number(other.envelope.sequence) > Number(item.envelope.sequence) &&
            other.finished &&
            other.status === 200 &&
            other.body !== undefined &&
            !other.failure,
        );
        expect(successor).toBeDefined();
        continue;
      }
      expect(item.failure).toBeUndefined();
      expect(item.bodyError).toBeUndefined();
      expect(item.status).toBe(200);
      const body = JSON.parse(item.body as string);
      expect(body.outcome).toBe("ok");
      for (const field of [
        "protocol",
        "build",
        "scope",
        "request",
        "sequence",
        "region",
        "revision",
      ])
        expect(body[field]).toEqual(item.envelope[field]);
    }
    await test.info().attach("treeselect-renderer-http.json", {
      body: JSON.stringify(queries, null, 2),
      contentType: "application/json",
    });
    precision(view, "content-before-remove");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TreeSelect renderer waits for an in-flight Go title edit before replacing the popup", async ({
  page,
}) => {
  const path = "/events/treeselect/content-region/input";
  const render = "/queries/treeselect/content-region/render";
  const run = await open(page, "content-region");
  const region = page.locator("#ts-content-render");
  const draft = page.getByLabel("TreeSelect Go draft", { exact: true });
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${path}`, async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  try {
    await openTree(page, "ts-content");
    await expect(region).not.toHaveAttribute("data-antgo-revision", "1");
    await expect(draft).toHaveValue("Go draft");
    const sent = page.waitForRequest(`**${path}`);
    await draft.fill("In-flight edit");
    const request = await sent;
    const revision = request.postDataJSON().revision;
    const replacement = page.waitForResponse(
      (response) => new URL(response.url()).pathname === render && response.status() === 200,
    );
    await outside(page);
    await replacement;
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision));
    release();
    const response = await request.response();
    expect(response?.status()).toBe(200);
    expect(await response?.json()).toMatchObject({
      request: request.postDataJSON().request,
      outcome: "ok",
    });
    await expect(region).not.toHaveAttribute("data-antgo-revision", String(revision));
    await openTree(page, "ts-content");
    await expect(draft).toHaveValue("In-flight edit");
    const edits = run.ledger.filter((entry) => entry.path === path);
    expect(edits).toHaveLength(1);
    expect(edits[0]).toMatchObject({ finished: true, status: 200 });
    expect(edits[0]?.failure).toBeUndefined();
    expect(run.errors).toEqual([]);
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});
