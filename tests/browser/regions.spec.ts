import { createHash } from "node:crypto";
import { sha256 } from "../../internal/browser/shared/sha256";
import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("asset SHA-256 matches the platform implementation across block boundaries", () => {
  for (const text of [
    "",
    "abc",
    "中文资源",
    ...Array.from({ length: 130 }, (_, length) => "x".repeat(length)),
  ]) {
    expect(sha256(new TextEncoder().encode(text))).toBe(
      createHash("sha256").update(text).digest("hex"),
    );
  }
});

test("repeated Region updates retain drafts, models and stable keyed rows", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-edit").fill("my draft");
  await page.locator("#region-bound").fill("shared edit");
  await page.locator('input[data-row-key="a"]').fill("row A");
  await page.locator('input[data-row-key="b"]').fill("row B");
  for (const version of ["1", "2", "reorder"]) {
    await page.locator("#region-request").fill(version);
    await expect(page.locator("#region-label")).toHaveText(`当前版本：${version}`);
    await expect(page.locator("#region-edit")).toHaveValue("my draft");
    await expect(page.locator("#region-outside")).toHaveValue("shared edit");
    await expect(page.locator("#region-bound")).toHaveValue("shared edit");
  }
  await expect(page.locator("#region-editor")).toHaveAttribute("data-antgo-revision", "4");
  await expect(page.locator("#region-list input").nth(0)).toHaveAttribute("data-row-key", "b");
  await expect(page.locator('input[data-row-key="a"]')).toHaveValue("row A");
  await expect(page.locator('input[data-row-key="b"]')).toHaveValue("row B");
  await page.locator("#region-request").fill("controlled");
  await expect(page.locator("#region-edit")).toHaveValue("服务端指定值");
  await page.locator("#region-request").fill("reset");
  await expect(page.locator("#region-edit")).toHaveValue("服务端初值 · reset");
  await expect(page.locator("#region-bound")).toHaveValue("shared edit");
  await page.locator("#region-request").fill("set-model");
  await expect(page.locator("#region-bound")).toHaveValue("服务端共享值");
  await expect(page.locator("#region-outside")).toHaveValue("服务端共享值");
  expect(errors).toEqual([]);
});

test("late component resources are ready before the new region becomes interactive", async ({
  page,
}) => {
  const requested: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  page.on("request", (request) => requested.push(request.url()));
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(requested.some((url) => url.includes("/checkbox-"))).toBe(false);
  await page.locator("#region-request").fill("lazy");
  await expect(page.locator("#region-lazy")).toBeVisible();
  await page.locator("#region-lazy").check();
  await expect(page.locator("#region-lazy")).toBeChecked();
  expect(requested.some((url) => url.includes("/checkbox-"))).toBe(true);
  await expect(page.locator("#region-lazy-root .ant-checkbox")).toHaveCSS(
    "background-color",
    "rgb(64, 150, 255)",
  );
  await page.mouse.move(0, 0);
  await expect(page.locator("#region-lazy-root .ant-checkbox")).toHaveCSS(
    "background-color",
    "rgb(22, 119, 255)",
  );
  expect(errors).toEqual([]);
});

test("new edits and text selection survive resource and response waiting", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let ready = false;
  await page.route("**/actions/region", async (route) => {
    const response = await route.fetch();
    ready = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-request").fill("1");
  await expect.poll(() => ready).toBe(true);
  await page.locator("#region-edit").fill("latest draft");
  await page
    .locator("#region-edit")
    .evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 7, "backward"));
  release?.();
  await expect(page.locator("#region-label")).toHaveText("当前版本：1");
  await expect(page.locator("#region-edit")).toHaveValue("latest draft");
  await expect(page.locator("#region-edit")).toBeFocused();
  expect(
    await page
      .locator("#region-edit")
      .evaluate((node) => [
        (node as HTMLInputElement).selectionStart,
        (node as HTMLInputElement).selectionEnd,
        (node as HTMLInputElement).selectionDirection,
      ]),
  ).toEqual([2, 7, "backward"]);
});

test("failed mount rolls back DOM, local state, models, feedback and working listeners", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-edit").fill("draft before failure");
  await page.locator("#region-feedback").click();
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("区域消息");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "region-edit" &&
        this.closest('[data-region-generation="fail"]')
      )
        throw new Error("injected mount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#region-request").fill("fail");
  await expect.poll(() => errors.join(" ")).toContain("injected mount failure");
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
  await expect(page.locator("#region-editor")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#region-edit")).toHaveValue("draft before failure");
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("区域消息");
  await page.locator("#region-bound").fill("listeners restored");
  await expect(page.locator("#region-outside")).toHaveValue("listeners restored");
  await page.locator("#region-request").fill("2");
  await expect(page.locator("#region-label")).toHaveText("当前版本：2");
  await expect(page.locator("#region-edit")).toHaveValue("draft before failure");
  expect(await page.locator('[data-antgo-message-key][role="alert"]').count()).toBe(0);
});

test("resource failure preserves the old region and reports a real error", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.route("**/checkbox-*.css", (route) => route.abort("failed"));
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-edit").fill("keep me");
  await page.locator("#region-request").fill("lazy");
  await expect.poll(() => errors.join(" ")).toContain("stylesheet failed to load");
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
  await expect(page.locator("#region-editor")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#region-edit")).toHaveValue("keep me");
  await expect(page.locator("#region-lazy")).toHaveCount(0);
});

test("parent replacement invalidates a pending nested-region response", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let ready = false;
  let finished = false;
  await page.route("**/actions/child", async (route) => {
    const response = await route.fetch();
    ready = true;
    await gate;
    await route.fulfill({ response });
    finished = true;
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#child-request").fill("stale");
  await expect.poll(() => ready).toBe(true);
  await page.locator("#region-request").fill("parent-new");
  await expect(page.locator("#region-label")).toHaveText("当前版本：parent-new");
  await expect(page.locator("#region-child")).toHaveAttribute("data-antgo-revision", "2");
  release?.();
  await expect.poll(() => finished).toBe(true);
  await expect(page.locator("#child-label")).toHaveText("子区域版本：initial");
  await page.unroute("**/actions/child");
  await page.locator("#child-request").fill("fresh");
  await expect(page.locator("#child-label")).toHaveText("子区域版本：fresh");
  await expect(page.locator("#region-child")).toHaveAttribute("data-antgo-revision", "3");
});

test("edits made while a new stylesheet loads are preserved when the transaction commits", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let loading = false;
  await page.route("**/checkbox-*.css", async (route) => {
    loading = true;
    await gate;
    await route.continue();
  });
  await page.route("**/actions/region", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    result.operations = [{ type: "model.set", target: "region-shared", data: "stale assignment" }];
    await route.fulfill({ response, json: result });
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-request").fill("lazy");
  await expect.poll(() => loading).toBe(true);
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
  await page.locator("#region-bound").fill("edited during load");
  await page.locator("#region-edit").fill("latest local draft");
  release?.();
  await expect(page.locator("#region-label")).toHaveText("当前版本：lazy");
  await expect(page.locator("#region-bound")).toHaveValue("edited during load");
  await expect(page.locator("#region-outside")).toHaveValue("edited during load");
  await expect(page.locator("#region-edit")).toHaveValue("latest local draft");
  await expect(page.locator("#region-edit")).toBeFocused();
});

test("overlapping fragments are rejected before any DOM is replaced", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.route("**/actions/region", async (route) => {
    const request = route.request().postDataJSON();
    const response = await route.fetch();
    const result = await response.json();
    result.fragments.push({
      region: "region-child",
      previous: request.regions["region-child"],
      revision: request.regions["region-child"] + 1,
      html: "<p>must not apply</p>",
      themes: [],
      models: [],
      reset: false,
    });
    await route.fulfill({ response, json: result });
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-edit").fill("preserved");
  await page.locator("#region-request").fill("1");
  await expect.poll(() => errors.join(" ")).toContain("overlapping Region replacements");
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
  await expect(page.locator("#region-editor")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#region-edit")).toHaveValue("preserved");
});

test("a resource fingerprint mismatch keeps the existing UI", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.route("**/actions/region", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    const resource = result.resources.find((resource: { js: unknown[] }) => resource.js.length > 0);
    resource.js[0].sha256 = "0".repeat(64);
    await route.fulfill({ response, json: result });
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-request").fill("lazy");
  await expect.poll(() => errors.join(" ")).toContain("checksum mismatch");
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
  await expect(page.locator("#region-lazy")).toHaveCount(0);
});

test("host destroy/mount invalidates requests from the previous region generation", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let complete = false;
  await page.route("**/actions/region", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
    complete = true;
  });
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#region-request").fill("stale");
  await expect.poll(() => waiting).toBe(true);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    const region = document.getElementById("region-editor");
    if (!script || !region) throw new Error("missing runtime or region");
    const runtime = await import(script.src);
    runtime.destroy(region);
    const content = region.innerHTML;
    region.innerHTML = content;
    await runtime.mount(region);
  });
  release?.();
  await expect.poll(() => complete).toBe(true);
  await expect(page.locator("#region-label")).toHaveText("当前版本：initial");
  await page.unroute("**/actions/region");
  await page.locator("#region-request").fill("fresh");
  await expect(page.locator("#region-label")).toHaveText("当前版本：fresh");
});
