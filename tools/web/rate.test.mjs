import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/rate/package.json").version, "1.0.1");
const NativeStar = require("@rc-component/rate/lib/Star").default;
const { getOffsetLeft } = require("@rc-component/rate/lib/util");
const source = await readFile(require.resolve("@rc-component/rate/es/Rate.js"), "utf8"),
  tree = ts.createSourceFile("Rate.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
let nativeHit, nativeKey;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "getStarValue")
    nativeHit = new Function(
      "direction",
      "allowHalf",
      "getStarRef",
      "getOffsetLeft",
      `return (${node.initializer.getText(tree)});`,
    );
  if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "onInternalKeyDown")
    nativeKey = new Function(
      "direction",
      "allowHalf",
      "keyboard",
      "value",
      "count",
      "changeValue",
      "onKeyDown",
      "KeyCode",
      `return (${node.initializer.getText(tree)});`,
    );
  ts.forEachChild(node, visit);
}
visit(tree);
assert.equal(typeof nativeHit, "function");
assert.equal(typeof nativeKey, "function");
let directory, candidate;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-rate-"));
  const output = path.join(directory, "logic.mjs");
  await build({
    absWorkingDir: fileURLToPath(new URL("../..", import.meta.url)),
    entryPoints: ["components/rate/logic.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
  });
  candidate = await import(pathToFileURL(output).href);
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

let focusControl;
async function focusModule() {
  if (focusControl) return focusControl;
  const output = path.join(directory, "focus-control.mjs");
  await build({
    entryPoints: [
      fileURLToPath(new URL("../../internal/browser/shared/focus-control.ts", import.meta.url)),
    ],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
  });
  focusControl = await import(pathToFileURL(output).href);
  return focusControl;
}

test("focus controllers belong to the current node and registration without swallowing errors", async () => {
  const { registerFocusControl, invokeFocusControl } = await focusModule();
  const node = { id: "same-id" },
    replacement = { id: "same-id" },
    calls = [];
  const controller = {
    focus() {
      assert.equal(this, controller);
      calls.push("focus");
    },
    blur() {
      assert.equal(this, controller);
      calls.push("blur");
    },
  };
  assert.equal(invokeFocusControl(node, "focus"), false);
  const cleanup = registerFocusControl(node, controller);
  assert.throws(() => registerFocusControl(node, controller), /duplicate/);
  assert.equal(invokeFocusControl(node, "focus"), true);
  assert.equal(invokeFocusControl(node, "blur"), true);
  assert.equal(invokeFocusControl(replacement, "focus"), false);
  cleanup();
  assert.equal(invokeFocusControl(node, "focus"), false);
  const nextCleanup = registerFocusControl(node, controller);
  cleanup();
  assert.equal(invokeFocusControl(node, "focus"), true);
  const expected = Error("controller failure");
  controller.focus = () => {
    throw expected;
  };
  assert.throws(
    () => invokeFocusControl(node, "focus"),
    (error) => error === expected,
  );
  assert.equal(invokeFocusControl(node, "blur"), true);
  nextCleanup();
  assert.equal(invokeFocusControl(node, "blur"), false);
  assert.deepEqual(calls, ["focus", "blur", "focus", "blur"]);
});

test("generic focus commands dispatch at commit, preserve explicitFocus and fall back only when unregistered", async () => {
  const { registerFocusControl, invokeFocusControl } = await focusModule();
  const source = await readFile(
    new URL("../../internal/browser/runtime/events.ts", import.meta.url),
    "utf8",
  );
  const ast = ts.createSourceFile(
    "events.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  let branch;
  const find = (node) => {
    if (
      ts.isIfStatement(node) &&
      node.expression.getText(ast).includes('command.type === "component.focus"')
    )
      branch = node.getText(ast);
    ts.forEachChild(node, find);
  };
  find(ast);
  assert.ok(branch);
  const prepare = new Function(
    "commands",
    "lookup",
    "commits",
    "invokeFocusControl",
    `for (const command of commands) { ${branch} }`,
  );
  const trace = [],
    node = {
      focus() {
        assert.equal(this, node);
        trace.push("native.focus");
      },
      blur() {
        assert.equal(this, node);
        trace.push("native.blur");
      },
    };
  const context = {
    explicitFocus() {
      trace.push("explicit");
    },
  };
  const plan = (action) => {
    const commits = [];
    prepare.call(
      context,
      [{ type: `component.${action}`, target: "rate", data: null }],
      () => node,
      commits,
      invokeFocusControl,
    );
    assert.equal(commits.length, 1);
    return commits[0];
  };
  const focus = plan("focus");
  assert.deepEqual(trace, []);
  let cleanup = registerFocusControl(node, {
    focus() {
      trace.push("controller.focus");
    },
    blur() {
      trace.push("controller.blur");
    },
  });
  focus();
  plan("blur")();
  assert.deepEqual(trace.splice(0), [
    "explicit",
    "controller.focus",
    "explicit",
    "controller.blur",
  ]);
  const nativeFocus = plan("focus"),
    nativeBlur = plan("blur");
  cleanup();
  nativeFocus();
  nativeBlur();
  assert.deepEqual(trace.splice(0), ["explicit", "native.focus", "explicit", "native.blur"]);
  const cleanupDisabled = registerFocusControl(node, { focus() {}, blur() {} });
  plan("focus")();
  plan("blur")();
  assert.deepEqual(trace.splice(0), ["explicit", "explicit"]);
  cleanupDisabled();
  const expected = Error("focus failed");
  cleanup = registerFocusControl(node, {
    focus() {
      trace.push("controller.failure");
      throw expected;
    },
    blur() {},
  });
  assert.throws(
    () => plan("focus")(),
    (error) => error === expected,
  );
  assert.deepEqual(trace.splice(0), ["explicit", "controller.failure"]);
  cleanup();
  assert.throws(
    () =>
      prepare.call(
        context,
        [{ type: "component.focus", target: "missing", data: null }],
        () => null,
        [],
        invokeFocusControl,
      ),
    /invalid focus command/,
  );
});

test("Rate Provider only admits ordinary class/style and replaces the inherited object", async () => {
  const output = path.join(directory, "configuration.mjs");
  await build({
    entryPoints: [
      fileURLToPath(new URL("../../internal/browser/shared/configuration.ts", import.meta.url)),
    ],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
  });
  const { configuration, resolveConfiguration } = await import(pathToFileURL(output).href);
  const empty = { class: "", style: {}, classNames: {}, styles: [] };
  const parent = resolveConfiguration({
    rate: { ...empty, class: "rate-parent", style: { color: "red" } },
  });
  assert.deepEqual(resolveConfiguration({}, parent).rate, parent.rate);
  assert.deepEqual(resolveConfiguration({ rate: empty }, parent).rate, empty);
  for (const invalid of [
    { ...empty, classNames: { root: "forbidden" } },
    { ...empty, styles: [{ part: "root", properties: { color: "red" } }] },
    {
      ...empty,
      resolve: { name: "go:rate-provider@1", component: "Rate", registry: "0".repeat(64) },
    },
  ])
    assert.throws(() => configuration({ rate: invalid }), /Rate supports Class and Style only/);
});

test("Rate star classes match the actual locked Star SSR for nullish and fractional values", () => {
  for (const value of [undefined, null, -2, -0, 0, 0.2, 0.5, 1, 1.2, 1.5, 1.8, 4.8, 6])
    for (const allowHalf of [false, true])
      for (const focused of [false, true])
        for (let index = 0; index < 5; index++) {
          const output = renderToStaticMarkup(
            React.createElement(NativeStar, {
              value,
              allowHalf,
              focused,
              index,
              count: 5,
              prefixCls: "ant-rate-star",
              character: "S",
            }),
          );
          const match = output.match(/^<li class="([^"]*)"/);
          assert.ok(match);
          assert.deepEqual(
            candidate.starClasses("ant-rate-star", index, value, allowHalf, focused),
            match[1].split(" "),
          );
          assert.match(output, new RegExp(`aria-checked="${value > index}"`));
        }
});
test("Rate pointer halves and keyboard use native strict midpoint, RTL and unclamped arithmetic", () => {
  const element = {
    ownerDocument: {
      documentElement: { clientLeft: 2, clientTop: 0 },
      body: { clientLeft: 0, clientTop: 0 },
      defaultView: { pageXOffset: 17 },
    },
    clientWidth: 19,
    getBoundingClientRect: () => ({ left: 23.25, top: 0 }),
  };
  const left = getOffsetLeft(element);
  for (const rtl of [false, true])
    for (const half of [false, true]) {
      const hit = nativeHit(rtl ? "rtl" : "ltr", half, () => element, getOffsetLeft);
      for (let index = 0; index < 5; index++)
        for (const x of [
          undefined,
          left - 1,
          left,
          left + 9.499,
          left + 9.5,
          left + 9.501,
          left + 19,
        ])
          assert.equal(candidate.starValue(index, x, left, 19, half, rtl), hit(index, x));
      for (const value of [undefined, null, -0.5, 0, 0.2, 0.5, 4.8, 5, 7])
        for (const key of [13, 37, 38, 39, 40]) {
          let expected,
            prevented = 0,
            callbacks = 0;
          nativeKey(
            rtl ? "rtl" : "ltr",
            half,
            true,
            value,
            5,
            (next) => {
              expected = next;
            },
            () => {
              callbacks++;
            },
            { RIGHT: 39, LEFT: 37 },
          )({
            keyCode: key,
            preventDefault() {
              prevented++;
            },
          });
          const actual = candidate.keyValue(value, key, 5, half, rtl);
          assert.equal(actual, expected);
          assert.equal(prevented, Number(actual !== undefined));
          assert.equal(callbacks, 1);
        }
    }
});
