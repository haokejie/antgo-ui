import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const names = ["HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSpanElement"],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
let directory, bridge;
class Element {
  constructor(id = "", parent = null) {
    this.id = id;
    this.parentElement = parent;
    this.children = [];
    this.dataset = {};
    if (parent) parent.children.push(this);
  }
}
class Input extends Element {}
class TextArea extends Element {}
class Span extends Element {}
function root(shape = "textarea", id = "input") {
  const source =
    shape === "affix"
      ? new Span(`${id}-root`)
      : shape === "textarea"
        ? new TextArea(id)
        : new Input(id);
  source.dataset.antgoComponent = "input";
  source.dataset.antgoInputAffix = String(shape === "affix");
  if (shape === "affix") new TextArea(id, source);
  return source;
}
before(async () => {
  Object.assign(globalThis, {
    HTMLElement: Element,
    HTMLInputElement: Input,
    HTMLTextAreaElement: TextArea,
    HTMLSpanElement: Span,
  });
  directory = await mkdtemp(path.join(tmpdir(), "antgo-input-parent-"));
  const output = path.join(directory, "parent.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/input-parent.ts", import.meta.url).pathname,
    ],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
  });
  bridge = await import(pathToFileURL(output).href);
});
after(async () => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("custom input capabilities preserve child value declarations and read live disabled state", () => {
  const source = root("affix"),
    calls = [];
  let disabled;
  const parent = bridge.registerInputParent(source, {
    value: () => "parent",
    childValue: true,
    afterChange: true,
    disabled: () => disabled,
    change: (...args) => calls.push(args),
  });
  assert.deepEqual(bridge.readInputParentValue(source), {
    value: "parent",
    childValue: true,
    afterChange: true,
  });
  assert.equal(bridge.readInputParentDisabled(source), undefined);
  disabled = false;
  assert.equal(bridge.readInputParentDisabled(source), false);
  disabled = true;
  assert.equal(bridge.readInputParentDisabled(source), true);
  bridge.notifyInputParentChange(source, "next");
  bridge.notifyInputParentChange(source, "composition", true);
  assert.deepEqual(calls, [["next"], ["composition", true]]);
  disabled = "invalid";
  assert.throws(() => bridge.readInputParentDisabled(source), /parent disabled/);
  parent.dispose();
  assert.equal(bridge.readInputParentDisabled(source), undefined);
});

test("Input parent supports both mount orders and preserves empty/undefined getter presence without caching", () => {
  for (const parentFirst of [true, false]) {
    const source = root(),
      seen = [],
      changes = [];
    let value,
      reads = 0,
      parent,
      stop;
    const register = () =>
        bridge.registerInputParent(source, {
          value: () => {
            reads++;
            return value;
          },
          change: (next) => changes.push(next),
        }),
      observe = () =>
        bridge.observeInputParent(source, () => seen.push(bridge.readInputParentValue(source)));
    if (parentFirst) {
      parent = register();
      assert.equal(reads, 0);
      stop = observe();
    } else {
      stop = observe();
      parent = register();
    }
    assert.deepEqual(seen, [{ value: undefined }]);
    value = "";
    parent.sync();
    assert.deepEqual(seen.at(-1), { value: "" });
    value = "live";
    assert.deepEqual(bridge.readInputParentValue(source), { value: "live" });
    assert.equal(reads, 3);
    bridge.notifyInputParentChange(source, "typed");
    assert.deepEqual(changes, ["typed"]);
    assert.equal(value, "live", "bridge does not save the callback value");
    parent.dispose();
    stop();
    assert.equal(bridge.readInputParentValue(source), undefined);
  }
});

test("Input parent uses actual bare/affix controller identity and isolates same-ID nodes and stale cleanup", () => {
  for (const shape of ["input", "textarea", "affix"]) {
    const source = root(shape),
      sameID = root(shape),
      seen = [];
    const old = bridge.registerInputParent(source, { value: () => "old", change: () => {} }),
      stop = bridge.observeInputParent(source, () =>
        seen.push(bridge.readInputParentValue(source)),
      );
    assert.equal(bridge.readInputParentValue(sameID), undefined);
    assert.throws(
      () => bridge.registerInputParent(source, { value: () => "duplicate", change: () => {} }),
      /duplicate/,
    );
    assert.throws(() => bridge.observeInputParent(source, () => {}), /duplicate/);
    if (shape === "affix")
      assert.throws(
        () =>
          bridge.registerInputParent(source.children[0], {
            value: () => "inner",
            change: () => {},
          }),
        /controller root/,
      );
    old.dispose();
    stop();
    const next = bridge.registerInputParent(source, { value: () => "next", change: () => {} }),
      end = bridge.observeInputParent(source, () => seen.push(bridge.readInputParentValue(source)));
    old.dispose();
    stop();
    next.sync();
    assert.equal(seen.length, 3);
    assert.throws(() => old.sync(), /disposed/);
    assert.deepEqual(bridge.readInputParentValue(source), { value: "next" });
    end();
    next.dispose();
  }
});

test("Input parent rejects foreign/mutated controller topology and invalid scalar capabilities", () => {
  const foreign = root();
  foreign.dataset.antgoComponent = "inputnumber";
  assert.throws(
    () => bridge.registerInputParent(foreign, { value: () => "", change: () => {} }),
    /controller root/,
  );
  const source = root("affix"),
    parent = bridge.registerInputParent(source, { value: () => 42, change: () => {} });
  assert.throws(() => bridge.readInputParentValue(source), /string or undefined/);
  assert.throws(() => bridge.notifyInputParentChange(source, 42), /change must be string/);
  const original = source.children[0];
  source.children = [new TextArea(original.id, source)];
  assert.throws(() => parent.sync(), /identity changed/);
  source.children = [original];
  source.id = "renamed";
  assert.throws(() => bridge.readInputParentValue(source), /identity/);
  parent.dispose();
  assert.throws(
    () => bridge.registerInputParent(root(), { value: "cached", change: () => {} }),
    /invalid parent capability/,
  );
});

test("Input parent propagates getter/change/controller errors and removes only failed registrations", () => {
  const source = root(),
    failure = new Error("controller rejected");
  const stop = bridge.observeInputParent(source, () => {
    throw failure;
  });
  assert.throws(
    () => bridge.registerInputParent(source, { value: () => "", change: () => {} }),
    (error) => error === failure,
  );
  assert.equal(bridge.readInputParentValue(source), undefined);
  stop();
  let fail = true,
    value = "before";
  const parent = bridge.registerInputParent(source, {
    value: () => {
      if (fail) throw failure;
      return value;
    },
    change: () => {
      throw failure;
    },
  });
  assert.throws(
    () => bridge.readInputParentValue(source),
    (error) => error === failure,
  );
  assert.throws(
    () => bridge.notifyInputParentChange(source, "next"),
    (error) => error === failure,
  );
  assert.throws(
    () =>
      bridge.observeInputParent(source, () => {
        throw failure;
      }),
    (error) => error === failure,
  );
  fail = false;
  const end = bridge.observeInputParent(source, () => bridge.readInputParentValue(source));
  fail = true;
  assert.throws(
    () => parent.sync(),
    (error) => error === failure,
  );
  fail = false;
  value = "after";
  parent.sync();
  assert.deepEqual(bridge.readInputParentValue(source), { value: "after" });
  end();
  parent.dispose();
});
