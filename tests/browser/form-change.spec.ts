import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Dynamic = {
  kind: string;
  scalar?: string | boolean;
  object?: { fields: Record<string, Dynamic> };
  array?: { length: number; items: Record<string, Dynamic> };
};
type Meta = {
  name: (string | number)[];
  value: Dynamic;
  touched: boolean;
  validating: boolean;
  validated: boolean;
  errors: string[];
  warnings: string[];
};
type Entry = {
  kind: string;
  data: {
    changedValues?: Dynamic;
    allValues?: Dynamic;
    changedFields?: Meta[];
    allFields?: Meta[];
    value?: string;
  };
};
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function monitor(page: Page) {
  const events: Entry[] = [],
    errors: string[] = [];
  page.on("request", (request) => {
    const kind = request
      .url()
      .match(/\/actions\/(form-values-change|form-fields-change|change-input)$/)?.[1];
    if (kind) events.push({ kind, data: request.postDataJSON().data });
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return {
    events,
    errors,
    values: () => events.filter((e) => e.kind === "form-values-change"),
    fields: () => events.filter((e) => e.kind === "form-fields-change"),
  };
}
const item = (page: Page, id: string) => page.locator(`[data-antgo-form-item]:has(#change-${id})`);
function changed(entry: Entry | undefined): Meta {
  const field = entry?.data.changedFields?.[0];
  if (!field) throw Error("missing changed field");
  return field;
}
async function hold(page: Page) {
  let release: () => void = () => {
    throw Error("uninitialized hold");
  };
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  let count = 0;
  await page.route("**/actions/change-check", async (route) => {
    count++;
    await ready;
    try {
      await route.continue();
    } catch (e) {
      if (!/closed|disposed|Invalid InterceptionId/i.test(String(e))) throw e;
    }
  });
  return { count: () => count, release };
}

test("normalized values, original Input callback and all three field phases reach typed Go endpoints in order", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-name").fill("  taken  ");
  await expect.poll(() => log.fields().length).toBe(3);
  expect(log.events.map((e) => e.kind)).toEqual([
    "form-values-change",
    "form-fields-change",
    "change-input",
    "form-fields-change",
    "form-fields-change",
  ]);
  expect(log.values()[0]?.data.changedValues).toEqual({
    kind: "object",
    object: { fields: { name: { kind: "string", scalar: "taken" } } },
  });
  expect(log.values()[0]?.data.allValues?.object?.fields).not.toHaveProperty("retained");
  expect(log.events.find((e) => e.kind === "change-input")?.data.value).toBe("  taken  ");
  expect(
    log.fields().map((e) => {
      const field = changed(e);
      return {
        validating: field.validating,
        validated: field.validated,
        errors: field.errors,
        warnings: field.warnings,
      };
    }),
  ).toEqual([
    { validating: false, validated: false, errors: [], warnings: [] },
    { validating: true, validated: false, errors: [], warnings: [] },
    { validating: false, validated: true, errors: ["名称已使用"], warnings: ["建议至少六个字符"] },
  ]);
  await expect(page.locator("#change-values-seen")).toBeChecked();
  await expect(page.locator("#change-fields-seen")).toBeChecked();
  expect(log.errors).toEqual([]);
});

test("same normalized scalar skips value and ordinary change callbacks while rule phases still run", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-name").fill("  seed  ");
  await expect.poll(() => log.fields().length).toBe(2);
  expect(log.values()).toHaveLength(0);
  expect(log.fields().map((e) => changed(e).validating)).toEqual([true, false]);
  await page.locator("#change-frozen").fill("attempted edit");
  await expect(page.locator("#change-frozen")).toHaveValue("固定值");
  expect(log.values()).toHaveLength(0);
  expect(log.fields()).toHaveLength(2);
  expect(log.errors).toEqual([]);
});

test("NoStyle literal paths report missing values without inventing null or splitting dots", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-plain").fill("plain");
  await expect.poll(() => log.fields().length).toBe(1);
  expect(log.values()[0]?.data.changedValues?.object?.fields).toEqual({
    "literal.key": { kind: "string", scalar: "plain" },
  });
  const missing = log.fields()[0]?.data.allFields?.find((f) => f.name[0] === "confirm");
  expect(missing?.value).toEqual({ kind: "undefined" });
  expect(changed(log.fields()[0]).name).toEqual(["literal.key"]);
  expect(log.errors).toEqual([]);
});

test("blur emits only rule start and finish while edits report values once", async ({ page }) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-blur").fill("a");
  await page.locator("#change-blur").fill("");
  await expect.poll(() => log.values().length).toBe(2);
  // Values and fields callbacks use independent request channels.
  await expect.poll(() => log.fields().length).toBe(2);
  expect(log.fields()).toHaveLength(2);
  await page.locator("#change-plain").focus();
  await expect.poll(() => log.fields().length).toBe(4);
  expect(
    log
      .fields()
      .slice(2)
      .map((e) => changed(e).validating),
  ).toEqual([true, false]);
  expect(changed(log.fields()[3]).errors).toEqual(["失焦字段必填"]);
  expect(log.values()).toHaveLength(2);
  expect(log.errors).toEqual([]);
});

test("checkbox and Group preserve false and ordered arrays in callback values", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-flag").check();
  await page.locator("#change-flag").uncheck();
  await expect.poll(() => log.values().length).toBe(2);
  expect(log.values()[1]?.data.changedValues?.object?.fields.flag).toEqual({
    kind: "boolean",
    scalar: false,
  });
  await page.locator("#change-choices").getByLabel("选项 B").check();
  await expect.poll(() => log.values().length).toBe(3);
  expect(log.values()[2]?.data.changedValues?.object?.fields.choices).toEqual({
    kind: "array",
    array: {
      length: 2,
      items: { 0: { kind: "string", scalar: "a" }, 1: { kind: "string", scalar: "b" } },
    },
  });
  expect(log.fields()).toHaveLength(3);
  expect(log.errors).toEqual([]);
});

test("SetFieldValue, SetFields and reset keep change callbacks silent", async ({ page }) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-set").click();
  await expect(page.locator("#change-name")).toHaveValue("外部名称");
  await expect(item(page, "blur")).toContainText("手工消息");
  await page.locator("#change-reset").click();
  await expect(page.locator("#change-name")).toHaveValue("seed");
  expect(log.events).toEqual([]);
  expect(log.errors).toEqual([]);
});

test("explicit validation emits rule phases, and ValidateOnly reports result errors without changing visible metadata", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-validate").click();
  await expect.poll(() => log.fields().length).toBe(2);
  expect(log.values()).toHaveLength(0);
  await expect(item(page, "name")).toContainText("建议至少六个字符");
  log.events.length = 0;
  await page.locator("#change-silent").click();
  await expect.poll(() => log.fields().length).toBe(2);
  expect(log.fields().map((e) => changed(e).validating)).toEqual([false, false]);
  expect(changed(log.fields()[1]).warnings).toEqual(["建议至少六个字符"]);
  expect(log.values()).toHaveLength(0);
  expect(log.errors).toEqual([]);
});

test("touched dependants start before value callback and join the value-phase changed field set", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-confirm").fill("seed");
  await expect.poll(() => log.fields().length).toBe(3);
  log.events.length = 0;
  await page.locator("#change-name").fill("other");
  await expect.poll(() => log.fields().length).toBe(5);
  expect(log.events[0]?.kind).toBe("form-fields-change");
  expect(changed(log.events[0]).name).toEqual(["confirm"]);
  expect(changed(log.events[0]).validating).toBe(true);
  const valuePhase = log.events.findIndex((e) => e.kind === "form-values-change");
  expect(log.events[valuePhase + 1]?.data.changedFields?.map((f) => f.name)).toEqual([
    ["name"],
    ["confirm"],
  ]);
  await expect(item(page, "confirm")).toContainText("名称不一致");
  expect(log.errors).toEqual([]);
});

test("reset suppresses queued completion notifications from cancelled validations", async ({
  page,
}) => {
  const held = await hold(page),
    log = monitor(page);
  try {
    await open(page);
    await page.locator("#change-name").fill("taken");
    await expect.poll(held.count).toBe(1);
    expect(log.fields()).toHaveLength(2);
    await page.locator("#change-reset").click();
    held.release();
    await expect(page.locator("#change-name")).toHaveValue("seed");
    await page.locator("#change-plain").fill("after reset");
    await expect.poll(() => log.fields().length).toBe(3);
    expect(log.fields().map((e) => changed(e).name)).toEqual([["name"], ["name"], ["literal.key"]]);
    expect(log.errors).toEqual([]);
  } finally {
    held.release();
  }
});

test("List add and moved current paths produce one value callback and atomic field phases after Go rendering", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const rows = page.locator("#form-list [data-list-key]");
  const revision = await page.locator("#list-editor").getAttribute("data-antgo-revision");
  await page.locator("#form-list").getByRole("button", { name: "新增成员", exact: true }).click();
  await expect(page.locator("#list-editor")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await expect.poll(() => log.values().length).toBe(1);
  await expect.poll(() => log.fields().length).toBe(3);
  expect(changed(log.fields()[0]).name).toEqual(["members"]);
  expect(changed(log.fields()[0]).touched).toBe(true);
  expect(
    log.values()[0]?.data.changedValues?.object?.fields.members?.array?.items[0]?.object?.fields
      .private,
  ).toEqual({ kind: "string", scalar: "完整 List 值" });
  log.events.length = 0;
  await rows.first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect.poll(() => log.values().length).toBe(1);
  await expect.poll(() => log.fields().length).toBe(3);
  log.events.length = 0;
  await rows.last().getByLabel("成员 3").fill("moved");
  await expect.poll(() => log.values().length).toBe(1);
  expect(
    log.values()[0]?.data.changedValues?.object?.fields.members?.array?.items[2]?.object?.fields
      .name,
  ).toEqual({ kind: "string", scalar: "moved" });
  expect(log.errors).toEqual([]);
});

test("editing a List child reports only that field and leaves the parent List metadata pristine", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#form-list [data-list-key]").first().getByLabel("成员 1").fill("edited");
  await expect.poll(() => log.values().length).toBe(1);
  await expect.poll(() => log.fields().length).toBe(3);
  expect(log.fields().map((entry) => changed(entry).name)).toEqual([
    ["members", 0, "name"],
    ["members", 0, "name"],
    ["members", 0, "name"],
  ]);
  const list = log
    .fields()[0]
    ?.data.allFields?.find((field) => field.name.length === 1 && field.name[0] === "members");
  expect(list?.touched).toBe(false);
  expect(list?.validating).toBe(false);
  expect(log.errors).toEqual([]);
});

test("array normalize returning the previous reference suppresses value notifications", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.evaluate(() => {
    const group = document
      .getElementById("change-choices")
      ?.closest<HTMLElement>("[data-antgo-form-item]");
    const frozen = document
      .getElementById("change-frozen")
      ?.closest<HTMLElement>("[data-antgo-form-item]");
    if (!group || !frozen) throw Error("missing normalize fixtures");
    const props = JSON.parse(group.dataset.antgoFormItem ?? "");
    props.normalize = JSON.parse(frozen.dataset.antgoFormItem ?? "").normalize;
    group.dataset.antgoFormItem = JSON.stringify(props);
  });
  await page.locator("#change-choices").getByLabel("选项 B").click();
  await expect(page.locator("#change-choices").getByLabel("选项 B")).not.toBeChecked();
  expect(log.values()).toHaveLength(0);
  expect(log.fields()).toHaveLength(0);
  expect(log.errors).toEqual([]);
});

test("failed command groups emit no validation phases", async ({ page }) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#change-validate").evaluate(async (button) => {
    if (!(button instanceof HTMLElement)) throw Error("missing button");
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    props.onClick.commands.push({
      type: "model.patch",
      target: "form-change-form",
      data: { path: ["name"], value: 12, merge: false },
    });
    button.dataset.antgoProps = JSON.stringify(props);
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script) throw Error("missing runtime");
    const runtime = await import(script.src);
    runtime.destroy(button);
    await runtime.mount(button);
  });
  await page.locator("#change-validate").click();
  await expect.poll(() => log.errors.join(" ")).toContain("codec");
  expect(log.values()).toHaveLength(0);
  expect(log.fields()).toHaveLength(0);
  await expect(page.locator("#change-name")).toHaveValue("seed");
});

test("validation transport failure still reports final metadata without inventing rule errors", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.route("**/actions/change-check", (route) =>
    route.fulfill({ status: 503, body: "unavailable" }),
  );
  await page.locator("#change-name").fill("taken");
  await expect.poll(() => log.fields().length).toBe(3);
  expect(changed(log.fields()[2])).toMatchObject({
    validating: false,
    validated: false,
    errors: [],
    warnings: [],
  });
  await expect.poll(() => log.errors.join(" ")).toContain("503");
  expect(log.values()).toHaveLength(1);
});

test("failed List mount sends no change callbacks and retry emits the committed change once", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let failed = false;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        !failed &&
        this instanceof HTMLInputElement &&
        // Existing inputs survive List updates. Inject the mount failure in
        // the newly inserted third row, whose listeners really are new.
        this.closest('#form-list [data-list-index="2"]') &&
        args[0] === "input"
      ) {
        failed = true;
        throw Error("change List mount failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#form-list").getByRole("button", { name: "新增成员", exact: true }).click();
  await expect.poll(() => log.errors.join(" ")).toContain("change List mount failure");
  expect(log.values()).toHaveLength(0);
  expect(log.fields()).toHaveLength(0);
  await page.locator("#form-list").getByRole("button", { name: "新增成员", exact: true }).click();
  await expect.poll(() => log.values().length).toBe(1);
  await expect.poll(() => log.fields().length).toBe(3);
});

test("List move no-ops and empty remove keep DOM, requests and callbacks unchanged", async ({
  page,
}) => {
  const log = monitor(page);
  let listRequests = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/form-list")) listRequests++;
  });
  await open(page);
  const button = page
    .locator("#form-list [data-list-key]")
    .last()
    .getByRole("button", { name: "移至末尾", exact: true });
  const before = await page.locator("#list-editor").getAttribute("data-antgo-revision");
  const original = await page.locator("#list-note").elementHandle();
  await button.click();
  for (const operation of [
    { kind: "move", indexes: [100, 99] },
    { kind: "remove", indexes: [] },
  ]) {
    await button.evaluate(async (button, operation) => {
      if (!(button instanceof HTMLElement)) throw Error("missing button");
      const props = JSON.parse(button.dataset.antgoProps ?? "");
      Object.assign(props.onClick.commands[0].data, operation);
      button.dataset.antgoProps = JSON.stringify(props);
      const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
      if (!script) throw Error("missing runtime");
      const runtime = await import(script.src);
      runtime.destroy(button);
      await runtime.mount(button);
    }, operation);
    await button.click();
  }
  expect(listRequests).toBe(0);
  expect(log.events).toEqual([]);
  expect(await page.locator("#list-editor").getAttribute("data-antgo-revision")).toBe(before);
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  expect(log.errors).toEqual([]);
});

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} changes in default dark compact and strict CSP`, async ({
    browser,
  }) => {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 };
    const context = await browser.newContext({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage(),
      log = monitor(page);
    await mkdir("/tmp/antgo-ui-qa/phase27", { recursive: true });
    try {
      await open(page);
      expect(await page.title()).toContain("Form");
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#change-${theme}`).click();
        await expect
          .poll(() =>
            page.locator("#change-panel").evaluate((p) => getComputedStyle(p).backgroundColor),
          )
          .toBe(theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
        await page.locator("#change-reset").click();
        await page.locator("#change-name").fill("taken");
        await expect(item(page, "name")).toContainText("名称已使用");
        await expect(page.locator("#change-values-seen")).toBeChecked();
        await expect(page.locator("#change-fields-seen")).toBeChecked();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        const height = await page
          .locator("#change-panel")
          .evaluate((p) => p.getBoundingClientRect().height);
        await page.setViewportSize({ width: viewport.width, height: Math.ceil(height) + 180 });
        await page
          .locator("#change-panel")
          .evaluate((p) => window.scrollTo(0, p.getBoundingClientRect().top + scrollY - 90));
        await page.locator("#change-panel").screenshot({
          path: `/tmp/antgo-ui-qa/phase27/${mobile ? "touch" : "desktop"}-${theme}.png`,
          animations: "disabled",
        });
        await page.setViewportSize(viewport);
      }
      expect(log.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

test("pinned rc-form confirms normalized callback order, metadata phases, silent writes, validation-only and List behavior", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import Form,{Field,List}from'@rc-component/form';
 export async function probe(){let form,ops;const events=[];const record=(kind,data)=>events.push({kind,data:structuredClone(data)});const root=createRoot(document.createElement('div'));const settle=()=>new Promise(r=>setTimeout(r,0));
 flushSync(()=>root.render(React.createElement(Form,{ref:f=>form=f,initialValues:{name:'seed',rows:[{name:'one',private:'hidden'}]},onValuesChange:(changedValues,allValues)=>record('values',{changedValues,allValues}),onFieldsChange:(changedFields,allFields)=>record('fields',{changedFields,allFields})},
 React.createElement(Field,{name:'name',normalize:v=>v.trim(),rules:[{min:6,message:'short'}]},React.createElement('input',{onChange:e=>record('input',e.target.value)})),
 React.createElement(List,{name:'rows',rules:[{validator:()=>Promise.resolve()}]},(fields,operations)=>{ops=operations;return fields.map(f=>React.createElement(Field,{key:f.key,name:[f.name,'name']},React.createElement('input')))}))));

 const row=root._internalRoot.containerInfo.querySelectorAll('input')[1];const rowKey=Object.keys(row).find(k=>k.startsWith('__reactProps$'));flushSync(()=>row[rowKey].onChange({target:{value:'edited'}}));await settle();const child=events.splice(0);const childTouched=form.isFieldTouched('rows');
 const input=root._internalRoot.containerInfo.querySelector('input');const key=Object.keys(input).find(k=>k.startsWith('__reactProps$'));const dispatch=v=>flushSync(()=>input[key].onChange({target:{value:v}}));
 dispatch(' taken ');await settle();await settle();const normal=events.splice(0);dispatch('taken ');await settle();await settle();const same=events.splice(0);flushSync(()=>form.setFieldsValue({name:'x'}));flushSync(()=>form.resetFields());const silent=events.splice(0);
 try{await form.validateFields(['name'],{validateOnly:true})}catch{}await settle();const only=events.splice(0);flushSync(()=>ops.add({name:'two'}));await settle();await settle();const list=events.splice(0);const listTouched=form.isFieldTouched('rows');flushSync(()=>root.unmount());return{normal,same,silent,only,list,listTouched,child,childTouched}}
 `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "changeOracle",
    platform: "browser",
  });
  const script = bundle.outputFiles[0];
  if (!script) throw Error("missing oracle");
  await page.goto("about:blank");
  await page.addScriptTag({ content: script.text });
  type OracleEntry = {
    kind: string;
    data: {
      changedFields?: { name: (string | number)[]; validating: boolean; errors: string[] }[];
      allFields?: { name: (string | number)[]; touched: boolean }[];
      changedValues?: { rows: { name: string; private?: string }[] };
    };
  };
  const data = await page.evaluate(() =>
    (
      globalThis as unknown as {
        changeOracle: {
          probe: () => Promise<
            Record<"normal" | "same" | "silent" | "only" | "list" | "child", OracleEntry[]> & {
              listTouched: boolean;
              childTouched: boolean;
            }
          >;
        };
      }
    ).changeOracle.probe(),
  );
  expect(data.normal.map((e) => e.kind)).toEqual(["values", "fields", "input", "fields", "fields"]);
  expect(
    data.normal
      .filter((e) => e.kind === "fields")
      .map((e) => e.data.changedFields?.[0]?.validating),
  ).toEqual([false, true, false]);
  expect(data.same.map((e) => e.kind)).toEqual(["input", "fields", "fields"]);
  expect(data.silent).toEqual([]);
  expect(
    data.only.filter((e) => e.kind === "fields").map((e) => e.data.changedFields?.[0]?.validating),
  ).toEqual([false, false]);
  expect(data.list.find((e) => e.kind === "values")?.data.changedValues?.rows[0]?.private).toBe(
    "hidden",
  );
  expect(data.listTouched).toBe(true);
  expect(data.childTouched).toBe(true);
  expect(
    data.child
      .find((e) => e.kind === "fields")
      ?.data.allFields?.find((f) => f.name.length === 1 && f.name[0] === "rows")?.touched,
  ).toBe(false);
  expect(
    data.child
      .filter((e) => e.kind === "fields")
      .map((e) => e.data.changedFields?.map((f) => f.name)),
  ).toEqual([[["rows", 0, "name"]]]);
});

for (const demo of ["variant", "required-mark"]) {
  test(`Showcase Form ${demo} keeps edited values without replacing fields or posting`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/form?example=form-demo-${demo}`);
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") requests.push(request.url());
    });
    const stage = page.locator(".demo-stage");
    const field = stage.locator("input.ant-input").first();
    const node = await field.elementHandle();
    await field.fill("My draft");
    if (demo === "variant") {
      await stage.getByText("Filled", { exact: true }).click();
      await expect(field).toHaveClass(/ant-input-filled/);
      await stage.getByText("Underlined", { exact: true }).click();
      await expect(field).toHaveClass(/ant-input-underlined/);
    } else {
      await expect(stage.getByText("*", { exact: true })).toBeVisible();
      await stage.getByText("Optional", { exact: true }).first().click();
      await expect(stage.getByText("（可选）", { exact: true })).toBeVisible();
      await stage.getByText("Customize", { exact: true }).click();
      await expect(stage.getByText("Required", { exact: true })).toBeVisible();
      await stage.getByText("Hidden", { exact: true }).click();
      await expect(stage.getByText("Required", { exact: true })).toBeHidden();
      await expect(stage.getByText("*", { exact: true })).toBeHidden();
    }
    await expect(field).toHaveValue("My draft");
    expect(await node.evaluate((el) => el.isConnected)).toBe(true);
    expect(requests).toEqual([]);
    await healthy();
  });
}

test("Showcase Form updates the greeting locally while the conditional field is loading", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/form?example=form-demo-control-hooks");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(new URL(request.url()).pathname);
  });
  const stage = page.locator(".demo-stage");
  const note = stage.locator("input.ant-input").first();
  await stage.locator(".ant-select").first().click();
  await page.locator(".ant-select-item-option").filter({ hasText: "other" }).click();
  await expect(note).toHaveValue("Hi there!");
  await expect(stage.getByText("Customize Gender", { exact: true })).toBeVisible();
  await stage.getByText("Reset", { exact: true }).click();
  await expect(note).toHaveValue("");
  await expect(stage.getByText("Customize Gender", { exact: true })).toBeHidden();
  expect(requests.every((name) => name === "/queries/form-custom-gender")).toBe(true);
  await healthy();
});

test("Showcase Form validates InputNumber and displays its own feedback locally", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/form?example=form-demo-without-form-create",
  );
  const stage = page.locator(".demo-stage");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const field = stage.locator("input").first();
  const feedback = stage.locator("[data-antgo-part=form-feedback]");
  await expect(field).toHaveValue("11");
  await field.fill("10");
  await field.blur();
  await expect(feedback.locator("[data-antgo-feedback-slot=error]")).toBeVisible();
  await expect(stage.getByText("The prime between 8 and 12 is 11!")).toBeVisible();
  await field.fill("11");
  await field.blur();
  await expect(feedback.locator("[data-antgo-feedback-slot=success]")).toBeVisible();
  await expect(stage.getByText("The prime between 8 and 12 is 11!")).toBeHidden();
  expect(posts).toEqual([]);
  await healthy();
});
