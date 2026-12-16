import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const antd = path.dirname(require.resolve("antd/package.json"));
const upstreamRequire = createRequire(path.join(antd, "package.json"));
const pkg = JSON.parse(await readFile(path.join(antd, "package.json"), "utf8"));
const upstream = JSON.parse(
  await readFile(path.join(root, "tests/conformance/upstream.json"), "utf8"),
);
if (pkg.version !== upstream.version) throw new Error("locale upstream version mismatch");
const rules = JSON.parse(await readFile(path.join(root, "internal/schema/locales.json"), "utf8"));
for (const [name, version] of Object.entries(rules.sources)) {
  const metadata = JSON.parse(
    await readFile(
      path.join(path.dirname(upstreamRequire.resolve(name)), "..", "package.json"),
      "utf8",
    ),
  );
  if (metadata.version !== version) throw new Error(`locale source version mismatch: ${name}`);
}
const dir = path.join(antd, "lib/locale");
const catalog = {};
const kinds = {};
function scan(value, parts) {
  if (value === null || !["object", "string", "number", "boolean"].includes(typeof value))
    throw new Error(`non-data locale at ${parts.join(".")}`);
  const kind = Array.isArray(value) ? "array" : typeof value;
  const key = parts.join(".");
  const allowed = kinds[key] ?? [];
  if (!allowed.includes(kind)) allowed.push(kind);
  kinds[key] = allowed.sort();
  if (Array.isArray(value)) for (const item of value) scan(item, [...parts, "*"]);
  else if (kind === "object")
    for (const [name, item] of Object.entries(value)) {
      if (!name || name.includes(".") || name.includes("*"))
        throw new Error(`unsupported locale key ${name}`);
      scan(item, [...parts, name]);
    }
}
for (const name of (await readdir(dir)).filter((n) => /^[a-z]{2,3}_[A-Z]{2}\.js$/.test(n)).sort()) {
  const id = name.slice(0, -3);
  const value = require(path.join(dir, name)).default;
  scan(value, []);
  catalog[id] = value;
}
if (!catalog.en_US || !catalog.zh_CN) throw new Error("required locales missing");
await mkdir(path.join(root, "locale"), { recursive: true });
const functions = Object.keys(catalog)
  .map(
    (name) =>
      `func ${name
        .split("_")
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join("")}() Locale { return builtin(${JSON.stringify(name)}) }`,
  )
  .join("\n");
await writeFile(
  path.join(root, "locale/catalog_gen.go"),
  `// Code generated from Ant Design ${pkg.version} locales. DO NOT EDIT.\npackage locale\nconst namePattern=${JSON.stringify(rules.languageName)}\nconst maxNameLength=${rules.maxNameLength}\nconst catalogJSON=${JSON.stringify(JSON.stringify(catalog))}\nconst kindsJSON=${JSON.stringify(JSON.stringify(kinds))}\n${functions}\n`,
);
await writeFile(
  path.join(root, "internal/browser/generated/locale.ts"),
  `// Generated from Ant Design ${pkg.version} locales. DO NOT EDIT.\nexport const languageNamePattern=${JSON.stringify(rules.languageName)};\nexport const maxLanguageNameLength=${rules.maxNameLength};\nexport const defaultLocale=${JSON.stringify(catalog.en_US)};\nexport const localeNames=${JSON.stringify(Object.keys(catalog))};\nexport const localeKinds:Record<string,string[]>=${JSON.stringify(kinds)};\n`,
);
execFileSync("gofmt", ["-w", path.join(root, "locale/catalog_gen.go")]);
console.log(`Locale catalog: ${Object.keys(catalog).length} fixed upstream packages`);
