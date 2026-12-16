import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import vm from "node:vm";
import { build, transform } from "esbuild";

let api, makeClient, logic;
const original = Object.getOwnPropertyDescriptor(globalThis, "HTMLTemplateElement");
class Element {
  constructor(id = "page") {
    this.id = id;
    this.dataset = { antgoComponent: "pagination", antgoPaginationSource: id };
  }
}
class Template extends Element {}
class Span extends Element {}
class UL extends Element {}
const parent = (overrides = {}) => ({
  current: () => 1,
  pageSize: () => 10,
  change: () => {},
  showSizeChange: () => {},
  ...overrides,
});
before(async () => {
  globalThis.HTMLTemplateElement = Template;
  const output = await build({
    entryPoints: [
      new URL("../../internal/browser/shared/pagination-parent.ts", import.meta.url).pathname,
    ],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
  );
  const require = createRequire(import.meta.url),
    ts = require("typescript-ast"),
    source = await readFile(
      new URL("../../components/pagination/client.ts", import.meta.url),
      "utf8",
    ),
    tree = ts.createSourceFile("client.ts", source, ts.ScriptTarget.Latest, true),
    arrows = new Map();
  let inputExpression;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ["effectiveConfig", "plan", "change", "resize"].includes(node.name.getText(tree))
    )
      arrows.set(node.name.getText(tree), node.initializer.getText(tree));
    if (ts.isCallExpression(node) && node.expression.getText(tree) === "logic.input")
      inputExpression = node.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.equal(arrows.size, 4);
  assert.ok(inputExpression);
  const { code } = await transform(
    `${[...arrows].map(([name, arrow]) => `const ${name}=${arrow};`).join("\n")}return {plan,change,resize,input:control=>${inputExpression}};`,
    { loader: "ts", target: "es2022" },
  );
  makeClient = (dependencies) =>
    new Function(...Object.keys(dependencies), code)(...Object.values(dependencies));
  const realm = vm.createContext({});
  vm.runInContext(
    await readFile(new URL("../../components/pagination/logic.js", import.meta.url), "utf8"),
    realm,
  );
  logic = realm.AntgoPagination;
});
after(() => {
  if (original) Object.defineProperty(globalThis, "HTMLTemplateElement", original);
  else delete globalThis.HTMLTemplateElement;
});

test("Pagination parent admits only its real source template, never a span, public UL or renamed owner", () => {
  const missing = new Template();
  delete missing.dataset.antgoPaginationSource;
  const mismatched = new Template();
  mismatched.dataset.antgoPaginationSource = "other";
  const wrongComponent = new Template();
  wrongComponent.dataset.antgoComponent = "list";
  for (const source of [
    new UL(),
    new Span(),
    new Element(),
    new Template(""),
    missing,
    mismatched,
    wrongComponent,
  ]) {
    assert.throws(
      () => api.registerPaginationParent(source, parent()),
      /requires its source template/,
    );
    assert.throws(
      () => api.observePaginationParent(source, () => {}),
      /requires its source template/,
    );
    assert.throws(() => api.readPaginationParent(source), /requires its source template/);
    assert.throws(
      () => api.notifyPaginationParentChange(source, 0, 0),
      /requires its source template/,
    );
  }
  const source = new Template(),
    registration = api.registerPaginationParent(source, parent());
  source.id = "renamed";
  source.dataset.antgoPaginationSource = source.id;
  assert.throws(() => registration.sync(), /identity changed/);
  registration.dispose();
});

test("Pagination supports either mount order, live 0/undefined getters and sync without callback or model state", () => {
  for (const parentFirst of [true, false]) {
    const source = new Template(),
      seen = [];
    let current = 0,
      pageSize,
      callbacks = 0,
      reads = 0,
      registration,
      stop;
    const register = () =>
        api.registerPaginationParent(
          source,
          parent({
            current: () => {
              reads++;
              return current;
            },
            pageSize: () => pageSize,
            change: () => callbacks++,
            showSizeChange: () => callbacks++,
          }),
        ),
      observe = () =>
        api.observePaginationParent(source, () => seen.push(api.readPaginationParent(source)));
    if (parentFirst) {
      registration = register();
      stop = observe();
    } else {
      stop = observe();
      registration = register();
    }
    assert.deepEqual(seen, [{ current: 0, pageSize: undefined }]);
    current = undefined;
    pageSize = 0;
    registration.sync();
    assert.deepEqual(seen.at(-1), { current: undefined, pageSize: 0 });
    assert.equal(reads, 2);
    assert.equal(callbacks, 0);
    current = 2;
    pageSize = 20;
    assert.deepEqual(api.readPaginationParent(source), { current: 2, pageSize: 20 });
    assert.equal(reads, 3);
    assert.equal(callbacks, 0);
    stop();
    registration.dispose();
    assert.equal(api.readPaginationParent(source), undefined);
  }
});
test("Pagination可选total沿实时getter同步，无getter仍保持原两字段形状", () => {
  const source = new Template(),
    seen = [];
  let total = 0,
    reads = 0;
  const registration = api.registerPaginationParent(
      source,
      parent({
        total: () => {
          reads++;
          return total;
        },
      }),
    ),
    stop = api.observePaginationParent(source, () => seen.push(api.readPaginationParent(source)));
  assert.deepEqual(seen, [{ current: 1, pageSize: 10, total: 0 }]);
  total = 19.5;
  registration.sync();
  total = undefined;
  registration.sync();
  assert.deepEqual(seen.slice(1), [
    { current: 1, pageSize: 10, total: 19.5 },
    { current: 1, pageSize: 10, total: undefined },
  ]);
  assert.equal(reads, 3);
  stop();
  registration.dispose();
  for (const value of [NaN, Infinity, null, false, "0"]) {
    const invalid = api.registerPaginationParent(source, parent({ total: () => value }));
    assert.throws(() => api.readPaginationParent(source), /total.*finite/);
    invalid.dispose();
  }
  assert.throws(() => api.registerPaginationParent(source, parent({ total: 1 })), /invalid parent/);
});
test("真实Pagination plan/change/resize/simple-input从父filtered total派生页数和边界", () => {
  const root = new Template(),
    events = [];
  let total = 12,
    current = 1;
  const registration = api.registerPaginationParent(
    root,
    parent({ total: () => total, current: () => current }),
  );
  const control = makeClient({
    root,
    readPaginationParent: api.readPaginationParent,
    logic,
    c: { total: 99, hideOnSinglePage: true, controlled: false, pageSizeControlled: false },
    current: () => current,
    size: () => 10,
    input: 1,
    inner: 1,
    innerSize: 10,
    finite: Number.isFinite,
    paint() {},
    store() {
      throw Error("parent-owned pagination must not write another model");
    },
    emit: (name, _binding, page, pageSize) => events.push([name, page, pageSize]),
  });
  assert.equal(control.plan().allPages, "2");
  assert.equal(control.input({ value: "9" }), 2);
  control.change(3);
  assert.deepEqual(events, [["change", 2, 10]]);
  events.length = 0;
  current = 4;
  control.resize(5);
  assert.deepEqual(events, [
    ["showSizeChange", 2, 5],
    ["change", 2, 5],
  ]);
  total = 0;
  assert.equal(control.plan().hidden, true);
  events.length = 0;
  control.change(2);
  assert.deepEqual(events, []);
  total = undefined;
  assert.equal(control.plan().allPages, "10");
  registration.dispose();
});

test("Pagination stale registration/controller cleanup never touches the next instance or a same-ID node", () => {
  const source = new Template("same"),
    other = new Template("same");
  let first = 0,
    next = 0;
  const old = api.registerPaginationParent(source, parent()),
    stop = api.observePaginationParent(source, () => first++);
  assert.equal(first, 1);
  assert.equal(api.readPaginationParent(other), undefined);
  assert.throws(() => api.registerPaginationParent(source, parent()), /duplicate/);
  assert.throws(() => api.observePaginationParent(source, () => {}), /duplicate/);
  old.dispose();
  stop();
  const replacement = api.registerPaginationParent(source, parent({ current: () => 0 })),
    end = api.observePaginationParent(source, () => next++);
  old.dispose();
  stop();
  replacement.sync();
  assert.equal(first, 1);
  assert.equal(next, 2);
  assert.throws(() => old.sync(), /disposed/);
  assert.deepEqual(api.readPaginationParent(source), { current: 0, pageSize: 10 });
  end();
  replacement.dispose();
});

test("Pagination callbacks retain caller order and finite zeros; sync/getter failures propagate and release failed leases", () => {
  const source = new Template(),
    failure = new Error("parent update rejected"),
    log = [];
  let reject = true;
  const stop = api.observePaginationParent(source, () => {
    if (reject) throw failure;
  });
  assert.throws(
    () => api.registerPaginationParent(source, parent()),
    (error) => error === failure,
  );
  assert.equal(api.readPaginationParent(source), undefined);
  reject = false;
  const registration = api.registerPaginationParent(
    source,
    parent({
      change: (current, pageSize) => {
        log.push(["change", current, pageSize]);
      },
      showSizeChange: (current, pageSize) => {
        log.push(["size", current, pageSize]);
      },
    }),
  );
  api.notifyPaginationParentShowSizeChange(source, 0, 0);
  api.notifyPaginationParentChange(source, 0, 20);
  assert.deepEqual(log, [
    ["size", 0, 0],
    ["change", 0, 20],
  ]);
  assert.throws(() => api.notifyPaginationParentChange(source, NaN, 20), /finite/);
  assert.throws(() => api.notifyPaginationParentShowSizeChange(source, 1, Infinity), /finite/);
  reject = true;
  assert.throws(
    () => registration.sync(),
    (error) => error === failure,
  );
  stop();
  registration.dispose();
  for (const values of [
    { current: NaN },
    { current: Infinity },
    { pageSize: -Infinity },
    { pageSize: null },
    { current: "0" },
  ]) {
    const invalid = api.registerPaginationParent(
      source,
      parent({ current: () => values.current, pageSize: () => values.pageSize }),
    );
    assert.throws(() => api.readPaginationParent(source), /finite/);
    invalid.dispose();
  }
  const broken = api.registerPaginationParent(
    source,
    parent({
      current: () => {
        throw failure;
      },
      change: () => {
        throw failure;
      },
    }),
  );
  assert.throws(
    () => api.readPaginationParent(source),
    (error) => error === failure,
  );
  assert.throws(
    () => api.notifyPaginationParentChange(source, 0, 0),
    (error) => error === failure,
  );
  assert.throws(
    () =>
      api.observePaginationParent(source, () => {
        throw failure;
      }),
    (error) => error === failure,
  );
  const end = api.observePaginationParent(source, () => {});
  end();
  broken.dispose();
});
