import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { TextEncoder } from "node:util";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "../.."),
  frame = (id) => ({
    id,
    message: `${id}-message`,
    notification: `${id}-notification`,
    modal: `${id}-modal`,
    messageConfig: { kind: "object", object: { fields: { duration: { kind: "undefined" } } } },
    notificationConfig: { kind: "object", object: { fields: {} } },
  });
class TestNode {
  constructor(parent = null) {
    this.parentNode = parent;
  }
}
class TestElement extends TestNode {
  constructor(attributes = {}, parent = null) {
    super(parent);
    this.attributes = attributes;
    this.ownerDocument = documentIdentity;
    this.dataset = {};
    for (const [key, value] of Object.entries(attributes))
      this.dataset[
        key.replace(/^data-/, "").replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
      ] = value;
  }
  hasAttribute(key) {
    return Object.hasOwn(this.attributes, key);
  }
}
const documentIdentity = {};

test("App context keeps nearest logical ownership, layout barriers and Go-compatible lossless validation", async () => {
  const compiled = await build({
      absWorkingDir: root,
      stdin: {
        contents:
          'export {currentAppContext,validateAppContext} from "./internal/browser/shared/app-context";export {linkPortal} from "./internal/browser/shared/logical-tree";',
        resolveDir: root,
      },
      bundle: true,
      format: "iife",
      globalName: "AppContext",
      target: "es2020",
      write: false,
    }),
    api = runInNewContext(
      `${compiled.outputFiles[0].text};({...AppContext,validate:raw=>AppContext.validateAppContext(JSON.parse(raw))})`,
      { HTMLElement: TestElement, Node: TestNode, TextEncoder },
    ),
    outer = frame("outer"),
    inner = frame("inner"),
    foreign = frame("foreign"),
    outerRoot = new TestElement({ "data-antgo-app-context": JSON.stringify(outer) }),
    innerRoot = new TestElement({ "data-antgo-app-context": JSON.stringify(inner) }, outerRoot),
    child = new TestElement({}, innerRoot);
  assert.equal(api.currentAppContext(child).id, "inner");
  assert.equal(api.currentAppContext(new TestElement({}, outerRoot)).id, "outer");
  const current = api.currentAppContext(child);
  assert.equal(current.messageConfig.object.fields.duration.kind, "undefined");
  current.messageConfig.object.fields.duration.kind = "null";
  assert.equal(api.currentAppContext(child).messageConfig.object.fields.duration.kind, "undefined");
  const barrier = new TestElement(
    { "data-antgo-layout": JSON.stringify({ tooltipUnique: "" }) },
    innerRoot,
  );
  assert.equal(api.currentAppContext(new TestElement({}, barrier)), undefined);
  const layout = new TestElement(
    { "data-antgo-layout": JSON.stringify({ tooltipUnique: "", app: foreign }) },
    innerRoot,
  );
  assert.equal(api.currentAppContext(new TestElement({}, layout)).id, "foreign");
  const physical = new TestElement({ "data-antgo-app-context": JSON.stringify(foreign) }),
    portal = new TestElement({}, physical),
    portalChild = new TestElement({}, portal),
    unlink = api.linkPortal(portal, child);
  assert.equal(api.currentAppContext(portalChild).id, "inner");
  unlink();
  assert.equal(api.currentAppContext(portalChild).id, "foreign");
  api.validate(JSON.stringify(outer));
  api.validate(JSON.stringify(frame("é".repeat(256))));
  assert.throws(() => api.validate(JSON.stringify(frame("é".repeat(257)))));
  for (const invalid of [
    { ...frame("bad id") },
    { ...outer, message: "other-message" },
    { ...outer, notification: "other-notification" },
    { ...outer, modal: "other-modal" },
    { ...outer, messageConfig: { kind: "null" } },
    { ...outer, messageConfig: { kind: "object", object: { fields: {} }, number: "1" } },
    {
      ...outer,
      messageConfig: {
        kind: "object",
        object: { fields: { duration: { kind: "number", number: "not-a-number" } } },
      },
    },
    {
      ...outer,
      messageConfig: { kind: "object", object: { fields: { unsupported: { kind: "null" } } } },
    },
  ])
    assert.throws(() => api.validate(JSON.stringify(invalid)), undefined, JSON.stringify(invalid));
});
