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
const Segmented = require("antd/lib/segmented").default;
const ConfigProvider = require("antd/lib/config-provider").default;
const { useOrientation } = require("antd/lib/_util/hooks/useOrientation");
const ts = require("typescript-ast");
const h = React.createElement;
const root = fileURLToPath(new URL("../../", import.meta.url));
let nativeNormalize, nativeOffset, nativeGeometry, candidate, temporary;

before(async () => {
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/segmented", "1.4.0"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
  const file = require.resolve("@rc-component/segmented/lib/index");
  const source = ts.createSourceFile(
    file,
    await readFile(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const declarations = new Map();
  function visit(node) {
    if (
      ts.isFunctionDeclaration(node) &&
      ["getValidTitle", "normalizeOptions"].includes(node.name?.text)
    ) {
      assert.equal(declarations.has(node.name.text), false);
      declarations.set(node.name.text, node);
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "onOffset"
    ) {
      assert.equal(declarations.has("onOffset"), false);
      declarations.set("onOffset", node.initializer);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.deepEqual([...declarations.keys()].sort(), [
    "getValidTitle",
    "normalizeOptions",
    "onOffset",
  ]);
  nativeNormalize = new Function(
    `${declarations.get("getValidTitle").getText(source)};${declarations.get("normalizeOptions").getText(source)};return normalizeOptions;`,
  )();
  nativeOffset = new Function(
    "segmentedOptions",
    "rawValue",
    "setRawValue",
    "onChange",
    `return (${declarations.get("onOffset").getText(source)});`,
  );
  const motionFile = require.resolve("@rc-component/segmented/lib/MotionThumb");
  const motion = ts.createSourceFile(
    motionFile,
    await readFile(motionFile, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const geometry = [];
  function findGeometry(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "calcThumbStyle"
    )
      geometry.push(node.initializer);
    ts.forEachChild(node, findGeometry);
  }
  findGeometry(motion);
  assert.equal(geometry.length, 1);
  nativeGeometry = new Function(`return (${geometry[0].getText(motion)});`)();
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});
async function implementation() {
  if (!candidate) {
    temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-segmented-"));
    const output = path.join(temporary, "logic.mjs");
    await build({
      entryPoints: [
        path.join(process.env.ANTGO_SEGMENTED_ROOT || root, "components/segmented/logic.ts"),
      ],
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
function offset(options, value, delta) {
  const changes = [];
  let result = value;
  nativeOffset(
    options,
    value,
    (next) => {
      result = next;
    },
    (next) => changes.push(next),
  )(delta);
  return { value: result, changes };
}
function HookProbe({ args, capture }) {
  capture(useOrientation(...args));
  return null;
}
function orientation(...args) {
  let result;
  renderToStaticMarkup(
    h(HookProbe, {
      args,
      capture: (value) => {
        result = value;
      },
    }),
  );
  return result;
}
function markup(props, provider = {}) {
  return renderToStaticMarkup(
    h(ConfigProvider, { theme: { hashed: false }, ...provider }, h(Segmented, props)),
  );
}
function inputs(html) {
  return [...html.matchAll(/<input\b([^>]*)\/?\s*>/g)].map((match) =>
    Object.fromEntries(
      [...match[1].matchAll(/([^\s=]+)="([^"]*)"/g)].map((attr) => [attr[1], attr[2]]),
    ),
  );
}

test("Segmented locked normalization preserves raw values and native title branches", () => {
  const element = h("strong", null, "Node");
  const result = nativeNormalize([
    0,
    "0",
    "",
    { value: "a", label: 0 },
    { value: "b", label: false },
    { value: "c", label: null },
    { value: "d", label: element },
    { value: "e", label: "Fallback", title: "" },
    { value: "f", label: "Fallback", title: null },
  ]);
  assert.deepEqual(result.slice(0, 3), [
    { value: 0, label: "0", title: "0" },
    { value: "0", label: "0", title: "0" },
    { value: "", label: "", title: "" },
  ]);
  assert.deepEqual(
    result.map((option) => option.title),
    ["0", "0", "", "0", "false", undefined, undefined, "", null],
  );
  assert.equal(result[6].label, element);
});

test("Segmented nextOption exactly follows the locked onOffset including disabled current, missing and typed zero", async () => {
  const { nextOption } = await implementation();
  const vectors = [
    [],
    [{ value: "only", disabled: false }],
    [
      { value: "a", disabled: false },
      { value: "b", disabled: true },
      { value: "c", disabled: false },
    ],
    [
      { value: "a", disabled: true },
      { value: "b", disabled: true },
    ],
    [
      { value: 0, disabled: false },
      { value: "0", disabled: false },
      { value: -0, disabled: true },
      { value: 1.25, disabled: false },
    ],
    [
      { value: "same", disabled: false },
      { value: "same", disabled: true },
      { value: "tail", disabled: false },
    ],
    [
      { value: null, disabled: false },
      { value: undefined, disabled: false },
      { value: "tail", disabled: false },
    ],
  ];
  for (const options of vectors)
    for (const current of [
      undefined,
      null,
      "missing",
      "only",
      "a",
      "b",
      "c",
      0,
      "0",
      -0,
      1.25,
      "same",
    ])
      for (const delta of [-1, 1]) {
        const expected = offset(options, current, delta);
        assert.equal(
          nextOption(options, current, delta),
          expected.value,
          JSON.stringify({ options, current, delta }),
        );
        assert.equal(expected.changes.length, expected.value !== current ? 1 : 0);
      }
});

test("Segmented thumbGeometry matches actual calcThumbStyle without clamping or inferred geometry", async () => {
  const { thumbGeometry } = await implementation();
  const vectors = [
    null,
    {
      offsetLeft: 0,
      offsetTop: 0,
      clientWidth: 72,
      clientHeight: 28,
      parentElement: { clientWidth: 240, clientHeight: 36 },
    },
    {
      offsetLeft: 72,
      offsetTop: 28,
      clientWidth: 108,
      clientHeight: 40,
      parentElement: { clientWidth: 240, clientHeight: 160 },
    },
    {
      offsetLeft: 182,
      offsetTop: 80,
      clientWidth: 72,
      clientHeight: 32,
      parentElement: { clientWidth: 240, clientHeight: 100 },
    },
    {
      offsetLeft: -12,
      offsetTop: -4,
      clientWidth: 0,
      clientHeight: 0,
      parentElement: { clientWidth: 0, clientHeight: 0 },
    },
  ];
  for (const target of vectors)
    for (const vertical of [false, true])
      assert.deepEqual(thumbGeometry(target, vertical), nativeGeometry(target, vertical));
});

test("Segmented locked orientation prefers explicit orientation without RTL key remapping", () => {
  assert.deepEqual(orientation("horizontal", true), ["horizontal", false]);
  assert.deepEqual(orientation("vertical", false), ["vertical", true]);
  assert.deepEqual(orientation(undefined, true), ["vertical", true]);
  assert.deepEqual(orientation(undefined, false), ["horizontal", false]);
  assert.deepEqual(orientation(undefined, undefined), ["horizontal", false]);
  const options = [
    { value: "a", disabled: false },
    { value: "b", disabled: true },
    { value: "c", disabled: false },
  ];
  assert.deepEqual(offset(options, "a", -1), { value: "c", changes: ["c"] });
  assert.deepEqual(offset(options, "a", 1), { value: "c", changes: ["c"] });
});

test("Segmented locked SSR selects the first disabled item and preserves controlled missing/null", () => {
  const options = [
    { value: "a", label: "A", disabled: true },
    { value: "b", label: "B" },
  ];
  assert.deepEqual(
    inputs(markup({ options, name: "group" })).map((input) => ({
      checked: "checked" in input,
      disabled: "disabled" in input,
      value: input.value,
    })),
    [
      { checked: true, disabled: true, value: undefined },
      { checked: false, disabled: false, value: undefined },
    ],
  );
  for (const value of ["missing", null])
    assert.equal(
      inputs(markup({ options, value })).some((input) => "checked" in input),
      false,
    );
  assert.equal(inputs(markup({ options, defaultValue: null }))[0].checked, "");
  assert.equal(inputs(markup({ options: [0, "0"], value: 0 }))[0].checked, "");
  assert.equal(inputs(markup({ options: [0, "0"], value: "0" }))[1].checked, "");
});

test("Segmented locked SSR consumes provider size but does not inherit componentDisabled", () => {
  const html = markup({ options: ["A", "B"] }, { componentDisabled: true, componentSize: "small" });
  assert.match(html, /ant-segmented-sm/);
  assert.equal(
    inputs(html).some((input) => "disabled" in input),
    false,
  );
  assert.equal(
    inputs(markup({ options: ["A", "B"], disabled: true })).every((input) => "disabled" in input),
    true,
  );
});

test("Segmented locked semantic props remain caller size/orientation while icon changes title inference", () => {
  let resolved;
  const html = markup(
    {
      options: [
        { value: "a", label: 0, icon: h("b", null, "I") },
        { value: "b", label: "Plain", icon: 0 },
      ],
      orientation: "horizontal",
      vertical: true,
      classNames: ({ props }) => {
        resolved = props;
        return { root: "native-semantic" };
      },
    },
    { componentSize: "large" },
  );
  assert.equal(resolved.size, undefined);
  assert.equal(resolved.shape, "default");
  assert.equal(resolved.orientation, "horizontal");
  assert.equal(resolved.vertical, true);
  assert.match(html, /ant-segmented-lg/);
  assert.doesNotMatch(html, /ant-segmented-vertical/);
  assert.equal((html.match(/ant-segmented-item-icon/g) ?? []).length, 1);
  assert.match(html, /<span>0<\/span>/);
  assert.equal((html.match(/title="Plain"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /title="0"/);
});

test("Segmented locked names are present, shared within a group and unique between controls", () => {
  const html = renderToStaticMarkup(
    h(
      ConfigProvider,
      null,
      h(
        React.Fragment,
        null,
        h(Segmented, { options: ["A", "B"] }),
        h(Segmented, { options: ["A", "B"] }),
      ),
    ),
  );
  const names = inputs(html).map((input) => input.name);
  assert.equal(typeof names[0], "string");
  assert.notEqual(names[0], "");
  assert.equal(names[0], names[1]);
  assert.equal(names[2], names[3]);
  assert.notEqual(names[0], names[2]);
  assert.equal(inputs(markup({ options: ["A"], name: null }))[0].name, undefined);
  assert.equal(inputs(markup({ options: ["A"], name: "" }))[0].name, "");
});
