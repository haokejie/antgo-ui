import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { build } from "esbuild";
import { fixPosition, getCenter, wheelRatio, zoom } from "../../components/image/native_gen.mjs";

const require = createRequire(import.meta.url),
  base = path.dirname(require.resolve("@rc-component/image/package.json"));
assert.equal(require("@rc-component/image/package.json").version, "1.10.1");
const shim = `let state;let tasks=[];export function prepare(value){state=value;tasks=[]}export function useState(value){state??=value;return [state,next=>{state=typeof next==='function'?next(state):next}]}export function useRef(value){return {current:value}}export function raf(run){tasks.push(run);return tasks.length}export function flush(){for(const run of tasks.splice(0))run();return state}export function isEqual(a,b){return JSON.stringify(a)===JSON.stringify(b)}`;
const result = await build({
  stdin: {
    contents: `import useTransform from ${JSON.stringify(path.join(base, "es/hooks/useImageTransform.js"))};import {prepare,flush} from 'image-hook-shim';export function create(image,min,max,current,callback){prepare(current);return {...useTransform({current:image},min,max,callback),flush}}`,
    resolveDir: base,
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  plugins: [
    {
      name: "hooks",
      setup(api) {
        api.onResolve({ filter: /^(react|@rc-component\/util|image-hook-shim)$/ }, () => ({
          path: "shim",
          namespace: "test",
        }));
        api.onLoad({ filter: /.*/, namespace: "test" }, () => ({ contents: shim, loader: "js" }));
      },
    },
  ],
});
const native = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const initial = { x: 0, y: 0, rotate: 0, scale: 1, flipX: false, flipY: false },
  image = {
    width: 200,
    height: 100,
    offsetWidth: 200,
    offsetHeight: 100,
    offsetLeft: 400,
    offsetTop: 250,
  };
globalThis.document = { documentElement: { clientWidth: 1000, clientHeight: 800 } };
globalThis.window = { innerHeight: 800 };
globalThis.innerWidth = 1000;
globalThis.innerHeight = 800;
test("zoom preserves locked Native center, limits and positional model", () => {
  for (const vector of [
    { ratio: 1.5 },
    { ratio: 100, max: 3 },
    { ratio: 0.1, min: 0.75 },
    { ratio: 0.1, min: 0.75, touch: true },
    {
      ratio: 1.75,
      point: [730, 220],
      current: { ...initial, x: 41, y: -23, scale: 2, rotate: 90 },
    },
  ]) {
    const current = vector.current ?? initial,
      min = vector.min ?? 1,
      max = vector.max ?? 50,
      events = [],
      hook = native.create(image, min, max, current, (event) => events.push(event));
    hook.dispatchZoomChange(
      vector.ratio,
      "zoom",
      vector.point?.[0],
      vector.point?.[1],
      vector.touch,
    );
    const actual = hook.flush();
    const own = zoom(
      current,
      min,
      max,
      image,
      { width: 1000, height: 800, innerWidth: 1000, innerHeight: 800 },
      vector.ratio,
      vector.point?.[0],
      vector.point?.[1],
      vector.touch,
    );
    assert.deepEqual(actual, { ...current, ...own });
    assert.equal(events.length, 1);
    assert.equal(events[0].action, "zoom");
  }
});
test("Native RAF queue keeps first action and captured full transforms", () => {
  const events = [],
    hook = native.create(image, 1, 50, initial, (event) => events.push(event));
  hook.updateTransform({ rotate: 90 }, "rotateRight");
  hook.updateTransform({ flipX: true }, "flipX");
  assert.deepEqual(hook.flush(), { ...initial, flipX: true });
  assert.deepEqual(events, [{ transform: { ...initial, flipX: true }, action: "rotateRight" }]);
  hook.resetTransform("reset");
  assert.equal(events.length, 1);
});
test("wheel, rotated rebound and touch center keep exact Native rules", () => {
  assert.equal(wheelRatio(0, 0.5), undefined);
  assert.equal(wheelRatio(400, 0.5), 1 / 1.5);
  assert.equal(wheelRatio(-50, 0.5), 1.25);
  assert.deepEqual(fixPosition(300, 100, -10, -10, { width: 1000, height: 800 }), { x: 0, y: 0 });
  assert.deepEqual(fixPosition(1400, 100, 30, 350, { width: 1000, height: 800 }), { x: 200 });
  assert.deepEqual(
    getCenter({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 0 }, { x: 100, y: 0 }),
    [100, 0],
  );
  assert.deepEqual(
    getCenter({ x: 2, y: 3 }, { x: 9, y: 10 }, { x: 2, y: 3 }, { x: 9, y: 10 }),
    [2, 3],
  );
});
// Source parsing is checked independently from browser state and does not require React at runtime.
assert.ok(
  (await readFile(path.join(base, "es/hooks/useImageTransform.js"), "utf8")).includes(
    "queue.current.push",
  ),
);
