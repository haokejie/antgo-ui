import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  antd = path.dirname(require.resolve("antd/package.json"));
assert.equal(require("antd/package.json").version, "6.6.7");
const bundle = await build({
  absWorkingDir: root,
  stdin: {
    contents: `export * from './components/typography/copy-source.ts';
export {copiedText,prepareSSR} from './components/typography/logic.ts';
export {computedValue} from './internal/browser/shared/computed.ts';`,
    sourcefile: "typography-copy-contract.ts",
    resolveDir: root,
  },
  bundle: true,
  format: "esm",
  target: "es2022",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);
const source = { url: "/copy-text", headers: { "X-Copy": "exact" }, withCredentials: false };
const config = () => ({
  kind: "text",
  children: api.computedValue(["child", null, 0, false]),
  nodes: [],
  semantics: [{ key: "static", classNames: {}, styles: [{ part: "root", properties: {} }] }],
  copy: { text: api.computedValue(undefined), source, format: "text/plain", titles: [] },
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
const event = () => ({ preventDefault() {}, stopPropagation() {} });

// Execute the actual client click listener without constructing unrelated
// typography DOM. The independent oracle below executes the untouched CJS hook.
const clientFile = ts.createSourceFile(
  "client.ts",
  readFileSync(path.join(root, "components/typography/client.ts"), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const listeners = [];
function visit(node) {
  if (
    ts.isCallExpression(node) &&
    node.expression.getText(clientFile) === "copyButton?.addEventListener" &&
    node.arguments[0]?.text === "click"
  )
    listeners.push(node.arguments[1]);
  ts.forEachChild(node, visit);
}
visit(clientFile);
assert.equal(listeners.length, 1);
const clickCode = ts.transpileModule(`const click = ${listeners[0].getText(clientFile)};`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
function client(c = config()) {
  const abort = new AbortController(),
    clips = [],
    notifications = [],
    errors = [],
    timers = [];
  const scope = {
    c,
    owner: { signal: abort.signal },
    copyTasks: new Set(),
    loading: false,
    copied: false,
    copiedText: api.copiedText,
    copyTextSource: api.copyTextSource,
    finishStoppedNativeEvent() {},
    report: (fn) => fn(),
    transact: (fn) => fn(),
    copy: async (text, options) => {
      clips.push({ text, options });
      return false;
    },
    startCopyTimer: (ms) => timers.push(ms),
    copyButton: {},
    domSnapshot: () => ({}),
    context: {
      report: (error) => errors.push(error),
      events: { emit: (...args) => notifications.push(args) },
    },
    source: {},
  };
  c.copy.onCopy = {};
  const click = new Function("scope", `with(scope){${clickCode}return click;}`)(scope);
  return { scope, abort, clips, notifications, errors, timers, click };
}

function original(text, children) {
  const clips = [],
    notifications = [],
    timers = [],
    state = { copied: false, loading: false };
  const filename = path.join(antd, "lib/typography/hooks/useCopyClick.js"),
    mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  mod.require = (name) => {
    if (name === "react")
      return {
        useState: () => [
          false,
          (value) => {
            state.loading = value;
          },
        ],
      };
    if (name === "@rc-component/util")
      return {
        useEvent: (fn) => fn,
        useDelayState: () => [
          false,
          (value, delay) => {
            if (typeof delay === "object") timers.push(delay.ms);
            else state.copied = value;
          },
        ],
      };
    if (name === "../../_util/copy")
      return async (text, options) => {
        clips.push({ text, options });
        return false;
      };
    return Module.prototype.require.call(mod, name);
  };
  mod._compile(readFileSync(filename, "utf8"), filename);
  const hook = mod.exports.default({
    children,
    copyConfig: { text, format: "text/plain", onCopy: (event) => notifications.push(event) },
  });
  return { hook, state, clips, notifications, timers };
}

test("CopyText POST has only explicit HTTP options, string response and no SSR request", async (t) => {
  const calls = [];
  let result = "remote";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(result));
  });
  for (const withCredentials of [false, true]) {
    const abort = new AbortController(),
      input = { ...source, withCredentials };
    assert.equal(await api.copyTextSource(input, abort.signal), "remote");
    const call = calls.at(-1);
    assert.equal(call.url, source.url);
    assert.deepEqual(call.options, {
      method: "POST",
      headers: source.headers,
      credentials: withCredentials ? "include" : "same-origin",
      signal: abort.signal,
    });
    assert.equal(Object.hasOwn(call.options, "body"), false);
  }
  result = "";
  assert.equal(await api.copyTextSource(source, new AbortController().signal), "");
  result = { text: "not a string response" };
  await assert.rejects(api.copyTextSource(source, new AbortController().signal), /JSON string/);
  result = undefined;
  await assert.rejects(api.copyTextSource(source, new AbortController().signal), SyntaxError);
  const count = calls.length;
  api.prepareSSR({ owner: "copy-source-owner", config: config() });
  assert.equal(calls.length, count);
  for (const url of [
    "",
    "relative",
    "//example.com/copy",
    "javascript:bad",
    "https://user@example.com/copy",
    "/bad%zz",
    "/bad\\path",
    " /copy",
  ])
    assert.throws(() => api.validateCopyTextSource({ ...source, url }));
  for (const headers of [
    { "bad header": "value" },
    { Valid: "value\r\ninjected" },
    { Valid: "\u0100" },
  ])
    assert.throws(() => api.validateCopyTextSource({ ...source, headers }));
  assert.doesNotThrow(() => api.validateCopySource(config().copy));
  assert.throws(
    () => api.validateCopySource({ ...config().copy, text: api.computedValue("") }),
    /exclusive/,
  );
  assert.throws(
    () => api.validateCopySource({ ...config().copy, expression: { op: "value" } }),
    /exclusive/,
  );
});

test("actual Copy click keeps native concurrent completion, empty fallback and false clipboard result", async (t) => {
  const requests = [],
    originals = [],
    c = config(),
    actual = client(c),
    native = original(() => {
      const item = deferred();
      originals.push(item);
      return item.promise;
    }, ["child", null, 0, false]);
  t.mock.method(globalThis, "fetch", () => {
    const item = deferred();
    requests.push(item);
    return item.promise;
  });
  actual.click(event());
  actual.click(event());
  const first = native.hook.onClick(event()),
    second = native.hook.onClick(event());
  assert.equal(requests.length, 2);
  assert.equal(actual.scope.loading, true);
  requests[1].resolve(new Response(JSON.stringify("second")));
  originals[1].resolve("second");
  await second;
  await settle();
  assert.equal(actual.scope.loading, false);
  assert.equal(actual.scope.copyTasks.size, 1);
  assert.deepEqual(actual.clips, native.clips);
  requests[0].resolve(new Response(JSON.stringify("")));
  originals[0].resolve("");
  await first;
  await settle();
  assert.deepEqual(actual.clips, native.clips);
  assert.deepEqual(
    actual.clips.map((call) => call.text),
    ["second", "child0false"],
  );
  assert.equal(actual.scope.copied, native.state.copied);
  assert.equal(actual.notifications.length, native.notifications.length);
  assert.equal(actual.notifications.length, 2);
  assert.deepEqual(actual.timers, native.timers);
  assert.equal(actual.scope.copyTasks.size, 0);
});

test("source failures clear actual loading and report without copied/OnCopy; unread error bodies cancel", async (t) => {
  let canceled = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        new ReadableStream({
          cancel() {
            canceled++;
          },
        }),
        { status: 503 },
      ),
  );
  const actual = client(),
    native = original(async () => {
      throw Error("source failed");
    }, "child");
  actual.click(event());
  await settle();
  await assert.rejects(native.hook.onClick(event()), /source failed/);
  assert.equal(canceled, 1);
  assert.equal(actual.scope.loading, native.state.loading);
  assert.equal(actual.scope.copied, false);
  assert.equal(actual.notifications.length, 0);
  assert.deepEqual(actual.clips, []);
  assert.match(actual.errors[0].message, /503/);
  assert.equal(actual.scope.copyTasks.size, 0);
  const live = client();
  live.scope.copyTextSource = async () => {
    throw new DOMException("platform failed", "AbortError");
  };
  live.click(event());
  await settle();
  assert.equal(live.errors[0].name, "AbortError");
  assert.equal(live.scope.loading, false);
  assert.deepEqual(live.clips, []);
});

test("owner abort after HTTP or during a pending source never writes clipboard or notifies", async (t) => {
  const request = deferred();
  let response = () => request.promise;
  t.mock.method(globalThis, "fetch", () => response());
  const pending = client();
  pending.click(event());
  pending.abort.abort();
  request.resolve(new Response(JSON.stringify("late")));
  await settle();
  assert.deepEqual(pending.clips, []);
  assert.deepEqual(pending.notifications, []);
  assert.deepEqual(pending.errors, []);
  assert.equal(pending.scope.copyTasks.size, 0);
  response = async () => new Response(JSON.stringify("ready"));
  const completed = client();
  completed.scope.copyTextSource = async (...args) => {
    const text = await api.copyTextSource(...args);
    completed.abort.abort();
    return text;
  };
  completed.click(event());
  await settle();
  assert.deepEqual(completed.clips, []);
  assert.deepEqual(completed.notifications, []);
  assert.deepEqual(completed.errors, []);
  assert.equal(completed.scope.copyTasks.size, 0);
});

test("existing children, literal and expression copy paths match the original CJS hook", async (t) => {
  t.mock.method(globalThis, "fetch", () => {
    throw Error("literal copy must not request HTTP");
  });
  const cases = [undefined, null, "", "literal"].map((text) => ({ text }));
  cases.push({
    text: undefined,
    expression: { op: "value" },
    children: "expression input",
    result: "expression input",
  });
  cases.push({ text: undefined, expression: { op: "literal", value: "" }, result: "" });
  for (const item of cases) {
    const c = config();
    delete c.copy.source;
    c.copy.text = api.computedValue(item.text);
    const children = item.children ?? ["child", null, 0, false];
    c.children = api.computedValue(children);
    if (item.expression) c.copy.expression = item.expression;
    const nativeText = item.expression ? () => item.result : item.text,
      native = original(nativeText, children),
      actual = client(c);
    actual.click(event());
    await native.hook.onClick(event());
    await settle();
    assert.equal(api.copiedText(c), native.clips[0].text);
    assert.deepEqual(actual.clips, native.clips);
    assert.equal(actual.scope.loading, false);
    assert.equal(actual.scope.copied, true);
    assert.equal(actual.notifications.length, 1);
    assert.deepEqual(actual.errors, []);
  }
});
