import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/space?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
const part = (page: Page, id: string, name: string) =>
  page.locator(`#${id}>[data-antgo-semantic-part="${name}"]`);
test("Space Go/templ item wrappers and CSS render before JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/space?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Space 间距", exact: true })).toHaveCount(1);
  await expect(part(page, "space-horizontal", "item")).toHaveCount(3);
  await expect(part(page, "space-templ", "item")).toHaveCount(2);
  await expect(page.locator("#space-horizontal")).toHaveCSS("column-gap", "8px");
  await expect(page.locator("#space-vertical")).toHaveCSS("flex-direction", "column");
  await context.close();
});
test("scalar emptiness differs from opaque empty Child, and separator zero stays bare text", async ({
  page,
}) => {
  const errors = await open(page);
  for (const name of ["true", "false", "empty"]) {
    await expect(page.locator(`#space-value-${name}`)).toHaveCount(1);
    await expect(part(page, `space-value-${name}`, "item")).toHaveCount(0);
  }
  await expect(page.locator("#space-value-absent")).toHaveCount(0);
  await expect(part(page, "space-value-zero", "item")).toHaveText("0");
  await expect(part(page, "space-presence-empty-first", "item").first()).toHaveCSS(
    "display",
    "none",
  );
  await expect(part(page, "space-presence-empty-first", "separator")).toHaveText("|");
  await expect(part(page, "space-presence-empty-last", "separator")).toHaveText("|");
  await expect(part(page, "space-presence-true", "separator")).toBeEmpty();
  expect(
    await page
      .locator("#space-presence-zero")
      .evaluate((root) =>
        [...root.childNodes].map((node) =>
          node.nodeType === Node.TEXT_NODE ? node.textContent : (node as Element).tagName,
        ),
      ),
  ).toEqual(["DIV", "0", "DIV"]);
  expect(errors).toEqual([]);
});
test("size, merged semantic Props and whole Provider reset preserve native priority", async ({
  page,
}) => {
  const errors = await open(page);
  for (const [id, gap] of [
    ["space-small", "8px"],
    ["space-middle", "16px"],
    ["space-large", "24px"],
    ["space-zero", "normal"],
    ["space-provider-inherited", "19px"],
    ["space-provider-cleared", "8px"],
    ["space-semantics", "27px"],
  ])
    await expect(page.locator(`#${id}`)).toHaveCSS("column-gap", gap as string);
  await expect(page.locator("#space-gap-style")).toHaveCSS("flex-wrap", "nowrap");
  await expect(page.locator("#space-gap-style")).toHaveCSS("column-gap", "23px");
  await expect(page.locator("#space-pair")).toHaveCSS("column-gap", "12px");
  await expect(page.locator("#space-pair")).toHaveCSS("row-gap", "20px");
  await expect(page.locator("#space-semantics")).toHaveClass(/merged-valid/);
  await expect(part(page, "space-semantics", "item")).toHaveCount(2);
  await expect(part(page, "space-semantics", "item").first()).toHaveCSS("font-weight", "600");
  expect(errors).toEqual([]);
});
test("Compact nests logical boundary flags while inner size comes from Provider @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#compact-outer-a")).toHaveCSS("height", "24px");
  await expect(page.locator("#compact-inner-a")).toHaveCSS("height", "32px");
  await expect(page.locator("#compact-inner-b")).toHaveCSS("height", "32px");
  await expect(page.locator("#compact-inner-a")).toHaveAttribute(
    "data-antgo-compact-first",
    "false",
  );
  await expect(page.locator("#compact-inner-b")).toHaveAttribute(
    "data-antgo-compact-last",
    "false",
  );
  await expect(page.locator("#compact-outer-b")).toHaveAttribute("data-antgo-compact-last", "true");
  await expect(page.locator("#compact-templ-clear")).not.toHaveAttribute("data-antgo-compact");
  await expect(page.locator("#compact-templ-clear")).toHaveCSS("height", "32px");
  await expect(page.locator("#compact-templ-a")).toHaveCSS("height", "24px");
  await expect(page.locator("#compact-templ-b")).toHaveAttribute("data-antgo-compact-last", "true");
  expect(errors).toEqual([]);
});
test("Button and horizontal Input join while vertical Input retains the pinned unsupported geometry", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#compact-submit")).toHaveCSS("border-top-left-radius", "0px");
  await expect(page.locator("#compact-input")).toHaveCSS("border-radius", "0px");
  await expect(page.locator("#compact-vertical-a")).toHaveCSS("border-bottom-left-radius", "0px");
  await expect(page.locator("#compact-vertical-a")).toHaveCSS("margin-bottom", "-1px");
  await expect(page.locator("#compact-vertical-c")).toHaveCSS("border-top-left-radius", "0px");
  await expect(page.locator("#compact-vertical-input-a")).toHaveCSS("border-radius", "6px");
  await expect(page.locator("#compact-vertical-input-a")).toHaveCSS("margin-bottom", "0px");
  expect(errors).toEqual([]);
});
test("ordinary Button Style overrides shared compact structure", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#compact-styled")).toHaveCSS("border-radius", "13px");
  await expect(page.locator("#compact-styled")).toHaveCSS("margin-inline-end", "11px");
  await expect(page.locator("#compact-styled")).toHaveCSS("transition-duration", "1s");
  await expect(page.locator("#compact-styled")).not.toHaveAttribute("style");
  await expect(page.locator("#compact-style-peer")).toHaveCSS("z-index", "9");
  expect(errors).toEqual([]);
});
test("solid connectors are real pseudo elements and compact focus/hover layers match native", async ({
  page,
}) => {
  const errors = await open(page);
  const target = page.locator("#compact-primary-b");
  expect(
    await target.evaluate((node) => {
      const css = getComputedStyle(node, "::before");
      return {
        content: css.content,
        width: css.width,
        height: css.height,
        color: css.backgroundColor,
        left: css.insetInlineStart,
        top: css.top,
      };
    }),
  ).toEqual({
    content: '""',
    width: "1px",
    height: "32px",
    color: "rgb(64, 150, 255)",
    left: "-1px",
    top: "-1px",
  });
  await page.mouse.move(0, 0);
  await target.focus();
  await expect(target).toHaveCSS("z-index", "3");
  await target.hover();
  await expect(target).toHaveCSS("z-index", "4");
  expect(errors).toEqual([]);
});
function observeAddons(page: Page, cases: AddonCase[]) {
  return page.evaluate(
    (cases) =>
      cases.map((row) => {
        const node = document.getElementById(row.id);
        if (!node) throw Error(`missing ${row.id}`);
        const css = getComputedStyle(node);
        return {
          id: row.id,
          expected: Object.fromEntries(
            Object.keys(row.expected).map((key) => {
              const value = css[key as keyof CSSStyleDeclaration];
              if (typeof value !== "string") throw Error(`invalid Space.Addon CSS property ${key}`);
              return [key, value];
            }),
          ),
        };
      }),
    cases,
  );
}
type AddonCase = { id: string; expected: Record<string, string> };

// Firefox rounds computed line boxes differently. Use the actual React Addon
// at the same size and theme, measuring every field from the pinned vectors.
async function nativeAddons(page: Page, cases: AddonCase[]): Promise<AddonCase[]> {
  const bundle = await build({
    stdin: {
      contents: `
        import {createElement as h} from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {Space,ConfigProvider,theme,Input} from 'antd';
        window.renderAddons=ids=>{
          const children=ids.map(id=>{
            const [,mode,size,variant,status,disabled]=id.split('-');
            return h(ConfigProvider,{key:id,theme:{algorithm:theme[mode+'Algorithm'],cssVar:{prefix:'audit-'+mode,key:'addon-audit-'+mode}}},
              h(Space.Compact,{size},h(Space.Addon,{id,variant,status:status==='normal'?undefined:status,disabled:disabled==='true'},'Addon'),h(Input)));
          });
          const root=createRoot(document.getElementById('oracle'));
          flushSync(()=>root.render(children));
        };
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = bundle.outputFiles[0];
  if (!file) throw Error("missing Space.Addon React oracle");
  const oracle = await page.context().newPage();
  try {
    await oracle.setContent('<div id="oracle"></div>');
    await oracle.addScriptTag({ content: file.text });
    await oracle.evaluate(
      (ids) => (window as unknown as { renderAddons: (ids: string[]) => void }).renderAddons(ids),
      cases.map((x) => x.id),
    );
    return await observeAddons(oracle, cases);
  } finally {
    await oracle.close();
  }
}

test("Addon matches all 144 independent native theme, size, variant, status and disabled vectors", async ({
  page,
  browserName,
}) => {
  const errors = await open(page);
  await page.locator("#space-addon-audit summary").click();
  const data = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/space-addon.json"), "utf8"),
  ) as { cases: AddonCase[] };
  expect(data.cases).toHaveLength(144);
  const actual = await observeAddons(page, data.cases);
  const expected = browserName === "firefox" ? await nativeAddons(page, data.cases) : data.cases;
  expect(actual).toEqual(expected);
  await expect(page.locator("#addon-standalone")).toHaveAttribute("data-antgo-space-size", "");
  await expect(page.locator("#addon-standalone")).toHaveAttribute(
    "data-antgo-space-disabled",
    "false",
  );
  await expect(page.locator("#addon-disabled")).not.toHaveAttribute("disabled");
  await expect(page.locator("#addon-disabled")).not.toHaveAttribute("aria-disabled");
  expect(errors).toEqual([]);
});
test("Space and Compact inherit the host font and box while RTL is real layout", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["space-host", "compact-host"]) {
    await expect(page.locator(`#${id}`)).toHaveCSS("font-size", "27px");
    await expect(page.locator(`#${id}`)).toHaveCSS("box-sizing", "content-box");
  }
  await expect(page.locator("#space-rtl")).toHaveCSS("direction", "rtl");
  await expect(page.locator("#compact-rtl")).toHaveCSS("direction", "rtl");
  await expect(page.locator("#compact-rtl-button")).toHaveCSS("border-top-right-radius", "0px");
  expect(errors).toEqual([]);
});
test("each same-theme Region restores its own compact size and first/last capsule", async ({
  page,
}) => {
  const errors = await open(page);
  for (const mode of ["input", "addon", "button"]) {
    await page.locator("#space-region-editor").fill(mode);
    for (const cell of ["first", "middle", "last"]) {
      const target = page.locator(`#space-cell-${cell}-${mode}`);
      await expect(target).toHaveCount(1);
      await expect(target).toHaveAttribute("data-antgo-compact-first", String(cell === "first"));
      await expect(target).toHaveAttribute("data-antgo-compact-last", String(cell === "last"));
      if (mode !== "addon") await expect(target).toHaveCSS("height", "24px");
      else {
        await expect(target).toHaveAttribute("data-antgo-space-size", "small");
        await expect(target).toHaveCSS("font-size", "12px");
        await expect(target).toHaveCSS("padding-inline-start", "8px");
      }
    }
    await expect(page.locator("#space-region-editor")).toBeFocused();
  }
  expect(errors).toEqual([]);
});
test("theme actions update Space gaps and Addon colors under strict CSP", async ({ page }) => {
  const errors = await open(page);
  await page.locator("#space-theme-dark").click();
  await expect(page.locator("#space-themed-addon")).toHaveCSS(
    "border-top-color",
    "rgb(66, 66, 66)",
  );
  await page.locator("#space-theme-compact").click();
  await expect(page.locator("#space-themed-gap")).toHaveCSS("column-gap", "4px");
  await page.locator("#space-theme-gap").click();
  await expect(page.locator("#space-themed-gap")).toHaveCSS("column-gap", "31px");
  await expect(page.locator('[data-antgo-component="space"][style]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("touch layout supports compact theme taps and Region changes without overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#space-theme-compact").tap();
  await expect(page.locator("#space-themed-gap")).toHaveCSS("column-gap", "4px");
  await page.locator("#space-region-editor").fill("addon");
  await expect(page.locator("#space-cell-last-addon")).toHaveAttribute(
    "data-antgo-compact-last",
    "true",
  );
  expect(errors).toEqual([]);
  await context.close();
});

async function sharedID(page: Page, prefix: string) {
  return page
    .locator('style[data-antgo-shared-style][id^="antgo-compact-style-"]')
    .evaluateAll(
      (nodes, prefix) =>
        nodes.find((node) => node.textContent?.includes(`data-antgo-prefix="${prefix}"`))?.id ?? "",
      prefix,
    );
}
async function runtimeAction(page: Page, id: string, kind: "destroy" | "mount") {
  return page.evaluate(
    async ({ id, kind }) => {
      const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!url) throw Error("missing runtime entry");
      const runtime = await import(url);
      const node = document.getElementById(id);
      if (!node) throw Error("missing component");
      await runtime[kind](node);
    },
    { id, kind },
  );
}
test("shared compact hooks deduplicate by prefix, release last owner and remount once", async ({
  page,
}) => {
  const errors = await open(page);
  const id = await sharedID(page, "owner-btn");
  expect(id).not.toBe("");
  expect(await sharedID(page, "anchor-btn")).toBe("");
  await expect(page.locator("#compact-anchor-a")).toHaveCSS("border-radius", "6px");
  await runtimeAction(page, "compact-owner-a", "destroy");
  await expect(page.locator(`#${id}`)).toHaveCount(1);
  await runtimeAction(page, "compact-owner-b", "destroy");
  await expect(page.locator(`#${id}`)).toHaveCount(0);
  await runtimeAction(page, "compact-owner", "mount");
  await expect(page.locator(`#${id}`)).toHaveCount(1);
  await page.locator("#compact-owner-a").click();
  await expect(page.locator("#compact-owner-toggle")).toBeChecked();
  expect(errors).toEqual([]);
});
test("remove-after-original destroy failure rebuilds one hook at its old head position", async ({
  page,
}) => {
  const errors = await open(page);
  const id = await sharedID(page, "owner-btn");
  const result = await page.evaluate(async (id) => {
    const style = document.getElementById(id);
    if (!(style instanceof HTMLStyleElement)) throw Error("missing shared style");
    const consumer = document.createElement("style");
    consumer.id = "space-consumer-anchor";
    consumer.nonce = document.getElementById("antgo-config")?.nonce ?? "";
    consumer.textContent = '[data-antgo-prefix="owner-btn"]{outline-offset:5px}';
    style.after(consumer);
    const before = [...document.head.querySelectorAll("style")].map((node) => node.id);
    const original = HTMLStyleElement.prototype.remove;
    let thrown = false;
    HTMLStyleElement.prototype.remove = function () {
      original.call(this);
      if (this.id === id && !thrown) {
        thrown = true;
        throw Error("space last owner remove fault");
      }
    };
    let error = "";
    try {
      const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!url) throw Error("missing entry");
      const runtime = await import(url);
      runtime.destroy(document.getElementById("compact-owner"));
    } catch (caught) {
      error = String(caught);
    } finally {
      HTMLStyleElement.prototype.remove = original;
    }
    return {
      before,
      after: [...document.head.querySelectorAll("style")].map((node) => node.id),
      error,
    };
  }, id);
  expect(result.error).toContain("space last owner remove fault");
  expect(result.after).toEqual(result.before);
  await expect(page.locator(`#${id}`)).toHaveCount(1);
  await expect(page.locator("#compact-owner-a")).toHaveCSS("border-top-right-radius", "0px");
  await page.locator("#compact-owner-a").click();
  await expect(page.locator("#compact-owner-toggle")).toBeChecked();
  expect(errors).toEqual([]);
});
for (const fault of ["missing", "size", "orientation"] as const)
  test(`invalid compact layout capsule ${fault} rejects before replacing Regions`, async ({
    page,
  }) => {
    const errors = await open(page);
    const old = await page.locator("#space-cell-first-button").evaluate((node) => {
      (window as unknown as Record<string, unknown>).spaceOld = node;
      return node.textContent;
    });
    await page.route("**/actions/space-regions", async (route) => {
      const data = route.request().postDataJSON();
      if (fault === "missing") delete data.context.layouts["space-region-middle"];
      else data.context.layouts["space-region-middle"].compact[fault] = "invalid";
      await route.continue({ postData: JSON.stringify(data) });
    });
    const response = page.waitForResponse("**/actions/space-regions");
    await page.locator("#space-region-editor").fill("input");
    expect((await response).status()).toBe(400);
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    await expect(page.locator("#space-cell-first-button")).toHaveText(old ?? "");
    expect(
      await page
        .locator("#space-cell-first-button")
        .evaluate((node) => node === (window as unknown as Record<string, unknown>).spaceOld),
    ).toBe(true);
    await expect(page.locator("#space-region-editor")).toBeFocused();
  });

test("late shared-style insertion failure rolls back three Regions, focus and managed CSS", async ({
  page,
}) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const original = Element.prototype.append;
    let failed = false;
    (window as unknown as Record<string, unknown>).spaceAppendOriginal = original;
    Element.prototype.append = function (...nodes: (Node | string)[]): void {
      original.apply(this, nodes);
      if (
        !failed &&
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoSharedStyle &&
            node.textContent?.includes('data-antgo-prefix="regional-btn"'),
        )
      ) {
        failed = true;
        throw Error("space shared append fault");
      }
    };
    (window as unknown as Record<string, unknown>).spaceOldFirst =
      document.getElementById("space-cell-first-button");
  });
  await page.locator("#space-region-editor").fill("custom");
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  expect(
    await page
      .locator("#space-cell-first-button")
      .evaluate((node) => node === (window as unknown as Record<string, unknown>).spaceOldFirst),
  ).toBe(true);
  await expect(page.locator("#space-region-editor")).toBeFocused();
  expect(await sharedID(page, "regional-btn")).toBe("");
  await expect(page.locator("#space-cell-first-button")).toHaveAttribute(
    "data-antgo-compact-first",
    "true",
  );
  await page.evaluate(() => {
    Element.prototype.append = (window as unknown as Record<string, unknown>)
      .spaceAppendOriginal as typeof Element.prototype.append;
  });
});

test("mixed Go arguments and one opaque templ tail share the correct final cell context", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#compact-mixed-first")).toHaveAttribute(
    "data-antgo-compact-first",
    "true",
  );
  await expect(page.locator("#compact-mixed-first")).toHaveAttribute(
    "data-antgo-compact-last",
    "false",
  );
  await expect(page.locator("#compact-mixed-last")).toHaveAttribute(
    "data-antgo-compact-first",
    "false",
  );
  await expect(page.locator("#compact-mixed-last")).toHaveAttribute(
    "data-antgo-compact-last",
    "true",
  );
  const layout = await page.locator("#compact-mixed-tail").getAttribute("data-antgo-layout");
  expect(JSON.parse(layout ?? "").compact).toMatchObject({
    first: false,
    last: true,
    size: "small",
  });
  expect(errors).toEqual([]);
});
test("ordinary Addon public variable style stays above component variables after dynamic token updates", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["addon-priority-root", "addon-priority-brand"])
    await expect(page.locator(`#${id}`)).toHaveCSS("font-size", "30px");
  const variable = (scope: string, name: string) =>
    page.locator(`style[data-antgo-theme-style="${scope}"]`).evaluate((node, key) => {
      const rule = Array.from((node as HTMLStyleElement).sheet?.cssRules ?? []).find(
        (rule) =>
          rule instanceof CSSStyleRule &&
          rule.selectorText.includes("addon") &&
          rule.selectorText.includes("data-antgo-component"),
      );
      if (!(rule instanceof CSSStyleRule)) throw Error("missing live theme rule");
      return rule.style.getPropertyValue(key).trim();
    }, name);
  await page.locator("#addon-priority-change").click();
  await expect.poll(() => variable("addon-priority-default", "--ant-font-size")).toBe("22px");
  await page.locator("#addon-priority-brand-change").click();
  await expect
    .poll(() => variable("addon-priority-custom", "--brand-addon-font-size"))
    .toBe("22px");
  for (const id of ["addon-priority-root", "addon-priority-brand"])
    await expect(page.locator(`#${id}`)).toHaveCSS("font-size", "30px");
  expect(errors).toEqual([]);
});

test("Showcase Space applies custom spacing without replacing the buttons", async ({ page }) => {
  const healthy = await openComponent(page, "/components/space?example=space-demo-size");
  const sample = page.locator("#space-demo-size .demo-stage");
  const row = sample.locator("#space-size");
  const primary = row.getByRole("button", { name: "Primary" });
  const original = await primary.elementHandle();
  const slider = sample.getByRole("slider");
  await expect(slider).toBeHidden();
  await sample.getByText("customize", { exact: true }).click();
  await expect(slider).toBeVisible();
  await slider.press("ArrowRight");
  await expect(row).toHaveCSS("column-gap", "1px");
  await sample.getByText("large", { exact: true }).click();
  await expect(slider).toBeHidden();
  await expect(row).toHaveCSS("column-gap", "24px");
  expect(await primary.evaluate((node, before) => node === before, original)).toBe(true);
  await healthy();
});
