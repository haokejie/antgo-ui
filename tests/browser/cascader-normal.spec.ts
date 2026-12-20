import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Health = { errors: string[]; csp: string[] };
type CascaderWindow = Window & { cascaderNormal: Health };

for (const width of [1440, 390]) {
  test.describe(`Cascader normal ${width}`, () => {
    test.use({ viewport: { width, height: 1000 }, hasTouch: width === 390 });
    test(`Cascader readable six groups with ${width === 390 ? "touch" : "mouse"}, Form, Ref and Go Region`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      await page.addInitScript(() => {
        const health: Health = { errors: [], csp: [] };
        (window as unknown as CascaderWindow).cascaderNormal = health;
        document.addEventListener("antgo:error", (event) =>
          health.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          health.csp.push(event.violatedDirective),
        );
      });
      const response = await page.goto("/components/cascader?csp=strict&fixtures=1");
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
      await expect(page).toHaveTitle(/Cascader/);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await expect(page.locator(".demo-card")).toHaveCount(6);
      const tap = async (locator: ReturnType<Page["locator"]>) => {
        if (width === 390) await locator.tap();
        else await locator.click();
      };
      const choose = async (id: string, parent: string, child: string) => {
        await tap(page.locator(`#${id}-root`));
        const popup = page.locator(".ant-cascader-dropdown:visible");
        await expect(popup).toHaveCount(1);
        await tap(popup.getByText(parent, { exact: true }));
        await tap(popup.getByText(child, { exact: true }));
      };
      const capture = async (id: string) => {
        const scene = page.locator(`#cascader-${id}`);
        await scene.scrollIntoViewIfNeeded();
        await scene.screenshot({
          caret: "initial",
          path: test.info().outputPath(`normal-${width}-${id}.png`),
        });
      };

      await tap(page.locator("#cascader-normal-set"));
      await expect(page.locator("#cascader-normal-basic-root .ant-select-content")).toHaveText(
        "示例 / 完整应用",
      );
      await tap(page.locator("#cascader-normal-focus"));
      await expect(page.locator("#cascader-normal-basic")).toBeFocused();
      await tap(page.locator("#cascader-normal-blur"));
      await expect(page.locator("#cascader-normal-basic")).not.toBeFocused();
      await choose("cascader-normal-basic", "项目", "组件 API");
      await expect(page.locator("#cascader-normal-basic-root .ant-select-content")).toHaveText(
        "项目 / 组件 API",
      );
      await expect(page.locator(".ant-cascader-dropdown:visible")).toHaveCount(0);
      await capture("basic");

      await page.locator("#cascader-normal-search").fill("不存在的级联路径");
      await expect(page.locator(".ant-cascader-dropdown:visible")).toHaveCount(1);
      await expect(page.locator(".ant-cascader-dropdown:visible")).toBeVisible();
      await expect(page.locator(".ant-cascader-dropdown:visible .ant-empty")).toBeVisible();
      await page.locator("#cascader-normal-search").fill("应用");
      await expect(
        page.locator(".ant-cascader-dropdown:visible .ant-cascader-menu-item"),
      ).toHaveCount(1);
      await tap(page.locator(".ant-cascader-dropdown:visible .ant-cascader-menu-item"));
      await expect(page.locator("#cascader-normal-search-root .ant-select-content")).toHaveText(
        "示例 / 完整应用",
      );
      await expect(page.locator(".ant-cascader-dropdown:visible")).toHaveCount(0);
      await capture("search");

      await tap(page.locator("#cascader-normal-multiple-root"));
      await expect(page.locator(".ant-cascader-dropdown:visible")).toHaveCount(1);
      await tap(page.locator(".ant-cascader-dropdown:visible").getByText("项目", { exact: true }));
      const option = page
        .locator(".ant-cascader-dropdown:visible .ant-cascader-menu-item")
        .filter({ hasText: /^组件 API$/ });
      await tap(option.locator(".ant-cascader-checkbox"));
      await tap(page.locator("h1"));
      await expect(
        page.locator("#cascader-normal-multiple-root .ant-select-selection-item-content"),
      ).toHaveText("项目");
      await capture("multiple");

      const panel = page.locator("#cascader-normal-panel");
      await tap(panel.getByText("示例", { exact: true }));
      await tap(panel.getByText("完整应用", { exact: true }));
      const multiPanel = page.locator("#cascader-normal-panel-multiple");
      await tap(multiPanel.getByText("项目", { exact: true }));
      await tap(
        multiPanel
          .locator(".ant-cascader-menu-item")
          .filter({ hasText: /^组件 API$/ })
          .locator(".ant-cascader-checkbox"),
      );
      await expect(panel.locator("input")).toHaveCount(0);
      await expect(multiPanel.locator("input")).toHaveCount(0);
      await capture("panel");

      await choose("cascader-normal-field", "项目", "组件 API");
      const finished = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/events/cascader/normal/finish",
      );
      await tap(page.locator("#cascader-normal-submit"));
      expect((await finished).status()).toBe(200);
      await expect(page.locator("#cascader-normal-form-result")).toHaveValue("[root b]");
      await tap(page.locator("#cascader-normal-reset"));
      await expect(page.locator("#cascader-normal-field-root .ant-select-content")).toHaveText(
        "项目 / 使用指南",
      );
      await capture("form");

      await page.getByLabel("Cascader Go draft", { exact: true }).fill("真实 Go 草稿");
      const refreshed = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/actions/cascader/normal/refresh",
      );
      await tap(page.locator("#cascader-normal-refresh"));
      expect((await refreshed).status()).toBe(200);
      await expect(page.locator("#cascader-normal-revision")).toHaveText("内容版本：1");
      await expect(page.getByLabel("Cascader Go draft", { exact: true })).toHaveValue(
        "真实 Go 草稿",
      );
      await capture("content");

      expect(errors).toEqual([]);
      expect(
        await page.evaluate(() => (window as unknown as CascaderWindow).cascaderNormal),
      ).toEqual({ errors: [], csp: [] });
      expect(await page.locator("[style]").count()).toBe(0);
      expect(
        await page.evaluate(() => {
          const script = document.querySelector<HTMLScriptElement>("#antgo-config");
          return (
            !!script?.nonce &&
            [...document.querySelectorAll<HTMLStyleElement>("style")].every(
              (style) => style.nonce === script.nonce && style.sheet !== null,
            )
          );
        }),
      ).toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  });
}

for (const mode of ["hover", "custom-render"]) {
  test(`Showcase Cascader ${mode} expands nested options and renders the selected path`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/cascader?example=cascader-demo-${mode}`);
    const stage = page.locator(".demo-stage");
    await stage.locator(".ant-select").click({ position: { x: 10, y: 12 } });
    const list = page.locator(".ant-cascader-dropdown:visible");
    for (const label of ["Jiangsu", "Nanjing"]) {
      const item = list.getByText(label, { exact: true });
      if (mode === "hover") await item.hover();
      else await item.click();
    }
    await list.getByText("Zhong Hua Men", { exact: true }).click();
    await expect(list).toHaveCount(0);
    await expect(stage).toContainText("Zhong Hua Men");
    if (mode === "custom-render") await expect(stage).toContainText("(453400)");
    else await expect(stage).not.toContainText("Jiangsu /");
    await healthy();
  });
}

test("Showcase Cascader opens from an external binding", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/cascader?example=cascader-demo-custom-trigger",
  );
  await page.getByRole("button", { name: "Change city" }).click();
  await expect(page.locator(".ant-cascader-dropdown:visible")).toHaveCount(1);
  await healthy();
});

for (const mode of ["basic", "hover"]) {
  test(`Showcase Cascader ${mode} keeps expanded columns through the exit animation`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/cascader?example=cascader-demo-${mode}`);
    const trigger = page.locator(".demo-stage .ant-select");
    await trigger.click();
    const list = page.locator(".ant-cascader-dropdown:visible");
    for (const label of ["Jiangsu", "Nanjing"]) {
      const option = list.getByText(label, { exact: true });
      if (mode === "hover") await option.hover();
      else await option.click();
    }
    await expect(list.locator(".ant-cascader-menu")).toHaveCount(3);
    const measure = await list.evaluateHandle(async (popup) => {
      await Promise.allSettled(popup.getAnimations().map((a) => a.finished));
      const width = popup.getBoundingClientRect().width;
      const heights = new Set<number>();
      const widths = new Set<number>();
      const sample = () => {
        const rect = popup.getBoundingClientRect();
        if (!rect.height || getComputedStyle(popup).visibility === "hidden") return;
        widths.add(rect.width);
        heights.add(rect.height);
        requestAnimationFrame(sample);
      };
      sample();
      return () => ({ width, widths: [...widths], steps: heights.size });
    });
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    const result = await measure.evaluate((read) => read());
    expect(result.widths).toEqual([result.width]);
    expect(result.steps).toBeGreaterThan(1);
    await measure.dispose();
    await trigger.click();
    await expect(list.locator(".ant-cascader-menu")).toHaveCount(1);
    await healthy();
  });
}
