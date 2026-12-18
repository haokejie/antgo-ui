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
  originalTemplate = Object.getOwnPropertyDescriptor(globalThis, "HTMLTemplateElement");
class Source {
  constructor(id = "tooltip") {
    this.id = id;
  }
}
let directory, bridge, makeScalar, makeSync, makeChange, makePaint;
before(async () => {
  globalThis.HTMLTemplateElement = Source;
  directory = await mkdtemp(path.join(tmpdir(), "antgo-tooltip-parent-"));
  const output = path.join(directory, "parent.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/tooltip-parent.ts", import.meta.url).pathname,
    ],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
  });
  bridge = await import(pathToFileURL(output).href);
  const source = await readFile(
      new URL("../../components/tooltip/client.ts", import.meta.url),
      "utf8",
    ),
    tree = ts.createSourceFile("client.ts", source, ts.ScriptTarget.Latest, true),
    arrows = new Map();
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isArrowFunction(node.initializer)
    )
      arrows.set(node.name.text, node.initializer.getText(tree));
    ts.forEachChild(node, visit);
  }
  visit(tree);
  for (const name of [
    "title",
    "hasTitle",
    "actual",
    "propose",
    "drawTitle",
    "syncParent",
    "change",
    "showArrow",
    "paint",
  ])
    assert.ok(arrows.has(name), `missing actual Tooltip ${name}`);
  const scalar = await transform(
    `return function(dependencies) {
    const {root,c,context,owner,source,container,tooltipGateEnabled,family,readTooltipParent,notifyTooltipParentChange,prepareTooltipParentContent,tooltipParentHasTitle,tooltipParentText}=dependencies;
    let desired=false,open=false,leased=false,leasedHasTitle=false,leasedParent=false;
    let cacheHTML=source.innerHTML,cacheText=null,titleSignature="";
    const title=${arrows.get("title")},hasTitle=${arrows.get("hasTitle")},actual=${arrows.get("actual")};
    const displayed=()=>open,popupProps=()=>c,stopDelay=()=>{},paint=()=>{};
    const prepare=html=>({html}),overlayFragment=()=>({html:source.innerHTML}),popup=undefined,confirmation=undefined;
    const drawTitle=${arrows.get("drawTitle")};
    const change=()=>{open=actual();drawTitle()};
    const propose=${arrows.get("propose")};
    return {title,hasTitle,actual,propose,drawTitle,change,desired:()=>desired};
  }`,
    { loader: "ts", target: "es2022" },
  );
  makeScalar = new Function(scalar.code)();
  const sync = await transform(
    `return function(dependencies) {
    const {ready,owner,context,localCheckpoint,busy,change,transact}=dependencies;
    return ${arrows.get("syncParent")};
  }`,
    { loader: "ts", target: "es2022" },
  );
  makeSync = new Function(sync.code)();
  const change = await transform(
    `return function(dependencies) {
    const {actual,c,group,root,drawTitle,align,paint}=dependencies;
    let open=true,initialized=true,showing=true;
    return ${arrows.get("change")};
  }`,
    { loader: "ts", target: "es2022" },
  );
  makeChange = new Function(change.code)();
  const paint = await transform(
    `return function(dependencies) {
    const {root,c,popup,container,paintTooltipParentContent}=dependencies;
    const trigger={classList:{toggle(){}},setAttribute(){},removeAttribute(){}},
      originalOpenClasses=new Set(),description='',open=true,presentation=undefined,back=undefined,
      arrow=undefined,presets=[],context={},styleOwner=root,fading=false;
    let phase='enter',placement='bottom';
    const displayed=()=>true,popupProps=()=>c,state=()=>({key:'static',classNames:{}}),
      family=()=>"popover",styleHashClass=()=>'',part=()=>{},writeTooltipVariables=()=>{},
      loadContent=()=>{};
    const showArrow=${arrows.get("showArrow")};
    const paint=${arrows.get("paint")};
    return {paint,finish(){phase='';paint()}};
  }`,
    { loader: "ts", target: "es2022" },
  );
  makePaint = new Function(paint.code)();
});
after(async () => {
  if (originalTemplate) Object.defineProperty(globalThis, "HTMLTemplateElement", originalTemplate);
  else delete globalThis.HTMLTemplateElement;
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("Tooltip parent supports either mount order and reads the sole live getters", () => {
  for (const parentFirst of [true, false]) {
    const source = new Source(),
      seen = [];
    let open = false,
      title = 0,
      parent,
      stop;
    const register = () =>
        bridge.registerTooltipParent(source, { open: () => open, title: () => title }),
      observe = () =>
        bridge.observeTooltipParent(source, () => seen.push(bridge.readTooltipParent(source)));
    if (parentFirst) {
      parent = register();
      stop = observe();
    } else {
      stop = observe();
      parent = register();
    }
    assert.deepEqual(seen, [{ open: false, title: 0 }]);
    open = true;
    title = "next";
    parent.sync();
    assert.deepEqual(seen.at(-1), { open: true, title: "next" });
    parent.dispose();
    stop();
    assert.equal(bridge.readTooltipParent(source), undefined);
  }
});

test("Tooltip registrations use real source identity and stale cleanup preserves the next controller", () => {
  const source = new Source("same"),
    other = new Source("same");
  let count = 0;
  const old = bridge.registerTooltipParent(source, { open: () => false, title: () => 0 }),
    stop = bridge.observeTooltipParent(source, () => count++);
  assert.equal(bridge.readTooltipParent(other), undefined);
  assert.throws(
    () => bridge.registerTooltipParent(source, { open: () => true, title: () => 1 }),
    /duplicate/,
  );
  assert.throws(() => bridge.observeTooltipParent(source, () => {}), /duplicate/);
  old.dispose();
  stop();
  const next = bridge.registerTooltipParent(source, { open: () => true, title: () => 2 }),
    end = bridge.observeTooltipParent(source, () => count++);
  old.dispose();
  stop();
  next.sync();
  assert.equal(count, 3);
  assert.deepEqual(bridge.readTooltipParent(source), { open: true, title: 2 });
  assert.throws(() => old.sync(), /disposed/);
  assert.throws(
    () => bridge.registerTooltipParent({ id: "same" }, { open: () => true, title: () => 1 }),
    /invalid/,
  );
  end();
  next.dispose();
});

function scalarHarness({ binding = true, kind = "tooltip", content = false } = {}) {
  const root = new Source(),
    log = [],
    container = {
      textContent: "",
      replaceChildren(fragment) {
        this.textContent = fragment.html;
      },
    },
    c = {
      open: false,
      controlled: false,
      binding: binding ? { model: "latent" } : undefined,
      hasTitle: true,
      overlay: content ? { titleRenderable: false, contentRenderable: true } : undefined,
      onChange: { kind: "local" },
      unique: "",
      fresh: false,
    },
    context = {
      models: { read: () => false, write: () => log.push("model") },
      events: { emit: (_root, _name, _binding, value) => log.push(value) },
      captureTree: () => new Map(),
      destroyOwned: () => {},
      mountOwned: () => {},
      restoreTree: () => {},
    };
  const controller = makeScalar({
    root,
    c,
    context,
    owner: { signal: { aborted: false } },
    source: { innerHTML: "original Go content" },
    container,
    tooltipGateEnabled: () => true,
    family: () => kind,
    ...bridge,
  });
  return { root, log, container, controller, c };
}
test("actual Tooltip controlled parent preserves 0, empty React scalars and trigger proposals without model writes", () => {
  const { root, log, container, controller } = scalarHarness();
  let open = false,
    title = 0;
  const parent = bridge.registerTooltipParent(root, { open: () => open, title: () => title });
  assert.equal(controller.actual(), false);
  assert.equal(controller.hasTitle(), true);
  controller.propose(true);
  assert.deepEqual(log, [true]);
  assert.equal(controller.actual(), false);
  assert.equal(controller.desired(), false);
  for (const [value, hasTitle, text] of [
    [0, true, "0"],
    [-0, true, "0"],
    [true, true, ""],
    [false, false, ""],
    ["", false, ""],
    [null, false, ""],
    [undefined, false, ""],
    ["<b>safe</b>", true, "<b>safe</b>"],
  ]) {
    title = value;
    open = true;
    controller.change();
    assert.equal(controller.hasTitle(), hasTitle);
    assert.equal(controller.actual(), true, "parent open is controlled even without a title");
    assert.equal(container.textContent, text);
  }
  title = false;
  open = false;
  controller.change();
  controller.propose(true);
  assert.deepEqual(
    log,
    [true],
    "native noTitle suppresses the callback, not the controlled getter",
  );
  parent.dispose();
});

test("parent sync propagates getter/controller errors and registers the existing presentation rollback", () => {
  const source = new Source(),
    failure = new Error("child rejected"),
    undos = [];
  let fail = true;
  const stop = bridge.observeTooltipParent(source, () => {
    if (fail) throw failure;
  });
  assert.throws(
    () => bridge.registerTooltipParent(source, { open: () => true, title: () => 0 }),
    (error) => error === failure,
  );
  assert.equal(bridge.readTooltipParent(source), undefined);
  fail = false;
  const parent = bridge.registerTooltipParent(source, {
    open: () => {
      if (fail) throw failure;
      return true;
    },
    title: () => 0,
  });
  fail = true;
  assert.throws(
    () => bridge.readTooltipParent(source),
    (error) => error === failure,
  );
  stop();
  parent.dispose();
  const parentFirst = bridge.registerTooltipParent(source, { open: () => true, title: () => 0 });
  assert.throws(
    () =>
      bridge.observeTooltipParent(source, () => {
        throw failure;
      }),
    (error) => error === failure,
  );
  const undo = () => {},
    sync = makeSync({
      ready: true,
      owner: { signal: { aborted: false } },
      context: { events: { onRollback: (f) => undos.push(f) } },
      localCheckpoint: () => undo,
      busy: false,
      change: () => {},
      transact: () => {
        throw failure;
      },
    });
  const end = bridge.observeTooltipParent(source, () => {});
  assert.throws(sync, (error) => error === failure);
  assert.deepEqual(undos, [undo]);
  end();
  parentFirst.dispose();
});

test("actual Tooltip parent sync refreshes only a retained active Unique candidate", () => {
  const root = new Source(),
    requests = [];
  let candidate = true,
    title = "first";
  const change = makeChange({
    root,
    c: { unique: "group", enterDelay: 100, leaveDelay: 200 },
    actual: () => true,
    group: {
      keeps: (node) => node === root && candidate,
      request: (id, open, delay) => requests.push({ id, open, delay, title }),
    },
    drawTitle: () => {},
    align: () => {},
    paint: () => {},
  });
  change();
  assert.deepEqual(requests, [], "ordinary Tooltip updates preserve their original request path");
  title = "updated";
  change(true);
  assert.deepEqual(requests, [{ id: root.id, open: true, delay: 0, title: "updated" }]);
  candidate = false;
  title = "non-owner";
  change(true);
  assert.equal(requests.length, 1, "a still-open noncandidate cannot steal the Unique owner");
});

test("Tooltip title-only parent preserves absent open and the existing hover/binding proposal path", () => {
  for (const binding of [false, true]) {
    const { root, log, container, controller } = scalarHarness({ binding });
    let title = 0;
    const parent = bridge.registerTooltipParent(root, { title: () => title });
    assert.deepEqual(bridge.readTooltipParent(root), { title: 0 });
    assert.equal(Object.hasOwn(bridge.readTooltipParent(root), "open"), false);
    assert.equal(controller.actual(), false);
    controller.propose(true);
    assert.deepEqual(
      log,
      binding ? ["model", true] : [true],
      "title-only content preserves the original binding write and user callback",
    );
    assert.equal(controller.desired(), true);
    title = "updated";
    controller.change();
    assert.equal(controller.title(), "updated");
    assert.equal(
      controller.actual(),
      !binding,
      "only the unbound hover path opens locally; the controlled model fixture remains false",
    );
    if (!binding) assert.equal(container.textContent, "updated");
    else
      assert.equal(
        container.textContent,
        "",
        "a closed nonfresh popup retains its existing hidden-content behavior",
      );
    parent.dispose();
    const invalid = bridge.registerTooltipParent(root, { open: () => undefined, title: () => 0 });
    assert.throws(() => bridge.readTooltipParent(root), /open must be boolean/);
    invalid.dispose();
  }
});

test("Popover open-only parent retains real content gating and receives the original proposal", () => {
  const { root, controller, c } = scalarHarness({ binding: false, kind: "popover", content: true });
  let open = false;
  const proposals = [];
  const parent = bridge.registerTooltipParent(root, {
    open: () => open,
    change: (next) => {
      proposals.push(next);
      open = next;
    },
  });
  assert.deepEqual(bridge.readTooltipParent(root), { open: false });
  controller.propose(true);
  assert.deepEqual(proposals, [true]);
  assert.equal(controller.actual(), true);
  controller.propose(false);
  assert.deepEqual(proposals, [true, false]);
  assert.equal(controller.actual(), false);
  c.overlay.contentRenderable = false;
  controller.propose(true);
  assert.deepEqual(
    proposals,
    [true, false],
    "empty real Popover content still gates trigger proposals",
  );
  parent.dispose();
});

test("Tooltip repaints parent presentation after its own motion and placement classes", () => {
  const root = new Source("color-popover"),
    popup = { dataset: {}, className: "" },
    content = { dataset: {}, className: "" };
  root.dataset = {};
  const controller = makePaint({
    root,
    popup,
    container: content,
    c: {
      openClass: "",
      prefix: "ant-popover",
      antPrefix: "ant",
      motionName: "ant-zoom-big",
      color: "",
      rootClass: "",
    },
    paintTooltipParentContent: bridge.paintTooltipParentContent,
  });
  const seen = [];
  const parent = bridge.registerTooltipParent(root, {
    open: () => true,
    paintContent: (body, overlay) => {
      assert.equal(body, content);
      assert.equal(overlay, popup);
      seen.push(overlay.className);
      overlay.className += " provider-popup";
    },
  });
  controller.paint();
  assert.match(popup.className, /provider-popup$/);
  assert.match(seen[0], /zoom-big-enter/);
  controller.finish();
  assert.match(popup.className, /provider-popup$/);
  assert.doesNotMatch(seen[1], /zoom-big-enter/);
  parent.dispose();
  controller.paint();
  assert.doesNotMatch(popup.className, /provider-popup/);
  assert.equal(seen.length, 2);
});
