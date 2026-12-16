// Fixed upstream oracle; only --update may change expectations.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const catalogSource = await readFile(
  new URL("../../locale/catalog_gen.go", import.meta.url),
  "utf8",
);
const match = catalogSource.match(/const catalogJSON = ("(?:\\.|[^"\\])*")/);
if (!match) throw new Error("locale catalog not generated");
const catalog = JSON.parse(JSON.parse(match[1]));
const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
};
const digest = (value) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
const oracle = Object.fromEntries(
  Object.keys(catalog)
    .sort()
    .map((name) => {
      const data = require(`antd/lib/locale/${name}.js`).default;
      assert.deepEqual(catalog[name], data, `generated locale differs: ${name}`);
      return [name, digest(data)];
    }),
);
const file = new URL("../../locale/testdata/upstream.json", import.meta.url);
if (process.argv.includes("--update"))
  await writeFile(file, `${JSON.stringify(oracle, null, 2)}\n`);
else assert.deepEqual(oracle, JSON.parse(await readFile(file, "utf8")));
console.log(`Upstream locale parity: ${Object.keys(oracle).length} complete packages`);
