import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { build, transform } from "esbuild";

const {
  values: { dev },
} = parseArgs({ options: { dev: { type: "boolean", default: false } } });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dist = path.join(root, dev ? ".tmp/antgo-assets" : "internal/assets/dist");
const scriptOptions = { minify: !dev, sourcemap: dev ? "inline" : false, legalComments: "inline" };
const sha = (data) => createHash("sha256").update(data).digest("hex");
const inputs = [];
for (const base of ["internal/browser", "components"]) {
  for (const file of await readdir(path.join(root, base), { recursive: true })) {
    if (/\.(ts|mts|js|mjs|css)$/.test(file) && !/\.test\.(ts|mts|js|mjs)$/.test(file))
      inputs.push(`${base}/${file}`);
  }
}
// SSR and protocol-facing Go changes belong to the same build as the client assets.
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (entry.isFile() && /\.(go|mod|sum)$/.test(entry.name) && !entry.name.endsWith("_test.go"))
    inputs.push(entry.name);
  if (
    !entry.isDirectory() ||
    entry.name.startsWith(".") ||
    ["tools", "tests", "examples", "cmd"].includes(entry.name)
  )
    continue;
  for (const file of await readdir(path.join(root, entry.name), { recursive: true })) {
    const name = `${entry.name}/${file}`;
    if (name.startsWith("internal/assets/dist/") || name.startsWith("internal/docsite/")) continue;
    if (
      (/\.(go|templ)$/.test(name) && !name.endsWith("_test.go")) ||
      (name.startsWith("internal/schema/") && /\.(json|ts|js)$/.test(name))
    )
      inputs.push(name);
  }
}
inputs.sort();
const defaultPrefixes = {
  backtop: "ant-back-top",
  button: "ant-btn",
  switcher: "ant-switch",
  floatbutton: "ant-float-btn",
  borderbeam: "ant-border-beam",
  inputnumber: "ant-input-number",
  colorpicker: "ant-color-picker",
  treeselect: "ant-tree-select",
  calendar: "ant-picker",
  datepicker: "ant-picker",
  selectbox: "ant-select",
};
const components = [];
for (const dir of (await readdir(path.join(root, "components"))).sort()) {
  const files = await readdir(path.join(root, "components", dir));
  const client = files.includes("client.ts");
  const style = files.includes("style.css");
  components.push({ id: dir, client, style, clientPath: `components/${dir}/client.ts` });
}
components.push({
  id: "modal-service",
  client: true,
  style: false,
  clientPath: "components/modal/service-client.ts",
});
const basicComponentStyles = ["flex", "empty", "skeleton"];
const staticComponents = [
  ...basicComponentStyles,
  "form",
  "upload",
  "app",
  "divider",
  "result",
  "button",
  "checkbox",
  "switcher",
  "tag",
  "badge",
  "radio",
  "layout",
  "space",
  "card",
  "progress",
  "spin",
  "avatar",
  "alert",
  "affix",
  "descriptions",
  "segmented",
  "steps",
  "timeline",
  "statistic",
  "floatbutton",
  "qrcode",
  "borderbeam",
  "collapse",
  "anchor",
  "rate",
  "menu",
  "backtop",
  "dropdown",
  "breadcrumb",
  "popconfirm",
  "splitter",
  "drawer",
  "pagination",
  "modal",
  "inputnumber",
  "slider",
  "tree",
  "list",
  "masonry",
  "listy",
  "cascader",
  "treeselect",
  "typography",
  "image",
  "notification",
  "message",
  "transfer",
  "mentions",
  "carousel",
  "tour",
  "calendar",
  "datepicker",
  "table",
  "colorpicker",
  "selectbox",
  "tooltip",
].filter((id) => components.some((component) => component.id === id));
const hash = createHash("sha256");
hash.update(dev ? "development" : "production");
for (const name of [
  ...inputs,
  "tools/web/build.mjs",
  "tools/web/package-lock.json",
  "THIRD_PARTY_NOTICES.md",
  "internal/schema/protocol.json",
]) {
  hash.update(name).update(await readFile(path.join(root, name)));
}
const buildID = hash.digest("hex").slice(0, 16);
const registry = components
  .filter((c) => c.client)
  .map((c) => `${JSON.stringify(c.id)}:()=>import(${JSON.stringify(`./${c.clientPath}`)})`)
  .join(",");
const result = await build({
  absWorkingDir: root,
  // Keep dependency paths relative to this workspace so linked QA dependencies
  // produce the same chunk names as a local node_modules installation.
  preserveSymlinks: true,
  nodePaths: [path.join(root, "tools/web/node_modules")],
  stdin: {
    contents: `import {boot} from "./internal/browser/runtime/index.ts"; export {mount,destroy} from "./internal/browser/runtime/index.ts"; await boot(${JSON.stringify(buildID)},{${registry}},${JSON.stringify(["base", ...(components.some((c) => c.id === "form") ? ["form-carrier-static"] : []), ...components.filter((c) => !c.client).map((c) => c.id), ...staticComponents.map((id) => `${id}-static`)])});`,
    resolveDir: root,
    sourcefile: "antgo-runtime.ts",
  },
  outdir: dist,
  entryNames: "runtime-[hash]",
  chunkNames: "chunk-[hash]",
  bundle: true,
  splitting: true,
  format: "esm",
  target: ["es2022"],
  ...scriptOptions,
  metafile: true,
  write: false,
});
const outputs = new Map(result.outputFiles.map((f) => [path.basename(f.path), f.contents]));
// The development listener must run before the parser encounters the first stylesheet.
const diagnosticsSource = "internal/browser/runtime/csp-diagnostics.ts";
const diagnostics = await transform(await readFile(path.join(root, diagnosticsSource), "utf8"), {
  loader: "ts",
  sourcefile: diagnosticsSource,
  format: "iife",
  target: "es2022",
  ...scriptOptions,
});
const cspDiagnostics = `csp-diagnostics-${sha(diagnostics.code).slice(0, 12)}.js`;
outputs.set(cspDiagnostics, diagnostics.code);
async function emitStyle(id, source, css) {
  // Some components declare a stylesheet slot with only a comment. Keep that
  // resource on the same load and rollback path as styles containing rules.
  if (!/^\/\*[^*]*\*\/\s*$/.test(css)) {
    const result = await transform(css.replace(/^\/\* /, "/*! "), {
      loader: "css",
      sourcefile: source,
      minify: !dev,
      legalComments: "inline",
    });
    css = result.code;
  }
  const name = `${id}-${sha(css).slice(0, 12)}.css`;
  outputs.set(name, css);
  return name;
}
const resources = {};
function staticImports(file, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  const metadata = result.metafile.outputs[file];
  if (!metadata) throw new Error(`missing output metadata: ${file}`);
  const files = [];
  for (const dependency of metadata.imports) {
    if (dependency.external) throw new Error(`external browser dependency: ${dependency.path}`);
    if (dependency.kind !== "dynamic-import") files.push(...staticImports(dependency.path, seen));
  }
  files.push(path.basename(file));
  return files;
}
for (const c of [{ id: "base", style: true }, ...components]) {
  const css = [];
  if (c.style) {
    const source = c.id === "base" ? "internal/browser/base.css" : `components/${c.id}/style.css`;
    css.push(await emitStyle(c.id, source, await readFile(path.join(root, source), "utf8")));
  }
  const js = [];
  if (c.client) {
    const entry = Object.entries(result.metafile.outputs).find(
      ([, meta]) => meta.entryPoint === c.clientPath,
    );
    if (!entry) throw new Error(`missing component output: ${c.id}`);
    js.push(...staticImports(entry[0]));
  }
  resources[c.id] = { js, css, imports: c.id === "base" ? [] : ["base"] };
}
// Structural zero-runtime resources stay explicit and share the SSR templates.
for (const id of staticComponents) {
  const style = id === "selectbox" ? "select" : id;
  const source = basicComponentStyles.includes(id)
    ? `internal/schema/basiccomponentstyles/${id}.json`
    : `internal/schema/${style}styles/rules.json`;
  const rules = JSON.parse(await readFile(path.join(root, source), "utf8"));
  let structural = rules.component;
  if (id === "button") {
    const compact = JSON.parse(
      await readFile(path.join(root, "internal/schema/compactstyles/rules.json"), "utf8"),
    );
    structural += compact.button;
  }
  const compound = {
    layout: [rules.sider, "ant-layout-sider"],
    badge: [rules.ribbon, "ant-ribbon"],
  }[id];
  if (compound) {
    const [part, prefix] = compound;
    structural += part.replaceAll("__PREFIX__", prefix).replaceAll("__COMPONENT_PREFIX__", prefix);
  }
  if (id === "tooltip") {
    const popupRules = JSON.parse(
      await readFile(path.join(root, "internal/schema/popupstyles/rules.json"), "utf8"),
    );
    structural = rules.parts + popupRules.parts.replaceAll("__DOMAIN__", "tooltip");
  }
  if (
    id === "form" ||
    id === "breadcrumb" ||
    id === "pagination" ||
    id === "modal" ||
    id === "inputnumber" ||
    id === "slider" ||
    id === "tree" ||
    id === "list" ||
    id === "masonry" ||
    id === "listy" ||
    id === "cascader" ||
    id === "treeselect" ||
    id === "typography" ||
    id === "upload" ||
    id === "image" ||
    id === "notification" ||
    id === "message" ||
    id === "transfer" ||
    id === "mentions" ||
    id === "carousel" ||
    id === "tour" ||
    id === "calendar" ||
    id === "datepicker" ||
    id === "table" ||
    id === "colorpicker"
  ) {
    const sharedLinks = JSON.parse(
      await readFile(path.join(root, "internal/schema/sharedlinkstyles/rules.json"), "utf8"),
    );
    structural = sharedLinks.component + structural;
  }
  const css = structural
    .replaceAll("__HASH__", "")
    .replaceAll("__PREFIX__", defaultPrefixes[id] ?? `ant-${id}`)
    .replaceAll("__TREE_PREFIX__", "ant-select-tree")
    .replaceAll("__COMPONENT_PREFIX__", defaultPrefixes[id] ?? `ant-${id}`)
    .replaceAll("__ROOT_VARIABLE_PREFIX__", "ant")
    .replaceAll("__ROOT_PREFIX__", "ant")
    .replaceAll("__ANT__", "ant")
    .replaceAll("__ICON_PREFIX__", "anticon")
    .replaceAll("__KEYFRAME_PREFIX__", "");
  const name = await emitStyle(`${id}-static`, source, css);
  resources[`${id}-static`] = { js: [], css: [name], imports: ["base"] };
  if (id === "floatbutton") resources["floatbutton-static"].imports.push("button-static");
  if (id === "form") {
    resources["form-carrier-static"] = { js: [], css: [...resources.form.css], imports: ["base"] };
    resources["form-static"].imports.push("form-carrier-static");
  }
}
const entry = Object.entries(result.metafile.outputs).find(
  ([, metadata]) => metadata.entryPoint === "antgo-runtime.ts",
);
if (!entry) throw new Error("runtime output not found");
outputs.set("THIRD_PARTY_NOTICES.md", await readFile(path.join(root, "THIRD_PARTY_NOTICES.md")));
const manifest = {
  build: buildID,
  protocol: JSON.parse(await readFile(path.join(root, "internal/schema/protocol.json"), "utf8"))
    .version,
  runtime: path.basename(entry[0]),
  cspDiagnostics,
  resources,
  files: Object.fromEntries(
    [...outputs].sort(([a], [b]) => a.localeCompare(b)).map(([name, data]) => [name, sha(data)]),
  ),
};
await mkdir(dist, { recursive: true });
for (const name of await readdir(dist)) await rm(path.join(dist, name));
for (const [name, data] of outputs) await writeFile(path.join(dist, name), data);
await writeFile(path.join(dist, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `AntGo assets (${dev ? "development" : "production"}): build ${buildID}, ${outputs.size} files`,
);
