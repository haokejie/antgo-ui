import type { ConfigSpec, PageConfig } from "../../internal/browser/generated/protocol";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; pageErrors: string[] };
const url = "/configuration/components?csp=strict";
const root = (page: Page, id: string) => page.locator(`#${id}`);
const part = (page: Page, id: string, name: string) =>
  page.locator(
    `#${id} [data-antgo-semantic-part="${name}"][data-antgo-semantic-part-owner="${id}"]`,
  );
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, log.errors);
  });
  return log;
}
function healthy(log: Health) {
  expect(log.errors).toEqual([]);
  expect(log.pageErrors).toEqual([]);
}
async function open(page: Page) {
  const log = watch(page);
  const response = await page.goto(url);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return log;
}
async function wire(page: Page) {
  const text = await page.locator("#antgo-config").textContent();
  if (!text) throw Error("missing PageConfig");
  return JSON.parse(text) as PageConfig;
}
function rootDefaults(config: PageConfig) {
  const scope = config.themes.find((item) => item.definition.id === "antgo-theme-root");
  if (!scope) throw Error("missing root configuration scope");
  return scope.definition.config;
}
async function docsApply(page: Page) {
  const example = root(page, "root-config-example");
  await expect(example).toHaveCount(1);
  for (const fragment of [
    "defaults := config.Props{",
    "Radio:",
    "Result:",
    "Tag:",
    "Alert:",
    "app.Document(antgo.PageProps{Config: defaults}",
    "config.Provider",
    "清除关闭默认值",
  ])
    await expect(example).toContainText(fragment);
  await expect(example).not.toContainText("button.New");
  const table = page.getByRole("table", { name: "根组件配置参数", exact: true });
  await expect(table).toHaveAttribute("id", "root-config-api");
  await expect(table.locator("tbody tr td:first-child")).toHaveText([
    "Radio / Result",
    "Tag",
    "Alert",
    "局部 Provider",
  ]);
  await expect(table).toContainText("nil 继承");
  await expect(table).toContainText("非 nil 空组件对象整体清除继承");
}
async function effectiveColors(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((node) => {
      const rgba = (value: string) => {
        const channels = value.match(/[\d.]+/g)?.map(Number);
        if (!/^rgba?\(/.test(value) || !channels || channels.length < 3)
          throw Error(`unknown computed RGB ${value}`);
        return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0, channels[3] ?? 1];
      };
      const layers: number[][] = [];
      let element: Element | null = node;
      while (element) {
        const css = getComputedStyle(element);
        if (css.backgroundImage !== "none")
          throw Error("contrast requires the actual solid documentation surface");
        const color = rgba(css.backgroundColor);
        layers.push(color);
        if (color[3] === 1) break;
        element = element.parentElement;
      }
      const base = layers.pop();
      if (base?.[3] !== 1) throw Error("documentation has no opaque ancestor surface");
      let background = base.slice(0, 3);
      for (const layer of layers.reverse()) {
        const alpha = layer[3] ?? 1;
        background = layer
          .slice(0, 3)
          .map((channel, index) => channel * alpha + (background[index] ?? 0) * (1 - alpha));
      }
      return {
        foreground: getComputedStyle(node).color,
        background: `rgb(${background.join(", ")})`,
      };
    });
}

async function defaultsApply(page: Page, prefix: string) {
  for (const component of ["radio", "tag", "alert", "result"] as const) {
    let id = `${prefix}-${component}`;
    if (component === "radio") id += "-root";
    await expect(root(page, id)).toHaveClass(
      new RegExp(`(?:^|\\s)root-${component}-default(?:\\s|$)`),
    );
  }
  await expect(part(page, `${prefix}-radio-root`, "label")).toHaveCSS("font-weight", "600");
  await expect(root(page, `${prefix}-result`)).toHaveCSS("padding", "20px");
  await expect(part(page, `${prefix}-result`, "title")).toHaveCSS("color", "rgb(9, 88, 217)");
  await expect(part(page, `${prefix}-alert`, "title")).toHaveCSS("font-weight", "600");
  await expect(
    part(page, `${prefix}-alert`, "icon").locator('svg[data-icon="info-circle"]'),
  ).toHaveCount(1);
  await expect(part(page, `${prefix}-tag`, "close")).toHaveAttribute("aria-label", "关闭根标签");
  await expect(part(page, `${prefix}-tag`, "close").locator('svg[data-icon="close"]')).toHaveCount(
    1,
  );
  await expect(part(page, `${prefix}-alert`, "close")).toHaveAttribute("aria-label", "关闭根提示");
  await expect(
    part(page, `${prefix}-alert`, "close").locator('svg[data-icon="close"]'),
  ).toHaveCount(1);
  await expect(root(page, `${prefix}-alert`)).toHaveAttribute(
    "data-antgo-alert-variant",
    "outlined",
  );
}
async function noRootDefaults(page: Page, prefix: string, local: boolean) {
  for (const component of ["radio", "tag", "alert", "result"] as const) {
    let id = `${prefix}-${component}`;
    if (component === "radio") id += "-root";
    await expect(root(page, id)).not.toHaveClass(
      new RegExp(`(?:^|\\s)root-${component}-default(?:\\s|$)`),
    );
    if (local)
      await expect(root(page, id)).toHaveClass(new RegExp(`(?:^|\\s)local-${component}(?:\\s|$)`));
  }
  await expect(root(page, `${prefix}-result`)).not.toHaveCSS("padding", "20px");
  await expect(part(page, `${prefix}-tag`, "close")).toHaveCount(0);
  await expect(part(page, `${prefix}-alert`, "close")).toHaveCount(0);
  await expect(part(page, `${prefix}-alert`, "icon").locator("svg")).toHaveCount(1);
}
async function replace(page: Page, mode: string) {
  const revision = Number(
    await root(page, "root-config-editor").getAttribute("data-antgo-revision"),
  );
  const response = page.waitForResponse("**/actions/root-config-region");
  await root(page, "root-config-request").fill(mode);
  const result = await response;
  expect(result.status()).toBe(200);
  await expect(root(page, "root-config-editor")).toHaveAttribute(
    "data-antgo-revision",
    String(revision + 1),
  );
  await expect(root(page, "root-config-version")).toHaveText(mode);
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent })));
}
async function wavesDone(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
}
async function runtime(page: Page, id: string, method: "mount" | "destroy") {
  await page.evaluate(
    async ({ id, method }) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const node = document.getElementById(id);
      if (!script || !node) throw Error("missing public runtime or target");
      const api = await import(script.src);
      await api[method](node);
    },
    { id, method },
  );
}

test("SSR PageProps.Config includes all four component defaults and renders them without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const response = await page.goto(url);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "根组件配置", exact: true })).toBeVisible();
  await docsApply(page);
  const config = rootDefaults(await wire(page));
  expect(config.radio?.class).toBe("root-radio-default");
  expect(config.result?.class).toBe("root-result-default");
  expect(config.tag?.semantic.class).toBe("root-tag-default");
  expect(config.alert?.semantic.class).toBe("root-alert-default");
  expect(config.tag?.closable).toBe(true);
  expect(config.alert?.close?.attrs["aria-label"]).toBe("关闭根提示");
  await defaultsApply(page, "root-inherited");
  expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
  await context.close();
});

test("root defaults survive boot with ordinary styles, semantic parts and typed close content @smoke", async ({
  page,
}) => {
  const log = await open(page);
  await defaultsApply(page, "root-inherited");
  await defaultsApply(page, "root-region");
  const settings = rootDefaults(await wire(page));
  expect(settings.result?.style).toEqual({ padding: "20px" });
  expect(settings.tag?.closeAttrs).toEqual({ "aria-label": "关闭根标签" });
  expect(settings.alert?.variant).toBe("outlined");
  healthy(log);
});

for (const scope of ["empty", "local"] as const) {
  test(`a ${scope} Provider replaces the complete root component objects`, async ({ page }) => {
    const log = await open(page);
    await noRootDefaults(page, `root-${scope}`, scope === "local");
    await defaultsApply(page, "root-inherited");
    healthy(log);
  });
}

test("root close defaults operate independently on Tag and Alert while empty overrides remain open", async ({
  page,
}) => {
  const log = await open(page);
  await part(page, "root-inherited-tag", "close").click();
  await expect(root(page, "root-inherited-tag")).toHaveAttribute("data-antgo-tag-hidden", "true");
  await part(page, "root-inherited-alert", "close").click();
  await expect(root(page, "root-inherited-alert")).toHaveCount(0);
  await expect(root(page, "root-inherited-alert-controller")).toHaveAttribute(
    "data-antgo-alert-closed",
    "true",
  );
  await expect(root(page, "root-empty-tag")).toBeVisible();
  await expect(root(page, "root-empty-alert")).toBeVisible();
  await expect(root(page, "root-region-tag")).toBeVisible();
  await expect(root(page, "root-region-alert")).toBeVisible();
  healthy(log);
});

test("a real Region request restores root defaults together with checked state and draft", async ({
  page,
}) => {
  const log = await open(page);
  await root(page, "root-config-draft").fill("跨请求保存的草稿");
  await root(page, "root-region-radio-root").click();
  await expect(root(page, "root-region-radio")).toBeChecked();
  await replace(page, "next-version");
  await expect(root(page, "root-region-radio")).toBeChecked();
  await expect(root(page, "root-config-draft")).toHaveValue("跨请求保存的草稿");
  await defaultsApply(page, "root-region");
  healthy(log);
});

test("Region empty object overrides clear defaults and returning to root restores them without resetting local state", async ({
  page,
}) => {
  const log = await open(page);
  await root(page, "root-config-draft").fill("对象替换不重置草稿");
  await root(page, "root-region-radio-root").click();
  await replace(page, "reset");
  await noRootDefaults(page, "root-region", false);
  await expect(root(page, "root-region-radio")).toBeChecked();
  await expect(root(page, "root-config-draft")).toHaveValue("对象替换不重置草稿");
  await replace(page, "inherited-again");
  await defaultsApply(page, "root-region");
  await expect(root(page, "root-region-radio")).toBeChecked();
  await expect(root(page, "root-config-draft")).toHaveValue("对象替换不重置草稿");
  healthy(log);
});

test("invalid server configuration fails before the old Region, styles or input state change", async ({
  page,
}) => {
  const log = await open(page);
  await root(page, "root-config-draft").fill("失败仍保留");
  await root(page, "root-region-radio-root").click();
  await wavesDone(page);
  const oldRegion = await root(page, "root-config-editor").elementHandle();
  const oldInput = await root(page, "root-config-draft").elementHandle();
  const css = await styles(page);
  const revision = await root(page, "root-config-editor").getAttribute("data-antgo-revision");
  const response = page.waitForResponse("**/actions/root-config-region");
  await root(page, "root-config-request").fill("bad");
  const result = await response;
  expect(result.status()).toBe(500);
  expect(await result.text()).toBe("config: invalid Alert variant\n");
  await expect.poll(() => log.errors.join("\n")).toContain("invalid Alert variant");
  expect(
    await oldRegion?.evaluate((node) => node === document.getElementById("root-config-editor")),
  ).toBe(true);
  expect(
    await oldInput?.evaluate((node) => node === document.getElementById("root-config-draft")),
  ).toBe(true);
  await expect(root(page, "root-config-editor")).toHaveAttribute(
    "data-antgo-revision",
    revision || "",
  );
  await expect(root(page, "root-config-version")).toHaveText("initial");
  await expect(root(page, "root-config-draft")).toHaveValue("失败仍保留");
  await expect(root(page, "root-region-radio")).toBeChecked();
  expect(await styles(page)).toEqual(css);
  expect(log.pageErrors).toEqual([]);
  expect(log.errors.every((message) => /invalid Alert variant|500/.test(message))).toBe(true);
  await replace(page, "valid-after-failure");
  await defaultsApply(page, "root-region");
});

test("public destroy and mount reuse page-level configuration without a hidden Provider fallback", async ({
  page,
}) => {
  const log = await open(page);
  await root(page, "root-inherited-radio-root").click();
  await expect(root(page, "root-inherited-radio")).toBeChecked();
  await wavesDone(page);
  await runtime(page, "root-config-inherited", "destroy");
  await runtime(page, "root-config-inherited", "mount");
  await defaultsApply(page, "root-inherited");
  await expect(root(page, "root-inherited-radio")).not.toBeChecked();
  await root(page, "root-inherited-radio-root").click();
  await expect(root(page, "root-inherited-radio")).toBeChecked();
  healthy(log);
});

function contrastOnOpaqueSurface(foreground: string, background: string) {
  const rgba = (value: string) => {
    const channels = value.match(/[\d.]+/g)?.map(Number);
    if (!/^rgba?\(/.test(value) || !channels || channels.length < 3)
      throw Error(`expected computed RGB color: ${value}`);
    return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0, channels[3] ?? 1];
  };
  const fg = rgba(foreground),
    bg = rgba(background);
  expect(bg[3]).toBe(1);
  const luminance = (rgb: number[]) =>
    rgb.reduce((sum, value, index) => {
      const channel = value / 255;
      const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return sum + linear * ([0.2126, 0.7152, 0.0722][index] ?? 0);
    }, 0);
  const alpha = fg[3] ?? 1;
  const composite = fg
    .slice(0, 3)
    .map((value, index) => value * alpha + (bg[index] ?? 0) * (1 - alpha));
  const a = luminance(composite),
    b = luminance(bg.slice(0, 3));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

for (const theme of ["dark", "compact"] as const) {
  test(`page-local ${theme} preview preserves root and local replacement contracts`, async ({
    page,
  }) => {
    const log = await open(page);
    const choice = theme === "dark" ? "暗色" : "紧凑";
    await page
      .getByRole("group", { name: "预览示例主题" })
      .getByRole("button", { name: choice })
      .click();
    await expect(page).toHaveURL(url);
    expect(
      (await page.context().cookies()).find((cookie) => cookie.name === "antgo_theme"),
    ).toBeUndefined();
    const background = theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)";
    const foreground = theme === "dark" ? "rgba(255, 255, 255, 0.85)" : "rgba(0, 0, 0, 0.88)";
    await expect(page.locator(".root-config-docs")).toHaveCount(1);
    await expect(page.locator(".root-config-docs")).toHaveCSS("background-color", background);
    const heading = page.getByRole("heading", { name: "根组件配置", exact: true });
    await expect(heading).toHaveCSS("color", foreground);
    await expect(part(page, "root-inherited-radio-root", "label")).toHaveCSS("color", foreground);
    await expect(root(page, "root-config-inherited")).toHaveCSS("background-color", background);
    expect(
      contrastOnOpaqueSurface(
        await heading.evaluate((node) => getComputedStyle(node).color),
        background,
      ),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastOnOpaqueSurface(
        await part(page, "root-inherited-radio-root", "label").evaluate(
          (node) => getComputedStyle(node).color,
        ),
        background,
      ),
    ).toBeGreaterThanOrEqual(4.5);
    await docsApply(page);
    await expect(root(page, "root-config-example")).toHaveCSS("color", foreground);
    await expect(root(page, "root-config-api").locator("th").first()).toHaveCSS(
      "color",
      foreground,
    );
    for (const selector of ["#root-config-example code", "#root-config-api th"]) {
      const colors = await effectiveColors(page, selector);
      expect(contrastOnOpaqueSurface(colors.foreground, colors.background)).toBeGreaterThanOrEqual(
        4.5,
      );
    }
    await defaultsApply(page, "root-inherited");
    await noRootDefaults(page, "root-empty", false);
    await noRootDefaults(page, "root-local", true);
    await expect(root(page, "root-inherited-radio-root")).toHaveCSS(
      "font-size",
      theme === "compact" ? "12px" : "14px",
    );
    await replace(page, `${theme}-response`);
    await defaultsApply(page, "root-region");
    healthy(log);
  });
}

test("390px real taps and Region responses preserve root defaults, strict nonce styles and page width", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage(),
    log = await open(page);
  await root(page, "root-region-radio-root").tap();
  await expect(root(page, "root-region-radio")).toBeChecked();
  await root(page, "root-config-draft").fill("触摸草稿");
  await replace(page, "touch-version");
  await defaultsApply(page, "root-region");
  await expect(root(page, "root-config-draft")).toHaveValue("触摸草稿");
  await expect(root(page, "root-region-radio")).toBeChecked();
  await part(page, "root-region-tag", "close").tap();
  await expect(root(page, "root-region-tag")).toHaveAttribute("data-antgo-tag-hidden", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(
    await page.locator("head style").evaluateAll((nodes) => {
      const nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce;
      return (
        Boolean(nonce) &&
        nodes.every(
          (node) => node instanceof HTMLStyleElement && node.nonce === nonce && Boolean(node.sheet),
        )
      );
    }),
  ).toBe(true);
  healthy(log);
  await context.close();
});

function corrupt(config: ConfigSpec, component: "radio" | "result" | "tag" | "alert") {
  if (component === "radio") {
    if (!config.radio) throw Error("root radio defaults absent");
    config.radio.styles.push({ part: "unknown-root-part", properties: { color: "red" } });
  } else if (component === "result") {
    if (!config.result) throw Error("root result defaults absent");
    config.result.style.padding = "1px;display:none";
  } else if (component === "tag") {
    if (!config.tag) throw Error("root tag defaults absent");
    config.tag.closeAttrs.onclick = "forbidden";
  } else {
    if (!config.alert?.close) throw Error("root alert close defaults absent");
    config.alert.close.attrs.onclick = "forbidden";
  }
}
for (const component of ["radio", "result", "tag", "alert"] as const) {
  test(`invalid initial root ${component} configuration is rejected before boot`, async ({
    page,
  }) => {
    const log = watch(page);
    await page.route("**/configuration/components?csp=strict", async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace(
        /(<script[^>]*id="antgo-config"[^>]*>)([\s\S]*?)(<\/script>)/,
        (_all, start, json, end) => {
          const config = JSON.parse(json) as PageConfig;
          corrupt(rootDefaults(config), component);
          return start + JSON.stringify(config) + end;
        },
      );
      await route.fulfill({ response, body: html });
    });
    await page.goto(url);
    const expected = {
      radio: "semantic: invalid style part",
      result: "CSS declaration separator",
      tag: "config: invalid Tag close attribute",
      alert: "config: invalid Alert close attribute",
    }[component];
    await expect.poll(() => [...log.errors, ...log.pageErrors].join("\n")).toContain(expected);
    expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
    await expect(root(page, "root-config-version")).toHaveText("initial");
  });
}
