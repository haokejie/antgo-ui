import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type CSS = Record<string, string>;
type Part = {
  target: string;
  tag: string;
  attributes: CSS;
  text: string;
  rect: { width: number; height: number };
  computed: CSS;
};
type NativeCall = {
  kind: string;
  visible?: boolean;
  targetValue?: string;
  type?: string;
  values?: unknown;
  changed?: unknown;
};
type Snapshot = {
  input: {
    value: string;
    defaultValue: string;
    type: string;
    valueAttribute: string | null;
    hasValueAttribute: boolean;
    focused: boolean;
    disabled: boolean;
    readOnly: boolean;
    selectionStart: number;
    selectionEnd: number;
    selectionDirection: string;
    sameInitialInput: boolean;
  };
  visibility: { attributes: CSS; text: string; focused: boolean } | null;
  parts: Part[];
  calls: NativeCall[];
  formValues: unknown;
};
type Action = {
  op: string;
  value?: unknown;
  method?: string;
  args?: unknown[];
  type?: string;
  key?: string;
  repeat?: boolean;
  ms?: number;
};
type Row = { id: string; referenceOnly?: string | null; settledCSR: Snapshot };
type Dynamic = {
  id: string;
  referenceOnly?: string | null;
  steps: { index: number; action: Action; snapshot: Snapshot }[];
};
type Source = { cssObjects: Record<string, CSS>; rows: Row[]; dynamics: Dynamic[] };
const sources = ["input-password.json", "input-password-reset.json"].map(
  (file) =>
    JSON.parse(fs.readFileSync(path.resolve(__dirname, "../conformance", file), "utf8")) as Source,
);
const rows = sources.flatMap((source) =>
  (source.rows ?? []).filter((row) => !row.referenceOnly).map((row) => ({ source, row })),
);
const dynamics = sources.flatMap((source) =>
  (source.dynamics ?? []).filter((row) => !row.referenceOnly).map((row) => ({ source, row })),
);
if (rows.length !== 51 || dynamics.length !== 23) throw Error("sealed Password scope changed");
type Observed = { kind: string; data: Record<string, unknown> };
type ObserverWindow = Window & {
  password72Observed: Observed[];
  password72Initial: Element | null;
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
  "opacity",
  "cursor",
  "flex-direction",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-inline-start",
  "margin-inline-end",
  "visibility",
  "pointer-events",
];
async function open(page: Page, id: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(() => {
    const target = window as unknown as ObserverWindow;
    target.password72Observed = [];
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      let targetURL: string;
      if (typeof input === "string") targetURL = input;
      else if (input instanceof URL) targetURL = input.href;
      else targetURL = input.url;
      const url = new URL(targetURL, location.href);
      const names: Record<string, string> = {
        dom: "dom",
        change: "change",
        clear: "clear",
        enter: "pressEnter",
        "visible-audit": "visibleChange",
        "form-values": "formValues",
      };
      const suffix = url.pathname.slice("/actions/password72-".length);
      if (
        url.pathname.startsWith("/actions/password72-") &&
        names[suffix] &&
        typeof init?.body === "string"
      )
        target.password72Observed.push({ kind: names[suffix], data: JSON.parse(init.body).data });
      return fetch(input, init);
    };
  });
  const response = await page.goto(`/components/input?csp=strict&password-audit=${id}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.evaluate(() => {
    (window as unknown as ObserverWindow).password72Initial =
      document.getElementById("native-input");
  });
  return errors;
}
const caller = /^(ctx-|fn-|local-|outer$|inner$|outer-password$|secret(?:-|$))/;
function normalizedClass(name: string) {
  // Input's established Go Props normalize an omitted size to middle. Password's
  // outer callback keeps its raw size; neither native fixture is rewritten.
  return name === "fn-input-field-unset" ? "fn-input-field-middle" : name;
}
async function differences(page: Page, source: Source, expected: Snapshot, selection: boolean) {
  const actual = await page.evaluate(
    ({ targets, cssProperties }) => {
      const input = document.getElementById("native-input");
      if (!(input instanceof HTMLInputElement)) throw Error("Password input missing");
      const root = input.closest('[data-antgo-component="input"]');
      if (!(root instanceof HTMLElement)) throw Error("Password root missing");
      const visibility = [...root.querySelectorAll<HTMLElement>("[data-antgo-password-icon]")].find(
        (node) => node.closest('[data-antgo-component="input"]') === root,
      );
      const attrs = (node: Element) =>
        Object.fromEntries([...node.attributes].map((a) => [a.name, a.value]));
      const find = (target: string): Element | null => {
        if (target === "root") return root;
        if (target === "input") return input;
        if (target === "visibility") return visibility ?? null;
        if (target === "icon-svg") return visibility?.querySelector("svg") ?? null;
        if (target.startsWith("icon-child-"))
          return (
            [...(visibility?.children ?? [])].filter(
              (node) => !(node instanceof HTMLTemplateElement),
            )[Number(target.slice(11))] ?? null
          );
        const names: Record<string, string> = {
          prefix: "input-prefix",
          suffix: "input-suffix",
          clear: "input-clear-icon",
          count: "input-count",
        };
        return (
          [...root.querySelectorAll("[data-antgo-part]")].find(
            (node) =>
              node.getAttribute("data-antgo-part") === names[target] &&
              node.closest('[data-antgo-component="input"]') === root,
          ) ?? null
        );
      };
      return {
        input: {
          value: input.value,
          defaultValue: input.defaultValue,
          type: input.type,
          valueAttribute: input.getAttribute("value"),
          hasValueAttribute: input.hasAttribute("value"),
          focused: document.activeElement === input,
          disabled: input.disabled,
          readOnly: input.readOnly,
          selectionStart: input.selectionStart,
          selectionEnd: input.selectionEnd,
          selectionDirection: input.selectionDirection,
        },
        visibility: visibility
          ? {
              attributes: attrs(visibility),
              text: visibility.textContent,
              focused: document.activeElement === visibility,
            }
          : null,
        parts: targets.map((target) => {
          const node = find(target);
          if (!node) return { target, missing: true };
          const css = getComputedStyle(node),
            box = node.getBoundingClientRect();
          return {
            target,
            tag: node.tagName,
            attributes: attrs(node),
            text: node.textContent ?? "",
            width: box.width,
            height: box.height,
            computed: Object.fromEntries(
              cssProperties.map((name) => [name, css.getPropertyValue(name)]),
            ),
          };
        }),
      };
    },
    { targets: expected.parts.map((part) => part.target), cssProperties },
  );
  const errors: string[] = [];
  for (const [key, value] of Object.entries(expected.input)) {
    if (key === "sameInitialInput" || (!selection && key.startsWith("selection"))) continue;
    if (key in actual.input && actual.input[key as keyof typeof actual.input] !== value)
      errors.push(`input.${key}: ${actual.input[key as keyof typeof actual.input]} != ${value}`);
  }
  if (Boolean(actual.visibility) !== Boolean(expected.visibility))
    errors.push("visibility presence");
  if (actual.visibility && expected.visibility) {
    for (const name of ["role", "tabindex", "aria-disabled", "aria-pressed", "aria-label"])
      if (actual.visibility.attributes[name] !== expected.visibility.attributes[name])
        errors.push(
          `visibility.${name}: ${actual.visibility.attributes[name]} != ${expected.visibility.attributes[name]}`,
        );
    if (actual.visibility.text !== expected.visibility.text)
      errors.push(`visibility.text: ${actual.visibility.text} != ${expected.visibility.text}`);
    if (actual.visibility.focused !== expected.visibility.focused)
      errors.push("visibility.focused");
  }
  for (const part of expected.parts) {
    const current = actual.parts.find((node) => node.target === part.target);
    if (!current || "missing" in current) {
      errors.push(`${part.target}:missing`);
      continue;
    }
    const css = part.computed.cssObject
      ? source.cssObjects[part.computed.cssObject]
      : part.computed;
    if (!css) throw Error("sealed CSS object missing");
    if (current.tag !== part.tag) errors.push(`${part.target}.tag`);
    for (const property of cssProperties)
      if (css[property] !== undefined && current.computed[property] !== css[property])
        errors.push(
          `${part.target}.${property}: ${current.computed[property]} != ${css[property]}`,
        );
    if (Math.abs(current.width - part.rect.width) > 0.06)
      errors.push(`${part.target}.width: ${current.width} != ${part.rect.width}`);
    if (Math.abs(current.height - part.rect.height) > 0.06)
      errors.push(`${part.target}.height: ${current.height} != ${part.rect.height}`);
    if (part.target !== "clear" && current.text.trim() !== part.text.trim())
      errors.push(`${part.target}.text`);
    const a = (current.attributes.class ?? "")
      .split(/\s+/)
      .filter((name) => caller.test(name))
      .sort();
    const b = (part.attributes.class ?? "")
      .split(/\s+/)
      .filter((name) => caller.test(name))
      .map(normalizedClass)
      .sort();
    if (JSON.stringify(a) !== JSON.stringify(b)) errors.push(`${part.target}.caller: ${a} != ${b}`);
  }
  return errors;
}
async function compare(page: Page, source: Source, snapshot: Snapshot, selection = false) {
  await expect.poll(() => differences(page, source, snapshot, selection)).toEqual([]);
}
function expectedCalls(calls: NativeCall[]) {
  return calls
    .filter((call) =>
      ["change", "clear", "pressEnter", "visibleChange", "formValues"].includes(call.kind),
    )
    .map((call) => {
      if (call.kind === "change") return { kind: call.kind, value: call.targetValue };
      if (call.kind === "visibleChange") return { kind: call.kind, visible: call.visible };
      if (call.kind === "formValues")
        return { kind: call.kind, changed: call.changed, values: call.values };
      return { kind: call.kind };
    });
}
function decodedValue(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const node = value as {
    kind?: string;
    scalar?: unknown;
    object?: { fields?: Record<string, unknown> };
    array?: { entries?: Record<string, unknown>; length: number };
  };
  if (node.kind === "object")
    return Object.fromEntries(
      Object.entries(node.object?.fields ?? {}).map(([key, item]) => [key, decodedValue(item)]),
    );
  if (node.kind === "null") return null;
  if (node.kind === "undefined") return undefined;
  if (node.kind) return node.scalar;
  return value;
}
async function actualCalls(page: Page) {
  const observations = await page.evaluate(
    () => (window as unknown as ObserverWindow).password72Observed,
  );
  return observations
    .filter((call) => call.kind !== "dom")
    .map((call) => {
      if (call.kind === "change") return { kind: call.kind, value: call.data.value };
      if (call.kind === "visibleChange") return { kind: call.kind, visible: call.data.visible };
      if (call.kind === "formValues")
        return {
          kind: call.kind,
          changed: decodedValue(call.data.changedValues),
          values: decodedValue(call.data.allValues),
        };
      return { kind: call.kind };
    });
}

async function action(page: Page, action: Action, index: number) {
  const input = page.locator("#native-input"),
    icon = page
      .locator("[data-antgo-password-icon]")
      .filter({ has: page.locator("template[data-antgo-password-content]") });
  if (action.op === "focus") await input.focus();
  else if (action.op === "blur") await input.blur();
  else if (action.op === "fill") await input.fill(String(action.value));
  else if (action.op === "patch" || action.op === "set-controlled-value") {
    const region = page.locator("#password72-region"),
      revision = Number(await region.getAttribute("data-antgo-revision"));
    await page
      .locator(`#password72-action-${index}`)
      .evaluate((node) => (node as HTMLElement).click());
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
  } else if (["ref", "form-set", "form-reset"].includes(action.op))
    await page
      .locator(`#password72-action-${index}`)
      .evaluate((node) => (node as HTMLElement).click());
  else if (action.op === "click-icon") await icon.evaluate((node) => (node as HTMLElement).click());
  else if (action.op === "focus-icon") await icon.focus();
  else if (action.op === "icon-key")
    await icon.press(action.key === "Space" ? " " : (action.key ?? ""));
  else if (action.op === "dispatch-icon-key")
    await icon.dispatchEvent("keydown", {
      key: action.key,
      repeat: action.repeat,
      bubbles: true,
      cancelable: true,
    });
  else if (action.op === "dispatch-icon")
    await icon.evaluate((node, type) => {
      const target =
        type === "mouseover-child"
          ? (node.querySelector("svg") ??
            [...node.children].find((child) => !(child instanceof HTMLTemplateElement)) ??
            node)
          : node;
      const event = new MouseEvent(type === "mouseover-child" ? "mouseover" : (type ?? ""), {
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
    }, action.type);
  else if (action.op === "real-click-icon" || action.op === "hover-icon") {
    const box = await icon.boundingBox();
    if (!box) throw Error("Password icon bounds missing");
    if (action.op === "real-click-icon")
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  } else if (action.op === "clear")
    await page.locator('[data-antgo-part="input-clear-icon"]').click();
  else if (action.op === "set-value-attribute")
    await input.evaluate((node, value) => node.setAttribute("value", String(value)), action.value);
  else if (action.op === "wait") await page.waitForTimeout(action.ms ?? 0);
  else throw Error(`unmapped Password action ${action.op}`);
}
for (const { source, row } of rows)
  test(`Password native declaration: ${row.id}`, async ({ page }) => {
    const errors = await open(page, row.id);
    await compare(page, source, row.settledCSR);
    expect(errors).toEqual([]);
  });
for (const { source, row } of dynamics)
  test(`Password state and event composition: ${row.id}`, async ({ page }) => {
    const errors = await open(page, row.id);
    let selection = false;
    for (const step of row.steps) {
      await action(page, step.action, step.index);
      if (
        step.action.op === "fill" ||
        step.action.op === "clear" ||
        (step.action.op === "ref" && step.action.method !== "blur")
      )
        selection = true;
      await compare(page, source, step.snapshot, selection);
      await expect.poll(() => actualCalls(page)).toEqual(expectedCalls(step.snapshot.calls));
    }
    expect(errors).toEqual([]);
  });
test("Password cold SSR keeps its live value when the reflected password attribute is removed", async ({
  page,
}) => {
  const errors = await open(page, "password-default");
  await expect(page.locator("#native-input")).toHaveValue("Secret72");
  await expect(page.locator("#native-input")).not.toHaveAttribute("value");
  expect(errors).toEqual([]);
});
test("Password normal demo integrates local visibility model, clear, disabled and Ref", async ({
  page,
}) => {
  await page.goto("/components/input?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const input = page.locator("#password72-default"),
    icon = page.locator("#password72-default-root [data-antgo-password-icon]");
  await input.fill("A😀Secret72");
  await icon.click();
  await expect(input).toHaveAttribute("type", "text");
  await expect(page.locator("#password72-result")).toHaveValue("visible: true");
  await page.locator("#password72-select").click();
  expect(
    await input.evaluate((node) => ({
      start: (node as HTMLInputElement).selectionStart,
      end: (node as HTMLInputElement).selectionEnd,
    })),
  ).toEqual({ start: 0, end: 11 });
  await page.locator("#password72-visibility").check();
  await expect(page.locator("#password72-controlled")).toHaveAttribute("type", "text");
  await page.locator("#password72-disabled").check();
  await expect(input).toBeDisabled();
  await expect(icon).toHaveAttribute("tabindex", "-1");
});
test("Password public destroy clears pending removal timers and remount does not duplicate visibility notifications", async ({
  page,
}) => {
  const errors = await open(page, "password-toggle-object");
  await page.evaluate(async () => {
    const root = document.getElementById("native-input-root");
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!root || !url) throw Error("Password runtime missing");
    const runtime = await import(url);
    await runtime.destroy(root);
    const input = document.getElementById("native-input");
    input?.setAttribute("value", "retained after destroy");
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (input?.getAttribute("value") !== "retained after destroy")
      throw Error("retired password timer fired");
    await runtime.mount(root);
    await runtime.mount(root);
  });
  await page
    .locator("[data-antgo-password-icon]")
    .evaluate((node) => (node as HTMLElement).click());
  await expect.poll(() => actualCalls(page)).toEqual([{ kind: "visibleChange", visible: true }]);
  expect(errors).toEqual([]);
});

test("Password mounts only the active prepared managed icon subtree", async ({ page }) => {
  const errors = await open(page, "managed-icons");
  await expect(page.locator("#password72-child-hidden")).toHaveCount(1);
  await expect(page.locator("#password72-child-visible")).toHaveCount(0);
  await expect(page.locator("#password72-child-hidden")).toHaveCSS("color", "rgb(128, 0, 128)");
  await page
    .locator("[data-antgo-password-icon]")
    .evaluate((node) => (node as HTMLElement).click());
  await expect(page.locator("#password72-child-hidden")).toHaveCount(0);
  await expect(page.locator("#password72-child-visible")).toHaveCount(1);
  await expect(page.locator("#password72-extra")).toHaveCSS("color", "rgb(0, 0, 255)");
  await page
    .locator("[data-antgo-password-icon]")
    .evaluate((node) => (node as HTMLElement).click());
  await expect(page.locator("#password72-child-visible")).toHaveCount(0);
  await expect(page.locator("#password72-child-hidden")).toHaveValue("hidden draft");
  await expect
    .poll(() => actualCalls(page))
    .toEqual([
      { kind: "visibleChange", visible: true },
      { kind: "visibleChange", visible: false },
    ]);
  expect(errors).toEqual([]);
});
test("Password failed managed icon activation restores the original focused child, selection and sheets", async ({
  page,
}) => {
  const errors = await open(page, "managed-icons");
  await page.locator("#password72-child-hidden").fill("retained child draft");
  const result = await page.evaluate(() => {
    const child = document.getElementById("password72-child-hidden"),
      icon = document.querySelector<HTMLElement>("[data-antgo-password-icon]");
    if (!(child instanceof HTMLInputElement) || !icon)
      throw Error("managed Password scene missing");
    child.focus();
    child.setSelectionRange(2, 8, "backward");
    const source = icon.querySelector<HTMLTemplateElement>(
        'template[data-antgo-password-content="true"]',
      ),
      extra = source?.content.querySelector<HTMLElement>("#password72-extra");
    if (!extra) throw Error("inactive source missing");
    const props = JSON.parse(extra.dataset.antgoProps ?? "");
    props.tag = "article";
    extra.dataset.antgoProps = JSON.stringify(props);
    const sheets = () =>
      [...document.head.querySelectorAll("style")].map((n) => ({ id: n.id, text: n.textContent }));
    const before = sheets();
    icon.click();
    return {
      same: document.getElementById("password72-child-hidden") === child,
      value: child.value,
      focused: document.activeElement === child,
      start: child.selectionStart,
      end: child.selectionEnd,
      direction: child.selectionDirection,
      pressed: icon.getAttribute("aria-pressed"),
      shown: !!document.getElementById("password72-child-visible"),
      sheetsSame: JSON.stringify(before) === JSON.stringify(sheets()),
    };
  });
  expect(result).toEqual({
    same: true,
    value: "retained child draft",
    focused: true,
    start: 2,
    end: 8,
    direction: "backward",
    pressed: "false",
    shown: false,
    sheetsSame: true,
  });
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("element: invalid native declaration");
  expect(await actualCalls(page)).toEqual([]);
});
test("Password focused clear and composition changes remove the reflected attribute without clearing the live value", async ({
  page,
}) => {
  const errors = await open(page, "password-decorated");
  const input = page.locator("#native-input");
  await input.focus();
  await page.locator('[data-antgo-part="input-clear-icon"]').click();
  await expect(input).toHaveValue("");
  await expect(input).not.toHaveAttribute("value");
  await input.dispatchEvent("compositionstart");
  await input.evaluate((node) => {
    (node as HTMLInputElement).value = "组成";
    node.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "insertCompositionText",
        data: "组成",
        isComposing: true,
      }),
    );
  });
  await input.dispatchEvent("compositionend");
  await expect(input).toHaveValue("组成");
  await expect(input).not.toHaveAttribute("value");
  expect(errors).toEqual([]);
});

test("Password rejected controlled effect restores its native attribute and value as well as the boolean proposal state", async ({
  page,
}) => {
  const errors = await open(page, "managed-icons-controlled");
  await expect(page.locator("#native-input")).not.toHaveAttribute("value");
  await page.evaluate(() => {
    const icon = document.querySelector<HTMLElement>("[data-antgo-password-icon]");
    const source = icon?.querySelector<HTMLTemplateElement>(
        'template[data-antgo-password-content="true"]',
      ),
      extra = source?.content.querySelector<HTMLElement>("#password72-extra");
    if (!icon || !extra) throw Error("controlled managed source missing");
    const props = JSON.parse(extra.dataset.antgoProps ?? "");
    props.tag = "article";
    extra.dataset.antgoProps = JSON.stringify(props);
    icon.click();
  });
  await expect.poll(() => errors.length).toBe(1);
  await expect(page.locator("#native-input")).toHaveValue("Secret72");
  await expect(page.locator("#native-input")).toHaveAttribute("type", "password");
  await expect(page.locator("#native-input")).not.toHaveAttribute("value");
  expect(
    await page.locator("#native-input").evaluate((node) => (node as HTMLInputElement).defaultValue),
  ).toBe("");
  await expect(page.locator("#password72-child-hidden")).toHaveCount(1);
  await expect(page.locator("#password72-child-visible")).toHaveCount(0);
  expect(errors[0]).toContain("element: invalid native declaration");
});
test("Password rejected Count editing cancels its cleanup timer and preserves the original reflected attribute", async ({
  page,
}) => {
  const errors = await open(page, "count-rollback");
  const input = page.locator("#native-input");
  await input.focus();
  await page.evaluate(async () => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const input = document.getElementById("native-input");
    if (!(input instanceof HTMLInputElement)) throw Error("Password Count scene missing");
    input.setAttribute("value", "sentinel72");
    input.value = "rejected!";
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: "!" }),
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  await expect(input).toHaveValue("Secret72");
  await expect(input).toHaveAttribute("value", "sentinel72");
  expect(await input.evaluate((node) => (node as HTMLInputElement).defaultValue)).toBe(
    "sentinel72",
  );
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatch(/count|format|content/i);
  expect(await actualCalls(page)).toEqual([]);
});
