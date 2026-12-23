import { parsePageConfig } from "../../internal/browser/generated/protocol";
import { expect, test } from "../../tools/web/testing";
import { openComponent, watchControlStyles, watchDOMWrites } from "./component-interaction";

const installCommand = "go get -tool github.com/haokejie/antgo-ui/cmd/antgo@latest";

test("docs render meaningful SSR HTML and only their required resources", {
  tag: "@smoke",
}, async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain("用 Go 构建 Ant Design 界面");
  expect(html).toContain(installCommand);
  const configText = /<script\b[^>]*\bid="antgo-config"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!configText) throw Error("missing SSR PageConfig");
  const config = parsePageConfig(JSON.parse(configText));
  const resources = [
    "base",
    "button",
    "avatar",
    "space",
    "input",
    "empty",
    "selectbox",
    "grid",
    "form",
    "segmented",
    "stateview",
    "colorpicker",
    "inputnumber",
    "slider",
    "tooltip",
    "popover",
    "datepicker",
    "checkbox",
    "radio",
    "switcher",
    "steps",
    "progress",
    "badge",
    "qrcode",
    "rate",
    "tag",
    "popconfirm",
    "notification",
    "modal",
    "alert",
    "flex",
    "card",
    "statistic",
    "skeleton",
    "tour",
    "floatbutton",
    "splitter",
    "masonry",
    "message",
  ];
  expect(config.resources).toEqual(resources);
  const styles = resources.filter(
    (name) => !["empty", "flex", "skeleton", "message"].includes(name),
  );
  await page.goto("/");
  await expect(page).toHaveTitle("概览 · AntGo UI");
  const release = page.getByRole("link", { name: "更新记录", exact: true });
  await expect(release).toHaveText("更新记录");
  await expect(release).toHaveAttribute("href", "https://github.com/haokejie/antgo-ui/releases");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const stylesheets = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => new URL((link as HTMLLinkElement).href).pathname));
  const assetRoot = `${config.assetPrefix}${config.build}/`;
  const libraryStylesheets = stylesheets.filter((pathname) =>
    pathname.startsWith(config.assetPrefix),
  );
  expect(libraryStylesheets.every((pathname) => pathname.startsWith(assetRoot))).toBe(true);
  expect(libraryStylesheets.map((pathname) => pathname.slice(assetRoot.length))).toEqual(
    styles.map((id) => expect.stringMatching(new RegExp(`^${id}-[a-f0-9]{12}\\.css$`))),
  );
  await page.getByRole("link", { name: "Button 按钮" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Button 按钮");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(errors).toEqual([]);
});

test("homepage uses default buttons and validates invitations locally under CSP", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const healthy = await openComponent(page, "/");
  const main = page.getByRole("main");
  const start = main.getByRole("link", { name: "快速开始", exact: true });
  await expect(start).toHaveAttribute("href", "/getting-started");
  const send = main.getByRole("button", { name: "发送邀请" });
  for (const button of [start, main.getByRole("button", { name: "浏览组件" }), send]) {
    await expect(button).toHaveCSS("height", "32px");
    await expect(button).toHaveCSS("font-size", "14px");
    await expect(button).toHaveCSS("transition-property", /box-shadow/);
  }
  const email = main.getByRole("textbox", { name: "邮箱地址" });
  await main.getByRole("button", { name: "添加成员" }).click();
  await expect(email).toBeFocused();
  await send.click();
  await expect(main.getByText("请输入邮箱地址")).toBeVisible();
  await email.fill("invalid");
  await expect(main.getByText("请输入有效的邮箱地址")).toBeVisible();
  await email.fill("demo@example.com");
  const roles = main.getByRole("combobox", { name: "成员角色" });
  await roles.click();
  await page.getByText("管理员", { exact: true }).filter({ visible: true }).click();
  const selected = main
    .getByRole("form", { name: "邀请成员示例" })
    .locator('[data-antgo-part="select-content"]');
  await expect(selected).toHaveText("管理员");
  await send.click();
  await expect(page.getByText("邀请演示完成，未发送邮件")).toBeVisible();
  await expect(email).toHaveValue("");
  await expect(selected).toHaveText("成员");
  await email.fill("sample@example.com");
  await main.getByRole("button", { name: "关闭邀请示例" }).click();
  await expect(email).toBeHidden();
  await main.getByRole("button", { name: "邀请成员", exact: true }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveValue("");
  expect(posts).toEqual([]);
  await healthy();
});

test("homepage keeps the header divider clear of the theme icon and spaces preview tags", async ({
  page,
}) => {
  await page.setViewportSize({ width: 780, height: 787 });
  const healthy = await openComponent(page, "/");
  const tools = page.locator(".docs-site-header .docs-tools");
  await expect(tools).toHaveCSS("border-left-width", "0px");
  const gaps = await page.locator(".docs-studio-rating .ant-tag").evaluateAll((tags) => {
    const boxes = tags.map((tag) => tag.getBoundingClientRect());
    return boxes.slice(1).map((box, i) => box.left - boxes[i].right);
  });
  expect(gaps).toEqual([8, 8]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(tools).toHaveCSS("border-left-width", "1px");
  await expect(tools).toHaveCSS("padding-left", "24px");
  await healthy();
});

test("homepage directory filters components, searches guides and supports narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "浏览组件" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveClass("docs-dialog");
  await expect(dialog.getByRole("link", { name: "快速开始" })).toHaveCount(0);
  const input = dialog.getByRole("searchbox");
  await input.fill("sWiTcH");
  await expect(dialog.getByRole("link")).toHaveText("Switch 开关");
  await input.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page.keyboard.press("Control+k");
  await input.fill("快速");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/getting-started$/);
});

function captureClipboard() {
  Object.defineProperty(navigator, "clipboard", {
    value: {
      writeText: async (text: string) => {
        document.documentElement.dataset.copied = text;
      },
    },
  });
}

test("homepage copies the visible Go code, install command and example link", async ({ page }) => {
  await page.addInitScript(captureClipboard);
  const healthy = await openComponent(page, "/");
  const preview = page.getByRole("region", { name: "组件速览" });
  await expect(preview.getByRole("link", { name: "Button 按钮" })).toHaveAttribute(
    "href",
    "/components/button",
  );
  const snippet = (await preview.locator("code").allTextContents()).join("\n");
  expect(snippet).toBe(
    'button.New(button.Props{\n\tType:     button.Primary,\n\tHTMLType: button.Submit,\n}, antgo.Text("发送邀请"))',
  );
  await preview.getByRole("button", { name: "复制 Go 代码" }).click();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-copied", snippet);
  await page.getByRole("button", { name: "复制安装命令" }).click();
  await expect(html).toHaveAttribute("data-copied", installCommand);
  await preview.getByRole("button", { name: "复制链接" }).click();
  await expect(html).toHaveAttribute("data-copied", new URL("#invite", page.url()).href);
  await healthy();
});

test("homepage theme preview switches locally without resetting fields or the page theme", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const healthy = await openComponent(page, "/");
  const studio = page.locator(".docs-home-studio");
  const field = studio.getByRole("textbox", { name: "示例邮箱" });
  const sample = studio.getByRole("button", { name: "主要按钮" });
  const install = page.getByRole("link", { name: "快速开始", exact: true });
  const preset = (name: string) => studio.getByRole("button", { name, exact: true });
  await expect(sample).toHaveCSS("height", "32px");
  await field.fill("demo@example.com");
  const tourWrites = await watchDOMWrites(page.locator(".docs-gallery-tour"));
  await preset("暗色").click();
  await expect(preset("暗色")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".docs-studio-surface")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await expect(page.locator(".docs-home")).toHaveClass("docs-home");
  expect(await tourWrites()).toBe(0);
  await preset("紧凑").click();
  await expect(sample).toHaveCSS("height", "28px");
  await expect(install).toHaveCSS("height", "32px");
  await preset("自定义").click();
  await expect(sample).toHaveCSS("background-color", "rgb(114, 46, 209)");
  await expect(install).toHaveCSS("background-color", "rgb(22, 119, 255)");
  await preset("默认").click();
  await studio.locator("#home-color").click();
  await page.locator("#home-color-hex").fill("f06344");
  await page.locator("#home-color-hex").press("Enter");
  await page.locator("#home-theme-title").click();
  await expect(sample).toHaveCSS("background-color", "rgb(240, 99, 68)");
  await expect(preset("自定义")).toHaveAttribute("aria-pressed", "true");
  await studio.getByText("仪表盘", { exact: true }).click();
  await expect(studio.getByText("项目概览")).toBeVisible();
  await studio.getByText("近 30 天").click();
  await expect(studio.getByText("80%", { exact: true })).toBeVisible();
  await studio.getByText("组件", { exact: true }).click();
  await expect(field).toHaveValue("demo@example.com");
  await studio.getByRole("button", { name: "危险按钮" }).click();
  const dialog = page.getByRole("dialog", { name: "删除记录" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  const login = studio.getByRole("form", { name: "登录演示" });
  await login.getByRole("textbox", { name: "登录邮箱" }).fill("sample@example.com");
  await login.getByLabel("演示密码").fill("local-example");
  await login.getByRole("button", { name: /登\s*录/ }).click();
  await expect(page.getByText("登录演示完成，未提交账号信息")).toBeVisible();
  expect(posts).toEqual([]);
  await healthy();
});

test("homepage palette drag updates the live theme without repainting unrelated controls", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  await page.setViewportSize({ width: 1680, height: 1345 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const healthy = await openComponent(page, "/");
  const trigger = page.locator("#home-color");
  const sample = page.getByRole("button", { name: "主要按钮" });
  await trigger.click();
  const palette = page.locator(".ant-color-picker-palette:visible");
  await expect(palette).toBeVisible();
  const box = await palette.boundingBox();
  if (!box) throw Error("Missing picker palette");
  const calendar = page.locator(".docs-gallery-calendar");
  const readPrimary = () =>
    sample.evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--ant-color-primary").trim().toLowerCase(),
    );
  const qr = await page.locator(".docs-studio-surface canvas").evaluateHandle((node) => {
    const ctx = (node as HTMLCanvasElement).getContext("2d");
    if (!ctx) throw Error("Missing QR canvas");
    const draw = ctx.drawImage.bind(ctx);
    const clear = ctx.clearRect.bind(ctx);
    let paints = 0;
    ctx.clearRect = (...args) => {
      paints++;
      clear(...args);
    };
    ctx.drawImage = ((...args: Parameters<typeof draw>) => {
      paints++;
      draw(...args);
    }) as typeof draw;
    return () => paints;
  });
  const steps = await watchDOMWrites(page.locator(".docs-studio-surface .ant-steps").first());
  const select = await watchDOMWrites(page.locator(".docs-studio-surface .ant-select").first());
  const styles = await watchDOMWrites(page.locator("#antgo-theme-style-home-theme-preview"));
  const frames = await page.locator(".docs-home-wave").evaluateHandle((node) => {
    const ctx = (node as HTMLCanvasElement).getContext("2d");
    if (!ctx) throw Error("Missing wave canvas");
    const clear = ctx.clearRect.bind(ctx);
    let count = 0;
    ctx.clearRect = (...args) => {
      count++;
      clear(...args);
    };
    return () => count;
  });
  const frameCount = () => frames.evaluate((read) => read());
  await expect.poll(frameCount).toBeGreaterThan(0);
  await page.mouse.move(box.x + 16, box.y + 16);
  await page.mouse.down();
  const readColor = async () => {
    const text = (await trigger.textContent())?.trim();
    if (!text || !/^#[0-9A-F]{6}$/i.test(text)) throw Error(`Invalid picker color: ${text}`);
    return text;
  };
  await expect.poll(readPrimary).not.toBe("#1677ff");
  const first = await readColor();
  expect(await readPrimary()).toBe(first.toLowerCase());
  const paused = await frameCount();
  const writes = await watchDOMWrites(calendar);
  const x = Math.floor(box.x + box.width * 0.8);
  const y = Math.floor(box.y + box.height * 0.6);
  await page.mouse.move(x, y, { steps: 10 });
  await expect.poll(readPrimary).not.toBe(first.toLowerCase());
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
  const handle = await palette.locator("[data-antgo-colorpicker-transform]").boundingBox();
  if (!handle) throw Error("Missing color handle");
  expect(Math.abs(handle.x + handle.width / 2 - x)).toBeLessThan(1);
  expect(Math.abs(handle.y + handle.height / 2 - y)).toBeLessThan(1);
  expect(await frameCount()).toBe(paused);
  const last = await readColor();
  expect(last).not.toBe(first);
  const rgb = [1, 3, 5].map((i) => Number.parseInt(last.slice(i, i + 2), 16));
  expect(await readPrimary()).toBe(last.toLowerCase());
  await expect(sample).toHaveCSS("background-color", `rgb(${rgb.join(", ")})`);
  expect(await steps()).toBe(0);
  expect(await select()).toBe(0);
  expect(await styles()).toBe(0);
  expect(await qr.evaluate((read) => read())).toBe(0);
  await qr.dispose();
  await page.mouse.up();
  await expect(sample).toHaveCSS("background-color", `rgb(${rgb.join(", ")})`);
  await expect(trigger).toHaveText(last);
  expect(await writes()).toBe(0);
  await expect.poll(frameCount).toBeGreaterThan(paused);
  await frames.dispose();
  expect(posts).toEqual([]);
  await healthy();
});

test("homepage gallery confines live demos to the scroll rail", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 900 });
  const healthy = await openComponent(page, "/");
  const rail = page.getByRole("region", { name: "横向浏览组件" });
  const calendar = rail.locator(".docs-gallery-calendar");
  // Wait for the initial scale animation before targeting a specific date row.
  await expect(calendar).toBeVisible();
  await expect(calendar).not.toHaveClass(/\bant-slide-up-(?:appear|enter)\b/);
  await calendar.getByText("19", { exact: true }).click();
  await expect(rail.getByLabel("日历日期")).toHaveValue("2026-12-19");
  await expect(calendar).toBeVisible();
  const tour = rail.locator(".docs-gallery-tour");
  await tour.getByRole("button", { name: "下一步" }).click();
  await expect(tour.getByText("在日历中选择日期，试试切换月份。")).toBeVisible();
  await tour.getByRole("button", { name: "上一步" }).click();
  await expect(tour.getByText("点击标题查看组件的 Go 代码。")).toBeVisible();
  await rail.press("ArrowRight");
  await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
  const split = rail.locator("#home-splitter");
  const top = split.locator('[data-antgo-splitter-panel="0"]');
  const before = await top.evaluate((el) => el.clientHeight);
  const handle = await split.locator(".ant-splitter-bar-dragger").boundingBox();
  if (!handle) throw Error("Missing resize handle");
  const x = handle.x + handle.width / 2,
    y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 36, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => top.evaluate((el) => el.clientHeight)).toBeGreaterThan(before + 20);
  const tile = rail.locator("#home-masonry .ant-masonry-item").first();
  expect(await tile.evaluate((el) => el.clientWidth)).toBeGreaterThan(60);
  const height = await tile.evaluate((el) => el.clientHeight);
  await tile.getByRole("button").click();
  await expect.poll(() => tile.evaluate((el) => el.clientHeight)).toBeGreaterThan(height);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".docs-home-guides a")).toHaveCount(6);
  await expect(page.locator(".docs-home-guides a").nth(1)).toHaveAttribute(
    "href",
    "/getting-started#templates",
  );
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await healthy();
});

for (const [slug, demo, holder, first] of [
  ["table", "virtual-list", ".ant-table-tbody-virtual-holder", "First_0"],
  ["tree", "virtual-scroll", ".ant-tree-list-holder", "0-0"],
]) {
  test(`${slug} virtual scroll changes the visible rows without rewriting other examples`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/${slug}`);
    const viewport = page.locator(`#${slug}-demo-${demo} ${holder}`);
    await viewport.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const top = viewport.getByText(first, { exact: true });
    await expect(top).toBeVisible();
    await viewport.hover();
    const writes = await watchDOMWrites(page.locator(`#${slug}-demo-basic .demo-stage`));
    await page.mouse.wheel(0, 600);
    await expect.poll(() => viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(top).toHaveCount(0);
    await page.mouse.wheel(0, -600);
    await expect(top).toBeVisible();
    expect(await writes()).toBe(0);
    await healthy();
  });
}

test("Button examples expose their Go source and keep interactive previews working", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(captureClipboard);
  await page.goto("/components/button?csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const gallery = page.locator(".docs-button-gallery");
  await expect(gallery.locator(".demo-card")).toHaveCount(16);
  await expect(page.locator("#button-appearance")).toHaveCount(0);
  await expect(gallery.locator("#button-demo-basic .demo-stage button")).toHaveText([
    "Primary Button",
    "Default Button",
    "Dashed Button",
    "Text Button",
    "Link Button",
  ]);
  await expect(
    gallery.locator("#button-demo-color-variant .demo-stage button:visible"),
  ).toHaveCount(36);
  await expect(gallery.locator(".demo-code-toggle")).toHaveCount(16);
  await expect(gallery.locator(".demo-source:visible")).toHaveCount(0);
  const basic = gallery.locator("#button-demo-basic");
  await basic.getByRole("button", { name: "展开代码" }).click();
  const code = basic.locator("pre code");
  await expect(code).toContainText("example.com/shop/internal/antgo/components/button");
  await expect(code).toContainText('antgo.Text("Primary Button")');
  await basic.getByRole("button", { name: "复制代码 · basic.go" }).click();
  const source = await code.textContent();
  if (!source) throw Error("missing Button example");
  await expect(page.locator("html")).toHaveAttribute("data-copied", source);
  await expect(gallery.locator(".demo-source:visible")).toHaveCount(1);
  await page.getByRole("button", { name: "展开全部代码" }).click();
  await expect(gallery.locator(".demo-source:visible")).toHaveCount(16);
  await page.getByRole("button", { name: "收起全部代码" }).click();
  await expect(gallery.locator(".demo-source:visible")).toHaveCount(0);
  const sizes = gallery.locator("#button-demo-size");
  for (const [name, height] of [
    ["Large", 40],
    ["Small", 24],
    ["Medium", 32],
  ] as const) {
    await sizes.locator(".demo-stage").getByText(name, { exact: true }).click();
    await expect(sizes.locator(".demo-stage button:visible").first()).toHaveCSS(
      "height",
      `${height}px`,
    );
  }
  const position = gallery.locator("#button-demo-icon-placement");
  const search = position
    .locator(".demo-stage button:visible")
    .filter({ hasText: "Search" })
    .first();
  await expect(search).toHaveClass(/ant-btn-icon-end/);
  await position.locator(".demo-stage").getByText("start", { exact: true }).click();
  await expect(search).not.toHaveClass(/ant-btn-icon-end/);
  const loading = gallery.locator("#button-demo-loading .demo-button-loading-tasks");
  await loading.locator("button:visible").last().click();
  await expect(loading.locator('[aria-busy="true"]:visible')).toHaveCount(2);
  await expect(loading.locator('[aria-busy="true"]:visible')).toHaveCount(0);
  await gallery.getByRole("button", { name: "More actions" }).hover();
  await expect(page.getByText("1st item", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#button-provider-callback, #btn78-clear-parts")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Dropdown placement examples keep their declared limit while the menu is open", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/dropdown");
  for (const name of ["placement", "arrow", "arrow-center"]) {
    const container = page.locator(`#dropdown-demo-${name} .demo-stage > div`).first();
    await expect(container).toHaveCSS("max-width", "390px");
  }
  const stage = page.locator("#dropdown-demo-placement .demo-stage");
  const trigger = stage.getByRole("button", { name: "bottomLeft", exact: true });
  await trigger.hover();
  await expect(page.locator(".ant-dropdown:visible")).toHaveCount(1);
  await expect(stage.locator(":scope > div").first()).toHaveCSS("max-width", "390px");
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => stage.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await healthy();
});

test("Gradient Button keeps its width and neighboring button in place during the wave", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/button?example=button-demo-linear-gradient",
  );
  const stage = page.locator("#button-demo-linear-gradient .demo-stage");
  const gradient = stage.getByRole("button", { name: "Gradient Button" });
  const layout = () =>
    stage.getByRole("button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
  const before = await layout();
  expect(before).toHaveLength(2);
  await gradient.click();
  const wave = gradient.locator("[data-antgo-wave-default]");
  await expect(wave).toHaveCSS("position", "absolute");
  expect(await layout()).toEqual(before);
  await expect(wave).toHaveCount(0);
  expect(await layout()).toEqual(before);
  await healthy();
});

test("Button API filters generated fields and links to types, semantic parts and tokens", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/components/button?csp=strict#api");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const props = page.locator("#button-props-table");
  const filter = page.getByRole("searchbox", { name: "搜索参数名或说明" });
  const visible = props.locator("tbody tr:visible");
  const total = await visible.count();
  expect(total).toBeGreaterThan(20);
  await expect(page.locator("#button-props small")).toHaveText(String(total));
  await filter.fill("找不到的字段");
  await expect(visible).toHaveCount(0);
  await expect(page.locator("#button-props-table + .docs-no-results")).toBeVisible();
  await filter.fill("loadingconfig");
  await expect(visible).toHaveCount(1);
  await visible.getByRole("link", { name: "button.LoadingConfig" }).click();
  await expect(page).toHaveURL(/#button-loading-config$/);
  await expect(page.locator("#button-loading-config-Delay")).toContainText("毫秒");
  await filter.clear();
  await expect(visible).toHaveCount(total);
  await props.getByRole("link", { name: "button.Size", exact: true }).click();
  await expect(page.locator("#enum-Size")).toBeInViewport();
  await expect(page.locator("#enum-Size")).toContainText("button.Medium");
  await page.locator('[data-highlight="icon"]').click();
  await expect(page.locator('#button-semantic-preview [data-antgo-button-part="icon"]')).toHaveCSS(
    "outline-style",
    "dashed",
  );
  await page.locator("#button-tokens input").fill("iconGap");
  await expect(page.locator("#button-tokens-iconGap .docs-api-default")).toHaveText("8");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "本页", exact: true }).click();
  await page.locator('#docs-outline a[href="#button-props"]').click();
  await expect(page.locator("#button-props-Type .docs-api-default")).toBeInViewport();
  expect(await props.evaluate((table) => table.scrollWidth <= table.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("button sizes, default color, disabled links and loading prevent activation", {
  tag: "@smoke",
}, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/components/button?audit=appearance");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const sizes = page.locator("#button-sizes button");
  expect(await sizes.nth(0).evaluate((node) => node.getBoundingClientRect().height)).toBe(40);
  expect(await sizes.nth(1).evaluate((node) => node.getBoundingClientRect().height)).toBe(32);
  expect(await sizes.nth(2).evaluate((node) => node.getBoundingClientRect().height)).toBe(24);
  await expect(page.getByRole("button", { name: "Primary Button", exact: true })).toHaveCSS(
    "background-color",
    "rgb(22, 119, 255)",
  );
  await expect(page.getByRole("button", { name: "Primary disabled" })).toBeDisabled();
  const disabledLink = page.locator("#button-disabled a").filter({ hasText: "Disabled link" });
  await expect(disabledLink).toHaveAttribute("aria-disabled", "true");
  await expect(disabledLink).not.toHaveAttribute("href");
  await expect(disabledLink).toHaveAttribute("tabindex", "-1");
  // dispatchEvent deliberately exercises the library guard on an aria-disabled anchor.
  await disabledLink.dispatchEvent("click");
  await expect(page).toHaveURL(/\/components\/button\?audit=appearance$/);
  const delayed = page.locator("#delayed-button");
  await expect(delayed).toHaveAttribute("aria-busy", "true");
  await delayed.click();
  await expect(page).toHaveURL(/\/components\/button\?audit=appearance$/);
  await page.getByRole("link", { name: "Link Button", exact: true }).click();
  await expect(page).toHaveURL(/\/getting-started$/);
  expect(errors).toEqual([]);
});

test("all baseline exports are visible and responsive docs do not overflow", {
  tag: "@smoke",
}, async ({ page }) => {
  await page.goto("/conformance");
  await expect(page.locator("tbody tr")).toHaveCount(75);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/components/button");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole("link", { name: "开发文档", exact: true }).click();
  await expect(page).toHaveURL(/\/getting-started$/);
  await expect(page.getByRole("heading", { name: "从旧版迁移" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("documentation renders a live first example and copies its Go source", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(captureClipboard);
  await page.goto("/getting-started?csp=strict");
  await expect(page.getByRole("heading", { name: "安装与升级" })).toBeVisible();
  const setup = page.locator(".docs-shell").filter({ hasText: installCommand });
  const commands = `${installCommand}\ngo tool antgo generate`;
  await expect(setup.locator("code")).toBeVisible();
  await expect(setup.locator("code")).toHaveText(commands);
  await setup.getByRole("button", { name: "复制代码" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", commands);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.getByRole("button", { name: "点击体验" }).click();
  await expect(page.getByText("你好，AntGo UI！", { exact: true })).toBeVisible();
  const example = page.locator(".docs-first-button");
  await example.getByRole("button", { name: "复制代码" }).click();
  const source = await example.locator("pre code").textContent();
  if (!source) throw Error("missing first example");
  expect(source).toContain("func main()");
  expect(source).toContain("example.com/shop/internal/antgo/components/button");
  await expect(page.locator("html")).toHaveAttribute("data-copied", source);
  await page.getByRole("link", { name: "迁移到最新正式版" }).click();
  await expect(page).toHaveURL(/#migration$/);
  await expect(page.getByRole("heading", { name: "从旧版迁移" })).toBeInViewport();
  await page.locator("#docs-outline").getByRole("link", { name: "运行页面" }).click();
  await expect(page).toHaveURL(/#run$/);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog").getByRole("searchbox");
  await search.fill("局部主题");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/themes\/region$/);
  await expect(page.locator(".docs-sidebar .docs-active")).toHaveText("局部主题更新");
  expect(errors).toEqual([]);
});

test("component catalog links, local filtering and dark mode preserve the selected example", async ({
  page,
}) => {
  await page.goto("/components/overview");
  const main = page.getByRole("main");
  const query = main.getByRole("searchbox");
  await expect(main.locator(".docs-catalog-grid a")).toHaveCount(72);
  await query.fill("不存在的组件");
  await expect(main.locator(".docs-no-results")).toBeVisible();
  await query.fill("滑动输入条");
  await expect(main.locator(".docs-catalog-grid a:visible")).toHaveCount(1);
  await main.getByRole("link", { name: "Slider 滑动输入条" }).click();
  const demo = page.locator("#slider-demo-basic");
  await expect(demo.getByRole("slider").first()).toHaveAttribute("aria-valuenow", "30");
  const href = await demo.getByRole("link", { name: /单独查看/ }).getAttribute("href");
  expect(href).toBe("/components/slider?example=slider-demo-basic");
  if (!href) throw Error("missing preview URL");
  await page.goto(href);
  await page.getByRole("button", { name: "切换到深色模式" }).click();
  await expect(page).toHaveURL(href);
  await expect(page.locator(".docs-site")).toHaveClass(/docs-dark/);
  await expect(page.locator(".demo-stage")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(240, 245, 255)");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await demo.getByRole("slider").first().press("ArrowRight");
  await expect(demo.getByRole("slider").first()).toHaveAttribute("aria-valuenow", "31");
});

test("mobile navigation and conformance filters use the same coverage catalog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/components/button");
  await page.getByRole("button", { name: "目录", exact: true }).click();
  await page
    .locator(".docs-sidebar")
    .getByRole("link", { name: /组件总览/ })
    .click();
  await expect(page).toHaveURL(/\/components\/overview$/);
  await page.getByRole("button", { name: "本页", exact: true }).click();
  await page.locator("#docs-outline").getByRole("link", { name: "数据录入" }).click();
  await expect(page.locator("#docs-outline")).toBeHidden();
  await page.getByRole("button", { name: "导航菜单" }).click();
  await page.locator("#home-nav").getByRole("link", { name: "兼容性" }).click();
  const rows = page.locator(".docs-coverage-table tbody tr:visible");
  await expect(rows).toHaveCount(75);
  await page.getByRole("searchbox", { name: "筛选兼容性清单" }).fill("selectbox");
  await expect(rows).toHaveCount(1);
  await expect(rows.locator("td").first()).toHaveText("Select");
  const status = await rows.getAttribute("data-status");
  await page
    .getByRole("combobox", { name: "覆盖状态" })
    .selectOption(status === "partial" ? "verified" : "partial");
  await expect(rows).toHaveCount(0);
  await expect(page.locator(".docs-no-results")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("site theme follows the system until a manual choice, including on new pages", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?csp=strict");
  await expect(page.locator(".docs-home")).toHaveClass(/docs-dark/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("body")).toHaveCSS("--ant-color-bg-container", "#141414");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator(".docs-home")).toHaveClass("docs-home");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect((await context.cookies()).find((cookie) => cookie.name === "antgo_theme")).toBeUndefined();

  await page.getByRole("button", { name: "切换到深色模式" }).click();
  await expect(page.locator(".docs-home")).toHaveClass(/docs-dark/);
  await expect(page).toHaveURL("/?csp=strict");
  const saved = (await context.cookies()).find((cookie) => cookie.name === "antgo_theme");
  expect(saved).toMatchObject({ value: "dark", path: "/", sameSite: "Lax" });
  expect(saved?.expires).toBeGreaterThan(Date.now() / 1000);
  await expect(page.locator('a[href*="theme="]')).toHaveCount(0);

  const tab = await context.newPage();
  await tab.emulateMedia({ colorScheme: "light" });
  await tab.goto("/themes/css-vars?theme=light&csp=strict#examples");
  await expect(tab).toHaveURL("/themes/css-vars?csp=strict#examples");
  await expect(tab.locator(".docs-site")).toHaveClass(/docs-dark/);
  await expect(tab.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(tab.locator('a[href*="theme="]')).toHaveCount(0);
  await tab.getByRole("button", { name: "切换到浅色模式" }).click();
  await expect(tab.locator(".docs-site")).toHaveClass("docs-site");
  await expect(tab).toHaveURL("/themes/css-vars?csp=strict#examples");
  await tab.emulateMedia({ colorScheme: "dark" });
  await tab.reload();
  await expect(tab.locator(".docs-site")).toHaveClass("docs-site");
  await expect(tab.locator("body")).toHaveCSS("--ant-color-bg-container", "#ffffff");
  await tab.close();
});

test("Go examples and API links keep the same order on narrow screens", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(captureClipboard);
  await page.goto("/components/switch?csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const basic = page.locator("#switch-demo-basic");
  const toggle = basic.getByRole("switch");
  await expect(toggle).toHaveCSS("width", "44px");
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toHaveCSS("width", "44px");
  await basic.getByRole("button", { name: "展开代码" }).click();
  const source = await basic.locator("pre code").textContent();
  if (!source) throw Error("missing Go source");
  expect(source).toContain("switcher.New(switcher.Props");
  await basic.getByRole("button", { name: "复制代码 · basic.go" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", source);
  const filter = page.locator("#switch-props input");
  await filter.fill("OnChange");
  await expect(page.locator("#switch-props-table tbody tr:visible")).toHaveCount(1);
  await page.locator("#switch-props-OnChange a").click();
  await expect(page.locator("#switch-type-change")).toHaveAttribute("open", "");
  await expect(page.locator("#switch-type-change-Checked")).toBeVisible();
  await page.locator("#semantic-dom").scrollIntoViewIfNeeded();
  await page
    .locator(".docs-semantic-parts")
    .getByRole("button", { name: /indicator/ })
    .click();
  await expect(page.locator(".docs-part-preview .ant-switch-handle")).toHaveClass(/part-highlight/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".docs-example-gallery > .demo-card")).toHaveCount(6);
  expect(
    await page
      .locator(".docs-example-gallery > .demo-card")
      .evaluateAll((cards) => cards.map((card) => card.id)),
  ).toEqual(
    ["basic", "disabled", "text", "size", "loading", "style-class"].map(
      (key) => `switch-demo-${key}`,
    ),
  );
  await expect(basic.getByRole("switch")).not.toBeChecked();
  await expect(basic.locator("pre code")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the upload gallery sends files locally only after manual start or crop confirmation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const submitted: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") submitted.push(new URL(request.url()).pathname);
  });
  await page.goto("/components/upload?csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const file = {
    name: "sample.png",
    mimeType: "image/png",
    buffer: await page.locator("#examples").screenshot(),
  };
  await expect(
    page.locator(
      '#showcase-upload-actions-root [data-antgo-upload-control="remove"] svg[data-icon="star"]',
    ),
  ).toHaveCount(3);
  const start = page.locator("#upload-start");
  await expect(start).toBeDisabled();
  await page.locator("#upload-demo-upload-manually input[type=file]").setInputFiles(file);
  await expect(start).toBeEnabled();
  expect(submitted).toEqual([]);
  const upload = page.waitForResponse("**/examples/upload/manual");
  await start.click();
  expect((await upload).ok()).toBe(true);
  await page.locator("#upload-demo-crop-image input[type=file]").setInputFiles(file);
  const crop = page.getByRole("dialog");
  await expect(crop.locator("canvas")).toBeVisible();
  await expect(page.locator(".demo-upload-crop > dialog")).toBeVisible();
  expect(
    await crop.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        radius: style.borderRadius === style.getPropertyValue("--ant-border-radius-lg").trim(),
        backdrop: getComputedStyle(node, "::backdrop").backgroundColor,
      };
    }),
  ).toEqual({ radius: true, backdrop: "rgba(0, 0, 0, 0.45)" });
  expect(submitted).toEqual(["/examples/upload/manual"]);
  const cropped = page.waitForResponse("**/examples/upload/crop");
  await crop.getByRole("button", { name: "OK" }).click();
  expect((await cropped).ok()).toBe(true);
  await expect(crop).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("icon gallery filters, previews and copies Go icons without server requests", async ({
  page,
}) => {
  await page.addInitScript(captureClipboard);
  const healthy = await openComponent(page, "/components/icon");
  const updates: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") updates.push(req.url());
  });
  const gallery = page.locator(".docs-icon-explorer");
  const icons = gallery.locator(".docs-icon-grid button:visible");
  await expect(icons).toHaveCount(848);
  await expect(gallery.locator(".docs-icon-grid button > [data-antgo-icon] > svg")).toHaveCount(
    848,
  );
  const search = gallery.getByRole("searchbox");
  await search.fill("客服");
  await expect(icons).toHaveCount(3);
  await icons.first().click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-copied",
    "icons.CustomerServiceOutlined()",
  );
  await gallery.getByRole("button", { name: "双色风格" }).click();
  await expect(icons).toHaveCount(1);
  await search.fill("heart-two-tone");
  await gallery.getByRole("button", { name: "预览", exact: true }).click();
  await gallery.getByRole("button", { name: "HeartTwoTone", exact: true }).click();
  const dialog = gallery.getByRole("dialog");
  await expect(dialog).toHaveClass(/\bdocs-dialog\b/);
  await dialog.locator("[name=rotate]").press("ArrowRight");
  await dialog.getByRole("checkbox").check();
  await expect(dialog.locator(".docs-icon-sample [data-antgo-icon-spin]")).toBeVisible();
  await dialog.getByRole("button", { name: "复制 Go 代码" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-copied",
    /icons\.HeartTwoTone\(icons\.Props\{.*Rotate: 15, Spin: true/,
  );
  await page.keyboard.press("Escape");
  await search.fill("no-such-icon");
  await gallery.getByRole("button", { name: "清空筛选" }).click();
  await expect(icons).toHaveCount(848);
  expect(updates).toEqual([]);
  await healthy();
});

test("FloatButton uses the same customer service SVG as the icon gallery", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/float-button?example=float-button-demo-shape",
  );
  const stage = page.locator("#float-button-demo-shape .demo-stage");
  await expect(stage.locator('svg[data-icon="customer-service"]')).toHaveCount(2);
  await expect(stage).not.toContainText("☏");
  await page.locator("#float-button-demo-shape .demo-code-toggle").click();
  await expect(page.locator("#float-button-demo-shape .demo-source")).toContainText(
    "icons.CustomerServiceOutlined()",
  );
  await healthy();
});

test("rendering guide distinguishes the initial HTML from local Table pagination", async ({
  page,
}) => {
  const guide = "/rendering?csp=strict";
  const server = await page.context().browser()?.newContext({ javaScriptEnabled: false });
  if (!server) throw Error("browser required");
  try {
    const initial = await server.newPage();
    await page.goto(guide);
    await initial.goto(page.url());
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const requests: string[] = [];
    page.on("request", (request) => {
      if (["fetch", "xhr", "document"].includes(request.resourceType()))
        requests.push(request.url());
    });
    for (const mode of ["auto", "browser", "server"]) {
      const id = `#render-${mode}`;
      const before = initial.locator(id);
      await expect(before).toHaveAttribute(
        "data-antgo-render-mode",
        mode === "browser" ? "browser" : "server",
      );
      await expect(before.locator("[data-antgo-table-row]")).toHaveCount(
        mode === "browser" ? 0 : 2,
      );
      const table = page.locator(id);
      await expect(table.locator("[data-antgo-table-row]")).toHaveCount(2);
      await table.locator(".ant-pagination-next").click();
      await expect(table.locator("[data-antgo-table-row]")).toHaveCount(1);
      await expect(table.getByText("广州", { exact: true })).toBeVisible();
    }
    expect(requests).toEqual([]);
  } finally {
    await server.close();
  }
});

for (const [slug, examples] of Object.entries({
  list: ["drag-sorting", "drag-sorting-handler", "grid-drag-sorting", "grid-drag-sorting-handler"],
  listy: ["drag-sorting"],
  table: ["drag-sorting", "drag-sorting-handler", "drag-column-sorting"],
  tag: ["draggable"],
  upload: ["drag-sorting"],
  form: ["dynamic-form-items-drag-sorting"],
})) {
  test(`Showcase ${slug} sorts with moving rows and preserves the dropped item`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/${slug}`);
    for (const example of examples) {
      const stage = page.locator(`#${slug}-demo-${example} .demo-stage`);
      await stage.scrollIntoViewIfNeeded();
      const handles = stage.locator('[draggable="true"]');
      const target = slug === "form" ? 1 : 2;
      const original = await handles.first().elementHandle();
      const motion = await stage.evaluateHandle((root) => {
        const moving = new Set<Element>();
        const watch = () => {
          for (const animation of root.getAnimations({ subtree: true })) {
            const effect = animation.effect;
            if (
              effect instanceof KeyframeEffect &&
              effect.target &&
              effect.getKeyframes().some((frame) => frame.translate)
            ) {
              moving.add(effect.target);
            }
          }
          frame = requestAnimationFrame(watch);
        };
        let frame = requestAnimationFrame(watch);
        return { moving, stop: () => cancelAnimationFrame(frame) };
      });
      await handles.first().dragTo(handles.nth(target), {
        sourcePosition: { x: 6, y: 9 },
        targetPosition: { x: 6, y: 9 },
      });
      await expect
        .poll(() => motion.evaluate(({ moving }) => moving.size))
        .toBeGreaterThanOrEqual(2);
      await motion.evaluate(({ stop }) => stop());
      await motion.dispose();
      if (slug === "form") {
        await expect(
          stage.locator(".demo-form-member").last().getByRole("textbox").first(),
        ).toHaveValue("John");
      } else {
        expect(await handles.nth(target).evaluate((item, old) => item === old, original)).toBe(
          true,
        );
      }
      await original.dispose();
      if (slug === "upload") {
        await stage.locator("[data-antgo-upload-input]").setInputFiles({
          name: "test.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("test"),
        });
        await expect(stage.locator("[data-antgo-upload-uid]")).toHaveCount(6);
        await expect(stage.locator("[data-antgo-upload-uid]").nth(target)).toContainText(
          "image1.png",
        );
      }
    }
    await healthy();
  });
}

test("Showcase sorting respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const healthy = await openComponent(page, "/components/tag?example=tag-demo-draggable");
  const tags = page.locator(".demo-tag-sortable");
  const first = await tags.first().textContent();
  await tags.first().dragTo(tags.last());
  await expect(tags.last()).toHaveText(first ?? "");
  expect(
    await tags
      .last()
      .evaluate((el) =>
        el
          .getAnimations()
          .some(
            (a) =>
              a.effect instanceof KeyframeEffect &&
              a.effect.getKeyframes().some((k) => k.translate),
          ),
      ),
  ).toBe(false);
  await healthy();
});

for (const [slug, examples] of Object.entries({
  "border-beam": ["customized-color"],
  drawer: ["placement", "extra", "resizable", "size"],
  menu: ["theme", "submenu-theme"],
  "qr-code": ["download"],
  splitter: ["collapsibleIcon"],
  tabs: ["custom-indicator", "placement", "slide"],
})) {
  test(`Showcase ${slug} keeps Segmented controls sized to their options`, async ({ page }) => {
    await page.setViewportSize({ width: 1591, height: 1000 });
    const healthy = await openComponent(page, `/components/${slug}`);
    for (const example of examples) {
      const control = page.locator(`#${slug}-demo-${example} .demo-stage .ant-segmented`);
      await expect(control).toBeVisible();
      const gap = await control.evaluate((root) => {
        const last = root.querySelector(".ant-segmented-item:last-child");
        if (!last) throw Error("missing Segmented option");
        const end =
          root.getBoundingClientRect().right - parseFloat(getComputedStyle(root).paddingRight);
        return end - last.getBoundingClientRect().right;
      });
      expect(Math.abs(gap), example).toBeLessThan(1);
    }
    await healthy();
  });
}

test("Showcase initial layout reserves space for browser controls on narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 854 });
  for (const [slug, example] of [
    ["calendar", "basic"],
    ["list", "responsive"],
    ["steps", "simple"],
    ["slider", "vertical"],
    ["table", "fixed-header"],
  ]) {
    const runtime = /\/runtime-[^/]+\.js$/;
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await page.route(runtime, async (route) => {
      await gate;
      await route.continue();
    });
    const ready = page.goto(`/components/${slug}?csp=strict`, { waitUntil: "commit" });
    const stage = page.locator(`#${slug}-demo-${example} .demo-stage`);
    let before: number;
    try {
      expect((await ready)?.status()).toBe(200);
      await page.locator("footer").last().waitFor({ state: "attached" });
      await expect(stage).toBeVisible();
      await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
      before = await stage.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    } finally {
      resume();
    }
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await page.unroute(runtime);
    expect(await stage.evaluate((el) => Math.round(el.getBoundingClientRect().height)), slug).toBe(
      before,
    );
  }
});

for (const [slug, example, trigger, control] of [
  ["cascader", "multiple", ".ant-select", ".ant-cascader-dropdown .ant-cascader-checkbox"],
  ["tree-select", "checkable", ".ant-select", ".ant-select-dropdown .ant-select-tree-checkbox"],
  ["table", "filter-in-tree", ".ant-table-filter-trigger", ".ant-dropdown .ant-tree-checkbox"],
  ["drawer", "form-in-drawer", "button", ".ant-drawer .ant-select, .ant-drawer .ant-picker"],
]) {
  test(`Showcase ${slug} opens with styled controls on the first frame`, async ({ page }) => {
    const healthy = await openComponent(
      page,
      `/components/${slug}?example=${slug}-demo-${example}`,
    );
    const finish = await watchControlStyles(page, control);
    await page.locator(".demo-stage").locator(trigger).first().click();
    const first = page.locator(control).first();
    await expect(first).toBeVisible();
    await expect(first).toHaveCSS("border-top-width", "1px");
    await first.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(await finish()).toEqual({ widths: ["1px"], properties: [] });
    await healthy();
  });
}

test("Showcase Listy keeps the shared button stylesheet through a Region replacement", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/listy?example=listy-demo-infinite");
  const button = page.locator(".demo-stage .demo-listy-load-next");
  const sheet = await page
    .locator('style[data-antgo-shared-style^="antgo-button-style-"]')
    .first()
    .elementHandle();
  await expect(button).toContainText("50 items loaded");
  await button.click();
  await expect(button).toContainText("100 items loaded");
  expect(
    await sheet.evaluate((node) => node.isConnected && document.getElementById(node.id) === node),
  ).toBe(true);
  await sheet.dispose();
  await healthy();
});

test("site search and icon preview share the dialog surface and backdrop", async ({ page }) => {
  const healthy = await openComponent(page, "/components/icon");
  const surface = () =>
    page.getByRole("dialog").evaluate((node) => {
      const css = getComputedStyle(node);
      return {
        background: css.backgroundColor,
        border: css.border,
        radius: css.borderRadius,
        shadow: css.boxShadow,
        mask: getComputedStyle(node, "::backdrop").backgroundColor,
      };
    });
  await page.getByRole("button", { name: "搜索文档和组件" }).click();
  const search = await surface();
  expect(search.mask).not.toBe("rgba(0, 0, 0, 0)");
  expect(search.shadow).not.toBe("none");
  await page.keyboard.press("Escape");
  const icons = page.locator(".docs-icon-explorer");
  await icons.getByRole("button", { name: "预览", exact: true }).click();
  await icons.locator(".docs-icon-grid button:visible").first().click();
  expect(await surface()).toEqual(search);
  await page.keyboard.press("Escape");
  await healthy();
});

test("floating measurement resets only the intended family on a mixed page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const result = await page.evaluate(() => {
    function measure(role: string) {
      const popup = document.createElement("div");
      popup.setAttribute(`data-antgo-${role}`, "test");
      document.body.append(popup);
      try {
        popup.dataset.antgoFloatingMeasure = "start";
        const { left, overflow } = getComputedStyle(popup);
        popup.dataset.antgoFloatingMeasure = "mirror";
        const { right } = getComputedStyle(popup);
        return { left, right, overflow };
      } finally {
        popup.remove();
      }
    }
    return {
      tooltip: measure("tooltip-popup"),
      menu: measure("menu-popup"),
      dropdown: measure("dropdown-popup"),
      unrelated: measure("unrelated"),
    };
  });
  const reset = { left: "0px", right: "0px", overflow: "visible" };
  expect(result.menu).toEqual(reset);
  expect(result.dropdown).toEqual(reset);
  expect(result.tooltip).toEqual({ ...reset, overflow: "hidden" });
  expect(result.unrelated).toEqual({ left: "auto", right: "auto", overflow: "visible" });
});

for (const [slug, query, holder, row, trigger] of [
  [
    "select",
    "example=select-demo-big-data",
    "[data-antgo-select-window]",
    ".ant-select-item",
    ".demo-stage .ant-select",
  ],
  [
    "tree-select",
    "audit=treeselect&profile=virtual-load",
    ".ant-select-tree-list-holder",
    "[data-antgo-tree-node]",
    "#ts-virtual",
  ],
  [
    "tree",
    "example=tree-demo-virtual-scroll",
    "[data-antgo-tree-holder]",
    "[data-antgo-tree-node]",
    "",
  ],
  ["listy", "example=listy-demo-virtual", ".ant-listy-holder", "[data-antgo-listy-row]", ""],
] as const) {
  test(`Virtual scroll in ${slug} fills each frame without rewriting retained content`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/${slug}?${query}`);
    if (trigger) await page.locator(trigger).first().click();
    const view = page.locator(`${holder}:visible`).first();
    await expect(view).toBeVisible();
    await view.scrollIntoViewIfNeeded();
    if (trigger)
      await expect(page.locator(".ant-select-dropdown:visible")).not.toHaveClass(
        /-(appear|enter)-active/,
      );
    if (slug === "select") {
      await view.locator(row).first().click();
      await expect(view.locator(".ant-select-item-option-selected")).toHaveCount(1);
    }
    const report = await view.evaluate(async (node, row) => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await frame();
      await frame();
      const items = () => [...node.querySelectorAll<HTMLElement>(row)];
      const retained = items()[4];
      if (!retained) throw Error("missing virtual rows");
      let writes = 0,
        gaps = 0;
      const observer = new MutationObserver((ms) => {
        writes += ms.length;
      });
      observer.observe(retained, { attributes: true, childList: true, subtree: true });
      let overlap = false;
      for (const deltaY of [64, 330, 170, -90, -220, 210]) {
        node.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY }));
        await frame();
        const visible = items();
        if (deltaY === 64) overlap = visible.includes(retained);
        const box = node.getBoundingClientRect(),
          first = visible[0],
          last = visible.at(-1);
        if (
          !first ||
          !last ||
          first.getBoundingClientRect().top > box.top + 1 ||
          last.getBoundingClientRect().bottom < box.bottom - 1
        )
          gaps++;
      }
      await frame();
      observer.disconnect();
      return { gaps, overlap, writes, top: node.scrollTop, count: items().length };
    }, row);
    expect(report).toMatchObject({ gaps: 0, overlap: true, writes: 0, top: 464 });
    expect(report.count).toBeLessThan(20);
    if (slug === "select") {
      await view.evaluate((node) => {
        node.scrollTop = 0;
      });
      await expect(view.locator(row).first()).toHaveClass(/ant-select-item-option-selected/);
      await expect(view.locator(".ant-select-item-option-selected svg")).toHaveCount(1);
    }
    if (slug === "tree-select") {
      const entry = view.locator(".ant-select-tree-title").nth(2);
      const title = await entry.textContent();
      if (!title) throw Error("missing scrolled tree label");
      await entry.click();
      await expect(page.locator(".ant-select-dropdown:visible")).toHaveCount(0);
      await expect(page.locator("#ts-virtual-root")).toContainText(title);
    }
    await healthy();
  });
}

test("DatePicker gallery includes offscreen controls before scrolling", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const healthy = await openComponent(page, "/components/date-picker");
  const input = page.locator("#date-picker-demo-suffix input").first();
  await expect(input).toBeAttached();
  const first = page.locator("#date-picker-demo-basic input").first();
  await first.fill("2025-12-30");
  await first.press("Enter");
  await expect(first).toHaveValue("2025-12-30");
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await expect(page.locator("[data-antgo-datepicker-popup]:visible")).toHaveCount(1);
  await input.press("Escape");
  await first.scrollIntoViewIfNeeded();
  await expect(first).toHaveValue("2025-12-30");
  expect(posts).toEqual([]);
  await healthy();
});
