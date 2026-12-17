import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function version(page: Page, value: string) {
  await page.locator("#items-request").fill(value);
  if (value === "none") await expect(page.locator("#items-editor")).toHaveText("局部字段已移除");
  else await expect(page.locator("#items-version-label")).toHaveText(`字段版本：${value}`);
}

test("Item fragments keep the Form and outside controls, values, metadata and NoStyle bindings", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await open(page);
  await page.locator("#items-form").evaluate((node) => {
    (globalThis as unknown as { itemsOriginal: Element }).itemsOriginal = node;
  });
  await page.locator("#items-outside").fill("outside edit");
  await page.locator("#items-name").fill("edited");
  await page.locator("#items-flag").check();
  await version(page, "next");
  expect(
    await page
      .locator("#items-form")
      .evaluate(
        (node) => node === (globalThis as unknown as { itemsOriginal: Element }).itemsOriginal,
      ),
  ).toBe(true);
  await expect(page.locator("#items-outside")).toHaveValue("outside edit");
  await expect(page.locator("#items-name")).toHaveValue("edited");
  await expect(page.locator("#items-flag")).toBeChecked();
  await expect(page.locator("#items-editor form")).toHaveCount(0);
  await page.locator("#items-submit").click();
  await expect(page.locator("#items-result")).toHaveValue(/"outside":"outside edit"/);
  await expect(page.locator("#items-result")).toHaveValue(/"flag":true/);
  await page.locator("#items-reset").click();
  await expect(page.locator("#items-name")).toHaveValue("字段初值");
  await expect(page.locator("#items-outside")).toHaveValue("外部初值");
  await expect(page.locator("#items-flag")).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("partial unregister preserves retained values and resets Preserve=false without submitting removed fields", async ({
  page,
}) => {
  await open(page);
  await page.locator("#items-name").fill("retained");
  await page.locator("#items-ephemeral").fill("discarded");
  await version(page, "none");
  await page.locator("#items-submit").click();
  await expect(page.locator("#items-result")).toHaveValue('{"values":{"outside":"外部初值"}}');
  await version(page, "return");
  await expect(page.locator("#items-name")).toHaveValue("retained");
  await expect(page.locator("#items-ephemeral")).toHaveValue("短期初值");
});

test("stable partial replacement restores focus and selection", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route("**/actions/items-version", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
  });
  await open(page);
  await page.locator("#items-name").fill("focus selection");
  await page.locator("#items-request").fill("next");
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#items-name").focus();
  await page
    .locator("#items-name")
    .evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 6, "backward"));
  release();
  await expect(page.locator("#items-version-label")).toHaveText("字段版本：next");
  await expect(page.locator("#items-name")).toBeFocused();
  expect(
    await page.locator("#items-name").evaluate((node) => {
      const n = node as HTMLInputElement;
      return [n.selectionStart, n.selectionEnd, n.selectionDirection];
    }),
  ).toEqual([2, 6, "backward"]);
});

test("renaming a stable Item clears metadata belonging to the old field", async ({ page }) => {
  await open(page);
  await page.locator("#items-name").fill("");
  await expect(page.locator("#items-name-item-errors")).toHaveText("名称不能为空");
  await version(page, "switch");
  await expect(page.locator("#items-name")).toHaveValue("短期初值");
  await expect(page.locator("#items-name-item-errors")).toBeHidden();
});

test("new rules replace old errors after a partial update", async ({ page }) => {
  await open(page);
  await page.locator("#items-name").fill("");
  await expect(page.locator("#items-name-item-errors")).toHaveText("名称不能为空");
  await version(page, "new-rule");
  await expect(page.locator("#items-name-item-errors")).toHaveText("更新后的必填规则");
});

test("pending field validation is restarted against the new Item and rejects the old response", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let calls = 0;
  await page.route("**/actions/items-validate", async (route) => {
    calls++;
    if (calls === 1) {
      const response = await route.fetch();
      waiting = true;
      await gate;
      const json = await response.json();
      json.validation.errors = ["旧字段响应"];
      await route.fulfill({ response, json });
    } else await route.continue();
  });
  await open(page);
  await page.locator("#items-name").fill("pending");
  await expect.poll(() => waiting).toBe(true);
  await version(page, "next");
  await expect.poll(() => calls).toBeGreaterThan(1);
  await expect(page.locator("#items-name-item")).not.toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  release();
  await expect(page.locator("#items-name-item-errors")).toBeHidden();
  await page.locator("#items-submit").click();
  await expect(page.locator("#items-result")).toHaveValue(/"name":"pending"/);
});

test("outside pending validation survives a successful partial replacement and resumes after rollback", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/actions/items-validate", async (route) => {
    const request = route.request().postDataJSON();
    if (JSON.stringify(request.data.name) !== '["outside"]') return route.continue();
    calls++;
    if (calls === 1) {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    } else await route.continue();
  });
  await open(page);
  await page.locator("#items-outside").fill("outside pending");
  await expect.poll(() => calls).toBe(1);
  await version(page, "next");
  expect(calls).toBe(1);
  await expect(page.locator("#items-outside-item")).toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  await page.locator("#items-request").fill("duplicate");
  await expect.poll(() => errors.join(" ")).toContain("duplicate field");
  await expect.poll(() => calls).toBe(2);
  await expect(page.locator("#items-outside-item")).not.toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  release();
  await expect(page.locator("#items-outside")).toHaveValue("outside pending");
  await expect(page.locator("#items-version-label")).toHaveText("字段版本：next");
});

for (const value of ["mismatch", "duplicate"])
  test(`invalid ${value} Item fragments roll back the whole replacement`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await open(page);
    await page.locator("#items-name").fill("keep me");
    await page.locator("#items-request").fill(value);
    await expect
      .poll(() => errors.join(" "))
      .toContain(value === "mismatch" ? "Items configuration disagrees" : "duplicate field");
    await expect(page.locator("#items-version-label")).toHaveText("字段版本：initial");
    await expect(page.locator("#items-editor")).toHaveAttribute("data-antgo-revision", "1");
    await expect(page.locator("#items-name")).toHaveValue("keep me");
    await version(page, "recovered");
    await page.locator("#items-name").fill("working");
    await page.locator("#items-submit").click();
    await expect(page.locator("#items-result")).toHaveValue(/"name":"working"/);
  });

test("failed partial mount restores controls, errors, and subsequent validation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await open(page);
  await page.locator("#items-name").fill("");
  await expect(page.locator("#items-name-item-errors")).toHaveText("名称不能为空");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "items-name" &&
        this.dataset.itemsVersion === "fail"
      )
        throw Error("injected partial mount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#items-request").fill("fail");
  await expect.poll(() => errors.join(" ")).toContain("injected partial mount failure");
  await expect(page.locator("#items-version-label")).toHaveText("字段版本：initial");
  await expect(page.locator("#items-name-item-errors")).toHaveText("名称不能为空");
  await version(page, "retry");
  await page.locator("#items-name").fill("recovered");
  await expect(page.locator("#items-name-item-errors")).toBeHidden();
});

for (const theme of ["default", "dark", "compact"])
  test(`Item fragments render on desktop and touch in ${theme}`, async ({ browser }) => {
    for (const touch of [false, true]) {
      const context = await browser.newContext({
        viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
        hasTouch: touch,
        isMobile: touch,
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await open(page);
      await expect(page).toHaveTitle(/Form/);
      await page.locator(`#items-${theme}`).click();
      await version(page, "next");
      await page.locator("#items-name").fill("");
      await expect(page.locator("#items-name-item-errors")).toHaveText("名称不能为空");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await mkdir("/tmp/antgo-ui-qa/phase29", { recursive: true });
      await page.locator("#items-panel").screenshot({
        path: `/tmp/antgo-ui-qa/phase29/${touch ? "touch" : "desktop"}-${theme}.png`,
        animations: "disabled",
      });
      expect(errors).toEqual([]);
      await context.close();
    }
  });
