import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  { build } = require("esbuild");
const names = ["HTMLElement", "HTMLUListElement", "HTMLTemplateElement", "document"],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
class Element {
  constructor(id = "", dataset = {}) {
    this.id = id;
    this.dataset = dataset;
    this.children = [];
    this.parentElement = null;
  }
  get nextElementSibling() {
    const siblings = this.parentElement?.children ?? [],
      index = siblings.indexOf(this);
    return siblings[index + 1] ?? null;
  }
  append(node) {
    const nodes = node instanceof Fragment ? [...node.children] : [node];
    for (const child of nodes) {
      if (child.parentElement)
        child.parentElement.children.splice(child.parentElement.children.indexOf(child), 1);
      child.parentElement = this;
      this.children.push(child);
    }
  }
}
class Fragment extends Element {}
class List extends Element {}
class Template extends Element {
  constructor(...args) {
    super(...args);
    this.content = new Fragment();
  }
  set innerHTML(value) {
    this.html = value;
    this.content = pristine();
  }
  get innerHTML() {
    return this.html ?? "pristine menu HTML";
  }
}
function pristine() {
  const fragment = new Fragment();
  fragment.append(new List("owner-menu", { antgoComponent: "menu" }));
  fragment.append(new Element("owner-menu-sources", { antgoMenuBank: "owner-menu" }));
  return fragment;
}
let source;
before(async () => {
  Object.assign(globalThis, {
    HTMLElement: Element,
    HTMLUListElement: List,
    HTMLTemplateElement: Template,
    document: {
      createElement(tag) {
        assert.equal(tag, "template");
        return new Template();
      },
    },
  });
  const result = await build({
    entryPoints: [new URL("./source.ts", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  source = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  for (const [name, value] of saved) {
    if (value) Object.defineProperty(globalThis, name, value);
    else delete globalThis[name];
  }
});
function declaration() {
  const t = new Template("", { antgoMentionsSources: "owner" });
  t.content = pristine();
  return t;
}
test("Mentions mounts both pristine Menu siblings and retains their real adjacency", () => {
  const original = declaration(),
    popup = new Element(),
    oldMenu = original.content.children[0];
  assert.equal(source.validateMenuSource(original, "owner"), original);
  const menu = source.appendMenuSource(original, "owner", popup);
  assert.notEqual(menu, oldMenu);
  assert.equal(popup.children.length, 2);
  assert.equal(menu, popup.children[0]);
  assert.equal(menu.nextElementSibling, popup.children[1]);
  assert.equal(menu.nextElementSibling.dataset.antgoMenuBank, menu.id);
  assert.equal(original.content.children.length, 2, "the pristine source stays inert and reusable");
  const reopened = new Element();
  source.appendMenuSource(original, "owner", reopened);
  assert.notEqual(reopened.children[0], menu);
  assert.equal(reopened.children.length, 2);
});
test("A missing, foreign or extra Menu sibling is rejected before mounting", () => {
  for (const alter of [
    (t) => t.content.children.pop(),
    (t) => (t.content.children[1].dataset.antgoMenuBank = "foreign"),
    (t) => t.content.append(new Element("extra")),
  ]) {
    const original = declaration(),
      popup = new Element();
    alter(original);
    assert.throws(
      () => source.appendMenuSource(original, "owner", popup),
      /invalid menu source siblings/,
    );
    assert.equal(popup.children.length, 0);
  }
  assert.throws(() => source.validateMenuSource(declaration(), "other"), /missing menu source/);
});
