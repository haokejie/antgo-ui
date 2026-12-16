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
assert.equal(require("antd/package.json").version, "6.6.7");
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
const splice = body.statements.find(
  (n) =>
    ts.isIfStatement(n) &&
    n.expression.getText(source) === "pagination" &&
    n.thenStatement.getText(source).includes("splitDataSource"),
);
const col = variable("colStyle").declarationList.declarations[0].initializer.arguments[0];
assert.ok(current && splice && ts.isArrowFunction(col));
const print = (n) => printer.printNode(ts.EmitHint.Unspecified, n, source);
const code = `// Code generated from antd 6.6.7 es/list/index.js. DO NOT EDIT.\n/* ${await readFile(path.join(dependency, "LICENSE"), "utf8")} */\nimport mergeProps from '@rc-component/util/es/mergeProps';\nimport _toConsumableArray from '@babel/runtime/helpers/esm/toConsumableArray';\nexport function prepareList({length,pagination,paginationCurrent,paginationSize,grid,currentBreakpoint}){\nconst dataSource=Array.from({length},(_,i)=>i);\n${declarations.map(print).join("\n")}\n${print(current)}\n${print(variable("splitDataSource"))}\n${print(splice)}\nconst colStyle=(${print(col)})();\nreturn {current:paginationProps.current,pageSize:paginationProps.pageSize,total:paginationProps.total,position:paginationProps.position,indices:splitDataSource,colStyle:colStyle??null};\n}\n`;
const output = path.join(root, "components/list/native_gen.mjs");
await writeFile(output, code);
const result = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", output],
  { cwd: root, encoding: "utf8" },
);
if (result.status !== 0) throw Error(result.stdout + result.stderr);
console.log("List pagination and column rules generated from locked native source");
