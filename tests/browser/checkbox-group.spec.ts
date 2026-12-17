import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/checkbox?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
const option = (page: Page, group: string, value: string) =>
  page.locator(`#${group} input[value="${value}"]`);

test("Checkbox.Group SSR renders typed selection and custom child content before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/checkbox?fixtures=1");
  await expect(page).toHaveTitle("Checkbox 多选框 · AntGo UI");
  await expect(page.locator("main")).toContainText("GroupProps[T]");
  await expect(option(page, "group-number", "2")).toBeChecked();
  await expect(option(page, "group-bool", "false")).toBeChecked();
  await expect(page.locator("#group-children")).toContainText("自定义子项 B");
  await expect(option(page, "group-disabled", "disabled")).toBeDisabled();
  await expect(option(page, "group-disabled", "enabled")).toBeEnabled();
  await context.close();
});

test("numeric groups share one model and emit numbers in registered option order", async ({
  page,
}) => {
  await open(page);
  await option(page, "group-number", "3").check();
  await expect(page.locator("#group-reply")).toHaveValue("[2,3]");
  await option(page, "group-number", "1").check();
  await expect(page.locator("#group-reply")).toHaveValue("[1,2,3]");
  await expect(page.locator("#group-mirror input:checked")).toHaveCount(3);
  await option(page, "group-mirror", "2").uncheck();
  await expect(option(page, "group-number", "2")).not.toBeChecked();
  await expect(page.locator("#group-number input:checked")).toHaveCount(2);
});

test("uncontrolled, static, boolean and child groups preserve ownership and disabled overrides", async ({
  page,
}) => {
  await open(page);
  await option(page, "group-options", "ts").check();
  await expect(page.locator("#group-reply")).toHaveValue('["ts"]');
  await option(page, "group-options", "go").check();
  await expect(page.locator("#group-reply")).toHaveValue('["go","ts"]');
  await expect(page.locator("#group-choice-reply")).toHaveValue("go:true");
  // Static controlled values report a proposal and stay controlled.
  await option(page, "group-static", "1").click();
  await expect(option(page, "group-static", "1")).not.toBeChecked();
  await expect(option(page, "group-static", "2")).toBeChecked();
  await option(page, "group-bool", "true").check();
  await expect(page.locator("#group-bool input:checked")).toHaveCount(2);
  await option(page, "group-children", "custom-b").check();
  await option(page, "group-children", "custom-a").check();
  await expect(page.locator("#group-reply")).toHaveValue('["custom-a","custom-b"]');
  await expect(page.locator("#group-skip")).toBeChecked();
  await page.locator("#group-skip").uncheck();
  await expect(page.locator("#group-reply")).toHaveValue('["custom-a","custom-b"]');
  await option(page, "group-disabled", "enabled").check();
  await expect(option(page, "group-disabled", "enabled")).toBeChecked();
});

test("unregistered children are filtered from events and remount restores their current membership", async ({
  page,
}) => {
  await open(page);
  await option(page, "group-options", "go").check();
  const mount = async (active: boolean) =>
    option(page, "group-options", "go").evaluate(async (input, active) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const label = input.closest("label");
      if (!script?.src || !label) throw new Error("runtime or choice missing");
      const runtime = await import(script.src);
      if (active) await runtime.mount(label);
      else runtime.destroy(label);
    }, active);
  await mount(false);
  await option(page, "group-options", "ts").check();
  await expect(page.locator("#group-reply")).toHaveValue('["ts"]');
  await mount(true);
  await expect(option(page, "group-options", "go")).toBeChecked();
  await option(page, "group-options", "ts").uncheck();
  await expect(page.locator("#group-reply")).toHaveValue('["go"]');
});

test("stable Region groups preserve values through option changes and new controlled configuration wins", async ({
  page,
}) => {
  await open(page);
  await option(page, "group-region", "a").check();
  await page.locator("#group-update").fill("remove");
  await expect(option(page, "group-region", "b")).toHaveCount(0);
  await expect(option(page, "group-region", "a")).toBeChecked();
  await page.locator("#group-update").fill("show");
  await expect(option(page, "group-region", "b")).toBeChecked();
  await page.locator("#group-update").fill("controlled");
  await expect(option(page, "group-region", "b")).not.toBeChecked();
  await expect(option(page, "group-region", "a")).toBeChecked();
  await page.locator("#group-update").fill("kind");
  await expect(option(page, "group-kind-root", "b")).toBeChecked();
  await page.locator("#group-update").fill("single");
  await expect(page.locator("#group-kind")).not.toBeChecked();
  await page.locator("#group-update").fill("kind");
  await expect(option(page, "group-kind-root", "b")).toBeChecked();
});

test("Checkbox.Group keyboard, touch and theme states render without overflow or console errors", async ({
  browser,
}) => {
  await mkdir("/tmp/antgo-ui-qa/phase20", { recursive: true });
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await open(page);
    await expect(option(page, "group-options", "ts")).toHaveCSS("opacity", "0");
    await option(page, "group-options", "go").focus();
    await page.keyboard.press("Space");
    await expect(option(page, "group-options", "go")).toBeChecked();
    for (const theme of ["default", "dark", "compact"]) {
      await page.locator(`#groups-${theme}`).click();
      await expect(option(page, "group-options", "go")).toBeChecked();
      await expect(option(page, "group-options", "ts").locator("..")).toHaveCSS(
        "background-color",
        theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)",
      );
      await page.locator("#checkbox-groups").screenshot({
        path: `/tmp/antgo-ui-qa/phase20/${mobile ? "touch" : "desktop"}-${theme}.png`,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
    await context.close();
  }
});

test("mixed Group preserves separate number, string and boolean selection through model writes", async ({
  page,
}) => {
  await open(page);
  const number = page.locator("#mixed-number"),
    text = page.locator("#mixed-string"),
    flag = page.locator("#mixed-bool");
  await expect(number).toBeChecked();
  await expect(text).not.toBeChecked();
  await expect(flag).toBeChecked();
  await text.check();
  await number.uncheck();
  await expect(text).toBeChecked();
  await expect(flag).toBeChecked();
  await flag.uncheck();
  await number.check();
  await expect(text).toBeChecked();
  await expect(flag).not.toBeChecked();
});

test("Showcase Checkbox check-all keeps keyboard focus across consecutive Space presses", async ({
  page,
}) => {
  await page.goto("/components/checkbox?csp=strict&example=checkbox-demo-check-all");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const stage = page.locator("#checkbox-demo-check-all .demo-stage");
  const all = stage.getByRole("checkbox", { name: "Check all" });
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  await expect(all).toHaveJSProperty("indeterminate", true);
  const selected = stage.locator("input[type=checkbox]:checked");
  await all.focus();
  for (const count of [4, 0]) {
    await page.keyboard.press("Space");
    await expect(selected).toHaveCount(count);
    await expect(all).toBeFocused();
    await expect(all).toHaveJSProperty("indeterminate", false);
  }
  await stage.getByRole("checkbox", { name: "Apple" }).check();
  await expect(all).toHaveJSProperty("indeterminate", true);
  expect(posts).toEqual([]);
});
