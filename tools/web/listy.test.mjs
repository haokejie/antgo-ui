import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "../..");
const rc = path.dirname(require.resolve("@rc-component/listy/package.json"));
const ant = path.dirname(require.resolve("antd/package.json"));
const bundled = await build({
  entryPoints: [path.join(root, "components/listy/native_gen.mjs")],
  nodePaths: [path.join(root, "tools/web/node_modules")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const native = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`
);
const virtual = await build({
  entryPoints: [path.join(root, "internal/browser/shared/virtual-list.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const shared = await import(
  `data:text/javascript;base64,${Buffer.from(virtual.outputFiles[0].text).toString("base64")}`
);
const react = {
  createElement: (type, props, ...children) => ({
    type,
    props: { ...props, children: children.length === 1 ? children[0] : children },
  }),
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  forwardRef: (fn) => fn,
  useRef: () => ({ current: null }),
  useImperativeHandle: () => {},
};
function original(file, overrides = {}) {
  const cache = new Map();
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const local = createRequire(filename),
      module = new Module(filename);
    cache.set(filename, module);
    module.require = (name) => {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name === "react") return react;
      if (name === "@rc-component/util") return { useEvent: (fn) => fn };
      const resolved = local.resolve(name);
      if (resolved.startsWith(path.join(rc, "lib"))) return load(resolved);
      return local(name);
    };
    module._compile(readFileSync(filename, "utf8"), filename);
    return module.exports;
  }
  return load(file);
}
const groups = original(path.join(rc, "lib/hooks/useGroupSegments.js")).default;
const flatten = original(path.join(rc, "lib/VirtualList/useFlattenRows.js")).default;

test("original CJS grouping and flatten keep first-seen groups, original indices and tagged key collisions", () => {
  const items = [
    { id: 1, group: "b" },
    { id: "1", group: 0 },
    { id: "c", group: "b" },
    { id: "d", group: "" },
    { id: "e", group: 0 },
  ];
  for (const grouped of [false, true]) {
    const group = grouped ? { key: (item) => item.group } : undefined;
    const map = groups(items, group),
      expected = flatten(items, map, (item) => item.id, group);
    const actualGroups = native.groupSegments(items, group?.key);
    assert.deepEqual(
      actualGroups,
      Array.from(map, ([key, items]) => ({ key, items })),
    );
    const plan = native.flattenRows(items, actualGroups, (item) => item.id, grouped);
    assert.deepEqual(plan.rows, expected.rows);
    assert.deepEqual(plan.groupKeys, expected.groupKeys);
    assert.deepEqual(
      plan.groupItems,
      Array.from(expected.groupKeyToItems, ([key, items]) => ({ key, items })),
    );
  }
  assert.equal(native.itemKey(items[0], "id"), 1);
  assert.equal(
    native.itemKey(items[0], (item) => item.id),
    1,
  );
  assert.equal(native.toTaggedKey(1, "item"), native.toTaggedKey("1", "item"));
  assert.notEqual(native.toTaggedKey("x", "item"), native.toTaggedKey("x", "group"));
});

test("original CJS sticky header keeps tolerance, next-group push and falsy group keys", () => {
  const GroupHeader = original(path.join(rc, "lib/GroupHeader.js")).default;
  const hook = original(path.join(rc, "lib/VirtualList/useStickyGroupHeader.js"), {
    "../GroupHeader": { __esModule: true, default: GroupHeader },
  }).default;
  function renderedHeaders(node, result = []) {
    if (Array.isArray(node)) for (const child of node) renderedHeaders(child, result);
    else if (node && typeof node === "object") {
      if (node.type === GroupHeader) result.push(node);
      renderedHeaders(node.props?.children, result);
    }
    return result;
  }
  const groupKeys = [0, "", "last"],
    groupItems = [
      { key: 0, items: ["a"] },
      { key: "", items: ["b"] },
      { key: "last", items: ["c"] },
    ];
  const sizes = new Map([
    ["group:0", { top: 0, bottom: 30 }],
    ["group:", { top: 100, bottom: 140 }],
    ["group:last", { top: 200, bottom: 220 }],
  ]);
  const getSize = (key) => sizes.get(key);
  for (const scrollTop of [0, 70, 99, 100, 180, 200]) {
    const input = {
      enabled: true,
      grouped: true,
      groupKeys,
      groupItems,
      prefixCls: "ant-listy",
      getSize,
      scrollTop,
      virtual: true,
      headerStyle: { top: 999, color: "red" },
    };
    const fn = hook({
      enabled: true,
      group: {},
      groupKeys,
      groupKeyToItems: new Map(groupItems.map((group) => [group.key, group.items])),
      prefixCls: "ant-listy",
      listRef: { current: { nativeElement: {} } },
      headerStyle: input.headerStyle,
    });
    const rendered = renderedHeaders(fn({ getSize, scrollTop, virtual: true }));
    assert.equal(rendered.length, 1, "the original Portal tree contains one actual GroupHeader");
    const expected = rendered[0].props;
    assert.equal(expected.fixed, true);
    const actual = native.stickyHeader(input);
    assert.ok(
      groupKeys.includes(actual.key),
      "DTO key is the actual group key, including 0 and empty string",
    );
    assert.ok(Array.isArray(actual.items));
    assert.ok(Object.hasOwn(actual.style, "top"));
    assert.equal(Number.isFinite(actual.style.top), true);
    if (scrollTop === 0) assert.equal(actual.key, 0);
    if (scrollTop === 180) assert.equal(actual.style.top, -20);
    assert.deepEqual(actual, {
      key: expected.groupKey,
      items: expected.groupItems,
      className: expected.className,
      style: expected.style,
    });
  }
  for (const patch of [
    { enabled: false },
    { grouped: false },
    { virtual: false },
    { groupKeys: [] },
    { containerAvailable: false },
  ])
    assert.equal(
      native.stickyHeader({
        enabled: true,
        grouped: true,
        groupKeys,
        groupItems,
        prefixCls: "ant-listy",
        getSize,
        scrollTop: 0,
        virtual: true,
        ...patch,
      }),
      null,
    );
});

test("original CJS virtual scroll preserves key/group forwarding and source sticky offset callback", () => {
  const Virtual = original(path.join(rc, "lib/VirtualList/index.js"), {
    "@rc-component/virtual-list": "virtual-list",
  }).default;
  const data = [
      { id: "a", group: 0 },
      { id: "b", group: 0 },
      { id: "c", group: "" },
    ],
    group = { key: (item) => item.group, title: () => null };
  const plan = native.flattenRows(
    data,
    native.groupSegments(data, group.key),
    (item) => item.id,
    true,
  );
  for (const config of [
    undefined,
    null,
    55,
    { left: 3, top: 7 },
    { groupKey: 0, align: "top", offset: 4 },
    { key: "b", align: "bottom", offset: 3 },
    { key: "c", align: "top", offset: 5 },
    { key: "a", align: "auto", offset: 0 },
  ]) {
    let imperative,
      expected,
      called = false;
    const list = {
      scrollTo: (value) => {
        called = true;
        expected = value;
      },
    };
    const React = {
      ...react,
      useRef: () => ({ current: list }),
      useImperativeHandle: (_ref, fn) => {
        imperative = fn();
      },
    };
    const Component = original(path.join(rc, "lib/VirtualList/index.js"), {
      "@rc-component/virtual-list": "virtual-list",
      react: React,
    }).default;
    Component(
      { data, group, rowKey: "id", sticky: true, prefixCls: "ant-listy", itemRender: () => null },
      {},
    );
    imperative.scrollTo(config);
    const actual = native.virtualScroll(config, {
      sticky: true,
      grouped: true,
      itemGroups: plan.itemGroups,
    });
    assert.equal(actual.called, called);
    if (typeof expected?.offset === "function") {
      assert.equal(typeof actual.config.offset, "function");
      for (const align of ["top", "bottom", "auto", undefined])
        for (const bottom of [40, NaN]) {
          const info = { align, getSize: () => ({ top: 10, bottom }) };
          assert.equal(actual.config.offset(info), expected.offset(info));
        }
      const { offset: _e, ...expectedRest } = expected,
        { offset: _a, ...actualRest } = actual.config;
      assert.deepEqual(actualRest, expectedRest);
    } else assert.deepEqual(actual.config, expected);
  }
  assert.equal(typeof Virtual, "function");
  assert.equal(
    native.virtualScroll(
      { key: "a" },
      { sticky: true, grouped: true, itemGroups: plan.itemGroups, containerAvailable: false },
    ).called,
    false,
  );
});

test("original CJS raw scroll uses measured sticky margins temporarily and preserves zero coordinates", () => {
  const previousCSS = globalThis.CSS;
  globalThis.CSS = { escape: (value) => String(value) };
  try {
    for (const config of [
      undefined,
      null,
      0,
      { left: 0, top: 0 },
      { key: "a", align: "top", offset: 5 },
      { key: "a", align: "bottom", offset: 5 },
      { groupKey: "g", align: "auto", offset: 0 },
    ]) {
      const actions = [],
        margins = { scrollMarginTop: "2px", scrollMarginBottom: "3px" };
      let addressedKey, imperative;
      const target = {
        style: margins,
        closest: () => ({
          querySelector: () => ({
            getBoundingClientRect: () => ({ height: 0, top: 10, bottom: 42 }),
            offsetHeight: 33,
          }),
        }),
        scrollIntoView: (options) =>
          actions.push({
            type: "target",
            key: addressedKey,
            options,
            marginTop: margins.scrollMarginTop,
            marginBottom: margins.scrollMarginBottom,
          }),
      };
      const holder = {
        set scrollTop(value) {
          actions.push({ type: "top", value });
        },
        set scrollLeft(value) {
          actions.push({ type: "left", value });
        },
        querySelector(selector) {
          addressedKey = selector.slice(11, -2);
          return target;
        },
      };
      const React = {
        ...react,
        useRef: () => ({ current: holder }),
        useImperativeHandle: (_ref, fn) => {
          imperative = fn();
        },
      };
      const hook = original(path.join(rc, "lib/RawList/useRawListScroll.js"), {
        react: React,
      }).default;
      hook(null, "ant-listy", true);
      imperative.scrollTo(config);
      const input = {
        prefixCls: "ant-listy",
        stickyGroup: true,
        header: { rect: { height: 0, top: 10, bottom: 42 }, offsetHeight: 33 },
        previousMarginTop: "2px",
        previousMarginBottom: "3px",
      };
      assert.deepEqual(native.rawScroll(config, input), {
        actions,
        restoredMargins: { top: margins.scrollMarginTop, bottom: margins.scrollMarginBottom },
      });
    }
  } finally {
    if (previousCSS === undefined) delete globalThis.CSS;
    else globalThis.CSS = previousCSS;
  }
});

test("original CJS antd defaults/token itemHeight and RawList layout retain presence; virtual math stays shared", () => {
  for (const virtual of [undefined, null, false, true])
    for (const contextVirtual of [undefined, false, true]) {
      const token = { fontHeight: 22, paddingSM: 12, Listy: { itemPaddingBlock: 0 } };
      const React = { ...react, useContext: () => ({ virtual: contextVirtual }) };
      const wrapper = original(path.join(ant, "lib/listy/index.js"), {
        react: React,
        "@rc-component/listy": "listy",
        "../_util/hooks/useMergeSemantic": {
          useMergeSemantic: () => [{}, {}],
          useSemanticRootStyle: () => ({}),
        },
        "../config-provider/context": {
          ConfigContext: {},
          useComponentConfig: () => ({ getPrefixCls: () => "ant-listy" }),
        },
        "../config-provider/hooks/useCSSVarCls": () => "",
        "../theme/internal": { useToken: () => [null, token] },
        "./style": () => ["", ""],
      }).default;
      const node = wrapper({ virtual }, {});
      assert.deepEqual(native.resolveOptions({ virtual, contextVirtual, token }), {
        virtual: node.props.virtual,
        itemHeight: node.props.itemHeight,
      });
    }
  const Raw = original(path.join(rc, "lib/RawList/index.js")).default;
  for (const height of [undefined, 0, 200]) {
    const props = {
      data: [],
      rowKey: "id",
      prefixCls: "ant-listy",
      direction: "rtl",
      height,
      classNames: { root: "local" },
      styles: { root: { maxHeight: 123, color: "red" } },
      itemRender: () => null,
    };
    const node = Raw(props, {}),
      plan = native.rawLayout(props);
    assert.deepEqual(plan, { className: node.props.className, style: node.props.style });
  }
  assert.equal(native.calculateRange.toString(), shared.calculateRange.toString());
  assert.equal(native.calculateScrollTarget.toString(), shared.calculateScrollTarget.toString());
});

function virtualOriginal(file, React, utilities = {}) {
  const base = path.dirname(require.resolve("@rc-component/virtual-list/package.json")),
    cache = new Map();
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const local = createRequire(filename),
      module = new Module(filename);
    cache.set(filename, module);
    module.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/util") return utilities;
      const resolved = local.resolve(name);
      if (resolved.startsWith(path.join(base, "lib"))) return load(resolved);
      return local(name);
    };
    module._compile(readFileSync(filename, "utf8"), filename);
    return module.exports;
  }
  return load(path.join(base, "lib", file));
}

test("original CJS ScrollBar exposes exact geometry, track and scaled RTL thumb conversions", () => {
  const before = globalThis.window;
  globalThis.window = { scrollX: 13, scrollY: 17, addEventListener() {}, removeEventListener() {} };
  try {
    for (const horizontal of [false, true])
      for (const rtl of [false, true]) {
        const calls = [];
        let stateIndex = 0,
          refIndex = 0;
        const rect = { left: 10, right: 210, top: 20, width: 200, height: 100 };
        const raf = (fn) => {
          fn();
          return 0;
        };
        raf.cancel = () => {};
        const React = {
          ...react,
          useState: () => [[false, null, null, true][stateIndex++], () => {}],
          useRef: (initial) => ({
            current: refIndex++ === 0 ? { getBoundingClientRect: () => rect } : initial,
          }),
          useEffect: () => {},
        };
        const ScrollBar = virtualOriginal("ScrollBar.js", React, {
          raf,
          useEvent: (fn) => fn,
        }).default;
        const input = {
          prefixCls: "ant-listy",
          horizontal,
          rtl,
          scrollOffset: 73,
          scrollRange: 500,
          containerSize: 200,
          visible: true,
        };
        const plan = native.scrollbar(input),
          node = ScrollBar(
            { ...input, spinSize: plan.spinSize, onScroll: (value) => calls.push(value) },
            {},
          );
        assert.deepEqual(plan.style, node.props.style);
        assert.deepEqual(plan.thumbStyle, node.props.children.props.style);
        assert.equal(plan.className, node.props.className);
        for (const point of [-20, 65, 300]) {
          calls.length = 0;
          node.props.onMouseDown({
            button: 0,
            target: null,
            pageX: point + 13,
            pageY: point + 17,
            preventDefault() {},
            stopPropagation() {},
          });
          assert.equal(native.scrollToTrack({ ...plan, rect, point, horizontal, rtl }), calls[0]);
        }
        const moves = [];
        stateIndex = 0;
        refIndex = 0;
        let move;
        const moveWindow = {
          ...globalThis.window,
          addEventListener(type, fn) {
            if (type === "mousemove") move = fn;
          },
        };
        globalThis.window = moveWindow;
        const MovingReact = {
          ...React,
          useState: () => [[true, 60, 25, true][stateIndex++], () => {}],
          useEffect: (fn) => {
            fn();
          },
        };
        // The first source effect attaches touch listeners to the actual two refs.
        MovingReact.useRef = (initial) => ({
          current:
            refIndex++ < 2
              ? {
                  getBoundingClientRect: () => rect,
                  contains: () => false,
                  addEventListener() {},
                  removeEventListener() {},
                }
              : initial,
        });
        const Moving = virtualOriginal("ScrollBar.js", MovingReact, {
          raf,
          useEvent: (fn) => fn,
        }).default;
        Moving(
          {
            ...input,
            showScrollBar: true,
            spinSize: plan.spinSize,
            onStartMove() {},
            onStopMove() {},
            onScroll: (value) => moves.push(value),
          },
          {},
        );
        move({ pageX: 103, pageY: 107 });
        assert.equal(
          native.scrollByThumb({
            ...plan,
            rect,
            point: 90,
            pageXY: 60,
            startTop: 25,
            containerSize: 200,
            horizontal,
            rtl,
            dragging: true,
          }),
          moves[0],
        );
        assert.equal(native.getPageXY({ pageX: 103, pageY: 107 }, horizontal), 90);
      }
  } finally {
    if (before === undefined) delete globalThis.window;
    else globalThis.window = before;
  }
});

class InputSurface extends EventTarget {
  listeners = new Map();
  ownerDocument;
  clientWidth = 200;
  scrollTop = 25;
  addEventListener(type, fn, options) {
    super.addEventListener(type, fn, options);
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn, options) {
    super.removeEventListener(type, fn, options);
    this.listeners.get(type)?.delete(fn);
  }
  getBoundingClientRect() {
    return { top: 0, bottom: 100, width: 200, height: 100 };
  }
  contains(node) {
    return node === this;
  }
  get listenerCount() {
    return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
  }
}
function inputClock() {
  let id = 0;
  const frames = new Map(),
    timeouts = new Map(),
    intervals = new Map();
  return {
    raf: (fn, times = 1) => {
      frames.set(++id, { fn, times });
      return id;
    },
    cancelRaf: (id) => frames.delete(id),
    setTimeout: (fn, ms) => {
      timeouts.set(++id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => timeouts.delete(id),
    setInterval: (fn, ms) => {
      intervals.set(++id, { fn, ms });
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
    frame() {
      const jobs = [...frames];
      frames.clear();
      for (const [key, job] of jobs) {
        if (job.times > 1) frames.set(key, { ...job, times: job.times - 1 });
        else job.fn();
      }
    },
    tick() {
      for (const job of [...intervals.values()]) job.fn();
    },
    get pending() {
      return frames.size + timeouts.size + intervals.size;
    },
    clear() {
      frames.clear();
      timeouts.clear();
      intervals.clear();
    },
  };
}
const virtualListFile = require.resolve("@rc-component/virtual-list/lib/List.js");
const ast = require("typescript-ast").createSourceFile(
  virtualListFile,
  readFileSync(virtualListFile, "utf8"),
  99,
  true,
);
function originalNode(predicate) {
  let found;
  const ts = require("typescript-ast");
  const walk = (node) => {
    if (!found && predicate(node)) found = node;
    ts.forEachChild(node, walk);
  };
  walk(ast);
  assert.ok(found);
  return found;
}
const ts = require("typescript-ast");
const _sourceVariable = (name) =>
  originalNode((node) => ts.isVariableDeclaration(node) && node.name.getText(ast) === name);
const sourceFunction = (name) =>
  originalNode((node) => ts.isFunctionDeclaration(node) && node.name.getText(ast) === name).getText(
    ast,
  );
const originalMobile = originalNode(
  (node) =>
    ts.isCallExpression(node) &&
    node.expression.getText(ast).includes("_useMobileTouchMove.default"),
).arguments[2].getText(ast);
const originalWheelEffect = originalNode(
  (node) =>
    ts.isCallExpression(node) &&
    node.expression.getText(ast).includes("useLayoutEffect") &&
    node.arguments[0]?.getText(ast).includes("function onMozMousePixelScroll"),
).arguments[0].getText(ast);

test("original CJS frame wheel/mobile touch and real EventTarget owner keep one scrolling state and clean resources", () => {
  const before = globalThis.window;
  globalThis.window = { scrollX: 0, scrollY: 0 };
  function setup(useNative) {
    const holder = new InputSurface(),
      document = new InputSurface();
    holder.ownerDocument = document;
    const clock = inputClock(),
      values = [];
    let top = 25,
      control;
    const scroll = (value) => {
      top = value;
      values.push(value);
    };
    if (useNative)
      control = native.mountVirtualInput(holder, {
        enabled: () => true,
        inVirtual: () => true,
        top: () => top,
        max: () => 200,
        height: () => 100,
        itemHeight: () => 20,
        scroll,
        scheduler: clock,
      });
    else {
      const refs = [],
        cleanups = [];
      let index = 0;
      const React = {
        ...react,
        useRef(initial) {
          const key = index++;
          if (!refs[key]) refs[key] = { current: initial };
          return refs[key];
        },
        useEffect: (fn) => {
          const dispose = fn();
          if (dispose) cleanups.push(dispose);
        },
        useLayoutEffect: (fn) => {
          const dispose = fn();
          if (dispose) cleanups.push(dispose);
        },
      };
      const raf = clock.raf;
      raf.cancel = clock.cancelRaf;
      const globals = {
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
        setInterval: globalThis.setInterval,
        clearInterval: globalThis.clearInterval,
      };
      // The original hooks close over these clock functions; restore globals after mounting/actions.
      Object.assign(globalThis, {
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        setInterval: clock.setInterval,
        clearInterval: clock.clearInterval,
      });
      const util = { raf, useLayoutEffect: React.useLayoutEffect },
        componentRef = { current: holder };
      const origin = virtualOriginal("hooks/useOriginScroll.js", React, util).default(
        false,
        false,
        true,
        false,
      );
      const sync = Function(
        "setOffsetTop",
        "keepInRange",
        "componentRef",
        `return (${sourceFunction("syncScrollTop")});`,
      )(
        (fn) => scroll(fn(top)),
        (value) => shared.keepInRange(value, 200),
        componentRef,
      );
      const [wheel, firefox] = virtualOriginal("hooks/useFrameWheel.js", React, util).default(
        true,
        false,
        false,
        true,
        false,
        false,
        (delta, horizontal) => {
          if (!horizontal) sync((value) => value + delta);
        },
      );
      const mobileCallback = Function(
        "originScroll",
        "onRawWheel",
        `return (${originalMobile});`,
      )(origin, wheel);
      virtualOriginal("hooks/useMobileTouchMove.js", React, util).default(
        true,
        componentRef,
        mobileCallback,
      );
      virtualOriginal("hooks/useScrollDrag.js", React, util).default(true, componentRef, (offset) =>
        sync((value) => value + offset),
      );
      virtualOriginal("hooks/useDragEdgeScroll.js", React, util).default(
        true,
        componentRef,
        100,
        20,
        (offset) => sync((value) => value + offset),
      );
      const cleanup = Function(
        "componentRef",
        "onRawWheel",
        "onFireFoxScroll",
        "useVirtual",
        "isScrollAtTop",
        "isScrollAtBottom",
        `return (${originalWheelEffect})();`,
      )(componentRef, wheel, firefox, true, false, false);
      cleanups.push(cleanup);
      control = {
        dispose() {
          for (const cleanup of cleanups) cleanup();
          clock.clear();
          Object.assign(globalThis, globals);
        },
      };
    }
    return {
      holder,
      document,
      clock,
      values,
      control,
      get top() {
        return top;
      },
    };
  }
  const event = (type, fields) => Object.assign(new Event(type, { cancelable: true }), fields);
  try {
    const expected = setup(false),
      actual = setup(true);
    for (const side of [expected, actual]) {
      const e = event("wheel", { deltaX: 0, deltaY: 20, shiftKey: false });
      side.holder.dispatchEvent(e);
      assert.equal(e.defaultPrevented, true);
      side.clock.frame();
      side.holder.dispatchEvent(event("touchstart", { touches: [{ pageX: 50, pageY: 80 }] }));
      side.holder.dispatchEvent(event("touchmove", { touches: [{ pageX: 50, pageY: 60 }] }));
      side.clock.frame();
      side.clock.tick();
      side.clock.frame();
      side.holder.dispatchEvent(event("touchend", { touches: [] }));
    }
    assert.deepEqual(actual.values, expected.values);
    assert.ok(actual.values.length >= 3);
    // Owner removal during an active gesture must release holder/document listeners and every RAF/timer.
    actual.holder.dispatchEvent(event("touchstart", { touches: [{ pageX: 50, pageY: 80 }] }));
    actual.holder.dispatchEvent(event("touchmove", { touches: [{ pageX: 50, pageY: 60 }] }));
    actual.control.dispose();
    actual.control.dispose();
    assert.equal(actual.holder.listenerCount, 0);
    assert.equal(actual.document.listenerCount, 0);
    assert.equal(actual.clock.pending, 0);
    expected.control.dispose();
  } finally {
    if (before === undefined) delete globalThis.window;
    else globalThis.window = before;
  }
});
