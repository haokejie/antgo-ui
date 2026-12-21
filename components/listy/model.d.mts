import type {RangeInput,VirtualRange,HeightSource,SizeGetter,ScrollTargetInput,ScrollTargetResult,ScrollOffset} from '../../internal/browser/shared/virtual-list';
export {calculateRange,keepInRange,keepInHorizontalRange,getMeasuredHeight,getHeightCorrection,getSpinSize,createSizeGetter,calculateScrollTarget} from '../../internal/browser/shared/virtual-list';
export type {RangeInput,VirtualRange,HeightSource,SizeGetter,ScrollTargetInput,ScrollTargetResult};
export type Key=string|number;
export type Align='top'|'bottom'|'auto';
export interface GroupItem<T>{item:T;index:number;}
export interface Group<T>{key:Key;items:GroupItem<T>[];}
export interface GroupItems<T>{key:Key;items:T[];}
export type Row<T>={type:'group';groupKey:Key;taggedKey:string}|{type:'item';item:T;index:number;taggedKey:string};
export interface ItemGroup{taggedKey:string;groupKey:Key;}
export interface Rows<T>{rows:Row<T>[];groupKeys:Key[];groupItems:GroupItems<T>[];itemGroups:ItemGroup[];}
export declare function toTaggedKey(key:Key,type:'item'|'group'):string;
export declare function itemKey<T>(item:T,rowKey:keyof T|((item:T,index:number)=>Key),index:number):Key;
export declare function groupSegments<T>(data:T[],key?:((item:T)=>Key)):Group<T>[];
export declare function flattenRows<T>(data:T[],groups:Group<T>[],getKey:(item:T)=>Key,grouped:boolean):Rows<T>;
export interface OptionsInput{virtual?:boolean|null;contextVirtual?:boolean|null;token:{fontHeight:number;paddingSM:number;Listy?:{fontHeight?:number;paddingSM?:number;itemPaddingBlock?:number|null}};}
export declare function resolveOptions(input:OptionsInput):{virtual:boolean;itemHeight:number};
export type Style=Record<string,string|number|undefined>;
export declare function rawLayout(input:{prefixCls:string;height?:number;direction?:'ltr'|'rtl';classNames?:{root?:string};styles?:{root?:Style}}):{className:string;style:Style};
export declare function findActiveHeaderIndex(keys:Key[],getTop:(key:Key)=>number,scrollTop:number):number;
export interface StickyInput<T>{enabled:boolean;grouped:boolean;groupKeys:Key[];groupItems:GroupItems<T>[];prefixCls:string;getSize:SizeGetter;scrollTop:number;virtual:boolean;scrollWidth?:number;offsetX?:number;rtl?:boolean;containerAvailable?:boolean;headerClassName?:string;headerStyle?:Style;}
export declare function stickyHeader<T>(input:StickyInput<T>):{key:Key;items:T[];className:string|undefined;style:Style}|null;
export type ScrollConfig=number|null|{key:Key;align?:Align;offset?:number}|{groupKey:Key;align?:Align;offset?:number}|{left?:number;top?:number};
export declare function virtualScroll(config:ScrollConfig|undefined,input:{sticky:boolean;grouped:boolean;itemGroups:ItemGroup[];containerAvailable?:boolean}):{called:boolean;config:number|null|undefined|{key?:Key;left?:number;top?:number;align?:Align;offset?:ScrollOffset}};
export interface RawScrollInput{prefixCls:string;stickyGroup:boolean;containerAvailable?:boolean;targetAvailable?:boolean;previousMarginTop?:string;previousMarginBottom?:string;header?:{rect:{height:number;top:number;bottom:number};offsetHeight:number};}
export type RawScrollAction={type:'top'|'left';value:number}|{type:'target';key:string;options:{block:'start'|'end'|'nearest';inline:'nearest'};marginTop:string;marginBottom:string};
export declare function rawScroll(config:ScrollConfig|undefined,input:RawScrollInput):{actions:RawScrollAction[];restoredMargins:{top:string;bottom:string}};
export interface ScrollbarInput{prefixCls:string;rtl?:boolean;scrollOffset:number;scrollRange:number;containerSize:number;horizontal?:boolean;visible?:boolean|'optional';dragging?:boolean;spinSize?:number;style?:ScrollbarStyle;thumbStyle?:ScrollbarStyle;}
export type ScrollbarStyle=Record<string,string|number|null|undefined>;
export interface ScrollbarPlan{style:ScrollbarStyle;thumbStyle:ScrollbarStyle;top:number;spinSize:number;enableScrollRange:number;enableOffsetRange:number;className:string;thumbClassName:string;}
export declare function scrollbar(input:ScrollbarInput):ScrollbarPlan;
export declare function scrollOffsetByThumb(input:{thumbTop:number;enableScrollRange:number;enableOffsetRange:number}):number;
export declare function scrollToTrack(input:{point:number;rect:{top:number;left:number;right:number};horizontal?:boolean;rtl?:boolean;spinSize:number;enableScrollRange:number;enableOffsetRange:number}):number|undefined;
export declare function scrollByThumb(input:{point:number;pageXY:number;startTop:number;rect:{width:number;height:number};containerSize:number;horizontal?:boolean;rtl?:boolean;dragging:boolean;enableScrollRange:number;enableOffsetRange:number}):number|undefined;
export declare function getPageXY(event:MouseEvent|TouchEvent,horizontal?:boolean):number;
export interface InputScheduler{raf:(callback:()=>void,frames?:number)=>number;cancelRaf:(id:number|null|undefined)=>void;setTimeout:(callback:()=>void,ms:number)=>number;clearTimeout:(id:number|null|undefined)=>void;setInterval:(callback:()=>void,ms:number)=>number;clearInterval:(id:number|null|undefined)=>void;}
export interface VirtualInput{x?:{left:()=>number;width:number;rtl:boolean;scroll:(left:number)=>void};enabled:()=>boolean;inVirtual:()=>boolean;top:()=>number;max:()=>number;height:()=>number|undefined;itemHeight:()=>number;scroll:(top:number)=>void;scheduler?:InputScheduler;}
/** Call update after viewport/edge metrics change; dispose cancels every source timer/listener. */
export declare function mountVirtualInput(holder:HTMLElement,input:VirtualInput):{update:()=>void;dispose:()=>void};
