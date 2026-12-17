import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url),
  Native = require("@rc-component/pagination").default,
  realm = vm.createContext({});
vm.runInContext(
  await readFile(new URL("../../components/pagination/logic.js", import.meta.url), "utf8"),
  realm,
);
const logic = realm.AntgoPagination;
const plain = (value) => JSON.parse(JSON.stringify(value));
function oracle(props, hidden = {}) {
  const calls = [],
    html = renderToStaticMarkup(
      React.createElement(Native, {
        ...props,
        showSizeChanger: false,
        onChange() {},
        itemRender(page, type) {
          const key = `${type}:${String(page)}`;
          calls.push(key);
          return hidden[key]
            ? false
            : React.createElement("button", {
                type: "button",
                "data-kind": type,
                "data-page": String(page),
              });
        },
      }),
    );
  const attribute = (source, name) =>
    new RegExp(`(?:^| )${name}="([^"]*)"`).exec(source)?.[1] ?? null;
  const items = [...html.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)].flatMap(([, attrs, body]) => {
    const type = /data-kind="([^"]*)"/.exec(body)?.[1],
      page = /data-page="([^"]*)"/.exec(body)?.[1];
    if (!type || page === undefined) return [];
    const classes = (attribute(attrs, "class") ?? "").split(" ");
    return [
      {
        type,
        page,
        active: classes.includes("rc-pagination-item-active"),
        disabled:
          classes.includes("rc-pagination-disabled") ||
          classes.includes("rc-pagination-item-disabled"),
        afterJump: classes.includes("rc-pagination-item-after-jump-prev"),
        beforeJump: classes.includes("rc-pagination-item-before-jump-next"),
        tabIndex: attribute(body, "tabindex"),
        ariaDisabled: attribute(body, "aria-disabled"),
        ariaCurrent: attribute(body, "aria-current"),
        buttonDisabled: /<button\b[^>]*\bdisabled=""/.test(body),
        parentTab: attribute(attrs, "tabindex"),
      },
    ];
  });
  return { calls, items };
}
test("shared Pagination window and renderer calls match actual rc-pagination SSR", () => {
  const vectors = [];
  for (const total of [0, 1, 70, 500])
    for (const current of [1, 3, 5, 25])
      for (const showLessItems of [false, true])
        vectors.push({ total, current, pageSize: 10, showLessItems });
  vectors.push(
    { total: 500, current: 25, pageSize: 10, showPrevNextJumpers: false },
    { total: 20, current: 3, pageSize: 10, simple: true },
    { total: 500, defaultCurrent: 25, defaultPageSize: 10, simple: { readOnly: true } },
    { total: 500, current: 5, disabled: true },
    { total: 1, hideOnSinglePage: true },
    { total: 500, current: -4, pageSize: 10 },
    { total: 500, current: null, pageSize: 10 },
  );
  for (const props of vectors)
    for (const hidden of [{}, { "jump-prev:20": true, "page:25": true, "next:26": true }]) {
      const input = { boundary: 50, ...props },
        initial = logic.initial(input),
        result = logic.plan(input, initial.current, initial.pageSize, hidden),
        expected = oracle(props, hidden);
      assert.deepEqual(
        plain(result.calls.map((call) => call.key)),
        expected.calls,
        JSON.stringify(props),
      );
      const actual = result.items.map((item) => ({
        type: item.type,
        page: item.page,
        active: item.active,
        disabled: !!item.disabled || !!item.disabledClass,
        afterJump: !!item.afterJump,
        beforeJump: !!item.beforeJump,
        tabIndex: String(item.tabIndex),
        ariaDisabled: item.controlDisabled ? "true" : null,
        ariaCurrent: item.active ? "page" : null,
        buttonDisabled: item.controlDisabled,
        parentTab: null,
      }));
      assert.deepEqual(plain(actual), expected.items, JSON.stringify({ props, hidden }));
    }
});
const nativeSource = await readFile(
  path.join(path.dirname(require.resolve("@rc-component/pagination")), "Pagination.js"),
  "utf8",
);
function body(name, next) {
  const start = nativeSource.indexOf(`function ${name}(`),
    end = nativeSource.indexOf(`\n  function ${next}(`, start);
  assert.ok(start >= 0 && end > start, `${name} native source boundary`);
  const close = nativeSource.indexOf("\n  }", start) + 4;
  assert.ok(close > start && close <= end, `${name} native closing boundary`);
  return nativeSource.slice(start, close).trim();
}
const calculate = /function calculatePage\([\s\S]*?\n\}/.exec(nativeSource)?.[0];
assert.ok(calculate);
test("simple input parsing preserves the fixed native empty, invalid and numeric coercions", () => {
  const getValidValue = new Function(
    "internalInputVal",
    "pageSize",
    "total",
    `${calculate};return (${body("getValidValue", "isValid")});`,
  );
  for (const previous of ["", 1, 8])
    for (const text of ["", "garbage", "0", "2.5", "1e2", "-3", " 2 ", "Infinity"])
      assert.equal(
        logic.input(text, previous, 10, 95),
        getValidValue(previous, 10, 95)({ target: { value: text } }),
      );
});
test("page changes match the original handler and notify only native accepted attempts", () => {
  const nativeInteger = /function isInteger\([\s\S]*?\n\}/.exec(nativeSource)?.[0];
  assert.ok(nativeInteger);
  const isValid = body("isValid", "handleKeyDown"),
    handler = body("handleChange", "prevHandle");
  const change = handler;
  assert.ok(change.endsWith("}"));
  for (const total of [0, 95, 95.5])
    for (const disabled of [false, true])
      for (const page of [-2, 0, 1, 4, 100, Infinity, "3"]) {
        const calls = [],
          states = [],
          inputValues = [],
          current = 1,
          input = 1,
          pageSize = 10;
        const invoke = new Function(
          "current",
          "total",
          "disabled",
          "pageSize",
          "internalInputVal",
          "setInternalInputVal",
          "setCurrent",
          "onChange",
          `${calculate};${nativeInteger};${isValid};return (${change});`,
        )(
          current,
          total,
          disabled,
          pageSize,
          input,
          (v) => inputValues.push(v),
          (v) => states.push(v),
          (...v) => calls.push(v),
        );
        const result = invoke(page),
          actual = logic.change({ total, disabled }, current, pageSize, input, page);
        assert.equal(actual.result, result);
        assert.equal(actual.accepted, calls.length > 0);
        assert.deepEqual(plain(actual.accepted ? [actual.current] : []), states);
        assert.deepEqual(
          plain(actual.accepted && actual.input !== input ? [actual.input] : []),
          inputValues,
        );
        assert.deepEqual(plain(actual.accepted ? [[actual.result, pageSize]] : []), calls);
      }
});

test("size changes use the original old-current callback order and native zero-page rule", () => {
  const source = body("changePageSize", "handleChange");
  for (const total of [0, 95, 245])
    for (const current of [1, 5, 20])
      for (const size of [0, 10, 20, 50]) {
        const events = [],
          values = [],
          inputs = [],
          states = [];
        new Function(
          "current",
          "pageSize",
          "total",
          "setPageSize",
          "setInternalInputVal",
          "onShowSizeChange",
          "setCurrent",
          "onChange",
          `${calculate};return (${source});`,
        )(
          current,
          10,
          total,
          (value) => values.push(value),
          (value) => inputs.push(value),
          (...args) => events.push({ type: "size", current: args[0], pageSize: args[1] }),
          (value) => states.push(value),
          (...args) =>
            events.push({ type: "change", current: args[0], pageSize: args[1], ...args[2] }),
        )(size);
        // The native closure receives the already-clamped current, as in render.
        const actual = logic.resize({ total }, current, 10, size);
        const effectiveCurrent = logic.current(current, 10, total);
        if (current !== effectiveCurrent) continue;
        assert.deepEqual(
          Array.from(actual.events, (event) => ({
            type: event.type,
            current: event.current,
            pageSize: event.pageSize,
            ...(event.type === "change" ? { recommendPage: event.recommendPage } : {}),
          })),
          events,
        );
        assert.deepEqual([actual.pageSize], values);
        assert.deepEqual([actual.input], inputs);
        assert.deepEqual([actual.current], states);
      }
});
