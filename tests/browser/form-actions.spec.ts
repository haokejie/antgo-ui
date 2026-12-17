import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

function captureErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
const item = (page: Page) => page.locator("[data-antgo-form-item]:has(#actions-name)");

test("SetFields preserves omitted messages, clears empty messages, paints metadata and resets", async ({
  page,
}) => {
  const errors = captureErrors(page);
  await open(page);
  await page.locator("#actions-errors").click();
  await expect(item(page).getByRole("alert")).toHaveText("名称已被使用 <name>请更换名称");
  await expect(page.locator("#actions-name")).toHaveAttribute("aria-invalid", "true");
  await page.locator("#actions-value").click();
  await expect(page.locator("#actions-name")).toHaveValue("新的名称");
  await expect(item(page).getByRole("alert")).toHaveText("名称已被使用 <name>请更换名称");
  await page.locator("#actions-validating").click();
  await expect(item(page)).toHaveAttribute("data-antgo-status", "validating");
  await page.locator("#actions-clear").click();
  await expect(item(page)).toHaveAttribute("data-antgo-status", "");
  await expect(item(page).getByRole("alert")).toBeHidden();
  await expect(page.locator("#actions-name")).not.toHaveAttribute("aria-invalid");
  await page.locator("#actions-literal").click();
  await expect(page.locator("[data-antgo-form-item]:has(#actions-literal-value)")).toContainText(
    "字面键警告",
  );
  await page.locator("#actions-reset").click();
  await expect(page.locator("#actions-name")).toHaveValue("");
  await expect(page.locator("#actions-form [role=alert]:visible")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Go field errors apply to the live form and obsolete responses cannot overwrite newer input", async ({
  page,
}) => {
  await open(page);
  await page.locator("#actions-remote").click();
  await expect(item(page)).toContainText("Go 返回错误");
  await page.locator("#actions-clear").click();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = false;
  await page.route("**/actions/form-actions", async (route) => {
    const response = await route.fetch();
    held = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.locator("#actions-remote").click();
  await expect.poll(() => held).toBe(true);
  await page.locator("#actions-name").fill("newer edit");
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(item(page).getByRole("alert")).toBeHidden();
  await expect(page.locator("#actions-name")).toHaveValue("newer edit");
});

test("an invalid fields response is rejected before any value or metadata changes", async ({
  page,
}) => {
  const errors = captureErrors(page);
  await open(page);
  await page.locator("#actions-errors").click();
  await page.route("**/actions/form-actions", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.operations.unshift({
      type: "model.patch",
      target: "form-actions-form",
      data: { path: ["name"], value: "must not commit", merge: false },
    });
    body.operations[1].data.fields[0].errors.messages = null;
    await route.fulfill({ response, json: body });
  });
  await page.locator("#actions-remote").click();
  await expect.poll(() => errors.length).toBe(1);
  await expect(page.locator("#actions-name")).toHaveValue("");
  await expect(item(page).getByRole("alert")).toHaveText("名称已被使用 <name>请更换名称");
});

test("duplicate field entries apply in order and preserve earlier messages when a later entry sets a value", async ({
  page,
}) => {
  await open(page);
  await page.route("**/actions/form-actions", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.operations[0].data.fields.push(
      { name: ["name"], value: "last value" },
      { name: ["name"], warnings: { messages: [] } },
    );
    await route.fulfill({ response, json: body });
  });
  await page.locator("#actions-remote").click();
  await expect(page.locator("#actions-name")).toHaveValue("last value");
  await expect(item(page).getByRole("alert")).toHaveText("Go 返回错误");
});

test("a failed action rolls back already committed field metadata and values", async ({ page }) => {
  const errors = captureErrors(page);
  await open(page);
  await page.locator("#actions-errors").click();
  await page.locator("#actions-value").evaluate((button) => {
    const props = JSON.parse(button.getAttribute("data-antgo-props") ?? "");
    props.onClick.commands.push({ type: "form.focus", target: "actions-form", data: ["name"] });
    button.setAttribute("data-antgo-props", JSON.stringify(props));
    const input = document.getElementById("actions-name");
    if (!input) throw new Error("input missing");
    input.focus = () => {
      throw new Error("injected focus failure");
    };
  });
  // Button configuration is read by its update hook.
  await page.locator("#actions-value").evaluate(async (button) => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script?.src) throw new Error("runtime missing");
    const runtime = await import(script.src);
    runtime.destroy(button);
    await runtime.mount(button);
  });
  await page.locator("#actions-value").click();
  await expect.poll(() => errors.join(" ")).toContain("injected focus failure");
  await expect(page.locator("#actions-name")).toHaveValue("");
  await expect(item(page).getByRole("alert")).toHaveText("名称已被使用 <name>请更换名称");
});

test("explicit validating=false cancels an in-flight rule and suppresses its late result", async ({
  page,
}) => {
  await open(page);
  await page.locator("#actions-name").fill("invalid");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = false;
  await page.route("**/actions/form-actions-check", async (route) => {
    const response = await route.fetch();
    held = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.locator("#actions-submit").click();
  await expect.poll(() => held).toBe(true);
  await expect(item(page)).toHaveAttribute("data-antgo-status", "validating");
  await page.locator("#actions-clear").click();
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(item(page).getByRole("alert")).toBeHidden();
  await expect(item(page)).toHaveAttribute("data-antgo-status", "");
});

test("scroll and focus respect a nested boundary and if-needed positioning", async ({ page }) => {
  await open(page);
  await page.locator("#actions-scroll-button").scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => window.scrollY);
  await page.locator("#actions-scroll-button").click();
  await expect(page.locator("#actions-code")).toBeFocused();
  await expect
    .poll(() => page.locator("#actions-scroll").evaluate((node) => node.scrollTop))
    .toBeGreaterThan(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
  await page.locator("#actions-focus").click();
  await expect(page.locator("#actions-name")).toBeFocused();
  // Change only the declared scroll mode; an already visible target should stay put.
  await page.locator("#actions-scroll-button").evaluate(async (button) => {
    const props = JSON.parse(button.getAttribute("data-antgo-props") ?? "");
    props.onClick.commands[0].data.options.scrollMode = "if-needed";
    button.setAttribute("data-antgo-props", JSON.stringify(props));
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script?.src) throw new Error("runtime missing");
    const runtime = await import(script.src);
    runtime.destroy(button);
    await runtime.mount(button);
  });
  await page.locator("#actions-scroll").evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  const before = await page.locator("#actions-scroll").evaluate((node) => node.scrollTop);
  await page.locator("#actions-scroll-button").click();
  expect(await page.locator("#actions-scroll").evaluate((node) => node.scrollTop)).toBe(before);
});

test("Provider first-error scrolling inherits and explicit false disables it", async ({ page }) => {
  await open(page);
  await page.locator("#actions-name").fill("valid");
  await page.locator("#actions-submit").click();
  await expect(page.locator("#actions-code")).toBeFocused();
  await expect(page.locator("[data-antgo-form-item]:has(#actions-code)")).toContainText(
    "请填写底部代码",
  );
  await page.locator("#actions-form").evaluate(async (form) => {
    const props = JSON.parse(form.getAttribute("data-antgo-props") ?? "");
    props.scrollToFirstError = {
      enabled: false,
      options: {
        behavior: "auto",
        block: "nearest",
        inline: "nearest",
        scrollMode: "if-needed",
        focus: true,
        boundary: "",
        skipOverflowHiddenElements: false,
      },
    };
    form.setAttribute("data-antgo-props", JSON.stringify(props));
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script?.src) throw new Error("runtime missing");
    const runtime = await import(script.src);
    runtime.destroy(form);
    await runtime.mount(form);
  });
  await page.locator("#actions-scroll").evaluate((node) => {
    node.scrollTop = 0;
  });
  await page.locator("#actions-submit").click();
  await expect(page.locator("#actions-submit")).toBeFocused();
  expect(await page.locator("#actions-scroll").evaluate((node) => node.scrollTop)).toBe(0);
});

test("focus skips a destroyed field until its explicit remount registers it again", async ({
  page,
}) => {
  await open(page);
  const changeMount = async (mount: boolean) =>
    page.locator("#actions-name").evaluate(async (input, mount) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const component = input.closest<HTMLElement>('[data-antgo-component="input"]');
      if (!script?.src || !component) throw new Error("runtime or component missing");
      const runtime = await import(script.src);
      if (mount) await runtime.mount(component);
      else runtime.destroy(component);
    }, mount);
  await changeMount(false);
  await page.locator("#actions-focus").click();
  await expect(page.locator("#actions-focus")).toBeFocused();
  await changeMount(true);
  await page.locator("#actions-focus").click();
  await expect(page.locator("#actions-name")).toBeFocused();
});

test("SetFields and FocusField follow the current List path across stable-key moves", async ({
  page,
}) => {
  await open(page);
  const rows = page.locator("#form-list [data-list-key]");
  await rows.first().getByRole("button", { name: "设置成员消息", exact: true }).click();
  await expect(rows.first()).toContainText("成员状态消息");
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.last()).toContainText("成员状态消息");
  await rows.last().getByRole("button", { name: "聚焦成员", exact: true }).click();
  await expect(rows.last().getByLabel("成员 2")).toBeFocused();
  await rows.first().getByRole("button", { name: "设置成员消息", exact: true }).click();
  await expect(rows.first()).toContainText("成员状态消息");
});

test("Region commands set metadata on the new Form registration after a List move", async ({
  page,
}) => {
  await open(page);
  await page.route("**/actions/form-list", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.operations.push({
      type: "form.fields",
      target: "list-form",
      data: {
        fields: [
          {
            name: ["members", 0, "name"],
            errors: { messages: ["新路径消息"] },
            touched: true,
            validating: true,
          },
        ],
      },
    });
    await route.fulfill({ response, json: body });
  });
  const rows = page.locator("#form-list [data-list-key]");
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("乙");
  await expect(rows.first()).toContainText("新路径消息");
  await expect(rows.last()).not.toContainText("新路径消息");
  await page.unrouteAll({ behavior: "wait" });
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.last()).toContainText("新路径消息");
  await expect(rows.last().locator("[data-antgo-form-item]:has(input)").first()).toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
});

test("pinned rc-form SetFields keeps omitted metadata and distinguishes empty messages", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
    import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom'; import Form,{Field} from '@rc-component/form';
    export function probe(){let form; const node=document.createElement('div'); document.body.append(node); const root=createRoot(node); flushSync(()=>root.render(React.createElement(Form,{ref:ref=>form=ref},React.createElement(Field,{name:'name'},React.createElement('input')))));
    const out=[]; const record=()=>out.push({value:form.getFieldValue('name'),errors:form.getFieldError('name'),warnings:form.getFieldWarning('name'),touched:form.isFieldTouched('name'),validating:form.isFieldValidating('name')});
    const set=data=>flushSync(()=>form.setFields([{name:['name'],...data}]));
    set({errors:['original'],warnings:['warning'],touched:true});record();set({value:'next'});record();set({validating:true});record();set({errors:[],warnings:[],validating:false,touched:false});record();flushSync(()=>root.unmount());return out;}`,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "fieldsOracle",
    platform: "browser",
  });
  await page.goto("about:blank");
  const script = bundle.outputFiles[0];
  if (!script) throw new Error("missing oracle");
  await page.addScriptTag({ content: script.text });
  const actual = await page.evaluate(() =>
    (globalThis as unknown as { fieldsOracle: { probe(): unknown } }).fieldsOracle.probe(),
  );
  expect(actual).toEqual([
    { errors: ["original"], warnings: ["warning"], touched: true, validating: false },
    {
      value: "next",
      errors: ["original"],
      warnings: ["warning"],
      touched: true,
      validating: false,
    },
    { value: "next", errors: ["original"], warnings: ["warning"], touched: true, validating: true },
    { value: "next", errors: [], warnings: [], touched: false, validating: false },
  ]);
});

test("field actions render in default, dark and compact themes on desktop and touch", async ({
  browser,
}) => {
  await mkdir("/tmp/antgo-ui-qa/phase19", { recursive: true });
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const page = await context.newPage();
    const errors = captureErrors(page);
    await open(page);
    for (const theme of ["default", "dark", "compact"]) {
      await page.locator(`#actions-${theme}`).click();
      await page.locator("#actions-errors").click();
      await expect(item(page)).toHaveAttribute("data-antgo-status", "error");
      await page.locator("#actions-scroll-button").click();
      await expect(page.locator("#actions-code")).toBeFocused();
      await page.locator("#actions-focus").click();
      await expect(item(page)).toContainText("名称已被使用 <name>");
      await page.locator("#form-actions").screenshot({
        path: `/tmp/antgo-ui-qa/phase19/${mobile ? "touch" : "desktop"}-${theme}.png`,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
    await context.close();
  }
});
