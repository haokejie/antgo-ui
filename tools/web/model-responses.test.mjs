import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "esbuild";

let api;
before(async () => {
  const root = new URL("../..", import.meta.url).pathname;
  const result = await build({
    stdin: {
      contents:
        'export { Models } from "./internal/browser/runtime/models"; export { Events } from "./internal/browser/runtime/events"; export {resetRemoved} from "./components/form/store";',
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});

function environment() {
  const models = new api.Models([
    { name: "reply", codec: { kind: "string" }, initial: "initial" },
    { name: "other", codec: { kind: "string" }, initial: "initial" },
    { name: "enabled", codec: { kind: "boolean" }, initial: false },
    {
      name: "record",
      codec: { kind: "object", properties: { text: { kind: "string" } }, required: ["text"] },
      initial: { text: "initial" },
    },
  ]);
  // These cases plan only model commands; no DOM or theme capability is used.
  const themes = { graph: {}, resources: new Set(), prepare: () => ({}) };
  const events = new api.Events(
    { development: false },
    models,
    (error) => {
      throw error;
    },
    themes,
    () => () => {},
  );
  const plan = (commands, versions) =>
    events.operations(commands, models.preview([]), () => null, versions);
  const set = (name, value, versions) =>
    plan([{ type: "model.set", target: name, data: value }], versions).commit();
  return { models, plan, set };
}

test("overlapping HTTP model writes accept the newer request in either response order", () => {
  for (const order of [
    [1, 2],
    [2, 1],
  ]) {
    const { models, set } = environment();
    const versions = [undefined, models.snapshotVersions(1), models.snapshotVersions(2)];
    for (const request of order) set("reply", `response-${request}`, versions[request]);
    assert.equal(models.get("reply"), "response-2");
    assert.equal(models.version("reply"), order[0] === 1 ? 2 : 1);
  }
});

test("HTTP ordering is per target and an accepted no-op still supersedes older writes", () => {
  const { models, set } = environment();
  const older = models.snapshotVersions(1),
    newer = models.snapshotVersions(2);
  set("other", "new other", newer);
  set("reply", "older independent reply", older);
  assert.equal(models.get("reply"), "older independent reply");
  assert.equal(models.get("other"), "new other");
  const unchanged = models.snapshotVersions(4),
    stale = models.snapshotVersions(3),
    version = models.version("reply");
  set("reply", "older independent reply", unchanged);
  set("reply", "must not revive", stale);
  assert.equal(models.get("reply"), "older independent reply");
  assert.equal(models.version("reply"), version);
});

test("local input and local commands remain protected from pending HTTP assignments", () => {
  for (const kind of ["input", "command"]) {
    const { models, set } = environment();
    const pending = models.snapshotVersions(1);
    if (kind === "input") models.write({ model: "reply", path: [] }, "local edit");
    else set("reply", "local edit");
    set("reply", "old server value", pending);
    assert.equal(models.get("reply"), "local edit");
    set("reply", "fresh server value", models.snapshotVersions(2));
    assert.equal(models.get("reply"), "fresh server value");
  }
});

test("multiple commands share one HTTP origin and patch and toggle use current model values", () => {
  const { models, plan, set } = environment();
  const older = models.snapshotVersions(1),
    newer = models.snapshotVersions(2);
  plan(
    [
      { type: "model.toggle", target: "enabled", data: null },
      { type: "model.toggle", target: "enabled", data: null },
      {
        type: "model.patch",
        target: "record",
        data: { path: ["text"], value: "new text", merge: false },
      },
      { type: "model.set", target: "reply", data: "first" },
      { type: "model.set", target: "reply", data: "second" },
    ],
    newer,
  ).commit();
  assert.equal(models.get("enabled"), false);
  assert.deepEqual(models.get("record"), { text: "new text" });
  assert.equal(models.get("reply"), "second");
  set("enabled", true, older);
  set("record", { text: "stale" }, older);
  assert.equal(models.get("enabled"), false);
  assert.deepEqual(models.get("record"), { text: "new text" });
});

test("response projection and rollback preserve write provenance without publishing failed writes", () => {
  const { models, plan, set } = environment();
  const older = models.snapshotVersions(1),
    newer = models.snapshotVersions(2),
    original = models.snapshot(),
    notifications = [];
  models.subscribe((changes) => notifications.push([...changes]), [{ model: "reply" }]);
  const batch = models.batch(),
    operation = plan([{ type: "model.set", target: "reply", data: "failed response" }], newer);
  operation.commit();
  models.restore(original);
  batch.rollback();
  operation.rollback();
  assert.equal(models.get("reply"), "initial");
  assert.deepEqual(notifications, []);
  set("reply", "older surviving response", older);
  assert.equal(models.get("reply"), "older surviving response");

  const next = models.snapshotVersions(3),
    preview = models.preview([]);
  preview.withResponse(next, () => preview.set("reply", "projected response"));
  models.restore(preview.snapshot());
  set("reply", "projected response", next);
  set("reply", "following response", models.snapshotVersions(4));
  assert.equal(models.get("reply"), "following response");
});

test("models introduced by a fragment protect subsequent local edits from older requests", () => {
  const { models, set } = environment();
  const pending = models.snapshotVersions(1);
  models.restore(
    models.preview([{ name: "late", codec: { kind: "string" }, initial: "initial" }]).snapshot(),
  );
  models.write({ model: "late", path: [] }, "new fragment edit");
  set("late", "old response", pending);
  assert.equal(models.get("late"), "new fragment edit");
  set("late", "fresh response", models.snapshotVersions(2));
  assert.equal(models.get("late"), "fresh response");
});

test("ordinary asynchronous local snapshots retain their strict version guard", () => {
  const { models, set } = environment();
  const pending = models.snapshotVersions();
  set("reply", "server response", models.snapshotVersions(1));
  set("reply", "stale local action", pending);
  assert.equal(models.get("reply"), "server response");
});

test("indirect response writes keep HTTP provenance and thrown commits restore local ownership", () => {
  const { models, set } = environment();
  const first = models.snapshotVersions(1),
    second = models.snapshotVersions(2);
  models.withResponse(first, () => models.write({ model: "reply", path: [] }, "Ref result"));
  set("reply", "following response", second);
  assert.equal(models.get("reply"), "following response");
  const pending = models.snapshotVersions(3),
    failure = new Error("injected commit failure");
  assert.throws(
    () =>
      models.withResponse(second, () => {
        throw failure;
      }),
    (error) => error === failure,
  );
  models.write({ model: "reply", path: [] }, "local after failure");
  set("reply", "pending response", pending);
  assert.equal(models.get("reply"), "local after failure");
});

test("real Form removal cleans the projected store without creating a local edit or lowering HTTP order", () => {
  const { models, set } = environment();
  set("record", { text: "before request" });
  const older = models.snapshotVersions(1);
  set("record", { text: "local edit while pending" });
  const newer = models.snapshotVersions(2),
    preview = models.preview([]),
    config = {
      model: "record",
      codec: { kind: "object", properties: { text: { kind: "string" } }, required: ["text"] },
      initial: { text: "initial" },
      preserve: false,
    },
    fields = [{ name: ["text"], preserveInherited: true, preserve: false }];
  preview.withResponse(older, () => api.resetRemoved(preview, config, fields));
  assert.deepEqual(preview.get("record"), { text: "initial" });
  models.restore(preview.snapshot());
  set("record", { text: "newer assignment" }, newer);
  assert.deepEqual(models.get("record"), { text: "newer assignment" });
  models.withResponse(older, () => api.resetRemoved(models, config, fields));
  set("record", { text: "older assignment must not revive" }, older);
  assert.deepEqual(models.get("record"), { text: "initial" });
});

test("exact model tags, text and presence survive patches; invalid writes never publish", () => {
  const id = { kind: "bigint", text: "18446744073709551617" };
  const amount = { kind: "decimal", text: "-0.0000000000000000100" };
  const codec = {
    kind: "object",
    properties: { id: { kind: "bigint" }, amount: { kind: "decimal", nullable: true } },
    required: ["id"],
  };
  const models = new api.Models([{ name: "order", codec, initial: { id, amount } }]);
  const binding = { model: "order", path: ["amount"] };
  let changes = 0;
  models.subscribe(() => changes++, [{ model: "order" }]);
  for (const wrong of [
    0,
    1.5,
    "1",
    id,
    { ...amount, extra: 1 },
    { kind: "decimal", text: 1 },
    ...["", "01", " 1", "+2", "1.", "1.00\n", "1e4", "NaN", "Infinity"].map((text) => ({
      ...amount,
      text,
    })),
  ]) {
    assert.throws(() => models.write(binding, wrong));
  }
  assert.throws(() =>
    models.write({ model: "order", path: ["id"] }, { kind: "bigint", text: "3.14" }),
  );
  assert.throws(() => models.write({ model: "order", path: ["id", "text"] }, "0"));
  assert.throws(
    () =>
      new api.Models([
        { name: "bad", codec: { kind: "bigint", nullable: true, format: "float" }, initial: null },
      ]),
    /atomic leaf/,
  );
  assert.equal(changes, 0);
  assert.equal(models.version("order"), 0);
  assert.deepEqual(models.get("order"), { id, amount });
  models.write(binding, null);
  assert.deepEqual(models.get("order"), { id, amount: null });
  models.write(binding, undefined);
  assert.deepEqual(models.get("order"), { id });
  models.write(binding, amount);
  assert.deepEqual(models.get("order"), { id, amount });
  assert.equal(changes, 3);
});

test("model subscribers follow bound fields, nested conditions and explicit refresh", () => {
  const { models } = environment();
  const updates = [];
  const stop = models.subscribe(
    (changes) => updates.push([...changes.keys()]),
    [
      { model: "record", path: ["text"] },
      {
        op: "and",
        args: [
          { op: "not", args: [{ op: "ref", model: "enabled" }] },
          { op: "eq", model: "reply", value: "initial" },
        ],
      },
      undefined,
    ],
  );
  models.set("other", "dragging");
  assert.deepEqual(updates, []);
  models.set("enabled", true);
  models.set("reply", "next");
  models.write({ model: "record", path: ["text"] }, "updated");
  assert.deepEqual(updates, [["enabled"], ["reply"], ["record"]]);
  const batch = models.batch();
  models.set("other", "changed");
  models.refresh();
  batch.commit();
  assert.deepEqual(updates.at(-1), ["other"]);
  const outer = models.batch();
  models.set("other", "again");
  const inner = models.batch();
  models.refresh();
  inner.rollback();
  outer.commit();
  assert.equal(updates.length, 4);
  models.refresh();
  assert.deepEqual(updates.at(-1), []);
  stop();
  models.set("enabled", false);
  assert.equal(updates.length, 5);
});

test("path subscriptions distinguish sibling indices, dotted keys, null and missing values", () => {
  const text = { kind: "string", nullable: true };
  const codec = {
    kind: "object",
    properties: { rows: { kind: "array", items: text }, "rows.0": text },
  };
  const models = new api.Models([{ name: "prefs", codec, initial: { rows: ["a", "b"] } }]);
  const first = { model: "prefs", path: ["rows", 0] };
  const literal = { model: "prefs", path: ["rows.0"] };
  const values = [];
  models.subscribe(() => values.push(models.source(first).value), [first]);
  const copy = models.source({ model: "prefs", path: ["rows"] }).value;
  copy[0] = "mutated copy";
  assert.equal(models.source(first).value, "a");
  models.write(literal, "other");
  models.write({ model: "prefs", path: ["rows", 1] }, "changed");
  const batch = models.batch();
  models.write(first, "temporary");
  models.write(first, "a");
  batch.commit();
  assert.deepEqual(values, []);
  models.set("prefs", { rows: [null] });
  models.set("prefs", { rows: [] });
  models.write(first, "restored");
  assert.deepEqual(values, [null, undefined, "restored"]);
});

test("a batch publishes each subscriber once in mount order and skips removed owners", () => {
  const { models } = environment();
  const calls = [];
  const reply = { model: "reply" };
  const enabled = { model: "enabled" };
  models.subscribe(() => {
    calls.push("parent");
    stop();
  }, [reply]);
  models.subscribe(() => calls.push("both"), [enabled, reply, enabled]);
  const stop = models.subscribe(() => calls.push("removed"), [enabled]);
  models.subscribe(() => calls.push("explicit"), []);
  const batch = models.batch();
  models.set("enabled", true);
  models.set("reply", "changed");
  batch.commit();
  assert.deepEqual(calls, ["parent", "both"]);
  calls.length = 0;
  models.refresh();
  assert.deepEqual(calls, ["parent", "both", "explicit"]);
});

test("a private mount initializes new owners and coalesces writes with the surrounding batch", () => {
  const { models } = environment();
  const calls = [];
  models.subscribe(() => calls.push("sibling"), []);
  models.subscribe(() => calls.push("existing"), [{ model: "enabled" }]);
  const outer = models.batch();
  const mount = models.batch({ mount: true });
  models.subscribe(() => calls.push("new"), []);
  models.subscribe(() => calls.push("bound"), [{ model: "enabled" }]);
  mount.commit();
  models.set("enabled", true);
  assert.deepEqual(calls, []);
  outer.commit();
  assert.deepEqual(calls, ["existing", "new", "bound"]);
});

test("local intermediate values only checkpoint native controls when observed", async () => {
  const { models } = environment();
  const graph = {};
  const themes = {
    graph,
    resources: new Set(),
    computer: { settle: (run) => run([]) },
    prepare: () => ({ graph }),
    snapshot: () => ({ graph }),
    install() {},
  };
  let checkpoints = 0;
  const events = new api.Events({ development: false }, models, assert.fail, themes, () => {
    checkpoints++;
    return () => {};
  });
  const write = (css) =>
    events.request(
      { isConnected: true },
      "colorpicker.change",
      {
        kind: "local",
        commands: [
          {
            type: "model.update",
            target: "reply",
            data: { op: "get", args: [{ op: "values" }, { op: "literal", value: "css" }] },
          },
        ],
      },
      { css },
      () => true,
    );
  await write("#1677ff");
  assert.equal(models.get("reply"), "#1677ff");
  assert.equal(checkpoints, 0);
  const stop = models.subscribe(() => {}, [{ model: "reply" }]);
  await write("#ffffff");
  assert.equal(checkpoints, 1);
  stop();
  await write("#000000");
  assert.equal(checkpoints, 1);
});

test("native checkpoints follow immediate model subscribers and release unmounted owners", () => {
  const { models } = environment();
  const slider = {},
    other = {};
  const release = models.mountingOwner(slider, () => {
    models.mountingOwner(other, () => models.subscribe(() => {}, [{ model: "other" }]));
    return models.subscribe(() => {}, [{ model: "reply" }]);
  });
  const deferred = models.subscribe(() => {}, [{ model: "reply" }], { deferred: true });
  assert.deepEqual([...models.nativeOwners(["reply"])], [slider]);
  assert.deepEqual([...models.nativeOwners(["other"])], [other]);
  release();
  assert.equal(models.nativeOwners(["reply"]).size, 0);
  deferred();
  const external = models.subscribe(() => {}, [{ model: "reply" }]);
  assert.equal(models.nativeOwners(["reply"]), undefined);
  external();
});
