import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
assert.equal(require("@rc-component/slider/package.json").version, "1.2.2");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Native = require("@rc-component/slider").default;
const useOffset = require("@rc-component/slider/lib/hooks/useOffset").default;
const useDisabled = require("@rc-component/slider/lib/hooks/useDisabled").default;
const directory = await mkdtemp(path.join(os.tmpdir(), "antgo-slider-"));
const outfile = path.join(directory, "logic.mjs");
await build({
  absWorkingDir: root,
  entryPoints: ["components/slider/logic.ts"],
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  nodePaths: [path.join(root, "tools/web/node_modules")],
});
const candidate = await import(pathToFileURL(outfile).href);
process.on("exit", () => {
  void rm(directory, { recursive: true, force: true });
});
const empty = (part = "") => ({ part, properties: {} });
const options = (props = {}) => ({
  min: 0,
  max: 100,
  step: 1,
  range: false,
  editable: false,
  draggableTrack: false,
  minCount: 0,
  disabled: false,
  allowCross: true,
  included: true,
  track: true,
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
  ...props,
});
const attrs = (tag) =>
  Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const tags = (html, part) =>
  [...html.matchAll(/<(?:div|span)\b[^>]*>/g)]
    .map((m) => attrs(m[0]))
    .filter((a) => (a.class ?? "").split(/\s+/).includes(part));
const sem = { key: "normal", classNames: {}, styles: [] };

function OffsetProbe({ o, write }) {
  const [isDisabled] = useDisabled(o.disabled);
  write(useOffset(o.min, o.max, o.step, o.marks, o.allowCross, o.pushable, isDisabled));
  return null;
}

test("Slider初值、方向、marks与dots对照真实rc-slider SSR", () => {
  for (const props of [
    {},
    { min: -3, max: 9, step: 0.4, value: 3.31 },
    { range: true },
    { value: null },
    { range: true, value: [] },
    { range: true, value: [70, 20] },
    { range: true, value: [33, 66], count: 3 },
    { range: true, value: [30, 70], disabled: [true, false] },
    { reverse: true, value: 25 },
    { vertical: true, reverse: true, value: 25 },
    { min: -1, max: 2, step: 0.5, dots: true, value: 1 },
    { step: null, marks: { 0: "zero", 17: "odd", 100: 0 }, value: 20 },
    { range: true, value: [20, 80], included: false },
    { value: 70, startPoint: 30 },
  ]) {
    const o = options({
      ...props,
      range: !!props.range,
      marks: Object.entries(props.marks ?? {}).map(([value, label]) => ({
        value: Number(value),
        label,
        style: empty(),
      })),
    });
    const state = candidate.createSliderState(o, props.value, props.defaultValue);
    const view = candidate.layout("slider", o, state.raw(), sem, o.disabled);
    const html = renderToStaticMarkup(React.createElement(Native, props));
    const handles = tags(html, "rc-slider-handle");
    assert.deepEqual(
      handles.map((h) => Number(h["aria-valuenow"])),
      view.values,
      JSON.stringify(props),
    );
    assert.deepEqual(
      handles.map((h) => h["aria-disabled"] === "true"),
      view.values.map((_, i) => state.isDisabled(i)),
    );
    for (const [i, handle] of handles.entries()) {
      const style = view.styles[0].styles.find((s) => s.part === `handle-${i}`);
      assert.equal(
        handle.style,
        Object.entries(style.properties)
          .map(([key, value]) => `${key}:${value}`)
          .join(";"),
      );
    }
    assert.equal(tags(html, "rc-slider-track").length, view.tracks.length);
    assert.equal(tags(html, "rc-slider-dot").length, view.dots.length);
    assert.equal(
      tags(html, "rc-slider-dot-active").length,
      view.dots.filter((d) => d.active).length,
    );
    assert.equal(
      tags(html, "rc-slider-mark-text-active").length,
      view.marks.filter((m) => m.active).length,
    );
  }
});

test("Slider键盘offset与disabled anchors直接对照锁定原生hook", () => {
  for (const step of [1, 0.1, null])
    for (const allowCross of [true, false])
      for (const disabled of [false, [true, false, false]]) {
        const o = options({
          min: 0,
          max: 10,
          step,
          allowCross,
          disabled,
          range: true,
          pushable: 1,
          marks: [{ value: 0 }, { value: 3.5 }, { value: 10 }].map((m) => ({
            ...m,
            style: empty(),
          })),
        });
        let native;

        renderToStaticMarkup(
          React.createElement(OffsetProbe, {
            o,
            write: (value) => {
              native = value;
            },
          }),
        );
        for (const offset of [-2, -1, 1, 2, "min", "max"]) {
          const state = candidate.createSliderState(o, [2, 5, 8], undefined);
          const raw = state.raw();
          const expected = native[1](raw, offset, 1);
          const events = state.offset(1, offset);
          const changed = events.find((e) => e.kind === "change");
          const sorted = expected.values.toSorted((a, b) => a - b);
          assert.deepEqual(
            changed?.value ?? raw,
            sorted,
            JSON.stringify({ step, allowCross, disabled, offset }),
          );
          assert.deepEqual(events[0].value, raw);
        }
      }
});

test("Slider保受控源、editable事件值和空style覆盖", () => {
  const o = options({ range: true, editable: true });
  const controlled = candidate.createSliderState(o, [20, 80], undefined);
  const choice = controlled.choose(50);
  assert.deepEqual(
    choice.events.map((e) => [e.kind, e.value]),
    [
      ["before", [20, 50, 80]],
      ["change", [20, 50, 80]],
    ],
  );
  assert.deepEqual(controlled.raw(), [20, 80]);
  const local = candidate.createSliderState(o, undefined, [20, 80]);
  local.choose(50);
  assert.deepEqual(local.raw(), [20, 50, 80]);
  const saved = local.snapshot();
  local.choose(60);
  local.restore(saved);
  assert.deepEqual(local.raw(), [20, 50, 80]);
  const override = {
    key: "normal",
    classNames: {},
    styles: [{ part: "handle", properties: { left: "", transform: "" } }],
  };
  const view = candidate.layout("s", o, local.raw(), override, false);
  assert.equal(view.styles[0].styles.find((s) => s.part === "handle-0").properties.left, "");
  const handleRule = view.css.match(/\[data-antgo-semantic-part="handle-0"\][^{]+\{([^}]*)\}/);
  assert.equal(handleRule, null);
});
