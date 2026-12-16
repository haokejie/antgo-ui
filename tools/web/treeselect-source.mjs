import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rc = path.dirname(require.resolve("@rc-component/tree-select/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json"));
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/tree-select/package.json").version, "1.16.1");
const read = async (base, file) =>
  ts.createSourceFile(
    file,
    await readFile(path.join(base, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
const files = {
  root: "TreeSelect.js",
  list: "OptionList.js",
  treeData: "hooks/useTreeData.js",
  entities: "hooks/useDataEntities.js",
  filter: "hooks/useFilterTreeData.js",
  checked: "hooks/useCheckedKeys.js",
  cache: "hooks/useCache.js",
  ref: "hooks/useRefFunc.js",
  search: "hooks/useSearchConfig.js",
  legacy: "utils/legacyUtil.js",
  value: "utils/valueUtil.js",
  strategy: "utils/strategyUtil.js",
};
const sources = Object.fromEntries(
  await Promise.all(
    Object.entries(files).map(async ([name, file]) => [name, await read(rc, `es/${file}`)]),
  ),
);
const control = await read(util, "es/hooks/useControlledState.js"),
  memo = await read(util, "es/hooks/useMemo.js");
const printer = ts.createPrinter(),
  print = (node, source) =>
    printer
      .printNode(ts.EmitHint.Unspecified, node, source)
      .replace(/\bexport\s+(?:default\s+)?(?=const|let|function)/g, "");
function find(source, predicate) {
  const found = [];
  const visit = (node) => {
    if (predicate(node)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.equal(found.length, 1, `locked TreeSelect source ${source.fileName}`);
  return found[0];
}
const named = (source, name) =>
  find(
    source,
    (node) =>
      (ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node)) &&
      node.name?.getText(source) === name,
  );
const slots = {},
  scopes = new Set();
const nested = [
  "useControlledState",
  "useTreeData",
  "useDataEntities",
  "useFilterTreeData",
  "useCheckedKeys",
  "useCache",
  "useRefFunc",
  "useSearchConfig",
  "useMemo",
];
function hooks(node, source, label) {
  const transform = ts.transform(node, [
    (context) => {
      const visit = (node) => {
        if (ts.isCallExpression(node)) {
          const text = node.expression.getText(source),
            kind = {
              "React.useState": "value",
              useState: "value",
              "React.useRef": "ref",
              useRef: "ref",
              "React.useEffect": "effect",
              useEffect: "effect",
              useLayoutEffect: "layout",
            }[text];
          if (kind) {
            const key = `${label}:${node.pos}`;
            let parent = node.parent;
            while (parent && !ts.isVariableDeclaration(parent)) parent = parent.parent;
            slots[key] = { kind, label: parent?.name.getText(source) || kind, source: label };
            return ts.factory.createCallExpression(
              ts.factory.createPropertyAccessExpression(ts.factory.createIdentifier("__h"), kind),
              undefined,
              [
                ts.factory.createStringLiteral(key),
                ...node.arguments.map((arg) => ts.visitNode(arg, visit)),
              ],
            );
          }
          if (nested.includes(text)) {
            const scope = `${label}:${node.pos}`;
            scopes.add(scope);
            return ts.factory.createCallExpression(
              ts.factory.createPropertyAccessExpression(
                ts.factory.createIdentifier("__h"),
                "scope",
              ),
              undefined,
              [
                ts.factory.createStringLiteral(scope),
                ts.factory.createArrowFunction(
                  undefined,
                  undefined,
                  [],
                  undefined,
                  ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
                  ts.factory.createCallExpression(
                    node.expression,
                    undefined,
                    node.arguments.map((arg) => ts.visitNode(arg, visit)),
                  ),
                ),
              ],
            );
          }
        }
        return ts.visitEachChild(node, visit, context);
      };
      return (node) => ts.visitNode(node, visit);
    },
  ]);
  const result = print(transform.transformed[0], source);
  transform.dispose();
  return result;
}
const declare = (source, name) =>
  `${ts.isVariableDeclaration(named(source, name)) ? "const " : ""}${print(named(source, name), source)};`;
function sourceFunction(source, name, output = name, extra = "") {
  let node;
  try {
    node = named(source, name);
    if (ts.isVariableDeclaration(node)) node = node.initializer;
    while (ts.isCallExpression(node)) node = node.arguments[0];
  } catch {
    node = find(source, ts.isExportAssignment).expression;
    while (ts.isParenthesizedExpression(node)) node = node.expression;
  }
  const args = node.parameters.map((node) => print(node, source)).join(",");
  if (!extra) return `const ${output}=${hooks(node, source, name)};\n`;
  const body = [...node.body.statements],
    ret = body.pop();
  assert.ok(ts.isReturnStatement(ret));
  return `function ${output}(${args}){${body
    .map((node) => {
      let value = hooks(node, source, name);
      if (
        name === "OptionList" &&
        ts.isIfStatement(node) &&
        node.expression.getText(source).includes("memoTreeData.length")
      )
        value = value.replace(/return ([\s\S]*);(?=\s*})/, `return {node:$1,${extra}};`);
      return value;
    })
    .join("\n")}return {node:${hooks(ret.expression, source, name)},${extra}};}\n`;
}
let code = `// Code generated by tools/web/treeselect-source.mjs. DO NOT EDIT.\n// biome-ignore-all lint: Preserve locked antd 6.6.7 / tree-select 1.16.1 source semantics.\n/* @rc-component/tree-select 1.16.1\n${await readFile(path.join(rc, "LICENSE"), "utf8")} */\n/* @rc-component/util ${require("@rc-component/util/package.json").version}\n${await readFile(path.join(util, "LICENSE"), "utf8")} */\nimport {conductCheck,convertDataToEntities} from '../tree/native_gen.mjs';\nimport {computedValue,readComputed} from '../../internal/browser/shared/computed';\n`;
code += `${declare(sources.root, "_extends")}\n${declare(sources.list, "HIDDEN_STYLE")}\n`;
for (const key of ["value", "strategy"])
  for (const node of sources[key].statements)
    if (!ts.isImportDeclaration(node)) code += `${print(node, sources[key])}\n`;
for (const name of ["fillLegacyProps", "fillAdditionalInfo"])
  code += `${declare(sources.legacy, name)}\n`;
code +=
  declare(sources.root, "isRawValue") +
  "\n" +
  declare(sources.treeData, "buildTreeStructure") +
  "\n";
code += `export {fillFieldNames,formatStrategyValues,isCheckDisabled,getAllKeys,toArray,SHOW_ALL,SHOW_PARENT,SHOW_CHILD,HIDDEN_STYLE as ARIA_LIVE_STYLE};
const process={env:{NODE_ENV:'production'}},warning=()=>{},useId=id=>id,useEvent=fn=>fn,convertChildrenToData=()=>{throw Error('treeselect: supply prepared treeData');},TreeNode='tree-node',BaseSelect='base-select',OptionList='option-list',Tree='actual-tree',TreeSelectContext={Provider:'tree-context'},LegacyContext={Provider:'legacy-context'},UnstableContext={Provider:'tree-unstable'},KeyCode={UP:38,DOWN:40,LEFT:37,RIGHT:39,ENTER:13,ESC:27};
const react={createElement(type,props,...children){const out={...props};delete out.key;if(children.length)out.children=children.length===1?children[0]:children;return {__treeselectNode:true,type,key:props?.key===undefined?null:String(props.key),props:out};},isValidElement:value=>!!value?.__treeselectNode};
const React=react;
function functions(__h,contexts,base){const React={...__h.React,useContext:context=>context===TreeSelectContext?contexts.tree:contexts.legacy},useState=React.useState,useLayoutEffect=React.useLayoutEffect,useBaseProps=()=>base;
${sourceFunction(control, "useControlledState")}${sourceFunction(memo, "useMemo")}
${[
  ["treeData", "useTreeData"],
  ["entities", "useDataEntities"],
  ["filter", "useFilterTreeData"],
  ["checked", "useCheckedKeys"],
  ["cache", "useCache"],
  ["ref", "useRefFunc"],
  ["search", "useSearchConfig"],
]
  .map(([key, name]) => sourceFunction(sources[key], name))
  .join("\n")}
${sourceFunction(sources.root, "TreeSelect", "RootSource", "rawValues,rawCheckedValues,rawHalfCheckedValues,rawLabeledValues,rawHalfLabeledValues,mergedFieldNames,mergedTreeData,filteredTreeData,mergedMaxCount,internalValue,mergedSearchValue")}
${sourceFunction(sources.list, "OptionList", "ListSource", "activeKey,disabledCache,memoTreeData,nodeDisabled,filterTreeNode,treeRef")}
return {RootSource,ListSource};}
`;
code += `
const slotInfo=${JSON.stringify(slots)},scopeNames=new Set(${JSON.stringify([...scopes])});
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
function encode(value,dep=false,depth=0){if(depth>64)throw Error('treeselect: state depth');if(value===undefined)return {t:'u'};if(typeof value==='number')return {t:'n',value:computedValue(value)};if(value===null||typeof value==='string'||typeof value==='boolean')return value;if(Array.isArray(value))return {t:'a',value:{length:value.length,items:Object.fromEntries(Object.keys(value).map(key=>[key,encode(value[key],dep,depth+1)]))}};if(value instanceof Map)return {t:'m',value:[...value].map(([key,item])=>[encode(key,dep,depth+1),encode(item,dep,depth+1)])};if(plain(value))return {t:'o',value:Object.entries(value).map(([key,v])=>[key,encode(v,dep,depth+1)])};if(dep&&typeof value==='function')return {t:'fn'};throw Error('treeselect: unsupported source state');}
function decode(value,budget={left:200000},depth=0){if(--budget.left<0||depth>64)throw Error('treeselect: state limit');if(value===null||typeof value==='string'||typeof value==='boolean')return value;if(!plain(value))throw Error('treeselect: invalid state value');const keys=Object.keys(value);if(value.t==='u'&&keys.length===1)return undefined;if(keys.length!==2||!Object.hasOwn(value,'value'))throw Error('treeselect: invalid marker');if(value.t==='n'){const result=readComputed(value.value);if(typeof result!=='number')throw Error('treeselect: invalid number');return result;}if(value.t==='a'&&plain(value.value)){const array=value.value;if(Object.keys(array).length!==2||!Number.isInteger(array.length)||array.length<0||array.length>200000||!plain(array.items))throw Error('treeselect: invalid array');const result=[];result.length=array.length;for(const [key,item]of Object.entries(array.items)){const index=Number(key);if(!Number.isInteger(index)||index<0||index>=array.length||String(index)!==key)throw Error('treeselect: invalid array index');result[index]=decode(item,budget,depth+1);}return result;}if(value.t==='m'&&Array.isArray(value.value)){const result=new Map();for(const pair of value.value){if(!Array.isArray(pair)||pair.length!==2)throw Error('treeselect: invalid Map');const key=decode(pair[0],budget,depth+1);if(result.has(key))throw Error('treeselect: duplicate Map key');result.set(key,decode(pair[1],budget,depth+1));}return result;}if(value.t==='o'&&Array.isArray(value.value)){const seen=new Set();return Object.fromEntries(value.value.map(pair=>{if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||seen.has(pair[0]))throw Error('treeselect: invalid object');seen.add(pair[0]);return [pair[0],decode(pair[1],budget,depth+1)];}));}throw Error('treeselect: invalid marker');}
const signature=value=>JSON.stringify(encode(value,true));
function host(memory,effects){let prefix='',dirty=false,pending=[];const used=new Set(),transient=new Map(),meta=memory.__effects||(memory.__effects={});const h={used,get dirty(){return dirty;},reset(){dirty=false;pending=[];used.clear();},scope(name,fn){const old=prefix;prefix+=name+'/';try{return fn();}finally{prefix=old;}},value(name,initial){const key=prefix+name;used.add(key);if(!Object.hasOwn(memory,key))memory[key]=typeof initial==='function'?initial():initial;return [memory[key],next=>{const value=typeof next==='function'?next(memory[key]):next;if(signature(value)!==signature(memory[key])){memory[key]=value;dirty=true;}}];},ref(name,initial){const key=prefix+name,info=slotInfo[name];if(info.source==='useRefFunc'||info.label==='treeRef'){if(!transient.has(key))transient.set(key,info.label==='treeRef'?{onKeyDown:event=>effects.push({type:'forwardTreeKeyDown',which:event.which,...Object.fromEntries(['key','shiftKey','ctrlKey','metaKey','altKey'].filter(key=>Object.hasOwn(event,key)).map(key=>[key,event[key]]))}),scrollTo:config=>effects.push({type:'scrollTo',config})}:initial);return {get current(){return transient.get(key);},set current(value){transient.set(key,value);}};}used.add(key);if(!Object.hasOwn(memory,key))memory[key]=initial;return {get current(){return memory[key];},set current(value){memory[key]=value;}};},effect(name,fn,deps){h.queue(name,fn,deps,false);},layout(name,fn,deps){h.queue(name,fn,deps,true);},queue(name,fn,deps,layout){const key=prefix+name,sig=signature(deps);used.add(key);if(deps===undefined||meta[key]?.signature!==sig)pending.push({key,fn,sig,layout,mount:meta[key]===undefined});},drain(){for(const item of pending.sort((a,b)=>Number(b.layout)-Number(a.layout))){meta[item.key]={signature:item.sig};item.fn(item.mount);}},prune(){for(const key of Object.keys(memory))if(!key.startsWith('__')&&!used.has(key))delete memory[key];for(const key of Object.keys(meta))if(!used.has(key))delete meta[key];}};h.React={...react,useMemo:fn=>fn(),useCallback:fn=>fn,useImperativeHandle(ref,fn){ref.current=fn();}};return h;}
`;
code += `
const nodes=(node,type,out=[])=>{if(Array.isArray(node))for(const child of node)nodes(child,type,out);else if(node&&typeof node==='object'){if(node.type===type)out.push(node);nodes(node.props?.children,type,out);}return out;};
function validate(spec){if(!plain(spec)||typeof spec.id!=='string'||!Array.isArray(spec.treeData)||typeof spec.open!=='boolean'||spec.optionListMounted!==undefined&&typeof spec.optionListMounted!=='boolean')throw Error('treeselect: invalid spec');}
function callback(type,effects){return (...args)=>effects.push({type,args});}
function render(memory,spec,h,effects){const flags=spec.callbacks||{},props={...spec};for(const [name,type]of [['onChange','change'],['onSelect','select'],['onDeselect','deselect'],['onSearch','search'],['onPopupVisibleChange','open'],['onTreeExpand','treeExpand'],['onTreeLoad','treeLoad'],['onPopupScroll','popupScroll'],['loadData','loadData']])props[name]=flags[type]?callback(type,effects):undefined;
const api=functions(h,{},{}),root=h.scope('root',()=>api.RootSource(props,{}));if(root.node.type!=='tree-context')throw Error('treeselect: expected Root context');const legacy=nodes(root.node,'legacy-context')[0],baseNode=nodes(root.node,'base-select')[0];if(!legacy||!baseNode)throw Error('treeselect: expected legacy context and BaseSelect');const base=baseNode.props,contexts={tree:root.node.props.value,legacy:legacy.props.value};
if(spec.optionListMounted!==undefined)memory.__listMounted=spec.optionListMounted;else if(spec.open)memory.__listMounted=true;if(memory.__listMounted===undefined)memory.__listMounted=false;
const view={root,base,contexts,ref:{current:null},list:null,tree:null};if(memory.__listMounted){const listAPI=functions(h,contexts,{...base,multiple:base.mode==='multiple',open:spec.open,toggleOpen:open=>effects.push({type:'toggleOpen',open})});view.list=h.scope('list',()=>listAPI.ListSource({},view.ref));const trees=nodes(view.list.node,'actual-tree');if(trees.length>1)throw Error('treeselect: duplicate source Tree');view.tree=trees[0]?.props||null;}return view;}
function execute(memory,spec,effects=[]){const h=host(memory,effects);for(let pass=0;pass<24;pass++){h.reset();const api=render(memory,spec,h,effects);h.prune();h.drain();if(!h.dirty)return api;}throw Error('treeselect: source effects did not settle');}
const output=memory=>({version:1,memory:Object.fromEntries(Object.entries(memory).map(([key,value])=>[key,encode(value)]))});
export function initial(spec){validate(spec);const memory={},effects=[];execute(memory,spec,effects);memory.__pendingEffects=effects;return output(memory);}
function validateSlot(key,effect=false){const parts=key.split('/'),name=parts.pop(),info=slotInfo[name];if(!info||!['root','list'].includes(parts[0])||parts.slice(1).some(part=>!scopeNames.has(part))||effect!==['effect','layout'].includes(info.kind))throw Error('treeselect: invalid hook slot');}
export function readState(raw,spec){validate(spec);if(!plain(raw)||Object.keys(raw).length!==2||raw.version!==1||!plain(raw.memory))throw Error('treeselect: invalid state envelope');const memory={},budget={left:200000};for(const [key,value]of Object.entries(raw.memory)){const item=decode(value,budget);if(key==='__listMounted'){if(typeof item!=='boolean')throw Error('treeselect: invalid list frontier');}else if(key==='__pendingEffects'){if(!Array.isArray(item))throw Error('treeselect: invalid pending effects');}else if(key==='__effects'){if(!plain(item))throw Error('treeselect: invalid effect frontier');for(const [key,value]of Object.entries(item)){validateSlot(key,true);if(!plain(value)||Object.keys(value).length!==1||typeof value.signature!=='string')throw Error('treeselect: invalid effect marker');}}else validateSlot(key);memory[key]=item;}if(!Object.hasOwn(memory,'__effects')||!Object.hasOwn(memory,'__listMounted')||!Object.hasOwn(memory,'__pendingEffects'))throw Error('treeselect: missing source frontier');return output(memory);}
const memoryFor=(state,spec)=>Object.fromEntries(Object.entries(readState(state,spec).memory).map(([key,value])=>[key,decode(value)]));
function present(api,memory,spec){const base=api.base,rawBaseSelect={displayValues:base.displayValues,mode:base.mode,searchValue:base.searchValue,showSearch:base.showSearch,autoClearSearchValue:base.autoClearSearchValue,popupMatchSelectWidth:base.popupMatchSelectWidth,popupStyle:base.popupStyle,notFoundContent:base.notFoundContent,emptyOptions:base.emptyOptions,open:spec.open,maxCount:base.maxCount};
let tree=null;if(api.tree){const props=Object.fromEntries(Object.entries(api.tree).filter(([key,value])=>key!=='ref'&&typeof value!=='function'));const filterMatches=[];function walk(data){for(const node of data){if(api.list.filterTreeNode(node))filterMatches.push(node[api.root.mergedFieldNames.value]);const children=node[api.root.mergedFieldNames.children];if(Array.isArray(children))walk(children);}}walk(api.tree.treeData);tree={props,handlers:Object.keys(api.tree).filter(key=>typeof api.tree[key]==='function'),loadDataEnabled:typeof api.tree.loadData==='function',filterMatches,nodeDisabledCache:[...api.list.disabledCache]};}
const renderContext={value:api.root.internalValue,searchValue:api.root.mergedSearchValue,open:spec.open,optionListMounted:memory.__listMounted};for(const [name,prop]of [['expanded','expandedKeys'],['loaded','loadedKeys']])if(api.tree&&Object.hasOwn(api.tree,prop))renderContext[name]=api.tree[prop];const live=nodes(api.list?.node,'span').find(node=>node.props['aria-live']==='assertive'),ariaLive=live?{style:live.props.style,content:live.props.children}:null;return {renderContext,ariaLive,encodedAriaLive:computedValue(ariaLive),baseSelect:rawBaseSelect,encodedBaseSelect:computedValue(rawBaseSelect),encodedDisplayValues:base.displayValues.map(item=>computedValue(item)),tree,encodedTree:computedValue(tree),rawValues:api.root.rawValues,checkedKeys:api.root.rawCheckedValues,halfCheckedKeys:api.root.rawHalfCheckedValues,rawLabeledValues:api.root.rawLabeledValues,halfLabeledValues:api.root.rawHalfLabeledValues,mergedTreeData:api.root.mergedTreeData,filteredTreeData:api.root.filteredTreeData,mergedMaxCount:api.root.mergedMaxCount,activeKey:api.list?.activeKey,empty:!!api.list&&!api.tree,pendingEffects:memory.__pendingEffects};}
export function presentation(state,spec){const memory=memoryFor(state,spec),api=execute(memory,spec);return present(api,memory,spec);}
function encodeEffect(effect){if(!effect.args)return computedValue(effect);const args=effect.args.map(value=>{if(!value||typeof value!=='object'||Array.isArray(value))return value;const descriptors=Object.getOwnPropertyDescriptors(value);return Object.fromEntries(Object.entries(descriptors).filter(([key,descriptor])=>key!=='props'||descriptor.enumerable).map(([key,descriptor])=>[key,descriptor.get?value[key]:descriptor.value]));});return computedValue({...effect,args});}
export function transition(state,actions,spec){const memory=memoryFor(state,spec),queryOnly=(Array.isArray(actions)?actions:[actions]).every(action=>action.type==='nodeDisabled'),effects=queryOnly?[]:[...memory.__pendingEffects];if(!queryOnly)memory.__pendingEffects=[];const h=host(memory,effects);h.reset();const api=render(memory,spec,h,effects),flags={preventDefault:false,stopPropagation:false};let nodeDisabled;const event={preventDefault(){flags.preventDefault=true;},stopPropagation(){flags.stopPropagation=true;}};
for(const action of Array.isArray(actions)?actions:[actions]){if(action.type==='sync')continue;if(action.type==='search')api.base.onSearch(action.text,{source:action.source});else if(action.type==='clear')api.base.onDisplayValuesChange([],{type:'clear',values:api.base.displayValues});else if(action.type==='remove'){const item=api.base.displayValues.find(item=>Object.is(item.value,action.value)||item.value===action.value);if(!item)throw Error('treeselect: unknown display value');api.base.onDisplayValuesChange(api.base.displayValues.filter(value=>value!==item),{type:'remove',values:[item]});}else if(action.type==='popupVisible')api.base.onPopupVisibleChange(action.open);else if(action.type==='listDestroyed')memory.__listMounted=false;else if(action.type==='keyDown'||action.type==='keyUp')api.ref.current?.[action.type==='keyDown'?'onKeyDown':'onKeyUp']({...event,which:action.which,...Object.fromEntries(['key','shiftKey','ctrlKey','metaKey','altKey'].filter(key=>Object.hasOwn(action,key)).map(key=>[key,action[key]]))});else if(action.type==='scrollTo')api.ref.current?.scrollTo?.(action.config);else if(action.type==='nodeDisabled'){if(!api.list)throw Error('treeselect: list unavailable');nodeDisabled=!!api.list.nodeDisabled(action.node);}else if(action.type==='listMouseDown')api.list?.node.props.onMouseDown(event);else if(action.type==='treeSelect'||action.type==='treeCheck'){if(!api.tree)throw Error('treeselect: Tree unavailable');api.tree[action.type==='treeSelect'?'onSelect':'onCheck'](action.keys,action.info);}else if(action.type==='treeExpand')api.tree?.onExpand(action.keys,action.info);else if(action.type==='treeActive')api.tree?.onActiveChange(action.key);else if(action.type==='treeLoad')api.tree?.onLoad?.(action.keys,action.info);else if(action.type==='treeScroll')api.tree?.onScroll?.(action.event);else throw Error('treeselect: invalid action');}
const nextAPI=execute(memory,spec,effects);if(queryOnly)memory.__pendingEffects.push(...effects);const next=output(memory);return {state:next,presentation:present(nextAPI,memory,spec),effects,encodedEffects:effects.map(encodeEffect),nodeDisabled,...flags};}
`;
const declaration = `// Code generated by tools/web/treeselect-source.mjs. DO NOT EDIT.
import type {ComputedValue,JSONValue} from '../../internal/browser/generated/protocol';
export type Key=string|number; export type Node=Record<string,unknown>;export type DisplayValue={value:unknown;label:unknown;halfChecked:unknown;disabled:unknown;[name:string]:unknown};
export interface Fields{value:string;key:string;children:string;_title:string[];}
export interface SearchConfig{searchValue?:string;autoClearSearchValue?:boolean;filterTreeNode?:boolean|((input:string,node:Node)=>boolean);treeNodeFilterProp?:string;}
export interface Spec{id:string;treeData:Node[];open:boolean;optionListMounted?:boolean;value?:unknown;defaultValue?:unknown;multiple?:boolean;treeCheckable?:unknown;treeCheckStrictly?:boolean;labelInValue?:boolean;fieldNames?:Partial<Fields>&{label?:string};treeDataSimpleMode?:boolean|{id?:string;pId?:string;rootPId?:unknown};showSearch?:boolean|SearchConfig;searchValue?:string;inputValue?:string;autoClearSearchValue?:boolean;filterTreeNode?:boolean|((input:string,node:Node)=>boolean);treeNodeFilterProp?:string;treeNodeLabelProp?:string;showCheckedStrategy?:'SHOW_ALL'|'SHOW_PARENT'|'SHOW_CHILD';maxCount?:number;treeExpandedKeys?:Key[];treeDefaultExpandedKeys?:Key[];treeDefaultExpandAll?:boolean;treeLoadedKeys?:Key[];virtual?:boolean;listHeight?:number;listItemHeight?:number;listItemScrollOffset?:number;popupMatchSelectWidth?:boolean|number;prefixCls?:string;notFoundContent?:unknown;popupStyle?:Record<string,unknown>;treeTitleRender?:(node:Node|undefined)=>unknown;treeIcon?:unknown;showTreeIcon?:boolean;switcherIcon?:unknown;treeLine?:unknown;treeMotion?:unknown;treeExpandAction?:string|boolean;classNames?:Record<string,unknown>;styles?:Record<string,unknown>;callbacks?:Partial<Record<'change'|'select'|'deselect'|'search'|'open'|'treeExpand'|'treeLoad'|'popupScroll'|'loadData',boolean>>;}
export interface BaseSelectPlan{displayValues:DisplayValue[];mode:'multiple'|undefined;searchValue:string;showSearch:boolean|undefined;autoClearSearchValue:boolean;popupMatchSelectWidth:boolean|number;popupStyle:unknown;notFoundContent:unknown;emptyOptions:boolean;open:boolean;maxCount:unknown;}
export interface TreeProps extends Record<string,unknown>{fieldNames:Fields;treeData:Node[];focusable:false;prefixCls:string;height:number;itemHeight:number;itemScrollOffset:number;virtual:boolean;multiple:boolean;activeKey:Key|null;checkable:unknown;checkStrictly:true;checkedKeys:{checked:Key[];halfChecked:Key[]}|null;selectedKeys:Key[];expandedKeys?:Key[];loadedKeys?:Key[];defaultExpandAll:boolean|undefined;loadData?:null|undefined;}
export interface TreePlan{props:TreeProps;handlers:string[];loadDataEnabled:boolean;filterMatches:Key[];nodeDisabledCache:[unknown,boolean][];}
export interface RenderContext{value:unknown;searchValue:string;open:boolean;optionListMounted:boolean;expanded?:Key[];loaded?:Key[];}
export interface Presentation{renderContext:RenderContext;ariaLive:{style:Record<string,unknown>;content:unknown}|null;encodedAriaLive:ComputedValue;baseSelect:BaseSelectPlan;encodedBaseSelect:ComputedValue;encodedDisplayValues:ComputedValue[];tree:TreePlan|null;encodedTree:ComputedValue;rawValues:unknown[];checkedKeys:Key[];halfCheckedKeys:Key[];rawLabeledValues:Node[];halfLabeledValues:Node[];mergedTreeData:Node[];filteredTreeData:Node[];mergedMaxCount:unknown;activeKey:Key|null|undefined;empty:boolean;pendingEffects:Effect[];}
export interface State{version:1;memory:Record<string,JSONValue>;}
export type Effect={type:string;args?:unknown[];which?:number;key?:string;shiftKey?:boolean;ctrlKey?:boolean;metaKey?:boolean;altKey?:boolean;config?:unknown;open?:boolean};
export type Action={type:'sync'|'clear'|'listDestroyed'|'listMouseDown'}|{type:'search';text:string;source?:'typing'|'effect'|'blur'|'submit'}|{type:'remove';value:unknown}|{type:'popupVisible';open:boolean}|{type:'keyDown'|'keyUp';which:number;key?:string;shiftKey?:boolean;ctrlKey?:boolean;metaKey?:boolean;altKey?:boolean}|{type:'scrollTo';config:unknown}|{type:'nodeDisabled';node:Node}|{type:'treeSelect'|'treeCheck';keys:unknown;info:{node:Node;[name:string]:unknown}}|{type:'treeExpand'|'treeLoad';keys:Key[];info?:unknown}|{type:'treeActive';key:Key|null}|{type:'treeScroll';event:unknown};
export interface Result{state:State;presentation:Presentation;effects:Effect[];encodedEffects:ComputedValue[];nodeDisabled:boolean|undefined;preventDefault:boolean;stopPropagation:boolean;}
export declare function initial(spec:Spec):State;export declare function readState(raw:unknown,spec:Spec):State;export declare function presentation(state:State,spec:Spec):Presentation;export declare function transition(state:State,actions:Action|readonly Action[],spec:Spec):Result;
export declare function fillFieldNames(fields?:Partial<Fields>&{label?:string}):Fields;export declare function formatStrategyValues(values:Key[],strategy:string,entities:Record<string,unknown>,fields:Fields):Key[];export declare function isCheckDisabled(node:Node):unknown;export declare function getAllKeys(data:Node[],fields:Fields):Key[];export declare function toArray(value:unknown):unknown[];export const SHOW_ALL:'SHOW_ALL',SHOW_PARENT:'SHOW_PARENT',SHOW_CHILD:'SHOW_CHILD';export const ARIA_LIVE_STYLE:Readonly<Record<string,string|number>>;
`;
await mkdir(path.join(root, "components/treeselect"), { recursive: true });
for (const [file, text] of [
  ["native_gen.mjs", code],
  [
    "native_gen.d.mts",
    ts
      .createPrinter()
      .printFile(
        ts.createSourceFile(
          "native_gen.d.mts",
          declaration,
          ts.ScriptTarget.Latest,
          false,
          ts.ScriptKind.TS,
        ),
      ),
  ],
])
  await writeFile(
    path.join(root, "components/treeselect", file),
    `${text.replace(/[\t ]+$/gm, "").trimEnd()}\n`,
  );
const formatted = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", path.join(root, "components/treeselect/native_gen.mjs")],
  { cwd: root, encoding: "utf8" },
);
if (formatted.status !== 0) throw Error(formatted.stdout + formatted.stderr);
console.log("TreeSelect locked Root/hooks and actual OptionList Tree props generated");
