import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { before, test } from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url));
const { build } = require("esbuild");
let createRendererEvents;
before(async () => {
  const result = await build({
    entryPoints: [new URL("./renderer-events.ts", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  ({ createRendererEvents } = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  ));
});

test("Renderer callbacks start immediately and concurrently before replacement", async () => {
  const errors = [],
    events = createRendererEvents((error) => errors.push(error)),
    first = Promise.withResolvers(),
    second = Promise.withResolvers(),
    started = [];
  assert.equal(events.pending(), false);
  events.publish(() => {
    started.push("first");
    return first.promise;
  });
  events.publish(() => {
    started.push("second");
    return second.promise;
  });
  assert.deepEqual(started, ["first", "second"]);
  assert.equal(events.pending(), true);
  let ready = false;
  const replacement = events.ready().then(() => {
    ready = true;
  });
  first.resolve();
  await nextTurn();
  assert.equal(ready, false);
  assert.equal(events.pending(), true);
  second.resolve();
  await replacement;
  assert.equal(ready, true);
  assert.equal(events.pending(), false);
  assert.deepEqual(errors, []);
});

test("Renderer replacement also waits for callbacks published while waiting", async () => {
  const events = createRendererEvents((error) => {
      throw error;
    }),
    first = Promise.withResolvers(),
    added = Promise.withResolvers();
  events.publish(() => first.promise);
  let ready = false;
  const replacement = events.ready().then(() => {
    ready = true;
  });
  events.publish(() => added.promise);
  first.resolve();
  await nextTurn();
  assert.equal(ready, false);
  added.resolve();
  await replacement;
  assert.equal(ready, true);
});

test("failed callbacks release replacement and preserve error and abort reporting", async () => {
  const errors = [],
    events = createRendererEvents((error) => errors.push(error)),
    failed = new Error("business response failed"),
    synchronous = new Error("callback failed before returning"),
    survivor = Promise.withResolvers();
  events.publish(() => Promise.reject(failed));
  events.publish(() => {
    throw synchronous;
  });
  events.publish(() => Promise.reject(new DOMException("removed owner", "AbortError")));
  events.publish(() => survivor.promise);
  let ready = false;
  const replacement = events.ready().then(() => {
    ready = true;
  });
  await nextTurn();
  assert.equal(ready, false);
  assert.deepEqual(errors, [failed, synchronous]);
  survivor.resolve();
  await replacement;
  await events.ready();
  assert.equal(ready, true);
});
