import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import * as adapted from "../../components/notification/native_gen.mjs";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  base = path.dirname(require.resolve("@rc-component/notification/package.json"));
assert.equal(require("@rc-component/notification/package.json").version, "2.1.1");
const source = async (file) =>
  ts.createSourceFile(
    file,
    await readFile(path.join(base, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
const find = (source, match) => {
  let found;
  function visit(node) {
    if (!found && match(node)) found = node;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(found);
  return found;
};
const named = (source, name) =>
  find(
    source,
    (node) =>
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
      node.name?.getText(source) === name,
  );
const notification = await source("es/Notifications.js"),
  position = await source("es/hooks/useListPosition/index.js"),
  timer = await source("es/hooks/useNoticeTimer.js");
const open = find(
  notification,
  (n) => ts.isPropertyAssignment(n) && n.name.getText(notification) === "open",
);
const queue = find(
  open,
  (n) => ts.isArrowFunction(n) && n.parameters[0]?.name.getText(notification) === "list",
);
const oracleOpen = new Function(
  "list",
  "config",
  "maxCount",
  queue.body.getText(notification).slice(1, -1),
);
const positionMemo = find(
  position,
  (n) => ts.isCallExpression(n) && n.expression.getText(position) === "React.useMemo",
);
const oraclePositions = new Function(
  "configList",
  "sizeMap",
  "stack",
  "gap",
  positionMemo.arguments[0].body.getText(position).slice(1, -1),
);

test("typed-key replacement, insertion order and global fractional maxCount match locked queue", () => {
  for (const max of [undefined, 0, -1, 0.5, 1, 1.5, 2, 4, 99]) {
    let actual = [],
      expected = [];
    for (const [index, key] of [1, "1", 2, "a", 1, "1", 3, "b", 2].entries()) {
      const item = { key, placement: index % 2 ? "bottom" : "topRight", title: `value${index}` };
      actual = adapted.nativeOpen(actual, item, max);
      expected = oracleOpen(expected, item, max);
      assert.deepEqual(actual, expected);
    }
  }
  const first = adapted.nativeOpen([], { key: 1, title: "a" });
  const second = adapted.nativeOpen(first, { key: "1", title: "b" });
  const third = adapted.nativeOpen(second, { key: 1, description: "c" });
  assert.deepEqual(third, [
    { key: 1, description: "c", times: 1 },
    { key: "1", title: "b", times: 0 },
  ]);
  assert.equal(first[0].title, "a");
});

test("measured width/height, newest-first offsets and stack threshold match original memo", () => {
  for (let count = 0; count < 12; count++)
    for (const stack of [
      undefined,
      { offset: 8, threshold: 3 },
      { offset: 8, threshold: 1.5 },
      { offset: 8, threshold: 0 },
      { offset: -2, threshold: -1 },
    ])
      for (const gap of [0, 16, 7.5]) {
        const config = Array.from({ length: count }, (_, i) => ({ key: i % 2 ? String(i) : i })),
          sizes = Object.fromEntries(
            config.map((item, i) => [
              String(item.key),
              { width: 320 + i * 3, height: 80 + (i % 4) * 17 },
            ]),
          );
        const actual = adapted.nativePositions(config, sizes, stack, gap),
          expected = oraclePositions(config, sizes, stack, gap);
        assert.deepEqual([...actual[0]], [...expected[0]]);
        assert.deepEqual(actual.slice(1), expected.slice(1));
      }
  assert.deepEqual(adapted.nativeStack(true), [true, { offset: 8, threshold: 3 }]);
  assert.deepEqual(adapted.nativeStack({ threshold: 1.5 }), [true, { offset: 8, threshold: 1.5 }]);
});

function originalTimer(duration, clock, update, close) {
  const body = named(timer, "useNoticeTimer").body;
  const declarations = body.statements
    .slice(0, 2)
    .map((node) => node.getText(timer))
    .join("\n");
  const sync = named(timer, "syncPassTime").getText(timer);
  const pause = named(timer, "onPause").initializer.arguments[0].getText(timer),
    resume = named(timer, "onResume").initializer.arguments[0].getText(timer),
    step = named(timer, "step").getText(timer);
  const reset = find(
    timer,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(timer) === "React.useEffect" &&
      node.arguments[0].body.getText(timer).includes("passTimeRef.current = 0"),
  ).arguments[0].getText(timer);
  return new Function(
    "duration",
    "Date",
    "onEventUpdate",
    "onEventClose",
    `${declarations};const passTimeRef={current:0},lastRafTimeRef={current:null};let walking=false;const setWalking=value=>walking=value;const raf=()=>true;let rafId;${sync};const pause=${pause};const resume=${resume};${step};const reset=${reset};return{pause,resume,step,reset,state:()=>({passed:passTimeRef.current,last:lastRafTimeRef.current,walking})};`,
  )(duration, { now: () => clock.now }, update, close);
}

test("cumulative RAF timer follows native pause/resume and does not restart on same duration", () => {
  const clock = { now: 0 };
  let actualPercent = 0,
    expectedPercent = 0,
    actualClose = 0,
    expectedClose = 0;
  const original = originalTimer(
      4.5,
      clock,
      (p) => {
        expectedPercent = p;
      },
      () => expectedClose++,
    ),
    state = { passed: 0, last: null, walking: false };
  original.reset();
  adapted.nativeReset(state, 4500);
  original.resume();
  adapted.nativeResume(state, clock.now, 4500, (p) => {
    actualPercent = p;
  });
  const step = () => {
    original.step();
    adapted.nativeStep(
      state,
      clock.now,
      4500,
      (p) => {
        actualPercent = p;
      },
      () => actualClose++,
    );
    assert.deepEqual(state, original.state());
    assert.equal(actualPercent, expectedPercent);
    assert.equal(actualClose, expectedClose);
  };
  step();
  clock.now = 1023;
  step();
  clock.now = 1200;
  original.pause();
  adapted.nativePause(state, clock.now);
  assert.deepEqual(state, original.state());
  clock.now = 6200;
  original.resume();
  adapted.nativeResume(state, clock.now, 4500, (p) => {
    actualPercent = p;
  });
  step();
  assert.equal(state.passed, 1200);
  clock.now = 9499;
  step();
  assert.equal(actualClose, 0);
  clock.now = 9500;
  step();
  assert.equal(actualClose, 1);
  assert.equal(actualPercent, 1);
  for (const duration of [undefined, false, null, 0, -1, 0.25, 4.5])
    assert.equal(
      adapted.nativeDurationMs(duration),
      Math.max(typeof duration === "number" ? duration : 0, 0) * 1000,
    );
});

test("timer scheduling preserves progress through hover and same-key content updates", async () => {
  const bundle = await build({
    entryPoints: [new URL("../../components/notification/logic.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  });
  const { createTimer } = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
  const oldNow = Date.now,
    oldRaf = globalThis.requestAnimationFrame,
    oldCancel = globalThis.cancelAnimationFrame;
  let now = 0,
    id = 0,
    progress = 0,
    closed = 0;
  const frames = new Map();
  Date.now = () => now;
  globalThis.requestAnimationFrame = (callback) => {
    frames.set(++id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = (key) => frames.delete(key);
  try {
    const signal = new AbortController(),
      timer = createTimer({
        signal: signal.signal,
        update: (p) => {
          progress = p;
        },
        close: () => closed++,
        commit: (action) => action(),
      });
    const advance = (time) => {
      now = time;
      const pending = [...frames.values()];
      frames.clear();
      for (const frame of pending) frame(time);
    };
    timer.set(4.5, false);
    advance(1000);
    assert.equal(progress, 1000 / 4500);
    assert.equal(frames.size, 1);
    timer.set(4.5, false);
    assert.equal(frames.size, 1);
    now = 1250;
    timer.set(4.5, true);
    assert.equal(frames.size, 0);
    advance(6250);
    assert.equal(closed, 0);
    timer.set(4.5, false);
    assert.equal(progress, 1250 / 4500);
    advance(9499);
    assert.equal(closed, 0);
    advance(9500);
    assert.equal(closed, 1);
    assert.equal(progress, 1);
    signal.abort();
    assert.equal(frames.size, 0);
  } finally {
    Date.now = oldNow;
    if (oldRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = oldRaf;
    if (oldCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = oldCancel;
  }
});

test("Holder duration normalization preserves Native false and positive fractions", () => {
  for (const [input, expected] of [
    [undefined, false],
    [null, false],
    [false, false],
    [0, false],
    [-0.2, false],
    [0.25, 0.25],
    [4.5, 4.5],
  ])
    assert.equal(adapted.nativeHolderDuration(input), expected);
  assert.deepEqual(
    adapted.mergeConfig(
      { duration: 4.5, showProgress: true },
      { duration: null, showProgress: undefined },
    ),
    { duration: null, showProgress: true },
  );
});
