import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url));
const { build } = require("esbuild");
const result = await build({
  entryPoints: [new URL("./percent.ts", import.meta.url).pathname],
  nodePaths: [new URL("../../tools/web/node_modules", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { syncPercentIndicator, ownSpinStyle } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);

test("bound and automatic progress update only the owned label", () => {
  const attrs = new Map();
  const node = {
    dataset: { antgoSpinPercentText: "true" },
    childElementCount: 0,
    textContent: "",
    hasAttribute: (name) => attrs.has(name),
    getAttribute: (name) => attrs.get(name),
    setAttribute: (key, value) => attrs.set(key, value),
    removeAttribute: (key) => attrs.delete(key),
  };
  for (const value of [0, 42.5, -1, 123.75]) {
    syncPercentIndicator(node, value, false);
    assert.equal(node.textContent, `${value}%`);
    assert.equal(attrs.get("percent"), String(value));
  }
  syncPercentIndicator(node, 9.75, true);
  assert.equal(node.textContent, "10%");
  assert.equal(attrs.get("percent"), "9.75");
  syncPercentIndicator(node, undefined, false);
  assert.equal(node.textContent, "");
  assert.equal(attrs.has("percent"), false);
  node.dataset = {};
  node.childElementCount = 2;
  node.textContent = "caller";
  syncPercentIndicator(node, 82, false);
  assert.equal(attrs.get("percent"), "82");
  assert.equal(node.textContent, "caller");
});

test("percentage styles use one nonce stylesheet, skip duplicate values and release on destroy", () => {
  const sheets = new Map();
  class Style {
    sheet = {};
    dataset = {};
    writes = 0;
    get textContent() {
      return this.text;
    }
    set textContent(value) {
      this.text = value;
      this.writes++;
    }
    get isConnected() {
      return sheets.has(this.id);
    }
    remove() {
      sheets.delete(this.id);
    }
  }
  const previousDocument = globalThis.document;
  const previousStyle = globalThis.HTMLStyleElement;
  globalThis.HTMLStyleElement = Style;
  globalThis.document = {
    getElementById: (id) => (id === "antgo-config" ? { nonce: "test-nonce" } : sheets.get(id)),
    createElement: (tag) => {
      assert.equal(tag, "style");
      return new Style();
    },
    head: { append: (sheet) => sheets.set(sheet.id, sheet) },
  };
  try {
    const root = { id: 'demo"<spin' };
    const mode = ownSpinStyle(
      root,
      ".owner{opacity:calc(var(--antgo-spin-percent) / 100)}",
      true,
      0,
    );
    assert.equal(sheets.size, 1);
    const [style] = sheets.values();
    assert.equal(style.nonce, "test-nonce");
    assert.equal(style.dataset.antgoComponentStyle, root.id);
    assert.ok(!style.textContent.includes("<"));
    assert.ok(style.textContent.endsWith("{--antgo-spin-percent:0;}"));
    mode.update(17.25);
    mode.update(17.25);
    assert.equal(style.writes, 2);
    assert.ok(style.textContent.endsWith("{--antgo-spin-percent:17.25;}"));
    mode.dispose();
    assert.equal(sheets.size, 0);
    const plain = ownSpinStyle(root, "", true, 10);
    assert.equal(plain.update, undefined);
    assert.equal(sheets.size, 0);
    plain.dispose();
  } finally {
    if (previousStyle === undefined) delete globalThis.HTMLStyleElement;
    else globalThis.HTMLStyleElement = previousStyle;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
