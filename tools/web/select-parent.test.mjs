import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build, transform } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
let directory, bridge, selectChange;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-select-parent-"));
  const file = path.join(directory, "parent.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/select-parent.ts", import.meta.url).pathname,
    ],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: file,
  });
  bridge = await import(pathToFileURL(file).href);
  const source = await readFile(
      new URL("../../components/selectbox/client.ts", import.meta.url),
      "utf8",
    ),
    tree = ts.createSourceFile("client.ts", source, ts.ScriptTarget.Latest, true);
  let arrow;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(tree) === "change" &&
      node.initializer &&
      ts.isArrowFunction(node.initializer)
    )
      arrow = node.initializer.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(arrow, "Select change source missing");
  const code = (await transform(`const change=${arrow};`, { loader: "ts", target: "es2022" })).code;
  selectChange = (dependencies) =>
    new Function(...Object.keys(dependencies), `${code};return change`)(
      ...Object.values(dependencies),
    );
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});
test("Select dynamic scalar options retain key types, read latest data and isolate copies", () => {
  const root = {};
  let options = [
    { value: 2026, label: "2026" },
    { value: "2026", label: "Year" },
  ];
  const parent = bridge.registerSelectParent(root, {
    value: () => 2026,
    change: () => {},
    options: () => options,
  });
  const result = bridge.readSelectParentOptions(root);
  assert.deepEqual(result, options);
  result[0].label = "changed";
  assert.equal(options[0].label, "2026");
  options = [{ value: 2027, label: "2027" }];
  assert.deepEqual(bridge.readSelectParentOptions(root), options);
  options = [];
  assert.deepEqual(bridge.readSelectParentOptions(root), []);
  for (const bad of [
    null,
    [{ value: NaN, label: "bad" }],
    [
      { value: 1, label: "a" },
      { value: 1, label: "b" },
    ],
    [{ value: 1, label: "a", content: "not scalar" }],
  ]) {
    options = bad;
    assert.throws(() => bridge.readSelectParentOptions(root), /parent option/);
  }
  parent.dispose();
  assert.equal(bridge.readSelectParentOptions(root), undefined);
});
test("Select父能力支持两种挂载顺序，读取当前父值而不复制为新model", () => {
  for (const parentFirst of [true, false]) {
    const root = { id: "select" };
    let current = 10;
    const seen = [];
    let parent, disposeObserver;
    const register = () =>
        bridge.registerSelectParent(root, {
          value: () => current,
          change: (raw) => {
            current = raw;
          },
        }),
      observe = () =>
        bridge.observeSelectParent(root, () => seen.push(bridge.readSelectParentValue(root).value));
    if (parentFirst) {
      parent = register();
      disposeObserver = observe();
    } else {
      disposeObserver = observe();
      parent = register();
    }
    assert.deepEqual(seen, [10]);
    current = 20;
    parent.sync();
    assert.deepEqual(seen, [10, 20]);
    current = undefined;
    parent.sync();
    assert.equal(bridge.hasSelectParent(root), true);
    assert.deepEqual(bridge.readSelectParentValue(root), { value: undefined });
    current = null;
    assert.deepEqual(bridge.readSelectParentValue(root), { value: null });
    const raw = { value: 30, label: undefined };
    bridge.notifySelectParentChange(root, raw);
    assert.equal(current, raw);
    disposeObserver();
    parent.dispose();
    assert.equal(bridge.hasSelectParent(root), false);
    assert.equal(bridge.readSelectParentValue(root), undefined);
  }
});
test("Select登记按真实Node及实例身份清理，旧cleanup不能移除新controller", () => {
  const root = { id: "same" },
    other = { id: "same" };
  let count = 0;
  const old = bridge.registerSelectParent(root, { value: () => 1, change: () => {} }),
    stop = bridge.observeSelectParent(root, () => count++);
  assert.equal(count, 1);
  old.dispose();
  stop();
  const parent = bridge.registerSelectParent(root, { value: () => 2, change: () => {} }),
    next = bridge.observeSelectParent(root, () => count++);
  old.dispose();
  stop();
  parent.sync();
  assert.equal(count, 3);
  assert.equal(bridge.readSelectParentValue(other), undefined);
  assert.throws(
    () => bridge.registerSelectParent(root, { value: () => 0, change: () => {} }),
    /duplicate/,
  );
  assert.throws(() => bridge.observeSelectParent(root, () => {}), /duplicate/);
  assert.throws(() => old.sync(), /disposed/);
  next();
  parent.dispose();
});
test("Select初次同步失败撤回登记，既有同步和change错误完整传播", () => {
  const failure = new Error("parent sync failed"),
    root = {};
  let fail = true;
  const stop = bridge.observeSelectParent(root, () => {
    if (fail) throw failure;
  });
  assert.throws(
    () => bridge.registerSelectParent(root, { value: () => 10, change: () => {} }),
    (error) => error === failure,
  );
  assert.equal(bridge.hasSelectParent(root), false);
  fail = false;
  const parent = bridge.registerSelectParent(root, {
    value: () => 10,
    change() {
      throw failure;
    },
  });
  fail = true;
  assert.throws(
    () => parent.sync(),
    (error) => error === failure,
  );
  assert.throws(
    () => bridge.notifySelectParentChange(root, 20),
    (error) => error === failure,
  );
  stop();
  parent.dispose();
  const first = bridge.registerSelectParent(root, { value: () => 30, change: () => {} });
  assert.throws(
    () =>
      bridge.observeSelectParent(root, () => {
        throw failure;
      }),
    (error) => error === failure,
  );
  const last = bridge.observeSelectParent(root, () => {});
  last();
  first.dispose();
});
function changeHarness({ onParent, nullable = false } = {}) {
  const root = {},
    log = [],
    models = { value: 10 };
  const parent = bridge.registerSelectParent(root, {
    value: () => models.value,
    change: (raw) => {
      log.push(["parent", raw]);
      onParent?.(raw);
    },
  });
  const c = {
    labelInValue: false,
    valueCodec: { kind: nullable ? "number" : "value" },
    changeCodec: { kind: "number" },
    binding: { model: "sizes" },
    controlled: true,
    onChange: { kind: "local" },
  };
  const change = selectChange({
    c,
    root,
    multiple: false,
    labels: [{ value: 10 }],
    base: { valueOptions: new Map() },
    fields: {},
    hasSelectParent: bridge.hasSelectParent,
    notifySelectParentChange: bridge.notifySelectParentChange,
    convert2LabelValues: (values) => values,
    normalize: (_root, _context, _binding, value) => ({ value, changed: true }),
    atomicContent: () => true,
    notifyField: (callback) => callback(),
    fieldChange: () => log.push(["field"]),
    fieldValidate: () => log.push(["validate"]),
    storedValue: (_codec, value) => value,
    computedValue: (value) => value,
    callbackOption: (value) => ({ value }),
    context: {
      models: {
        write: (_binding, value) => {
          models.value = value;
          log.push(["model", value]);
        },
      },
      events: { emit: (_root, _name, _binding, data) => log.push(["user", data.value]) },
      report: (error) => {
        throw error;
      },
    },
  });
  return { change, root, log, models, dispose: parent.dispose };
}
test("真实Select change先提交模型与父change再用户onChange，并保raw undefined", () => {
  const normal = changeHarness();
  assert.equal(normal.change([{ value: 20 }]), true);
  assert.deepEqual(normal.log, [
    ["model", 20],
    ["field"],
    ["parent", 20],
    ["user", 20],
    ["validate"],
  ]);
  normal.dispose();
  const clear = changeHarness({ nullable: true });
  assert.equal(clear.change([]), true);
  assert.equal(clear.models.value, null);
  assert.deepEqual(clear.log, [
    ["model", null],
    ["field"],
    ["parent", undefined],
    ["user", null],
    ["validate"],
  ]);
  clear.dispose();
  const failure = new Error("parent rejected"),
    failed = changeHarness({
      onParent() {
        throw failure;
      },
    });
  assert.throws(
    () => failed.change([{ value: 30 }]),
    (error) => error === failure,
  );
  assert.equal(
    failed.log.some(([name]) => name === "user"),
    false,
  );
  failed.dispose();
});
