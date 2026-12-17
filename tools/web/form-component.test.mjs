import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";

const require = createRequire(import.meta.url),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  rc = path.dirname(require.resolve("@rc-component/form/package.json"));
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/form/package.json").version, "1.8.6");

function originalForm(props, events = []) {
  const field = require(path.join(rc, "lib/FieldContext.js")),
    listContext = require(path.join(rc, "lib/ListContext.js")).default,
    formContext = require(path.join(rc, "lib/FormContext.js")).default,
    noop = () => {},
    instance = {
      submit: () => events.push("submit"),
      resetFields: () => events.push("resetFields"),
      getInternalHooks(mark) {
        assert.equal(mark, field.HOOK_MARK);
        return {
          useSubscribe: noop,
          setInitialValues: noop,
          setCallbacks: noop,
          setValidateMessages: noop,
          setPreserve: noop,
          destroyForm: noop,
        };
      },
    },
    parent = { registerForm: noop, unregisterForm: noop },
    filename = path.join(rc, "lib/Form.js"),
    mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  // Only the store capability is supplied. The wrapper, providers, imperative
  // handle and event handlers execute the unmodified locked Form module.
  mod.require = (name) => {
    if (name === "react")
      return {
        ...React,
        useRef: (current) => ({ current }),
        useMemo: (fn) => fn(),
        useContext(context) {
          assert.equal(context, formContext);
          return parent;
        },
        useEffect: noop,
        useImperativeHandle: (ref, create) => {
          ref.current = create();
        },
      };
    if (name === "./hooks/useForm")
      return {
        __esModule: true,
        default: (supplied) => {
          assert.equal(supplied, instance);
          return [instance];
        },
      };
    return require(require.resolve(name, { paths: [path.dirname(filename)] }));
  };
  mod._compile(readFileSync(filename, "utf8"), filename);
  const ref = { current: null },
    node = mod.exports.default({ ...props, form: instance }, ref);
  return { node, ref, instance, fieldContext: field.default, listContext };
}

test("component=false returns only the original providers and children without a native element", () => {
  const child = React.createElement("span", null, "content"),
    { node, ref, instance, fieldContext, listContext } = originalForm({
      component: false,
      children: child,
      id: "discarded-root",
      className: "discarded-class",
    });
  assert.equal(node.type, listContext.Provider);
  assert.equal(node.props.value, null);
  assert.equal(node.props.children.type, fieldContext.Provider);
  assert.equal(node.props.children.props.value.submit, instance.submit);
  assert.equal(node.props.children.props.value.validateTrigger, "onChange");
  assert.equal(node.props.children.props.children, child);
  assert.equal(renderToStaticMarkup(node), "<span>content</span>");
  assert.equal(ref.current.submit, instance.submit);
  assert.equal(Object.hasOwn(ref.current, "nativeElement"), true);
  assert.equal(ref.current.nativeElement, null);
});

test("a custom root preserves the original submit and reset handler order", () => {
  const events = [],
    submit = {
      preventDefault: () => events.push("preventDefault"),
      stopPropagation: () => events.push("stopPropagation"),
    },
    reset = { ...submit },
    { node } = originalForm(
      {
        component: "section",
        id: "custom-root",
        onSubmit: () => events.push("unexpected supplied submit"),
        onReset: (event) => {
          assert.equal(event, reset);
          events.push("onReset");
        },
      },
      events,
    );
  assert.equal(node.type, "section");
  assert.equal(node.props.id, "custom-root");
  node.props.onSubmit(submit);
  assert.deepEqual(events, ["preventDefault", "stopPropagation", "submit"]);
  events.length = 0;
  node.props.onReset(reset);
  assert.deepEqual(events, ["preventDefault", "resetFields", "onReset"]);
});

function NoStyleProbe({ contexts, notice, observe }) {
  const current = {
    input: React.useContext(contexts.FormItemInputContext),
    noStyle: React.useContext(contexts.NoStyleItemContext),
    form: React.useContext(contexts.FormContext),
  };
  current.noStyle(notice);
  observe(current);
  return null;
}

test("Form NoFormStyle status removes exactly three fields while preserving surrounding contexts", () => {
  const {
      NoFormStyle,
      FormItemInputContext,
      NoStyleItemContext,
      FormContext,
    } = require("antd/lib/form/context.js"),
    errors = [React.createElement("b", { key: "error" }, "error")],
    warnings = ["warning"],
    name = ["users", 0],
    input = {
      status: "error",
      hasFeedback: true,
      feedbackIcon: React.createElement("i"),
      isFormItemInput: true,
      errors,
      warnings,
      name,
    },
    form = { name: "outer", itemRef: () => {} },
    notifications = [],
    notifier = (...args) => notifications.push(args),
    notice = { name, errors, warnings };
  let observed;
  const tree = React.createElement(
    FormContext.Provider,
    { value: form },
    React.createElement(
      NoStyleItemContext.Provider,
      { value: notifier },
      React.createElement(
        FormItemInputContext.Provider,
        { value: input },
        React.createElement(
          NoFormStyle,
          { status: true },
          React.createElement(NoStyleProbe, {
            contexts: { FormItemInputContext, NoStyleItemContext, FormContext },
            notice,
            observe(value) {
              observed = value;
            },
          }),
        ),
      ),
    ),
  );
  assert.equal(renderToStaticMarkup(tree), "");
  assert.notEqual(observed.input, input);
  assert.deepEqual(Object.keys(observed.input).sort(), [
    "errors",
    "isFormItemInput",
    "name",
    "warnings",
  ]);
  assert.equal(observed.input.isFormItemInput, true);
  assert.equal(observed.input.errors, errors);
  assert.equal(observed.input.warnings, warnings);
  assert.equal(observed.input.name, name);
  assert.equal(observed.form, form);
  assert.equal(observed.noStyle, notifier);
  assert.deepEqual(notifications, [[notice]]);
  assert.equal(input.status, "error");
  assert.equal(input.hasFeedback, true);
  assert.ok(input.feedbackIcon);
});
