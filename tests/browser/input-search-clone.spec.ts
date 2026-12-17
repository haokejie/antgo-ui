import fs from "node:fs";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Values = Record<string, string>;
type Part = {
  target: string;
  attributes: Values;
  rect: { width: number; height: number };
  computed: Values;
  text: string;
};
type Call = {
  kind: string;
  value?: string;
  source?: string;
  type?: string;
  values?: { query: string };
  defaultPrevented?: boolean;
  afterDefaultPrevented?: boolean;
};
type Snapshot = {
  input: {
    value: string;
    focused?: boolean;
    disabled?: boolean;
    selectionStart?: number;
    selectionEnd?: number;
    selectionDirection?: string;
  };
  button?: { tag: string; disabled?: boolean | null; focused?: boolean };
  parts: Part[];
  calls?: Call[];
};
type Action = {
  op: string;
  value?: unknown;
  key?: string;
  ms?: number;
  method?: string;
  args?: unknown[];
};
type Row = {
  id: string;
  input: { customButton?: unknown };
  referenceOnly?: string | null;
  settledCSR?: Snapshot;
  settled?: Snapshot;
};
type Sequence = {
  id: string;
  input: { initial: { customButton?: unknown }; actions: Action[] };
  initial?: Snapshot;
  steps?: { index: number; snapshot: Snapshot }[];
  states?: { action: Action; snapshot: Snapshot }[];
};
type Oracle = { cssObjects?: Record<string, Values>; rows: Row[]; dynamics: Sequence[] };
type Source = { name: string; oracle: Oracle };
const load = (name: string): Source => ({
  name,
  oracle: JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../conformance", name), "utf8"),
  ) as Oracle,
});
const sources = [
  load("input-search-config-clone.json"),
  load("input-search-clone-additional.json"),
  load("input-search-clone-ancestor.json"),
  load("input-search-clone-own-class.json"),
];
const legacy = load("input-search.json");
const staticRows = sources.flatMap((source) =>
  source.oracle.rows
    .filter((row) => row.input.customButton && !row.referenceOnly)
    .map((row) => ({ source, row, id: row.id })),
);
for (const row of legacy.oracle.rows)
  if (["custom-antd", "custom-native", "custom-native-loading", "provider-search"].includes(row.id))
    staticRows.push({ source: legacy, row, id: `legacy-${row.id}` });
const dynamics = sources.flatMap((source) =>
  source.oracle.dynamics
    .filter((row) => row.input.initial.customButton)
    .map((row) => ({ source, sequence: row, id: row.id })),
);
for (const sequence of legacy.oracle.dynamics)
  if (sequence.id === "custom-events")
    dynamics.push({ source: legacy, sequence, id: `legacy-${sequence.id}` });
if (staticRows.length !== 24 || dynamics.length !== 28)
  throw Error("independent Search clone scope changed");

type Observation = { kind: string; data?: Record<string, unknown>; prevented?: boolean };
type ObserverWindow = Window & { search71Observed: Observation[]; search71Initial: Element | null };
const endpointKinds: Record<string, string> = {
  "own-click": "customClick",
  "own-mousedown": "customMouseDown",
  search: "search",
  "press-enter": "pressEnter",
  change: "change",
  clear: "clear",
  finish: "formFinish",
};
async function open(page: Page, id: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.addInitScript(() => {
    const target = window as unknown as ObserverWindow;
    target.search71Observed = [];
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
        location.href,
      );
      if (url.pathname.startsWith("/actions/search71-") && typeof init?.body === "string") {
        const data = JSON.parse(init.body).data as Record<string, unknown>;
        const suffix = url.pathname.slice("/actions/search71-".length);
        const kinds: Record<string, string> = {
          "own-click": "customClick",
          "own-mousedown": "customMouseDown",
          search: "search",
          "press-enter": "pressEnter",
          change: "change",
          clear: "clear",
          finish: "formFinish",
        };
        if (kinds[suffix]) target.search71Observed.push({ kind: kinds[suffix], data });
      }
      return fetch(input, init);
    };
  });
  const response = await page.goto(`/components/input?csp=strict&search-clone-audit=${id}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.evaluate(() => {
    const target = window as unknown as ObserverWindow;
    target.search71Initial = document.getElementById("native-input");
    const ancestor = document.getElementById("native-ancestor");
    ancestor?.addEventListener(
      "click",
      (event) =>
        target.search71Observed.push({
          kind: "ancestorCapture",
          prevented: event.defaultPrevented,
        }),
      true,
    );
    ancestor?.addEventListener("click", (event) =>
      target.search71Observed.push({ kind: "ancestorBubble", prevented: event.defaultPrevented }),
    );
    // The sealed native observer records submit at document capture, before
    // either framework's form handler starts its completion notification.
    document.addEventListener(
      "submit",
      (event) => {
        if ((event.target as Element | null)?.id === "native-form")
          target.search71Observed.push({ kind: "nativeSubmit", prevented: event.defaultPrevented });
      },
      true,
    );
  });
  return errors;
}

const properties = [
  "display",
  "position",
  "box-sizing",
  "pointer-events",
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
  "list-style-type",
];
const caller =
  /^(own-|ctx-|local-|fn-|button-context|custom-button|custom-native|rtl-own|native-own|search-ignore|search-content-ignore)/;
function cssFor(source: Source, part: Part): Values {
  const key = part.computed.cssObject;
  if (!key) return part.computed;
  const css = source.oracle.cssObjects?.[key];
  if (!css) throw Error(`missing sealed CSS ${source.name}:${key}`);
  return css;
}
async function mismatches(
  page: Page,
  source: Source,
  expected: Snapshot,
  styles = true,
  range = false,
) {
  const actual = await page.evaluate(
    ({ targets, properties }) => {
      const input = document.getElementById("native-input");
      const button =
        document.getElementById("native-button") ??
        document.getElementById("native-input-search-button");
      const root = document.getElementById("native-input-search");
      if (!(input instanceof HTMLInputElement) || !button || !root)
        throw Error("Search clone identity missing");
      const find = (part: string): Element | null => {
        if (part === "root") return root;
        if (part === "input") return input;
        if (part === "input-root") return input.closest('[data-antgo-component="input"]');
        if (part === "button") return button;
        if (part === "button-icon")
          return button.querySelector(
            button.getAttribute("data-antgo-btn-loading-visible") === "true"
              ? '[data-antgo-part~="button-loading-icon"]'
              : '[data-antgo-part="button-icon"]:not([hidden])',
          );
        if (part === "button-content")
          return button.querySelector('[data-antgo-part="button-content"]');
        const names: Record<string, string> = {
          prefix: "input-prefix",
          suffix: "input-suffix",
          clear: "input-clear-icon",
          count: "input-count",
        };
        if (!names[part]) throw Error(`unknown native part ${part}`);
        return root.querySelector(`[data-antgo-part="${names[part]}"]`);
      };
      return {
        input: {
          value: input.value,
          focused: document.activeElement === input,
          disabled: input.disabled,
          selectionStart: input.selectionStart,
          selectionEnd: input.selectionEnd,
          selectionDirection: input.selectionDirection,
        },
        button: {
          tag: button.tagName,
          disabled: button instanceof HTMLButtonElement ? button.disabled : null,
          focused: document.activeElement === button,
        },
        parts: targets.map((part) => {
          const node = find(part);
          if (!node) return { target: part, missing: true };
          const css = getComputedStyle(node),
            box = node.getBoundingClientRect();
          return {
            target: part,
            width: box.width,
            height: box.height,
            css: Object.fromEntries(properties.map((name) => [name, css.getPropertyValue(name)])),
            classes: [...node.classList],
            attributes: Object.fromEntries(
              [...node.attributes].map((attr) => [attr.name, attr.value]),
            ),
            text: node.textContent?.trim(),
          };
        }),
      };
    },
    { targets: expected.parts.map((part) => part.target), properties },
  );
  const errors: string[] = [];
  for (const [key, value] of Object.entries(expected.input)) {
    if (key === "sameInitialInput" || key === "type" || key === "readOnly") continue;
    // The oracle starts with React CSR caret placement; an untouched SSR input starts at 0.
    // After editing or an explicit selection operation both paths use native DOM selection.
    if (!range && key.startsWith("selection")) continue;
    if (key in actual.input && actual.input[key as keyof typeof actual.input] !== value)
      errors.push(`input.${key}: ${actual.input[key as keyof typeof actual.input]} != ${value}`);
  }
  if (expected.button)
    for (const [key, value] of Object.entries(expected.button))
      if (actual.button[key as keyof typeof actual.button] !== value) errors.push(`button.${key}`);
  for (const part of expected.parts) {
    const current = actual.parts.find((node) => node.target === part.target);
    if (!current || "missing" in current) {
      errors.push(`${part.target}: missing`);
      continue;
    }
    if (part.target === "button")
      for (const name of [
        "id",
        "type",
        "name",
        "value",
        "title",
        "aria-label",
        "data-probe",
        "href",
        "tabindex",
        "aria-disabled",
      ])
        if (
          (name !== "id" || part.attributes.id !== undefined) &&
          current.attributes[name] !== part.attributes[name]
        )
          errors.push(
            `button attribute ${name}: ${current.attributes[name]} != ${part.attributes[name]}`,
          );
    const css = cssFor(source, part);
    for (const property of styles ? properties : [])
      if (css[property] !== undefined && current.css[property] !== css[property])
        errors.push(`${part.target}.${property}: ${current.css[property]} != ${css[property]}`);
    if (styles && Math.abs(current.width - part.rect.width) > 0.06)
      errors.push(`${part.target}.width: ${current.width} != ${part.rect.width}`);
    if (styles && Math.abs(current.height - part.rect.height) > 0.06)
      errors.push(`${part.target}.height: ${current.height} != ${part.rect.height}`);
    const expectedClasses = (part.attributes.class ?? "")
      .split(/\s+/)
      .filter((name) => caller.test(name))
      .sort();
    const actualClasses = current.classes.filter((name) => caller.test(name)).sort();
    if (JSON.stringify(expectedClasses) !== JSON.stringify(actualClasses))
      errors.push(`${part.target}.caller classes: ${actualClasses} != ${expectedClasses}`);
    if (
      ["button-content", "button-icon"].includes(part.target) &&
      current.text !== part.text.trim()
    )
      errors.push(`${part.target}.text`);
  }
  return errors;
}
async function compare(
  page: Page,
  source: Source,
  snapshot: Snapshot,
  styles = true,
  range = false,
) {
  await expect.poll(() => mismatches(page, source, snapshot, styles, range)).toEqual([]);
}

function nativeProjection(calls: Call[]) {
  return calls
    .filter(
      (call) =>
        Object.values(endpointKinds).includes(call.kind) ||
        ["ancestorCapture", "ancestorBubble", "nativeSubmit"].includes(call.kind),
    )
    .map((call) => {
      if (call.kind === "search")
        return {
          kind: call.kind,
          value: call.value,
          source: call.source,
          type: call.type,
          prevented: call.defaultPrevented,
        };
      if (call.kind === "formFinish") return { kind: call.kind, values: call.values };
      if (["ancestorCapture", "ancestorBubble"].includes(call.kind))
        return { kind: call.kind, prevented: call.defaultPrevented };
      if (call.kind === "nativeSubmit") return { kind: call.kind };
      if (["customClick", "customMouseDown"].includes(call.kind))
        return {
          kind: call.kind,
          type: call.type,
          prevented: call.afterDefaultPrevented ?? call.defaultPrevented,
        };
      return { kind: call.kind };
    });
}
async function actualProjection(page: Page) {
  const rows = await page.evaluate(() => (window as unknown as ObserverWindow).search71Observed);
  return rows.map((row) => {
    const event = (row.data?.event ?? row.data) as
      | { type?: string; properties?: { defaultPrevented?: { scalar?: boolean } } }
      | undefined;
    if (row.kind === "search")
      return {
        kind: row.kind,
        value: row.data?.value,
        source: row.data?.source,
        type: event?.type,
        prevented: event?.properties?.defaultPrevented?.scalar,
      };
    if (row.kind === "formFinish") return { kind: row.kind, values: row.data?.values };
    if (["ancestorCapture", "ancestorBubble"].includes(row.kind))
      return { kind: row.kind, prevented: row.prevented };
    if (row.kind === "nativeSubmit") return { kind: row.kind };
    if (["customClick", "customMouseDown"].includes(row.kind))
      return {
        kind: row.kind,
        type: event?.type,
        prevented: event?.properties?.defaultPrevented?.scalar,
      };
    return { kind: row.kind };
  });
}

for (const { source, row, id } of staticRows)
  test(`Search preserves cloned button declarations: ${id}`, { tag: "@chromium-fixture" }, async ({
    page,
  }) => {
    const errors = await open(page, id);
    const snapshot = row.settledCSR ?? row.settled;
    if (!snapshot) throw Error("sealed static snapshot missing");
    await compare(page, source, snapshot);
    expect(errors).toEqual([]);
  });

for (const { source, sequence, id } of dynamics)
  test(`Search cloned button state and event composition: ${id}`, {
    tag: "@chromium-fixture",
  }, async ({ page }) => {
    const errors = await open(page, id);
    const steps = sequence.steps ?? sequence.states?.map((state, index) => ({ ...state, index }));
    if (!steps) throw Error("sealed action sequence missing");
    let range = false;
    for (const step of steps) {
      const action = sequence.input.actions[step.index];
      if (!action) throw Error("sealed action missing");
      const button = page.locator("#native-button");
      if (action.op === "focus") await page.locator("#native-input").focus();
      else if (action.op === "fill") await page.locator("#native-input").fill(String(action.value));
      else if (action.op === "patch" || action.op === "ref")
        await page
          .locator(`#search71-action-${step.index}`)
          .evaluate((node) => (node as HTMLElement).click());
      else if (action.op === "focus-button") await button.focus();
      else if (action.op === "button-key")
        await button.press(action.key === "Space" ? "Space" : "Enter");
      else if (action.op === "enter") await page.locator("#native-input").press("Enter");
      else if (action.op === "clear")
        await page.locator('[data-antgo-part="input-clear-icon"]').click();
      else if (action.op === "wait")
        await expect(button).toHaveAttribute("data-antgo-btn-loading-visible", "true");
      else if (action.op === "mousedown" || action.op === "click-button") {
        const disabled = await button.evaluate(
          (node) => node instanceof HTMLButtonElement && node.disabled,
        );
        if (action.op === "mousedown")
          await button.dispatchEvent("mousedown", { bubbles: true, cancelable: true });
        else if (disabled) await button.evaluate((node) => (node as HTMLButtonElement).click());
        else await button.click();
      } else if (action.op === "dispatch-click" || action.op === "dispatch-click-button")
        await button.dispatchEvent("click", { bubbles: true, cancelable: true });
      else if (action.op === "click-at-button") {
        const box = await button.boundingBox();
        if (!box) throw Error("missing native button bounds");
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      } else throw Error(`unmapped native action ${action.op}`);
      if (
        action.op === "fill" ||
        action.op === "clear" ||
        (action.op === "ref" && (action.method === "select" || action.args?.length))
      )
        range = true;
      const delay = id.includes("delay") && action.op !== "wait" && step.index < 2;
      await compare(page, source, step.snapshot, !delay, range);
      await expect
        .poll(() => actualProjection(page))
        .toEqual(nativeProjection(step.snapshot.calls ?? []));
      if (id === "clone-antd-global-variant-stable-scope")
        expect(
          await page
            .locator("#native-input")
            .evaluate((node) => node === (window as unknown as ObserverWindow).search71Initial),
        ).toBe(true);
    }
    expect(errors).toEqual([]);
  });

test("Search normal clone demo uses original local action before reading value", async ({
  page,
}) => {
  await page.goto("/components/input?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#search71-native").fill("before original");
  await page.locator("#search71-native-search-button").click();
  await expect(page.locator("#search71-result")).toHaveValue("input: 原按钮先改值");
  await page.locator("#search71-disabled").check();
  await expect(page.locator("#search71-antd-search-button")).toBeDisabled();
  await page.locator("#search71-disabled").uncheck();
  await page.locator("#search71-filled").click();
  await page.locator("#search71-underlined").click();
  await expect(page.locator("#search71-antd-search-button")).not.toHaveClass(
    /ant-input-search-btn-filled/,
  );
  await expect(page.locator("#search71-antd-search-button")).toHaveAttribute(
    "data-antgo-btn-variant",
    "outlined",
  );
});

test("Cloned link rejects an unsafe restored href before public remount", async ({ page }) => {
  const errors = await open(page, "clone-antd-link");
  const result = await page.evaluate(async () => {
    const button = document.getElementById("native-button");
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!button || !entry) throw Error("missing clone link");
    const runtime = await import(entry);
    await runtime.destroy(button);
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    props.href = "javascript:alert(1)";
    button.dataset.antgoProps = JSON.stringify(props);
    try {
      await runtime.mount(button);
      return "accepted";
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(result).toContain("unsafe link target");
  expect(errors).toEqual([]);
});

for (const kind of ["native", "antd"])
  test(`An accepted ${kind} composite continues after its local handler disables the input`, async ({
    page,
  }) => {
    const errors = await open(page, `local-disable-${kind}`);
    await page.locator("#native-button").click();
    await expect(page.locator("#native-input")).toBeDisabled();
    await expect(page.locator("#native-button")).toBeDisabled();
    await expect(page.locator("#search71-report")).toHaveValue("input: accepted before disabled");
    expect((await actualProjection(page)).map((row) => row.kind)).toEqual([
      "customClick",
      "search",
    ]);
    expect(errors).toEqual([]);
  });

for (const id of ["clone-native-basic", "clone-antd-size-overrides-own"])
  test(`Public destroy/remount composes one original/Search callback: ${id}`, async ({ page }) => {
    const errors = await open(page, id);
    await page.evaluate(async () => {
      const root = document.getElementById("native-input-search");
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!root || !entry) throw Error("missing Search root");
      const runtime = await import(entry);
      for (let i = 0; i < 2; i++) {
        await runtime.destroy(root);
        await runtime.mount(root);
      }
    });
    await page.locator("#native-button").click();
    await expect
      .poll(async () => (await actualProjection(page)).map((row) => row.kind))
      .toEqual(["customMouseDown", "customClick", "search"]);
    expect(errors).toEqual([]);
  });

for (const kind of ["native", "antd"])
  test(`Reusing one native event rechecks current ${kind} activation`, async ({ page }) => {
    const errors = await open(page, `local-disable-${kind}`);
    const dispatch = () =>
      page.locator("#native-button").evaluate((node) => {
        const target = window as unknown as { search71ReusedEvent?: MouseEvent };
        target.search71ReusedEvent ??= new MouseEvent("click", { bubbles: true, cancelable: true });
        node.dispatchEvent(target.search71ReusedEvent);
      });
    await dispatch();
    await expect
      .poll(
        async () => (await actualProjection(page)).filter((row) => row.kind === "search").length,
      )
      .toBe(1);
    await dispatch();
    expect((await actualProjection(page)).filter((row) => row.kind === "search")).toHaveLength(1);
    await page.locator("#search71-enable").evaluate((node) => (node as HTMLElement).click());
    await expect(page.locator("#native-button")).toBeEnabled();
    await dispatch();
    await expect
      .poll(
        async () => (await actualProjection(page)).filter((row) => row.kind === "search").length,
      )
      .toBe(2);
    expect(errors).toEqual([]);
  });
