import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { build } from "esbuild";

let api;
const original = Object.getOwnPropertyDescriptor(globalThis, "HTMLDivElement");
class Group {
  constructor(id = "mode") {
    this.id = id;
    this.dataset = { antgoComponent: "radio", antgoRadioKind: "group" };
  }
}
before(async () => {
  globalThis.HTMLDivElement = Group;
  const output = await build({
    entryPoints: [
      new URL("../../internal/browser/shared/radio-group-parent.ts", import.meta.url).pathname,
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
  if (original) Object.defineProperty(globalThis, "HTMLDivElement", original);
  else delete globalThis.HTMLDivElement;
});

test("Radio.Group parent reads one live value in both mount orders", () => {
  for (const parentFirst of [true, false]) {
    const root = new Group(),
      seen = [];
    let value = "month",
      parent,
      stop;
    const register = () =>
      api.registerRadioGroupParent(root, {
        value: () => value,
        change: (next) => {
          value = next;
        },
      });
    const observe = () =>
      api.observeRadioGroupParent(root, () => seen.push(api.readRadioGroupParentValue(root).value));
    if (parentFirst) {
      parent = register();
      stop = observe();
    } else {
      stop = observe();
      parent = register();
    }
    api.notifyRadioGroupParentChange(root, "year");
    parent.sync();
    assert.deepEqual(seen, ["month", "year"]);
    value = undefined;
    parent.sync();
    assert.deepEqual(api.readRadioGroupParentValue(root), { value: undefined });
    stop();
    parent.dispose();
    assert.equal(api.readRadioGroupParentValue(root), undefined);
  }
});

test("Radio.Group rejects wrong owners and stale cleanup preserves a replacement", () => {
  const root = new Group(),
    parent = { value: () => "month", change: () => {} };
  for (const bad of [{ id: "mode", dataset: root.dataset }, new Group("")])
    assert.throws(() => api.registerRadioGroupParent(bad, parent), /actual Group root/);
  const old = api.registerRadioGroupParent(root, parent),
    stop = api.observeRadioGroupParent(root, () => {});
  assert.throws(() => api.registerRadioGroupParent(root, parent), /duplicate/);
  old.dispose();
  stop();
  const next = api.registerRadioGroupParent(root, parent);
  old.dispose();
  stop();
  next.sync();
  assert.throws(() => old.sync(), /disposed/);
  root.dataset.antgoRadioKind = "item";
  assert.throws(() => next.sync(), /actual Group root/);
  next.dispose();
});

test("Radio.Group failed registration unwinds and callback errors propagate", () => {
  const root = new Group(),
    failure = new Error("paint");
  let fail = true;
  const stop = api.observeRadioGroupParent(root, () => {
    if (fail) throw failure;
  });
  const parent = {
    value: () => "month",
    change: () => {
      throw failure;
    },
  };
  assert.throws(
    () => api.registerRadioGroupParent(root, parent),
    (e) => e === failure,
  );
  assert.equal(api.hasRadioGroupParent(root), false);
  fail = false;
  const active = api.registerRadioGroupParent(root, parent);
  assert.throws(
    () => api.notifyRadioGroupParentChange(root, "year"),
    (e) => e === failure,
  );
  stop();
  active.dispose();
});
