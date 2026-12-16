import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

const built = await build({
  entryPoints: [new URL("../../components/form/status.ts", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { paintInputStatus } = await import(
  `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString("base64")}`
);

test("ColorPicker inherits Form validation status without consuming a feedback icon", () => {
  const root = {
    dataset: { antgoPrefix: "sample-color" },
    hasAttribute: (name) => name === "data-antgo-colorpicker-trigger",
    querySelector() {
      throw Error("status-only trigger must not inspect a feedback slot");
    },
  };
  const active = new Set();
  for (const status of ["error", "warning", "validating", "success", ""]) {
    paintInputStatus(
      root,
      { status, hasFeedback: true, icon: { status, errors: [], warnings: [] } },
      (name, enabled) => (enabled ? active.add(name) : active.delete(name)),
    );
    assert.equal(root.dataset.antgoFieldStatus, status);
    assert.equal(root.dataset.antgoHasFeedback, "false");
    assert.deepEqual([...active], status ? [`sample-color-status-${status}`] : []);
  }
});

test("ordinary Input still requires its declared Form feedback container", () => {
  const root = {
    dataset: { antgoPrefix: "ant-input", antgoComponent: "input" },
    hasAttribute: () => false,
    querySelector: () => null,
  };
  assert.throws(
    () => paintInputStatus(root, { status: "error", hasFeedback: true, icon: undefined }, () => {}),
    /feedback container missing/,
  );
});
