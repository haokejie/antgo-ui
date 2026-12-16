import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "esbuild";

let api;
class Source {
  id = "filter-dropdown";
  dataset = { antgoComponent: "dropdown", antgoDropdownSource: "filter-dropdown" };
}
before(async () => {
  globalThis.HTMLTemplateElement = Source;
  const result = await build({
    entryPoints: [
      new URL("../../internal/browser/shared/dropdown-parent.ts", import.meta.url).pathname,
    ],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});

test("Dropdown parent holds no open copy and synchronizes either mount order", () => {
  for (const parentFirst of [true, false]) {
    const source = new Source();
    let open = false;
    const observed = [];
    const changes = [];
    const parent = {
      open: () => open,
      change: (next, origin) => {
        open = next;
        changes.push([next, origin]);
      },
    };
    let registration, stop;
    const watch = () => observed.push(api.readDropdownParent(source)?.open());
    if (parentFirst) registration = api.registerDropdownParent(source, parent);
    else stop = api.observeDropdownParent(source, watch);
    if (parentFirst) stop = api.observeDropdownParent(source, watch);
    else registration = api.registerDropdownParent(source, parent);
    assert.deepEqual(observed, [false]);
    open = true;
    assert.equal(api.readDropdownParent(source).open(), true);
    registration.sync();
    assert.deepEqual(observed, [false, true]);
    api.readDropdownParent(source).change(false, "trigger");
    assert.deepEqual(changes, [[false, "trigger"]]);
    assert.throws(() => api.registerDropdownParent(source, parent), /duplicate/);
    registration.dispose();
    assert.equal(api.readDropdownParent(source), undefined);
    assert.throws(() => registration.sync(), /disposed/);
    stop();
  }
});

test("failed parent adoption rolls back only its registration and propagates the error", () => {
  const source = new Source();
  const failure = new Error("popup preparation failed");
  const stop = api.observeDropdownParent(source, () => {
    throw failure;
  });
  const parent = { open: () => false, change() {} };
  assert.throws(
    () => api.registerDropdownParent(source, parent),
    (error) => error === failure,
  );
  assert.equal(api.readDropdownParent(source), undefined);
  stop();
  const registration = api.registerDropdownParent(source, parent);
  source.id = "reused-with-different-identity";
  assert.throws(() => api.readDropdownParent(source), /identity/);
  registration.dispose();
  assert.throws(() => api.registerDropdownParent(new Object(), parent), /source template/);
});
