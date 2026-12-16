import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build, transform } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  mouseDescriptor = Object.getOwnPropertyDescriptor(globalThis, "MouseEvent");
let directory,
  bridge,
  makeClick,
  makeGuard,
  makeUpdate,
  PublicationEvents,
  Events,
  linkPortal,
  VERSION;
class TestMouseEvent extends Event {
  constructor() {
    super("click", { cancelable: true });
    this.altKey = true;
    this.ctrlKey = false;
    this.metaKey = false;
    this.shiftKey = true;
    this.button = 0;
  }
}
before(async () => {
  globalThis.MouseEvent = TestMouseEvent;
  directory = await mkdtemp(path.join(tmpdir(), "antgo-button-parent-"));
  const output = path.join(directory, "parent.mjs");
  await build({
    stdin: {
      contents:
        'export * from "../../internal/browser/shared/button-parent"; export {applyButtonParentSlot,mountButtonParentSlots} from "../../components/button/slots";',
      resolveDir: import.meta.dirname,
      loader: "ts",
    },
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
  });
  bridge = await import(pathToFileURL(output).href);
  const eventOutput = path.join(directory, "events.mjs");
  await build({
    stdin: {
      contents: `export {Events} from ${JSON.stringify(new URL("../../internal/browser/runtime/events.ts", import.meta.url).pathname)};export {linkPortal} from ${JSON.stringify(new URL("../../internal/browser/shared/logical-tree.ts", import.meta.url).pathname)};export {VERSION} from ${JSON.stringify(new URL("../../internal/browser/generated/protocol.ts", import.meta.url).pathname)};`,
      loader: "ts",
      resolveDir: new URL("../..", import.meta.url).pathname,
    },
    outfile: eventOutput,
    bundle: true,
    platform: "node",
    format: "esm",
    nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  });
  ({ Events, linkPortal, VERSION } = await import(pathToFileURL(eventOutput).href));

  const source = await readFile(
      new URL("../../components/button/client.ts", import.meta.url),
      "utf8",
    ),
    tree = ts.createSourceFile("client.ts", source, ts.ScriptTarget.Latest, true);
  let click, guard, update;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "acceptsClick")
      guard = node.initializer.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "update")
      update = node.initializer.getText(tree);
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(tree) === "root.addEventListener" &&
      node.arguments[0]?.text === "click"
    ) {
      assert.equal(click, undefined, "Button必须只有一个内部click入口");
      click = node.arguments[1].getText(tree);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(click && guard && update, "缺少Button实际click、guard或update源");
  async function compile(arrow) {
    const { code } = await transform(`const callback=${arrow};`, {
      loader: "ts",
      target: "es2022",
    });
    return (dependencies) =>
      new Function(...Object.keys(dependencies), `${code};return callback;`)(
        ...Object.values(dependencies),
      );
  }
  makeClick = await compile(click);
  makeGuard = await compile(guard);
  makeUpdate = await compile(update);
  const eventsSource = await readFile(
      new URL("../../internal/browser/runtime/events.ts", import.meta.url),
      "utf8",
    ),
    eventsTree = ts.createSourceFile("events.ts", eventsSource, ts.ScriptTarget.Latest, true),
    methods = new Map();
  function visitEvents(node) {
    if (
      ts.isMethodDeclaration(node) &&
      ["publication", "onRollback"].includes(node.name.getText(eventsTree))
    )
      methods.set(node.name.getText(eventsTree), node.getText(eventsTree));
    ts.forEachChild(node, visitEvents);
  }
  visitEvents(eventsTree);
  assert.equal(methods.size, 2);
  const { code } = await transform(
    `class PublicationEvents { publications=[];${[...methods.values()].join("\n")} }`,
    { loader: "ts", target: "es2022" },
  );
  PublicationEvents = new Function(`${code};return PublicationEvents;`)();
});
after(async () => {
  if (mouseDescriptor) Object.defineProperty(globalThis, "MouseEvent", mouseDescriptor);
  else delete globalThis.MouseEvent;
  if (directory) await rm(directory, { recursive: true, force: true });
});

function button({
  root = { dataset: {} },
  disabled = false,
  loading = false,
  searchAccepts = true,
  onClick = true,
} = {}) {
  const calls = [],
    acceptsClick = makeGuard({
      root,
      disabled,
      visibleLoading: loading,
      searchControl: { accepts: () => searchAccepts },
    });
  return {
    root,
    calls,
    click: makeClick({
      root,
      acceptsClick,
      notifyButtonParent: bridge.notifyButtonParent,
      readButtonParent: bridge.readButtonParent,
      config: { onClick: onClick ? { kind: "local" } : undefined },
      context: {
        events: {
          captureSource: (owner, source) => ({ owner, source }),
          emitOwned: (_root, _source, _name, _binding, data) => calls.push(["user", data]),
          emit: (_root, _name, _binding, data) => calls.push(["user", data]),
        },
      },
    }),
  };
}
test("Button父能力按真实Node清理，旧cleanup不影响后来登记", () => {
  const root = { id: "same", dataset: {} },
    other = { id: "same", dataset: {} },
    event = new TestMouseEvent(),
    calls = [];
  const old = bridge.registerButtonParent(root, {
    owner: root,
    click: (received) => calls.push(received),
  });
  bridge.notifyButtonParent(other, event);
  assert.deepEqual(calls, []);
  bridge.notifyButtonParent(root, event);
  assert.equal(calls[0], event);
  assert.throws(() => bridge.registerButtonParent(root, { owner: root, click() {} }), /duplicate/);
  old();
  const next = bridge.registerButtonParent(root, { owner: root, click: () => calls.push("next") });
  old();
  bridge.notifyButtonParent(root, event);
  assert.equal(calls.at(-1), "next");
  next();
  bridge.notifyButtonParent(root, event);
  assert.equal(calls.length, 2);
  assert.throws(
    () => bridge.registerButtonParent(root, { owner: root, click: false }),
    /invalid parent/,
  );
});
test("真实Button click先通过disabled、loading及Search守卫，再父回调和用户回调", () => {
  for (const options of [
    { disabled: true },
    { loading: true },
    { root: { dataset: { antgoSearchControl: "antd" } }, searchAccepts: false },
  ]) {
    const control = button(options),
      event = new TestMouseEvent(),
      cleanup = bridge.registerButtonParent(control.root, {
        owner: control.root,
        click: () => control.calls.push(["parent"]),
      });
    control.click(event);
    assert.equal(event.defaultPrevented, true);
    assert.deepEqual(control.calls, []);
    cleanup();
  }
  const control = button(),
    event = new TestMouseEvent(),
    cleanup = bridge.registerButtonParent(control.root, {
      owner: control.root,
      click: (received) => control.calls.push(["parent", received]),
    });
  control.click(event);
  assert.deepEqual(control.calls, [
    ["parent", event],
    ["user", { altKey: true, ctrlKey: false, metaKey: false, shiftKey: true, button: 0 }],
  ]);
  cleanup();
});
test("Transfer专用afterClick先发布用户回调再移动，默认和无用户回调的父能力保持兼容", () => {
  for (const afterClick of [undefined, false, true]) {
    const control = button(),
      event = new TestMouseEvent(),
      registration = bridge.registerButtonParent(control.root, {
        owner: control.root,
        click: () => control.calls.push(["parent"]),
        ...(afterClick !== undefined ? { afterClick } : {}),
      });
    assert.equal(bridge.readButtonParent(control.root).afterClick, afterClick);
    control.click(event);
    assert.deepEqual(
      control.calls.map((call) => call[0]),
      afterClick ? ["user", "parent"] : ["parent", "user"],
    );
    registration();
  }
  const control = button({ onClick: false }),
    registration = bridge.registerButtonParent(control.root, {
      owner: control.root,
      afterClick: true,
      click: () => control.calls.push(["parent"]),
    });
  control.click(new TestMouseEvent());
  assert.deepEqual(control.calls, [["parent"]]);
  registration();
  assert.throws(
    () =>
      bridge.registerButtonParent(control.root, {
        owner: control.root,
        click() {},
        afterClick: "true",
      }),
    /invalid parent/,
  );
});
test("父能力可在Button挂载前后登记，普通无父Button保留原事件边界", () => {
  for (const parentFirst of [true, false]) {
    const root = { dataset: {} },
      calls = [];
    let control, cleanup;
    const register = () =>
      bridge.registerButtonParent(root, { owner: root, click: (event) => calls.push(event) });
    if (parentFirst) {
      cleanup = register();
      control = button({ root, onClick: false });
    } else {
      control = button({ root, onClick: false });
      cleanup = register();
    }
    const event = new TestMouseEvent();
    control.click(event);
    assert.deepEqual(calls, [event]);
    cleanup();
    assert.doesNotThrow(() => control.click(new Event("click")));
  }
});
test("Button父disabled支持两种挂载顺序、实时getter与可调用cleanup.sync，不缓存第二份值", () => {
  for (const parentFirst of [true, false]) {
    const root = { id: "same" },
      other = { id: "same" },
      seen = [];
    let value,
      reads = 0,
      registration,
      stop;
    const register = () =>
      bridge.registerButtonParent(root, {
        owner: root,
        click() {},
        disabled: () => {
          reads++;
          return value;
        },
      });
    const observe = () =>
      bridge.observeButtonParent(root, () => seen.push(bridge.readButtonParentDisabled(root)));
    if (parentFirst) {
      registration = register();
      stop = observe();
    } else {
      stop = observe();
      registration = register();
    }
    assert.equal(typeof registration, "function");
    assert.deepEqual(seen, [undefined]);
    assert.equal(bridge.readButtonParentDisabled(other), undefined);
    value = false;
    registration.sync();
    value = true;
    registration.sync();
    assert.deepEqual(seen, [undefined, false, true]);
    assert.equal(reads, 3);
    assert.throws(() => bridge.observeButtonParent(root, () => {}), /duplicate/);
    registration();
    assert.equal(seen.at(-1), undefined);
    const next = register();
    registration();
    assert.throws(() => registration.sync(), /disposed/);
    assert.equal(bridge.readButtonParentDisabled(root), true);
    next();
    stop();
  }
});
test("Button observer及getter异常原样传播，失败登记可重新接入", () => {
  const root = {},
    failure = new Error("observer rejected");
  let reject = true;
  const stop = bridge.observeButtonParent(root, () => {
    if (reject) throw failure;
  });
  assert.throws(
    () => bridge.registerButtonParent(root, { owner: root, click() {} }),
    (error) => error === failure,
  );
  assert.equal(bridge.readButtonParent(root), undefined);
  reject = false;
  const registration = bridge.registerButtonParent(root, {
    owner: root,
    click() {},
    disabled: () => "false",
  });
  assert.throws(() => bridge.readButtonParentDisabled(root), /boolean or undefined/);
  reject = true;
  assert.throws(
    () => registration.sync(),
    (error) => error === failure,
  );
  stop();
  registration();
  assert.throws(
    () => bridge.registerButtonParent(root, { owner: root, click() {}, disabled: false }),
    /invalid parent/,
  );
  const valid = bridge.registerButtonParent(root, {
    owner: root,
    click() {},
    disabled: () => {
      throw failure;
    },
  });
  assert.throws(
    () => bridge.readButtonParentDisabled(root),
    (error) => error === failure,
  );
  assert.throws(
    () =>
      bridge.observeButtonParent(root, () => {
        throw failure;
      }),
    (error) => error === failure,
  );
  const end = bridge.observeButtonParent(root, () => {});
  end();
  valid();
});
test("真实Button update读取父disabled以启用SSR禁用按钮，保留Form pending和disabledWhen", () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, "HTMLButtonElement");
  class Node {
    dataset = { antgoBtnVariant: "text" };
    pending = false;
    disabled = true;
    hasAttribute() {
      return this.pending;
    }
    toggleAttribute(name, value) {
      this[name] = value;
    }
  }
  globalThis.HTMLButtonElement = Node;
  try {
    const root = new Node(),
      config = { disabled: true, disabledWhen: {} };
    let conditional = false,
      value = false,
      styles = 0;
    const update = makeUpdate({
      root,
      config,
      disabled: true,
      prefix: "ant-btn",
      wave: undefined,
      rootTransition: { change: (action) => action() },
      context: { models: { condition: () => conditional } },
      readButtonParentDisabled: bridge.readButtonParentDisabled,
      applyButtonParentSlot: bridge.applyButtonParentSlot,
      mountButtonParentSlots: bridge.mountButtonParentSlots,
      semanticUpdate: () => styles++,
      updateIconOnly() {},
      loading: { update() {} },
    });
    const stop = bridge.observeButtonParent(root, update);
    const registration = bridge.registerButtonParent(root, {
      owner: root,
      click() {},
      disabled: () => value,
    });
    assert.equal(root.disabled, false);
    value = true;
    registration.sync();
    assert.equal(root.disabled, true);
    value = false;
    registration.sync();
    assert.equal(root.disabled, false);
    root.pending = true;
    registration.sync();
    assert.equal(root.disabled, true);
    root.pending = false;
    conditional = true;
    registration.sync();
    assert.equal(root.disabled, true);
    conditional = false;
    registration.sync();
    assert.equal(root.disabled, false);
    value = undefined;
    registration.sync();
    assert.equal(root.disabled, true);
    assert.equal(styles, 7);
    registration();
    stop();
  } finally {
    if (saved) Object.defineProperty(globalThis, "HTMLButtonElement", saved);
    else delete globalThis.HTMLButtonElement;
  }
});
test("父异常原样传播并阻止用户回调，既有publication可以完整回滚", () => {
  const events = new PublicationEvents(),
    publication = events.publication(),
    control = button(),
    failure = new Error("parent rejected"),
    model = { open: true },
    cleanup = bridge.registerButtonParent(control.root, {
      owner: control.root,
      click() {
        const previous = model.open;
        events.onRollback(() => {
          model.open = previous;
        });
        model.open = false;
        throw failure;
      },
    });
  assert.throws(
    () => control.click(new TestMouseEvent()),
    (error) => error === failure,
  );
  publication.rollback();
  assert.equal(model.open, true);
  assert.deepEqual(control.calls, []);
  cleanup();
});

// A finite DOM boundary fixture for the real Events transport. It supplies no
// rendering, layout or CSS behavior; logical-tree and Events stay unmodified.
class SourceElement extends EventTarget {
  constructor(id, parent = null, dataset = {}) {
    super();
    this.id = id;
    this.parentNode = parent;
    this.dataset = dataset;
    this.isConnected = true;
  }
  matches(selector) {
    return selector === "[data-antgo-region]" && this.dataset.antgoRegion === this.id;
  }
}
async function actualEventsCase(mode) {
  const names = ["HTMLElement", "document", "location", "fetch"],
    saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const requests = [],
    commits = [],
    errors = [],
    calls = [];
  try {
    globalThis.HTMLElement = SourceElement;
    const document = new EventTarget(),
      region = new SourceElement("source-region", null, {
        antgoRegion: "source-region",
        antgoRevision: "3",
      }),
      owner = new SourceElement("modal-source", region),
      portal = new SourceElement("actual-portal"),
      button = new SourceElement("actual-button", portal, { antgoTheme: "footer-theme" });
    const elements = new Map([
      [region.id, region],
      [owner.id, owner],
      [button.id, button],
    ]);
    document.getElementById = (id) => elements.get(id) ?? null;
    globalThis.document = document;
    globalThis.location = new URL("http://127.0.0.1/components/modal");
    const unlink = linkPortal(portal, owner);
    const context = {
      scopes: [
        { id: "owner-theme", parent: "", owner: "", spec: {}, config: {} },
        {
          id: "footer-theme",
          parent: "owner-theme",
          owner: owner.id,
          spec: {},
          config: { disabled: false },
        },
      ],
      origin: "footer-theme",
      registry: "test-registry",
      regions: { [region.id]: "owner-theme" },
      layouts: { [region.id]: {} },
      revisions: { "owner-theme": 1, "footer-theme": 2 },
    };
    const themes = {
      context: (source) => {
        assert.equal(source, button);
        assert.equal(button.isConnected, true, "capture must precede parent destruction");
        return context;
      },
      versions: () => new Map(),
    };
    const runtime = new Events(
      {
        build: "test-build",
        scope: "test-scope",
        transport: { credentials: "same-origin", headers: {} },
      },
      { snapshotVersions: () => new Map() },
      (error) => errors.push(error),
      themes,
      () => () => {},
    );
    runtime.setCommit(async (result, envelope, _versions, current) => {
      assert.equal(elements.get(owner.id), owner);
      assert.equal(owner.isConnected, true);
      assert.equal(current(), true);
      commits.push({ result, envelope });
      return true;
    });
    globalThis.fetch = async (_url, options) => {
      const envelope = JSON.parse(options.body);
      requests.push(envelope);
      return {
        ok: true,
        json: async () => ({
          protocol: VERSION,
          build: envelope.build,
          scope: envelope.scope,
          request: envelope.request,
          region: envelope.region,
          revision: envelope.revision,
          sequence: envelope.sequence,
          outcome: "ok",
          operations: [],
          fragments: [],
          resources: [],
        }),
      };
    };
    const binding = {
      kind: "mutation",
      commands: [],
      path: "/actions/button",
      schema: "button-click",
      targets: [region.id],
    };
    const cleanup = bridge.registerButtonParent(button, {
      owner: mode === "wrong-owner" ? new SourceElement(owner.id) : owner,
      click() {
        calls.push("parent");
        button.isConnected = false;
        button.parentNode = null;
        runtime.abort(button);
        unlink();
        elements.delete(button.id);
        if (mode === "removed-owner") {
          owner.isConnected = false;
          elements.delete(owner.id);
          runtime.abort(owner);
        }
      },
    });
    const click = makeClick({
      root: button,
      acceptsClick: () => true,
      config: { onClick: binding },
      context: { events: runtime },
      readButtonParent: bridge.readButtonParent,
      notifyButtonParent: bridge.notifyButtonParent,
    });
    if (mode === "wrong-owner")
      assert.throws(() => click(new TestMouseEvent()), /belong to its connected owner/);
    else click(new TestMouseEvent());
    await new Promise((resolve) => setImmediate(resolve));
    if (mode === "alive-owner") {
      assert.deepEqual(calls, ["parent"]);
      assert.equal(requests.length, 1);
      assert.equal(commits.length, 1);
      assert.equal(requests[0].instance, button.id);
      assert.equal(requests[0].event, "button.click");
      assert.equal(requests[0].region, region.id);
      assert.equal(requests[0].revision, 3);
      assert.equal(requests[0].context.origin, "footer-theme");
      assert.equal(requests[0].context.layouts[region.id] !== undefined, true);
      assert.deepEqual(requests[0].data, {
        altKey: true,
        ctrlKey: false,
        metaKey: false,
        shiftKey: true,
        button: 0,
      });
    } else {
      assert.equal(requests.length, 0);
      assert.equal(commits.length, 0);
    }
    if (mode === "wrong-owner") assert.deepEqual(calls, []);
    assert.deepEqual(errors, []);
    cleanup();
    unlink();
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}
test("实际Events在Button同步销毁后沿存活owner完成原始来源回调", () =>
  actualEventsCase("alive-owner"));
test("实际Events拒绝已移除owner及只复用相同ID的非logical owner", async () => {
  await actualEventsCase("removed-owner");
  await actualEventsCase("wrong-owner");
});
