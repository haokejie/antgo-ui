import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const ts = require("typescript-ast");
const root = fileURLToPath(new URL("../../", import.meta.url));
let temporary, createTargetResize, nativeCallback, nativeEffect, initialSize;
const oldObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
const observers = [];

before(async () => {
  const pkg = require.resolve("@rc-component/resize-observer/package.json");
  assert.equal(JSON.parse(await readFile(pkg, "utf8")).version, "1.1.2");
  const file = path.join(path.dirname(pkg), "es/useResizeObserver.js");
  const source = ts.createSourceFile(
    file,
    await readFile(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const declarations = new Map();
  const effects = [];
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      ["sizeRef", "onInternalResize"].includes(node.name.text)
    ) {
      assert.equal(declarations.has(node.name.text), false);
      declarations.set(node.name.text, node.initializer);
    }
    if (ts.isCallExpression(node) && node.expression.getText(source) === "React.useEffect")
      effects.push(node.arguments[0]);
    ts.forEachChild(node, visit);
  }
  visit(source);
  const size = declarations.get("sizeRef"),
    callback = declarations.get("onInternalResize");
  assert.ok(size && ts.isCallExpression(size));
  assert.equal(size.expression.getText(source), "React.useRef");
  assert.ok(callback && ts.isCallExpression(callback));
  assert.equal(callback.expression.getText(source), "useEvent");
  assert.equal(effects.length, 1);
  assert.ok(ts.isArrowFunction(callback.arguments[0]) && ts.isArrowFunction(effects[0]));
  initialSize = new Function(`return (${size.arguments[0].getText(source)});`);
  nativeCallback = new Function(
    "sizeRef",
    "onSyncResize",
    "onDelayResize",
    `return (${callback.arguments[0].getText(source)});`,
  );
  nativeEffect = new Function(
    "getTarget",
    "enabled",
    "isFuncTarget",
    "funcTargetIdRef",
    "observe",
    "unobserve",
    "onInternalResize",
    `return (${effects[0].getText(source)})();`,
  );
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.targets = new Set();
      observers.push(this);
    }
    observe(target) {
      this.targets.add(target);
    }
    unobserve(target) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
    }
    deliver(target) {
      if (this.targets.has(target)) this.callback([{ target }]);
    }
  };
  temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-select-target-resize-"));
  const output = path.join(temporary, "target.mjs");
  await build({
    entryPoints: [path.join(root, "internal/browser/shared/target-resize.ts")],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  ({ createTargetResize } = await import(pathToFileURL(output).href));
});
after(async () => {
  if (oldObserver) Object.defineProperty(globalThis, "ResizeObserver", oldObserver);
  else delete globalThis.ResizeObserver;
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

function element() {
  return {
    box: { width: 320, height: 32 },
    offsetWidth: 320,
    offsetHeight: 32,
    getBoundingClientRect() {
      return this.box;
    },
  };
}
function reference(node) {
  const size = { current: initialSize() },
    widths = [];
  let listener,
    cleanup,
    enabled,
    mounted = true;
  const callback = nativeCallback(size, undefined, () => {
    if (mounted) widths.push(node.box.width);
  });
  return {
    widths,
    size,
    sync(next) {
      if (enabled === next) return;
      cleanup?.();
      enabled = next;
      cleanup = nativeEffect(
        node,
        next,
        false,
        { current: 0 },
        (_target, cb) => {
          listener = cb;
        },
        (_target, cb) => {
          if (listener === cb) listener = undefined;
        },
        callback,
      );
    },
    deliver: () => listener?.(node),
    dispose: () => {
      mounted = false;
      cleanup?.();
      listener = undefined;
    },
  };
}
function pair() {
  const node = element(),
    widths = [],
    signal = new AbortController();
  const actual = createTargetResize(node, signal.signal, () => widths.push(node.box.width));
  const observer = observers.at(-1),
    expected = reference(node);
  const sync = (enabled) => {
    actual.sync(enabled);
    expected.sync(enabled);
  };
  const deliver = () => {
    observer.deliver(node);
    expected.deliver();
  };
  const equal = () => {
    assert.deepEqual(widths, expected.widths);
    assert.deepEqual(actual.snapshot().size, expected.size.current);
  };
  return { node, actual, observer, expected, widths, signal, sync, deliver, equal };
}
const microtasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

test("Select target follows actual rc boundary filtering and deferred live BCR reads", async () => {
  const p = pair();
  try {
    p.sync(false);
    p.deliver();
    await microtasks();
    p.equal();
    p.sync(true);
    p.deliver();
    assert.deepEqual(p.widths, []);
    p.node.box.width = 320.1234436035156;
    await microtasks();
    p.equal();
    for (const [width, height, offsetWidth, offsetHeight] of [
      [320.35, 32, 320, 32],
      [320.49, 32, 320, 32],
      [320.5, 32, 321, 32],
      [320.75, 32.25, 321, 32],
      [320.75, 33, 321, 33],
      [280.35, 33, 280, 33],
      [280, 33, 280, 33],
    ]) {
      p.node.box = { width, height };
      p.node.offsetWidth = offsetWidth;
      p.node.offsetHeight = offsetHeight;
      p.deliver();
      await microtasks();
      p.equal();
    }
    assert.equal(p.widths.at(-1), 280.35, "final same-bucket resize retains the native fraction");
  } finally {
    p.actual.dispose();
    p.expected.dispose();
  }
});

test("Select target unobserves on logical close and retains the rc frontier when reopened", async () => {
  const p = pair();
  try {
    p.sync(true);
    p.deliver();
    await microtasks();
    p.equal();
    p.sync(false);
    p.node.box.width = 280;
    p.node.offsetWidth = 280;
    p.deliver();
    await microtasks();
    p.equal();
    p.sync(true);
    p.deliver();
    await microtasks();
    p.equal();
    p.node.box.width = 280.25;
    p.deliver();
    await microtasks();
    p.equal();
    assert.deepEqual(p.widths, [320, 280]);
  } finally {
    p.actual.dispose();
    p.expected.dispose();
  }
});

test("Select target Region restoration retains the frontier and accepted pending work", async () => {
  const p = pair();
  let replacement;
  try {
    p.sync(true);
    p.deliver();
    const saved = p.actual.snapshot();
    p.actual.dispose();
    replacement = createTargetResize(p.node, p.signal.signal, () =>
      p.widths.push(p.node.box.width),
    );
    replacement.restore(saved);
    replacement.sync(true);
    const observer = observers.at(-1);
    await microtasks();
    assert.deepEqual(p.widths, p.expected.widths);
    p.node.box.width = 320.25;
    observer.deliver(p.node);
    p.expected.deliver();
    await microtasks();
    assert.deepEqual(p.widths, p.expected.widths);
    assert.deepEqual(replacement.snapshot().size, p.expected.size.current);
  } finally {
    replacement?.dispose();
    p.actual.dispose();
    p.expected.dispose();
  }
});

test("Select target checkpoint revokes failed resize deliveries and abort releases its observer", async () => {
  const p = pair();
  try {
    p.sync(true);
    p.deliver();
    await microtasks();
    const undo = p.actual.checkpoint();
    p.node.box.width = 400;
    p.node.offsetWidth = 400;
    p.observer.deliver(p.node);
    p.node.box.width = 320;
    p.node.offsetWidth = 320;
    undo();
    await microtasks();
    p.equal();
    p.node.box.width = 450;
    p.node.offsetWidth = 450;
    p.observer.deliver(p.node);
    p.signal.abort();
    p.expected.dispose();
    await microtasks();
    assert.deepEqual(p.widths, p.expected.widths);
    assert.equal(p.observer.targets.size, 0);
  } finally {
    p.actual.dispose();
    p.expected.dispose();
  }
});
