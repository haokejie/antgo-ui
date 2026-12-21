import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { native as tableNative } from "../../tools/web/table-native.mjs";

const { initial, plan, recordValue, renderContext, transition } = tableNative;

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast");
const source = ts.createSourceFile(
  "client.ts",
  await readFile(new URL("./client.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const functions = new Map();
function visit(node) {
  if (
    ts.isFunctionDeclaration(node) &&
    [
      "snapshot",
      "restore",
      "restoreOwned",
      "frame",
      "businessFrame",
      "dataFrame",
      "invalidateProjection",
    ].includes(node.name?.getText(source))
  )
    functions.set(node.name.getText(source), node.getText(source));
  ts.forEachChild(node, visit);
}
visit(source);
const compile = (text) =>
  ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
test("Table Region restores local page state without inheriting another owner request deduplication", () => {
  assert.equal(functions.size, 7);
  const sandbox = {
    state: { page: 1 },
    c: { virtual: false },
    virtualScroller: undefined,
    cachedSpec: {},
    cachedPlan: {},
    rendererSource: "source",
    pendingScroll: undefined,
    scrollBody: () => ({ scrollLeft: 0, scrollTop: 0 }),
    ownedFrame: undefined,
    ownedHandoffs: new WeakMap(),
    requested: "",
    prepared: 1,
    requests: [],
    json: (x) => x,
    isRecord: (x) => x !== null && typeof x === "object" && !Array.isArray(x),
    sp: () => ({}),
    readState: (x) => x,
  };
  sandbox.paint = () => {
    if (
      sandbox.state.page !== sandbox.prepared &&
      sandbox.requested !== String(sandbox.state.page)
    ) {
      sandbox.requested = String(sandbox.state.page);
      sandbox.requests.push(sandbox.state.page);
    }
  };
  const controller = runInNewContext(
    compile(
      `${functions.get("invalidateProjection")};${functions.get("snapshot")};${functions.get("restore")};({snapshot,restore})`,
    ),
    sandbox,
  );
  sandbox.state = { page: 2 };
  sandbox.requested = "2";
  const previous = controller.snapshot();
  assert.equal(
    Object.hasOwn(previous, "requested"),
    false,
    "pending HTTP belongs to the current owner",
  );
  sandbox.state = { page: 1 };
  sandbox.requested = "";
  controller.restore({ ...previous, requested: "2" });
  assert.equal(sandbox.cachedSpec, undefined);
  assert.equal(sandbox.cachedPlan, undefined);
  assert.deepEqual(
    sandbox.requests,
    [2],
    "the new SSR page-one owner must query the restored page-two frame",
  );
  controller.restore(previous);
  assert.deepEqual(
    sandbox.requests,
    [2],
    "restoring after the new owner already requested this frame must retain its local deduplication",
  );
  controller.restore({ ...previous, state: { page: 3 } });
  assert.deepEqual(
    sandbox.requests,
    [2, 3],
    "a different restored frame still requests its Go content",
  );
  sandbox.requests.length = 0;
  controller.restore(previous, "2");
  assert.deepEqual(sandbox.requests, [], "same-owner rollback retains its in-flight request");
  sandbox.prepared = 2;
  sandbox.requests.length = 0;
  controller.restore(previous);
  assert.deepEqual(sandbox.requests, [], "an already prepared frame needs no repeated query");
});

test("Table carries the original Runtime child collection only until its restored Renderer frame mounts", () => {
  const handoffs = new WeakMap(),
    restored = [];
  const harness = (prepared, page, source = "same-bank-version") => {
    const sandbox = {
      root: { id: "table", querySelector: () => ({ section: true }) },
      c: { renderer: {}, virtual: false },
      virtualScroller: undefined,
      cachedSpec: {},
      cachedPlan: {},
      state: { page },
      preparedFrame: String(prepared),
      rendererSource: source,
      pendingScroll: undefined,
      scrollBody: () => ({ scrollLeft: 0, scrollTop: 0 }),
      ownedFrame: undefined,
      ownedHandoffs: handoffs,
      requested: "",
      isRecord: (x) => x !== null && typeof x === "object" && !Array.isArray(x),
      json: (x) => x,
      readState: (x) => x,
      sp: () => ({}),
      frame: (x) => String(x.page),
      context: { restoreTree: (_root, saved) => restored.push(saved) },
    };
    sandbox.current = () => sandbox.state;
    sandbox.paint = () => {};
    const api = runInNewContext(
      compile(
        `${functions.get("invalidateProjection")};${functions.get("snapshot")};${functions.get("restore")};${functions.get("restoreOwned")};({snapshot,restore,restoreOwned})`,
      ),
      sandbox,
    );
    return { sandbox, ...api };
  };
  const old = { version: 1, state: { page: 2 }, rendererSource: "same-bank-version" },
    original = new Map([
      ["table", { data: old }],
      ["note-c", { data: { value: "Page two draft" } }],
    ]);
  const intermediate = harness(1, 2);
  intermediate.restoreOwned(original);
  assert.equal(
    intermediate.sandbox.ownedFrame.snapshots,
    original,
    "retain the existing Runtime Map, not copied child state",
  );
  const outgoing = intermediate.snapshot();
  intermediate.sandbox.ownedFrame = undefined;
  const final = harness(2, 2);
  final.restore(outgoing);
  final.restoreOwned(new Map([["table", { data: outgoing }]]));
  assert.equal(restored.length, 1);
  assert.equal(restored[0], original);
  assert.equal(final.sandbox.ownedFrame, undefined);
  final.restoreOwned(new Map([["table", { data: outgoing }]]));
  assert.equal(restored.length, 1, "consume the held collection once");
  const changedSource = harness(2, 2, "new-version");
  changedSource.restore(outgoing);
  assert.equal(
    changedSource.sandbox.ownedFrame,
    undefined,
    "a different Renderer source cannot inherit the old collection",
  );
  const changedPage = harness(3, 3);
  changedPage.restore(outgoing);
  changedPage.sandbox.state = { page: 3 };
  changedPage.restoreOwned(new Map([["table", { data: outgoing }]]));
  assert.equal(restored.length, 1, "an actual page change never restores the previous page draft");
});

test("Table mounted detail hide/show keeps the same Renderer frame while first mount and page data require one", () => {
  const spec = {
    rows: ["a", "b", "c"].map((key) => ({ key, record: { key } })),
    columns: [{ key: "key", dataIndex: "key" }],
    pagination: { defaultCurrent: 1, defaultPageSize: 2 },
    expandable: { defaultExpandedRowKeys: ["a"], expandedRowRender: true },
  };
  const frame = runInNewContext(
    compile(
      `${functions.get("businessFrame")};${functions.get("dataFrame")};${functions.get("frame")};frame`,
    ),
    {
      c: { virtual: false, columns: spec.columns, expandable: spec.expandable },
      // Expandable rows always include mounted detail state in the frame.
      reorderOnly: false,
      hasRowContent: spec.expandable.expandedRowRender,
      viewportVirtual: () => undefined,
      businessFrames: new WeakMap(),
      dataFrames: new WeakMap(),
      canonical: JSON.stringify,
      recordValue,
      sp: () => spec,
    },
  );
  let state = initial(spec);
  const prepared = frame(plan(state, spec));
  state = transition(state, { type: "expand", key: "a" }, spec).state;
  const collapsed = plan(state, spec);
  assert.equal(collapsed.flatRows[0].expandedMounted, true);
  assert.equal(collapsed.flatRows[0].expanded, false);
  assert.equal(frame(collapsed), prepared, "collapse must only hide the existing physical detail");
  assert.deepEqual(
    renderContext(collapsed).expandedKeys,
    [],
    "explicit Go requests still receive resolved collapsed keys",
  );
  state = transition(state, { type: "expand", key: "a" }, spec).state;
  assert.equal(frame(plan(state, spec)), prepared, "reopen reuses that same mounted detail");
  state = transition(state, { type: "expand", key: "b" }, spec).state;
  assert.notEqual(
    frame(plan(state, spec)),
    prepared,
    "a first detail mount requires its Go source",
  );
  state = transition(state, { type: "paginate", current: 2, pageSize: 2 }, spec).state;
  assert.notEqual(frame(plan(state, spec)), prepared, "a new page requires its visible Go rows");
  const changed = {
    ...spec,
    rows: spec.rows.map((row) => ({ ...row, record: { ...row.record, changed: true } })),
  };
  assert.notEqual(
    frame(plan(initial(changed), changed)),
    prepared,
    "record changes remain part of the content frame",
  );
});
