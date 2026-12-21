import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "esbuild";

let Runtime, readDeclaration;
before(async () => {
  const result = await build({
    stdin: {
      contents: 'export {Runtime,readDeclaration} from "../../internal/browser/runtime/lifecycle";',
      resolveDir: import.meta.dirname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  ({ Runtime, readDeclaration } = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  ));
});

function environment() {
  // Native checkpoints need only the mounted-instance registry. No DOM or
  // component rendering capability participates in these ownership cases.
  const runtime = new Runtime({ themes: { development: false } }, {}, new Set());
  return { runtime, instances: runtime.instances };
}

test("a surviving mounted instance restores its content before its native value", () => {
  const { runtime, instances } = environment(),
    root = { isConnected: true },
    calls = [],
    value = { draft: "captured" };
  instances.set(root, {
    native: {
      snapshot: () => value,
      checkpoint: () => () => calls.push("content"),
      restore: (snapshot) => calls.push(snapshot),
    },
  });
  const restore = runtime.checkpointNative();
  assert.deepEqual(calls, []);
  restore();
  assert.deepEqual(calls, ["content", value]);
});

test("same-node remount restores the new instance without calling retired content or styles", () => {
  const { runtime, instances } = environment(),
    root = { isConnected: true },
    value = { draft: "captured", queue: ["field message"] },
    restored = [];
  instances.set(root, {
    native: {
      snapshot: () => value,
      checkpoint: () => () => {
        throw Error("retired stylesheet must not be used");
      },
      restore: () => {
        throw Error("retired native controller must not be used");
      },
    },
  });
  const restore = runtime.checkpointNative();
  instances.set(root, { native: { restore: (snapshot) => restored.push(snapshot) } });
  restore();
  assert.deepEqual(restored, [value]);
});

test("disconnected and unmounted roots cannot reactivate captured native work", () => {
  for (const state of ["disconnected", "unmounted"]) {
    const { runtime, instances } = environment(),
      root = { isConnected: true },
      calls = [];
    instances.set(root, {
      native: {
        snapshot: () => null,
        checkpoint: () => () => calls.push("content"),
        restore: () => calls.push("restore"),
      },
    });
    const restore = runtime.checkpointNative();
    if (state === "disconnected") root.isConnected = false;
    else instances.delete(root);
    restore();
    assert.deepEqual(calls, []);
  }
});

test("a different node with the same ID does not inherit an old native checkpoint", () => {
  const { runtime, instances } = environment(),
    oldRoot = { id: "shared", isConnected: true },
    nextRoot = { id: "shared", isConnected: true },
    calls = [];
  instances.set(oldRoot, {
    native: {
      snapshot: () => "old",
      checkpoint: () => () => calls.push("old content"),
      restore: () => calls.push("old restore"),
    },
  });
  const restore = runtime.checkpointNative();
  instances.delete(oldRoot);
  instances.set(nextRoot, { native: { restore: () => calls.push("new restore") } });
  restore();
  assert.deepEqual(calls, []);
});

test("content restoration may remount the owner before its native value is restored", () => {
  const { runtime, instances } = environment(),
    root = { isConnected: true },
    calls = [];
  instances.set(root, {
    native: {
      snapshot: () => "captured",
      checkpoint: () => () => {
        instances.set(root, { native: { restore: (value) => calls.push(value) } });
      },
      restore: () => {
        throw Error("content replaced this controller");
      },
    },
  });
  runtime.checkpointNative()();
  assert.deepEqual(calls, ["captured"]);
});

test("a native rollback error is preserved and other surviving instances still restore", () => {
  const { runtime, instances } = environment(),
    failure = new Error("actual native restore failure"),
    calls = [];
  instances.set(
    { isConnected: true },
    {
      native: {
        snapshot: () => null,
        restore: () => {
          throw failure;
        },
      },
    },
  );
  instances.set(
    { isConnected: true },
    { native: { snapshot: () => "other", restore: (value) => calls.push(value) } },
  );
  assert.throws(runtime.checkpointNative(), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.message, "antgo: native rollback failed");
    assert.deepEqual(error.errors, [failure]);
    return true;
  });
  assert.deepEqual(calls, ["other"]);
});

test("nested captures use native rollback mode only for the lifetime of the checkpoint", () => {
  const { runtime, instances } = environment();
  const root = { id: "button", isConnected: true, dataset: { antgoComponent: "button" } };
  runtime.modules.set("button", {});
  const modes = [];
  const capture = () => runtime.capture(root);
  instances.set(root, {
    snapshot: (mode) => modes.push(mode),
    native: {
      snapshot: () => null,
      checkpoint: () => {
        capture();
        throw Error("capture failed");
      },
    },
  });
  assert.throws(() => runtime.checkpointNative(), /capture failed/);
  capture();
  assert.deepEqual(modes, ["native", undefined]);
});

test("terminal cleanup skips snapshots and releases detached and nested owners exactly once", () => {
  const events = [];
  const tree = {};
  const runtime = new Runtime(
    { themes: { development: false }, events: { dispose: () => events.push("events") } },
    {},
    new Set(),
  );
  const detached = { isConnected: false };
  runtime.instances.set(
    {},
    {
      snapshot() {
        throw Error("terminal teardown must not take a snapshot");
      },
      destroy() {
        events.push("parent");
        runtime.destroy(detached);
      },
    },
  );
  runtime.instances.set(detached, {
    destroy() {
      events.push("child");
    },
  });
  runtime.disposeDocument(tree);
  runtime.disposeDocument(tree);
  assert.deepEqual(events, ["events", "parent", "child"]);
  assert.equal(runtime.instances.size, 0);
});

test("prepared declarations belong to a single mount and change with the root or its source", () => {
  const root = { dataset: { antgoProps: "a" }, nextElementSibling: {} };
  const ctx = { declarations: new Map() };
  let calls = 0;
  const read = () => ++calls;
  assert.equal(readDeclaration(root, ctx, read), 1);
  assert.equal(readDeclaration(root, ctx, read), 1);
  root.dataset.antgoProps = "b";
  assert.equal(readDeclaration(root, ctx, read), 2);
  root.nextElementSibling = {};
  assert.equal(readDeclaration(root, ctx, read), 3);
  assert.equal(readDeclaration(root, { declarations: new Map() }, read), 4);
  assert.equal(readDeclaration(root, {}, read), 5);
});

test("a known owner takes one snapshot regardless of the number of unrelated inputs", () => {
  const { runtime, instances } = environment();
  const active = { isConnected: true };
  const calls = [];
  instances.set(active, {
    native: {
      snapshot: () => calls.push("snapshot"),
      restore: () => calls.push("restore"),
    },
  });
  for (let i = 0; i < 100; i++) {
    instances.set(
      { isConnected: true },
      {
        native: { snapshot: () => assert.fail("unrelated input captured") },
      },
    );
  }
  runtime.checkpointNative(new Set([active]))();
  assert.deepEqual(calls, ["snapshot", "restore"]);
});
