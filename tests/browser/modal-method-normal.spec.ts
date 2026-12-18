import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; csp: string[] };
type MethodWindow = Window & { modalMethodNormal: Health };
type HTTP = {
  path: string;
  status: number;
  finished: boolean;
  body: string;
  envelope: Record<string, unknown>;
};
const active = (page: Page, key: string) =>
  page.locator(
    `[data-modal-method="${key}"] [role="dialog"]:visible,[data-modal-method="${key}"][role="dialog"]:visible`,
  );

for (const width of [1440, 390]) {
  test.describe(`Modal method normal ${width}`, () => {
    test.use({ viewport: { width, height: 1000 }, hasTouch: width === 390 });
    test(`Modal method six readable groups with ${width === 390 ? "touch" : "mouse"}, HTTP rejection and Go content`, async ({
      page,
    }) => {
      const errors: string[] = [],
        ledger: HTTP[] = [],
        pending: Promise<void>[] = [];
      page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      page.on("response", (response) => {
        const path = new URL(response.url()).pathname;
        if (
          response.request().method() !== "POST" ||
          !/^\/(events|actions|queries)\/modal-method\//.test(path)
        )
          return;
        pending.push(
          (async () => {
            ledger.push({
              path,
              status: response.status(),
              finished: (await response.finished()) === null,
              body: await response.text(),
              envelope: response.request().postDataJSON(),
            });
          })(),
        );
      });
      await page.addInitScript(() => {
        const health: Health = { errors: [], csp: [] };
        (window as unknown as MethodWindow).modalMethodNormal = health;
        document.addEventListener("antgo:error", (event) => {
          const detail = (event as CustomEvent).detail;
          health.errors.push(detail instanceof Error ? detail.message : String(detail));
        });
        document.addEventListener("securitypolicyviolation", (event) =>
          health.csp.push(event.violatedDirective),
        );
      });
      const response = await page.goto("/components/modal?method=normal&csp=strict");
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
      await expect(page).toHaveTitle(/Modal/);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      for (const name of ["basic", "instances", "content", "http", "cancel", "provider"])
        await expect(page.locator(`#modal-method-${name}`)).toHaveCount(1);
      const tap = async (locator: ReturnType<Page["locator"]>) => {
        if (width === 390) await locator.tap();
        else await locator.click();
      };
      const press = (id: string) => tap(page.locator(`#${id}`));
      const stable = async () => {
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                [...document.querySelectorAll(".ant-modal-root,.sample-modal-root")]
                  .flatMap((node) => node.getAnimations({ subtree: true }))
                  .filter(
                    (animation) =>
                      Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                      (animation.pending || animation.playState === "running"),
                  ).length,
            ),
          )
          .toBe(0);
      };
      const closed = async (key: string) => {
        await expect(active(page, key)).toHaveCount(0);
        await expect(
          page.locator(".ant-modal-wrap:visible,.sample-modal-wrap:visible"),
        ).toHaveCount(0);
      };
      const capture = async (group: string) => {
        for (const panel of await page.locator(".ant-modal:visible,.sample-modal:visible").all())
          await expect(panel).toHaveCSS("opacity", "1");
        await stable();
        if (group === "provider")
          await page.locator("#modal-method-normal-container").scrollIntoViewIfNeeded();
        if (group === "provider") {
          const container = await page.locator("#modal-method-normal-container").boundingBox();
          const panel = await page.locator(".sample-modal:visible").boundingBox();
          if (!container || !panel) throw Error("missing local Modal container bounds");
          expect(panel.x).toBeGreaterThanOrEqual(container.x);
          expect(panel.x + panel.width).toBeLessThanOrEqual(container.x + container.width);
          expect(panel.y).toBeGreaterThanOrEqual(container.y);
          expect(panel.y + panel.height).toBeLessThanOrEqual(container.y + container.height);
        }
        await page.screenshot({
          caret: "initial",
          path: test.info().outputPath(`method-${width}-${group}.png`),
        });
      };

      for (const kind of ["info", "success", "error", "warning", "confirm"]) {
        const key = `modal-method-normal-${kind}`;
        await press(`modal-method-normal-open-${kind}`);
        await expect(active(page, key)).toHaveClass(new RegExp(`ant-modal-confirm-${kind}`));
        await expect(active(page, key).locator(".ant-modal-confirm-body > .anticon")).toHaveCount(
          1,
        );
        await expect(active(page, key).locator(".ant-modal-confirm-btns button")).toHaveCount(
          kind === "confirm" ? 2 : 1,
        );
        if (kind === "confirm") await capture("basic");
        await press(`${key}-ok`);
        await closed(key);
      }

      await press("modal-method-normal-open-many");
      await expect(page.locator(".ant-modal:visible")).toHaveCount(2);
      await press("modal-method-normal-update");
      await expect(
        active(page, "modal-method-normal-b").locator(".ant-modal-confirm-title"),
      ).toHaveText("同 Key 已更新");
      await expect(page.locator(".ant-modal:visible")).toHaveCount(2);
      await capture("instances");
      await press("modal-method-normal-b-updated-ok");
      await expect(active(page, "modal-method-normal-b")).toHaveCount(0);
      await press("modal-method-normal-destroy-all");
      await closed("modal-method-normal-a");

      await press("modal-method-normal-open-draft");
      const draft = page.getByLabel("Modal Go draft", { exact: true });
      await draft.fill("真实 Modal 草稿 😀");
      await press("modal-method-normal-repeat");
      await expect(draft).toHaveValue("真实 Modal 草稿 😀");
      const refreshed = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/actions/modal-method/normal/refresh",
      );
      await press("modal-method-normal-refresh");
      expect((await refreshed).status()).toBe(200);
      await expect(page.locator("#modal-method-normal-revision")).toHaveText("内容版本：1");
      await expect(draft).toHaveValue("真实 Modal 草稿 😀");
      await press("modal-method-normal-draft-cancel");
      await closed("modal-method-normal-draft");
      const render = async (id: string) => {
        const reply = page.waitForResponse(
          (reply) => new URL(reply.url()).pathname === "/queries/modal-method/normal/render",
        );
        await press(id);
        expect((await reply).status()).toBe(200);
      };
      await render("modal-method-normal-render-first");
      const dynamic = page.getByLabel("Modal Renderer draft", { exact: true });
      await dynamic.fill("Renderer 草稿 😀");
      await render("modal-method-normal-render-next");
      await expect(page.locator("[data-modal-method-version='服务端版本：二']")).toHaveText(
        "服务端版本：二",
      );
      await expect(dynamic).toHaveValue("Renderer 草稿 😀");
      await capture("content");
      await press("modal-method-normal-server-cancel");
      await closed("modal-method-normal-server");

      const gate = async (pathname: string, button: string, expectedStatus: number) => {
        let release = () => {},
          announce = () => {};
        const held = new Promise<void>((resolve) => {
            announce = resolve;
          }),
          ready = new Promise<void>((resolve) => {
            release = resolve;
          });
        await page.route(
          `**${pathname}`,
          async (route) => {
            const real = await route.fetch();
            expect(real.status()).toBe(expectedStatus);
            announce();
            await ready;
            await route.fulfill({ response: real });
          },
          { times: 1 },
        );
        await press(button);
        await held;
        await expect(page.locator(`#${button}`)).toHaveClass(/ant-btn-loading/);
        release();
      };
      await press("modal-method-normal-open-ok");
      await gate("/events/modal-method/normal/ok", "modal-method-normal-http-ok-ok", 200);
      await closed("modal-method-normal-http-ok");
      await expect(page.locator("#modal-method-normal-http-status")).toHaveValue(
        "提交成功，弹窗已关闭",
      );
      await press("modal-method-normal-open-reject");
      await gate("/events/modal-method/normal/reject", "modal-method-normal-http-reject-ok", 500);
      await expect(active(page, "modal-method-normal-http-reject")).toHaveCount(1);
      await expect(page.locator("#modal-method-normal-http-reject-ok")).not.toHaveClass(
        /ant-btn-loading/,
      );
      await capture("http");
      await press("modal-method-normal-http-reject-cancel");
      await closed("modal-method-normal-http-reject");
      await expect(page.locator("#modal-method-normal-http-status")).toHaveValue("失败弹窗已取消");

      await press("modal-method-normal-open-cancel");
      await capture("cancel");
      const cancelled = page.waitForResponse(
        (reply) => new URL(reply.url()).pathname === "/events/modal-method/normal/cancel",
      );
      await press("modal-method-normal-cancel-dialog-cancel");
      expect((await cancelled).status()).toBe(200);
      await closed("modal-method-normal-cancel-dialog");
      await expect(page.locator("#modal-method-normal-cancel-status")).toHaveValue(
        "AfterClose 已执行",
      );

      await press("modal-method-normal-open-local");
      const local = active(page, "modal-method-normal-local");
      await expect(page.locator("#modal-method-normal-container .sample-modal-root")).toHaveCount(
        1,
      );
      await expect(local).toHaveClass(/sample-modal-confirm-rtl/);
      await expect(
        local.locator('.sample-modal-confirm-body svg[data-icon="warning"]'),
      ).toHaveCount(1);
      await expect(local.locator(".modal-method-normal-body")).toHaveCSS(
        "color",
        "rgb(9, 88, 217)",
      );
      await capture("provider");
      await press("modal-method-normal-local-cancel");
      await closed("modal-method-normal-local");

      await Promise.all(pending);
      const rejected = ledger.filter((entry) => entry.status === 500);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]?.path).toBe("/events/modal-method/normal/reject");
      const diagnostic = `antgo: event request failed (500): ${rejected[0]?.body}`;
      for (const entry of ledger) {
        expect(entry.finished).toBe(true);
        if (entry.status === 500) continue;
        expect(entry.status).toBe(200);
        const body = JSON.parse(entry.body);
        expect(body.outcome).toBe("ok");
        for (const name of [
          "protocol",
          "build",
          "scope",
          "request",
          "sequence",
          "region",
          "revision",
        ])
          expect(body[name]).toEqual(entry.envelope[name]);
      }
      const health = await page.evaluate(
        () => (window as unknown as MethodWindow).modalMethodNormal,
      );
      expect(health.csp).toEqual([]);
      expect(health.errors).toEqual([diagnostic]);
      expect(
        errors.every(
          (error) =>
            error.includes(diagnostic) ||
            error ===
              "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
        ),
      ).toBe(true);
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
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await writeFile(
        test.info().outputPath("modal-method-normal-http.json"),
        JSON.stringify(
          {
            viewport: width,
            ledger,
            errors,
            health,
            expectedFailure: diagnostic,
            businessAndHealthPassed: true,
          },
          null,
          2,
        ),
      );
    });
  });
}
