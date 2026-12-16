import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, gate;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-tooltip-gate-"));
  const output = path.join(directory, "gate.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/tooltip-gate.ts", import.meta.url).pathname,
    ],
    platform: "node",
    format: "esm",
    bundle: true,
    outfile: output,
  });
  gate = await import(pathToFileURL(output).href);
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("Tooltip gates read the current parent and support either mount order", () => {
  const source = {};
  assert.equal(gate.tooltipGateEnabled(source), true);
  let collapsed = false,
    updates = 0;
  const removeGate = gate.registerTooltipGate(source, { enabled: () => collapsed });
  gate.refreshTooltipGate(source);
  const removeObserver = gate.observeTooltipGate(source, () => {
    updates++;
  });
  assert.equal(gate.tooltipGateEnabled(source), false);
  collapsed = true;
  assert.equal(gate.tooltipGateEnabled(source), true);
  gate.refreshTooltipGate(source);
  assert.equal(updates, 1);
  collapsed = false;
  gate.refreshTooltipGate(source);
  assert.equal(gate.tooltipGateEnabled(source), false);
  assert.equal(updates, 2);
  assert.throws(() => gate.registerTooltipGate(source, { enabled: () => true }), /duplicate/);
  assert.throws(() => gate.observeTooltipGate(source, () => {}), /duplicate/);
  removeGate();
  assert.equal(gate.tooltipGateEnabled(source), true);
  assert.throws(() => gate.refreshTooltipGate(source), /missing gate/);
  const nextGate = gate.registerTooltipGate(source, { enabled: () => true });
  gate.refreshTooltipGate(source);
  assert.equal(updates, 3);
  removeObserver();
  nextGate();
});

test("Tooltip stale cleanup cannot remove replacement registrations and errors propagate", () => {
  const source = {},
    controller = { enabled: () => false };
  const oldGate = gate.registerTooltipGate(source, controller);
  oldGate();
  const newGate = gate.registerTooltipGate(source, controller);
  oldGate();
  assert.equal(gate.tooltipGateEnabled(source), false);
  let calls = 0;
  const notify = () => {
    calls++;
  };
  const oldObserver = gate.observeTooltipGate(source, notify);
  oldObserver();
  const newObserver = gate.observeTooltipGate(source, notify);
  oldObserver();
  gate.refreshTooltipGate(source);
  assert.equal(calls, 1);
  newObserver();
  const failure = new Error("presentation failed");
  const failedObserver = gate.observeTooltipGate(source, () => {
    throw failure;
  });
  assert.throws(
    () => gate.refreshTooltipGate(source),
    (error) => error === failure,
  );
  failedObserver();
  newGate();
  const invalid = gate.registerTooltipGate(source, { enabled: () => undefined });
  assert.throws(() => gate.tooltipGateEnabled(source), /boolean/);
  invalid();
});
