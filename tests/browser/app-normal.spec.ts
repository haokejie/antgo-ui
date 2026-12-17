import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; csp: string[] };
type AppWindow = Window & { appNormal: Health };
type HTTP = {
  path: string;
  status: number;
  finished: boolean;
  body: string;
  envelope: Record<string, unknown>;
};
const messages = (page: Page, owner: string) =>
  page.locator(`.ant-message-notice[data-app-owner="${owner}-message"]`);
const notifications = (page: Page, owner: string) =>
  page.locator(`.ant-notification-notice[data-app-owner="${owner}-notification"]`);
const dialog = (page: Page, key: string) =>
  page.locator(`[data-modal-method="${key}"] [role=dialog]:visible`);

for (const width of [1440, 390])
  test.describe(`App normal ${width}`, () => {
    test.use({ viewport: { width, height: 1000 }, hasTouch: width === 390 });
    test(`App six readable groups with ${width === 390 ? "touch" : "mouse"}, nearest HTTP context and Go drafts`, async ({
      page,
    }) => {
      const errors: string[] = [],
        ledger: HTTP[] = [],
        pending: Promise<void>[] = [];
      page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      page.on("response", (response) => {
        const path = new URL(response.url()).pathname;
        if (response.request().method() !== "POST" || !/^\/(events|actions)\/app\//.test(path))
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
        (window as unknown as AppWindow).appNormal = health;
        document.addEventListener("antgo:error", (event) => {
          const detail = (event as CustomEvent).detail;
          health.errors.push(detail instanceof Error ? detail.message : String(detail));
        });
        document.addEventListener("securitypolicyviolation", (event) =>
          health.csp.push(event.violatedDirective),
        );
      });
      const response = await page.goto("/components/app?csp=strict&fixtures=1");
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
      await expect(page).toHaveTitle(/App/);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      for (const name of ["basic", "nested", "themed", "transparent", "single", "content"])
        await expect(page.locator(`#app-${name}`)).toHaveCount(1);
      const tap = async (locator: ReturnType<Page["locator"]>) => {
        if (width === 390) await locator.tap();
        else await locator.click();
      };
      const press = (id: string) => tap(page.locator(`#${id}`));
      const stable = async () => {
        for (const node of await page
          .locator(
            ".ant-modal:visible,.ant-message-notice:visible,.ant-notification-notice:visible",
          )
          .all())
          await expect(node).toHaveCSS("opacity", "1");
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                [
                  ...document.querySelectorAll(
                    ".ant-modal-root,.ant-message-list,.ant-notification-list",
                  ),
                ]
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
      const capture = async (group: string) => {
        await stable();
        await page.screenshot({
          caret: "initial",
          path: test.info().outputPath(`app-${width}-${group}.png`),
        });
      };
      const clear = async (prefix: string, owner = prefix) => {
        await press(`${prefix}-clear`);
        await expect(messages(page, owner)).toHaveCount(0);
        await expect(notifications(page, owner)).toHaveCount(0);
      };
      const oneSet = async (owner: string) => {
        for (const name of ["message", "notification", "modal"])
          await expect(page.locator(`#${owner}-${name}`)).toHaveCount(1);
      };

      await oneSet("app-normal-basic");
      await expect(
        page.locator('[data-app-current-message="app-normal-basic-message"]'),
      ).toHaveCount(1);
      await press("app-normal-basic-show-message");
      await expect(messages(page, "app-normal-basic")).toHaveText("当前应用提示");
      await clear("app-normal-basic");
      await press("app-normal-basic-show-notification");
      await expect(
        notifications(page, "app-normal-basic").locator(".ant-notification-notice-title"),
      ).toHaveText("当前应用通知");
      await clear("app-normal-basic");
      await press("app-normal-basic-show-modal");
      await expect(dialog(page, "app-normal-basic-dialog")).toHaveCount(1);
      await capture("basic");
      await press("app-normal-basic-dialog-ok");
      await expect(dialog(page, "app-normal-basic-dialog")).toHaveCount(0);

      await oneSet("app-normal-outer");
      await oneSet("app-normal-inner");
      await press("app-normal-inner-bulk");
      await expect(messages(page, "app-normal-inner")).toHaveCount(2);
      await expect(notifications(page, "app-normal-inner")).toHaveCount(2);
      await expect(messages(page, "app-normal-outer")).toHaveCount(0);
      await expect(page.locator(".ant-message-list")).not.toHaveClass(/ant-message-stack/);
      await expect(page.locator(".ant-message-list")).toHaveCSS("--notification-top", "280px");
      await expect(page.locator(".ant-notification-list")).toHaveClass(/ant-notification-topLeft/);
      await capture("nested");
      await clear("app-normal-inner");

      await press("app-normal-themed-show-message");
      await expect(messages(page, "app-normal-themed")).toHaveCSS(
        "background-color",
        "rgb(249, 240, 255)",
      );
      await expect(page.locator(".ant-message-list")).toHaveClass(/ant-message-rtl/);
      await expect(page.locator("#app-normal-themed")).toHaveCSS("color", "rgb(83, 29, 171)");
      await capture("themed");
      await clear("app-normal-themed");

      await expect(page.locator("#app-normal-transparent-host .ant-app")).toHaveCount(0);
      await expect(page.locator("#app-normal-transparent-marker")).toBeVisible();
      await oneSet("app-normal-transparent");
      await press("app-normal-transparent-show-message");
      await expect(messages(page, "app-normal-transparent")).toHaveText("无容器应用提示");
      await capture("transparent");
      await clear("app-normal-transparent");

      await oneSet("app-normal-single");
      await press("app-normal-single-open");
      const row = messages(page, "app-normal-single"),
        original = await row.elementHandle();
      if (!original) throw Error("missing App notice instance");
      const updated = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/events/app/normal/current",
      );
      await press("app-normal-single-update");
      expect((await updated).status()).toBe(200);
      await expect(row).toHaveCount(1);
      await expect(row).toHaveText("HTTP Current 已更新同 Key");
      expect(await row.evaluate((node, previous) => node === previous, original)).toBe(true);
      await oneSet("app-normal-single");
      await capture("single");
      await press("app-normal-single-clear");
      await expect(row).toHaveCount(0);

      await press("app-normal-content-open");
      const drafts = [
        ["Message", "消息草稿 😀"],
        ["Notification", "通知草稿 😀"],
        ["Modal", "对话框草稿 😀"],
      ] as const;
      await press("app-normal-content-dialog-cancel");
      await expect(dialog(page, "app-normal-content-dialog")).toHaveCount(0);
      for (const [name, text] of drafts.slice(0, 2))
        await page.getByLabel(`App ${name} draft`, { exact: true }).fill(text);
      await press("app-normal-content-open");
      await page.getByLabel("App Modal draft", { exact: true }).fill("对话框草稿 😀");
      for (const [name, text] of drafts)
        await expect(page.getByLabel(`App ${name} draft`, { exact: true })).toHaveValue(text);
      const refreshed = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/actions/app/normal/refresh",
      );
      await press("app-normal-content-refresh");
      expect((await refreshed).status()).toBe(200);
      await expect(page.locator("#app-normal-content-revision")).toHaveText("1");
      for (const [name, text] of drafts)
        await expect(page.getByLabel(`App ${name} draft`, { exact: true })).toHaveValue(text);
      await oneSet("app-normal-region-owner");
      await expect(messages(page, "app-normal-region-owner")).toHaveCount(1);
      await expect(notifications(page, "app-normal-region-owner")).toHaveCount(1);
      await expect(
        page.locator('[data-app-source-message="app-normal-region-owner-message"]:visible'),
      ).toHaveCount(3);
      await capture("content");
      const removed = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/actions/app/normal/remove",
      );
      await press("app-normal-content-remove");
      expect((await removed).status()).toBe(200);
      await expect(page.locator("#app-normal-content-removed")).toHaveText("App 已卸载");
      await expect(messages(page, "app-normal-region-owner")).toHaveCount(0);
      await expect(notifications(page, "app-normal-region-owner")).toHaveCount(0);
      await expect(dialog(page, "app-normal-content-dialog")).toHaveCount(0);
      for (const name of ["message", "notification", "modal"])
        await expect(page.locator(`#app-normal-region-owner-${name}`)).toHaveCount(0);
      const restored = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/actions/app/normal/restore",
      );
      await press("app-normal-content-restore");
      expect((await restored).status()).toBe(200);
      await oneSet("app-normal-region-owner");
      await expect(messages(page, "app-normal-region-owner")).toHaveCount(0);
      await press("app-normal-content-open");
      for (const name of ["Message", "Notification", "Modal"])
        await expect(page.getByLabel(`App ${name} draft`, { exact: true })).toHaveValue(
          `${name} 草稿`,
        );
      const cleanup = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/actions/app/normal/remove",
      );
      await press("app-normal-content-remove");
      expect((await cleanup).status()).toBe(200);
      await expect(dialog(page, "app-normal-content-dialog")).toHaveCount(0);

      await Promise.all(pending);
      for (const entry of ledger) {
        expect(entry.status).toBe(200);
        expect(entry.finished).toBe(true);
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
      expect(ledger).toHaveLength(5);
      expect(errors).toEqual([]);
      expect(await page.evaluate(() => (window as unknown as AppWindow).appNormal)).toEqual({
        errors: [],
        csp: [],
      });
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
        test.info().outputPath("app-normal-http.json"),
        JSON.stringify({ width, ledger, errors, businessAndHealthPassed: true }, null, 2),
      );
    });
  });
