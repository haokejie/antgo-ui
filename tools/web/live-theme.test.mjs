import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { merge, resolve } from "../../internal/browser/generated/theme.mjs";

const bundle = await build({
  stdin: {
    contents: `
      export { deriveTheme } from "./internal/browser/theme/derive";
      export { patchVariables, serialize } from "./internal/browser/theme/css";
      export { cssMetadata } from "./internal/browser/generated/theme-css";
      export { latestFrame } from "./internal/browser/shared/frame";
    `,
    resolveDir: new URL("../..", import.meta.url).pathname,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);

test("incremental tokens and CSS patches agree with fresh themes after every edit", () => {
  globalThis.CSS = { escape: (value) => value };
  const resources = new Set(
    Object.values(api.cssMetadata.components).map((domain) => domain.resource),
  );
  const namespace = { prefix: "brand", key: "theme" };
  const css = (theme) => api.serialize("live", theme, resources, namespace);
  for (const algorithm of [
    ["default"],
    ["dark"],
    ["compact"],
    ["dark", "compact"],
    ["compact", "dark"],
    ["dark", "default"],
  ]) {
    const edits = [
      {},
      { colorPrimary: "#ce3ece" },
      { colorPrimary: "#44c0ae" },
      { colorPrimary: "#1677ff" },
      { colorPrimary: "#ffffff", borderRadius: 0 },
      { colorPrimary: "#120604", borderRadius: 0 },
      { colorPrimary: "#f34", colorPrimaryBg: "#000" },
      { colorPrimary: "#345", colorPrimaryBg: "#000" },
      { colorPrimary: "#aaa", motion: false, fontSize: 20 },
      { colorPrimary: "#282828", motion: false, fontSize: 20 },
      { colorPrimary: "#ccc", controlHeight: 31 },
      {},
    ];
    let previous;
    for (const [i, token] of edits.entries()) {
      const spec = { algorithm, token };
      if (i >= 5 && i < 9)
        spec.components = { Button: { token: { paddingInline: 0, colorPrimary: "#abcdef" } } };
      const next = api.deriveTheme(merge(undefined, spec), previous);
      assert.deepEqual(next, resolve(undefined, spec));
      if (i === 2) {
        assert.equal(previous.components.QRCode, next.components.QRCode);
        assert.notEqual(previous.components.Button, next.components.Button);
      }
      if (previous) {
        const changes = api.patchVariables(previous, next, resources, namespace);
        if (i === 2) assert.ok(changes?.length && changes.length < 100);
        if (changes) {
          const rules = css(previous).split("}");
          for (const { rule, name, value } of changes) {
            const key = `${name}:`;
            const start = rules[rule].indexOf(key);
            assert.notEqual(start, -1, name);
            const end = rules[rule].indexOf(";", start);
            rules[rule] = rules[rule].slice(0, start) + key + value + rules[rule].slice(end);
          }
          assert.equal(rules.join("}"), css(next));
        }
      }
      previous = next;
    }
  }
});

test("frame batching flushes the final sample, shares a frame with effects and cancels detached owners", () => {
  const jobs = new Map();
  let id = 0;
  globalThis.requestAnimationFrame = (job) => {
    jobs.set(++id, job);
    return id;
  };
  globalThis.cancelAnimationFrame = (key) => jobs.delete(key);
  const output = [];
  const owner = new AbortController();
  const paint = api.latestFrame((value) => output.push(value), owner.signal, "effect");
  const drag = api.latestFrame((value) => {
    output.push("move");
    paint.schedule(value);
  }, owner.signal);
  for (let n = 1; n <= 100; n++) drag.schedule(n);
  assert.equal(jobs.size, 1);
  const job = jobs.get(id);
  jobs.clear();
  job();
  assert.deepEqual(output, ["move", 100]);
  assert.equal(jobs.size, 0);
  drag.schedule(101);
  drag.flush();
  paint.flush();
  assert.deepEqual(output, ["move", 100, "move", 101]);
  drag.schedule(102);
  owner.abort();
  drag.schedule(103);
  assert.equal(jobs.size, 0);
});
