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
type Health = { errors: string[]; csp: string[]; complete: string[]; filterTriggerBubbles: number };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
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
    if (request.method() !== "POST" || !/^\/(events|queries|actions)\/table-filters\//.test(path))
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
        if (!response) throw Error("Table filter response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [], filterTriggerBubbles: 0 };
    Object.assign(window, { tableFiltersHealth: health });
    document.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest(".ant-table-filter-trigger"))
        health.filterTriggerBubbles++;
    });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      const seen = new Set<Error>();
      const describe = (error: unknown): string => {
        if (!(error instanceof Error)) return String(error);
        if (seen.has(error)) return "[circular Error]";
        seen.add(error);
        const nested = error instanceof AggregateError ? error.errors.map(describe) : [];
        if (error.cause !== undefined) nested.push(describe(error.cause));
        return [error.message, error.stack, ...nested].join("\n");
      };
      health.errors.push(describe(detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/table?filters=${group}&csp=strict`);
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
            window as unknown as { tableFiltersHealth: Health }
          ).tableFiltersHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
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
    await completed(page, String(entry.body?.request));
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { tableFiltersHealth: Health }).tableFiltersHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(health.filterTriggerBubbles).toBe(0);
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
  const section = page.locator(`#table-filters-${group}`);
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
    path: test.info().outputPath(`table-filters-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { tableFiltersHealth: Health }).tableFiltersHealth,
  );
  await writeFile(
    test.info().outputPath("table-filters-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

const table = (page: Page, group: string) => page.locator(`#table-filters-${group}-table`);
const rows = (page: Page, group: string) => table(page, group).locator("[data-antgo-table-row]");
const popup = (page: Page, group: string, column = "team") =>
  page.locator(
    `[data-antgo-table-filter-popup="table-filters-${group}-table"][data-antgo-table-filter-column="${column}"]:visible`,
  );
async function openFilter(page: Page, group: string, column = "team") {
  await table(page, group)
    .locator(`[data-antgo-table-header="${column}"] .ant-table-filter-trigger`)
    .click();
  const filter = popup(page, group, column);
  await expect(filter).toBeVisible();
  await expect(filter).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const frame = page.locator("[data-antgo-dropdown-popup]").filter({ has: filter });
  await expect(frame).not.toHaveClass(/-(?:appear|enter|leave)(?:-|\s|$)/);
  await expect(frame).toHaveCSS("transform", "none");
  await expect(filter).toBeInViewport();
}

test.describe("Table filter menu desktop", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });
  test("real submenu uses Radio, search keeps native branches, close defers filtering and reset restores the default", async ({
    page,
  }) => {
    const run = await open(page, "menu");
    await expect(rows(page, "menu")).toHaveCount(3);
    await openFilter(page, "menu");
    await popup(page, "menu").getByRole("textbox").fill("  pRoDuCt  ");
    await page.getByText("业务团队", { exact: true }).hover();
    const product = page.getByRole("menuitem").filter({ hasText: "Product" });
    await expect(product).toBeVisible();
    await expect(page.locator('[data-antgo-component="radio"]:visible')).toHaveCount(1);
    await product.click();
    await page.locator("h1").click();
    await expect(popup(page, "menu")).toBeHidden();
    await expect(rows(page, "menu")).toHaveCount(3);
    await expect(rows(page, "menu").first()).toContainText("Alice");
    expect(run.entries).toHaveLength(0);
    await openFilter(page, "menu");
    await popup(page, "menu").getByRole("textbox").fill("");
    await page.getByText("业务团队", { exact: true }).hover();
    await page.getByRole("menuitem").filter({ hasText: "Product" }).click();
    await popup(page, "menu")
      .getByRole("button", { name: /^确\s*定$/ })
      .click();
    await expect(rows(page, "menu").first()).toContainText("Bob");
    await expect(page.locator("#table-filters-menu-result")).toHaveValue("filter：Bob,David,Frank");
    await openFilter(page, "menu");
    await popup(page, "menu")
      .getByRole("button", { name: /^重\s*置$/ })
      .click();
    await popup(page, "menu")
      .getByRole("button", { name: /^确\s*定$/ })
      .click();
    await expect(rows(page, "menu").first()).toContainText("Alice");
    await expect(page.locator("#table-filters-menu-result")).toHaveValue("filter：Alice,Carol,Eve");
    await openFilter(page, "menu", "name");
    const namePanel = popup(page, "menu", "name"),
      search = namePanel.getByRole("textbox");
    await search.fill("unmatched-name");
    await expect(namePanel.locator('[data-antgo-component="empty"]')).toBeVisible();
    await search.fill("  ALICE  ");
    await expect(namePanel.getByRole("menuitem").filter({ hasText: "Alice" })).toBeVisible();
    await expect(namePanel.getByRole("menuitem").filter({ hasText: "Bob" })).not.toBeVisible();
    expect(run.entries.filter((entry) => entry.path.includes("/queries/"))).toHaveLength(0);
    await healthy(page, run);
    await capture(page, "menu");
  });

  test("failed Empty mount restores the same Menu declaration and its live controls", async ({
    page,
  }) => {
    const run = await open(page, "menu");
    await openFilter(page, "menu", "name");
    const panel = popup(page, "menu", "name"),
      search = panel.getByRole("textbox");
    await panel.evaluate((panel) => {
      const menu = panel.querySelector<HTMLElement>('[data-antgo-component="menu"]'),
        bank = menu?.nextElementSibling,
        empty = panel.querySelector<HTMLTemplateElement>(
          'template[data-antgo-table-filter-template="empty"]',
        );
      if (!menu || !(bank instanceof HTMLElement) || !empty)
        throw Error("Fault fixture requires a complete Menu and an inert Empty source");
      Object.assign(window, {
        tableFilterFault: { menu, bank, sources: bank.querySelectorAll("template").length },
      });
      const poison = document.createElement("button");
      // 保留有效 theme，但故意缺少 prefix；仅在 Empty 真正挂载时触发校验失败。
      poison.id = "table-filter-fault-poison";
      poison.dataset.antgoComponent = "button";
      poison.dataset.antgoProps = "{}";
      if (!menu.dataset.antgoTheme) throw Error("Fault fixture requires the actual Menu theme");
      poison.dataset.antgoTheme = menu.dataset.antgoTheme;
      empty.content.append(poison);
    });
    await search.fill("unmatched-name");
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { tableFiltersHealth: Health }).tableFiltersHealth.errors.length,
        ),
      )
      .toBe(1);
    const failure = await page.evaluate(() => {
      const health = (window as unknown as { tableFiltersHealth: Health }).tableFiltersHealth;
      return [...health.errors];
    });
    expect(failure[0]).toContain("config: missing or invalid component prefix");
    expect(failure[0]).not.toMatch(/rollback failed/);
    expect(run.entries).toHaveLength(0);
    const restored = await panel.evaluate((panel) => {
      const prior = (
          window as unknown as {
            tableFilterFault: { menu: HTMLElement; bank: HTMLElement; sources: number };
          }
        ).tableFilterFault,
        menu = panel.querySelector<HTMLElement>('[data-antgo-component="menu"]');
      return {
        menu: menu === prior.menu && prior.menu.isConnected,
        bank: menu?.nextElementSibling === prior.bank && prior.bank.isConnected,
        sources: prior.bank.querySelectorAll("template").length === prior.sources,
        confirm: panel.querySelectorAll('button[id$="-confirm"]').length,
        reset: panel.querySelectorAll('button[id$="-reset"]').length,
        controlsVisible: [
          ...panel.querySelectorAll('button[id$="-confirm"],button[id$="-reset"]'),
        ].every((node) => node.getClientRects().length > 0),
      };
    });
    expect(restored).toEqual({
      menu: true,
      bank: true,
      sources: true,
      confirm: 1,
      reset: 1,
      controlsVisible: true,
    });
    await expect(search).toHaveValue("");
    run.observations.expectedFailure = { native: failure, console: [...run.errors], restored };
    await panel.evaluate((panel) => {
      panel
        .querySelector<HTMLTemplateElement>('template[data-antgo-table-filter-template="empty"]')
        ?.content.querySelector("#table-filter-fault-poison")
        ?.remove();
      (window as unknown as { tableFiltersHealth: Health }).tableFiltersHealth.errors.length = 0;
    });
    run.errors.length = 0;
    await panel.getByRole("menuitem").filter({ hasText: "Alice" }).click();
    await expect(panel.getByRole("checkbox").first()).toBeChecked();
    await panel.getByRole("button", { name: /^确\s*定$/ }).click();
    await expect(rows(page, "menu")).toHaveCount(1);
    await expect(rows(page, "menu").first()).toContainText("Alice");
    await expect(page.locator("#table-filters-menu-result")).toHaveValue("filter：Alice");
    await healthy(page, run);
  });
});

test.describe("Table filter tree touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("real Tree search highlights without pruning, checked descendants filter on confirmation and all can reset", async ({
    page,
  }) => {
    const run = await open(page, "tree");
    await expect(rows(page, "tree")).toHaveCount(6);
    await openFilter(page, "tree");
    const tree = popup(page, "tree").locator('[data-antgo-component="tree"]');
    await expect(tree).toBeVisible();
    await popup(page, "tree").getByRole("textbox").fill("Platform");
    await expect(tree.getByRole("treeitem")).toHaveCount(3);
    await expect(tree.locator(".filter-node")).toHaveCount(1);
    const item = tree.getByRole("treeitem").filter({ hasText: "Platform" }).last();
    await item.getByRole("checkbox").tap();
    await expect(item).toHaveAttribute("aria-checked", "true");
    await popup(page, "tree")
      .getByRole("button", { name: /^确\s*定$/ })
      .tap();
    await expect(rows(page, "tree")).toHaveCount(3);
    await expect(page.locator("#table-filters-tree-result")).toHaveValue("filter：Alice,Carol,Eve");
    await openFilter(page, "tree");
    await popup(page, "tree")
      .getByRole("button", { name: /^重\s*置$/ })
      .tap();
    await expect(item).toHaveAttribute("aria-checked", "false");
    await popup(page, "tree")
      .getByRole("button", { name: /^确\s*定$/ })
      .tap();
    await expect(rows(page, "tree")).toHaveCount(6);
    await openFilter(page, "tree");
    await healthy(page, run);
    expect(run.entries.filter((entry) => entry.path.includes("/queries/"))).toHaveLength(0);
    await capture(page, "tree");
  });
});

test.describe("Table Go filter desktop", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });
  test("Go panel reads live selected keys, confirms without closing, clears in native order and keeps an Input draft", async ({
    page,
  }) => {
    const run = await open(page, "custom");
    await expect(rows(page, "custom")).toHaveCount(3);
    // The initial popup uses the prepared content while the renderer resolves
    // the live draft. Each command replaces that panel in the same Region.
    const renders = () =>
      run.entries.filter((entry) => entry.path === "/queries/table-filters/custom/render");
    async function rendered(count: number) {
      await expect.poll(() => renders().length).toBe(count);
      await completed(page, String(renders()[count - 1].envelope.request));
    }
    await openFilter(page, "custom");
    await rendered(1);
    const selected = page.locator("#table-filters-custom-selected"),
      draft = page.locator("#table-filters-custom-draft");
    await expect(selected).toHaveText('当前草稿：["platform"]');
    await draft.fill("Go 面板备注草稿");
    // A query can move its own button back into an inert template before
    // Playwright's click interceptor runs. Hit the verified native button.
    async function command(id: string) {
      const button = page.locator(`#table-filters-custom-${id}`);
      await expect(button).toBeEnabled();
      await button.scrollIntoViewIfNeeded();
      const point = await button.evaluate((n) => {
        const b = n.getBoundingClientRect(),
          x = b.left + b.width / 2,
          y = b.top + b.height / 2;
        if (!n.contains(document.elementFromPoint(x, y))) throw Error("Filter button is covered");
        return { x, y };
      });
      const next = renders().length + 1;
      await page.mouse.click(point.x, point.y);
      await rendered(next);
    }
    await command("product");
    await expect(selected).toHaveText('当前草稿：["product"]');
    await expect(draft).toHaveValue("Go 面板备注草稿");
    await expect(rows(page, "custom").first()).toContainText("Alice");
    await command("confirm");
    await expect(page.locator("#table-filters-custom-result")).toHaveValue(
      "filter：Bob,David,Frank",
    );
    await expect(popup(page, "custom")).toBeVisible();
    await expect(rows(page, "custom").first()).toContainText("Bob");
    await expect(draft).toHaveValue("Go 面板备注草稿");
    await command("clear");
    await expect(rows(page, "custom")).toHaveCount(6);
    await expect(selected).toHaveText("当前草稿：[]");
    await expect(popup(page, "custom")).toBeVisible();
    await expect(draft).toHaveValue("Go 面板备注草稿");
    await command("close");
    await expect(popup(page, "custom")).toBeHidden();
    await expect(rows(page, "custom")).toHaveCount(6);
    await openFilter(page, "custom");
    await rendered(6);
    await expect(draft).toHaveValue("Go 面板备注草稿");
    await healthy(page, run);
    await capture(page, "custom");
  });
});

async function localShowcase(page: Page, example: string) {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const healthy = await openComponent(page, `/components/table?example=table-demo-${example}`);
  return {
    stage: page.locator(".demo-stage"),
    async verify() {
      expect(posts).toEqual([]);
      await healthy();
    },
  };
}

test("Showcase Table custom search keeps the draft and filters rows locally", async ({ page }) => {
  const { stage, verify } = await localShowcase(page, "custom-filter-panel");
  const trigger = stage.locator('[data-antgo-table-header="name"] .ant-table-filter-trigger');
  const records = stage.locator("[data-antgo-table-row]");
  await trigger.click();
  const search = page.getByPlaceholder("Search name");
  await search.pressSequentially("Jim");
  await expect(search).toBeFocused();
  await expect(records).toHaveCount(4);
  await search.press("Enter");
  await expect(records).toHaveCount(2);
  await expect(records).toContainText(["Jim Green", "Jim Red"]);
  await expect(search).toBeHidden();
  await trigger.click();
  await expect(search).toHaveValue("Jim");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(records).toHaveCount(4);
  await verify();
});

test("Showcase Table keeps selection count and reset on the current page", async ({ page }) => {
  const { stage, verify } = await localShowcase(page, "row-selection-and-operation");
  const reload = stage.getByRole("button", { name: "Reload" });
  const choice = stage.locator('tbody input[type="checkbox"]').first();
  await expect(reload).toBeDisabled();
  await choice.check();
  await expect(stage).toContainText("Selected 1 items");
  await reload.click();
  await expect(reload).toBeDisabled();
  await expect(choice).not.toBeChecked();
  await expect(stage).not.toContainText("Selected");
  await verify();
});

test("Showcase Table local custom menu selects odd and even rows on the current page", async ({
  page,
}) => {
  const { stage, verify } = await localShowcase(page, "row-selection-custom");
  const trigger = stage.getByRole("button", { name: "选择菜单" });
  const rows = stage.locator('tbody input[type="checkbox"]');
  await expect(rows).toHaveCount(10);
  for (const [index, kind] of ["Odd", "Even"].entries()) {
    await trigger.press("Enter");
    await page.getByRole("menuitem", { name: `Select ${kind} Row` }).click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect
      .poll(() =>
        rows.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).checked)),
      )
      .toEqual(Array.from({ length: 10 }, (_, i) => i % 2 === index));
  }
  await verify();
});

test("Showcase Table changes selection type locally", async ({ page }) => {
  const { stage, verify } = await localShowcase(page, "row-selection");
  await expect(stage.locator('tbody input[type="checkbox"]:visible')).toHaveCount(4);
  await stage.getByText("Radio", { exact: true }).click();
  const radios = stage.locator('tbody input[type="radio"]:visible');
  await expect(radios).toHaveCount(4);
  await expect(radios.last()).toBeDisabled();
  await verify();
});

test("Showcase Table toggles a short or paginated data set locally", async ({ page }) => {
  const { stage, verify } = await localShowcase(page, "auto-height");
  const toggle = stage.getByRole("switch");
  const records = stage.locator("[data-antgo-table-row]:visible");
  await expect(records).toHaveCount(10);
  await toggle.click();
  await expect(records).toHaveCount(2);
  await toggle.click();
  await expect(records).toHaveCount(10);
  await verify();
});

test("Showcase Table keeps filter triggers paired when search hides only part of the menu", async ({
  page,
}) => {
  const { stage, verify } = await localShowcase(page, "filter-search");
  const trigger = stage.locator(".ant-table-filter-trigger").first();
  const panel = page.locator(".ant-dropdown:visible");
  const search = panel.getByRole("textbox");
  const rows = panel.locator('[role="menu"] > li');
  await trigger.click();
  const original = ["Joe", "Jim", "Submenu"];
  await expect.poll(() => rows.allTextContents()).toEqual(original);
  await search.fill("Jim");
  await expect(panel.getByText("Joe", { exact: true })).toBeHidden();
  await search.fill("");
  await expect(rows).toHaveText(original);
  await search.fill("a");
  await expect(rows).toHaveText(["Submenu"]);
  await search.press("Escape");
  await expect(panel).toHaveCount(0);
  await trigger.click();
  await expect(rows).toHaveText(original);
  await expect(search).toHaveValue("");
  await panel.getByText("Jim", { exact: true }).click();
  await panel.getByRole("button", { name: /^确\s*定$/ }).click();
  await expect(stage.locator("[data-antgo-table-row]")).toHaveCount(2);
  await verify();
});
