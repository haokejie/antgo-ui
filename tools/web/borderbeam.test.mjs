import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import "./borderbeam-fixtures.mjs";

const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-borderbeam-"));
const target = path.join(temporary, "host.mjs");
await build({
  entryPoints: [fileURLToPath(new URL("../../components/borderbeam/host.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: target,
});
const candidate = await import(pathToFileURL(target).href);

test("initial inset keeps each native border width and signed zero spelling", () => {
  assert.equal(candidate.borderInset([1, 2.5, 0, 4]), "-1px -2.5px -0px -4px");
  assert.throws(() => candidate.borderInset([1, 2, 3]));
  assert.throws(() => candidate.borderInset([1, Number.NaN, 3, 4]));
});

after(async () => {
  await rm(temporary, { recursive: true, force: true });
});
