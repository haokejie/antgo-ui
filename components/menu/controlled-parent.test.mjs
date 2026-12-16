import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "../../tools/web/node_modules/esbuild/lib/main.js";

let controlledItems;
before(async () => {
  const result = await build({
    entryPoints: [new URL("./controlled-parent.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  });
  ({ controlledItems } = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  ));
});
const item = (key, parent, children = [], type = "item") => ({ key, parent, children, type });

test("controlled Menu projection preserves source indices and nested parents across search removal and return", () => {
  const items = [item("group", -1, [1, 2], "submenu"), item("a", 0), item("b", 0), item("c", -1)],
    roots = [0, 3],
    original = structuredClone(items),
    frame = { keys: ["group", "b"], selectedKeys: ["a"], openKeys: ["group"] },
    next = controlledItems(items, roots, frame);
  assert.deepEqual(next.roots, [0]);
  assert.deepEqual(next.items[0], item("group", -1, [2], "submenu"));
  assert.deepEqual(next.items[1], item("a", 0, [], "null"));
  assert.deepEqual(next.items[2], item("b", 0));
  assert.deepEqual(next.items[3], item("c", -1, [], "null"));
  assert.deepEqual(items, original);
  assert.deepEqual(roots, [0, 3]);
  assert.deepEqual(frame.selectedKeys, ["a"]);
  assert.deepEqual(controlledItems(items, roots, { ...frame, keys: ["group", "a", "b", "c"] }), {
    items,
    roots,
  });
  assert.deepEqual(controlledItems(items, roots, { ...frame, keys: [] }).roots, []);
});

test("controlled Menu projection rejects unknown sources and children without their real parent", () => {
  const items = [item("group", -1, [1], "submenu"), item("a", 0)],
    frame = { selectedKeys: [], openKeys: [] };
  assert.throws(
    () => controlledItems(items, [0], { ...frame, keys: ["new"] }),
    /no declared source/,
  );
  assert.throws(() => controlledItems(items, [0], { ...frame, keys: ["a"] }), /missing its parent/);
});
