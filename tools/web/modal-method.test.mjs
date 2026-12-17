import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";
import * as adapted from "../../components/modal/method-native_gen.mjs";

const require = createRequire(import.meta.url),
  base = path.dirname(require.resolve("antd/package.json")),
  react = require("react"),
  defaultLocale = require("antd/lib/locale/en_US").default.Modal,
  root = path.resolve(import.meta.dirname, "../..");
assert.equal(require("antd/package.json").version, "6.7.4");

// The oracle runs the original CJS functions. Hook storage and external Modal,
// Button and render owners are the only replacements; props stay at their real layer.
function original(context = {}) {
  const modules = new Map(),
    configContext = {},
    modalContext = {},
    timers = new Map(),
    renders = [];
  let values = [],
    cursor = 0,
    buttonContext,
    serial = 0;
  const stateCell = (initial) => {
    const index = cursor++;
    if (!Object.hasOwn(values, index)) values[index] = initial;
    return [
      values[index],
      (update) => {
        values[index] = typeof update === "function" ? update(values[index]) : update;
      },
    ];
  };
  const hooks = {
    ...react,
    useMemo: (callback) => callback(),
    useEffect: () => {},
    useContext: (target) =>
      target === modalContext
        ? buttonContext
        : {
            direction: context.direction,
            iconPrefixCls: context.iconPrefixCls,
            theme: context.theme,
            locale: context.locale === undefined ? undefined : { Modal: context.locale },
            getPrefixCls: (part) =>
              part ? (context.prefixCls ?? "ant-modal") : (context.rootPrefixCls ?? "ant"),
          },
    useRef: (initial) => stateCell({ current: initial })[0],
    useState: stateCell,
    useImperativeHandle: (ref, callback) => {
      ref.current = callback();
    },
    forwardRef: (callback) => callback,
  };
  function load(file) {
    if (modules.has(file)) return modules.get(file).exports;
    const module = { exports: {} };
    modules.set(file, module);
    const from = createRequire(file),
      resolve = (name) => {
        if (name === "react") return hooks;
        if (name === "@rc-component/util")
          return {
            ...from(name),
            useState: stateCell,
            render: (node) => renders.push(node),
            unmount: () => Promise.resolve(),
          };
        if (name.endsWith("_util/warning"))
          return {
            __esModule: true,
            default: () => {},
            devUseWarning: () => Object.assign(() => {}, { deprecated: () => {} }),
          };
        if (name.endsWith("theme/useToken"))
          return {
            __esModule: true,
            default: () => [null, { zIndexPopupBase: context.zIndexPopupBase ?? 1000 }],
          };
        if (name.endsWith("config-provider/context"))
          return { useComponentConfig: () => context.component ?? {} };
        if (name.endsWith("config-provider"))
          return {
            __esModule: true,
            default: "ConfigProvider",
            ConfigContext: configContext,
            globalConfig: () => ({
              getPrefixCls: () => context.rootPrefixCls ?? "ant",
              getIconPrefixCls: () => "anticon",
              getTheme: () => undefined,
            }),
            warnContext: () => {},
          };
        if (name === "../locale" || name.endsWith("locale/useLocale"))
          return {
            __esModule: true,
            default: () => [{ ...defaultLocale, ...context.locale }],
            useLocale: () => [{ ...defaultLocale, ...context.locale }],
          };
        if (name === "./context" || name === "../context")
          return { ModalContext: modalContext, ModalContextProvider: "ModalContextProvider" };
        if (name === "./Modal") return { __esModule: true, default: "Modal" };
        if (name === "./style/confirm") return { __esModule: true, default: "ConfirmStyle" };
        if (name.endsWith("button/Button")) return { __esModule: true, default: "Button" };
        const resolved = from.resolve(name);
        if (
          resolved.startsWith(base) &&
          (/modal[/\\](ConfirmDialog|confirm)\.js$/.test(resolved) ||
            /modal[/\\]useModal[/\\]HookModal\.js$/.test(resolved) ||
            /modal[/\\]components[/\\]Confirm(Ok|Cancel)Btn\.js$/.test(resolved) ||
            /_util[/\\]ActionButton\.js$/.test(resolved))
        )
          return load(resolved);
        return from(name);
      };
    new Function(
      "module",
      "exports",
      "require",
      "document",
      "setTimeout",
      "clearTimeout",
      readFileSync(file, "utf8"),
    )(
      module,
      module.exports,
      resolve,
      { createDocumentFragment: () => ({}) },
      (callback) => {
        const id = ++serial;
        timers.set(id, callback);
        return id;
      },
      (id) => timers.delete(id),
    );
    return module.exports;
  }
  const dialog = load(path.join(base, "lib/modal/ConfirmDialog.js")),
    hook = load(path.join(base, "lib/modal/useModal/HookModal.js")).default,
    action = load(path.join(base, "lib/_util/ActionButton.js")).default,
    ok = load(path.join(base, "lib/modal/components/ConfirmOkBtn.js")).default,
    cancel = load(path.join(base, "lib/modal/components/ConfirmCancelBtn.js")).default,
    confirm = load(path.join(base, "lib/modal/confirm.js")),
    ref = { current: null };
  if (context.staticRootPrefixCls !== undefined)
    confirm.modalGlobalConfig({ rootPrefixCls: context.staticRootPrefixCls });
  const normalize = (value) => {
    if (Array.isArray(value)) return value.map(normalize);
    if (react.isValidElement(value)) {
      let type = value.type;
      if (typeof type === "symbol") type = "Fragment";
      else if (typeof type === "function") type = type.name;
      else if (typeof type === "object")
        type = type.displayName ?? type.render?.displayName ?? type.render?.name;
      return { type, props: normalize(value.props) };
    }
    if (value && typeof value === "object")
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
    return value;
  };
  return {
    confirm,
    normalize,
    hook(config, reset = true) {
      if (reset) values = [];
      cursor = 0;
      return hook({ config, afterClose: () => {} }, ref);
    },
    hookRef: ref,
    dialog(props) {
      const wrapper = dialog.default(props);
      return wrapper.props.children.type(wrapper.props.children.props);
    },
    content(modal, semantics = { classNames: {}, styles: {} }) {
      const node = modal.props._renderSemanticContent(semantics);
      return { node, element: dialog.ConfirmContent(node.props) };
    },
    button(kind, contextValue) {
      buttonContext = contextValue;
      return kind === "ok" ? ok() : cancel();
    },
    action(props, reset = false) {
      if (reset) values = [];
      cursor = 0;
      return action(props);
    },
    state() {
      return { clicked: values[0]?.current ?? false, loading: values[2] ?? false };
    },
    flush() {
      for (const [id, callback] of [...timers]) {
        timers.delete(id);
        callback();
      }
      return renders.at(-1)?.props.children.props;
    },
    staticProps() {
      const node = renders.at(-1).props.children;
      return node.type(node.props).props;
    },
  };
}

const callbacks = [
    "close",
    "onCancel",
    "onOk",
    "onConfirm",
    "onClose",
    "isSilent",
    "afterClose",
    "_renderSemanticContent",
  ],
  omit = (value, names) =>
    Object.fromEntries(Object.entries(value).filter(([key]) => !names.includes(key)));

test("five method types keep real Modal defaults and actual ConfirmContent DOM layers", () => {
  for (const type of ["info", "success", "error", "warning", "confirm"])
    for (const width of [undefined, 0, "", 416, "70vw"])
      for (const icon of [undefined, null, false, "", 0, true, { source: "go-icon" }]) {
        const context = {
            prefixCls: "custom-modal",
            rootPrefixCls: "custom",
            direction: "rtl",
            zIndexPopupBase: 1234,
            component: { okButtonProps: { size: "small" } },
            locale: { okText: "Yes", justOkText: "Understood", cancelText: "No" },
          },
          oracle = original(context),
          config = adapted.nativeTypeConfig(type, {
            width,
            icon,
            title: 0,
            content: { source: "go-body" },
            okButtonProps: { danger: true },
          }),
          hook = oracle.hook(config),
          modal = oracle.dialog(hook.props),
          actual = adapted.nativePrepare(config, context),
          view = oracle.content(modal),
          body = view.element.props.children[0],
          paragraph = body.props.children[1],
          content = paragraph.props.children[1];
        assert.equal(modal.type, "Modal");
        assert.equal(view.element.type, "div");
        assert.equal(body.type, "div");
        assert.equal(paragraph.type, "div");
        assert.equal(content.type, "div");
        assert.deepEqual(actual.modal, oracle.normalize(omit(modal.props, callbacks)));
        assert.equal(actual.modal.width, width || 416);
        assert.equal(actual.modal.zIndex, 2234);
        assert.equal(actual.modal.footer, null);
        assert.equal(actual.content.wrapperClassName, view.element.props.className);
        assert.equal(actual.content.bodyClassName, body.props.className);
        assert.deepEqual(actual.content.icon, oracle.normalize(body.props.children[0]));
        assert.equal(actual.content.title, 0);
        assert.equal(actual.content.hasTitle, true);
        assert.equal(actual.content.contentClassName, content.props.className);
        const footer = view.element.props.children[1],
          ctx = footer.props.value;
        assert.equal(actual.content.okCancel, ctx.mergedOkCancel);
        for (const kind of ["ok", "cancel"]) {
          const button = oracle.button(kind, ctx);
          if (!button) {
            assert.equal(actual.buttons[kind], null);
            continue;
          }
          const rendered = oracle.action(button.props, true);
          assert.equal(rendered.type, "Button");
          assert.deepEqual(
            actual.buttons[kind],
            oracle.normalize(omit(rendered.props, ["onClick", "ref"])),
          );
        }
      }
});

test("icon/text null and zero, footer presence, autofocus and mask follow original branches", () => {
  for (const value of [undefined, null, false, "", 0, "custom"])
    for (const focusable of [undefined, { autoFocusButton: null }, { autoFocusButton: "cancel" }]) {
      const context = {
          component: { warningIcon: 0 },
          locale: { okText: "OK-local", justOkText: "Only-local", cancelText: "Cancel-local" },
        },
        oracle = original(context),
        config = {
          type: "confirm",
          okText: value,
          cancelText: value,
          footer: value,
          autoFocusButton: null,
          focusable,
          mask: { enabled: true, blur: true },
          maskClosable: false,
          transitionName: null,
          zIndex: 0,
        },
        hook = oracle.hook(config),
        modal = oracle.dialog(hook.props),
        view = oracle.content(modal),
        actual = adapted.nativePrepare(config, context),
        footer = view.element.props.children[1];
      assert.equal(actual.modal.zIndex, 0);
      assert.equal(actual.modal.transitionName, null);
      assert.deepEqual(actual.modal.mask, modal.props.mask);
      assert.equal(actual.content.icon, 0);
      assert.equal(actual.content.hasIcon, true);
      assert.equal(
        actual.content.defaultFooter,
        react.isValidElement(footer) && footer.type === "ModalContextProvider",
      );
      const ctx = actual.content.context;
      if (actual.content.defaultFooter) {
        assert.equal(actual.content.okText, footer.props.value.okTextLocale);
        assert.equal(actual.content.cancelText, footer.props.value.cancelTextLocale);
        assert.equal(actual.content.autoFocusButton, footer.props.value.autoFocusButton);
      }
      assert.equal(Object.hasOwn(ctx, "focusable"), false);
    }
});

test("Hook and static update use their distinct original replacement and merge contracts", () => {
  const oracle = original(),
    initial = { type: "confirm", title: "before", nested: { a: 1 } },
    updates = [
      { title: "next", width: 0 },
      () => ({ content: "replacement" }),
      { title: undefined },
    ];
  oracle.hook(initial);
  let current = initial;
  for (const update of updates) {
    oracle.hookRef.current.update(update);
    const next = oracle.hook(initial, false);
    current = adapted.nativeUpdate(current, update, "hook");
    assert.equal(next.props.title, current.title);
    assert.equal(next.props.content, current.content);
    assert.equal(next.props.type, current.type);
    assert.equal(Object.hasOwn(current, "nested"), true);
  }
  const instance = oracle.confirm.default(initial);
  current = oracle.flush();
  for (const update of updates) {
    instance.update(update);
    const expected = oracle.flush();
    current = adapted.nativeUpdate(current, update, "static");
    assert.deepEqual(current, expected);
  }
  assert.equal(Object.hasOwn(current, "nested"), false);
});

test("static wrapper retains its real root prefix, locale and getContainer false normalization", () => {
  for (const direction of [undefined, null, "rtl"])
    for (const getContainer of [undefined, false, "#host"]) {
      const context = {
          rootPrefixCls: "root",
          iconPrefixCls: "icon",
          locale: { okText: "Static OK", justOkText: "Static only", cancelText: "Static cancel" },
          direction: "rtl",
        },
        oracle = original(context),
        config = { type: "info", direction, getContainer, prefixCls: "custom-modal" };
      oracle.confirm.default(config);
      const current = oracle.flush(),
        expected = oracle.staticProps(),
        actual = adapted.nativeStaticProps(current, context);
      assert.deepEqual(actual, expected);
      const plan = adapted.nativePrepare(current, { ...context, mode: "static" });
      const modal = oracle.dialog(expected);
      assert.deepEqual(plan.modal, oracle.normalize(omit(modal.props, callbacks)));
      assert.equal(plan.content.okText, "Static only");
      assert.equal(plan.modal.open, true);
      assert.equal(plan.modal.getContainer, getContainer === false ? undefined : getContainer);
    }
});

test("destroy only marks the existing Modal closed and retains original triggerCancel argument data", () => {
  for (const args of [
    [],
    [{ triggerCancel: true }],
    [{ triggerCancel: true }, "typed", { data: 0 }],
    ["head", { triggerCancel: true }, null],
  ]) {
    const calls = [],
      oracle = original();
    oracle.hook({ type: "confirm", onCancel: (...received) => calls.push(received) });
    oracle.hookRef.current.destroy(...args);
    const actual = adapted.nativeDestroy(args),
      next = oracle.hook({}, false);
    assert.equal(actual.open, next.props.open);
    assert.equal(actual.open, false);
    if (calls.length) {
      assert.equal(typeof calls[0][0], "function");
      assert.deepEqual(actual.cancelArgs, calls[0].slice(1));
    } else assert.equal(actual.cancelArgs, undefined);
  }
});

function actionPair(factory, extra = {}) {
  const expected = [],
    actual = [],
    oracle = original(),
    state = { clicked: false, loading: false },
    originalProps = {
      ...extra,
      actionFn: factory(expected),
      close: (...args) => expected.push(["close", ...args]),
    },
    props = {
      ...extra,
      actionFn: factory(actual),
      close: (...args) => actual.push(["close", ...args]),
    };
  let rendered = oracle.action(originalProps, true);
  return {
    expected,
    actual,
    state,
    props,
    oracle,
    click(event) {
      rendered.props.onClick?.(event);
      adapted.nativeActionClick(state, props, event);
      rendered = oracle.action(originalProps);
      assert.deepEqual(state, oracle.state());
      assert.deepEqual(actual, expected);
    },
    originalProps,
  };
}

test("ActionButton synchronous, close-argument, thrown and repeated click behavior uses the original state", () => {
  const missing = actionPair(() => undefined);
  missing.click();
  missing.click();
  assert.deepEqual(missing.actual, [["close"]]);
  for (const result of [undefined, null, false, true, 0, "value"]) {
    const pair = actionPair((log) => () => {
      log.push("action");
      return result;
    });
    pair.click({ event: 0 });
    pair.click({ event: 1 });
    assert.deepEqual(pair.actual, ["action", ["close"]]);
  }
  for (const explicit of [false, true]) {
    const pair = actionPair((log) => (close) => {
      log.push("action");
      if (explicit) close("typed");
      return undefined;
    });
    pair.click();
    pair.click();
    assert.equal(pair.state.clicked, false);
    assert.deepEqual(
      pair.actual,
      explicit
        ? ["action", ["close", "typed"], "action", ["close", "typed"]]
        : ["action", "action"],
    );
  }
  const pair = actionPair(() => () => {
    throw Error("local-error");
  });
  assert.throws(() => pair.oracle.action(pair.originalProps).props.onClick(), /local-error/);
  assert.throws(() => adapted.nativeActionClick(pair.state, pair.props), /local-error/);
  assert.equal(pair.state.clicked, true);
  assert.deepEqual(pair.state, pair.oracle.state());
});

test("ActionButton Promise success, failure, silent mode and Button overrides match original callbacks", async () => {
  for (const arity of [0, 1])
    for (const outcome of ["resolve", "reject"])
      for (const silent of [false, true]) {
        const deferred = [];
        const pair = actionPair(
          (log) => {
            // biome-ignore lint/suspicious/noThenProperty: Manually settle the original thenable callbacks.
            const pending = { then: (...callbacks) => deferred.push(callbacks) };
            if (arity)
              return (_close) => {
                log.push("action");
                return pending;
              };
            return () => {
              log.push("action");
              return pending;
            };
          },
          { isSilent: () => silent },
        );
        pair.click();
        assert.equal(pair.state.loading, true);
        assert.equal(pair.state.clicked, arity === 0);
        const results = deferred.map((callbacks) =>
          outcome === "resolve" ? callbacks[0]("payload", 0) : callbacks[1](Error("http-error")),
        );
        if (outcome === "reject" && !silent)
          for (const result of results) await assert.rejects(result, /http-error/);
        assert.deepEqual(pair.state, pair.oracle.state());
        assert.equal(pair.state.loading, false);
        assert.equal(pair.state.clicked, false);
        assert.deepEqual(pair.actual, pair.expected);
        assert.equal(
          pair.actual.some((item) => Array.isArray(item) && item[0] === "close"),
          outcome === "resolve",
        );
      }
  const calls = [],
    override = (event) => calls.push(event),
    props = { type: "primary", buttonProps: { type: "dashed", loading: false, onClick: override } },
    oracle = original(),
    actual = adapted.nativeActionButton({ clicked: false, loading: true }, props),
    expected = oracle.action(props, true);
  assert.equal(actual.type, "Button");
  assert.notEqual(actual.props.onClick, override);
  actual.props.onClick("test");
  expected.props.onClick("test");
  assert.deepEqual(calls, ["test", "test"]);
  assert.equal(actual.props.loading, false);
  assert.equal(actual.props.type, expected.props.type);
});

test("Confirm buttons retain close, onConfirm, onClose order and cancellation presence", () => {
  for (const kind of ["ok", "cancel"]) {
    const expected = [],
      actual = [],
      oracle = original(),
      context = (log) => ({
        mergedOkCancel: true,
        rootPrefixCls: "ant",
        close: (...args) => log.push(["close", ...args]),
        onConfirm: (value) => log.push(["confirm", value]),
        onClose: () => log.push(["closable"]),
      }),
      expectedNode = oracle.button(kind, context(expected)),
      actualNode = adapted.nativeConfirmButton(kind, context(actual));
    expectedNode.props.close("data", 0);
    actualNode.props.close("data", 0);
    assert.deepEqual(actual, expected);
    assert.deepEqual(actual, [["close", "data", 0], ["confirm", kind === "ok"], ["closable"]]);
  }
  assert.equal(adapted.nativeConfirmButton("cancel", { mergedOkCancel: false }), null);
});

test("method SSR is lossless and consumes the same flat Modal, content and Button plan", async () => {
  const bundle = await build({
      absWorkingDir: root,
      entryPoints: ["components/modal/method-ssr.ts"],
      bundle: true,
      format: "iife",
      globalName: "Method",
      target: "es2020",
      write: false,
    }),
    prepare = runInNewContext(
      `${bundle.outputFiles[0].text};input=>Method.prepare(JSON.parse(input))`,
    ),
    result = prepare(
      JSON.stringify({
        config: {
          kind: "object",
          object: {
            fields: {
              type: { kind: "string", scalar: "confirm" },
              title: { kind: "number", number: "-0" },
              icon: { kind: "null" },
              okText: { kind: "undefined" },
            },
          },
        },
      }),
    );
  assert.equal(result.modal.object.fields.width.number, "416");
  assert.equal(result.modal.object.fields.title.number, "-0");
  assert.equal(result.content.object.fields.hasIcon.scalar, false);
  assert.equal(result.content.object.fields.hasTitle.scalar, true);
  assert.equal(result.content.object.fields.icon.kind, "null");
  assert.equal(result.content.object.fields.okText.scalar, "OK");
  assert.equal(Object.hasOwn(result.content.object.fields, "element"), false);
  assert.equal(result.buttons.object.fields.ok.object.fields.type.scalar, "primary");
});
