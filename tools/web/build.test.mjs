import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const rootDir = fileURLToPath(new URL("../..", import.meta.url));

test("component style templates keep hash scopes outside class names", async () => {
  const schema = new URL("../../internal/schema/", import.meta.url);
  const files = (await readdir(schema, { recursive: true })).filter((file) =>
    file.endsWith("styles/rules.json"),
  );
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = await readFile(new URL(file, schema), "utf8");
    assert.ok(!/\[class~=[^\]]*__HASH__/.test(source), file);
  }
});

test("asset names and bytes track production inputs independently of workspace layout and tests", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "antgo-build-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const build = path.join(temp, "generate");
  await exec("go", ["build", "-o", build, "./tools/generate"], { cwd: rootDir });
  const dependencies = path.join(temp, "dependencies");
  await mkdir(path.join(dependencies, "fixture-dependency"), { recursive: true });
  await writeFile(
    path.join(dependencies, "fixture-dependency/package.json"),
    JSON.stringify({
      name: "fixture-dependency",
      version: "1.0.0",
      type: "module",
      exports: "./index.js",
    }),
  );
  await writeFile(
    path.join(dependencies, "fixture-dependency/index.js"),
    'export const text = () => ["dependency", "fixture"].join(" ");',
  );

  async function buildFixture(name, overrides = {}) {
    const root = path.join(temp, name);
    const files = {
      "tools/web/package-lock.json":
        '{"lockfileVersion": 3, "packages": {"node_modules/fixture-dependency":{"version":"1.0.0"}}}\n',
      "go.mod": "module fixture\n\ngo 1.26.0\n",
      "THIRD_PARTY_NOTICES.md": "Fixture license.\n",
      "internal/schema/protocol.json": '{"version": 1}\n',
      "internal/schema/modalstyles/rules.json":
        '{"component": ".__PREFIX__ { display: block; }"}\n',
      "internal/schema/sharedlinkstyles/rules.json": '{"component": ""}\n',
      "internal/browser/base.css": "body { margin: 0; }\n",
      "internal/browser/runtime/csp-diagnostics.ts": 'console.log("diagnostics");',
      "internal/browser/runtime/index.ts":
        "export function boot(build, registry) { globalThis.fixture = { build, registry }; } export function mount() {} export function destroy() {}",
      "components/widget/client.ts":
        'import { text } from "fixture-dependency"; export const mount = () => text();',
      "components/widget/style.css": ".widget { display: flex; }\n",
      "components/widget/logic.js": "export const value = 1;\n",
      "components/modal/service-client.ts": "export const mount = () => {};\n",
      ...overrides,
    };
    for (const [name, content] of Object.entries(files)) {
      const target = path.join(root, name);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    await symlink(dependencies, path.join(root, "tools/web/node_modules"), "dir");
    await exec(build, ["-assets-only"], { cwd: root });
    return readOutput(path.join(root, "internal/assets/antgo_assets"));
  }

  async function readOutput(dist) {
    const output = {};
    for (const name of (await readdir(dist)).sort()) {
      output[name] = await readFile(path.join(dist, name), "utf8");
    }
    const manifest = JSON.parse(output["manifest.json"]);
    assert.equal(manifest.resources.widget.js.length, 1);
    assert.ok(output[manifest.runtime]);
    assert.match(output[manifest.cspDiagnostics], /diagnostics/);
    const [widget] = manifest.resources.widget.js;
    assert.ok(output[manifest.runtime].includes(`import("./${widget}")`));
    assert.doesNotMatch(output[manifest.runtime], /fixture-dependency/);
    return output;
  }

  const first = await buildFixture("workspace");
  const relocated = await buildFixture("different/depth/workspace");
  assert.deepEqual(relocated, first);
  const tests = {
    "components/widget/logic.test.mjs": "throw new Error('test fixture must never be bundled');\n",
    "components/widget/view.test.mts": "export const testOnly = 1;\n",
    "internal/browser/runtime/index.test.ts": "export const testOnly = 1;\n",
    "components/widget/widget_test.go": "package widget\n",
  };
  assert.deepEqual(await buildFixture("with-tests", tests), first);
  assert.deepEqual(
    await buildFixture("changed-tests", {
      ...tests,
      "components/widget/logic.test.mjs": "throw new Error('different test fixture');\n",
      "components/widget/view.test.mts": "export const testOnly = 2;\n",
      "internal/browser/runtime/index.test.ts": "export const testOnly = 2;\n",
      "components/widget/widget_test.go": "package widget\n// changed test\n",
    }),
    first,
  );
  const originalManifest = JSON.parse(first["manifest.json"]);
  await t.test("development keeps TS sources separate from the minified release", async () => {
    const root = path.join(temp, "workspace");
    await exec(build, ["-assets-only", "-dev"], { cwd: root });
    const dev = await readOutput(path.join(root, ".tmp/antgo-assets"));
    const manifest = JSON.parse(dev["manifest.json"]);
    assert.notEqual(manifest.build, originalManifest.build);
    assert.deepEqual(await readOutput(path.join(root, "internal/assets/antgo_assets")), first);
    for (const [name, contents] of Object.entries(first)) {
      assert.ok(!name.endsWith(".map"));
      assert.doesNotMatch(contents, /sourceMappingURL/);
    }
    for (const name of [
      manifest.runtime,
      manifest.cspDiagnostics,
      ...manifest.resources.widget.js,
    ]) {
      assert.match(dev[name], /sourceMappingURL=data:application\/json/);
    }
    assert.match(dev[manifest.runtime], /function boot\(build, registry\)/);
    assert.doesNotMatch(first[originalManifest.runtime], /function boot\(build, registry\)/);
    for (const id of ["base", "widget", "modal-static"]) {
      const [releaseCSS] = originalManifest.resources[id].css;
      const [devCSS] = manifest.resources[id].css;
      assert.match(dev[devCSS], /\{\n {2}\w+: /);
      assert.doesNotMatch(first[releaseCSS].trim(), /\s/);
    }
  });
  const changedJS = await buildFixture("changed-js", {
    "components/widget/logic.js": "export const value = 2;\n",
  });
  assert.notEqual(JSON.parse(changedJS["manifest.json"]).build, originalManifest.build);
  const changedClient = await buildFixture("changed-client", {
    "components/widget/client.ts": 'export const mount = () => "changed behavior";',
  });
  const changedManifest = JSON.parse(changedClient["manifest.json"]);
  assert.notEqual(changedManifest.build, originalManifest.build);
  assert.notEqual(
    changedClient[changedManifest.resources.widget.js[0]],
    first[originalManifest.resources.widget.js[0]],
  );
  const firstGo = await buildFixture("ssr-first", {
    "components/widget/widget.go": "package widget\nconst value = 1\n",
  });
  const changedGo = await buildFixture("ssr-changed", {
    "components/widget/widget.go": "package widget\nconst value = 2\n",
  });
  assert.notEqual(JSON.parse(firstGo["manifest.json"]).build, originalManifest.build);
  assert.notEqual(
    JSON.parse(changedGo["manifest.json"]).build,
    JSON.parse(firstGo["manifest.json"]).build,
  );
});

test("production notices retain the locked package licenses", async () => {
  const read = (name) => readFile(new URL(name, import.meta.url), "utf8");
  const notices = await read("../../THIRD_PARTY_NOTICES.md");
  assert.equal(await read("../../internal/assets/antgo_assets/THIRD_PARTY_NOTICES.md"), notices);
  const { packages } = JSON.parse(await read("./package-lock.json"));
  for (const [name, file] of [
    ["clsx", "license"],
    ["@rc-component/menu", "LICENSE"],
    ["@rc-component/dropdown", "LICENSE"],
    ["@rc-component/tabs", "LICENSE"],
    ["@rc-component/image", "LICENSE"],
  ]) {
    const dir = `node_modules/${name}`;
    const heading = `## ${name} ${packages[dir].version}\n`;
    const start = notices.indexOf(heading);
    assert.notEqual(start, -1, `missing notice for ${name}`);
    const section = notices.slice(start).split("\n## ")[0];
    const license = await read(`./${dir}/${file}`);
    const expected = name === "@rc-component/dropdown" ? license.replace(/[ \t]+$/gm, "") : license;
    assert.ok(section.includes(expected), `incomplete license for ${name}`);
  }
});
