import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const native = require("antd/lib/watermark/utils");
const useClips = require("antd/lib/watermark/useClips").default;
const useCache = require("antd/lib/watermark/useSingletonCache").default;
let candidate, nativeClips, nativeCache, temporary;
const globals = new Map(
  ["document", "HTMLImageElement", "HTMLElement"].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]),
);

function Probe() {
  nativeClips = useClips();
  nativeCache = useCache();
  return null;
}

before(async () => {
  assert.equal(require("antd/package.json").version, "6.6.7");
  renderToStaticMarkup(React.createElement(Probe));
  temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-watermark-"));
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  await build({
    stdin: {
      resolveDir: root,
      contents:
        'export * from "./components/watermark/clips.ts";export * from "./components/watermark/types.ts";',
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: path.join(temporary, "watermark.mjs"),
  });
  candidate = await import(pathToFileURL(path.join(temporary, "watermark.mjs")));
});
after(async () => {
  for (const [name, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const font = {
  color: "rgba(0,0,0,.15)",
  fontSize: 16,
  fontWeight: 400,
  fontStyle: "normal",
  fontFamily: "sans-serif",
  textAlign: "center",
};
test("content lines and canvas font match the actual locked utilities", () => {
  for (const content of [
    undefined,
    "",
    "Ant Design",
    [],
    ["A", "B"],
    { text: "override", font: { fontSize: 0, fontWeight: 700 } },
    [
      "A",
      {
        text: "B",
        font: { fontSize: "20", fontStyle: "italic", color: "", fontFamily: undefined },
      },
    ],
  ]) {
    assert.deepEqual(candidate.contentLines(content, font), native.getContentLines(content, font));
  }
  for (const change of [
    {},
    { fontSize: "16px" },
    { fontWeight: "bold", fontStyle: "none", fontSize: 0 },
  ])
    for (const ratio of [1, 1.5, 2])
      for (const height of [undefined, 0, 64])
        assert.equal(
          candidate.canvasFont({ ...font, ...change }, ratio, height),
          native.getCanvasFont({ ...font, ...change }, ratio, height),
        );
});

function environment() {
  const log = [];
  class Element {
    nodeType = 1;
    nodeName = "IMG";
  }
  class Image extends Element {
    image = true;
  }
  globalThis.HTMLElement = Element;
  globalThis.HTMLImageElement = Image;
  let serial = 0;
  const normalize = (value) =>
    value?.canvasID === undefined
      ? value instanceof Image
        ? "image"
        : value
      : `canvas:${value.canvasID}`;
  globalThis.document = {
    createElement(name) {
      assert.equal(name, "canvas");
      const id = serial++;
      const ctx = {};
      for (const key of ["font", "fillStyle", "textAlign", "textBaseline"])
        Object.defineProperty(ctx, key, {
          set(value) {
            log.push([id, key, value]);
          },
        });
      for (const method of ["save", "translate", "rotate", "drawImage", "fillText"])
        ctx[method] = (...args) => log.push([id, method, ...args.map(normalize)]);
      return {
        canvasID: id,
        getContext(kind) {
          assert.equal(kind, "2d");
          log.push([id, "getContext"]);
          return ctx;
        },
        setAttribute(name, value) {
          log.push([id, "attr", name, value]);
        },
        toDataURL() {
          log.push([id, "data"]);
          return `data:canvas-${id}`;
        },
      };
    },
  };
  return { log, Image };
}

test("native canvas calls, clipping geometry and DPR retain exact arithmetic", () => {
  const lines = [
    { text: "A", font },
    { text: "B", font: { ...font, fontSize: 20, fontStyle: "italic" } },
  ];
  const vectors = [
    [-22, 1, 120, 64, 100, 100],
    [0, 2, 0, 0, 0, 0],
    [90, 1.5, 100.25, 30.5, 18.5, -2],
    [-45, 3, 20, 100, -5, 1],
    [12.5, 2, 0, 12, 1, 10],
  ];
  for (const vector of vectors) {
    let env = environment();
    const expected = nativeClips(lines, ...vector),
      calls = env.log;
    env = environment();
    assert.deepEqual(candidate.clips(lines, ...vector), expected);
    assert.deepEqual(env.log, calls);
  }
  let env = environment();
  const expected = nativeClips(new env.Image(), -22, 2, 120, 64, 100, 100),
    calls = env.log;
  env = environment();
  assert.deepEqual(candidate.clips(new env.Image(), -22, 2, 120, 64, 100, 100), expected);
  assert.deepEqual(env.log, calls);
});

test("the one-entry cache follows native image identity filtering and text color values", () => {
  const env = environment();
  const first = new env.Image(),
    second = new env.Image();
  let calls = 0;
  const params = (image) => [image, -22, 2, 120, 64, 100, 100];
  assert.equal(
    nativeCache(params(first), () => ++calls),
    1,
  );
  assert.equal(
    nativeCache(params(second), () => ++calls),
    1,
  );
  assert.equal(candidate.cacheKey(...params(first)), candidate.cacheKey(...params(second)));
  const line = (color) => [{ text: "A", font: { ...font, color } }];
  assert.equal(
    candidate.cacheKey(line({ kind: "string", value: "red" }), 1),
    candidate.cacheKey(line("red"), 1),
  );
  assert.notEqual(candidate.cacheKey(line("red"), 1), candidate.cacheKey(line("blue"), 1));
});
