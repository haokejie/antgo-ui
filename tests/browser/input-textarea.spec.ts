import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { type AffixCase, affixPage, changedAffix } from "./fixtures/input-affix";

type NativeFillWindow = Window & {
  textareaFill82: (value: string) => void;
  textareaFill82Changes: { value: string }[];
  textareaFill82Events: string[];
};
let fillBundle: Promise<string> | undefined;
async function nativeFillOracle(page: Page, value: string) {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("react/package.json").version).toBe("19.2.5");
  fillBundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Input,ConfigProvider}from'antd';const h=React.createElement,root=createRoot(document.getElementById('native-fill-host'));globalThis.textareaFill82Changes=[];globalThis.textareaFill82Events=[];globalThis.textareaFill82=value=>{flushSync(()=>root.render(h(ConfigProvider,{componentSize:'middle',theme:{hashed:false,cssVar:{key:'native-textarea73'}}},h(Input.TextArea,{id:'native-input',defaultValue:value,autoSize:{minRows:2,maxRows:4},onChange:e=>globalThis.textareaFill82Changes.push({value:e.target.value})}))));const node=document.getElementById('native-input');for(const type of['compositionstart','compositionend','input'])node.addEventListener(type,()=>globalThis.textareaFill82Events.push(type));};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing pinned native TextArea fill bundle");
    return code;
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.setContent('<!doctype html><html lang="en"><div id="native-fill-host"></div></html>');
  await page.addScriptTag({ content: await fillBundle });
  await page.evaluate(
    (value) => (window as unknown as NativeFillWindow).textareaFill82(value),
    value,
  );
  await settle(page);
  return errors;
}
type CSS = Record<string, string>;
type Part = {
  target: string;
  tag: string;
  attributes: CSS;
  rect: { x: number; y: number; width: number; height: number };
  computed: CSS;
};
type Call = {
  kind: string;
  targetValue?: string;
  targetID?: string;
  currentTargetID?: string;
  defaultPrevented?: boolean;
  type?: string;
  key?: string;
  repeat?: boolean;
  isComposing?: boolean;
  size?: { width: number; height: number };
  changed?: unknown;
  values?: unknown;
};
type Snapshot = {
  input: Record<string, string | number | boolean | null>;
  parts: Part[];
  calls: Call[];
  ref: { nativeElementTag: string; nativeElementEqualsTextarea: boolean };
  rootPseudos: Record<string, CSS>;
};
type Action = {
  op: string;
  value?: unknown;
  key?: string;
  repeat?: boolean;
  isComposing?: boolean;
  type?: string;
  data?: string;
  start?: number;
  end?: number;
  direction?: string;
  top?: number;
  left?: number;
  dx?: number;
  dy?: number;
  width?: number;
  height?: number;
  ms?: number;
};
type Row = {
  id: string;
  input: AffixCase & { mobile?: boolean };
  referenceOnly?: string;
  settledCSR: Snapshot;
};
type Dynamic = {
  input: { initial: AffixCase };
  id: string;
  referenceOnly?: string;
  initial: Snapshot;
  steps: { index: number; action: Action; snapshot: Snapshot }[];
};
type Source = { cssObjects: Record<string, CSS>; rows: Row[]; dynamics: Dynamic[] };
const files = [
  "input-textarea.json",
  "input-textarea-supplement.json",
  "input-textarea-no-resize.json",
  "input-textarea-negative.json",
  "input-textarea-style-collapse.json",
  "input-textarea-input-hook.json",
  "input-textarea-transition.json",
];
const sources = files.map(
  (file) =>
    JSON.parse(fs.readFileSync(path.resolve(__dirname, "../conformance", file), "utf8")) as Source,
);
const rows = sources.flatMap((source) =>
  source.rows.filter((row) => !row.referenceOnly).map((row) => ({ source, row })),
);
const dynamics = sources.flatMap((source) =>
  source.dynamics.filter((row) => !row.referenceOnly).map((row) => ({ source, row })),
);
if (rows.length !== 78 || dynamics.length !== 41) throw Error("sealed TextArea scope changed");
type Observation = { kind: string; data: Record<string, unknown> };
type ProbeWindow = Window & {
  textarea73Observed: Observation[];
  textarea73Original: Element | null;
};
const cssProperties = [
  "display",
  "position",
  "box-sizing",
  "color",
  "background-color",
  "border-top-color",
  "border-top-width",
  "border-top-style",
  "border-top-left-radius",
  "border-top-right-radius",
  "box-shadow",
  "outline-style",
  "outline-width",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "text-align",
  "text-overflow",
  "opacity",
  "cursor",
  "resize",
  "min-height",
  "max-height",
  "overflow-x",
  "overflow-y",
  "vertical-align",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-inline-start",
  "margin-inline-end",
  "visibility",
  "pointer-events",
];
const inputKeys = [
  "value",
  "defaultValue",
  "textContent",
  "valueAttribute",
  "hasValueAttribute",
  "focused",
  "disabled",
  "readOnly",
  "rows",
  "cols",
  "wrap",
  "selectionStart",
  "selectionEnd",
  "selectionDirection",
  "scrollTop",
  "scrollLeft",
  "scrollHeight",
  "scrollWidth",
  "clientHeight",
  "clientWidth",
];
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0, stable = 0; i < 90 && stable < 3; i++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const running = document
        .getAnimations()
        .some(
          (animation) =>
            animation.playState === "running" &&
            animation.effect?.getTiming().iterations !== Infinity,
        );
      stable = running ? 0 : stable + 1;
    }
  });
}
async function open(page: Page, id: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.addInitScript(() => {
    const target = window as unknown as ProbeWindow;
    target.textarea73Observed = [];
    target.textarea73Original = null;
    const observe = () => {
      target.textarea73Original ??= document.getElementById("native-input");
    };
    new MutationObserver(observe).observe(document, { subtree: true, childList: true });
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      let url: string;
      if (typeof input === "string") url = input;
      else if (input instanceof URL) url = input.href;
      else url = input.url;
      const names: Record<string, string> = {
        dom: "dom",
        changed: "change",
        clear: "clear",
        enter: "pressEnter",
        "resize-audit": "resize",
        "form-values": "formValues",
        "form-finish": "formFinish",
      };
      const pathname = new URL(url, location.href).pathname;
      const suffix = pathname.slice("/actions/textarea73-".length);
      if (
        pathname.startsWith("/actions/textarea73-") &&
        names[suffix] &&
        typeof init?.body === "string"
      )
        target.textarea73Observed.push({ kind: names[suffix], data: JSON.parse(init.body).data });
      return fetch(input, init);
    };
  });
  const response = await page.goto(`/components/input?csp=strict&textarea-audit=${id}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
  return errors;
}
function untag(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const node = value as {
    kind?: string;
    scalar?: unknown;
    object?: { fields?: Record<string, unknown> };
    array?: { entries?: Record<string, unknown>; length: number };
  };
  if (node.kind === "object")
    return Object.fromEntries(
      Object.entries(node.object?.fields ?? {}).map(([key, value]) => [key, untag(value)]),
    );
  if (node.kind === "array")
    return Array.from({ length: node.array?.length ?? 0 }, (_, index) =>
      untag(node.array?.entries?.[String(index)]),
    );
  if (node.kind === "null") return null;
  if (node.kind === "undefined") return undefined;
  return node.kind ? node.scalar : value;
}
async function observe(page: Page, targets: string[], native = false) {
  return page.evaluate(
    ({ targets, cssProperties, inputKeys, native }) => {
      const input = document.getElementById("native-input");
      if (!(input instanceof HTMLTextAreaElement)) throw Error("TextArea native element missing");
      const root = native
        ? (input.closest<HTMLElement>(".ant-input-affix-wrapper") ?? input)
        : input.closest<HTMLElement>('[data-antgo-component="input"]');
      if (!root) throw Error("TextArea root missing");
      const find = (target: string): Element | null => {
        if (target === "root") return root;
        if (target === "textarea") return input;
        if (native)
          return root.querySelector(
            target === "clear" ? ".ant-input-clear-icon" : ".ant-input-suffix",
          );
        if (target === "suffix")
          return (
            [...root.children].find(
              (node) => node instanceof HTMLElement && node.dataset.antgoPart === "input-suffix",
            ) ?? null
          );
        if (target === "feedback")
          return root.querySelector('[data-antgo-part="textarea-feedback"]');
        return (
          [...root.querySelectorAll("[data-antgo-semantic-part-owner]")].find(
            (node) =>
              node.getAttribute("data-antgo-semantic-part-owner") === root.id &&
              node.getAttribute("data-antgo-semantic-part") === target,
          ) ?? null
        );
      };
      const values: Snapshot["input"] = {
        value: input.value,
        defaultValue: input.defaultValue,
        textContent: input.textContent,
        valueAttribute: input.getAttribute("value"),
        hasValueAttribute: input.hasAttribute("value"),
        focused: document.activeElement === input,
        disabled: input.disabled,
        readOnly: input.readOnly,
        rows: input.rows,
        cols: input.cols,
        wrap: input.getAttribute("wrap") ?? "",
        selectionStart: input.selectionStart,
        selectionEnd: input.selectionEnd,
        selectionDirection: input.selectionDirection,
        scrollTop: input.scrollTop,
        scrollLeft: input.scrollLeft,
        scrollHeight: input.scrollHeight,
        scrollWidth: input.scrollWidth,
        clientHeight: input.clientHeight,
        clientWidth: input.clientWidth,
      };
      const parts = targets.map((target) => {
        const node = find(target);
        if (!node) throw Error(`TextArea part missing:${target}`);
        const css = getComputedStyle(node),
          box = node.getBoundingClientRect();
        return {
          target,
          tag: node.tagName,
          attributes: Object.fromEntries(
            node
              .getAttributeNames()
              .filter((name) => !name.startsWith("data-antgo-"))
              .map((name) => [name, node.getAttribute(name) ?? ""]),
          ),
          computed: Object.fromEntries(
            cssProperties.map((name) => [name, css.getPropertyValue(name)]),
          ),
          rect: { x: box.x, y: box.y, width: box.width, height: box.height },
        };
      });
      return {
        input: Object.fromEntries(inputKeys.map((key) => [key, values[key]])),
        parts,
        rootTag: root.tagName,
        rootEqualsTextarea: root === input,
        originalRetained: (window as unknown as ProbeWindow).textarea73Original === input,
        observed: (window as unknown as ProbeWindow).textarea73Observed,
      };
    },
    { targets, cssProperties, inputKeys, native },
  );
}
function cssOf(source: Source, part: Part): CSS {
  const css = part.computed.cssObject ? source.cssObjects[part.computed.cssObject] : part.computed;
  if (!css) throw Error("sealed TextArea CSS missing");
  return css;
}
function componentCalls(calls: Call[]) {
  return calls
    .filter((call) =>
      ["change", "clear", "pressEnter", "formValues", "formFinish"].includes(call.kind),
    )
    .map((call) => {
      if (call.kind === "change") return { kind: call.kind, value: call.targetValue };
      if (call.kind === "formValues")
        return { kind: call.kind, changed: call.changed, values: call.values };
      if (call.kind === "formFinish") return { kind: call.kind, values: call.values };
      if (call.kind === "pressEnter")
        return {
          kind: call.kind,
          type: call.type,
          key: call.key,
          repeat: call.repeat,
          isComposing: call.isComposing,
        };
      return { kind: call.kind };
    });
}
function actualComponentCalls(calls: Observation[]) {
  return calls
    .filter((call) =>
      ["change", "clear", "pressEnter", "formValues", "formFinish"].includes(call.kind),
    )
    .map((call) => {
      if (call.kind === "change") return { kind: call.kind, value: call.data.value };
      if (call.kind === "formValues")
        return {
          kind: call.kind,
          changed: untag(call.data.changedValues),
          values: untag(call.data.allValues),
        };
      if (call.kind === "formFinish") return { kind: call.kind, values: untag(call.data.values) };
      if (call.kind === "pressEnter") {
        const properties = call.data.properties as Record<string, unknown>;
        return {
          kind: call.kind,
          type: call.data.type,
          key: untag(properties.key),
          repeat: untag(properties.repeat),
          isComposing: untag(properties.isComposing),
        };
      }
      return { kind: call.kind };
    });
}
type TextAreaOracle = Window & { textareaCalls: Call[]; patchTextArea(patch: unknown): void };

async function currentArea(oracle: Page) {
  await settle(oracle);
  const targets = ["root", "textarea"];
  if (await oracle.locator(".ant-input-suffix").count()) targets.push("suffix");
  if (await oracle.locator(".ant-input-clear-icon").count()) targets.push("clear");
  const sample = await observe(oracle, targets, true);
  return {
    input: sample.input,
    ref: {
      nativeElementTag: sample.rootTag,
      nativeElementEqualsTextarea: sample.rootEqualsTextarea,
    },
    parts: sample.parts,
    calls: await oracle.evaluate(() => (window as unknown as TextAreaOracle).textareaCalls),
  };
}
async function compare(
  page: Page,
  source: Source,
  snapshot: Omit<Snapshot, "rootPseudos">,
  generic: boolean,
) {
  await settle(page);
  const actual = await observe(
    page,
    snapshot.parts.map((part) => part.target),
  );
  expect(actual.input).toEqual(
    Object.fromEntries(inputKeys.map((key) => [key, snapshot.input[key]])),
  );
  expect(actual.rootTag).toBe(snapshot.ref.nativeElementTag);
  expect(actual.rootEqualsTextarea).toBe(snapshot.ref.nativeElementEqualsTextarea);
  for (const part of snapshot.parts) {
    const current = actual.parts.find((node) => node.target === part.target);
    expect(current, part.target).toBeTruthy();
    if (!current) throw Error("TextArea part missing");
    expect(current.tag, `${part.target}.tag`).toBe(part.tag);
    const css = cssOf(source, part);
    for (const property of cssProperties)
      if (css[property] !== undefined)
        expect(current.computed[property], `${part.target}.${property}`).toBe(css[property]);
    for (const key of ["x", "y", "width", "height"] as const)
      expect(
        Math.abs(current.rect[key] - part.rect[key]),
        `${part.target}.${key}`,
      ).toBeLessThanOrEqual(0.06);
    for (const name of [
      "rows",
      "cols",
      "wrap",
      "disabled",
      "readonly",
      "placeholder",
      "autocomplete",
      "hidden",
      "data-count",
    ])
      expect(current.attributes[name], `${part.target}.${name}`).toBe(part.attributes[name]);
    const classes = (value: string) => [...new Set(value.split(/\s+/).filter(Boolean))].sort();
    expect(classes(current.attributes.class ?? ""), `${part.target}.classes`).toEqual(
      classes(part.attributes.class ?? ""),
    );
  }
  expect(actualComponentCalls(actual.observed)).toEqual(componentCalls(snapshot.calls));
  const expectedResize = snapshot.calls.filter((call) => call.kind === "resize").at(-1);
  if (expectedResize)
    await expect
      .poll(async () => {
        const calls = await page.evaluate(
          () => (window as unknown as ProbeWindow).textarea73Observed,
        );
        return calls.filter((call) => call.kind === "resize").at(-1)?.data;
      })
      .toEqual({ width: expectedResize.size?.width, height: expectedResize.size?.height });
  else expect(actual.observed.filter((call) => call.kind === "resize")).toEqual([]);
  if (generic) {
    const names: Record<string, string> = {
      keyDown: "keydown",
      keyUp: "keyup",
      mouseDown: "mousedown",
      mouseUp: "mouseup",
      compositionStart: "compositionstart",
      compositionEnd: "compositionend",
    };
    const kinds = new Set([
      "focus",
      "blur",
      "input",
      "keyDown",
      "keyUp",
      "mouseDown",
      "mouseUp",
      "click",
      "compositionStart",
      "compositionEnd",
      "scroll",
    ]);
    const nativeDOM = (call: Call) => ({
      kind: "dom",
      type: names[call.kind] ?? call.kind,
      targetID: call.targetID,
      currentTargetID: call.currentTargetID,
      defaultPrevented: call.defaultPrevented,
    });
    const goDOM = (call: Observation) => ({
      kind: "dom",
      type: call.data.type,
      targetID: call.data.targetID,
      currentTargetID: call.data.currentTargetID,
      defaultPrevented: untag((call.data.properties as Record<string, unknown>).defaultPrevented),
    });
    // Native fresh-context repeats prove scroll is scheduled independently of
    // keyup. Retain strict mixed DOM/component ordering for synchronous events,
    // and separately compare every scroll callback's count and public payload.
    expect(
      actual.observed.flatMap<unknown>((call) => {
        if (call.kind === "dom") return call.data.type === "scroll" ? [] : [goDOM(call)];
        return actualComponentCalls([call]);
      }),
    ).toEqual(
      snapshot.calls.flatMap<unknown>((call) => {
        if (kinds.has(call.kind)) return call.kind === "scroll" ? [] : [nativeDOM(call)];
        return componentCalls([call]);
      }),
    );
    expect(
      actual.observed
        .filter((call) => call.kind === "dom" && call.data.type === "scroll")
        .map(goDOM),
    ).toEqual(snapshot.calls.filter((call) => call.kind === "scroll").map(nativeDOM));
  }
}
async function perform(page: Page, action: Action, index: number) {
  const input = page.locator("#native-input");
  if (action.op === "focus") await input.focus();
  else if (action.op === "blur") await input.blur();
  else if (action.op === "fill") await input.fill(String(action.value));
  else if (action.op === "key") await input.press(action.key ?? "");
  else if (action.op === "dispatch-key")
    await input.dispatchEvent("keydown", {
      key: action.key,
      repeat: action.repeat,
      isComposing: action.isComposing,
      bubbles: true,
      cancelable: true,
    });
  else if (action.op === "composition")
    await input.dispatchEvent(action.type ?? "", { data: action.data, bubbles: true });
  else if (action.op === "composition-input")
    await input.evaluate((node, value) => {
      if (!(node instanceof HTMLTextAreaElement)) throw Error("TextArea control missing");
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        node,
        String(value),
      );
      node.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          inputType: "insertCompositionText",
          isComposing: true,
          data: String(value),
        }),
      );
    }, action.value);
  else if (action.op === "clear")
    await page.locator('[data-antgo-part="input-clear-icon"]').click();
  else if (action.op === "programmatic-clear")
    await page
      .locator('[data-antgo-part="input-clear-icon"]')
      .evaluate((node) => (node as HTMLElement).click());
  else if (action.op === "patch" || action.op === "set-controlled-value") {
    const region = page.locator("#textarea73-region"),
      revision = Number(await region.getAttribute("data-antgo-revision"));
    const response = page.waitForResponse((result) =>
      new URL(result.url()).pathname.endsWith(`-${index}`),
    );
    await page
      .locator(`#textarea73-action-${index}`)
      .evaluate((node) => (node as HTMLElement).click());
    const answer = await response;
    expect(answer.status()).toBe(200);
    const payload = await answer.json();
    if (payload.fragments?.length)
      await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
    else {
      expect(action.op).toBe("set-controlled-value");
      expect(payload.operations).toHaveLength(1);
      expect(payload.operations[0].type).toBe("model.set");
      await expect(input).toHaveValue(String(action.value));
    }
  } else if (["ref", "form-set", "form-reset", "form-submit"].includes(action.op))
    await page
      .locator(`#textarea73-action-${index}`)
      .evaluate((node) => (node as HTMLElement).click());
  else if (action.op === "selection")
    await input.evaluate((node, action) => {
      if (!(node instanceof HTMLTextAreaElement)) throw Error("TextArea control missing");
      node.setSelectionRange(
        action.start ?? 0,
        action.end ?? 0,
        action.direction as "forward" | "backward" | "none",
      );
    }, action);
  else if (action.op === "scroll")
    await input.evaluate((node, action) => {
      node.scrollTop = action.top ?? 0;
      node.scrollLeft = action.left ?? 0;
    }, action);
  else if (action.op === "drag-resize") {
    const box = await input.boundingBox();
    if (!box) throw Error("TextArea resize bounds missing");
    const x = box.x + box.width - 3,
      y = box.y + box.height - 3;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (action.dx ?? 0), y + (action.dy ?? 0), { steps: 4 });
    await page.mouse.up();
  } else if (action.op === "viewport")
    await page.setViewportSize({ width: action.width ?? 1280, height: action.height ?? 900 });
  else if (action.op === "wait") await page.waitForTimeout(action.ms ?? 0);
  else throw Error(`unmapped TextArea action:${action.op}`);
}
for (const { source, row } of rows) {
  test.describe(`TextArea native declaration ${row.id}`, () => {
    test.use({
      viewport: { width: 1280, height: 900 },
      isMobile: !!row.input.mobile,
      hasTouch: !!row.input.mobile,
    });
    test("matches sealed native state and presentation", async ({ page }) => {
      const errors = await open(page, row.id);
      if (changedAffix(row.input)) {
        const { oracle } = await affixPage(page, { row: row.input, kind: "textarea" });
        try {
          await compare(page, source, await currentArea(oracle), true);
        } finally {
          await oracle.close();
        }
      } else await compare(page, source, row.settledCSR, true);
      expect(errors).toEqual([]);
    });
  });
}
for (const { source, row } of dynamics)
  test(`TextArea state and event composition: ${row.id}`, async ({ page }) => {
    const errors = await open(page, row.id);
    await compare(page, source, row.initial, true);
    const current =
      row.id === "textarea-clear-disabled-readonly"
        ? await affixPage(page, { row: row.input.initial, kind: "textarea" })
        : undefined;
    let generic = true;
    try {
      for (const step of row.steps) {
        if (["patch", "set-controlled-value", "form-reset"].includes(step.action.op))
          generic = false;
        let clearAbsent = false;
        if (current) {
          const { oracle } = current;
          const action = step.action;
          if (action.op === "patch")
            await oracle.evaluate(
              (value) => (window as unknown as TextAreaOracle).patchTextArea(value),
              action.value,
            );
          else if (action.op === "programmatic-clear") {
            const clear = oracle.locator(".ant-input-clear-icon");
            clearAbsent = (await clear.count()) === 0;
            if (clearAbsent)
              await expect(page.locator('[data-antgo-part="input-clear-icon"]')).toHaveCount(0);
            else await clear.evaluate((node) => (node as HTMLElement).click());
          } else if (action.op === "clear") await oracle.locator(".ant-input-clear-icon").click();
          else await perform(oracle, action, step.index);
        }
        if (!clearAbsent) await perform(page, step.action, step.index);
        await test.step(`native action ${step.index} ${step.action.op}`, async () =>
          compare(
            page,
            source,
            current && !generic ? await currentArea(current.oracle) : step.snapshot,
            generic,
          ));
      }
    } finally {
      await current?.oracle.close();
    }
    expect(errors).toEqual([]);
  });

test("TextArea normal demo keeps one model, supports native Ref, Form reset and HTTP drafts", async ({
  page,
}) => {
  const response = await page.goto("/components/input?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const area = page.locator("#textarea73-basic"),
    value = "第一行\n备注😀";
  await area.fill(value);
  await expect(page.locator("#textarea73-result")).toHaveValue(
    `收到 ${value.length} 个 UTF-16 单元`,
  );
  await page.locator("#textarea73-focus").click();
  await expect(area).toBeFocused();
  expect(
    await area.evaluate((node) => ({
      start: (node as HTMLTextAreaElement).selectionStart,
      end: (node as HTMLTextAreaElement).selectionEnd,
    })),
  ).toEqual({ start: 0, end: value.length });
  await page.locator("#textarea73-disabled").check();
  await expect(area).toBeDisabled();
  await page.locator("#textarea73-disabled").uncheck();
  await page.locator("#textarea73-notes").fill("Form draft\nLine");
  await page.locator("#textarea73-reset").click();
  await expect(page.locator("#textarea73-notes")).toHaveValue("表单初值\n重置恢复此内容");
  await page.locator("#textarea73-target").fill("HTTP retained\nDraft😀");
  await page.locator("#textarea73-refresh").click();
  await expect(page.locator("#textarea73-target")).toHaveAttribute("rows", "4");
  await expect(page.locator("#textarea73-target")).toHaveValue("HTTP retained\nDraft😀");
});

test("TextArea no-op input and its real HTTP response do not measure or send another resize", async ({
  page,
}) => {
  const errors = await open(page, "textarea-autosize-min-max");
  const response = page.waitForResponse(
    (result) => new URL(result.url()).pathname === "/actions/textarea73-dom",
  );
  const result = await page.evaluate(async () => {
    const input = document.getElementById("native-input"),
      root = input?.closest<HTMLElement>('[data-antgo-component="input"]');
    const measure = document.querySelector<HTMLTextAreaElement>(
      `[data-antgo-textarea-measure="${root?.id}"]`,
    );
    if (!(input instanceof HTMLTextAreaElement) || !root || !measure)
      throw Error("TextArea measurement owner missing");
    let prototype: object | null = measure,
      read: (() => number) | undefined;
    while (prototype && !read) {
      read = Object.getOwnPropertyDescriptor(prototype, "scrollHeight")?.get;
      prototype = Object.getPrototypeOf(prototype);
    }
    if (!read) throw Error("browser scrollHeight getter missing");
    let reads = 0;
    const nativeRead = read;
    Object.defineProperty(measure, "scrollHeight", {
      configurable: true,
      get() {
        reads++;
        return nativeRead.call(this);
      },
    });
    const observed = (window as unknown as ProbeWindow).textarea73Observed,
      before = observed.filter((call) => call.kind === "resize").length;
    try {
      input.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }),
      );
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, 50));
      return {
        reads,
        resizes: observed.filter((call) => call.kind === "resize").length - before,
        changes: observed.filter((call) => call.kind === "change").length,
        inputs: observed.filter((call) => call.kind === "dom" && call.data.type === "input").length,
      };
    } finally {
      Reflect.deleteProperty(measure, "scrollHeight");
    }
  });
  expect((await response).status()).toBe(200);
  expect(result).toEqual({ reads: 0, resizes: 0, changes: 0, inputs: 1 });
  expect(errors).toEqual([]);
});

test("TextArea public destroy removes its observers, frames, helpers and styles; remount has one change listener", async ({
  page,
  context,
}) => {
  const errors = await open(page, "textarea-autosize-min-max");
  const result = await page.evaluate(async () => {
    const input = document.getElementById("native-input"),
      host = document.getElementById("native-host"),
      root = input?.closest<HTMLElement>('[data-antgo-component="input"]');
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!(input instanceof HTMLTextAreaElement) || !host || !root || !url)
      throw Error("TextArea lifecycle source missing");
    const runtime = await import(url);
    await runtime.destroy(root);
    const observed = (window as unknown as ProbeWindow).textarea73Observed,
      before = observed.length;
    host.style.width = "300px";
    input.value = "retired draft";
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    await new Promise((resolve) => setTimeout(resolve, 40));
    const removed = {
      newCallbacks: observed.length - before,
      helpers: document.querySelectorAll(`[data-antgo-textarea-measure="${root.id}"]`).length,
      styles: [
        ...document.head.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]"),
      ].filter(
        (node) =>
          node.dataset.antgoComponentStyle === root.id ||
          node.dataset.antgoComponentStyle?.startsWith(`${root.id}:`),
      ).length,
    };
    host.style.width = "";
    await runtime.mount(root);
    await runtime.mount(root);
    return removed;
  });
  expect(result).toEqual({ newCallbacks: 0, helpers: 0, styles: 0 });
  await settle(page);
  const pending = new Set<unknown>();
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname.startsWith("/actions/textarea73-")
    )
      pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  // The listener count contract supplies exactly one input event. Firefox's
  // real fill can legitimately include compositionend plus input; cover that
  // independent user interaction below against the pinned React component.
  await page.locator("#native-input").evaluate((node) => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    if (!(node instanceof HTMLTextAreaElement) || !set)
      throw Error("missing native textarea value setter");
    set.call(node, "remounted73");
    node.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: "remounted73" }),
    );
  });
  await expect.poll(() => pending.size).toBe(0);
  const calls = await page.evaluate(() =>
    (window as unknown as ProbeWindow).textarea73Observed.filter((call) => call.kind === "change"),
  );
  expect(calls.map((call) => call.data.value)).toEqual(["remounted73"]);
  const start = await page.locator("#native-input").inputValue();
  expect(start).toBe("remounted73");
  const oracle = await context.newPage(),
    nativeErrors = await nativeFillOracle(oracle, start);
  await expect(oracle.locator("#native-input")).toHaveValue(start);
  await page.evaluate(() => {
    (window as unknown as ProbeWindow).textarea73Observed = [];
  });
  await page.locator("#native-input").fill("native fill82");
  await oracle.locator("#native-input").fill("native fill82");
  await settle(page);
  await settle(oracle);
  await expect.poll(() => pending.size).toBe(0);
  const actual = await page.evaluate(() => {
    const calls = (window as unknown as ProbeWindow).textarea73Observed;
    return {
      changes: calls.filter((call) => call.kind === "change").map((call) => call.data),
      events: calls
        .filter(
          (call) =>
            call.kind === "dom" &&
            ["compositionstart", "compositionend", "input"].includes(String(call.data.type)),
        )
        .map((call) => call.data.type),
    };
  });
  const expected = await oracle.evaluate(() => ({
    changes: (window as unknown as NativeFillWindow).textareaFill82Changes,
    events: (window as unknown as NativeFillWindow).textareaFill82Events,
  }));
  expect(expected.changes.length).toBeGreaterThan(0);
  expect(expected.events).toContain("input");
  expect(actual).toEqual(expected);
  await expect(page.locator("#native-input")).toHaveValue("native fill82");
  await expect(oracle.locator("#native-input")).toHaveValue("native fill82");
  expect(nativeErrors).toEqual([]);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("TextArea failed public mount restores original DOM, value, focus, range and sheets", async ({
  page,
}) => {
  const errors = await open(page, "textarea-autosize-min-max");
  const result = await page.evaluate(async () => {
    const input = document.getElementById("native-input"),
      root = input?.closest<HTMLElement>('[data-antgo-component="input"]');
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!(input instanceof HTMLTextAreaElement) || !root || !url)
      throw Error("TextArea mount source missing");
    const runtime = await import(url);
    await runtime.destroy(root);
    input.value = "unmounted native draft";
    input.focus();
    input.setSelectionRange(2, 9, "backward");
    const sheets = () =>
      [...document.head.querySelectorAll("style")].map((node) => ({
        id: node.id,
        text: node.textContent,
      }));
    const before = {
      html: root.outerHTML,
      sheets: sheets(),
      value: input.value,
      defaultValue: input.defaultValue,
    };
    const append = document.head.append;
    let injected = false,
      message = "";
    document.head.append = function (this: HTMLHeadElement, ...nodes: (Node | string)[]) {
      append.apply(this, nodes);
      if (
        !injected &&
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle === `${root.id}:motion:textarea-measure`,
        )
      ) {
        injected = true;
        throw Error("TextArea mount injected after original append");
      }
    };
    try {
      await runtime.mount(root);
    } catch (error) {
      message = String(error);
    } finally {
      document.head.append = append;
    }
    const result = {
      injected,
      message,
      htmlSame: before.html === root.outerHTML,
      sheetsSame: JSON.stringify(before.sheets) === JSON.stringify(sheets()),
      same: document.getElementById("native-input") === input,
      value: input.value,
      defaultSame: input.defaultValue === before.defaultValue,
      focused: document.activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      direction: input.selectionDirection,
      helpers: document.querySelectorAll(`[data-antgo-textarea-measure="${root.id}"]`).length,
    };
    await runtime.mount(root);
    return result;
  });
  expect(result).toMatchObject({
    injected: true,
    htmlSame: true,
    sheetsSame: true,
    same: true,
    value: "unmounted native draft",
    defaultSame: true,
    focused: true,
    start: 2,
    end: 9,
    direction: "backward",
    helpers: 0,
  });
  expect(result.message).toContain("TextArea mount injected after original append");
  expect(errors).toEqual([]);
});

test("TextArea rejected shared Count update restores both values, default contents, geometry and owned sheets", async ({
  page,
}) => {
  const errors = await open(page, "shared-count-rollback");
  const result = await page.evaluate(async () => {
    const input = document.getElementById("native-input"),
      peer = document.getElementById("textarea73-peer");
    if (!(input instanceof HTMLTextAreaElement) || !(peer instanceof HTMLTextAreaElement))
      throw Error("TextArea shared model missing");
    input.focus();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    (window as unknown as ProbeWindow).textarea73Observed = [];
    const sheets = () =>
      [...document.head.querySelectorAll("style")].map((node) => ({
        id: node.id,
        text: node.textContent,
      }));
    const before = {
      sheets: sheets(),
      a: input.getBoundingClientRect().height,
      b: peer.getBoundingClientRect().height,
    };
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      input,
      "first\nsecond\nrejected!",
    );
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: "!" }),
    );
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    // A rejected native edit must also restore the value tracker's frontier.
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    return {
      value: input.value,
      peer: peer.value,
      defaultValue: input.defaultValue,
      peerDefault: peer.defaultValue,
      focused: document.activeElement === input,
      sheetsSame: JSON.stringify(before.sheets) === JSON.stringify(sheets()),
      heightSame:
        before.a === input.getBoundingClientRect().height &&
        before.b === peer.getBoundingClientRect().height,
      changes: (window as unknown as ProbeWindow).textarea73Observed.filter(
        (call) => call.kind === "change",
      ).length,
      helpers: document.querySelectorAll("[data-antgo-textarea-measure]").length,
    };
  });
  expect(result).toEqual({
    value: "A\nB",
    peer: "A\nB",
    defaultValue: "A\nB",
    peerDefault: "A\nB",
    focused: true,
    sheetsSame: true,
    heightSame: true,
    changes: 0,
    helpers: 2,
  });
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatch(/count|format|content/i);
  await page.locator("#native-input").fill("legal\nretry");
  await expect(page.locator("#textarea73-peer")).toHaveValue("legal\nretry");
});

test("TextArea failed Form reset restores the original focused textarea selection and style frontier", async ({
  page,
}) => {
  await page.goto("/components/input?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.locator("#textarea73-notes").fill("Retained Form\nDraft😀");
  await settle(page);
  const result = await page.evaluate(async () => {
    const input = document.getElementById("textarea73-notes"),
      button = document.getElementById("textarea73-reset"),
      root = input?.closest<HTMLElement>('[data-antgo-component="input"]');
    if (!(input instanceof HTMLTextAreaElement) || !button || !root)
      throw Error("TextArea Form source missing");
    input.focus();
    input.setSelectionRange(2, 11, "backward");
    const sheets = () =>
      [...document.head.querySelectorAll("style")].map((node) => ({
        id: node.id,
        text: node.textContent,
      }));
    const before = sheets();
    const append = document.head.append;
    let injected = false;
    document.head.append = function (this: HTMLHeadElement, ...nodes: (Node | string)[]) {
      append.apply(this, nodes);
      if (
        !injected &&
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle === `${root.id}:motion:textarea-measure`,
        )
      ) {
        injected = true;
        throw Error("TextArea Form reset injected after original append");
      }
    };
    try {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 40));
      // The real Button click starts its own bounded Wave. Wait for that
      // legitimate effect to finish before comparing the whole document.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      await Promise.all(
        button.getAnimations({ subtree: true }).map((animation) => animation.finished),
      );
      if (button.querySelector("[data-antgo-wave]"))
        await new Promise<void>((resolve, reject) => {
          const observer = new MutationObserver(() => {
            if (button.querySelector("[data-antgo-wave]")) return;
            clearTimeout(timer);
            observer.disconnect();
            resolve();
          });
          const timer = setTimeout(() => {
            observer.disconnect();
            reject(Error("Button Wave did not release its owner"));
          }, 6000);
          observer.observe(button, { childList: true, subtree: true });
        });
    } finally {
      document.head.append = append;
    }
    return {
      injected,
      same: document.getElementById("textarea73-notes") === input,
      value: input.value,
      focused: document.activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      direction: input.selectionDirection,
      sheetsSame: JSON.stringify(before) === JSON.stringify(sheets()),
    };
  });
  expect(result).toEqual({
    injected: true,
    same: true,
    value: "Retained Form\nDraft😀",
    focused: true,
    start: 2,
    end: 11,
    direction: "backward",
    sheetsSame: true,
  });
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("TextArea Form reset injected after original append");
  await page.locator("#textarea73-reset").click();
  await expect(page.locator("#textarea73-notes")).toHaveValue("表单初值\n重置恢复此内容");
});
