import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  { Dropdown, ConfigProvider } = require("antd");
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/dropdown/package.json").version, "2.0.2");
assert.equal(require("@rc-component/trigger/package.json").version, "3.10.1");
const directory = await mkdtemp(path.join(os.tmpdir(), "antgo-dropdown-")),
  output = path.join(directory, "logic.mjs");
after(() => rm(directory, { recursive: true, force: true }));
await build({
  entryPoints: [fileURLToPath(new URL("../../components/dropdown/logic.ts", import.meta.url))],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: output,
});
const candidate = await import(pathToFileURL(output).href);
async function functions(specifier) {
  const source = await readFile(require.resolve(specifier), "utf8"),
    tree = ts.createSourceFile("native.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return { tree, functions: tree.statements.filter((node) => ts.isFunctionDeclaration(node)) };
}

test("Dropdown触发集合与锁定useAction一致，contextMenu替换默认hide集合", async () => {
  const native = await functions("@rc-component/trigger/es/hooks/useAction"),
    code = native.functions
      .map((fn) => fn.getText(native.tree).replace(/^export default /, ""))
      .join("\n"),
    nativeAction = new Function("React", `${code};return useAction;`)({
      useMemo: (callback) => callback(),
    });
  for (const trigger of [
    [],
    ["hover"],
    ["click"],
    ["contextMenu"],
    ["hover", "click"],
    ["hover", "contextMenu"],
    ["click", "contextMenu"],
  ])
    for (const disabled of [false, true]) {
      const actions = disabled ? [] : trigger,
        [show, hide] = nativeAction(
          actions,
          undefined,
          actions.includes("contextMenu") ? ["click"] : undefined,
        ),
        actual = candidate.dropdownActions(trigger, disabled);
      assert.deepEqual([...actual.show], [...show]);
      assert.deepEqual([...actual.hide], [...hide]);
    }
});

test("Dropdown指针定位按固定rc-trigger的首次单point匹配选择placement", async () => {
  const source = await functions("@rc-component/trigger/es/util"),
    code = source.functions
      .filter((fn) => ["isPointsEq", "getAlignPopupClassName"].includes(fn.name?.text))
      .map((fn) => fn.getText(source.tree).replace(/^export /, ""))
      .join("\n"),
    native = new Function(`${code};return getAlignPopupClassName;`)(),
    placements = {
      leftTop: { points: ["tr", "tl"] },
      bottomRight: { points: ["tr", "br"] },
      topLeft: { points: ["bl", "tl"] },
    };
  for (const points of [["tr", "br"], ["bl", "tl"], ["cc", "cc"], []])
    for (const alignPoint of [false, true]) {
      const expected = native(placements, "test", { points }, alignPoint);
      assert.equal(
        candidate.popupPlacement(placements, points, alignPoint),
        expected.replace(/^test-placement-/, ""),
      );
    }
});

test("Dropdown Tab首次焦点转移、随后关闭与ESC保持原生调用次序", async () => {
  const source = await functions("@rc-component/dropdown/es/hooks/useAccessibility"),
    factory = source.functions.find((fn) => fn.name?.text === "useAccessibility");
  assert.ok(factory);
  for (const overlayExists of [false, true]) {
    const nativeLog = [],
      actualLog = [],
      listeners = new Map();
    const focusDocument = { activeElement: null };
    let focused = false;
    const nativeAccessibility = new Function(
      "React",
      "window",
      "document",
      "ESC",
      "TAB",
      "raf",
      `return (${factory.getText(source.tree).replace(/^export default /, "")});`,
    )(
      { useRef: () => ({ current: false }), useEffect: (callback) => callback() },
      { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: () => {} },
      focusDocument,
      27,
      9,
      () => {
        throw Error("unexpected autofocus");
      },
    );
    nativeAccessibility({
      open: true,
      triggerRef: { current: { focus: () => nativeLog.push("trigger.focus") } },
      overlayRef: {
        current: overlayExists
          ? {
              focus() {
                nativeLog.push("overlay.focus");
                focusDocument.activeElement = this;
              },
            }
          : null,
      },
      autoFocus: false,
      onOpenChange: (value) => nativeLog.push(["open", value]),
    });
    for (const key of [65, 9, 9, 27]) {
      let prevented = false;
      listeners.get("keydown")({
        keyCode: key,
        preventDefault: () => {
          prevented = true;
        },
      });
      const result = candidate.accessibilityKey(
        key,
        () => {
          if (!overlayExists) return false;
          actualLog.push("overlay.focus");
          return true;
        },
        () => {
          actualLog.push("trigger.focus");
          actualLog.push(["open", false]);
        },
        focused,
      );
      focused = result.focused;
      assert.deepEqual(actualLog, nativeLog);
      assert.equal(result.prevent, prevented);
    }
  }
});

test("Dropdown真实SSR保primitive wrapper和child disabled优先，不把overlay类放到trigger", () => {
  const render = (props, child) =>
    renderToStaticMarkup(
      React.createElement(
        ConfigProvider,
        { theme: { hashed: false, cssVar: { key: "dropdown-native" } } },
        React.createElement(Dropdown, props, child),
      ),
    );
  for (const child of [undefined, null, false, true, 0, "", 7, "text"]) {
    const output = render(
      { className: "ignored", rootClassName: "overlay-only", disabled: true },
      child,
    );
    assert.match(output, /^<span class="ant-dropdown-trigger" disabled="">/);
    assert.doesNotMatch(output, /ignored|overlay-only|dropdown-native/);
  }
  assert.equal(
    render(
      { disabled: true },
      React.createElement("button", { disabled: false, className: "original" }, "B"),
    ),
    '<button class="ant-dropdown-trigger original">B</button>',
  );
  assert.equal(
    render({ trigger: [] }, React.createElement("button", { className: "original" }, "B")),
    '<button class="ant-dropdown-trigger original">B</button>',
  );
});
