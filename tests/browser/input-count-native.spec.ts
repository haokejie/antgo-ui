import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";
import { type AffixCase, affixHTML, affixPresentation, changedAffix } from "./fixtures/input-affix";

type Values = Record<string, string>;
type Part = {
  target: string;
  index: number;
  tag: string;
  attributes: Values;
  text: string;
  computed: Values;
  before: Values;
  after: Values;
  rect: Record<string, number>;
};
type Call = {
  seq: number;
  stage: string;
  kind: string;
  targetValue?: unknown;
  nativeData?: unknown;
  type?: string;
};
type Snapshot = {
  rootIsInput: boolean;
  rootHTML: string;
  parts: Part[];
  input: {
    value: string;
    UTF16CodeUnits: number[];
    maxLength: number;
    selectionStart: number | null;
    selectionEnd: number | null;
    selectionDirection: string | null;
    focused: boolean;
    sameInitialInput?: boolean;
  };
  observations: { calls: Call[] };
  svg: { tag: string; attributes: Values }[];
  host: { rect: Record<string, number> };
};
type Action = {
  op: string;
  target?: string;
  key?: string;
  text?: string;
  value?: unknown;
  kind?: string;
  data?: string;
  isComposing?: boolean;
};
type Static = {
  id: string;
  input: AffixCase;
  expected: {
    productionSSR: { html: string | null; error: unknown };
    settledCSR: Snapshot;
  };
};
type Dynamic = {
  id: string;
  input: { initial: { control?: string }; actions: Action[] };
  initial: Snapshot;
  states: { index: number; action: Action; snapshot: Snapshot }[];
};
const oracle = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/input-count.json"), "utf8"),
) as {
  counts: {
    staticProfiles: number;
    staticParts: number;
    dynamicSequences: number;
    dynamicActionStates: number;
  };
  cssObjects: Record<string, Values>;
  staticProfiles: Static[];
  dynamicProfiles: Dynamic[];
};
if (
  oracle.counts.staticProfiles !== 59 ||
  oracle.counts.staticParts !== 230 ||
  oracle.counts.dynamicSequences !== 19 ||
  oracle.counts.dynamicActionStates !== 59
)
  throw Error("sealed native Count scope changed");
// Explicit domains, never filter the author's preliminary referenceOnlyJS flag.
// Literal Max is finite by the closed JSON transport contract. Strategy
// NaN/Infinity, max:null and count:null remain mapped native profiles here.
const staticReferences = new Map([
  [
    "raw-show-object-error",
    "React invalid object child; Go renderer rejection has a separate error contract",
  ],
  ["raw-strategy-throws", "Arbitrary JS throw closure, not a declarative Count evaluator"],
  ["raw-strategy-string", "Non-number strategy violates CountConfig's numeric contract"],
  [
    "raw-max-nan",
    "Closed Go/JSON literal Max transport rejects nonfinite numbers; native reference retained",
  ],
  [
    "raw-max-infinity",
    "Closed Go/JSON literal Max transport rejects nonfinite numbers; native reference retained",
  ],
]);
const dynamicReferences = new Map([
  [
    "exceed-selection-type-email",
    "Native effect error/fallback retained; Go reports the post-commit selection error separately; Ref actions have their own atomic rollback contract",
  ],
  ["exceed-selection-type-number", "Existing number type gap and native effect error retained"],
  [
    "exceed-callback-throws",
    "Arbitrary JS throwing callback; Go evaluator error rollback tested separately",
  ],
  ["controlled-release-count", "Existing Input controlled release lifecycle boundary"],
  [
    "exceed-utf16-splits-surrogate",
    "Native isolated UTF16 surrogate retained; Go UTF8/JSON domain mapping explicitly pending",
  ],
]);
const mapped = oracle.staticProfiles.filter((c) => !staticReferences.has(c.id));
const dynamic = oracle.dynamicProfiles.filter((c) => !dynamicReferences.has(c.id));
function attrs(source: Values, target: string) {
  return Object.fromEntries(
    Object.entries(source)
      .filter(
        ([name, v]) =>
          !name.startsWith("data-antgo-") &&
          name !== "style" &&
          !(target === "clear" && name === "aria-label") &&
          !(
            name === "id" &&
            ((target === "root" && v !== "native-input") || v === "native-count-marker")
          ),
      )
      .map(([name, v]) => [
        name,
        name === "class"
          ? [
              ...new Set(
                v
                  .split(/\s+/)
                  .filter(
                    (x) =>
                      x &&
                      x !== "native-input-count" &&
                      !x.startsWith("css-var-") &&
                      !x.endsWith("-css-var"),
                  ),
              ),
            ]
              .sort()
              .join(" ")
          : v,
      ])
      .filter(([name, v]) => name !== "class" || v !== "")
      .sort(([a], [b]) => (a ?? "").localeCompare(b ?? "")),
  );
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    let last = "",
      stable = 0;
    for (let i = 0; i < 160; i++) {
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      );
      await new Promise(requestAnimationFrame);
      const now = JSON.stringify(
        [
          ...document.querySelectorAll(
            "#native-host input,#native-host [data-antgo-component=input],#native-host [data-antgo-semantic-part=count]",
          ),
        ].map((n) => {
          const r = n.getBoundingClientRect(),
            s = getComputedStyle(n);
          return [
            r.x,
            r.y,
            r.width,
            r.height,
            s.color,
            s.backgroundColor,
            s.borderColor,
            n.textContent,
          ];
        }),
      );
      stable = now === last ? stable + 1 : 0;
      last = now;
      if (
        stable >= 3 &&
        !document
          .getAnimations()
          .some(
            (a) =>
              a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity,
          )
      )
        return;
    }
    throw Error("Count did not settle");
  });
}
async function capture(page: Page, expected: Snapshot): Promise<Snapshot> {
  return page.evaluate((expected) => {
    const input = document.getElementById("native-input"),
      host = document.getElementById("native-host");
    if (!(input instanceof HTMLInputElement) || !host)
      throw Error("Count audit input/host missing");
    const root = input.closest<HTMLElement>('[data-antgo-component="input"]');
    if (!root) throw Error("Count Input root missing");
    const owned = (part: string) =>
      [...root.querySelectorAll<HTMLElement>(`[data-antgo-semantic-part="${part}"]`)].filter(
        (n) => n.dataset.antgoSemanticPartOwner === root.id,
      );
    const read = (n: Element, p: string | null) => {
      const s = getComputedStyle(n, p);
      return Object.fromEntries(
        [...s].concat(["overflow", "border-radius"]).map((k) => [k, s.getPropertyValue(k)]),
      );
    };
    const parts = expected.parts.map((p) => {
      let node: HTMLElement | undefined;
      if (p.target === "root") node = root;
      else if (p.target === "input") node = input;
      else if (p.target === "formatter-node")
        node = owned("count")[0]?.querySelectorAll<HTMLElement>(p.tag.toLowerCase())[p.index];
      else node = owned(p.target)[p.index];
      if (!(node instanceof HTMLElement)) throw Error(`missing Count part ${p.target}[${p.index}]`);
      return {
        target: p.target,
        index: p.index,
        tag: node.tagName,
        attributes: Object.fromEntries([...node.attributes].map((a) => [a.name, a.value])),
        text: node.textContent ?? "",
        computed: read(node, null),
        before: read(node, "::before"),
        after: read(node, "::after"),
        rect: node.getBoundingClientRect().toJSON(),
      };
    });
    return {
      rootIsInput: root === input,
      rootHTML: root.outerHTML,
      parts,
      input: {
        value: input.value,
        UTF16CodeUnits: Array.from({ length: input.value.length }, (_, i) =>
          input.value.charCodeAt(i),
        ),
        maxLength: input.maxLength,
        selectionStart: input.selectionStart,
        selectionEnd: input.selectionEnd,
        selectionDirection: input.selectionDirection,
        focused: document.activeElement === input,
      },
      svg: [...root.querySelectorAll("svg,svg *")].map((n) => ({
        tag: n.tagName,
        attributes: Object.fromEntries(
          [...n.attributes]
            .filter((a) => !a.name.startsWith("data-antgo-"))
            .map((a) => [a.name, a.value]),
        ),
      })),
      host: { rect: host.getBoundingClientRect().toJSON() },
      observations: { calls: [] },
    };
  }, expected);
}
function compare(actual: Snapshot, wanted: Snapshot) {
  expect(actual.rootIsInput).toBe(wanted.rootIsInput);
  expect(actual.parts).toHaveLength(wanted.parts.length);
  const diffs: string[] = [];
  const px = /^-?(?:\d+(?:\.\d*)?|\.\d+)px$/;
  for (const [i, w] of wanted.parts.entries()) {
    const a = actual.parts[i];
    if (!a) throw Error("Count part missing");
    const label = `${w.target}[${w.index}]`;
    expect(a.tag, label).toBe(w.tag);
    expect(a.text, label).toBe(w.text);
    expect(attrs(a.attributes, w.target), label).toEqual(attrs(w.attributes, w.target));
    for (const field of ["computed", "before", "after"] as const) {
      const values = w[field].cssObject ? oracle.cssObjects[w[field].cssObject] : w[field];
      if (!values) throw Error("sealed CSS pool object missing");
      for (const [name, v] of Object.entries(values)) {
        const got = a[field][name] ?? "";
        if (got === v) continue;
        const x = got.split(/\s+/),
          y = v.split(/\s+/);
        if (
          x.length === y.length &&
          x.every(
            (p, j) =>
              p === y[j] ||
              (px.test(p) &&
                px.test(y[j] ?? "") &&
                Math.abs(Number.parseFloat(p) - Number.parseFloat(y[j] ?? "")) < 0.07),
          )
        )
          continue;
        diffs.push(`${label}.${field}.${name}: ${got} != ${v}`);
      }
    }
    for (const [k, v] of Object.entries(w.rect))
      if (Math.abs(Number(a.rect[k]) - v) >= 0.08)
        diffs.push(`${label}.rect.${k}: ${a.rect[k]} != ${v}`);
  }
  for (const [k, v] of Object.entries(wanted.host.rect))
    if (Math.abs(Number(actual.host.rect[k]) - v) >= 0.08) diffs.push(`host.rect.${k}`);
  expect(diffs).toEqual([]);
  expect(actual.input.value).toBe(wanted.input.value);
  expect(actual.input.UTF16CodeUnits).toEqual(wanted.input.UTF16CodeUnits);
  expect(actual.input.maxLength).toBe(wanted.input.maxLength);
  expect(actual.svg).toEqual(wanted.svg);
}
async function open(page: Page, id: string) {
  const r = await page.goto(`/components/input?csp=strict&count-audit=${encodeURIComponent(id)}`);
  expect(r?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
}
for (const c of mapped)
  test(`Count independent native computed ${c.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await open(page, `static:${c.id}`);
    const reference = changedAffix(c.input)
      ? await affixPresentation(page, c.input, "count")
      : c.expected;
    const w = reference.settledCSR,
      a = await capture(page, w);
    compare(a, w);
    // Same parsed SSR lifecycle as Go, while retaining createRoot end-range raw.
    const parsed = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(
          html.replace(/\sstyle=(?:"[^"]*"|'[^']*')/gi, ""),
          "text/html",
        ),
        n = doc.getElementById("native-input");
      if (!(n instanceof HTMLInputElement)) throw Error("native SSR missing");
      return {
        value: n.value,
        start: n.selectionStart,
        end: n.selectionEnd,
        direction: n.selectionDirection,
      };
    }, reference.productionSSR.html ?? "");
    expect(w.input.value).toBe(parsed.value);
    expect(w.input.selectionStart).toBe(w.input.value.length);
    expect(w.input.selectionEnd).toBe(w.input.value.length);
    expect([a.input.selectionStart, a.input.selectionEnd, a.input.selectionDirection]).toEqual([
      parsed.start,
      parsed.end,
      parsed.direction,
    ]);
    expect(a.input.focused).toBe(false);
    await expect(page.locator("[style]")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
test.describe("Count independent native SSR", () => {
  test.use({ javaScriptEnabled: false });
  for (let partition = 0; partition < 2; partition++)
    test(`Count SSR partition ${partition + 1}`, async ({ page }) => {
      for (const c of mapped.filter((_, i) => i % 2 === partition)) {
        const r = await page.goto(
          `/components/input?csp=strict&count-audit=${encodeURIComponent(`static:${c.id}`)}`,
        );
        expect(r?.status()).toBe(200);
        const trees = await page.evaluate(
          (html) => {
            const native = new DOMParser()
                .parseFromString(html.replace(/\sstyle=(?:"[^"]*"|'[^']*')/gi, ""), "text/html")
                .getElementById("native-input"),
              input = document.getElementById("native-input");
            if (!native || !input) throw Error("SSR Count roots missing");
            const actual = input.closest('[data-antgo-component="input"]'),
              expected = native.parentElement?.className.includes("-affix-wrapper")
                ? native.parentElement
                : native;
            const attrs = (n: Element) =>
              Object.fromEntries(
                [...n.attributes]
                  .filter(
                    (a) =>
                      !a.name.startsWith("data-antgo-") &&
                      a.name !== "style" &&
                      !(n.tagName === "BUTTON" && a.name === "aria-label") &&
                      !(a.name === "id" && a.value !== "native-input"),
                  )
                  .map((a) => [
                    a.name,
                    a.name === "class"
                      ? [
                          ...new Set(
                            a.value
                              .split(/\s+/)
                              .filter(
                                (x) =>
                                  x &&
                                  x !== "native-input-count" &&
                                  !x.startsWith("css-var-") &&
                                  !x.endsWith("-css-var"),
                              ),
                          ),
                        ]
                          .sort()
                          .join(" ")
                      : a.value,
                  ])
                  .filter(([k, v]) => k !== "class" || v !== "")
                  .sort(([a], [b]) => (a ?? "").localeCompare(b ?? "")),
              );
            type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
            const children = (n: Node): Tree[] => {
              const out: Tree[] = [];
              for (const c of n.childNodes) {
                if (c.nodeType === Node.COMMENT_NODE) continue;
                if (c.nodeType === Node.TEXT_NODE) {
                  const t = c.textContent ?? "";
                  if (!t) continue;
                  if (typeof out[out.length - 1] === "string")
                    out[out.length - 1] = String(out[out.length - 1]) + t;
                  else out.push(t);
                } else if (c instanceof Element)
                  out.push({
                    tag: c.tagName,
                    attrs: attrs(c),
                    children: children(c),
                  });
              }
              return out;
            };
            const tree = (n: Element | null) => {
              if (!n) throw Error("Go Count root absent");
              return { tag: n.tagName, attrs: attrs(n), children: children(n) };
            };
            return { actual: tree(actual), expected: tree(expected) };
          },
          changedAffix(c.input)
            ? await affixHTML(page, { row: c.input, kind: "count" })
            : (c.expected.productionSSR.html ?? ""),
        );
        expect(trees.actual, c.id).toEqual(trees.expected);
      }
    });
});
// Dynamic CSS/value/range compares full native states. Function invocation counts
// remain raw React scheduling reference; pure Go/DSL execution counts differ.
for (const p of dynamic)
  test(`Count independent native dynamic ${p.id}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const errors: string[] = [],
      requests: { event: string; data: Record<string, unknown> }[] = [],
      pending = new Set<unknown>();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("request", (r) => {
      if (
        [
          "/actions/input-audit-dom",
          "/actions/input-audit-change",
          "/actions/input-audit-clear",
        ].includes(new URL(r.url()).pathname)
      ) {
        requests.push(r.postDataJSON());
        pending.add(r);
      }
    });
    page.on("requestfinished", (r) => pending.delete(r));
    page.on("requestfailed", (r) => pending.delete(r));
    await open(page, `dynamic:${p.id}`);
    await page.locator("#count-audit-initial").evaluate((n) => (n as HTMLButtonElement).click());
    await expect(page.locator("#count-audit-signal")).toHaveValue("initial");
    await expect.poll(() => pending.size).toBe(0);
    const initial = await capture(page, p.initial);
    compare(initial, p.initial);
    expect([
      initial.input.selectionStart,
      initial.input.selectionEnd,
      initial.input.selectionDirection,
    ]).toEqual([
      p.initial.input.selectionStart,
      p.initial.input.selectionEnd,
      p.initial.input.selectionDirection,
    ]);
    const nodeBoundaries: unknown[] = [];
    for (const state of p.states) {
      const a = state.action;
      requests.length = 0;
      const old = await page.locator("#native-input").elementHandle();
      if (!old) throw Error("dynamic native Input absent");
      if (["range", "ref", "patch", "setControlledValue"].includes(a.op)) {
        await page
          .locator(`#count-audit-step-${state.index}`)
          .evaluate((n) => (n as HTMLButtonElement).click());
        await expect(page.locator("#count-audit-signal")).toHaveValue(String(state.index));
      } else if (a.op === "click")
        await page.locator(a.target === "input" ? "#native-input" : "#native-after").click();
      else if (a.op === "insertText") await page.keyboard.insertText(a.text ?? "");
      else if (a.op === "pressSequentially")
        await page.locator("#native-input").pressSequentially(a.text ?? "");
      else if (a.op === "press") await page.keyboard.press(a.key ?? "");
      else if (a.op === "fill") await page.locator("#native-input").fill(String(a.value ?? ""));
      else if (a.op === "composition" || a.op === "nativeInput")
        await page.locator("#native-input").evaluate((n, a) => {
          if (!(n instanceof HTMLInputElement)) throw Error("Input required");
          if (a.op === "composition")
            n.dispatchEvent(
              new CompositionEvent(a.kind ?? "", {
                bubbles: true,
                data: a.data ?? "",
              }),
            );
          else {
            const setter = Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              "value",
            )?.set;
            if (!setter) throw Error("native Input value setter missing");
            setter.call(n, a.value);
            n.dispatchEvent(
              new InputEvent("input", {
                bubbles: true,
                inputType: "insertCompositionText",
                data: a.data ?? "",
                isComposing: a.isComposing,
              }),
            );
          }
        }, a);
      else throw Error(`unknown sealed Count operation ${a.op}`);
      await expect.poll(() => pending.size).toBe(0);
      await settle(page);
      const current = await capture(page, state.snapshot);
      compare(current, state.snapshot);
      expect(
        [
          current.input.selectionStart,
          current.input.selectionEnd,
          current.input.selectionDirection,
          current.input.focused,
        ],
        `${p.id}:${state.index}:selection`,
      ).toEqual([
        state.snapshot.input.selectionStart,
        state.snapshot.input.selectionEnd,
        state.snapshot.input.selectionDirection,
        state.snapshot.input.focused,
      ]);
      const http =
          a.op === "patch" ||
          (a.op === "setControlledValue" && p.input.initial.control === "fixed"),
        same = await old.evaluate((n) => n === document.getElementById("native-input"));
      nodeBoundaries.push({
        index: state.index,
        operation: a.op,
        nativeSameInitial: state.snapshot.input.sameInitialInput,
        goSamePrevious: same,
        httpReplacement: http,
      });
      expect(same).toBe(!http);
      if (http) expect(await old.evaluate((n) => n.isConnected)).toBe(false);
      await old.dispose();
      const nativeCalls = state.snapshot.observations.calls.filter(
        (x) =>
          x.stage === `action-${state.index}` &&
          [
            "input",
            "change",
            "clear",
            "focus",
            "blur",
            "compositionStart",
            "compositionEnd",
          ].includes(x.kind),
      );
      const kinds: Record<string, string> = {
        focus: "focus",
        blur: "blur",
        input: "input",
        compositionstart: "compositionStart",
        compositionend: "compositionEnd",
      };
      const observed = requests.map((r) => {
        if (r.event === "input.change") return { kind: "change", value: r.data.value };
        if (r.event === "input.clear") return { kind: "clear" };
        return { kind: kinds[r.event.split(".")[1] ?? ""] };
      });
      if (http) {
        // A real Region replaces the native node. Its successful restoration
        // emits one real focus event; React's same-node prop update emits none.
        // Assert both contracts explicitly rather than dropping those callbacks.
        expect(nativeCalls).toEqual([]);
        expect(observed).toEqual([{ kind: "focus" }]);
        expect(requests[0]?.data.currentTargetID).toBe("native-input");
      } else {
        expect(observed, `${p.id}:${state.index}:observable callback order`).toEqual(
          nativeCalls.map((c) =>
            c.kind === "change" ? { kind: "change", value: c.targetValue } : { kind: c.kind },
          ),
        );
      }
    }
    await testInfo.attach("native-react-vs-go-http-node-boundary", {
      body: JSON.stringify(nodeBoundaries),
      contentType: "application/json",
    });
    expect(errors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });
