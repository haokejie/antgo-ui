import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const built = await build({
  absWorkingDir: root,
  nodePaths: [path.join(root, "tools/web/node_modules")],
  stdin: {
    contents: `
export {prepare,preparedSpec,stylePlan,geometryStyle} from './components/colorpicker/logic.ts';
export {presentation,readState} from './components/colorpicker/native_gen.mjs';
export {constructEncoded} from './internal/colorengine/native_gen.mjs';
export {ownSemanticStyle,ownMutableStyle,semanticStyleID} from './internal/browser/shared/semantic-styles.ts';`,
    resolveDir: root,
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString("base64")}`
);

function colorConfig() {
  return {
    triggerId: "color-style",
    prefix: "ant-color-picker",
    value: api.constructEncoded("#1677ff"),
    defaultValue: { kind: "undefined" },
    format: { kind: "undefined" },
    defaultFormat: { kind: "undefined" },
    controlled: true,
    open: true,
    openControlled: true,
    mode: ["single", "gradient"],
    disabled: false,
    disabledAlpha: false,
    disabledFormat: false,
    destroyOnHidden: false,
    allowClear: true,
    showText: true,
    background: "#ffffff",
    locale: {
      singleColor: "Single",
      gradientColor: "Gradient",
      transparent: "Transparent",
      presetEmpty: "Empty",
    },
    presets: [{ key: "colors", colors: [api.constructEncoded("red")] }],
    semantics: ["normal", "disabled"].map((key) => ({
      key,
      classNames: {
        root: "custom-root",
        "popup.root": "custom-popup",
        "popup.container": "custom-container",
      },
      styles: [
        { part: "root", properties: { padding: "4px" } },
        { part: "popup.root", properties: { color: "rgb(1, 2, 3)" } },
        { part: "popup.container", properties: { width: "459px" } },
      ],
    })),
  };
}

test("ColorPicker SSR keeps every format consistent with a separately settled native panel", () => {
  for (const open of [false, true])
    for (const disabledAlpha of [false, true])
      for (const format of ["hex", "rgb", "hsb"]) {
        const c = {
          ...colorConfig(),
          open,
          disabledAlpha,
          format: { kind: "string", scalar: format },
        };
        const { state, formats } = api.prepare({ config: c });
        const spec = api.preparedSpec(c);
        for (const name of ["hex", "rgb", "hsb"]) {
          const projected = { ...spec, format: name };
          const settled = api.readState(state, projected);
          assert.deepEqual(formats[name], api.presentation(settled, projected).panel.input);
        }
      }
});

test("ColorPicker adopts the SSR semantic and mutable presentation sheets without merging popup styles", () => {
  const c = colorConfig();
  const prepared = api.prepare({ config: c });
  const owner = { id: `${c.triggerId}-root` };
  assert.equal(prepared.styleCSS, api.stylePlan(owner.id, c));
  assert.equal(prepared.geometryCSS, api.geometryStyle(c.triggerId, prepared.ui));
  assert.match(prepared.styleCSS, /padding:4px/);
  assert.doesNotMatch(prepared.styleCSS, /popup|459px|rgb\(1, 2, 3\)|colorpicker-owner/);
  assert.match(prepared.geometryCSS, /colorpicker-preset-color="0:0"/);

  const nodes = new Map();
  class Style {
    dataset = {};
    sheet = {};
    remove() {
      nodes.delete(this.id);
    }
  }
  const globals = {
    document: globalThis.document,
    HTMLStyleElement: globalThis.HTMLStyleElement,
  };
  globalThis.HTMLStyleElement = Style;
  globalThis.document = {
    getElementById: (id) => nodes.get(id),
    createElement: () => new Style(),
    head: { append: (node) => nodes.set(node.id, node) },
  };
  try {
    const semanticID = api.semanticStyleID(owner.id);
    for (const [id, name, css] of [
      [semanticID, owner.id, prepared.styleCSS],
      [`${semanticID}-motion-colorpicker`, `${owner.id}:motion:colorpicker`, prepared.geometryCSS],
    ]) {
      const node = new Style();
      node.id = id;
      node.dataset.antgoComponentStyle = name;
      node.textContent = css;
      node.isConnected = true;
      nodes.set(id, node);
    }
    const semanticNode = nodes.get(semanticID);
    const release = api.ownSemanticStyle(owner, api.stylePlan(owner.id, c));
    const mutable = api.ownMutableStyle(
      owner,
      "colorpicker",
      api.geometryStyle(c.triggerId, prepared.ui),
    );
    assert.equal(nodes.get(semanticID), semanticNode);
    assert.equal(nodes.size, 2);
    mutable.write("/* updated presentation */");
    assert.equal(mutable.read(), "/* updated presentation */");
    assert.throws(
      () => api.ownSemanticStyle(owner, `${prepared.styleCSS}/* conflict */`),
      /conflicting stylesheet/,
    );
    mutable.dispose();
    release();
    assert.equal(nodes.size, 0);
  } finally {
    Object.assign(globalThis, globals);
  }
});
