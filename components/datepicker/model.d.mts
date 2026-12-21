import type { DateValue, JSONValue } from "../../internal/browser/generated/protocol.js";
import type { Input as PanelInput, Locale, Mode as PanelMode, Picker as PanelPicker } from "../../internal/pickerpanel/model.mjs";
import type {TimeOptions,Input as TimeInput} from "../../internal/pickertime/model.mjs";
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
export declare function rangePanelPlan(state:RangeState,action:import("../../internal/pickerpanel/model.mjs").Action,spec:RangeSpec,side?:RangeSide):RangeAction[];
export declare function rangeTimeInput(state:RangeState,spec:RangeSpec):TimeInput;
export declare function rangeProjectSelection(value:DateValue,state:RangeState,spec:RangeSpec,index?:RangeIndex):DateValue;
export declare function rangeRenderValues(state:RangeState,spec:RangeSpec):LogicalDate[];
export declare function rangeRenderContext(state:RangeState):RangeRenderContext;
export declare function pendingFrames(state:RangeState):RangeEffect[];
export declare const rangePopupRetries:number;
export declare function rangePopupLayout(input:{activeInfo:[number,number,number];containerWidth:number;arrowWidth:number;wrapperRect?:{left:number;right:number;height:number};rtl:boolean;retryTimes:number}):{retryTimes:number;arrowOffset?:number;containerOffset?:number};
export declare function rangeActiveBar(inputRect:{left:number;right:number;width:number}|null,parentRect:{left:number;width:number},previous?:{position:string;width:number;left?:number}):{style:{position:string;width:number;left?:number};activeInfo?:[number,number,number]};

export declare function projectView(state: AnyState, spec: AnySpec): {
  presentation(): SinglePresentation | MultiplePresentation;
  panelInput(): PanelInput;
  timeInput(): TimeInput;
};
export declare function projectRangeView(state: RangeState, spec: RangeSpec): {
  presentation(): RangePresentation;
  panelInputs(): RangePanelInput[];
  timeInput(): TimeInput;
};
