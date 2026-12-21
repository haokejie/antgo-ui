import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Page } from "../../tools/web/testing";
import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

async function open(page: Page) {
  await page.goto("/components/form?fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function valid(page: Page) {
  await page.locator("#profile-name").fill("张三丰");
  await page.locator("#profile-email").fill("go@example.com");
  await page.locator("#profile-password").fill("secret123");
  await page.locator("#profile-confirm").fill("secret123");
  await page.locator("#profile-agree").check();
}
function item(page: Page, id: string) {
  return page.locator(`[data-antgo-form-item]:has(#${id})`);
}

test("Form owns missing values without populating them and submits typed failures", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  const config = await page.locator("#antgo-config").textContent();
  const model = JSON.parse(config ?? "").models.find(
    (value: { name: string }) => value.name === "form-profile-form",
  );
  expect(model.initial).toEqual({});
  await expect(page.locator("#profile-name")).toHaveValue("");
  await expect(page.locator("#profile-agree")).not.toBeChecked();
  const request = page.waitForRequest("**/actions/form-failed");
  await page.locator("#profile-submit").click();
  const failure = (await request).postDataJSON().data;
  expect(failure.values).toEqual({});
  expect(failure.outOfDate).toBe(false);
  expect(failure.errorFields.map((field: { name: string[] }) => field.name)).toEqual([
    ["name"],
    ["email"],
    ["password"],
    ["confirm"],
    ["agree"],
  ]);
  await expect(item(page, "profile-name").getByRole("alert")).toHaveText("请输入姓名");
  await expect(page.locator("#profile-name")).toHaveAttribute("aria-invalid", "true");
  expect(errors).toEqual([]);
});

test("Form validates blur, dependencies, warningOnly and synchronous normalization @smoke", async ({
  page,
}) => {
  await open(page);
  await page.locator("#profile-name").fill("  阿明  ");
  await expect(page.locator("#profile-name")).toHaveValue("阿明");
  await expect(page.locator("#profile-mirror")).toHaveValue("阿明");
  await expect(item(page, "profile-name")).toHaveAttribute("data-antgo-status", "warning");
  await page.locator("#profile-email").fill("invalid");
  await expect(item(page, "profile-email").getByRole("alert")).toBeHidden();
  await page.locator("#profile-password").fill("secret123");
  await expect(item(page, "profile-email").getByRole("alert")).toHaveText("请输入有效邮箱");
  await page.locator("#profile-email").fill("valid@example.com");
  await page.locator("#profile-confirm").fill("secret123");
  await expect(item(page, "profile-confirm").getByRole("alert")).toBeHidden();
  await page.locator("#profile-password").fill("new-secret");
  await expect(item(page, "profile-confirm").getByRole("alert")).toHaveText("两次密码不一致");
  await page.locator("#profile-confirm").fill("new-secret");
  await page.locator("#profile-agree").check();
  const request = page.waitForRequest("**/actions/form-finish");
  await page.locator("#profile-submit-ref").click();
  expect((await request).postDataJSON().data.values).toEqual({
    name: "阿明",
    email: "valid@example.com",
    password: "new-secret",
    confirm: "new-secret",
    agree: true,
  });
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("表单已提交");
});

test("Form reset restores initial data, clears metadata and remounts owned controls", async ({
  page,
}) => {
  await open(page);
  await valid(page);
  const previous = await page.locator("#profile-name").elementHandle();
  await page.locator("#profile-reset-ref").click();
  await expect(page.locator("#profile-name")).toHaveValue("");
  await expect(page.locator("#profile-mirror")).toHaveValue("");
  await expect(page.locator("#profile-agree")).not.toBeChecked();
  expect(await previous?.evaluate((node) => node.isConnected)).toBe(false);
  await page.locator("#profile-submit").click();
  await expect(item(page, "profile-name").getByRole("alert")).toBeVisible();
  await page.locator("#profile-reset").click();
  await expect(item(page, "profile-name").getByRole("alert")).toBeHidden();
  await expect(page.locator("#profile-name")).not.toHaveAttribute("aria-invalid");
  await page.locator("#initial-name").fill("changed");
  await page.locator("#initial-agree").check();
  await page.locator("#initial-reset").click();
  await expect(page.locator("#initial-name")).toHaveValue("初始姓名");
  await expect(page.locator("#initial-agree")).not.toBeChecked();
});

test("Form model patches compose and preserve siblings; invalid groups do not reset fields", async ({
  page,
}) => {
  await open(page);
  await page.locator("#profile-password").fill("untouched");
  await page.locator("#profile-set").click();
  await expect(page.locator("#profile-name")).toHaveValue("Go 声明的姓名");
  await expect(page.locator("#profile-mirror")).toHaveValue("Go 声明的姓名");
  await expect(page.locator("#profile-email")).toHaveValue("go@example.com");
  await expect(page.locator("#profile-password")).toHaveValue("untouched");
  await page.route("**/actions/form-failed", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.operations = [
      { type: "form.reset", target: "profile-form", data: null },
      {
        type: "model.patch",
        target: "form-profile-form",
        data: { path: ["password"], value: true, merge: false },
      },
    ];
    await route.fulfill({ response, json: data });
  });
  await page.evaluate(() =>
    document.addEventListener(
      "antgo:error",
      () => {
        document.documentElement.dataset.formError = "true";
      },
      { once: true },
    ),
  );
  await page.locator("#profile-submit").click();
  await expect(page.locator("html")).toHaveAttribute("data-form-error", "true");
  await expect(page.locator("#profile-name")).toHaveValue("Go 声明的姓名");
  await expect(item(page, "profile-confirm").getByRole("alert")).toBeVisible();
});

test("Form preserves null and explicit empty values, with scoped locale messages", async ({
  page,
}) => {
  await open(page);
  const request = page.waitForRequest("**/actions/form-finish");
  await page.locator("#initial-submit").click();
  expect((await request).postDataJSON().data.values).toEqual({
    name: "初始姓名",
    nickname: null,
    agree: false,
  });
  await page.locator("#initial-nickname").fill("a");
  await page.locator("#initial-nickname").fill("");
  const empty = page.waitForRequest("**/actions/form-finish");
  await page.locator("#initial-submit").click();
  expect((await empty).postDataJSON().data.values.nickname).toBe("");
  await page.locator("#initial-name").fill("");
  await expect(item(page, "initial-name").getByRole("alert")).toHaveText("Please enter Name");
});

test("Form values and errors survive whole-Form Region replacement and theme changes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await page.locator("#region-form-submit").click();
  await expect(item(page, "region-form-name").getByRole("alert")).toHaveText("区域姓名必填");
  const update = page.waitForResponse("**/actions/form-region");
  await page.locator("#form-region-version").fill("next");
  await update;
  await expect(page.locator("#form-editor")).toContainText("版本：next");
  await expect(item(page, "region-form-name").getByRole("alert")).toHaveText("区域姓名必填");
  await page.locator("#region-form-name").fill("区域值");
  await page.locator("#form-region-version").fill("again");
  await expect(page.locator("#form-editor")).toContainText("版本：again");
  await expect(page.locator("#region-form-name")).toHaveValue("区域值");
  await page.locator("#profile-name").fill("保留姓名");
  await page.locator("#profile-dark").click();
  await expect(page.locator("#profile-name")).toHaveValue("保留姓名");
  await expect(page.locator("#profile-mirror")).toHaveValue("保留姓名");
  expect(errors).toEqual([]);
});

test("Form validation, reset and theme styles work under strict nonce CSP", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#profile-submit").click();
  await expect(item(page, "profile-name").getByRole("alert")).toBeVisible();
  await page.locator("#profile-reset-ref").click();
  await valid(page);
  await page.locator("#profile-dark").click();
  const request = page.waitForRequest("**/actions/form-finish");
  await page.locator("#profile-submit").click();
  expect((await request).postDataJSON().data.values.name).toBe("张三丰");
  expect(errors).toEqual([]);
});

test("Form Region mount failure restores validation metadata and working fields", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await open(page);
  await page.locator("#region-form-submit").click();
  await expect(item(page, "region-form-name").getByRole("alert")).toHaveText("区域姓名必填");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "region-form-name" &&
        this.closest('[data-form-generation="fail"]')
      )
        throw new Error("injected Form field mount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#form-region-version").fill("fail");
  await expect.poll(() => errors.join(" ")).toContain("injected Form field mount failure");
  await expect(page.locator("#form-editor")).toContainText("版本：initial");
  await expect(item(page, "region-form-name").getByRole("alert")).toHaveText("区域姓名必填");
  await page.locator("#region-form-name").fill("监听已恢复");
  await expect(item(page, "region-form-name").getByRole("alert")).toBeHidden();
  await page.locator("#form-region-version").fill("success");
  await expect(page.locator("#form-editor")).toContainText("版本：success");
  await expect(page.locator("#region-form-name")).toHaveValue("监听已恢复");
});

test("the Form validation entry is loaded only by pages that use Form", async ({ page }) => {
  const manifest = JSON.parse(
    await readFile(
      path.resolve(__dirname, "../../internal/assets/antgo_assets/manifest.json"),
      "utf8",
    ),
  );
  const entry = manifest.resources.form.js.at(-1) as string;
  expect(entry).toBeTruthy();
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".js")) scripts.push(request.url());
  });
  // The runtime demo now includes a real order form. Use a page with
  // interactive inputs and no form as the negative control.
  await page.goto("/regions");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const resources = () =>
    page
      .locator("#antgo-config")
      .evaluate((node) => JSON.parse(node.textContent ?? "{}").resources);
  expect(await resources()).not.toContain("form");
  expect(scripts.some((url) => url.endsWith(`/${entry}`))).toBe(false);
  await open(page);
  expect(await resources()).toContain("form");
  expect(scripts.some((url) => url.endsWith(`/${entry}`))).toBe(true);
  await page.goto("/runtime");
  await expect(page.locator("#exact-form")).toBeVisible();
  expect(await resources()).toContain("form");
});

test("validateFirst runs errors before warnings and stops before warning validation", async ({
  page,
}) => {
  await open(page);
  // Use the same wire rule data emitted by ItemProps, with deliberately reversed declaration order.
  await item(page, "profile-name").evaluate((node) => {
    const element = node as HTMLElement;
    const config = JSON.parse(element.dataset.antgoFormItem ?? "");
    config.validationOrder = "first";
    config.rules = [
      { required: true, warningOnly: true, message: "警告规则" },
      { required: true, message: "错误规则" },
    ];
    element.dataset.antgoFormItem = JSON.stringify(config);
  });
  await page.locator("#profile-name").fill("value");
  await page.locator("#profile-name").fill("");
  await expect(item(page, "profile-name").getByRole("alert")).toHaveText("错误规则");
  await expect(item(page, "profile-name")).toHaveAttribute("data-antgo-status", "error");
});

test("literal dot and prototype-named Form fields cannot bypass required validation", async ({
  page,
}) => {
  await open(page);
  await page.locator("#path-submit").click();
  await expect(item(page, "path-dot-name").getByRole("alert")).toHaveText("点号字段必填");
  await expect(item(page, "path-prototype-name").getByRole("alert")).toHaveText("原型同名字段必填");
  await page.locator("#path-dot-name").fill("dot value");
  await page.locator("#path-submit").click();
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveCount(0);
  await page.locator("#path-prototype-name").fill("safe own property");
  await page.locator("#path-submit").click();
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText(
    "路径字段校验通过",
  );
});

test("Showcase Form animates validation height without replacing unchanged alerts", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/form?example=form-demo-basic");
  const form = page.locator("#form-basic");
  const track = await form.evaluateHandle((node) => {
    const sizes = new Set<number>();
    function read() {
      sizes.add(node.getBoundingClientRect().height);
      frame = requestAnimationFrame(read);
    }
    let frame = requestAnimationFrame(read);
    return { sizes, stop: () => cancelAnimationFrame(frame) };
  });
  await form.locator("button[type=submit]").click();
  const alerts = form.getByRole("alert");
  await expect(alerts).toHaveCount(2);
  await expect.poll(() => track.evaluate(({ sizes }) => sizes.size)).toBeGreaterThan(2);
  await track.evaluate(({ stop }) => stop());
  await track.dispose();
  const password = await alerts.last().locator("div").elementHandle();
  await form.locator('input[type="text"]').first().fill("John");
  await expect(alerts).toHaveCount(1);
  expect(await password.evaluate((node) => node.isConnected)).toBe(true);
  await password.dispose();
  await healthy();
});

test("Showcase Form.List keeps the list height between the old and validated layouts", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/form?example=form-demo-dynamic-form-item");
  const region = page.locator("#form-list-passengers-editor");
  await region.getByRole("button", { name: "plus Add field", exact: true }).click();
  const alert = region.getByRole("alert");
  await expect(alert).toHaveText("At least 2 passengers");
  await expect
    .poll(() => region.evaluate((node) => node.getAnimations({ subtree: true }).length))
    .toBe(0);
  const samples = await region.evaluateHandle((node) => {
    const heights: number[] = [];
    let frame = 0;
    function sample() {
      heights.push(node.getBoundingClientRect().height);
      frame = requestAnimationFrame(sample);
    }
    sample();
    return () => {
      cancelAnimationFrame(frame);
      return heights;
    };
  });
  await region.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(region.getByRole("textbox")).toHaveCount(0);
  await expect(alert).toHaveText("At least 2 passengers");
  await expect
    .poll(() => region.evaluate((node) => node.getAnimations({ subtree: true }).length))
    .toBe(0);
  const heights = await samples.evaluate((stop) => stop());
  expect(new Set(heights).size).toBeGreaterThan(2);
  expect(Math.min(...heights)).toBe(heights.at(-1));
  expect(Math.max(...heights)).toBe(heights[0]);
  await samples.dispose();
  await healthy();
});
