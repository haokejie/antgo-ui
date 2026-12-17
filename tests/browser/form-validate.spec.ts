import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
const item = (page: Page, id: string) =>
  page.locator(`[data-antgo-form-item]:has(#validate-${id})`);
function failures(page: Page) {
  const list: string[] = [];
  page.on("pageerror", (e) => list.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") list.push(m.text());
  });
  return list;
}
async function result(page: Page, button: string, kind: "failure" | "success") {
  const response = page.waitForResponse(`**/actions/explicit-${kind}`);
  await page.locator(`#validate-${button}`).click();
  const message = await response;
  expect(message.status()).toBe(200);
  return message.request().postDataJSON().data;
}
// Changes are declarative data, so test setup never needs executable callback source under CSP.
async function commands(page: Page, id: string, operations: unknown[]) {
  await page.locator(`#validate-${id}`).evaluate(async (button, operations) => {
    if (!(button instanceof HTMLElement)) throw Error("missing button");
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    props.onClick.commands = operations;
    button.dataset.antgoProps = JSON.stringify(props);
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script?.src) throw Error("missing runtime");
    const runtime = await import(script.src);
    runtime.destroy(button);
    await runtime.mount(button);
  }, operations);
}
async function operation(page: Page, id: string) {
  return page
    .locator(`#validate-${id}`)
    .evaluate(
      (button) => JSON.parse(button.getAttribute("data-antgo-props") ?? "").onClick.commands[0],
    );
}

test("explicit named, recursive, empty and unknown selection return typed values without submit callbacks", async ({
  page,
}) => {
  const errors = failures(page);
  let submitted = 0;
  page.on("request", (r) => {
    if (/form-finish|form-failed/.test(r.url())) submitted++;
  });
  await open(page);
  const named = await result(page, "name-only", "success");
  expect(named).toEqual({
    kind: "object",
    object: { fields: { name: { kind: "string", scalar: "seed" } } },
  });
  expect(await result(page, "empty", "success")).toEqual({
    kind: "object",
    object: { fields: {} },
  });
  const parent = await result(page, "parent", "success");
  expect(parent.object.fields.profile.object.fields.city).toEqual({ kind: "undefined" });
  await expect(item(page, "city").getByRole("alert")).toBeHidden();
  const recursive = await result(page, "recursive", "failure");
  expect(recursive.errorFields).toEqual([
    { name: ["profile", "city"], errors: ["城市必填"], warnings: [] },
  ]);
  expect(recursive.message).toEqual({ kind: "string", scalar: "城市必填" });
  expect(recursive.outOfDate).toBe(false);
  await expect(item(page, "city").getByRole("alert")).toHaveText("城市必填");
  const read = await operation(page, "empty");
  read.data.read.query.names = { paths: [["missing"]] };
  await commands(page, "empty", [read]);
  const unknown = await result(page, "empty", "success");
  expect(unknown.object.fields.missing).toEqual({ kind: "undefined" });
  expect(submitted).toBe(0);
  await expect(page.locator("#validate-submitted")).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("ValidateOnly returns errors without changing existing errors, touched, validating or feedback", async ({
  page,
}) => {
  const errors = failures(page);
  await open(page);
  await page.locator("#validate-mark").click();
  const before = await page.locator("#validate-errors").textContent();
  const data = await result(page, "silent", "failure");
  expect(data.errorFields.map((field: { name: unknown }) => field.name)).toEqual([
    ["profile", "city"],
    ["pristine"],
  ]);
  await expect(page.locator("#validate-errors")).toHaveText(before ?? "");
  await expect(page.locator("#validate-touched")).toHaveText("false");
  await expect(page.locator("#validate-validating")).toHaveText("false");
  await expect(item(page, "name")).toContainText("手工名称错误");
  await expect(item(page, "city").getByRole("alert")).toBeHidden();
  expect(errors).toEqual([]);
});

test("dirty selection includes initial values, prior checks and metadata while pristine fields remain skipped", async ({
  page,
}) => {
  await open(page);
  await result(page, "dirty", "success");
  await expect(item(page, "pristine").getByRole("alert")).toBeHidden();
  await result(page, "recursive", "failure");
  const again = await result(page, "dirty", "failure");
  expect(again.errorFields.map((f: { name: unknown }) => f.name)).toEqual([["profile", "city"]]);
  await page.locator("#validate-reset").click();
  await result(page, "silent", "failure");
  await result(page, "dirty", "success");
  // A metadata-only write dirties a field even with touched=false and no validation history.
  const mark = await operation(page, "mark");
  mark.data.fields = [{ name: ["pristine"], touched: false }];
  await commands(page, "mark", [mark]);
  await page.locator("#validate-mark").click();
  const metadata = await result(page, "dirty", "failure");
  expect(metadata.errorFields.map((f: { name: unknown }) => f.name)).toEqual([["pristine"]]);
});

test("blur without a change does not touch or dirty an unvalidated field", async ({ page }) => {
  await open(page);
  await page.locator("#validate-pristine").focus();
  await page.locator("#validate-note").focus();
  await result(page, "dirty", "success");
  await expect(item(page, "pristine").getByRole("alert")).toBeHidden();
  await page.locator("#validate-pristine").fill("a");
  await page.locator("#validate-pristine").fill("");
  const dirty = await result(page, "dirty", "failure");
  expect(dirty.errorFields.map((f: { name: unknown }) => f.name)).toEqual([["pristine"]]);
});

test("warning-only explicit validation succeeds and applies warning metadata", async ({ page }) => {
  await open(page);
  await page.locator("#validate-warning").fill("a");
  const data = await result(page, "warning-only", "success");
  expect(data.object.fields.warning).toEqual({ kind: "string", scalar: "a" });
  await expect(item(page, "warning")).toContainText("建议三个字符");
  await expect(item(page, "warning")).toHaveAttribute("data-antgo-status", "warning");
});

test("same-value SetFieldValue and changed SetFieldsValue clear messages and retain different validated metadata", async ({
  page,
}) => {
  await open(page);
  await page.locator("#validate-mark").click();
  await expect(page.locator("#validate-touched")).toHaveText("false");
  await page.locator("#validate-set-same").click();
  await expect(page.locator("#validate-touched")).toHaveText("true");
  await expect(item(page, "name").getByRole("alert")).toBeHidden();
  // Filter the query by the upstream validated flag, which differs from touched.
  await page.locator("#validate-errors").evaluate(async (root) => {
    if (!(root instanceof HTMLElement)) throw Error("missing watch");
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script?.src) throw Error("runtime missing");
    const runtime = await import(script.src);
    runtime.destroy(root);
    const watch = JSON.parse(root.dataset.antgoFormWatch ?? "");
    watch.read.query = {
      kind: "values",
      all: false,
      allTouched: false,
      filter: { op: "get", args: [{ op: "value" }, { op: "literal", value: "validated" }] },
    };
    watch.read.result = { kind: "value" };
    root.dataset.antgoFormWatch = JSON.stringify(watch);
    await runtime.mount(root);
  });
  await expect(page.locator("#validate-errors")).toHaveText("{}");
  await page.locator("#validate-merge").click();
  await expect(page.locator("#validate-errors")).toHaveText('{"name":"external"}');
});

for (const only of [false, true])
  test(`${only ? "silent" : "visible"} validation cancels obsolete values and reports outOfDate`, async ({
    page,
  }) => {
    const errors = failures(page);
    await open(page);
    await page.locator("#validate-name").fill("taken");
    const button = only ? "silent" : "name-only";
    if (only) {
      const op = await operation(page, button);
      op.data.read.query.names = { paths: [["name"]] };
      await commands(page, button, [op]);
    }
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let requests = 0;
    await page.route("**/actions/explicit-check", async (route) => {
      requests++;
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    const rejected = page.waitForRequest("**/actions/explicit-failure");
    await page.locator(`#validate-${button}`).click();
    await expect.poll(() => requests).toBe(1);
    await expect(page.locator("#validate-validating")).toHaveText(String(!only));
    await page.locator("#validate-name").fill("newer");
    const rejectedData = (await rejected).postDataJSON().data;
    expect(rejectedData.outOfDate).toBe(true);
    expect(rejectedData.message).toEqual({ kind: "undefined" });
    expect(rejectedData.errorFields).toEqual([]);
    release();
    await page.unrouteAll({ behavior: "wait" });
    await expect(item(page, "name").getByRole("alert")).toBeHidden();
    expect(errors).toEqual([]);
  });

test("overlapping attempts obsolete the older result even when names are unrelated", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held = false;
  await page.route("**/actions/explicit-check", async (route) => {
    const response = await route.fetch();
    held = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.locator("#validate-name-only").click();
  await expect.poll(() => held).toBe(true);
  await result(page, "empty", "success");
  const rejected = page.waitForRequest("**/actions/explicit-failure");
  release();
  expect((await rejected).postDataJSON().data.outOfDate).toBe(true);
  await page.unrouteAll({ behavior: "wait" });
});

test("ValidateOnly does not cancel a visible validator or replace its metadata", async ({
  page,
}) => {
  await open(page);
  await page.locator("#validate-name").fill("taken");
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let count = 0;
  await page.route("**/actions/explicit-check", async (route) => {
    const n = ++count;
    const response = await route.fetch();
    if (n === 1) await gate;
    await route.fulfill({ response });
  });
  await page.locator("#validate-name-only").click();
  await expect.poll(() => count).toBe(1);
  const before = await page.locator("#validate-errors").textContent();
  await result(page, "silent", "failure");
  await expect(page.locator("#validate-validating")).toHaveText("true");
  await expect(page.locator("#validate-errors")).toHaveText(before ?? "");
  release();
  await expect(item(page, "name").getByRole("alert")).toHaveText("名称已存在");
  await page.unrouteAll({ behavior: "wait" });
});

test("a failed command transaction starts no validation or result callback", async ({ page }) => {
  const errors = failures(page);
  await open(page);
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().includes("/actions/explicit-") && !r.url().endsWith("explicit-region")) calls++;
  });
  const op = await operation(page, "name-only");
  await commands(page, "name-only", [
    op,
    { type: "form.focus", target: "validate-form", data: ["name"] },
  ]);
  await page.locator("#validate-name").evaluate((input) => {
    if (!(input instanceof HTMLElement)) throw Error("input missing");
    input.focus = () => {
      throw Error("validation commit rollback");
    };
  });
  await page.locator("#validate-name-only").click();
  await expect.poll(() => errors.join(" ")).toContain("validation commit rollback");
  await expect(page.locator("#validate-validating")).toHaveText("false");
  expect(calls).toBe(0);
});

test("invalid validation options are rejected before a prior model write commits", async ({
  page,
}) => {
  const errors = failures(page);
  await open(page);
  const op = await operation(page, "name-only");
  op.data.read.query.filter = { op: "literal", value: true };
  await commands(page, "name-only", [
    {
      type: "model.patch",
      target: "form-validate-form",
      data: { path: ["name"], value: "must not commit", merge: false },
    },
    op,
  ]);
  await page.locator("#validate-name-only").click();
  await expect.poll(() => errors.join(" ")).toContain("invalid validation selection");
  await expect(page.locator("#validate-name")).toHaveValue("seed");
});

for (const fail of [false, true])
  test(`dirty state survives ${fail ? "failed" : "successful"} Region replacement`, async ({
    page,
  }) => {
    const errors = failures(page);
    await open(page);
    await result(page, "recursive", "failure");
    if (fail)
      await page.evaluate(() => {
        const original = EventTarget.prototype.addEventListener;
        let injected = false;
        EventTarget.prototype.addEventListener = function (
          ...args: Parameters<EventTarget["addEventListener"]>
        ) {
          if (
            !injected &&
            this instanceof HTMLInputElement &&
            this.id === "validate-name" &&
            args[0] === "input"
          ) {
            injected = true;
            throw Error("dirty Region rollback");
          }
          return original.apply(this, args);
        };
      });
    const previous = await page.locator("#validate-name").elementHandle();
    await page.locator("#validate-region").click();
    if (fail) await expect.poll(() => errors.join(" ")).toContain("dirty Region rollback");
    else await expect.poll(() => previous?.evaluate((node) => node.isConnected)).toBe(false);
    const data = await result(page, "dirty", "failure");
    expect(data.errorFields.map((f: { name: unknown }) => f.name)).toEqual([["profile", "city"]]);
  });

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} explicit validation in three themes and strict CSP`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = failures(page);
    await mkdir("/tmp/antgo-ui-qa/phase24", { recursive: true });
    try {
      await open(page);
      expect(await page.title()).toContain("Form");
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#validate-${theme}`).click();
        await expect
          .poll(() =>
            page
              .locator("#validate-panel")
              .evaluate((panel) => getComputedStyle(panel).backgroundColor),
          )
          .toBe(theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
        await result(page, "recursive", "failure");
        await page.locator("#validate-city").fill("上海");
        await result(page, "recursive", "success");
        await page.locator("#validate-city").fill("");
        await result(page, "recursive", "failure");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        if (!mobile) {
          await page.setViewportSize({ width: 1440, height: 1400 });
          await page
            .locator("#form-validate")
            .evaluate((element) =>
              window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 90),
            );
        }
        await page.locator("#form-validate").screenshot({
          path: `/tmp/antgo-ui-qa/phase24/${mobile ? "touch" : "desktop"}-${theme}.png`,
          animations: "disabled",
        });
        if (!mobile) await page.setViewportSize({ width: 1440, height: 1000 });
      }
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

test("pinned rc-form confirms names, recursive, dirty, validateOnly and assignment metadata", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field} from '@rc-component/form';
 export async function probe(){let form;const root=createRoot(document.createElement('div'));flushSync(()=>root.render(React.createElement(Form,{ref:f=>form=f,initialValues:{name:'seed'}},React.createElement(Field,{name:'name',rules:[{required:true,message:'name required'}]},React.createElement('input')),React.createElement(Field,{name:['profile','city'],rules:[{required:true,message:'city required'}]},React.createElement('input')),React.createElement(Field,{name:'note'},React.createElement('input')))));
 const record=()=>form.getFieldsError().map(f=>({...f,touched:form.isFieldTouched(f.name),validating:form.isFieldValidating(f.name)}));const attempt=async(names,options)=>{try{return {success:true,values:await (names===undefined?form.validateFields(options):form.validateFields(names,options))}}catch(e){return {success:false,errors:e.errorFields.map(f=>f.name),outOfDate:e.outOfDate}}};
 const empty=await attempt([],{}),parent=await attempt([['profile']],{}),recursive=await attempt([['profile']],{recursive:true});flushSync(()=>form.resetFields());await form.validateFields({dirty:true});const initialDirty=record();flushSync(()=>form.setFields([{name:'name',errors:['manual'],warnings:['warning'],touched:false}]));const before=record();await attempt(undefined,{validateOnly:true});const after=record();flushSync(()=>form.setFieldValue('name','seed'));const field=record();flushSync(()=>form.setFieldsValue({name:'external'}));const merged=record();flushSync(()=>{form.setFieldsValue({profile:{city:'ready'}});form.setFields([{name:'note',errors:['manual note']}])});const noRules=await attempt(undefined,{}),noteError=form.getFieldError('note');flushSync(()=>root.unmount());return {empty,parent,recursive,initialDirty,before,after,field,merged,noRules,noteError}}
 `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "validationOracle",
    platform: "browser",
  });
  await page.goto("about:blank");
  const script = bundle.outputFiles[0];
  if (!script) throw Error("oracle missing");
  await page.addScriptTag({ content: script.text });
  const data = (await page.evaluate(() =>
    (
      globalThis as unknown as { validationOracle: { probe: () => Promise<unknown> } }
    ).validationOracle.probe(),
  )) as {
    empty: unknown;
    parent: unknown;
    recursive: unknown;
    before: unknown;
    after: unknown;
    initialDirty: { touched: boolean }[];
    field: { touched: boolean; errors: unknown[] }[];
    merged: { touched: boolean; errors: unknown[] }[];
    noRules: { success: boolean };
    noteError: string[];
  };
  expect(data.empty).toEqual({ success: true, values: {} });
  expect(data.recursive).toEqual({
    success: false,
    errors: [["profile", "city"]],
    outOfDate: false,
  });
  expect(data.after).toEqual(data.before);
  expect(data.field[0]).toMatchObject({ touched: true, errors: [], warnings: [] });
  expect(data.merged[0]).toMatchObject({ touched: true, errors: [] });
  expect(data.initialDirty.map((f) => f.touched)).toEqual([false, false, false]);
  expect(data.noRules.success).toBe(true);
  expect(data.noteError).toEqual(["manual note"]);
});

test("recursive validation follows moved List paths and projects registered children only", async ({
  page,
}) => {
  const errors = failures(page);
  await open(page);
  const op = await operation(page, "empty");
  op.target = "list-form";
  op.data.read.form = "list-form";
  op.data.read.model = "form-list-form";
  op.data.read.query.names = { paths: [["members"]] };
  op.data.recursive = true;
  await commands(page, "empty", [op]);
  const values = await result(page, "empty", "success");
  const member = values.object.fields.members.array.items["0"].object.fields;
  expect(member.name).toEqual({ kind: "string", scalar: "甲" });
  expect(Object.hasOwn(member, "private")).toBe(false);
  const rows = page.locator("#form-list [data-list-key]");
  await rows.first().getByLabel("成员 1").fill("");
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("乙");
  const failed = await result(page, "empty", "failure");
  expect(failed.errorFields.map((field: { name: unknown }) => field.name)).toEqual([
    ["members", 1, "name"],
  ]);
  expect(errors).toEqual([]);
});

test("validation transport failure reports an error without business failure or success callbacks", async ({
  page,
}) => {
  const errors = failures(page);
  let callbacks = 0;
  page.on("request", (r) => {
    if (/explicit-(success|failure)$/.test(r.url())) callbacks++;
  });
  await open(page);
  await page.route("**/actions/explicit-check", (route) =>
    route.fulfill({ status: 503, body: "explicit validation transport failure" }),
  );
  await page.locator("#validate-name-only").click();
  await expect.poll(() => errors.join(" ")).toContain("503");
  await expect(page.locator("#validate-validating")).toHaveText("false");
  await expect(item(page, "name").getByRole("alert")).toBeHidden();
  expect(callbacks).toBe(0);
});

for (const only of [false, true])
  test(`reset cancels a pending ${only ? "silent" : "visible"} validation`, async ({ page }) => {
    const errors = failures(page);
    await open(page);
    await page.locator("#validate-name").fill("taken");
    const op = await operation(page, "name-only");
    op.data.validateOnly = only;
    await commands(page, "name-only", [op]);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let pending = false;
    await page.route("**/actions/explicit-check", async (route) => {
      const response = await route.fetch();
      pending = true;
      await gate;
      await route.fulfill({ response });
    });
    try {
      const rejected = page.waitForRequest("**/actions/explicit-failure");
      await page.locator("#validate-name-only").click();
      await expect.poll(() => pending).toBe(true);
      await page.locator("#validate-reset").click();
      expect((await rejected).postDataJSON().data.outOfDate).toBe(true);
      await expect(page.locator("#validate-name")).toHaveValue("seed");
      await expect(item(page, "name").getByRole("alert")).toBeHidden();
      expect(errors).toEqual([]);
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }
  });

test("failed field assignment resumes the prior pending validation after restoring the model", async ({
  page,
}) => {
  const errors = failures(page);
  await open(page);
  await page.locator("#validate-name").fill("taken");
  const assignment = await operation(page, "set-same");
  await commands(page, "set-same", [
    assignment,
    { type: "form.focus", target: "validate-form", data: ["name"] },
  ]);
  await page.locator("#validate-name").evaluate((input) => {
    if (!(input instanceof HTMLElement)) throw Error("missing input");
    input.focus = () => {
      throw Error("assignment rollback");
    };
  });
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let count = 0;
  await page.route("**/actions/explicit-check", async (route) => {
    const n = ++count;
    const response = await route.fetch();
    if (n === 1) await gate;
    await route.fulfill({ response });
  });
  try {
    await page.locator("#validate-name-only").click();
    await expect.poll(() => count).toBe(1);
    await page.locator("#validate-set-same").click();
    await expect.poll(() => errors.join(" ")).toContain("assignment rollback");
    await expect.poll(() => count).toBe(2);
    await expect(page.locator("#validate-name")).toHaveValue("taken");
    await expect(item(page, "name").getByRole("alert")).toHaveText("名称已存在");
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("query metadata preview cancels validation when a Sparse dependency fills an empty slot", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `import {queryValues} from '../../internal/browser/shared/form-query';export function probe(){const codec={kind:'object',properties:{name:{kind:'string'},slots:{kind:'array',format:'sparse',items:{kind:'string'}}}},values={name:'n',slots:{length:1,entries:{}}};const field={key:'f',name:['name'],list:false,rules:[],dependencies:[['slots']],pending:true,dirty:true,validated:true,validationFailed:false,touched:false,validating:true,errors:['old'],warnings:[]};return queryValues({codec,values,fields:[field]},{name:'n',slots:{length:1,entries:{0:'value'}}}).fields[0]}`,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "sparsePreview",
    platform: "browser",
  });
  const script = bundle.outputFiles[0];
  if (!script) throw Error("missing probe");
  await page.goto("about:blank");
  await page.addScriptTag({ content: script.text });
  expect(
    await page.evaluate(() =>
      (globalThis as unknown as { sparsePreview: { probe: () => unknown } }).sparsePreview.probe(),
    ),
  ).toMatchObject({ pending: false, validating: false, errors: ["old"] });
});

test("rule-free manual errors remain visible and do not become a submit validation result", async ({
  page,
}) => {
  const errors = failures(page);
  await open(page);
  await page.locator("#validate-form").evaluate(async (form) => {
    if (!(form instanceof HTMLElement)) throw Error("missing Form");
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script?.src) throw Error("missing runtime");
    const runtime = await import(script.src);
    runtime.destroy(form);
    const config = JSON.parse(form.dataset.antgoProps ?? "");
    config.initial.note = "initial";
    form.dataset.antgoProps = JSON.stringify(config);
    const field = [...form.querySelectorAll<HTMLElement>("[data-antgo-form-item]")].find((item) =>
      item.querySelector("#validate-note"),
    );
    if (!field) throw Error("missing note field");
    const data = JSON.parse(field.dataset.antgoFormItem ?? "");
    data.dependencies = [["name"]];
    field.dataset.antgoFormItem = JSON.stringify(data);
    await runtime.mount(form);
  });
  await page.locator("#validate-city").fill("上海");
  await page.locator("#validate-pristine").fill("ready");
  const mark = await operation(page, "mark");
  mark.data.fields = [{ name: ["note"], errors: { messages: ["无规则手工消息"] }, touched: false }];
  await commands(page, "mark", [mark]);
  await page.locator("#validate-mark").click();
  await expect(item(page, "note").getByRole("alert")).toHaveText("无规则手工消息");
  await page.locator("#validate-merge").click();
  await expect(page.locator("#validate-name")).toHaveValue("external");
  await expect(item(page, "note").getByRole("alert")).toHaveText("无规则手工消息");
  await page.locator("#validate-submit").click();
  await expect(page.locator("#validate-submitted")).toBeChecked();
  await expect(item(page, "note").getByRole("alert")).toHaveText("无规则手工消息");
  expect(errors).toEqual([]);
});
