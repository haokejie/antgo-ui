import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  { BackTop, ConfigProvider } = require("antd");
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/motion/package.json").version, "1.4.0");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-backtop-"));
const output = path.join(temporary, "motion.mjs");
await build({
  entryPoints: [
    fileURLToPath(new URL("../../internal/browser/shared/css-motion.ts", import.meta.url)),
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: output,
});
const motion = await import(pathToFileURL(output).href);
const logicOutput = path.join(temporary, "logic.mjs");
await build({
  entryPoints: [fileURLToPath(new URL("../../components/backtop/logic.ts", import.meta.url))],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: logicOutput,
});
const logic = await import(pathToFileURL(logicOutput).href);
after(() => rm(temporary, { recursive: true, force: true }));
const source = await readFile(
    require.resolve("@rc-component/motion/es/hooks/useNextFrame"),
    "utf8",
  ),
  tree = ts.createSourceFile(
    "next-frame.js",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  ),
  nativeFactory = tree.statements.find((node) => ts.isExportAssignment(node));
assert.ok(nativeFactory);
function clock() {
  let next = 1;
  const tasks = new Map();
  const raf = (callback) => {
    const id = next++;
    tasks.set(id, callback);
    return id;
  };
  raf.cancel = (id) => tasks.delete(id);
  return {
    raf,
    step() {
      const pending = [...tasks];
      tasks.clear();
      for (const [, callback] of pending) callback();
    },
    pending: () => tasks.size,
  };
}
function environment(run) {
  const prior = {
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    CSSAnimation: globalThis.CSSAnimation,
    CSSTransition: globalThis.CSSTransition,
  };
  const time = clock();
  globalThis.requestAnimationFrame = time.raf;
  globalThis.cancelAnimationFrame = time.raf.cancel;
  globalThis.CSSAnimation = class {};
  globalThis.CSSTransition = class {};
  try {
    run(time);
  } finally {
    Object.assign(globalThis, prior);
  }
}
function options(signal) {
  return { signal, name: () => "ant-fade", enabled: () => true, commit: (action) => action() };
}
test("CSSMotion真实节点与无ref挂载内容遵循同一原生2RAF队列", () =>
  environment((time) => {
    const useNativeNext = new Function(
        "raf",
        "React",
        `return (${nativeFactory.expression.getText(tree)});`,
      )(time.raf, { useRef: () => ({ current: null }), useEffect: () => {} }),
      [nextFrame] = useNativeNext();
    let nativeStep = "start";
    nextFrame(() => {
      nativeStep = "active";
    });
    const node = new EventTarget();
    node.isConnected = true;
    node.getAnimations = () => [];
    const nodeController = new AbortController(),
      bareController = new AbortController(),
      real = motion.createPopupMotion(options(nodeController.signal)),
      bare = motion.createPopupMotion({ ...options(bareController.signal), present: () => true });
    real.bind(node);
    real.sync(true);
    bare.sync(true);
    real.afterPaint();
    bare.afterPaint();
    assert.equal(real.snapshot().step, nativeStep);
    assert.equal(bare.snapshot().step, nativeStep);
    time.step();
    assert.equal(real.snapshot().step, nativeStep);
    assert.equal(bare.snapshot().step, nativeStep);
    time.step();
    assert.equal(nativeStep, "active");
    assert.equal(real.snapshot().step, nativeStep);
    assert.equal(bare.snapshot().step, nativeStep);
    assert.deepEqual(bare.snapshot().effects, []);
    time.step();
    time.step();
    assert.equal(real.snapshot().step, "activated");
    assert.equal(bare.snapshot().step, "activated");
    nodeController.abort();
    bareController.abort();
    assert.equal(time.pending(), 0);
  }));
test("CSSMotion缺失ref不借用断开的节点，owner销毁取消所有帧", () =>
  environment((time) => {
    let present = false;
    const abort = new AbortController(),
      core = motion.createPopupMotion({ ...options(abort.signal), present: () => present });
    core.sync(true);
    core.afterPaint();
    assert.equal(time.pending(), 0);
    present = true;
    core.afterPaint();
    assert.equal(time.pending(), 1);
    const node = new EventTarget();
    node.isConnected = false;
    node.getAnimations = () => [];
    core.bind(node);
    core.afterPaint();
    assert.equal(time.pending(), 0);
    core.bind(undefined);
    core.afterPaint();
    assert.equal(time.pending(), 1);
    abort.abort();
    time.step();
    assert.equal(time.pending(), 0);
    assert.equal(core.displayed(), false);
  }));
test("旧CSSMotion无present且无node时维持原挂载边界", () =>
  environment((time) => {
    const abort = new AbortController(),
      core = motion.createPopupMotion(options(abort.signal));
    core.sync(true);
    core.afterPaint();
    assert.equal(time.pending(), 0);
    assert.equal(core.snapshot().step, "start");
    abort.abort();
  }));

test("BackTop滚动节流保留同帧首个原生事件并允许回调内排下一帧", async () => {
  const source = await readFile(require.resolve("antd/es/_util/throttleByAnimationFrame"), "utf8"),
    tree = ts.createSourceFile(
      "throttle.js",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    ),
    native = tree.statements.find(
      (node) => ts.isFunctionDeclaration(node) && node.name?.text === "throttleByAnimationFrame",
    );
  assert.ok(native);
  environment((time) => {
    const nativeValues = [],
      actualValues = [],
      factory = new Function("raf", "_toConsumableArray", `return (${native.getText(tree)});`)(
        time.raf,
        (args) => [...args],
      );
    let original, actual;
    original = factory((value) => {
      nativeValues.push(value);
      if (value === "first") original("recursive");
    });
    actual = logic.createScrollThrottle((value) => {
      actualValues.push(value);
      if (value === "first") actual.request("recursive");
    });
    for (const value of ["first", "ignored"]) {
      original(value);
      actual.request(value);
    }
    assert.deepEqual(actual.snapshot(), { value: "first" });
    time.step();
    assert.deepEqual(actualValues, nativeValues);
    time.step();
    assert.deepEqual(actualValues, nativeValues);
    assert.deepEqual(actualValues, ["first", "recursive"]);
    original("cancelled");
    actual.request("cancelled");
    original.cancel();
    actual.cancel();
    time.step();
    assert.equal(actual.snapshot(), undefined);
    assert.deepEqual(actualValues, nativeValues);
    assert.equal(time.pending(), 0);
  });
});

test("BackTop真实SSR保children truthiness、仅零阈值首显和显式duration属性", () => {
  const render = (props, child) =>
    renderToStaticMarkup(
      React.createElement(
        ConfigProvider,
        { theme: { hashed: false, cssVar: { key: "backtop-native" } }, warning: { strict: false } },
        React.createElement(BackTop, { id: "native", ...props }, child),
      ),
    );
  for (const height of [undefined, -1, 0, 1]) {
    const output = render({ visibilityHeight: height }, "literal");
    assert.equal(output.includes(">literal</div>"), height === 0);
  }
  for (const child of [undefined, null, false, 0, ""])
    assert.match(render({ visibilityHeight: 0 }, child), /class="ant-back-top-content"/);
  assert.equal(
    render({ visibilityHeight: 0 }, true),
    '<div id="native" class="backtop-native ant-back-top"></div>',
  );
  assert.match(render({ visibilityHeight: 0 }, 7), />7<\/div>$/);
  assert.match(render({ visibilityHeight: 0, duration: -1 }, "X"), / duration="-1"/);
  assert.doesNotMatch(render({ visibilityHeight: 0 }, "X"), / duration=/);
});
