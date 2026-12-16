import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("react/package.json").version, "19.2.5");
assert.equal(require("react-dom/package.json").version, "19.2.5");
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  reactRoot = path.dirname(require.resolve("react-dom/package.json")),
  server = await readFile(path.join(reactRoot, "cjs/react-dom-server.node.production.js"), "utf8"),
  client = await readFile(path.join(reactRoot, "cjs/react-dom-client.production.js"), "utf8"),
  source = await readFile(path.join(root, "components/tree/data-style.ts"), "utf8"),
  directory = await mkdtemp(path.join(os.tmpdir(), "antgo-tree-style-")),
  outfile = path.join(directory, "style.mjs");
await build({
  absWorkingDir: root,
  stdin: {
    contents:
      'export {resolveNodeStyle} from "./components/tree/data-style.ts"; export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";',
    resolveDir: root,
  },
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
});
const { resolveNodeStyle, computedValue, readComputed } = await import(pathToFileURL(outfile).href);
process.on("exit", () => void rm(directory, { recursive: true, force: true }));
const empty = { part: "node", properties: {} };
const resolve = (record, style = empty) => resolveNodeStyle({ data: computedValue(record), style });
const css = (style) => style.order.map((name) => `${name}:${style.properties[name]}`).join(";");
function nativeCSS(style) {
  const html = renderToStaticMarkup(React.createElement("div", { style }));
  return (html.match(/ style="([^"]*)"/)?.[1] ?? "")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
const names = (text) => {
  const match = text.match(/(?:var unitlessNumbers|const unitless) = new Set\(\s*"([^"]+)"/);
  assert.ok(match, "locked React unitless source is present");
  return match[1].split(" ");
};

test("Tree raw style uses the exact locked React DOM numeric property table", () => {
  const nativeNames = names(server);
  assert.deepEqual(names(client), nativeNames);
  assert.deepEqual(names(source), nativeNames);
  for (const value of [0, -0, 1.25]) {
    const style = Object.fromEntries(nativeNames.map((name) => [name, value]));
    Object.assign(style, { width: value, marginTop: value, "--raw-number": value });
    const result = resolve({ key: "a", style });
    assert.equal(css(result.style), nativeCSS(style));
    assert.deepEqual(readComputed(result.data), { key: "a", style });
    assert.deepEqual(result.record, readComputed(result.data));
  }
});

test("Tree typed CSS overrides React keys without coercing string numbers or changing raw data", () => {
  const style = {
    width: 12,
    lineHeight: 1.5,
    WebkitLineClamp: 3,
    msFlex: 2,
    marginTop: 4,
    opacity: " 0.5 ",
    "--theme": 7,
    display: false,
    height: null,
    color: "",
  };
  const input = computedValue({ key: "a", payload: { retained: true }, style });
  const before = structuredClone(input);
  const result = resolveNodeStyle({
    data: input,
    style: {
      part: "node-a-item",
      properties: {
        width: "20px",
        "line-height": "2",
        "-webkit-line-clamp": "4",
        "-ms-flex": "5",
        "padding-left": "6px",
        "--theme": "8",
      },
      order: ["width", "line-height", "-webkit-line-clamp", "-ms-flex", "padding-left", "--theme"],
    },
  });
  const expected = {
    ...style,
    width: "20px",
    lineHeight: "2",
    WebkitLineClamp: "4",
    msFlex: "5",
    paddingLeft: "6px",
    "--theme": "8",
  };
  assert.deepEqual(readComputed(result.data), {
    key: "a",
    payload: { retained: true },
    style: expected,
  });
  assert.deepEqual(input, before, "source record remains immutable");
  assert.deepEqual(result.record, readComputed(result.data));
  assert.equal(css(result.style), nativeCSS(expected));
  assert.deepEqual(result.style.numberProperties, ["margin-top"]);
  assert.equal(result.style.properties["line-height"], "2");
  assert.equal(result.style.part, "node-a-item");
});

test("Tree empty style presence and shorthand assignment order follow the real React input", () => {
  for (const record of [{ key: 0 }, { key: 0, style: null }, { key: 0, style: undefined }]) {
    const input = computedValue(record);
    const result = resolveNodeStyle({ data: input, style: empty });
    assert.equal(result.data, input);
    assert.deepEqual(readComputed(result.data), record);
    assert.deepEqual(result.record, record);
    assert.equal(css(result.style), "");
  }
  const result = resolve(
    { style: { marginLeft: 2, margin: "5px", width: "12", height: 0, zIndex: 0 } },
    { part: "node", properties: { "margin-left": "8px" }, order: ["margin-left"] },
  );
  assert.equal(
    css(result.style),
    nativeCSS({ marginLeft: "8px", margin: "5px", width: "12", height: 0, zIndex: 0 }),
  );
  assert.equal(result.style.properties.width, "12", "string number never receives px");
  assert.deepEqual(result.style.numberProperties, ["height", "z-index"]);
  assert.throws(() => resolve({ style: "color:red" }), /style must be an object/);
  assert.throws(
    () => resolve({}, { part: "node", properties: { color: "red" }, order: [] }),
    /style order/,
  );
});

test("Tree preserves custom-property whitespace used by the real React client setter", () => {
  const table = client.slice(
    client.indexOf("var unitlessNumbers = new Set("),
    client.indexOf("function setValueForStyle("),
  );
  const body = client.slice(
    client.indexOf("function setValueForStyle("),
    client.indexOf("function setValueForStyles("),
  );
  const nativeSet = runInNewContext(`${table}\n${body}\nsetValueForStyle`, { Set });
  const values = new Map();
  nativeSet(
    { setProperty: (name, value) => values.set(name, String(value)) },
    "--spaced",
    "  red  ",
  );
  const result = resolve({ style: { "--spaced": "  red  " } });
  assert.equal(result.style.properties["--spaced"], values.get("--spaced"));
  assert.equal(result.style.properties["--spaced"], "  red  ");
});
