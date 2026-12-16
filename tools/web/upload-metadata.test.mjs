import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, projectFile, projectSelectedFile;
const originalXHR = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
before(async () => {
  globalThis.XMLHttpRequest = class {};
  directory = await mkdtemp(path.join(tmpdir(), "antgo-upload-metadata-"));
  const output = path.join(directory, "metadata.mjs");
  await build({
    entryPoints: [new URL("../../components/upload/metadata.ts", import.meta.url).pathname],
    outfile: output,
    bundle: true,
    format: "esm",
    platform: "node",
  });
  ({ projectFile, projectSelectedFile } = await import(pathToFileURL(output).href));
});
after(async () => {
  if (originalXHR) Object.defineProperty(globalThis, "XMLHttpRequest", originalXHR);
  else delete globalThis.XMLHttpRequest;
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("真实 File 的继承字段进入元数据，原始字节留在浏览器能力中", () => {
  const file = new File(["真实 bytes"], "附件.txt", { type: "text/plain", lastModified: 1234 });
  file.uid = "native-1";
  file.extra = { retained: false };
  assert.equal(Object.hasOwn(file, "name"), false);
  const result = projectFile(file, "upload-root");
  assert.equal(result.name, file.name);
  assert.equal(result.uid, file.uid);
  assert.equal(result.size, file.size);
  assert.equal(result.type, file.type);
  assert.equal(result.lastModified, 1234);
  assert.deepEqual(result.extra, { retained: false });
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal("arrayBuffer" in result, false);
  assert.throws(() => projectFile(new File([], "missing-uid.txt"), "upload-root"), /string uid/);
});

test("普通文件记录保留字段存在性并投影嵌套 origin File", () => {
  const origin = new File(["body"], "plain.txt");
  origin.uid = "native-2";
  const result = projectFile(
    { uid: origin.uid, name: origin.name, originFileObj: origin, response: undefined, percent: -0 },
    "upload-root",
  );
  assert.equal(Object.hasOwn(result, "response"), true);
  assert.equal(result.response, undefined);
  assert.equal(Object.is(result.percent, -0), true);
  assert.equal(result.originFileObj.kind, "file");
  assert.equal(result.originFileObj.owner, "upload-root");
  assert.equal(result.originFileObj.uid, origin.uid);
  assert.equal(result.originFileObj instanceof File, false);
});

test("筛选期投影不分配 UID 或提前补目录路径", () => {
  const file = new File(["filter bytes"], "same.txt", { type: "text/plain" });
  Object.defineProperty(file, "webkitRelativePath", { value: "", configurable: true });
  const metadata = projectSelectedFile(file, "upload-root");
  assert.equal(Object.hasOwn(metadata, "uid"), false);
  assert.equal(Object.hasOwn(file, "uid"), false);
  assert.equal(metadata.webkitRelativePath, "");
  assert.equal(metadata.name, "same.txt");
  assert.equal(metadata.size, file.size);
  Object.defineProperty(file, "webkitRelativePath", { value: "folder/same.txt" });
  assert.equal(projectSelectedFile(file, "upload-root").webkitRelativePath, "folder/same.txt");
  file.uid = undefined;
  assert.equal(Object.hasOwn(projectSelectedFile(file, "upload-root"), "uid"), true);
});
