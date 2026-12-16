import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bundle = await build({
  absWorkingDir: root,
  entryPoints: ["components/table/native_gen.mjs"],
  nodePaths: [path.join(root, "tools/web/node_modules")],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  target: "es2022",
  metafile: true,
});
export const nativeInputs = Object.keys(bundle.metafile.inputs);
export const native = await import(
  `data:text/javascript;base64,${Buffer.from(`${bundle.outputFiles[0].text}\n//# sourceURL=table-test-native.mjs`).toString("base64")}`
);
