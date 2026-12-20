import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

const colors = [
  "default",
  "primary",
  "danger",
  "blue",
  "purple",
  "cyan",
  "green",
  "magenta",
  "pink",
  "red",
  "orange",
  "yellow",
  "volcano",
  "geekblue",
  "gold",
  "lime",
];
const variants = ["solid", "outlined", "dashed", "filled", "text", "link"];
const properties = [
  "display",
  "position",
  "box-sizing",
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-top-width",
  "border-top-style",
  "border-top-left-radius",
  "box-shadow",
  "outline-style",
  "outline-width",
  "outline-offset",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "height",
  "width",
  "padding-top",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "gap",
  "text-align",
  "white-space",
  "opacity",
  "cursor",
  "flex-direction",
  "transition-property",
  "transition-duration",
  "transition-timing-function",
  "transition-delay",
];
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Button, ConfigProvider, theme } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
let root;
globalThis.buttonStyleOracle = ({ colors, variants, mode = 'default' }) => {
  root?.unmount();
  const holder = document.createElement('div');
  holder.style.display = 'flex';
  holder.style.flexWrap = 'wrap';
  document.body.replaceChildren(holder);
  root = createRoot(holder);
  const items = [];
  for (const color of colors) for (const variant of variants) {
    const id = 'btn77-' + color + '-' + variant;
    items.push(React.createElement(Button, { id, key: id, color, variant }, variant));
  }
  for (const [id, props, label] of [
    ['small', { size: 'small' }, 'Small'], ['large', { size: 'large' }, 'Large'],
    ['round', { shape: 'round' }, 'Round'], ['circle', { shape: 'circle', icon: React.createElement(SearchOutlined) }, undefined],
    ['icon-only', { icon: React.createElement(SearchOutlined) }, undefined],
    ['icon-end', { icon: React.createElement(SearchOutlined), iconPlacement: 'end' }, 'Search'],
    ['disabled', { disabled: true }, 'Disabled'], ['ghost', { type: 'primary', ghost: true }, 'Ghost'],
  ]) {
    const button = React.createElement(Button, { ...props, key: id, id: 'btn77-' + id }, label);
    items.push(id === 'ghost' ? React.createElement('div', { key: id }, button) : button);
  }
  const algorithms = { default: theme.defaultAlgorithm, dark: theme.darkAlgorithm, compact: theme.compactAlgorithm, 'dark-compact': [theme.darkAlgorithm, theme.compactAlgorithm], custom: theme.defaultAlgorithm, rtl: theme.defaultAlgorithm };
  const algorithm = algorithms[mode];
  if (!algorithm) throw Error('unknown Button oracle mode: ' + mode);
  const custom = mode === 'custom' ? {
    token: { colorPrimary: '#8752b8', controlHeight: 36 },
    components: { Button: { defaultBg: '#fff9e6', defaultColor: '#4a3610', defaultHoverBg: '#fff1bd', borderColorDisabled: '#93866c', onlyIconSize: 20, onlyIconSizeSM: 18, onlyIconSizeLG: 24, paddingInline: 20, iconGap: 12 } },
  } : {};
  flushSync(() => root.render(React.createElement(ConfigProvider, { direction: mode === 'rtl' ? 'rtl' : undefined, theme: { algorithm, ...custom } }, items)));
};`,
    },
    bundle: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  }).then((result) => {
    const output = result.outputFiles[0]?.text;
    if (!output) throw Error("missing pinned Button oracle bundle");
    return output;
  });
  return bundle;
}
async function oracle(page: Page, mode = "default") {
  await page.goto("about:blank");
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ colors, variants, mode }) =>
      (
        globalThis as unknown as {
          buttonStyleOracle: (input: {
            colors: string[];
            variants: string[];
            mode: string;
          }) => void;
        }
      ).buttonStyleOracle({ colors, variants, mode }),
    { colors, variants, mode },
  );
}
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/button?audit=appearance&csp=strict");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.getByRole("heading", { name: "Button 按钮", exact: true })).toHaveCount(1);
  return errors;
}
async function measure(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((node, properties) => {
    for (const animation of node.getAnimations()) {
      if (animation instanceof CSSTransition) animation.finish();
    }
    const css = getComputedStyle(node);
    return Object.fromEntries(properties.map((name) => [name, css.getPropertyValue(name)]));
  }, properties);
}
for (let batch = 0; batch < 4; batch++) {
  test(`Button fixed native colors and all six variants: batch ${batch + 1}`, async ({
    page,
    context,
  }) => {
    const errors = await open(page);
    const native = await context.newPage();
    await oracle(native);
    for (const color of colors.slice(batch * 4, batch * 4 + 4)) {
      for (const variant of variants) {
        const id = `btn77-${color}-${variant}`;
        await test.step(id, async () => {
          expect(await measure(page, id)).toEqual(await measure(native, id));
        });
      }
    }
    expect(errors).toEqual([]);
    await native.close();
  });
}
for (const variant of variants) {
  test(`Button ${variant} hover and pressed colors match native for every color`, async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    const errors = await open(page);
    const native = await context.newPage();
    await oracle(native);
    for (const color of colors) {
      const id = `btn77-${color}-${variant}`;
      await test.step(id, async () => {
        await page.locator(`#${id}`).hover();
        await native.locator(`#${id}`).hover();
        expect(await measure(page, id)).toEqual(await measure(native, id));
        await page.mouse.down();
        await native.mouse.down();
        expect(await measure(page, id)).toEqual(await measure(native, id));
        await page.mouse.up();
        await native.mouse.up();
      });
    }
    expect(errors).toEqual([]);
    await native.close();
  });
}
test("Button sizes, shape, disabled, ghost and keyboard focus match native", async ({
  page,
  context,
}) => {
  const errors = await open(page);
  const native = await context.newPage();
  await oracle(native);
  for (const suffix of [
    "small",
    "large",
    "round",
    "circle",
    "icon-only",
    "icon-end",
    "disabled",
    "ghost",
  ]) {
    const id = `btn77-${suffix}`;
    expect(await measure(page, id)).toEqual(await measure(native, id));
  }
  for (const target of [page, native]) {
    await target.keyboard.press("Tab");
    await target.locator("#btn77-primary-solid").focus();
  }
  expect(await measure(page, "btn77-primary-solid")).toEqual(
    await measure(native, "btn77-primary-solid"),
  );
  expect(errors).toEqual([]);
  await native.close();
});

test("Button content and pseudo elements retain native box models under Divider", async ({
  page,
}) => {
  const errors = await open(page);
  const boxes = await page.locator("#btn77-default-outlined").evaluate((root) => {
    const content = root.querySelector('[data-antgo-button-part="content"]');
    if (!content) throw Error("missing Button content");
    return [getComputedStyle(content), getComputedStyle(content, "::before")].map(
      (css) => css.boxSizing,
    );
  });
  expect(boxes).toEqual(["content-box", "content-box"]);
  await page.goto("/components/divider?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#divider-theme-dark")).toHaveCSS("line-height", "normal");
  expect(errors).toEqual([]);
});

for (const mode of ["dark", "compact", "dark-compact", "custom", "rtl"]) {
  test(`Button ${mode} scoped colors and geometry match fixed native`, async ({
    page,
    context,
  }) => {
    const errors = await open(page);
    const native = await context.newPage();
    await oracle(native, mode);
    for (const color of ["default", "primary", "danger", "blue"]) {
      for (const variant of variants) {
        expect(await measure(page, `theme77-${mode}-${color}-${variant}`)).toEqual(
          await measure(native, `btn77-${color}-${variant}`),
        );
      }
    }
    expect(errors).toEqual([]);
    await native.close();
  });
}

test("custom Button palette keeps its light surface inside a dark document", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const errors = await open(page);
  await expect(page.locator(".docs-site")).toHaveClass(/docs-dark/);
  await expect(page.locator("#button-appearance-panel-custom")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(page.locator("#theme77-custom-default-filled")).toHaveCSS(
    "color",
    "rgb(74, 54, 16)",
  );
  expect(errors).toEqual([]);
});

test("Button reduced-motion rules apply equally to root and its pseudo elements", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = await open(page);
  const native = await context.newPage();
  await native.emulateMedia({ reducedMotion: "reduce" });
  await oracle(native);
  expect(await measure(page, "btn77-primary-solid")).toEqual(
    await measure(native, "btn77-primary-solid"),
  );
  for (const pseudo of ["::before", "::after"]) {
    const actual = await page.locator("#btn77-primary-solid").evaluate((root, pseudo) => {
      const css = getComputedStyle(root, pseudo);
      return [css.transitionProperty, css.animationName];
    }, pseudo);
    const expected = await native.locator("#btn77-primary-solid").evaluate((root, pseudo) => {
      const css = getComputedStyle(root, pseudo);
      return [css.transitionProperty, css.animationName];
    }, pseudo);
    expect(actual).toEqual(expected);
  }
  expect(errors).toEqual([]);
  await native.close();
});
