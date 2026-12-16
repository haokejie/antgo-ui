import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let createProgressMotion, directory;
class MotionNode extends EventTarget {
  isConnected = true;
  getAnimations() {
    return [];
  }
}
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-upload-progress-motion-"));
  const output = path.join(directory, "progress-motion.mjs");
  await build({
    entryPoints: [new URL("../../components/upload/progress-motion.ts", import.meta.url).pathname],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
  });
  ({ createProgressMotion } = await import(pathToFileURL(output).href));
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

function environment(run) {
  const names = [
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "CSSAnimation",
      "CSSTransition",
      "setTimeout",
      "clearTimeout",
    ],
    original = new Map(
      names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
    ),
    now = Date.now,
    frames = new Map(),
    timers = new Map();
  let time = 10000,
    serial = 0;
  Date.now = () => time;
  globalThis.requestAnimationFrame = (callback) => {
    const id = ++serial;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  globalThis.CSSAnimation = class {};
  globalThis.CSSTransition = class {};
  globalThis.setTimeout = (callback, delay) => {
    const id = ++serial;
    timers.set(id, { callback, at: time + delay });
    return id;
  };
  globalThis.clearTimeout = (id) => timers.delete(id);
  const step = () => {
    const current = [...frames.values()];
    frames.clear();
    for (const callback of current) callback();
  };
  const advance = (elapsed) => {
    const target = time + elapsed;
    for (;;) {
      const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > target) break;
      time = next[1].at;
      timers.delete(next[0]);
      next[1].callback();
    }
    time = target;
  };
  const fixture = (options = {}) => {
    const controller = new AbortController(),
      node = new MotionNode();
    let commits = 0;
    const motion = createProgressMotion({
      signal: controller.signal,
      name: () => "ant-fade",
      enabled: () => true,
      commit: (action) => {
        commits++;
        action();
      },
      ...options,
    });
    motion.bind(node);
    return { controller, node, motion, commits: () => commits };
  };
  try {
    run({ fixture, step, advance, pending: () => timers.size });
    assert.equal(frames.size, 0, "motion must release its shared RAF queue");
    assert.equal(timers.size, 0, "motion must release its deadline timer");
  } finally {
    Date.now = now;
    for (const [name, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

test("Upload existing inline rows seed a stable first frame while new rows retain appear", () =>
  environment(({ fixture, step, pending }) => {
    const existing = fixture({ name: () => "ant-upload-animate-inline", appear: () => false }),
      added = fixture({ name: () => "ant-upload-animate-inline", appear: () => true });
    try {
      existing.motion.seed(true);
      existing.motion.sync(true);
      existing.motion.afterPaint();
      assert.deepEqual(existing.motion.classes(), []);
      assert.equal(existing.motion.snapshot().core.phase, "none");
      assert.equal(pending(), 0);
      added.motion.sync(true);
      added.motion.afterPaint();
      step();
      step();
      assert.equal(added.motion.snapshot().core.phase, "appear");
      assert(added.motion.classes().includes("ant-upload-animate-inline-appear-active"));
      assert.throws(() => added.motion.seed(true), /active phase/);
      assert.equal(pending(), 1, "a rejected seed retains the active deadline");
    } finally {
      existing.motion.dispose();
      added.motion.dispose();
    }
  }));

test("Upload starts its 2s deadline at the shared active step and finishes through commit", () =>
  environment(({ fixture, step, advance, pending }) => {
    const { motion, commits } = fixture();
    try {
      motion.sync(true);
      advance(2500);
      assert.equal(pending(), 0);
      assert.equal(motion.snapshot().core.step, "start");
      motion.afterPaint();
      step();
      step();
      assert.equal(motion.snapshot().core.step, "active");
      assert.equal(motion.snapshot().deadline.remaining, 2000);
      const before = commits();
      advance(1999);
      assert.equal(motion.snapshot().core.phase, "appear");
      advance(1);
      assert.equal(commits(), before + 1);
      assert.equal(motion.snapshot().core.phase, "none");
      assert.equal(motion.snapshot().deadline, null);
    } finally {
      motion.dispose();
    }
  }));

test("Upload restores only the remaining deadline after elapsed wall time", () =>
  environment(({ fixture, step, advance }) => {
    const original = fixture();
    original.motion.sync(true);
    original.motion.afterPaint();
    step();
    step();
    advance(600);
    const saved = original.motion.snapshot();
    assert.equal(saved.deadline.remaining, 1400);
    original.motion.dispose();
    advance(500);
    const restored = fixture();
    try {
      restored.motion.restore(saved);
      restored.motion.afterPaint();
      assert.equal(restored.motion.snapshot().deadline.remaining, 900);
      advance(899);
      assert.notEqual(restored.motion.snapshot().core.phase, "none");
      advance(1);
      assert.equal(restored.motion.snapshot().core.phase, "none");
    } finally {
      restored.motion.dispose();
    }
  }));

test("Upload validates its deadline boundary and cancels it on native end or disposal", () =>
  environment(({ fixture, step, advance, pending }) => {
    const active = fixture();
    try {
      active.motion.sync(true);
      active.motion.afterPaint();
      step();
      step();
      const saved = active.motion.snapshot();
      assert.throws(
        () =>
          active.motion.restore({
            ...saved,
            deadline: { ...saved.deadline, remaining: 2001 },
          }),
        /invalid progress motion deadline/,
      );
      assert.equal(pending(), 1);
      active.node.dispatchEvent(new Event("animationend"));
      assert.equal(pending(), 0);
      active.motion.sync(false);
      active.motion.afterPaint();
      step();
      step();
      assert.equal(pending(), 1);
      const before = active.commits();
      active.controller.abort();
      assert.equal(pending(), 0);
      advance(3000);
      assert.equal(active.commits(), before);
    } finally {
      active.motion.dispose();
    }
  }));
