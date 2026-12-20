import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

const rows = (page: Page) => page.locator("#fields-list-editor [data-list-key]");
async function open(page: Page) {
  await page.goto("/components/form?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function errors(page: Page) {
  const log: string[] = [];
  page.on("pageerror", (e) => log.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") log.push(m.text());
  });
  return log;
}
async function revision(page: Page) {
  return Number(await page.locator("#fields-list-editor").getAttribute("data-antgo-revision"));
}

test("List field updates keep the Form, persistent controls, identity and touched metadata", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const token = await page.locator("#fields-list-form").getAttribute("data-antgo-instance");
  await page.evaluate(() => {
    (globalThis as unknown as { phase31Nodes: Element[] }).phase31Nodes = [
      document.getElementById("fields-list-form"),
      document.getElementById("fields-list-note"),
    ] as Element[];
  });
  await page.locator("#fields-list-note").fill("outside edit");
  await expect(page.locator("#fields-list-note-touched")).toHaveText("true");
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  expect(
    await page.evaluate(() => {
      const nodes = (globalThis as unknown as { phase31Nodes: Element[] }).phase31Nodes;
      return (
        nodes[0] === document.getElementById("fields-list-form") &&
        nodes[1] === document.getElementById("fields-list-note")
      );
    }),
  ).toBe(true);
  await expect(page.locator("#fields-list-form")).toHaveAttribute(
    "data-antgo-instance",
    token as string,
  );
  await expect(page.locator("#fields-list-note")).toHaveValue("outside edit");
  await expect(page.locator("#fields-list-note-touched")).toHaveText("true");
  await expect(page.locator("#fields-list-editor form")).toHaveCount(0);
  await page.locator("#fields-list-submit").click();
  await expect(page.locator("#fields-list-result")).toHaveValue(/"note":"outside edit"/);
  await expect(page.locator("#fields-list-finished")).toBeChecked();
  expect(log).toEqual([]);
});

test("a newly added field starts with the same metadata as pinned rc-form", async ({ page }) => {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("@rc-component/form/package.json").version).toBe("1.8.6");
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field,List,useForm} from '@rc-component/form';
 export function fresh(){let form,ops,meta;function App(){[form]=useForm();return React.createElement(Form,{form,initialValues:{members:[{name:'甲'},{name:'乙'}]}},React.createElement(List,{name:'members'},(items,operations)=>{ops=operations;return items.map(item=>React.createElement(Field,{key:item.key,name:[item.name,'name']},(_control,info)=>{if(item.name===2)meta=info;return null;}));}));}
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);flushSync(()=>root.render(React.createElement(App)));flushSync(()=>ops.add({name:'新增'}));const result={touched:meta.touched,validated:meta.validated,validating:meta.validating,errors:meta.errors,warnings:meta.warnings};root.unmount();container.remove();return result;}
 `,
    },
    bundle: true,
    format: "esm",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw Error("missing metadata oracle bundle");
  await page.route("**/_fields-list-meta-oracle.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  type Meta = {
    touched: boolean;
    validated: boolean;
    validating: boolean;
    errors: string[];
    warnings: string[];
  };
  let meta: Meta | undefined;
  page.on("request", (request) => {
    if (!request.url().endsWith("/actions/list-fields-fields")) return;
    const field = request
      .postDataJSON()
      .data.allFields.find(
        (field: { name: unknown }) => JSON.stringify(field.name) === '["members",2,"name"]',
      );
    if (field)
      meta = {
        touched: field.touched,
        validated: field.validated,
        validating: field.validating,
        errors: field.errors,
        warnings: field.warnings,
      };
  });
  await page.goto("/components/form?fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const native = await page.evaluate(async () => {
    const url = "/_fields-list-meta-oracle.js";
    return (await import(url)).fresh();
  });
  expect(native).toEqual({
    touched: false,
    validated: false,
    validating: false,
    errors: [],
    warnings: [],
  });
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  await expect.poll(() => meta).toEqual(native);
  const input = rows(page).last().getByLabel("成员 3");
  const item = await input.evaluate(
    (node) => node.closest<HTMLElement>("[data-antgo-form-item]")?.id,
  );
  if (!item) throw Error("missing new field Item");
  await expect(page.locator(`#${item}`)).toHaveAttribute("data-antgo-status", "");
  await input.fill("用户编辑");
  await expect
    .poll(() => meta)
    .toMatchObject({ touched: true, validated: true, validating: false });
});

test("stable List keys move field metadata and focus to the new current path", async ({ page }) => {
  const log = errors(page);
  await open(page);
  const first = rows(page).first();
  const key = await first.getAttribute("data-list-key");
  const id = await first.getByLabel("成员 1").getAttribute("id");
  await first.getByLabel("成员 1").fill("");
  await expect(first).toContainText("请输入局部成员姓名");
  await first.getByLabel("成员 1").focus();
  await first
    .getByRole("button", { name: "移至末尾", exact: true })
    .evaluate((node) => (node as HTMLButtonElement).click());
  await expect(rows(page).last()).toHaveAttribute("data-list-key", key as string);
  await expect(rows(page).last().getByLabel("成员 2")).toHaveAttribute("id", id as string);
  await expect(rows(page).last()).toContainText("请输入局部成员姓名");
  await expect(rows(page).last().getByLabel("成员 2")).toBeFocused();
  await expect(rows(page).first()).not.toContainText("请输入局部成员姓名");
  expect(log).toEqual([]);
});

test("manual validating and warnings follow the row without starting a validator request", async ({
  page,
}) => {
  const log = errors(page);
  let requests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/list-fields-validate")) requests++;
  });
  await open(page);
  const first = rows(page).first();
  const item = await first
    .getByLabel("成员 1")
    .evaluate((node) => node.closest<HTMLElement>("[data-antgo-form-item]")?.id);
  if (!item) throw Error("missing named row Item");
  await first.getByRole("button", { name: "设置手工校验中", exact: true }).click();
  await expect(page.locator(`#${item}`)).toHaveAttribute("data-antgo-status", "validating");
  await first.getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows(page).last().locator(`#${item}`)).toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  await expect(rows(page).last()).toContainText("行校验警告");
  expect(requests).toBe(0);
  expect(log).toEqual([]);
});

test("nested List and NoStyle errors follow their stable row across reorders", async ({ page }) => {
  const log = errors(page);
  await open(page);
  const key = await rows(page).first().getAttribute("data-list-key");
  await rows(page).first().getByLabel("局部标签", { exact: true }).fill("");
  await expect(rows(page).first()).toContainText("标签必填");
  await rows(page).first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows(page).last()).toHaveAttribute("data-list-key", key as string);
  await expect(rows(page).last()).toContainText("标签必填");
  await rows(page).last().getByLabel("局部标签", { exact: true }).fill("restored");
  await rows(page).last().getByRole("button", { name: "新增标签", exact: true }).click();
  await expect(rows(page).last().getByLabel("局部标签", { exact: true })).toHaveCount(2);
  await expect(rows(page).last().getByLabel("局部标签", { exact: true }).first()).toHaveValue(
    "restored",
  );
  await rows(page).last().getByRole("button", { name: "删除标签", exact: true }).last().click();
  await expect(rows(page).last().getByLabel("局部标签", { exact: true })).toHaveCount(1);
  expect(log).toEqual([]);
});

test("full reset restores persistent Item defaults, List structure and clean metadata", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const token = await page.locator("#fields-list-form").getAttribute("data-antgo-instance");
  await page.locator("#fields-list-note").fill("edited");
  await rows(page).first().getByLabel("成员 1").fill("");
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  await page.locator("#fields-list-reset").click();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator("#fields-list-note")).toHaveValue("持久初值");
  await expect(rows(page).first().getByLabel("成员 1")).toHaveValue("甲");
  await expect(page.locator("#fields-list-note-touched")).toHaveText("false");
  await expect(page.locator("#fields-list-form")).toHaveAttribute(
    "data-antgo-instance",
    token as string,
  );
  await expect(page.locator("#fields-list-editor")).not.toContainText("请输入局部成员姓名");
  expect(log).toEqual([]);
});

test("scoped reset of a persistent field preserves List values and errors", async ({ page }) => {
  const log = errors(page);
  await open(page);
  await page.locator("#fields-list-note").fill("edited");
  await rows(page).first().getByLabel("成员 1").fill("");
  await expect(rows(page).first()).toContainText("请输入局部成员姓名");
  const before = await revision(page);
  await page.locator("#fields-list-reset-note").click();
  await expect(page.locator("#fields-list-editor")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
  await expect(page.locator("#fields-list-note")).toHaveValue("持久初值");
  await expect(page.locator("#fields-list-note-touched")).toHaveText("false");
  await expect(rows(page).first().getByLabel("成员 1")).toHaveValue("");
  await expect(rows(page).first()).toContainText("请输入局部成员姓名");
  expect(log).toEqual([]);
});

test("pending validation resumes at the moved row's current index and ignores its old response", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const names: unknown[] = [];
  await page.route("**/actions/list-fields-validate", async (route) => {
    names.push(route.request().postDataJSON().data.name);
    if (names.length === 1) {
      const response = await route.fetch();
      await gate;
      const json = await response.json();
      json.validation.errors = ["obsolete row"];
      await route.fulfill({ response, json });
    } else await route.continue();
  });
  await open(page);
  await rows(page).first().getByLabel("成员 1").fill("pending");
  await expect.poll(() => names.length).toBe(1);
  await rows(page).first().getByRole("button", { name: "移至末尾", exact: true }).click();
  await expect(rows(page).last().getByLabel("成员 2")).toHaveValue("pending");
  await expect.poll(() => names.length).toBeGreaterThan(1);
  expect(names).toContainEqual(["members", 1, "name"]);
  release();
  await expect(page.locator("#fields-list-editor")).not.toContainText("obsolete row");
});

test("a pending persistent field is not canceled by a successful List transaction", async ({
  page,
}) => {
  const log = errors(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/actions/list-fields-validate", async (route) => {
    if (JSON.stringify(route.request().postDataJSON().data.name) !== '["note"]')
      return route.continue();
    calls++;
    const response = await route.fetch();
    await gate;
    await route.fulfill({ response });
  });
  await open(page);
  await page.locator("#fields-list-note").fill("pending outside");
  await expect.poll(() => calls).toBe(1);
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  expect(calls).toBe(1);
  await expect(page.locator("#fields-list-note-item")).toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  release();
  await expect(page.locator("#fields-list-note-item")).not.toHaveAttribute(
    "data-antgo-status",
    "validating",
  );
  expect(log).toEqual([]);
});

test("an edit outside the region makes an older structural snapshot obsolete", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let complete = false;
  await page.route("**/actions/form-list-fields", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
    complete = true;
  });
  const log = errors(page);
  await open(page);
  await page.locator("#fields-list-add").click();
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#fields-list-note").fill("newer edit");
  release();
  await expect.poll(() => complete).toBe(true);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator("#fields-list-editor")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#fields-list-form")).not.toHaveAttribute("aria-busy", "true");
  await page.unroute("**/actions/form-list-fields");
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  await expect(page.locator("#fields-list-note")).toHaveValue("newer edit");
  expect(log).toEqual([]);
});

test("failed field mount restores the previous Form config, model, errors and working registration", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#fields-list-note").fill("keep note");
  await rows(page).first().getByLabel("成员 1").fill("");
  await expect(rows(page).first()).toContainText("请输入局部成员姓名");
  const config = await page.locator("#fields-list-form").getAttribute("data-antgo-props");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let failed = false;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        !failed &&
        this instanceof HTMLInputElement &&
        this.hasAttribute("data-fields-list-name")
      ) {
        failed = true;
        throw Error("injected List field mount failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#fields-list-add").click();
  await expect.poll(() => log.join(" ")).toContain("injected List field mount failure");
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator("#fields-list-form")).toHaveAttribute(
    "data-antgo-props",
    config as string,
  );
  await expect(rows(page).first()).toContainText("请输入局部成员姓名");
  await expect(page.locator("#fields-list-note")).toHaveValue("keep note");
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  await rows(page).first().getByLabel("成员 1").fill("working");
  await page.locator("#fields-list-submit").click();
  await expect(page.locator("#fields-list-result")).toHaveValue(/"name":"working"/);
});

for (const kind of ["missing-command", "keys", "fixed-config"] as const)
  test(`reject inconsistent List field snapshot: ${kind}`, async ({ page }) => {
    const log = errors(page);
    await page.route("**/actions/form-list-fields", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      if (kind === "missing-command")
        data.operations = data.operations.filter(
          (command: { type: string }) => command.type !== "form.sync",
        );
      else
        data.fragments[0].html = await page.evaluate(
          ({ html, kind }) => {
            const template = document.createElement("template");
            template.innerHTML = html;
            const marker = template.content.querySelector<HTMLElement>("[data-antgo-form-sync]");
            if (!marker) throw Error("missing sync marker");
            const config = JSON.parse(marker.dataset.antgoProps ?? "");
            if (kind === "keys") config.lists[0].keys = [];
            else config.preserve = !config.preserve;
            marker.dataset.antgoProps = JSON.stringify(config);
            return template.innerHTML;
          },
          { html: data.fragments[0].html, kind },
        );
      await route.fulfill({ response, json: data });
    });
    await open(page);
    const config = await page.locator("#fields-list-form").getAttribute("data-antgo-props");
    await page.locator("#fields-list-add").click();
    const expected = {
      "missing-command": "synchronization command missing",
      keys: "invalid synchronized List snapshot",
      "fixed-config": "invalid field renderer synchronization",
    };
    await expect.poll(() => log.join(" ")).toContain(expected[kind]);
    await expect(rows(page)).toHaveCount(2);
    await expect(page.locator("#fields-list-form")).toHaveAttribute(
      "data-antgo-props",
      config as string,
    );
    await page.unroute("**/actions/form-list-fields");
    await page.locator("#fields-list-add").click();
    await expect(rows(page)).toHaveCount(3);
  });

test("external array assignments refresh only the managed fields", async ({ page }) => {
  const log = errors(page);
  await open(page);
  const token = await page.locator("#fields-list-form").getAttribute("data-antgo-instance");
  await page.locator("#fields-list-note").fill("persistent");
  await page.locator("#fields-list-replace").click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().getByLabel("成员 1")).toHaveValue("外部替换");
  await expect(page.locator("#fields-list-form")).toHaveAttribute(
    "data-antgo-instance",
    token as string,
  );
  await expect(page.locator("#fields-list-note")).toHaveValue("persistent");
  expect(log).toEqual([]);
});

test("host destroy and remount accepts an edited model beside an older synchronized snapshot", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  await page.locator("#fields-list-note").fill("edited after snapshot");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    const form = document.getElementById("fields-list-form");
    if (!script || !form) throw Error("missing runtime or Form");
    const runtime = await import(script.src);
    runtime.destroy(form);
    await runtime.mount(form);
  });
  // Preserve=false restores declarations on destroy; mount then refreshes the old DOM structure.
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator("#fields-list-note")).toHaveValue("持久初值");
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  expect(log).toEqual([]);
});

test("structural change notifications fire once after the partial transaction commits", async ({
  page,
}) => {
  const entries: { kind: string; data: unknown }[] = [];
  page.on("request", (request) => {
    for (const kind of ["values", "fields"])
      if (request.url().endsWith(`/actions/list-fields-${kind}`))
        entries.push({ kind, data: request.postDataJSON().data });
  });
  await open(page);
  await page.locator("#fields-list-add").click();
  await expect(rows(page)).toHaveCount(3);
  await expect.poll(() => entries.filter((entry) => entry.kind === "values").length).toBe(1);
  await expect.poll(() => entries.filter((entry) => entry.kind === "fields").length).toBe(1);
  await page.locator("#fields-list-refresh").click();
  await expect(page.locator("#fields-list-editor")).toHaveAttribute("data-antgo-revision", "3");
  expect(entries.filter((entry) => entry.kind === "values")).toHaveLength(1);
});

for (const theme of ["default", "dark", "compact"])
  test(`List fields render in ${theme} on desktop and touch`, async ({ browser }) => {
    for (const touch of [false, true]) {
      const width = touch ? 390 : 1440;
      const context = await browser.newContext({
        viewport: { width, height: touch ? 844 : 1000 },
        hasTouch: touch,
        isMobile: touch,
      });
      const page = await context.newPage();
      const log = errors(page);
      await open(page);
      await expect(page).toHaveTitle(/Form/);
      await page.locator(`#fields-list-${theme}`).click();
      await page.locator("#fields-list-add").click();
      await expect(rows(page)).toHaveCount(3);
      await rows(page).first().getByLabel("成员 1").fill("");
      await expect(rows(page).first()).toContainText("请输入局部成员姓名");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const height = await page.locator("#fields-list-panel").evaluate((node) => node.scrollHeight);
      await page.setViewportSize({ width, height: Math.max(touch ? 844 : 1000, height + 180) });
      await page
        .locator("#fields-list-panel")
        .evaluate((node) => node.scrollIntoView({ block: "start" }));
      const headerHeight = await page
        .locator(".docs-site-header")
        .evaluate((node) => node.getBoundingClientRect().height);
      await page.evaluate((height) => window.scrollBy(0, -height - 16), headerHeight);
      const panelBox = await page.locator("#fields-list-panel").boundingBox();
      const toolbarBox = await page
        .locator("#fields-list-panel .docs-list-fields-toolbar")
        .first()
        .boundingBox();
      const formBox = await page.locator("#fields-list-form").boundingBox();
      if (!panelBox || !toolbarBox || !formBox) throw Error("missing List field layout");
      expect(panelBox.y).toBeGreaterThanOrEqual(headerHeight + 8);
      expect(toolbarBox.y + toolbarBox.height).toBeLessThan(formBox.y);
      expect(formBox.width).toBeGreaterThan(panelBox.width * 0.85);
      await mkdir("/tmp/antgo-ui-qa/phase31", { recursive: true });
      await page.locator("#fields-list-panel").screenshot({
        path: `/tmp/antgo-ui-qa/phase31/${touch ? "touch" : "desktop"}-${theme}.png`,
        animations: "disabled",
      });
      expect(log).toEqual([]);
      await context.close();
    }
  });
