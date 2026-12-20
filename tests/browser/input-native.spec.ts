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
type Capture = {
  rootIsInput: boolean;
  parts: Part[];
  input: Record<string, unknown>;
  clear: Record<string, unknown>[];
  svg: { tag: string; attributes: Values }[];
  host: { rect: Record<string, number>; computed?: Values };
  directChildren?: unknown;
  suffixChildren?: unknown;
};
type Fixture = {
  caseCount: number;
  partCount: number;
  cssObjects: Record<string, Values>;
  cases: {
    id: string;
    input: AffixCase;
    referenceOnly: string | null;
    expected: { settledCSR: Capture; productionSSR: { html: string } };
  }[];
};
const fixtures = ["input-semantics.json", "input-semantics-supplement.json"].map(
  (name) =>
    JSON.parse(fs.readFileSync(path.resolve(__dirname, "../conformance", name), "utf8")) as Fixture,
);
const mapped = fixtures.flatMap((fixture) =>
  fixture.cases.filter((c) => !c.referenceOnly).map((c) => ({ ...c, pool: fixture.cssObjects })),
);
if (
  fixtures[0]?.caseCount !== 44 ||
  fixtures[0]?.partCount !== 160 ||
  fixtures[1]?.caseCount !== 15 ||
  fixtures[1]?.partCount !== 51 ||
  mapped.length !== 58 ||
  mapped.reduce((n, c) => n + c.expected.settledCSR.parts.length, 0) !== 208
)
  throw Error("independent Input semantics scope changed");

// CSP maps native inline style to the owned stylesheet; the computed declarations
// below stay authoritative. The clear aria-label is the existing Go locale extension.
function attrs(attributes: Values, clear = false) {
  return Object.fromEntries(
    Object.entries(attributes)
      .filter(
        ([name]) =>
          !name.startsWith("data-antgo-") &&
          name !== "style" &&
          !(clear && name === "aria-label") &&
          !(name === "id" && attributes.id !== "native-input"),
      )
      .map(([name, value]) => [
        name,
        name === "class"
          ? [
              ...new Set(
                value
                  .split(/\s+/)
                  .filter(
                    (v) =>
                      v &&
                      v !== "native-input-semantics" &&
                      !v.endsWith("-css-var") &&
                      !v.startsWith("css-var-"),
                  ),
              ),
            ]
              .sort()
              .join(" ")
          : value,
      ])
      .filter(([name, value]) => name !== "class" || value !== "")
      .sort(([a], [b]) => (a ?? "").localeCompare(b ?? "")),
  );
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
    let last = "",
      stable = 0;
    for (let i = 0; i < 160; i++) {
      await new Promise(requestAnimationFrame);
      const nodes = [
        ...document.querySelectorAll(
          "#native-host input,#native-host [data-antgo-component=input],#native-host [data-antgo-part=input-clear-icon]",
        ),
      ];
      const now = nodes
        .map((node) => {
          const c = getComputedStyle(node);
          return JSON.stringify([
            node.getBoundingClientRect().toJSON(),
            c.color,
            c.backgroundColor,
            c.borderColor,
            c.boxShadow,
            c.outline,
          ]);
        })
        .join("|");
      stable = now === last ? stable + 1 : 0;
      last = now;
      if (
        stable >= 3 &&
        !document
          .getAnimations()
          .some(
            (a) =>
              a.effect?.getComputedTiming().iterations !== Infinity && a.playState === "running",
          )
      )
        return;
    }
    throw Error("Input semantics did not settle");
  });
}

async function capture(page: Page, expected: Capture): Promise<Capture> {
  return page.evaluate(
    ({ expected }) => {
      const input = document.getElementById("native-input"),
        host = document.getElementById("native-host");
      if (!(input instanceof HTMLInputElement) || !host)
        throw Error("Input audit identity missing");
      const root = input.closest<HTMLElement>('[data-antgo-component="input"]');
      if (!root) throw Error("Input audit root missing");
      const owned = (part: string) =>
        [...root.querySelectorAll<HTMLElement>(`[data-antgo-semantic-part="${part}"]`)].filter(
          (node) => node.dataset.antgoSemanticPartOwner === root.id,
        );
      const read = (node: Element, pseudo: string | null) => {
        const c = getComputedStyle(node, pseudo);
        return Object.fromEntries(
          [...c]
            .concat(["overflow", "border-radius"])
            .map((name) => [name, c.getPropertyValue(name)]),
        );
      };
      const parts = expected.parts.map((p) => {
        const node =
          p.target === "root"
            ? root
            : p.target === "input"
              ? input
              : p.target === "feedback"
                ? root.querySelector("[data-antgo-feedback-slot]:not([hidden])")
                : owned(p.target)[p.index];
        if (!(node instanceof HTMLElement)) throw Error(`missing native Input part ${p.target}`);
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
      const children = (node: Element) =>
        [...node.childNodes]
          .filter(
            (n) =>
              n.nodeType !== Node.COMMENT_NODE &&
              !(n.nodeType === Node.TEXT_NODE && !n.textContent),
          )
          .map((n) => ({
            nodeType: n.nodeType,
            tag: n instanceof Element ? n.tagName : null,
            text: n.nodeType === Node.TEXT_NODE ? n.textContent : null,
          }));
      const result: Capture = {
        rootIsInput: root === input,
        parts,
        input: {
          value: input.value,
          selectionStart: input.selectionStart,
          selectionEnd: input.selectionEnd,
          selectionDirection: input.selectionDirection,
          focused: document.activeElement === input,
          focusVisible: input.matches(":focus-visible"),
        },
        clear: owned("clear").map((node) => ({
          text: node.textContent,
          tabIndex: node.tabIndex,
          tabIndexAttribute: node.getAttribute("tabindex"),
          disabled: (node as HTMLButtonElement).disabled,
          visibility: getComputedStyle(node).visibility,
          display: getComputedStyle(node).display,
        })),
        svg: [...root.querySelectorAll("svg,svg *")]
          .filter((n) => !n.closest("[data-antgo-feedback-slot][hidden]"))
          .map((node) => ({
            tag: node.tagName.toLowerCase(),
            attributes: Object.fromEntries(
              [...node.attributes]
                .filter((a) => !a.name.startsWith("data-antgo-"))
                .map((a) => [a.name, a.value]),
            ),
          })),
        host: { rect: host.getBoundingClientRect().toJSON() },
      };
      if (expected.host.computed) result.host.computed = read(host, null);
      if (expected.directChildren) result.directChildren = children(root);
      if (expected.suffixChildren) result.suffixChildren = owned("suffix").map(children);
      return result;
    },
    { expected },
  );
}

function cssDiff(actual: Values, expected: Values, pool: Record<string, Values>, label: string) {
  const values = expected.cssObject ? pool[expected.cssObject] : expected;
  if (!values) throw Error("independent native CSS object missing");
  const diffs: string[] = [];
  const px = /^-?(?:\d+(?:\.\d*)?|\.\d+)px$/;
  for (const [name, wanted] of Object.entries(values)) {
    const got = actual[name] ?? "";
    // The established Go feedback container is aria-hidden and inert. Keep that
    // explicit accessibility extension while comparing every visual property.
    if (label.startsWith("feedback[") && name === "interactivity") {
      expect(wanted, label).toBe("auto");
      expect(got, label).toBe("inert");
      continue;
    }
    if (got === wanted) continue;
    const a = got.split(/\s+/),
      w = wanted.split(/\s+/);
    if (
      a.length === w.length &&
      a.every(
        (token, i) =>
          token === w[i] ||
          (px.test(token) &&
            px.test(w[i] ?? "") &&
            Math.abs(Number.parseFloat(token) - Number.parseFloat(w[i] ?? "")) < 0.07),
      )
    )
      continue;
    diffs.push(`${label}.${name}: ${got} != ${wanted}`);
  }
  return diffs;
}

for (const c of mapped)
  test(`Input native semantic ${c.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const response = await page.goto(
      `/components/input?csp=strict&audit=${encodeURIComponent(c.id)}`,
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await settle(page);
    const reference = changedAffix(c.input)
      ? await affixPresentation(page, c.input, "semantics")
      : c.expected;
    const expected = reference.settledCSR;
    const actual = await capture(page, expected);
    expect(actual.rootIsInput).toBe(expected.rootIsInput);
    expect(actual.parts).toHaveLength(expected.parts.length);
    const diffs: string[] = [];
    for (const [i, w] of expected.parts.entries()) {
      const a = actual.parts[i];
      if (!a) throw Error("Input semantic part missing");
      const label = `${w.target}[${w.index}]`;
      expect(a.tag, label).toBe(w.tag);
      expect(a.text, label).toBe(w.text);
      expect(attrs(a.attributes, w.target === "clear"), label).toEqual(
        attrs(w.attributes, w.target === "clear"),
      );
      for (const field of ["computed", "before", "after"] as const)
        diffs.push(...cssDiff(a[field], w[field], c.pool, `${label}.${field}`));
      for (const [key, value] of Object.entries(w.rect))
        if (Math.abs(Number(a.rect[key]) - value) >= 0.08)
          diffs.push(`${label}.rect.${key}: ${a.rect[key]} != ${value}`);
    }
    for (const [key, value] of Object.entries(expected.host.rect))
      if (Math.abs(Number(actual.host.rect[key]) - value) >= 0.08)
        diffs.push(`host.rect.${key}: ${actual.host.rect[key]} != ${value}`);
    if (expected.host.computed && actual.host.computed)
      diffs.push(...cssDiff(actual.host.computed, expected.host.computed, c.pool, "host.computed"));
    expect(diffs).toEqual([]);
    // The native CSR oracle uses createRoot. Go mounts the parsed SSR node;
    // compare its initial value/range to that same native SSR lifecycle. The
    // independent hydration probe confirms this parsed range survives hydration.
    const parsedInput = await page.evaluate((html) => {
      const native = new DOMParser()
        .parseFromString(html, "text/html")
        .getElementById("native-input");
      if (!(native instanceof HTMLInputElement)) throw Error("native SSR input missing");
      return {
        value: native.value,
        selectionStart: native.selectionStart,
        selectionEnd: native.selectionEnd,
        selectionDirection: native.selectionDirection,
        focused: false,
        focusVisible: false,
      };
    }, reference.productionSSR.html);
    expect(expected.input.value).toBe(parsedInput.value);
    expect(expected.input.selectionStart).toBe(parsedInput.value.length);
    expect(expected.input.selectionEnd).toBe(parsedInput.value.length);
    expect(actual.input).toEqual(parsedInput);
    expect(actual.clear).toEqual(expected.clear);
    expect(actual.svg).toEqual(expected.svg);
    if (expected.directChildren) expect(actual.directChildren).toEqual(expected.directChildren);
    if (expected.suffixChildren) expect(actual.suffixChildren).toEqual(expected.suffixChildren);
    expect(errors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });

test.describe("Input independent SSR topology", () => {
  test.use({ javaScriptEnabled: false });
  for (let partition = 0; partition < 4; partition++)
    test(`Input SSR partition ${partition + 1}`, async ({ page }) => {
      for (const c of mapped.filter((_, i) => i % 4 === partition)) {
        const response = await page.goto(
          `/components/input?csp=strict&audit=${encodeURIComponent(c.id)}`,
        );
        expect(response?.status(), c.id).toBe(200);
        const result = await page.evaluate(
          ({ html }) => {
            const doc = new DOMParser().parseFromString(html, "text/html"),
              actual = document.getElementById("native-input"),
              expected = doc.getElementById("native-input");
            if (!actual || !expected) throw Error("SSR Input missing");
            const root = actual.closest('[data-antgo-component="input"]');
            if (!root) throw Error("SSR root missing");
            const native = expected.parentElement?.className.includes("-affix-wrapper")
              ? expected.parentElement
              : expected;
            const attrs = (node: Element) =>
              Object.fromEntries(
                [...node.attributes]
                  .filter(
                    (a) =>
                      !a.name.startsWith("data-antgo-") &&
                      a.name !== "style" &&
                      !(node.tagName === "BUTTON" && a.name === "aria-label") &&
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
                                (v) =>
                                  v &&
                                  v !== "native-input-semantics" &&
                                  !v.endsWith("-css-var") &&
                                  !v.startsWith("css-var-"),
                              ),
                          ),
                        ]
                          .sort()
                          .join(" ")
                      : a.value,
                  ])
                  .filter(([name, value]) => name !== "class" || value !== "")
                  .sort(([a], [b]) => (a ?? "").localeCompare(b ?? "")),
              );
            type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
            const tree = (node: Node): Tree[] => {
              if (node.nodeType === Node.TEXT_NODE)
                return node.textContent ? [node.textContent] : [];
              if (!(node instanceof Element)) return [];
              // Go predeclares four Form feedback states. Only that owned cache is
              // projected to its active span; every Input-owned node remains exact.
              if (node.matches("[data-antgo-feedback-slot][hidden]")) return [];
              if (node.matches('[data-antgo-part="form-feedback"]'))
                return [...node.childNodes].flatMap(tree);
              return [
                {
                  tag: node.tagName,
                  attrs: attrs(node),
                  children: [...node.childNodes].flatMap(tree),
                },
              ];
            };
            return { actual: tree(root), expected: tree(native) };
          },
          {
            html: changedAffix(c.input)
              ? await affixHTML(page, { row: c.input, kind: "semantics" })
              : c.expected.productionSSR.html,
          },
        );
        expect(result.actual, c.id).toEqual(result.expected);
      }
    });
});
