import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-floatbutton-"));
async function moduleAt(source, name) {
  const target = path.join(temporary, `${name}.mjs`);
  await build({
    entryPoints: [fileURLToPath(new URL(source, import.meta.url))],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: target,
  });
  return import(pathToFileURL(target).href);
}
const scroll = await moduleAt("../../internal/browser/shared/scroll.ts", "scroll");
const shared = await moduleAt("../../internal/browser/shared/css-motion.ts", "shared-motion");
after(async () => {
  await rm(temporary, { recursive: true, force: true });
});

test("BackTop easing is the pinned native function across duration and direction", () => {
  const { easeInOutCubic } = require("antd/lib/_util/easings");
  for (const duration of [1, 16, 450, 1000])
    for (const from of [0, 400, 1200])
      for (const to of [0, 150])
        for (const progress of [0, 0.1, 0.5, 0.9, 1]) {
          const time = duration * progress;
          assert.equal(
            scroll.easeInOutCubic(time, from, to, duration),
            easeInOutCubic(time, from, to, duration),
          );
        }
});

test("BackTop preserves the target window's own horizontal position", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "Window");
  try {
    globalThis.Window = class {
      pageXOffset = 83;
      pageYOffset = 395;
      scrollTo(left, top) {
        this.pageXOffset = left;
        this.pageYOffset = top;
      }
    };
    const target = new Window();
    scroll.setScroll(target, 0);
    assert.equal(target.pageYOffset, 0);
    assert.equal(target.pageXOffset, 83);
  } finally {
    if (original) Object.defineProperty(globalThis, "Window", original);
    else delete globalThis.Window;
  }
});
test("BackTop progress clamps native overscroll and non-scrollable ranges", () => {
  for (const [top, height, client, expected] of [
    [0, 1000, 500, 0],
    [200, 1000, 500, 0.4],
    [800, 1000, 500, 1],
    [-20, 1000, 500, 0],
    [0, 400, 400, 0],
    [30, 300, 400, 0],
  ])
    assert.equal(scroll.progressValue(top, height, client), expected);
});

test("shared motion preserves the original prepare path and snapshot contract", async () => {
  const options = () => ({
    signal: new AbortController().signal,
    name: () => "ant-popup",
    enabled: () => true,
    prepare: () => {},
    commit: (action) => action(),
  });
  const fixture = JSON.parse(
    await readFile(
      new URL("../../components/floatbutton/testdata/motion-prepare.json", import.meta.url),
      "utf8",
    ),
  );
  const current = shared.createPopupMotion(options());
  for (const entry of fixture) {
    current.sync(entry.visible);
    assert.deepEqual(current.snapshot(), entry.state);
    assert.deepEqual(current.classes(), entry.classes);
    assert.equal(current.displayed(), entry.displayed);
  }
  const saved = current.snapshot();
  current.restore(saved);
  assert.deepEqual(current.snapshot(), saved);
  current.dispose();
});

test("motion without prepare skips its frames and can enter after a closed first mount", () => {
  let first = true;
  const motion = shared.createPopupMotion({
    signal: new AbortController().signal,
    name: () => "ant-fade",
    enabled: () => true,
    appear: () => first,
    commit: (action) => action(),
  });
  motion.sync(false);
  first = false;
  motion.sync(true);
  const state = motion.snapshot();
  assert.equal(state.phase, "enter");
  assert.equal(state.step, "start");
  assert.equal(state.frames, 2);
  assert.equal(state.prepared, true);
  assert.deepEqual(motion.classes(), ["ant-fade-enter", "ant-fade-enter-start", "ant-fade"]);
  motion.restore(state);
  assert.deepEqual(motion.snapshot(), state);
  motion.sync(false);
  assert.equal(motion.snapshot().phase, "leave");
  assert.equal(motion.snapshot().step, "start");
  motion.dispose();
  const appear = shared.createPopupMotion({
    signal: new AbortController().signal,
    name: () => "ant-fade",
    enabled: () => true,
    commit: (action) => action(),
  });
  appear.sync(true);
  assert.equal(appear.snapshot().phase, "appear");
  assert.equal(appear.snapshot().step, "start");
  appear.dispose();
});
