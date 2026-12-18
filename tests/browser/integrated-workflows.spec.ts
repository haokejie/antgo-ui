import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

async function open(page: Page, path: string, mode = "workflow=1") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const response = await page.goto(`${path}?${mode}&csp=strict`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}

function pending() {
  let release!: () => void;
  const until = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { until, release };
}

test("Form.List @chromium-only refresh keeps the original input during native composition", async ({
  page,
}) => {
  const errors = await open(page, "/components/form");
  const input = page.locator("#workflow-fields input").first();
  await input.fill("AB");
  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(1, 1));
  const original = await input.elementHandle();
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.imeSetComposition", {
      text: "候",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await expect(input).toHaveValue("A候B");
    await page
      .locator("#workflow-refresh-list")
      .evaluate((node: HTMLButtonElement) => node.click());
    await expect(page.locator("#workflow-fields")).toHaveAttribute("data-antgo-revision", "2");
    expect(await input.evaluate((node, before) => node === before, original)).toBe(true);
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("A候B");
    await session.send("Input.insertText", { text: "案" });
    await expect(input).toHaveValue("A案B");
  } finally {
    await session.detach();
  }
  expect(errors).toEqual([]);
});

test("remote options keep the latest search and native fields submit through a Form.List refresh", async ({
  page,
}) => {
  const errors = await open(page, "/components/form");
  const owner = page.locator("#workflow-owner");
  const notes = page.locator("#workflow-notes");
  const tags = page.locator("#workflow-tags");
  await expect(notes).toHaveValue("第一行\n第二行");
  await expect(tags).toHaveValues(["release"]);
  for (const field of [notes, tags]) await expect(field).toHaveCSS("border-radius", "6px");
  await expect(page.locator("#workflow-owner-root")).toContainText("Ada");

  const sent = pending(),
    delayed = pending();
  await page.route("**/events/workflows/owners", async (route) => {
    const request = route.request().postDataJSON();
    if (request.data.search !== "Ada") return route.continue();
    const response = await route.fetch();
    sent.release();
    await delayed.until;
    // A new search can cancel this transport before the held response is released.
    await route.fulfill({ response }).catch(() => {});
  });
  await owner.click();
  await owner.fill("Ada");
  await sent.until;
  await owner.fill("Bea");
  await expect(
    page.locator("[data-antgo-select-popup]:visible").getByText("Bea", { exact: true }),
  ).toBeVisible();
  delayed.release();
  await expect(
    page.locator("[data-antgo-select-popup]:visible").getByText("Ada", { exact: true }),
  ).toHaveCount(0);
  await expect(owner).toBeFocused();
  await page.locator("[data-antgo-select-popup]:visible").getByText("Bea", { exact: true }).click();
  await expect(page.locator("#workflow-owner-root")).toContainText("Bea");

  const autocomplete = page.locator("#workflow-search");
  await autocomplete.click();
  await autocomplete.fill("Ad");
  await page
    .locator('[data-antgo-select-popup="workflow-search-root"]')
    .getByText("Ada", { exact: true })
    .click();
  await expect(autocomplete).toHaveValue("ada");
  await notes.fill("联调通过");
  await tags.selectOption(["release", "review"]);
  const row = page.locator("#workflow-fields input").first();
  await row.fill("临时验收草稿");
  const original = await row.elementHandle();
  await row.evaluate((node: HTMLInputElement) => node.setSelectionRange(1, 4, "backward"));
  const reply = page.waitForResponse(
    (response) => response.url().endsWith("/events/workflows/fields") && response.ok(),
  );
  await page.locator("#workflow-refresh-list").evaluate((node: HTMLButtonElement) => node.click());
  await reply;
  await expect(page.locator("#workflow-fields")).toHaveAttribute("data-antgo-revision", "2");
  const retained = await row.evaluate(
    (node: HTMLInputElement, previous) => ({
      atomic:
        typeof (node.parentElement as HTMLElement & { moveBefore?: unknown }).moveBefore ===
        "function",
      same: node === previous,
      selection: [node.selectionStart, node.selectionEnd, node.selectionDirection],
    }),
    original,
  );
  if (retained.atomic) {
    expect(retained.same).toBe(true);
    expect(retained.selection).toEqual([1, 4, "backward"]);
    await expect(row).toBeFocused();
  }
  await expect(row).toHaveValue("临时验收草稿");
  await expect(tags).toHaveValues(["release", "review"]);
  await page.locator("#workflow-save").click();
  await expect(page.locator("#workflow-saved")).toHaveValue(
    "bea | ada | 联调通过 | release,review | 1",
  );
  await page.locator("#workflow-reset").click();
  await expect(notes).toHaveValue("第一行\n第二行");
  await expect(tags).toHaveValues(["release"]);
  expect(errors).toEqual([]);
});

test("virtual table uses shared column, loading and page-size configuration through a refresh", async ({
  page,
}) => {
  test.setTimeout(60000);
  const errors = await open(page, "/components/table", "capabilities=1");
  const table = page.locator("#cap-projects");
  await expect(table.locator('[data-antgo-table-cell="status"]').first()).toHaveClass(
    /cell-ellipsis/,
  );
  await page.locator("#cap-project-loading-start").click();
  await expect(page.getByText("正在加载项目", { exact: true })).toBeVisible();
  await page.locator("#cap-project-loading-stop").click();
  await expect(page.getByText("正在加载项目", { exact: true })).toBeHidden();
  const chooser = table.locator(".ant-pagination-options-size-changer [role=combobox]");
  await chooser.click();
  const popup = page.locator("#cap-list-popups .cap-project-page-size");
  await expect(popup).toBeVisible();
  await popup.getByRole("option", { name: /1\s*条\s*\/\s*页/ }).click();
  await expect(chooser).toHaveAttribute("aria-expanded", "false");
  await expect(table.locator("[data-antgo-table-row]")).toHaveCount(1);
  await table.locator(".ant-pagination-item-2").click();
  const row = table.locator("[data-antgo-table-row]").filter({ hasText: "Beacon 发布" });
  await expect(row).toBeVisible();
  await row.locator("[data-antgo-table-expand]").click();
  const input = page.locator("#cap-note-beacon");
  await input.fill("发布备注草稿");
  await page.locator("#cap-project-refresh").evaluate((node: HTMLButtonElement) => node.click());
  await expect(page.locator("#cap-project-table-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  await expect(input).toHaveValue("发布备注草稿");
  await expect(chooser).toHaveAttribute("aria-expanded", "false");
  await expect(popup).toBeHidden();
  expect(errors).toEqual([]);
});

test("nested overlays close in order and removal cancels their current option request", async ({
  page,
}) => {
  const errors = await open(page, "/components/modal");
  const trigger = page.locator("#workflow-open-dialog"),
    drawerTrigger = page.locator("#workflow-open-drawer"),
    dialog = page.locator("#workflow-dialog-panel"),
    drawer = page.locator("#workflow-drawer-panel"),
    select = page.locator("#workflow-drawer-select"),
    date = page.locator("#workflow-drawer-date");
  await trigger.click();
  await drawerTrigger.click();
  await select.click();
  await expect(select).toHaveAttribute("aria-expanded", "true");
  await select.focus();
  await select.press("Escape");
  await expect(select).toHaveAttribute("aria-expanded", "false");
  await expect(select).toBeFocused();
  await expect(drawer).toBeVisible();
  await date.click();
  const calendar = page.locator('[data-antgo-datepicker-popup="workflow-drawer-date-root"]');
  await expect(calendar).toBeVisible();
  await date.press("Escape");
  await expect(calendar).toBeHidden();
  await expect(date).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(drawerTrigger).toBeFocused();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  const requested = pending(),
    release = pending();
  await page.route("**/events/workflows/drawer-options", async (route) => {
    const response = await route.fetch();
    requested.release();
    await release.until;
    await route.fulfill({ response }).catch(() => {});
  });
  await trigger.click();
  await drawerTrigger.click();
  await select.click();
  await requested.until;
  await page.locator("#workflow-remove-drawer").evaluate((node: HTMLButtonElement) => node.click());
  await expect(page.getByText("编辑面板已移除", { exact: true })).toBeVisible();
  release.release();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("option", { name: "Go 项目" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Tabs, Menu, Tooltip and Popover activate prepared Go content", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/events/workflows/"))
      requests.push(new URL(request.url()).pathname.split("/").pop() ?? "");
  });
  const errors = await open(page, "/components/tabs");
  expect(requests).toEqual([]);
  await page.locator("#workflow-tabs-more").click();
  await expect(page.locator("#workflow-tab-options-heading")).toBeVisible();
  await expect(page.locator("[data-antgo-tabs-arrow]")).toBeVisible();
  await page.getByRole("option", { name: "发布记录" }).click();
  await expect(page.locator("#workflow-pane-ready")).toBeVisible();
  await page.getByRole("tab", { name: "项目概览" }).press("Enter");
  await page.locator("#workflow-tabs-more").click();
  await page.getByRole("option", { name: "发布记录" }).click();
  await expect(page.locator("#workflow-pane-ready")).toBeVisible();
  expect(requests).toEqual(["pane"]);

  const menu = page.locator("#workflow-menu");
  await expect(menu.locator('svg[data-icon="check-circle"]:visible')).toBeVisible();
  await menu.getByText("工作区", { exact: true }).click();
  await expect(menu.locator('svg[data-icon="minus"]:visible')).toBeVisible();
  await menu.getByText("记录", { exact: true }).click();
  await expect(menu.locator('svg[data-icon="minus-circle"]:visible')).toBeVisible();
  await page.locator("#workflow-tooltip-trigger").click();
  await expect(page.locator("#workflow-hint-ready")).toBeVisible();
  await page.locator("#workflow-popover-trigger").click();
  await expect(page.locator("#workflow-card-ready")).toBeVisible();
  expect(requests).toEqual(["pane", "hint", "card"]);
  expect(errors).toEqual([]);
});

test("Carousel links real slides through responsive layouts and Typography measures rich content", async ({
  page,
}) => {
  const errors = await open(page, "/components/carousel");
  const main = page.locator("#workflow-carousel"),
    nav = page.locator("#workflow-carousel-nav"),
    summary = page.locator("#workflow-summary");
  await expect(main.locator(".slick-list")).toHaveCSS("padding-left", "24px");
  const slide = (index: number) =>
    main.locator(`[data-antgo-carousel-role="original"][data-index="${index}"]`);
  await expect(slide(1)).toHaveCSS("width", "180px");
  await expect(slide(3).locator("[data-antgo-carousel-lazy]")).toHaveCount(1);
  await main.getByRole("button", { name: /next|下一/i }).click();
  await expect(slide(1)).toHaveClass(/slick-current/);
  await expect(nav.locator('.slick-current[data-index="1"]')).toHaveCount(1);
  await page.setViewportSize({ width: 680, height: 900 });
  await expect(main.locator(".slick-list")).toHaveCSS("padding-left", "12px");
  await expect(nav.locator("[data-antgo-carousel-dots]")).toHaveCount(0);
  await main.locator(".slick-current").press("ArrowRight");
  await expect(slide(2)).toHaveClass(/slick-current/);
  await expect(slide(3).locator("[data-antgo-carousel-lazy]")).toHaveCount(0);
  await expect(nav.locator('[data-index="3"] [data-antgo-carousel-child]')).toHaveCount(1);

  await expect(summary.locator('[data-antgo-typography-action="expand"]')).toBeVisible();
  await summary.hover();
  await expect(page.getByRole("tooltip").getByText("跨组件联调", { exact: true })).toBeVisible();
  await summary.locator('[data-antgo-typography-action="expand"]').click();
  await expect(summary.getByText("跨组件联调", { exact: true })).toBeVisible();
  await expect(summary).toContainText("所有修改已进入验证流程");
  await summary.locator('[data-antgo-typography-action="collapse"]').click();
  await expect(summary.locator('[data-antgo-typography-action="expand"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test("custom prefix ZeroRuntime styles follow token changes and live Hashed", async ({ page }) => {
  const errors = await open(page, "/components/flex");
  const flex = page.locator("#workflow-flex"),
    empty = page.locator("#workflow-empty"),
    skeleton = page.locator("#workflow-skeleton");
  const panel = page.locator("#workflow-theme-panel");
  const checkPanel = async (background: string) => {
    await expect(panel).toHaveCSS("background-color", background);
    for (const id of ["workflow-light", "workflow-dark"]) {
      const button = panel.locator(`#${id}`);
      await expect(button).toHaveClass(/work-btn/);
      await expect(button).toHaveCSS("height", "32px");
      await expect(button).toHaveCSS("border-radius", "6px");
    }
  };
  await checkPanel("rgb(20, 20, 20)");
  await expect(flex).toHaveClass(/work-flex/);
  await expect(empty).toHaveClass(/work-empty/);
  await expect(skeleton).toHaveClass(/work-skeleton/);
  await expect(flex).toHaveCSS("display", "flex");
  await expect(flex).toHaveCSS("gap", "12px");
  await expect(empty).toHaveCSS("text-align", "center");
  await expect(skeleton.locator("[data-antgo-skeleton-part=button]")).toHaveCSS(
    "animation-duration",
    "1.4s",
  );
  for (const component of [flex, empty, skeleton])
    await expect(component).toHaveAttribute("data-antgo-structural-hash", "");
  await page.locator("#workflow-light").click();
  await expect(flex).toHaveCSS("gap", "20px");
  await checkPanel("rgb(255, 255, 255)");
  for (const component of [flex, empty, skeleton])
    await expect(component).toHaveAttribute("data-antgo-structural-hash", /^css-/);
  await page.locator("#workflow-dark").click();
  await checkPanel("rgb(20, 20, 20)");
  await expect(flex).toHaveCSS("gap", "12px");
  expect(errors).toEqual([]);
});

test("Tree, TreeSelect and Cascader retry failed branch loads and keep the current selection", async ({
  page,
}) => {
  const errors = await open(page, "/components/tree");
  const attempts = new Map<string, number>();
  await page.route(/\/events\/workflows\/(tree|tree-select|path)$/, async (route) => {
    const name = new URL(route.request().url()).pathname;
    const count = (attempts.get(name) ?? 0) + 1;
    attempts.set(name, count);
    if (count === 1) await route.fulfill({ status: 503, body: "temporary branch failure" });
    else await route.continue();
  });
  const currentPopup = page.locator("[data-antgo-select-popup]:visible");
  const tree = page.locator("#workflow-tree-root");
  const treeNode = tree.locator('[data-antgo-tree-node="0"]');
  const treeBranch = tree.locator('[data-antgo-tree-node="0"] [data-antgo-tree-part="switcher"]');
  const select = page.locator("#workflow-tree-select"),
    path = page.locator("#workflow-path");
  const failure = (name: string) =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith(`/events/workflows/${name}`) && response.status() === 503,
    );
  const first = failure("tree");
  await treeBranch.click();
  await first;
  await expect(treeNode).not.toHaveClass(/treenode-loading/);
  await expect(treeNode).toHaveAttribute("aria-expanded", "false");
  expect(attempts.get("/events/workflows/tree")).toBe(1);
  // rc-tree keeps its expansion lock during the empty branch transition.
  await expect(tree.locator(".ant-tree-treenode-motion")).toHaveCount(0);
  await treeBranch.click();
  await expect(tree.getByText("Atlas 项目")).toBeVisible();
  await expect(tree.locator('[data-antgo-tree-node][aria-selected="true"]')).toContainText(
    "常用目录",
  );

  await select.click();
  const selectBranch = currentPopup.locator(
    '[data-antgo-tree-node="0"] [data-antgo-tree-part="switcher"]',
  );
  const second = failure("tree-select");
  await selectBranch.click();
  await second;
  await expect(currentPopup.locator('[data-antgo-tree-node="0"]')).not.toHaveClass(
    /treenode-loading/,
  );
  await selectBranch.click();
  await selectBranch.click();
  await expect(currentPopup.getByText("Atlas 资源")).toBeVisible();
  await select.press("Escape");
  await expect(page.locator("#workflow-tree-select-root")).toContainText("常用资源");

  await path.click();
  const pathBranch = currentPopup.getByText("产品分类", { exact: true });
  const third = failure("path");
  await pathBranch.click();
  await third;
  await expect(currentPopup.locator(".ant-cascader-menu-item-loading-icon")).toHaveCount(0);
  await pathBranch.click();
  await expect(currentPopup.getByText("Atlas 分类")).toBeVisible();
  await path.press("Escape");
  await expect(page.locator("#workflow-path-root")).toContainText("常用分类");
  expect([...attempts.values()]).toEqual([2, 2, 2]);
  expect(
    errors.filter((error) => !/503|temporary branch failure|service unavailable/i.test(error)),
  ).toEqual([]);
});

test("failed and superseded activation requests can load again on reopening", async ({ page }) => {
  const errors = await open(page, "/components/tooltip");
  let hits = 0;
  await page.route("**/events/workflows/hint", async (route) => {
    if (++hits === 1) await route.fulfill({ status: 503, body: "temporary hint failure" });
    else await route.continue();
  });
  const tooltip = page.locator("#workflow-tooltip-trigger");
  await tooltip.click();
  await expect(page.locator("#workflow-hint-slot")).toHaveAttribute(
    "data-antgo-content-load-error",
    "",
  );
  await tooltip.click();
  await tooltip.click();
  await expect(page.locator("#workflow-hint-ready")).toBeVisible();
  expect(hits).toBe(2);

  const started = pending(),
    release = pending();
  let popovers = 0;
  await page.route("**/events/workflows/card", async (route) => {
    if (++popovers > 1) return route.continue();
    const response = await route.fetch();
    started.release();
    await release.until;
    await route.fulfill({ response }).catch(() => {});
  });
  const popover = page.locator("#workflow-popover-trigger");
  await popover.click();
  await started.until;
  await popover.click();
  release.release();
  await expect(page.locator("#workflow-card-ready")).toHaveCount(0);
  await popover.click();
  await expect(page.locator("#workflow-card-ready")).toBeVisible();
  expect(popovers).toBe(2);
  expect(
    errors.filter((error) => !/503|temporary hint failure|service unavailable/i.test(error)),
  ).toEqual([]);
});

test("replacing the branch owner discards a delayed Cascader response", async ({ page }) => {
  const errors = await open(page, "/components/cascader");
  const started = pending(),
    release = pending();
  let calls = 0;
  await page.route("**/events/workflows/path", async (route) => {
    if (++calls > 1) return route.continue();
    const response = await route.fetch();
    started.release();
    await release.until;
    await route.fulfill({ response }).catch(() => {});
  });
  const popup = page.locator('[data-antgo-select-popup="workflow-path-root"]:visible');
  await page.locator("#workflow-path").click();
  await popup.getByText("产品分类", { exact: true }).click();
  await started.until;
  await page
    .locator("#workflow-reload-branches")
    .evaluate((node: HTMLButtonElement) => node.click());
  await expect(page.locator("#workflow-path-region")).toHaveAttribute("data-antgo-revision", "2");
  release.release();
  await expect(popup.getByText("Atlas 分类")).toHaveCount(0);
  await popup.getByText("产品分类", { exact: true }).click();
  await expect(popup.getByText("Atlas 分类")).toBeVisible();
  expect(calls).toBe(2);
  expect(errors).toEqual([]);
});

test.describe("touch viewport", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("Carousel @chromium-only responds to a touch swipe at the narrow breakpoint", async ({
    page,
  }) => {
    const errors = await open(page, "/components/carousel");
    const list = page.locator("#workflow-carousel .slick-list");
    await expect(list).toHaveCSS("padding-left", "12px");
    await list.scrollIntoViewIfNeeded();
    const box = await list.boundingBox();
    if (!box) throw Error("Carousel touch target is missing");
    const session = await page.context().newCDPSession(page);
    try {
      const x = box.x + box.width * 0.8,
        y = box.y + box.height / 2;
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ id: 1, x, y }],
      });
      for (let step = 1; step <= 7; step++)
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ id: 1, x: x - step * 18, y }],
        });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(list.locator('.slick-current[data-index="1"]')).toHaveCount(1);
      await expect(
        page.locator('#workflow-carousel-nav .slick-current[data-index="1"]'),
      ).toHaveCount(1);
    } finally {
      await session.detach();
    }
    expect(errors).toEqual([]);
  });
});

test("unique Tooltip and Popover only load content for the active owner", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/events/workflows/unique-")) requests.push(path);
  });
  const errors = await open(page, "/components/tabs");
  const hint = page.locator("#workflow-unique-tooltip-trigger");
  const card = page.locator("#workflow-unique-popover-trigger");
  expect(requests).toEqual([]);
  await hint.click();
  await expect(page.locator("#workflow-unique-hint-ready")).toBeVisible();
  await card.click();
  await expect(page.locator("#workflow-unique-card-ready")).toBeVisible();
  await expect(page.locator("#workflow-unique-hint-ready")).toBeHidden();
  expect(requests).toEqual(["/events/workflows/unique-hint", "/events/workflows/unique-card"]);
  await page.keyboard.press("Escape");
  await expect(page.locator("#workflow-unique-card-ready")).toBeHidden();
  expect(errors).toEqual([]);
});
