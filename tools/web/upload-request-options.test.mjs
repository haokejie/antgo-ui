import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "../..");
const bundle = await build({
  absWorkingDir: root,
  stdin: {
    contents: `export {defaultRequestOptions} from './components/upload/request-options.ts';
export {createCustomRequest} from './components/upload/custom-request.ts';
export {computedValue} from './internal/browser/shared/computed.ts';`,
    resolveDir: root,
    sourcefile: "upload-options-contract.ts",
  },
  bundle: true,
  format: "esm",
  target: "es2022",
  write: false,
});
const { defaultRequestOptions, createCustomRequest, computedValue } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);
function original(callbacks = {}) {
  const file = new File(["actual request bytes"], "data.txt", { type: "text/plain" });
  file.uid = "actual-file";
  return {
    action: "/original",
    method: "post",
    filename: "attachment",
    file,
    data: { legacy: "original" },
    headers: { "X-Original": "original" },
    withCredentials: true,
    onProgress() {},
    onSuccess() {},
    onError() {},
    ...callbacks,
  };
}

test("default request replacements preserve empty/null/undefined and retain actual capabilities", () => {
  const source = original(),
    patch = {
      action: computedValue(""),
      filename: computedValue("document"),
      method: computedValue("put"),
      data: computedValue({ zero: 0, flag: false, values: [null, undefined, ""] }),
      headers: computedValue({ "X-Patched": "new", "X-Requested-With": null }),
      withCredentials: computedValue(false),
    },
    next = defaultRequestOptions(source, patch);
  assert.equal(next.action, "");
  assert.equal(next.method, "put");
  assert.equal(next.filename, "document");
  assert.equal(next.withCredentials, false);
  assert.deepEqual(next.data, { zero: 0, flag: false, values: [null, undefined, ""] });
  assert.deepEqual(next.headers, { "X-Patched": "new", "X-Requested-With": null });
  for (const key of ["file", "onProgress", "onSuccess", "onError"])
    assert.equal(next[key], source[key]);
  assert.equal(defaultRequestOptions(source, undefined), source);
  assert.equal(defaultRequestOptions(source, {}).headers, source.headers);
  assert.deepEqual(
    defaultRequestOptions(source, { data: computedValue({}), headers: computedValue({}) }).data,
    {},
  );
  for (const value of [null, undefined]) {
    const replaced = defaultRequestOptions(source, {
      data: computedValue(value),
      headers: computedValue(value),
    });
    assert.equal(replaced.data, value);
    assert.equal(replaced.headers, value);
    assert.equal(Object.hasOwn(replaced, "data"), true);
  }
  assert.deepEqual(source.headers, { "X-Original": "original" });
  assert.deepEqual(source.data, { legacy: "original" });
  for (const patch of [
    { action: computedValue(0) },
    { data: computedValue([]) },
    { headers: computedValue({ bad: 1 }) },
    { withCredentials: computedValue("false") },
  ])
    assert.throws(() => defaultRequestOptions(source, patch), /requires|header/);
});

test("custom default plan delegates changed options with the same File and live callbacks/abort", async () => {
  const owner = new AbortController(),
    callbacks = [],
    reports = [],
    source = original({
      onSuccess: (...args) => callbacks.push(["success", ...args]),
      onError: (...args) => callbacks.push(["error", ...args]),
    });
  let delegated,
    aborted = 0;
  const custom = createCustomRequest({
    owner: "files-root",
    signal: owner.signal,
    processing: {
      request: async (file, options) => {
        assert.equal(file.uid, source.file.uid);
        assert.equal(options.action, "/original");
        assert.equal(options.method, "post");
        return {
          mode: "default",
          defaultOptions: {
            action: computedValue("/changed"),
            method: computedValue("put"),
            withCredentials: computedValue(false),
          },
        };
      },
    },
    report: (error) => reports.push(error),
  });
  const handle = custom(source, {
    defaultRequest(options) {
      delegated = options;
      return {
        abort() {
          aborted++;
        },
      };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(delegated.action, "/changed");
  assert.equal(delegated.method, "put");
  assert.equal(delegated.withCredentials, false);
  assert.equal(delegated.file, source.file);
  assert.equal(await delegated.file.text(), "actual request bytes");
  const xhr = { status: 200 };
  delegated.onSuccess({ ok: true }, xhr);
  assert.deepEqual(callbacks, [["success", { ok: true }, xhr]]);
  owner.abort();
  assert.equal(aborted, 0, "completed request must leave the owner cleanup set");
  handle.abort();
  handle.abort();
  assert.equal(aborted, 1, "an explicitly retained handle delegates abort once");
  assert.deepEqual(reports, []);
});
