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
  printer = ts.createPrinter();
assert.equal(require("antd/package.json").version, "6.7.4");
const read = async (base, file) =>
    ts.createSourceFile(
      file,
      await readFile(path.join(base, file), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    ),
  find = (source, predicate) => {
    let result;
    const visit = (node) => {
      if (!result && predicate(node)) result = node;
      ts.forEachChild(node, visit);
    };
    visit(source);
    assert.ok(result);
    return result;
  },
  named = (source, name) =>
    find(
      source,
      (node) =>
        (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
        node.name?.getText(source) === name,
    ),
  print = (node, source) => printer.printNode(ts.EmitHint.Unspecified, node, source),
  definition = (source, name, exported = false) => {
    const node = named(source, name);
    if (ts.isFunctionDeclaration(node))
      return `${exported ? "export " : ""}${print(node, source)
        .replace(/^export\s+/, "")
        .replace(/^default\s+/, "")}\n`;
    return `${exported ? "export " : ""}const ${print(node, source)};\n`;
  },
  production = (node, source) => {
    const result = ts.transform(node, [
      (ctx) => {
        const visit = (value) => {
          if (
            ts.isIfStatement(value) &&
            value.expression.getText(source).includes("process.env.NODE_ENV")
          )
            return undefined;
          return ts.visitEachChild(value, visit, ctx);
        };
        return (value) => ts.visitNode(value, visit);
      },
    ]);
    return result.transformed[0];
  };
const [
  dialog,
  hook,
  confirm,
  action,
  ok,
  cancel,
  is,
  rcIs,
  omit,
  mask,
  motion,
  fallback,
  zindex,
  locale,
  buttons,
] = await Promise.all([
  read(antd, "es/modal/ConfirmDialog.js"),
  read(antd, "es/modal/useModal/HookModal.js"),
  read(antd, "es/modal/confirm.js"),
  read(antd, "es/_util/ActionButton.js"),
  read(antd, "es/modal/components/ConfirmOkBtn.js"),
  read(antd, "es/modal/components/ConfirmCancelBtn.js"),
  read(antd, "es/_util/is.js"),
  read(util, "es/is.js"),
  read(util, "es/omit.js"),
  read(antd, "es/_util/hooks/useMergedMask.js"),
  read(antd, "es/_util/motion.js"),
  read(antd, "es/_util/fallbackProp.js"),
  read(antd, "es/_util/hooks/useZIndex.js"),
  read(antd, "es/locale/en_US.js"),
  read(antd, "es/button/buttonHelpers.js"),
]);
let code = `import {clsx} from "clsx";
// Descriptors prepare finite Go sources. React's runtime and Modal ownership stay outside this module.
const element=(type,props,...children)=>({type:typeof type==="function"?type.name:type,props:{...props,...(children.length?{children:children.length===1?children[0]:children}:{})}});
const React={createElement:element,Fragment:"Fragment",useMemo:fn=>fn()};
const Modal="Modal",ConfirmDialog="ConfirmDialog",ConfigProvider="ConfigProvider",Confirm="ConfirmStyle",ModalContextProvider="ModalContextProvider",CancelBtn="ConfirmCancelBtn",OkBtn="ConfirmOkBtn",ActionButton="ActionButton",Button="Button";
`;
for (const name of ["isFunction", "isPlainObject", "isThenable"]) code += definition(is, name);
for (const name of ["isNonNullable", "isReactRenderable"]) code += definition(rcIs, name);
code += definition(omit, "omit");
code += definition(mask, "normalizeMaskConfig");
code += definition(motion, "getTransitionName");
code += definition(fallback, "fallbackProp");
code += definition(buttons, "convertLegacyProps");
for (const name of ["CONTAINER_OFFSET", "CONTAINER_OFFSET_MAX_COUNT", "CONTAINER_MAX_OFFSET"])
  code += definition(zindex, name);
code += definition(dialog, "CONFIRM_OMIT_SEMANTIC_NAMES");
const modalLocale = find(
  locale,
  (node) => ts.isPropertyAssignment(node) && node.name.getText(locale) === "Modal",
).initializer;
code += `export const DEFAULT_LOCALE=${print(modalLocale, locale)};\n`;
for (const name of [
  "CheckCircleFilled",
  "CloseCircleFilled",
  "ExclamationCircleFilled",
  "InfoCircleFilled",
])
  code += `const ${name}=${JSON.stringify(name)};\n`;
for (const name of ["withWarn", "withInfo", "withSuccess", "withError", "withConfirm"])
  code += definition(confirm, name);
code += `export function nativeTypeConfig(type,props){return ({warning:withWarn,info:withInfo,success:withSuccess,error:withError,confirm:withConfirm})[type](props)}\n`;
const capture = named(dialog, "ConfirmContent").initializer,
  statements = capture.body.statements,
  last = statements[statements.length - 1];
assert.ok(ts.isReturnStatement(last));
const captured = ts.factory.updateArrowFunction(
  capture,
  capture.modifiers,
  capture.typeParameters,
  capture.parameters,
  capture.type,
  capture.equalsGreaterThanToken,
  ts.factory.updateBlock(capture.body, [
    ...statements.slice(0, -1),
    ts.factory.createReturnStatement(
      ts.factory.createObjectLiteralExpression(
        [
          ...[
            "mergedIcon",
            "mergedOkCancel",
            "mergedAutoFocusButton",
            "okTextLocale",
            "cancelTextLocale",
            "contextValue",
            "hasTitle",
            "hasIcon",
          ].map((name) => ts.factory.createShorthandPropertyAssignment(name)),
          ts.factory.createPropertyAssignment("element", last.expression),
        ],
        true,
      ),
    ),
  ]),
);
code += `export function nativePrepare(config,context={}){
 const useComponentConfig=()=>context.component??{};
 const useLocale=()=>[{...DEFAULT_LOCALE,...context.locale}];
 const useToken=()=>[null,{zIndexPopupBase:context.zIndexPopupBase??1000}];
 const ConfirmContent=${print(production(captured, dialog), dialog)};
 const ConfirmDialog=${print(production(named(dialog, "ConfirmDialog").initializer, dialog), dialog)};
 const props=context.mode==="static"?nativeStaticProps(config,context):nativeHookProps(config,context);
 const modal=ConfirmDialog(props);
 if(modal.type!=="Modal")throw Error("modal method: original Modal projection missing");
 const contentNode=modal.props._renderSemanticContent({classNames:context.classNames??{},styles:context.styles??{}});
 const content=ConfirmContent(contentNode.props);
 const callbackNames=["close","onCancel","onOk","onConfirm","onClose","isSilent","afterClose","_renderSemanticContent"];
 const buttonContext=content.contextValue;
 const buttons={ok:buttonPlan("ok",buttonContext),cancel:buttonPlan("cancel",buttonContext)};
 const contentContext=omit(buttonContext,callbackNames);
 const footer=content.element.props.children[1];
 if(footer?.type==="ModalContextProvider")footer.props.value=contentContext;
 const body=content.element.props.children[0],paragraph=body.props.children[1],bodyContent=paragraph.props.children[1];
 return {modal:omit(modal.props,callbackNames),content:{icon:content.mergedIcon,hasIcon:content.hasIcon,hasTitle:content.hasTitle,title:contentNode.props.title,content:contentNode.props.content,footer:contentNode.props.footer,defaultFooter:footer?.type==="ModalContextProvider",wrapperClassName:content.element.props.className,bodyClassName:body.props.className,paragraphClassName:paragraph.props.className,contentClassName:bodyContent.props.className,contentStyle:bodyContent.props.style,okCancel:content.mergedOkCancel,autoFocusButton:content.mergedAutoFocusButton,okText:content.okTextLocale,cancelText:content.cancelTextLocale,context:contentContext,element:content.element},buttons};
}\n`;
const hookBody = named(hook, "HookModal").initializer.arguments[0];
code += `export function nativeStaticProps(config,context={}){
 const props={...config,open:context.open??true};
 const useContext=()=>({getPrefixCls:()=>context.rootPrefixCls??"ant",direction:context.direction,iconPrefixCls:context.iconPrefixCls,theme:context.theme,locale:context.locale===undefined?undefined:{Modal:context.locale}}),ConfigContext={};
 const React={createElement:element};
 const getRootPrefixCls=()=>context.staticRootPrefixCls??"";
 const getConfirmLocale=()=>DEFAULT_LOCALE;
 const wrapper=${print(production(named(confirm, "ConfirmDialogWrapper").initializer, confirm), confirm)};
 return wrapper(props).props;
}\n`;
code += `export function nativeHookProps(config,context={}){
 let cursor=0;
 const props={config,afterClose:()=>{}};
 const ref={current:null},ConfigContext={};
 const defaultLocale={Modal:DEFAULT_LOCALE};
 const useLocale=()=>[{...DEFAULT_LOCALE,...context.locale}];
 const React={createElement:element,useState:value=>[cursor++===0?(context.open??true):value,()=>{}],useContext:()=>({direction:context.direction,getPrefixCls:part=>part?(context.prefixCls??"ant-modal"):(context.rootPrefixCls??"ant")}),useImperativeHandle:()=>{}};
 const HookModal=${print(hookBody, hook)};
 return HookModal(props,ref).props;
}\n`;
const hookUpdate = find(
    hook,
    (node) => ts.isPropertyAssignment(node) && node.name.getText(hook) === "update",
  ).initializer,
  staticUpdate = named(confirm, "updateDialog").initializer;
code += `export function nativeUpdate(current,patch,mode="hook"){
 if(mode==="static"){
 let currentConfig=current;
 const scheduleRender=()=>{};
 const update=${print(ts.factory.createFunctionExpression(undefined, undefined, undefined, undefined, staticUpdate.parameters, undefined, staticUpdate.body), confirm)};
 update(patch);return currentConfig;
 }
 let result;
 const setInnerConfig=callback=>{result=callback(current)};
 const update=${print(hookUpdate, hook)};
 update(patch);return result;
}\n`;
code += `export function nativeConfirmButton(kind,context){
 const useContext=()=>context,ModalContext={};
 const ConfirmOkBtn=${print(named(ok, "ConfirmOkBtn").initializer, ok)};
 const ConfirmCancelBtn=${print(named(cancel, "ConfirmCancelBtn").initializer, cancel)};
 return kind==="ok"?ConfirmOkBtn():ConfirmCancelBtn();
}
function buttonPlan(kind,context){
 const node=nativeConfirmButton(kind,context);
 if(!node)return null;
 const button=nativeActionButton({clicked:false,loading:false},node.props);
 const plan=omit(button.props,["ref","actionFn","close","isSilent"]);
 if(!Object.hasOwn(node.props.buttonProps??{},"onClick"))delete plan.onClick;
 return plan;
}\n`;
code += `export function nativeActionButton(state,props){
 let cursor=0;
 const React={createElement:element,useRef:value=>{if(cursor++!==0)return {current:value};return {get current(){return state.clicked},set current(value){state.clicked=value}}},useEffect:()=>{}};
 const useState=()=>[state.loading,value=>{state.loading=value;props.onLoading?.(value)}];
 const NativeActionButton=${print(named(action, "ActionButton").initializer, action)};
 return NativeActionButton(props);
}
export function nativeActionClick(state,props,event){nativeActionButton(state,props).props.onClick?.(event)}
`;
const hookClose = named(hook, "close").initializer;
code += `export function nativeDestroy(args=[]){
 let open=true,cancelArgs;
 const setOpen=value=>{open=value};
 const innerConfig={onCancel:(_close,...values)=>{cancelArgs=values}};
 const close=${print(hookClose, hook)};
 close(...args);return {open,cancelArgs};
}\n`;
const license = `// Code generated by tools/web/modal-method-source.mjs. DO NOT EDIT.
// biome-ignore-all lint: Preserve locked antd 6.7.4 source semantics.
/* antd 6.7.4
${(await readFile(path.join(antd, "LICENSE"), "utf8")).trimEnd()} */
`;
const bundled = await build({
  absWorkingDir: root,
  nodePaths: [path.join(root, "tools/web/node_modules")],
  preserveSymlinks: true,
  stdin: {
    contents: code,
    resolveDir: path.join(root, "components/modal"),
    sourcefile: "modal-method-rules.js",
  },
  bundle: true,
  format: "esm",
  target: "es2020",
  legalComments: "inline",
  write: false,
});
const output = path.join(root, "components/modal/method-native_gen.mjs");
await writeFile(
  output,
  `${`${license}${bundled.outputFiles[0].text}`.replace(/[ \t]+$/gm, "").trimEnd()}\n`,
);
const dts = `export type MethodType="info"|"success"|"error"|"warning"|"confirm";
export type RawConfig=Record<string,unknown>;
export type MethodMode="hook"|"static";
export interface MethodContext {mode?:MethodMode;open?:boolean;prefixCls?:string;rootPrefixCls?:string;staticRootPrefixCls?:string;iconPrefixCls?:string;theme?:RawConfig;direction?:string;locale?:RawConfig;component?:RawConfig;zIndexPopupBase?:number;classNames?:Record<string,string>;styles?:RawConfig;}
export interface ElementPlan {type:string;props:RawConfig;}
export interface MethodPlan {modal:RawConfig;content:{icon:unknown;hasIcon:boolean;hasTitle:boolean;title:unknown;content:unknown;footer:unknown;defaultFooter:boolean;wrapperClassName:string;bodyClassName:string;paragraphClassName:string;contentClassName:string;contentStyle:unknown;okCancel:unknown;autoFocusButton:unknown;okText:unknown;cancelText:unknown;context:RawConfig;element:ElementPlan};buttons:{ok:RawConfig;cancel:RawConfig|null};}
export interface ActionState {clicked:boolean;loading:boolean;}
export interface ActionProps extends RawConfig {actionFn?:((...args:any[])=>unknown)|undefined;close?:((...args:any[])=>void)|undefined;onLoading?:((loading:boolean)=>void)|undefined;isSilent?:(()=>boolean)|undefined;}
export declare const DEFAULT_LOCALE:RawConfig;
export declare function nativePrepare(config:RawConfig,context?:MethodContext):MethodPlan;
export declare function nativeHookProps(config:RawConfig,context?:MethodContext):RawConfig;
export declare function nativeStaticProps(config:RawConfig,context?:MethodContext):RawConfig;
export declare function nativeTypeConfig(type:MethodType,props:RawConfig):RawConfig;
export declare function nativeUpdate(current:RawConfig,patch:RawConfig|((current:RawConfig)=>RawConfig),mode?:MethodMode):RawConfig;
export declare function nativeDestroy(args?:unknown[]):{open:boolean;cancelArgs:unknown[]|undefined};
export declare function nativeConfirmButton(kind:"ok"|"cancel",context:RawConfig):ElementPlan|null;
export declare function nativeActionButton(state:ActionState,props:ActionProps):ElementPlan;
export declare function nativeActionClick(state:ActionState,props:ActionProps,event?:unknown):void;
`;
const formatted = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["format", "--stdin-file-path=components/modal/method-native_gen.ts"],
  { cwd: root, input: dts, encoding: "utf8" },
);
if (formatted.status !== 0) throw Error(formatted.stdout + formatted.stderr);
await writeFile(
  path.join(root, "components/modal/method-native_gen.d.mts"),
  `${formatted.stdout.trimEnd()}\n`,
);
const checked = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", output],
  { cwd: root, encoding: "utf8" },
);
if (checked.status !== 0) throw Error(checked.stdout + checked.stderr);
console.log(
  "Modal methods: locked ConfirmDialog/Content, HookModal updates and ActionButton rules generated",
);
