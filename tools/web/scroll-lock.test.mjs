import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/portal/package.json").version, "2.2.1");
assert.equal(require("@rc-component/util/package.json").version, "1.14.0");
const directory = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(directory, "../..");
async function bundle(contents) {
  return (
    await build({
      absWorkingDir: root,
      stdin: { contents, resolveDir: root },
      bundle: true,
      write: false,
      format: "iife",
      logLevel: "silent",
      nodePaths: [path.join(directory, "node_modules")],
      define: { "process.env.NODE_ENV": '"production"' },
    })
  ).outputFiles[0].text;
}
const actualBundle = await bundle(
  `import{ownScrollLock}from'./internal/browser/shared/scroll-lock.ts';const controls=new Map(),checkpoints=new Map();window.scrollTest={register(id,enabled){controls.set(id,ownScrollLock(document.getElementById(id),enabled));},sync(id,value){controls.get(id).sync(value);},dispose(id){controls.get(id).dispose();controls.delete(id);},checkpoint(id){checkpoints.set(id,controls.get(id).checkpoint());},undo(id){checkpoints.get(id)();},duplicate(id){ownScrollLock(document.getElementById(id),true);}};`,
);
const nativeBundle = await bundle(
  `import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import useScrollLocker from'@rc-component/portal/es/useScrollLocker';const controls=new Map(),items=[];let serial=0;const root=createRoot(document.getElementById('hooks'));function Lock({id,enabled}){const[value,setValue]=React.useState(enabled);useScrollLocker(value);controls.set(id,value=>flushSync(()=>setValue(value)));return null;}const render=()=>flushSync(()=>root.render(React.createElement(React.Fragment,null,...items.map(item=>React.createElement(Lock,{...item,key:item.key})))));window.scrollTest={register(id,enabled){items.push({id,enabled,key:++serial});render();},sync(id,value){controls.get(id)(value);},dispose(id){items.splice(items.findIndex(item=>item.id===id),1);render();controls.delete(id);}};`,
);
function fixture(css, strict = false) {
  return `<!doctype html><html><head>${strict ? '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; script-src &#39;nonce-scroll-test&#39;; style-src &#39;nonce-scroll-test&#39;; style-src-attr &#39;none&#39;">' : ""}<style nonce="scroll-test">body{margin:0}${css}</style><script nonce="scroll-test" id="antgo-config" type="application/json">{}</script></head><body><div id="owner-a"></div><div id="owner-b"></div><div id="hooks"></div><div id="filler"></div></body></html>`;
}
async function mount(page, script, css, strict = false) {
  await page.route("https://scroll-lock.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: fixture(css, strict) }),
  );
  await page.goto("https://scroll-lock.test/fixture");
  await page.evaluate((script) => {
    window.scrollCSP = [];
    document.addEventListener("securitypolicyviolation", (event) =>
      window.scrollCSP.push(event.violatedDirective),
    );
    const node = document.createElement("script");
    node.nonce = document.getElementById("antgo-config").nonce;
    node.textContent = script;
    document.head.append(node);
    node.remove();
  }, script);
}
const operation = (page, method, ...args) =>
  page.evaluate(({ method, args }) => window.scrollTest[method](...args), { method, args });
async function snapshot(page) {
  return page.evaluate(() => {
    const locks = [];
    for (const node of document.querySelectorAll("head style"))
      for (const rule of node.sheet.cssRules)
        if (rule instanceof CSSStyleRule && rule.selectorText === "html body")
          locks.push({
            selector: rule.selectorText,
            overflowY: rule.style.getPropertyValue("overflow-y"),
            width: rule.style.getPropertyValue("width"),
          });
    const style = getComputedStyle(document.body),
      rect = document.body.getBoundingClientRect();
    return {
      locks,
      overflowY: style.overflowY,
      width: rect.width,
      scrollHeight: document.body.scrollHeight,
      viewport: innerWidth,
      clientWidth: document.body.clientWidth,
    };
  });
}

test("scroll lock matches real native hook rules, scrollbar measurement and independent nested releases", async () => {
  // Native useScrollLocker has no nonce parameter. Compare its real rules in
  // ordinary DOM pages, then validate the SDK's nonce contract separately.
  // Browser plugin is unavailable; use pinned headless Playwright without App.
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] }),
    context = await browser.newContext({ viewport: { width: 800, height: 600 } }),
    errors = [],
    trace = [];
  try {
    for (const css of [
      "#filler{height:200px}",
      "body{width:calc(100% - 40px)}#filler{height:1200px}",
      "body{width:calc(100% - 40px);scrollbar-width:auto}body::-webkit-scrollbar{width:17px;height:19px}#filler{height:1200px}",
      "body{width:calc(100% - 40px);scrollbar-width:thin}#filler{height:1200px}",
      "body{width:calc(100% - 40px);scrollbar-width:none}#filler{height:1200px}",
    ]) {
      const actual = await context.newPage(),
        native = await context.newPage();
      for (const page of [actual, native])
        page.on("pageerror", (error) => errors.push(error.message));
      await mount(actual, actualBundle, css);
      await mount(native, nativeBundle, css);
      const compare = async (label, method, ...args) => {
        if (method) for (const page of [actual, native]) await operation(page, method, ...args);
        const a = await snapshot(actual),
          n = await snapshot(native);
        assert.deepEqual(a, n, label);
        trace.push({ css, label, value: a });
      };
      await compare("initial unlocked DOM");
      await compare("inactive registration", "register", "owner-a", false);
      await compare("first lock", "sync", "owner-a", true);
      await compare("nested lock", "register", "owner-b", true);
      await compare("releasing first leaves second effective", "sync", "owner-a", false);
      await compare("same true does not regenerate native lock", "sync", "owner-b", true);
      await compare("disposing inactive first preserves second", "dispose", "owner-a");
      await compare("final dispose releases body", "dispose", "owner-b");
      assert.equal((await snapshot(actual)).locks.length, 0);
      await actual.close();
      await native.close();
    }
    assert.ok(
      trace.some((row) =>
        row.value.locks.some(
          (rule) => Number(/calc\(100% - ([\d.]+)px\)/.exec(rule.width)?.[1]) > 0,
        ),
      ),
      "a real nonzero scrollbar was measured",
    );
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(trace));
  } finally {
    await browser.close();
  }
});

test("scroll lock keeps nonce CSS, restores checkpoints and refuses stale owner reuse", async () => {
  const browser = await chromium.launch(),
    page = await browser.newPage({ viewport: { width: 800, height: 600 } }),
    native = await browser.newPage({ viewport: { width: 800, height: 600 } }),
    errors = [];
  for (const target of [page, native])
    target.on("pageerror", (error) => errors.push(error.message));
  const css =
    "body{width:calc(100% - 40px)}body::-webkit-scrollbar{width:17px;height:19px}#filler{height:1200px}";
  const pair = async (method, ...args) => {
    for (const target of [page, native]) await operation(target, method, ...args);
  };
  const compare = async () => assert.deepEqual(await snapshot(page), await snapshot(native));
  const ownedRule = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll("style[data-antgo-component-style]")].find(
          (node) => node.dataset.antgoComponentStyle === "owner-a:layout:scroll-lock",
        )?.textContent,
    );
  try {
    await mount(page, actualBundle, css, true);
    await mount(native, nativeBundle, css);
    await pair("register", "owner-a", true);
    await pair("register", "owner-b", true);
    const before = await snapshot(page),
      originalRule = await ownedRule();
    assert.equal(before.locks.length, 2);
    await compare();
    await operation(page, "checkpoint", "owner-a");
    await pair("sync", "owner-a", false);
    assert.equal((await snapshot(page)).locks.length, 1);
    await operation(page, "undo", "owner-a");
    // Native removeCSS/updateCSS also appends the reactivated owner's rule.
    // Compare that actual sequence, while preserving the checkpoint's own CSS.
    await operation(native, "sync", "owner-a", true);
    await compare();
    assert.equal(await ownedRule(), originalRule);
    await pair("dispose", "owner-a");
    await pair("register", "owner-a", false);
    const replacement = await snapshot(page);
    await operation(page, "undo", "owner-a");
    assert.deepEqual(
      await snapshot(page),
      replacement,
      "disposed checkpoint cannot touch the replacement instance",
    );
    await compare();
    await operation(page, "checkpoint", "owner-a");
    await pair("sync", "owner-a", true);
    assert.equal((await snapshot(page)).locks.length, 2);
    await operation(page, "undo", "owner-a");
    await operation(native, "sync", "owner-a", false);
    await compare();
    assert.deepEqual(await snapshot(page), replacement);
    const duplicate = await page.evaluate(() => {
      try {
        window.scrollTest.duplicate("owner-b");
      } catch (error) {
        return error.message;
      }
    });
    assert.equal(duplicate, "scroll-lock: duplicate owner");
    const healthy = await page.evaluate(() => ({
      csp: window.scrollCSP,
      inline: document.querySelectorAll("[style]").length,
      measures: document.querySelectorAll("[data-antgo-scrollbar-measure]").length,
      sheets: [...document.querySelectorAll("style[data-antgo-component-style]")].map((node) => ({
        nonce: node.nonce,
        ready: !!node.sheet,
        connected: node.isConnected,
      })),
    }));
    assert.deepEqual(healthy, {
      csp: [],
      inline: 0,
      measures: 0,
      sheets: [{ nonce: "scroll-test", ready: true, connected: true }],
    });
    await pair("dispose", "owner-a");
    await pair("dispose", "owner-b");
    await compare();
    assert.equal((await snapshot(page)).locks.length, 0);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ before, replacement, healthy }));
  } finally {
    await browser.close();
  }
});
