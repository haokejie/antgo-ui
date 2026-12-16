import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("Mentions Count applies grapheme clipping after composition and preserves suggestion insertion", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  await page.goto("/components/mentions?audit=mentions&profile=count&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const field = page.locator("#mn-count"),
    wrapper = page.locator("#mn-count-root .rc-textarea-affix-wrapper"),
    count = wrapper.locator(".rc-textarea-data-count");
  await expect(field).toHaveValue("abcde");
  await expect(wrapper).toHaveClass(/rc-textarea-out-of-range/);
  await expect(wrapper).toHaveAttribute("data-count", "5 / 3");
  await field.fill("a👩‍💻éxyz");
  await expect(field).toHaveValue("a👩‍💻é");
  await expect(count).toHaveText("3 / 3");
  await expect(wrapper).not.toHaveClass(/rc-textarea-out-of-range/);
  await field.evaluate((node) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    if (!setter) throw Error("missing textarea setter");
    node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    setter.call(node, "正在输入");
    node.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        data: "正在输入",
        isComposing: true,
        inputType: "insertCompositionText",
      }),
    );
  });
  await expect(field).toHaveValue("正在输入");
  await field.dispatchEvent("compositionend");
  await expect(field).toHaveValue("正在输");
  await field.fill("");
  await field.pressSequentially("@ali");
  await expect(page.locator(".ant-mentions-dropdown:visible")).toHaveCount(1);
  await field.press("Enter");
  await expect(field).toHaveValue("@alice ");
  await expect(count).toHaveText("7 / 3");
  await page.locator("#mn-count-root .ant-mentions-clear-icon").click();
  await expect(count).toHaveText("0 / 3");
  const warning = page.locator("#mn-warn");
  await warning.fill("123456");
  await expect(warning).toHaveValue("123456");
  await expect(page.locator("#mn-warn-root .rc-textarea-data-count strong")).toHaveText("6 / 3");
  expect(errors).toEqual([]);
});
