import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type Action = {
  op: string;
  target?: string;
  key?: string;
  kind?: string;
  data?: string;
  method?: string;
  args?: unknown[];
  start?: number;
  end?: number;
  direction?: string;
  value?: unknown;
  keyCode?: number;
  code?: string;
  isComposing?: boolean;
  x?: number;
  y?: number;
};
type NativeEvent = {
  kind: string;
  type?: string;
  key?: unknown;
  code?: unknown;
  keyCode?: unknown;
  repeat?: unknown;
  isComposing?: unknown;
  ctrlKey?: unknown;
  shiftKey?: unknown;
  altKey?: unknown;
  metaKey?: unknown;
  data?: unknown;
  defaultPreventedAfter?: boolean;
  defaultPrevented?: boolean;
  liveValue?: string;
  target?: { value?: string };
  liveSelection?: unknown;
  activeElement?: string;
};
type State = {
  value: string;
  focused: boolean;
  selection: unknown;
  readOnly: boolean;
  disabled: boolean;
  sameInitialInput: boolean;
  nativeElement: { tag: string; sameAsInput: boolean };
  windowScroll: { x: number; y: number };
  inputRect: { x: number; y: number; width: number; height: number };
  events: NativeEvent[];
  parents: { kind: string; key: unknown; defaultPrevented: boolean }[];
  clear: {
    visibility: string;
    display: string;
    tabIndex: number;
    tabIndexAttribute: string | null;
  } | null;
};
type Profile = {
  id: string;
  input: { actions: Action[]; syntheticIME?: boolean; input: { type?: string } };
  expected: { initialCreateRootState: State; steps: { action: Action; settled: State }[] };
};
const oracle = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/input-events.json"), "utf8"),
) as { counts: { profiles: number; actionSteps: number }; profiles: Profile[] };
if (oracle.counts.profiles !== 35 || oracle.counts.actionSteps !== 183)
  throw Error("native Input events scope changed");
// Number belongs to the still-unimplemented native type surface. Email's native
// focus-then-throw is retained as reference; the Go command transaction is tested
// separately for error publication and complete rollback.
const references = new Set(["bare-ref-cursor-type-email", "bare-ref-cursor-type-number"]);
const scalar = (
  p: Record<string, { scalar?: unknown; number?: unknown }> | undefined,
  k: string,
): unknown => {
  const value = p?.[k];
  if (value?.number !== undefined) return Number(value.number);
  return value?.scalar ?? null;
};
const kinds: Record<string, string> = {
  focus: "focus",
  blur: "blur",
  keydown: "keyDown",
  keyup: "keyUp",
  input: "input",
  compositionstart: "compositionStart",
  compositionend: "compositionEnd",
};
function normalized(event: NativeEvent) {
  // onClear has no arguments; native liveValue is probe-only batched React state.
  if (event.kind === "clear") return { kind: "clear" };
  if (event.kind === "change") return { kind: "change", value: event.target?.value };
  const result: Record<string, unknown> = { kind: event.kind };
  // React's SyntheticEvent onInput omits data; the Go DOMEvent retains native
  // InputEvent.data. Composition callbacks expose data on both surfaces.
  for (const key of [
    "key",
    "code",
    "keyCode",
    "repeat",
    "isComposing",
    "ctrlKey",
    "shiftKey",
    "altKey",
    "metaKey",
    "data",
  ] as const) {
    if (key === "data" && event.kind === "input") continue;
    result[key] = event[key] ?? null;
  }
  result.defaultPrevented = event.defaultPreventedAfter ?? event.defaultPrevented;
  // React SyntheticEvent internals/identity and cloned onChange.target objects do
  // not cross the existing typed Go snapshot boundary. Native raw remains sealed.
  if (event.kind === "focus" || event.kind === "blur") {
    result.selection = event.liveSelection;
    result.focused = event.activeElement === "native-input";
  }
  return result;
}
async function install(page: Page) {
  await page.addInitScript(() => {
    const state = {
      events: new Map<number, { selection: unknown; focused: boolean }>(),
      first: null as HTMLInputElement | null,
    };
    (globalThis as unknown as { input67Native: typeof state }).input67Native = state;
    for (const name of [
      "focus",
      "blur",
      "keydown",
      "keyup",
      "input",
      "compositionstart",
      "compositionend",
    ])
      document.addEventListener(
        name,
        (event) => {
          const input = document.getElementById("native-input");
          if (input instanceof HTMLInputElement && event.target === input)
            state.events.set(event.timeStamp, {
              selection: {
                start: input.selectionStart,
                end: input.selectionEnd,
                direction: input.selectionDirection,
              },
              focused: document.activeElement === input,
            });
        },
        true,
      );
  });
}
async function state(page: Page) {
  return page.evaluate(() => {
    const input = document.getElementById("native-input");
    if (!(input instanceof HTMLInputElement)) throw Error("native input missing");
    const root = input.closest<HTMLElement>('[data-antgo-component="input"]');
    if (!root) throw Error("Input owner missing");
    const saved = (globalThis as unknown as { input67Native: { first: HTMLInputElement | null } })
      .input67Native;
    saved.first ??= input;
    const clear = root.querySelector<HTMLButtonElement>('[data-antgo-part="input-clear-icon"]');
    return {
      value: input.value,
      focused: document.activeElement === input,
      selection: {
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      },
      readOnly: input.readOnly,
      disabled: input.disabled,
      sameInitialInput: saved.first === input,
      nativeElement: { tag: root.tagName, sameAsInput: root === input },
      windowScroll: { x: scrollX, y: scrollY },
      inputRect: input.getBoundingClientRect().toJSON(),
      clear: clear
        ? {
            node: "native-clear",
            disabled: clear.disabled,
            visibility: getComputedStyle(clear).visibility,
            display: getComputedStyle(clear).display,
            tabIndex: clear.tabIndex,
            tabIndexAttribute: clear.getAttribute("tabindex"),
          }
        : null,
    };
  });
}
async function driver(page: Page, id: string) {
  await page.locator(`#${id}`).evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#input-audit-signal")).toHaveValue(id);
}
for (const profile of oracle.profiles.filter((p) => !references.has(p.id)))
  test(`Input native events ${profile.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await install(page);
    const errors: string[] = [],
      requests: { event: string; data: Record<string, unknown> }[] = [],
      pending = new Set<unknown>();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/actions/input-audit-")) {
        pending.add(r);
        requests.push(r.postDataJSON());
      }
    });
    page.on("requestfinished", (r) => pending.delete(r));
    page.on("requestfailed", (r) => pending.delete(r));
    const response = await page.goto(`/components/input?csp=strict&events-audit=${profile.id}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    // Compare the interactive methods with equal explicit preconditions. Production
    // SSR/hydration caret is separately pinned by phase66, not rewritten to imitate
    // createRoot by the product. This setup uses the same public Ref range command.
    await driver(page, "input-audit-init");
    await expect.poll(() => pending.size).toBe(0);
    await state(page);
    for (const [i, step] of profile.expected.steps.entries()) {
      requests.length = 0;
      const a = step.action;
      if (a.op === "ref" || a.op === "range" || a.op === "patch")
        await driver(page, `input-audit-step-${i}`);
      else if (a.op === "click")
        await page
          .locator(
            a.target === "input"
              ? "#native-input"
              : a.target === "clear"
                ? '[data-antgo-part="input-clear-icon"]'
                : `#native-${a.target}`,
          )
          .click();
      else if (a.op === "press") await page.keyboard.press(a.key ?? "");
      else if (a.op === "down") await page.keyboard.down(a.key ?? "");
      else if (a.op === "up") await page.keyboard.up(a.key ?? "");
      else if (a.op === "scroll")
        await page.evaluate((a) => window.scrollTo(a.x ?? 0, a.y ?? 0), a);
      else if (a.op === "keyboardEvent" || a.op === "composition")
        await page.locator("#native-input").evaluate((node, a) => {
          const event =
            a.op === "composition"
              ? new CompositionEvent(a.kind ?? "", { bubbles: true, data: a.data ?? "" })
              : new KeyboardEvent(a.kind ?? "", {
                  bubbles: true,
                  cancelable: true,
                  key: a.key,
                  code: a.code,
                  keyCode: a.keyCode,
                  which: a.keyCode,
                  isComposing: a.isComposing,
                });
          node.dispatchEvent(event);
        }, a);
      else throw Error(`unknown sealed action ${a.op}`);
      await expect.poll(() => pending.size).toBe(0);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const actual = await state(page),
        expected = step.settled;
      for (const key of [
        "value",
        "focused",
        "selection",
        "readOnly",
        "disabled",
        "sameInitialInput",
        "clear",
      ] as const)
        expect(actual[key], `${profile.id}:${i}:${key}`).toEqual(expected[key]);
      expect(actual.nativeElement).toEqual({
        tag: expected.nativeElement.tag,
        sameAsInput: expected.nativeElement.sameAsInput,
      });
      expect(actual.windowScroll).toEqual(expected.windowScroll);
      for (const key of ["x", "y", "width", "height"] as const)
        expect(
          Math.abs(actual.inputRect[key] - expected.inputRect[key]),
          `${profile.id}:${i}:rect.${key}`,
        ).toBeLessThanOrEqual(0.08);
      const observed: NativeEvent[] = [],
        parents: { kind: string; key: unknown; defaultPrevented: unknown }[] = [];
      for (const r of requests) {
        const d = r.data,
          properties = d.properties as
            | Record<string, { scalar?: unknown; number?: unknown }>
            | undefined;
        if (d.currentTargetID === "native-parent") {
          parents.push({
            kind: r.event.includes("keydown")
              ? "parentKeyDown"
              : r.event.includes("focusin")
                ? "parentFocus"
                : "parentBlur",
            key: scalar(properties, "key"),
            defaultPrevented: scalar(properties, "defaultPrevented"),
          });
          continue;
        }
        if (r.event === "input.change") {
          observed.push({ kind: "change", target: { value: d.value as string } });
          continue;
        }
        if (r.event === "input.clear") {
          observed.push({ kind: "clear", liveValue: actual.value });
          continue;
        }
        const kind =
          r.event === "input.press-enter" ? "pressEnter" : kinds[r.event.split(".")[1] ?? ""];
        if (!kind) throw Error(`unknown observed callback ${r.event}`);
        const out: NativeEvent = {
          kind,
          defaultPrevented: scalar(properties, "defaultPrevented") as boolean,
        };
        for (const key of [
          "key",
          "code",
          "keyCode",
          "repeat",
          "isComposing",
          "ctrlKey",
          "shiftKey",
          "altKey",
          "metaKey",
          "data",
        ] as const)
          out[key] = scalar(properties, key);
        if (kind === "focus" || kind === "blur") {
          const stamp = scalar(properties, "timeStamp") as number;
          const value = await page.evaluate(
            (stamp) =>
              (
                globalThis as unknown as {
                  input67Native: { events: Map<number, { selection: unknown; focused: boolean }> };
                }
              ).input67Native.events.get(stamp),
            stamp,
          );
          expect(value, "native callback observation exists").toBeDefined();
          out.liveSelection = value?.selection;
          out.activeElement = value?.focused ? "native-input" : "body";
        }
        observed.push(out);
      }
      if (
        a.op === "press" &&
        a.key === "x" &&
        expected.events.some((event) => event.kind === "input")
      )
        expect(observed.find((e) => e.kind === "input")?.data).toBe("x");
      expect(observed.map(normalized), `${profile.id}:${i}:callbacks`).toEqual(
        expected.events.map(normalized),
      );
      expect(parents, `${profile.id}:${i}:parent callbacks`).toEqual(
        expected.parents.map((e) => ({
          kind: e.kind,
          key: e.key ?? null,
          defaultPrevented: e.defaultPrevented,
        })),
      );
    }
    expect(errors).toEqual([]);
  });
