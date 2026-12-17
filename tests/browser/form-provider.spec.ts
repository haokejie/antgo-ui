import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

type Dynamic = {
  kind: string;
  scalar?: string | boolean;
  object?: { fields: Record<string, Dynamic> };
  array?: { length: number; items: Record<string, Dynamic> };
};
type Handle = { form: string; model: string; token: string; codec: string };
type Entry = {
  kind: string;
  data: {
    name?: Dynamic;
    changedFields?: { name: (string | number)[]; validating: boolean }[];
    forms?: Record<string, Handle>;
    values?: Dynamic;
  };
};
let providerProbe = 0;
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function monitor(page: Page) {
  const entries: Entry[] = [],
    errors: string[] = [];
  page.on("request", (r) => {
    const kind = r.url().match(/\/actions\/provider-((inner|outer|own)-(change|finish))$/)?.[1];
    if (kind) entries.push({ kind, data: r.postDataJSON().data });
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return { entries, errors };
}
async function version(page: Page, value: string) {
  const before = await page.locator("#provider-editor").getAttribute("data-antgo-revision");
  await page.locator("#provider-version").fill(value);
  await expect(page.locator("#provider-editor")).not.toHaveAttribute(
    "data-antgo-revision",
    before ?? "",
  );
}
async function currentForms(page: Page, log: ReturnType<typeof monitor>) {
  log.entries.length = 0;
  await page.locator("#provider-target-name").fill(`probe-${++providerProbe}`);
  await expect.poll(() => log.entries.filter((e) => e.kind === "outer-change").length).toBe(1);
  const forms = log.entries.find((e) => e.kind === "outer-change")?.data.forms;
  if (!forms) throw Error("missing live forms");
  return forms;
}
async function runtime(page: Page, id: string, operation: "destroy" | "mount") {
  await page.locator(`#${id}`).evaluate(async (root, operation) => {
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script) throw Error("missing runtime");
    const api = await import(script.src);
    await api[operation](root);
  }, operation);
}

test("nested Providers precede the Form callback for every field phase and expose live handles only", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#provider-source-name").fill("changed");
  await expect.poll(() => log.entries.length).toBe(9);
  expect(log.entries.map((e) => e.kind)).toEqual([
    "inner-change",
    "outer-change",
    "own-change",
    "inner-change",
    "outer-change",
    "own-change",
    "inner-change",
    "outer-change",
    "own-change",
  ]);
  expect(Object.keys(log.entries[0]?.data.forms ?? {})).toEqual(["source"]);
  expect(Object.keys(log.entries[1]?.data.forms ?? {}).sort()).toEqual(["source", "target"]);
  const actor = log.entries[0]?.data.forms?.source;
  expect(actor).toMatchObject({ form: "provider-source", model: "form-provider-source" });
  expect(actor?.token).toBeTruthy();
  expect(JSON.parse(actor?.codec ?? "").kind).toBe("object");
  expect(JSON.stringify(log.entries[0]?.data.forms)).not.toContain("源初值");
  expect(log.entries[0]?.data.name).toEqual({ kind: "string", scalar: "source" });
  expect(log.errors).toEqual([]);
});

test("Provider change fires without Form own bindings, and unnamed Forms stay outside the instance map", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#provider-target-name").fill("target edit");
  await expect.poll(() => log.entries.length).toBe(1);
  expect(log.entries[0]?.kind).toBe("outer-change");
  log.entries.length = 0;
  await page.locator("#provider-anonymous-name").fill("anonymous");
  await expect.poll(() => log.entries.length).toBe(2);
  expect(log.entries.map((e) => e.kind)).toEqual(["inner-change", "outer-change"]);
  expect(log.entries[0]?.data.name).toEqual({ kind: "undefined" });
  expect(Object.keys(log.entries[0]?.data.forms ?? {})).toEqual(["source"]);
  await version(page, "empty");
  log.entries.length = 0;
  await page.locator("#provider-anonymous-name").fill("empty-name");
  await expect.poll(() => log.entries.length).toBe(2);
  expect(log.entries[0]?.data.name).toEqual({ kind: "string", scalar: "" });
  expect(Object.keys(log.entries[0]?.data.forms ?? {})).toEqual(["source"]);
  expect(log.errors).toEqual([]);
});

test("Provider successful finish preserves holes and false and performs live cross-Form actions and reads", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#provider-submit").click();
  await expect(page.locator("#provider-target-name")).toHaveValue("来自源表单：源初值");
  await expect(page.locator("#provider-query-result")).toHaveText(
    "目标实例当前名称：来自源表单：源初值",
  );
  await expect(page.locator("#provider-finished")).toBeChecked();
  await expect(page.locator("#provider-captured")).not.toBeChecked();
  const finishes = log.entries.filter((e) => e.kind.endsWith("finish"));
  expect(finishes.map((e) => e.kind)).toEqual(["inner-finish", "outer-finish", "own-finish"]);
  expect(finishes[0]?.data.values).toEqual({
    kind: "object",
    object: {
      fields: {
        name: { kind: "string", scalar: "源初值" },
        flag: { kind: "boolean", scalar: false },
        rows: {
          kind: "array",
          array: { length: 2, items: { 1: { kind: "string", scalar: "第二项" } } },
        },
      },
    },
  });
  expect(log.errors).toEqual([]);
});

test("failed submit notifies field phases but never Provider finish", async ({ page }) => {
  const log = monitor(page);
  await open(page);
  await page.locator("#provider-source-name").fill("");
  await expect.poll(() => log.entries.length).toBe(9);
  log.entries.length = 0;
  await page.locator("#provider-submit").click();
  await expect(page.locator("#provider-source-name")).toHaveAttribute("aria-invalid", "true");
  await expect.poll(() => log.entries.length).toBe(6);
  expect(log.entries.some((e) => e.kind.endsWith("finish"))).toBe(false);
  expect(log.errors).toEqual([]);
});

test("a delayed Provider response captures current target state and validates current values without overwriting a newer edit", async ({
  page,
}) => {
  const log = monitor(page);
  let release: () => void = () => {
    throw Error("missing release");
  };
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrived = false;
  await page.route("**/actions/provider-outer-finish", async (route) => {
    const response = await route.fetch();
    arrived = true;
    await wait;
    await route.fulfill({ response });
  });
  try {
    await open(page);
    await page.locator("#provider-submit").click();
    await expect.poll(() => arrived).toBe(true);
    await page.locator("#provider-target-name").fill("newer edit");
    release();
    await expect(page.locator("#provider-captured")).toBeChecked();
    await expect(page.locator("#provider-query-result")).toHaveText("目标实例当前名称：newer edit");
    await expect(page.locator("#provider-target-name")).toHaveValue("newer edit");
    expect(log.errors).toEqual([]);
  } finally {
    release();
  }
});

test("stable Region replacement retains instance identity and restores the Provider context from the target Region", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const before = await currentForms(page, log);
  await version(page, "initial-again");
  const after = await currentForms(page, log);
  expect(after.source?.token).toBe(before.source?.token);
  expect(after.target?.token).toBe(before.target?.token);
  log.entries.length = 0;
  await page.locator("#provider-source-name").fill("after Region");
  await expect.poll(() => log.entries.length).toBe(9);
  expect(Object.keys(log.entries[1]?.data.forms ?? {}).sort()).toEqual(["source", "target"]);
  expect(log.errors).toEqual([]);
});

test("renaming updates registrations and resets create a fresh live instance", async ({ page }) => {
  const log = monitor(page);
  await open(page);
  const before = await currentForms(page, log);
  await version(page, "rename");
  const renamed = await currentForms(page, log);
  expect(Object.keys(renamed).sort()).toEqual(["renamed", "target"]);
  expect(renamed.renamed?.token).toBe(before.source?.token);
  await version(page, "reset");
  const fresh = await currentForms(page, log);
  expect(Object.keys(fresh).sort()).toEqual(["source", "target"]);
  expect(fresh.source?.token).not.toBe(before.source?.token);
  expect(log.errors).toEqual([]);
});

test("duplicate names use the last registration and unregistering it does not resurrect an older instance", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  await version(page, "duplicate");
  let forms = await currentForms(page, log);
  expect(forms.source?.form).toBe("provider-second");
  await runtime(page, "provider-second", "destroy");
  forms = await currentForms(page, log);
  expect(forms).not.toHaveProperty("source");
  await runtime(page, "provider-second", "mount");
  forms = await currentForms(page, log);
  expect(forms.source?.form).toBe("provider-second");
  expect(log.errors).toEqual([]);
});

test("unmounting a nested Provider clears ancestor mappings and remounting registers fresh identities", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const before = await currentForms(page, log);
  await version(page, "none");
  const empty = await currentForms(page, log);
  expect(Object.keys(empty)).toEqual(["target"]);
  await version(page, "initial");
  const after = await currentForms(page, log);
  expect(Object.keys(after).sort()).toEqual(["source", "target"]);
  expect(after.source?.token).not.toBe(before.source?.token);
  expect(log.errors).toEqual([]);
});

test("failed Provider subtree mount restores its registrations and live identities without change callbacks", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const before = await currentForms(page, log);
  log.entries.length = 0;
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let failed = false;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        !failed &&
        this instanceof HTMLInputElement &&
        this.id === "provider-source-name" &&
        args[0] === "input"
      ) {
        failed = true;
        throw Error("Provider mount failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#provider-version").fill("duplicate");
  await expect.poll(() => log.errors.join(" ")).toContain("Provider mount failure");
  expect(log.entries).toEqual([]);
  const after = await currentForms(page, log);
  expect(after.source?.form).toBe(before.source?.form);
  expect(after.source?.token).toBe(before.source?.token);
  expect(after).not.toHaveProperty("provider-second");
});

test("a real unmount rejects old instance commands and a fresh Provider event can target the remounted Form", async ({
  page,
}) => {
  const log = monitor(page);
  let release: () => void = () => {
    throw Error("missing release");
  };
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrived = false;
  await page.route("**/actions/provider-outer-finish", async (route) => {
    const response = await route.fetch();
    arrived = true;
    await wait;
    await route.fulfill({ response });
  });
  try {
    await open(page);
    const oldToken = await page.locator("#provider-target").getAttribute("data-antgo-instance");
    await page.locator("#provider-submit").click();
    await expect.poll(() => arrived).toBe(true);
    await runtime(page, "provider-target", "destroy");
    await runtime(page, "provider-target", "mount");
    expect(await page.locator("#provider-target").getAttribute("data-antgo-instance")).not.toBe(
      oldToken,
    );
    release();
    await expect.poll(() => log.errors.join(" ")).toContain("instance is no longer mounted");
    await expect(page.locator("#provider-target-name")).toHaveValue("目标初值");
    await expect(page.locator("#provider-finished")).not.toBeChecked();
    await page.locator("#provider-submit").click();
    await expect(page.locator("#provider-query-result")).toHaveText(
      "目标实例当前名称：来自源表单：源初值",
    );
  } finally {
    release();
  }
});

test("guarded actions and captures compose with a stable Form replacement in the same response", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const forms = await currentForms(page, log);
  const token = forms.source?.token;
  if (!token) throw Error("missing source handle");
  await page.route("**/actions/provider-version", async (route) => {
    const response = await route.fetch(),
      data = await response.json();
    data.operations.push(
      {
        type: "form.instance",
        target: "provider-source",
        data: {
          token,
          operations: [
            {
              type: "model.patch",
              target: "form-provider-source",
              data: { path: ["name"], value: "原子更新名称", merge: false },
            },
          ],
        },
      },
      {
        type: "form.read",
        target: "provider-source",
        data: {
          read: {
            form: "provider-source",
            model: "form-provider-source",
            instance: token,
            query: { kind: "touched", name: ["name"], all: false, allTouched: false },
            result: { kind: "boolean" },
          },
          destination: "provider-captured",
        },
      },
    );
    await route.fulfill({ response, json: data });
  });
  await version(page, "same-transaction");
  await expect(page.locator("#provider-source-name")).toHaveValue("原子更新名称");
  await expect(page.locator("#provider-captured")).toBeChecked();
  expect(await page.locator("#provider-source").getAttribute("data-antgo-instance")).toBe(token);
  expect(log.errors).toEqual([]);
});

test("Provider marker deactivation suppresses its descendants until remount without destroying their stores", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const token = await page.locator("#provider-source").getAttribute("data-antgo-instance");
  await runtime(page, "provider-inner", "destroy");
  await page.locator("#provider-source-name").fill("while disabled");
  await expect(page.locator("#provider-source-name")).toHaveValue("while disabled");
  await expect.poll(() => log.entries.filter((e) => e.kind === "own-change").length).toBe(3);
  expect(log.entries.some((e) => e.kind === "inner-change" || e.kind === "outer-change")).toBe(
    false,
  );
  await runtime(page, "provider-inner", "mount");
  log.entries.length = 0;
  await page.locator("#provider-source-name").fill("active again");
  await expect.poll(() => log.entries.length).toBe(9);
  expect(await page.locator("#provider-source").getAttribute("data-antgo-instance")).toBe(token);
  expect(log.errors).toEqual([]);
});

test("a Provider parent inconsistent with its restored configuration rolls back without losing the old registry", async ({
  page,
}) => {
  const log = monitor(page);
  await open(page);
  const before = await currentForms(page, log);
  log.entries.length = 0;
  await page.route("**/actions/provider-version", async (route) => {
    const response = await route.fetch(),
      data = await response.json();
    const fragment = data.fragments[0];
    fragment.html = await page.evaluate((html: string) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      const marker = template.content.querySelector<HTMLElement>("[data-antgo-form-provider]");
      if (!marker) throw Error("missing Provider fixture");
      const props = JSON.parse(marker.dataset.antgoProps ?? "");
      if (props.parent !== "provider-outer") throw Error("unexpected Provider parent fixture");
      props.parent = "";
      marker.dataset.antgoProps = JSON.stringify(props);
      return template.innerHTML;
    }, fragment.html);
    await route.fulfill({ response, json: data });
  });
  await page.locator("#provider-version").fill("wrong-parent");
  await expect.poll(() => log.errors.join(" ")).toContain("Provider parent context mismatch");
  expect(log.entries).toEqual([]);
  const after = await currentForms(page, log);
  expect(after.source?.token).toBe(before.source?.token);
  expect(Object.keys(after).sort()).toEqual(["source", "target"]);
});

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} Provider default dark compact and strict CSP`, async ({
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
    await mkdir("/tmp/antgo-ui-qa/phase28", { recursive: true });
    try {
      await open(page);
      expect(await page.title()).toContain("Form");
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#provider-${theme}`).click();
        await expect
          .poll(() =>
            page
              .locator("#provider-panel")
              .evaluate((panel) => getComputedStyle(panel).backgroundColor),
          )
          .toBe(theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
        await page.locator("#provider-source-name").fill(`source-${theme}`);
        await page.locator("#provider-submit").click();
        await expect(page.locator("#provider-query-result")).toHaveText(
          `目标实例当前名称：来自源表单：source-${theme}`,
        );
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        const height = await page
          .locator("#provider-panel")
          .evaluate((p) => p.getBoundingClientRect().height);
        await page.setViewportSize({ width: viewport.width, height: Math.ceil(height) + 180 });
        await page
          .locator("#provider-panel")
          .evaluate((p) => window.scrollTo(0, p.getBoundingClientRect().top + scrollY - 90));
        await page.locator("#provider-panel").screenshot({
          path: `/tmp/antgo-ui-qa/phase28/${mobile ? "touch" : "desktop"}-${theme}.png`,
          animations: "disabled",
        });
        await page.setViewportSize(viewport);
      }
      expect(log.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

test("pinned rc-form confirms nested callback order, unnamed events and duplicate registration lifecycle", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import Form,{Field,FormProvider}from'@rc-component/form';export async function probe(){const events=[];let first,second,target,anonymous,hideSecond;function Second(){const [show,setShow]=React.useState(true);hideSecond=()=>setShow(false);return show?React.createElement(Form,{name:'same',ref:f=>second=f},React.createElement(Field,{name:'name'},React.createElement('input'))):null;}const root=createRoot(document.createElement('div'));const settle=()=>new Promise(r=>setTimeout(r,0));const on=(kind)=>(name,info)=>events.push({kind,name,forms:Object.keys(info.forms),first:info.forms.same?.getFieldValue===first?.getFieldValue,second:info.forms.same?.getFieldValue===second?.getFieldValue});
 const render=show=>flushSync(()=>root.render(React.createElement(FormProvider,{onFormChange:on('outer-change'),onFormFinish:on('outer-finish')},React.createElement(Form,{name:'target',ref:f=>target=f},React.createElement(Field,{name:'name'},React.createElement('input'))),React.createElement(FormProvider,{onFormChange:on('inner-change'),onFormFinish:on('inner-finish')},React.createElement(Form,{key:'first',name:'same',ref:f=>first=f,onFieldsChange:()=>events.push({kind:'own-change'}),onFinish:()=>events.push({kind:'own-finish'})},React.createElement(Field,{name:'name',rules:[{required:true}]},React.createElement('input'))),React.createElement(Second,{key:'second'}),React.createElement(Form,{key:'anonymous',ref:f=>anonymous=f},React.createElement(Field,{name:'name'},React.createElement('input')))))));
 render(true);await settle();first.submit();await settle();await settle();const invalid=events.splice(0);first.setFieldsValue({name:'valid'});first.submit();await settle();await settle();const finished=events.splice(0);anonymous.validateFields();await settle();events.length=0;target.getInternalHooks('RC_FORM_INTERNAL_HOOKS').dispatch({type:'updateValue',namePath:['name'],value:'edit'});await settle();const duplicate=events.splice(0);flushSync(()=>hideSecond());await settle();target.getInternalHooks('RC_FORM_INTERNAL_HOOKS').dispatch({type:'updateValue',namePath:['name'],value:'again'});await settle();const removed=events.splice(0);anonymous.getInternalHooks('RC_FORM_INTERNAL_HOOKS').dispatch({type:'updateValue',namePath:['name'],value:'anon'});await settle();const unnamed=events.splice(0);flushSync(()=>root.unmount());return{invalid,finished,duplicate,removed,unnamed}}
 `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "providerOracle",
    platform: "browser",
  });
  const script = bundle.outputFiles[0];
  if (!script) throw Error("missing oracle");
  await page.goto("about:blank");
  await page.addScriptTag({ content: script.text });
  type OracleEntry = {
    kind: string;
    name?: string;
    forms?: string[];
    first?: boolean;
    second?: boolean;
  };
  const data = await page.evaluate(() =>
    (
      globalThis as unknown as {
        providerOracle: {
          probe: () => Promise<
            Record<"invalid" | "finished" | "duplicate" | "removed" | "unnamed", OracleEntry[]>
          >;
        };
      }
    ).providerOracle.probe(),
  );
  expect(data.invalid.some((e) => e.kind.endsWith("finish"))).toBe(false);
  expect(data.finished.filter((e) => e.kind.endsWith("finish")).map((e) => e.kind)).toEqual([
    "inner-finish",
    "outer-finish",
    "own-finish",
  ]);
  expect(data.duplicate[0]?.second).toBe(true);
  expect(data.removed[0]?.forms).not.toContain("same");
  expect(data.unnamed.map((e) => e.kind)).toEqual(["inner-change", "outer-change"]);
  expect(data.unnamed[0]?.name).toBeUndefined();
});
