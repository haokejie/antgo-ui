import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("@rc-component/input/package.json").version).toBe("1.4.2");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Input} from 'antd';
const h=React.createElement;
globalThis.inputComposition81={changes:[],mount(initial,bound){
 function Demo(){
  const [value,setValue]=React.useState(initial);
  const onChange=e=>{globalThis.inputComposition81.changes.push(e.target.value);if(bound)setValue(e.target.value)};
  return h(React.Fragment,null,h(Input,{id:'native-input',...(bound?{value,count:{show:true,max:5,strategy:v=>Array.from(v).length}}:{defaultValue:initial}),onChange}),bound?h(Input,{id:'native-mirror',value,readOnly:true}):null);
 }
 const root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(Demo)));
}};`,
    },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing native composition oracle");
    return code;
  });
  return bundle;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}
async function compositionSequence(page: Page, id: string, mirrorId: string | null) {
  return page.locator(`#${id}`).evaluate((node, mirrorId) => {
    if (!(node instanceof HTMLInputElement)) throw Error("missing native input");
    const mirror = mirrorId === null ? null : document.getElementById(mirrorId);
    if (mirrorId !== null && !(mirror instanceof HTMLInputElement))
      throw Error("missing model mirror");
    node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!setter) throw Error("missing browser value setter");
    setter.call(node, "文B");
    node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "文B" }));
    const afterEnd = {
      value: node.value,
      mirror: mirror instanceof HTMLInputElement ? mirror.value : null,
    };
    // Keep the real compositionend -> input order in one job; an unrelated HTTP
    // response must not be inserted between these two browser events by a test.
    node.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: "文B",
        isComposing: false,
      }),
    );
    return { afterEnd, afterInput: node.value };
  }, mirrorId);
}
for (const bound of [false, true]) {
  test(`Input unclipped composition end preserves the native edit until one input commit: ${bound ? "bound" : "uncontrolled"}`, async ({
    page,
    context,
  }) => {
    const errors: string[] = [],
      changes: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, errors));
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/actions/input-audit-change")
        changes.push(request.postDataJSON().data.value);
    });
    await page.goto(
      bound
        ? "/components/input?csp=strict&fixtures=1"
        : "/components/input?csp=strict&events-audit=bare-keyboard-order",
    );
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const id = bound ? "input-count-codepoints" : "native-input";
    const initial = await page.locator(`#${id}`).inputValue();
    const oracle = await context.newPage();
    const nativeErrors: string[] = [];
    oracle.on("pageerror", (error) => nativeErrors.push(error.message));
    oracle.on("console", (message) => recordConsoleError(message, nativeErrors));
    await oracle.setContent(
      '<!doctype html><html lang="en"><head><title>Input composition</title></head><body><div id="holder"></div></body></html>',
    );
    await oracle.addScriptTag({ content: await nativeBundle() });
    await oracle.evaluate(
      ({ initial, bound }) => {
        (
          globalThis as unknown as {
            inputComposition81: { mount(initial: string, bound: boolean): void };
          }
        ).inputComposition81.mount(initial, bound);
      },
      { initial, bound },
    );
    await page.locator(`#${id}`).focus();
    await oracle.locator("#native-input").focus();
    await settle(page);
    await settle(oracle);
    // Read the intermediate DOM inside the event job, then commit exactly once.
    const nativeSequence = await compositionSequence(
      oracle,
      "native-input",
      bound ? "native-mirror" : null,
    );
    const actualSequence = await compositionSequence(
      page,
      id,
      bound ? "input-count-graphemes" : null,
    );
    expect(nativeSequence).toEqual({
      afterEnd: { value: "文B", mirror: bound ? initial : null },
      afterInput: "文B",
    });
    expect(actualSequence).toEqual(nativeSequence);
    await settle(page);
    await settle(oracle);
    await expect(page.locator(`#${id}`)).toHaveValue("文B");
    await expect(oracle.locator("#native-input")).toHaveValue("文B");
    expect(
      await oracle.evaluate(
        () =>
          (globalThis as unknown as { inputComposition81: { changes: string[] } })
            .inputComposition81.changes,
      ),
    ).toEqual(["文B"]);
    if (bound) {
      await expect(page.locator("#input-count-graphemes")).toHaveValue("文B");
      await expect(oracle.locator("#native-mirror")).toHaveValue("文B");
      expect(changes).toEqual([]);
    } else await expect.poll(() => changes).toEqual(["文B"]);
    for (const [surface, target] of [
      [page, id],
      [oracle, "native-input"],
    ] as const)
      await surface.locator(`#${target}`).dispatchEvent("compositionend", { data: "文B" });
    await settle(page);
    await settle(oracle);
    expect(changes).toEqual(bound ? [] : ["文B"]);
    expect(
      await oracle.evaluate(
        () =>
          (globalThis as unknown as { inputComposition81: { changes: string[] } })
            .inputComposition81.changes,
      ),
    ).toEqual(["文B"]);
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}
