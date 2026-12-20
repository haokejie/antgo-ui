import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url));
const { build } = require("esbuild");
let controls;
const names = ["HTMLElement", "HTMLTemplateElement", "Document", "DocumentFragment"],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));

class Element extends EventTarget {
  constructor(id = "", dataset = {}) {
    super();
    this.id = id;
    this.dataset = dataset;
    this.children = [];
  }
  matches(selector) {
    if (selector.startsWith('[data-antgo-component="form"]'))
      return this.dataset.antgoComponent === "form";
    throw Error(`unexpected selector ${selector}`);
  }
  contains(node) {
    return this === node || this.children.some((child) => child.contains(node));
  }
  getRootNode() {
    return this.parentNode?.getRootNode() ?? this;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0];
  }
  querySelectorAll(selector) {
    if (selector === '[data-antgo-component="dropdown"]')
      return this.children.filter((node) => node.dataset.antgoComponent === "dropdown");
    if (selector === "[data-antgo-dropdown-trigger]")
      return this.children.filter((node) => node.dataset.antgoDropdownTrigger);
    if (selector === "[data-antgo-form-item]") return [this.item];
    throw Error(`unexpected selector ${selector}`);
  }
  insertBefore(fragment, before) {
    this.children.splice(this.children.indexOf(before), 0, ...fragment.children);
  }
}
class Template extends Element {}
before(async () => {
  Object.assign(globalThis, {
    HTMLElement: Element,
    HTMLTemplateElement: Template,
    Document: class {},
    DocumentFragment: class {},
  });
  const result = await build({
    stdin: {
      contents: `export * from "./controls.ts"; export { Models } from "../../internal/browser/runtime/models.ts";`,
      resolveDir: new URL(".", import.meta.url).pathname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  controls = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

function dropdown(id) {
  return [
    new Element(`${id}-trigger`, { antgoDropdownTrigger: id }),
    new Template(id, { antgoComponent: "dropdown" }),
  ];
}
test("Header menu replacement releases both real Dropdown siblings before returning to a previous source", () => {
  const header = new Element(),
    count = new Element("count"),
    destroyed = [];
  header.children = [...dropdown("source-false"), count];
  const destroy = (node) => {
    destroyed.push(node.id);
    header.children.splice(header.children.indexOf(node), 1);
  };
  for (const id of ["source-true", "source-false", "source-true", "source-false"]) {
    controls.replaceHeaderDropdown(header, { children: dropdown(id) }, count, destroy);
    assert.deepEqual(
      header.children.map((node) => node.id),
      [`${id}-trigger`, id, "count"],
    );
  }
  assert.equal(destroyed.length, 8);
  header.children.unshift(new Element("duplicate", { antgoDropdownTrigger: "source-false" }));
  assert.throws(
    () =>
      controls.replaceHeaderDropdown(header, { children: dropdown("source-true") }, count, destroy),
    /invalid Header Dropdown trigger/,
  );
  assert.equal(destroyed.length, 8, "invalid ownership must fail before destroying either sibling");
});

function formField(normalize) {
  const root = new Element("transfer", {
      antgoForm: "form",
      antgoFieldControl: "transfer",
      antgoFieldItem: "item",
    }),
    form = new Element("form", { antgoComponent: "form" }),
    item = new Element("item"),
    binding = { model: "values", path: ["targets"] };
  form.item = item;
  item.children = [root];
  form.children = [item];
  item.parentNode = form;
  root.parentNode = item;
  item.dataset.antgoFormItem = JSON.stringify({
    form: "form",
    name: ["targets"],
    binding,
    label: "Targets",
    rules: [],
    dependencies: [],
    control: "transfer",
    preserve: true,
    preserveInherited: true,
    noStyle: false,
    parent: "",
    notifyParent: true,
    triggers: { events: ["change"] },
    validationOrder: "all",
    debounce: 0,
    ...(normalize ? { normalize } : {}),
  });
  const models = new controls.Models([
    {
      name: "values",
      codec: {
        kind: "object",
        properties: { targets: { kind: "array", items: { kind: "string" } } },
      },
      initial: { targets: ["e"] },
    },
  ]);
  return { root, form, models, binding };
}
test("Transfer target changes keep array storage and notify the real Form around the user callback", () => {
  const { root, form, models, binding } = formField(),
    order = [];
  form.addEventListener("antgo:field-change", (event) => order.push(event.detail));
  controls.changeTargetKeys(root, { models }, binding, ["a", "e"], () => {
    assert.deepEqual(models.source(binding).value, ["a", "e"]);
    order.push("callback");
  });
  assert.deepEqual(order, [
    { control: "transfer", trigger: "change", phase: "value", changed: true },
    "callback",
    { control: "transfer", trigger: "change", phase: "validate", changed: false },
  ]);
});
test("Transfer sends logical keys through Form Normalize before storing them", () => {
  const { root, models, binding } = formField({
    op: "slice",
    args: [{ op: "value" }, { op: "literal", value: 1 }],
  });
  controls.changeTargetKeys(root, { models }, binding, ["a", "e"], () => {});
  assert.deepEqual(models.source(binding).value, ["e"]);
});
