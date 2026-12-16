import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast");
const source = async (path) =>
  ts.createSourceFile(
    path,
    await readFile(new URL(path, import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
const client = await source("client.ts"),
  runtime = await source("../../internal/browser/runtime/lifecycle.ts");
let owned, restore, align, tagClose, serverFrame, project;
const findClient = (node) => {
  if (ts.isFunctionDeclaration(node) && node.name?.getText(client) === "project")
    project = node.getText(client).replace(/^export /, "");
  if (ts.isFunctionDeclaration(node) && node.name?.getText(client) === "tagCloseNode")
    tagClose = node.getText(client);
  if (ts.isFunctionDeclaration(node) && node.name?.getText(client) === "serverFrameKey")
    serverFrame = node.getText(client);
  if (ts.isFunctionDeclaration(node) && node.name?.getText(client) === "align")
    align = node.getText(client);
  if (ts.isPropertyAssignment(node) && node.name.getText(client) === "restoreOwned")
    owned = node.initializer.getText(client);
  ts.forEachChild(node, findClient);
};
const findRuntime = (node) => {
  if (ts.isMethodDeclaration(node) && node.name.getText(runtime) === "restore")
    restore = node.getText(runtime);
  ts.forEachChild(node, findRuntime);
};
findClient(client);
findRuntime(runtime);
const transpile = (text) =>
  ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const logic = await source("logic.ts");
let placementAdapter;
for (const node of logic.statements)
  if (ts.isFunctionDeclaration(node) && node.name?.getText(logic) === "pickerPlacement")
    placementAdapter = node.getText(logic).replace(/^export /, "");
assert.ok(placementAdapter);
const { placements } = await import("./native_gen.mjs"),
  pickerPlacement = runInNewContext(transpile(`${placementAdapter};pickerPlacement`), {
    placements,
  });

test("Range double-click confirms only enabled cells and excludes the OK button", async () => {
  const range = await source("range-client.ts");
  let listener;
  const find = (node) => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(range) === "popup.addEventListener" &&
      node.arguments[0]?.text === "dblclick"
    )
      listener = node.arguments[1].getText(range);
    ts.forEachChild(node, find);
  };
  find(range);
  assert.ok(listener);
  class Target {
    constructor(cell, unit) {
      this.cell = cell;
      this.unit = unit;
    }
    closest(selector) {
      return selector.startsWith("td") ? this.cell : this.unit;
    }
  }
  const cells = new Map(),
    calls = [],
    c = { needConfirm: true },
    dispatch = runInNewContext(transpile(`(${listener})`), {
      Element: Target,
      cells,
      c,
      prefix: "ant-picker",
      run: (work) => work(),
      perform: (action) => calls.push(action.type),
      timeAction: (_unit, action) => calls.push(action),
    });
  // A second tap on OK also emits dblclick; it must not confirm a third time.
  dispatch({ target: new Target() });
  assert.deepEqual(calls, []);
  const cell = {};
  cells.set(cell, { cell: { disabled: false } });
  dispatch({ target: new Target(cell) });
  assert.deepEqual(calls, ["confirm"]);
  cells.set(cell, { cell: { disabled: true } });
  dispatch({ target: new Target(cell) });
  c.needConfirm = false;
  cells.set(cell, { cell: { disabled: false } });
  dispatch({ target: new Target(cell) });
  assert.deepEqual(calls, ["confirm"]);
  for (const disabled of [false, true]) {
    const unit = { classList: { contains: () => disabled } };
    dispatch({ target: new Target(undefined, unit) });
  }
  assert.deepEqual(calls, ["confirm", "doubleClick"]);
});

const ownedPrimitive = await source("picker-owned.ts");
function exportedFunction(file, name) {
  const node = file.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.getText(file) === name,
  );
  assert.ok(node, name);
  return node.getText(file).replace(/^export /, "");
}
const restorePrimitive = exportedFunction(ownedPrimitive, "restorePickerOwned");
const projectField = exportedFunction(ownedPrimitive, "projectPickerField");
const fieldAssociations = exportedFunction(
  await source("../../internal/browser/shared/fields.ts"),
  "projectFieldAssociations",
);
const projectPickerField = runInNewContext(
  transpile(`${fieldAssociations};${projectField};projectPickerField`),
);
const restorePickerOwned = runInNewContext(transpile(`${restorePrimitive};restorePickerOwned`), {
  isRecord: (value) => value !== null && typeof value === "object" && !Array.isArray(value),
});

test("Region restoration reaches a stable Go footer mounted only when the picker restores open", () => {
  assert.ok(owned, "DatePicker needs the runtime owned-content restoration hook");
  assert.ok(restore);
  const Harness = runInNewContext(transpile(`class Harness{${restore}};Harness`)),
    harness = new Harness(),
    root = { id: "picker", dataset: { antgoComponent: "datepicker", antgoStateKey: "id-picker" } },
    footer = { id: "footer", dataset: { antgoComponent: "input", antgoStateKey: "footer-note" } },
    portal = { id: "portal" },
    order = [];
  let currentFooter,
    field = "Go 页脚备注";
  harness.nodes = (tree) => (tree === portal ? (currentFooter ? [currentFooter] : []) : [root]);
  harness.identity = (node) => node.id;
  harness.instances = new Map();
  const restoreOwned = runInNewContext(transpile(`(${owned})`), {
    restorePickerOwned,
    attachPopup: () => {
      throw Error("existing popup must not be reattached");
    },
    popup: portal,
    root,
    c: { multiple: false },
    input: { id: root.id },
    isRecord: (value) => value !== null && typeof value === "object" && !Array.isArray(value),
    context: { restoreTree: (tree, saved) => harness.restore(tree, saved) },
  });
  harness.instances.set(root, {
    restore: () => {
      order.push("picker restored open");
      currentFooter = footer;
      harness.instances.set(footer, {
        restore: (saved) => {
          order.push("Go footer restored");
          field = saved.value;
        },
      });
    },
    restoreOwned,
  });
  const saved = new Map([
    ["picker", { root: {}, type: "datepicker", key: "id-picker", data: { open: true } }],
    ["footer", { root: {}, type: "input", key: "footer-note", data: { value: "Go note 1440" } }],
  ]);
  harness.restore({}, saved);
  assert.equal(field, "Go note 1440");
  assert.deepEqual(order, ["picker restored open", "Go footer restored"]);
  footer.dataset.antgoStateKey = "another-role";
  field = "new seed";
  harness.restore(portal, saved);
  assert.equal(field, "new seed", "another content role must not inherit the old draft");
});

test("popup classes and arrow variables use the measured placement after a flip", async () => {
  const sourceFile = await source("native_gen.mjs");
  let table;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(sourceFile) === "placements")
      table = node.initializer.getText(sourceFile);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  assert.ok(table);
  assert.ok(align);
  const placements = runInNewContext(`(${table})`);
  for (const [name, placement] of Object.entries(placements)) {
    const popup = { dataset: {}, className: "" },
      styles = [],
      scope = { result: { components: { DatePicker: { zIndexPopup: 1050 } } } },
      context = { themes: { graph: { require: () => scope } } },
      root = { dataset: { antgoTheme: "theme" }, offsetWidth: 280 };
    const sandbox = {
      popup,
      root,
      placements,
      pickerPlacement,
      c: { placement: "bottomLeft" },
      state: { open: true, mode: "date" },
      motion: { classes: () => [] },
      flips: {},
      selector: "#popup",
      measurement: "",
      geometryCSS: "",
      geometry: { write: (css) => styles.push(css) },
      measureAlign: () => ({
        left: 12.25,
        top: 34.5,
        right: 0,
        bottom: 0,
        arrowX: 7.125,
        arrowY: 2.625,
        align: { points: placement.points },
      }),
      popupClasses: () => `ant-picker-dropdown-placement-${popup.dataset.antgoDatepickerPlacement}`,
      popupZIndex: () => undefined,
      disabled: () => false,
      resolveZIndex: () => ({ zIndex: undefined }),
      context,
    };
    const run = runInNewContext(transpile(`${align};align`), sandbox);
    run(true);
    assert.equal(popup.dataset.antgoDatepickerPlacement, name);
    assert.equal(popup.className, `ant-picker-dropdown-placement-${name}`);
    assert.ok(styles.at(-1).includes("--arrow-x:7.125px;--arrow-y:2.625px"));
    assert.ok(styles.at(-1).includes("left:12.25px;top:34.5px"));
  }
});

test("Picker placement preserves source overflow flags and flips the measured range inside the viewport", async () => {
  const geometry = await readFile(
      new URL("../../internal/browser/floating/geometry.ts", import.meta.url),
      "utf8",
    ),
    sandbox = { exports: {} };
  runInNewContext(
    ts.transpileModule(geometry, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText,
    sandbox,
  );
  const { computeAlign } = sandbox.exports,
    area = { left: 0, top: 0, right: 1440, bottom: 900 },
    popup = { x: 0, y: 0, width: 576, height: 330.3125, right: 576, bottom: 330.3125 },
    target = {
      x: 885,
      y: 434.265625,
      width: 360,
      height: 32,
      right: 1245,
      bottom: 466.265625,
    },
    mirror = { ...popup, x: 864, y: 569.6875, right: 1440, bottom: 900 },
    aligned = computeAlign(
      popup,
      { ...target },
      mirror,
      pickerPlacement("bottomLeft"),
      area,
      area,
      area,
      false,
      1,
      1,
      {},
    );
  assert.equal(aligned.left, 669);
  assert.equal(aligned.left + popup.width, target.right);
  assert.deepEqual(Array.from(aligned.align.points), placements.bottomRight.points);
  for (const name of Object.keys(placements)) {
    const adapted = pickerPlacement(name);
    assert.deepEqual(adapted.points, placements[name].points);
    assert.deepEqual(adapted.offset, placements[name].offset);
    assert.equal(adapted.adjustX, placements[name].overflow.adjustX);
    assert.equal(adapted.adjustY, placements[name].overflow.adjustY);
  }
});

test("dynamic tag removal uses the same pristine CloseOutlined source", () => {
  assert.ok(tagClose);
  const sources = [],
    run = runInNewContext(transpile(`${tagClose};tagCloseNode`), {
      document: {
        createElement: (tag) => ({
          tag,
          dataset: {},
          children: [],
          append(child) {
            this.children.push(child);
          },
        }),
      },
      prefix: "ant-picker",
      signature: JSON.stringify,
      source: (name) => {
        sources.push(name);
        return { icon: "close" };
      },
    }),
    value = { kind: "date-only", civil: { year: 2026, month: 11, day: 12 } },
    first = run(value),
    second = run(value);
  assert.equal(first.className, "ant-picker-selection-item-remove");
  assert.equal(first.children[0].icon, "close");
  assert.notEqual(first.children[0], second.children[0]);
  assert.deepEqual(sources, ["remove-icon", "remove-icon"]);
  assert.equal(first.dataset.antgoDatepickerTagRemove, JSON.stringify(value));
});

test("null Multiple renderer frames compare the original selectorValues projection", async () => {
  const { initial, renderValues } = await import("./native_gen.mjs");
  assert.ok(serverFrame);
  const now = { kind: "date-only", civil: { year: 2026, month: 11, day: 12 } },
    spec = {
      multiple: true,
      values: null,
      now,
      locale: { locale: "en_US" },
      picker: "date",
      pickerValue: now,
      valueKind: "date-only",
      format: ["YYYY-MM-DD"],
    },
    state = initial(spec),
    preparedValues = renderValues(state, spec),
    c = { multiple: true, values: null, mode: state.mode, pickerValue: state.pickerValue, now },
    run = runInNewContext(transpile(`${serverFrame};serverFrameKey`), {
      c,
      preparedValues,
      signature: JSON.stringify,
      day: (value) => value.civil.day,
    });
  assert.equal(c.values, null);
  assert.deepEqual(preparedValues, []);
  assert.equal(
    run(),
    JSON.stringify({
      mode: state.mode,
      pickerValue: state.pickerValue,
      value: renderValues(state, spec),
      day: 12,
    }),
  );
});

test("Renderer projects the named field before Form reconciliation without replacing calendar values", () => {
  assert.ok(project);
  const selected = [{ kind: "date-only", civil: { year: 2026, month: 11, day: 17 } }],
    binding = { model: "form-model", path: ["dates"] },
    previous = {
      field: {
        bank: "picker-render",
        version: "v1",
        form: "form",
        item: "dates-item",
        control: "picker-root",
        binding,
      },
    },
    previousRoot = {
      dataset: {
        antgoForm: previous.field.form,
        antgoFieldItem: previous.field.item,
        antgoStatusOwner: previous.field.item,
        antgoHasFeedback: "false",
        antgoFieldStatus: "warning",
      },
    },
    run = runInNewContext(transpile(`${project};project`), {
      projectPickerField,
      read: (root) => ({ c: JSON.parse(root.dataset.antgoProps), input: {} }),
      isRecord: (value) => value !== null && typeof value === "object" && !Array.isArray(value),
      parseValueBinding: (value) => value,
    }),
    makeRoot = (marker = "true") => ({
      id: "picker-root",
      dataset: {
        antgoDatepickerRendered: marker,
        antgoProps: JSON.stringify({
          multiple: true,
          renderer: { bank: "picker-render", version: "v1" },
          values: selected,
          controlled: false,
        }),
      },
    });
  const root = makeRoot();
  assert.throws(() => run(makeRoot(), previous, {}, true), /missing previous Form.Item/);
  assert.throws(
    () =>
      run(makeRoot(), previous, {}, true, {
        dataset: { ...previousRoot.dataset, antgoFieldItem: "another-item" },
      }),
    /missing previous Form.Item/,
  );
  run(root, previous, {}, true, previousRoot);
  assert.equal(root.dataset.antgoStatusOwner, previous.field.item);
  assert.equal(root.dataset.antgoHasFeedback, "false");
  assert.equal(root.dataset.antgoFieldStatus, "warning");
  const config = JSON.parse(root.dataset.antgoProps);
  assert.deepEqual(config.binding, binding);
  assert.deepEqual(config.values, selected);
  assert.equal(config.controlled, true);
  assert.equal(root.dataset.antgoForm, "form");
  assert.equal(root.dataset.antgoFieldItem, "dates-item");
  assert.equal(root.dataset.antgoFieldControl, root.id);
  for (const [candidate, saved, preserve] of [
    [makeRoot(""), previous, true],
    [makeRoot(), previous, false],
    [makeRoot(), { field: { ...previous.field, bank: "other-render" } }, true],
  ]) {
    const before = candidate.dataset.antgoProps;
    run(candidate, saved, {}, preserve);
    assert.equal(candidate.dataset.antgoProps, before);
    assert.equal(candidate.dataset.antgoForm, undefined);
  }
  const declared = makeRoot();
  declared.dataset.antgoFieldControl = "new-owner";
  const before = declared.dataset.antgoProps;
  run(declared, previous, {}, true);
  assert.equal(declared.dataset.antgoProps, before);
});

test("Picker projection preserves distinct labels and help for the matching range inputs", () => {
  const ids = ["range-start", "range-end"];
  const attributes = ids.map((id) => ({
    "aria-labelledby": `${id}-label`,
    "aria-describedby": `${id}-help`,
    "aria-required": "true",
  }));
  const previous = ids.map((id, index) => ({
    id,
    getAttribute: (name) => ({ ...attributes[index], value: "old" })[name] ?? null,
  }));
  const incoming = ids.map((id) => ({
    id,
    attrs: { value: "current" },
    setAttribute(name, value) {
      this.attrs[name] = value;
    },
  }));
  const picker = (inputs) => ({
    dataset: {},
    querySelectorAll(selector) {
      assert.equal(selector, "input[data-antgo-datepicker-range-input]");
      return inputs;
    },
  });
  const config = { range: true };
  projectPickerField(picker(incoming), picker(previous), config);
  assert.deepEqual(
    incoming.map((input) => input.attrs),
    attributes.map((attrs) => ({ ...attrs, value: "current" })),
  );
  assert.throws(
    () => projectPickerField(picker(incoming), picker([...previous].reverse()), config),
    /field control identity changed/,
  );
  assert.throws(
    () => projectPickerField(picker(incoming.slice(0, 1)), picker(previous), config),
    /field inputs changed/,
  );
});

test("closed Region restoration recreates only a previously mounted popup before restoring Go children", () => {
  assert.ok(owned);
  const root = { id: "picker-root" },
    portal = { id: "picker-popup" },
    order = [],
    sandbox = {
      restorePickerOwned,
      root,
      c: { multiple: true },
      input: { id: "" },
      popup: undefined,
      isRecord: (value) => value !== null && typeof value === "object" && !Array.isArray(value),
      attachPopup: () => {
        order.push("mount hidden popup");
        sandbox.popup = portal;
      },
      context: {
        restoreTree: (tree, snapshots) => {
          assert.equal(tree, portal);
          assert.equal(snapshots, saved);
          order.push("restore existing Go children");
        },
      },
    },
    run = runInNewContext(transpile(`(${owned})`), sandbox),
    saved = new Map([[root.id, { data: { popupMounted: true } }]]);
  run(saved);
  assert.deepEqual(order, ["mount hidden popup", "restore existing Go children"]);
  sandbox.popup = undefined;
  order.length = 0;
  saved.set(root.id, { data: { popupMounted: false } });
  run(saved);
  assert.deepEqual(order, [], "an unopened picker must retain its inert popup source");
});

test("Range active-bar CSS retains the original absolute positioning and measured width", async () => {
  const range = await source("range-client.ts"),
    { rangeActiveBar, rangePopupRetries, rangePopupLayout } = await import("./native_gen.mjs");
  let action;
  const find = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.getText(range) === "activePosition")
      action = node.getText(range);
    ts.forEachChild(node, find);
  };
  find(range);
  assert.ok(action);
  const css = [],
    inputRect = { left: 13, right: 158.8125, width: 145.8125 },
    parentRect = { left: 10, width: 360 },
    sandbox = {
      rangePresentation: () => ({ activeIndex: 0 }),
      state: {},
      specification: () => ({}),
      inputs: [{ parentElement: { getBoundingClientRect: () => inputRect } }],
      root: { id: "range-root", getBoundingClientRect: () => parentRect },
      rangeActiveBar,
      rangePopupRetries,
      rangePopupLayout,
      popupPositionCSS: "",
      activeLeft: undefined,
      popupRetry: 0,
      popup: undefined,
      quote: (value) => value,
      selector: "#popup",
      prefix: "ant-picker",
      positionCSS: "",
      position: { write: (value) => css.push(value) },
    },
    run = runInNewContext(transpile(`${action};activePosition`), sandbox);
  run();
  const original = rangeActiveBar(inputRect, parentRect).style;
  assert.ok(
    css[0].includes(
      `position:${original.position};width:${original.width}px;left:${original.left}px`,
    ),
  );
  assert.equal(original.position, "absolute");

  const rect = { left: 10, right: 610, height: 320 };
  const nodes = {
    ".ant-picker-range-wrapper": { getBoundingClientRect: () => rect },
    ".ant-picker-panel-container": { offsetWidth: 600 },
    ".ant-picker-range-arrow": { offsetWidth: 8 },
  };
  sandbox.popup = { querySelector: (selector) => nodes[selector] };
  sandbox.c = { rtl: false };
  run();
  assert.match(css[1], /range-arrow\{left:3px\}/);
  rect.height = 0;
  inputRect.left = 180;
  run();
  assert.match(css[2], /range-arrow\{left:3px\}/);
  rect.height = 320;
  run();
  assert.match(css[3], /range-arrow\{left:170px\}/);
});
