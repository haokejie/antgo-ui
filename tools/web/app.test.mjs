import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";
import { nativePrepare } from "../../components/app/native_gen.mjs";

const require = createRequire(import.meta.url),
  react = require("react"),
  base = path.dirname(require.resolve("antd/package.json")),
  root = path.resolve(import.meta.dirname, "../..");
assert.equal(require("antd/package.json").version, "6.7.4");
function original(props = {}, context = {}) {
  const module = { exports: {} },
    warnings = [],
    calls = [],
    apis = {
      message: { kind: "message" },
      notification: { kind: "notification" },
      modal: { kind: "modal" },
    },
    AppContext = { Provider: "AppContextProvider" },
    AppConfigContext = { Provider: "AppConfigProvider" },
    hooks = {
      ...react,
      forwardRef: (callback) => callback,
      useMemo: (callback) => callback(),
      useContext: () => context.appConfig ?? {},
    },
    holder = (name) => (config) => {
      calls.push({ name, config });
      return [apis[name], react.createElement("holder", { service: name })];
    },
    from = createRequire(path.join(base, "lib/app/App.js")),
    resolve = (name) => {
      if (name === "react") return hooks;
      if (name === "./context") return { __esModule: true, default: AppContext, AppConfigContext };
      if (name === "./style")
        return {
          __esModule: true,
          default: () => [context.hashClass ?? "", context.cssVarClass ?? ""],
        };
      if (name === "../message/useMessage") return { __esModule: true, default: holder("message") };
      if (name === "../notification/useNotification")
        return { __esModule: true, default: holder("notification") };
      if (name === "../modal/useModal") return { __esModule: true, default: holder("modal") };
      if (name === "../config-provider/context")
        return {
          useComponentConfig: () => ({
            getPrefixCls: (_suffix, custom) => custom || context.prefixCls || "ant-app",
            direction: context.direction,
            className: context.className,
            style: context.style,
          }),
        };
      if (name === "../_util/warning")
        return {
          useDevWarning: () => (valid, _kind, message) => {
            if (!valid) warnings.push(message);
          },
        };
      return from(name);
    };
  new Function(
    "module",
    "exports",
    "require",
    readFileSync(path.join(base, "lib/app/App.js"), "utf8"),
  )(module, module.exports, resolve);
  const element = module.exports.default(props, context.hasRef ? {} : undefined);
  assert.equal(element.type, "AppContextProvider");
  assert.strictEqual(element.props.value.message, apis.message);
  assert.strictEqual(element.props.value.notification, apis.notification);
  assert.strictEqual(element.props.value.modal, apis.modal);
  const config = element.props.children;
  assert.equal(config.type, "AppConfigProvider");
  return { node: config.props.children, config: config.props.value, warnings, calls };
}
const withoutChildren = (props) =>
  Object.fromEntries(Object.entries(props).filter(([key]) => key !== "children" && key !== "ref"));

test("App root props, class ordering, style overwrites and RTL match the actual locked root", () => {
  for (const component of [undefined, false, "div", "section"])
    for (const direction of [undefined, "ltr", "rtl"])
      for (const prefixCls of [undefined, "", "custom-app"]) {
        const props = {
            component,
            prefixCls,
            className: "local",
            rootClassName: "caller-root",
            style: { color: undefined, padding: 0 },
          },
          context = {
            prefixCls: "scope-app",
            direction,
            className: "provider",
            style: { color: "red", margin: 1 },
            hashClass: "hash",
            cssVarClass: "vars",
          },
          expected = original(props, context),
          actual = nativePrepare(props, context);
        assert.deepEqual(actual.rootProps, withoutChildren(expected.node.props));
        assert.deepEqual(actual.styleOrder, Object.keys(expected.node.props.style ?? {}));
        assert.deepEqual(actual.warnings, expected.warnings);
        assert.equal(actual.hasWrapper, component !== false);
        assert.equal(actual.component, component === undefined ? "div" : component);
        assert.equal(actual.prefixCls, prefixCls || context.prefixCls);
        assert.deepEqual(
          actual.holderOrder,
          expected.node.props.children.slice(0, 3).map((node) => node.props.service),
        );
        assert.equal(expected.node.props.children.length, 4);
        if (component === false) {
          assert.equal(expected.node.type, react.Fragment);
          assert.deepEqual(actual.rootProps, {});
        } else {
          assert.equal(expected.node.type, component ?? "div");
          assert.ok(actual.rootProps.className.startsWith("provider hash "));
          assert.equal(Object.hasOwn(actual.rootProps.style, "color"), true);
          assert.equal(actual.rootProps.style.color, undefined);
        }
      }
});

test("nested Message and Notification configs keep original per-field shallow spread and undefined", () => {
  const parent = {
      message: {
        duration: 7,
        maxCount: 4,
        styles: { root: { color: "parent" } },
        classNames: { root: "parent" },
      },
      notification: { placement: "topRight", duration: 8, styles: { root: { color: "parent" } } },
    },
    variants = [
      undefined,
      null,
      {},
      { duration: 0 },
      {
        duration: undefined,
        styles: { title: { color: "child" } },
        classNames: { title: "child" },
      },
    ];
  for (const message of variants)
    for (const notification of variants) {
      const props = { message, notification },
        context = { appConfig: parent },
        expected = original(props, context),
        actual = nativePrepare(props, context);
      assert.deepEqual(actual.mergedConfig, expected.config);
      assert.strictEqual(expected.calls[0].config, expected.config.message);
      assert.strictEqual(expected.calls[1].config, expected.config.notification);
      assert.deepEqual(
        expected.calls.map((call) => call.name),
        ["message", "notification", "modal"],
      );
      if (message && Object.hasOwn(message, "styles"))
        assert.strictEqual(actual.mergedConfig.message.styles, message.styles);
      if (message && Object.hasOwn(message, "duration")) {
        assert.equal(Object.hasOwn(actual.mergedConfig.message, "duration"), true);
        assert.equal(actual.mergedConfig.message.duration, message.duration);
      }
    }
  assert.equal(parent.message.duration, 7);
  assert.equal(parent.message.styles.root.color, "parent");
});

test("component=false warnings depend on root props presence, cssVar and ref without creating a root", () => {
  for (const style of [undefined, null, {}, { color: "red" }])
    for (const cssVarClass of [undefined, "", "vars"])
      for (const hasRef of [false, true]) {
        const props = { component: false, style },
          context = { cssVarClass, hasRef },
          expected = original(props, context),
          actual = nativePrepare(props, context);
        assert.deepEqual(actual.warnings, expected.warnings);
        assert.equal(actual.hasRootProps, Boolean(style));
        assert.deepEqual(actual.rootProps, {});
        assert.deepEqual(actual.holderOrder, ["modal", "message", "notification"]);
        assert.equal(actual.warnings.length, (style && cssVarClass ? 1 : 0) + (hasRef ? 1 : 0));
      }
});

test("root props are consumed at the original layer and arbitrary properties are not spread", () => {
  const content = { source: "go-children" },
    props = { children: content, id: "not-an-app-prop", "data-extra": "not-forwarded" },
    expected = original(props),
    actual = nativePrepare(props);
  assert.strictEqual(expected.node.props.children[3], content);
  assert.equal(Object.hasOwn(expected.node.props, "id"), false);
  assert.equal(Object.hasOwn(actual.rootProps, "id"), false);
  assert.equal(actual.component, "div");
  assert.equal(actual.rootProps.className, "ant-app");
  assert.deepEqual(actual.rootProps.style, {});
  assert.deepEqual(actual.mergedConfig, { message: {}, notification: {} });
});

test("App SSR preserves false, undefined config fields and -0 without another merge implementation", async () => {
  const result = await build({
      absWorkingDir: root,
      entryPoints: ["components/app/ssr.ts"],
      bundle: true,
      format: "iife",
      globalName: "App",
      target: "es2020",
      write: false,
    }),
    prepare = runInNewContext(
      `${result.outputFiles[0].text};input=>App.prepare(JSON.parse(input))`,
    ),
    output = prepare(
      JSON.stringify({
        props: {
          kind: "object",
          object: {
            fields: {
              component: { kind: "boolean", scalar: false },
              message: {
                kind: "object",
                object: {
                  fields: {
                    duration: { kind: "undefined" },
                    maxCount: { kind: "number", number: "-0" },
                  },
                },
              },
            },
          },
        },
        context: {
          kind: "object",
          object: {
            fields: {
              appConfig: {
                kind: "object",
                object: {
                  fields: {
                    message: {
                      kind: "object",
                      object: { fields: { duration: { kind: "number", number: "7" } } },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ),
    fields = output.object.fields,
    message = fields.mergedConfig.object.fields.message.object.fields;
  assert.equal(fields.component.scalar, false);
  assert.equal(fields.hasWrapper.scalar, false);
  assert.deepEqual(Object.keys(fields.rootProps.object.fields), []);
  assert.equal(message.duration.kind, "undefined");
  assert.equal(message.maxCount.number, "-0");
  assert.equal(fields.holderOrder.array.items[0].scalar, "modal");
  assert.equal(fields.holderOrder.array.items[1].scalar, "message");
  assert.equal(fields.holderOrder.array.items[2].scalar, "notification");
});
