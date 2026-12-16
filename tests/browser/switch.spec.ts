import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  const response = await page.goto("/components/switch?csp=strict");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
const checked = (page: Page, id: string, value: boolean) =>
  expect(page.locator(`#${id}`)).toHaveAttribute("aria-checked", String(value));
function errors(page: Page) {
  const log: string[] = [];
  page.on("pageerror", (e) => log.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") log.push(m.text());
  });
  return log;
}

test("Switch SSR shows aliases, Loading, slots, inherited config and nonce styles without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/switch?csp=strict");
  await expect(page).toHaveTitle("Switch 开关 · AntGo UI");
  await checked(page, "switch-on", true);
  await checked(page, "switch-static", false);
  await checked(page, "switch-default-alias", false);
  await expect(page.locator("#switch-loading")).toBeDisabled();
  await expect(page.locator("#switch-inherited")).toBeDisabled();
  await expect(page.locator("#switch-override")).toBeEnabled();
  await expect(page.locator("#switch-override")).toHaveCSS("outline-offset", "5px");
  await expect(page.locator("#switch-on [data-antgo-semantic-part=content]")).toHaveCount(2);
  await expect(page.locator("#switch-model")).toHaveCSS("outline-offset", "0px");
  await context.close();
});

test("Switch arrows notify on the same value; clicks report proposed value while controlled UI stays owned", async ({
  page,
}) => {
  const log = errors(page);
  const calls: { path: string; checked: boolean; type: string; key: string }[] = [];
  page.on("request", (request) => {
    if (
      request.url().includes("/actions/switch-change") ||
      request.url().includes("/actions/switch-click")
    ) {
      const payload = request.postDataJSON().data;
      calls.push({
        path: new URL(request.url()).pathname,
        checked: payload.checked,
        type: payload.event.type,
        key: payload.event.key,
      });
    }
  });
  await open(page);
  const root = page.locator("#switch-static");
  await root.focus();
  await root.press("ArrowLeft");
  await expect.poll(() => calls.length).toBe(1);
  await root.press("ArrowRight");
  await expect.poll(() => calls.length).toBe(2);
  await root.press("ArrowRight");
  await expect.poll(() => calls.length).toBe(3);
  await checked(page, "switch-static", false);
  await root.click();
  await expect.poll(() => calls.length).toBe(5);
  expect(
    calls.map((c) => [c.path.endsWith("change") ? "change" : "click", c.checked, c.type, c.key]),
  ).toEqual([
    ["change", false, "keydown", "ArrowLeft"],
    ["change", true, "keydown", "ArrowRight"],
    ["change", true, "keydown", "ArrowRight"],
    ["change", true, "click", ""],
    ["click", true, "click", ""],
  ]);
  await checked(page, "switch-static", false);
  expect(log).toEqual([]);
});

test("Switch model mirrors, disabled conditions, native Space/Enter and focus/blur actions @smoke", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const root = page.locator("#switch-model");
  await root.focus();
  await root.press("Space");
  await checked(page, "switch-model", true);
  await checked(page, "switch-mirror", true);
  await root.press("Enter");
  await checked(page, "switch-mirror", false);
  await page.locator("#switch-toggle-disabled").click();
  await expect(root).toBeDisabled();
  await page.locator("#switch-toggle-disabled").click();
  await expect(root).toBeEnabled();
  await page.locator("#switch-focus").click();
  await expect(root).toBeFocused();
  await page.locator("#switch-blur").click();
  await expect(root).not.toBeFocused();
  await expect(page.locator("#switch-loading-override")).toBeDisabled();
  expect(log).toEqual([]);
});

test("Switch semantics merge provider and local styles, react to state and preserve both label classes under CSP", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const root = page.locator("#switch-override");
  await expect(root).toHaveCSS("direction", "rtl");
  await expect(root).toHaveCSS("outline-offset", "5px");
  for (const label of await root.locator("[data-antgo-semantic-part=content]").all()) {
    await expect(label).toHaveClass(/switch-provider-content switch-local-content/);
    await expect(label).toHaveCSS("font-weight", "600");
  }
  await expect(page.locator("#switch-model [data-antgo-semantic-part=indicator]")).toHaveCSS(
    "outline-color",
    "rgb(100, 116, 139)",
  );
  await page.locator("#switch-model").click();
  await expect(page.locator("#switch-model [data-antgo-semantic-part=indicator]")).toHaveCSS(
    "outline-color",
    "rgb(37, 99, 235)",
  );
  await page.locator("#switch-toggle-disabled").click();
  await expect(page.locator("#switch-model [data-antgo-semantic-part=indicator]")).toHaveCSS(
    "outline-color",
    "rgb(148, 163, 184)",
  );
  expect(await page.locator("[data-antgo-component=switcher][style]").count()).toBe(0);
  expect(
    await page
      .locator("style[data-antgo-component-style]")
      .evaluateAll((nodes) => nodes.every((node) => Boolean((node as HTMLStyleElement).nonce))),
  ).toBe(true);
  expect(log).toEqual([]);
});

test("Switch Form owns boolean fields, normalizes UI before reporting proposed values and resets mounted state", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#switch-form-enabled").click();
  await checked(page, "switch-form-enabled", true);
  await page.locator("#switch-form-normalized").click();
  await checked(page, "switch-form-normalized", false);
  await expect(page.locator("#switch-change")).toHaveValue(/"checked":true/);
  await page.locator("#switch-form-submit").click();
  await expect(page.locator("#switch-form-reply")).toHaveValue(
    '{"enabled":true,"normalized":false}',
  );
  await page.locator("#switch-form-reset").click();
  await checked(page, "switch-form-enabled", false);
  expect(log).toEqual([]);
});

async function replace(page: Page, mode: string) {
  const before = Number(await page.locator("#switch-editor").getAttribute("data-antgo-revision"));
  await page.locator("#switch-update").fill(mode);
  await expect(page.locator("#switch-editor")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
}
test("Switch Region preserves uncontrolled state, new controlled config wins, reset clears state and styles stay unique", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#switch-region-control").click();
  await checked(page, "switch-region-control", true);
  await replace(page, "next");
  await checked(page, "switch-region-control", true);
  await replace(page, "reset");
  await checked(page, "switch-region-control", false);
  await replace(page, "controlled");
  await checked(page, "switch-region-control", true);
  await expect(
    page.locator('style[data-antgo-component-style="switch-region-control"]'),
  ).toHaveCount(1);
  await expect(page.locator("#switch-region-control")).toHaveClass(/switch-region-provider/);
  await expect(page.locator("#switch-region-control")).toHaveCSS("outline-offset", "7px");
  expect(log).toEqual([]);
});

test("Switch semantic styles clean up and recover through external destroy/mount and commit rollback", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#switch-region-control").click();
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src);
    const root = document.getElementById("switch-region-control");
    runtime.destroy(root);
    if (document.querySelector('style[data-antgo-component-style="switch-region-control"]'))
      throw Error("style leaked");
    await runtime.mount(root);
  });
  await expect(page.locator("#switch-region-control")).toHaveCSS("outline-offset", "7px");
  await checked(page, "switch-region-control", false);
  await page.locator("#switch-region-control").click();
  await checked(page, "switch-region-control", true);
  await page.evaluate(() => {
    const original = HTMLHeadElement.prototype.append;
    HTMLHeadElement.prototype.append = function (...nodes: (Node | string)[]) {
      if (
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle === "switch-region-control",
        )
      ) {
        HTMLHeadElement.prototype.append = original;
        throw Error("switch stylesheet mount failure");
      }
      return original.apply(this, nodes);
    };
  });
  await page.locator("#switch-update").fill("rollback");
  await expect.poll(() => log.join(" ")).toContain("switch stylesheet mount failure");
  await checked(page, "switch-region-control", true);
  await expect(page.locator("#switch-region-control")).toHaveCSS("outline-offset", "7px");
  await replace(page, "after-rollback");
  await expect(
    page.locator('style[data-antgo-component-style="switch-region-control"]'),
  ).toHaveCount(1);
});

test("Switch geometry and static colors match pinned AntD across default, dark and compact variants", async ({
  page,
  context,
}) => {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.6.7");
  const result = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Switch,ConfigProvider,theme} from 'antd';
let root;globalThis.switchOracle=(mode)=>{root?.unmount();let holder=document.createElement('div');document.body.replaceChildren(holder);root=createRoot(holder);let items=[];for(const [id,checked,size,loading,disabled,labels]of [['off',false,undefined,false,false,true],['on',true,undefined,false,false,true],['small-off',false,'small',false,false,true],['small-on',true,'small',false,false,true],['loading',false,undefined,true,false,true],['small-loading',true,'small',true,false,true],['disabled-on',true,undefined,false,true,true],['disabled-off',false,undefined,false,true,true],['empty',false,undefined,false,false,false]]){items.push(React.createElement(Switch,{key:id,id:'native-'+id,checked,size,loading,disabled,checkedChildren:labels?'开启':undefined,unCheckedChildren:labels?'关闭':undefined}));}flushSync(()=>root.render(React.createElement(ConfigProvider,{theme:{algorithm:mode==='dark'?theme.darkAlgorithm:mode==='compact'?theme.compactAlgorithm:theme.defaultAlgorithm,token:{motion:false}}},items)));};`,
    },
    bundle: true,
    format: "iife",
    write: false,
  });
  const oracle = await context.newPage();
  await oracle.goto("about:blank");
  await oracle.evaluate(() => {
    document.documentElement.lang = "zh-CN";
  });
  await oracle.addScriptTag({ content: result.outputFiles[0]?.text ?? "" });
  const measure = (node: Element) => {
    const root = node as HTMLElement;
    const style = getComputedStyle(root);
    const handle = root.firstElementChild as HTMLElement;
    const hs = getComputedStyle(handle);
    const before = getComputedStyle(handle, "::before");
    const inner = root.children[1] as HTMLElement;
    const text = inner?.firstElementChild;
    const unchecked = inner?.children[1];
    const spinner = handle.querySelector<HTMLElement>("span");
    const sr = spinner?.getBoundingClientRect();
    const rr = root.getBoundingClientRect();
    return {
      width: root.getBoundingClientRect().width,
      height: root.getBoundingClientRect().height,
      background: style.backgroundColor,
      opacity: style.opacity,
      borderRadius: style.borderRadius,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      handleWidth: hs.width,
      handleHeight: hs.height,
      handleStart: hs.insetInlineStart,
      handleTop: hs.top,
      handleBackground: before.backgroundColor,
      handleRadius: before.borderRadius,
      handleShadow: before.boxShadow,
      innerStart: getComputedStyle(inner).paddingInlineStart,
      innerEnd: getComputedStyle(inner).paddingInlineEnd,
      textColor: text ? getComputedStyle(text).color : "",
      textLineHeight: text ? getComputedStyle(text).lineHeight : "",
      checkedMargins: text
        ? [getComputedStyle(text).marginInlineStart, getComputedStyle(text).marginInlineEnd]
        : [],
      uncheckedMargins: unchecked
        ? [
            getComputedStyle(unchecked).marginInlineStart,
            getComputedStyle(unchecked).marginInlineEnd,
          ]
        : [],
      pseudoStart: before.insetInlineStart,
      pseudoEnd: before.insetInlineEnd,
      outline: [style.outlineWidth, style.outlineStyle, style.outlineColor, style.outlineOffset],
      spinner:
        spinner && sr
          ? {
              fontSize: getComputedStyle(spinner).fontSize,
              color: getComputedStyle(spinner).color,
              verticalAlign: getComputedStyle(spinner).verticalAlign,
              width: sr.width,
              height: sr.height,
              x: sr.x - rr.x,
              y: sr.y - rr.y,
            }
          : null,
    };
  };
  await open(page);
  for (const mode of ["default", "dark", "compact"]) {
    await page.locator(`#switch-${mode}`).click();
    await page.mouse.move(0, 0);
    await oracle.evaluate(
      (mode) =>
        (globalThis as unknown as { switchOracle: (mode: string) => void }).switchOracle(mode),
      mode,
    );
    for (const target of [
      { page, ids: ["switch-loading", "switch-small-loading"] },
      { page: oracle, ids: ["native-loading", "native-small-loading"] },
    ]) {
      const animations = await target.page.evaluate(
        (ids) =>
          ids.flatMap((id) => {
            const spinner = document.getElementById(id)?.firstElementChild?.querySelector("span");
            if (!spinner) throw Error("missing spinner");
            return spinner.getAnimations({ subtree: true }).map((animation) => {
              animation.pause();
              animation.currentTime = 0;
              const timing = animation.effect?.getTiming();
              return { duration: timing?.duration, iterations: String(timing?.iterations) };
            });
          }),
        target.ids,
      );
      expect(animations).toEqual([
        { duration: 1000, iterations: "Infinity" },
        { duration: 1000, iterations: "Infinity" },
      ]);
    }
    for (const id of [
      "off",
      "on",
      "small-off",
      "small-on",
      "loading",
      "small-loading",
      "disabled-on",
      "disabled-off",
      "empty",
    ]) {
      const expected = await oracle.locator(`#native-${id}`).evaluate(measure);
      await expect
        .poll(() => page.locator(`#switch-${id}`).evaluate(measure), { message: `${mode}/${id}` })
        .toEqual(expected);
    }
    for (const id of ["off", "on", "small-off", "small-on"]) {
      const our = page.locator(`#switch-${id}`);
      const native = oracle.locator(`#native-${id}`);
      await our.hover();
      await native.hover();
      await expect
        .poll(() => our.evaluate(measure), { message: `${mode}/${id}/hover` })
        .toEqual(await native.evaluate(measure));
      await page.mouse.down();
      await oracle.mouse.down();
      await expect
        .poll(() => our.evaluate(measure), { message: `${mode}/${id}/active` })
        .toEqual(await native.evaluate(measure));
      await page.mouse.move(0, 0);
      await oracle.mouse.move(0, 0);
      await page.mouse.up();
      await oracle.mouse.up();
      await page.keyboard.press("Tab");
      await oracle.keyboard.press("Tab");
      await our.focus();
      await native.focus();
      await expect
        .poll(() => our.evaluate(measure), { message: `${mode}/${id}/focus` })
        .toEqual(await native.evaluate(measure));
      await our.blur();
      await native.blur();
    }
  }
  await oracle.close();
});

test("Switch wave uses the actual border color and has an isolated nonce style namespace", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  await page.locator("#switch-model").click();
  await expect(page.locator('#switch-model > [data-antgo-part="switch-wave"]')).toHaveCSS(
    "color",
    "rgb(231, 76, 60)",
  );
  await expect(page.locator('[id="switch-model:wave"]')).toHaveCSS("outline-offset", "6px");
  expect(
    await page
      .locator("[id]")
      .evaluateAll((nodes) => new Set(nodes.map((node) => node.id)).size === nodes.length),
  ).toBe(true);
  await expect(page.locator('#switch-model > [data-antgo-part="switch-wave"]')).toHaveCount(0);
  expect(log).toEqual([]);
});

test("Switch root semantic declarations override hover, checked and pressed library styles", async ({
  page,
}) => {
  const log = errors(page);
  await open(page);
  const root = page.locator('[id="switch-model:wave"]');
  await root.hover();
  await expect(root).toHaveCSS("background-color", "rgb(35, 120, 4)");
  await root.click();
  await expect(root).toHaveAttribute("aria-checked", "true");
  await expect(root).toHaveCSS("background-color", "rgb(35, 120, 4)");
  await page.mouse.down();
  await expect(root).toHaveCSS("background-color", "rgb(35, 120, 4)");
  await page.mouse.move(0, 0);
  await page.mouse.up();
  expect(log).toEqual([]);
});

for (const mode of ["reduced", "motion-false"]) {
  test(`Switch ${mode} removes control transitions while preserving pinned loading and wave animation`, async ({
    page,
  }) => {
    const log = errors(page);
    if (mode === "reduced") await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    if (mode === "motion-false") await page.locator("#switch-no-motion").click();
    const styles = await page.locator("#switch-on").evaluate((root) => {
      const parts = [
        root,
        root.firstElementChild,
        root.children[1],
        root.querySelector('[data-antgo-part="switch-checked"]'),
        root.querySelector('[data-antgo-part="switch-unchecked"]'),
      ];
      return parts
        .map((part) => {
          if (!part) throw Error("missing motion part");
          const style = getComputedStyle(part);
          return { property: style.transitionProperty, duration: style.transitionDuration };
        })
        .concat([
          {
            property: getComputedStyle(root.firstElementChild as Element, "::before")
              .transitionProperty,
            duration: getComputedStyle(root.firstElementChild as Element, "::before")
              .transitionDuration,
          },
        ]);
    });
    expect(
      styles.every((style) =>
        style.duration.split(",").every((duration) => duration.trim() === "0s"),
      ),
    ).toBe(true);
    if (mode === "reduced") expect(styles.every((style) => style.property === "none")).toBe(true);
    const timing = await page
      .locator('#switch-loading [data-antgo-part="switch-loading"]')
      .evaluate((spinner) =>
        spinner.getAnimations().map((animation) => ({
          duration: animation.effect?.getTiming().duration,
          iterations: String(animation.effect?.getTiming().iterations),
        })),
      );
    expect(timing).toEqual([{ duration: 1000, iterations: "Infinity" }]);
    await page.locator("#switch-off").click();
    const wave = page.locator('#switch-off > [data-antgo-part="switch-wave"]');
    await expect(wave).toHaveCount(1);
    expect(
      await wave.evaluate((node) =>
        node
          .getAnimations()
          .map((animation) => animation.effect?.getTiming().duration)
          .sort((a, b) => Number(a) - Number(b)),
      ),
    ).toEqual([400, 2000]);
    await expect(wave).toHaveCount(0);
    expect(log).toEqual([]);
  });
}
