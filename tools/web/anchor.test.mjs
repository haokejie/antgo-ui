import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
assert.equal(require("antd/package.json").version, "6.6.7");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-anchor-"));
const target = path.join(temporary, "geometry.mjs");
await build({
  entryPoints: [new URL("../../components/anchor/geometry.ts", import.meta.url).pathname],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: target,
});
const candidate = await import(pathToFileURL(target).href);
const native = await readFile(require.resolve("antd/lib/anchor/Anchor.js"), "utf8"),
  ast = ts.createSourceFile("Anchor.js", native, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
let current, offset;
const visit = (node) => {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "getInternalCurrentAnchor")
    current = node.initializer.getText(ast);
  if (ts.isFunctionDeclaration(node) && node.name?.text === "getOffsetTop")
    offset = node.getText(ast);
  ts.forEachChild(node, visit);
};
visit(ast);
assert.ok(current && offset);

test("native raw fragment selection preserves registration ties, bounds and per-link offsets", () => {
  for (const list of [
    ["#one", "#two", "#same"],
    ["#two", "#one", "#same"],
    ["url#one", "#one#two", "#bad\n"],
    ["#hidden", "#missing"],
  ])
    for (const top of [-10, 0, 4, 5, 6, 40])
      for (const bound of [undefined, 0, 5, 20]) {
        const heights = { one: top, two: 5, same: 5, "one#two": -1, hidden: 0 };
        const offsets = { "#two": -1 };
        const expected = vm.runInNewContext(`(${current})(links,7,bounds,offsets)`, {
          links: list,
          bounds: bound,
          offsets,
          getCurrentContainer: () => ({}),
          sharpMatcherRegex: /#([^\t\r\n\f\v]+)$/,
          document: { getElementById: (id) => (Object.hasOwn(heights, id) ? { id } : null) },
          getOffsetTop: (node) => heights[node.id],
        });
        const sections = list.flatMap((href) => {
          const id = candidate.targetID(href);
          return id !== null && Object.hasOwn(heights, id)
            ? [
                {
                  href,
                  top: heights[id],
                  ...(Object.hasOwn(offsets, href) ? { offset: offsets[href] } : {}),
                },
              ]
            : [];
        });
        assert.equal(candidate.currentAnchor(sections, 7, bound), expected);
      }
});

test("native offset reads client rects and container borders without decoding hashes", () => {
  class Container {
    getBoundingClientRect() {
      return { top: 25 };
    }
  }
  const window = {},
    container = new Container();
  const prior = globalThis.window,
    priorElement = globalThis.HTMLElement;
  globalThis.window = window;
  globalThis.HTMLElement = Container;
  try {
    for (const rect of [
      { width: 10, height: 0, top: 70 },
      { width: 0, height: 0, top: 12 },
    ])
      for (const visible of [false, true])
        for (const parent of [window, container]) {
          const element = {
            getClientRects: () => (visible ? [1] : []),
            getBoundingClientRect: () => rect,
            ownerDocument: { documentElement: { clientTop: 3 } },
          };
          const expected = vm.runInNewContext(`${offset};getOffsetTop(element,container)`, {
            window,
            element,
            container: parent,
          });
          assert.equal(candidate.offsetTop(element, parent), expected);
        }
  } finally {
    globalThis.window = prior;
    globalThis.HTMLElement = priorElement;
  }
  assert.equal(candidate.targetID("#one%20two"), "one%20two");
  assert.equal(candidate.targetID("#one#two"), "one#two");
});

test("shared scroll runs match native cubic frames and keep cancellation per run", async () => {
  const output = path.join(temporary, "scroll.mjs");
  await build({
    entryPoints: [new URL("../../internal/browser/shared/scroll.ts", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: output,
  });
  const scroll = await import(pathToFileURL(output).href);
  const source = await readFile(require.resolve("antd/lib/_util/scrollTo.js"), "utf8"),
    tree = ts.createSourceFile(
      "scrollTo.js",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
  let initializer;
  const find = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "scrollTo")
      initializer = node.initializer.getText(tree);
    ts.forEachChild(node, find);
  };
  find(tree);
  assert.ok(initializer);
  function environment() {
    let now = 0,
      next = 0;
    const frames = new Map(),
      positions = [];
    const raf = (fn) => {
      frames.set(++next, fn);
      return next;
    };
    raf.cancel = (id) => frames.delete(id);
    class Window {
      pageYOffset = 20;
      pageXOffset = 0;
      scrollTo(_x, y) {
        this.pageYOffset = y;
        positions.push(y);
      }
    }
    const target = new Window();
    return {
      Window,
      target,
      positions,
      raf,
      now: () => now,
      frame(time) {
        now = time;
        const batch = [...frames.values()];
        frames.clear();
        for (const fn of batch) fn();
      },
      frames,
    };
  }
  const native = environment();
  let nativeFinished = 0;
  const fn = vm.runInNewContext(`(${initializer})`, {
    window: native.target,
    Date: { now: native.now },
    _util: { raf: native.raf },
    _getScroll: { default: (target) => target.pageYOffset },
    _is: {
      isWindow: (target) => target === native.target,
      isDocument: () => false,
      isFunction: (value) => typeof value === "function",
    },
    _easings: require("antd/lib/_util/easings"),
  });
  fn(920, { getContainer: () => native.target, callback: () => nativeFinished++ });
  const sdk = environment(),
    keys = ["Window", "Document", "window", "requestAnimationFrame", "cancelAnimationFrame"],
    prior = Object.fromEntries(keys.map((name) => [name, globalThis[name]])),
    originalNow = Date.now;
  Object.assign(globalThis, {
    Window: sdk.Window,
    Document: class {},
    window: sdk.target,
    requestAnimationFrame: sdk.raf,
    cancelAnimationFrame: sdk.raf.cancel,
  });
  Date.now = sdk.now;
  try {
    let finished = 0;
    scroll.createScrollRun({ target: sdk.target, to: 920, onFinish: () => finished++ });
    for (const time of [16, 225, 450]) {
      native.frame(time);
      sdk.frame(time);
    }
    assert.deepEqual(sdk.positions, native.positions);
    assert.equal(finished, nativeFinished);
    const a = scroll.createScrollRun({
      target: sdk.target,
      to: 100,
      onFinish: () => {
        throw Error("cancelled run finished");
      },
    });
    let second = 0;
    scroll.createScrollRun({ target: sdk.target, to: 300, onFinish: () => second++ });
    a.cancel();
    sdk.frame(900);
    assert.equal(second, 1);
    assert.equal(sdk.target.pageYOffset, 300);
  } finally {
    Object.assign(globalThis, prior);
    Date.now = originalNow;
  }
});

test("Region and Tooltip origins admit only valid four-part Anchor contexts", async () => {
  const output = path.join(temporary, "anchor-layout.mjs");
  await build({
    entryPoints: [new URL("../../internal/browser/shared/compact.ts", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: output,
  });
  const compact = await import(pathToFileURL(output).href);
  const frame = () => ({
    owner: "anchor-owner",
    direction: "vertical",
    semantics: {
      key: "static",
      classNames: { itemTitle: "title" },
      styles: [{ part: "indicator", properties: { top: "0px" }, order: ["top"] }],
    },
  });
  compact.validateAnchorContext(frame());
  for (const mutate of [
    (value) => {
      value.owner = "";
    },
    (value) => {
      value.owner = "bad owner";
    },
    (value) => {
      value.direction = "invalid";
    },
    (value) => {
      value.semantics.key = "invalid";
    },
    (value) => {
      value.semantics.classNames.itemIcon = "invalid";
    },
    (value) => {
      value.semantics.styles[0].order = ["top", "top"];
    },
  ]) {
    const invalid = frame();
    mutate(invalid);
    assert.throws(() => compact.validateAnchorContext(invalid));
    for (const provider of [false, true]) {
      const layout = provider
        ? { tooltipUnique: "provider", tooltipProvider: { theme: "theme", anchor: invalid } }
        : { tooltipUnique: "", anchor: invalid };
      assert.throws(() => compact.readLayout({ dataset: { antgoLayout: JSON.stringify(layout) } }));
    }
  }
});

after(async () => {
  await rm(temporary, { recursive: true, force: true });
});
