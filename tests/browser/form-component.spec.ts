import { writeFile } from "node:fs/promises";
import { logicalSubmission } from "../../components/form/projection";
import type { Codec, JSONValue } from "../../internal/browser/generated/protocol";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Entry = {
  path: string;
  envelope: Record<string, unknown>;
  status?: number;
  finished: boolean;
  failure?: string;
  text?: string;
  body?: Record<string, unknown>;
};
type Health = { errors: string[]; csp: string[]; complete: string[] };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
async function open(page: Page, group: string) {
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>(),
    observations: Record<string, unknown> = {};
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/(events|queries|actions)\/form-component\//.test(path))
      return;
    const entry: Entry = { path, envelope: request.postDataJSON(), finished: false };
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = requests.get(response.request());
    if (entry) entry.status = response.status();
  });
  page.on("requestfailed", (request) => {
    const entry = requests.get(request);
    if (entry) entry.failure = request.failure()?.errorText;
  });
  page.on("requestfinished", (request) => {
    const entry = requests.get(request);
    if (!entry) return;
    jobs.push(
      (async () => {
        const response = await request.response();
        if (!response) throw Error("Form Component response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { formComponentHealth: health });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      const seen = new Set<Error>();
      const describe = (error: unknown): string => {
        if (!(error instanceof Error)) return String(error);
        if (seen.has(error)) return "[circular Error]";
        seen.add(error);
        const nested = error instanceof AggregateError ? error.errors.map(describe) : [];
        if (error.cause !== undefined) nested.push(describe(error.cause));
        return [error.stack ?? error.message, ...nested].join("\n");
      };
      health.errors.push(describe(detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/form?formComponent=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const identity = await page.locator("#antgo-config").evaluate((node) => {
    const config = JSON.parse(node.textContent ?? "{}");
    return { build: config.build, protocol: config.protocol, resources: config.resources.length };
  });
  const run = { entries, errors, jobs, observations, identity };
  runs.set(page, run);
  return run;
}
async function completed(page: Page, request: string) {
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (
            window as unknown as { formComponentHealth: Health }
          ).formComponentHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
}
async function healthy(page: Page, run: Run) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.jobs);
  for (const entry of run.entries) {
    expect(entry.failure, entry.path).toBeUndefined();
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { formComponentHealth: Health }).formComponentHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page.evaluate(() => {
      const nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce;
      return (
        !!nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (node) => node.nonce === nonce && !!node.sheet,
        )
      );
    }),
  ).toBe(true);
  const ids = await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
}
async function capture(page: Page, group: string) {
  await page.mouse.move(2, 2);
  const section = page.locator(`#form-component-${group}`);
  await section.evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await expect
    .poll(() =>
      section.evaluate(
        (node) =>
          node
            .getAnimations({ subtree: true })
            .filter(
              (animation) =>
                animation.playState === "running" &&
                animation.effect?.getComputedTiming().iterations !== Infinity,
            ).length,
      ),
    )
    .toBe(0);
  await page.screenshot({
    path: test.info().outputPath(`form-component-${group}.png`),
    caret: "initial",
  });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { formComponentHealth: Health }).formComponentHealth,
  );
  await writeFile(
    test.info().outputPath("form-component-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

async function local(page: Page, id: string) {
  await page.locator(`#${id}`).click();
}
async function nativeEvent(page: Page, id: string, type: "submit" | "reset") {
  return page.locator(`#${id}`).evaluate((node, type) => {
    let bubbled = 0;
    const listener = () => {
      bubbled++;
    };
    document.addEventListener(type, listener);
    try {
      const event = new Event(type, { bubbles: true, cancelable: true }),
        allowed = node.dispatchEvent(event);
      return { allowed, prevented: event.defaultPrevented, bubbled };
    } finally {
      document.removeEventListener(type, listener);
    }
  }, type);
}

test.describe("Form custom component desktop", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });
  test("real section keeps Ref actions and native submit/reset default handling", async ({
    page,
  }) => {
    const run = await open(page, "custom"),
      section = page.locator("#form-component-custom-form"),
      name = page.locator("#form-component-custom-name"),
      result = page.locator("#form-component-custom-result");
    await expect(section).toHaveJSProperty("tagName", "SECTION");
    await expect(section).toHaveAttribute("aria-label", "项目设置");
    await expect(section.locator("form")).toHaveCount(0);
    await expect(name).toHaveValue("项目示例");
    await name.fill("Ref 项目草稿");
    await local(page, "form-component-custom-submit");
    await expect(result).toHaveValue("项目提交：Ref 项目草稿");
    await name.fill("原生事件项目");
    run.observations.submit = await nativeEvent(page, "form-component-custom-form", "submit");
    expect(run.observations.submit).toEqual({ allowed: false, prevented: true, bubbled: 0 });
    await expect(result).toHaveValue("项目提交：原生事件项目");
    await name.fill("原生重置前");
    run.observations.reset = await nativeEvent(page, "form-component-custom-form", "reset");
    expect(run.observations.reset).toEqual({ allowed: false, prevented: true, bubbled: 1 });
    await expect(name).toHaveValue("项目示例");
    await name.fill("Ref 重置前");
    await local(page, "form-component-custom-reset");
    await expect(name).toHaveValue("项目示例");
    await healthy(page, run);
    const finishes = run.entries.filter(
      (entry) => entry.path === "/events/form-component/custom/finish",
    );
    expect(finishes.map((entry) => entry.envelope.data)).toEqual([
      { values: { name: "Ref 项目草稿" } },
      { values: { name: "原生事件项目" } },
    ]);
    await capture(page, "custom");
  });

  test("nested stores and a real transparent ListRenderer preserve values, NoStyle errors, drafts and focus before cleanup", async ({
    page,
  }) => {
    const run = await open(page, "nested"),
      outer = page.locator("#form-component-outer-name"),
      inner = page.locator("#form-component-inner-name"),
      section = page.locator("#form-component-section-name"),
      shell = page.locator("#form-component-outer-shell"),
      rows = page.locator("#form-component-list-region [data-form-component-list-key]"),
      listPath = "/actions/form-component/nested/list";
    await expect(page.locator("#form-component-outer-form")).toHaveJSProperty("tagName", "FORM");
    await expect(page.locator("#form-component-inner-form")).toHaveJSProperty(
      "tagName",
      "TEMPLATE",
    );
    await expect(page.locator("#form-component-section-form")).toHaveJSProperty(
      "tagName",
      "SECTION",
    );
    await expect(page.locator("#form-component-list-form")).toHaveJSProperty("tagName", "TEMPLATE");
    await expect(page.locator("#form-component-list-region form")).toHaveCount(0);
    await outer.fill("外层项目草稿");
    await inner.fill("");
    await local(page, "form-component-inner-submit");
    await expect(shell).toHaveClass(/ant-form-item-has-error/);
    await expect(shell.locator(".ant-form-item-explain-error")).toHaveText("请填写联系人");
    await expect(inner).toHaveAttribute("aria-invalid", "true");
    expect(
      run.entries.filter((entry) => entry.path === "/events/form-component/nested/inner/finish"),
    ).toHaveLength(0);
    await expect(outer).toHaveValue("外层项目草稿");
    await inner.fill("联系人草稿");
    await section.fill("负责人草稿");
    await local(page, "form-component-inner-submit");
    await expect(page.locator("#form-component-inner-result")).toHaveValue(
      "联系人提交：联系人草稿",
    );
    await local(page, "form-component-section-submit");
    await expect(page.locator("#form-component-section-result")).toHaveValue(
      "负责人提交：负责人草稿",
    );
    await local(page, "form-component-outer-submit");
    await expect(page.locator("#form-component-outer-result")).toHaveValue(
      "外层提交：外层项目草稿",
    );
    await local(page, "form-component-inner-reset");
    await expect(inner).toHaveValue("联系人甲");
    await expect(outer).toHaveValue("外层项目草稿");
    await expect(section).toHaveValue("负责人草稿");
    await expect(rows).toHaveCount(2);
    const listCodec = (await page
        .locator("#form-component-list-form")
        .evaluate(
          (node) => JSON.parse(node.getAttribute("data-antgo-props") ?? "{}").codec,
        )) as Codec,
      firstID = await rows.first().locator("input").getAttribute("id");
    if (!firstID) throw Error("actual List field Input ID missing");
    const draft = page.locator(`[id="${firstID}"]`);
    await draft.fill("成员甲草稿");
    await local(page, "form-component-member-add");
    await expect(rows).toHaveCount(3);
    await expect(draft).toHaveValue("成员甲草稿");
    await rows.last().getByRole("button", { name: "移至首项", exact: true }).click();
    await expect(rows.first().locator("input")).toHaveValue("新增成员");
    await rows.first().locator("input").fill("新增置顶");
    await rows.last().getByRole("button", { name: "删除成员", exact: true }).click();
    await expect(rows).toHaveCount(2);
    await expect(draft).toHaveValue("成员甲草稿");
    const original = await draft.elementHandle();
    let release = () => {},
      ready = false,
      handlerComplete = Promise.resolve();
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      match = (url: URL) => url.pathname === listPath;
    await page.route(
      match,
      async (route) => {
        let done = () => {};
        handlerComplete = new Promise<void>((resolve) => {
          done = resolve;
        });
        try {
          const response = await route.fetch();
          ready = true;
          await gate;
          await route.fulfill({ response });
        } finally {
          done();
        }
      },
      { times: 1 },
    );
    try {
      await local(page, "form-component-list-refresh");
      await expect.poll(() => ready).toBe(true);
      await draft.focus();
      await expect(draft).toBeFocused();
      release();
      await handlerComplete;
      const refresh = run.entries.filter((entry) => entry.path === listPath).at(-1);
      if (!refresh) throw Error("actual List refresh request missing");
      await expect.poll(() => refresh.finished).toBe(true);
      await completed(page, String(refresh.body?.request));
      await expect(draft).toHaveValue("成员甲草稿");
      await expect(draft).toBeFocused();
      run.observations.inputIdentityAfterRefresh = await draft.evaluate(
        (node, before) => node === before,
        original,
      );
    } finally {
      release();
      await handlerComplete;
      await page.unroute(match);
    }
    await expect(page.locator("#form-component-list-form")).toHaveAttribute(
      "data-antgo-form-transparent",
      "true",
    );
    await local(page, "form-component-list-submit");
    await expect(page.locator("#form-component-list-result")).toHaveValue(
      "成员提交：新增置顶,成员甲草稿",
    );
    await healthy(page, run);
    const listFinish = run.entries.find(
      (entry) => entry.path === "/events/form-component/nested/list/finish",
    );
    if (!listFinish) throw Error("actual typed List finish missing");
    expect(
      logicalSubmission(listCodec, (listFinish.envelope.data as { values: JSONValue }).values),
    ).toEqual({ members: [{ name: "新增置顶" }, { name: "成员甲草稿" }] });
    for (const [profile, name] of [
      ["outer", "外层项目草稿"],
      ["inner", "联系人草稿"],
      ["section", "负责人草稿"],
    ]) {
      const entry = run.entries.find(
        (entry) => entry.path === `/events/form-component/nested/${profile}/finish`,
      );
      expect(entry?.envelope.data).toEqual({ values: { name } });
    }
    await capture(page, "nested");
    const removed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/form-component/nested/remove",
    );
    await local(page, "form-component-workspace-remove");
    const response = await removed;
    expect(response.status()).toBe(200);
    await completed(page, (await response.json()).request);
    await expect(page.locator("#form-component-workspace-removed")).toBeVisible();
    for (const locator of [outer, inner, section, draft, page.locator("#form-component-list-form")])
      await expect(locator).toHaveCount(0);
    await healthy(page, run);
  });
});

test.describe("Form transparent component touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("false keeps ordinary siblings, Item theme and small filled controls with real validation and Ref commands", async ({
    page,
  }) => {
    const run = await open(page, "transparent"),
      marker = page.locator("#form-component-transparent-form"),
      name = page.locator("#form-component-transparent-name"),
      item = page.locator("#form-component-transparent-name-item");
    await expect(marker).toHaveJSProperty("tagName", "TEMPLATE");
    await expect(marker).toHaveAttribute("data-antgo-form-transparent", "true");
    const structure = await marker.evaluate((node) => {
      const item = document.getElementById("form-component-transparent-name-item"),
        end = node.parentElement?.querySelector(
          '[data-antgo-form-end="form-component-transparent-form"]',
        );
      return {
        parent: node.parentElement?.id,
        directItem: item?.parentElement === node.parentElement,
        previous: node.previousElementSibling?.id,
        next: end?.nextElementSibling?.id,
        nativeForms: node.parentElement?.querySelectorAll("form").length,
      };
    });
    expect(structure).toEqual({
      parent: "form-component-transparent-host",
      directItem: true,
      previous: "form-component-transparent-before",
      next: "form-component-transparent-after",
      nativeForms: 0,
    });
    expect(await name.evaluate((node) => (node as HTMLInputElement).form)).toBeNull();
    await expect(page.locator(".form-component-unused-root")).toHaveCount(0);
    await expect(item).toHaveClass(/sample-form-item-horizontal/);
    await expect(item).toHaveClass(/sample-form-css-var/);
    await expect(item).toHaveClass(/form-component-theme/);
    await expect(item.locator("label")).toHaveCSS("color", "rgb(89, 51, 138)");
    await expect(item.locator("label")).toHaveCSS("height", "32px");
    await expect(name).toHaveClass(/sample-input-sm/);
    await expect(name).toHaveClass(/sample-input-filled/);
    await name.fill("");
    await page.locator("#form-component-transparent-submit").tap();
    await expect(item.locator(".sample-form-item-explain-error")).toHaveText("请填写姓名");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    expect(run.entries).toHaveLength(0);
    await page.locator("#form-component-transparent-set").tap();
    await expect(name).toHaveValue("来自 Go 的姓名");
    await page.locator("#form-component-transparent-submit").tap();
    await expect(page.locator("#form-component-transparent-result")).toHaveValue(
      "资料提交：来自 Go 的姓名",
    );
    await page.locator("#form-component-transparent-reset").tap();
    await expect(name).toHaveValue("简要资料");
    await healthy(page, run);
    expect(run.entries.map((entry) => entry.path)).toEqual([
      "/events/form-component/transparent/finish",
    ]);
    await capture(page, "transparent");
  });
});
