import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function errors(page: Page) {
  const out: string[] = [];
  page.on("pageerror", (e) => out.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") out.push(m.text());
  });
  return out;
}
async function command(page: Page, id: string) {
  return page
    .locator(`#${id}`)
    .evaluate(
      (button) => JSON.parse(button.getAttribute("data-antgo-props") ?? "").onClick.commands[0],
    );
}
async function commands(page: Page, id: string, operations: unknown[]) {
  await page.locator(`#${id}`).evaluate(async (button, operations) => {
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
async function revision(page: Page, action: () => Promise<void>) {
  const before = await page.locator("#list-editor").getAttribute("data-antgo-revision");
  await action();
  await expect(page.locator("#list-editor")).not.toHaveAttribute(
    "data-antgo-revision",
    before ?? "",
  );
}

test("named reset preserves siblings and remounts only its own controlled and local content", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await page.locator("#reset-name").fill("edited");
  await page.locator("#reset-code").fill("edited-code");
  await page.locator("#reset-local").fill("local draft");
  await page.locator("#reset-metadata").click();
  const name = await page.locator("#reset-name").elementHandle(),
    code = await page.locator("#reset-code").elementHandle(),
    local = await page.locator("#reset-local").elementHandle();
  await page.locator("#reset-name-only").click();
  expect(await name?.evaluate((node) => node.isConnected)).toBe(false);
  expect(await local?.evaluate((node) => node.isConnected)).toBe(false);
  expect(await code?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator("#reset-name")).toHaveValue("初始名称");
  await expect(page.locator("#reset-local")).toHaveValue("本地初稿");
  await expect(page.locator("#reset-code")).toHaveValue("edited-code");
  await expect(page.locator("#reset-name-touched")).toHaveText("false");
  await expect(page.locator("#reset-errors")).toContainText("代码消息");
  await expect(page.locator("#reset-errors")).not.toContainText("名称消息");
  await page.locator("#reset-capture").click();
  await expect(page.locator("#reset-captured")).not.toBeChecked();
  expect(failures).toEqual([]);
});

test("NoStyle selection remounts a complete wrapperless boundary and keeps sibling controls", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await page.locator("#reset-code").fill("other");
  await page.locator("#reset-metadata").click();
  const code = await page.locator("#reset-code").elementHandle(),
    name = await page.locator("#reset-name").elementHandle();
  await page.locator("#reset-code-only").click();
  expect(await code?.evaluate((node) => node.isConnected)).toBe(false);
  expect(await name?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator("#reset-code")).toHaveValue("初始代码");
  await expect(page.locator("#reset-errors")).not.toContainText("代码消息");
  await expect(page.locator("#reset-errors")).toContainText("名称消息");
  expect(failures).toEqual([]);
});

test("unregistered parent reset changes values but retains descendant metadata until exact reset", async ({
  page,
}) => {
  await open(page);
  await page.locator("#reset-city").fill("edited");
  await page.locator("#reset-metadata").click();
  const city = await page.locator("#reset-city").elementHandle();
  await page.locator("#reset-parent").click();
  await expect(page.locator("#reset-city")).toHaveValue("初始城市");
  expect(await city?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator("#reset-city-touched")).toHaveText("true");
  await expect(page.locator("#reset-errors")).toContainText("城市消息");
  await page.locator("#reset-city-only").click();
  await expect(page.locator("#reset-city-touched")).toHaveText("false");
  await expect(page.locator("#reset-errors")).not.toContainText("城市消息");
});

test("empty names are a no-op while Item defaults, false, unregistered values and Sparse holes reset explicitly", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await page.locator("#reset-assign").click();
  await page.locator("#reset-flag").check();
  await page.locator("#reset-slot").fill("value");
  await expect(page.locator("#reset-slot-present")).toHaveText("true");
  const old = await page.locator("#reset-name").elementHandle();
  await page.locator("#reset-empty").click();
  expect(await old?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator("#reset-name")).toHaveValue("外部名称");
  await page.locator("#reset-default-only").click();
  await expect(page.locator("#reset-item-default")).toHaveValue("Item 默认值");
  await page.locator("#reset-flag-only").click();
  await expect(page.locator("#reset-flag")).not.toBeChecked();
  await page.locator("#reset-slot-only").click();
  await expect(page.locator("#reset-slot")).toHaveValue("");
  await expect(page.locator("#reset-slot-present")).toHaveText("false");
  await page.locator("#reset-retained").click();
  await expect(page.locator("#reset-values")).toContainText("保留值");
  await expect(page.locator("#reset-values")).not.toContainText("外部保留值");
  expect(failures).toEqual([]);
});

test("an unselected focused field retains its node and selection across a local reset", async ({
  page,
}) => {
  await open(page);
  await page.locator("#reset-name").fill("edited");
  await page.locator("#reset-code").fill("selection");
  await page.locator("#reset-code").focus();
  await page.locator("#reset-code").evaluate((input) => {
    if (!(input instanceof HTMLInputElement)) throw Error("missing input");
    input.setSelectionRange(1, 4);
    document.getElementById("reset-name-only")?.click();
  });
  await expect(page.locator("#reset-name")).toHaveValue("初始名称");
  await expect(page.locator("#reset-code")).toBeFocused();
  expect(
    await page
      .locator("#reset-code")
      .evaluate((input) =>
        input instanceof HTMLInputElement ? [input.selectionStart, input.selectionEnd] : null,
      ),
  ).toEqual([1, 4]);
});

for (const fault of ["mount", "later-command"])
  test(`reset ${fault} failure restores values, messages, local state and original DOM`, async ({
    page,
  }) => {
    const failures = errors(page);
    await open(page);
    await page.locator("#reset-name").fill("edited");
    await page.locator("#reset-local").fill("local draft");
    await page.locator("#reset-metadata").click();
    const original = await page.locator("#reset-name").elementHandle();
    if (fault === "mount")
      await page.evaluate(() => {
        const original = EventTarget.prototype.addEventListener;
        let failed = false;
        EventTarget.prototype.addEventListener = function (
          ...args: Parameters<EventTarget["addEventListener"]>
        ) {
          if (
            !failed &&
            this instanceof HTMLInputElement &&
            this.id === "reset-name" &&
            args[0] === "input"
          ) {
            failed = true;
            throw Error("reset mount rollback");
          }
          return original.apply(this, args);
        };
      });
    else {
      const reset = await command(page, "reset-name-only");
      await commands(page, "reset-name-only", [
        reset,
        { type: "form.focus", target: "reset-form", data: ["code"] },
      ]);
      await page.locator("#reset-code").evaluate((input) => {
        if (!(input instanceof HTMLElement)) throw Error("missing input");
        input.focus = () => {
          throw Error("reset later-command rollback");
        };
      });
    }
    await page.locator("#reset-name-only").click();
    await expect
      .poll(() => failures.join(" "))
      .toContain(fault === "mount" ? "reset mount rollback" : "reset later-command rollback");
    await expect(page.locator("#reset-name")).toHaveValue("edited");
    await expect(page.locator("#reset-local")).toHaveValue("local draft");
    await expect(page.locator("#reset-errors")).toContainText("名称消息");
    expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  });

test("reset of an absent continuous array slot fails before any earlier write commits", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await revision(page, () =>
    page.locator("#form-list").getByRole("button", { name: "新增成员", exact: true }).click(),
  );
  const reset = await command(page, "reset-name-only");
  reset.target = "list-form";
  reset.data = { paths: [["members", 2]] };
  await commands(page, "reset-name-only", [
    {
      type: "model.patch",
      target: "form-reset-form",
      data: { path: ["name"], value: "must not commit", merge: false },
    },
    reset,
  ]);
  await page.locator("#reset-name-only").click();
  await expect.poll(() => failures.join(" ")).toContain("removing an array slot");
  await expect(page.locator("#reset-name")).toHaveValue("初始名称");
});

test("partial List reset rebuilds Go content and preserves external fields and unchanged row state", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  const rows = page.locator("#form-list [data-list-key]");
  await page.locator("#list-note").fill("keep note");
  await rows.first().getByLabel("成员 1").fill("edited");
  await rows.first().getByRole("button", { name: "设置成员消息", exact: true }).click();
  await revision(page, () => page.locator("#list-reset-note").click());
  await expect(page.locator("#list-note")).toHaveValue("列表外字段");
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("edited");
  await expect(rows.first()).toContainText("成员状态消息");
  await page.locator("#list-note").fill("keep note");
  await revision(page, () =>
    rows.first().getByRole("button", { name: "重置当前名称", exact: true }).click(),
  );
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("甲");
  await expect(rows.first()).not.toContainText("成员状态消息");
  await expect(page.locator("#list-note")).toHaveValue("keep note");
  await expect(rows.first()).toContainText("Go 内容：甲");
  await revision(page, () =>
    rows.first().getByRole("button", { name: "移至末尾", exact: true }).click(),
  );
  const keys = await rows.evaluateAll((rows) =>
    rows.map((row) => row.getAttribute("data-list-key")),
  );
  await revision(page, () => page.locator("#list-reset-members").click());
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("甲");
  await expect(page.locator("#list-note")).toHaveValue("keep note");
  expect(
    await rows.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-list-key"))),
  ).toEqual(keys);
  expect(failures).toEqual([]);
});

test("nested List reset clears only its subtree, preserves sibling messages and can add again", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  const rows = page.locator("#form-list [data-list-key]");
  await rows.last().getByRole("button", { name: "设置成员消息", exact: true }).click();
  await revision(page, () =>
    rows.first().getByRole("button", { name: "新增标签", exact: true }).click(),
  );
  await expect(rows.first().getByLabel("标签")).toHaveCount(2);
  await revision(page, () =>
    rows.first().getByRole("button", { name: "重置当前标签", exact: true }).click(),
  );
  await expect(rows.first().getByLabel("标签")).toHaveCount(1);
  await expect(rows.first().getByLabel("标签")).toHaveValue("A");
  await expect(rows.last()).toContainText("成员状态消息");
  await revision(page, () =>
    rows.first().getByRole("button", { name: "新增标签", exact: true }).click(),
  );
  await expect(rows.first().getByLabel("标签")).toHaveCount(2);
  expect(failures).toEqual([]);
});

test("failed List scoped reset restores the old model, keys, metadata and working controls", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  const rows = page.locator("#form-list [data-list-key]");
  await rows.first().getByLabel("成员 1").fill("edited");
  await rows.last().getByRole("button", { name: "设置成员消息", exact: true }).click();
  const keys = await rows.evaluateAll((rows) =>
    rows.map((row) => row.getAttribute("data-list-key")),
  );
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let failed = false;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        !failed &&
        this instanceof HTMLInputElement &&
        this.id === "list-note" &&
        args[0] === "input"
      ) {
        failed = true;
        throw Error("scoped List reset failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#list-reset-members").click();
  await expect.poll(() => failures.join(" ")).toContain("scoped List reset failure");
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("edited");
  await expect(rows.last()).toContainText("成员状态消息");
  expect(
    await rows.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-list-key"))),
  ).toEqual(keys);
  await revision(page, () => page.locator("#list-reset-members").click());
  await expect(rows.first().getByLabel("成员 1")).toHaveValue("甲");
});

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} scoped reset in default, dark and compact under CSP`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const failures = errors(page);
    await mkdir("/tmp/antgo-ui-qa/phase25", { recursive: true });
    try {
      await open(page);
      expect(await page.title()).toContain("Form");
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#reset-${theme}`).click();
        await expect
          .poll(() =>
            page
              .locator("#reset-panel")
              .evaluate((panel) => getComputedStyle(panel).backgroundColor),
          )
          .toBe(theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
        await page.locator("#reset-assign").click();
        await page.locator("#reset-metadata").click();
        await page.locator("#reset-name-only").click();
        await expect(page.locator("#reset-name")).toHaveValue("初始名称");
        await expect(page.locator("#reset-errors")).toContainText("代码消息");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        const panelHeight = await page
          .locator("#reset-panel")
          .evaluate((panel) => panel.getBoundingClientRect().height);
        await page.setViewportSize({
          width: mobile ? 390 : 1440,
          height: Math.ceil(panelHeight) + 180,
        });
        await page
          .locator("#reset-panel")
          .evaluate((panel) =>
            window.scrollTo(0, panel.getBoundingClientRect().top + scrollY - 90),
          );
        expect(
          await page.locator("#reset-panel").evaluate((panel) => panel.getBoundingClientRect().top),
        ).toBeGreaterThanOrEqual(80);
        await page.locator("#reset-panel").screenshot({
          path: `/tmp/antgo-ui-qa/phase25/${mobile ? "touch" : "desktop"}-${theme}.png`,
          animations: "disabled",
        });
        await page.setViewportSize(
          mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
        );
      }
      expect(failures).toEqual([]);
    } finally {
      await context.close();
    }
  });

test("pinned rc-form resets exact metadata and Item defaults while retaining unselected descendants", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field} from '@rc-component/form';export function probe(){let form;const root=createRoot(document.createElement('div'));flushSync(()=>root.render(React.createElement(Form,{ref:f=>form=f,initialValues:{name:'initial',profile:{city:'initial-city'}}},React.createElement(Field,{name:'name'},React.createElement('input')),React.createElement(Field,{name:['profile','city']},React.createElement('input')),React.createElement(Field,{name:'own',initialValue:'own-default'},React.createElement('input')))));
 flushSync(()=>form.setFields([{name:'name',value:'edited',errors:['name-error'],touched:true},{name:['profile','city'],value:'edited-city',errors:['city-error'],touched:true},{name:'own',value:'edited-own'}]));const reset=names=>flushSync(()=>form.resetFields(names));const record=()=>({values:form.getFieldsValue(true),errors:form.getFieldsError(),touched:form.isFieldTouched(['profile','city'])});reset([]);const empty=record();reset([['profile']]);const parent=record();reset([['profile','city']]);const exact=record();reset([['own']]);const own=record();flushSync(()=>root.unmount());return {empty,parent,exact,own}}`,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "resetOracle",
    platform: "browser",
  });
  const script = bundle.outputFiles[0];
  if (!script) throw Error("missing oracle");
  await page.goto("about:blank");
  await page.addScriptTag({ content: script.text });
  const data = (await page.evaluate(() =>
    (globalThis as unknown as { resetOracle: { probe: () => unknown } }).resetOracle.probe(),
  )) as {
    empty: { values: { name: string } };
    parent: {
      values: { profile: { city: string } };
      errors: { errors: string[] }[];
      touched: boolean;
    };
    exact: { errors: { errors: string[] }[]; touched: boolean };
    own: { values: { own: string } };
  };
  expect(data.empty.values.name).toBe("edited");
  expect(data.parent.values.profile.city).toBe("initial-city");
  expect(data.parent.errors[1]?.errors).toEqual(["city-error"]);
  expect(data.parent.touched).toBe(true);
  expect(data.exact.errors[1]?.errors).toEqual([]);
  expect(data.exact.touched).toBe(false);
  expect(data.own.values.own).toBe("own-default");
});

for (const selected of [false, true])
  test(`scoped reset ${selected ? "cancels selected" : "preserves unselected"} pending validation`, async ({
    page,
  }) => {
    const failures = errors(page);
    await open(page);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held = false;
    await page.route("**/actions/reset-check", async (route) => {
      const response = await route.fetch();
      held = true;
      await gate;
      await route.fulfill({ response });
    });
    try {
      await page.locator("#reset-name").fill("taken");
      await expect.poll(() => held).toBe(true);
      await page.locator(selected ? "#reset-name-only" : "#reset-code-only").click();
      release();
      await page.unrouteAll({ behavior: "wait" });
      if (selected) {
        await expect(page.locator("#reset-name")).toHaveValue("初始名称");
        await expect(page.locator("#reset-errors")).not.toContainText("名称已存在");
      } else await expect(page.locator("#reset-errors")).toContainText("名称已存在");
      expect(failures).toEqual([]);
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }
  });

test("reset rollback restarts the selected pending check with the restored value", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  const reset = await command(page, "reset-name-only");
  await commands(page, "reset-name-only", [
    reset,
    { type: "form.focus", target: "reset-form", data: ["code"] },
  ]);
  await page.locator("#reset-code").evaluate((input) => {
    if (!(input instanceof HTMLElement)) throw Error("missing input");
    input.focus = () => {
      throw Error("pending reset rollback");
    };
  });
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let count = 0;
  await page.route("**/actions/reset-check", async (route) => {
    const n = ++count;
    const response = await route.fetch();
    if (n === 1) await gate;
    await route.fulfill({ response });
  });
  try {
    await page.locator("#reset-name").fill("taken");
    await expect.poll(() => count).toBe(1);
    await page.locator("#reset-name-only").click();
    await expect.poll(() => failures.join(" ")).toContain("pending reset rollback");
    await expect.poll(() => count).toBe(2);
    await expect(page.locator("#reset-name")).toHaveValue("taken");
    await expect(page.locator("#reset-errors")).toContainText("名称已存在");
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("scoped reset does not reactivate a control explicitly destroyed by its host", async ({
  page,
}) => {
  await open(page);
  await page.locator("#reset-code").fill("unmounted");
  const old = await page.locator("#reset-code").elementHandle();
  await page.locator("#reset-code").evaluate(async (input) => {
    const root = input.closest("[data-antgo-component=input]"),
      script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!root || !script?.src) throw Error("missing runtime");
    const runtime = await import(script.src);
    runtime.destroy(root);
  });
  await page.locator("#reset-code-only").click();
  expect(await old?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator("#reset-code")).toHaveValue("unmounted");
  await page.locator("#reset-code").evaluate(async (input) => {
    const root = input.closest("[data-antgo-component=input]"),
      script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!root || !script?.src) throw Error("missing runtime");
    const runtime = await import(script.src);
    await runtime.mount(root);
  });
  await expect(page.locator("#reset-code")).toHaveValue("初始代码");
});

test("editing while a scoped List reset waits makes the whole old response obsolete", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held = false;
  await page.route("**/actions/form-list", async (route) => {
    const response = await route.fetch();
    held = true;
    await gate;
    await route.fulfill({ response });
  });
  try {
    const rows = page.locator("#form-list [data-list-key]");
    await rows.first().getByLabel("成员 1").fill("edited");
    await page.locator("#list-reset-members").click();
    await expect.poll(() => held).toBe(true);
    await page.locator("#list-note").fill("newer edit");
    release();
    await page.unrouteAll({ behavior: "wait" });
    await expect(page.locator("#list-form")).not.toHaveAttribute("aria-busy", "true");
    await expect(rows.first().getByLabel("成员 1")).toHaveValue("edited");
    await expect(page.locator("#list-note")).toHaveValue("newer edit");
    expect(failures).toEqual([]);
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});
