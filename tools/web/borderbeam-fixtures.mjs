import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { getBorderBeamGradient } = require("antd/lib/border-beam/util");
const inputs = [
  null,
  "#36cfc9",
  "",
  [],
  [{ color: "red", percent: 100 }],
  [{ color: "red", percent: -25 }],
  [{ color: "red", percent: 125 }],
  [{ color: "red", percent: 25.17857142857143 }],
  [{ color: "red", percent: 35.714285714285715 }],
  [{ color: "red", percent: 55 }],
  [
    { color: "#1677ff", percent: 0 },
    { color: "#36cfc9", percent: 55 },
    { color: "#95de64", percent: 100 },
  ],
  [
    { color: "red", percent: 90 },
    { color: "blue", percent: 20 },
  ],
];
const fixtures = inputs.map((color) => ({ color, expected: getBorderBeamGradient(color) ?? null }));
const target = new URL("../../components/borderbeam/testdata/gradients.json", import.meta.url);
const text = `${JSON.stringify(fixtures, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(new URL(".", target), { recursive: true });
  await writeFile(target, text);
} else assert.equal(await readFile(target, "utf8"), text);
console.log(`BorderBeam ${fixtures.length} pinned gradient fixtures verified`);
