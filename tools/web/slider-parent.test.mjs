import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, bridge, logic;
const original = Object.getOwnPropertyDescriptor(globalThis, "HTMLElement");
class Element {
  constructor() {
    this.id = "slider";
    this.dataset = { antgoComponent: "slider" };
  }
}
before(async () => {
  globalThis.HTMLElement = Element;
  directory = await mkdtemp(path.join(os.tmpdir(), "antgo-slider-parent-"));
  for (const [name, input] of [
    ["bridge", "../../internal/browser/shared/slider-parent.ts"],
    ["logic", "../../components/slider/logic.ts"],
  ]) {
    const output = path.join(directory, `${name}.mjs`);
    await build({
      entryPoints: [new URL(input, import.meta.url).pathname],
      outfile: output,
      bundle: true,
      platform: "node",
      format: "esm",
      nodePaths: [new URL("./node_modules", import.meta.url).pathname],
    });
    const module = await import(pathToFileURL(output).href);
    if (name === "bridge") bridge = module;
    else logic = module;
  }
});
after(async () => {
  if (original) Object.defineProperty(globalThis, "HTMLElement", original);
  else delete globalThis.HTMLElement;
  if (directory) await rm(directory, { recursive: true, force: true });
});
test("Slider parent reads live values for both mount orders and retains no second value", () => {
  for (const parentFirst of [true, false]) {
    const root = new Element(),
      seen = [];
    let value = [10, 40];
    const parent = () => bridge.registerSliderParent(root, { value: () => value });
    const child = () =>
      bridge.observeSliderParent(root, () => seen.push(bridge.readSliderParentValue(root)?.value));
    let registered, stop;
    if (parentFirst) {
      registered = parent();
      stop = child();
    } else {
      stop = child();
      registered = parent();
    }
    assert.equal(seen[0], value);
    value = [20, 70];
    registered.sync();
    assert.equal(seen[1], value);
    value = undefined;
    registered.sync();
    assert.deepEqual(bridge.readSliderParentValue(root), { value: undefined });
    registered.dispose();
    stop();
    assert.equal(bridge.readSliderParentValue(root), undefined);
  }
});
test("Slider parent cleans failed mount and rejects malformed values", () => {
  const root = new Element(),
    failure = Error("child rejected");
  const stop = bridge.observeSliderParent(root, () => {
    throw failure;
  });
  assert.throws(
    () => bridge.registerSliderParent(root, { value: () => [0, 100] }),
    (error) => error === failure,
  );
  assert.equal(bridge.readSliderParent(root), undefined);
  stop();
  const parent = bridge.registerSliderParent(root, { value: () => [NaN] });
  assert.throws(() => bridge.readSliderParentValue(root), /invalid parent value/);
  parent.dispose();
});
test("Slider source drag callback exposes unfiltered cache and remove index without changing ordinary events", () => {
  const empty = (part) => ({ part, properties: {} }),
    options = {
      min: 0,
      max: 100,
      step: 1,
      range: true,
      editable: true,
      draggableTrack: false,
      minCount: 2,
      disabled: false,
      allowCross: true,
      included: true,
      track: false,
      pushable: false,
      vertical: false,
      reverse: false,
      dots: false,
      marks: [],
      handleStyles: [],
      trackStyles: [],
      railStyle: empty("rail"),
      dotStyles: [],
      ariaValueText: [],
      ariaValueTextSingle: false,
    };
  const infos = [],
    state = logic.createSliderState(options, undefined, [0, 50, 100], {
      dragChange: (info) => infos.push(info),
    }),
    ordinary = logic.createSliderState(options, undefined, [0, 50, 100]);
  assert.deepEqual(state.start(1), ordinary.start(1));
  assert.deepEqual(state.move(10, 131, 100, 100), ordinary.move(10, 131, 100, 100));
  assert.deepEqual(infos[0], {
    rawValues: [0, 60, 100],
    deleteIndex: 1,
    draggingIndex: 1,
    draggingValue: 60,
  });
  assert.deepEqual(state.raw(), [0, 100]);
  assert.deepEqual(state.end(), ordinary.end());
});
