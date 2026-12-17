import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import ts from "typescript-ast";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bundle = await build({
  absWorkingDir: root,
  nodePaths: [path.join(root, "tools/web/node_modules")],
  stdin: {
    contents: `export * from './components/listy/logic.ts'; export * from './components/listy/control.ts'; export {read as readDescriptor} from './components/listy/descriptor.ts'; export {getHeightCorrection,keepInRange} from './components/listy/native_gen.mjs';`,
    resolveDir: root,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);

test("Listy finite keys and scroll commands preserve native identities and reject ambiguous declarations", () => {
  const values = api.normalize({
    items: [{ id: 0 }, { id: "a" }],
    rowKey: "id",
    groupKeys: ["", 0],
  });
  assert.deepEqual(
    values.items.map((item) => item.key),
    [0, "a"],
  );
  assert.deepEqual(
    values.groups.map((group) => group.key),
    ["", 0],
  );
  assert.throws(
    () => api.normalize({ items: [{ id: 1 }, { id: "1" }], rowKey: "id" }),
    /duplicate native item key/,
  );
  assert.throws(() => api.normalize({ items: [{ id: "a" }], rowKey: "missing" }), /keys require/);
  for (const config of [
    undefined,
    null,
    0,
    {},
    { top: 0, left: 0 },
    { key: 0, align: "top", offset: 0 },
    { groupKey: "", align: "bottom" },
  ])
    assert.deepEqual(api.scrollArgument(config), config);
  for (const config of [
    { key: 0, groupKey: "" },
    { key: "a", top: 0 },
    { offset: 0 },
    { key: null },
    { groupKey: "a", align: "center" },
    { top: Infinity },
  ])
    assert.throws(() => api.scrollArgument(config));
});
test("Listy Ref commands preserve omitted/null and stale rollback cannot write a successor controller", () => {
  const root = { id: "list", dataset: { antgoComponent: "listy" } },
    calls = [];
  let restored = 0;
  const release = api.registerListyScroll(root, {
    scrollTo: (value) => calls.push(value),
    checkpoint: () => () => restored++,
  });
  for (const data of [{}, { config: null }, { config: 0 }])
    api.prepareListyScroll(root, data).commit();
  assert.deepEqual(calls, [undefined, null, 0]);
  const old = api.prepareListyScroll(root, { config: { key: "a", align: "top" } });
  old.commit();
  release();
  const next = api.registerListyScroll(root, { scrollTo() {}, checkpoint: () => () => restored++ });
  old.rollback();
  assert.equal(restored, 0);
  next();
});
test("Listy SSR returns independent canonical and mutable styles including native scrollbar plans", () => {
  const c = {
    items: Array.from({ length: 30 }, (_, i) => ({ key: i, source: `item-${i}` })),
    groups: [],
    grouped: false,
    sticky: false,
    virtual: true,
    height: 120,
    token: { fontHeight: 22, paddingSM: 8 },
    semantics: [
      {
        key: "static",
        classNames: {},
        styles: [{ part: "root", properties: { position: "fixed", color: "red" } }],
      },
    ],
    prefix: "ant-listy",
    rootPrefix: "ant",
    iconPrefix: "anticon",
    hashClass: "",
    callerClass: "",
    rootClass: "",
    rtl: false,
    zeroRuntime: false,
    events: [],
  };
  const initial = api.prepare({ id: "list", config: c });
  assert.equal(initial.virtual, true);
  assert.equal(initial.bar, true);
  assert.match(initial.classes, /ant-listy-hoverable/);
  const wide = { ...c, scrollWidth: 850, rowHoverable: false };
  const horizontal = api.prepare({ id: "wide", config: wide });
  assert.equal(horizontal.horizontalBar, true);
  assert.doesNotMatch(horizontal.classes, /ant-listy-hoverable/);
  assert.match(horizontal.geometryCSS, /width:850px/);
  assert.match(
    api.geometryStyle("wide", wide, api.plan(wide), undefined, undefined, undefined, false, 45),
    /margin-left:-45px/,
  );
  assert.equal(api.plan(wide, 0, undefined, undefined, 900).range.horizontalScrollbar, false);
  assert.equal(initial.styleCSS, api.stylePlan("list", c));
  assert.match(initial.styleCSS, /position:fixed/);
  assert.match(initial.geometryCSS, /position:relative/);
  assert.match(initial.geometryCSS, /data-antgo-listy-bar/);
  assert.doesNotMatch(initial.styleCSS, /data-antgo-listy-bar/);
  assert.ok(initial.rows.length < 30);
  c.semantics[0].styles = [{ part: "groupHeader", properties: { top: "999px" } }];
  const canonical = api.stylePlan("list", c),
    computed = api.geometryStyle("list", c, api.plan(c), { top: -12 });
  const semanticSelector = canonical.slice(0, canonical.indexOf("{")),
    stickySelector = /([^{}]+)\{top:-12px;\}/.exec(computed)?.[1];
  assert.ok(stickySelector);
  assert.ok(
    (stickySelector.match(/\[/g) ?? []).length > (semanticSelector.match(/\[/g) ?? []).length,
  );
});

test("Listy first-height correction clamps against the newly measured scroll extent", async () => {
  const source = await readFile(
    new URL("../../components/listy/client.ts", import.meta.url),
    "utf8",
  );
  const tree = ts.createSourceFile("client.ts", source, ts.ScriptTarget.Latest, true);
  let measure;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "measure")
      measure = node.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(measure);
  const code = await transform(
    `return function(api,c) {
    const heights=new Map(),holder={scrollTop:40},rows=new Map([['item:0',{node:{offsetParent:{},offsetHeight:60}}]]),
      getComputedStyle=()=>({marginTop:'0px',marginBottom:'0px'}),
      getHeightCorrection=api.getHeightCorrection,keepInRange=api.keepInRange;
    let top=40;const current=()=>api.plan(c,top,heights);
    ${measure}
    const before=current();measure(before);return {before:before.range.maxScrollHeight,top,scrollTop:holder.scrollTop,max:current().range.maxScrollHeight};
  }`,
    { loader: "ts", target: "es2022" },
  );
  const create = new Function(code.code)();
  const c = {
    items: [0, 1, 2].map((key) => ({ key, source: String(key) })),
    groups: [],
    grouped: false,
    sticky: false,
    virtual: true,
    height: 80,
    token: { fontHeight: 24, paddingSM: 8 },
  };
  assert.deepEqual(create(api, c), { before: 40, top: 60, scrollTop: 60, max: 60 });
});

test("Listy requires an independent sticky title only in its resolved virtual mode", () => {
  const previous = {
    HTMLDivElement: globalThis.HTMLDivElement,
    HTMLTemplateElement: globalThis.HTMLTemplateElement,
  };
  class Div {
    id = "list";
    dataset = { antgoPrefix: "ant-listy" };
    children = [];
  }
  class Template {
    constructor(name) {
      this.dataset = { antgoListySource: name };
      this.content = { querySelector: () => null, querySelectorAll: () => [] };
    }
  }
  globalThis.HTMLDivElement = Div;
  globalThis.HTMLTemplateElement = Template;
  try {
    const root = new Div();
    root.children = [new Template("item"), new Template("group")];
    const c = {
      items: [{ key: "a", groupKey: 0, source: "item" }],
      groups: [{ key: 0, source: "group" }],
      grouped: true,
      sticky: true,
      token: { fontHeight: 22, paddingSM: 8 },
      semantics: [{ key: "static", classNames: {}, styles: [] }],
      prefix: "ant-listy",
      rootPrefix: "ant",
      iconPrefix: "anticon",
      hashClass: "",
      callerClass: "",
      rootClass: "",
      rtl: false,
      zeroRuntime: false,
      events: [],
    };
    const read = () => {
      root.dataset.antgoProps = JSON.stringify(c);
      return api.readDescriptor(root);
    };
    assert.equal(read().holder, root);
    c.contextVirtual = true;
    assert.throws(read, /missing group source/);
    c.virtual = false;
    assert.equal(read().holder, root, "local false must override the Provider virtual setting");
    c.virtual = true;
    assert.throws(read, /missing group source/);
  } finally {
    Object.assign(globalThis, previous);
  }
});
