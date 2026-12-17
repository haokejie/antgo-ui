// Historical captures keep their original provenance. Replay their public inputs
// against the installed release before using them as cross-version expectations.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { Checkbox, ConfigProvider, Radio, theme } from "antd";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolve } from "../../internal/browser/generated/theme.mjs";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const capture = async (name) =>
  JSON.parse(
    await readFile(new URL(`../../tests/conformance/${name}.json`, import.meta.url), "utf8"),
  );
const useToken = require("antd/lib/theme/useToken").default;
const defaults = require("@ant-design/cssinjs-utils/lib/util/getDefaultComponentToken").default;
const override = require("@ant-design/cssinjs-utils/lib/util/getComponentToken").default;
const prepare = require("antd/lib/radio/style").prepareComponentToken;
function RadioTokenProbe({ read }) {
  const token = useToken()[1];
  const base = defaults("Radio", token, prepare);
  read({ ...base, ...override("Radio", token, base, {}) });
  return null;
}

test("Radio keeps the 56 captured token scopes in the current native package and SDK", async () => {
  const { cases } = await capture("radio-tokens");
  assert.equal(cases.length, 56);
  const algorithms = (names) => names.map((name) => theme[`${name}Algorithm`]);
  function provider(source, child) {
    const options = { ...source };
    if (source.algorithm) options.algorithm = algorithms(source.algorithm);
    options.components = Object.fromEntries(
      Object.entries(source.components ?? {}).map(([name, { token, algorithm }]) => {
        const value = { ...token };
        if (algorithm)
          value.algorithm =
            algorithm.mode === "custom"
              ? algorithms(algorithm.names)
              : algorithm.mode === "inherit";
        return [name, value];
      }),
    );
    return h(ConfigProvider, { theme: options }, child);
  }
  for (const { name, local, parent, expected } of cases) {
    let actual;
    const view = provider(
      local,
      h(RadioTokenProbe, {
        read: (value) => {
          actual = value;
        },
      }),
    );
    renderToStaticMarkup(parent ? provider(parent, view) : view);
    assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, name);
    const parentScope = parent ? resolve(undefined, parent).effective : undefined;
    assert.deepEqual(
      JSON.parse(JSON.stringify(resolve(parentScope, local).components.Radio)),
      expected,
      name,
    );
  }
});

test("Radio.Group keeps omitted, undefined and null selections distinct in the native SSR inputs", async (t) => {
  const { SSR } = await capture("radio-context");
  const warnings = t.mock.method(console, "error", () => {});
  assert.equal(SSR.length, 8);
  const values = { undefined: undefined, null: null, a: "a", b: "b" };
  for (const row of SSR) {
    const { selection, defaultValue } = row.input;
    const group = { name: "parent-name", id: "group" };
    if (selection !== "omitted") group.value = values[selection];
    if (defaultValue !== "omitted") group.defaultValue = values[defaultValue];
    const semantics = [];
    const labels = Object.entries(values).map(([name, value], i) =>
      h(
        Radio,
        {
          value,
          key: name,
          id: `input-${i}`,
          classNames: ({ props }) => {
            semantics.push({
              checked: props.checked,
              checkedOwn: Object.hasOwn(props, "checked"),
              value:
                typeof props.value === "string" ? `string:${props.value}` : String(props.value),
              valueOwn: Object.hasOwn(props, "value"),
              name: props.name,
              disabled: props.disabled,
            });
            return {};
          },
        },
        name,
      ),
    );
    const html = renderToStaticMarkup(h(Radio.Group, group, labels));
    const inputs = [...html.matchAll(/<input([^>]*)>/g)].map(([, attributes]) => ({
      attributes,
      checked: attributes.includes(" checked="),
    }));
    assert.deepEqual(inputs, row.inputs, row.id);
    assert.deepEqual(semantics, row.semantics, row.id);
  }
  for (const entry of warnings.mock.calls)
    assert.match(String(entry.arguments[0]), /value.*should not be null/);
});

test("Checkbox.Group forwards the four semantic parts to members and respects skipGroup", () => {
  const group = {
    classNames: { root: "grouped", item: "member", itemIcon: "box", itemLabel: "caption" },
    styles: {
      item: { color: "red" },
      itemIcon: { borderRadius: 4 },
      itemLabel: { fontWeight: 700 },
    },
  };
  const html = renderToStaticMarkup(
    h(
      Checkbox.Group,
      group,
      h(
        Checkbox,
        { value: "a", classNames: { label: "local" }, style: { color: "green" } },
        "member label",
      ),
      h(Checkbox, { skipGroup: true }, "separate"),
    ),
  );
  const labels = [...html.matchAll(/<label[^>]*>.*?<\/label>/g)].map(([value]) => value);
  assert.equal(labels.length, 2);
  assert.match(html, /<div[^>]*grouped/);
  for (const fragment of [
    "member",
    "box",
    "caption local",
    "color:green",
    "border-radius:4px",
    "font-weight:700",
  ])
    assert.ok(labels[0].includes(fragment), fragment);
  assert.doesNotMatch(labels[1], /member|caption|color:red|border-radius:4px|font-weight:700/);
});
