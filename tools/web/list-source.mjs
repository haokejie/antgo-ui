import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dependency = path.dirname(require.resolve("antd/package.json"));
assert.equal(require("antd/package.json").version, "6.7.4");
const raw = await readFile(path.join(dependency, "es/list/index.js"), "utf8");
const source = ts.createSourceFile("list.js", raw, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const statement = source.statements.find(
  (n) =>
    ts.isVariableStatement(n) &&
    n.declarationList.declarations.some((d) => d.name.getText(source) === "InternalList"),
);
const body = statement.declarationList.declarations[0].initializer.body;
const printer = ts.createPrinter();
const variable = (name) =>
  body.statements.find(
    (n) =>
      ts.isVariableStatement(n) &&
      n.declarationList.declarations.some((d) => d.name.getText(source) === name),
  );
const declarations = ["defaultPaginationProps", "paginationProps", "largestPage"].map(variable);
assert.ok(declarations.every(Boolean));
const current = body.statements.find(
  (n) =>
    ts.isExpressionStatement(n) &&
    n.expression.getText(source).startsWith("paginationProps.current ="),
);
const pageStart = variable("pageStart");
const split = variable("splitDataSource");
const col = variable("colStyle").declarationList.declarations[0].initializer.arguments[0];
assert.ok(current && pageStart && split && ts.isArrowFunction(col));
const print = (n) => printer.printNode(ts.EmitHint.Unspecified, n, source);
const code = `// Code generated from antd 6.7.4 es/list/index.js. DO NOT EDIT.\n/* ${await readFile(path.join(dependency, "LICENSE"), "utf8")} */\nimport mergeProps from '@rc-component/util/es/mergeProps';\nexport function prepareList({length,pagination,paginationCurrent,paginationSize,grid,currentBreakpoint}){\n// Only the source indices for the visible page cross the Go/JS boundary.
// Normalize slice offsets with the same truncation and negative-index rules as Array.slice.
const index = n => { const i = Math.trunc(n) || 0; return i < 0 ? Math.max(length + i, 0) : Math.min(i, length); };
const dataSource = {length,slice(start=0,end=length){const first=index(start);return Array.from({length:index(end)-first},(_,i)=>first+i)}};\n${declarations.map(print).join("\n")}\n${print(current)}\n${print(pageStart)}\n${print(split)}\nconst colStyle=(${print(col)})();\nreturn {current:paginationProps.current,pageSize:paginationProps.pageSize,total:paginationProps.total,position:paginationProps.position,indices:splitDataSource===dataSource?dataSource.slice():splitDataSource,colStyle:colStyle??null};\n}\n`;
const output = path.join(root, "components/list/native_gen.mjs");
await writeFile(output, code);
const result = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", output],
  { cwd: root, encoding: "utf8" },
);
if (result.status !== 0) throw Error(result.stdout + result.stderr);
console.log("List pagination and column rules generated from locked native source");
