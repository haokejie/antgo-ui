import { writeFile } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";
import { appNativeFactory } from "./fixtures/app-native";
import { createComponentAudit } from "./fixtures/component-audit";

const audit = createComponentAudit({
  nativeFactory: appNativeFactory,
  query: "app",
  httpName: "app",
  artifactName: "app",
  route: "/components/app",
  host: "#app-audit-host",
  root: ".ant-app",
  roots: ".ant-app",
  popups: ":not(*)",
  auditWindow: "appAudit",
  oracleWindow: "appOracle",
  title: "App",
});
type RootView = { tag: string; classes: string[]; css: Record<string, string> };
type AppWindow = Window & {
  appOracle: { release(action: string): void; root(owner: string): RootView };
};
const messages = (side: Page, owner: string) =>
  side.locator(`.ant-message-notice[data-app-owner="${owner}-message"]`);
const notifications = (side: Page, owner: string) =>
  side.locator(`.ant-notification-notice[data-app-owner="${owner}-notification"]`);
const dialog = (side: Page, key: string) =>
  side.locator(
    `[data-modal-method="${key}"] [role=dialog]:visible,[data-modal-method="${key}"][role=dialog]:visible`,
  );
async function release(oracle: Page, action: string) {
  await oracle.evaluate(
    (action) => (window as unknown as AppWindow).appOracle.release(action),
    action,
  );
}
async function noGlobals(page: Page) {
  // The docsite predeclares static Holders; App calls must leave them unused.
  for (const selector of [
    '.ant-message-notice[id^="antgo-message-global-message-notice-"]',
    '.ant-notification-notice[id^="antgo-notification-global-notice-"]',
    '[data-antgo-modal-portal^="antgo-modal-method-global-modal-method-"] [role=dialog]:visible',
  ])
    await expect(page.locator(selector)).toHaveCount(0);
}
async function holders(page: Page, owner: string, count = 1) {
  for (const service of ["message", "notification", "modal"])
    await expect(page.locator(`#${owner}-${service}`)).toHaveCount(count);
}
async function rootView(page: Page, oracle: Page, owner: string) {
  const actual = await page.locator(`#${owner}`).evaluate((node): RootView => {
    const style = getComputedStyle(node);
    return {
      tag: node.tagName,
      classes: [...node.classList].sort(),
      css: Object.fromEntries(
        [
          "color",
          "font-family",
          "font-size",
          "line-height",
          "direction",
          "padding-top",
          "border-top-width",
        ].map((name) => [name, style.getPropertyValue(name)]),
      ),
    };
  });
  const expected = await oracle.evaluate(
    (owner) => (window as unknown as AppWindow).appOracle.root(owner),
    owner,
  );
  return { owner, actual, expected };
}
async function capture(page: Page, oracle: Page, profile: string) {
  for (const side of [page, oracle]) {
    for (const node of await side
      .locator(".ant-modal:visible,.ant-message-notice:visible,.ant-notification-notice:visible")
      .all())
      await expect(node).toHaveCSS("opacity", "1");
    await expect
      .poll(() =>
        side.evaluate(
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
  }
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`app-${profile}-go.png`),
  });
  await oracle.screenshot({
    caret: "initial",
    path: test.info().outputPath(`app-${profile}-native.png`),
  });
}

test("App nearest context and real HTTP Current share native service instances @smoke", async ({
  page,
}) => {
  const run = await audit.open(page, "context"),
    oracle = await audit.native(page, "context");
  try {
    await holders(page, "app-audit-outer");
    await holders(page, "app-audit-inner");
    await noGlobals(page);
    const roots = [
      await rootView(page, oracle, "app-audit-outer"),
      await rootView(page, oracle, "app-audit-inner"),
    ];
    for (const side of [page, oracle]) {
      await expect(
        side.locator('[data-app-current-message="app-audit-outer-message"]'),
      ).toHaveAttribute("data-app-current-modal", "app-audit-outer-modal");
      await expect(
        side.locator('[data-app-current-message="app-audit-inner-message"]'),
      ).toHaveAttribute("data-app-current-notification", "app-audit-inner-notification");
    }
    await audit.click(page, oracle, "app-audit-outer-show-message");
    await audit.click(page, oracle, "app-audit-inner-show-message");
    for (const side of [page, oracle]) {
      await expect(messages(side, "app-audit-outer")).toHaveText("外层应用提示");
      await expect(messages(side, "app-audit-inner")).toHaveText("内层应用提示");
    }
    const originals = await Promise.all(
      [page, oracle].map((side) => messages(side, "app-audit-inner").elementHandle()),
    );
    const reply = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/events/app/context/current",
    );
    await audit.click(page, oracle, "app-audit-current-http");
    expect((await reply).status()).toBe(200);
    await release(oracle, "current");
    for (const [index, side] of [page, oracle].entries()) {
      const original = originals[index];
      if (!original) throw Error("missing actual App message instance");
      await expect(messages(side, "app-audit-inner")).toHaveText("HTTP 内层更新");
      await expect(messages(side, "app-audit-inner")).toHaveCount(1);
      expect(
        await messages(side, "app-audit-inner").evaluate(
          (node, previous) => node === previous,
          original,
        ),
      ).toBe(true);
    }
    await audit.click(page, oracle, "app-audit-outer-show-notification");
    await audit.click(page, oracle, "app-audit-inner-show-notification");
    for (const side of [page, oracle]) {
      await expect(notifications(side, "app-audit-outer")).toHaveCount(1);
      await expect(notifications(side, "app-audit-inner")).toHaveCount(1);
    }
    await capture(page, oracle, "context");
    await audit.click(page, oracle, "app-audit-outer-clear");
    await audit.click(page, oracle, "app-audit-inner-clear");
    for (const side of [page, oracle]) {
      await expect(side.locator(".ant-message-list,.ant-notification-list")).toHaveCount(0);
    }
    await audit.click(page, oracle, "app-audit-inner-show-modal");
    for (const side of [page, oracle])
      await expect(
        dialog(side, "app-audit-inner-dialog").locator(".ant-modal-confirm-title"),
      ).toHaveText("内层应用对话框");
    await audit.click(page, oracle, "app-audit-inner-dialog-ok");
    for (const side of [page, oracle])
      await expect(dialog(side, "app-audit-inner-dialog")).toHaveCount(0);
    await noGlobals(page);
    await audit.healthy(page, oracle, run);
    await writeFile(
      test.info().outputPath("app-context-roots.json"),
      JSON.stringify(roots, null, 2),
    );
    for (const root of roots) expect(root.actual).toEqual(root.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("App nested shallow config preserves false and clears inherited dictionaries like native", async ({
  page,
}) => {
  const run = await audit.open(page, "nested"),
    oracle = await audit.native(page, "nested");
  try {
    const roots = [
      await rootView(page, oracle, "app-audit-parent"),
      await rootView(page, oracle, "app-audit-child"),
    ];
    await audit.click(page, oracle, "app-audit-nested-open");
    for (const side of [page, oracle]) {
      await expect(messages(side, "app-audit-child")).toHaveCount(2);
      await expect(notifications(side, "app-audit-child")).toHaveCount(2);
      await expect(messages(side, "app-audit-child").first()).toHaveText("子应用提示 2");
      for (const notice of await messages(side, "app-audit-child").all())
        await expect(notice).not.toHaveClass(/app-parent-notice/);
      await expect(side.locator(".ant-message-list")).not.toHaveClass(/ant-message-stack/);
      await expect(side.locator(".ant-message-list")).toHaveCSS("--notification-top", "280px");
      await expect(side.locator(".ant-notification-list")).toHaveClass(/ant-notification-topLeft/);
    }
    await holders(page, "app-audit-parent");
    await holders(page, "app-audit-child");
    await noGlobals(page);
    await capture(page, oracle, "nested");
    await audit.click(page, oracle, "app-audit-nested-clear");
    for (const side of [page, oracle])
      await expect(side.locator(".ant-message-list,.ant-notification-list")).toHaveCount(0);
    await audit.healthy(page, oracle, run);
    await writeFile(
      test.info().outputPath("app-nested-roots.json"),
      JSON.stringify(roots, null, 2),
    );
    for (const root of roots) expect(root.actual).toEqual(root.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("App owns all three Go content lifecycles through Region refresh, removal and fresh mount", async ({
  page,
}) => {
  const run = await audit.open(page, "region"),
    oracle = await audit.native(page, "region");
  try {
    const root = await rootView(page, oracle, "app-audit-region");
    await audit.click(page, oracle, "app-audit-content-open");
    await audit.click(page, oracle, "app-audit-content-dialog-cancel");
    for (const side of [page, oracle])
      await expect(dialog(side, "app-audit-content-dialog")).toHaveCount(0);
    for (const side of [page, oracle])
      for (const service of ["Message", "Notification"])
        await side.getByLabel(`App ${service} draft`, { exact: true }).fill(`${service} edited 😀`);
    for (const side of [page, oracle])
      await side.locator("#app-audit-content-open").click({ position: { x: 8, y: 8 } });
    for (const side of [page, oracle]) {
      await side.getByLabel("App Modal draft", { exact: true }).fill("Modal edited 😀");
      for (const service of ["Message", "Notification", "Modal"])
        await expect(side.getByLabel(`App ${service} draft`, { exact: true })).toHaveValue(
          `${service} edited 😀`,
        );
    }
    const boundary = async (id: string, name: string) => {
      const response = page.waitForResponse(
        (response) => new URL(response.url()).pathname === `/actions/app/region/${name}`,
      );
      await audit.click(page, oracle, id);
      const reply = await response;
      expect(reply.status()).toBe(200);
      expect(await reply.finished()).toBeNull();
      await release(oracle, name);
    };
    await boundary("app-audit-content-refresh", "refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#app-audit-content-revision")).toHaveText("1");
      for (const service of ["Message", "Notification", "Modal"])
        await expect(side.getByLabel(`App ${service} draft`, { exact: true })).toHaveValue(
          `${service} edited 😀`,
        );
      await expect(
        side.locator('[data-app-source-message="app-audit-region-message"]:visible'),
      ).toHaveCount(3);
      await expect(messages(side, "app-audit-region")).toHaveCount(1);
      await expect(notifications(side, "app-audit-region")).toHaveCount(1);
    }
    await holders(page, "app-audit-region");
    await capture(page, oracle, "region");
    await boundary("app-audit-content-remove", "remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#app-audit-content-removed")).toHaveText("App 已卸载");
      await expect(
        side.locator(".ant-message-list,.ant-notification-list,.ant-modal-root"),
      ).toHaveCount(0);
    }
    await holders(page, "app-audit-region", 0);
    await boundary("app-audit-content-restore", "restore");
    await holders(page, "app-audit-region");
    await audit.click(page, oracle, "app-audit-content-open");
    for (const side of [page, oracle])
      for (const service of ["Message", "Notification", "Modal"])
        await expect(side.getByLabel(`App ${service} draft`, { exact: true })).toHaveValue(
          `${service} 草稿`,
        );
    await boundary("app-audit-content-remove", "remove");
    for (const side of [page, oracle])
      await expect(
        side.locator(".ant-message-list,.ant-notification-list,.ant-modal-root"),
      ).toHaveCount(0);
    await noGlobals(page);
    await audit.healthy(page, oracle, run);
    expect(run.ledger).toHaveLength(4);
    await writeFile(test.info().outputPath("app-region-root.json"), JSON.stringify(root, null, 2));
    expect(root.actual).toEqual(root.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});
