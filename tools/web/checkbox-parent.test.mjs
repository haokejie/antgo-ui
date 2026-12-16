import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

class Element {
  constructor(id = "checkbox") {
    this.id = id;
    this.dataset = { antgoComponent: "checkbox" };
    this.input = new Input();
    this.group = false;
  }
  hasAttribute(name) {
    return name === "data-antgo-checkbox-group" && this.group;
  }
  querySelector() {
    return this.input;
  }
}
class Input {
  type = "checkbox";
}
let directory, bridge;
const names = ["HTMLElement", "HTMLInputElement"],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
before(async () => {
  Object.assign(globalThis, { HTMLElement: Element, HTMLInputElement: Input });
  directory = await mkdtemp(path.join(tmpdir(), "antgo-checkbox-parent-"));
  const output = path.join(directory, "bridge.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/checkbox-parent.ts", import.meta.url).pathname,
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
test("Checkbox parent reads its real owner for both mount orders and keeps row change optional", () => {
  for (const parentFirst of [true, false]) {
    const root = new Element(),
      observed = [];
    let checked = false,
      indeterminate = true,
      disabled = false,
      parent,
      stop;
    const register = () =>
      bridge.registerCheckboxParent(root, {
        checked: () => checked,
        indeterminate: () => indeterminate,
        disabled: () => disabled,
      });
    const observe = () =>
      bridge.observeCheckboxParent(root, () => observed.push(bridge.readCheckboxParent(root)));
    if (parentFirst) {
      parent = register();
      stop = observe();
    } else {
      stop = observe();
      parent = register();
    }
    assert.deepEqual(observed, [{ checked: false, indeterminate: true, disabled: false }]);
    checked = true;
    indeterminate = false;
    disabled = true;
    parent.sync();
    assert.deepEqual(observed.at(-1), { checked: true, indeterminate: false, disabled: true });
    bridge.notifyCheckboxParentChange(root, false);
    assert.equal(checked, true, "a row without a callback stays owned by its li click");
    parent.dispose();
    stop();
    assert.equal(bridge.readCheckboxParent(root), undefined);
  }
});
test("Header proposals notify once without caching state, and old cleanup cannot release a successor", () => {
  const root = new Element(),
    changes = [];
  let checked = false;
  const first = bridge.registerCheckboxParent(root, {
    checked: () => checked,
    indeterminate: () => false,
    disabled: () => false,
    change: (next) => changes.push(next),
  });
  bridge.notifyCheckboxParentChange(root, true);
  assert.deepEqual(changes, [true]);
  assert.equal(bridge.readCheckboxParent(root).checked, false);
  first.dispose();
  checked = true;
  const next = bridge.registerCheckboxParent(root, {
    checked: () => checked,
    indeterminate: () => false,
    disabled: () => false,
  });
  first.dispose();
  assert.equal(bridge.readCheckboxParent(root).checked, true);
  assert.throws(() => first.sync(), /disposed/);
  next.dispose();
});
test("Checkbox parent rejects duplicate ownership, replaced native inputs and invalid getters without swallowing errors", () => {
  const root = new Element(),
    parent = { checked: () => false, indeterminate: () => false, disabled: () => false };
  const registration = bridge.registerCheckboxParent(root, parent);
  assert.throws(() => bridge.registerCheckboxParent(root, parent), /duplicate/);
  root.input = new Input();
  assert.throws(() => registration.sync(), /identity changed/);
  registration.dispose();
  const invalid = new Element();
  invalid.group = true;
  assert.throws(() => bridge.registerCheckboxParent(invalid, parent), /standalone/);
  const value = new Element();
  const bad = bridge.registerCheckboxParent(value, { ...parent, checked: () => "false" });
  assert.throws(() => bridge.readCheckboxParent(value), /must be boolean/);
  bad.dispose();
  const throwing = new Element();
  const stop = bridge.observeCheckboxParent(throwing, () => {
    throw Error("owner failed");
  });
  assert.throws(() => bridge.registerCheckboxParent(throwing, parent), /owner failed/);
  assert.equal(bridge.readCheckboxParent(throwing), undefined);
  stop();
});
