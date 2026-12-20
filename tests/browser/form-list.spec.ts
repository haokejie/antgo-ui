import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, test } from "../../tools/web/testing";

test("List reruns Go content and keeps stable keys, nested paths and complete values", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const demo = page.locator("#form-list");
  const rows = demo.locator("[data-list-key]");
  await expect(rows).toHaveCount(2);
  const first = await rows.first().getAttribute("data-list-key");
  await rows.first().getByLabel("成员 1").fill("编辑后的甲");
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.last()).toHaveAttribute("data-list-key", first as string);
  await expect(rows.last()).toContainText("Go 内容：编辑后的甲");
  await expect(rows.last().getByLabel("成员 2")).toHaveValue("编辑后的甲");
  await rows.last().getByRole("button", { name: "新增标签", exact: true }).click();
  await expect(rows.last().getByLabel("标签", { exact: true })).toHaveCount(2);
  await expect(rows.last().getByLabel("标签", { exact: true }).last()).toHaveValue("新标签");
  await demo.getByRole("button", { name: "插入首项", exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.last()).toHaveAttribute("data-list-key", first as string);
  await demo.getByRole("button", { name: "提交列表", exact: true }).click();
  await expect(page.locator("#list-reply")).not.toHaveValue("");
  await expect
    .poll(async () => JSON.parse(await page.locator("#list-reply").inputValue()))
    .toEqual({
      note: "列表外字段",
      members: [
        { name: "插入" },
        { name: "乙", tags: ["B"] },
        { name: "编辑后的甲", tags: ["A", "新标签"], private: "完整 List 值" },
      ],
    });
  await demo.getByRole("button", { name: "删除全部", exact: true }).click();
  await expect(rows).toHaveCount(0);
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await demo.getByRole("button", { name: "重置列表", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("甲");
  expect(errors).toEqual([]);
});

test("List errors, touched metadata and focus follow the row rather than its index", async ({
  page,
}) => {
  await page.goto("/components/form?fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const demo = page.locator("#form-list"),
    rows = demo.locator("[data-list-key]");
  await rows.first().getByLabel("成员 1").fill("");
  await expect(rows.first()).toContainText("请输入成员姓名");
  const id = await rows.first().getByLabel("成员 1").getAttribute("id");
  await rows.first().getByLabel("成员 1").focus();
  // Keyboard focus is retained when a different control dispatches the move.
  await rows
    .first()
    .getByRole("button", { name: "移至末尾", exact: true })
    .evaluate((button) => {
      if (!(button instanceof HTMLButtonElement)) throw new Error("move button missing");
      button.click();
    });
  await expect(rows.last().getByLabel("成员 2")).toHaveAttribute("id", id as string);
  await expect(rows.last()).toContainText("请输入成员姓名");
  await expect(rows.first()).not.toContainText("请输入成员姓名");
  await expect(rows.last().getByLabel("成员 2")).toBeFocused();
  await rows.first().getByRole("button", { name: "删除成员", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("请输入成员姓名");
});

test("a callback from a different Form cannot invalidate a pending List change", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/actions/form-list", async (route) => {
    const response = await route.fetch();
    await blocked;
    await route.fulfill({ response });
  });
  const demo = page.locator("#form-list");
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  try {
    await expect(demo.locator("form")).toHaveAttribute("aria-busy", "true");
    await page.locator("#change-name").fill("another form");
    await expect(page.locator("#change-values-seen")).toBeChecked();
    await expect(page.locator("#change-fields-seen")).toBeChecked();
  } finally {
    release();
  }
  await expect(demo.locator("form")).not.toHaveAttribute("aria-busy", "true");
  await expect(demo.locator("[data-list-key]")).toHaveCount(3);
  await expect(demo.getByLabel("成员 3")).toHaveValue("新增");
  expect(errors).toEqual([]);
});

test("a delayed List response cannot overwrite a newer edit or commit an obsolete structure", async ({
  page,
}) => {
  await page.goto("/components/form?fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/actions/form-list", async (route) => {
    const response = await route.fetch();
    await blocked;
    await route.fulfill({ response });
  });
  const demo = page.locator("#form-list");
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(demo.locator("form")).toHaveAttribute("aria-busy", "true");
  await expect(demo.getByRole("button", { name: "新增成员", exact: true })).toBeDisabled();
  await page.locator("#list-note").fill("最新编辑");
  release();
  await expect(demo.locator("form")).not.toHaveAttribute("aria-busy", "true");
  await expect(demo.locator("[data-list-key]")).toHaveCount(2);
  await expect(page.locator("#list-note")).toHaveValue("最新编辑");
  await expect(demo.getByRole("button", { name: "新增成员", exact: true })).toBeEnabled();
});

test("failed List mounting restores keys, model, errors and active controls", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/components/form?fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const demo = page.locator("#form-list"),
    rows = demo.locator("[data-list-key]");
  const keys = await rows.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-list-key")),
  );
  await rows.first().getByLabel("成员 1").fill("");
  await expect(rows.first()).toContainText("请输入成员姓名");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (this instanceof HTMLInputElement && this.closest('[data-list-index="2"]'))
        throw new Error("injected List mount failure");
      return original.apply(this, args);
    };
  });
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect.poll(() => errors.join(" ")).toContain("injected List mount failure");
  await expect(rows).toHaveCount(2);
  expect(
    await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-list-key"))),
  ).toEqual(keys);
  await expect(rows.first()).toContainText("请输入成员姓名");
  await rows.first().getByLabel("成员 1").fill("恢复监听");
  await expect(rows.first()).not.toContainText("请输入成员姓名");
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.last()).toHaveAttribute("data-list-key", keys[0] as string);
  await expect(rows.last().getByLabel("成员 2")).toHaveValue("恢复监听");
});

test("external array assignment and a preserved DOM remount refresh the Go list structure", async ({
  page,
}) => {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const demo = page.locator("#form-list"),
    rows = demo.locator("[data-list-key]");
  await page.locator("#list-replace").click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Go 内容：外部替换");
  await rows.first().getByLabel("成员 1").fill("主动刷新");
  await page.locator("#list-refresh").click();
  await expect(rows.first()).toContainText("Go 内容：主动刷新");
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(rows).toHaveCount(3);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]'),
      form = document.getElementById("list-form");
    if (!script || !form?.parentElement) throw new Error("list fixture missing");
    const runtime = await import(script.src);
    const saved = { form, parent: form.parentElement, next: form.nextSibling };
    runtime.destroy(form);
    form.remove();
    saved.parent.insertBefore(saved.form, saved.next);
    await runtime.mount(saved.form);
  });
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("甲");
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000, touch: false },
  { name: "mobile", width: 390, height: 844, touch: true },
]) {
  test.describe(`List ${viewport.name} themes and touch`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: viewport.touch,
      isMobile: viewport.touch,
    });
    test("default, dark and compact retain fields through list changes", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await page.goto("/components/form?csp=1&fixtures=1");
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await expect(page).toHaveTitle("Form 表单 · AntGo UI");
      const demo = page.locator("#form-list"),
        rows = demo.locator("[data-list-key]");
      await rows.first().getByLabel("成员 1").fill("主题保留");
      await mkdir("/tmp/antgo-ui-qa/phase14", { recursive: true });
      let count = 2;
      for (const theme of ["default", "dark", "compact"]) {
        const button = page.locator(`#list-${theme}`);
        if (viewport.touch) await button.tap();
        else await button.click();
        const add = demo.getByRole("button", { name: "新增成员", exact: true });
        if (viewport.touch) await add.tap();
        else await add.click();
        await expect(rows).toHaveCount(++count);
        await expect(rows.first().getByLabel("成员 1")).toHaveValue("主题保留");
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        await demo.evaluate((element) => {
          const header = document.querySelector(".docs-site-header");
          window.scrollTo(
            0,
            element.getBoundingClientRect().top +
              window.scrollY -
              (header?.getBoundingClientRect().height ?? 0) -
              16,
          );
        });
        await page.screenshot({
          path: `/tmp/antgo-ui-qa/phase14/list-${viewport.name}-${theme}.png`,
        });
      }
      expect(errors).toEqual([]);
    });
  });
}

test("List key and index operations agree with pinned rc-form", async ({ page }) => {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("@rc-component/form/package.json").version).toBe("1.8.6");
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom'; import Form,{List,useForm} from '@rc-component/form';
 export function probe(){let form,ops,fields;function App(){[form]=useForm();return React.createElement(Form,{form,initialValues:{members:[{name:'甲'},{name:'乙'}]}},React.createElement(List,{name:'members'},(items,operations)=>{fields=items;ops=operations;return null;}));}
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);flushSync(()=>root.render(React.createElement(App)));
 const read=()=>({keys:fields.map(field=>field.key),names:form.getFieldValue('members').map(row=>row.name)});const result=[read()];
 for(const change of [()=>ops.move(0,1),()=>ops.add({name:'插入'},0),()=>ops.remove(1),()=>ops.remove([0,1]),()=>ops.add({name:'新增'})]){flushSync(change);result.push(read());}
 root.unmount();container.remove();return result;}
 `,
    },
    bundle: true,
    format: "esm",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("List oracle bundle missing");
  await page.route("**/_list-oracle.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/components/form?fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const oracle = await page.evaluate(async () => {
    const url = "/_list-oracle.js";
    const module = await import(url);
    return module.probe();
  });
  const demo = page.locator("#form-list"),
    rows = demo.locator("[data-list-key]");
  const read = () =>
    rows.evaluateAll((nodes) => ({
      keys: nodes.map((node) => Number(node.getAttribute("data-list-key")?.split("-").at(-1))),
      names: nodes.map((node) => node.querySelector<HTMLInputElement>("input")?.value),
    }));
  const actual = [await read()];
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("乙");
  actual.push(await read());
  await demo.getByRole("button", { name: "插入首项", exact: true }).click();
  await expect(rows).toHaveCount(3);
  actual.push(await read());
  await rows.nth(1).getByRole("button", { name: "删除成员", exact: true }).click();
  await expect(rows).toHaveCount(2);
  actual.push(await read());
  await demo.getByRole("button", { name: "删除全部", exact: true }).click();
  await expect(rows).toHaveCount(0);
  actual.push(await read());
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(rows).toHaveCount(1);
  actual.push(await read());
  expect(actual).toEqual(oracle);
});

test("List custom validation blocks empty submission, refreshes after structure changes and cancels old messages", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const demo = page.locator("#form-list"),
    rows = demo.locator("[data-list-key]"),
    messages = demo.locator("[data-antgo-form-list-errors]");
  await rows.first().getByLabel("成员 1").fill("禁用成员");
  await demo.getByRole("button", { name: "校验列表", exact: true }).click();
  await expect(messages).toHaveText("列表包含不可用成员");
  await rows.first().getByRole("button", { name: "删除成员", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(messages).toBeHidden();
  await demo.getByRole("button", { name: "删除全部", exact: true }).click();
  await expect(rows).toHaveCount(0);
  await expect(messages).toHaveText("至少添加一名成员");
  let submits = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/actions/form-list-finish")) submits++;
  });
  await demo.getByRole("button", { name: "提交列表", exact: true }).click();
  await expect(messages).toHaveText("至少添加一名成员");
  expect(submits).toBe(0);
  await demo.getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(messages).toBeHidden();
  await demo.getByRole("button", { name: "提交列表", exact: true }).click();
  await expect.poll(() => submits).toBe(1);
  let arrived!: () => void, release!: () => void, finished!: () => void;
  const pending = new Promise<void>((resolve) => {
    arrived = resolve;
  });
  const paused = new Promise<void>((resolve) => {
    release = resolve;
  });
  const done = new Promise<void>((resolve) => {
    finished = resolve;
  });
  await page.route("**/actions/form-list-check", async (route) => {
    const response = await route.fetch();
    const old = route.request().postDataJSON().data.values.members[0]?.name === "禁用成员";
    if (old) {
      arrived();
      await paused;
    }
    await route.fulfill({ response });
    if (old) finished();
  });
  await rows.first().getByLabel("成员 1").fill("禁用成员");
  await demo.getByRole("button", { name: "校验列表", exact: true }).click();
  await pending;
  await rows.first().getByLabel("成员 1").fill("有效成员");
  await expect(messages).toBeHidden();
  release();
  await done;
  await expect(messages).toBeHidden();
  await demo.getByRole("button", { name: "重置列表", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(messages).toBeHidden();
  expect(errors).toEqual([]);
});
