import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  antd = path.dirname(require.resolve("antd/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json")),
  css = path.dirname(require.resolve("@ant-design/cssinjs/package.json"));
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/notification/package.json").version, "2.1.1");
const printer = ts.createPrinter(),
  parse = async (base, file) =>
    ts.createSourceFile(
      file,
      await readFile(path.join(base, file), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    ),
  find = (source, match) => {
    let found;
    const visit = (node) => {
      if (!found && match(node)) found = node;
      ts.forEachChild(node, visit);
    };
    visit(source);
    assert.ok(found);
    return found;
  },
  named = (source, name) =>
    find(
      source,
      (node) =>
        (ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node)) &&
        node.name?.getText(source) === name,
    ),
  print = (node, source) => printer.printNode(ts.EmitHint.Unspecified, node, source),
  definition = (source, name, exported = false) => {
    const node = named(source, name);
    if (ts.isFunctionDeclaration(node))
      return `${exported ? "export " : ""}${print(node, source).replace(/^export\s+/, "")}\n`;
    return `${exported ? "export " : ""}const ${print(node, source)};\n`;
  };
const [hook, panel, utility, semantic, is, rcIs, offset, unit, stack] = await Promise.all([
  parse(antd, "es/message/useMessage.js"),
  parse(antd, "es/message/PurePanel.js"),
  parse(antd, "es/message/util.js"),
  parse(antd, "es/_util/hooks/useMergeSemantic/index.js"),
  parse(antd, "es/_util/is.js"),
  parse(util, "es/is.js"),
  parse(antd, "es/notification/util.js"),
  parse(css, "es/util/index.js"),
  parse(antd, "es/notification/hooks/useStackConfig.js"),
]);
let code = `import { clsx } from "clsx";
export { nativeOpen, nativePositions, nativeIndex, mergeConfig, nativeStack,
 nativeDurationMs, nativeSyncPassTime, nativePause, nativeResume, nativeStep, nativeReset
} from "../notification/native_gen.mjs";
import { nativeStack } from "../notification/native_gen.mjs";
// This element descriptor prepares finite Go icon sources; it is not a React runtime.
const React={useMemo:fn=>fn(),createElement:(type,props,...children)=>({type,props:{...props,...(children.length?{children:children.length===1?children[0]:children}:{})}})};
const _toConsumableArray=value=>[...value];
`;
for (const name of ["isFunction", "isPlainObject"]) code += definition(is, name);
for (const name of ["isNonNullable", "isReactRenderable"]) code += definition(rcIs, name);
code += definition(unit, "unit");
code += definition(offset, "getPlacementOffsetStyle");
code += definition(utility, "getMotion");
for (const name of [
  "mergeClassNames",
  "useSemanticClassNames",
  "mergeStyles",
  "useSemanticStyles",
  "useSemanticRootStyle",
  "resolveStyleOrClass",
  "useMergeSemantic",
])
  code += definition(
    semantic,
    name,
    ["mergeClassNames", "mergeStyles", "resolveStyleOrClass"].includes(name),
  );
// Message has a flat semantic schema; the upstream schema-only branch is unreachable here.
code += `const fillObjectBySchema=()=>{throw Error("message: nested semantic schema is unsupported")};\n`;
code += definition(stack, "useStackConfig");
for (const name of ["DEFAULT_OFFSET", "DEFAULT_DURATION", "DEFAULT_STACK_CONFIG"])
  code += definition(hook, name);
for (const name of [
  "InfoCircleFilled",
  "CheckCircleFilled",
  "CloseCircleFilled",
  "ExclamationCircleFilled",
  "LoadingOutlined",
])
  code += `const ${name}=${JSON.stringify(name)};\n`;
code += definition(panel, "TypeIcon", true);
code += definition(panel, "getMessageIcon");
code += "export { getMessageIcon as nativeGetMessageIcon };\n";
const holder = named(hook, "Holder").initializer.arguments[0],
  holderStatements = holder.body.statements,
  holderEnd = holderStatements.findIndex((statement) =>
    statement.getText(hook).includes("const stackConfig ="),
  );
assert.ok(holderEnd > 0);
code += `export function nativePrepare(context={}) {
 const props=context.props??{};
 const useComponentConfig=()=>({getPrefixCls:()=>context.prefixCls??"ant-message",direction:context.direction});
 const ConfigContext={};
 const React={useContext:()=>({message:context.message})};
 ${holderStatements
   .slice(0, holderEnd + 1)
   .map((n) => print(n, hook))
   .join("\n")}
 const [stackEnabled,stackSettings]=nativeStack(stackConfig);
 return {prefixCls, duration, pauseOnHover, maxCount, style:getStyle(), className:getClassName(),
 motion:getNotificationMotion(), closable:false, classNames:mergedClassNames,styles:mergedStyles,
 stack:stackConfig,stackEnabled,stackSettings,threshold:stackSettings.threshold};
}\n`;
const typeOpen = named(hook, "typeOpen").initializer;
code += `export function nativeTypeOpen(type,jointContent,duration,onClose) {
 const open=config=>config;
 ${print(typeOpen.body, hook).slice(1, -1)}
}\n`;
const open = named(hook, "open").initializer;
assert.ok(ts.isIfStatement(open.body.statements[0]));
const readyOpen = ts.factory.updateArrowFunction(
  open,
  open.modifiers,
  open.typeParameters,
  open.parameters,
  open.type,
  open.equalsGreaterThanToken,
  ts.factory.updateBlock(open.body, open.body.statements.slice(1)),
);
code += `export function nativePrepareOpen(config,context={}) {
 let keyIndex=context.keyIndex??0, opened;
 const messageConfig=context.messageConfig??{};
 const holderRef={current:{prefixCls:context.prefixCls??"ant-message",message:context.message,open:value=>{opened=value}}};
 const close=()=>{};
 const wrapPromiseFn=callback=>{callback(()=>{});return opened};
 const open=${print(readyOpen, hook)};
 open(config);
 const {onClose,...notice}=opened;
 return {config:notice,keyIndex};
}\n`;
code += `export function nativePurePanel(props,context={}) {
 const useComponentConfig=()=>({getPrefixCls:()=>context.prefixCls??"ant-message",...context.message});
 const useCSSVarCls=()=>context.rootClass??"";
 const useStyle=()=>[context.hashClass??"",context.cssVarClass??""];
 const PurePanelStyle="PurePanelStyle",RcNotification="Notification";
 const panel=${print(named(panel, "PurePanel").initializer, panel)};
 return panel(props);
}\n`;
const license = `// Code generated by tools/web/message-source.mjs. DO NOT EDIT.
// biome-ignore-all lint: Preserve locked antd 6.7.4 source semantics.
/* antd 6.7.4
${(await readFile(path.join(antd, "LICENSE"), "utf8")).trimEnd()} */
`;
const built = await build({
  absWorkingDir: root,
  nodePaths: [path.join(root, "tools/web/node_modules")],
  preserveSymlinks: true,
  stdin: {
    contents: code,
    resolveDir: path.join(root, "components/message"),
    sourcefile: "message-rules.js",
  },
  external: ["../notification/native_gen.mjs"],
  bundle: true,
  format: "esm",
  target: "es2020",
  legalComments: "inline",
  write: false,
});
const output = path.join(root, "components/message/native_gen.mjs");
const sourceText = `${license}${built.outputFiles[0].text}`.replace(/[ \t]+$/gm, "").trimEnd();
await writeFile(output, `${sourceText}\n`);
const dts = `export type NoticeType = "info" | "success" | "error" | "warning" | "loading";
export type RawConfig = Record<string, unknown>;
export type SemanticInput = RawConfig | ((info: {props: RawConfig}) => RawConfig);
export interface MessageContext {
 prefixCls?: string; direction?: string; keyIndex?: number;
 props?: RawConfig; message?: RawConfig; messageConfig?: RawConfig;
 rootClass?: string; hashClass?: string; cssVarClass?: string;
}
export interface HolderPlan {
 prefixCls: string; duration: unknown; pauseOnHover: unknown; maxCount: unknown;
 style: Record<string, unknown>; className: string; motion: {motionName: unknown};
 closable: false; classNames: Record<string,string>; styles: Record<string,RawConfig>;
 stack: false | {threshold?: number}; stackEnabled: boolean;
 stackSettings: {offset:number;threshold:number}; threshold:number;
}
export interface ElementPlan {type:string;props:RawConfig;}
export declare const TypeIcon: Record<NoticeType, ElementPlan>;
export declare function nativePrepare(context?:MessageContext):HolderPlan;
export declare function nativeTypeOpen(type:NoticeType,jointContent:unknown,duration?:unknown,onClose?:unknown):RawConfig;
export declare function nativePrepareOpen(config:RawConfig,context?:MessageContext):{config:RawConfig;keyIndex:number};
export declare function nativeGetMessageIcon(type:unknown,icon:unknown):unknown;
export declare function nativePurePanel(props:RawConfig,context?:MessageContext):ElementPlan;
export declare function mergeClassNames(schema:undefined|RawConfig,...values:(RawConfig|undefined|null)[]):Record<string,string>;
export declare function mergeStyles(...values:(RawConfig|undefined|null)[]):Record<string,RawConfig>;
export declare function resolveStyleOrClass(value:SemanticInput|undefined,info:{props:RawConfig}):RawConfig|undefined;
export {nativeOpen,nativePositions,nativeIndex,mergeConfig,nativeStack,nativeDurationMs,nativeSyncPassTime,nativePause,nativeResume,nativeStep,nativeReset} from "../notification/native_gen.mjs";
`;
const declaration = path.join(root, "components/message/native_gen.d.mts");
const declarationFormat = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["format", "--stdin-file-path=components/message/native_gen.ts"],
  { cwd: root, input: dts, encoding: "utf8" },
);
if (declarationFormat.status !== 0)
  throw Error(declarationFormat.stdout + declarationFormat.stderr);
await writeFile(declaration, `${declarationFormat.stdout.replace(/[ \t]+$/gm, "").trimEnd()}\n`);
const formatted = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", output],
  { cwd: root, encoding: "utf8" },
);
if (formatted.status !== 0) throw Error(formatted.stdout + formatted.stderr);
console.log(
  "Message: locked Holder, open, typeOpen, icon and PurePanel rules generated; Notification algorithms reused",
);
