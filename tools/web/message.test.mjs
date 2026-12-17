import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";
import * as adapted from "../../components/message/native_gen.mjs";
import * as shared from "../../components/notification/native_gen.mjs";

const require = createRequire(import.meta.url),
  antd = path.dirname(require.resolve("antd/package.json")),
  react = require("react"),
  root = path.resolve(import.meta.dirname, "../..");
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/notification/package.json").version, "2.1.1");

// Execute the unmodified locked CJS components. Only React lifecycle and external
// holders are supplied; assertions inspect their actual props and callback data.
function original(context = {}) {
  let holder;
  const calls = [],
    local = new Map(),
    component = {
      getPrefixCls: () => context.prefixCls ?? "ant-message",
      direction: context.direction,
      ...context.message,
    },
    hooks = {
      ...react,
      useMemo: (callback) => callback(),
      useRef: (value) => ({ current: value }),
      useContext: () => ({ message: context.message }),
      useImperativeHandle: (ref, callback) => {
        ref.current = callback();
      },
      forwardRef: (callback) => callback,
    };
  function load(file) {
    if (local.has(file)) return local.get(file).exports;
    const module = { exports: {} };
    local.set(file, module);
    const from = createRequire(file);
    const resolve = (name) => {
      if (name === "react") return hooks;
      if (name === "@rc-component/notification")
        return {
          Notification: "Notification",
          NotificationProvider: "NotificationProvider",
          useNotification: (config) => {
            holder = config;
            return [
              {
                open: (value) => calls.push({ type: "open", config: value }),
                close: (key) => calls.push({ type: "close", key }),
                destroy: () => calls.push({ type: "destroy" }),
              },
              null,
            ];
          },
        };
      if (name.endsWith("config-provider/context")) return { useComponentConfig: () => component };
      if (name.endsWith("config-provider")) return { ConfigContext: {} };
      if (name.endsWith("_util/warning")) return { devUseWarning: () => () => {} };
      if (name.endsWith("useCSSVarCls"))
        return { __esModule: true, default: () => context.rootClass ?? "" };
      if (name === "./style")
        return {
          __esModule: true,
          default: () => [context.hashClass ?? "", context.cssVarClass ?? ""],
          PurePanelStyle: "PurePanelStyle",
        };
      const resolved = from.resolve(name);
      if (
        resolved.startsWith(antd) &&
        (/message[/\\](useMessage|PurePanel|util)\.js$/.test(resolved) ||
          /useMergeSemantic[/\\]index\.js$/.test(resolved) ||
          /notification[/\\]hooks[/\\]useStackConfig\.js$/.test(resolved))
      )
        return load(resolved);
      return from(name);
    };
    new Function("module", "exports", "require", readFileSync(file, "utf8"))(
      module,
      module.exports,
      resolve,
    );
    return module.exports;
  }
  const pure = load(path.join(antd, "lib/message/PurePanel.js")),
    useMessage = load(path.join(antd, "lib/message/useMessage.js")),
    invoke = useMessage.useInternalMessage,
    [api, element] = invoke(context.props ?? {});
  element.type(element.props, element.props.ref);
  const iconNames = [
      ["info", "InfoCircleFilled"],
      ["success", "CheckCircleFilled"],
      ["error", "CloseCircleFilled"],
      ["warning", "ExclamationCircleFilled"],
      ["loading", "LoadingOutlined"],
    ],
    normalize = (value) => {
      if (Array.isArray(value)) return value.map(normalize);
      if (react.isValidElement(value)) {
        const icon = iconNames.find(([type]) => pure.TypeIcon[type].type === value.type);
        return { type: icon ? icon[1] : value.type, props: normalize(value.props) };
      }
      if (value && typeof value === "object")
        return Object.fromEntries(
          Object.entries(value).map(([key, item]) => [key, normalize(item)]),
        );
      return value;
    };
  return { api, calls, holder, holderProps: element.props, pure, normalize };
}

test("Holder defaults, nullish top, rtl, motion and stack match the real locked Holder props", () => {
  for (const duration of [undefined, 0, false, null, 3, 0.5, -1])
    for (const stack of [undefined, false, null, true, {}, { threshold: 0 }, { threshold: 2 }]) {
      const context = {
          props: { duration, stack, top: 0, transitionName: "", rtl: false },
          direction: "rtl",
          prefixCls: "custom-message",
        },
        oracle = original(context),
        actual = adapted.nativePrepare(context);
      for (const key of ["prefixCls", "duration", "pauseOnHover", "maxCount", "closable", "stack"])
        assert.deepEqual(actual[key], oracle.holder[key], key);
      assert.deepEqual(actual.style, oracle.holder.style());
      assert.equal(actual.className, oracle.holder.className());
      assert.deepEqual(actual.motion, oracle.holder.motion());
      assert.deepEqual(actual.stackSettings, shared.nativeStack(oracle.holder.stack)[1]);
    }
  for (const top of [undefined, null, 0, 15.5, "7vh", ""])
    for (const transitionName of [undefined, null, "", "custom"])
      for (const rtl of [undefined, null, false, true]) {
        const context = { props: { top, transitionName, rtl }, direction: "rtl" },
          oracle = original(context),
          actual = adapted.nativePrepare(context);
        assert.deepEqual(actual.style, oracle.holder.style());
        assert.deepEqual(actual.motion, oracle.holder.motion());
        assert.equal(actual.className, oracle.holder.className());
      }
});

test("six Holder semantic keys and raw callback props follow the original merge order", () => {
  const keys = ["list", "listContent", "root", "wrapper", "icon", "title"],
    provider = Object.fromEntries(keys.map((key) => [key, `context-${key}`])),
    local = Object.fromEntries(keys.map((key) => [key, `local-${key}`])),
    seen = [],
    props = {
      duration: null,
      classNames: (info) => {
        seen.push(info.props);
        return local;
      },
      styles: { root: { color: "local", width: 0 }, title: { fontSize: 12 } },
    },
    context = {
      props,
      message: {
        classNames: provider,
        styles: { root: { color: "semantic", margin: 1 } },
        style: { color: "plain", padding: 2 },
      },
    },
    oracle = original(context),
    actual = adapted.nativePrepare({ ...context, props: oracle.holderProps });
  assert.deepEqual(actual.classNames, oracle.holder.classNames);
  assert.deepEqual(actual.styles, oracle.holder.styles);
  assert.strictEqual(seen[0], oracle.holderProps);
  assert.strictEqual(seen[1], oracle.holderProps);
  assert.deepEqual(Object.keys(actual.classNames), keys);
});

test("open preserves typed keys, original icon presence, semantic props and callback behavior", async () => {
  const content = { source: "go-content" },
    customIcon = { source: "go-icon" },
    context = { props: { duration: 9 }, prefixCls: "custom", message: { className: "context" } },
    oracle = original(context);
  let keyIndex = 0,
    closed = 0;
  for (const key of [undefined, null, 0, "", "0", 4])
    for (const type of [undefined, "info", "success", "error", "warning", "loading"])
      for (const icon of [undefined, null, false, "", 0, true, customIcon]) {
        const config = {
            key,
            type,
            icon,
            content,
            duration: null,
            className: "local",
            classNames: (info) => ({ wrapper: `w-${info.props.duration}`, title: "title" }),
            styles: { title: { color: "red" } },
            onClose: () => closed++,
          },
          result = oracle.api.open(config),
          expected = oracle.calls.at(-1).config,
          actual = adapted.nativePrepareOpen(config, {
            ...context,
            keyIndex,
            messageConfig: context.props,
          });
        keyIndex = actual.keyIndex;
        const { onClose, ...expectedData } = expected;
        assert.deepEqual(actual.config, oracle.normalize(expectedData));
        assert.strictEqual(actual.config.title, content);
        if (icon === customIcon) assert.strictEqual(actual.config.icon, customIcon);
        result();
        assert.deepEqual(oracle.calls.at(-1), { type: "close", key: expected.key });
        const before = closed;
        onClose();
        assert.equal(closed, before + 1);
        assert.equal(await result.promise, true);
      }
});

test("typeOpen overload precedence and destroy retain 0, empty keys and function duration", () => {
  const fn = () => {},
    oracle = original();
  for (const type of ["info", "success", "error", "warning", "loading"])
    for (const joint of ["text", 0, false, null, { content: "object", duration: 0, key: "" }])
      for (const duration of [undefined, 0, null, false, 2, fn]) {
        oracle.api[type](joint, duration, fn);
        const normalized = adapted.nativeTypeOpen(type, joint, duration, fn),
          expected = oracle.calls.at(-1).config,
          actual = adapted.nativePrepareOpen(normalized);
        const { onClose, key, ...data } = expected,
          { key: actualKey, ...actualData } = actual.config;
        assert.deepEqual(actualData, oracle.normalize(data));
        if (joint && typeof joint === "object") assert.equal(actualKey, "");
        else assert.match(actualKey, /^antd-message-/);
      }
  for (const key of [0, "", null, undefined]) {
    oracle.api.destroy(key);
    assert.deepEqual(
      oracle.calls.at(-1),
      key === undefined ? { type: "destroy" } : { type: "close", key },
    );
  }
});

test("PurePanel uses actual outer root and Notification props, including loading icon", () => {
  const context = {
      prefixCls: "custom",
      rootClass: "root-var",
      hashClass: "hash",
      cssVarClass: "css-var",
      message: {
        className: "provider",
        style: { color: "provider" },
        classNames: { root: "outer", title: "provider-title" },
      },
    },
    oracle = original(context);
  for (const icon of [undefined, false, 0, true, "", { source: "Go" }]) {
    const props = {
        content: "content",
        type: "loading",
        icon,
        style: { width: 0 },
        classNames: { title: "local-title" },
      },
      actual = adapted.nativePurePanel(props, context),
      expected = oracle.normalize(oracle.pure.default(props));
    assert.deepEqual(actual, expected);
    assert.equal(actual.type, "div");
    assert.equal(actual.props.children[1].type, "Notification");
    assert.equal(actual.props.children[1].props.duration, null);
  }
});

test("queue, positions, stack and cumulative timer are the same Notification functions", () => {
  const actual = { ...adapted },
    expected = { ...shared };
  for (const name of [
    "nativeOpen",
    "nativePositions",
    "nativeIndex",
    "mergeConfig",
    "nativeStack",
    "nativeDurationMs",
    "nativeSyncPassTime",
    "nativePause",
    "nativeResume",
    "nativeStep",
    "nativeReset",
  ])
    assert.strictEqual(actual[name], expected[name], name);
  let list = [];
  for (const [key, title] of [
    [0, "zero"],
    ["", "empty"],
    [0, "updated"],
    ["later", "last"],
  ])
    list = adapted.nativeOpen(list, { key, title }, 2);
  assert.deepEqual(list, [
    { key: "", title: "empty", times: 0 },
    { key: "later", title: "last", times: 0 },
  ]);
});

test("SSR and browser Holder preparation share defaults without a second duration normalization", async () => {
  const bundle = await build({
      absWorkingDir: root,
      entryPoints: ["components/message/ssr.ts"],
      bundle: true,
      format: "iife",
      globalName: "Message",
      target: "es2020",
      write: false,
    }),
    context = runInNewContext(
      `${bundle.outputFiles[0].text};({prepare:input=>Message.prepare(JSON.parse(input))})`,
    );
  for (const duration of [
    { kind: "undefined" },
    { kind: "null" },
    { kind: "boolean", scalar: false },
    { kind: "number", number: "0" },
  ]) {
    const prepared = context.prepare(
      JSON.stringify({
        duration,
        stack: true,
        threshold: 0,
        top: { kind: "number", number: "0" },
        transitionName: { kind: "string", scalar: "" },
        rtl: true,
      }),
    );
    assert.equal(prepared.stack, true);
    assert.equal(prepared.threshold, 0);
    assert.equal(prepared.topStyle["--notification-top"], "0px");
    assert.equal(prepared.motion.motionName, "");
    assert.equal(prepared.className, "ant-message-rtl");
    assert.deepEqual(
      JSON.parse(JSON.stringify(prepared.duration)),
      duration.kind === "undefined" ? { kind: "number", number: "3" } : duration,
    );
  }
});

test("SSR open DTO preserves undefined slots, -0 and the original loading icon descriptor", async () => {
  const bundle = await build({
      absWorkingDir: root,
      entryPoints: ["components/message/ssr.ts"],
      bundle: true,
      format: "iife",
      globalName: "Message",
      target: "es2020",
      write: false,
    }),
    prepare = runInNewContext(
      `${bundle.outputFiles[0].text};input=>Message.prepareOpen(JSON.parse(input))`,
    ),
    result = prepare(
      JSON.stringify({
        config: {
          kind: "object",
          object: {
            fields: {
              key: { kind: "number", number: "-0" },
              content: { kind: "string", scalar: "body" },
              type: { kind: "string", scalar: "loading" },
              duration: { kind: "null" },
              icon: { kind: "boolean", scalar: false },
              style: { kind: "undefined" },
            },
          },
        },
      }),
    ),
    fields = result.config.object.fields;
  assert.equal(result.keyIndex, 0);
  assert.equal(fields.key.number, "-0");
  assert.equal(fields.title.scalar, "body");
  assert.equal(fields.duration.kind, "null");
  assert.equal(fields.style.kind, "undefined");
  assert.equal(fields.icon.object.fields.type.scalar, "LoadingOutlined");
  assert.equal(Object.hasOwn(fields, "onClose"), false);
});
