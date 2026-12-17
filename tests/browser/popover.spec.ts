import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

const node = (page: Page, id: string) => page.locator(`#${id}`);
const trigger = (page: Page, id: string) => node(page, `${id}-trigger`);
const body = (page: Page, id: string) => node(page, `${id}-content`);
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const response = await page.goto("/components/popover?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function show(page: Page, id: string, action: "click" | "hover" | "focus" = "click") {
  await trigger(page, id)[action]();
  await expect(body(page, id)).toBeVisible();
  await expect(trigger(page, id)).toHaveAttribute("aria-describedby", `${id}-content`);
}
async function replace(page: Page, mode: string) {
  const region = node(page, "popover-region-target"),
    rev = Number(await region.getAttribute("data-antgo-revision"));
  const response = page.waitForResponse("**/actions/popover-region");
  await node(page, "popover-region-editor").fill(mode);
  expect((await response).status()).toBe(200);
  await expect(region).toHaveAttribute("data-antgo-revision", String(rev + 1));
}

test("Popover dual slots and all trigger modes share strict CSP lifecycle @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  await show(page, "popover-basic", "hover");
  await expect(body(page, "popover-basic")).toHaveText("项目进度当前任务已进入验证阶段。");
  await expect(body(page, "popover-basic")).toHaveAttribute("role", "tooltip");
  await page.mouse.move(0, 0);
  await expect(body(page, "popover-basic")).toBeHidden();
  await show(page, "popover-focus", "focus");
  await trigger(page, "popover-click").focus();
  await expect(body(page, "popover-focus")).toBeHidden();
  await show(page, "popover-click");
  await page.keyboard.press("Escape");
  await expect(body(page, "popover-click")).toBeHidden();
  await trigger(page, "popover-context").click({ button: "right" });
  await expect(body(page, "popover-context")).toBeVisible();
  await page.locator("h1").click();
  await expect(body(page, "popover-context")).toBeHidden();
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("managed Popover content retains draft, identity and caret across close and reopen", async ({
  page,
}) => {
  const errors = await open(page);
  await show(page, "popover-controlled");
  const input = node(page, "popover-managed-child");
  await input.fill("保留的新草稿");
  await input.evaluate((n) => {
    (
      globalThis as typeof globalThis & {
        __popoverChild?: Element;
        __popoverStatic?: Element;
        __popoverRegion?: Element;
      }
    ).__popoverChild = n;
    (n as HTMLInputElement).setSelectionRange(2, 5);
  });
  await node(page, "popover-close").click();
  await expect(body(page, "popover-controlled")).toBeHidden();
  await show(page, "popover-controlled");
  await expect(input).toHaveValue("保留的新草稿");
  expect(
    await input.evaluate(
      (n) =>
        n ===
        (
          globalThis as typeof globalThis & {
            __popoverChild?: Element;
            __popoverStatic?: Element;
            __popoverRegion?: Element;
          }
        ).__popoverChild,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("independent bound slots update and leave the other managed slot intact", async ({ page }) => {
  const errors = await open(page);
  await show(page, "popover-bound-slots");
  await node(page, "popover-title-editor").fill("新标题");
  await node(page, "popover-content-editor").fill("独立正文");
  await expect(body(page, "popover-bound-slots")).toHaveText("新标题独立正文");
  await show(page, "popover-bound-static");
  const input = node(page, "popover-static-child");
  await input.fill("不能重建");
  await input.evaluate((n) => {
    (
      globalThis as typeof globalThis & {
        __popoverChild?: Element;
        __popoverStatic?: Element;
        __popoverRegion?: Element;
      }
    ).__popoverStatic = n;
  });
  await node(page, "popover-title-editor").fill("再次修改标题");
  await expect(body(page, "popover-bound-static").locator(".ant-popover-title")).toHaveText(
    "再次修改标题",
  );
  await expect(input).toHaveValue("不能重建");
  expect(
    await input.evaluate(
      (n) =>
        n ===
        (
          globalThis as typeof globalThis & {
            __popoverChild?: Element;
            __popoverStatic?: Element;
            __popoverRegion?: Element;
          }
        ).__popoverStatic,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("empty controlled overlay preserves its open bridge without accepting close proposals", async ({
  page,
}) => {
  const errors = await open(page);
  const content = body(page, "popover-empty-bridge");
  await expect(content).toBeVisible();
  await expect(content).toHaveText("");
  await trigger(page, "popover-empty-bridge").click();
  await page.keyboard.press("Escape");
  await expect(content).toBeVisible();
  await node(page, "popover-empty-editor").fill("填充后直接显示");
  await expect(content).toHaveText("填充后直接显示");
  await node(page, "popover-empty-editor").fill("");
  await page.keyboard.press("Escape");
  await node(page, "popover-empty-editor").fill("依旧打开");
  await expect(content).toBeVisible();
  await expect(content).toHaveText("依旧打开");
  expect(errors).toEqual([]);
});
test("own Provider defaults, five semantic parts and static Panel stay distinct", async ({
  page,
}) => {
  const errors = await open(page);
  await show(page, "popover-provider");
  await expect(node(page, "popover-provider-popup")).toHaveClass(/popover-provider-class/);
  await expect(node(page, "popover-provider-popup")).not.toHaveClass(/tooltip-unrelated/);
  await expect(node(page, "popover-provider-popup").locator(".ant-popover-arrow")).toHaveCount(1);
  await expect(body(page, "popover-provider").locator(".ant-popover-title")).toHaveCSS(
    "color",
    "rgb(83, 29, 171)",
  );
  await show(page, "popover-provider-clear", "hover");
  await expect(node(page, "popover-provider-clear-popup")).not.toHaveClass(
    /popover-provider-class/,
  );
  const panel = node(page, "popover-static-panel");
  await expect(panel).toHaveClass(/ant-popover-pure/);
  await expect(panel.locator(".ant-popover-arrow")).toHaveCount(1);
  await expect(panel.locator("[role=tooltip]")).toHaveText("静态面板用于主题和结构检查。");
  expect(errors).toEqual([]);
});
test("same-key Region retains the current owned card while content can be removed independently", async ({
  page,
}) => {
  const errors = await open(page);
  await show(page, "popover-region-kept");
  const input = node(page, "popover-region-child");
  await input.fill("区域新草稿");
  await replace(page, "same");
  await expect(body(page, "popover-region-kept")).toBeVisible();
  await expect(input).toHaveValue("区域新草稿");
  await replace(page, "no-title");
  await expect(body(page, "popover-region-kept").locator(".ant-popover-title")).toHaveCount(0);
  await expect(input).toHaveValue("区域新草稿");
  await replace(page, "no-content");
  await expect(body(page, "popover-region-kept").locator(".ant-popover-content")).toHaveCount(0);
  expect(errors).toEqual([]);
});
for (const mode of ["bad", "late"])
  test(`server ${mode} Popover Region failure leaves the current draft and revision intact`, async ({
    page,
  }) => {
    await open(page);
    await show(page, "popover-region-kept");
    const input = node(page, "popover-region-child");
    await input.fill("失败前草稿");
    const region = node(page, "popover-region-target"),
      rev = await region.getAttribute("data-antgo-revision");
    const response = page.waitForResponse("**/actions/popover-region");
    await node(page, "popover-region-editor").fill(mode);
    expect((await response).status()).toBe(500);
    await expect(region).toHaveAttribute("data-antgo-revision", String(rev));
    await expect(input).toHaveValue("失败前草稿");
    await expect(body(page, "popover-region-kept")).toBeVisible();
  });
test("Popover explicit Unique interoperation and ordinary independent popup keep separate owners", async ({
  page,
}) => {
  const errors = await open(page);
  await show(page, "popover-independent", "hover");
  await trigger(page, "popover-shared").hover();
  await expect(page.locator(".ant-popover-unique-container")).toHaveCount(1);
  await expect(page.getByRole("tooltip").filter({ hasText: "显式共享" })).toBeVisible();
  await trigger(page, "popover-sibling-tooltip").hover();
  await expect(page.getByRole("tooltip").filter({ hasText: "共享 Tooltip" })).toBeVisible();
  await trigger(page, "popover-shared").hover();
  await expect(page.getByRole("tooltip").filter({ hasText: "显式共享" })).toBeVisible();
  await expect(page.locator(".ant-popover-unique-container")).toHaveCount(1);
  expect(errors).toEqual([]);
});
for (const theme of ["dark", "compact", "wireframe", "token"])
  test(`Popover ${theme} theme action follows the body portal`, async ({ page }) => {
    const errors = await open(page);
    await show(page, "popover-theme-card");
    await node(page, `popover-theme-${theme}`).click();
    await expect(body(page, "popover-theme-card")).toBeVisible();
    if (theme === "dark")
      await expect(body(page, "popover-theme-card")).toHaveCSS(
        "background-color",
        "rgb(31, 31, 31)",
      );
    if (theme === "wireframe")
      await expect(body(page, "popover-theme-card")).toHaveCSS("padding-top", "0px");
    if (theme === "token")
      await expect(body(page, "popover-theme-card").locator(".ant-popover-title")).toHaveCSS(
        "min-width",
        "220px",
      );
    expect(errors).toEqual([]);
  });
test("Popover all twelve placements retain their popup profile", async ({ page }) => {
  const errors = await open(page);
  for (const p of [
    "topLeft",
    "top",
    "topRight",
    "leftTop",
    "left",
    "leftBottom",
    "rightTop",
    "right",
    "rightBottom",
    "bottomLeft",
    "bottom",
    "bottomRight",
  ]) {
    await show(page, `popover-placement-${p}`, "hover");
    await expect(node(page, `popover-placement-${p}-popup`)).toHaveAttribute(
      "data-antgo-popup-kind",
      "popover",
    );
    await page.mouse.move(0, 0);
  }
  expect(errors).toEqual([]);
});

test("public Popover ForceAlign remeasures pure target translation", async ({ page }) => {
  const errors = await open(page);
  await show(page, "popover-align-card");
  await page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some((a) => a.effect?.getTiming().iterations !== Infinity && a.playState === "running"),
  );
  const popup = node(page, "popover-align-card-popup"),
    old = await popup.boundingBox();
  if (!old) throw Error("missing open card bounds");
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = document.querySelector<HTMLStyleElement>("style[nonce]")?.nonce ?? "";
    style.textContent = "#popover-align-card-trigger{transform:translateX(40px)}";
    document.head.append(style);
  });
  await node(page, "popover-force-align").click();
  await expect
    .poll(async () => {
      const next = await popup.boundingBox();
      return next ? Math.abs(next.x - old.x - 40) : Infinity;
    })
    .toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

for (const source of ["nullable", "null", "missing", "number"] as const)
  test(`Popover slot ${source} source rejects client admission before styles publish`, async ({
    page,
  }) => {
    const rootDir = path.resolve(__dirname, "../.."),
      bundle = await build({
        stdin: {
          contents: `export {validate} from ${JSON.stringify(path.join(rootDir, "components/popover/client.ts"))};export {Models} from ${JSON.stringify(path.join(rootDir, "internal/browser/runtime/models.ts"))};`,
          resolveDir: rootDir,
          loader: "ts",
        },
        bundle: true,
        format: "esm",
        write: false,
        target: "es2022",
      }),
      code = bundle.outputFiles?.[0]?.text;
    if (!code) throw Error("missing admission probe bundle");
    await page.route("**/_popover-admission.js", (route) =>
      route.fulfill({ body: code, contentType: "text/javascript" }),
    );
    const errors = await open(page);
    const result = await page.evaluate(async (source) => {
      const url = "/_popover-admission.js";
      const { validate, Models } = (await import(url)) as {
        validate: (root: HTMLElement, context: { models: unknown }) => void;
        Models: typeof import("../../internal/browser/runtime/models").Models;
      };
      const root = document.getElementById("popover-bound-slots");
      if (!(root instanceof HTMLElement)) throw Error("missing card owner");
      const raw = root.dataset.antgoProps;
      if (!raw) throw Error("missing props");
      const config = JSON.parse(raw);
      config.overlay.titleBinding = { model: "probe", path: source === "missing" ? ["label"] : [] };
      delete config.overlay.contentBinding;
      root.dataset.antgoProps = JSON.stringify(config);
      const before = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML);
      const cases = {
        nullable: { codec: { kind: "string", nullable: true }, initial: "text" },
        null: { codec: { kind: "string", nullable: true }, initial: null },
        missing: {
          codec: { kind: "object", properties: { label: { kind: "string" } } },
          initial: {},
        },
        number: { codec: { kind: "number" }, initial: 1 },
      } as const;
      let error = "";
      try {
        const models = new Models([{ name: "probe", ...cases[source] }]);
        validate(root, { models });
      } catch (e) {
        error = String(e);
      } finally {
        root.dataset.antgoProps = raw;
      }
      return {
        error,
        unchanged:
          JSON.stringify(before) ===
          JSON.stringify([...document.head.querySelectorAll("style")].map((n) => n.outerHTML)),
      };
    }, source);
    expect(result.error).toContain("popover: slot binding needs a present non-null string");
    expect(result.unchanged).toBe(true);
    await show(page, "popover-bound-slots");
    expect(errors).toEqual([]);
  });

test("Popover DestroyOnHidden releases managed content and reopens with its initial draft", async ({
  page,
}) => {
  const errors = await open(page);
  await show(page, "popover-destroy");
  await node(page, "popover-destroy-child").fill("关闭后销毁");
  await trigger(page, "popover-destroy").click();
  await expect(node(page, "popover-destroy-child")).toHaveCount(0);
  await show(page, "popover-destroy");
  await expect(node(page, "popover-destroy-child")).toHaveValue("初始草稿");
  expect(errors).toEqual([]);
});

test("390 Popover touch edits managed content without horizontal overflow or CSP loss", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage();
  try {
    const errors = await open(page);
    await trigger(page, "popover-controlled").tap();
    await expect(body(page, "popover-controlled")).toBeVisible();
    await node(page, "popover-managed-child").tap();
    await node(page, "popover-managed-child").fill("移动端草稿");
    await expect(node(page, "popover-managed-child")).toHaveValue("移动端草稿");
    const bounds = await node(page, "popover-controlled-popup").boundingBox();
    if (!bounds) throw Error("missing touch card bounds");
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390.1);
    const metrics = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      inline: document.querySelectorAll("[style]").length,
      nonce: document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce,
      styles: [...document.querySelectorAll<HTMLStyleElement>("head style")].map((s) => s.nonce),
    }));
    expect(metrics.width).toBe(390);
    expect(metrics.scroll).toBe(390);
    expect(metrics.inline).toBe(0);
    expect(metrics.nonce).toBeTruthy();
    expect(metrics.styles.every((n) => n === metrics.nonce)).toBe(true);
    await test
      .info()
      .attach("popover-touch-raw", { body: await page.screenshot(), contentType: "image/png" });
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("literal Go dollar prefix keeps its stylesheet while the native broken-selector sample stays reference only", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  expect((await page.goto("/components/popover?audit=prefix-r%24%26&csp=strict"))?.status()).toBe(
    200,
  );
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const root = page.locator('[class~="r$&"]');
  await expect(root).toHaveCSS("position", "absolute");
  await expect(root.locator('[class~="r$&-container"]')).toHaveCSS("padding-top", "12px");
  await expect(root.locator('[class~="r$&-title"]')).toHaveCSS("min-width", "177px");
  await expect(root.locator('[class~="r$&-arrow"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

const popoverTokenMessages = [
  "[antgo: theme] Component Token `width` of Popover is deprecated. Please use `titleMinWidth` instead.",
  "[antgo: theme] Component Token `minWidth` of Popover is deprecated. Please use `titleMinWidth` instead.",
];
test("Popover actual style consumers publish dynamic token warnings once across controller and Panel remount", async ({
  page,
}) => {
  const errors: string[] = [],
    pageErrors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => pageErrors.push(e.message));
  expect((await page.goto("/components/popover?tokens=development&csp=strict"))?.status()).toBe(
    200,
  );
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(errors).toEqual([]);
  await expect(page.locator('[data-antgo-token-consumer="Popover"]')).toHaveCount(2);
  await node(page, "popover-token-legacy").click();
  await expect.poll(() => errors).toEqual(popoverTokenMessages);
  await trigger(page, "popover-token-card").click();
  await expect(body(page, "popover-token-card").locator(".ant-popover-title")).toHaveCSS(
    "min-width",
    "210px",
  );
  for (const id of ["popover-token-card", "popover-token-panel"])
    await page.evaluate(async (id) => {
      const script = document.querySelector<HTMLScriptElement>("script[type=module][src]"),
        root = document.getElementById(id);
      if (!script || !(root instanceof HTMLElement)) throw Error("missing public token consumer");
      const api = await import(script.src);
      await api.destroy(root);
      await api.mount(root);
    }, id);
  await node(page, "popover-token-clear").click();
  await node(page, "popover-token-legacy").click();
  await expect(body(page, "popover-token-panel").locator(".ant-popover-title")).toHaveCSS(
    "min-width",
    "210px",
  );
  expect(errors).toEqual(popoverTokenMessages);
  expect(pageErrors).toEqual([]);
  await expect(page.locator("[style]")).toHaveCount(0);
});
for (const mode of ["development", "production"])
  test(`Popover ${mode} SSR token diagnostics follow real consumption`, async ({ page }) => {
    const errors: string[] = [],
      pageErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => pageErrors.push(e.message));
    expect(
      (await page.goto(`/components/popover?tokens=${mode}&legacy=1&csp=strict`))?.status(),
    ).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await expect(page.locator('[data-antgo-token-consumer="Popover"]')).toHaveCount(
      mode === "development" ? 2 : 0,
    );
    await expect.poll(() => errors).toEqual(mode === "development" ? popoverTokenMessages : []);
    if (mode === "production")
      expect(await page.locator("#antgo-config").textContent()).not.toContain("tokenWarnings");
    expect(pageErrors).toEqual([]);
  });

for (const outer of ["tooltip", "popover"])
  test(`closed ${outer} source defers nested Popover styles and token consumers until real activation`, async ({
    page,
  }) => {
    const messages: string[] = [],
      pageErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") messages.push(m.text());
    });
    page.on("pageerror", (e) => pageErrors.push(e.message));
    expect(
      (
        await page.goto(`/components/popover?tokens=development&prepared=${outer}&csp=strict`)
      )?.status(),
    ).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    expect(messages).toEqual([]);
    await expect(page.locator('[data-antgo-token-consumer="Popover"]')).toHaveCount(
      outer === "popover" ? 1 : 0,
    );
    for (const id of ["popover-token-inner-card", "popover-token-inner-panel"])
      await expect(
        page.locator(`head style[data-antgo-component-style=${JSON.stringify(id)}]`),
      ).toHaveCount(0);
    await trigger(page, "popover-token-outer").click();
    await expect(body(page, "popover-token-outer")).toBeVisible();
    await expect.poll(() => messages).toEqual(popoverTokenMessages);
    await expect(page.locator('[data-antgo-token-consumer="Popover"]')).toHaveCount(
      outer === "popover" ? 3 : 2,
    );
    await expect(body(page, "popover-token-inner-panel")).toHaveCSS("padding-top", "3px");
    await trigger(page, "popover-token-inner-card").click();
    await expect(body(page, "popover-token-inner-card")).toHaveCSS("padding-top", "17px");
    await expect(body(page, "popover-token-inner-card").locator(".ant-popover-title")).toHaveCSS(
      "min-width",
      "210px",
    );
    expect(messages).toEqual(popoverTokenMessages);
    expect(pageErrors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });

test("Showcase Popover handles focus on the nested Button and closes when focus leaves", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/popover?example=popover-demo-triggerType");
  const stage = page.locator(".demo-stage");
  const focus = stage.getByRole("button", { name: "Focus me" });
  await focus.focus();
  await expect(page.locator(".ant-popover:visible")).toContainText("Title");
  await expect(focus).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(stage.getByRole("button", { name: "Click me" })).toBeFocused();
  await expect(page.locator(".ant-popover:visible")).toHaveCount(0);
  await healthy();
});
