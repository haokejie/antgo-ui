import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "../../tools/web/node_modules/esbuild/lib/main.js";

let api;
before(async () => {
  const result = await build({
    stdin: {
      resolveDir: new URL("../../", import.meta.url).pathname,
      loader: "ts",
      contents:
        'export {tableSpec} from "./components/table/logic"; export {initial,plan,transition} from "./components/table/native_gen.mjs"; export {Models} from "./internal/browser/runtime/models";',
    },
    nodePaths: [new URL("../../tools/web/node_modules", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});
const literal = (value) => ({ op: "literal", value }),
  field = (name) => ({ op: "get", args: [{ op: "value" }, literal(name)] }),
  config = (column) => ({
    prefix: "ant-table",
    rows: [],
    columns: [
      {
        key: "name",
        title: "Name",
        titleValue: "Name",
        class: "",
        align: "",
        filterResetToDefaultFilteredValue: false,
        ...column,
      },
    ],
    locale: { filterConfirm: "Apply", filterReset: "Reset", filterSearchPlaceholder: "Find" },
  });

test("Table filter wire keeps boolean binding live and evaluates search against original input and item", () => {
  const models = new api.Models([{ name: "open", codec: { kind: "boolean" }, initial: false }]),
    value = config({
      filters: [{ text: "Alpha", value: "a" }],
      filtered: true,
      filterOnClose: false,
      filterMode: "tree",
      filterSearchExpression: {
        op: "equal",
        args: [field("input"), { op: "get", args: [field("record"), literal("text")] }],
      },
      filterDropdownProps: { open: false, binding: { model: "open", path: [] } },
    }),
    original = structuredClone(value),
    source = api.tableSpec(value, { models }),
    column = source.columns[0];
  assert.equal(column.filterSearch("Alpha", { text: "Alpha", value: "a" }), true);
  assert.equal(column.filterSearch("alpha", { text: "Alpha", value: "a" }), false);
  assert.equal(column.filtered, true);
  assert.equal(column.filterOnClose, false);
  assert.equal(column.filterMode, "tree");
  assert.equal(column.filterDropdownProps.open, false);
  const result = api.transition(
    api.initial(source),
    { type: "filterOpen", key: "name", open: true },
    source,
  );
  assert.deepEqual(
    result.events.filter((event) => event.type === "filterOpen"),
    [{ type: "filterOpen", key: "name", open: true }],
  );
  models.write({ model: "open", path: [] }, true);
  const next = api.tableSpec(value, { models });
  assert.equal(next.columns[0].filterDropdownProps.open, true);
  assert.equal(api.plan(result.state, next).filterDropdowns[0].open, true);
  assert.deepEqual(value, original);
});

test("Table filter wire preserves empty filters and static versus function falsey content", () => {
  for (const content of [null, false, 0, ""]) {
    const ordinary = api.tableSpec(
        config({ filters: [], filterDropdown: content, filterIcon: content }),
      ),
      custom = api.tableSpec(
        config({
          filters: [],
          filterDropdown: content,
          renderFilterDropdown: true,
          filterIcon: content,
          renderFilterIcon: true,
        }),
      ),
      plainPlan = api.plan(api.initial(ordinary), ordinary).filterDropdowns[0],
      customPlan = api.plan(api.initial(custom), custom).filterDropdowns[0];
    assert.deepEqual(ordinary.columns[0].filters, []);
    assert.equal(plainPlan.custom, false);
    assert.equal(customPlan.custom, true);
    assert.deepEqual(customPlan.customProps.selectedKeys, []);
    assert.equal(custom.columns[0].filterDropdown({}), content);
    assert.equal(custom.columns[0].filterIcon(false), content);
  }
  const absent = api.tableSpec(config({}));
  assert.equal(Object.hasOwn(absent.columns[0], "filters"), false);
});
