import type { DateValue } from "../browser/generated/protocol.js";
import type { Locale } from "../pickerpanel/model.mjs";
export type ColumnType = "hour" | "minute" | "second" | "millisecond" | "meridiem";
export type UnitValue = number | "am" | "pm";
export interface DisabledTime { disabledHours?:()=>number[]; disabledMinutes?:(hour:number)=>number[]; disabledSeconds?:(hour:number,minute:number)=>number[]; disabledMilliseconds?:(hour:number,minute:number,second:number)=>number[]; }
export interface TimeOptions { format?:string; showHour?:boolean; showMinute?:boolean; showSecond?:boolean; showMillisecond?:boolean; use12Hours?:boolean; hourStep?:number; minuteStep?:number; secondStep?:number; millisecondStep?:number; hideDisabledOptions?:boolean; changeOnScroll?:boolean; defaultOpenValue?:DateValue; disabledTime?:(date:DateValue,range?:"start"|"end",info?:{from?:DateValue})=>DisabledTime; }
export interface TimeSpec { multiple?:boolean;now:DateValue;locale:Locale;picker?:"date"|"time"|"month"|"quarter"|"year"|"week";format?:string|string[];needConfirm?:boolean;time?:TimeOptions;showTime?:boolean|TimeOptions; }
export interface ResolvedTime { picker:"date"|"time"|"month"|"quarter"|"year"|"week";internalPicker:"date"|"time"|"datetime"|"month"|"quarter"|"year"|"week";complexPicker:boolean;needConfirm:boolean;locale:Locale;showTime:TimeOptions|null;formatList:string[]; }
export interface Input { now:DateValue;locale:Locale;values:DateValue[];pickerValue:DateValue;time:TimeOptions; }
export interface Unit {label:string;value:UnitValue;disabled:boolean;selected:boolean;}
export interface Column {type:ColumnType;value:UnitValue|null;optionalValue?:number|null;units:Unit[];}
export interface Panel {headerText:string;columns:Column[];}
export type Event = {type:"select"|"hover";value:DateValue|null}|{type:"doubleClick"};
export type Action = {type:"select"|"hover"|"doubleClick";column:ColumnType;value:UnitValue}|{type:"leave";column:ColumnType};
export declare function projectValue(value:DateValue,representation:{kind:"date-only"|"local-datetime"|"offset-datetime"|"zoned-instant";offsetSeconds?:number;zone?:string;preferredOffset?:number},environment:{now:DateValue;locale:Locale}):DateValue;
export declare function resolveTimeConfig(spec:TimeSpec):ResolvedTime;
export declare function buildTimePanel(input:Input):Panel;
export declare function timeEvent(input:Input,action:Action):Event[];
export declare function dateTimeEvent(input:Input,action:{type:"select"|"hover";value:DateValue|null}):Event[];
/** Original useTimeInfo; generateConfig is the shared dateengine adapter. */
export declare function timeInfo(generateConfig:Record<string,any>,options?:TimeOptions,date?:DateValue):[getValidTime:(next:DateValue,certainDate?:DateValue)=>DateValue,hours:Omit<Unit,"selected">[],minutes:(hour:number)=>Omit<Unit,"selected">[],seconds:(hour:number,minute:number)=>Omit<Unit,"selected">[],milliseconds:(hour:number,minute:number,second:number)=>Omit<Unit,"selected">[]];
export declare function flattenUnits(units:readonly {label:unknown;value:UnitValue;disabled?:boolean}[]):string;
export declare const scrollDelay:number;
export interface ScrollProps {locale:Locale;units:readonly {label:unknown;value:UnitValue;disabled?:boolean}[];value:UnitValue|null;optionalValue?:number|null;type:ColumnType;changeOnScroll?:boolean;onChange(value:UnitValue):void;onHover?(value:UnitValue|null):void;}
export interface TimeColumnView {
  role:string;
  "aria-label"?:string;
  children:{props:{"aria-label":()=>string;"aria-selected":boolean;"aria-disabled":boolean;role:string;tabIndex:number;ref?:(element:HTMLElement)=>void}}[];
}
export interface ScrollEnvironment {render?:(view:TimeColumnView)=>void;requestFrame?:(callback:FrameRequestCallback)=>number;cancelFrame?:(id:number)=>void;setDelay?:(callback:()=>void,ms:number)=>unknown;clearDelay?:(id:unknown)=>void;isVisible?:(element:HTMLElement)=>boolean;}
export declare function mountTimeColumn(element:HTMLElement,props:ScrollProps,environment?:ScrollEnvironment):{update(props:ScrollProps):void;settleScroll():void;dispose():void};
