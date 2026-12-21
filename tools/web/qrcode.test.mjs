import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
const { useQRCode } = require("@rc-component/qrcode/lib/hooks/useQRCode"),
  { QRCodeSVG } = require("@rc-component/qrcode");
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/qrcode/package.json").version, "2.0.0");
let directory, plan;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-qrcode-"));
  const output = path.join(directory, "logic.mjs");
  const bundled = await build({
    absWorkingDir: fileURLToPath(new URL("../..", import.meta.url)),
    nodePaths: [fileURLToPath(new URL("node_modules", import.meta.url))],
    entryPoints: ["components/qrcode/logic.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
    metafile: true,
  });
  assert.ok(
    Object.keys(bundled.metafile.inputs).every(
      (file) => !/(?:node_modules|third_party)\//.test(file),
    ),
    "the shared encoder must use only local sources",
  );
  ({ plan } = await import(pathToFileURL(output).href));
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});
function settings(input) {
  return input.icon
    ? {
        src: "/icon.svg",
        width: input.iconWidth,
        height: input.iconHeight,
        excavate: true,
        crossOrigin: "anonymous",
      }
    : undefined;
}
function Probe({ input, accept }) {
  const result = useQRCode({
    value: input.value,
    level: input.level,
    minVersion: 1,
    includeMargin: false,
    marginSize: input.marginSize,
    boostLevel: input.boostLevel,
    size: input.size,
    imageSettings: settings(input),
  });
  accept(result);
  return null;
}
const vectors = [
  { value: "https://ant.design", level: "M" },
  { value: "01234567890123456789", level: "L", boostLevel: false, marginSize: -2.8 },
  { value: ["123456789", "HELLO WORLD", "中文😀"], level: "Q", marginSize: 3.9 },
  { value: [], level: "H" },
  { value: [""], level: "L" },
  { value: "long".repeat(100), level: "H", boostLevel: false },
  { value: "icon", level: "M", icon: true, iconWidth: 0, iconHeight: 20.5, size: 171.25 },
  {
    value: ["1234", "abcd"],
    level: "Q",
    icon: true,
    iconWidth: 37.5,
    iconHeight: 47.25,
    marginSize: 2,
  },
].map((vector) => ({ size: 160, icon: false, iconWidth: 40, iconHeight: 40, ...vector }));
test("QRCode shared plan matches locked rc hooks and actual SVG paths", () => {
  for (const input of vectors) {
    let native;
    renderToStaticMarkup(
      React.createElement(Probe, {
        input,
        accept: (result) => {
          native = result;
        },
      }),
    );
    const actual = plan(input);
    assert.deepEqual(actual.cells, native.cells);
    assert.equal(actual.margin, native.margin);
    assert.equal(actual.numCells, native.numCells);
    if (actual.image) assert.deepEqual(actual.image, native.calculatedImageSettings);
    else assert.equal(native.calculatedImageSettings, null);
    const html = renderToStaticMarkup(
      React.createElement(QRCodeSVG, {
        value: input.value,
        level: input.level,
        size: input.size,
        marginSize: input.marginSize,
        boostLevel: input.boostLevel,
        imageSettings: settings(input),
      }),
    );
    const paths = [...html.matchAll(/<path[^>]*\sd="([^"]*)"/g)];
    assert.equal(paths[1]?.[1], actual.svgPath);
    assert.ok(html.includes(`viewBox="0 0 ${actual.numCells} ${actual.numCells}"`));
  }
});
test("QRCode segments, boostLevel and native capacity errors are preserved", () => {
  const single = { ...vectors[0], value: "12345678901234567890lower" },
    split = { ...single, value: ["12345678901234567890", "lower"] };
  assert.notDeepEqual(plan(single).cells, plan(split).cells);
  const boost = { ...vectors[0], value: "x", level: "L" };
  assert.notDeepEqual(plan(boost).cells, plan({ ...boost, boostLevel: false }).cells);
  const tooLong = { ...vectors[0], value: "x".repeat(10000) };
  let nativeError;
  try {
    renderToStaticMarkup(React.createElement(Probe, { input: tooLong, accept() {} }));
  } catch (error) {
    nativeError = error;
  }
  assert.ok(nativeError instanceof Error);
  assert.throws(() => plan(tooLong), { name: nativeError.name, message: nativeError.message });
  assert.throws(() => plan({ ...vectors[0], value: ["valid", false] }), /value must be a string/);
});

test("QR Model 2 matches the reference matrix for all versions and error levels", () => {
  const { QrCode, QrSegment, Ecc } = require("@rc-component/qrcode/lib/libs/qrcodegen");
  for (const [level, correction] of Object.entries({
    L: Ecc.LOW,
    M: Ecc.MEDIUM,
    Q: Ecc.QUARTILE,
    H: Ecc.HIGH,
  })) {
    for (let version = 1; version <= 40; version++) {
      // Fill the last complete byte of this version, including the wider
      // length field that starts at version 10. Force byte mode with ASCII lowercase.
      const capacity = QrCode.getNumDataCodewords(version, correction) - (version < 10 ? 2 : 3);
      const value = "x".repeat(capacity);
      const expected = QrCode.encodeSegments(
        QrSegment.makeSegments(value),
        correction,
        version,
        version,
        -1,
        false,
      );
      const actual = plan({ ...vectors[0], value, level, boostLevel: false });
      assert.equal(actual.cells.length, 17 + 4 * version);
      assert.deepEqual(actual.cells, expected.getModules(), `version ${version}, level ${level}`);
    }
  }
});
