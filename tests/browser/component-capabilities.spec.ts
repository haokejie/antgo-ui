import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

async function open(page: Page, path: string, query = "?capabilities=1&csp=strict") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const response = await page.goto(path + query);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}

test("project query filters a responsive virtual Table with a custom DatePicker and Select", async ({
  page,
}) => {
  const errors = await open(page, "/components/table");
  const table = page.locator("#cap-projects");
  await expect(table.getByText("负责人", { exact: true })).toBeVisible();
  await expect(table.locator('[data-demo-native="project-row"]')).toHaveCount(3);
  const leading = table
    .locator("[data-antgo-table-cell=Name], [data-antgo-table-cell=name]")
    .first();
  await leading.hover();
  await expect(leading).toHaveClass(/ant-table-cell-row-hover/);
  await table.locator("[data-antgo-table-sort-tip=name]").hover();
  await expect(page.locator("#cap-list-popups").getByText("按项目名升序")).toBeVisible();
  await table.locator("[data-antgo-table-header=name]").click();
  await expect(table.locator("[data-antgo-table-header=name]")).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await page.setViewportSize({ width: 660, height: 900 });
  await expect(table.getByText("负责人", { exact: true })).toHaveCount(0);
  const select = page.locator("#cap-status");
  await expect(select).toHaveAttribute("data-demo-native", "select-input");
  await select.focus();
  const popup = page.locator("#cap-list-popups [data-antgo-select-popup]");
  await expect(popup).toBeVisible();
  await popup.getByText("进行中", { exact: true }).click();
  await page.locator("#cap-project-date").click();
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await page.locator("#cap-project-submit").click();
  await expect(page.locator("#cap-query-result")).toHaveValue("已查询 active [2026-11-12]");
  await expect(table.locator("[data-antgo-table-row]")).toHaveCount(1);
  await table.locator("[data-antgo-table-expand]").click();
  const note = page.locator("#cap-note-atlas");
  await note.fill("临时备注");
  await page.setViewportSize({ width: 1120, height: 900 });
  await expect(table.getByText("负责人", { exact: true })).toBeVisible();
  await expect(note).toHaveValue("临时备注");
  await expect(table.locator(".project-edit-detail")).toBeVisible();
  expect(errors).toEqual([]);
});

test("DatePicker renders custom date and month panels and applies clock-relative presets", async ({
  page,
}) => {
  const errors = await open(page, "/components/date-picker");
  const date = page.locator("#cap-custom-date");
  await expect(date).toHaveValue("11 月 12 日");
  await expect(date).toHaveAttribute("readonly", "");
  await date.click();
  await expect(page.locator('[data-demo-native="date-panel"]')).toBeVisible();
  await page.getByRole("button", { name: "选择月份", exact: true }).click();
  await expect(page.locator('[data-demo-native="month-panel"]')).toBeVisible();
  await page.getByRole("button", { name: "下一天" }).press("Enter");
  await expect(date).toHaveValue("11 月 13 日");
  const range = page.locator("#cap-date-range-root input");
  await range.first().click();
  await page.getByRole("button", { name: "未来三天" }).click();
  await expect(range.first()).toHaveValue("2026-11-13");
  await expect(range.last()).toHaveValue("2026-11-15");
  expect(errors).toEqual([]);
});

test("custom input mappings and rich Form items work with asynchronous validation and multiple times", async ({
  page,
}) => {
  const errors = await open(page, "/components/form");
  let collapsedQueries = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/booking/paths")) collapsedQueries++;
  });
  await expect(page.locator('[data-demo-native="cascader-trigger"]')).toContainText("已折叠 2 项");
  const code = page.locator("#cap-booking-code");
  await expect(code).toHaveValue("BK-01");
  await expect(code).toHaveCSS("height", "32px");
  await expect(code).toHaveCSS("border-radius", "6px");
  await code.fill("reserved");
  await expect(code).toHaveValue("RESERVED");
  await expect(page.getByText("此编号已保留", { exact: true })).toBeVisible();
  await code.fill("team");
  await expect(code).toHaveValue("TEAM");
  await page.locator("#cap-booking-time-root").click();
  const time = page.locator("[data-antgo-datepicker-time-panel]");
  await time.locator('[data-antgo-datepicker-time-column="hour"] [data-value="10"]').click();
  await page.getByRole("button", { name: /^确\s*定$/ }).click();
  await expect(
    page.locator("#cap-booking-time-root [data-antgo-datepicker-tag-remove]"),
  ).toHaveCount(2);
  await page.locator("#cap-booking-submit").click();
  await expect(page.locator("#cap-booking-result")).toHaveValue("TEAM · 2 个时段");
  await page.locator("#cap-booking-reset").click();
  await expect(code).toHaveValue("BK");
  await expect(page.locator('[data-demo-native="time-help"]')).toHaveText("可以添加多个时段");
  await page.locator("#cap-paths-narrow").click();
  await expect(page.locator('[data-demo-native="cascader-trigger"]')).toContainText("已折叠 1 项");
  await page.locator("#cap-booking-load").click();
  await expect(code).toHaveValue("BK-02");
  await expect(page.locator("#cap-booking-note")).toHaveValue("预留讨论时间");
  await expect(code).toHaveCSS("height", "32px");
  await expect(page.getByText("已载入预约模板", { exact: true })).toBeVisible();
  expect(collapsedQueries).toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});

test("wide examples keep both sides reachable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const component of ["transfer", "table"]) {
    const errors = await open(page, `/components/${component}`);
    const stage = page.locator(".demo-stage");
    await expect(stage).toHaveCount(1);
    expect(await stage.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    if (component === "transfer") {
      const viewport = page.locator("#cap-transfer-viewport");
      await expect(viewport).toHaveCSS("overflow-x", "auto");
      await viewport.evaluate((node) => {
        node.scrollLeft = node.scrollWidth;
      });
      await expect(
        page.locator('#cap-transfer [data-antgo-transfer-section="target"]'),
      ).toBeInViewport();
    }
    expect(errors).toEqual([]);
  }
});

test("Transfer re-renders Go content after page, search and selection changes", async ({
  page,
}) => {
  const errors = await open(page, "/components/transfer");
  const source = page.locator('#cap-transfer [data-antgo-transfer-section="source"]');
  const footer = source.locator(".ant-transfer-list-footer");
  await expect(footer).toContainText("第 1 页");
  await source.locator(".ant-pagination-next button").click();
  await expect(footer).toContainText("第 2 页");
  await source.getByText("Beacon", { exact: true }).click();
  await expect(source.locator("[data-antgo-transfer-count]")).toHaveText("1 项已选 / 2 项");
  await source.getByPlaceholder("请输入搜索内容").fill("Atlas");
  await expect(footer).toContainText('筛选 "Atlas" · 1 项');
  await page.locator("#cap-custom-source-a").click();
  await expect(
    page.locator("#cap-transfer-list [data-antgo-transfer-section=source] output"),
  ).toHaveText("选择了 1 项");
  expect(errors).toEqual([]);
});

test("live Image preview keeps the native image and projects navigation and transforms", async ({
  page,
}) => {
  const errors = await open(page, "/components/image");
  await page.locator("#cap-image-first img").click();
  const popup = page.locator("#cap-image-preview");
  await expect(popup.locator("#cap-image-caption")).toHaveText("插画 1 · 0°");
  const initial = await popup.locator("img").elementHandle();
  await popup.locator('[data-antgo-image-action="rotateRight"]').click();
  await expect(popup.locator("#cap-image-caption")).toHaveText("插画 1 · 90°");
  await expect
    .poll(() => popup.locator("img").evaluate((node, original) => node === original, initial))
    .toBe(true);
  await popup.locator('[data-antgo-image-action="zoomIn"]').click();
  await expect(popup.locator("#cap-image-scale")).toHaveText("1.50×");
  await popup.locator('[data-antgo-image-action="next"]').click();
  await expect(popup.locator("[data-antgo-image-count]")).toHaveText("第 2 张，共 2 张");
  await expect(popup.locator("#cap-image-caption")).toHaveText("插画 2 · 0°");
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Transfer retains its live controls when a Renderer request fails and can render again", async ({
  page,
}) => {
  const errors = await open(page, "/components/transfer");
  const source = page.locator('#cap-transfer [data-antgo-transfer-section="source"]');
  const footer = source.locator(".ant-transfer-list-footer");
  const search = source.getByPlaceholder("请输入搜索内容");
  await page.route(
    "**/events/capabilities/transfer",
    (route) =>
      route.fulfill({
        status: 500,
        contentType: "text/plain",
        body: "temporary Renderer failure",
      }),
    { times: 1 },
  );
  const failed = page.waitForResponse(
    (response) => response.url().endsWith("/capabilities/transfer") && response.status() === 500,
  );
  await search.fill("Beacon");
  await failed;
  await expect(search).toHaveValue("Beacon");
  await expect(footer).toContainText('筛选 ""');
  await search.fill("Atlas");
  await expect(footer).toContainText('筛选 "Atlas" · 1 项');
  expect(errors.some((error) => error.includes("temporary Renderer failure"))).toBe(true);
  expect(errors.filter((error) => !/500|temporary Renderer failure/.test(error))).toEqual([]);
});

for (const mode of ["static", "runtime"]) {
  test(`Provider keeps Select anchored and animates overlays with ${mode} styles`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const errors = await open(page, "/configuration", "");
    const host = page.locator("#cap-popup-host");
    const select = page.locator("#cap-overlay-select-root");
    await select.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    if (mode === "runtime") await page.locator("#cap-popup-runtime").click();
    await select.click();
    const popup = host.locator("[data-antgo-select-popup]");
    await expect(popup).toContainText("这个范围没有选项");
    await expect(popup).toBeInViewport({ ratio: 1 });
    await popup.hover({ trial: true });
    const anchor = await select.boundingBox();
    const menu = await popup.boundingBox();
    if (!anchor || !menu) throw Error("missing Select geometry");
    expect(menu.x).toBe(Math.floor(anchor.x));
    expect(menu.y - anchor.y - anchor.height).toBeGreaterThanOrEqual(0);
    expect(menu.y - anchor.y - anchor.height).toBeLessThan(8);
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();

    const completed = await host.evaluateHandle((node) => {
      const seen = new Set<string>();
      node.addEventListener(
        "animationend",
        (event) => {
          if (event.target instanceof Element && event.target.matches(".ant-modal"))
            seen.add("modal");
        },
        true,
      );
      node.addEventListener(
        "transitionend",
        (event) => {
          if (!(event instanceof TransitionEvent) || !(event.target instanceof Element)) return;
          if (
            event.target.matches(".ant-drawer-content-wrapper") &&
            event.propertyName === "transform"
          )
            seen.add("drawer");
          if (event.target.matches(".ant-notification-notice") && event.propertyName === "opacity")
            seen.add("notice");
        },
        true,
      );
      return seen;
    });
    const expectMotion = (name: string) =>
      expect.poll(() => completed.evaluate((seen, key) => seen.has(key), name)).toBe(true);
    await page.locator("#cap-overlay-open-modal").click();
    await expectMotion("modal");
    await host.getByRole("button", { name: /^取\s*消$/ }).click();
    await page.locator("#cap-overlay-open-drawer").click();
    await expectMotion("drawer");
    await page.keyboard.press("Escape");
    await page.locator("#cap-popup-notify").click();
    await expectMotion("notice");
    await expect(host.getByText("处理完成")).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("Provider shares popup placement and styles across an open ShadowRoot", async ({ page }) => {
  const errors = await open(page, "/configuration");
  await page.evaluate(async () => {
    const container = document.getElementById("cap-popup-host");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!container?.parentNode || !script) throw Error("popup demo is missing");
    const anchor = document.createElement("div");
    anchor.id = "cap-popup-shadow";
    container.parentNode.insertBefore(anchor, container);
    const root = anchor.attachShadow({ mode: "open" });
    root.append(container);
    const runtime = (await import(script.src)) as { mount: (tree: ShadowRoot) => Promise<void> };
    await runtime.mount(root);
  });
  const host = page.locator("#cap-popup-shadow #cap-popup-host");
  const select = page.locator("#cap-overlay-select");
  const expectButtonStyles = async () => {
    const buttons = page.locator(
      '#capability-popups .demo-stage > [data-antgo-component="button"]',
    );
    await expect(buttons).toHaveCount(4);
    for (const button of await buttons.all()) {
      await expect(button).toHaveCSS("height", "32px");
      await expect(button).toHaveCSS("border-radius", "6px");
    }
  };
  await expectButtonStyles();
  await select.click();
  const popup = host.locator("[data-antgo-select-popup]");
  await expect(popup).toContainText("这个范围没有选项");
  await expect(popup).toHaveCSS("position", "absolute");
  await expect(popup).toBeInViewport();
  const hashClass = /(?:^|\s)css-(?:dev-only-do-not-override-)?[a-z0-9]+(?=\s|$)/;
  await expect(popup).not.toHaveClass(hashClass);
  await select.press("Escape");
  await page.locator("#cap-popup-runtime").click();
  await expectButtonStyles();
  await select.click();
  await expect(popup).toHaveClass(hashClass);
  await expect(popup).toBeInViewport();
  await select.press("Escape");
  await page.locator("#cap-overlay-tooltip-trigger").hover();
  await expect(host.getByText("此提示使用局部主题")).toBeVisible();
  await page.locator("#cap-overlay-open-modal").click();
  await expect(host.getByText("对话框", { exact: true })).toBeVisible();
  await host.getByRole("button", { name: /^取\s*消$/ }).click();
  await page.locator("#cap-overlay-open-drawer").click();
  await expect(host.getByText("抽屉", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("#cap-popup-notify").click();
  await expect(host.getByText("处理完成")).toBeVisible();
  expect(errors).toEqual([]);
});
