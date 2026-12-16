import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import ts from "typescript-ast";

function functionSource(source, name) {
  const tree = ts.createSourceFile("colorpicker.ts", source, ts.ScriptTarget.Latest, true);
  let found;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found = node;
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(found, `missing actual ${name} function`);
  return found.getText(tree).replace(/^export /, "");
}
const descriptor = await readFile(
  new URL("../../components/colorpicker/descriptor.ts", import.meta.url),
  "utf8",
);
const client = await readFile(
  new URL("../../components/colorpicker/client.ts", import.meta.url),
  "utf8",
);
const fields = await readFile(
  new URL("../../internal/browser/shared/fields.ts", import.meta.url),
  "utf8",
);
const compiled = await transform(
  `return function(dependencies) {
  const {Document,DocumentFragment,HTMLElement,HTMLTemplateElement,document}=dependencies;
  const parseColorPickerConfig=(value)=>value,parseTooltipConfig=(value)=>value;
  const componentPrefix=(root)=>root.dataset.antgoPrefix,validatePreparedContent=()=>{},
    preparedSpec=(c)=>c,initial=()=>{},readState=()=>{},stylePlan=()=>{},
    isRecord=(value)=>value!==null&&typeof value==='object'&&!Array.isArray(value),
    parseValueBinding=(value)=>value;
  ${functionSource(descriptor, "read")}
  ${functionSource(fields, "projectFieldAssociations")}
  ${functionSource(client, "project")}
  return {read,project};
}`,
  { loader: "ts", target: "es2022" },
);
const create = new Function(compiled.code)();

test("ColorPicker projects a Renderer Form owner onto its prepared trigger without mutating the old live trigger", () => {
  class Element {
    dataset = {};
    constructor(id) {
      this.id = id;
    }
    attrs = new Map();
    getAttribute(name) {
      return this.attrs.get(name) ?? null;
    }
    setAttribute(name, value) {
      this.attrs.set(name, value);
    }
    hasAttribute(name) {
      return name === "data-antgo-colorpicker-trigger" || this.attrs.has(name);
    }
  }
  class Template extends Element {
    content = { children: [] };
    getRootNode() {
      return this.tree;
    }
  }
  class Tree {
    nodes = new Map();
    getElementById(id) {
      return this.nodes.get(id) ?? null;
    }
  }
  const live = new Tree(),
    prepared = new Tree(),
    root = new Template("color-root"),
    previous = new Template("color-root"),
    oldTrigger = new Element("color"),
    freshTrigger = new Element("color"),
    oldPopup = new Template("color-popover"),
    freshPopup = new Template("color-popover");
  const config = {
    triggerId: "color",
    popoverId: "color-popover",
    prefix: "ant-color-picker",
    controlled: false,
    renderer: { bank: "color-render", version: "v1" },
  };
  root.tree = prepared;
  root.dataset = {
    antgoProps: JSON.stringify(config),
    antgoPrefix: config.prefix,
    antgoColorpickerRendered: "true",
  };
  previous.tree = live;
  previous.dataset = { ...root.dataset, antgoForm: "form", antgoFieldItem: "item" };
  const associations = {
    "aria-labelledby": "item-label",
    "aria-describedby": "item-errors",
    "aria-required": "true",
  };
  for (const [name, value] of Object.entries(associations)) oldTrigger.setAttribute(name, value);
  oldTrigger.setAttribute("aria-expanded", "true");
  for (const name of [
    "panel",
    "hue",
    "gradient",
    "format",
    "input-hex",
    "input-rgb",
    "input-hsb",
  ]) {
    for (const owner of [previous, root]) {
      const source = new Template();
      source.dataset.antgoColorpickerSource = name;
      owner.content.children.push(source);
    }
  }
  for (const popup of [oldPopup, freshPopup])
    popup.dataset = { antgoComponent: "popover", antgoProps: "{}" };
  for (const [tree, trigger, popup] of [
    [live, oldTrigger, oldPopup],
    [prepared, freshTrigger, freshPopup],
  ]) {
    tree.nodes.set(trigger.id, trigger);
    tree.nodes.set(popup.id, popup);
  }
  const api = create({
    Document: Tree,
    DocumentFragment: Tree,
    HTMLElement: Element,
    HTMLTemplateElement: Template,
    document: live,
  });
  assert.equal(api.read(root).trigger, freshTrigger);
  assert.equal(api.read(root).source, freshPopup);
  const binding = { model: "form-color", path: ["accent"] };
  const snapshot = {
    field: {
      bank: "color-render",
      version: "v1",
      form: "form",
      item: "item",
      control: "color",
      binding,
      statusOwner: "form-status",
    },
  };
  assert.equal(api.read(previous).trigger, oldTrigger);
  assert.throws(() => api.project(root, snapshot, {}, true), /missing previous Form.Item/);
  previous.dataset.antgoFieldItem = "unrelated-item";
  assert.throws(
    () => api.project(root, snapshot, {}, true, previous),
    /missing previous Form.Item/,
  );
  previous.dataset.antgoFieldItem = "item";
  assert.equal(freshTrigger.attrs.size, 0);
  api.project(root, snapshot, {}, true, previous);
  assert.deepEqual(Object.fromEntries(freshTrigger.attrs), associations);
  assert.deepEqual(Object.fromEntries(oldTrigger.attrs), {
    ...associations,
    "aria-expanded": "true",
  });
  assert.deepEqual(freshTrigger.dataset, {
    antgoForm: "form",
    antgoFieldItem: "item",
    antgoFieldControl: "color",
    antgoStatusOwner: "form-status",
    antgoHasFeedback: "false",
  });
  assert.deepEqual(oldTrigger.dataset, {});
  assert.equal(JSON.parse(root.dataset.antgoProps).controlled, true);
  assert.deepEqual(JSON.parse(root.dataset.antgoProps).binding, binding);
  root.dataset = {
    antgoProps: JSON.stringify(config),
    antgoPrefix: config.prefix,
    antgoColorpickerRendered: "true",
  };
  freshTrigger.dataset.antgoStatusOwner = "new-declaration";
  api.project(
    root,
    { field: { ...snapshot.field, statusOwner: "old-declaration" } },
    {},
    true,
    previous,
  );
  assert.equal(freshTrigger.dataset.antgoStatusOwner, "new-declaration");
});

test("ColorPicker destroys its source panel frontier without reentering Popover and recreates it on open", async () => {
  const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const bundle = await build({
    absWorkingDir: directory,
    nodePaths: [path.join(directory, "tools/web/node_modules")],
    stdin: {
      contents: `export {initial,presentation,transition} from './components/colorpicker/native_gen.mjs'; export {construct} from './internal/colorengine/native_gen.mjs';`,
      resolveDir: directory,
    },
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  const native = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
  const tree = ts.createSourceFile("client.ts", client, ts.ScriptTarget.Latest, true);
  let destroyContent;
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(tree) === "destroyContent")
      destroyContent = node.initializer.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(destroyContent);
  const code = await transform(
    `return function(native,spec) {
    const resources=[],callbacks=[],undos=[];
    const sp=()=>spec,current=()=>native.presentation(state,spec),
      transition=native.transition,effects=(events)=>callbacks.push(...events),
      context={events:{onRollback:(undo)=>undos.push(undo)}};
    let state=native.initial(spec),ui=current(),disposed=false,
      palette={dispose:()=>resources.push('palette')},
      popupListeners={abort:()=>resources.push('listeners')},
      stopPopupVariables=()=>resources.push('variables'),content={},popup={};
    const children=new Map([[{}, {dispose:()=>resources.push('child')}] ]);
    const transact=()=>{throw Error('reentered Popover during destruction')};
    ${functionSource(client, "perform")}
    ${functionSource(client, "disposePanel")}
    const destroyContent=${destroyContent};
    return {perform,destroyContent,ui:()=>ui,callbacks,resources,undos};
  }`,
    { loader: "ts", target: "es2022" },
  );
  const create = new Function(code.code)();
  const controller = create(native, {
    defaultValue: native.construct("#1677ff"),
    destroyOnHidden: true,
    callbacks: { change: true, changeComplete: true, open: true },
  });
  controller.perform({ type: "open", open: true });
  controller.perform({ type: "hex", text: "12" });
  assert.equal(controller.ui().panel.input.hex, "12");
  controller.perform({ type: "open", open: false });
  assert.equal(controller.ui().panelMounted, true);
  const before = controller.callbacks.length;
  controller.destroyContent();
  assert.equal(controller.ui().panelMounted, false);
  assert.equal(controller.callbacks.length, before);
  assert.deepEqual(controller.resources, ["palette", "listeners", "child", "variables"]);
  assert.equal(controller.undos.length, 1);
  controller.perform({ type: "open", open: true });
  assert.equal(controller.ui().panelMounted, true);
  assert.equal(controller.ui().panel.input.hex, "1677ff");
});
