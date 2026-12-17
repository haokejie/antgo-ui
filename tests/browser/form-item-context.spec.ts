import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function change(page: Page, kind: "control" | "no-style", value: string) {
  const revision = Number(
    await page.locator(`#context-${kind}`).getAttribute("data-antgo-revision"),
  );
  await page.locator(`#context-${kind}-request`).fill(value);
  await expect(page.locator(`#context-${kind}`)).toHaveAttribute(
    "data-antgo-revision",
    String(revision + 1),
  );
}
function errors(page: Page) {
  const log: string[] = [];
  page.on("pageerror", (e) => log.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") log.push(m.text());
  });
  return log;
}

test("external styled and NoStyle context chains retain error and feedback ownership", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#context-shell").evaluate((node) => {
    (globalThis as unknown as { contextShell: Element }).contextShell = node;
  });
  await change(page, "no-style", "next");
  expect(
    await page
      .locator("#context-shell")
      .evaluate(
        (node) => node === (globalThis as unknown as { contextShell: Element }).contextShell,
      ),
  ).toBe(true);
  await expect(page.locator("#context-no-style #context-shell")).toHaveCount(0);
  await expect(page.locator("#context-no-style #context-middle")).toHaveCount(0);
  await page.locator("#context-name").fill("");
  await expect(page.locator("#context-shell-errors")).toHaveText("NoStyle 名称必填");
  await expect(page.locator("#context-name")).toHaveAttribute(
    "aria-describedby",
    "context-shell-errors",
  );
  await expect(page.locator("#context-name-root")).toHaveAttribute(
    "data-antgo-field-status",
    "error",
  );
  await expect(page.locator("#context-name-root [data-antgo-feedback-slot=warning]")).toBeVisible();
  await expect(page.locator("#context-name-root [data-antgo-feedback-slot=warning]")).toHaveText(
    "父图标",
  );
  await page.locator("#context-name").fill("fresh");
  await expect(page.locator("#context-shell-errors")).toBeHidden();
  expect(log).toEqual([]);
});

test("named Item control fragments retain the parent, label, binding and metadata", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#context-control-item").evaluate((node) => {
    (globalThis as unknown as { contextItem: Element }).contextItem = node;
  });
  await page.locator("#context-input").fill("");
  await expect(page.locator("#context-control-item-errors")).toHaveText("控件不能为空");
  await change(page, "control", "next");
  expect(
    await page
      .locator("#context-control-item")
      .evaluate((node) => node === (globalThis as unknown as { contextItem: Element }).contextItem),
  ).toBe(true);
  await expect(page.locator("#context-control #context-control-item")).toHaveCount(0);
  await expect(page.locator("#context-control-item-errors")).toHaveText("控件不能为空");
  await expect(page.locator("#context-input")).toHaveAttribute(
    "aria-labelledby",
    "context-control-item-label",
  );
  await expect(page.locator("#context-input")).toHaveAttribute(
    "aria-describedby",
    "context-control-item-errors",
  );
  await expect(page.locator("#context-input")).toHaveAttribute("aria-required", "true");
  await page.locator("#context-input").fill("next value");
  await page.locator("#context-submit").click();
  await expect(page.locator("#context-result")).toHaveValue(/"temporary":"next value"/);
  expect(log).toEqual([]);
});

test("control-only unmount and return apply Preserve while registration excludes absent controls", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#context-name").fill("retained");
  await page.locator("#context-input").fill("discarded");
  await change(page, "control", "none");
  await expect(page.locator("#context-input")).toHaveCount(0);
  await expect(page.locator("#context-control-item")).toBeVisible();
  await page.locator("#context-submit").click();
  await expect(page.locator("#context-result")).toHaveValue('{"values":{"name":"retained"}}');
  await change(page, "control", "return");
  await expect(page.locator("#context-input")).toHaveValue("不保留初值");
  await change(page, "no-style", "none");
  await page.locator("#context-submit").click();
  await expect(page.locator("#context-result")).toHaveValue(
    '{"values":{"temporary":"不保留初值"}}',
  );
  await change(page, "no-style", "return");
  await expect(page.locator("#context-name")).toHaveValue("retained");
  await page.locator("#context-reset").click();
  await expect(page.locator("#context-name")).toHaveValue("保留初值");
  expect(log).toEqual([]);
});

test("pending validation follows a replaced control without replacing its Item", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/actions/context-validate", async (route) => {
    if (JSON.stringify(route.request().postDataJSON().data.name) !== '["temporary"]')
      return route.continue();
    calls++;
    if (calls === 1) {
      const response = await route.fetch();
      await gate;
      const json = await response.json();
      json.validation.errors = ["obsolete"];
      await route.fulfill({ response, json });
    } else await route.continue();
  });
  await open(page);
  await page.locator("#context-input").fill("pending");
  await expect.poll(() => calls).toBe(1);
  await change(page, "control", "next");
  await expect.poll(() => calls).toBe(2);
  await expect(page.locator("#context-control-item")).not.toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  release();
  await expect(page.locator("#context-control-item-errors")).toBeHidden();
  await expect(page.locator("#context-input")).toHaveValue("pending");
});

test("an unmounted pending control remains unregistered after host Form destroy and mount", async ({
  page,
}) => {
  const log = errors(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let completed = false;
  await page.route("**/actions/context-validate", async (route) => {
    if (JSON.stringify(route.request().postDataJSON().data.name) !== '["temporary"]' || waiting)
      return route.continue();
    const response = await route.fetch();
    waiting = true;
    await gate;
    const json = await response.json();
    json.validation.errors = ["removed control response"];
    await route.fulfill({ response, json });
    completed = true;
  });
  await open(page);
  await page.locator("#context-input").fill("pending removal");
  await expect.poll(() => waiting).toBe(true);
  await change(page, "control", "none");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    const form = document.getElementById("context-form");
    if (!script || !form) throw Error("missing runtime or Form");
    const runtime = await import(script.src);
    runtime.destroy(form);
    await runtime.mount(form);
  });
  await expect(page.locator("#context-input")).toHaveCount(0);
  await page.locator("#context-submit").click();
  await expect(page.locator("#context-result")).toHaveValue('{"values":{"name":"保留初值"}}');
  release();
  await expect.poll(() => completed).toBe(true);
  await expect(page.locator("#context-control-item-errors")).toBeHidden();
  await change(page, "control", "return");
  await expect(page.locator("#context-input")).toHaveValue("不保留初值");
  await page.locator("#context-input").fill("live after remount");
  await page.locator("#context-submit").click();
  await expect(page.locator("#context-result")).toHaveValue(/"temporary":"live after remount"/);
  expect(log).toEqual([]);
});

test("control-only replacement preserves focus and backward selection", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route("**/actions/context-control", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
  });
  await open(page);
  await page.locator("#context-input").fill("selection text");
  await page.locator("#context-control-request").fill("next");
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#context-input").focus();
  await page
    .locator("#context-input")
    .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 5, "backward"));
  release();
  await expect(page.locator("#context-control")).toHaveAttribute("data-antgo-revision", "2");
  await expect(page.locator("#context-input")).toBeFocused();
  expect(
    await page.locator("#context-input").evaluate((node) => {
      const input = node as HTMLInputElement;
      return [input.selectionStart, input.selectionEnd, input.selectionDirection];
    }),
  ).toEqual([1, 5, "backward"]);
});

for (const entry of [
  { kind: "control", value: "mismatch", error: "ItemContent parent configuration mismatch" },
  { kind: "control", value: "new-id", error: "ItemContent field configuration mismatch" },
  { kind: "no-style", value: "mismatch", error: "ItemContent parent configuration mismatch" },
  { kind: "no-style", value: "missing-middle", error: "invalid status parent" },
  { kind: "no-style", value: "foreign", error: "outside its parent boundary" },
] as const)
  test(`reject ${entry.kind} ${entry.value} with complete rollback`, async ({ page }) => {
    const log = errors(page);
    await open(page);
    await page.locator("#context-input").fill("preserved");
    await page.locator(`#context-${entry.kind}-request`).fill(entry.value);
    await expect.poll(() => log.join(" ")).toContain(entry.error);
    await expect(page.locator(`#context-${entry.kind}`)).toHaveAttribute(
      "data-antgo-revision",
      "1",
    );
    await expect(page.locator("#context-input")).toHaveValue("preserved");
    await change(page, entry.kind, "retry");
    await page.locator("#context-submit").click();
    await expect(page.locator("#context-result")).toHaveValue(/"temporary":"preserved"/);
  });

test("a server-rejected second value control leaves the original control usable", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#context-control-request").fill("multiple");
  await expect.poll(() => log.join(" ")).toContain("500");
  await expect(page.locator("#context-control")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#context-input")).toHaveValue("不保留初值");
  await change(page, "control", "retry");
  await page.locator("#context-input").fill("working");
  await page.locator("#context-submit").click();
  await expect(page.locator("#context-result")).toHaveValue(/"temporary":"working"/);
});

test("failed control mount restores the original Item, errors and field event ownership", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#context-input").fill("");
  await expect(page.locator("#context-control-item-errors")).toHaveText("控件不能为空");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "context-input" &&
        this.dataset.contextVersion === "fail"
      )
        throw Error("injected control mount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#context-control-request").fill("fail");
  await expect.poll(() => log.join(" ")).toContain("injected control mount failure");
  await expect(page.locator("#context-control-item-errors")).toHaveText("控件不能为空");
  await expect(page.locator("#context-control")).toHaveAttribute("data-antgo-revision", "1");
  await change(page, "control", "retry");
  await page.locator("#context-input").fill("recovered");
  await expect(page.locator("#context-control-item-errors")).toBeHidden();
});

for (const theme of ["default", "dark", "compact"])
  test(`Item parent contexts render in ${theme} on desktop and touch`, async ({ browser }) => {
    for (const touch of [false, true]) {
      const context = await browser.newContext({
        viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
        hasTouch: touch,
        isMobile: touch,
      });
      const page = await context.newPage();
      const log = errors(page);
      await open(page);
      await expect(page).toHaveTitle(/Form/);
      await page.locator(`#context-${theme}`).click();
      await change(page, "no-style", "next");
      await change(page, "control", "next");
      await page.locator("#context-name").fill("");
      await page.locator("#context-input").fill("");
      await expect(page.locator("#context-shell-errors")).toHaveText("NoStyle 名称必填");
      await expect(page.locator("#context-control-item-errors")).toHaveText("控件不能为空");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await mkdir("/tmp/antgo-ui-qa/phase30", { recursive: true });
      await page.locator("#context-panel").screenshot({
        path: `/tmp/antgo-ui-qa/phase30/${touch ? "touch" : "desktop"}-${theme}.png`,
        animations: "disabled",
      });
      expect(log).toEqual([]);
      await context.close();
    }
  });
