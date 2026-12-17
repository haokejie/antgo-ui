import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
const List = require("antd/lib/list").default;
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-list-"));
after(() => rm(temporary, { recursive: true, force: true }));
const outfile = path.join(temporary, "logic.mjs");
await build({
  absWorkingDir: root,
  entryPoints: ["components/list/logic.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile,
  nodePaths: [path.join(root, "tools/web/node_modules")],
});
const { prepareList, prepareSSR } = await import(pathToFileURL(outfile).href);
const input = (length, pagination = false, grid) => ({
  length,
  pagination,
  paginationCurrent: pagination.defaultCurrent || 1,
  paginationSize: pagination.defaultPageSize || 10,
  ...(grid ? { grid } : {}),
});

test("List 切片和 RenderItem 局部 index 对照固定原生真实 SSR", () => {
  const dataSource = Array.from({ length: 23 }, (_, i) => ({ key: i, label: `item${i}` }));
  for (const pagination of [
    false,
    {},
    { defaultCurrent: 2 },
    { current: 3, pageSize: 4 },
    { current: 99, pageSize: 10 },
    { current: 0, pageSize: 10 },
    { current: -1, pageSize: 4 },
    { current: 2.5, pageSize: 3.5 },
    { current: 2, pageSize: 10, total: 500 },
    { current: 4, pageSize: 10, total: 500 },
    { current: 1, pageSize: 10, total: 0 },
    { current: 2, pageSize: 0, total: 0 },
  ]) {
    const calls = [];
    renderToStaticMarkup(
      React.createElement(List, {
        dataSource,
        pagination,
        renderItem: (item, index) => {
          calls.push([item.key, index]);
          return React.createElement(List.Item, null, item.label);
        },
      }),
    );
    const plan = prepareList(input(dataSource.length, pagination));
    assert.deepEqual(
      calls,
      plan.indices.map((source, index) => [source, index]),
      JSON.stringify(pagination),
    );
  }
});

test("List Grid 的 SSR 只用 column；响应断点只选最高匹配字段，不回退较小 min", () => {
  const dataSource = [1, 2, 3];
  for (const grid of [
    {},
    { column: 4 },
    { column: 2.5 },
    { xs: 1, lg: 5 },
    { column: 0 },
    { column: -2 },
    { column: 3, lg: 0 },
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(List, {
        dataSource,
        grid,
        renderItem: (n) => React.createElement(List.Item, null, n),
      }),
    );
    const plan = prepareList(input(3, false, grid));
    const wrappers = [...html.matchAll(/<div(?: style="([^"]*)")?>/g)]
      .map((m) => m[1])
      .filter(Boolean)
      .filter((s) => s.startsWith("width:"));
    const expected = plan.colStyle
      ? `width:${plan.colStyle.width};max-width:${plan.colStyle.maxWidth}`
      : null;
    if (expected) assert.deepEqual(wrappers, [expected, expected, expected]);
    else assert.equal(wrappers.length, 0);
  }
  const grid = { column: 4, xs: 1, sm: 2 };
  assert.deepEqual(prepareList({ ...input(1, false, grid), currentBreakpoint: "md" }).colStyle, {
    width: "25%",
    maxWidth: "25%",
  });
  assert.deepEqual(prepareList({ ...input(1, false, grid), currentBreakpoint: "xs" }).colStyle, {
    width: "100%",
    maxWidth: "100%",
  });
});

test("List 同源 CSS 保留 max-width 与 loading 53px 占位", () => {
  const p = prepareSSR({
    ...input(3, false, { column: 4 }),
    style: { part: "root", properties: { color: "red" } },
    loading: false,
  });
  assert.deepEqual(p.styles, [
    { part: "root", properties: { color: "red" } },
    {
      part: "column",
      properties: { width: "25%", "max-width": "25%" },
      order: ["width", "max-width"],
    },
  ]);
  const empty = prepareSSR({ ...input(0), style: { part: "root", properties: {} }, loading: true });
  assert.deepEqual(empty.styles.at(-1), {
    part: "loading",
    properties: { "min-height": "53px" },
    order: ["min-height"],
  });
  const html = renderToStaticMarkup(React.createElement(List, { loading: true }));
  assert.ok(html.includes('style="min-height:53px"'));
});

test("List Item/Meta 的实际 renderability、前缀与水平/垂直结构", () => {
  const meta = renderToStaticMarkup(
    React.createElement(List.Item.Meta, { title: 0, description: false, avatar: "" }),
  );
  assert.ok(meta.includes('<h4 class="ant-list-item-meta-title">0</h4>'));
  assert.ok(!meta.includes("item-meta-avatar"));
  const html = renderToStaticMarkup(
    React.createElement(
      List,
      { prefixCls: "custom-list", itemLayout: "vertical" },
      React.createElement(
        List.Item,
        { extra: 0, actions: ["A", "B"] },
        "Text",
        React.createElement("b", null, "B"),
      ),
    ),
  );
  assert.ok(html.includes('class="ant-list-item"'));
  assert.ok(html.includes('class="ant-list-item-extra">0</div>'));
  assert.ok(html.includes('class="ant-list-item-action-split"'));
  const horizontal = renderToStaticMarkup(
    React.createElement(
      List,
      null,
      React.createElement(List.Item, null, "Text", React.createElement("b", null, "B")),
    ),
  );
  assert.ok(horizontal.includes('class="ant-list-item ant-list-item-no-flex"'));
  assert.ok(!horizontal.includes('class="ant-list-item-main"'));
});

test("pagination only allocates the visible index range", (t) => {
  const from = Array.from;
  t.mock.method(Array, "from", function (items, ...params) {
    if (items.length > 1000) assert.fail("List attempted to allocate indices for hidden pages");
    return Reflect.apply(from, this, [items, ...params]);
  });
  assert.deepEqual(
    prepareList(input(1000000000, { current: 100000000, pageSize: 10 })).indices,
    Array.from({ length: 10 }, (_, i) => 999999990 + i),
  );
});
