import path from "node:path";
import { build, expect, test } from "../../tools/web/testing";

test("Form messages merge provider and locale templates with Item variables and escaped placeholders", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const message = (id: string) =>
    page.locator(`[data-antgo-form-item]:has(#${id})`).getByRole("alert");
  await page.locator("#messages-submit").click();
  await expect(message("messages-name")).toHaveText("表单 显示名 必填");
  await expect(message("messages-custom")).toHaveText(
    `显式 变量标签 / 附加变量 / \${label} / undefined`,
  );
  await page.locator("#messages-email").fill("invalid");
  await expect(message("messages-email")).toHaveText("局部 邮箱 邮箱格式");
  await page.locator("#messages-range").fill("a");
  await expect(message("messages-range")).toHaveText("父级 长度 至少 5 字");
  await page.locator("#messages-range").fill("123456789");
  await expect(message("messages-range")).toHaveText("表单 长度 至多 8 字");
  await page.locator("#messages-inherited-submit").click();
  await expect(message("messages-inherited-name")).toHaveText("父级 继承字段 必填");
  await page.locator("#messages-name").fill("<script>invalid()</script>");
  await expect(message("messages-name")).toBeHidden();
  expect(errors).toEqual([]);
});

test("pinned rc-form message variables preserve escaping and unknown variable semantics", async ({
  page,
}) => {
  const cases = [
    {
      rule: { required: true },
      value: "",
      messages: { required: `表单 \${label} 必填` },
      variables: { label: "显示名" },
    },
    {
      rule: { required: true, message: `显式 \${label} / \${another} / \\\${label} / \${missing}` },
      value: "",
      variables: { label: "变量标签", another: "附加变量" },
    },
    {
      rule: { min: 5 },
      value: "a",
      messages: { string: { min: `父级 \${label} 至少 \${min} 字` } },
      variables: { label: "长度" },
    },
  ];
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import {validateRules} from '@rc-component/form/es/utils/validateUtil.js';
 export async function probe() {
  const cases = ${JSON.stringify(cases)};
  return Promise.all(cases.map(async item => { const result=await validateRules(['name'],item.value,[item.rule],{validateMessages:item.messages},false,item.variables).catch(result=>result);return result.flatMap(item=>item.errors); }));
 }`,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "messageOracle",
    platform: "browser",
  });
  await page.goto("about:blank");
  const script = bundle.outputFiles[0];
  if (!script) throw new Error("missing oracle bundle");
  await page.addScriptTag({ content: script.text });
  const results = await page.evaluate(async () =>
    (
      globalThis as unknown as { messageOracle: { probe(): Promise<string[][]> } }
    ).messageOracle.probe(),
  );
  expect(results).toEqual([
    ["表单 显示名 必填"],
    [`显式 变量标签 / 附加变量 / \${label} / undefined`],
    ["父级 长度 至少 5 字"],
  ]);
});
