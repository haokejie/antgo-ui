import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";
import { displayReference } from "./display-reference";

const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/avatar.json"), "utf8"),
) as {
  cases: {
    id: string;
    input: {
      kind: string;
      viewport?: { width: number; height: number };
      provider?: { prefixCls?: string };
      props: { prefixCls?: string };
    };
    expected: {
      parts: {
        target: string;
        index: number;
        tag: string;
        text: string;
        attributes: Record<string, string>;
        computed: Record<string, string>;
        rect: Record<string, number>;
        offset: Record<string, number>;
        before?: Record<string, string>;
        after?: Record<string, string>;
      }[];
      images: unknown[];
      geometry: Record<string, unknown>;
      svg: unknown[];
    };
  }[];
};
// Native cssinjs emits invalid unescaped selectors for r$&. Keep that raw
// failure in the oracle; the established Go literal-prefix contract matches the
// complete native valid-prefix style/geometry while retaining the r$& classes.
const literalReference = fixture.cases.find((c) => c.id === "prefix-custom");
if (!literalReference) throw Error("missing independent literal-prefix style reference");
for (const c of fixture.cases)
  test(`Avatar native ${c.id}`, async ({ page, browserName }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize(c.input.viewport ?? { width: 1280, height: 720 });
    const response = await page.goto(
      `/components/avatar?csp=strict&audit=${encodeURIComponent(c.id)}`,
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    async function settle(page: Page) {
      await page.waitForFunction(() => [...document.images].every((n) => n.complete));
      await page.evaluate(async () => {
        let last = "",
          stable = 0;
        for (let i = 0; i < 80; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          const sig = JSON.stringify(
            [
              ...document.querySelectorAll(
                '[data-antgo-component="avatar"],[data-antgo-avatar-letter],#native-avatar-anchor span',
              ),
            ].map((n) => [n.getBoundingClientRect().toJSON(), getComputedStyle(n).transform]),
          );
          if (sig === last) stable++;
          else stable = 0;
          last = sig;
          if (
            stable >= 4 &&
            !document
              .getAnimations()
              .some(
                (a) => a.effect?.getTiming().iterations !== Infinity && a.playState === "running",
              )
          )
            return;
        }
        throw Error("avatar layout did not settle");
      });
    }
    await settle(page);
    const measure = (surface: Page, input: typeof c.input, native = false) =>
      surface.evaluate(
        ({ input, keys, native }) => {
          const root = document.querySelector<HTMLElement>(
            native
              ? "#native-avatar-anchor > *"
              : "#native-avatar-anchor > [data-antgo-component=avatar]",
          );
          if (!root) throw Error("missing Avatar root");
          const childPrefix = `${input.provider?.prefixCls ?? "ant"}-avatar`,
            rootPrefix = input.props.prefixCls ?? childPrefix,
            popupPrefix = `${input.provider?.prefixCls ?? "ant"}-popover`,
            popup = document.querySelector<HTMLElement>(
              native
                ? `.${CSS.escape(popupPrefix)}`
                : `[data-antgo-popup-kind=popover][class~="${CSS.escape(popupPrefix)}"]`,
            );
          const parts: { target: string; index: number; node: Element }[] = [
            { target: "root", index: 0, node: root },
          ];
          const collect = (scope: Element | null, selector: string, target: string) => {
            if (scope)
              [...scope.querySelectorAll(selector)].forEach((node, index) => {
                parts.push({ target, index, node });
              });
          };
          if (input.kind === "group") collect(root, `.${CSS.escape(childPrefix)}`, "avatar");
          collect(
            root,
            `[class~="${CSS.escape(input.kind === "group" ? childPrefix : rootPrefix)}-string"]`,
            "string",
          );
          collect(root, "img", "image");
          if (popup) {
            parts.push({ target: "popover-root", index: 0, node: popup });
            for (const name of ["container", "arrow", "title", "content"])
              collect(popup, `.${CSS.escape(popupPrefix)}-${name}`, `popover-${name}`);
            collect(popup, `.${CSS.escape(childPrefix)}`, "popover-avatar");
            collect(popup, `.${CSS.escape(childPrefix)}-string`, "popover-string");
            collect(popup, "img", "popover-image");
          }
          return parts.map(({ target, index, node }) => {
            const style = getComputedStyle(node),
              rect = node.getBoundingClientRect();
            return {
              target,
              index,
              tag: node.tagName,
              text: node.textContent ?? "",
              attributes: Object.fromEntries([...node.attributes].map((a) => [a.name, a.value])),
              computed: Object.fromEntries(keys.map((k) => [k, style.getPropertyValue(k)])),
              rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
              offset: {
                width: (node as HTMLElement).offsetWidth,
                height: (node as HTMLElement).offsetHeight,
              },
            };
          });
        },
        { input, native, keys: Object.keys(c.expected.parts[0]?.computed ?? {}) },
      );
    const actual = await measure(page, c.input);
    const referenceCase = c.id === "prefix-literal-dollar" ? literalReference : c;
    let visual: typeof actual | undefined;
    if (browserName === "firefox") {
      const oracle = await displayReference(page, { family: "avatar", input: referenceCase.input });
      await settle(oracle);
      visual = await measure(oracle, referenceCase.input, true);
      expect(visual.map((p) => [p.target, p.index])).toEqual(
        referenceCase.expected.parts.map((p) => [p.target, p.index]),
      );
    }
    expect(actual.map((p) => `${p.target}:${p.index}`)).toEqual(
      c.expected.parts.map((p) => `${p.target}:${p.index}`),
    );
    for (let i = 0; i < c.expected.parts.length; i++) {
      const wanted = c.expected.parts[i],
        got = actual[i];
      if (!wanted || !got) throw Error("missing part");
      const label = `${c.id} ${wanted.target}:${wanted.index}`;
      const styleReference = visual ? visual[i] : referenceCase.expected.parts[i];
      if (!styleReference) throw Error("missing exact style reference");
      if (c.id === "prefix-literal-dollar" && i === 0) {
        expect(wanted.computed["box-sizing"]).toBe("content-box");
        expect(styleReference.computed["box-sizing"]).toBe("border-box");
      }
      expect(got.tag, label).toBe(wanted.tag);
      expect(got.text, label).toBe(wanted.text);
      const attributes = (a: Record<string, string>, expected: Record<string, string>) =>
        Object.fromEntries(
          Object.entries(a)
            .filter(
              ([key]) =>
                !key.startsWith("data-antgo-") &&
                key !== "lang" &&
                key !== "style" &&
                (key !== "id" || Object.hasOwn(expected, "id")),
            )
            .map(([key, value]) => [
              key,
              key === "class"
                ? value
                    .split(/\s+/)
                    .filter((k) => k && !k.endsWith("-css-var") && k !== "native-avatar-scope")
                    .sort()
                    .join(" ")
                : value,
            ]),
        );
      expect(attributes(got.attributes, wanted.attributes), `${label} attributes`).toEqual(
        attributes(wanted.attributes, wanted.attributes),
      );
      for (const [key, value] of Object.entries(styleReference.computed)) {
        const v = got.computed[key];
        if (v === value) continue;
        if (typeof v === "string" && v.endsWith("px") && value.endsWith("px")) {
          expect(
            Math.abs(Number.parseFloat(v) - Number.parseFloat(value)),
            `${label} ${key}`,
          ).toBeLessThan(0.07);
          continue;
        }
        expect(v, `${label} ${key}`).toBe(value);
      }
      for (const [key, value] of Object.entries(styleReference.rect)) {
        const actual = (got.rect as Record<string, number>)[key];
        if (actual === undefined) throw Error(`missing rect.${key}`);
        expect(Math.abs(actual - value), `${label} rect.${key}`).toBeLessThan(0.08);
      }
      expect(got.offset, `${label} offset`).toEqual(styleReference.offset);
    }
    expect(errors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });

test("Avatar all independent SSR trees preserve presence, roots and image attributes", async ({
  browser,
}) => {
  test.setTimeout(180000);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const diffs: unknown[] = [];
  try {
    for (const c of fixture.cases) {
      const raw = c as typeof c & { ssr: { html: string } };
      const response = await page.goto(
        `/components/avatar?csp=strict&audit=${encodeURIComponent(c.id)}`,
      );
      expect(response?.status(), c.id).toBe(200);
      const result = await page.locator("#native-avatar-anchor").evaluate((anchor, html) => {
        const expected = new DOMParser()
          .parseFromString(html.replace(/\sstyle="[^"]*"/g, ""), "text/html")
          .getElementById("native-avatar-anchor");
        if (!expected) throw Error("missing independent native Avatar SSR anchor");
        type Tree = string | { tag: string; attrs: Record<string, string>; children: Tree[] };
        const tree = (n: Node): Tree | null => {
          if (n.nodeType === Node.TEXT_NODE) return n.textContent ? n.textContent : null;
          if (!(n instanceof Element) || ["TEMPLATE", "STYLE"].includes(n.tagName)) return null;
          const attrs: Record<string, string> = {};
          for (const a of [...n.attributes].sort((a, b) => a.name.localeCompare(b.name))) {
            if (
              a.name.startsWith("data-antgo-") ||
              a.name === "style" ||
              a.name === "lang" ||
              (a.name === "id" &&
                (n.getAttribute("data-antgo-avatar-kind") === "group" ||
                  n.hasAttribute("data-antgo-tooltip-trigger")))
            )
              continue;
            if (a.name === "class") {
              const classes = [
                ...new Set(
                  a.value
                    .split(/\s+/)
                    .filter((v) => v && !v.endsWith("-css-var") && v !== "native-avatar-scope"),
                ),
              ].sort();
              if (classes.length) attrs.class = classes.join(" ");
            } else attrs[a.name] = a.value;
          }
          return {
            tag: n.tagName.toLowerCase(),
            attrs,
            children: [...n.childNodes].map(tree).filter((v): v is Tree => v !== null),
          };
        };
        return { actual: tree(anchor), expected: tree(expected) };
      }, raw.ssr.html);
      try {
        expect(result.actual).toEqual(result.expected);
      } catch {
        diffs.push({ id: c.id, ...result });
      }
      for (const n of await page.locator("#native-avatar-anchor [data-antgo-avatar-letter]").all())
        await expect(n).toHaveCSS("opacity", "0");
    }
    expect(diffs).toEqual([]);
  } finally {
    await context.close();
  }
});
