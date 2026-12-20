import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; csp: string[] };
type MessageWindow = Window & { messageNormal: Health };
const lists = ".ant-message-list,.demo-message-list";

for (const width of [1440, 390]) {
  test.describe(`Message normal ${width}`, () => {
    test.use({ viewport: { width, height: 1000 }, hasTouch: width === 390 });
    test(`Message readable six groups with ${width === 390 ? "touch" : "mouse"}, keyed updates and Go Region`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      await page.addInitScript(() => {
        const health: Health = { errors: [], csp: [] };
        (window as unknown as MessageWindow).messageNormal = health;
        document.addEventListener("antgo:error", (event) =>
          health.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          health.csp.push(event.violatedDirective),
        );
      });
      const response = await page.goto("/components/message?csp=strict&fixtures=1");
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
      await expect(page).toHaveTitle(/Message/);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await expect(page.locator(".demo-card")).toHaveCount(6);
      const tap = async (locator: ReturnType<Page["locator"]>) => {
        if (width === 390) await locator.tap();
        else await locator.click();
      };
      const activate = (id: string) => tap(page.locator(`#${id}`));
      const capture = async (group: string) => {
        await page.locator(`#message-${group}`).scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            page.evaluate(
              (selector) =>
                [...document.querySelectorAll(selector)]
                  .flatMap((node) => node.getAnimations({ subtree: true }))
                  .filter(
                    (animation) =>
                      Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                      (animation.pending || animation.playState === "running"),
                  ).length,
              lists,
            ),
          )
          .toBe(0);
        await page.screenshot({
          caret: "initial",
          path: test.info().outputPath(`normal-${width}-${group}.png`),
        });
      };
      const cleared = () => expect(page.locator(lists)).toHaveCount(0);

      for (const kind of ["success", "info", "warning", "error", "loading"])
        await activate(`message-normal-${kind}`);
      await expect(page.locator(".ant-message-notice")).toHaveCount(5);
      for (const kind of [
        "check-circle",
        "info-circle",
        "exclamation-circle",
        "close-circle",
        "loading",
      ])
        await expect(page.locator(`.ant-message-notice-icon .anticon-${kind}`)).toHaveCount(1);
      await capture("basic");
      await activate("message-normal-global-clear");
      await cleared();

      await activate("message-normal-create");
      const row = page.locator(".ant-message-notice");
      await expect(row).toHaveText("正在保存项目…");
      const original = await row.elementHandle();
      if (!original) throw Error("missing keyed Message node");
      await activate("message-normal-complete");
      await expect(row).toHaveText("项目已保存");
      expect(await row.evaluate((node, previous) => node === previous, original)).toBe(true);
      await expect(row.locator(".anticon-check-circle")).toHaveCount(1);
      await capture("update");
      await activate("message-normal-close");
      await cleared();

      await page.clock.install({ time: new Date(Date.UTC(2026, 10, 16, 12)) });
      await page.clock.pauseAt(new Date(Date.UTC(2026, 10, 16, 12, 0, 1)));
      await activate("message-normal-timed");
      await page.clock.runFor(400);
      const timed = page.locator(".ant-message-notice");
      await expect(timed).toHaveText("悬停可暂停自动关闭");
      if (width === 1440) {
        const box = await timed.boundingBox();
        if (!box) throw Error("missing timed Message bounds");
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.clock.runFor(1800);
        await expect(timed).toHaveCount(1);
        await page.mouse.move(4, 4);
      }
      await page.clock.runFor(2200);
      await cleared();
      await activate("message-normal-persistent");
      await page.clock.runFor(5000);
      await expect(page.locator(".ant-message-notice")).toHaveText("这条提示保留到手动关闭");
      await page.clock.resume();
      await capture("timer");
      await activate("message-normal-timer-clear");
      await cleared();

      await activate("message-normal-stack-open");
      await expect(page.locator(".ant-message-notice")).toHaveCount(3);
      await expect(
        page.locator(".ant-message-notice").filter({ hasText: "需求文档已更新" }),
      ).toHaveCount(0);
      await expect(page.locator(".ant-message-stack:not(.ant-message-stack-expanded)")).toHaveCount(
        1,
      );
      if (width === 1440) {
        await page.locator(".ant-message-list-content").hover();
        await expect(page.locator(".ant-message-stack-expanded")).toHaveCount(1);
      }
      await capture("stack");
      await activate("message-normal-stack-clear");
      await cleared();

      await activate("message-normal-content-open");
      const draft = page.getByLabel("提示中的备注", { exact: true });
      await draft.fill("真实 Go 草稿 😀");
      const draftNode = await draft.elementHandle();
      if (!draftNode) throw Error("missing finite Message Input");
      await activate("message-normal-content-open");
      await expect(draft).toHaveValue("真实 Go 草稿 😀");
      expect(await draft.evaluate((node, previous) => node === previous, draftNode)).toBe(true);
      const refreshed = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/actions/message/normal/refresh",
      );
      await activate("message-normal-refresh");
      expect((await refreshed).status()).toBe(200);
      await expect(page.locator("#message-normal-revision")).toHaveText("内容版本：1");
      await expect(draft).toHaveValue("真实 Go 草稿 😀");
      const render = async (button: string) => {
        const rendered = page.waitForResponse(
          (reply) => new URL(reply.url()).pathname === "/queries/message/normal/render",
        );
        await activate(button);
        expect((await rendered).status()).toBe(200);
      };
      await render("message-normal-render-first");
      const dynamic = page.getByLabel("动态提示备注", { exact: true });
      await expect(dynamic).toHaveValue("绑定草稿");
      await dynamic.fill("Renderer 草稿 😀");
      const dynamicNode = await dynamic.elementHandle();
      if (!dynamicNode) throw Error("missing Renderer Message Input");
      await render("message-normal-render-second");
      await expect(page.locator("[data-message-version='服务端版本：二']")).toHaveText(
        "服务端版本：二",
      );
      await expect(dynamic).toHaveValue("Renderer 草稿 😀");
      const rendererSameNode = await dynamic.evaluate(
        (node, previous) => node === previous,
        dynamicNode,
      );
      await capture("content");
      await activate("message-normal-content-clear");
      await cleared();

      await activate("message-normal-local-open");
      const local = page.locator("#message-normal-container .demo-message-notice");
      await expect(local).toHaveText("此提示使用局部 RTL 与颜色配置");
      await expect(local).toHaveClass(/message-normal-provider/);
      await expect(page.locator(".demo-message-list")).toHaveClass(/demo-message-rtl/);
      await expect(local.locator(".message-normal-provider-title")).toHaveCSS(
        "color",
        "rgb(9, 88, 217)",
      );
      await capture("provider");
      await activate("message-normal-local-clear");
      await cleared();

      expect(errors).toEqual([]);
      expect(await page.evaluate(() => (window as unknown as MessageWindow).messageNormal)).toEqual(
        { errors: [], csp: [] },
      );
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
      await writeFile(
        test.info().outputPath("message-normal-business.json"),
        JSON.stringify(
          {
            viewport: width,
            input: width === 390 ? "touch" : "mouse",
            groups: ["basic", "update", "timer", "stack", "content", "provider"],
            businessAndHealthPassed: true,
            rendererSameNode,
            precisionAccepted: false,
          },
          null,
          2,
        ),
      );
      expect(rendererSameNode).toBe(true);
    });
  });
}

test("Message restores the live Input if a same-key Renderer replacement fails", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.goto("/components/message?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const next = page.locator("#message-normal-render-second"),
    draft = page.getByLabel("动态提示备注", { exact: true });
  await page.locator("#message-normal-render-first").click();
  await draft.fill("回滚时保留草稿");
  const original = await draft.elementHandle();
  if (!original) throw Error("missing Renderer Message Input");
  await original.evaluate((retained) => {
    const prototype = Element.prototype as Element & {
      moveBefore(node: Node, anchor: Node | null): void;
    };
    const move = prototype.moveBefore;
    let moves = 0;
    prototype.moveBefore = function (node, anchor) {
      if (node === retained && ++moves === 2) {
        prototype.moveBefore = move;
        throw Error("test: replace Message content after parking Input");
      }
      move.call(this, node, anchor);
    };
  });
  await next.click();
  await expect
    .poll(() => errors.some((error) => error.includes("test: replace Message content")))
    .toBe(true);
  await expect(page.locator("[data-message-version]")).toHaveText("服务端版本：一");
  await expect(draft).toHaveValue("回滚时保留草稿");
  expect(await draft.evaluate((node, previous) => node === previous, original)).toBe(true);
  await next.click();
  await expect(page.locator("[data-message-version]")).toHaveText("服务端版本：二");
  expect(await draft.evaluate((node, previous) => node === previous, original)).toBe(true);
});

test("Message immediately destroying the first static message leaves the service usable", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.goto("/components/message?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const appeared = await page.evaluate(() => {
    const open = document.getElementById("message-normal-success");
    const destroy = document.getElementById("message-normal-global-clear");
    if (!open || !destroy) throw Error("missing static Message controls");
    open.click();
    const first = document.querySelector(".ant-message-notice")?.textContent;
    destroy.click();
    return first;
  });
  expect(appeared).toContain("项目设置已保存");
  await expect(page.locator(lists)).toHaveCount(0);
  await page.locator("#message-normal-info").click();
  await expect(page.locator(".ant-message-notice")).toHaveText("有新的项目动态");
  await page.locator("#message-normal-global-clear").click();
  await expect(page.locator(lists)).toHaveCount(0);
  expect(errors).toEqual([]);
});
