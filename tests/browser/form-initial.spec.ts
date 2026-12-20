import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Codec, JSONValue } from "../../internal/browser/generated/protocol";
import { build, expect, test } from "../../tools/web/testing";

const initial = {
  name: "字段默认值",
  flag: false,
  nullable: null,
  rows: [
    { name: "初值行", groups: { tags: ["嵌套默认值"] } },
    { name: "null 标签", groups: { tags: null } },
  ],
};
test("SSR initializes Item and nested List values while retaining explicit null and false", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw Error("missing QA base URL");
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  const response = await page.goto("/components/form?fixtures=1");
  expect(response?.ok()).toBe(true);
  const data = JSON.parse((await page.locator("#antgo-config").textContent()) ?? "");
  expect(
    data.models.find((model: { name: string }) => model.name === "form-defaults-form").initial,
  ).toEqual(initial);
  const config = JSON.parse(
    (await page.locator("#defaults-form").getAttribute("data-antgo-props")) ?? "",
  );
  expect(config.initial).toEqual({});
  await expect(page.locator("#defaults-name")).toHaveValue("字段默认值");
  await expect(page.locator("#defaults-mirror")).toHaveValue("字段默认值");
  await expect(page.locator("#defaults-flag")).not.toBeChecked();
  await expect(page.locator("#defaults-nullable")).toHaveValue("");
  await expect(
    page.locator("#form-defaults [data-default-key]").first().getByLabel("初值标签"),
  ).toHaveValue("嵌套默认值");
  await expect(
    page.locator("#form-defaults [data-default-key]").last().getByLabel("初值标签"),
  ).toHaveCount(0);
  await context.close();
});

test("new nested List defaults commit with the structure, preserve empty values and reset completely", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const demo = page.locator("#form-defaults"),
    rows = demo.locator("[data-default-key]");
  await page.locator("#defaults-add").click();
  await expect(rows).toHaveCount(3);
  await expect(rows.last().getByLabel("初值标签")).toHaveValue("嵌套默认值");
  await page.locator("#defaults-name").fill("");
  await expect(demo).toContainText("字段不可为空");
  await page.locator("#defaults-refresh").click();
  await expect(page.locator("#defaults-name")).toHaveValue("");
  await expect(demo).toContainText("字段不可为空");
  await page.locator("#defaults-clear").click();
  await expect(rows).toHaveCount(0);
  await page.locator("#defaults-reset").click();
  await expect(rows).toHaveCount(2);
  await expect(page.locator("#defaults-name")).toHaveValue("字段默认值");
  await expect(demo).not.toContainText("字段不可为空");
  const request = page.waitForRequest("**/actions/form-defaults-finish");
  await page.locator("#defaults-submit").click();
  const data = (await request).postDataJSON().data.values;
  expect(data.name).toBe(initial.name);
  expect(data.flag).toBe(false);
  expect(data.nullable).toBe(null);
  expect(data.rows[0].value.groups.tags).toEqual([{ value: "嵌套默认值" }]);
  expect(data.rows[1].value.groups.tags).toBe(null);
  expect(errors).toEqual([]);
});

test("Go and browser initialization agree on missing, null, zero, array and Sparse fixtures", async ({
  page,
}) => {
  const root = path.resolve(__dirname, "../..");
  const bundle = await build({
    stdin: {
      contents: `export {initializeFields} from ${JSON.stringify(path.join(root, "internal/browser/shared/form-initial.ts"))};export {Models} from ${JSON.stringify(path.join(root, "internal/browser/runtime/models.ts"))};`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("initial fixture bundle missing");
  await page.route("**/_initial-test.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const raw = await readFile(path.join(root, "internal/codec/testdata/initial.json"), "utf8");
  const results = await page.evaluate(async (raw) => {
    const url = "/_initial-test.js";
    const { initializeFields, Models } = (await import(
      url
    )) as typeof import("../../internal/browser/shared/form-initial") &
      typeof import("../../internal/browser/runtime/models");
    return (
      JSON.parse(raw) as {
        name: string;
        codec: Codec;
        source: JSONValue;
        path: JSONValue[];
        value: JSONValue;
        expected: JSONValue;
        error: boolean;
      }[]
    ).map((fixture) => {
      const models = new Models([
        { name: "fixture", codec: fixture.codec, initial: fixture.source },
      ]);
      let failed = false;
      try {
        initializeFields(
          models,
          {
            rootPrefix: "ant",
            iconPrefix: "anticon",
            hashClass: "",
            events: [],
            model: "fixture",
            codec: fixture.codec,
            initial: fixture.source,
            layout: "vertical",
            variant: "",
            preserve: true,
            clearOnDestroy: false,
            triggers: { events: ["change"] },
          },
          [{ id: "field", name: fixture.path, initialValue: fixture.value }],
        );
      } catch {
        failed = true;
      }
      return {
        name: fixture.name,
        actual: models.get("fixture"),
        failed,
        expected: fixture.expected,
        error: fixture.error,
      };
    });
  }, raw);
  for (const result of results) {
    expect(result.failed, result.name).toBe(result.error);
    if (!result.error) expect(result.actual, result.name).toEqual(result.expected);
  }
});

test("ordinary Form initial values win and native or Ref reset remount controls locally", async ({
  page,
}) => {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const name = page.locator("#defaults-local-name"),
    flag = page.locator("#defaults-local-flag"),
    nullable = page.locator("#defaults-local-nullable");
  await expect(name).toHaveValue("Form 优先");
  await expect(flag).not.toBeChecked();
  await expect(nullable).toHaveValue("");
  for (const reset of ["defaults-local-reset", "defaults-local-ref-reset"]) {
    await name.fill("编辑");
    await flag.check();
    await nullable.fill("修改 null");
    await page.locator("#defaults-local-missing").fill("修改字段初值");
    const old = await name.elementHandle();
    await page.locator(`#${reset}`).click();
    await expect(name).toHaveValue("Form 优先");
    await expect(flag).not.toBeChecked();
    await expect(nullable).toHaveValue("");
    await expect(page.locator("#defaults-local-missing")).toHaveValue("本地默认值");
    expect(await old?.evaluate((node) => node.isConnected)).toBe(false);
  }
});

test("explicit Item destroy unregisters its default and remount restores only that field", async ({
  page,
}) => {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#defaults-local-name").fill("保留其他编辑");
  await page.locator("#defaults-local-missing").fill("字段编辑");
  const item = page.locator("[data-antgo-form-item]:has(#defaults-local-missing)");
  const retained = await item.evaluateHandle(async (node) => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    if (!(node instanceof HTMLElement) || !script || !node.parentElement)
      throw new Error("initial field fixture missing");
    const runtime = await import(script.src),
      saved = { node, parent: node.parentElement, next: node.nextSibling };
    runtime.destroy(node);
    node.remove();
    return saved;
  });
  await expect(page.locator("#defaults-local-missing-mirror")).toHaveValue("");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let fail = true;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (fail && this instanceof HTMLInputElement && this.id === "defaults-local-missing") {
        fail = false;
        throw new Error("injected initial mount failure");
      }
      return original.apply(this, args);
    };
  });
  await expect(
    retained.evaluate(async (saved) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
      if (!script) throw new Error("runtime missing");
      const runtime = await import(script.src);
      saved.parent.insertBefore(saved.node, saved.next);
      await runtime.mount(saved.node);
    }),
  ).rejects.toThrow("injected initial mount failure");
  await expect(page.locator("#defaults-local-missing-mirror")).toHaveValue("");
  await expect(page.locator("#defaults-local-name")).toHaveValue("保留其他编辑");
  await retained.evaluate(async (saved) => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    if (!script) throw new Error("runtime missing");
    const runtime = await import(script.src);
    saved.parent.insertBefore(saved.node, saved.next);
    await runtime.mount(saved.node);
  });
  await expect(page.locator("#defaults-local-missing")).toHaveValue("本地默认值");
  await expect(page.locator("#defaults-local-missing-mirror")).toHaveValue("本地默认值");
  await expect(page.locator("#defaults-local-name")).toHaveValue("保留其他编辑");
  await retained.dispose();
});

for (const device of [
  { name: "desktop", width: 1440, height: 1000, touch: false },
  { name: "mobile", width: 390, height: 844, touch: true },
]) {
  test.describe(`initial values ${device.name}`, () => {
    test.use({
      viewport: { width: device.width, height: device.height },
      hasTouch: device.touch,
      isMobile: device.touch,
    });
    test("new rows and reset preserve readable controls under CSP", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await page.goto("/components/form?csp=1&fixtures=1");
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await expect(page).toHaveTitle("Form 表单 · AntGo UI");
      const add = page.locator("#defaults-add");
      if (device.touch) await add.tap();
      else await add.click();
      await expect(page.locator("#form-defaults [data-default-key]")).toHaveCount(3);
      const reset = page.locator("#defaults-reset");
      if (device.touch) await reset.tap();
      else await reset.click();
      await expect(page.locator("#form-defaults [data-default-key]")).toHaveCount(2);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await page.locator("#form-defaults").evaluate((element) => {
        const header = document.querySelector(".docs-site-header");
        window.scrollTo(
          0,
          element.getBoundingClientRect().top +
            window.scrollY -
            (header?.getBoundingClientRect().height ?? 0) -
            16,
        );
      });
      await mkdir("/tmp/antgo-ui-qa/phase16", { recursive: true });
      await page.screenshot({ path: `/tmp/antgo-ui-qa/phase16/initial-${device.name}.png` });
      expect(errors).toEqual([]);
    });
  });
}
