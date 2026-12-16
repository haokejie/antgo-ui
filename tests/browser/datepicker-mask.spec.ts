import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Field = ReturnType<Page["locator"]>;

async function open(page: Page, profile: "input" | "form") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const response = await page.goto(`/components/date-picker?masks=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}

async function paste(input: Field, text: string) {
  await input.evaluate((node, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", value);
    // Firefox drops the supplied DataTransfer from synthetic ClipboardEvents.
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: clipboardData });
    node.dispatchEvent(event);
  }, text);
}

async function selection(input: Field, span: [number, number]) {
  await expect
    .poll(() =>
      input.evaluate((node: HTMLInputElement) => [node.selectionStart, node.selectionEnd]),
    )
    .toEqual(span);
}

test("DatePicker MaskFormat matches pinned Ant Design for keyboard, paste and blur", async ({
  page,
  context,
}) => {
  const errors = await open(page, "input");
  const oracle = await context.newPage();
  const native = await build({
    stdin: {
      contents: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { DatePicker } from "antd";
        createRoot(document.getElementById("oracle")).render(
          React.createElement(DatePicker, { id: "oracle-date", format: { format: "YYYY-MM-DD", type: "mask" } }),
        );
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const bundle = native.outputFiles[0];
  if (!bundle) throw Error("DatePicker oracle bundle is missing");
  await oracle.setContent('<div id="oracle"></div>');
  await oracle.addScriptTag({ content: bundle.text });

  for (const input of [page.locator("#datepicker-mask-date"), oracle.locator("#oracle-date")]) {
    await expect(input).toHaveValue("");
    await input.focus();
    await expect(input).toHaveValue("YYYY-MM-DD");
    await selection(input, [0, 4]);

    await paste(input, "2026-11-12");
    await expect(input).toHaveValue("2026-11-12");
    await input.press("ArrowRight");
    await selection(input, [5, 7]);
    await input.press("ArrowUp");
    await expect(input).toHaveValue("2026-12-12");
    await input.press("ArrowRight");
    await selection(input, [8, 10]);
    await input.press("Backspace");
    await expect(input).toHaveValue("2026-12-DD");
    await input.press("1");
    await input.press("4");
    await expect(input).toHaveValue("2026-12-14");
    await input.press("Enter");
    await paste(input, "2026-02-31");
    await expect(input).toHaveValue("2026-12-14");
    await input.press("Delete");
    await expect(input).toHaveValue("2026-12-DD");
    await input.blur();
    await expect(input).toHaveValue("2026-12-14");
  }
  expect(errors).toEqual([]);
  await oracle.close();
});

test("DatePicker masked range submits one typed pair, survives Region refresh and resets", async ({
  page,
}) => {
  const errors = await open(page, "form");
  const start = page.locator("#datepicker-mask-form-period-start");
  const end = page.locator("#datepicker-mask-form-period-end");
  await expect(start).toHaveValue("2026/11/12");
  await expect(end).toHaveValue("2026/11/16");

  await start.click({ position: { x: 8, y: 10 } });
  await selection(start, [0, 4]);
  await start.press("ArrowRight");
  await start.press("ArrowRight");
  await selection(start, [8, 10]);
  await start.press("ArrowDown");
  await expect(start).toHaveValue("2026/11/11");
  await start.press("Enter");

  await end.focus();
  await selection(end, [0, 4]);
  await paste(end, "2026/11/18");
  await expect(end).toHaveValue("2026/11/18");
  await end.press("Enter");

  const submit = page.waitForResponse((response) =>
    response.url().endsWith("/actions/datepicker/mask/submit"),
  );
  await page.locator("#datepicker-mask-form-submit").click();
  expect((await submit).status()).toBe(200);
  await expect(page.locator("#datepicker-mask-form-output")).toHaveText(
    "Go 收到日期范围：[2026-11-11, 2026-11-18]",
  );

  await page.locator("#datepicker-mask-form-refresh").click();
  await expect(page.locator("#datepicker-mask-form-revision")).toHaveText("表单版本 2");
  await expect(start).toHaveValue("2026/11/11");
  await expect(end).toHaveValue("2026/11/18");

  await page.locator("#datepicker-mask-form-reset").click();
  await expect(start).toHaveValue("2026/11/12");
  await expect(end).toHaveValue("2026/11/16");
  expect(errors).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
});
