import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = {
  id: string;
  component: "affix" | "button" | "anchor" | "divider" | "textarea";
  style: Record<string, string>;
  providerStyle?: Record<string, string>;
  styles?: Record<string, Record<string, string>>;
  providerStyles?: Record<string, Record<string, string>>;
};
const profiles = (
  JSON.parse(
    readFileSync(
      path.resolve(__dirname, "../../internal/docsite/demos/style-precision.json"),
      "utf8",
    ),
  ) as { profiles: Profile[] }
).profiles;
const hostCSS =
  'html:root{font:16px "Times New Roman";color:#000}body{margin:0}#precision-region{font:inherit;color:inherit}';
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.6.7");
  expect(require("react/package.json").version).toBe("19.2.5");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Affix, Button, ConfigProvider, Divider, Input } from 'antd';
const h=React.createElement;
let root;
const css=(value={})=>Object.fromEntries(Object.keys(value).sort().map(name=>[name.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),value[name]]));
const slots=(value={})=>Object.fromEntries(Object.keys(value).sort().map(part=>[part,css(value[part])]));
globalThis.stylePrecisionNative=(p,disabled=false)=>{
 root?.unmount();
 document.documentElement.lang='en';
 const holder=document.createElement('div');document.body.replaceChildren(holder);root=createRoot(holder);
 const style=css({height:'40px',margin:'0px',padding:'0px',position:'absolute',top:'200.03125px',width:'280px',...p.style});
 const defaults={style:css(p.providerStyle),styles:slots(p.providerStyles)};
 let control;
 const props={id:'precision-root',style,styles:slots(p.styles)};
 if(p.component==='affix')control=h(Affix,{id:'precision-root',style,offsetBottom:0,target:()=>document.getElementById('precision-target')},h('span',{id:'precision-child',style:{display:'block',height:'40px'}},'Threshold boundary'));
 else if(p.component==='divider')control=h(Divider,props,'Precision');
 else if(p.component==='textarea')control=h(Input.TextArea,{...props,value:'Precision',autoSize:false,disabled});
 else control=h(Button,{...props,icon:'i',...(p.component==='anchor'?{href:'#precision-destination'}:{})},'Precision');
 let providerKey=p.component;
 if(providerKey==='anchor')providerKey='button';
 if(providerKey==='textarea')providerKey='textArea';
 const provider={theme:{cssVar:{prefix:'ant',key:'style-precision'}},[providerKey]:defaults};
 const target=h('div',{id:'precision-target',style:{position:'relative',marginTop:'70.49px',width:'360px',height:'240px',padding:'0px',border:'0px',overflow:'auto',boxSizing:'content-box'}},h('div',{id:'precision-region'},control));
 const host=h('main',{id:'precision-host',style:{fontFamily:'monospace',fontSize:'18px',lineHeight:2,boxSizing:'content-box'}},target);
 flushSync(()=>root.render(h(ConfigProvider,provider,host)));
};`,
    },
    bundle: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  }).then((result) => {
    const output = result.outputFiles[0]?.text;
    if (!output) throw Error("missing pinned native style precision bundle");
    return output;
  });
  return bundle;
}
function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  return errors;
}
async function open(page: Page, profile: Profile) {
  const errors = health(page);
  const response = await page.goto(
    `/configuration/style-precision?profile=${profile.id}&csp=strict`,
  );
  if (!response) throw Error("missing style precision HTTP response");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  expect(await page.title()).toContain("Style");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const html = await response.text();
  const ssr = html.match(
    /<style\b(?=[^>]*\bdata-antgo-component-style="precision-root")[^>]*>([\s\S]*?)<\/style>/,
  );
  if (!ssr) throw Error("missing SSR root declarations");
  expect(ssr[1]).toContain(`top:${profile.style.top};`);
  await stable(page);
  return errors;
}
async function native(page: Page, profile: Profile, disabled = false) {
  await page.goto("about:blank");
  await page.addStyleTag({ content: hostCSS });
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ profile, disabled }) =>
      (
        globalThis as unknown as { stylePrecisionNative: (p: Profile, disabled: boolean) => void }
      ).stylePrecisionNative(profile, disabled),
    { profile, disabled },
  );
  await stable(page);
}
async function stable(page: Page) {
  await page.evaluate(async () => {
    const root = document.getElementById("precision-root");
    if (!root) throw Error("missing precision root");
    let previous = "";
    let unchanged = 0;
    const history: string[] = [];
    for (let frame = 0; frame < 40; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const current = JSON.stringify(
        [root, ...root.children].map((node) => {
          const rect = node.getBoundingClientRect();
          return [rect.x, rect.y, rect.width, rect.height, getComputedStyle(node).position];
        }),
      );
      unchanged = current === previous ? unchanged + 1 : 0;
      previous = current;
      history.push(current);
      const transitioning = root
        .getAnimations({ subtree: true })
        .some(
          (animation) =>
            animation.playState === "running" &&
            animation.effect !== null &&
            Number.isFinite(animation.effect.getTiming().iterations),
        );
      if (frame >= 4 && unchanged >= 3 && !transitioning) return;
    }
    throw Error(`precision geometry did not settle: ${history.slice(-4).join(" | ")}`);
  });
}
async function rootRect(page: Page) {
  return page.locator("#precision-root").evaluate((node) => {
    const r = node.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      left: r.left,
      width: r.width,
      height: r.height,
    };
  });
}
async function view(page: Page, component: Profile["component"]) {
  return page.evaluate((component) => {
    const root = document.getElementById("precision-root");
    if (!root) throw Error("missing precision root");
    const css = (node: Element, pseudo: string | null = null) => {
      const style = getComputedStyle(node, pseudo);
      return Object.fromEntries(
        Array.from(style)
          .filter((name) => !name.startsWith("--"))
          .map((name) => [name, style.getPropertyValue(name)]),
      );
    };
    const snapshot = (node: Element | null) => {
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return {
        rect: {
          x: r.x,
          y: r.y,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          left: r.left,
          width: r.width,
          height: r.height,
        },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
      };
    };
    const parts: Record<string, Element | null> = { root };
    if (component === "affix") {
      parts.fixed = root.lastElementChild;
      parts.child = document.getElementById("precision-child");
      parts.placeholder = root.querySelector(":scope > [aria-hidden=true]");
    } else if (component === "divider") {
      parts.start = root.querySelector(":scope > .ant-divider-rail-start");
      parts.content = root.querySelector(":scope > .ant-divider-inner-text");
      parts.end = root.querySelector(":scope > .ant-divider-rail-end");
    } else if (component !== "textarea") {
      parts.icon = root.querySelector(":scope > .ant-btn-icon");
      parts.content = root.querySelector(":scope > span:not(.ant-btn-icon)");
      if (!parts.icon || !parts.content) throw Error("missing Button icon/content nodes");
    }
    return Object.fromEntries(Object.entries(parts).map(([part, node]) => [part, snapshot(node)]));
  }, component);
}
async function owners(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]")]
      .filter((node) => {
        const owner = node.dataset.antgoComponentStyle;
        return owner === "precision-root" || owner?.startsWith("precision-root:");
      })
      .map((node) => ({
        id: node.id,
        owner: node.dataset.antgoComponentStyle,
        text: node.textContent,
        rules: [...(node.sheet?.cssRules ?? [])].map((rule) => rule.cssText),
        nonce: node.nonce,
        ready: node.sheet !== null,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
}
async function uniqueOwner(page: Page, component: Profile["component"]) {
  await expect(page.locator('style[data-antgo-component-style="precision-root"]')).toHaveCount(1);
  const captured = await owners(page);
  const hasGeometryOwner = component === "affix" || component === "textarea";
  expect(captured).toHaveLength(hasGeometryOwner ? 2 : 1);
  if (component === "textarea")
    await expect(
      page.locator('style[data-antgo-component-style="precision-root:motion:textarea-measure"]'),
    ).toHaveCount(1);
  expect(captured.every((owner) => owner.ready && owner.nonce.length > 0)).toBe(true);
  await expect(page.locator("[style]")).toHaveCount(0);
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await Promise.all([stable(page), stable(oracle)]);
  expect(await view(page, profile.component), label).toEqual(await view(oracle, profile.component));
  if (profile.component === "textarea") {
    await expect(page.locator("#precision-root")).toHaveJSProperty("tagName", "TEXTAREA");
    await expect(page.locator("#precision-root")).toHaveValue("Precision");
    await expect(oracle.locator("#precision-root")).toHaveValue("Precision");
  }
  await uniqueOwner(page, profile.component);
}
async function refresh(page: Page, profile: Profile, revision: number) {
  const response = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/actions/style-precision-refresh/${profile.id}` &&
      response.request().method() === "POST",
  );
  await page.locator("#precision-refresh").click();
  expect((await response).status()).toBe(200);
  await expect(page.locator("#precision-region")).toHaveAttribute(
    "data-antgo-revision",
    String(revision),
  );
  await stable(page);
}
function profile(id: string) {
  const input = profiles.find((input) => input.id === id);
  if (!input) throw Error(`missing independent style precision profile ${id}`);
  return input;
}

for (const input of profiles) {
  test(`ordered style keeps native source precision through SSR, mount and HTTP refresh: ${input.id}`, {
    tag: input.id === "affix-original" ? "@chromium-quantization" : [],
  }, async ({ page, context, browser }) => {
    const errors = await open(page, input);
    const oracle = await context.newPage();
    const nativeErrors = health(oracle);
    await native(oracle, input);
    await compare(page, oracle, input, "mounted native precision");
    if (input.id === "affix-original") {
      expect((await rootRect(page)).bottom).toBe(310.515625);
      await expect(page.locator("#precision-root > [data-antgo-affix-placeholder]")).toHaveCount(1);
      await expect(page.locator("#precision-root-fixed")).toHaveCSS("position", "fixed");
    }
    const viewport = page.viewportSize();
    if (!viewport) throw Error("precision audit requires an explicit viewport");
    const noJSContext = await browser.newContext({ javaScriptEnabled: false, viewport });
    try {
      const noJS = await noJSContext.newPage();
      const noJSErrors = health(noJS);
      const response = await noJS.goto(page.url());
      expect(response?.status()).toBe(200);
      await expect(noJS.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
      // Empty longhands are CSR operations. The existing no-JS contract retains
      // raw declarations; its exact root geometry must still keep the input top.
      expect(await rootRect(noJS)).toEqual(await rootRect(oracle));
      await expect(noJS.locator("[style]")).toHaveCount(0);
      const raw = await noJS
        .locator('style[data-antgo-component-style="precision-root"]')
        .textContent();
      expect(raw).toContain(`top:${input.style.top};`);
      if (input.component === "affix")
        await expect(noJS.locator("#precision-root > [data-antgo-affix-placeholder]")).toHaveCount(
          0,
        );
      expect(noJSErrors).toEqual([]);
    } finally {
      await noJSContext.close();
    }
    const initial = await view(page, input.component);
    const initialOwners = await owners(page);
    await refresh(page, input, 2);
    await compare(page, oracle, input, "HTTP replacement precision");
    expect(await view(page, input.component)).toEqual(initial);
    expect(await owners(page)).toEqual(initialOwners);
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}

test("equal CSSOM serialization does not collapse distinct native Affix and TextArea geometry", {
  tag: "@chromium-quantization",
}, async ({ page, context }) => {
  const oracle = await context.newPage();
  const nativeErrors = health(oracle);
  for (const component of ["affix", "textarea"] as const) {
    const records = [];
    for (const id of [`${component}-original`, `${component}-collision`]) {
      const input = profile(id);
      const errors = await open(page, input);
      await native(oracle, input);
      await compare(page, oracle, input, id);
      const serializedNative = await oracle
        .locator("#precision-root")
        .evaluate((node) => (node as HTMLElement).style.cssText);
      const serializedGo = await page.evaluate(() => {
        const node = document.querySelector<HTMLStyleElement>(
          'style[data-antgo-component-style="precision-root"]',
        );
        if (!node?.sheet) throw Error("missing live ordered root sheet");
        const rule = [...node.sheet.cssRules].find(
          (rule) => rule instanceof CSSStyleRule && rule.style.position === "absolute",
        );
        if (!(rule instanceof CSSStyleRule)) throw Error("missing ordered absolute root rule");
        return rule.style.cssText;
      });
      expect(errors).toEqual([]);
      records.push({
        native: serializedNative,
        go: serializedGo,
        rect: await rootRect(page),
        nativeRect: await rootRect(oracle),
      });
    }
    expect(records).toHaveLength(2);
    const [original, collision] = records;
    if (!original || !collision) throw Error("missing precision collision pair");
    expect(original.native).toBe(collision.native);
    expect(original.go).toBe(collision.go);
    if (component === "affix") expect(original.rect.bottom).toBe(310.515625);
    expect(original.rect).toEqual(original.nativeRect);
    expect(collision.rect).toEqual(collision.nativeRect);
    expect(original.rect.bottom).not.toBe(collision.rect.bottom);
  }
  expect(nativeErrors).toEqual([]);
  await oracle.close();
});

test("public destroy and repeated mount keep exact ordered styles for all consumers", async ({
  page,
  context,
}) => {
  const oracle = await context.newPage();
  for (const id of [
    "affix-original",
    "button-original",
    "anchor-original",
    "divider-original",
    "textarea-original",
    "textarea-collision",
  ]) {
    const input = profile(id);
    const errors = await open(page, input);
    await native(oracle, input);
    const before = await view(page, input.component);
    await page.evaluate(async () => {
      const root = document.getElementById("precision-root");
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      if (!root || !script) throw Error("missing precision root/runtime");
      const runtime = (await import(script.src)) as {
        destroy: (root: ParentNode) => void;
        mount: (root: ParentNode) => Promise<void>;
      };
      runtime.destroy(root);
      if (document.querySelector('style[data-antgo-component-style="precision-root"]'))
        throw Error("destroy left the ordered stylesheet connected");
      await runtime.mount(root);
      await runtime.mount(root);
    });
    await compare(page, oracle, input, "public remount precision");
    expect(await view(page, input.component)).toEqual(before);
    expect(errors).toEqual([]);
  }
  await oracle.close();
});

for (const injected of [
  { id: "button-original", method: "setProperty" },
  { id: "affix-original", method: "insertRule" },
] as const) {
  test(`failed live CSSOM ${injected.method} restores old DOM, exact geometry and one owner`, async ({
    page,
    context,
  }) => {
    const input = profile(injected.id);
    const errors = await open(page, input);
    const oracle = await context.newPage();
    await native(oracle, input);
    await compare(page, oracle, input, "before injected CSSOM failure");
    const before = await view(page, input.component);
    const beforeOwners = await owners(page);
    await page.evaluate(
      ({ method, top }) => {
        const root = document.getElementById("precision-root");
        if (!root) throw Error("missing precision root for injection");
        const state = globalThis as unknown as {
          precisionOldRoot: HTMLElement;
          precisionInjected: number;
        };
        state.precisionOldRoot = root;
        state.precisionInjected = 0;
        if (method === "setProperty") {
          const original = CSSStyleDeclaration.prototype.setProperty;
          CSSStyleDeclaration.prototype.setProperty = function (
            ...args: Parameters<CSSStyleDeclaration["setProperty"]>
          ) {
            const owner = this.parentRule?.parentStyleSheet?.ownerNode;
            if (
              args[0] === "top" &&
              args[1] === top &&
              owner instanceof HTMLStyleElement &&
              owner.dataset.antgoComponentStyle === "precision-root"
            ) {
              CSSStyleDeclaration.prototype.setProperty = original;
              state.precisionInjected++;
              throw Error("injected ordered style setProperty failure");
            }
            return original.apply(this, args);
          };
        } else {
          const original = CSSStyleSheet.prototype.insertRule;
          CSSStyleSheet.prototype.insertRule = function (
            ...args: Parameters<CSSStyleSheet["insertRule"]>
          ) {
            const owner = this.ownerNode;
            if (
              owner instanceof HTMLStyleElement &&
              owner.dataset.antgoComponentStyle === "precision-root" &&
              args[0].includes("precision-root")
            ) {
              CSSStyleSheet.prototype.insertRule = original;
              state.precisionInjected++;
              throw Error("injected ordered style insertRule failure");
            }
            return original.apply(this, args);
          };
        }
      },
      { method: injected.method, top: input.style.top },
    );
    const response = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `/actions/style-precision-refresh/${input.id}`,
    );
    await page.locator("#precision-refresh").click();
    expect((await response).status()).toBe(200);
    const marker = `injected ordered style ${injected.method} failure`;
    await expect.poll(() => errors.join(" ")).toContain(marker);
    await expect(page.locator("#precision-region")).toHaveAttribute("data-antgo-revision", "1");
    await stable(page);
    expect(
      await page.evaluate(() => {
        const state = globalThis as unknown as {
          precisionOldRoot: HTMLElement;
          precisionInjected: number;
        };
        return {
          sameRoot: document.getElementById("precision-root") === state.precisionOldRoot,
          injected: state.precisionInjected,
        };
      }),
    ).toEqual({ sameRoot: true, injected: 1 });
    expect(await view(page, input.component)).toEqual(before);
    expect(await owners(page)).toEqual(beforeOwners);
    await compare(page, oracle, input, "failed transaction restored native precision");
    await refresh(page, input, 2);
    await compare(page, oracle, input, "successful retry precision");
    expect(
      await page.evaluate(
        () =>
          document.getElementById("precision-root") !==
          (globalThis as unknown as { precisionOldRoot: HTMLElement }).precisionOldRoot,
      ),
    ).toBe(true);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((error) => error.includes(marker))).toBe(true);
    await oracle.close();
  });
}

test("HTTP updates preserve the distinction between equal serialized CSS values", {
  tag: "@chromium-quantization",
}, async ({ page, context }) => {
  const oracle = await context.newPage();
  for (const component of ["affix", "textarea"] as const) {
    const original = profile(`${component}-original`),
      collision = profile(`${component}-collision`);
    const errors = await open(page, original);
    await native(oracle, original);
    await compare(page, oracle, original, "original before update");
    const first = await rootRect(page);
    const response = page.waitForResponse(
      (r) => new URL(r.url()).pathname === `/actions/style-precision-switch/${original.id}`,
    );
    await page.locator("#precision-switch").click();
    expect((await response).status()).toBe(200);
    await expect(page.locator("#precision-region")).toHaveAttribute("data-antgo-revision", "2");
    await native(oracle, collision);
    await compare(page, oracle, collision, "same identity updated raw source");
    expect(await rootRect(page)).not.toEqual(first);
    await refresh(page, original, 3);
    await native(oracle, original);
    await compare(page, oracle, original, "same identity restored original raw source");
    expect(await rootRect(page)).toEqual(first);
    expect(errors).toEqual([]);
  }
  await oracle.close();
});

test("TextArea failed mutable rule update restores the same exact source frontier", async ({
  page,
  context,
}) => {
  const input = profile("textarea-original");
  const errors = await open(page, input);
  const oracle = await context.newPage();
  await native(oracle, input);
  const before = await view(page, input.component),
    beforeOwners = await owners(page);
  await page.evaluate(() => {
    const root = document.getElementById("precision-root");
    if (!root) throw Error("missing mutable precision root");
    const state = globalThis as unknown as {
      precisionMutableRoot: Element;
      precisionMutableFaults: number;
    };
    state.precisionMutableRoot = root;
    state.precisionMutableFaults = 0;
    const set = CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty = function (
      ...args: Parameters<CSSStyleDeclaration["setProperty"]>
    ) {
      const owner = this.parentRule?.parentStyleSheet?.ownerNode;
      if (
        args[0] === "top" &&
        args[1] === "200.03125px" &&
        owner instanceof HTMLStyleElement &&
        owner.dataset.antgoComponentStyle === "precision-root"
      ) {
        // Fail after a real live raw-source write. The materializer may replay
        // directly from an empty rule, so an earlier "initial" priming value is
        // not part of this fault's contract.
        set.apply(this, args);
        state.precisionMutableFaults++;
        CSSStyleDeclaration.prototype.setProperty = set;
        throw Error("injected mutable ordered rule failure");
      }
      return set.apply(this, args);
    };
  });
  await page.locator("#precision-toggle").click();
  await expect.poll(() => errors.join(" ")).toContain("injected mutable ordered rule failure");
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { precisionMutableFaults: number }).precisionMutableFaults,
    ),
  ).toBe(1);
  await stable(page);
  await expect(page.locator("#precision-root")).toBeEnabled();
  expect(
    await page.evaluate(
      () =>
        document.getElementById("precision-root") ===
        (globalThis as unknown as { precisionMutableRoot: Element }).precisionMutableRoot,
    ),
  ).toBe(true);
  expect(await view(page, input.component)).toEqual(before);
  expect(await owners(page)).toEqual(beforeOwners);
  await compare(page, oracle, input, "same owner recovered previous raw plan after failed write");
  await page.locator("#precision-toggle").click();
  await expect(page.locator("#precision-root")).toBeDisabled();
  await native(oracle, input, true);
  await compare(page, oracle, input, "successful mutable update");
  await page.locator("#precision-toggle").click();
  await expect(page.locator("#precision-root")).toBeEnabled();
  await native(oracle, input);
  await compare(page, oracle, input, "mutable frontier returned to original");
  expect(errors.every((e) => e.includes("injected mutable ordered rule failure"))).toBe(true);
  await oracle.close();
});
