import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { build } from "esbuild";

const saved = new Map(
  ["HTMLElement", "document"].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]),
);
const connected = new Map();
let api;
class Element {
  constructor(id = "carousel") {
    this.id = id;
    this.dataset = { antgoComponent: "carousel" };
    this.isConnected = false;
  }
}
function connect(node) {
  const previous = connected.get(node.id);
  if (previous) previous.isConnected = false;
  node.isConnected = true;
  connected.set(node.id, node);
}
function controller(name, events) {
  return {
    prepare(action) {
      events.push([name, "prepare", action]);
      return {
        commit: () => events.push([name, "commit"]),
        rollback: () => events.push([name, "rollback"]),
      };
    },
  };
}
before(async () => {
  Object.assign(globalThis, {
    HTMLElement: Element,
    document: { getElementById: (id) => connected.get(id) ?? null },
  });
  const output = await build({
    entryPoints: [new URL("../../components/carousel/control.ts", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

test("a prepared Carousel command resolves the committed same-ID replacement controller", () => {
  const oldRoot = new Element("prepared-carousel"),
    nextRoot = new Element(oldRoot.id),
    events = [];
  connect(oldRoot);
  const disposeOld = api.registerCarousel(oldRoot, controller("old", events)),
    action = { action: "goTo", slide: 2, dontAnimate: true },
    prepared = api.prepareCommand(oldRoot, action);
  assert.deepEqual(events, [], "controller preparation must wait for the committed owner");
  connect(nextRoot);
  const disposeNext = api.registerCarousel(nextRoot, controller("next", events));
  disposeOld();
  prepared.commit();
  assert.deepEqual(events, [
    ["next", "prepare", action],
    ["next", "commit"],
  ]);
  prepared.rollback();
  prepared.rollback();
  assert.deepEqual(events.slice(2), [["next", "rollback"]]);
  disposeNext();
});

test("stale Carousel rollback and disposal cannot affect a successor on either node identity", () => {
  for (const replaceNode of [false, true]) {
    const root = new Element(`identity-${replaceNode}`),
      events = [];
    connect(root);
    const disposeOld = api.registerCarousel(root, controller("old", events)),
      oldCommand = api.prepareCommand(root, { action: "next" });
    oldCommand.commit();
    disposeOld();
    const nextRoot = replaceNode ? new Element(root.id) : root;
    connect(nextRoot);
    const disposeNext = api.registerCarousel(nextRoot, controller("next", events));
    disposeOld();
    oldCommand.rollback();
    assert.equal(events.filter((entry) => entry[1] === "rollback").length, 0);
    const nextCommand = api.prepareCommand(nextRoot, { action: "prev" });
    nextCommand.commit();
    nextCommand.rollback();
    assert.deepEqual(events.slice(2), [
      ["next", "prepare", { action: "prev" }],
      ["next", "commit"],
      ["next", "rollback"],
    ]);
    disposeNext();
    assert.throws(() => api.prepareCommand(nextRoot, { action: "next" }).commit(), /not mounted/);
  }
});

test("invalid Carousel controls fail before any controller preparation", () => {
  const root = new Element("validation-carousel"),
    events = [];
  connect(root);
  const dispose = api.registerCarousel(root, controller("actual", events));
  assert.throws(() => api.registerCarousel(root, controller("duplicate", events)), /duplicate/);
  for (const raw of [
    null,
    {},
    { action: "jump" },
    { action: "goTo" },
    { action: "goTo", slide: Number.POSITIVE_INFINITY },
    { action: "goTo", slide: Number.NaN },
    { action: "goTo", slide: "2" },
    { action: "goTo", slide: 2, dontAnimate: "yes" },
    { action: "next", slide: 0 },
    { action: "prev", dontAnimate: false },
    { action: "pause", playType: "update" },
    { action: "autoPlay", playType: "play" },
  ]) {
    assert.throws(() => api.prepareCommand(root, raw));
    assert.deepEqual(events, []);
  }
  for (const action of [
    { action: "next" },
    { action: "prev" },
    { action: "goTo", slide: -1.25, dontAnimate: false },
    { action: "autoPlay", playType: "blur" },
    { action: "play" },
    { action: "pause" },
  ])
    api.prepareCommand(root, action).commit();
  assert.equal(events.filter((entry) => entry[1] === "prepare").length, 6);
  dispose();
});
