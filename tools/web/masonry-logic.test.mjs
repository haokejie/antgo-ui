import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const supportArgument = process.argv.find((value) => value.startsWith("--support-root="));
const support = supportArgument ? path.resolve(supportArgument.slice(15)) : root;
const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/motion/package.json").version, "1.4.0");
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  Masonry = require("antd/lib/masonry").default,
  usePositions = require("antd/lib/masonry/hooks/usePositions").default,
  useGutter = require("antd/lib/grid/hooks/useGutter").default,
  breakpointModule = require("antd/lib/grid/hooks/useBreakpoint"),
  nativeDiff = require("@rc-component/motion/lib/util/diff");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-masonry-"));
after(() => rm(temporary, { recursive: true, force: true }));
const outfile = path.join(temporary, "candidate.mjs");
await build({
  absWorkingDir: root,
  stdin: {
    contents:
      'export * from "./components/masonry/logic";export * from "./components/masonry/native_gen.mjs";export {computedValue,readComputed} from "./internal/browser/shared/computed";',
    resolveDir: root,
    loader: "ts",
  },
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  nodePaths: [path.join(root, "tools/web/node_modules")],
  plugins:
    support === root
      ? []
      : [
          {
            name: "explicit-support-checkout",
            setup(builder) {
              builder.onResolve({ filter: /^\.\/internal\// }, (args) => ({
                path: `${path.resolve(support, args.path)}.ts`,
              }));
              builder.onResolve({ filter: /^\.\.\/\.\.\/internal\// }, (args) => ({
                path: `${path.resolve(support, "components/masonry", args.path)}.ts`,
              }));
            },
          },
        ],
});
const candidate = await import(pathToFileURL(outfile).href);
const { computedValue, presentation, prepareSSR, pointKeys, screensFor } = candidate;
function Probe({ call, output }) {
  output.value = call();
  return null;
}
function hook(call) {
  const output = {};
  renderToStaticMarkup(React.createElement(Probe, { call, output }));
  return output.value;
}
function nativeColumn(columns, screens) {
  const previous = breakpointModule.default;
  let output;
  breakpointModule.default = () => screens;
  try {
    renderToStaticMarkup(
      React.createElement(Masonry, {
        columns,
        classNames: ({ props }) => {
          output = props.columns;
          return {};
        },
      }),
    );
  } finally {
    breakpointModule.default = previous;
  }
  return output;
}
const semantics = pointKeys.map((key) => ({
  key,
  classNames: { root: "caller-root", item: "caller-item" },
  styles: [
    { part: "root", properties: {} },
    { part: "item", properties: {} },
  ],
}));
function wire(items = [], columns, gutter = 0) {
  return {
    rootPrefix: "private.root",
    items: items.map((item, index) => ({
      key: computedValue(item.key ?? index),
      data: computedValue(item),
      render: false,
    })),
    columns: computedValue(columns),
    gutter: computedValue(gutter),
    semantics,
  };
}

test("Masonry 断点列数和 gutter 对照真实组件及 Grid hook", () => {
  for (const point of pointKeys) {
    const screens = screensFor(point);
    for (const columns of [undefined, null, 0, 4, { xs: 2 }, { sm: 3, lg: 5 }, { xs: 0, md: 4 }]) {
      assert.equal(
        candidate.nativeColumns(columns, screens),
        nativeColumn(columns, screens),
        `${point}/${JSON.stringify(columns)}`,
      );
    }
    for (const gutter of [
      0,
      8,
      [8, 12],
      [{ xs: 4, lg: 20 }, { md: 6 }],
      { sm: 10, xxl: 30 },
      [null, undefined],
    ]) {
      assert.deepEqual(
        candidate.nativeGutter(gutter, screens),
        hook(() => useGutter(gutter, screens)),
      );
    }
  }
});

test("Masonry 实测排布保数字键、指定列和原生边界", () => {
  for (const [heights, count, gutter] of [
    [[], 3, 0],
    [
      [
        [1, 56],
        ["1", 20],
        ["last", 90],
      ],
      2,
      12,
    ],
    [
      [
        ["a", 999, 7],
        ["b", 10, null],
        ["c", 42, 0],
      ],
      3,
      8,
    ],
    [
      [
        ["a", 16, -1],
        ["b", 24, 0.5],
      ],
      3,
      0,
    ],
    [[["a", 16]], 0, 0],
  ]) {
    assert.deepEqual(
      candidate.nativePositions(heights, count, gutter),
      hook(() => usePositions(heights, count, gutter)),
    );
  }
  for (const count of [-1, 2.5]) {
    assert.throws(() => candidate.nativePositions([], count, 0), RangeError);
    assert.throws(() => hook(() => usePositions([], count, 0)), RangeError);
  }
  const previous = [{ key: "a" }, { key: "b" }, { key: "c" }];
  const next = [{ key: "c" }, { key: "b" }, { key: "d" }];
  assert.deepEqual(candidate.diffKeys(previous, next), nativeDiff.diffKeys(previous, next));
  assert.deepEqual(
    candidate.parseKeys([{ key: 1 }, { key: "b" }]),
    nativeDiff.parseKeys([{ key: 1 }, { key: "b" }]),
  );
});

test("Masonry SSR 空根与布局几何保持原生优先级", () => {
  let renders = 0;
  const items = [
    { key: "a", height: 999 },
    { key: "b", children: false },
  ];
  const html = renderToStaticMarkup(
    React.createElement(Masonry, {
      items,
      itemRender: () => {
        renders++;
        return "content";
      },
    }),
  );
  assert.equal(renders, 0);
  assert.equal(html.includes("masonry-item"), false);
  assert.match(html, /style="height:0"/);
  const config = wire(items, 2, [8, 12]);
  const ssr = prepareSSR({ id: "masonry-owner", config });
  assert.equal(ssr.height, 0);
  assert.deepEqual(ssr.parts, ["root"]);
  const result = presentation(
    "masonry-owner",
    config,
    "lg",
    [
      ["a", 56],
      ["b", 80],
    ],
    true,
  );
  assert.equal(result.height, 80);
  assert.deepEqual(
    [...result.positions],
    [
      ["a", { column: 0, top: 0 }],
      ["b", { column: 1, top: 0 }],
    ],
  );
  assert.equal(
    result.styles[0].styles[1].properties["--privateroot-masonry-item-width"],
    "calc((100% + 8px) / 2)",
  );
  assert.equal(result.styles[0].styles[1].properties.top, "0px");
  const styled = structuredClone(config);
  styled.semantics.find((state) => state.key === "lg").styles[0].properties.height = "120px";
  styled.semantics.find((state) => state.key === "lg").styles[1].properties.top = "999px";
  const final = presentation(
    "masonry-owner",
    styled,
    "lg",
    [
      ["a", 56],
      ["b", 80],
    ],
    true,
  );
  assert.equal(final.styles[0].styles[0].properties.height, "120px");
  assert.equal(final.styles[0].styles[1].properties.top, "0px");
});
