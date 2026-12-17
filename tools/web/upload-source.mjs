import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  antd = path.dirname(require.resolve("antd/package.json")),
  rc = path.dirname(require.resolve("@rc-component/upload/package.json")),
  rcMotion = path.dirname(require.resolve("@rc-component/motion/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json")),
  printer = ts.createPrinter({ removeComments: true });
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/upload/package.json").version, "1.1.1");
assert.equal(require("@rc-component/motion/package.json").version, "1.4.0");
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
    assert.ok(result, "locked source node missing");
    return result;
  },
  named = (source, name) =>
    find(
      source,
      (node) =>
        (ts.isFunctionDeclaration(node) ||
          ts.isVariableDeclaration(node) ||
          ts.isPropertyDeclaration(node) ||
          ts.isMethodDeclaration(node)) &&
        node.name?.getText(source) === name,
    ),
  print = (node, source) => printer.printNode(ts.EmitHint.Unspecified, node, source),
  definition = (source, name, exported = false) => {
    const node = named(source, name);
    if (ts.isFunctionDeclaration(node))
      return `${exported ? "export " : ""}${print(node, source)
        .replace(/^export\s+/, "")
        .replace(/^default\s+/, "")}\n`;
    return `${exported ? "export " : ""}${node.parent.flags & ts.NodeFlags.Let ? "let" : "const"} ${print(node, source)};\n`;
  },
  body = (node, source) => print(node, source).slice(1, -1);
const [
  upload,
  dragger,
  list,
  item,
  utils,
  ajax,
  rcUpload,
  request,
  accept,
  uid,
  traverse,
  is,
  rcIs,
  fallback,
  semantic,
  motion,
  omit,
  locale,
  cssMotion,
] = await Promise.all([
  read(antd, "es/upload/Upload.js"),
  read(antd, "es/upload/Dragger.js"),
  read(antd, "es/upload/UploadList/index.js"),
  read(antd, "es/upload/UploadList/ListItem.js"),
  read(antd, "es/upload/utils.js"),
  read(rc, "es/AjaxUploader.js"),
  read(rc, "es/Upload.js"),
  read(rc, "es/request.js"),
  read(rc, "es/attr-accept.js"),
  read(rc, "es/uid.js"),
  read(rc, "es/traverseFileTree.js"),
  read(antd, "es/_util/is.js"),
  read(util, "es/is.js"),
  read(antd, "es/_util/fallbackProp.js"),
  read(antd, "es/_util/hooks/useMergeSemantic/index.js"),
  read(antd, "es/_util/motion.js"),
  read(util, "es/omit.js"),
  read(antd, "es/locale/en_US.js"),
  read(rcMotion, "es/CSSMotion.js"),
]);
function transform(node, source, { owner = false, capture = [] } = {}) {
  const result = ts.transform(node, [
    (ctx) => {
      const visit = (value) => {
        if (owner && value.kind === ts.SyntaxKind.ThisKeyword)
          return ts.factory.createIdentifier("owner");
        if (
          ts.isIfStatement(value) &&
          value.expression.getText(source).includes("process.env.NODE_ENV")
        )
          return undefined;
        if (value !== node && ts.isFunctionLike(value) && !owner) return value;
        if (capture.length && ts.isReturnStatement(value) && value.expression)
          return ts.factory.createReturnStatement(
            ts.factory.createObjectLiteralExpression(
              [
                ts.factory.createPropertyAssignment("element", value.expression),
                ...capture.map((name) =>
                  typeof name === "string"
                    ? ts.factory.createShorthandPropertyAssignment(name)
                    : name,
                ),
              ],
              true,
            ),
          );
        return ts.visitEachChild(value, visit, ctx);
      };
      return (value) => ts.visitNode(value, visit);
    },
  ]);
  return result.transformed[0];
}
let code = `import {clsx} from "clsx";
import pickAttrs from "@rc-component/util/es/pickAttrs.js";
import {mergeClassNames,mergeStyles,resolveStyleOrClass} from "../message/native_gen.mjs";
import {evaluateExpression,validateExpression} from "../../internal/browser/shared/expression.ts";
const _toConsumableArray=value=>[...value],flushSync=callback=>callback();
export const node=(type,props,...children)=>({__uploadNode:true,type,props:{...props,...(children.length?{children:children.length===1?children[0]:children}:{})}});
const isNode=value=>!!value&&typeof value==="object"&&value.__uploadNode===true;
const React={createElement:node,Fragment:"Fragment",isValidElement:isNode,useMemo:callback=>callback(),useEffect:()=>{},useRef:value=>({current:value}),useImperativeHandle:()=>{}};
const cloneElement=(element,patch)=>isNode(element)?{...element,props:{...element.props,...(typeof patch==="function"?patch(element.props):patch)}}:element;
const RcUpload="RcUpload",Upload="Upload",UploadList="UploadList",ListItem="ListItem",CSSMotion="CSSMotion",CSSMotionList="CSSMotionList",Button="Button",Progress="Progress",Tooltip="Tooltip";
`;
for (const name of ["isFunction", "isString", "isPlainObject", "isTransitionEvent"])
  code += definition(is, name);
for (const name of ["isNonNullable", "isReactRenderable"]) code += definition(rcIs, name);
code += definition(ajax, "_extends");
code += definition(fallback, "fallbackProp");
code += definition(omit, "omit");
for (const name of [
  "useSemanticClassNames",
  "useSemanticStyles",
  "useSemanticRootStyle",
  "useMergeSemantic",
])
  code += definition(semantic, name);
code += `const fillObjectBySchema=()=>{throw Error("upload: unexpected nested semantic schema")};\n`;
for (const name of [
  "getCollapsedHeight",
  "getRealHeight",
  "getCurrentHeight",
  "skipOpacityTransition",
  "initCollapseMotion",
])
  code += definition(motion, name);
code += `const defaultPrefixCls="ant";\n`;
for (const name of ["file2Obj", "updateFileList", "getFileItem", "removeFileItem", "isImageUrl"])
  code += definition(utils, name, true);
for (const name of ["extname", "isImageFileType", "imageExtensions", "MEASURE_SIZE"])
  code += definition(utils, name);
const previewReplacements = new Map([
    ["document.createElement('canvas')", "host.createCanvas()"],
    ["new Image()", "host.createImage()"],
    ["new FileReader()", "host.createReader()"],
    ["window.URL.createObjectURL(file)", "host.createObjectURL(file)"],
    ["window.URL.revokeObjectURL(img.src)", "host.revokeObjectURL(img.src)"],
  ]),
  previewHits = new Map(),
  previewTransform = ts.transform(named(utils, "previewImage"), [
    (ctx) => {
      const visit = (node) => {
        const text = node.getText(utils),
          replacement = previewReplacements.get(text);
        if (replacement) {
          previewHits.set(text, (previewHits.get(text) ?? 0) + 1);
          return ts.factory.createCallExpression(
            ts.factory.createPropertyAccessExpression(
              ts.factory.createIdentifier("host"),
              replacement.slice(5, replacement.indexOf("(")),
            ),
            undefined,
            text.startsWith("window.URL.") ? node.arguments : [],
          );
        }
        if (
          ts.isBinaryExpression(node) &&
          node.left.getText(utils) === "canvas.style.cssText" &&
          node.operatorToken.kind === ts.SyntaxKind.EqualsToken
        ) {
          previewHits.set("style", (previewHits.get("style") ?? 0) + 1);
          return ts.factory.createCallExpression(
            ts.factory.createIdentifier("styleCanvas"),
            undefined,
            [ts.factory.createIdentifier("canvas"), node.right],
          );
        }
        return ts.visitEachChild(node, visit, ctx);
      };
      return (node) => ts.visitNode(node, visit);
    },
  ]).transformed[0];
for (const [key, count] of [
  ...[...previewReplacements.keys()].map((key) => [
    key,
    ["new FileReader()", "window.URL.revokeObjectURL(img.src)"].includes(key) ? 2 : 1,
  ]),
  ["style", 1],
])
  assert.equal(previewHits.get(key), count, `locked preview capability missing: ${key}`);
code += print(previewTransform, utils)
  .replace(
    "export function previewImage(file)",
    "export function nativePreviewImage(file,styleCanvas,host)",
  )
  .replace(
    "return new Promise",
    'if(typeof styleCanvas!=="function"||!host||["createCanvas","createImage","createReader","createObjectURL","revokeObjectURL"].some(key=>typeof host[key]!=="function"))throw Error("upload: preview platform capabilities required");return new Promise',
  );
code += "\nconst previewImage=nativePreviewImage;\n";
const thumbnailEffect = find(
  list,
  (node) =>
    ts.isCallExpression(node) &&
    node.expression.getText(list) === "React.useEffect" &&
    node.arguments[0].getText(list).includes("file.thumbUrl = ''"),
);
let thumbnailPromiseCount = 0;
const observedThumbnailEffect = ts.transform(thumbnailEffect.arguments[0], [
  (ctx) => {
    const visit = (value) => {
      if (
        ts.isCallExpression(value) &&
        ts.isPropertyAccessExpression(value.expression) &&
        value.expression.name.text === "then" &&
        ts.isCallExpression(value.expression.expression) &&
        value.expression.expression.expression.getText(list) === "previewFile"
      ) {
        thumbnailPromiseCount++;
        const call = value.expression.expression,
          preview = ts.factory.updateCallExpression(call, call.expression, call.typeArguments, [
            ...call.arguments,
            ts.factory.createIdentifier("file"),
          ]),
          chain = ts.factory.updateCallExpression(
            value,
            ts.factory.updatePropertyAccessExpression(
              value.expression,
              preview,
              value.expression.name,
            ),
            value.typeArguments,
            value.arguments,
          );
        return ts.factory.createCallExpression(
          ts.factory.createIdentifier("observeThumbnail"),
          undefined,
          [chain, ts.factory.createIdentifier("file")],
        );
      }
      return ts.visitEachChild(value, visit, ctx);
    };
    return (value) => ts.visitNode(value, visit);
  },
]).transformed[0];
assert.equal(thumbnailPromiseCount, 1, "locked thumbnail Promise missing");
code += `export function nativePreviewThumbnails(listType,items,previewFile,onUpdate,onError){const forceUpdate=onUpdate,observeThumbnail=(promise,file)=>{if(onError)promise?.catch(error=>onError(error,file))};const effect=${print(observedThumbnailEffect, list)};effect()}\n`;
const actionClick = find(
  named(list, "actionIconRender").initializer,
  (value) => ts.isPropertyAssignment(value) && value.name.getText(list) === "onClick",
).initializer;
code += `export function nativeActionClick(customIcon,event,callback){const run=${print(actionClick, list)};return run(event)}\n`;
code += definition(upload, "LIST_IGNORE", true);
for (const name of [
  "FileOutlined",
  "LoadingOutlined",
  "PaperClipOutlined",
  "PictureOutlined",
  "DeleteOutlined",
  "DownloadOutlined",
  "EyeOutlined",
])
  code += `const ${name}=${JSON.stringify(name)};\n`;
const nativeLocale = find(
  locale,
  (n) => ts.isPropertyAssignment(n) && n.name.getText(locale) === "Upload",
).initializer;
code += `export const DEFAULT_LOCALE=${print(nativeLocale, locale)};const defaultLocale={Upload:DEFAULT_LOCALE};\n`;
for (const name of ["getError", "getBody"]) code += definition(request, name);
code += definition(request, "upload").replace("function upload(", "export function nativeRequest(");
code += definition(uid, "now") + definition(uid, "index");
code += definition(uid, "uid").replace("function uid(", "export function nativeUid(");
code += definition(traverse, "traverseFileTree");
const acceptArrow = find(accept, (n) => ts.isExportAssignment(n)).expression;
code += `export function nativeAccept(file,acceptedFiles,onWarning){const warning=(valid,message)=>{if(!valid)onWarning?.(message)};const accept=${print(acceptArrow, accept)};return accept(file,acceptedFiles)}\n`;
code += definition(rcUpload, "empty");
const uploadFiles = named(ajax, "uploadFiles").initializer,
  uploadFilesBody = uploadFiles.body,
  uploadFilesFinal = uploadFilesBody.statements.at(-1);
assert.ok(ts.isBlock(uploadFilesBody) && ts.isExpressionStatement(uploadFilesFinal));
assert.equal(uploadFilesFinal.expression.expression.getText(ajax), "Promise.all(postFiles).then");
const awaitedUploadFiles = ts.factory.updateArrowFunction(
  uploadFiles,
  uploadFiles.modifiers,
  uploadFiles.typeParameters,
  uploadFiles.parameters,
  uploadFiles.type,
  uploadFiles.equalsGreaterThanToken,
  ts.factory.updateBlock(uploadFilesBody, [
    ...uploadFilesBody.statements.slice(0, -1),
    ts.factory.createReturnStatement(uploadFilesFinal.expression),
  ]),
);
const nativeMethod = (name) => {
  const method = named(ajax, name);
  assert.ok(ts.isMethodDeclaration(method));
  const callback = ts.factory.createArrowFunction(
    undefined,
    undefined,
    method.parameters,
    undefined,
    undefined,
    method.body,
  );
  return print(transform(callback, ajax, { owner: true }), ajax);
};
code += `const RC_DEFAULTS=${print(named(rcUpload, "defaultProps").initializer, rcUpload)};
export function nativeRcProps(props={}){const result={...props};for(const [key,value]of Object.entries(RC_DEFAULTS))if(result[key]===undefined)result[key]=value;return result}
export function nativeFilterFile(props,file,force=false,onWarning){const owner={props},attrAccept=(current,accepted)=>nativeAccept(current,accepted,onWarning);const run=${print(transform(named(ajax, "filterFile").initializer, ajax, { owner: true }), ajax)};return run(file,force)}
export function nativeSelectFiles(props,files){let selected=[],reset=false;const owner={props,filterFile:file=>nativeFilterFile(props,file),uploadFiles:files=>{selected=files},reset:()=>{reset=true}};const run=${print(transform(named(ajax, "onChange").initializer, ajax, { owner: true }), ajax)};run({target:{files}});return {files:selected,reset}}
export async function nativeTransferFiles(props,dataTransfer,existFileCallback){let selected=[];const owner={props,filterFile:(file,force)=>nativeFilterFile(props,file,force),uploadFiles:files=>{selected=files}};const run=${print(transform(named(ajax, "onDataTransferFiles").initializer, ajax, { owner: true }), ajax)};await run(dataTransfer,existFileCallback);return selected}
export async function nativePaste(props,event){let selected=[];const owner={props,onDataTransferFiles:async(dataTransfer,existFileCallback)=>{selected=await nativeTransferFiles(props,dataTransfer,existFileCallback)}};const run=${print(transform(named(ajax, "onFilePaste").initializer, ajax, { owner: true }), ajax)};await run(event);return selected}
export async function nativeProcessFile(props,file,fileList){const owner={props};const run=${print(transform(named(ajax, "processFile").initializer, ajax, { owner: true }), ajax)};return run(file,fileList)}
export function nativeProcessFiles(props,files){const results=[];let ordinal=0;const getUid=nativeUid,owner={props:{...props,onBatchStart:()=>{}},processFile:(file,fileList)=>{const index=ordinal++;return nativeProcessFile(owner.props,file,fileList).then(result=>{results[index]=result;return result})},post:()=>{}};const run=${print(transform(awaitedUploadFiles, ajax, { owner: true }), ajax)};return run(files).then(()=>results)}
export function nativePost(props,processed,reqs,mounted=true){const owner={props:nativeRcProps(props),reqs,_isMounted:mounted},defaultRequest=nativeRequest;const run=${nativeMethod("post")};run(processed)}
export function nativeAbort(reqs,uid){const owner={reqs};const run=${nativeMethod("abort")};run(uid)}
export async function nativeBeforeUpload(file,fileList,beforeUpload){const props={beforeUpload};const run=${print(named(upload, "mergedBeforeUpload").initializer, upload)};return run(file,fileList)}
`;
code += `function snapshotFile(file){if(file===null||typeof file!=="object")return file;const prototype=Object.getPrototypeOf(file);return prototype===Object.prototype||prototype===null?{...file}:file}
export function nativeChange(file,changedFileList,maxCount,event){let fileList=changedFileList;const changes=[],effects=[];const setMergedFileList=next=>{fileList=next},onChange=info=>{const snapshot={...info,file:snapshotFile(info.file),fileList:info.fileList.map(snapshotFile)};changes.push(snapshot);effects.push({type:"change",info:snapshot})};const run=${print(named(upload, "onInternalChange").initializer, upload)};run(file,changedFileList,event);return {fileList,changes,effects}}
function collector(current,maxCount){const result={fileList:current,changes:[],effects:[]};return {result,change:(file,list,event)=>{const next=nativeChange(file,list,maxCount,event);result.fileList=next.fileList;result.changes.push(...next.changes);result.effects.push(...next.effects)}}}
`;
for (const [name, args, call] of [
  ["onBatchStart", "batchFileInfoList,maxCount", "batchFileInfoList"],
  ["onSuccess", "response,file,xhr,maxCount", "response,file,xhr"],
  ["onProgress", "event,file,maxCount", "event,file"],
  ["onError", "error,response,file,maxCount", "error,response,file"],
]) {
  const exported = {
    onBatchStart: "nativeBatch",
    onSuccess: "nativeSuccess",
    onProgress: "nativeProgress",
    onError: "nativeError",
  }[name];
  code += `export function ${exported}(current,${args}){const mergedFileList=current,record=collector(current,maxCount),onInternalChange=record.change;const run=${print(named(upload, name).initializer, upload)};run(${call});return record.result}\n`;
}
const removeThen = find(
  named(upload, "handleRemove").initializer,
  (n) =>
    ts.isCallExpression(n) &&
    ts.isPropertyAccessExpression(n.expression) &&
    n.expression.name.text === "then",
).arguments[0];
code += `export function nativeRemove(current,file,resolved,maxCount){const record=collector(current,maxCount),onInternalChange=record.change,getMergedFileList=()=>current;let currentFile;const uploadRef={current:{abort:file=>record.result.effects.push({type:"abort",file})}};const run=${print(removeThen, upload)};run(resolved);return record.result}\n`;
const sourceListFactory = named(upload, "renderUploadList").initializer;
assert.ok(ts.isIfStatement(sourceListFactory.body.statements[0]));
const listFactory = ts.factory.updateArrowFunction(
  sourceListFactory,
  sourceListFactory.modifiers,
  sourceListFactory.typeParameters,
  sourceListFactory.parameters,
  sourceListFactory.type,
  sourceListFactory.equalsGreaterThanToken,
  ts.factory.updateBlock(sourceListFactory.body, sourceListFactory.body.statements.slice(1)),
);
const removePrototype = named(item, "removeIcon").initializer;
assert.ok(ts.isConditionalExpression(removePrototype));
const downloadPrototype = named(item, "downloadIcon").initializer;
assert.ok(ts.isConditionalExpression(downloadPrototype));
const motionCallback = named(cssMotion, "CSSMotion").initializer.arguments[0],
  stableMotion = find(
    motionCallback,
    (node) =>
      ts.isIfStatement(node) && node.expression.getText(cssMotion) === "status === STATUS_NONE",
  );
code += `function stableMotionChild(element){const props=element.props;${print(motionCallback.body.statements[0], cssMotion)}const mergedProps={...eventProps,visible},mergedVisible=visible,renderedRef={current:visible},nodeRef={current:null};let motionChildren;${body(stableMotion.thenStatement, cssMotion)}return motionChildren}\n`;
const rootCapture = [
    "mergedFileList",
    "mergedDisabled",
    "mergedProps",
    "rcUploadProps",
    "prefixCls",
    ts.factory.createPropertyAssignment(
      "listPrototype",
      ts.factory.createCallExpression(
        ts.factory.createParenthesizedExpression(listFactory),
        undefined,
        [],
      ),
    ),
  ],
  itemCapture = [
    "mergedStatus",
    "showProgress",
    "iconNode",
    "icon",
    "removeIcon",
    "downloadIcon",
    "previewIcon",
    "downloadOrDelete",
    "pictureCardActions",
    "fileName",
    "extra",
    "dom",
    "message",
    "progressProps",
    ...[
      ["removeButtonPrototype", removePrototype],
      ["downloadButtonPrototype", downloadPrototype],
    ].map(([name, value]) =>
      ts.factory.createPropertyAssignment(
        name,
        ts.factory.createConditionalExpression(
          ts.factory.createIdentifier("preparingPrototype"),
          undefined,
          value.whenTrue,
          undefined,
          ts.factory.createNull(),
        ),
      ),
    ),
  ];
code += `function clean(value){if(Array.isArray(value))return value.map(clean);if(!isNode(value))return value;const props=value.type===CSSMotion&&typeof value.props.children==="function"?{...value.props,children:value.props.children({className:"",style:undefined})}:value.props;return {...value,props:cleanProps(props)}}
function cleanProps(props){return Object.fromEntries(Object.entries(props).filter(([key,value])=>typeof value!=="function"&&key!=="ref"&&key!=="key"&&!/^on[A-Z]/.test(key)&&!["beforeUpload","customRequest","previewFile","iconRender","itemRender","isImageUrl","actionIconRender","getPopupContainer"].includes(key)).map(([key,value])=>[key,key==="showUploadList"&&value&&typeof value==="object"?cleanProps(value):clean(value)]))}
function flatten(element){const props=cleanProps(element.props);delete props.children;return {tag:element.type,...props,styleOrder:Object.keys(props.style??{})}}
function children(element){return Array.isArray(element.props.children)?element.props.children:[element.props.children]}
function findNodes(element,type,result=[]){if(Array.isArray(element)){for(const child of element)findNodes(child,type,result)}else if(isNode(element)){if(element.type===type)result.push(element);findNodes(element.props.children,type,result);if(element.type===UploadList)findNodes(element.props.appendAction,type,result)}return result}
export function nativePrepare(input={},context={}){
 const getPrefixCls=(name,custom)=>custom|| (name?context.prefixCls??"ant-upload":context.rootPrefixCls??"ant");
 const ConfigContext={},DisabledContext={};
 let itemFile,preparingPrototype=false;
 const roleNames=["extra","icon","previewIcon","removeIcon","downloadIcon","item"],roles=input.contentRoles??[];
 if(!Array.isArray(roles)||roles.some(role=>!roleNames.includes(role))||new Set(roles).size!==roles.length)throw Error("upload: invalid content roles");
 const renderCalls=[],pendingContents=[],pendingKeys=new Set();
 const content=(file,role)=>{if(typeof file.uid!=="string")throw Error("upload: content requires file uid");const uid=file.uid;renderCalls.push({uid,role});const values=context.contents&&Object.hasOwn(context.contents,uid)?context.contents[uid]:undefined;if(!values||!Object.hasOwn(values,role)){const key=JSON.stringify([uid,role]);if(!pendingKeys.has(key)){pendingKeys.add(key);pendingContents.push({uid,role})}return node("AntgoUploadPending",{uid,role})}const value=values[role];if(value===undefined||value===null||["boolean","string","number"].includes(typeof value))return value;if(isNode(value)&&value.type==="AntgoUploadContent"&&typeof value.props?.source==="string"&&value.props.role===role)return node(value.type,value.props);throw Error("upload: invalid prepared content result")};
 const preparedInput={...input},listInput=input.showUploadList&&typeof input.showUploadList==="object"?{...input.showUploadList}:{};
 if(input.isImageUrlResolve!==undefined){validateExpression(input.isImageUrlResolve,false);preparedInput.isImageUrl=file=>evaluateExpression(input.isImageUrlResolve,{value:file})}
 for(const role of ["extra","previewIcon","removeIcon","downloadIcon"])if(roles.includes(role))listInput[role]=file=>content(file,role);
 for(const name of ["showRemoveIcon","showPreviewIcon","showDownloadIcon"]){const expression=input[name+"Resolve"];if(expression!==undefined){validateExpression(expression,false);listInput[name]=file=>evaluateExpression(expression,{value:file})}}
 if(input.showUploadList!==false&&(roles.some(role=>["extra","previewIcon","removeIcon","downloadIcon"].includes(role))||["showRemoveIconResolve","showPreviewIconResolve","showDownloadIconResolve"].some(name=>input[name]!==undefined)))preparedInput.showUploadList=listInput;
 if(roles.includes("icon"))preparedInput.iconRender=file=>content(file,"icon");
 const React={...globalReact,useContext:target=>target===DisabledContext?(context.disabled??false):{getPrefixCls},useState:initial=>[itemFile&&context.itemStatus&&Object.hasOwn(context.itemStatus,itemFile.uid)?context.itemStatus[itemFile.uid]:initial==="drop"?(context.dragState??initial):initial,()=>{}]};
 const useControlledState=(initial,controlled)=>[Object.hasOwn(context,"fileList")?context.fileList:controlled===undefined?initial:controlled,()=>{}],useEvent=callback=>callback;
 const useComponentConfig=()=>({getPrefixCls,direction:context.direction,...context.component});
 const useStyle=()=>[context.hashClass??"",context.cssVarClass??""];
 const useLocale=()=>[{...DEFAULT_LOCALE,...context.locale}];
 const useForceUpdate=()=>[0,()=>{}],useDelayState=()=>[typeof context.showProgress==="object"?!!context.showProgress[itemFile.uid]:!!context.showProgress,()=>{}];
 const InternalUpload=${print(transform(named(upload, "InternalUpload").initializer, upload, { capture: rootCapture }), upload)};
 const Dragger=${print(named(dragger, "Dragger").initializer.arguments[0], dragger)};
 const InternalUploadList=${print(named(list, "InternalUploadList").initializer, list)};
 const Item=${print(transform(named(item, "ListItem").initializer.arguments[0], item, { capture: itemCapture }), item)};
 const renderInput=input.hasPreview===true&&typeof input.onPreview!=="function"?{...preparedInput,onPreview:()=>{}}:preparedInput;
 const props=context.dragger?Dragger(renderInput,{current:null}).props:renderInput;
 const state=InternalUpload(props,{current:null}),root=state.element;
 if(root.type!=="span")throw Error("upload: actual wrapper missing");
 const listNode=findNodes(root,UploadList)[0],triggerPlacement=isNode(listNode?.props.appendAction)?"list":"root";let trigger=triggerPlacement==="list"?listNode.props.appendAction:children(root)[0];const uploadNode=findNodes(root,RcUpload)[0];
 if(!uploadNode)throw Error("upload: actual rc input source missing");
 const rcProps=nativeRcProps(uploadNode.props),owner={props:rcProps,state:{uid:"ssr"},saveFileInput:()=>{},onChange:()=>{},onClick:()=>{},onKeyDown:()=>{},onFileDrop:()=>{},onFileDragOver:()=>{}};
 const render=function(){${body(named(ajax, "render").body, ajax)}};
 const rcNode=render.call(owner),inputNode=children(rcNode)[0];
 if(inputNode.type!=="input"||inputNode.props.type!=="file")throw Error("upload: actual file input projection missing");
 let listPlan={enabled:false,appendAction:null},items=[],prototypeRemoveButtonProps=null,prototypeDownloadButtonProps=null,prototypeProgressProps=null;
 const preparedList=listNode??state.listPrototype;
 if(preparedList){
 const renderedList=InternalUploadList(preparedList.props,{current:null}),motion=children(renderedList)[0];
 if(renderedList.type!=="div"||motion.type!==CSSMotionList)throw Error("upload: actual list projection missing");
 const appendAction=children(renderedList)[1];
 if(isNode(appendAction)&&(appendAction.type!==CSSMotion||appendAction.props.forceRender!==true))throw Error("upload: actual append action motion missing");
 const appendChild=isNode(appendAction)?stableMotionChild(appendAction):null;
 if(triggerPlacement==="list"){if(!isNode(appendChild)||appendChild.type!==trigger.type)throw Error("upload: original append action trigger missing");trigger=appendChild}
 listPlan={enabled:!!listNode,...flatten(renderedList),motionName:motion.props.motionName,motionDeadline:motion.props.motionDeadline,motionAppear:motion.props.motionAppear,appendAction:isNode(appendAction)?{...appendAction,props:{...cleanProps(appendAction.props),children:clean(appendChild)}}:null};
 const prototypeFile={uid:"__upload-prototype",name:"",status:"uploading",percent:0};itemFile=prototypeFile;preparingPrototype=true;
 const prototypeList=InternalUploadList({...preparedList.props,isImageUrl:undefined,iconRender:undefined,removeIcon:undefined,downloadIcon:undefined,previewIcon:undefined,extra:undefined,itemRender:undefined,showRemoveIcon:true,showDownloadIcon:true,showPreviewIcon:true},{current:null}),prototypeMotion=children(prototypeList)[0];
 const prototypeNode=prototypeMotion.props.children({key:prototypeFile.uid,file:prototypeFile,className:"",style:undefined}),prototypeRow=Item(prototypeNode.props,{current:null});preparingPrototype=false;
 prototypeRemoveButtonProps=cleanProps(prototypeRow.removeButtonPrototype.props);
 prototypeDownloadButtonProps=cleanProps(prototypeRow.downloadButtonPrototype.props);
 prototypeProgressProps=nativeProgressProps(prototypeFile,prototypeRow.progressProps);
 for(const file of listNode?.props.items??[]){
 itemFile=file;
 const itemNode=motion.props.children({key:file.uid,file,className:"",style:undefined}),row=Item(itemNode.props,{current:null});
 const progressProps=nativeProgressProps(file,row.progressProps),progressMotion=findNodes(row.dom,CSSMotion)[0];
 const actions=row.pictureCardActions||row.downloadOrDelete||null,actionNodes=actions?children(actions).filter(isNode):[],actionOrder=actionNodes.map(action=>{if(action===row.previewIcon)return "preview";if(action===row.downloadIcon)return "download";if(action===row.removeIcon)return "remove";throw Error("upload: unknown original action")});
 const previewLink=actionNodes.includes(row.previewIcon)?{...flatten(row.previewIcon),children:clean(row.previewIcon.props.children)}:null,itemContent=roles.includes("item")?{itemContent:clean(content(file,"item"))}:{};
 items.push({file,uid:file.uid,status:row.mergedStatus,icon:clean(row.icon),iconName:isNode(row.iconNode)?row.iconNode.type:undefined,displayName:file.name,nameProps:flatten(row.fileName),extra:clean(row.extra),...itemContent,linkAttrs:row.fileName.type==="a"?flatten(row.fileName):undefined,actions:actions?flatten(actions):null,actionOrder,previewLink,rootClass:row.element.props.className,rootStyle:row.element.props.style,className:row.dom.props.className,style:row.dom.props.style,styleOrder:Object.keys(row.dom.props.style??{}),tooltipTitle:row.element.props.children.type===Tooltip?row.message:undefined,removeButtonProps:row.removeIcon?cleanProps(row.removeIcon.props):null,downloadButtonProps:row.downloadIcon?cleanProps(row.downloadIcon.props):null,progressProps,showProgress:!!progressMotion&&!!progressMotion.props.visible&&!!progressProps,structure:clean(row.element)});
 }
 }
 const {children:rcChildren,...rcAttrs}=cleanProps(rcNode.props);
 const dragContainer=props.type==="drag"?children(rcNode)[1]:undefined;
 if(props.type==="drag"&&(!isNode(dragContainer)||dragContainer.type!=="div"||dragContainer.props.className!==state.prefixCls+"-drag-container"))throw Error("upload: actual Dragger content container missing");
 const semanticProps=cleanProps(state.mergedProps);
 return {fileList:state.mergedFileList,disabled:state.mergedDisabled,listType:state.mergedProps.listType,semanticProps,root:flatten(root),trigger:flatten(trigger),triggerPlacement,rc:{tag:rcNode.type,...rcAttrs,disabled:rcProps.disabled,hasControlInside:rcProps.hasControlInside,openFileDialogOnClick:rcProps.openFileDialogOnClick,multiple:rcProps.multiple,directory:rcProps.directory,pastable:rcProps.pastable,capture:rcProps.capture,accept:rcProps.accept,action:rcProps.action,data:rcProps.data,name:rcProps.name,method:rcProps.method||"post",headers:rcProps.headers,withCredentials:rcProps.withCredentials},inputProps:cleanProps(inputNode.props),list:listPlan,items,renderCalls,pendingContents,prototypeRemoveButtonProps,prototypeDownloadButtonProps,prototypeProgressProps,dragContainer:clean(dragContainer)};
}
const globalReact=React;
`;
const progress = named(item, "loadingProgress").initializer;
code += `export function nativeProgressProps(file,progressProps){const value=${print(progress, item)};return value?cleanProps(value.props):null}\n`;
const statusEffect = find(
  item,
  (n) =>
    ts.isCallExpression(n) &&
    n.expression.getText(item) === "React.useEffect" &&
    n.arguments[0].getText(item).includes("status !== 'removed'"),
);
code += `export function nativeItemStatus(previous,status){let result=previous;const setMergedStatus=value=>{result=value};const effect=${print(statusEffect.arguments[0], item)};effect();return result}\n`;
const license = `// Code generated by tools/web/upload-source.mjs. DO NOT EDIT.
// biome-ignore-all lint: Preserve locked antd 6.7.4 / rc-upload 1.1.1 source semantics.
/* antd 6.7.4
${(await readFile(path.join(antd, "LICENSE"), "utf8")).trimEnd()} */
/* @rc-component/upload 1.1.1
${(await readFile(path.join(rc, "LICENSE"), "utf8")).replace(/[ \t]+$/gm, "").trimEnd()} */
/* @rc-component/motion 1.4.0
${(await readFile(path.join(rcMotion, "LICENSE.md"), "utf8")).replace(/[ \t]+$/gm, "").trimEnd()} */
`;
const result = await build({
  absWorkingDir: root,
  nodePaths: [path.join(root, "tools/web/node_modules")],
  preserveSymlinks: true,
  stdin: {
    contents: code,
    resolveDir: path.join(root, "components/upload"),
    sourcefile: "upload-rules.js",
  },
  external: ["../message/native_gen.mjs"],
  bundle: true,
  format: "esm",
  target: "es2020",
  legalComments: "inline",
  write: false,
});
const target = path.join(root, "components/upload");
await mkdir(target, { recursive: true });
const output = path.join(target, "native_gen.mjs");
await writeFile(
  output,
  `${`${license}${result.outputFiles[0].text}`.replace(/[ \t]+$/gm, "").trimEnd()}\n`,
);
const dts = `export type RawConfig=Record<string,unknown>;
export interface FileLike {uid?:string;name?:string;status?:string;percent?:number;size?:number;type?:string;lastModified?:number;lastModifiedDate?:unknown;originFileObj?:unknown;response?:unknown;error?:unknown;xhr?:unknown;url?:string;thumbUrl?:string;linkProps?:unknown;crossOrigin?:string;}
export interface BatchItem {file:FileLike;parsedFile:unknown;}
export interface Change {file:FileLike;fileList:FileLike[];event?:unknown;}
export type Effect={type:"change";info:Change}|{type:"abort";file:FileLike};
export interface Result {fileList:FileLike[];changes:Change[];effects:Effect[];}
export interface NodePlan {__uploadNode:true;type:string;props:RawConfig;}
export type ContentRole="extra"|"icon"|"previewIcon"|"removeIcon"|"downloadIcon"|"item"|"progressFormat";
export interface ContentCall {uid:string;role:ContentRole;}
export interface Context {component?:RawConfig;disabled?:boolean;direction?:string;prefixCls?:string;rootPrefixCls?:string;hashClass?:string;cssVarClass?:string;locale?:RawConfig;fileList?:FileLike[];dragState?:string;dragger?:boolean;showProgress?:boolean|Record<string,boolean>;itemStatus?:Record<string,string|undefined>;contents?:Record<string,Partial<Record<ContentRole,unknown>>>;}
export interface ElementProps extends RawConfig {tag:string;className?:string;style?:RawConfig;styleOrder:string[];}
export interface ItemPlan {file:FileLike;uid:string;status:string|undefined;icon:NodePlan;iconName:string|undefined;displayName:string;nameProps:ElementProps;extra:unknown;itemContent?:unknown;linkAttrs:ElementProps|undefined;actions:ElementProps|null;actionOrder:("preview"|"download"|"remove")[];previewLink:ElementProps|null;rootClass:string;rootStyle:unknown;className:string;style:RawConfig|undefined;styleOrder:string[];tooltipTitle:unknown;removeButtonProps:RawConfig|null;downloadButtonProps:RawConfig|null;progressProps:RawConfig|null;showProgress:boolean;structure:NodePlan;}
export interface Plan {fileList:FileLike[];disabled:boolean;listType:string;semanticProps:RawConfig;root:ElementProps;trigger:ElementProps;triggerPlacement:"root"|"list";rc:RawConfig;inputProps:RawConfig;list:RawConfig;items:ItemPlan[];renderCalls:ContentCall[];pendingContents:ContentCall[];prototypeRemoveButtonProps:RawConfig|null;prototypeDownloadButtonProps:RawConfig|null;prototypeProgressProps:RawConfig|null;dragContainer:unknown;}
export interface PreviewHost {createCanvas():HTMLCanvasElement;createImage():HTMLImageElement;createReader():FileReader;createObjectURL(file:Blob):string;revokeObjectURL(url:string):void;}
export interface RequestOptions {action:string;method:string;filename:string;file:Blob|FileLike|string;data?:RawConfig;headers?:Record<string,string|null>;withCredentials?:boolean;onProgress?:(event:ProgressEvent&{percent?:number})=>void;onSuccess:(body:unknown,xhr?:XMLHttpRequest)=>void;onError:(error:unknown,body?:unknown)=>void;}
export interface RequestHandle {abort?():void;}
export type RequestTable=Record<string,RequestHandle|undefined>;
export interface ProcessedFile {origin:FileLike;parsedFile:FileLike|null;action:unknown;data:unknown;}
export type NativePostProps=RawConfig&{customRequest?:(options:RequestOptions,info:{defaultRequest:typeof nativeRequest})=>RequestHandle|void;onStart?:(file:FileLike)=>void;onProgress?:(event:ProgressEvent&{percent?:number},file:FileLike)=>void;onSuccess?:(body:unknown,file:FileLike,xhr?:XMLHttpRequest)=>void;onError?:(error:unknown,body:unknown,file:FileLike)=>void;};
export declare const LIST_IGNORE:string;
export declare const DEFAULT_LOCALE:RawConfig;
export declare function node(type:string,props?:RawConfig|null,...children:unknown[]):NodePlan;
export declare function nativePrepare(props?:RawConfig,context?:Context):Plan;
export declare function nativeActionClick(customIcon:unknown,event:unknown,callback:()=>void):void;
export declare function nativeRcProps(props?:RawConfig):RawConfig;
export declare function file2Obj(file:FileLike):FileLike;
export declare function updateFileList(file:FileLike,fileList:FileLike[]):FileLike[];
export declare function getFileItem(file:FileLike,fileList:FileLike[]):FileLike|undefined;
export declare function removeFileItem(file:FileLike,fileList:FileLike[]):FileLike[]|null;
export declare function isImageUrl(file:FileLike):boolean;
export declare function nativePreviewImage(file:Blob,styleCanvas:(canvas:HTMLCanvasElement,cssText:string)=>void,host:PreviewHost):Promise<string>;
export declare function nativePreviewThumbnails(listType:string,items:FileLike[],previewFile:((file:Blob,item:FileLike)=>Promise<string>)|undefined,onUpdate:()=>void,onError?:(error:unknown,item:FileLike)=>void):void;
export declare function nativeChange(file:FileLike,changedFileList:FileLike[],maxCount?:number,event?:unknown):Result;
export declare function nativeBatch(current:FileLike[],batch:BatchItem[],maxCount?:number):Result;
export declare function nativeSuccess(current:FileLike[],response:unknown,file:FileLike,xhr?:unknown,maxCount?:number):Result;
export declare function nativeProgress(current:FileLike[],event:{percent?:number},file:FileLike,maxCount?:number):Result;
export declare function nativeError(current:FileLike[],error:unknown,response:unknown,file:FileLike,maxCount?:number):Result;
export declare function nativeRemove(current:FileLike[],file:FileLike,resolved?:unknown,maxCount?:number):Result;
export declare function nativeBeforeUpload(file:FileLike,fileList:FileLike[],beforeUpload?:(file:FileLike,fileList:FileLike[])=>unknown):Promise<unknown>;
export declare function nativeProcessFile(props:RawConfig,file:FileLike,fileList:FileLike[]):Promise<{origin:FileLike;parsedFile:FileLike|null;action:unknown;data:unknown}>;
export declare function nativeProcessFiles(props:RawConfig,files:FileLike[]):Promise<{origin:FileLike;parsedFile:FileLike|null;action:unknown;data:unknown}[]>;
export declare function nativePost(props:NativePostProps,processed:ProcessedFile,reqs:RequestTable,mounted?:boolean):void;
export declare function nativeAbort(reqs:RequestTable,uid?:string|FileLike):void;
export declare function nativeUid():string;
export declare function nativeAccept(file:FileLike,acceptedFiles:unknown,onWarning?:(message:string)=>void):boolean;
export declare function nativeFilterFile(props:RawConfig,file:FileLike,force?:boolean,onWarning?:(message:string)=>void):boolean;
export declare function nativeSelectFiles(props:RawConfig,files:FileLike[]):{files:FileLike[];reset:boolean};
export declare function nativeTransferFiles(props:RawConfig,dataTransfer:RawConfig,existFileCallback?:()=>void):Promise<FileLike[]>;
export declare function nativePaste(props:RawConfig,event:{type:string;clipboardData:RawConfig|null;preventDefault():void}):Promise<FileLike[]>;
export declare function nativeRequest(options:RequestOptions):{abort():void};
export declare function nativeProgressProps(file:FileLike,progressProps?:RawConfig):RawConfig|null;
export declare function nativeItemStatus(previous:string|undefined,status:string|undefined):string|undefined;
`;
const declaration = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["format", "--stdin-file-path=components/upload/native_gen.ts"],
  { cwd: root, input: dts, encoding: "utf8" },
);
if (declaration.status !== 0) throw Error(declaration.stdout + declaration.stderr);
await writeFile(path.join(target, "native_gen.d.mts"), `${declaration.stdout.trimEnd()}\n`);
const formatted = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", output],
  { cwd: root, encoding: "utf8" },
);
if (formatted.status !== 0) throw Error(formatted.stdout + formatted.stderr);
console.log(
  "Upload: locked root/list/input plans, file transitions, accept, UID, process and native XHR generated",
);
