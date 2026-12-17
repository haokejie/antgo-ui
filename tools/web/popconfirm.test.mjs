import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
assert.equal(require("antd/package.json").version, "6.7.4");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-popconfirm-")),
  output = path.join(temporary, "action.mjs");
after(() => rm(temporary, { recursive: true, force: true }));
await build({
  entryPoints: [fileURLToPath(new URL("../../components/popconfirm/action.ts", import.meta.url))],
  outfile: output,
  bundle: true,
  platform: "node",
  format: "esm",
});
const { createConfirmAction } = await import(pathToFileURL(output).href);
const nativeSource = await readFile(require.resolve("antd/es/_util/ActionButton"), "utf8"),
  nativeTree = ts.createSourceFile("ActionButton.js", nativeSource, ts.ScriptTarget.Latest, true),
  declaration = nativeTree.statements.find(
    (node) =>
      ts.isVariableStatement(node) &&
      node.declarationList.declarations[0]?.name.getText(nativeTree) === "ActionButton",
  );
assert.ok(declaration);
const isThenable = (value) =>
  value !== null && value !== undefined && typeof value.then === "function";

function native(log, confirm, buttonProps) {
  const refs = [],
    factory = new Function(
      "React",
      "useState",
      "Button",
      "convertLegacyProps",
      "isThenable",
      `${declaration.getText(nativeTree)};return ActionButton;`,
    )(
      {
        useRef(value) {
          const ref = { current: value };
          refs.push(ref);
          return ref;
        },
        useEffect() {},
        createElement: (_type, props) => props,
      },
      () => [false, (value) => log.push(["loading", value])],
      "button",
      (type) => (type === "danger" ? { danger: true } : { type }),
      isThenable,
    );
  const props = factory({
    actionFn: confirm,
    close: () => log.push(["close"]),
    emitEvent: true,
    quitOnNullishReturnValue: true,
    buttonProps,
  });
  return { click: props.onClick, props, clicked: () => refs[0].current };
}
function candidate(log, confirm) {
  return createConfirmAction({
    confirm,
    close: () => log.push(["close"]),
    loading: (value) => log.push(["loading", value]),
    transaction: (action) => action(),
    current: () => true,
  });
}

test("Popconfirm 非Promise返回、重复点击与同步throw遵循真实ActionButton", () => {
  const notThenable = {
    // biome-ignore lint/suspicious/noThenProperty: 验证原生只把可调用的then视为Promise。
    then: true,
  };
  for (const returned of [undefined, null, false, true, 0, "", "text", {}, notThenable]) {
    const expected = [],
      actual = [],
      a = native(expected, (event) => {
        expected.push(["confirm", event]);
        return returned;
      }),
      b = candidate(actual, (event) => {
        actual.push(["confirm", event]);
        return returned;
      });
    for (const value of [1, 2]) {
      a.click(value);
      b.click(value);
    }
    assert.deepEqual(actual, expected);
    assert.equal(b.snapshot().clicked, a.clicked());
  }
  const expected = [],
    actual = [],
    error = Error("synchronous"),
    a = native(expected, () => {
      throw error;
    }),
    b = candidate(actual, () => {
      throw error;
    });
  assert.throws(
    () => a.click(1),
    (value) => value === error,
  );
  assert.throws(
    () => b.click(1),
    (value) => value === error,
  );
  a.click(2);
  b.click(2);
  assert.equal(b.snapshot().clicked, a.clicked());
  assert.deepEqual(actual, expected);
});

test("Popconfirm Promise等待、成功关闭、失败保留且允许再次确认", async () => {
  for (const failure of [false, true]) {
    const expected = [],
      actual = [],
      callbacks = [],
      error = Error("server failed");
    const deferred = (log) => {
      log.push(["confirm"]);
      return {
        // biome-ignore lint/suspicious/noThenProperty: 直接控制真实ActionButton接收的thenable完成与拒绝。
        then(resolve, reject) {
          callbacks.push({ resolve, reject });
        },
      };
    };
    const a = native(expected, () => deferred(expected)),
      b = candidate(actual, () => deferred(actual));
    a.click(1);
    const pending = b.click(1);
    a.click(2);
    b.click(2);
    assert.deepEqual(actual, expected);
    assert.deepEqual(b.snapshot(), { clicked: true, loading: true, pending: true });
    assert.equal(callbacks.length, 2);
    if (failure) {
      await assert.rejects(callbacks[0].reject(error), (value) => value === error);
      callbacks[1].reject(error);
      await assert.rejects(pending, (value) => value === error);
    } else {
      callbacks[0].resolve();
      callbacks[1].resolve();
      await pending;
    }
    assert.deepEqual(actual, expected);
    assert.equal(b.snapshot().clicked, a.clicked());
    assert.equal(b.snapshot().loading, false);
    assert.equal(expected.filter(([event]) => event === "close").length, failure ? 0 : 1);
    a.click(3);
    b.click(3);
    assert.deepEqual(actual, expected);
  }
});

test("ButtonProps 点击与确认动作依序执行，loading 可显式覆盖", () => {
  const log = [],
    override = () => log.push(["override"]),
    declared = native(log, () => log.push(["confirm"]), { onClick: override, loading: false });
  declared.click();
  assert.deepEqual(log, [["confirm"], ["close"], ["override"]]);
  assert.equal(declared.props.loading, false);
  assert.equal(declared.clicked(), false);
  const internal = native([], () => undefined, {});
  assert.notEqual(internal.click, override);
  assert.equal(internal.props.loading, false);
});
