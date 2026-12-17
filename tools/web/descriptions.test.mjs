import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Descriptions = require("antd/lib/descriptions").default;
const ConfigProvider = require("antd/lib/config-provider").default;
const useItems = require("antd/lib/descriptions/hooks/useItems").default;
const useRow = require("antd/lib/descriptions/hooks/useRow").default;
const { matchScreen } = require("antd/lib/_util/responsiveObserver");
const defaults = require("antd/lib/descriptions/constant").default;
const h = React.createElement;

function HookProbe({ fn, args, capture }) {
  capture(fn(...args));
  return null;
}
function hook(fn, ...args) {
  let result;
  renderToStaticMarkup(
    h(HookProbe, {
      fn,
      args,
      capture: (value) => {
        result = value;
      },
    }),
  );
  return result;
}

// These are the installed, locked upstream hooks, not a second layout algorithm.
export function nativeRows(column, items, screens = {}, children) {
  const resolved = hook(useItems, screens, items, children);
  const count =
    typeof column === "number"
      ? column
      : (matchScreen(screens, column) ?? matchScreen(screens, defaults) ?? 3);
  return { column: count, items: resolved, rows: hook(useRow, count, resolved) };
}
function rows(result) {
  return result.rows.map((row) => row.map((item) => [item.key, item.span ?? null]));
}
function render(props, children) {
  return renderToStaticMarkup(
    h(ConfigProvider, { theme: { hashed: false } }, h(Descriptions, props, children)),
  );
}
function cells(html) {
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((cell) => ({
      tag: cell[1],
      span: /colSpan="([^"]+)"/i.exec(cell[2])?.[1] ?? "1",
      text: cell[3].replace(/<[^>]*>/g, ""),
    })),
  );
}
const items = (...spans) =>
  spans.map((span, i) => ({ key: `k${i}`, span, label: `L${i}`, children: `V${i}` }));

test("Descriptions oracle uses the exact production package versions", () => {
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
});

test("Descriptions real SSR starts with empty screens and three columns", () => {
  const input = items({ xs: 3, lg: 2 }, undefined, undefined, undefined);
  const result = nativeRows({ xs: 1, lg: 5 }, input);
  assert.equal(result.column, 3);
  assert.equal(result.items[0].span, undefined);
  assert.deepEqual(rows(result), [
    [
      ["k0", null],
      ["k1", null],
      ["k2", null],
    ],
    [["k3", 3]],
  ]);
  assert.deepEqual(cells(render({ column: { xs: 1, lg: 5 }, items: input })), [
    [
      { tag: "td", span: "1", text: "L0V0" },
      { tag: "td", span: "1", text: "L1V1" },
      { tag: "td", span: "1", text: "L2V2" },
    ],
    [{ tag: "td", span: "3", text: "L3V3" }],
  ]);
});

test("Descriptions uses cumulative breakpoint fallback including xxxl", () => {
  const screens = { xs: false, sm: true, md: true, lg: true, xl: false, xxl: false, xxxl: false };
  assert.equal(nativeRows({ md: 2 }, items(1), screens).column, 2);
  assert.equal(nativeRows({ xs: 7 }, items(1), { xs: true, sm: true }).column, 7);
  assert.equal(nativeRows({ xl: 5 }, items(1), screens).column, 3);
  assert.equal(
    nativeRows(undefined, items(1), { ...screens, xl: true, xxl: true, xxxl: true }).column,
    4,
  );
  assert.equal(nativeRows(undefined, items(1), { xs: true }).column, 1);
  assert.equal(nativeRows(undefined, items(1), { sm: true }).column, 2);
  assert.equal(nativeRows(0, [], screens).column, 0);
  assert.equal(nativeRows(2.5, [], screens).column, 2.5);
});

test("Descriptions clips overflow in its current row and fills the trailing item", () => {
  assert.deepEqual(rows(nativeRows(3, items(2, 2, "filled", undefined))), [
    [
      ["k0", 2],
      ["k1", 1],
    ],
    [["k2", 3]],
    [["k3", 3]],
  ]);
  assert.deepEqual(rows(nativeRows(3, items(1, "filled", "filled"))), [
    [
      ["k0", 1],
      ["k1", 2],
    ],
    [["k2", 3]],
  ]);
  assert.deepEqual(rows(nativeRows(2.5, items(0.5, 1, "filled"))), [
    [
      ["k0", 0.5],
      ["k1", 1],
      ["k2", null],
    ],
  ]);
  const zero = nativeRows(3, items(0, 1));
  assert.equal(zero.items[0].span, 0);
  assert.deepEqual(rows(zero), [
    [
      ["k0", 0],
      ["k1", 2],
    ],
  ]);
});

test("Descriptions resolves item breakpoints before row packing without mutating input", () => {
  const input = items({ xs: 1, sm: 2, md: 3 }, "filled");
  const before = JSON.stringify(input);
  assert.deepEqual(rows(nativeRows(4, input, { xs: true })), [
    [
      ["k0", 1],
      ["k1", 3],
    ],
  ]);
  assert.deepEqual(rows(nativeRows(4, input, { sm: true, md: true, lg: true })), [
    [
      ["k0", 3],
      ["k1", null],
    ],
  ]);
  assert.equal(JSON.stringify(input), before);
});

test("Descriptions SSR distinguishes horizontal cells and the two vertical rows", () => {
  const input = items(2, 1);
  assert.deepEqual(cells(render({ column: 3, bordered: true, items: input })), [
    [
      { tag: "th", span: "1", text: "L0" },
      { tag: "td", span: "3", text: "V0" },
      { tag: "th", span: "1", text: "L1" },
      { tag: "td", span: "1", text: "V1" },
    ],
  ]);
  assert.deepEqual(cells(render({ column: 3, bordered: true, layout: "vertical", items: input })), [
    [
      { tag: "th", span: "2", text: "L0" },
      { tag: "th", span: "1", text: "L1" },
    ],
    [
      { tag: "td", span: "2", text: "V0" },
      { tag: "td", span: "1", text: "V1" },
    ],
  ]);
  const plain = render({ column: 3, colon: false, items: input });
  assert.equal((plain.match(/ant-descriptions-item-no-colon/g) ?? []).length, 2);
  assert.equal(
    render({ column: 3, colon: false, bordered: true, items: input }).includes("item-no-colon"),
    false,
  );
});

test("Descriptions SSR preserves renderable zero and explicit empty items", () => {
  for (const value of [false, "", null, undefined]) {
    const html = render({
      title: value,
      extra: value,
      items: [{ key: "k", label: value, children: value }],
    });
    assert.equal(html.includes("ant-descriptions-header"), false);
    assert.equal(html.includes("ant-descriptions-item-label"), false);
    assert.equal(html.includes("ant-descriptions-item-content"), false);
  }
  const zero = render({ title: 0, extra: 0, items: [{ key: "k", label: 0, children: 0 }] });
  assert.equal(zero.includes("ant-descriptions-header"), true);
  assert.deepEqual(cells(zero), [[{ tag: "td", span: "3", text: "00" }]]);
  const child = h(Descriptions.Item, { key: "legacy", label: "Label" }, "Child");
  assert.deepEqual(cells(render({ items: [] }, child)), []);
  assert.deepEqual(cells(render({}, child)), [[{ tag: "td", span: "3", text: "LabelChild" }]]);
});

test("Descriptions semantic callbacks receive resolved props and merge at native parts", () => {
  let resolved;
  const html = render({
    bordered: true,
    column: { xs: 1 },
    size: "small",
    title: "Title",
    extra: "Extra",
    labelStyle: { color: "red" },
    styles: ({ props }) => {
      resolved = props;
      return { label: { color: "blue" }, content: { paddingLeft: 7 } };
    },
    items: [
      {
        key: "a",
        label: "A",
        children: "Value",
        span: "filled",
        styles: { label: { color: "green" } },
      },
    ],
  });
  assert.equal(resolved.column, 3);
  assert.equal(resolved.size, "small");
  assert.deepEqual(
    resolved.items.map(({ key, span, filled }) => ({ key, span, filled })),
    [{ key: "a", span: undefined, filled: true }],
  );
  assert.match(html, /<th[^>]*style="color:green"/);
  assert.match(html, /<td[^>]*style="padding-left:7px"/);
  assert.match(render({ items: items(1), size: "middle" }), /ant-descriptions-medium/);
  for (const size of [undefined, "default", "large"])
    assert.doesNotMatch(render({ items: items(1), size }), /ant-descriptions-(small|medium)/);
});
