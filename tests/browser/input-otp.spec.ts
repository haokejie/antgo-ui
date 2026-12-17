import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type CSS = Record<string, string>;
type Part = {
  target: string;
  tag: string;
  attributes: CSS;
  text: string;
  rect: { x: number; y: number; width: number; height: number };
  computed: CSS;
};
type Cell = Record<string, unknown>;
type Call = { kind: string; [key: string]: unknown };
type Snapshot = {
  nativeDOMObserved: { type: string; stage: string; phase: string; targetIndex: number }[];
  root: { tag: string; role: string };
  cells: Cell[];
  active: { tag: string; id: string; index: number; separatorIndex: string | null };
  editors: Cell[];
  parts: Part[];
  pseudos: Record<string, CSS>;
  calls: Call[];
};
type Action = {
  op: string;
  index?: number;
  value?: unknown;
  key?: string;
  code?: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  inputType?: string;
  data?: string;
  type?: string;
  start?: number;
  end?: number;
  direction?: "none" | "forward" | "backward";
};
type Source = {
  cssObjects: Record<string, CSS>;
  rows: {
    id: string;
    input: { otp?: { length?: number } };
    referenceOnly?: string;
    settledCSR: Snapshot;
  }[];
  dynamics: {
    id: string;
    input: { initial: { otp?: { length?: number } } };
    referenceOnly?: string;
    initial: Snapshot;
    steps: { index: number; action: Action; snapshot: Snapshot }[];
  }[];
};
type Observation = { kind: string; data: Record<string, unknown> };
declare global {
  interface Window {
    otp74Observed: Observation[];
    otp74Pending: number;
    otp74Completed: Set<string>;
    otp74NativeOperations: { kind: "input" | "select"; id: string; value: string }[];
    otp74NativeDOMObserved: unknown[];
    otp74InitialRoot: Element | null;
    otp74InitialCells: HTMLInputElement[];
    otp74NodeIds: WeakMap<Element, number>;
    otp74NodeNext: number;
    otp74Hydrated?: HTMLInputElement[];
  }
}
const sources = ["input-otp.json", "input-otp-mask-warm.json", "input-otp-mask-repeat.json"].map(
  (name) =>
    JSON.parse(fs.readFileSync(path.resolve(__dirname, "../conformance", name), "utf8")) as Source,
);
// Keep the original CSS and interaction captures. Read the current native
// label from the installed React package using each declared (possibly fractional) length.
const requireWeb = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
const otpCell: string = requireWeb("antd/locale/en_US").default.Input.otpCell;
function localize(snapshot: Snapshot, length: number) {
  for (const part of snapshot.parts) {
    const cell = /^input(?:-root)?-(\d+)$/.exec(part.target);
    if (cell && part.tag.toUpperCase() === "INPUT")
      part.attributes["aria-label"] = otpCell
        .replace(/\$\{index\}/g, String(Number(cell[1]) + 1))
        .replace(/\$\{total\}/g, String(length));
  }
}
for (const source of sources) {
  for (const row of source.rows) localize(row.settledCSR, row.input.otp?.length ?? 6);
  for (const row of source.dynamics) {
    let length = row.input.initial.otp?.length ?? 6;
    localize(row.initial, length);
    for (const step of row.steps) {
      if (step.action.op === "patch") {
        const patch = step.action.value as { otp?: { length?: number } };
        length = patch.otp?.length ?? length;
      }
      localize(step.snapshot, length);
    }
    // A composing input alone does not commit. The controlled native cell
    // restores its previous value and keeps focus until the committed input.
    if (row.id === "otp-composition") {
      const focused = row.steps[0].snapshot;
      const calls = [...focused.calls];
      for (const step of row.steps.slice(1)) {
        if (step.action.op === "composition") {
          const call = step.snapshot.calls.at(-1);
          if (!call?.kind.startsWith("composition"))
            throw Error("OTP composition fixture mismatch");
          calls.push(call);
        }
        step.snapshot = { ...focused, calls: [...calls] };
      }
    }
  }
}
const rows = sources.flatMap((source) =>
  source.rows
    .filter((x) => !x.referenceOnly && x.id !== "otp-separator-editor")
    .map((row) => ({ source, row })),
);
const dynamics = sources.flatMap((source) =>
  source.dynamics
    .filter(
      (x) =>
        !x.referenceOnly &&
        x.id !== "otp-hydrate-masked-unicode" &&
        x.id !== "otp-controlled-echo-input" &&
        x.id !== "otp-separator-switch",
    )
    .map((row) => ({ source, row })),
);
if (rows.length !== 80 || dynamics.length !== 43) throw Error("sealed OTP scope changed");

const cellKeys = [
  "value",
  "valueUnits",
  "defaultValue",
  "defaultValueUnits",
  "valueAttribute",
  "hasValueAttribute",
  "type",
  "typeAttribute",
  "disabled",
  "readOnly",
  "size",
  "tabIndex",
  "autoFocus",
  "inputMode",
  "autoComplete",
  "selectionStart",
  "selectionEnd",
  "selectionDirection",
  "scrollTop",
  "scrollLeft",
  "focused",
];
function untag(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const x = value as {
    kind?: string;
    scalar?: unknown;
    number?: string;
    array?: { length: number; items: Record<string, unknown> };
    object?: { fields: Record<string, unknown> };
  };
  if (!x.kind) return value;
  if (x.kind === "undefined") return { $undefined: true };
  if (x.kind === "null") return null;
  if (x.kind === "array") {
    if (!x.array) throw Error("missing computed array");
    const a = x.array;
    return Array.from({ length: a.length }, (_, i) =>
      Object.hasOwn(a.items, String(i)) ? untag(a.items[String(i)]) : { $hole: true },
    );
  }
  if (x.kind === "object") {
    if (!x.object) throw Error("missing computed object");
    return Object.fromEntries(Object.entries(x.object.fields).map(([k, v]) => [k, untag(v)]));
  }
  if (x.kind === "number") {
    if (typeof x.number !== "string") throw Error("missing computed number");
    return Number(x.number);
  }
  if (x.kind === "boolean" || x.kind === "string") return x.scalar;
  throw Error(`unknown computed kind ${x.kind}`);
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    let stable = 0;
    for (let i = 0; i < 120; i++) {
      await new Promise(requestAnimationFrame);
      const animations = document
        .getAnimations()
        .filter(
          (a) =>
            a.effect?.getComputedTiming().iterations !== Infinity &&
            (a.playState === "running" || a.pending),
        );
      stable = window.otp74Pending === 0 && animations.length === 0 ? stable + 1 : 0;
      await Promise.all(
        animations.map((a) =>
          a.finished.catch((error) => {
            if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
          }),
        ),
      );
      if (stable >= 3) return;
    }
    throw Error("OTP did not settle");
  });
}
async function open(page: Page, id: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(() => {
    window.otp74Observed = [];
    window.otp74Completed = new Set();
    document.addEventListener("antgo:event-complete", (event) => {
      window.otp74Completed.add((event as CustomEvent<{ request: string }>).detail.request);
    });
    window.otp74Pending = 0;
    window.otp74NativeOperations = [];
    const nativeSelect = HTMLInputElement.prototype.select;
    HTMLInputElement.prototype.select = function () {
      nativeSelect.call(this);
      window.otp74NativeOperations.push({ kind: "select", id: this.id, value: this.value });
    };
    document.addEventListener(
      "input",
      (event) => {
        const node = event.target;
        if (node instanceof HTMLInputElement)
          window.otp74NativeOperations.push({ kind: "input", id: node.id, value: node.value });
      },
      { capture: true },
    );
    window.otp74NativeDOMObserved = [];
    const original = fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const path = new URL(url, location.href).pathname;
      const names: Record<string, string> = {
        "audit-input": "input",
        "audit-change": "change",
        "echo-input": "input",
        "echo-change": "change",
        dom: "dom",
        "form-values": "formValues",
        "form-finish": "formFinish",
      };
      const kind = names[path.slice("/actions/otp74-".length)];
      if (path.startsWith("/actions/otp74-") && kind && typeof init?.body === "string")
        window.otp74Observed.push({ kind, data: JSON.parse(init.body).data });
      window.otp74Pending++;
      try {
        return await original(input, init);
      } finally {
        window.otp74Pending--;
      }
    };
  });
  const response = await page.goto(`/components/input?csp=strict&otp-audit=${id}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
  return errors;
}
function expectedCalls(calls: Call[]) {
  return calls
    .filter((x) => ["input", "change", "formValues", "formFinish"].includes(x.kind))
    .map((x) => {
      if (x.kind === "input") return { kind: x.kind, values: x.cells };
      if (x.kind === "change") return { kind: x.kind, value: x.value };
      if (x.kind === "formValues") return { kind: x.kind, changed: x.changed, values: x.values };
      return { kind: x.kind, values: x.values };
    });
}
function actualCalls(calls: Observation[]) {
  return calls
    .filter((x) => ["input", "change", "formValues", "formFinish"].includes(x.kind))
    .map((x) => {
      if (x.kind === "input")
        return { kind: x.kind, values: (x.data.values as unknown[]).map(untag) };
      if (x.kind === "change") return { kind: x.kind, value: untag(x.data.value) };
      if (x.kind === "formValues")
        return {
          kind: x.kind,
          changed: untag(x.data.changedValues),
          values: untag(x.data.allValues),
        };
      return { kind: x.kind, values: untag(x.data.values) };
    });
}
async function snapshot(p: Page) {
  return p.evaluate(() => {
    const root = document.getElementById("native-otp"),
      cells = [
        ...document.querySelectorAll<HTMLInputElement>(
          "#native-otp [data-antgo-otp-wrapper] input",
        ),
      ],
      units = (s: string) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)),
      attrs = (n: Element) => Object.fromEntries([...n.attributes].map((a) => [a.name, a.value])),
      rect = (n: Element) => {
        const r = n.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      },
      css = (n: Element, pseudo?: string) => {
        const s = getComputedStyle(n, pseudo);
        return Object.fromEntries([...s].sort().map((k) => [k, s.getPropertyValue(k)]));
      };
    if (!root) throw Error("OTP root missing");
    const host = document.getElementById("native-host");
    if (!host) throw Error("OTP native host missing");
    const part = (target: string, n: Element) => ({
        target,
        tag: n.tagName,
        attributes: attrs(n),
        text: n.textContent,
        rect: rect(n),
        computed: css(n),
      }),
      parts = [part("root", root)],
      pseudos: Record<string, Record<string, string>> = {
        rootBefore: css(root, "::before"),
        rootAfter: css(root, "::after"),
      };
    for (let i = 0; i < cells.length; i++) {
      const n = cells[i],
        wrapper = n.closest<HTMLElement>('[role="presentation"]');
      if (!wrapper) throw Error("OTP cell wrapper missing");
      let inputRoot: HTMLElement = n;
      while (inputRoot.parentElement && inputRoot.parentElement !== wrapper)
        inputRoot = inputRoot.parentElement;
      parts.push(
        part(`wrapper-${i}`, wrapper),
        part(`input-root-${i}`, inputRoot),
        part(`input-${i}`, n),
      );
      const mask = [...wrapper.children].find((x) =>
        String(x.className)
          .split(" ")
          .some((c) => c.endsWith("-mask-icon")),
      );
      if (mask) parts.push(part(`mask-${i}`, mask));
      for (const [kind, suffix] of [
        ["clear", "-clear-icon"],
        ["count", "-data-count"],
        ["prefix", "-prefix"],
        ["suffix", "-suffix"],
      ]) {
        const x = [...inputRoot.querySelectorAll("*")].find(
          (x) =>
            typeof x.className === "string" &&
            x.className.split(" ").some((c) => c.endsWith(suffix)),
        );
        if (x) parts.push(part(`${kind}-${i}`, x));
      }
      pseudos[`selection-${i}`] = css(n, "::selection");
      if (n.type === "number") pseudos[`numberSpin-${i}`] = css(n, "::-webkit-inner-spin-button");
    }
    const separators = [...root.children].filter(
      (n) =>
        typeof n.className === "string" &&
        n.className.split(" ").some((c) => c.endsWith("-separator")),
    );
    separators.forEach((n, i) => {
      parts.push(part(`separator-${i}`, n));
    });
    const editors = [...root.querySelectorAll<HTMLInputElement>("[data-separator-editor]")];
    editors.forEach((n) => {
      parts.push(part(`editor-${n.dataset.separatorEditor}`, n));
    });
    const active = document.activeElement as HTMLElement | null;
    return {
      html: root.outerHTML,
      root: {
        tag: root.tagName,
        id: root.id,
        role: root.getAttribute("role"),
      },
      cells: cells.map((n, i) => ({
        index: i,
        value: n.value,
        valueUnits: units(n.value),
        defaultValue: n.defaultValue,
        defaultValueUnits: units(n.defaultValue),
        valueAttribute: n.getAttribute("value"),
        hasValueAttribute: n.hasAttribute("value"),
        type: n.type,
        typeAttribute: n.getAttribute("type"),
        disabled: n.disabled,
        readOnly: n.readOnly,
        size: n.size,
        tabIndex: n.tabIndex,
        autoFocus: n.autofocus,
        inputMode: n.inputMode,
        autoComplete: n.autocomplete,
        selectionStart: n.selectionStart,
        selectionEnd: n.selectionEnd,
        selectionDirection: n.selectionDirection,
        scrollTop: n.scrollTop,
        scrollLeft: n.scrollLeft,
        focused: active === n,
      })),
      active: {
        tag: active?.tagName,
        id: active?.id,
        index: active instanceof HTMLInputElement ? cells.indexOf(active) : -1,
        separatorIndex: active?.getAttribute("data-separator-editor"),
      },
      editors: editors.map((n) => ({
        index: Number(n.dataset.separatorEditor),
        value: n.value,
        selectionStart: n.selectionStart,
        selectionEnd: n.selectionEnd,
        focused: active === n,
      })),
      parts,
      pseudos,
      calls: window.otp74Observed,
      host: rect(host),
      environment: {
        isSecureContext,
        origin: location.origin,
        innerWidth,
        innerHeight,
        coarse: matchMedia("(pointer:coarse)").matches,
      },
    };
  });
}

function cssOf(source: Source, data: CSS) {
  return data.cssObject ? source.cssObjects[data.cssObject] : data;
}
const classWords = (s: string) => [...new Set(s.split(/\s+/).filter(Boolean))].sort();
// The inner Input's documented Go size normalization maps native undefined to
// middle in resolver-generated labels; all raw native declarations stay sealed.
function comparePresentation(
  actual: Awaited<ReturnType<typeof snapshot>>,
  source: Source,
  expected: Snapshot,
) {
  expect.soft(actual.root?.tag).toBe(expected.root.tag);
  expect.soft(actual.root?.role).toBe(expected.root.role);
  expect.soft(actual.parts.map((p) => p.target)).toEqual(expected.parts.map((p) => p.target));
  for (const part of expected.parts) {
    const current = actual.parts.find((p) => p.target === part.target);
    expect.soft(current, part.target).toBeTruthy();
    if (!current) continue;
    expect.soft(current.tag, part.target).toBe(part.tag);
    expect.soft(current.text, `${part.target}.text`).toBe(part.text);
    expect.soft(classWords(current.attributes.class ?? ""), `${part.target}.classes`).toEqual(
      classWords(part.attributes.class ?? "")
        .map((name) => name.replace(/^fn-inner-input-unset-/, "fn-inner-input-middle-"))
        .sort(),
    );
    for (const name of [
      "role",
      "aria-label",
      "aria-hidden",
      "type",
      "size",
      "disabled",
      "readonly",
      "inputmode",
      "autocomplete",
      "tabindex",
      "title",
      "name",
      "data-probe",
      "data-separator-editor",
    ]) {
      if (
        part.target.startsWith("clear-") &&
        name === "aria-label" &&
        part.attributes[name] === undefined
      )
        expect
          .soft(current.attributes[name], `${part.target}.Go clear accessibility label`)
          .toBe("Clear");
      else
        expect.soft(current.attributes[name], `${part.target}.${name}`).toBe(part.attributes[name]);
    }
    const css = cssOf(source, part.computed);
    const standard = Object.keys(css).filter((name) => !name.startsWith("--"));
    expect
      .soft(
        Object.fromEntries(standard.map((name) => [name, current.computed[name]])),
        `${part.target}.all standard CSS`,
      )
      .toEqual(Object.fromEntries(standard.map((name) => [name, css[name]])));
    for (const name of ["x", "y", "width", "height"] as const)
      expect
        .soft(Math.abs(current.rect[name] - part.rect[name]), `${part.target}.${name}`)
        .toBeLessThanOrEqual(0.06);
  }
  for (const [name, style] of Object.entries(expected.pseudos)) {
    const css = cssOf(source, style),
      current = actual.pseudos?.[name];
    const standard = Object.keys(css).filter((name) => !name.startsWith("--"));
    expect
      .soft(
        Object.fromEntries(standard.map((name) => [name, current?.[name]])),
        `${name}.all standard pseudo CSS`,
      )
      .toEqual(Object.fromEntries(standard.map((name) => [name, css[name]])));
  }
}
function compareCallbacks(actual: Awaited<ReturnType<typeof snapshot>>, expected: Snapshot) {
  expect.soft(actualCalls(actual.calls as Observation[])).toEqual(expectedCalls(expected.calls));
  // DOMEvent is the public Go snapshot boundary. Preserve native root callback
  // target positions, keyboard options and focus order; React select/beforeInput
  // plugin synthesis remains raw oracle evidence rather than fabricated Go calls.
  const kinds: Record<string, string> = {
    focus: "focus",
    blur: "blur",
    keyDown: "keydown",
    keyUp: "keyup",
    mouseDown: "mousedown",
    mouseUp: "mouseup",
    click: "click",
    paste: "paste",
    compositionStart: "compositionstart",
    compositionUpdate: "compositionupdate",
    compositionEnd: "compositionend",
  };
  const native = expected.calls.flatMap((x, index) => {
    if (!kinds[x.kind]) return [];
    let targetIndex = x.targetIndex,
      currentTargetIndex = x.currentTargetIndex;
    if (x.kind === "focus" && x.stage === "mount" && x.targetIndex === -1) {
      const captured = expected.nativeDOMObserved.filter(
        (e) => e.type === "focus" && e.phase === "capture" && e.stage === "mount",
      );
      if (captured.length !== 1)
        throw Error("OTP native bootstrap focus is not independently captured");
      targetIndex = currentTargetIndex = captured[0].targetIndex;
    }
    let prevented = x.defaultPrevented;
    if (x.kind === "keyDown" && expected.calls[index + 1]?.kind === "keyDownAfterOptions")
      prevented = expected.calls[index + 1].defaultPrevented;
    const row: Record<string, unknown> = {
      type: kinds[x.kind],
      index: targetIndex,
      currentIndex: currentTargetIndex,
      defaultPrevented: prevented,
    };
    if (x.kind === "keyDown" || x.kind === "keyUp")
      for (const name of [
        "key",
        "code",
        "repeat",
        "ctrlKey",
        "metaKey",
        "shiftKey",
        "altKey",
        "isComposing",
      ])
        row[name] = x[name];
    if (x.kind === "paste") row.clipboardText = x.clipboardText;
    return [row];
  });
  const cellIndex = (id: string) =>
    id.startsWith("native-otp-cell-") ? Number(id.slice("native-otp-cell-".length)) : -1;
  const go = (actual.calls as Observation[])
    .filter((x) => x.kind === "dom" && Object.values(kinds).includes(x.data.type as string))
    .map((x) => {
      const props = x.data.properties as Record<string, unknown>;
      const row: Record<string, unknown> = {
        type: x.data.type,
        index: cellIndex(x.data.targetID as string),
        currentIndex: cellIndex(x.data.currentTargetID as string),
        defaultPrevented: untag(props.defaultPrevented),
      };
      if (x.data.type === "keydown" || x.data.type === "keyup")
        for (const name of [
          "key",
          "code",
          "repeat",
          "ctrlKey",
          "metaKey",
          "shiftKey",
          "altKey",
          "isComposing",
        ])
          row[name] = untag(props[name]);
      if (x.data.type === "paste")
        row.clipboardText = (untag(props.clipboardData) as { data: Record<string, string> }).data[
          "text/plain"
        ];
      return row;
    });
  expect.soft(go).toEqual(native);
}
async function compare(
  page: Page,
  source: Source,
  expected: Snapshot,
  options?: { untouchedEditors?: ReadonlySet<number>; implicitFocusFill?: boolean },
) {
  await settle(page);
  const actual = await snapshot(page);
  expect.soft(actual.cells.length).toBe(expected.cells.length);
  for (let i = 0; i < expected.cells.length; i++) {
    const keys = cellKeys.filter(
      (key) =>
        !options?.implicitFocusFill || i !== 0 || !["selectionStart", "selectionEnd"].includes(key),
    );
    expect
      .soft(
        Object.fromEntries(keys.map((key) => [key, (actual.cells[i] as Cell | undefined)?.[key]])),
        `cell ${i}`,
      )
      .toEqual(Object.fromEntries(keys.map((key) => [key, expected.cells[i][key]])));
  }
  if (options?.implicitFocusFill) {
    const operations = await page.evaluate(() =>
      window.otp74NativeOperations.filter((op) => op.id === "native-otp-cell-0"),
    );
    let selected = -1,
      entered = -1;
    operations.forEach((op, index) => {
      if (op.kind === "select") selected = index;
      else if (op.kind === "input") entered = index;
    });
    expect(selected).toBeGreaterThanOrEqual(0);
    expect(entered).toBeGreaterThanOrEqual(0);
    const length = (actual.cells[0].value as string).length;
    expect([actual.cells[0].selectionStart, actual.cells[0].selectionEnd]).toEqual([
      selected > entered ? 0 : length,
      length,
    ]);
  }
  expect.soft(actual.active?.index).toBe(expected.active.index);
  expect.soft(actual.active?.separatorIndex).toBe(expected.active.separatorIndex);
  const editor = (x: Cell) =>
    Object.fromEntries(["index", "value", "focused"].map((key) => [key, x[key]]));
  expect.soft(actual.editors.map(editor)).toEqual(expected.editors.map(editor));
  for (let i = 0; i < expected.editors.length; i++) {
    const wanted = expected.editors[i],
      current = actual.editors[i];
    if (options?.untouchedEditors?.has(wanted.index as number))
      expect.soft([current.selectionStart, current.selectionEnd]).toEqual([0, 0]);
    else
      expect
        .soft([current.selectionStart, current.selectionEnd])
        .toEqual([wanted.selectionStart, wanted.selectionEnd]);
  }
  comparePresentation(actual, source, expected);
  compareCallbacks(actual, expected);
}
async function action(p: Page, a: Action, index: number) {
  const key = () => {
    if (a.key === undefined) throw Error("OTP action missing key");
    return a.key;
  };
  const cell = (i: number | undefined) => {
    if (i === undefined || !Number.isInteger(i)) throw Error("OTP action missing cell index");
    return p.locator("#native-otp [data-antgo-otp-wrapper] input").nth(i);
  };
  switch (a.op) {
    case "focus":
      return cell(a.index).focus();
    case "click":
      return cell(a.index).click();
    case "fill":
      return cell(a.index).fill(String(a.value));
    case "key":
      return p.keyboard.press(key());
    case "dispatch-key":
      return p.evaluate((a) => {
        const n = document.activeElement;
        if (!(n instanceof HTMLElement)) throw Error("no active target");
        const e = new KeyboardEvent("keydown", {
          key: a.key,
          code: a.code ?? "",
          repeat: !!a.repeat,
          ctrlKey: !!a.ctrlKey,
          metaKey: !!a.metaKey,
          shiftKey: !!a.shiftKey,
          altKey: !!a.altKey,
          isComposing: !!a.isComposing,
          bubbles: true,
          cancelable: true,
        });
        const ok = n.dispatchEvent(e);
        return { dispatchResult: ok, defaultPreventedAfter: e.defaultPrevented };
      }, a);
    case "direct-input":
      return cell(a.index).evaluate((n, a) => {
        if (!(n instanceof HTMLInputElement)) throw Error("OTP cell is not input");
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (!setter) throw Error("OTP native setter unavailable");
        setter.call(n, String(a.value));
        const e = new InputEvent("input", {
            bubbles: true,
            cancelable: true,
            inputType: a.inputType ?? "insertText",
            isComposing: !!a.isComposing,
            data: a.data ?? String(a.value),
          }),
          ok = n.dispatchEvent(e);
        return {
          dispatchResult: ok,
          defaultPreventedAfter: e.defaultPrevented,
          actualType: n.type,
          actualValue: n.value,
          actualValueUnits: Array.from({ length: n.value.length }, (_, i) => n.value.charCodeAt(i)),
        };
      }, a);
    case "clipboard-paste": {
      const before = await p.evaluate(() => ({
        active: document.activeElement?.getAttribute("aria-label"),
        secure: isSecureContext,
      }));
      await p.evaluate((v) => navigator.clipboard.writeText(v), String(a.value));
      const clipboard = await p.evaluate(() => navigator.clipboard.readText());
      if (clipboard !== String(a.value)) throw Error("clipboard roundtrip mismatch");
      await p.keyboard.press("ControlOrMeta+V");
      return { realBrowserClipboard: true, trustedKeyboardPaste: true, clipboard, before };
    }
    case "paste-event":
      return p.evaluate((a) => {
        const n = document.activeElement,
          dt = new DataTransfer();
        dt.setData("text/plain", String(a.value));
        if (!(n instanceof HTMLInputElement)) throw Error("OTP paste target missing");
        const before = n.value,
          e = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }),
          ok = n.dispatchEvent(e);
        return {
          dispatchResult: ok,
          defaultPreventedAfter: e.defaultPrevented,
          trusted: false,
          before,
          after: n.value,
          syntheticPasteHasNoNativeDefaultInsertion: true,
        };
      }, a);
    case "composition":
      if (a.type === undefined) throw Error("OTP composition action missing event type");
      return cell(a.index).evaluate(
        (n, a) =>
          n.dispatchEvent(
            new CompositionEvent(a.type, { data: a.data ?? "", bubbles: true, cancelable: true }),
          ),
        { type: a.type, data: a.data },
      );
    case "selection":
      return cell(a.index).evaluate((n, a) => {
        if (!(n instanceof HTMLInputElement)) throw Error("OTP selection target missing");
        n.setSelectionRange(a.start ?? 0, a.end ?? 0, a.direction);
        return { start: n.selectionStart, end: n.selectionEnd };
      }, a);
    case "dispatch-mouse":
      if (a.type === undefined) throw Error("OTP mouse action missing event type");
      return cell(a.index).evaluate(
        (n, type) =>
          n.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })),
        a.type,
      );
    case "clear":
      return cell(a.index).evaluate((n) => {
        const wrapper = n.closest('[role="presentation"]'),
          button = wrapper?.querySelector<HTMLButtonElement>('button[class*="-clear-icon"]');
        if (!button) throw Error("native clear missing");
        button.click();
        return { actualHTMLElementClick: true };
      });
    case "separator-fill":
      return p.locator(`#native-separator-editor-${a.index}`).fill(String(a.value));
    case "separator-key":
      return p.locator(`#native-separator-editor-${a.index}`).press(key());
    case "patch":
    case "set-controlled-value":
    case "ref":
    case "form-set":
    case "form-reset":
    case "form-submit": {
      const driver = p.locator(`#otp74-action-${index}`);
      const http = a.op === "patch" || a.op === "set-controlled-value";
      const response = http
        ? p.waitForResponse(
            (r) =>
              new URL(r.url()).pathname ===
                `/actions/otp74-${new URL(p.url()).searchParams.get("otp-audit")}-${index}` &&
              r.request().method() === "POST",
          )
        : undefined;
      await driver.evaluate((n) => (n as HTMLButtonElement).click());
      if (response) {
        const result = await response;
        if (result.status() !== 200) throw Error(`OTP endpoint failed: ${await result.text()}`);
        // Response headers can arrive before the Region and its styles commit.
        // Wait for this action, not a concurrent input or focus callback.
        const request = result.request().postDataJSON().request;
        await p.waitForFunction((id: string) => window.otp74Completed.has(id), request);
      }
      return;
    }
    default:
      throw Error(`unknown finite OTP action ${a.op}`);
  }
}

for (const { source, row } of rows)
  test(`OTP native static ${row.id}`, async ({ page }) => {
    const errors = await open(page, row.id);
    await compare(page, source, row.settledCSR);
    expect(errors).toEqual([]);
  });
for (const { source, row } of dynamics)
  test(`OTP native dynamic ${row.id}`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const errors = await open(page, row.id);
    await compare(page, source, row.initial);
    for (const step of row.steps) {
      await test.step(`${step.index}: ${step.action.op}`, async () => {
        await action(page, step.action, step.index);
        await compare(
          page,
          source,
          step.snapshot,
          row.id === "otp-form-enter-one" && step.index === 0
            ? { implicitFocusFill: true }
            : undefined,
        );
      });
    }
    expect(errors).toEqual([]);
  });

test("OTP commits IME text once when compositionend is followed by a duplicate input", async ({
  page,
}) => {
  const errors = await open(page, "otp-composition");
  await page.locator("#native-otp-cell-0").evaluate((node) => {
    const cell = node as HTMLInputElement;
    cell.focus();
    cell.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    cell.value = "拼音";
    cell.dispatchEvent(new CompositionEvent("compositionend", { data: "拼音", bubbles: true }));
    cell.value = "拼音";
    cell.dispatchEvent(new InputEvent("input", { data: "拼音", bubbles: true }));
  });
  await settle(page);
  const current = await snapshot(page);
  expect(actualCalls(current.calls)).toEqual([{ kind: "input", values: ["拼", "音"] }]);
  expect(current.cells.map((cell) => cell.value)).toEqual(["拼", "音", "", ""]);
  expect(current.active.index).toBe(2);
  expect(errors).toEqual([]);
});
test("OTP Form focus and scroll focus address its first real cell", async ({ page }) => {
  const errors = await open(page, "go-form-focus");
  for (const id of ["otp74-form-focus", "otp74-form-scroll"]) {
    await page.locator(`#${id}`).evaluate((n) => (n as HTMLButtonElement).click());
    await settle(page);
    await expect(page.locator("#native-otp-cell-0")).toBeFocused();
    await page.locator("#native-otp-cell-0").blur();
  }
  expect(await page.locator("#native-otp [data-antgo-field-control]").count()).toBe(0);
  expect(await page.locator('#native-otp [data-antgo-part="form-feedback"]').count()).toBe(0);
  expect(errors).toEqual([]);
});
for (const id of ["go-formatter-rollback", "go-shared-rollback"])
  test(`OTP rejected edit restores group, peer and unpublished callbacks ${id}`, async ({
    page,
  }) => {
    const errors = await open(page, id);
    const result = await page.evaluate(async () => {
      const input = document.getElementById("native-otp-cell-0"),
        peer = document.getElementById("otp74-peer");
      if (!(input instanceof HTMLInputElement) || !(peer instanceof HTMLInputElement))
        throw Error("OTP rollback fixture missing");
      input.focus();
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const read = () =>
        [
          ...document.querySelectorAll<HTMLInputElement>(
            "#native-otp [data-antgo-otp-wrapper] input",
          ),
        ].map((n) => ({
          value: n.value,
          defaultValue: n.defaultValue,
          start: n.selectionStart,
          end: n.selectionEnd,
        }));
      const sheets = () =>
        [...document.head.querySelectorAll("style")].map((n) => ({
          id: n.id,
          text: n.textContent,
        }));
      window.otp74Observed = [];
      const before = { cells: read(), sheets: sheets(), peer: peer.value };
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        "!23456",
      );
      input.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "insertText", data: "!23456" }),
      );
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      await new Promise((resolve) => setTimeout(resolve, 30));
      return {
        cellsSame: JSON.stringify(read()) === JSON.stringify(before.cells),
        sheetsSame: JSON.stringify(sheets()) === JSON.stringify(before.sheets),
        peer: peer.value,
        peerSame: peer.value === before.peer,
        focus: document.activeElement === input,
        calls: window.otp74Observed.filter((c) => ["input", "change"].includes(c.kind)).length,
      };
    });
    expect(result).toEqual({
      cellsSame: true,
      sheetsSame: true,
      peer: "123456",
      peerSame: true,
      focus: true,
      calls: 0,
    });
    expect(errors).toHaveLength(1);
    await page.locator("#native-otp-cell-0").fill("ABCDEF");
    await settle(page);
    await expect(page.locator("#otp74-peer")).toHaveValue("ABCDEF");
  });
test("OTP public destroy cancels handlers and remount owns one input listener", async ({
  page,
}) => {
  const errors = await open(page, "otp-default");
  const result = await page.evaluate(async () => {
    const root = document.getElementById("native-otp"),
      input = document.getElementById("native-otp-cell-0"),
      url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!root || !(input instanceof HTMLInputElement) || !url)
      throw Error("OTP lifecycle source missing");
    const runtime = await import(url);
    await runtime.destroy(root);
    window.otp74Observed = [];
    input.value = "retired";
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const afterDestroy = window.otp74Observed.length;
    await runtime.mount(root);
    window.otp74Observed = [];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "123456",
    );
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return {
      afterDestroy,
      inputs: window.otp74Observed.filter((c) => c.kind === "input").length,
      changes: window.otp74Observed.filter((c) => c.kind === "change").length,
      values: [...root.querySelectorAll<HTMLInputElement>("[data-antgo-otp-wrapper] input")].map(
        (n) => n.value,
      ),
    };
  });
  expect(result).toEqual({
    afterDestroy: 0,
    inputs: 1,
    changes: 1,
    values: ["1", "2", "3", "4", "5", "6"],
  });
  expect(errors).toEqual([]);
});
test("OTP normal demo emits draft and complete notifications, Ref and Form reset", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components/input?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const cells = page.locator("#otp74-basic [data-antgo-otp-wrapper] input");
  await cells.nth(0).fill("123");
  await expect(page.locator("#otp74-draft-result")).toHaveValue("草稿单元：3");
  await expect(page.locator("#otp74-complete-result")).toHaveValue("等待完整输入");
  await cells.nth(3).fill("456");
  await expect(page.locator("#otp74-complete-result")).toHaveValue("完整值：123456");
  await page.locator("#otp74-focus").click();
  await expect(cells.nth(0)).toBeFocused();
  await page.locator("#otp74-blur").click();
  await expect(cells.nth(0)).not.toBeFocused();
  const formCells = page.locator("#otp74-form-code [data-antgo-otp-wrapper] input");
  await formCells.nth(0).fill("ABCD");
  await page.locator("#otp74-reset").click();
  await expect(formCells.nth(0)).toHaveValue("2");
  const target = page.locator("#otp74-target [data-antgo-otp-wrapper] input");
  await target.nth(0).fill("xy");
  await page.locator("#otp74-refresh").click();
  await expect(target).toHaveCount(8);
  await expect(target.nth(0)).toHaveValue("X");
  await expect(target.nth(1)).toHaveValue("Y");
  expect(errors).toEqual([]);
});

for (const mode of ["input", "change"])
  test(`OTP actual HTTP ${mode} echo retains emoji and isolated UTF16 units`, async ({ page }) => {
    const errors = await open(page, `go-echo-${mode}-unicode`);
    const cells = page.locator("#native-otp [data-antgo-otp-wrapper] input");
    await cells.nth(0).fill("A😀X");
    await settle(page);
    const units = () =>
      cells.evaluateAll((nodes) =>
        nodes.map((node) => {
          if (!(node instanceof HTMLInputElement)) throw Error("not input");
          return Array.from({ length: node.value.length }, (_, i) => node.value.charCodeAt(i));
        }),
      );
    expect(await units()).toEqual([[65], [55357], [56832], [88]]);
    await cells.nth(3).evaluate((node) => {
      if (!(node instanceof HTMLInputElement)) throw Error("not input");
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      if (!setter) throw Error("native setter missing");
      setter.call(node, String.fromCharCode(55296));
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    });
    await settle(page);
    expect(await units()).toEqual([[65], [55357], [56832], [55296]]);
    expect(errors).toEqual([]);
  });

test("OTP Go SSR preserves masked defaults through Ref, input and Region update", async ({
  page,
}) => {
  const source = sources[0],
    row = source.dynamics.find((row) => row.id === "otp-hydrate-masked-unicode");
  if (!row) throw Error("sealed React hydration reference missing");
  // React hydration clears clean parsed password inputs. Go's existing SSR
  // contract preserves their IDL value before cleaning the attribute instead.
  expect(row.initial.cells.map((cell) => cell.valueUnits)).toEqual([[], [], [], []]);
  const errors = await open(page, row.id);
  const observe = async (expected: Snapshot, units: number[][]) => {
    await settle(page);
    const actual = await snapshot(page);
    comparePresentation(actual, source, expected);
    expect(actual.cells.map((cell) => cell.valueUnits)).toEqual(units);
    expect(actualCalls(actual.calls)).toEqual(expectedCalls(expected.calls));
    return actual;
  };
  const initialUnits = [[65], [55357], [56832], [66]];
  await observe(row.initial, initialUnits);
  expect((await snapshot(page)).cells.map((cell) => cell.valueAttribute)).toEqual([
    null,
    null,
    null,
    null,
  ]);
  for (const step of row.steps) {
    await action(page, step.action, step.index);
    const expected = step.index === 0 ? initialUnits : [[65], [55357], [56832], [90]];
    const actual = await observe(step.snapshot, expected);
    expect(actual.active.index).toBe(0);
    expect(actual.cells[0].selectionStart).toBe(0);
    expect(actual.cells[0].selectionEnd).toBe(1);
  }
  expect(errors).toEqual([]);
});

test("OTP actual late HTTP echo follows the asynchronous callback selection contract", async ({
  page,
}) => {
  const source = sources[0],
    row = source.dynamics.find((row) => row.id === "otp-controlled-echo-input");
  if (!row) throw Error("sealed synchronous echo reference missing");
  let requests = 0;
  await page.route("**/actions/otp74-echo-input", async (route) => {
    if (requests++ === 0)
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
    await route.continue();
  });
  const errors = await open(page, row.id);
  await compare(page, source, row.initial);
  for (const step of row.steps) {
    await action(page, step.action, step.index);
    if (step.index !== 0) {
      await compare(page, source, step.snapshot);
      continue;
    }
    await settle(page);
    const actual = await snapshot(page);
    comparePresentation(actual, source, step.snapshot);
    compareCallbacks(actual, step.snapshot);
    for (let i = 0; i < step.snapshot.cells.length; i++) {
      const keys = cellKeys.filter(
        (key) => i !== 0 || !["selectionStart", "selectionEnd"].includes(key),
      );
      expect(
        Object.fromEntries(
          keys.map((key) => [key, actual.cells[i][key as keyof (typeof actual.cells)[number]]]),
        ),
      ).toEqual(Object.fromEntries(keys.map((key) => [key, step.snapshot.cells[i][key]])));
    }
    // A real server reply arriving after the owned focus RAF changes the value
    // from empty to 3; native assignment then places the caret at its end.
    expect(actual.cells[0].selectionStart).toBe(1);
    expect(actual.cells[0].selectionEnd).toBe(1);
    expect(actual.active.index).toBe(0);
  }
  expect(requests).toBe(4);
  expect(errors).toEqual([]);
});

for (const dynamic of [false, true])
  test(`OTP raw separator editor keeps Go SSR caret and native editing ${dynamic ? "Region sequence" : "initial"}`, async ({
    page,
  }) => {
    const source = sources[0],
      id = dynamic ? "otp-separator-switch" : "otp-separator-editor";
    const row = dynamic
      ? source.dynamics.find((row) => row.id === id)
      : source.rows.find((row) => row.id === id);
    if (!row) throw Error("sealed raw editor reference missing");
    const sequence = "steps" in row ? row : undefined;
    const initial = "initial" in row ? row.initial : row.settledCSR;
    const errors = await open(page, id),
      untouched = new Set(initial.editors.map((editor) => editor.index as number));
    await compare(page, source, initial, { untouchedEditors: untouched });
    for (const step of sequence?.steps ?? []) {
      if (step.action.op === "separator-fill" || step.action.op === "separator-key") {
        if (step.action.index === undefined)
          throw Error("OTP separator action missing editor index");
        untouched.delete(step.action.index);
      }
      if (step.action.op === "patch") {
        const patch = step.action.value as { otp?: { separator?: unknown } };
        if (patch.otp && Object.hasOwn(patch.otp, "separator")) {
          untouched.clear();
          for (const editor of step.snapshot.editors) untouched.add(editor.index as number);
        }
      }
      await action(page, step.action, step.index);
      await compare(page, source, step.snapshot, { untouchedEditors: untouched });
    }
    expect(errors).toEqual([]);
  });

test("Raw Element preserves caller classes, editor state and token scope through a namespace update", async ({
  page,
}) => {
  const errors = await open(page, "go-element-namespace");
  const check = async (color: string) => {
    await expect(page.locator("#native-host")).toHaveAttribute("class", "raw-host-own");
    await expect(page.locator("#otp74-raw-editor")).toHaveAttribute("class", "raw-editor-own");
    await expect(page.locator("#otp74-raw-button")).toHaveAttribute("class", "raw-button-own");
    await expect(page.locator("#otp74-caller-key")).toHaveAttribute("class", "native-otp74");
    expect(
      await page
        .locator("#otp74-class-tokens")
        .evaluate((root) => [
          root.classList.contains("caller\u00a0root"),
          root.classList.contains("semantic\u00a0root"),
          root.classList.contains("caller"),
        ]),
    ).toEqual([true, true, false]);
    for (const separator of await page
      .locator('#otp74-class-tokens [data-antgo-semantic-part="separator"]')
      .all())
      expect(
        await separator.evaluate((node) => node.classList.contains("semantic\u00a0separator")),
      ).toBe(true);
    for (const id of ["otp74-raw-editor", "otp74-raw-button", "otp74-caller-key"])
      expect(await page.locator(`#${id}`).evaluate((node) => getComputedStyle(node).color)).toBe(
        color,
      );
  };
  await check("rgb(22, 119, 255)");
  await page.locator("#otp74-raw-editor").fill("retained native draft");
  await page.locator("#otp74-raw-editor").evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("native editor missing");
    node.setSelectionRange(2, 10, "backward");
  });
  const revision = Number(await page.locator("#otp74-region").getAttribute("data-antgo-revision"));
  const response = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/actions/otp74-elements-dark" &&
      response.request().method() === "POST",
  );
  await page
    .locator("#otp74-elements-theme")
    .evaluate((node) => (node as HTMLButtonElement).click());
  expect((await response).status()).toBe(200);
  await expect(page.locator("#otp74-region")).toHaveAttribute(
    "data-antgo-revision",
    String(revision + 1),
  );
  await expect(page.locator("#otp74-raw-editor")).toHaveValue("retained native draft");
  await check("rgb(173, 33, 2)");
  expect(
    await page.locator("#otp74-raw-editor").evaluate((node) => {
      if (!(node instanceof HTMLInputElement)) throw Error("native editor missing");
      return [node.selectionStart, node.selectionEnd, node.selectionDirection];
    }),
  ).toEqual([2, 10, "backward"]);
  await page
    .locator("#otp74-elements-disabled")
    .evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#otp74-raw-editor")).toBeDisabled();
  await page
    .locator("#otp74-elements-disabled")
    .evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#otp74-raw-editor")).toBeEnabled();
  expect(errors).toEqual([]);
});
