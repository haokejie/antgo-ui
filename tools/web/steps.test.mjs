import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Steps = require("antd/lib/steps").default;
const ConfigProvider = require("antd/lib/config-provider").default;
const useDisplaySteps = require("antd/lib/steps/useDisplaySteps").default;
const ts = require("typescript-ast");
const h = React.createElement;
let nativeStatuses, nativeClick, nativeKeyDown, nativeType, nativeOrientation, nativePlacement;
let candidate, temporary;

before(async () => {
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/steps", "1.2.5"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
  const file = require.resolve("@rc-component/steps/lib/Steps"),
    source = ts.createSourceFile(file, await readFile(file, "utf8"), ts.ScriptTarget.Latest, true);
  const statuses = [];
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "statuses"
    )
      statuses.push(node.initializer);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(statuses.length, 1);
  assert.equal(ts.isCallExpression(statuses[0]), true);
  nativeStatuses = new Function(
    "mergedItems",
    "status",
    "current",
    "initial",
    `return (${statuses[0].arguments[0].getText(source)})();`,
  );
  const stepFile = require.resolve("@rc-component/steps/lib/Step"),
    step = ts.createSourceFile(
      stepFile,
      await readFile(stepFile, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    ),
    callbacks = new Map();
  function handlers(node) {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.expression.getText(step) === "accessibilityProps"
    )
      callbacks.set(node.left.name.text, node.right);
    ts.forEachChild(node, handlers);
  }
  handlers(step);
  assert.deepEqual([...callbacks.keys()].sort(), ["onClick", "onKeyDown", "role", "tabIndex"]);
  nativeClick = new Function(
    "onItemClick",
    "onClick",
    "index",
    `return (${callbacks.get("onClick").getText(step)});`,
  );
  nativeKeyDown = new Function(`return (${callbacks.get("onKeyDown").getText(step)});`)();
  const wrapperFile = require.resolve("antd/lib/steps"),
    wrapper = ts.createSourceFile(
      wrapperFile,
      await readFile(wrapperFile, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    ),
    layout = new Map();
  function findLayout(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      ["mergedType", "mergedOrientation", "mergedTitlePlacement"].includes(node.name.text)
    ) {
      assert.equal(layout.has(node.name.text), false);
      assert.equal(ts.isCallExpression(node.initializer), true);
      layout.set(node.name.text, node.initializer.arguments[0].getText(wrapper));
    }
    ts.forEachChild(node, findLayout);
  }
  findLayout(wrapper);
  assert.equal(layout.size, 3);
  nativeType = new Function("type", "progressDot", `return (${layout.get("mergedType")})();`);
  nativeOrientation = new Function(
    "orientation",
    "direction",
    "mergedType",
    "responsive",
    "xs",
    `return (${layout.get("mergedOrientation")})();`,
  );
  nativePlacement = new Function(
    "isDot",
    "mergedOrientation",
    "type",
    "titlePlacement",
    "labelPlacement",
    `return (${layout.get("mergedTitlePlacement")})();`,
  );
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});
async function implementation() {
  if (!candidate) {
    temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-steps-"));
    const output = path.join(temporary, "logic.mjs"),
      root = process.env.ANTGO_STEPS_ROOT || fileURLToPath(new URL("../../", import.meta.url));
    await build({
      entryPoints: [path.join(root, "components/steps/logic.ts")],
      outfile: output,
      bundle: true,
      platform: "node",
      format: "esm",
      logLevel: "silent",
    });
    candidate = await import(pathToFileURL(output).href);
  }
  return candidate;
}
const input = (overrides = {}) => ({
  items: Array.from({ length: 9 }, () => ({ status: "" })),
  current: 4,
  initial: 0,
  type: "",
  orientation: "",
  direction: "",
  titlePlacement: "",
  labelPlacement: "",
  status: "",
  progressDot: false,
  responsive: true,
  xs: false,
  ...overrides,
});
function nativePlan(value) {
  const type = nativeType(value.type, value.progressDot),
    orientation = nativeOrientation(
      value.orientation,
      value.direction,
      type,
      value.responsive,
      value.xs,
    ),
    titlePlacement = nativePlacement(
      type === "dot" || type === "inline",
      orientation,
      value.type,
      value.titlePlacement,
      value.labelPlacement,
    );
  const result = nativeDisplay(value.items, value.current, value.initial, value.maxCount),
    statuses = nativeStatusList(
      result.displayItems,
      result.mappedDisplayCurrent,
      0,
      value.status || "process",
    );
  return {
    type: type ?? "",
    orientation,
    titlePlacement,
    canApplyMaxCount: result.canApplyMaxCount,
    mappedDisplayCurrent: result.mappedDisplayCurrent,
    display: result.displaySteps.map((step, index, all) => ({
      sourceIndex: step.originIndex,
      previousIndex: step.originIndex < 0 ? all[index - 1].originIndex : -1,
      nextIndex: step.originIndex < 0 ? all[index + 1].originIndex : -1,
      index: step.originIndex >= 0 ? value.initial + step.originIndex : index,
      active: index === result.mappedDisplayCurrent,
      status: statuses[index],
      nextStatus: statuses[index + 1] ?? "",
    })),
    ...(type !== "inline" && value.percent !== undefined ? { percent: value.percent } : {}),
  };
}

test("Steps candidate display/status/index plan matches the actual native hooks and rc calculation", async () => {
  const { plan } = await implementation();
  const cases = [
    input({ items: [] }),
    input({ items: [{ status: "" }], current: 0, maxCount: 3 }),
    input({ maxCount: 3 }),
    input({ current: 0, maxCount: 3 }),
    input({ current: 8, maxCount: 3 }),
    input({ current: 5, initial: 3, maxCount: 4 }),
    input({ current: -10, maxCount: 3 }),
    input({ current: -1, maxCount: 3 }),
    input({ current: 99, maxCount: 3 }),
    input({ maxCount: 2 }),
    input({ maxCount: 4.5 }),
    input({ current: 1.5 }),
    input({ current: -1, initial: -3, maxCount: 3 }),
    input({
      status: "error",
      items: [
        { status: "" },
        { status: "wait" },
        { status: "error" },
        { status: "finish" },
        { status: "" },
      ],
      current: 2,
      maxCount: 3,
    }),
  ];
  for (const value of cases)
    assert.deepEqual(plan(value), nativePlan(value), JSON.stringify(value));
});

test("Steps candidate layout/percent plan follows the locked wrapper precedence", async () => {
  const { plan } = await implementation();
  for (const overrides of [
    {},
    { xs: true },
    { orientation: "horizontal", direction: "vertical", responsive: false },
    { direction: "vertical" },
    { type: "panel", orientation: "vertical", xs: true, titlePlacement: "vertical" },
    { type: "navigation", titlePlacement: "vertical" },
    { type: "dot" },
    { type: "dot", orientation: "vertical" },
    { type: "inline", percent: 0 },
    { type: "default", progressDot: true },
    { type: "navigation", progressDot: true },
    { titlePlacement: "vertical" },
    { labelPlacement: "vertical" },
    { titlePlacement: "horizontal", labelPlacement: "vertical" },
    { xs: true, responsive: false },
    { percent: -20 },
    { percent: 130 },
  ]) {
    const value = input(overrides);
    assert.deepEqual(plan(value), nativePlan(value), JSON.stringify(value));
  }
});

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
export function nativeDisplay(items, current = 0, initial = 0, maxCount, prefix = "ant-steps") {
  return hook(useDisplaySteps, items, current, initial, maxCount, prefix);
}
export function nativeStatusList(items, current = 0, initial = 0, status = "process") {
  return nativeStatuses(items, status, current, initial);
}
function render(props, provider = {}) {
  return renderToStaticMarkup(
    h(ConfigProvider, { theme: { hashed: false }, ...provider }, h(Steps, props)),
  );
}
const items = (count) =>
  Array.from({ length: count }, (_, index) => ({ key: `k${index}`, title: `Step ${index}` }));
const origins = (result) => result.displaySteps.map((step) => step.originIndex);

test("Steps locked maxCount keeps endpoints/current and inserts extra disabled ellipses", () => {
  const input = items(9),
    result = nativeDisplay(input, 4, 0, 3);
  assert.equal(result.canApplyMaxCount, true);
  assert.deepEqual(origins(result), [0, -1, 4, -1, 8]);
  assert.equal(result.mappedDisplayCurrent, 2);
  assert.deepEqual(
    result.displaySteps
      .filter((step) => step.originIndex < 0)
      .map((step) => ({
        key: step.item.key,
        title: step.item.title,
        disabled: step.item.disabled,
        status: step.item.status,
      })),
    [
      { key: "ellipsis-k0-k4", title: "", disabled: true, status: "finish" },
      { key: "ellipsis-k4-k8", title: "", disabled: true, status: "wait" },
    ],
  );
  assert.deepEqual(origins(nativeDisplay(input, 0, 0, 3)), [0, 1, -1, 8]);
  assert.deepEqual(origins(nativeDisplay(input, 8, 0, 3)), [0, -1, 7, 8]);
});

test("Steps locked maxCount maps initial indexes and preserves out-of-range current", () => {
  const input = items(7);
  for (const maxCount of [undefined, 0, 2, 7, 20]) {
    const result = nativeDisplay(input, 5, 3, maxCount);
    assert.equal(result.canApplyMaxCount, false);
    assert.deepEqual(origins(result), [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(result.mappedDisplayCurrent, 2);
  }
  assert.deepEqual(origins(nativeDisplay(input, 5, 3, 3)), [0, -1, 2, -1, 6]);
  for (const current of [-10, 99]) {
    const result = nativeDisplay(input, current, 3, 3);
    assert.equal(result.mappedDisplayCurrent, current - 3);
    assert.equal(
      result.displaySteps.some((step) => step.originIndex === current - 3),
      false,
    );
  }
  assert.deepEqual(origins(nativeDisplay([], 0, 0, 3)), []);
});

test("Steps locked collapsed errors come from explicit hidden statuses and item keys remain typed", () => {
  const input = items(9);
  input[0].key = 0;
  input[4].key = "";
  input[2].status = "error";
  const result = nativeDisplay(input, 4, 0, 3);
  assert.equal(result.displaySteps[0].item.key, 0);
  assert.equal(result.displaySteps[2].item.key, "");
  assert.equal(result.displaySteps[1].item.key, "ellipsis-0-");
  assert.equal(result.displaySteps[1].item.status, "error");
  assert.equal(result.displaySteps[3].item.status, "wait");
  assert.equal(input[2].status, "error");
  assert.equal(input[1].key, "k1");
});

test("Steps locked rc statuses use current/initial and explicit per-item status", () => {
  const input = [{}, {}, { status: "error" }, { status: "wait" }, {}];
  assert.deepEqual(nativeStatusList(input, 4, 2, "process"), [
    "finish",
    "finish",
    "error",
    "wait",
    "wait",
  ]);
  assert.deepEqual(nativeStatusList([{}, {}, {}], 3, 2, "error"), ["finish", "error", "wait"]);
  assert.deepEqual(nativeStatusList([{}, {}, {}], -1, 0), ["wait", "wait", "wait"]);
  assert.deepEqual(nativeStatusList([{}, {}, {}], 99, 0), ["finish", "finish", "finish"]);
  assert.deepEqual(nativeStatusList([{}, {}, {}], 1.5, 0), ["finish", "finish", "wait"]);
});

test("Steps item click is independent of the group callback", () => {
  const order = [],
    event = { marker: "native event" };
  nativeClick(
    (value) => {
      assert.equal(value, event);
      order.push("item");
    },
    (index) => order.push(index),
    4,
  )(event);
  assert.deepEqual(order, ["item", 4]);
  const itemOnly = [];
  nativeClick(() => itemOnly.push("item"), undefined, 2)(event);
  assert.deepEqual(itemOnly, ["item"]);
  for (const key of ["Enter", " ", "Escape", "Spacebar"]) {
    const actions = [];
    const target = { click: () => actions.push("click") };
    nativeKeyDown({
      key,
      target,
      preventDefault: () => actions.push("prevent"),
      currentTarget: target,
    });
    assert.deepEqual(actions, key === "Enter" || key === " " ? ["prevent", "click"] : []);
  }
});

test("Steps real SSR keeps false/zero/empty containers and nullish content fallback", () => {
  for (const value of [0, false, ""]) {
    const html = render({
      items: [{ title: value, subTitle: value, content: value, description: "must not replace" }],
    });
    assert.match(html, /ant-steps-item-title/);
    assert.match(html, /ant-steps-item-subtitle/);
    assert.match(html, /ant-steps-item-content/);
    assert.doesNotMatch(html, /must not replace/);
    assert.doesNotMatch(html, /ant-steps-item-empty-header/);
  }
  const html = render({
    items: [{ title: null, subTitle: undefined, content: null, description: "fallback" }],
  });
  assert.match(html, /ant-steps-item-empty-header/);
  assert.match(html, /fallback/);
});

test("Steps real SSR has horizontal empty screens, type-specific layout and no internal current", () => {
  const input = items(3);
  let semantic;
  render({
    items: input,
    classNames: ({ props }) => {
      semantic = props;
      return {};
    },
  });
  assert.equal(semantic.variant, "filled");
  assert.equal(semantic.type, undefined);
  assert.equal(semantic.status, undefined);
  assert.equal(semantic.orientation, "horizontal");
  assert.equal(semantic.titlePlacement, "horizontal");
  assert.equal(semantic.current, 0);
  assert.equal(semantic.initial, 0);
  assert.match(render({ items: input }), /ant-steps-horizontal/);
  assert.match(
    render({ items: input, direction: "vertical", orientation: "horizontal" }),
    /ant-steps-horizontal/,
  );
  assert.match(
    render({ items: input, type: "panel", orientation: "vertical" }),
    /ant-steps-horizontal/,
  );
  assert.match(render({ items: input, type: "dot" }), /ant-steps-title-vertical/);
  assert.match(
    render({ items: input, type: "navigation", titlePlacement: "vertical" }),
    /ant-steps-title-horizontal/,
  );
  assert.match(render({ items: input, type: "inline" }), /ant-steps-dot/);
  assert.match(render({ items: input, type: "panel" }), /ant-steps-panel-arrow/);
  const plain = render({ items: input });
  assert.doesNotMatch(plain, /role="button"/);
  const clickable = render({
    items: [{ title: "A" }, { title: "B", disabled: true }],
    onChange() {},
  });
  assert.equal((clickable.match(/role="button"/g) ?? []).length, 1);
});

test("Steps real SSR percent is raw, process-only and omitted for inline", () => {
  for (const percent of [-20, 0, 130]) {
    const html = render({ items: items(2), percent });
    assert.match(html, new RegExp(`aria-valuenow="${percent}"`));
    assert.match(html, /ant-steps-with-progress/);
  }
  for (const props of [
    { type: "inline" },
    { type: "dot" },
    { status: "finish" },
    { status: "error" },
  ]) {
    const html = render({ items: items(2), percent: 25, ...props });
    assert.doesNotMatch(html, /role="progressbar"/);
    assert.equal(html.includes("ant-steps-with-progress"), props.type !== "inline");
  }
  assert.doesNotMatch(
    render({ items: [{ icon: 0, title: "zero" }], percent: 0 }),
    /role="progressbar"/,
  );
  assert.doesNotMatch(
    render({ items: [{ icon: h("b", null, "I"), title: "custom" }], percent: 25 }),
    /role="progressbar"/,
  );
});
