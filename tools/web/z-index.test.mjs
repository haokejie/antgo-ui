import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { ConfigProvider } = require("antd");
const native = require("antd/lib/_util/hooks/useZIndex");
const Context = require("antd/lib/_util/zindexContext").default;
const kinds = [
  ...Object.keys(native.containerBaseZIndexOffset),
  ...Object.keys(native.consumerBaseZIndexOffset),
];
const directory = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(directory, "../..");
const output = await build({
  entryPoints: [path.join(root, "internal/browser/shared/z-index.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const { zIndexPlan } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
function Probe({ kind, custom, report }) {
  report(native.useZIndex(kind, custom));
  return null;
}
function oracle(kind, base, parent, custom) {
  let result;
  const probe = React.createElement(Probe, {
    kind,
    custom,
    report: (value) => {
      result = value;
    },
  });
  const child =
    parent === undefined ? probe : React.createElement(Context.Provider, { value: parent }, probe);
  renderToString(
    React.createElement(ConfigProvider, { theme: { token: { zIndexPopupBase: base } } }, child),
  );
  return { zIndex: result[0], context: result[1] };
}

test("z-index matches fixed useZIndex for every kind, absent/zero parents and explicit zero overrides", () => {
  let count = 0;
  for (const kind of kinds)
    for (const base of [0, 37.5, 1000])
      for (const parent of [undefined, 0, -0, 900])
        for (const custom of [undefined, 0, -0, 37.5]) {
          assert.deepEqual(
            zIndexPlan(kind, base, parent, custom),
            oracle(kind, base, parent, custom),
            `${kind}/${base}/${parent}/${custom}`,
          );
          count++;
        }
  assert.equal(kinds.length, 12);
  console.log(`z-index: ${count} actual Native hook vectors`);
});

test("z-index rejects unsupported kinds and non-finite context values", () => {
  assert.throws(() => zIndexPlan("Unknown", 1000), /invalid component/);
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.throws(() => zIndexPlan("Drawer", value), /non-finite/);
    assert.throws(() => zIndexPlan("Drawer", 1000, value), /non-finite/);
    assert.throws(() => zIndexPlan("Drawer", 1000, undefined, value), /non-finite/);
  }
});

test("z-index follows actual DOM and logical portal frontiers without reading its own context", async () => {
  const script = (
    await build({
      absWorkingDir: root,
      stdin: {
        resolveDir: root,
        contents: `import{registerZIndex,resolveZIndex}from'./internal/browser/shared/z-index.ts';import{linkPortal}from'./internal/browser/shared/logical-tree.ts';window.zIndexTest={registerZIndex,resolveZIndex,linkPortal};`,
      },
      bundle: true,
      write: false,
      format: "iife",
      logLevel: "silent",
    })
  ).outputFiles[0].text;
  // Browser plugin is unavailable. This standalone DOM primitive uses the
  // repository's pinned headless Playwright, without an application server.
  const browser = await chromium.launch(),
    page = await browser.newPage(),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setContent(
      '<!doctype html><html><body><div id="physical"><div id="portal"><span id="leaf"></span></div></div><section id="logical"><span id="source"></span></section></body></html>',
    );
    await page.addScriptTag({ content: script });
    const rows = await page.evaluate(() => {
      const { registerZIndex, resolveZIndex, linkPortal } = window.zIndexTest;
      const physical = document.getElementById("physical"),
        portal = document.getElementById("portal"),
        leaf = document.getElementById("leaf"),
        logical = document.getElementById("logical"),
        source = document.getElementById("source");
      const rows = [],
        read = (label, parent, target = leaf) =>
          rows.push({ label, parent, value: resolveZIndex(target, "Drawer", 1000) });
      read("no parent", undefined);
      const releasePhysical = registerZIndex(physical, () => 900);
      read("physical parent", 900);
      let context = 0;
      const releaseLogical = registerZIndex(logical, () => context),
        unlink = linkPortal(portal, source);
      read("portal uses present zero logical context", 0);
      context = 25;
      read("frontier is read live", 25);
      const old = registerZIndex(portal, () => 70);
      read("nearest portal frontier", 70);
      read("node does not consume its own frontier", 25, portal);
      old();
      const replacement = registerZIndex(portal, () => 55);
      old();
      read("stale release cannot remove replacement", 55);
      replacement();
      releaseLogical();
      read("logical boundary does not fall back to physical host", undefined);
      unlink();
      read("unlink restores physical ancestry", 900);
      let duplicate;
      try {
        registerZIndex(physical, () => 0);
      } catch (error) {
        duplicate = error.message;
      }
      releasePhysical();
      read("final cleanup", undefined);
      return { rows, duplicate };
    });
    for (const row of rows.rows)
      assert.deepEqual(row.value, oracle("Drawer", 1000, row.parent), row.label);
    assert.equal(rows.duplicate, "z-index: duplicate context frontier");
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(rows));
  } finally {
    await browser.close();
  }
});
