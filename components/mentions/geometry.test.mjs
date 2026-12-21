import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast"),
  { build } = require("esbuild");
const names = ["HTMLStyleElement", "document", "getComputedStyle"],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const styles = [];
class Style {
  constructor() {
    this.id = "";
    this.dataset = {};
    this.nonce = "";
    this.textContent = "";
    this.parentElement = null;
    this.sheet = {};
  }
  get isConnected() {
    return !!this.parentElement;
  }
  remove() {
    const index = styles.indexOf(this);
    if (index >= 0) styles.splice(index, 1);
    this.parentElement = null;
  }
}
let geometry;
before(async () => {
  const code = await readFile(new URL("./client.ts", import.meta.url), "utf8"),
    file = ts.createSourceFile("client.ts", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let initial, initializer, selector, measurement;
  function visit(node) {
    if (ts.isVariableDeclaration(node)) {
      if (node.name.getText(file) === "initialGeometryCSS") initial = node.getText(file);
      if (node.name.getText(file) === "geometrySelector") selector = node.getText(file);
      if (node.name.getText(file) === "measurementCSS") measurement = node.getText(file);
      if (node.name.getText(file) === "geometry") initializer = node.initializer?.getText(file);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(initial);
  assert.match(initializer, /ownMutableStyle\(root, "mentions-popup", initialGeometryCSS\)/);
  const result = await build({
    stdin: {
      contents: `import {ownMutableStyle,semanticStyleID,quote} from "../../internal/browser/shared/semantic-styles"; import {measureAlign,clippedMeasurementCSS} from "../../internal/browser/floating/measure"; const ${initial}; export const measurement=(root)=>{const ${selector};const ${measurement};return measurementCSS}; export {measureAlign}; export const mount=(root)=>${initializer}; export {initialGeometryCSS,semanticStyleID};`,
      resolveDir: new URL(".", import.meta.url).pathname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  geometry = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
  const head = {
    append(style) {
      styles.push(style);
      style.parentElement = this;
    },
  };
  Object.assign(globalThis, {
    HTMLStyleElement: Style,
    document: {
      head,
      createElement(tag) {
        if (tag === "div") return new Element();
        assert.equal(tag, "style");
        return new Style();
      },
      getElementById(id) {
        return id === "antgo-config"
          ? { nonce: "mentions-test-nonce" }
          : (styles.find((style) => style.id === id) ?? null);
      },
    },
  });
});
after(() => {
  for (const [name, value] of saved) {
    if (value) Object.defineProperty(globalThis, name, value);
    else delete globalThis[name];
  }
});
test("Mentions admits an owned mutable sheet before the first popup opens", () => {
  const root = { id: "mentions-style-owner" },
    mutable = geometry.mount(root),
    node = styles[0];
  assert.equal(styles.length, 1);
  assert.equal(node.id, `${geometry.semanticStyleID(root.id)}-motion-mentions-popup`);
  assert.equal(node.nonce, "mentions-test-nonce");
  assert.equal(node.dataset.antgoComponentStyle, `${root.id}:motion:mentions-popup`);
  assert.equal(mutable.read(), geometry.initialGeometryCSS);
  mutable.write('[data-antgo-mentions-popup="mentions-style-owner"]{left:42px;top:64px}');
  mutable.write(geometry.initialGeometryCSS);
  assert.equal(mutable.read(), geometry.initialGeometryCSS);
  assert.equal(styles[0], node, "rollback retains the actual nonce-bearing owner");
  mutable.dispose();
  assert.equal(styles.length, 0);
  assert.throws(() => mutable.write("/* after removal */"), /detached/);
});

class Element {
  constructor() {
    this.dataset = {};
    this.children = [];
    this.parentElement = null;
    this.ownerDocument = globalThis.document;
    this.offsetLeft = -9999;
    this.offsetTop = -9999;
    this.offsetWidth = 120;
    this.offsetHeight = 40;
  }
  append(child) {
    child.parentElement = this;
    this.children.push(child);
  }
  remove() {
    if (this.parentElement) {
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
  }
}
test("Mentions supplies both reset positions to the actual shared caret alignment measure", () => {
  const root = { id: "mentions-caret-owner" },
    mutable = geometry.mount(root),
    rules = geometry.measurement(root),
    body = new Element(),
    doc = globalThis.document;
  doc.documentElement = {
    clientWidth: 1440,
    clientHeight: 900,
    scrollWidth: 1440,
    scrollHeight: 900,
    scrollLeft: 0,
    scrollTop: 0,
  };
  doc.body = body;
  globalThis.getComputedStyle = (node) => ({
    width: `${node.offsetWidth}px`,
    height: `${node.offsetHeight}px`,
    position: "absolute",
    overflow: "visible",
    overflowX: "visible",
    overflowY: "visible",
  });
  const popup = new Element(),
    anchor = new Element(),
    seen = [];
  body.append(popup);
  anchor.offsetParent = body;
  const rect = (x, y, width, height) => ({
    x,
    y,
    width,
    height,
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
  });
  popup.getBoundingClientRect = () => {
    const phase = popup.dataset.antgoFloatingMeasure,
      css = mutable.read();
    if (
      phase === "start" &&
      css.includes(
        '[data-antgo-floating-measure="start"]{left:0!important;top:0!important;right:auto!important;bottom:auto!important;overflow:hidden!important}',
      )
    ) {
      seen.push(phase);
      return rect(0, 0, 120, 40);
    }
    if (
      phase === "mirror" &&
      css.includes(
        '[data-antgo-floating-measure="mirror"]{left:auto!important;top:auto!important;right:0!important;bottom:0!important;overflow:hidden!important}',
      )
    ) {
      seen.push(phase);
      return rect(1320, 860, 120, 40);
    }
    return rect(-9999, -9999, 120, 40);
  };
  anchor.getBoundingClientRect = () => rect(400, 200, 8, 22);
  const aligned = geometry.measureAlign(
    popup,
    anchor,
    { points: ["tl", "br"], offset: [0, 4], adjustX: 1, adjustY: 1 },
    {},
    (extra) => mutable.write(rules + extra),
  );
  assert.deepEqual(seen, ["start", "mirror"]);
  assert.equal(aligned.left, 408);
  assert.equal(aligned.top, 226);
  assert.equal(popup.dataset.antgoFloatingMeasure, undefined);
  assert.equal(body.children.length, 1, "temporary placeholder is released");
  mutable.dispose();
});
