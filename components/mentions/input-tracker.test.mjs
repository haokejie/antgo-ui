import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast"),
  { build } = require("esbuild");
let core, react;
const previous = Object.getOwnPropertyDescriptor(globalThis, "HTMLTextAreaElement");
class TextArea extends EventTarget {
  constructor(value = "") {
    super();
    this._value = value;
    this.nodeName = "TEXTAREA";
    this.type = "textarea";
  }
  get value() {
    return this._value;
  }
  set value(next) {
    this._value = String(next);
  }
}
const edit = (node, next) =>
  Object.getOwnPropertyDescriptor(TextArea.prototype, "value").set.call(node, next);
function declaration(file, name) {
  let result;
  function visit(node) {
    if (node.name?.getText(file) === name && ts.isFunctionDeclaration(node))
      result = node.getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(result, `missing actual function ${name}`);
  return result;
}
before(async () => {
  globalThis.HTMLTextAreaElement = TextArea;
  const text = await readFile(new URL("./client.ts", import.meta.url), "utf8"),
    file = ts.createSourceFile("client.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS),
    handlers = [];
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(file) === "input.addEventListener" &&
      ["input", "compositionstart", "compositionend"].includes(node.arguments[0]?.text)
    )
      handlers.push(node.getText(file));
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.equal(handlers.length, 3);
  const result = await build({
    stdin: {
      contents: `
        import {rootClasses} from "./logic";
        import {exceedCount} from "../../internal/browser/shared/input-count";
        import {ownNativeInputValue} from "../../internal/browser/shared/native-input-value";
        ${declaration(file, "trackTextareaValue")}
        export {trackTextareaValue, rootClasses};
        export function connect(input, valueTracker, setValue) {
          const owner = new AbortController(), c = {}, pending = [];
          const context = { events: { afterCommit: fn => pending.push(fn) } };
          const run = fn => {
            fn();
            for (const publish of pending.splice(0)) publish();
          };
          let composing = false, compositionInput, disposed = false;
          ${declaration(file, "changeText")}
          ${handlers.join(";\n")};
          return () => {
            disposed = true;
            owner.abort();
          };
        }
      `,
      resolveDir: new URL(".", import.meta.url).pathname,
      loader: "ts",
    },
    nodePaths: [new URL("../../tools/web/node_modules", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  core = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
  const reactText = await readFile(
    new URL(
      "../../tools/web/node_modules/react-dom/cjs/react-dom-client.development.js",
      import.meta.url,
    ),
    "utf8",
  );
  const source = ts.createSourceFile(
    "react.js",
    reactText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const oracle = await build({
    stdin: {
      contents: `const checkFormFieldValueStringCoercion=()=>{};${["isCheckable", "trackValueOnNode", "updateValueIfChanged"].map((name) => declaration(source, name)).join("\n")}export {trackValueOnNode,updateValueIfChanged};`,
      loader: "js",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  react = await import(
    `data:text/javascript;base64,${Buffer.from(oracle.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  if (previous) Object.defineProperty(globalThis, "HTMLTextAreaElement", previous);
  else delete globalThis.HTMLTextAreaElement;
});
test("Actual Mentions input listener matches React's native textarea frontier for multiline and programmatic values", () => {
  const node = new TextArea("@alice "),
    native = new TextArea("@alice "),
    tracker = core.trackTextareaValue(node),
    changes = [],
    expected = [];
  native._valueTracker = react.trackValueOnNode(native, "value", native.value);
  const stop = core.connect(node, tracker, (value) => changes.push(value));
  const input = () => {
    node.dispatchEvent(new Event("input"));
    if (react.updateValueIfChanged(native)) expected.push(native.value);
  };
  edit(node, "one\ntwo\nthree\nfour");
  edit(native, node.value);
  for (let i = 0; i < 7; i++) input();
  assert.deepEqual(changes, [node.value]);
  assert.deepEqual(changes, expected);
  node.value = "programmatic";
  native.value = "programmatic";
  input();
  assert.deepEqual(changes, expected);
  edit(node, "edited");
  edit(native, "edited");
  input();
  assert.deepEqual(changes, expected);
  assert.equal(changes.length, 2);
  const saved = tracker.snapshot();
  tracker.sync();
  tracker.restore(saved);
  assert.equal(tracker.hasChanged(), false);
  assert.throws(() => tracker.restore(null), /frontier/);
  stop();
  tracker.dispose();
  native._valueTracker.stopTracking();
  assert.equal(Object.hasOwn(node, "value"), false);
});
test("TextArea compositionend still forwards explicit same-value proposals", () => {
  const node = new TextArea("same"),
    tracker = core.trackTextareaValue(node),
    changes = [],
    stop = core.connect(node, tracker, (value) => changes.push(value));
  node.dispatchEvent(new Event("compositionend"));
  node.dispatchEvent(new Event("compositionend"));
  assert.deepEqual(changes, ["same", "same"]);
  node.dispatchEvent(new Event("input"));
  assert.equal(changes.length, 2);
  stop();
  tracker.dispose();
});
test("Mentions preserves the composed text only for the synchronous final input", async () => {
  const node = new TextArea(),
    tracker = core.trackTextareaValue(node),
    changes = [],
    stop = core.connect(node, tracker, (value) => {
      changes.push(value);
      node.value = value.trim();
    });
  const compose = (value) => {
    node.dispatchEvent(new Event("compositionstart"));
    edit(node, value);
    node.dispatchEvent(new Event("compositionend"));
  };
  compose(" 一 ");
  assert.equal(node.value, "一");
  node.dispatchEvent(new Event("input"));
  assert.deepEqual(changes, [" 一 ", " 一 "]);
  compose(" 二 ");
  await Promise.resolve();
  node.dispatchEvent(new Event("input"));
  assert.deepEqual(changes, [" 一 ", " 一 ", " 二 "]);
  edit(node, "三");
  node.dispatchEvent(new Event("input"));
  assert.deepEqual(changes, [" 一 ", " 一 ", " 二 ", "三"]);
  stop();
  tracker.dispose();
});
test("Only the unwrapped Mentions root receives native focused class", () => {
  const config = {
      allowClear: false,
      hashClass: "",
      callerClass: "",
      rootClass: "",
      size: "",
      rtl: false,
      status: "",
      variant: "outlined",
    },
    semantic = { key: "", classNames: {}, styles: [] };
  assert.match(
    core.rootClasses("ant-mentions", config, semantic, false, true),
    /(?:^| )ant-mentions-focused(?: |$)/,
  );
  for (const clear of [false, true]) {
    const result = core.rootClasses(
      "ant-mentions",
      { ...config, allowClear: clear },
      semantic,
      false,
      true,
      "outlined",
      "",
      true,
    );
    assert.doesNotMatch(result, /ant-mentions(?:-affix-wrapper)?-focused/);
  }
});
