import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const directory = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(directory, "../.."),
  require = createRequire(import.meta.url);
const fixture = `<!doctype html><html><body>
<button id="outside">Outside</button>
<section id="a" tabindex="-1"><button disabled>Disabled</button><button style="display:none">Hidden</button><div tabindex="">Empty tabindex</div><input id="a-negative" tabindex="-1"><button id="a-first">First</button><a href="#target">Link</a><div contenteditable="true">Editable</div><button id="a-last">Last</button></section>
<section id="b" tabindex="-1"><input id="b-first"><button id="b-last">Last</button></section>
<section id="c" tabindex="0"><button id="c-first">First</button></section>
<div id="ignored"><button id="ignored-child">Ignored</button></div><div id="hook-holder"></div>
</body></html>`;
async function bundle(contents) {
  return (
    await build({
      absWorkingDir: root,
      stdin: { contents, resolveDir: root },
      bundle: true,
      write: false,
      format: "iife",
      logLevel: "silent",
      define: { "process.env.NODE_ENV": '"production"' },
      nodePaths: [path.join(directory, "node_modules")],
    })
  ).outputFiles[0].text;
}

test("focus lock matches fixed rc-util nodes, Tab memory, top lock and ignore lifecycle", async () => {
  assert.equal(require("@rc-component/util/package.json").version, "1.14.0");
  const [actualBundle, nativeBundle] = await Promise.all([
    bundle(`import{registerFocusLock}from'./internal/browser/shared/focus-lock.ts';
const controls=new Map();window.lockTest={register(id,enabled){controls.set(id,registerFocusLock(document.getElementById(id),{enabled}));},sync(id,value){controls.get(id).sync(value);},ignore(id,target){controls.get(id).ignoreElement(document.getElementById(target));},dispose(id){controls.get(id).dispose();},checkpoint(id){window.undoLock=controls.get(id).checkpoint();},duplicate(id){registerFocusLock(document.getElementById(id),{enabled:true});}};`),
    bundle(`import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{useLockFocus}from'@rc-component/util/es/Dom/focus';
const controls=new Map(),items=[];const root=createRoot(document.getElementById('hook-holder'));let serial=0;
function Lock({id,enabled}){const[value,setValue]=React.useState(enabled);const[ignore]=useLockFocus(value,()=>document.getElementById(id));controls.set(id,{sync:value=>flushSync(()=>setValue(value)),ignore});return null;}
const render=()=>flushSync(()=>root.render(React.createElement(React.Fragment,null,...items.map(item=>React.createElement(Lock,{...item,key:item.key})))));
window.lockTest={register(id,enabled){items.push({id,enabled,key:++serial});render();},sync(id,value){controls.get(id).sync(value);},ignore(id,target){controls.get(id).ignore(document.getElementById(target));},dispose(id){const index=items.findIndex(item=>item.id===id);if(index>=0)items.splice(index,1);render();}};`),
  ]);
  // A standalone DOM primitive needs real focus and Tab navigation. Use the
  // repository's pinned headless Playwright for two isolated oracle pages;
  // no application server, logged-in browser or generated asset is involved.
  const browser = await chromium.launch(),
    context = await browser.newContext(),
    actual = await context.newPage(),
    native = await context.newPage(),
    errors = [],
    trace = [];
  for (const [name, page] of [
    ["actual", actual],
    ["native", native],
  ])
    page.on("pageerror", (error) => errors.push({ name, message: error.message }));
  try {
    for (const [page, script] of [
      [actual, actualBundle],
      [native, nativeBundle],
    ]) {
      await page.setContent(fixture);
      await page.addScriptTag({ content: script });
    }
    const settle = (page) =>
      page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    const operation = (page, method, ...args) =>
      page.evaluate(({ method, args }) => window.lockTest[method](...args), { method, args });
    const focus = (page, id) => page.evaluate((id) => document.getElementById(id).focus(), id);
    const step = async (name, action, expected) => {
      for (const page of [actual, native]) {
        await action(page);
        await settle(page);
      }
      const states = await Promise.all(
        [actual, native].map((page) => page.evaluate(() => document.activeElement?.id)),
      );
      trace.push({ name, actual: states[0], native: states[1] });
      assert.equal(states[0], states[1], name);
      assert.equal(states[1], expected, `${name}: native contract`);
    };
    await step(
      "initial lock skips disabled, hidden, empty and negative tabindex",
      (p) => operation(p, "register", "a", true),
      "a-first",
    );
    await step("inside focus is remembered", (p) => focus(p, "a-last"), "a-last");
    await step("outside focus returns to last", (p) => focus(p, "outside"), "a-last");
    await step(
      "forward Tab remembers first without preventing default",
      (p) => p.keyboard.press("Tab"),
      "a-first",
    );
    await step("backward Tab remembers last", (p) => p.keyboard.press("Shift+Tab"), "a-last");
    await step(
      "negative tabindex can be focused inside the lock",
      (p) => focus(p, "a-negative"),
      "a-negative",
    );
    await step(
      "negative tabindex is not a return candidate",
      (p) => focus(p, "outside"),
      "a-first",
    );
    await step(
      "nested lock becomes the only effective top",
      (p) => operation(p, "register", "b", true),
      "b-first",
    );
    await step(
      "same enabled state does not promote older lock",
      async (p) => {
        await operation(p, "sync", "a", true);
        await focus(p, "a-last");
      },
      "b-first",
    );
    await step(
      "ignored subtree can receive focus",
      async (p) => {
        await operation(p, "ignore", "b", "ignored");
        await focus(p, "ignored-child");
      },
      "ignored-child",
    );
    await step("ignore does not cover unrelated nodes", (p) => focus(p, "outside"), "b-first");
    await step(
      "one ignored element replaces the previous mapping",
      async (p) => {
        await operation(p, "ignore", "b", "outside");
        await focus(p, "outside");
      },
      "outside",
    );
    await step(
      "replaced ignored subtree is locked again",
      (p) => focus(p, "ignored-child"),
      "b-first",
    );
    await step(
      "unlock clears last focus before older lock resumes",
      async (p) => {
        await operation(p, "sync", "b", false);
        await focus(p, "outside");
      },
      "a-first",
    );
    await step("re-enabled lock owns top", (p) => operation(p, "sync", "b", true), "b-first");
    await step(
      "dispose clears last focus",
      async (p) => {
        await operation(p, "dispose", "b");
        await focus(p, "outside");
      },
      "a-first",
    );
    await step(
      "final dispose removes global focus listeners",
      async (p) => {
        await operation(p, "dispose", "a");
        await focus(p, "outside");
      },
      "outside",
    );
    await step(
      "focusable lock root is itself the first candidate",
      (p) => operation(p, "register", "c", true),
      "c",
    );
    await step(
      "focusable root disposal releases focus",
      async (p) => {
        await operation(p, "dispose", "c");
        await focus(p, "outside");
      },
      "outside",
    );
    await step(
      "disabled registration does not capture focus",
      (p) => operation(p, "register", "a", false),
      "outside",
    );
    await step(
      "ignore can be prepared while disabled",
      async (p) => {
        await operation(p, "ignore", "a", "ignored");
        await focus(p, "ignored-child");
        await operation(p, "sync", "a", true);
      },
      "ignored-child",
    );
    await step(
      "prepared ignored registration still locks other nodes",
      (p) => focus(p, "outside"),
      "a-first",
    );
    for (const page of [actual, native]) await operation(page, "dispose", "a");

    const checkpoint = await actual.evaluate(() => {
      const api = window.lockTest;
      api.register("a", true);
      api.register("b", true);
      api.ignore("b", "ignored");
      document.getElementById("b-last").focus();
      api.checkpoint("a");
      const original = window.undoLock;
      api.sync("b", false);
      api.sync("a", false);
      api.sync("b", true);
      api.sync("a", true);
      api.ignore("b", "outside");
      api.register("c", true);
      api.dispose("c");
      original();
      document.getElementById("ignored-child").focus();
      const ignored = document.activeElement.id;
      document.getElementById("outside").focus();
      const remembered = document.activeElement.id;
      let duplicate;
      try {
        api.duplicate("a");
      } catch (error) {
        duplicate = error.message;
      }
      api.dispose("a");
      const previous = document.getElementById("a"),
        replacement = previous.cloneNode(true);
      previous.replaceWith(replacement);
      api.register("a", true);
      original();
      document.getElementById("outside").focus();
      const replacementFocus = document.activeElement.id;
      api.dispose("a");
      api.dispose("b");
      document.getElementById("outside").focus();
      return {
        ignored,
        remembered,
        duplicate,
        replacementFocus,
        released: document.activeElement.id,
        replaced: previous !== replacement,
      };
    });
    assert.deepEqual(checkpoint, {
      ignored: "ignored-child",
      remembered: "b-last",
      duplicate: "focus-lock: duplicate controller",
      replacementFocus: "a-first",
      released: "outside",
      replaced: true,
    });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ trace, checkpoint }));
  } finally {
    await browser.close();
  }
});
