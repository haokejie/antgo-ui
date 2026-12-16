import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build, transform } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
class Element extends EventTarget {
  constructor(tag = "DIV") {
    super();
    this.tagName = tag;
    this.dataset = {};
    this.children = [];
    this.attrs = new Map();
    this.parentNode = null;
    this.id = "";
    this.draft = "initial";
  }
  get parentElement() {
    return this.parentNode instanceof Element ? this.parentNode : null;
  }
  get firstElementChild() {
    return this.children[0] ?? null;
  }
  get childElementCount() {
    return this.children.length;
  }
  get nextElementSibling() {
    return this.parentNode?.children[this.parentNode.children.indexOf(this) + 1] ?? null;
  }
  getAttribute(name) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name, value) {
    this.attrs.set(name, String(value));
  }
  removeAttribute(name) {
    this.attrs.delete(name);
  }
  contains(node) {
    return node === this || this.children.some((child) => child.contains(node));
  }
  append(...nodes) {
    for (const node of nodes) this.insertBefore(node, null);
  }
  insertBefore(node, before) {
    if (node === before) return;
    node.remove();
    const index = before ? this.children.indexOf(before) : this.children.length;
    assert.ok(index >= 0);
    this.children.splice(index, 0, node);
    node.parentNode = this;
  }
  remove() {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentNode = null;
  }
  querySelectorAll(selector) {
    if (selector === ":scope > template[data-antgo-menu-candidate-source]")
      return this.children.filter(
        (child) =>
          child instanceof Template && child.dataset.antgoMenuCandidateSource !== undefined,
      );
    if (selector !== "*") return [];
    return this.children.flatMap((child) => [child, ...child.querySelectorAll("*")]);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  cloneNode(deep) {
    const clone = this instanceof LI ? new LI() : new Element(this.tagName);
    Object.assign(clone.dataset, this.dataset);
    clone.attrs = new Map(this.attrs);
    clone.id = this.id;
    clone.draft = this.draft;
    if (deep) clone.append(...this.children.map((child) => child.cloneNode(true)));
    return clone;
  }
}
class UL extends Element {
  constructor() {
    super("UL");
  }
}
class LI extends Element {
  constructor() {
    super("LI");
  }
}
class Fragment extends Element {
  cloneNode(deep) {
    const clone = new Fragment();
    if (deep) clone.append(...this.children.map((child) => child.cloneNode(true)));
    return clone;
  }
}
class Template extends Element {
  constructor() {
    super("TEMPLATE");
    this.content = new Fragment();
  }
}
const descriptors = new Map(
  ["HTMLElement", "HTMLUListElement", "HTMLLIElement", "HTMLTemplateElement", "Node"].map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)],
  ),
);
let directory, bridge, selectKeys;
const makers = new Map();
before(async () => {
  Object.assign(globalThis, {
    HTMLElement: Element,
    HTMLUListElement: UL,
    HTMLLIElement: LI,
    HTMLTemplateElement: Template,
    Node: Element,
  });
  directory = await mkdtemp(path.join(tmpdir(), "antgo-menu-candidates-"));
  const outfile = path.join(directory, "bridge.mjs");
  await build({
    stdin: {
      contents: `export * from ${JSON.stringify(new URL("../../internal/browser/shared/menu-candidate-parent.ts", import.meta.url).pathname)};export {selectKeys} from ${JSON.stringify(new URL("../../components/menu/logic.ts", import.meta.url).pathname)};`,
      resolveDir: new URL("../..", import.meta.url).pathname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
  });
  bridge = await import(pathToFileURL(outfile).href);
  selectKeys = bridge.selectKeys;
  const raw = await readFile(new URL("../../components/menu/client.ts", import.meta.url), "utf8"),
    source = ts.createSourceFile("client.ts", raw, ts.ScriptTarget.Latest, true);
  const names = new Set([
    "read",
    "walk",
    "keys",
    "syncCandidateRows",
    "disposeRow",
    "removeCandidateRow",
    "mountRow",
    "activate",
    "transaction",
  ]);
  const pending = [];
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && names.has(node.name?.text))
      pending.push(
        (async () => {
          const name = node.name.text;
          assert.equal(makers.has(name), false);
          const { code } = await transform(`const extracted=${node.getText(source)};`, {
            loader: "ts",
            target: "es2022",
          });
          makers.set(name, (dependencies) =>
            new Function(...Object.keys(dependencies), `${code};return extracted;`)(
              ...Object.values(dependencies),
            ),
          );
        })(),
      );
    ts.forEachChild(node, visit);
  }
  visit(source);
  await Promise.all(pending);
  assert.equal(makers.size, names.size);
});
after(async () => {
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});
const make = (name, dependencies) => makers.get(name)(dependencies);
function fixture(primitive = true) {
  const root = new UL(),
    bank = new Element(),
    body = new Element();
  root.id = "candidate-menu";
  root.dataset = {
    antgoComponent: "menu",
    antgoMenuOwner: root.id,
    antgoProps: JSON.stringify({ primitive }),
  };
  root.setAttribute("role", "menu");
  bank.dataset.antgoMenuBank = root.id;
  body.append(root, bank);
  const config = {
    primitive,
    roots: [0, 1, 2],
    items: ["a", "b", "disabled"].map((key, index) => ({
      key,
      type: "item",
      parent: -1,
      children: [],
      events: [],
      disabled: index === 2,
    })),
    events: [],
    semantics: [],
  };
  const candidates = new Map();
  for (const [index, item] of config.items.entries()) {
    const source = new Template(),
      row = new LI(),
      input = new Element("INPUT");
    source.dataset.antgoMenuCandidateSource = String(index);
    row.dataset = { antgoMenuIndex: String(index), antgoMenuKey: item.key };
    row.setAttribute("role", "menuitem");
    row.append(input);
    source.content.append(row);
    bank.append(source);
    candidates.set(index, source);
  }
  return { root, bank, config, candidates };
}
test("candidate registration supports both mount orders, undefined active overrides static, and stale leases cannot release successors", () => {
  for (const parentFirst of [false, true]) {
    const { root } = fixture(),
      seen = [];
    let keys = ["a"],
      active;
    let parent, stop;
    const register = () =>
      bridge.registerMenuCandidateParent(root, {
        keys: () => keys,
        activeKey: () => active,
        hover: (key) => seen.push(["hover", key]),
        select: (key, event) => seen.push(["select", key, event]),
      });
    const observe = () =>
      bridge.observeMenuCandidateParent(root, {
        sync: () => seen.push(bridge.readMenuCandidateParent(root)),
        scrollActive: () => seen.push("scroll"),
      });
    if (parentFirst) {
      parent = register();
      stop = observe();
    } else {
      stop = observe();
      parent = register();
    }
    assert.deepEqual(seen.at(-1), { keys: ["a"], activeKey: undefined });
    active = "a";
    keys = ["b", "a"];
    parent.sync();
    assert.equal(seen.at(-1).activeKey, "a");
    parent.scrollActive();
    assert.equal(seen.at(-1), "scroll");
    assert.throws(register, /duplicate/);
    const event = new Event("click");
    bridge.notifyMenuCandidateSelect(root, "a", event);
    assert.equal(seen.at(-1)[2], event);
    parent.dispose();
    assert.equal(bridge.readMenuCandidateParent(root), undefined);
    const next = register();
    parent.dispose();
    assert.deepEqual(bridge.readMenuCandidateParent(root).keys, keys);
    assert.throws(() => parent.sync(), /disposed/);
    next.dispose();
    stop();
  }
  const { root } = fixture();
  assert.throws(
    () =>
      bridge.registerMenuCandidateParent(root, {
        keys: () => ["a", "a"],
        activeKey: () => undefined,
        hover() {},
        select() {},
      }),
    /unique/,
  );
  assert.equal(bridge.readMenuCandidateParent(root), undefined);
});
test("actual Menu read leaves primitive pristine rows inert and keeps ordinary bank traversal", () => {
  const walk = make("walk", { walk: (...args) => walk(...args) });
  const read = make("read", {
    parseMenuConfig: (raw) => raw,
    componentPrefix: () => "rc-mentions-dropdown-menu",
    walk,
    validateDOMEvents() {},
    equalJSON() {},
    publicParts: [],
    prepareSemanticStyle: () => ({}),
  });
  const f = fixture();
  f.root.dataset.antgoProps = JSON.stringify(f.config);
  const value = read(f.root, { models: {} });
  assert.equal(value.rows.size, 0);
  assert.equal(value.candidates.size, 3);
  assert.equal(f.root.children.length, 0);
  const ordinary = fixture(false);
  for (const source of ordinary.candidates.values())
    ordinary.root.append(source.content.firstElementChild);
  ordinary.bank.children = [];
  ordinary.root.dataset.antgoProps = JSON.stringify(ordinary.config);
  assert.equal(read(ordinary.root, { models: {} }).rows.size, 3);
});
test("actual candidate sync and mountRow retain reordered nodes, destroy filtered children, and remount pristine content with one handler", () => {
  const { root, config, candidates } = fixture(),
    rows = new Map(),
    rowDisposers = new Map(),
    owner = new AbortController(),
    calls = [],
    mounts = [],
    destroys = [];
  let wanted = ["a", "b"];
  const parent = bridge.registerMenuCandidateParent(root, {
    keys: () => wanted,
    activeKey: () => undefined,
    hover() {},
    select() {},
  });
  const disposeRow = make("disposeRow", { rowDisposers });
  const context = {
    mountOwned: (row) => mounts.push(row),
    destroyOwned: (row) => destroys.push(row),
  };
  const removeCandidateRow = make("removeCandidateRow", {
    rows,
    disposeRow,
    sourceBases: new Map(),
    context,
  });
  const mountRow = make("mountRow", {
    config,
    disposeRow,
    rowDisposers,
    owner: { signal: owner.signal },
    mountDOMEvents() {},
    context,
    disabled: () => false,
    report: (run) => run(),
    transaction: (run) => run(),
    activate: (index) => calls.push(index),
    hover() {},
    logicalContains: () => false,
    active: undefined,
  });
  const sync = make("syncCandidateRows", {
    config,
    owner: { signal: owner.signal },
    readMenuCandidateParent: bridge.readMenuCandidateParent,
    root,
    itemIndex: (key) => config.items.findIndex((item) => item.key === key),
    candidates,
    rows,
    removeCandidateRow,
    capturePart() {},
    captureParts() {},
    mountRow,
    context,
  });
  sync();
  const first = rows.get(0),
    second = rows.get(1);
  first.children[0].draft = "edited";
  wanted = ["b", "a"];
  sync();
  assert.equal(root.children[0], second);
  assert.equal(rows.get(0), first);
  assert.equal(mounts.length, 2);
  wanted = ["b"];
  sync();
  assert.deepEqual(destroys, [first]);
  first.dispatchEvent(new Event("click"));
  assert.deepEqual(calls, []);
  wanted = ["a", "b"];
  sync();
  const replacement = rows.get(0);
  assert.notEqual(replacement, first);
  assert.equal(replacement.children[0].draft, "initial");
  replacement.dispatchEvent(new Event("click"));
  assert.deepEqual(calls, [0]);
  sync();
  replacement.dispatchEvent(new Event("click"));
  assert.deepEqual(calls, [0, 0]);
  assert.equal(mounts.length, 3);
  wanted = ["unknown"];
  assert.throws(sync, /unknown/);
  assert.equal(rows.get(0), replacement);
  owner.abort();
  replacement.dispatchEvent(new Event("click"));
  assert.deepEqual(calls, [0, 0]);
  parent.dispose();
});
test("actual activation writes selection before candidate select and leaves legacy Dropdown order intact", () => {
  for (const primitive of [true, false]) {
    const { root, config } = fixture(primitive),
      log = [];
    let selected = [];
    Object.assign(config, { selectable: true, multiple: false });
    const parent = primitive
      ? bridge.registerMenuCandidateParent(root, {
          keys: () => ["a"],
          activeKey: () => undefined,
          hover() {},
          select(key, event) {
            log.push(["candidate", key, [...selected], event]);
          },
        })
      : undefined;
    if (!primitive) {
      config.parentOwner = "dropdown";
      root.ownerDocument = { getElementById: () => new Element() };
    }
    const activate = make("activate", {
      config,
      root,
      selected: () => selected,
      opened: () => [],
      info: () => ({}),
      publish: (kind) => log.push(kind),
      notifyMenuParent: () => log.push(["legacy", [...selected]]),
      selectKeys,
      updateModel: (_kind, next) => {
        selected = next;
        log.push(["write", [...selected]]);
      },
      mode: () => "vertical",
      notifyMenuCandidateSelect: bridge.notifyMenuCandidateSelect,
    });
    const event = new Event("click");
    activate(0, event);
    if (primitive) {
      assert.deepEqual(log.at(-1), ["candidate", "a", ["a"], event]);
      parent.dispose();
    } else
      assert.deepEqual(
        log.find((entry) => Array.isArray(entry) && entry[0] === "legacy"),
        ["legacy", []],
      );
  }
});
test("actual candidate transaction finalizes a synchronously destroyed owner without repaint or reverting its parent value", () => {
  for (const failFlush of [false, true]) {
    const owner = new AbortController(),
      log = [];
    let value = "before",
      closed = false;
    const batch = {
      commit() {
        if (closed) return;
        closed = true;
        log.push("batch");
        if (failFlush) throw Error("flush failed");
      },
      rollback() {
        log.push("rollback");
      },
    };
    const transaction = make("transaction", {
      config: { primitive: true },
      owner: { signal: owner.signal },
      busy: false,
      repaint: true,
      snapshot: () => ({}),
      readMenuControlledParent: () => undefined,
      rows: new Map(),
      context: {
        models: {
          snapshot: () => value,
          batch: () => batch,
          restore() {
            log.push("restore");
          },
        },
        events: {
          publication: () => ({
            commit() {
              log.push("publication");
            },
            rollback() {
              log.push("publication-rollback");
            },
          }),
        },
      },
      captureFocus: () => undefined,
      checkpointDOM: () => () => {},
      root: new Element(),
      bank: new Element(),
      popups: new Map(),
      tooltips: new Map(),
      callbackSource: undefined,
      paint() {
        throw Error("disposed paint");
      },
      refresh() {
        throw Error("disposed refresh");
      },
      callbackTargets: [],
      nativeCapture() {},
    });
    const run = () =>
      transaction(() => {
        value = "selected by parent";
        owner.abort();
      });
    if (failFlush) assert.throws(run, /flush failed/);
    else run();
    assert.equal(value, "selected by parent");
    assert.deepEqual(log, ["batch", "publication"]);
  }
});
