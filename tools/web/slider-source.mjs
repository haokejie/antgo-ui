import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  root = fileURLToPath(new URL("../../", import.meta.url)),
  dependency = path.dirname(require.resolve("@rc-component/slider/package.json"));
assert.equal(
  JSON.parse(await readFile(path.join(dependency, "package.json"), "utf8")).version,
  "1.2.2",
);
const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });
async function source(file) {
  return ts.createSourceFile(
    file,
    await readFile(path.join(dependency, "es", file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
}
function declarations(tree) {
  const result = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      result.set(node.name.text, node.initializer);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return result;
}
function pure(node) {
  const result = ts.transform(node, [
    (context) => {
      const visit = (value) => {
        if (ts.isImportDeclaration(value)) return undefined;
        if (ts.isIfStatement(value) && value.expression.getText().includes("process.env.NODE_ENV"))
          return undefined;
        if (
          ts.isCallExpression(value) &&
          ["React.useCallback", "React.useMemo", "useMemo", "useEvent"].includes(
            value.expression.getText(),
          )
        ) {
          const callback = ts.visitNode(value.arguments[0], visit);
          return value.expression.getText().endsWith("Memo")
            ? ts.factory.createCallExpression(
                ts.factory.createParenthesizedExpression(callback),
                undefined,
                [],
              )
            : callback;
        }
        return ts.visitEachChild(value, visit, context);
      };
      return (n) => ts.visitNode(n, visit);
    },
  ]);
  const output = printer.printNode(
    ts.EmitHint.Unspecified,
    result.transformed[0],
    node.getSourceFile(),
  );
  result.dispose();
  return output;
}
function hookBody(tree, name) {
  const node = declarations(tree).get(name);
  assert.ok(ts.isCallExpression(node), `missing ${name}`);
  assert.ok(ts.isArrowFunction(node.arguments[0]));
  return node.arguments[0].body;
}
function fn(name, args, body, tree) {
  return `export function ${name}(${args}) ${pure(body, tree)}\n`;
}
let code = "";
const offset = await source("hooks/useOffset.js");
for (const node of offset.statements) {
  if (ts.isImportDeclaration(node)) continue;
  if (ts.isFunctionDeclaration(node) && node.name?.text === "useOffset") {
    const copy = ts.factory.updateFunctionDeclaration(
      node,
      [ts.factory.createModifier(ts.SyntaxKind.ExportKeyword)],
      node.asteriskToken,
      "makeOffset",
      node.typeParameters,
      node.parameters,
      node.type,
      pureNode(node.body),
    );
    code += `${printer.printNode(ts.EmitHint.Unspecified, copy, offset)}\n`;
  } else code += `${pure(node)}\n`;
}
// 只移除React的memo包装，函数体与固定源码一致。
function pureNode(node) {
  const result = ts.transform(node, [
    (context) => {
      const visit = (n) => {
        if (
          ts.isCallExpression(n) &&
          ["React.useCallback", "React.useMemo", "useMemo", "useEvent"].includes(
            n.expression.getText(),
          )
        ) {
          const callback = ts.visitNode(n.arguments[0], visit);
          return n.expression.getText().endsWith("Memo")
            ? ts.factory.createCallExpression(
                ts.factory.createParenthesizedExpression(callback),
                undefined,
                [],
              )
            : callback;
        }
        if (ts.isIfStatement(n) && n.expression.getText().includes("process.env.NODE_ENV"))
          return undefined;
        return ts.visitEachChild(n, visit, context);
      };
      return (n) => ts.visitNode(n, visit);
    },
  ]);
  const output = result.transformed[0];
  result.dispose();
  return output;
}
const range = await source("hooks/useRange.js"),
  rangeFunction = range.statements.find((n) => ts.isFunctionDeclaration(n));
assert.ok(rangeFunction);
code += fn("makeRange", "range", rangeFunction.body, range);
const disabled = await source("hooks/useDisabled.js"),
  disabledFunction = declarations(disabled).get("useDisabled");
assert.ok(ts.isArrowFunction(disabledFunction));
code += fn("makeDisabled", "rawDisabled", disabledFunction.body, disabled);
const slider = await source("Slider.js");
code += fn(
  "normalizeValues",
  "mergedValue,rangeEnabled,mergedMin,count,formatValue",
  hookBody(slider, "rawValues"),
  slider,
);
const tracks = await source("Tracks/index.js");
code += fn("trackValues", "values,range,startPoint,min", hookBody(tracks, "trackList"), tracks);
const steps = await source("Steps/index.js");
code += fn("dotValues", "marks,dots,min,max,step", hookBody(steps, "stepDots"), steps);
const util = await source("util.js");
for (const node of util.statements) code += `${pure(node)}\n`;
const track = await source("Tracks/Track.js");
let trackBody;
function findTrack(n) {
  if (ts.isArrowFunction(n) && ts.isBlock(n.body) && declarations(n.body).has("positionStyle"))
    trackBody = n.body;
  ts.forEachChild(n, findTrack);
}
findTrack(track);
assert.ok(trackBody);
const positions = [];
for (const statement of trackBody.statements) {
  if (
    ts.isVariableStatement(statement) &&
    statement.declarationList.declarations.some((n) =>
      ["offsetStart", "offsetEnd", "positionStyle"].includes(n.name.getText(track)),
    )
  )
    positions.push(statement);
  if (ts.isSwitchStatement(statement)) positions.push(statement);
}
code += fn(
  "trackPosition",
  "direction,start,end,min,max",
  ts.factory.createBlock(
    [...positions, ts.factory.createReturnStatement(ts.factory.createIdentifier("positionStyle"))],
    true,
  ),
  track,
);
const handle = await source("Handles/Handle.js"),
  handleDeclarations = declarations(handle),
  key = handleDeclarations.get("onKeyDown"),
  keyup = handleDeclarations.get("handleKeyUp");
assert.ok(key && keyup);
let keySwitch, keyUpSwitch;
function switches(n, callback) {
  if (ts.isSwitchStatement(n)) callback(n);
  ts.forEachChild(n, (child) => switches(child, callback));
}
switches(key, (n) => (keySwitch = n));
switches(keyup, (n) => (keyUpSwitch = n));
assert.ok(keySwitch && keyUpSwitch);
code += 'import KeyCode from "@rc-component/util/es/KeyCode";\n';
code += `export function keyOffset(direction,code){let offset;const valueIndex=0,onDelete=()=>{offset="delete"};${printer.printNode(ts.EmitHint.Unspecified, ts.factory.updateSwitchStatement(keySwitch, ts.factory.createIdentifier("code"), keySwitch.caseBlock), handle)}return offset}\n`;
code += `export function completionKey(code){let result=false;const onChangeComplete=()=>{result=true};${printer.printNode(ts.EmitHint.Unspecified, ts.factory.updateSwitchStatement(keyUpSwitch, ts.factory.createIdentifier("code"), keyUpSwitch.caseBlock), handle)}return result}\n`;
const choice = declarations(slider).get("changeToCloseValue");
assert.ok(ts.isArrowFunction(choice));
const condition = choice.body.statements[0];
assert.ok(ts.isIfStatement(condition) && ts.isBlock(condition.thenStatement));
const prefix = [];
for (const statement of condition.thenStatement.statements) {
  if (statement.getText(slider).startsWith("onBeforeChange")) break;
  prefix.push(statement);
}
code += `export function chooseValue(newValue,disabled,rawValues,mergedMin,mergedMax,mergedPush,isHandleDisabled,effectiveRangeEditable,maxCount,rangeEnabled,count,offsetValues){const getTriggerValue=values=>rangeEnabled?values:values[0];if(!disabled){${prefix.map((n) => n.getText(slider)).join("\n")}return {values:cloneNextValues,focusIndex,nextValue};}return null}\n`;
const drag = await source("hooks/useDrag.js"),
  dragDecl = declarations(drag),
  update = dragDecl.get("updateCacheValue");
assert.ok(ts.isCallExpression(update));
code += `export function dragValues(valueIndex,offsetPercent,deleteMark,originValues,cacheValues,min,max,formatValue,offsetValues,isHandleDisabled){let result=null;const flushValues=(values,value,remove)=>{result={cache:values,value,values:remove?values.filter((_,index)=>index!==valueIndex):values}};${pure(update.arguments[0].body).slice(1, -1)}return result}\n`;
code += fn("dragCache", "rawValues,cacheValues,editable", hookBody(drag, "returnValues"), drag);
const move = dragDecl.get("onMouseMove");
assert.ok(ts.isArrowFunction(move));
const switchStatement = move.body.statements.find(ts.isSwitchStatement);
assert.ok(switchStatement);
const deletion = move.body.statements.find(
  (n) => ts.isExpressionStatement(n) && n.expression.getText(drag).startsWith("deleteMark ="),
);
assert.ok(deletion);
code += `export function dragMetrics(direction,offsetX,offsetY,width,height,editable,minCount,cacheValues){const REMOVE_DIST=${dragDecl.get("REMOVE_DIST").getText(drag)};let offSetPercent,removeDist,deleteMark;${switchStatement.getText(drag)}${deletion.getText(drag)}return {percent:offSetPercent,remove:deleteMark}}\n`;
assert.equal(
  /React\.|useMemo\(|useCallback\(/.test(code),
  false,
  "portable math retained a React runtime",
);
const license = await readFile(path.join(dependency, "LICENSE"), "utf8");
const target = path.join(root, "components/slider/native_gen.mjs");
await writeFile(
  target,
  `// Code generated by tools/web/slider-source.mjs from @rc-component/slider 1.2.2. DO NOT EDIT.\n/*\n${license
    .replaceAll("*/", "* /")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")}\n*/\n${code}`,
);
const format = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", target],
  { cwd: root, encoding: "utf8" },
);
if (format.status !== 0) throw Error(format.stderr || format.stdout);
console.log("Slider: locked native math generated without React");
