import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "stylis";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (name) => readFileSync(path.join(root, name), "utf8");
function sources(folder, pattern) {
  return readdirSync(path.join(root, folder), { recursive: true })
    .filter((name) => pattern.test(name))
    .map((name) => path.join(folder, name));
}

function* walk(nodes) {
  for (const node of nodes) {
    yield node;
    if (Array.isArray(node.children)) yield* walk(node.children);
  }
}

const site = sources("internal/docsite", /\.css$/);
const components = sources("components", /\/style\.css$/);
test("custom classes, private variables and animations stay in their own namespace", () => {
  const violations = [];
  for (const file of [...site, ...components, "internal/browser/base.css"]) {
    const docs = file.startsWith("internal/docsite/");
    let allowed = /^antgo-[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (docs) allowed = /^(?:docs|demo)-[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (file.includes("/docsite/components/") && file.endsWith("/demo.css"))
      allowed = /^demo-[a-z0-9]+(?:-[a-z0-9]+)*$/;
    for (const node of walk(compile(read(file)))) {
      const check = (name) => {
        if (!allowed.test(name)) violations.push(`${file}:${node.line} ${name}`);
      };
      if (node.type === "rule")
        for (const selector of node.props) {
          for (const match of selector.replace(/\[[^\]]*\]/g, "").matchAll(/\.([a-zA-Z_][\w-]*)/g))
            check(match[1]);
        }
      if (node.type === "@keyframes") {
        const name = node.value.split(/\s+/)[1];
        // The icon reset retains the animation name from @ant-design/icons.
        if (file === "internal/browser/base.css" && name === "loadingCircle") continue;
        check(name);
      }
      if (
        node.type === "decl" &&
        !docs &&
        /#[a-f0-9]{3,8}\b|\b(?:rgba?|hsla?)\(/i.test(node.value)
      ) {
        violations.push(`${file}:${node.line} use a theme token for ${node.props}`);
      }
      if (node.type === "decl" && node.props.startsWith("--")) {
        // The Tooltip oracle sets this property on the native host.
        if (file === "internal/docsite/static/docs.css" && node.props === "--native-color")
          continue;
        check(node.props.slice(2));
      }
    }
  }
  assert.deepEqual(violations, []);
});

test("site templates and showcase components use namespaced class literals", () => {
  const violations = [];
  const files = sources("internal/docsite", /\.templ$|^components\/.*(?<!_templ)(?<!_test)\.go$/);
  for (const file of files) {
    const pattern = file.endsWith(".templ")
      ? /\bclass="([^"]+)"/g
      : /\b(?:RootClass|Class|TriggerClass):\s*"([^"]+)"/g;
    for (const [, names] of read(file).matchAll(pattern)) {
      for (const name of names.split(/\s+/)) {
        // Grid compares a plain child with prefixed ones. Wave uses upstream's target hook.
        if (file.endsWith("/demos/grid.templ") && name === "plain") continue;
        if (file.endsWith("/demos/wave.templ") && name === "ant-wave-target") continue;
        if (!/^(?:docs|demo)-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
          violations.push(`${file} ${name}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test("component templates and demo scripts do not assume the default class prefixes", () => {
  const templates = sources("internal/schema", /^[^/]*styles\/.*\.json$/);
  const files = sources("internal/docsite", /\.js$/);
  for (const file of [...templates, ...files]) {
    const source = file.endsWith(".json")
      ? Object.values(JSON.parse(read(file))).join("\n")
      : read(file);
    assert.doesNotMatch(
      source,
      /\.(?:ant-|anticon\b)|\[class[~^*$|]?=["']\s*(?:ant-|anticon\b)/,
      file,
    );
  }
});

test("overlay measurement and mask styles have one owner per behavior", () => {
  const base = read("internal/browser/base.css");
  const shared = JSON.parse(read("internal/schema/popupstyles/rules.json")).parts;
  const measurement = read("internal/browser/floating/measure.ts");
  const owners = [
    ...components,
    ...sources("components", /(?<!_test)(?<!_templ)(?<!_gen)\.(?:go|ts)$/),
    ...sources("internal/schema", /^[^/]*styles\/.*\.json$/),
  ];
  assert.deepEqual(
    owners.filter((name) => read(name).includes("data-antgo-floating-measure=")).sort(),
    ["components/tabs/client.ts", "internal/schema/popupstyles/rules.json"],
  );
  for (const phase of ["start", "mirror"]) {
    const marker = `[data-antgo-floating-measure="${phase}"]`;
    assert.ok(base.includes(`:is([data-antgo-menu-popup], [data-antgo-dropdown-popup])${marker}`));
    assert.ok(shared.includes(`[data-antgo-tooltip-popup]${marker}`));
    assert.ok(measurement.includes(`\${selector}${marker}`));
  }
  assert.equal(base.match(/\[data-antgo-initial-mask\]/g)?.length, 1);
  for (const name of ["drawer", "modal"]) {
    assert.ok(base.includes(`[data-antgo-initial-kind="${name}"]`));
    assert.doesNotMatch(read(`components/${name}/style.css`), /data-antgo-initial-mask/);
  }
  const presets = shared
    .split("\n")
    .filter((rule) => rule.includes('-container"]{background-color:var(--ant-'));
  assert.equal(new Set(presets).size, 13);
  for (const name of ["tooltip", "popover"]) {
    const own = JSON.parse(read(`internal/schema/${name}styles/rules.json`)).parts;
    for (const rule of presets) assert.ok(!own.includes(rule), `${name} duplicated ${rule}`);
  }
});

test("site dialogs share their surface and examples use the local theme for masks", () => {
  const dialogs = new Set();
  for (const file of site) {
    for (const node of walk(compile(read(file)))) {
      if (node.type !== "rule") continue;
      for (const selector of node.props) {
        if (selector.includes("::backdrop")) dialogs.add(selector);
        if (selector.includes(".demo-upload-crop-dialog::backdrop"))
          assert.ok(node.children.some((item) => item.value.includes("var(--ant-color-bg-mask)")));
      }
    }
  }
  assert.deepEqual([...dialogs].sort(), [
    ".demo-upload-crop-dialog::backdrop",
    ".docs-dialog::backdrop",
  ]);
});
