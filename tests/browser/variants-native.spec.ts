import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type CSSValues = Record<string, string>;
type Part = {
  target: string;
  index: number;
  tag: string;
  attributes: CSSValues;
  text: string;
  computed: CSSValues;
  before: CSSValues;
  after: CSSValues;
  rect: Record<string, number>;
  offset?: { width: number; height: number };
};
type Input = { affix?: boolean; layers?: { kind: string; props: Record<string, unknown> }[] };
type Settled = {
  parts: Part[];
  svg: { tag: string; attributes: CSSValues }[];
  geometry: { host: Record<string, number> };
  state?: Record<string, unknown>;
  observations: { hooks: { card: { variant: string }; input: { variant: string } } };
};
const variants = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/variants.json"), "utf8"),
) as {
  caseCount: number;
  nativeTypedFiniteCount: number;
  computedKeys: string[];
  cases: {
    id: string;
    input: Input;
    expected: { settled: Settled; productionSSR: { html: string } };
  }[];
};
const states = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/input-variant-states.json"), "utf8"),
) as {
  profileCount: number;
  partCount: number;
  affixProfiles: number;
  cssObjects: Record<string, CSSValues>;
  profiles: { id: string; factoryInput: Input; interaction: string; expected: Settled }[];
};
const rawReference = new Set([
  "global-null",
  "global-empty",
  "global-invalid",
  "form-null",
  "form-empty",
  "form-invalid",
  "explicit-null",
  "explicit-empty",
  "explicit-invalid",
  "component-null",
  "component-empty",
  "component-invalid",
  "card-explicit-filled-reference",
  "card-explicit-underlined-reference",
]);
const formReference = new Set([
  "nested-form-undefined-clears-outer",
  "nested-form-explicit-undefined-clears-outer",
  "form-component-false-nonfield-card",
]);
const finite = variants.cases.filter((c) => !rawReference.has(c.id) && !formReference.has(c.id));
const affix = states.profiles.filter((c) => c.factoryInput.affix !== false);
if (
  variants.caseCount !== 90 ||
  variants.nativeTypedFiniteCount !== 76 ||
  finite.length !== 73 ||
  states.profileCount !== 54 ||
  states.partCount !== 292 ||
  affix.length !== 46
)
  throw Error("independent native variant scope changed");
// Original raw/nested/component=false references remain unchanged.
// Bare Input and the original ordinary semantic case now have product mappings.
function normalizedAttrs(v: CSSValues, target: string) {
  return Object.fromEntries(
    Object.entries(v)
      .filter(
        ([k, v]) =>
          !k.startsWith("data-antgo-") &&
          k !== "lang" &&
          k !== "dir" &&
          k !== "style" &&
          !(k === "id" && target !== "input" && target !== "card-root") &&
          !(v === "" && (k === "placeholder" || k === "name")) &&
          !(target === "clear" && (k === "aria-label" || k === "hidden")),
      )
      .map(([k, v]) => [
        k,
        k === "class"
          ? [
              ...new Set(
                v
                  .split(/\s+/)
                  .filter(
                    (x) =>
                      x &&
                      !x.endsWith("-css-var") &&
                      !x.startsWith("css-var-") &&
                      !x.startsWith("go-variant-") &&
                      x !== "native-variants",
                  ),
              ),
            ]
              .sort()
              .join(" ")
          : v,
      ])
      .filter(([k, v]) => k !== "class" || v !== ""),
  );
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    const host = document.getElementById("variant-audit-host");
    if (!host) throw Error("variant audit host missing");
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
    let last = "",
      stable = 0;
    for (let i = 0; i < 150; i++) {
      await new Promise(requestAnimationFrame);
      const now = [
        ...host.querySelectorAll("[data-antgo-component=input],input,[data-antgo-component=card]"),
      ]
        .map((n) => {
          const c = getComputedStyle(n);
          return JSON.stringify([
            n.getBoundingClientRect().toJSON(),
            c.backgroundColor,
            c.borderColor,
            c.boxShadow,
            c.outline,
            c.transitionProperty,
          ]);
        })
        .join("|");
      if (now === last) stable++;
      else stable = 0;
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
    throw Error("variant state failed to settle");
  });
}
async function capture(page: Page, expected: Part[], profile: boolean) {
  return page.evaluate(
    ({ expected, profile }) => {
      const host = document.getElementById("variant-audit-host"),
        card = document.getElementById("native-card"),
        input = document.getElementById("native-input");
      if (!host || !card || !(input instanceof HTMLInputElement) || !input.parentElement)
        throw Error("variant audit roots missing");
      const root = input.closest<HTMLElement>('[data-antgo-component="input"]');
      if (!root) throw Error("variant Input root missing");
      const selectors: Record<string, string> = {
        "card-header": "[data-antgo-semantic-part=header]",
        "card-title": "[data-antgo-semantic-part=title]",
        "card-body": "[data-antgo-semantic-part=body]",
        "input-prefix": "[data-native-prefix]",
        "input-suffix": "[data-antgo-part=input-suffix]",
        prefix: "[data-antgo-part=input-prefix]",
        "prefix-content": "[data-native-prefix]",
        suffix: "[data-antgo-part=input-suffix]",
        clear: "[data-antgo-part=input-clear-icon]",
      };
      const parts = expected.map((p) => {
        let node: Element | null;
        if (p.target === "root" || p.target === "input-root") node = root;
        else if (p.target === "input") node = input;
        else if (p.target === "card-root") node = card;
        else {
          const selector = selectors[p.target];
          if (!selector) throw Error(`unknown native target ${p.target}`);
          node =
            (p.target.startsWith("card-") ? card : root).querySelectorAll(selector)[p.index] ??
            null;
        }
        if (!(node instanceof HTMLElement)) throw Error(`missing variant part ${p.target}`);
        const computed = (pseudo: string | null) => {
          const c = getComputedStyle(node, pseudo);
          return Object.fromEntries(
            [...Array(c.length).keys()]
              .map((i) => c.item(i))
              .concat(["overflow", "border-radius"])
              .map((k) => [k, c.getPropertyValue(k)]),
          );
        };
        return {
          target: p.target,
          index: p.index,
          tag: node.tagName,
          attributes: Object.fromEntries([...node.attributes].map((a) => [a.name, a.value])),
          text: (node.textContent ?? "").trim(),
          computed: computed(null),
          before: computed("::before"),
          after: computed("::after"),
          rect: node.getBoundingClientRect().toJSON(),
          offset: { width: node.offsetWidth, height: node.offsetHeight },
        };
      });
      const svg = [...root.querySelectorAll("svg,svg *")].map((n) => ({
        tag: n.tagName.toLowerCase(),
        attributes: Object.fromEntries([...n.attributes].map((a) => [a.name, a.value])),
      }));
      return {
        parts,
        svg,
        host: host.getBoundingClientRect().toJSON(),
        state: profile
          ? {
              activeElement: document.activeElement?.id || document.activeElement?.tagName,
              inputFocused: document.activeElement === input,
              inputFocusVisible: input.matches(":focus-visible"),
              rootFocusVisible: root.matches(":focus-visible"),
              rootFocusWithin: root.matches(":focus-within"),
              rootHovered: root.matches(":hover"),
              inputDisabled: input.disabled,
              value: input.value,
            }
          : undefined,
      };
    },
    { expected, profile },
  );
}
function compare(actual: Part[], expected: Part[], objects?: Record<string, CSSValues>) {
  const diffs: string[] = [];
  for (const [i, w] of expected.entries()) {
    const a = actual[i];
    if (!a) throw Error("part missing");
    const label = `${w.target}[${w.index}]`;
    if (a.tag !== w.tag) diffs.push(`${label}.tag ${a.tag} != ${w.tag}`);
    if (a.text !== w.text)
      diffs.push(`${label}.text ${JSON.stringify(a.text)} != ${JSON.stringify(w.text)}`);
    if (
      JSON.stringify(normalizedAttrs(a.attributes, w.target)) !==
      JSON.stringify(normalizedAttrs(w.attributes, w.target))
    ) {
      const aa = normalizedAttrs(a.attributes, w.target),
        ww = normalizedAttrs(w.attributes, w.target);
      if (JSON.stringify(Object.entries(aa).sort()) !== JSON.stringify(Object.entries(ww).sort()))
        diffs.push(`${label}.attrs ${JSON.stringify(aa)} != ${JSON.stringify(ww)}`);
    }
    for (const field of ["computed", "before", "after"] as const) {
      const values = w[field].cssObject ? objects?.[w[field].cssObject] : w[field];
      if (!values) throw Error("missing lossless native CSS object");
      for (const [k, v] of Object.entries(values)) {
        const got = a[field][k] ?? "";
        if (got === v) continue;
        const px = /^-?(?:\d+(?:\.\d*)?|\.\d+)px$/;
        const actualTokens = got.split(/\s+/),
          expectedTokens = v.split(/\s+/);
        if (
          actualTokens.length === expectedTokens.length &&
          actualTokens.every((token, index) => {
            const wanted = expectedTokens[index];
            return (
              token === wanted ||
              (wanted !== undefined &&
                px.test(token) &&
                px.test(wanted) &&
                Math.abs(Number.parseFloat(token) - Number.parseFloat(wanted)) < 0.07)
            );
          })
        )
          continue;
        diffs.push(`${label}.${field}.${k}: ${got} != ${v}`);
      }
    }
    for (const [k, v] of Object.entries(w.rect))
      if (Math.abs(Number(a.rect[k]) - v) >= 0.08)
        diffs.push(`${label}.rect.${k}: ${a.rect[k]} != ${v}`);
    if (w.offset && (a.offset?.width !== w.offset.width || a.offset?.height !== w.offset.height))
      diffs.push(`${label}.offset ${JSON.stringify(a.offset)} != ${JSON.stringify(w.offset)}`);
  }
  return diffs;
}
for (const c of finite)
  test(`variant native ${c.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const response = await page.goto(
      `/configuration/variants?csp=strict&audit=${encodeURIComponent(c.id)}`,
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await settle(page);
    const parts = c.expected.settled.parts;
    const actual = await capture(page, parts, false);
    expect(compare(actual.parts, parts)).toEqual([]);
    await expect(page.locator("#native-card")).toHaveClass(
      new RegExp(`go-variant-${c.expected.settled.observations.hooks.card.variant}`),
    );
    await expect(
      page.locator(c.input.affix === false ? "#native-input" : "#native-input-root"),
    ).toHaveAttribute(
      "data-antgo-input-variant",
      c.expected.settled.observations.hooks.input.variant,
    );
    expect(errors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });
for (const c of states.profiles)
  test(`Input variant state ${c.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const response = await page.goto(
      `/configuration/variants?csp=strict&profile=${encodeURIComponent(c.id)}`,
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await settle(page);
    if (c.interaction === "hover-root")
      await page
        .locator(c.factoryInput.affix === false ? "#native-input" : "#native-input-root")
        .hover();
    else if (c.interaction === "keyboard-Tab") await page.keyboard.press("Tab");
    else if (c.interaction === "pointer-input-click") await page.locator("#native-input").click();
    else expect(c.interaction).toBe("none");
    await settle(page);
    const actual = await capture(page, c.expected.parts, true);
    expect(compare(actual.parts, c.expected.parts, states.cssObjects)).toEqual([]);
    expect(actual.state).toEqual(c.expected.state);
    expect(actual.svg).toEqual(c.expected.svg);
    for (const [k, v] of Object.entries(c.expected.geometry.host))
      expect(Math.abs(Number(actual.host[k]) - v), `host.${k}`).toBeLessThan(0.08);
    expect(errors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });

test.describe("variant independent SSR trees", () => {
  test.use({ javaScriptEnabled: false });
  for (let partition = 0; partition < 4; partition++)
    test(`SSR partition ${partition + 1}`, async ({ page }) => {
      for (const c of finite.filter((_, i) => i % 4 === partition)) {
        const response = await page.goto(
          `/configuration/variants?csp=strict&audit=${encodeURIComponent(c.id)}`,
        );
        expect(response?.status(), c.id).toBe(200);
        const compareInput = true;
        const result = await page.evaluate(
          ({ html, compareInput }) => {
            const doc = new DOMParser().parseFromString(html, "text/html");
            const attrs = (n: Element) =>
              Object.fromEntries(
                [...n.attributes]
                  .filter(
                    (a) =>
                      !a.name.startsWith("data-antgo-") &&
                      !["style", "lang", "dir"].includes(a.name) &&
                      !(a.name === "id" && !["native-input", "native-card"].includes(a.value)) &&
                      !(a.value === "" && ["name", "placeholder"].includes(a.name)) &&
                      !(n.tagName === "BUTTON" && ["aria-label", "hidden"].includes(a.name)),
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
                                  !x.endsWith("-css-var") &&
                                  !x.startsWith("css-var-") &&
                                  !x.startsWith("go-variant-") &&
                                  x !== "native-variants",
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
            const tree = (n: Node): Tree | null => {
              if (n.nodeType === Node.TEXT_NODE) {
                const text = n.textContent?.trim();
                return text || null;
              }
              if (!(n instanceof Element)) return null;
              return {
                tag: n.tagName,
                attrs: attrs(n),
                children: [...n.childNodes].map(tree).filter((v): v is Tree => v !== null),
              };
            };
            const card = document.getElementById("native-card"),
              expectedCard = doc.getElementById("native-card");
            if (!card || !expectedCard) throw Error("missing SSR Card");
            const a = [tree(card)],
              w = [tree(expectedCard)];
            if (compareInput) {
              const input = document.getElementById("native-input"),
                expectedInput = doc.getElementById("native-input");
              if (!input?.parentElement || !expectedInput?.parentElement)
                throw Error("missing SSR affix Input");
              const root = input.closest('[data-antgo-component="input"]');
              const native = expectedInput.parentElement.className.includes("-affix-wrapper")
                ? expectedInput.parentElement
                : expectedInput;
              if (!root) throw Error("SSR Input root missing");
              a.push(tree(root));
              w.push(tree(native));
            }
            return { actual: a, expected: w };
          },
          { html: c.expected.productionSSR.html, compareInput },
        );
        expect(result.actual, c.id).toEqual(result.expected);
      }
    });
});
