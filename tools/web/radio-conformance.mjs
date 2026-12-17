// Replay the independent Radio declarations against a checked-out antd tag and the locked npm package.
// Run with node tools/web/radio-conformance.mjs /path/to/ant-design [--write].
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { ConfigProvider, Radio, theme } from "antd";
import { build } from "esbuild";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = path.resolve(import.meta.dirname, "../..");
const inputFile = path.join(root, "internal/docsite/demos/radio-audit.json");
const outputFile = path.join(root, "tests/conformance/radio.json");
const audit = JSON.parse(readFileSync(inputFile, "utf8"));
const fixture = JSON.parse(readFileSync(outputFile, "utf8"));
const sha = (data) => createHash("sha256").update(data).digest("hex");
const version = "6.7.4";
const upstream = process.argv[2];
if (!upstream) throw Error("Radio reference checkout path required");
const git = (...args) => execFileSync("git", ["-C", upstream, ...args]);
const commit = git("rev-parse", `${version}^{commit}`).toString().trim();
const packages = Object.fromEntries(
  Object.keys(fixture.runtimePackages).map((name) => {
    const bytes = readFileSync(
      path.join(import.meta.dirname, "node_modules", name, "package.json"),
    );
    return [name, { version: JSON.parse(bytes).version, packageJSONSHA256: sha(bytes) }];
  }),
);
assert.equal(packages.antd.version, version);
const pinnedFileSHA256 = Object.fromEntries(
  Object.keys(fixture.upstream.pinnedFileSHA256).map((name) => [
    name,
    sha(git("show", `${commit}:${name}`)),
  ]),
);
if (fixture.upstream.commit !== commit) {
  fixture.priorEvidence = {
    upstream: fixture.upstream,
    runtimePackages: fixture.runtimePackages,
    rawEvidenceSHA256: fixture.rawEvidenceSHA256,
    sections: [
      "ssr.semantic",
      "ssr.childrenPriority",
      "interactionEvidence",
      "trackerEvidence",
      "prepareReference",
    ],
  };
  delete fixture.rawEvidenceSHA256;
}
fixture.upstream = { package: "antd", version, commit, pinnedFileSHA256 };
fixture.runtimePackages = packages;
fixture.contractNotes.disabled =
  "Options combine option.disabled and group.disabled with logical OR. Explicit child Radio uses a nullish override. Members merge Provider.Radio, Group item parts and local styles in that order.";

function renderRadio({ React, ConfigProvider, Radio, theme }, input, algorithm, ref) {
  const h = React.createElement;
  function node(item, key) {
    const props = { ...item.props, key };
    if (item === input && ref) props.ref = ref;
    if (props.children?.node === "empty-fragment") props.children = h(React.Fragment);
    if (item.children) props.children = item.children.map(node);
    const target = { group: Radio.Group, button: Radio.Button, radio: Radio, wrap: item.tag }[
      item.kind
    ];
    return h(target, props);
  }
  let view = node(input);
  for (const provider of [input.innerProvider, input.provider])
    if (provider) view = h(ConfigProvider, provider, view);
  return h(
    ConfigProvider,
    {
      componentSize: "middle",
      theme: {
        algorithm: theme[`${algorithm}Algorithm`],
        cssVar: { key: "native-radio" },
        ...input.theme,
      },
    },
    view,
  );
}

for (const sample of fixture.ssr.cases) {
  const { Input: input, Theme: algorithm } = audit[`ssr-${sample.id}`];
  const warnings = [];
  const original = console.error;
  console.error = (...args) => warnings.push(args);
  try {
    sample.input = input;
    sample.html = renderToStaticMarkup(
      renderRadio({ React, ConfigProvider, Radio, theme }, input, algorithm),
    );
    sample.warnings = warnings;
  } finally {
    console.error = original;
  }
}
const bundle = await build({
  stdin: {
    resolveDir: import.meta.dirname,
    contents: `
 import * as React from "react";
 import {createRoot} from "react-dom/client";
 import {flushSync} from "react-dom";
 import {ConfigProvider,Radio,theme} from "antd";
 const renderRadio=${renderRadio.toString()};
 let root;
 window.mountRadio=(input,algorithm)=>{
 root?.unmount();
 const ref=React.createRef();
 root=createRoot(document.querySelector("main"));
 flushSync(()=>root.render(renderRadio({React,ConfigProvider,Radio,theme},input,algorithm,ref)));
 const current=ref.current;
 return {refKind:(current.nativeElement??current).tagName,inputRef:current.input?.tagName??false};
 };
 `,
  },
  define: { "process.env.NODE_ENV": '"production"' },
  bundle: true,
  write: false,
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.setContent(
    '<!doctype html><html lang="zh-CN"><body><main style="width:600px;font:27px/2 Courier New,monospace;color:rgb(1,2,3)"></main></body></html>',
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const row of fixture.cases) {
    const { Input: input, Theme: algorithm } = audit[row.id];
    assert.deepEqual(row.viewport, page.viewportSize());
    const result = await page.evaluate(
      ({ input, algorithm, fields }) => {
        const ref = window.mountRadio(input, algorithm);
        const root = document.querySelector("main").firstElementChild;
        const group = input.kind === "group" ? root : null;
        const labels = group ? [...root.querySelectorAll("label")] : [root];
        const classes = (element) =>
          [...element.classList].filter((name) => !name.startsWith("css-")).sort();
        const name = (value) => (input.generatedName && value ? "__GENERATED__" : value);
        const parts = fields.map(({ target, attributes, computed, after }) => {
          const [, index, part] = target.match(/^item-(\d+)-(.+)$/) ?? [null, 0, target];
          const label = labels[Number(index)];
          const inputNode = label.querySelector("input");
          const node = {
            root: label,
            input: inputNode,
            icon: inputNode.parentElement,
            label: label.querySelector(":scope>span:nth-child(2)"),
            group,
          }[part];
          const properties = (keys, read) =>
            Object.fromEntries(keys.map((key) => [key, read(key)]));
          const readCSS = (keys, pseudo) => {
            const css = getComputedStyle(node, pseudo);
            return properties(keys, (key) => css.getPropertyValue(key));
          };
          return {
            target,
            tag: node.localName,
            classTokens: classes(node),
            attributes: properties(attributes, (key) =>
              key === "name" ? name(node.getAttribute(key)) : node.getAttribute(key),
            ),
            computed: readCSS(computed),
            after: readCSS(after, "::after"),
          };
        });
        const inputState = labels.map((label) => {
          const field = label.querySelector("input");
          const { checked, defaultChecked, disabled, value } = field;
          return { checked, defaultChecked, disabled, value, name: name(field.name) };
        });
        return {
          ...ref,
          parts,
          inputState,
          text: root.textContent,
          groupClassTokens: group ? classes(group) : null,
        };
      },
      {
        input,
        algorithm,
        fields: row.parts.map(({ target, attributes, computed, after }) => ({
          target,
          attributes: Object.keys(attributes),
          computed: Object.keys(computed),
          after: Object.keys(after),
        })),
      },
    );
    Object.assign(row, { input }, result);
  }
  for (const row of fixture.stateEvidence.cases) {
    const { Input: input, Theme: algorithm } = audit[row.auditID];
    await page.mouse.move(0, 0);
    await page.evaluate(({ input, algorithm }) => window.mountRadio(input, algorithm), {
      input,
      algorithm,
    });
    const label = page.locator("main label").nth(row.index);
    if (row.state === "focus") {
      await page.keyboard.press("Tab");
      await label.locator("input").focus();
    } else {
      await label.hover();
      if (row.state === "active") await page.mouse.down();
    }
    const result = await label.evaluate(
      async (label, fields) => {
        const input = label.querySelector("input");
        const targets = { root: label, input, icon: input.parentElement };
        const animations = label
          .getAnimations({ subtree: true })
          .filter((a) => a instanceof CSSTransition);
        await Promise.all(animations.map((a) => a.finished));
        const parts = fields.map(({ target, computed, after }) => {
          const read = (keys, pseudo) => {
            const css = getComputedStyle(targets[target], pseudo);
            return Object.fromEntries(keys.map((key) => [key, css.getPropertyValue(key)]));
          };
          return { target, computed: read(computed), after: read(after, "::after") };
        });
        return { parts, checked: input.checked, focusVisible: input.matches(":focus-visible") };
      },
      row.parts.map(({ target, computed, after }) => ({
        target,
        computed: Object.keys(computed),
        after: Object.keys(after),
      })),
    );
    if (row.state === "active") await page.mouse.up();
    if (row.state === "focus") assert.equal(result.focusVisible, true);
    Object.assign(row, { input }, result);
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
if (process.argv.includes("--write"))
  writeFileSync(outputFile, `${JSON.stringify(fixture, null, 2)}\n`);
else
  assert.equal(
    sha(JSON.stringify(fixture)),
    sha(JSON.stringify(JSON.parse(readFileSync(outputFile, "utf8")))),
    "Radio native fixture drift",
  );
console.log(
  `antd ${version} Radio: ${fixture.ssr.cases.length} SSR, ${fixture.cases.length} Chromium samples, ${fixture.stateEvidence.cases.length} interaction states`,
);
