import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { build } from "esbuild";

const names = [
    "HTMLElement",
    "HTMLInputElement",
    "HTMLTextAreaElement",
    "HTMLSpanElement",
    "document",
    "window",
  ],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
let api;
// Minimal native-operation boundary. All admission, FocusOptions, selection and
// rollback logic execute the production module, not a second implementation.
class Element {
  constructor(id = "", parent = null) {
    this.id = id;
    this.parentElement = parent;
    this.parentNode = parent;
    this.dataset = {};
    this.children = [];
    this.scrollLeft = 0;
    this.scrollTop = 0;
    this.isConnected = true;
    if (parent) parent.children.push(this);
  }
  contains(node) {
    for (let current = node; current; current = current.parentElement)
      if (current === this) return true;
    return false;
  }
  closest(selector) {
    for (let current = this; current; current = current.parentElement) {
      if (
        selector === '[data-antgo-component="input"]' &&
        current.dataset.antgoComponent === "input"
      )
        return current;
      if (selector === "[data-antgo-component]" && current.dataset.antgoComponent) return current;
    }
    return null;
  }
  focus(options) {
    this.focusOptions = options;
    document.activeElement = this;
  }
  blur() {
    if (document.activeElement === this) document.activeElement = null;
  }
}
class Input extends Element {
  constructor(id, parent) {
    super(id, parent);
    this.value = "number draft";
    this.type = "text";
    this.selectionStart = 1;
    this.selectionEnd = 4;
    this.selectionDirection = "backward";
  }
  setSelectionRange(start, end, direction = "none") {
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selectionDirection = direction;
  }
  select() {
    this.focus();
    this.setSelectionRange(0, this.value.length);
  }
}
class TextArea extends Input {}
class Span extends Element {}
before(async () => {
  Object.assign(globalThis, {
    HTMLElement: Element,
    HTMLInputElement: Input,
    HTMLTextAreaElement: TextArea,
    HTMLSpanElement: Span,
    document: {
      activeElement: null,
      getElementById() {
        throw Error("registration must not look up IDs");
      },
    },
    window: { scrollX: 0, scrollY: 0, scrollTo() {} },
  });
  const output = await build({
    entryPoints: [
      new URL("../../internal/browser/shared/input-control.ts", import.meta.url).pathname,
    ],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});
function registered() {
  const root = new Element("number-root"),
    input = new Input("number", root);
  root.dataset.antgoComponent = "inputnumber";
  return { root, input, dispose: api.registerInputControl(root, input) };
}

test("registered composite Ref uses existing focus, cursor, selection, blur and rollback", () => {
  const { root, input, dispose } = registered();
  let explicit = 0;
  const focus = api.prepareInputControl(
    input,
    { action: "focus", focus: { cursor: "end", preventScroll: true } },
    () => explicit++,
  );
  focus.commit();
  assert.equal(document.activeElement, input);
  assert.deepEqual(input.focusOptions, { preventScroll: true });
  assert.equal(input.selectionStart, input.value.length);
  assert.equal(explicit, 1);
  focus.rollback();
  assert.equal(document.activeElement, null);
  assert.equal(input.selectionStart, 1);
  assert.equal(input.selectionEnd, 4);
  assert.equal(input.selectionDirection, "backward");
  const selection = api.prepareInputControl(
    input,
    { action: "selection", selection: { start: 2, end: 5, direction: "forward" } },
    () => explicit++,
  );
  selection.commit();
  assert.equal(explicit, 1);
  assert.equal(input.selectionStart, 2);
  selection.rollback();
  assert.equal(input.selectionStart, 1);
  const select = api.prepareInputControl(input, { action: "select" }, () => explicit++);
  select.commit();
  assert.equal(input.selectionEnd, input.value.length);
  api.prepareInputControl(input, { action: "blur" }, () => explicit++).commit();
  assert.equal(document.activeElement, null);
  assert.equal(root.dataset.antgoComponent, "inputnumber");
  dispose();
});
test("same-ID replacement and stale cleanup cannot transfer a registration or a prepared action", () => {
  document.activeElement = null;
  const { root, input, dispose } = registered(),
    replacement = new Input(input.id, root);
  assert.throws(
    () => api.prepareInputControl(replacement, { action: "focus" }, () => {}),
    /owner mismatch/,
  );
  const old = api.prepareInputControl(input, { action: "focus" }, () => {});
  dispose();
  const next = api.registerInputControl(root, input);
  dispose();
  assert.throws(() => old.commit(), /registered control owner mismatch/);
  api.prepareInputControl(input, { action: "focus" }, () => {}).commit();
  assert.equal(document.activeElement, input);
  next();
  input.blur();
});
test("unregistered Input bare, affix and textarea topology stays unchanged", () => {
  for (const shape of ["bare", "affix", "textarea"]) {
    const root =
      shape === "affix"
        ? new Span("legacy-root")
        : shape === "textarea"
          ? new TextArea("legacy")
          : new Input("legacy");
    const target = shape === "affix" ? new Input("legacy", root) : root;
    root.dataset.antgoComponent = "input";
    root.dataset.antgoInputAffix = String(shape === "affix");
    assert.equal(api.inputElement(root), target);
    api
      .prepareInputControl(
        target,
        { action: "focus", focus: { cursor: "all", preventScroll: false } },
        () => {},
      )
      .commit();
    assert.equal(document.activeElement, target);
    assert.equal(target.selectionStart, 0);
    assert.equal(target.selectionEnd, target.value.length);
    target.blur();
  }
  const invalid = new Span("bad-root"),
    target = new Input("bad", invalid);
  invalid.dataset.antgoComponent = "input";
  invalid.dataset.antgoInputAffix = "false";
  assert.throws(
    () => api.prepareInputControl(target, { action: "focus" }, () => {}),
    /affix identity/,
  );
});
test("custom affix accepts its real combobox owner while rejecting detached or forged identity", () => {
  const owner = new Element("combo-root"),
    root = new Span("combo-root-custom-input-root", owner),
    target = new Input("child-id", root);
  owner.dataset.antgoComponent = "selectbox";
  owner.dataset.antgoSelectCombobox = "true";
  root.dataset.antgoComponent = "input";
  root.dataset.antgoInputAffix = "true";
  target.dataset.antgoComboboxOwner = owner.id;
  target.dataset.antgoComboboxInput = "true";
  assert.equal(api.inputElement(root), target);
  api.prepareInputControl(target, { action: "focus" }, () => {}).commit();
  assert.equal(document.activeElement, target);
  root.parentElement = null;
  assert.throws(() => api.inputElement(root), /affix identity/);
  root.parentElement = owner;
  owner.dataset.antgoSelectCombobox = "false";
  assert.throws(() => api.inputElement(root), /affix identity/);
  owner.dataset.antgoSelectCombobox = "true";
  target.dataset.antgoComboboxOwner = "foreign";
  assert.throws(() => api.inputElement(root), /affix identity/);
  target.blur();
});

test("registration rejects foreign, duplicate and moved controls without an Input disguise", () => {
  const root = new Element("owner"),
    foreign = new Input("foreign");
  assert.throws(() => api.registerInputControl(root, foreign), /belong to its actual owner/);
  const input = new Input("field", root),
    dispose = api.registerInputControl(root, input);
  assert.throws(() => api.registerInputControl(root, input), /duplicate control owner/);
  const ancestor = new Element("ancestor");
  root.parentElement = ancestor;
  assert.throws(() => api.registerInputControl(ancestor, input), /duplicate control target/);
  input.parentElement = ancestor;
  assert.throws(
    () => api.prepareInputControl(input, { action: "select" }, () => {}),
    /registered control owner mismatch/,
  );
  dispose();
  assert.throws(
    () => api.registerInputControl(root, new Element("not-input", root)),
    /belong to its actual owner/,
  );
});
