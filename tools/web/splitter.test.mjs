import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
assert.equal(require("antd/package.json").version, "6.6.7");
const directory = await mkdtemp(path.join(os.tmpdir(), "antgo-splitter-")),
  output = path.join(directory, "logic.mjs");
after(() => rm(directory, { recursive: true, force: true }));
await build({
  entryPoints: [fileURLToPath(new URL("../../components/splitter/logic.ts", import.meta.url))],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: output,
});
const actual = await import(pathToFileURL(output).href);
async function native(name, dependencies = {}) {
  dependencies = {
    _toConsumableArray: require("@babel/runtime/helpers/toConsumableArray"),
    ...dependencies,
  };
  const source = await readFile(require.resolve(`antd/es/splitter/${name}`), "utf8"),
    tree = ts.createSourceFile("native.js", source, ts.ScriptTarget.Latest, true),
    functions = tree.statements.filter(ts.isFunctionDeclaration),
    code = functions
      .map((node) =>
        node
          .getText(tree)
          .replace(/^export default /, "")
          .replace(/^export /, ""),
      )
      .join("\n");
  const last = functions.at(-1)?.name?.text;
  assert.ok(last);
  return new Function(...Object.keys(dependencies), `${code};return ${last};`)(
    ...Object.values(dependencies),
  );
}
const auto = await native("hooks/sizeUtil"),
  hooks = {
    useMemo: (callback) => callback(),
    useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}],
  },
  sizes = await native("hooks/useSizes", {
    React: hooks,
    isNonNullable: (v) => v !== null && v !== undefined,
    autoPtgSizes: auto,
  }),
  resizeInfo = await native("hooks/useResizable", { React: hooks });
function item(props = {}) {
  return {
    resizable: true,
    collapseStart: false,
    collapseEnd: false,
    showCollapseIcon: "auto",
    destroyOnHidden: false,
    ...props,
  };
}
function nativeItems(items) {
  return items.map((item) => ({
    ...item,
    collapsible: {
      start: item.collapseStart,
      end: item.collapseEnd,
      showCollapsibleIcon:
        item.showCollapseIcon === "auto" ? "auto" : item.showCollapseIcon === "true",
    },
  }));
}
function candidateInfo(value) {
  return value.map((info) => ({
    resizable: info.resizable,
    startCollapsible: info.startCollapsible,
    endCollapsible: info.endCollapsible,
    showStart: String(info.showStartCollapsibleIcon),
    showEnd: String(info.showEndCollapsibleIcon),
  }));
}

test("Splitter比例填充与固定sizeUtil一致，包含边界冲突、零面板和比例缩放", () => {
  const vectors = [
    [
      [undefined, undefined],
      [0, 0],
      [1, 1],
    ],
    [
      [0.8, undefined],
      [0, 0.3],
      [1, 0.7],
    ],
    [
      [0.8, 0.4, undefined],
      [0, 0, 0],
      [1, 1, 1],
    ],
    [
      [0, 0],
      [0.3, 0.3],
      [1, 1],
    ],
    [
      [0.2, 0.2],
      [0, 0],
      [0.6, 0.6],
    ],
    [
      [0.1, 0.9],
      [0.3, 0.3],
      [0.5, 0.5],
    ],
    [
      [0, 0.9, 0.1],
      [0.2, 0.1, 0.1],
      [0.4, 0.5, 0.9],
    ],
    [
      [undefined, undefined],
      [0.6, 0.6],
      [0.3, 0.3],
    ],
    [
      [1, undefined, undefined],
      [0, 0.1, 0.3],
      [1, 0.4, 0.5],
    ],
    [[], [], []],
  ];
  for (const [input, min, max] of vectors)
    assert.deepEqual(actual.autoPercent(input, min, max), auto(input, min, max));
});

test("Splitter SSR原始尺寸及测量后尺寸、min/max按真实useSizes计算", () => {
  const vectors = [
    [item(), item()],
    [item({ defaultSize: "20%" }), item({ defaultSize: 100 }), item()],
    [item({ size: 150 }), item({ defaultSize: "80%" })],
    [item({ size: null, defaultSize: 80 }), item({ defaultSize: "50%" })],
    [item({ defaultSize: 0, min: 100 }), item()],
    [item({ defaultSize: 0.1, min: "10%", max: "70%" }), item({ defaultSize: 0.2 })],
    [item({ defaultSize: "" }), item({ defaultSize: "75%" })],
  ];
  for (const items of vectors)
    for (const container of [undefined, 0, 400, 639.5]) {
      const native = sizes(nativeItems(items), container),
        candidate = actual.resolveSizes(
          items,
          items.map((item) => item.defaultSize),
          container,
        );
      assert.deepEqual(
        [candidate.sizes, candidate.px, candidate.percent, candidate.mins, candidate.maxs],
        native.slice(0, 5),
      );
    }
});

test("Splitter折叠按钮、可拖动状态与RTL交换直接核对useResizable", () => {
  for (const mode of ["auto", "true", "false"])
    for (const reverse of [false, true]) {
      const items = [
        item({ collapseEnd: true, showCollapseIcon: mode, min: 10 }),
        item({ collapseStart: true, collapseEnd: true, showCollapseIcon: "false" }),
        item({ collapseStart: true, resizable: false }),
      ];
      for (const px of [
        [100, 200, 100],
        [0, 200, 200],
        [100, 0, 300],
        [0, 0, 400],
      ])
        assert.deepEqual(
          actual.resizable(items, px, reverse),
          candidateInfo(resizeInfo(nativeItems(items), px, reverse)),
        );
    }
});

test("Splitter拖动约束、负向重合索引与折叠恢复直接调用useResize", async () => {
  const state = [],
    refs = [];
  let cursor = 0,
    refCursor = 0,
    currentSizes;
  const React = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [
        state[index],
        (next) => {
          state[index] = next;
        },
      ];
    },
    useRef(initial) {
      const index = refCursor++;
      if (!(index in refs)) refs[index] = { current: initial };
      return refs[index];
    },
  };
  const nativeResize = await native("hooks/useResize", { React, getPtg: actual.getPercent });
  for (const reverse of [false, true]) {
    state.length = 0;
    refs.length = 0;
    const items = [
      item({ min: 40, max: "80%", collapseEnd: true }),
      item({ collapseStart: true, collapseEnd: true }),
      item({ min: "10%", collapseStart: true }),
    ];
    currentSizes = [120, 180, 100];
    const render = () => {
      cursor = 0;
      refCursor = 0;
      return nativeResize(
        nativeItems(items),
        resizeInfo(nativeItems(items), currentSizes, reverse),
        currentSizes.map((n) => n / 400),
        400,
        (next) => {
          currentSizes = next;
        },
        reverse,
      );
    };
    let handlers = render();
    handlers[0](1);
    handlers = render();
    let moving = { index: 1, confirmed: false },
      cache = [...currentSizes];
    for (const offset of [-300, -20, 100, 500]) {
      const wanted = handlers[1](1, offset),
        result = actual.resize(
          items,
          actual.resizable(items, cache, reverse),
          cache,
          moving,
          1,
          offset,
          400,
        );
      assert.deepEqual(result.sizes, wanted);
      moving = result.moving;
      handlers = render();
    }
    const saved = [];
    for (const direction of ["start", "start", "end", "end"]) {
      const prior = [...currentSizes],
        wanted = handlers[3](0, direction),
        result = actual.collapse(items, prior, 0, direction, reverse, saved, 400);
      assert.deepEqual(result.sizes, wanted);
      saved.splice(0, saved.length, ...result.cache);
      handlers = render();
    }
  }
});
