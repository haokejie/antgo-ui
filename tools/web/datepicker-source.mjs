import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript-ast");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
for (const [name, version] of [
  ["antd", "6.6.7"],
  ["@rc-component/picker", "1.12.2"],
  ["dayjs", "1.11.23"],
]) {
  assert.equal(
    JSON.parse(
      await readFile(path.join(root, "tools/web/node_modules", name, "package.json"), "utf8"),
    ).version,
    version,
  );
}
async function read(name, file) {
  return ts.createSourceFile(
    file,
    await readFile(path.join(path.join(root, "tools/web/node_modules", name), file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
}
const files = {
  popup: "es/PickerInput/Popup/index.js",
  footer: "es/PickerInput/Popup/Footer.js",
  sync: "es/hooks/useSyncState.js",
  single: "es/PickerInput/SinglePicker.js",
  rangePicker: "es/PickerInput/RangePicker.js",
  rangeSelector: "es/PickerInput/Selector/RangeSelector.js",
  rangeDisabled: "es/PickerInput/hooks/useRangeDisabledDate.js",
  focusLock: "es/PickerInput/hooks/useFocusLock.js",
  popupPanel: "es/PickerInput/Popup/PopupPanel.js",
  selector: "es/PickerInput/Selector/SingleSelector/index.js",
  multiple: "es/PickerInput/Selector/SingleSelector/MultipleDates.js",
  input: "es/PickerInput/Selector/Input.js",
  inputUtil: "es/PickerInput/Selector/util.js",
  mask: "es/PickerInput/Selector/MaskFormat.js",
  range: "es/PickerInput/hooks/useRangeValue.js",
  field: "es/PickerInput/hooks/useRangeValueChange.js",
  cursor: "es/PickerInput/hooks/useRangePickerValue.js",
  invalid: "es/PickerInput/hooks/useFieldsInvalidate.js",
  inputProps: "es/PickerInput/Selector/hooks/useInputProps.js",
  open: "es/PickerInput/hooks/useOpen.js",
  delay: "es/PickerInput/hooks/useDelayState.js",
  focus: "es/PickerInput/hooks/useFocusEvents.js",
  fieldFormat: "es/PickerInput/hooks/useFieldFormat.js",
  lock: "es/PickerInput/hooks/useLockEffect.js",
  boundary: "es/PickerInput/hooks/useDisabledBoundary.js",
  invalidate: "es/PickerInput/hooks/useInvalidate.js",
  misc: "es/utils/miscUtil.js",
  trigger: "es/PickerTrigger/index.js",
};
const sources = Object.fromEntries(
  await Promise.all(
    Object.entries(files).map(async ([key, file]) => [
      key,
      await read("@rc-component/picker", file),
    ]),
  ),
);
const pickerUtil = await read("antd", "es/date-picker/util.js");
const control = await read("@rc-component/util", "es/hooks/useControlledState.js");
const utilSync = await read("@rc-component/util", "es/hooks/useSyncState.js");
const printer = ts.createPrinter(),
  print = (node, source) => printer.printNode(ts.EmitHint.Unspecified, node, source);
function find(source, predicate) {
  const out = [];
  const visit = (node) => {
    if (predicate(node)) out.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.equal(out.length, 1, `DatePicker locked source shape: ${source.fileName}`);
  return out[0];
}
const named = (source, name) =>
  find(
    source,
    (node) =>
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
      node.name?.getText(source) === name,
  );
function transformed(node, source, scope) {
  const result = ts.transform(node, [
    (context) => {
      const visit = (item) => {
        if (ts.isCallExpression(item)) {
          const name = item.expression.getText(source),
            key = ts.factory.createStringLiteral(`${scope}:${item.pos}`),
            args = item.arguments.map((child) => ts.visitNode(child, visit));
          const kind = {
            "React.useRef": "ref",
            "React.useState": "value",
            "React.useReducer": "reducer",
            useState: "value",
            "React.useEffect": "effect",
            useLayoutEffect: "layout",
            useLayoutUpdateEffect: "updateLayout",
          }[name];
          if (kind)
            return ts.factory.createCallExpression(
              ts.factory.createPropertyAccessExpression(
                ts.factory.createIdentifier("__hooks"),
                kind,
              ),
              undefined,
              [key, ...args],
            );
          if (name === "useControlledState" || name === "useSyncState")
            return ts.factory.createCallExpression(
              ts.factory.createPropertyAccessExpression(
                ts.factory.createIdentifier("__hooks"),
                "scope",
              ),
              undefined,
              [
                key,
                ts.factory.createArrowFunction(
                  undefined,
                  undefined,
                  [],
                  undefined,
                  ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
                  ts.factory.createCallExpression(
                    name === "useSyncState" && scope === "useRangeValueChange"
                      ? ts.factory.createIdentifier("useUtilSyncState")
                      : item.expression,
                    undefined,
                    args,
                  ),
                ),
              ],
            );
        }
        return ts.visitEachChild(item, visit, context);
      };
      return (item) => ts.visitNode(item, visit);
    },
  ]);
  const output = print(result.transformed[0], source).replace(
    /\bexport\s+(?:default\s+)?(?=function|const|let)/g,
    "",
  );
  result.dispose();
  return output;
}
function declare(source, name) {
  const node = named(source, name);
  return `${ts.isVariableDeclaration(node) ? "const " : ""}${transformed(node, source, name)};\n`;
}
function value(source, name) {
  return transformed(named(source, name).initializer, source, name);
}
function declaration(source, name, scope = "SinglePicker") {
  return `const ${transformed(named(source, name), source, scope)};\n`;
}
function effect(source, fragment, scope = "SinglePicker") {
  const node = find(
    source,
    (node) =>
      ts.isCallExpression(node) &&
      ["React.useEffect", "useLayoutEffect"].includes(node.expression.getText(source)) &&
      node.arguments[0].getText(source).includes(fragment),
  );
  return `${transformed(node, source, scope)};\n`;
}
let code = `// Code generated by tools/web/datepicker-source.mjs. DO NOT EDIT.
// biome-ignore-all lint: Preserve locked single-picker functions; independent original-module oracles cover state and event adapters.
/* @rc-component/picker 1.12.2 / @rc-component/util 1.14.0. MIT license:
${await readFile(path.join(root, "tools/web/node_modules/@rc-component/picker/LICENSE"), "utf8")}
*/
import {createPanelEnvironment,isSame,isSameTimestamp,formatValue,fillTime,useToggleDates,offsetPanelDate,eventPlan as panelEventPlan} from '../../internal/pickerpanel/native_gen.mjs';
import {readDateValue} from '../../internal/datevalue/native_gen.mjs';
import {resolveTimeConfig,projectValue,timeInfo as useTimeInfo} from '../../internal/pickertime/native_gen.mjs';
const TagReact={createElement(type,props,...children){return {type,props:{...props,children:children.length===1?children[0]:children}};}},Overflow='__overflow',clsx=(...values)=>values;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
const warning=()=>{},useEvent=fn=>fn,pickAttrs=()=>({}),isNonNullable=value=>value!==null&&value!==undefined;
export const placements=${print(named(sources.trigger, "BUILT_IN_PLACEMENTS").initializer, sources.trigger)};
`;
code += declare(sources.focus, "isTargetInContainers");
code += `/* antd 6.6.7 date-picker/util.js getPlaceholder/getRangePlaceholder. MIT license:\n${await readFile(path.join(root, "tools/web/node_modules/antd/LICENSE"), "utf8")}\n*/\n`;
code += declare(pickerUtil, "getPlaceholder").replace(
  "const getPlaceholder",
  "export const getPlaceholder",
);
code += declare(pickerUtil, "getRangePlaceholder").replace(
  "const getRangePlaceholder",
  "export const getRangePlaceholder",
);
for (const name of ["toArray", "fillIndex", "getRowFormat", "getFromDate", "leftPad"])
  code += declare(sources.misc, name);
for (const name of ["FORMAT_KEYS", "REPLACE_KEY"]) code += declare(sources.mask, name);
code += print(
  find(sources.mask, (node) => ts.isClassDeclaration(node) && node.name?.text === "MaskFormat"),
  sources.mask,
).replace("export default class", "class");
code += declare(sources.inputUtil, "getMaskRange")
  .replace("getMaskRange(key)", "sourceMaskRange(key, year)")
  .replace("new Date().getFullYear()", "year");
for (const name of ["separateConfig", "getActiveRange"]) code += declare(sources.rangePicker, name);
code += `function sourceMultipleDates(props,React)${print(named(sources.multiple, "MultipleDates").body, sources.multiple)}\n`;
code += `function mountSources(__hooks){const React={useMemo:fn=>fn(),useCallback:fn=>fn};const raf=callback=>__hooks.frame(callback);raf.cancel=id=>__hooks.cancelFrame(id);\n`;
code +=
  declare(control, "useControlledState") +
  declare(sources.sync, "useSyncState") +
  declare(utilSync, "useSyncState").replace("function useSyncState", "function useUtilSyncState");
code += declare(sources.range, "EMPTY_VALUE");
for (const name of [
  "useUtil",
  "orderDates",
  "useCalendarValue",
  "useInnerValue",
  "useRangeValue",
]) {
  let source = declare(sources.range, name);
  if (name === "useRangeValue")
    source = source.replace(
      "return [flushSubmit, triggerSubmit, resetValue];",
      "__hooks.submitValue=submitValue; return [flushSubmit, triggerSubmit, resetValue];",
    );
  code += source;
}
for (const [key, name] of [
  ["field", "useRangeValueChange"],
  ["cursor", "useRangePickerValue"],
  ["invalid", "useFieldsInvalidate"],
  ["inputProps", "useInputProps"],
  ["open", "useOpen"],
  ["delay", "useDelayState"],
  ["focus", "useFocusEvents"],
  ["fieldFormat", "useFieldFormat"],
  ["lock", "useLockEffect"],
  ["boundary", "useDisabledBoundary"],
  ["invalidate", "useInvalidate"],
  ["rangeDisabled", "useRangeDisabledDate"],
  ["focusLock", "useFocusLock"],
]) {
  let source = declare(sources[key], name);
  if (name === "useRangePickerValue") source = `const EMPTY_LIST=[];\n${source}`;
  if (name === "useRangePickerValue")
    source = source.replace(
      "return [currentPickerValue, setCurrentPickerValue];",
      "__hooks.pickerValues=()=>[mergedStartPickerValue,mergedEndPickerValue]; return [currentPickerValue, setCurrentPickerValue];",
    );
  if (name === "useDelayState")
    source = source.replace(
      "return [state, updateValue];",
      "__hooks.openCommit=doUpdate; return [state, updateValue];",
    );
  if (name === "useLockEffect")
    source = source.replace(
      /\n\}/,
      "\n__hooks.recordInputCommit(()=>callbackRef.current(condition));\n}",
    );
  code += source;
}
code += `return {useControlledState,useInnerValue,useRangeValue,useRangeValueChange,useRangePickerValue,useFieldsInvalidate,useInputProps,useOpen,useFocusEvents,useFieldFormat,useLockEffect,useDisabledBoundary,useInvalidate,useRangeDisabledDate,useFocusLock};}\n`;
code += `
function inputFormats(useFieldFormat,picker,locale,spec){
 let format=spec.displayFormats??spec.format;
 if(spec.formatMask){
  const formats=toArray(format);
  if(formats.length!==1||typeof formats[0]!=='string')throw Error('datepicker: mask requires one format string');
  format={format:formats[0],type:'mask'};
 }
 const [formatList,mask]=useFieldFormat(picker,locale,format);
 if(!formatList.length||formatList.some(format=>typeof format!=='function'&&(typeof format!=='string'||!format)))throw Error('datepicker: nonempty formats required');
 const maskFormat=spec.formatMask?new MaskFormat(mask):undefined;
 if(maskFormat&&!maskFormat.size())throw Error('datepicker: mask requires an editable date or time segment');
 return [formatList,maskFormat];
}
function sourceInput(h,inputProps,useLockEffect,generateConfig,maskFormat,openOnInput){
 const {value,format,onChange,onSubmit,onKeyDown,onFocus,onBlur,validateFormat,active,preserveInvalidOnBlur,helped}=inputProps;
 const [inputValue,setInputValue]=h.value('Input/value',value);
 const onHelp=format?inputProps.onHelp:openOnInput;
 h.effect('Input/valueSync',()=>setInputValue(value),[value]);
 useLockEffect(active,()=>{if(!active&&!preserveInvalidOnBlur)setInputValue(value);});
 const onModify=${value(sources.input, "onModify")};
 const onInternalChange=${value(sources.input, "onInternalChange")};
 const onSharedKeyDown=${value(sources.input, "onSharedKeyDown")};
 const raw={inputValue,onInternalChange,onKeyDown:onSharedKeyDown,onFocus,onBlur};
 if(!maskFormat||inputProps.readOnly||inputProps.disabled)return raw;

 const [focused,setFocused]=h.value('Input/maskFocused',false);
 const [focusCellIndex,setFocusCellIndex]=h.value('Input/maskCell',null);
 const [focusCellText,setFocusCellText]=h.value('Input/maskCellText','');
 const mouseDownRef=h.ref('Input/maskMouseDown',false);
 const [selectionStart,selectionEnd]=helped?[0,0]:maskFormat.getSelection(focusCellIndex);
 const getMaskRange=key=>sourceMaskRange(key,generateConfig.getYear(generateConfig.getNow()));
 const triggerInputChange=${value(sources.input, "triggerInputChange")};
 const onFormatFocus=${value(sources.input, "onFormatFocus")};
 const onSharedBlur=onBlur;
 const onFormatBlur=${value(sources.input, "onFormatBlur")};
 const onFormatKeyDown=${value(sources.input, "onFormatKeyDown").replace(/\/\/ Always trigger selection sync after key down\s+forceSelectionSync\(\{\}\);/, "")};
 h.layout('Input/maskTemplate',()=>{
  if(focused&&!mouseDownRef.current&&!maskFormat.match(inputValue))triggerInputChange(format);
 },[format,focused,mouseDownRef.current,inputValue]);
 return {...raw,
  onFocus:onFormatFocus,
  onBlur:event=>{mouseDownRef.current=false;onFormatBlur(event);},
  onKeyDown:mouseDownRef.current||selectionStart!==selectionEnd?onFormatKeyDown:onSharedKeyDown,
  onMaskPointer:caret=>{
   mouseDownRef.current=caret===undefined;
   if(caret!==undefined)setFocusCellIndex(maskFormat.getMaskCellIndex(caret));
  },
  onMaskPaste:text=>{if(!mouseDownRef.current&&validateFormat(text))triggerInputChange(text);},
  maskSelection:focused&&!mouseDownRef.current?[selectionStart,selectionEnd]:undefined,
 };
}
`;
code += `
function empty(value){if(value===null||value===undefined)return null;const v=readDateValue(value);return v.kind==='null'||v.kind==='undefined'?null:v;}
function admittedValues(value){if(value===undefined||value===null)return [];if(!Array.isArray(value))throw Error('datepicker: multiple values must be an array or null');return value.map(item=>{const date=empty(item);if(!date||!['date-only','local-datetime','offset-datetime','zoned-instant'].includes(date.kind))throw Error('datepicker: multiple items must be valid dates');return date;});}
function policyFor(value){
  if(value.kind==='zoned-instant')return {kind:value.kind,zone:value.zone,preferredOffset:value.offsetSeconds};
  if(value.kind==='offset-datetime')return {kind:value.kind,offsetSeconds:value.offsetSeconds};
  return {kind:value.kind};
}
function validateRepresentation(spec,value){
  if(spec.valueKindExplicit&&value.kind!==spec.valueKind)throw Error('datepicker: explicit value kind mismatch');
  if(spec.valueOffsetExplicit&&value.offsetSeconds!==spec.valueOffsetSeconds)throw Error('datepicker: explicit offset mismatch');
  if(spec.valueZone!==undefined&&value.zone!==spec.valueZone)throw Error('datepicker: explicit zone mismatch');
}
function representation(spec,previous){
  if(spec.valueZone!==undefined&&(spec.valueKind!=='zoned-instant'||!spec.valueZone))throw Error('datepicker: explicit zone requires a zoned-instant');
  const items=spec.multiple?admittedValues(spec.values??(previous?undefined:spec.defaultValues)):[];
  const value=spec.multiple?(items[0]||null):(empty(spec.value)??(previous?null:empty(spec.defaultValue)));
  for(const item of items){
    if(item.kind!==items[0].kind)throw Error('datepicker: multiple values require the same kind');
    validateRepresentation(spec,item);
  }
  if(value){validateRepresentation(spec,value);return policyFor(value);}
  if(previous&&(!spec.valueZone||previous.zone===spec.valueZone))return clone(previous);
  if(!['date-only','local-datetime','offset-datetime','zoned-instant'].includes(spec.valueKind))throw Error('datepicker: unsupported value kind');
  if(spec.valueKind==='zoned-instant'){
    if(!spec.valueZone)throw Error('datepicker: empty zoned value requires a zone');
    return {kind:spec.valueKind,zone:spec.valueZone};
  }
  if(spec.valueKind==='offset-datetime'&&(!Number.isSafeInteger(spec.valueOffsetSeconds)||spec.valueOffsetSeconds%60!==0))throw Error('datepicker: empty offset value requires an explicit whole-minute offset');
  return {kind:spec.valueKind,...(spec.valueKind==='offset-datetime'?{offsetSeconds:spec.valueOffsetSeconds}:{})};
}
export function projectSelection(value,state,spec){if(spec.multiple&&value.kind===state.representation.kind){const date=readDateValue(value);validateRepresentation(spec,date);return date;}return projectValue(value,state.representation,spec);}
function rangeCopy(value){if(Array.isArray(value))return value.map(rangeCopy);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,rangeCopy(item)]));return value;}
function rangeMemory(value,decode=false){if(decode&&value&&value.__antgoPickerUndefined===true&&Object.keys(value).length===1)return undefined;if(!decode&&value===undefined)return {__antgoPickerUndefined:true};if(Array.isArray(value))return value.map(item=>rangeMemory(item,decode));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,rangeMemory(item,decode)]));return value;}
function host(state,effects){const data=state.memory,meta=data.__effects||(data.__effects={}),volatile=new Map(),inputCommits=new Map(),pending=[],copy=state.range?rangeCopy:clone,equal=state.range?(a,b)=>same(rangeMemory(a),rangeMemory(b)):same;let prefix='',dirty=false,runningEffect,runningScope='';const full=key=>prefix+key;
 const h={data,get dirty(){return dirty;},reset(){dirty=false;pending.length=0;},scope(key,fn){const old=prefix;prefix+=key+'/';try{return fn();}finally{prefix=old;}},ref(key,initial){key=full(key);if(typeof initial==='function'){volatile.set(key,initial);return {get current(){return volatile.get(key);},set current(value){volatile.set(key,value);}};}if(!Object.hasOwn(data,key))data[key]=copy(initial);return {get current(){return data[key];},set current(value){if(typeof value==='function')volatile.set(key,value);else data[key]=value;}};},reducer(key,reducer,initial){const [value,set]=h.value(key,initial);return [value,action=>set(previous=>reducer(previous,action))];},value(key,initial){key=full(key);if(!Object.hasOwn(data,key))data[key]=typeof initial==='function'?initial():copy(initial);const set=next=>{const value=typeof next==='function'?next(data[key]):next;if(!equal(data[key],value)){data[key]=value;dirty=true;}};return [data[key],set];},effect(key,fn,deps){h.queue(key,fn,deps,false,false);},layout(key,fn,deps){h.queue(key,fn,deps,true,false);},updateLayout(key,fn,deps){h.queue(key,fn,deps,true,true);},queue(key,fn,deps,layout,updateOnly){key=full(key);const signature=JSON.stringify(deps,(_,v)=>typeof v==='function'?'[function]':state.range&&v===undefined?{__antgoPickerUndefined:true}:v);if(deps===undefined||meta[key]?.signature!==signature)pending.push({key,fn,signature,layout,updateOnly,mount:meta[key]===undefined,scope:prefix});},drain(layoutOnly=false){for(const item of [...pending].filter(item=>!layoutOnly||item.layout).sort((a,b)=>Number(b.layout)-Number(a.layout))){if(meta[item.key]?.frame)h.cancelFrame(meta[item.key].frame);meta[item.key]={signature:item.signature};if(item.updateOnly&&item.mount)continue;runningEffect=item.key;runningScope=item.scope;try{item.fn(item.mount);}finally{runningEffect=undefined;runningScope='';}}},recordInputCommit(callback){h.inputCommit=callback;inputCommits.set(prefix,callback);},commitInput(id){const scope=data.__pendingInputs?.[id];if(scope===undefined)return;delete data.__pendingInputs[id];inputCommits.get(scope)?.();},frame(){const kind=(runningEffect||prefix).includes('useLockEffect')?'Input':'Open',id=(data.__frameCounter||0)+1;data.__frameCounter=id;if(state.range&&kind==='Input'){(data.__pendingInputs||(data.__pendingInputs={}))[id]=runningScope;}else data['__pending'+kind]=id;if(runningEffect)meta[runningEffect].frame=id;effects.push({type:'schedule'+kind,id});return id;},cancelFrame(id){if(id!==undefined&&Object.hasOwn(data.__pendingInputs||{},id)){delete data.__pendingInputs[id];effects.push({type:'cancelInput',id});}for(const kind of ['Open','Input'])if(id!==undefined&&data['__pending'+kind]===id){delete data['__pending'+kind];effects.push({type:'cancel'+kind,id});}}};return h;}
function render(state,spec,h,effects){const __hooks=h,React={useMemo:fn=>fn(),useCallback:fn=>fn};const functions=mountSources(h),{useControlledState,useInnerValue,useRangeValue,useRangeValueChange,useRangePickerValue,useFieldsInvalidate,useInputProps,useOpen,useFocusEvents,useFieldFormat,useLockEffect,useDisabledBoundary,useInvalidate}=functions;
 if(spec.multiple&&spec.showTime)throw Error('datepicker: multiple does not support showTime');const resolved=resolveTimeConfig(spec),clocked=resolved.internalPicker==='time'||resolved.internalPicker==='datetime';if(clocked&&state.representation.kind==='date-only')throw Error('datepicker: time requires a clock-bearing value kind');const {engine,generateConfig}=createPanelEnvironment(spec),locale=resolved.locale,picker=spec.picker||'date',internalPicker=resolved.internalPicker,multiple=!!spec.multiple,order=spec.order??true,complexPicker=resolved.complexPicker,needConfirm=resolved.needConfirm,disabled=!!spec.disabled,inputReadOnly=multiple||!!spec.inputReadOnly,preserveInvalidOnBlur=!!spec.preserveInvalidOnBlur,previewValue=spec.previewValue===false?false:'hover',showTime=resolved.showTime;
 if(clocked)generateConfig.getNow=()=>projectSelection(spec.now,state,spec);
 generateConfig.locale.parse=(_,input,formats)=>engine.parse(input,formats,state.representation.kind,state.representation.offsetSeconds??state.representation.preferredOffset,state.representation.zone);
 generateConfig.isAfter=(a,b)=>a.kind===b.kind?engine.isAfter(a,b):engine.isAfter(projectSelection(a,state,spec),projectSelection(b,state,spec));
 const [formatList,maskFormat]=inputFormats(useFieldFormat,internalPicker,locale,spec);
 const value=spec.controlled?(multiple?admittedValues(spec.values):toArray(empty(spec.value))):undefined,defaultValue=multiple?admittedValues(spec.defaultValues):toArray(empty(spec.defaultValue)),open=spec.openControlled?spec.open:undefined,defaultOpen=!!spec.defaultOpen,pickerValue=spec.pickerValueControlled?toArray(spec.pickerValue).map(value=>resolved.complexPicker?projectSelection(value,state,spec):value):[],defaultPickerValue=toArray(spec.defaultPickerValue).map(value=>resolved.complexPicker?projectSelection(value,state,spec):value),minDate=spec.minDate?projectSelection(spec.minDate,state,spec):undefined,maxDate=spec.maxDate?projectSelection(spec.maxDate,state,spec):undefined;
 const disabledDate=useDisabledBoundary(generateConfig,locale,spec.disabledDate,minDate,maxDate),isInvalidateDate=useInvalidate(generateConfig,picker,disabledDate,showTime);
 const logical=value=>Array.isArray(value)?value.map(empty):empty(value),emit=(type,value,extra={})=>effects.push({type,...(value===undefined?{}:{value:logical(value)}),...extra}),onCalendarChange=(value,dateString)=>emit('calendarChange',value,{...(dateString===undefined?{}:{dateString})}),onOk=value=>emit('ok',value),onChange=(value,dateString)=>emit('change',value,{...(dateString===undefined?{}:{dateString})}),onOpenChange=open=>effects.push({type:'openChange',open}),onPickerValueChange=(value,info)=>effects.push({type:'pickerValueChange',value:readDateValue(value),source:info.source,mode:info.mode}),onPanelChange=(value,mode)=>emit('panelChange',value,{mode}),onFocus=()=>effects.push({type:'focusEvent'}),onBlur=()=>effects.push({type:'blurEvent'}),onClear=()=>effects.push({type:'clear'}),onKeyDown=undefined,onClick=undefined;
 const selectorRef={current:{focus:options=>effects.push({type:'focus',...(options?.preventScroll?{preventScroll:true}:{})}),nativeElement:{contains:element=>!!element}}},document={get activeElement(){return state.focused;}};
 ${declare(sources.single, "pickerParam")}
 ${declaration(sources.single, "onInternalCalendarChange")}
 ${declaration(sources.single, "onInternalOk")}
 const [mergedOpen,triggerOpen]=useOpen(open,defaultOpen,[disabled],onOpenChange);
 const [mergedValue,setInnerValue,getCalendarValue,triggerCalendarChange,triggerOk]=useInnerValue(generateConfig,locale,formatList,false,order,defaultValue,value,onInternalCalendarChange,onInternalOk),calendarValue=getCalendarValue();
 const isInternalPickerElement=target=>!!target;
 const [focused,onFieldFocus,onFieldBlur]=useFocusEvents(isInternalPickerElement,(_index,event)=>onFocus(event,{}),(_index,event)=>onBlur(event,{}),()=>triggerOpen(false));
 const [mergedMode,setMode]=h.scope('SingleMode',()=>useControlledState(picker,spec.modeControlled?spec.mode:undefined)),internalMode=mergedMode==='date'&&showTime?'datetime':mergedMode;const mergedShowNow=sourceShowNow(picker,mergedMode,spec.showNow,undefined);
 ${declaration(sources.single, "onInternalChange")}
 const [,triggerSubmitChange,resetValue]=useRangeValue({generateConfig,locale,picker,onChange:onInternalChange,order},mergedValue,setInnerValue,getCalendarValue,triggerCalendarChange,[],formatList,isInvalidateDate);
 ${declaration(sources.single, "getFieldCalendarValue")}
 ${declaration(sources.single, "triggerFieldCalendarChange")}
 ${declaration(sources.single, "flushFieldSubmit")}
 ${declaration(sources.single, "resetFieldValue")}
 const [fieldIndex,activeIndex,,,triggerSingleValueChange,resetSingleValueChange]=useRangeValueChange(1,needConfirm,[false],getFieldCalendarValue,triggerFieldCalendarChange,flushFieldSubmit,resetFieldValue);
 const [submitInvalidates,onSelectorInvalid]=useFieldsInvalidate(calendarValue,isInvalidateDate),submitInvalidate=submitInvalidates.some(Boolean);
 ${declaration(sources.single, "onInternalPickerValueChange")}
 const [currentPickerValue,setCurrentPickerValue]=useRangePickerValue(generateConfig,locale,calendarValue,[mergedMode],mergedOpen,false,activeIndex,internalPicker,false,defaultPickerValue,pickerValue,toArray(showTime?.defaultOpenValue),onInternalPickerValueChange,minDate,maxDate);
 ${declaration(sources.single, "triggerModeChange")}
 ${declaration(sources.single, "triggerConfirm")}
 ${declaration(sources.single, "onSelectorClick")}
 ${declaration(sources.single, "onSelectorClear")}
 const [hoverSource,setHoverSource]=h.value('Single/hoverSource',null),[internalHoverValue,setInternalHoverValue]=h.value('Single/internalHoverValue',null);
 ${declaration(sources.single, "hoverValues")}
 ${declaration(sources.single, "selectorValues")}
 ${effect(sources.single, "setInternalHoverValue(null)")}
 ${declaration(sources.single, "onSetHover")}
 const toggleDates=useToggleDates(generateConfig,locale,internalPicker);
 ${declaration(sources.single, "onPresetSubmit")}
 ${declaration(sources.single, "onNow")}
 ${declaration(sources.single, "onPanelHover")}
 ${declaration(sources.single, "onPanelFocus")}
 ${declaration(sources.single, "onPanelSelect")}
 ${declaration(sources.single, "onPopupClose")}
 ${declaration(sources.single, "onSelectorChange")}
 ${declaration(sources.single, "onSelectorInputChange")}
 ${declaration(sources.single, "onSelectorFocus")}
 ${declaration(sources.single, "onSelectorBlur")}
 ${declaration(sources.single, "onSelectorKeyDown")}
 ${effect(sources.single, "triggerModeChange(null, picker, false)")}
 const onSingleChange=(()=>{const onChange=onSelectorChange;return (${value(sources.selector, "onSingleChange")});})();
 const [getInputProps,getText]=useInputProps({format:formatList,maskFormat:maskFormat?.format,generateConfig,locale,preserveInvalidOnBlur,inputReadOnly,onSubmit:()=>triggerConfirm('keyboard-submit'),onFocus:onSelectorFocus,onBlur:onSelectorBlur,onInputChange:onSelectorInputChange,onInvalid:invalid=>onSelectorInvalid(invalid,0),open:mergedOpen,onOpenChange:triggerOpen,onKeyDown:onSelectorKeyDown,onChange:onSingleChange,value:selectorValues,invalid:submitInvalidate,disabled,activeHelp:!!internalHoverValue,allHelp:!!internalHoverValue&&hoverSource==='preset',picker},({valueTexts})=>({value:valueTexts[0]||'',active:focused}));
 const inputProps=multiple?undefined:getInputProps();
 const onMultipleRemove=(()=>{const value=selectorValues,open=mergedOpen,onChange=onSelectorChange;return (${value(sources.selector, "onMultipleRemove")});})();
 const raw=multiple?{inputValue:selectorValues.map(getText).join(','),onFocus:onSelectorFocus,onBlur:onSelectorBlur}:sourceInput(h,inputProps,useLockEffect,generateConfig,maskFormat,()=>triggerOpen(true));
 const [getValidTime]=useTimeInfo(generateConfig,showTime,generateConfig.getNow());
 const valueList=calendarValue.filter(Boolean),filterEmpty=list=>list.filter(item=>item),defaultOpenValue=showTime?.defaultOpenValue,onSelect=onPanelSelect,onSubmit=()=>triggerConfirm('confirm');
 const isTimePickerEmptyValue=${value(sources.popup, "isTimePickerEmptyValue")};
 const footerSubmitValue=(${value(sources.popup, "footerSubmitValue")});
 const popupPanelValue=${value(sources.popup, "popupPanelValue")};
 function footerSubmit(){const onOk=triggerOk;return (${value(sources.popup, "onFooterSubmit")})();}

 state.value=logical(multiple?mergedValue:mergedValue[0]);state.calendar=logical(multiple?getCalendarValue():getCalendarValue()[0]);state.submit=logical(multiple?h.submitValue():h.submitValue()[0]);state.open=!!mergedOpen;state.focused=focused;state.active=fieldIndex;state.mode=mergedMode;state.pickerValue=readDateValue(currentPickerValue);state.text=raw.inputValue;state.invalid=submitInvalidate;state.hover=logical(internalHoverValue);
 return {mergedShowNow,raw,onPanelFocus,onPanelSelect,onFieldBlur,onSelectorClear,triggerConfirm,triggerOpen,setCurrentPickerValue,triggerModeChange,onSelectorClick,onSetHover,onPresetSubmit,onNow,getValidTime,disabledDate,triggerSingleValueChange,mergedOpen,footerSubmit,selectorValues,hoverValues,calendarValue:getCalendarValue(),isInvalidateDate,helped:!!internalHoverValue,footerSubmitValue,popupPanelValue,showTime,now:generateConfig.getNow(),inputSize:inputProps?.size,getText,onMultipleRemove};
}
export function pendingFrames(state){return [...['Open','Input'].flatMap(kind=>{const id=state.memory['__pending'+kind];return Number.isInteger(id)?[{type:'schedule'+kind,id}]:[];}),...Object.keys(state.memory.__pendingInputs||{}).map(id=>({type:'scheduleInput',id:Number(id)}))].sort((a,b)=>a.id-b.id);}
export function presentation(previous,spec){const state=clone(previous),h=host(state,[]);h.reset();const api=render(state,spec,h,[]),value=api.selectorValues,disabled=!!spec.disabled,isReactRenderable=Boolean,clearIcon=spec.allowClear===false?null:true,mode=state.mode,now=api.now,disabledDate=api.disabledDate;
const showClear=${value(sources.selector, "showClear")};
const nowDisabled=${value(sources.footer, "nowDisabled")};
const footerSubmitValue=api.footerSubmitValue,isInvalid=api.isInvalidateDate;
const okDisabled=(${transformed(named(sources.popup, "disableSubmit").initializer.arguments[0], sources.popup, "disableSubmit")})();
const multiple=spec.multiple,showNow=api.mergedShowNow;
const common={showClear,nowDisabled,okDisabled,showNow:api.mergedShowNow,popupShowNow:${print(find(sources.popup, (node) => ts.isPropertyAssignment(node) && node.name.getText(sources.popup) === "showNow").initializer, sources.popup)},helped:api.helped};if(spec.multiple){const tags=tagProjection(api.selectorValues,api.getText,disabled,spec.maxTagCount);return {...common,multiple:true,tags,inputValue:state.text,...(spec.maxTagCount===undefined?{}:{maxTagCount:spec.maxTagCount})};}return {...common,inputSize:api.inputSize,...(api.raw.maskSelection?{maskSelection:api.raw.maskSelection}:{})};}
function tagProjection(value,formatDate,disabled,maxTagCount){const tree=sourceMultipleDates({prefixCls:'ant-picker',value,onRemove:()=>{},formatDate,disabled,maxTagCount,tagRender:props=>props},TagReact),overflow=tree.props.children[0];return value.map(date=>{const tag=overflow.props.renderItem(date);return {key:overflow.props.itemKey(date),label:tag.label,value:readDateValue(tag.value),disabled:tag.disabled,closable:tag.closable};});}
export function multipleRestLabel(count){const tree=sourceMultipleDates({prefixCls:'ant-picker',value:[],onRemove:()=>{},formatDate:()=>'',disabled:false},TagReact),node=tree.props.children[0].props.renderRest({length:count});return node.props.children[0].props.children;}
export function initial(spec){const state={version:1,...(spec.multiple?{multiple:true}:{}),value:spec.multiple?[]:null,calendar:spec.multiple?[]:null,submit:spec.multiple?[]:null,text:'',invalid:false,open:false,focused:false,active:null,mode:spec.mode||spec.picker||'date',pickerValue:clone(spec.pickerValue||spec.defaultPickerValue||spec.now),hover:null,representation:representation(spec),memory:{}};const h=host(state,[]);h.reset();render(state,spec,h,[]);return clone(state);}
export function transition(previous,actions,spec){if(previous?.version!==1)throw Error('datepicker: invalid state version');if(!!previous.multiple!==!!spec.multiple)throw Error('datepicker: snapshot mode mismatch');const state=clone(previous),effects=[],h=host(state,effects);state.representation=representation(spec,state.representation);const previousOpen=!!previous.open;let api,closeAcknowledged=false;function settle(){for(let count=0;count<16;count++){h.reset();api=render(state,spec,h,effects);if(state.open)delete h.data.__awaitingPopupClosed;else if(previousOpen&&!closeAcknowledged)h.data.__awaitingPopupClosed=true;h.drain(!!h.data.__awaitingPopupClosed);if(!h.dirty)return;}throw Error('datepicker: source effects did not settle');}settle();for(const action of Array.isArray(actions)?actions:[actions]){const event={key:action.key,defaultPrevented:!!action.defaultPrevented,preventDefault(){this.defaultPrevented=true;},relatedTarget:!!action.relatedInternal,target:{hasAttribute:()=>!!action.disabledTarget},currentTarget:{focus:options=>effects.push({type:'focus',...options})}};
 if(action.type==='input'){if(spec.multiple)throw Error('datepicker: multiple input is readonly');api.raw.onInternalChange({target:{value:action.text}});}
 else if(action.type==='focus'){if(action.source==='panel')api.onPanelFocus(event);else api.raw.onFocus(event);}
 else if(action.type==='blur'){if(action.source==='panel')api.onFieldBlur(0,'panel',event);else api.raw.onBlur(event);}
 else if(action.type==='key'){if(spec.multiple)throw Error('datepicker: multiple hidden input has no key handler');api.raw.onKeyDown(event);}
 else if(action.type==='maskPointer')api.raw.onMaskPointer?.(action.caret);
 else if(action.type==='maskPaste')api.raw.onMaskPaste?.(action.text);
 else if(action.type==='select')api.onPanelSelect(projectSelection(action.value,state,spec));
 else if(action.type==='tagRemove'){if(!spec.multiple)throw Error('datepicker: tag removal requires multiple');if(!spec.disabled)api.onMultipleRemove(readDateValue(action.value));}
 else if(action.type==='clear')api.onSelectorClear();
 else if(action.type==='confirm')api.footerSubmit();
 else if(action.type==='open')api.triggerOpen(!!action.open,{force:action.force,inherit:action.inherit});
 else if(action.type==='openFrame'){if(h.data.__pendingOpen===action.id){delete h.data.__pendingOpen;h.openCommit();}}
 else if(action.type==='inputFrame'){if(h.data.__pendingInput===action.id){delete h.data.__pendingInput;h.inputCommit();}}
 else if(action.type==='popupClosed'){if(!api.mergedOpen)api.triggerSingleValueChange(0,'popupClose');closeAcknowledged=true;delete h.data.__awaitingPopupClosed;}
 else if(action.type==='pickerValue')api.setCurrentPickerValue(readDateValue(action.value),action.source||'panel');
 else if(action.type==='mode')api.triggerModeChange(action.value?readDateValue(action.value):null,action.mode);
 else if(action.type==='click'){state.focused=!!action.focusedWithin;api.onSelectorClick(event);}
 else if(action.type==='hover')api.onSetHover(action.value?projectSelection(action.value,state,spec):null,action.source||'cell');
 else if(action.type==='preset')api.onPresetSubmit(projectSelection(action.value,state,spec));
 else if(action.type==='now'){const now=projectSelection(api.getValidTime(api.now),state,spec);if(!api.disabledDate(now,{type:state.mode}))api.onNow(now);}
 else if(action.type!=='sync')throw Error('datepicker: unsupported action');}
 settle();if(previousOpen&&!state.open&&!closeAcknowledged)effects.push({type:'popupClosed'});return {state:clone(state),effects:clone(effects)};}
export function panelInput(state,spec){const snapshot=clone(state),h=host(snapshot,[]);h.reset();const api=render(snapshot,spec,h,[]),value=!spec.multiple&&state.calendar?projectSelection(state.calendar,state,spec):null;return {now:spec.now,locale:spec.locale,...(spec.prefixCls===undefined?{}:{prefixCls:spec.prefixCls}),...(spec.showWeek===undefined?{}:{showWeek:spec.showWeek}),picker:spec.picker||'date',mode:state.mode,pickerValue:projectSelection(state.pickerValue,state,spec),values:spec.multiple?api.popupPanelValue.map(readDateValue):(value?[value]:[]),...(spec.multiple?{multiple:true}:{}),...(spec.minDate?{minDate:projectSelection(spec.minDate,state,spec)}:{}),...(spec.maxDate?{maxDate:projectSelection(spec.maxDate,state,spec)}:{}),disabledDate:api.disabledDate,hoverValue:api.hoverValues.map(date=>projectSelection(date,state,spec))};}
export function renderValues(state,spec){const snapshot=clone(state),h=host(snapshot,[]);h.reset();return render(snapshot,spec,h,[]).selectorValues.map(readDateValue);}
export function timeInput(state,spec){const snapshot=clone(state),h=host(snapshot,[]);h.reset();const api=render(snapshot,spec,h,[]);if(!api.showTime)throw Error('datepicker: no time panel');return {now:projectSelection(spec.now,state,spec),locale:resolveTimeConfig(spec).locale,values:toArray(api.popupPanelValue).filter(Boolean).map(readDateValue),pickerValue:readDateValue(state.pickerValue),time:api.showTime};}
`;
const rangeDeclaration = (name) => declaration(sources.rangePicker, name, "RangePicker");
code += `
function admitRange(value){if(value===null||value===undefined)return value;if(!Array.isArray(value)||value.length!==2)throw Error('datepicker range: values require exactly two slots');return value.map(item=>{if(item===null||item===undefined)return item;const dto=readDateValue(item);if(dto.kind==='undefined')return undefined;if(dto.kind==='null')return null;if(!['date-only','local-datetime','offset-datetime','zoned-instant'].includes(dto.kind))throw Error('datepicker range: valid dates or empty slots required');return dto;});}
const rangeLogical=value=>value===undefined?{kind:'undefined'}:value===null?null:Array.isArray(value)?value.map(rangeLogical):readDateValue(value);
function rangeRepresentation(spec,previous){const raw=admitRange(spec.values??(previous?undefined:spec.defaultValues)),items=(raw||[]).filter(Boolean),first=items[0];for(const item of items){if(item.kind!==first.kind)throw Error('datepicker range: values require the same kind');if(spec.valueKindExplicit&&item.kind!==spec.valueKind)throw Error('datepicker range: explicit value kind mismatch');if(spec.valueOffsetExplicit&&item.offsetSeconds!==spec.valueOffsetSeconds)throw Error('datepicker range: explicit offset mismatch');if(spec.valueZone&&item.zone!==spec.valueZone)throw Error('datepicker range: explicit zone mismatch');}return representation({...spec,multiple:false,value:first,defaultValue:undefined},previous);}
function rangeRepresentationAt(state,index=state.activeIndex){const reference=[state.calendar[index],state.value[index]].find(value=>value&&value.kind===state.representation.kind);return reference?policyFor(reference):state.representation;}
export function rangeProjectSelection(value,state,spec,index=state.activeIndex){const dto=readDateValue(value);if(dto.kind===state.representation.kind){if(spec.valueOffsetExplicit&&dto.offsetSeconds!==spec.valueOffsetSeconds)throw Error('datepicker range: explicit offset mismatch');if(spec.valueZone&&dto.zone!==spec.valueZone)throw Error('datepicker range: explicit zone mismatch');return dto;}return projectValue(dto,rangeRepresentationAt(state,index),spec);}
function restoreRange(previous){const state=rangeCopy(previous);state.memory=rangeMemory(state.memory,true);return state;}
function snapshotRange(state){const result=rangeCopy(state);result.memory=rangeMemory(result.memory);return result;}
function renderRange(state,spec,h,effects){const __hooks=h,React={useMemo:fn=>fn(),useCallback:fn=>fn()};const {useControlledState,useInnerValue,useRangeValue,useRangeValueChange,useRangePickerValue,useFieldsInvalidate,useInputProps,useOpen,useFocusEvents,useFieldFormat,useLockEffect,useDisabledBoundary,useInvalidate,useRangeDisabledDate,useFocusLock}=mountSources(h);
 const resolved=resolveTimeConfig(spec),{engine,generateConfig}=createPanelEnvironment(spec),locale=resolved.locale,picker=spec.picker||'date',internalPicker=resolved.internalPicker,complexPicker=resolved.complexPicker,needConfirm=resolved.needConfirm,order=spec.order??true,disabled=separateConfig(spec.disabled,false),allowEmpty=separateConfig(spec.allowEmpty,false),inputReadOnly=!!spec.inputReadOnly,preserveInvalidOnBlur=!!spec.preserveInvalidOnBlur,previewValue=spec.previewValue===false?false:'hover',showTime=resolved.showTime,showNow=spec.showNow,showToday=undefined;
 if((internalPicker==='time'||internalPicker==='datetime')&&state.representation.kind==='date-only')throw Error('datepicker range: time requires a clock-bearing value kind');
 generateConfig.getNow=()=>rangeProjectSelection(spec.now,state,spec);generateConfig.locale.parse=(_,input,formats)=>{const policy=rangeRepresentationAt(state);return engine.parse(input,formats,policy.kind,policy.offsetSeconds??policy.preferredOffset,policy.zone);};
 // The date engine validates and caches matching immutable panel dates.
 // Projection is needed for mixed clocks and explicit offset constraints.
 generateConfig.isAfter=(a,b)=>{
   if(!spec.valueOffsetExplicit&&a.kind===state.representation.kind&&b.kind===state.representation.kind)return engine.isAfter(a,b);
   return engine.isAfter(rangeProjectSelection(a,state,spec),rangeProjectSelection(b,state,spec));
 };
 const [formatList,maskFormat]=inputFormats(useFieldFormat,internalPicker,locale,spec);
 const value=spec.controlled?admitRange(spec.values):undefined,defaultValue=admitRange(spec.defaultValues),open=spec.openControlled?spec.open:undefined,defaultOpen=!!spec.defaultOpen,pickerValue=spec.pickerValueControlled?toArray(spec.pickerValue).map(value=>value?rangeProjectSelection(value,state,spec):value):[],defaultPickerValue=toArray(spec.defaultPickerValue).map(value=>value?rangeProjectSelection(value,state,spec):value),minDate=spec.minDate?rangeProjectSelection(spec.minDate,state,spec):undefined,maxDate=spec.maxDate?rangeProjectSelection(spec.maxDate,state,spec):undefined;
 const disabledDate=useDisabledBoundary(generateConfig,locale,spec.disabledDate,minDate,maxDate),isInvalidateDate=useInvalidate(generateConfig,picker,disabledDate,showTime);
 const emit=(type,value,extra={})=>effects.push({type,...(value===undefined?{}:{value:rangeLogical(value)}),...extra}),onCalendarChange=(value,dateString,info)=>emit('calendarChange',value,{dateString,...info}),onOk=value=>emit('ok',value),onChange=(value,dateString)=>emit('change',value,{dateString}),onOpenChange=open=>effects.push({type:'openChange',open}),onPickerValueChange=(value,info)=>emit('pickerValueChange',value,info),onPanelChange=(value,mode)=>emit('panelChange',value,{mode}),onFocus=(_event,info)=>effects.push({type:'focusEvent',...info}),onBlur=(_event,info)=>effects.push({type:'blurEvent',...info}),onClear=()=>effects.push({type:'clear'}),onKeyDown=undefined,onClick=undefined;
 const markers=[{index:0},{index:1}],outside={},popupMarker={popup:true},activeElement=()=>h.data.__domFocus===0?markers[0]:h.data.__domFocus===1?markers[1]:h.data.__domFocus==='panel'?popupMarker:outside;
 const fields=markers.map((marker,index)=>({contains:target=>target===marker,focus:()=>effects.push({type:'focus',index}),getRootNode:()=>({activeElement:activeElement()})}));
 const selectorRef={current:{nativeElement:{contains:target=>markers.includes(target)},startInput:fields[0],endInput:fields[1],focus:options=>effects.push({type:'focus',index:typeof options==='number'?options:options?.index??0,...(options?.preventScroll?{preventScroll:true}:{})})}},popupRef={current:{contains:target=>target===popupMarker}},document={get activeElement(){return activeElement();}};
 const [mergedOpen,setMergeOpen]=useOpen(open,defaultOpen,disabled,onOpenChange);
 ${rangeDeclaration("triggerOpen")}
 const [mergedValue,setInnerValue,getCalendarValue,triggerCalendarChange,triggerOk]=useInnerValue(generateConfig,locale,formatList,true,false,defaultValue,value,onCalendarChange,onOk),calendarValue=getCalendarValue();
 const isInternalPickerElement=target=>!!target;
 const [focused,onFieldFocus,onFieldBlur]=useFocusEvents(isInternalPickerElement,(index,event)=>onFocus(event,{range:getActiveRange(index)}),(index,event)=>onBlur(event,{range:getActiveRange(index)}),()=>triggerOpen(false));
 const filledProps={generateConfig,locale,picker,onChange,allowEmpty,order};
 const [flushSubmit,triggerSubmitChange,resetValue]=useRangeValue(filledProps,mergedValue,setInnerValue,getCalendarValue,triggerCalendarChange,disabled,formatList,isInvalidateDate);
 ${rangeDeclaration("triggerFieldCalendarChange")}
 ${rangeDeclaration("flushFieldSubmit")}
 ${rangeDeclaration("enabledFieldCount")}
 const [rangeValueIndex,activeIndex,forceFocus,triggeredFields,triggerRangeValueChange,resetRangeValueChange]=useRangeValueChange(enabledFieldCount,needConfirm,allowEmpty,getCalendarValue,triggerFieldCalendarChange,flushFieldSubmit,resetValue);
 useFocusLock(rangeValueIndex,forceFocus,selectorRef,popupRef,triggerOpen);
 ${rangeDeclaration("mergedShowTime")}
 const [modes,setModes]=h.scope('RangeMode',()=>useControlledState([picker,picker],spec.modeControlled?spec.mode:undefined));
 ${rangeDeclaration("mergedMode")}
 ${rangeDeclaration("internalMode")}
 ${rangeDeclaration("multiplePanel")}
 const mergedShowNow=sourceShowNow(picker,mergedMode,showNow,showToday,true);
 const mergedDisabledDate=useRangeDisabledDate(calendarValue,disabled,activeIndex,triggeredFields,generateConfig,locale,disabledDate);
 const [submitInvalidates,onSelectorInvalid]=useFieldsInvalidate(calendarValue,isInvalidateDate,allowEmpty);
 const [currentPickerValue,setCurrentPickerValue]=useRangePickerValue(generateConfig,locale,calendarValue,modes,mergedOpen,focused,activeIndex,internalPicker,multiplePanel,defaultPickerValue,pickerValue,mergedShowTime?.defaultOpenValue,onPickerValueChange,minDate,maxDate);
 ${rangeDeclaration("triggerModeChange")}
 ${rangeDeclaration("fillCalendarValue")}
 ${rangeDeclaration("triggerPartConfirm")}
 ${rangeDeclaration("onSelectorClick")}
 ${rangeDeclaration("onSelectorClear")}
 const [hoverSource,setHoverSource]=h.value('Range/hoverSource',null),[internalHoverValues,setInternalHoverValues]=h.value('Range/internalHoverValues',null);
 ${rangeDeclaration("hoverValues")}
 ${rangeDeclaration("showWeakHover")}
 ${rangeDeclaration("activeHoverValue")}
 ${effect(sources.rangePicker, "setInternalHoverValues(null)", "RangePicker")}
 ${rangeDeclaration("onSetHover")}
 ${rangeDeclaration("onPresetHover")}
 ${rangeDeclaration("onPresetSubmit")}
 ${rangeDeclaration("onNow")}
 ${rangeDeclaration("onPanelHover")}
 ${rangeDeclaration("onPanelFocus")}
 ${rangeDeclaration("onPanelSelect")}
 ${rangeDeclaration("onPopupClose")}
 ${rangeDeclaration("panelValue")}
 ${rangeDeclaration("isPopupInvalidateDate")}
 ${rangeDeclaration("onSelectorChange")}
 ${rangeDeclaration("onSelectorInputChange")}
 ${rangeDeclaration("onSelectorFocus")}
 ${rangeDeclaration("onSelectorBlur")}
 ${rangeDeclaration("onSelectorKeyDown")}
 ${effect(sources.rangePicker, "triggerModeChange(null, picker, false)", "RangePicker")}
 const [getInputProps]=useInputProps({id:[undefined,undefined],placeholder:[undefined,undefined],format:formatList,maskFormat:maskFormat?.format,generateConfig,locale,preserveInvalidOnBlur,inputReadOnly,onSubmit:()=>triggerPartConfirm(null,'keyboard-submit'),onFocus:onSelectorFocus,onBlur:onSelectorBlur,onInputChange:onSelectorInputChange,onInvalid:onSelectorInvalid,open:mergedOpen,onOpenChange:triggerOpen,onKeyDown:onSelectorKeyDown,onChange:onSelectorChange,value:hoverValues,invalid:submitInvalidates,disabled,activeIndex:focused||mergedOpen?activeIndex:null,activeHelp:!!internalHoverValues,allHelp:!!internalHoverValues&&hoverSource==='preset',picker});
 const inputs=[getInputProps(0),getInputProps(1)];
 const rawInputs=inputs.map((props,index)=>h.scope('RangeInput'+index,()=>sourceInput(h,props,useLockEffect,generateConfig,maskFormat,()=>triggerOpen(true)))),valueList=panelValue?[panelValue]:[],filterEmpty=list=>list.filter(Boolean),defaultOpenValue=toArray(showTime?.defaultOpenValue)[activeIndex],onSelect=onPanelSelect,onSubmit=()=>triggerPartConfirm(undefined,'confirm');
 const isTimePickerEmptyValue=${value(sources.popup, "isTimePickerEmptyValue")};
 const footerSubmitValue=(${value(sources.popup, "footerSubmitValue")});
 const popupPanelValue=${value(sources.popup, "popupPanelValue")};
 function footerSubmit(){const onOk=triggerOk;return (${value(sources.popup, "onFooterSubmit")})();}
 const [getValidTime]=useTimeInfo(generateConfig,mergedShowTime,generateConfig.getNow());
 state.value=rangeLogical(mergedValue);state.calendar=rangeLogical(getCalendarValue());state.submit=rangeLogical(h.submitValue());state.open=!!mergedOpen;state.focused=focused;state.active=rangeValueIndex;state.activeIndex=activeIndex;state.mode=rangeCopy(modes);state.pickerValue=h.pickerValues().map(readDateValue);state.text=rawInputs.map(input=>input.inputValue);state.invalid=[!!submitInvalidates[0],!!submitInvalidates[1]];state.hover=internalHoverValues?rangeLogical(internalHoverValues):null;
 return {generateConfig,locale,picker,mergedMode,internalMode,multiplePanel,mergedShowNow,inputs,rawInputs,onSelectorFocus,onSelectorBlur,onPanelFocus,onPanelSelect,onFieldBlur,onSelectorClear,triggerOpen,setCurrentPickerValue,triggerModeChange,onSelectorClick,onPanelHover,onSetHover,onPresetSubmit,onNow,getValidTime,disabledDate:mergedDisabledDate,triggerRangeValueChange,rangeValueIndex,activeIndex,mergedOpen,footerSubmit,selectorValues:hoverValues,calendarValue,footerSubmitValue,popupPanelValue,isInvalidateDate:isPopupInvalidateDate,showTime:mergedShowTime,showWeakHover,activeHoverValue,hoverValues,helped:!!internalHoverValues,now:generateConfig.getNow(),currentPickerValue,document,activeElement};
}
`;
code += declare(
  await read("@rc-component/picker", "es/PickerInput/hooks/useShowNow.js"),
  "useShowNow",
).replace("function useShowNow", "function sourceShowNow");
code += `
const rangeContextKey=${JSON.stringify(`useRangeValueChange:${named(sources.field, "triggeredFieldsRef").initializer.pos}`)};
function readRangeRenderContext(value){const record=item=>item!==null&&typeof item==='object'&&!Array.isArray(item)&&(Object.getPrototypeOf(item)===Object.prototype||Object.getPrototypeOf(item)===null);if(!record(value)||Object.keys(value).length!==1||!Object.hasOwn(value,'triggeredFields')||!Array.isArray(value.triggeredFields)||value.triggeredFields.length>2)throw Error('datepicker range: invalid render context');const indices=new Set(),triggeredFields=[];for(const field of value.triggeredFields){if(!record(field)||Object.keys(field).length!==2||!Object.hasOwn(field,'index')||!Object.hasOwn(field,'modified')||(field.index!==0&&field.index!==1)||typeof field.modified!=='boolean'||indices.has(field.index))throw Error('datepicker range: invalid triggered field');indices.add(field.index);triggeredFields.push({index:field.index,modified:field.modified});}return {triggeredFields};}
export function rangeRenderContext(state){if(state?.range!==true||state.version!==1||!state.memory||typeof state.memory!=='object')throw Error('datepicker range: invalid state for render context');return readRangeRenderContext({triggeredFields:state.memory[rangeContextKey]});}
export function initialRange(spec){if(spec.range!==true)throw Error('datepicker range: range spec required');const state={range:true,version:1,value:[],calendar:[],submit:[],text:['',''],invalid:[false,false],open:false,focused:false,active:null,activeIndex:0,mode:[spec.picker||'date',spec.picker||'date'],pickerValue:[clone(spec.now),clone(spec.now)],hover:null,representation:rangeRepresentation(spec),memory:{}};if(spec.renderContext!==undefined)state.memory[rangeContextKey]=readRangeRenderContext(spec.renderContext).triggeredFields;if(spec.activeIndex!==undefined){if(spec.activeIndex!==0&&spec.activeIndex!==1)throw Error('datepicker range: invalid initial field index');state.memory[${JSON.stringify(`useRangeValueChange:${named(sources.field, "lastValidIndexRef").initializer.pos}`)}]=spec.activeIndex;}const h=host(state,[]);h.reset();renderRange(state,spec,h,[]);return snapshotRange(state);}
export function transitionRange(previous,actions,spec){if(previous?.version!==1||previous.range!==true||spec.range!==true)throw Error('datepicker range: snapshot mode mismatch');const state=restoreRange(previous),effects=[],h=host(state,effects);state.representation=rangeRepresentation(spec,state.representation);const previousOpen=state.open;let api,closeAcknowledged=false;
 function settle(){for(let count=0;count<20;count++){h.reset();api=renderRange(state,spec,h,effects);if(state.open)delete h.data.__awaitingPopupClosed;else if(previousOpen&&!closeAcknowledged)h.data.__awaitingPopupClosed=true;h.drain(!!h.data.__awaitingPopupClosed);if(!h.dirty)return;}throw Error('datepicker range: source effects did not settle');}
 settle();for(const action of Array.isArray(actions)?actions:[actions]){const index=action.index??state.activeIndex;if(index!==0&&index!==1)throw Error('datepicker range: invalid field index');const event={key:action.key,defaultPrevented:!!action.defaultPrevented,preventDefault(){this.defaultPrevented=true;},relatedTarget:action.relatedInternal?{}:null,target:{hasAttribute:()=>!!action.disabledTarget,getRootNode:()=>({activeElement:api.activeElement()})},currentTarget:{focus:options=>effects.push({type:'focus',index,...options})}};
 if(action.type==='input')api.rawInputs[index].onInternalChange({target:{value:action.text}});
 else if(action.type==='focus'){h.data.__domFocus=action.source==='panel'?'panel':index;if(action.source==='panel')api.onPanelFocus(event);else api.rawInputs[index].onFocus(event);}
 else if(action.type==='blur'){h.data.__domFocus=action.relatedInternal?'panel':null;if(action.source==='panel')api.onFieldBlur(index,'panel',event);else api.rawInputs[index].onBlur(event);}
 else if(action.type==='key')api.rawInputs[index].onKeyDown(event);
 else if(action.type==='maskPointer')api.rawInputs[index].onMaskPointer?.(action.caret);
 else if(action.type==='maskPaste')api.rawInputs[index].onMaskPaste?.(action.text);
 else if(action.type==='select')api.onPanelSelect(rangeProjectSelection(action.value,state,spec));
 else if(action.type==='clear')api.onSelectorClear();
 else if(action.type==='confirm')api.footerSubmit();
 else if(action.type==='open')api.triggerOpen(!!action.open,{force:action.force,inherit:action.inherit});
 else if(action.type==='openFrame'){if(h.data.__pendingOpen===action.id){delete h.data.__pendingOpen;h.openCommit();}}
 else if(action.type==='inputFrame')h.commitInput(action.id);
 else if(action.type==='popupClosed'){if(!api.mergedOpen)api.triggerRangeValueChange(api.rangeValueIndex??api.activeIndex,'popupClose');closeAcknowledged=true;delete h.data.__awaitingPopupClosed;}
 else if(action.type==='pickerValue')api.setCurrentPickerValue(rangeProjectSelection(action.value,state,spec),action.source||'panel');
 else if(action.type==='mode')api.triggerModeChange(action.value?rangeProjectSelection(action.value,state,spec):null,action.mode);
 else if(action.type==='click'){if(!action.focusedWithin)h.data.__domFocus=null;api.onSelectorClick(event);}
 else if(action.type==='hover')api.onPanelHover(action.value?rangeProjectSelection(action.value,state,spec):null);
 else if(action.type==='hoverRange'||action.type==='preset'){const admitted=admitRange(action.values),values=admitted?.map(value=>value?rangeProjectSelection(value,state,spec):value)??admitted;if(action.type==='hoverRange')api.onSetHover(values,action.source);else api.onPresetSubmit(values);}
 else if(action.type==='now'){const now=rangeProjectSelection(api.getValidTime(api.now),state,spec);if(!api.disabledDate(now,{type:api.mergedMode}))api.onNow(now);}
 else if(action.type!=='sync')throw Error('datepicker range: unsupported action');}
 settle();if(previousOpen&&!state.open&&!closeAcknowledged)effects.push({type:'popupClosed'});return {state:snapshotRange(state),effects:rangeCopy(effects)};}
function rangeAPI(previous,spec){const state=restoreRange(previous),h=host(state,[]);h.reset();return {state,api:renderRange(state,spec,h,[])};}
export function rangeRenderValues(state,spec){return rangeLogical(rangeAPI(state,spec).api.calendarValue);}
export function rangePresentation(previous,spec){const {state,api}=rangeAPI(previous,spec),value=api.selectorValues,disabled=separateConfig(spec.disabled,false),isReactRenderable=Boolean,clearIcon=spec.allowClear===false?null:true,mode=api.mergedMode,now=api.now,disabledDate=api.disabledDate;
 const showClear=${value(sources.rangeSelector, "showClear")};
 const nowDisabled=${value(sources.footer, "nowDisabled")};
 const footerSubmitValue=api.footerSubmitValue,isInvalid=api.isInvalidateDate,okDisabled=(${transformed(named(sources.popup, "disableSubmit").initializer.arguments[0], sources.popup, "disableSubmit")})();
 return {showClear:!!showClear,nowDisabled,okDisabled,helped:api.helped,showNow:api.mergedShowNow,multiplePanel:api.multiplePanel,activeIndex:api.activeIndex,mode,inputs:api.inputs.map((input,index)=>{const maskSelection=api.rawInputs[index].maskSelection;return {text:state.text[index],size:input.size,active:input.active,helped:!!input.helped,disabled:!!input.disabled,invalid:!!input.invalid,readOnly:!!input.readOnly,...(maskSelection?{maskSelection}:{})};})};}
function panelProjection(state,spec){const {api}=rangeAPI(state,spec),currentPickerValue=api.currentPickerValue,base={now:spec.now,locale:api.locale,...(spec.prefixCls===undefined?{}:{prefixCls:spec.prefixCls}),...(spec.showWeek===undefined?{}:{showWeek:spec.showWeek}),picker:api.picker,mode:api.mergedMode,pickerValue:currentPickerValue,values:toArray(api.popupPanelValue).filter(Boolean).map(readDateValue),disabledDate:api.disabledDate,...(api.showWeakHover&&api.activeHoverValue?{hoverValue:[api.activeHoverValue]}:{hoverRangeValue:api.hoverValues}),...(spec.minDate?{minDate:rangeProjectSelection(spec.minDate,state,spec)}:{}),...(spec.maxDate?{maxDate:rangeProjectSelection(spec.maxDate,state,spec)}:{})};return {api,base};}
export function rangePanelInputs(state,spec){const {api,base}=panelProjection(state,spec);if(api.mergedMode==='time')return [];if(!api.multiplePanel)return [{side:'left',input:base}];return [{side:'left',input:{...base,hideNext:true}},{side:'right',input:{...base,pickerValue:offsetPanelDate(api.generateConfig,api.picker,base.pickerValue,1),hidePrev:true}}];}
export function rangePanelPlan(state,action,spec,side='left'){const {api,base}=panelProjection(state,spec),input=api.mergedMode==='time'?{...base,picker:'time',mode:'time'}:rangePanelInputs(state,spec).find(panel=>panel.side===side)?.input;if(!input)throw Error('datepicker range: unavailable panel side');const source=panelEventPlan(input,action),actions=[],onPickerValueChange=value=>actions.push({type:'pickerValue',value,source:'panel'}),internalOffsetDate=(date,offset)=>offsetPanelDate(api.generateConfig,api.picker,date,offset);
 const onSecondPickerValueChange=${value(sources.popupPanel, "onSecondPickerValueChange")};
 for(const event of source.events){if(event.type==='select')actions.push({type:'select',value:event.value});else if(event.type==='pickerValueChange'){if(side==='right')onSecondPickerValueChange(event.value);else onPickerValueChange(event.value);}else if(event.type==='panelChange')actions.push({type:'mode',mode:event.mode,...(event.value===undefined?{}:{value:event.value})});}return actions;}
export function rangeTimeInput(state,spec){const {api}=rangeAPI(state,spec);if(!api.showTime)throw Error('datepicker range: no time panel');return {now:rangeProjectSelection(spec.now,state,spec),locale:api.locale,values:toArray(api.popupPanelValue).filter(Boolean).map(readDateValue),pickerValue:readDateValue(api.currentPickerValue),time:api.showTime};}
export const rangePopupRetries=${print(find(sources.popup, (node) => ts.isCallExpression(node) && node.expression.getText(sources.popup) === "setRetryTimes" && ts.isNumericLiteral(node.arguments[0])).arguments[0], sources.popup)};
export function rangePopupLayout(input){let {retryTimes}=input,arrowOffset,containerOffset;const range=true,rtl=input.rtl,containerWidth=input.containerWidth,[activeInputLeft,activeInputRight,selectorWidth]=input.activeInfo,wrapperRef={current:input.wrapperRect?{getBoundingClientRect:()=>input.wrapperRect}:null},arrowRef={current:{offsetWidth:input.arrowWidth}},setRetryTimes=next=>{retryTimes=next(retryTimes);},setArrowOffset=next=>{arrowOffset=next;},setContainerOffset=next=>{containerOffset=next;};
 (${transformed(find(sources.popup, (node) => ts.isCallExpression(node) && node.expression.getText(sources.popup) === "React.useEffect" && node.arguments[0].getText(sources.popup).includes("const arrowWidth")).arguments[0], sources.popup, "RangePopup")})();return {retryTimes,...(arrowOffset===undefined?{}:{arrowOffset}),...(containerOffset===undefined?{}:{containerOffset})};}
export function rangeActiveBar(inputRect,parentRect,previous={position:'absolute',width:0}){let style=previous,activeInfo;const activeIndex=0,getInput=()=>inputRect?{nativeElement:{getBoundingClientRect:()=>inputRect}}:null,rootRef={current:{getBoundingClientRect:()=>parentRect}},setActiveBarStyle=next=>{style=next(style);},onActiveInfo=next=>{activeInfo=next;};
 (${transformed(named(sources.rangeSelector, "syncActiveOffset").initializer.arguments[0], sources.rangeSelector, "RangeActiveBar")})();return {style,...(activeInfo===undefined?{}:{activeInfo})};}
`;
await writeFile(path.join(root, "components/datepicker/native_gen.mjs"), code);
await writeFile(
  path.join(root, "components/datepicker/native_gen.d.mts"),
  `// Code generated by tools/web/datepicker-source.mjs. DO NOT EDIT.
import type { DateValue, JSONValue } from "../../internal/browser/generated/protocol.js";
import type { Input as PanelInput, Locale, Mode as PanelMode, Picker as PanelPicker } from "../../internal/pickerpanel/native_gen.mjs";
import type {TimeOptions,Input as TimeInput} from "../../internal/pickertime/native_gen.mjs";
export type Mode = PanelMode | "time";
export type Picker = PanelPicker | "time";
export declare function getPlaceholder(locale:{lang:{placeholder?:string;yearPlaceholder?:string;quarterPlaceholder?:string;monthPlaceholder?:string;weekPlaceholder?:string};timePickerLocale:{placeholder?:string}},picker:Picker,customizePlaceholder?:string|null):string|undefined;
export declare function getRangePlaceholder(locale:{lang:{rangePlaceholder?:[string,string];rangeYearPlaceholder?:[string,string];rangeQuarterPlaceholder?:[string,string];rangeMonthPlaceholder?:[string,string];rangeWeekPlaceholder?:[string,string]};timePickerLocale:{rangePlaceholder?:[string,string]}},picker:Picker,customizePlaceholder?:[string,string]|null):[string,string]|undefined;
export type ValueKind = "date-only" | "local-datetime" | "offset-datetime" | "zoned-instant";
/** null is the native empty sentinel inside this private state machine. */
export type LogicalDate = DateValue | null;
export interface Spec {
  showWeek?:boolean;
  previewValue?:boolean;
  multiple?:false;
  order?:boolean;
  now: DateValue;
  locale: Locale;
  picker?: Picker;
  prefixCls?:string;
  time?:TimeOptions;
  showTime?:boolean|TimeOptions;
  value?: LogicalDate;
  defaultValue?: LogicalDate;
  controlled?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  openControlled?: boolean;
  pickerValue?: DateValue;
  defaultPickerValue?: DateValue;
  pickerValueControlled?: boolean;
  mode?: Mode;
  modeControlled?: boolean;
  format?: string | string[];
  displayFormats?: (string | ((value:DateValue)=>string))[];
  formatMask?: boolean;
  needConfirm?: boolean;
  showNow?:boolean;
  disabled?: boolean;
  allowClear?: boolean;
  inputReadOnly?: boolean;
  preserveInvalidOnBlur?: boolean;
  minDate?: DateValue;
  maxDate?: DateValue;
  disabledDate?: PanelInput["disabledDate"];
  valueKind: ValueKind;
  valueZone?: string;
  valueKindExplicit: boolean;
  valueOffsetSeconds?: number;
  valueOffsetExplicit: boolean;
}
export interface MultipleSpec extends Omit<Spec,"multiple"|"value"|"defaultValue"|"showTime"> {
  multiple:true;
  values?:DateValue[]|null;
  defaultValues?:DateValue[]|null;
  maxTagCount?:number|"responsive";
}
export type AnySpec = Spec|MultipleSpec;
export interface Representation { kind: ValueKind; offsetSeconds?: number; zone?: string; preferredOffset?: number; }
export interface State {
  multiple?:false;
  version: 1;
  value: LogicalDate;
  calendar: LogicalDate;
  submit: LogicalDate;
  text: string;
  invalid: boolean;
  open: boolean;
  focused: boolean;
  active: number | null;
  hover: LogicalDate;
  pickerValue: DateValue;
  mode: Mode;
  representation: Representation;
  /** Original hook refs and field frontiers; only this module interprets them. */
  memory: Record<string, JSONValue>;
}
/** Native null slots can remain after clear with order=false; model events retain their own null/[] boundary. */
export interface MultipleState extends Omit<State,"multiple"|"value"|"calendar"|"submit"> {
  multiple:true;
  value:LogicalDate[];
  calendar:LogicalDate[];
  submit:LogicalDate[];
}
export type AnyState = State|MultipleState;
export type MaskAction = {type:"maskPointer";caret?:number}|{type:"maskPaste";text:string};
export type MaskSelection = [start:number,end:number];
export type Action =
  | MaskAction
  | {type:"sync"}
  | {type:"input"; text:string}
  | {type:"inputFrame";id:number}
  | {type:"click";focusedWithin:boolean}
  | {type:"hover";value:LogicalDate;source?:"cell"|"preset"}
  | {type:"preset";value:DateValue}
  | {type:"now"}
  | {type:"focus"; source?:"input"|"panel"}
  | {type:"blur";source?:"input"|"panel";relatedInternal:boolean;disabledTarget?:boolean}
  | {type:"key";key:string;defaultPrevented?:boolean}
  | {type:"select";value:DateValue;mode?:Mode}
  | {type:"tagRemove";value:DateValue}
  | {type:"clear"}
  | {type:"confirm"}
  | {type:"open";open:boolean;force?:boolean;inherit?:boolean}
  | {type:"openFrame";id:number}
  | {type:"popupClosed"}
  | {type:"pickerValue";value:DateValue;source?:"panel"|"reset"}
  | {type:"mode";mode:Mode;value?:DateValue};
export type Effect =
  | {type:"change"|"calendarChange"|"ok";value?:LogicalDate;dateString?:string|null}
  | {type:"openChange";open:boolean}
  | {type:"pickerValueChange";value:DateValue;source:"reset"|"panel";mode:Mode}
  | {type:"panelChange";value?:LogicalDate;mode:Mode}
  | {type:"scheduleOpen"|"cancelOpen"|"scheduleInput"|"cancelInput";id:number}
  | {type:"focus";preventScroll?:boolean}
  | {type:"focusEvent"|"blurEvent"|"clear"|"popupClosed"};
export type MultipleEffect = Exclude<Effect,{type:"change"|"calendarChange"|"ok"}> | {type:"change"|"calendarChange"|"ok";value?:LogicalDate[]|null;dateString?:string[]|null};
export type AnyEffect = Effect|MultipleEffect;
export interface Result {state:State;effects:Effect[];}
export interface MultipleResult {state:MultipleState;effects:MultipleEffect[];}
export type AnyResult = Result|MultipleResult;
export declare function initial(spec:MultipleSpec):MultipleState;
export declare function initial(spec:Spec):State;
export declare function initial(spec:AnySpec):AnyState;
/** Actions from one original synchronous handler share a render/effect boundary. */
export declare function transition(state:MultipleState,action:Action|readonly Action[],spec:MultipleSpec):MultipleResult;
export declare function transition(state:State,action:Action|readonly Action[],spec:Spec):Result;
export declare function transition(state:AnyState,action:Action|readonly Action[],spec:AnySpec):AnyResult;
/** Explicit projection into the adopted value domain; never infers it from now. */
export declare function projectSelection(value:DateValue,state:AnyState,spec:AnySpec):DateValue;
export declare function panelInput(state:AnyState,spec:AnySpec):PanelInput;
export declare function renderValues(state:AnyState,spec:AnySpec):DateValue[];
export declare function timeInput(state:AnyState,spec:AnySpec):TimeInput;

export declare const placements: Record<"bottomLeft"|"bottomRight"|"topLeft"|"topRight", {points:string[];offset:number[];overflow:{adjustX:number;adjustY:number}}> ;

export declare function pendingFrames(state:AnyState):Effect[];
export interface SinglePresentation {showClear:boolean;nowDisabled:boolean;okDisabled:boolean;showNow:boolean;popupShowNow:boolean;helped:boolean;inputSize:number;maskSelection?:MaskSelection;}
export interface Tag {key:string;value:DateValue;label:string;disabled:boolean;closable:boolean;}
export interface MultiplePresentation extends Omit<SinglePresentation,"inputSize"> {multiple:true;tags:Tag[];inputValue:string;maxTagCount?:number|"responsive";}
export declare function presentation(state:MultipleState,spec:MultipleSpec):MultiplePresentation;
export declare function presentation(state:State,spec:Spec):SinglePresentation;
export declare function presentation(state:AnyState,spec:AnySpec):SinglePresentation|MultiplePresentation;
export declare function multipleRestLabel(omittedCount:number):string;

/** Range keeps two logical slots. Tagged undefined/null dates remain distinct at admission. */
export type RangeValue = [LogicalDate|undefined,LogicalDate|undefined];
export type RangeIndex = 0|1;
export type RangeSide = "left"|"right";
export interface RangeRenderContext {triggeredFields:{index:RangeIndex;modified:boolean}[];}
export interface RangeTimeOptions extends Omit<TimeOptions,"defaultOpenValue"> {defaultOpenValue?:RangeValue;}
export interface RangeSpec extends Omit<Spec,"multiple"|"value"|"defaultValue"|"disabled"|"mode"|"pickerValue"|"defaultPickerValue"|"showTime"|"time"|"disabledDate"> {
 range:true;
 /** Private initial window frontier for SSR/Renderer; not a controlled store. */
 activeIndex?:RangeIndex;
 /** Original bounded field history, seeded only when creating the state. */
 renderContext?:RangeRenderContext;
 showNow?:boolean;
 values?:RangeValue|null;
 defaultValues?:RangeValue|null;
 disabled?:boolean|[boolean,boolean];
 allowEmpty?:boolean|[boolean,boolean];
 mode?:[Mode,Mode];
 pickerValue?:DateValue|RangeValue|null;
 defaultPickerValue?:DateValue|RangeValue|null;
 showTime?:boolean|RangeTimeOptions;
 time?:RangeTimeOptions;
 disabledDate?:(value:DateValue,info:{type:Mode|"week";from?:DateValue})=>boolean;
}
export interface RangeState {
 range:true;version:1;
 value:LogicalDate[];calendar:LogicalDate[];submit:LogicalDate[];
 text:[string,string];invalid:[boolean,boolean];
 open:boolean;focused:boolean;active:number|null;activeIndex:RangeIndex;
 mode:[Mode,Mode];pickerValue:[DateValue,DateValue];
 hover:LogicalDate[]|null;representation:Representation;
 memory:Record<string,JSONValue>;
}
export type RangeAction = Exclude<Action,MaskAction|{type:"input"|"focus"|"blur"|"key"|"hover"|"tagRemove"|"preset"}> |
 (MaskAction & {index:RangeIndex})|
 {type:"input";index:RangeIndex;text:string}|
 {type:"focus";index:RangeIndex;source?:"input"|"panel"}|
 {type:"blur";index:RangeIndex;source?:"input"|"panel";relatedInternal:boolean;disabledTarget?:boolean}|
 {type:"key";index:RangeIndex;key:string;defaultPrevented?:boolean}|
 {type:"hover";value:LogicalDate;source?:"cell"}|
 {type:"hoverRange";values:RangeValue|null;source:"preset"}|
 {type:"preset";values:RangeValue};
export type RangeEffect = Exclude<Effect,{type:"change"|"calendarChange"|"ok"|"panelChange"|"pickerValueChange"|"focus"|"focusEvent"|"blurEvent"}>|
 {type:"change"|"calendarChange"|"ok";value?:LogicalDate[]|null;dateString?:string[]|null;range?:"start"|"end"}|
 {type:"panelChange";value:LogicalDate[];mode:[Mode,Mode]}|
 {type:"pickerValueChange";value:[DateValue,DateValue];source:"reset"|"panel";range:"start"|"end";mode:[Mode,Mode]}|
 {type:"focus";index:RangeIndex;preventScroll?:boolean}|
 {type:"focusEvent"|"blurEvent";range:"start"|"end"};
export interface RangeResult {state:RangeState;effects:RangeEffect[];}
interface RangeInputPresentation {text:string;size:number;active:boolean;helped:boolean;disabled:boolean;invalid:boolean;readOnly:boolean;maskSelection?:MaskSelection;}
export interface RangePresentation {
 showClear:boolean;nowDisabled:boolean;okDisabled:boolean;helped:boolean;
 showNow:boolean;multiplePanel:boolean;activeIndex:RangeIndex;mode:Mode;
 inputs:[RangeInputPresentation,RangeInputPresentation];
}
export interface RangePanelInput {side:RangeSide;input:PanelInput;}
export declare function initialRange(spec:RangeSpec):RangeState;
export declare function transitionRange(state:RangeState,action:RangeAction|readonly RangeAction[],spec:RangeSpec):RangeResult;
export declare function rangePresentation(state:RangeState,spec:RangeSpec):RangePresentation;
export declare function rangePanelInputs(state:RangeState,spec:RangeSpec):RangePanelInput[];
/** Maps the original panel's synchronous callbacks into one Range handler batch. */
export declare function rangePanelPlan(state:RangeState,action:import("../../internal/pickerpanel/native_gen.mjs").Action,spec:RangeSpec,side?:RangeSide):RangeAction[];
export declare function rangeTimeInput(state:RangeState,spec:RangeSpec):TimeInput;
export declare function rangeProjectSelection(value:DateValue,state:RangeState,spec:RangeSpec,index?:RangeIndex):DateValue;
export declare function rangeRenderValues(state:RangeState,spec:RangeSpec):LogicalDate[];
export declare function rangeRenderContext(state:RangeState):RangeRenderContext;
export declare function pendingFrames(state:RangeState):RangeEffect[];
export declare const rangePopupRetries:number;
export declare function rangePopupLayout(input:{activeInfo:[number,number,number];containerWidth:number;arrowWidth:number;wrapperRect?:{left:number;right:number;height:number};rtl:boolean;retryTimes:number}):{retryTimes:number;arrowOffset?:number;containerOffset?:number};
export declare function rangeActiveBar(inputRect:{left:number;right:number;width:number}|null,parentRect:{left:number;width:number},previous?:{position:string;width:number;left?:number}):{style:{position:string;width:number;left?:number};activeInfo?:[number,number,number]};
`,
);
const formatted = spawnSync(
  path.join(root, "tools/web/node_modules/.bin/biome"),
  ["check", "--write", path.join(root, "components/datepicker/native_gen.mjs")],
  { cwd: root, encoding: "utf8" },
);
if (formatted.status !== 0) throw Error(formatted.stdout + formatted.stderr);
console.log("DatePicker: fixed single source state/field/parse/open/keyboard rules generated");
