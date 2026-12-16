import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let createHeightMotion, directory;
const names = [
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "CSSAnimation",
    "CSSTransition",
    "TransitionEvent",
    "getComputedStyle",
  ],
  original = new Map(
    names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
  );
class HeightEvent extends Event {
  constructor(propertyName) {
    super("transitionend");
    this.propertyName = propertyName;
  }
}
class Node extends EventTarget {
  isConnected = true;
  offsetHeight = 32;
  scrollHeight = 120;
  getAnimations() {
    return [];
  }
}
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-tree-height-motion-"));
  const output = path.join(directory, "height-motion.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/height-motion.ts", import.meta.url).pathname,
    ],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
  });
  ({ createHeightMotion } = await import(pathToFileURL(output).href));
});
after(async () => {
  for (const [name, descriptor] of original) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

// 只驱动现有CSSMotion请求的RAF；不引入另一套阶段算法或deadline时钟。
function environment(run) {
  const frames = new Map();
  let id = 0;
  globalThis.requestAnimationFrame = (callback) => {
    const next = ++id;
    frames.set(next, callback);
    return next;
  };
  globalThis.cancelAnimationFrame = (next) => frames.delete(next);
  globalThis.CSSAnimation = class {};
  globalThis.CSSTransition = class {};
  globalThis.TransitionEvent = HeightEvent;
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
  const step = () => {
    const current = [...frames.values()];
    frames.clear();
    for (const callback of current) callback();
  };
  const fixture = (options = {}) => {
    const controller = new AbortController(),
      node = new Node(),
      motion = createHeightMotion({
        signal: controller.signal,
        name: () => "ant-motion-collapse",
        enabled: () => true,
        commit: (action) => action(),
        write: () => {},
        ...options,
      });
    motion.bind(node);
    return { motion, node, controller };
  };
  try {
    run({ fixture, step, pending: () => frames.size });
  } finally {
    assert.equal(frames.size, 0, "fixture must release the existing RAF queue");
  }
}

test("Upload keeps its 2000ms deadline through snapshots without changing the default boundary", () =>
  environment(({ fixture, step }) => {
    const upload = fixture({ appear: true, deadline: 2000 });
    const ordinary = fixture();
    try {
      upload.motion.sync(true);
      upload.motion.afterPaint();
      step();
      step();
      const saved = upload.motion.snapshot();
      assert.ok(saved.deadline.remaining > 500 && saved.deadline.remaining <= 2000);
      upload.motion.restore(saved);
      assert.throws(() => ordinary.motion.restore(saved), /invalid height deadline/);
      assert.throws(
        () => upload.motion.restore({ ...saved, deadline: { ...saved.deadline, remaining: 2001 } }),
        /invalid height deadline/,
      );
    } finally {
      upload.motion.dispose();
      ordinary.motion.dispose();
    }
  }));

test("height motion keeps the default and explicit false first frame static", () =>
  environment(({ fixture, pending }) => {
    for (const options of [{}, { appear: false }]) {
      const { motion } = fixture(options);
      try {
        motion.sync(true);
        motion.afterPaint();
        assert.equal(motion.snapshot().core.phase, "none");
        assert.equal(motion.displayed(), true);
        assert.deepEqual(motion.classes(), []);
        assert.deepEqual(motion.style(), { height: null, opacity: null });
        assert.equal(pending(), 0);
      } finally {
        motion.dispose();
      }
    }
  }));

test("explicit height appear enters the existing two-RAF stages and finishes only on its height end", () =>
  environment(({ fixture, step, pending }) => {
    const { motion, node } = fixture({ appear: true });
    try {
      motion.sync(true);
      assert.deepEqual(motion.classes(), [
        "ant-motion-collapse-appear",
        "ant-motion-collapse-appear-start",
        "ant-motion-collapse",
      ]);
      assert.deepEqual(motion.style(), { height: 0, opacity: 0 });
      assert.equal(motion.snapshot().core.frames, 2);
      motion.afterPaint();
      assert.equal(pending(), 1);
      step();
      assert.equal(motion.snapshot().core.step, "start");
      step();
      assert.equal(motion.snapshot().core.step, "active");
      assert.deepEqual(motion.style(), { height: 120, opacity: 1 });
      assert.equal(motion.snapshot().deadline.phase, "appear");
      step();
      step();
      assert.equal(motion.snapshot().core.step, "activated");
      node.dispatchEvent(new HeightEvent("opacity"));
      assert.equal(motion.snapshot().core.phase, "appear");
      node.dispatchEvent(new HeightEvent("height"));
      assert.equal(motion.snapshot().core.phase, "none");
      assert.deepEqual(motion.style(), { height: null, opacity: null });
      assert.equal(pending(), 0);
    } finally {
      motion.dispose();
    }
  }));

test("ordinary later enter and leave preserve the existing height callback and RAF queue", () =>
  environment(({ fixture, step }) => {
    const { motion, node } = fixture();
    try {
      motion.sync(false);
      motion.sync(true);
      assert.equal(motion.snapshot().core.phase, "enter");
      motion.afterPaint();
      step();
      step();
      node.dispatchEvent(new HeightEvent("height"));
      assert.equal(motion.snapshot().core.phase, "none");
      motion.sync(false);
      assert.equal(motion.snapshot().core.phase, "leave");
      assert.equal(motion.leaving(), true);
      assert.deepEqual(motion.style(), { height: 32, opacity: null });
      motion.afterPaint();
      step();
      step();
      assert.deepEqual(motion.style(), { height: 0, opacity: 0 });
      assert.equal(motion.snapshot().deadline.phase, "leave");
      node.dispatchEvent(new HeightEvent("height"));
      assert.equal(motion.displayed(), false);
      assert.deepEqual(motion.style(), { height: null, opacity: null });
    } finally {
      motion.dispose();
    }
  }));

test("restoration does not replay appear and disabled or disposed motion schedules no new frames", () =>
  environment(({ fixture, pending }) => {
    const initial = fixture();
    initial.motion.sync(true);
    const saved = initial.motion.snapshot();
    initial.motion.dispose();
    const restored = fixture({ appear: true }),
      disabled = fixture({ appear: true, enabled: () => false });
    try {
      restored.motion.restore(saved);
      restored.motion.sync(true);
      restored.motion.afterPaint();
      assert.equal(restored.motion.snapshot().core.phase, "none");
      assert.equal(pending(), 0);
      disabled.motion.sync(true);
      disabled.motion.afterPaint();
      assert.equal(disabled.motion.snapshot().core.phase, "none");
      assert.equal(pending(), 0);
      restored.motion.sync(false);
      restored.motion.afterPaint();
      assert.equal(pending(), 1);
      restored.controller.abort();
      assert.equal(pending(), 0);
    } finally {
      restored.motion.dispose();
      disabled.motion.dispose();
    }
  }));
