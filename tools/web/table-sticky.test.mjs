import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { native as table } from "./table-native.mjs";

const require = createRequire(import.meta.url),
  rc = path.dirname(require.resolve("@rc-component/table/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json")),
  ts = require("typescript-ast");
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/table/package.json").version, "1.12.1");

function platform() {
  const frames = new Map();
  let sequence = 0;
  class Element extends EventTarget {
    parentElement = null;
    ownerDocument;
    top = 0;
    left = 0;
    offsetHeight = 0;
    clientHeight = 0;
    clientWidth = 0;
    scrollWidth = 0;
    scrollLeft = 0;
    scrollTop = 0;
    clientTop = 0;
    clientLeft = 0;
    listeners = new Map();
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
      return { top: this.top, left: this.left };
    }
    count() {
      return [...this.listeners.values()].reduce((n, items) => n + items.size, 0);
    }
  }
  const window = new Element();
  Object.assign(window, {
    HTMLElement: Element,
    SVGElement: class extends Element {},
    innerHeight: 400,
    pageXOffset: 0,
    pageYOffset: 0,
    requestAnimationFrame: (fn) => {
      const id = ++sequence;
      frames.set(id, fn);
      return id;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
  });
  const document = { defaultView: window, body: new Element(), documentElement: new Element() };
  document.body.ownerDocument = document;
  document.documentElement.ownerDocument = document;
  document.body.parentElement = document.documentElement;
  const body = new Element();
  Object.assign(body, {
    ownerDocument: document,
    parentElement: document.body,
    top: 40,
    offsetHeight: 1000,
    clientWidth: 200,
    scrollWidth: 800,
  });
  const container = new Element();
  Object.assign(container, { ownerDocument: document, top: 20, clientHeight: 350 });
  return {
    window,
    document,
    body,
    container,
    frames,
    flush() {
      for (const [id, fn] of [...frames]) {
        frames.delete(id);
        fn();
      }
    },
    move(pageX, buttons = 1) {
      const e = new Event("mousemove");
      Object.assign(e, { pageX, buttons });
      document.body.dispatchEvent(e);
    },
    listeners() {
      return (
        body.count() +
        container.count() +
        window.count() +
        document.body.count() +
        document.documentElement.count()
      );
    },
  };
}

// The oracle loads untouched locked CJS components; only browser and hook capabilities are supplied.
function native(env) {
  const slots = [],
    pending = [];
  let cursor = 0,
    component,
    props,
    node;
  const React = {
    createElement(type, props, ...children) {
      return {
        type,
        props: { ...props, children: children.length === 1 ? children[0] : children },
      };
    },
    Fragment: "fragment",
    memo: (fn) => fn,
    forwardRef: (fn) => fn,
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef(initial) {
      const i = cursor++;
      slots[i] ??= { current: initial };
      return slots[i];
    },
    useState(initial) {
      const i = cursor++;
      slots[i] ??= { value: typeof initial === "function" ? initial() : initial };
      const slot = slots[i];
      return [
        slot.value,
        (next) => {
          slot.value = typeof next === "function" ? next(slot.value) : next;
        },
      ];
    },
    useEffect(fn, deps) {
      const i = cursor++;
      slots[i] ??= {};
      const slot = slots[i];
      if (!slot.deps || !deps || deps.some((value, index) => !Object.is(value, slot.deps[index])))
        pending.push(() => {
          slot.cleanup?.();
          slot.deps = deps;
          slot.cleanup = fn();
        });
    },
    useImperativeHandle(ref, fn) {
      ref.current = fn();
    },
  };
  const context = {
      prefixCls: "ant-table",
      scrollbarSize: 15,
      isSticky: true,
      getComponent: (_path, fallback) => fallback,
    },
    cache = new Map();
  function load(filename) {
    filename = require.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = { exports: {} };
    cache.set(filename, mod);
    const localRequire = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/context")
        return { useContext: (ctx, key) => (typeof key === "string" ? ctx[key] : ctx) };
      if (name === "@rc-component/util")
        return {
          canUseDom: () => true,
          getDOM: load(path.join(util, "lib/Dom/findDOMNode.js")).getDOM,
          getScrollBarSize: () => 15,
          raf: load(path.join(util, "lib/raf.js")).default,
          fillRef: (ref, node) => {
            ref.current = node;
          },
        };
      if (name.endsWith("context/TableContext"))
        return {
          __esModule: true,
          default: context,
          INTERNAL_COL_DEFINE: "RC_TABLE_INTERNAL_COL_DEFINE",
        };
      if (name.endsWith("useRenderTimes")) return { __esModule: true, default: () => {} };
      if (name.startsWith(".")) return load(path.resolve(path.dirname(filename), name));
      return require(name);
    };
    new Function(
      "exports",
      "require",
      "module",
      "__filename",
      "__dirname",
      "window",
      "document",
      "HTMLElement",
      "SVGElement",
      readFileSync(filename, "utf8"),
    )(
      mod.exports,
      localRequire,
      mod,
      filename,
      path.dirname(filename),
      env.window,
      env.document,
      env.window.HTMLElement,
      env.window.SVGElement,
    );
    return mod.exports;
  }
  const render = () => {
    cursor = 0;
    node = component(props);
    for (const effect of pending.splice(0)) effect();
    return node;
  };
  return {
    React,
    context,
    load,
    render(fn, input) {
      component = fn;
      props = input;
      return render();
    },
    async settle() {
      for (let i = 0; i < 8; i++) {
        await Promise.resolve();
        if (component) render();
      }
    },
    node: () => node,
    dispose() {
      for (const slot of slots) slot.cleanup?.();
    },
  };
}
const props = {
  rows: [{ key: "a", record: {} }],
  columns: [
    { key: "a", width: 80, fixed: "left" },
    { key: "b", width: 120, fixed: "right" },
  ],
  pagination: false,
  scroll: { x: 600 },
};

test("sticky hook and real FixedHolder preserve Y gate, offsets, scrollbar and Summary", () => {
  for (const y of [undefined, 200]) {
    const env = platform(),
      oracle = native(env),
      sticky = { offsetHeader: 17, offsetSummary: 23, offsetScroll: 11 },
      spec = { ...props, sticky, scroll: { ...props.scroll, ...(y === undefined ? {} : { y }) } },
      p = table.plan(table.initial(spec), spec),
      actual = table.layout(p, spec, { widths: [80, 120], scrollbarSize: 15 });
    const hook = oracle.load(path.join(rc, "lib/hooks/useSticky.js")).default;
    const nativeInfo = hook(sticky, "ant-table");
    const { container, ...info } = nativeInfo;
    assert.equal(container, env.window);
    assert.deepEqual(table.stickyInfo(sticky), info);
    assert.equal(actual.fixHeader, y !== undefined);
    assert.equal(actual.isSticky, true);
    assert.equal(actual.classes["ant-table-fixed-header"], y !== undefined);
    assert.deepEqual(actual.sectionStyle, { "--columns-count": 2 });
    const holder = oracle.load(path.join(rc, "lib/FixedHolder/index.js")).default;
    let passed;
    const node = oracle.render((input) => holder(input, { current: null }), {
      columns: p.leafColumns,
      flattenColumns: p.leafColumns,
      colWidths: [80, 120],
      columCount: 2,
      stickyOffsets: actual.stickyOffsets,
      fixHeader: y !== undefined,
      noData: false,
      direction: "ltr",
      className: "ant-table-header",
      stickyClassName: info.stickyClassName,
      stickyTopOffset: 17,
      scrollX: 600,
      tableLayout: actual.tableLayout,
      onScroll: () => {},
      children: (value) => {
        passed = value;
        return null;
      },
    });
    assert.equal(node.type, "div");
    assert.equal(node.props.children.type, "table");
    assert.equal(actual.headerHolderClass, node.props.className);
    const nativeStyle = Object.fromEntries(
      Object.entries(node.props.style).filter(([, value]) => value !== undefined),
    );
    assert.deepEqual(actual.headerHolderStyle, nativeStyle);
    assert.equal(passed.flattenColumns.length, y === undefined ? 2 : 3);
    assert.equal(actual.headerScrollbar, y !== undefined);
    const fixed = oracle.load(path.join(rc, "lib/utils/fixUtil.js")).getCellFixedInfo;
    for (const [r, row] of actual.headerRows.entries())
      for (const [i, cell] of row.entries())
        assert.deepEqual(
          actual.headerFixed[r][i].info,
          fixed(cell.colStart, cell.colEnd, passed.flattenColumns, passed.stickyOffsets),
        );
    assert.equal(actual.headerFixed[0][0].classes["ant-table-cell-fix-sticky"], true);
    const summary = table.summaryLayout(
      p,
      spec,
      { fixed: true, rows: [{ cells: [{ index: 1 }] }] },
      { widths: [80, 120], scrollbarSize: 15 },
    );
    assert.equal(summary.placement, "bottom");
    assert.equal(summary.holderClass, "ant-table-summary ant-table-sticky-holder");
    assert.deepEqual(summary.holderStyle, { overflow: "hidden", bottom: 23 });
    assert.equal(summary.rows[0].cells[0].colSpan, y === undefined ? 1 : 2);
    oracle.dispose();
  }
  assert.deepEqual(table.stickyInfo(false), {
    isSticky: false,
    stickyClassName: "",
    offsetHeader: 0,
    offsetSummary: 0,
    offsetScroll: 0,
  });
  assert.deepEqual(table.stickyInfo({ offsetHeader: undefined }), table.stickyInfo(true));
});

function plain(node) {
  if (node === null) return null;
  assert.equal(node.type, "div");
  assert.equal(node.props.children.type, "div");
  return {
    className: node.props.className,
    style: node.props.style,
    thumb: {
      className: node.props.children.props.className,
      style: node.props.children.props.style,
    },
  };
}

test("sticky controller follows original CJS visibility, drag, RTL and platform cleanup", async () => {
  for (const direction of ["ltr", "rtl"])
    for (const local of [false, true]) {
      const own = platform(),
        upstream = platform(),
        oracle = native(upstream),
        ownEvents = [],
        nativeEvents = [],
        changes = [],
        ref = { current: null };
      const Sticky = oracle.load(path.join(rc, "lib/stickyScrollBar.js")).default;
      oracle.render((input) => Sticky(input, ref), {
        scrollBodyRef: { current: upstream.body },
        onScroll: (event) => nativeEvents.push(event),
        offsetScroll: 11,
        container: local ? upstream.container : upstream.window,
        direction,
      });
      const controller = table.createStickyScrollController({
        body: () => own.body,
        container: () => (local ? own.container : own.window),
        scrollbarSize: () => 15,
        onScroll: (event) => ownEvents.push(event),
        onChange: (plan) => changes.push(plan),
        offsetScroll: 11,
        direction,
      });
      const settle = async () => {
        for (let i = 0; i < 8; i++) await Promise.resolve();
        await oracle.settle();
        assert.deepEqual(controller.snapshot(), plain(oracle.node()));
      };
      assert.equal(controller.snapshot(), null);
      own.flush();
      upstream.flush();
      await settle();
      assert.notEqual(controller.snapshot(), null);
      let prevented = 0;
      controller.mouseDown({ pageX: 100, preventDefault: () => prevented++ });
      oracle.node().props.children.props.onMouseDown({
        pageX: 100,
        persist: () => {},
        preventDefault: () => {},
      });
      await settle();
      own.move(direction === "ltr" ? 140 : 60);
      upstream.move(direction === "ltr" ? 140 : 60);
      await settle();
      assert.deepEqual(ownEvents, nativeEvents);
      assert.equal(prevented, 1);
      assert.equal(ownEvents.length, 1);
      controller.setScrollLeft(direction === "ltr" ? 160 : -160);
      ref.current.setScrollLeft(direction === "ltr" ? 160 : -160);
      await settle();
      own.move(50, 0);
      upstream.move(50, 0);
      await settle();
      own.body.top = 500;
      upstream.body.top = 500;
      controller.checkScrollBarVisible();
      ref.current.checkScrollBarVisible();
      own.flush();
      upstream.flush();
      await settle();
      assert.equal(controller.snapshot(), null);
      own.body.top = 40;
      upstream.body.top = 40;
      own.body.scrollWidth = 200;
      upstream.body.scrollWidth = 200;
      controller.sync();
      await oracle.settle();
      own.flush();
      upstream.flush();
      await settle();
      assert.equal(controller.snapshot(), null);
      assert.ok(changes.length > 0);
      controller.dispose();
      oracle.dispose();
      assert.equal(own.listeners(), 0);
      assert.equal(upstream.listeners(), 0);
      assert.equal(own.frames.size, 0);
      assert.equal(upstream.frames.size, 0);
    }
});

test("existing scroll controller forwards one native scroll position to the sticky handle", () => {
  const tableFile = ts.createSourceFile(
    "Table.js",
    readFileSync(path.join(rc, "lib/Table.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const variable = (name) => {
    let found;
    const visit = (node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(tableFile) === name) found = node;
      ts.forEachChild(node, visit);
    };
    visit(tableFile);
    assert.ok(found);
    return found;
  };
  const calls = [],
    header = { scrollLeft: 0, scrollWidth: 800, clientWidth: 200 },
    body = { ...header },
    summary = { ...header },
    pending = new Map();
  const timers = {
    setTimeout(fn) {
      const id = {};
      pending.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
  };
  const controller = table.createScrollController({
    header: () => header,
    body: () => body,
    summary: () => summary,
    sticky: () => ({ setScrollLeft: (left) => calls.push(left) }),
    timers,
  });
  controller.scroll({ scrollLeft: 82 });
  assert.deepEqual([header.scrollLeft, body.scrollLeft, summary.scrollLeft], [82, 82, 82]);
  assert.deepEqual(calls, [82]);
  const fn = variable("onInternalScroll").initializer.arguments[0].getText(tableFile),
    nativeCalls = [];
  const nativeScroll = new Function("c", `with(c){return (${fn});}`)({
    getScrollTarget: () => null,
    setScrollTarget: () => {},
    forceScroll: (left, target) => {
      if (typeof target === "function") target(left);
    },
    scrollHeaderRef: { current: header },
    scrollBodyRef: { current: body },
    scrollSummaryRef: { current: summary },
    stickyRef: { current: { setScrollLeft: (left) => nativeCalls.push(left) } },
    EMPTY_SCROLL_TARGET: {},
    useInternalHooks: false,
    tailor: false,
    setScrollInfo: () => {},
    setShadowStart: () => {},
    setShadowEnd: () => {},
  });
  nativeScroll({ scrollLeft: 82 });
  assert.deepEqual(calls, nativeCalls);
  controller.dispose();
  assert.equal(pending.size, 0);
});
