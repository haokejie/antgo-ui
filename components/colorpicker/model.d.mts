import type {ComputedValue,JSONValue} from "../../internal/browser/generated/protocol.js";
import type {ColorSnapshot} from "../../internal/colorengine/native_gen.mjs";
export type {ColorSnapshot};
export type Format="hex"|"rgb"|"hsb";
export type Mode="single"|"gradient";
export interface Spec {
 value?:ColorSnapshot|null;defaultValue?:ColorSnapshot|null;format?:Format;defaultFormat?:Format;
 open?:boolean;disabled?:boolean;disabledAlpha?:boolean;allowClear?:boolean;disabledFormat?:boolean;
 mode?:Mode|Mode[];showText?:boolean;destroyOnHidden?:boolean;prefixCls?:string;background?:string;
 locale?:{singleColor:string;gradientColor:string;transparent:string;presetEmpty?:string};
 presets?:{key?:string|number;defaultOpen?:boolean;colors:ColorSnapshot[]}[];
 callbacks?:{change?:boolean;changeComplete?:boolean;clear?:boolean;format?:boolean;open?:boolean};
}
/** Serialized original hook state and mounted component frontiers. */
export interface State {version:1;memory:Record<string,JSONValue>;}
export interface SliderPlan {value:number;min:number;max:number;colors:{color:string;percent:number}[];pointColor:string|null;}
export interface StepperPlan {slot:string;value:number;min:number;max:number;text:string;}
export interface PanelPlan {
 color?:ColorSnapshot;pickerColor?:ColorSnapshot;rcColor:ColorSnapshot;colors:{color:ColorSnapshot;percent:number}[];
 palette:{color:string;background:string;offset:{x:number;y:number}};
 hue:SliderPlan;alpha?:SliderPlan;
 input:{format?:Format;field:Format;hex?:string;steppers:StepperPlan[];showFormat:boolean};
 gradient:{visible:boolean;values:number[];colors:{color:string;percent:number}[];activeIndex:number;rail:string};
 clear:{visible:boolean;disabled:boolean};
 presets:{key:string;defaultOpen:boolean;colors:{color:ColorSnapshot;css:string;checked:boolean;bright:boolean;key:string}[]}[];
}
export interface Presentation {
 color:ColorSnapshot;encodedColor:ComputedValue;open:boolean;format?:Format;mode:Mode;
 modeOptions:{value:Mode;label:string}[];activeIndex:number;gradientDragging:boolean;panelMounted:boolean;
 trigger:{css:string;cleared:boolean;text:{text:string;inactive:boolean}[]};panel:PanelPlan;
}
export interface RenderContext {color:ColorSnapshot;open:boolean;format?:Format;}
export type Action={type:"sync"}|{type:"open";open:boolean}|{type:"format";format:Format}|{type:"mode";mode:Mode}|
 {type:"clear"}|{type:"preset";group:number;index:number}|{type:"hex";text:string}|
 {type:"step";slot:string;value:number|null}|{type:"hue"|"alpha";value:number;complete?:boolean}|
 {type:"palette";offset:{x:number;y:number};container:{width:number;height:number};target:{width:number;height:number};complete?:boolean}|
 {type:"paletteComplete"}|{type:"active";index:number}|{type:"gradientStart";rawValues:number[];draggingIndex:number;draggingValue:number}|
 {type:"gradientChange";deleteIndex:number;draggingIndex:number;draggingValue:number}|
 {type:"gradientComplete";values:number[]}|{type:"gradientDelete";index:number}|{type:"panelDestroyed"};
export type Effect={type:"change";color:ColorSnapshot;css:string}|{type:"changeComplete";color:ColorSnapshot}|
 {type:"clear"}|{type:"format";format?:Format}|{type:"open";open:boolean};
export interface Result {state:State;presentation:Presentation;effects:Effect[];}
export declare function initial(spec:Spec):State;
export declare function readState(value:unknown,spec:Spec):State;
export declare function transition(state:State,action:Action|readonly Action[],spec:Spec):Result;
export declare function presentation(state:State,spec:Spec):Presentation;
export declare function formatStepper(state:State,spec:Spec,slot:string,value:string|number):string;
export declare function renderContext(presentation:Presentation):RenderContext;
/** Only SSR and prepared-frame projection; never use for live transitions. */
export declare function resolvedSpec(spec:Spec,context:unknown):Spec;
export interface DragPoint {pageX:number;pageY:number;}
export declare function dragOffset(input:{point:DragPoint;container:{x:number;y:number;width:number;height:number};target:{width:number;height:number};previous:{x:number;y:number};direction?:"x"}):{x:number;y:number}|false;
export declare function mountPaletteDrag(input:{container:HTMLElement;target:HTMLElement;disabled:()=>boolean;change:(offset:{x:number;y:number})=>void;complete:()=>void;}):{dispose:()=>void;};
