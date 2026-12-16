// Explicit upstream-oracle refresh. Ordinary generation never replaces expectations.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compute } from "../../internal/browser/generated/theme.mjs";

const require = createRequire(import.meta.url);
const upstream = require("antd/lib/theme").default;
const pkg = require("antd/package.json");
assert.equal(pkg.version, "6.6.7");
const algorithms = {
  default: upstream.defaultAlgorithm,
  dark: upstream.darkAlgorithm,
  compact: upstream.compactAlgorithm,
};
const combinations = [
  ["default"],
  ["dark"],
  ["compact"],
  ["default", "dark"],
  ["dark", "compact"],
  ["compact", "dark"],
  ["default", "compact"],
  ["compact", "compact"],
  ["dark", "default"],
];
const inputs = [
  {},
  {
    colorPrimary: "#7b2cbf",
    colorInfo: "#00897b",
    colorSuccess: "#10852a",
    colorError: "#e53935",
    colorWarning: "#ff8f00",
    blue: "#123abc",
    pink: "#ec407a",
  },
  {
    colorPrimary: "rgb(19 117 82 / 75%)",
    colorTextBase: "#193742",
    colorBgBase: "#eaf5fa",
    colorShadow: "rgba(81,45,168,0.3)",
    borderRadius: 9.5,
    fontSize: 17,
    sizeUnit: 5,
    sizeStep: 5,
    controlHeight: 38,
  },
  {
    colorPrimary: "hsl(270deg 60% 40% / 50%)",
    colorInfo: "rebeccapurple",
    colorLink: "#005500",
    motion: false,
    focusOutline: false,
    fontSize: 18,
    lineWidth: 2,
  },
  {
    colorPrimary: "#000",
    colorBgBase: "#010101",
    colorTextBase: "#eee",
    fontSize: 13,
    borderRadius: 0,
    motionUnit: 0.25,
    motionBase: 0.1,
  },
  {
    colorPrimary: "#fff",
    colorSuccess: "#808080",
    colorBorder: "#bada55",
    colorPrimaryBg: "#010203",
    colorShadow: "#12345680",
    padding: 0,
    lineHeight: 2,
    colorSplit: "#abc",
    fontWeightStrong: 750,
  },
];
const cases = [];
for (const [index, token] of inputs.entries())
  for (const names of combinations)
    cases.push({ name: `input-${index}-${names.join("+")}`, token, algorithms: names });
for (const radius of [1, 2, 4, 4.99, 5, 5.99, 6, 6.99, 7, 7.99, 8, 13.99, 14, 15.99, 16, 24])
  cases.push({
    name: `radius-${radius}`,
    token: { borderRadius: radius },
    algorithms: ["default"],
  });
for (const hue of [0, 59, 60, 61, 239, 240, 241, 359])
  cases.push({
    name: `hue-${hue}`,
    token: { colorPrimary: `hsv(${hue},65%,75%)` },
    algorithms: ["dark", "compact"],
  });
let randomSeed = 0x6a09e667;
const random = (max) => {
  randomSeed ^= randomSeed << 13;
  randomSeed ^= randomSeed >>> 17;
  randomSeed ^= randomSeed << 5;
  return (randomSeed >>> 0) % max;
};
const color = () => `#${random(0x1000000).toString(16).padStart(6, "0")}`;
for (let index = 0; index < 50; index++) {
  const token = Object.fromEntries(
    Object.keys(require("antd/lib/theme/themes/seed").default)
      .filter(
        (key) =>
          typeof upstream.defaultSeed[key] === "string" && /^#/.test(upstream.defaultSeed[key]),
      )
      .map((key) => [key, color()]),
  );
  Object.assign(token, {
    colorBgBase: color(),
    colorTextBase: color(),
    colorLink: color(),
    colorShadow: `rgba(11,55,99,${index === 0 ? 0.000001 : random(100) / 100})`,
    fontSize: 10 + random(14),
    borderRadius: random(250) / 10,
    lineWidth: random(4),
    sizeUnit: 1 + random(8),
    sizeStep: 1 + random(7),
    controlHeight: 24 + random(20),
    motionUnit: random(500) / 1000,
    motionBase: random(100) / 1000,
    motion: index % 2 === 0,
    focusOutline: index % 3 === 0,
    opacityImage: random(101) / 100,
    zIndexBase: random(20),
    zIndexPopupBase: 1000 + random(100),
    wireframe: index % 2 === 0,
    sizePopupArrow: 8 + random(16),
  });
  cases.push({
    name: `seeded-${index}`,
    token,
    algorithms: combinations[index % combinations.length],
  });
}
for (const test of cases) {
  const expected = upstream.getDesignToken({
    token: test.token,
    algorithm: test.algorithms.map((name) => algorithms[name]),
  });
  assert.deepEqual(compute(test.token, test.algorithms), expected, test.name);
  test.expected = expected;
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
await mkdir(path.join(root, "internal/themeengine/testdata"), { recursive: true });
const fixture = {
  upstream: "antd@6.6.7",
  colors: require("@ant-design/colors/package.json").version,
  fastColor: require("@ant-design/fast-color/package.json").version,
  cases,
};
const target = path.join(root, "internal/themeengine/testdata/upstream.json");
if (process.argv.includes("--update"))
  await writeFile(target, `${JSON.stringify(fixture, null, 2)}\n`);
else
  assert.deepEqual(
    JSON.parse(await readFile(target, "utf8")),
    fixture,
    "stored upstream fixtures changed; review before --update",
  );
console.log(`Upstream theme parity: ${cases.length} full-token fixtures`);
