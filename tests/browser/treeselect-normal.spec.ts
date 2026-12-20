import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; csp: string[] };
type TreeSelectWindow = Window & { treeselectNormal: Health };

for (const width of [1440, 390]) {
  test.describe(`TreeSelect normal ${width}`, () => {
    test.use({ viewport: { width, height: 1000 }, hasTouch: width === 390 });
    test(`TreeSelect readable six groups with ${width === 390 ? "touch" : "mouse"}, real Tree, Form and Renderer`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      await page.addInitScript(() => {
        const health: Health = { errors: [], csp: [] };
        (window as unknown as TreeSelectWindow).treeselectNormal = health;
        document.addEventListener("antgo:error", (event) =>
          health.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          health.csp.push(event.violatedDirective),
        );
      });
      const response = await page.goto("/components/tree-select?csp=strict&fixtures=1");
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
      await expect(page).toHaveTitle(/TreeSelect/);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await expect(page.locator(".demo-card")).toHaveCount(6);
      const popup = () => page.locator(".ant-tree-select-dropdown:visible");
      const row = (title: string) =>
        popup()
          .locator(".ant-select-tree-treenode")
          .filter({ hasText: new RegExp(`^${title}$`) });
      const tap = async (locator: ReturnType<Page["locator"]>) => {
        if (width === 390) await locator.tap();
        else await locator.click();
      };
      const open = async (id: string) => {
        await expect(popup()).toHaveCount(0);
        await tap(page.locator(`#${id}`));
        await expect(popup()).toHaveCount(1);
      };
      const outside = async () => {
        await tap(page.locator("h1"));
        await expect(popup()).toHaveCount(0);
      };
      const choose = async (id: string, parent: string, child: string) => {
        await open(id);
        if (!(await row(child).isVisible()))
          await tap(row(parent).locator(".ant-select-tree-switcher"));
        await tap(row(child).locator(".ant-select-tree-title"));
        await expect(popup()).toHaveCount(0);
      };
      const capture = async (name: string) => {
        await expect
          .poll(() =>
            page.evaluate(() =>
              [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].reduce(
                (count, node) =>
                  count +
                  node.getAnimations({ subtree: true }).filter((animation) => {
                    const end = animation.effect?.getComputedTiming().endTime;
                    return (
                      Number.isFinite(end) &&
                      (animation.pending || animation.playState === "running")
                    );
                  }).length,
                0,
              ),
            ),
          )
          .toBe(0);
        const scene = page.locator(`#treeselect-${name}`),
          header = await page.getByRole("banner").boundingBox();
        if (!header) throw Error("missing actual fixed documentation header");
        await scene.evaluate(
          (node, top) =>
            window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - top),
          header.y + header.height + 24,
        );
        const box = await scene.boundingBox();
        if (!box) throw Error("missing actual TreeSelect demonstration bounds");
        expect(box.y).toBeGreaterThanOrEqual(header.y + header.height + 16);
        await scene.screenshot({
          caret: "initial",
          path: test.info().outputPath(`normal-${width}-${name}.png`),
        });
      };

      await tap(page.locator("#treeselect-normal-set"));
      await expect(page.locator("#treeselect-normal-single-root .ant-select-content")).toHaveText(
        "完整应用",
      );
      await tap(page.locator("#treeselect-normal-focus"));
      await expect(page.locator("#treeselect-normal-single")).toBeFocused();
      await tap(page.locator("#treeselect-normal-blur"));
      await expect(page.locator("#treeselect-normal-single")).not.toBeFocused();
      await choose("treeselect-normal-single", "项目", "组件 API");
      await expect(page.locator("#treeselect-normal-single-root .ant-select-content")).toHaveText(
        "组件 API",
      );
      await capture("single");

      await open("treeselect-normal-multiple");
      await tap(row("完整应用").locator(".ant-select-tree-title"));
      await outside();
      await expect(
        page.locator("#treeselect-normal-multiple-root .ant-select-selection-item-content"),
      ).toHaveText(["使用指南", "完整应用"]);
      await open("treeselect-normal-checked");
      await tap(row("组件 API").locator(".ant-select-tree-checkbox"));
      await expect(row("项目").locator(".ant-select-tree-checkbox")).toHaveClass(
        /checkbox-checked/,
      );
      await outside();
      await expect(
        page.locator("#treeselect-normal-checked-root .ant-select-selection-item-content"),
      ).toHaveText("项目");
      await capture("checked");

      const treeTriplet = () =>
        popup().evaluate((node) => {
          const roots = [...node.querySelectorAll<HTMLElement>('[data-antgo-component="tree"]')],
            sources = [
              ...node.querySelectorAll<HTMLTemplateElement>("template[data-antgo-tree-sources]"),
            ],
            icons = [
              ...node.querySelectorAll<HTMLTemplateElement>("template[data-antgo-tree-icons]"),
            ];
          return {
            roots: roots.length,
            sources: sources.length,
            icons: icons.length,
            validAdjacent:
              roots.length === 1 &&
              sources.length === 1 &&
              icons.length === 1 &&
              roots[0]?.nextElementSibling === sources[0] &&
              sources[0]?.nextElementSibling === icons[0] &&
              sources[0]?.dataset.antgoTreeSources === roots[0]?.id &&
              icons[0]?.dataset.antgoTreeIcons === roots[0]?.id,
          };
        });
      for (let cycle = 0; cycle < 2; cycle++) {
        await page.locator("#treeselect-normal-search").fill("不存在的树节点");
        await expect(popup()).toHaveCount(1);
        await expect(popup().locator(".ant-empty")).toBeVisible();
        await expect
          .poll(treeTriplet)
          .toEqual({ roots: 0, sources: 0, icons: 0, validAdjacent: false });
        await page.locator("#treeselect-normal-search").fill("指南");
        await expect(popup().locator(".ant-select-tree-title")).toHaveText(["项目", "使用指南"]);
        await expect
          .poll(treeTriplet)
          .toEqual({ roots: 1, sources: 1, icons: 1, validAdjacent: true });
      }
      await tap(row("使用指南").locator(".ant-select-tree-title"));
      await expect(popup()).toHaveCount(0);
      await expect(page.locator("#treeselect-normal-search-root .ant-select-content")).toHaveText(
        "使用指南",
      );
      await capture("search");

      await tap(page.locator("#treeselect-normal-expand"));
      await open("treeselect-normal-expanded");
      await expect(row("完整应用")).toBeVisible();
      await outside();
      await tap(page.locator("#treeselect-normal-collapse"));
      await open("treeselect-normal-expanded");
      await expect(popup().getByText("使用指南", { exact: true })).toHaveCount(0);
      await outside();
      await open("treeselect-normal-virtual");
      const virtualCount = await popup()
        .locator('.ant-select-tree-treenode:not([aria-hidden="true"])')
        .count();
      expect(virtualCount).toBeGreaterThan(0);
      expect(virtualCount).toBeLessThan(100);
      await tap(page.locator("#treeselect-normal-scroll"));
      await expect(popup()).toHaveCount(1);
      await expect(row("资源 079")).toBeInViewport();
      await outside();
      await open("treeselect-normal-lazy");
      const loaded = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/events/treeselect/normal/load",
      );
      await tap(row("按需加载").locator(".ant-select-tree-switcher"));
      expect((await loaded).status()).toBe(200);
      await expect(row("已加载的资源")).toBeVisible();
      await tap(row("已加载的资源").locator(".ant-select-tree-title"));
      await expect(popup()).toHaveCount(0);
      await expect(page.locator("#treeselect-normal-lazy-root .ant-select-content")).toHaveText(
        "已加载的资源",
      );
      await capture("state");

      await choose("treeselect-normal-field", "项目", "组件 API");
      const finished = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/events/treeselect/normal/finish",
      );
      await tap(page.locator("#treeselect-normal-submit"));
      expect((await finished).status()).toBe(200);
      await expect(page.locator("#treeselect-normal-form-result")).toHaveValue("b");
      await tap(page.locator("#treeselect-normal-reset"));
      await expect(page.locator("#treeselect-normal-field-root .ant-select-content")).toHaveText(
        "使用指南",
      );
      await capture("form");

      await open("treeselect-normal-content");
      await page.getByLabel("TreeSelect Go draft", { exact: true }).fill("真实 Go 草稿");
      await page.getByLabel("TreeSelect popup note", { exact: true }).fill("浮层外部草稿");
      await outside();
      const refreshed = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/actions/treeselect/normal/refresh",
      );
      await tap(page.locator("#treeselect-normal-refresh"));
      expect((await refreshed).status()).toBe(200);
      await expect(page.locator("#treeselect-normal-revision")).toHaveText("内容版本：1");
      await open("treeselect-normal-content");
      await expect(page.getByLabel("TreeSelect Go draft", { exact: true })).toHaveValue(
        "真实 Go 草稿",
      );
      await expect(page.getByLabel("TreeSelect popup note", { exact: true })).toHaveValue(
        "浮层外部草稿",
      );
      await outside();
      await capture("content");

      expect(errors).toEqual([]);
      expect(
        await page.evaluate(() => (window as unknown as TreeSelectWindow).treeselectNormal),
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
