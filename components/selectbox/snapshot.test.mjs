import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { before, test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast"),
  { build } = require("esbuild");
let snapshot;
before(async () => {
  const source = await readFile(new URL("./client.ts", import.meta.url), "utf8"),
    file = ts.createSourceFile("client.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS),
    names = ["SelectionMemo", "keyState", "stateKey", "memoState", "readMemo"];
  // Execute the controller's actual private serializer/reader without mounting
  // a second controller or mirroring its snapshot rules in the test.
  const declarations = names.map((name) => {
    const declaration = file.statements.find((node) => node.name?.getText(file) === name);
    assert.ok(declaration, `missing actual snapshot declaration ${name}`);
    return declaration.getText(file);
  });
  const result = await build({
    stdin: {
      contents: [
        'import type { JSONValue } from "../../internal/browser/generated/protocol";',
        'import type { OptionValue } from "./data";',
        'import { isRecord } from "../../internal/browser/shared/schema";',
        ...declarations,
        "export { memoState, readMemo };",
      ].join("\n"),
      resolveDir: new URL(".", import.meta.url).pathname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  snapshot = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});

test("Select and private combobox selection/ARIA memos survive the actual Region snapshot round trip", () => {
  for (const mode of ["", "multiple", "tags", "combobox"])
    for (const aria of [false, true]) {
      const original = {
          mode,
          values: new Set([undefined, null, 0, "0", "Alpha"]),
          ...(aria ? { search: "Alpha" } : {}),
        },
        wire = JSON.parse(JSON.stringify(snapshot.memoState(original)));
      assert.deepEqual(snapshot.readMemo(wire, aria), original);
    }
  assert.equal(snapshot.readMemo(snapshot.memoState(undefined), false), undefined);
});

test("Snapshot restore still rejects unknown modes, duplicate typed values and missing ARIA search", () => {
  assert.throws(() => snapshot.readMemo({ mode: "invalid", values: [] }, false), /selection memo/);
  assert.throws(
    () => snapshot.readMemo({ mode: "combobox", values: [["a"], ["a"]] }, false),
    /duplicate/,
  );
  assert.throws(() => snapshot.readMemo({ mode: "combobox", values: [] }, true), /selection memo/);
});
