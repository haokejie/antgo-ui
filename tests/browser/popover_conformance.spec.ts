import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "../../tools/web/testing";

type Part = {
  target: string;
  index: number;
  tag: string;
  attributes: Record<string, string>;
  computed: Record<string, string>;
  text: string;
  before?: Record<string, string>;
  after?: Record<string, string>;
};
type Rect = { x: number; y: number; width: number; height: number };
type Vector = {
  id: string;
  input: { viewport?: { width: number; height: number }; child?: unknown; panel?: boolean };
  expected: {
    prefix: string;
    parts: Part[];
    geometry: {
      target: Rect | null;
      popup: Rect | null;
      container: Rect | null;
      arrow: Rect | null;
    };
  };
};
// React permits non-element children/Fragments without a forwarded DOM contract.
// Go's explicit single-native RenderTrigger mapping is covered separately.
const referenceOnly = new Set([
  "prefix-r$&",
  "child-null",
  "child-false",
  "child-true",
  "child-zero",
  "child-empty",
  "empty-trigger-fragment",
]);
for (let group = 0; group < 5; group++)
  test(`independent Popover native computed parts and geometry partition ${group + 1}`, async ({
    page,
  }) => {
    test.setTimeout(180000);
    let cases: Vector[];
    if (group === 4) {
      const fixture = JSON.parse(
        await readFile(path.resolve(__dirname, "../conformance/popover-geometry.json"), "utf8"),
      ) as { cases: { id: string; input: Vector["input"]; snapshot: Vector["expected"] }[] };
      expect(fixture.cases).toHaveLength(19);
      cases = fixture.cases.map((c) => ({ id: `g:${c.id}`, input: c.input, expected: c.snapshot }));
    } else {
      const fixture = JSON.parse(
        await readFile(path.resolve(__dirname, "../conformance/popover.json"), "utf8"),
      ) as { count: number; partCount: number; cases: Vector[] };
      expect(fixture.count).toBe(170);
      expect(fixture.partCount).toBe(804);
      cases = fixture.cases;
    }
    const errors: string[] = [],
      diffs: unknown[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    for (const [index, c] of cases.entries()) {
      if ((group < 4 && index % 4 !== group) || referenceOnly.has(c.id)) continue;
      await page.setViewportSize(c.input.viewport ?? { width: 1280, height: 720 });
      const r = await page.goto(`/components/popover?audit=${encodeURIComponent(c.id)}&csp=strict`);
      expect(r?.status(), c.id).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await expect(
        page.locator(`[class~=${JSON.stringify(c.expected.prefix)}]`).first(),
        c.id,
      ).toBeVisible();
      await page.waitForFunction(
        () =>
          !document
            .getAnimations()
            .some(
              (a) => a.effect?.getTiming().iterations !== Infinity && a.playState === "running",
            ) &&
          ![...document.querySelectorAll("[data-antgo-tooltip-popup]")].some((node) =>
            /(?:appear|enter|leave)(?:-active|-start)?(?:\s|$)/.test(node.className),
          ),
      );
      const actual = await page.evaluate(
        ({ prefix, expected }) => {
          const root = document.querySelector<HTMLElement>(`.${CSS.escape(prefix)}`);
          if (!root) throw Error("missing Popover root");
          const attrs = (n: Element) =>
            Object.fromEntries([...n.attributes].map((a) => [a.name, a.value]));
          const css = (n: Element, keys: Record<string, string>, pseudo?: string) => {
            const st = getComputedStyle(n, pseudo);
            return Object.fromEntries(Object.keys(keys).map((k) => [k, st.getPropertyValue(k)]));
          };
          const parts = expected.map((p) => {
            const n =
              p.target === "root"
                ? root
                : root.querySelectorAll(`.${CSS.escape(`${prefix}-${p.target}`)}`)[p.index];
            if (!n) return { missing: true, target: p.target, index: p.index };
            return {
              target: p.target,
              index: p.index,
              tag: n.tagName,
              attributes: attrs(n),
              computed: css(n, p.computed),
              text: n.textContent ?? "",
              ...(p.before ? { before: css(n, p.before, "::before") } : {}),
              ...(p.after ? { after: css(n, p.after, "::after") } : {}),
            };
          });
          const rect = (n: Element | null) => {
            if (!n) return null;
            const r = n.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          };
          return {
            parts,
            geometry: {
              target: rect(document.getElementById("native-trigger")),
              popup: rect(root),
              container: rect(root.querySelector("[role=tooltip]")),
              arrow: rect(root.querySelector(`.${CSS.escape(`${prefix}-arrow`)}`)),
            },
            counts: Object.fromEntries(
              ["container", "arrow", "title", "content"].map((name) => [
                name,
                root.querySelectorAll(`.${CSS.escape(`${prefix}-${name}`)}`).length,
              ]),
            ),
          };
        },
        { prefix: c.expected.prefix, expected: c.expected.parts },
      );
      const normalize = (p: Part) => ({
        target: p.target,
        index: p.index,
        tag: p.tag,
        classes: [
          ...new Set(
            (p.attributes.class ?? "")
              .split(/\s+/)
              .filter(
                (x) => x && !x.startsWith("css-dev-only-") && x !== `${c.expected.prefix}-css-var`,
              ),
          ),
        ].sort(),
        attrs: Object.fromEntries(
          Object.entries(p.attributes).filter(
            ([k, v]) =>
              !k.startsWith("data-antgo-") &&
              !["class", "style"].includes(k) &&
              !(
                p.target === "root" &&
                k === "id" &&
                ["native-popover-owner", "native-popover-owner-popup"].includes(v)
              ),
          ),
        ),
        computed: p.computed,
        text: p.text,
        ...(p.before ? { before: p.before } : {}),
        ...(p.after ? { after: p.after } : {}),
      });
      for (let i = 0; i < c.expected.parts.length; i++) {
        const a = actual.parts[i];
        if ("missing" in a) {
          diffs.push({ id: c.id, missing: a });
          continue;
        }
        const e = normalize(c.expected.parts[i]),
          v = normalize(a);
        try {
          expect(v).toEqual(e);
        } catch {
          diffs.push({ id: c.id, part: e.target, expected: e, actual: v });
        }
      }
      for (const name of ["container", "arrow", "title", "content"]) {
        const expected = c.expected.parts.filter((p) => p.target === name).length;
        if (actual.counts[name] !== expected)
          diffs.push({ id: c.id, partCount: name, expected, actual: actual.counts[name] });
      }
      for (const name of ["target", "popup", "container", "arrow"] as const) {
        if (c.input.panel && name === "target") continue;
        const e = c.expected.geometry[name],
          a = actual.geometry[name];
        if (!e && !a) continue;
        if (!e || !a) {
          diffs.push({ id: c.id, geometry: name, expected: e, actual: a });
          continue;
        }
        for (const key of ["x", "y", "width", "height"] as const)
          if (Math.abs(e[key] - a[key]) > 0.02)
            diffs.push({ id: c.id, geometry: name, key, expected: e[key], actual: a[key] });
      }
      await expect(page.locator("[style]")).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    await writeFile(test.info().outputPath("native-diffs.json"), JSON.stringify(diffs, null, 2));
    expect(diffs).toEqual([]);
  });

test("independent pinned Popover SSR trees preserve dual-slot Panel and trigger ARIA", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/popover-ssr.json"), "utf8"),
  ) as {
    count: number;
    cases: {
      id: string;
      input: { panel?: boolean; props?: { prefixCls?: string }; provider?: { prefixCls?: string } };
      html: string;
    }[];
  };
  expect(fixture.count).toBe(170);
  const context = await browser.newContext({ javaScriptEnabled: false }),
    page = await context.newPage();
  const diffs: unknown[] = [];
  try {
    for (const c of fixture.cases) {
      if (referenceOnly.has(c.id) && c.id !== "prefix-r$&") continue;
      const response = await page.goto(
        `/components/popover?audit=${encodeURIComponent(c.id)}&csp=strict`,
      );
      expect(response?.status(), c.id).toBe(200);
      const expected = await page.locator("#native-anchor").evaluate(
        (anchor, { html, prefix }) => {
          const native = new DOMParser()
            .parseFromString(html.replace(/\sstyle="[^"]*"/g, ""), "text/html")
            .getElementById("native-anchor");
          if (!native) throw Error("missing independent native anchor");
          type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
          const tree = (n: Node): Tree | null => {
            if (n.nodeType === Node.TEXT_NODE) return n.textContent?.trim() ? n.textContent : null;
            if (!(n instanceof Element) || ["TEMPLATE", "STYLE"].includes(n.tagName)) return null;
            const attrs: Record<string, string> = {};
            for (const a of [...n.attributes].sort((a, b) => a.name.localeCompare(b.name))) {
              if (
                a.name.startsWith("data-antgo-") ||
                a.name === "style" ||
                (a.name === "id" && a.value === "native-popover-owner")
              )
                continue;
              if (a.name === "class") {
                const classes = [
                  ...new Set(
                    a.value
                      .split(/\s+/)
                      .filter(
                        (c) => c && !c.startsWith("css-dev-only-") && c !== `${prefix}-css-var`,
                      ),
                  ),
                ].sort();
                if (classes.length) attrs.class = classes.join(" ");
              } else attrs[a.name] = a.value;
            }
            return {
              tag: n.tagName.toLowerCase(),
              attrs,
              children: [...n.childNodes].map(tree).filter((n): n is Tree => n !== null),
            };
          };
          return { actual: tree(anchor), expected: tree(native) };
        },
        {
          html: c.html,
          prefix: c.input.props?.prefixCls ?? `${c.input.provider?.prefixCls ?? "ant"}-popover`,
        },
      );
      try {
        expect(expected.actual).toEqual(expected.expected);
      } catch {
        diffs.push({ id: c.id, ...expected });
      }
      await expect(page.getByRole("tooltip", { includeHidden: true })).toHaveCount(
        c.input.panel ? 1 : 0,
      );
    }
    await writeFile(test.info().outputPath("ssr-diffs.json"), JSON.stringify(diffs, null, 2));
    expect(diffs).toEqual([]);
  } finally {
    await context.close();
  }
});
