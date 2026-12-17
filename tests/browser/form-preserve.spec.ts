import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function edit(page: Page) {
  await page.locator("#preserve-keep").fill("保留编辑");
  await page.locator("#preserve-reset").fill("临时初值");
  await page.locator("#preserve-absent").fill("临时属性");
  await page.locator("#preserve-nullable").fill("临时 null");
  await page.locator("#preserve-flag").check();
  await page.locator("#preserve-nested").fill("嵌套编辑");
  await page.locator("#preserve-row").fill("数组编辑");
  await page.locator("#clear-reset").fill("整表单编辑");
}
async function version(page: Page, value: string) {
  await page.locator("#preserve-version").fill(value);
  if (value === "hidden") await expect(page.locator("#preserve-form")).toHaveCount(0);
  else await expect(page.locator("#preserve-form")).toHaveAttribute("data-form-generation", value);
}
async function restored(page: Page) {
  await expect(page.locator("#preserve-mirror-keep")).toHaveValue("保留编辑");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("初始值");
  await expect(page.locator("#preserve-mirror-absent")).toHaveValue("");
  await expect(page.locator("#preserve-mirror-nullable")).toHaveValue("");
  await expect(page.locator("#preserve-mirror-flag")).not.toBeChecked();
  await expect(page.locator("#preserve-mirror-nested")).toHaveValue("嵌套初值");
  await expect(page.locator("#preserve-mirror-sibling")).toHaveValue("保留兄弟");
  await expect(page.locator("#preserve-mirror-row")).toHaveValue("");
  await expect(page.locator("#preserve-mirror-row-sibling")).toHaveValue("数组兄弟");
}

test("preserve=false retains continuing fields and resets only removed fields", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await open(page);
  await edit(page);
  await version(page, "same");
  await expect(page.locator("#preserve-reset")).toHaveValue("临时初值");
  await expect(page.locator("#preserve-absent")).toHaveValue("临时属性");
  await expect(page.locator("#clear-reset")).toHaveValue("整表单编辑");
  await version(page, "compact");
  await expect(page.locator("#preserve-reset")).toHaveCount(0);
  await restored(page);
  await version(page, "full");
  await expect(page.locator("#preserve-reset")).toHaveValue("初始值");
  await expect(page.locator("#preserve-absent")).toHaveValue("");
  await expect(page.locator("#preserve-keep")).toHaveValue("保留编辑");
  expect(errors).toEqual([]);
});

test("whole Form removal cleans fields before clearOnDestroy and remount respects later assignments", async ({
  page,
}) => {
  await open(page);
  await edit(page);
  await version(page, "hidden");
  await restored(page);
  await expect(page.locator("#clear-mirror")).toHaveValue("");
  await version(page, "full");
  await restored(page);
  await expect(page.locator("#clear-reset")).toHaveValue("初始值");
  await page.locator("#preserve-reset").fill("第二次编辑");
  await version(page, "hidden");
  await restored(page);
  await page.locator("#preserve-assign").click();
  await version(page, "again");
  await expect(page.locator("#preserve-reset")).toHaveValue("卸载后赋值");
  await expect(page.locator("#preserve-keep")).toHaveValue("保留编辑");
});

test("reset remounts controls without unregister cleanup or affecting another Form", async ({
  page,
}) => {
  await open(page);
  await edit(page);
  const old = await page.locator("#preserve-reset").elementHandle();
  await page.locator("#preserve-reset-all").click();
  expect(await old?.evaluate((node) => node.isConnected)).toBe(false);
  await expect(page.locator("#preserve-reset")).toHaveValue("初始值");
  await expect(page.locator("#preserve-keep")).toHaveValue("");
  await expect(page.locator("#clear-reset")).toHaveValue("整表单编辑");
  await page.locator("#preserve-reset").fill("重新监听");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("重新监听");
});

test("Region cleanup precedes prepared model patches so removed siblings cannot reappear", async ({
  page,
}) => {
  await open(page);
  await edit(page);
  await page.route("**/actions/form-preserve", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.operations = [
      {
        type: "model.patch",
        target: "form-preserve-form",
        data: { path: ["keep"], value: "命令赋值", merge: false },
      },
    ];
    await route.fulfill({ response, json: data });
  });
  await version(page, "compact");
  await expect(page.locator("#preserve-keep")).toHaveValue("命令赋值");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("初始值");
  await expect(page.locator("#preserve-mirror-absent")).toHaveValue("");
  await expect(page.locator("#preserve-mirror-flag")).not.toBeChecked();
});

test("Region cleanup retains removal semantics and accepts a newer overlapping HTTP assignment", async ({
  page,
}) => {
  let cleanupReady = false,
    assignmentReady = false,
    releaseCleanup: (() => void) | undefined,
    releaseAssignment: (() => void) | undefined;
  const cleanupGate = new Promise<void>((resolve) => {
      releaseCleanup = resolve;
    }),
    assignmentGate = new Promise<void>((resolve) => {
      releaseAssignment = resolve;
    });
  await page.route("**/actions/form-preserve", async (route) => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    cleanupReady = true;
    await cleanupGate;
    await route.fulfill({ response });
  });
  await page.route("**/actions/query-watch", async (route) => {
    const response = await route.fetch(),
      result = await response.json();
    expect(response.status()).toBe(200);
    result.operations = [
      {
        type: "model.patch",
        target: "form-preserve-form",
        data: { path: ["keep"], value: "较新的 HTTP 赋值", merge: false },
      },
    ];
    assignmentReady = true;
    await assignmentGate;
    await route.fulfill({ response, json: result });
  });
  await open(page);
  await page.locator("#preserve-reset").fill("请求前编辑");
  await page.locator("#preserve-version").fill("compact");
  await expect.poll(() => cleanupReady).toBe(true);
  await page.locator("#preserve-reset").fill("等待期间的待删除字段");
  await page.locator("#query-name").fill("trigger overlapping response");
  await expect.poll(() => assignmentReady).toBe(true);
  releaseCleanup?.();
  await expect(page.locator("#preserve-form")).toHaveAttribute("data-form-generation", "compact");
  await expect(page.locator("#preserve-reset")).toHaveCount(0);
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("初始值");
  releaseAssignment?.();
  await expect(page.locator("#preserve-keep")).toHaveValue("较新的 HTTP 赋值");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("初始值");
});

test("failed Region mount restores removed field values and metadata and leaves the next update usable", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await open(page);
  await edit(page);
  await page.locator("#preserve-reset").fill("");
  const item = page.locator("[data-antgo-form-item]:has(#preserve-reset)");
  await expect(item.getByRole("alert")).toHaveText("此字段必填");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "preserve-keep" &&
        this.closest('[data-form-generation="fail"]')
      )
        throw new Error("injected preserve mount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#preserve-version").fill("fail");
  await expect.poll(() => errors.join(" ")).toContain("injected preserve mount failure");
  await expect(page.locator("#preserve-form")).toHaveAttribute("data-form-generation", "full");
  await expect(page.locator("#preserve-reset")).toHaveValue("");
  await expect(page.locator("#preserve-absent")).toHaveValue("临时属性");
  await expect(page.locator("#preserve-mirror-flag")).toBeChecked();
  await expect(item.getByRole("alert")).toHaveText("此字段必填");
  await version(page, "compact");
  await restored(page);
  await version(page, "full");
  await expect(item.getByRole("alert")).toBeHidden();
  await page.locator("#preserve-reset").fill("已恢复监听");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("已恢复监听");
});

test("explicit external destroy unregisters a field before removal and mount registers it again", async ({
  page,
}) => {
  await open(page);
  await edit(page);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    const input = document.getElementById("preserve-reset");
    const item = input?.closest<HTMLElement>("[data-antgo-form-item]");
    if (!script || !item?.parentElement) throw new Error("fixture missing");
    const runtime = await import(script.src);
    const retained = { node: item, parent: item.parentElement, next: item.nextSibling };
    Object.assign(window, { __preserveRemoved: retained });
    runtime.destroy(item);
    item.remove();
  });
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("初始值");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    const saved = (
      window as unknown as {
        __preserveRemoved: { node: HTMLElement; parent: HTMLElement; next: Node | null };
      }
    ).__preserveRemoved;
    if (!script || !saved) throw new Error("fixture missing");
    const runtime = await import(script.src);
    saved.parent.insertBefore(saved.node, saved.next);
    await runtime.mount(saved.node);
  });
  await expect(page.locator("#preserve-reset")).toHaveValue("初始值");
  await page.locator("#preserve-reset").fill("");
  await expect(
    page.locator("[data-antgo-form-item]:has(#preserve-reset)").getByRole("alert"),
  ).toHaveText("此字段必填");
  await page.locator("#preserve-reset").fill("外部挂载编辑");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("外部挂载编辑");
  await expect(page.locator("#preserve-absent")).toHaveValue("临时属性");
});

test("fixed upstream React lifecycle confirms cleanup order and exact missing/null/false values", async ({
  page,
}) => {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("@rc-component/form/package.json").version).toBe("1.8.6");
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {flushSync} from 'react-dom';
      import Form,{Field,useForm} from '@rc-component/form';
      export function probe(clearOnDestroy) {
        let form, show;
        function App() {
          [form]=useForm();
          const [visible,setVisible]=React.useState(true); show=setVisible;
          const names=[['keep'],['reset'],['absent'],['nullable'],['flag'],['nested','reset'],['rows',0,'reset']];
          return visible ? React.createElement(Form,{form,preserve:false,clearOnDestroy,initialValues:{reset:'initial',nullable:null,flag:false,nested:{reset:'nested',sibling:'object sibling'},rows:[{sibling:'array sibling'}]}},
            ...names.map(name=>React.createElement(Field,{key:JSON.stringify(name),name,preserve:name[0]==='keep'?true:undefined},React.createElement('input')))) : null;
        }
        const container=document.createElement('div');document.body.append(container);
        const root=createRoot(container);
        flushSync(()=>root.render(React.createElement(App)));
        form.setFieldsValue({keep:'retained',reset:'edited',absent:'new',nullable:'edited',flag:true,nested:{reset:'edited'},rows:[{reset:'edited',sibling:'array sibling'}]});
        flushSync(()=>show(false));
        const hidden=JSON.stringify(form.getFieldsValue(true));
        form.setFieldValue(['reset'],'assigned while unmounted');
        flushSync(()=>show(true));
        const remount=JSON.stringify(form.getFieldsValue(true));
        root.unmount();container.remove();
        return {hidden,remount};
      }
    `,
    },
    bundle: true,
    format: "esm",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("missing upstream lifecycle test module");
  await page.route("**/_form-oracle.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async () => {
    const url = "/_form-oracle.js";
    const { probe } = (await import(url)) as {
      probe: (clear: boolean) => { hidden: string; remount: string };
    };
    return { normal: probe(false), clear: probe(true) };
  });
  const hidden = {
    keep: "retained",
    reset: "initial",
    nullable: null,
    flag: false,
    nested: { reset: "nested", sibling: "object sibling" },
    rows: [{ sibling: "array sibling" }],
  };
  expect(JSON.parse(actual.normal.hidden)).toEqual(hidden);
  expect(JSON.parse(actual.normal.remount)).toEqual({
    ...hidden,
    reset: "assigned while unmounted",
  });
  expect(JSON.parse(actual.clear.hidden)).toEqual({});
  expect(JSON.parse(actual.clear.remount)).toEqual({
    reset: "assigned while unmounted",
    nullable: null,
    flag: false,
    nested: { reset: "nested", sibling: "object sibling" },
    rows: [{ sibling: "array sibling" }],
  });
});

test("rejected response leaves preview cleanup and original field registrations untouched", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await open(page);
  await edit(page);
  await page.route("**/actions/form-preserve", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.operations = [
      {
        type: "model.patch",
        target: "form-preserve-form",
        data: { path: ["reset"], value: false, merge: false },
      },
    ];
    await route.fulfill({ response, json: data });
  });
  await page.locator("#preserve-version").fill("compact");
  await expect.poll(() => errors.join(" ")).toContain("model codec string");
  await expect(page.locator("#preserve-form")).toHaveAttribute("data-form-generation", "full");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("临时初值");
  await expect(page.locator("#preserve-mirror-absent")).toHaveValue("临时属性");
  await page.locator("#preserve-reset").fill("");
  await expect(
    page.locator("[data-antgo-form-item]:has(#preserve-reset)").getByRole("alert"),
  ).toHaveText("此字段必填");
});

test("failed remount rolls back initial-value merging and retired metadata", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await open(page);
  await edit(page);
  await version(page, "hidden");
  await page.locator("#preserve-assign").click();
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "preserve-keep" &&
        this.closest('[data-form-generation="fail"]')
      )
        throw new Error("injected retired remount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#preserve-version").fill("fail");
  await expect.poll(() => errors.join(" ")).toContain("injected retired remount failure");
  await expect(page.locator("#preserve-form")).toHaveCount(0);
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("卸载后赋值");
  await expect(page.locator("#clear-mirror")).toHaveValue("");
  await version(page, "full");
  await expect(page.locator("#preserve-reset")).toHaveValue("卸载后赋值");
  await expect(page.locator("#preserve-keep")).toHaveValue("保留编辑");
  await expect(page.locator("#clear-reset")).toHaveValue("初始值");
});

test("changed Form preserve governs removed inherited fields while explicit Item overrides win", async ({
  page,
}) => {
  await open(page);
  await edit(page);
  await version(page, "preserve-all");
  await expect(page.locator("#preserve-mirror-reset")).toHaveValue("临时初值");
  await expect(page.locator("#preserve-mirror-absent")).toHaveValue("临时属性");
  await expect(page.locator("#preserve-mirror-flag")).toBeChecked();
  await expect(page.locator("#preserve-mirror-nullable")).toHaveValue("");
  await expect(page.locator("#preserve-keep")).toHaveValue("保留编辑");
  await version(page, "full");
  await expect(page.locator("#preserve-reset")).toHaveValue("临时初值");
  await version(page, "compact");
  await restored(page);
});
