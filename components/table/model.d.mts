import type {JSONValue} from "../../internal/browser/generated/protocol.js";
export type Key=string|number;
export type SortOrder="ascend"|"descend"|null;
export declare function nextSortDirection(directions:SortOrder[],current:SortOrder):SortOrder|undefined;
export type FilterKey=Key|boolean;
export interface Row {key:Key;record:JSONValue;children?:Row[];}
export interface RowRef {key:Key;record?:JSONValue;}
export interface FilterItem {value:FilterKey;text?:JSONValue;children?:FilterItem[];}
export interface Column {
 title?:JSONValue;
 key:Key;dataIndex?:string|number|(string|number)[];children?:Column[];
 hidden?:boolean;fixed?:boolean|"left"|"right"|"start"|"end";width?:number|string;minWidth?:number;
 ellipsis?:boolean|{showTitle?:boolean};responsive?:string[];
 align?:"left"|"right"|"center";colSpan?:number;rowSpan?:number;rowScope?:string;className?:string;
 onCell?:(record:Row,index:number)=>NativeAttributes;onHeaderCell?:(column:Column)=>NativeAttributes;
 sorter?:boolean|((a:Row,b:Row,order:SortOrder)=>number)|{compare?:(a:Row,b:Row,order:SortOrder)=>number;multiple?:number};
 sortOrder?:SortOrder;defaultSortOrder?:SortOrder;sortDirections?:SortOrder[];
 filters?:FilterItem[]|null;filteredValue?:FilterKey[]|null;defaultFilteredValue?:FilterKey[]|null;
 filtered?:boolean;filterMultiple?:boolean;filterOnClose?:boolean;filterResetToDefaultFilteredValue?:boolean;
 filterMode?:"menu"|"tree";filterSearch?:boolean|((input:string,item:FilterItem)=>boolean);
 filterDropdown?:JSONValue|FilterNode|((props:FilterDropdownProps)=>unknown);filterIcon?:JSONValue|FilterNode|((filtered:boolean)=>unknown);
 filterDropdownProps?:NativeAttributes & {open?:boolean;onOpenChange?:(open:boolean)=>void};
 onFilter?:(value:FilterKey,row:Row)=>boolean;
}
export interface Pagination {current?:number;defaultCurrent?:number;pageSize?:number;defaultPageSize?:number;total?:number;[name:string]:JSONValue|undefined;}
export interface CheckboxProps extends NativeAttributes {disabled?:boolean;indeterminate?:boolean;}
export interface CustomSelection {key:Key;text?:JSONValue;onSelect?:(keys:Key[])=>void;}
export interface RowSelection {
 type?:"checkbox"|"radio";checkStrictly?:boolean;align?:"left"|"right"|"center";
 onCell?:(record:Row,index:number)=>NativeAttributes;
 renderCell?:(checked:boolean,record:Row,index:number,origin:unknown)=>unknown;columnTitle?:unknown;
 selectedRowKeys?:Key[]|null;defaultSelectedRowKeys?:Key[];
 preserveSelectedRowKeys?:boolean;hideSelectAll?:boolean;selections?:boolean|("all"|"invert"|"none"|CustomSelection)[];
 getCheckboxProps?:(row:Row)=>CheckboxProps;
 titleCheckboxProps?:CheckboxProps;
 columnWidth?:number|string;fixed?:boolean|"left"|"right"|"start"|"end";
}
export interface Expandable {
 expandedRowKeys?:Key[]|null;defaultExpandedRowKeys?:Key[]|null;defaultExpandAllRows?:boolean;
 expandedRowRender?:boolean;rowExpandable?:(row:Row)=>boolean;expandRowByClick?:boolean;
 showExpandColumn?:boolean;showExpandAll?:boolean;expandIconColumnIndex?:number;indentSize?:number;
 columnWidth?:number|string;fixed?:boolean|"left"|"right"|"start"|"end";forceRender?:boolean;
}
export interface Metrics {widths?:(number|undefined)[];componentWidth?:number;scrollbarSize?:number;scrollLeft?:number;scrollWidth?:number;clientWidth?:number;}
export interface FixedInfo {fixStart:number|null;fixEnd:number|null;fixedStartShadow:boolean;fixedEndShadow:boolean;offsetFixedStartShadow:number;offsetFixedEndShadow:number;isSticky?:boolean;zIndex:number;zIndexReverse:number;}
export interface CellLayout {info:FixedInfo;style:Record<string,number>;classes:Record<string,boolean>;}
export interface ColPlan {index:number;width?:number|string;minWidth?:number|string;className?:string;}
export interface Layout {
 fixHeader:boolean;horizonScroll:boolean;fixColumn:boolean;measureColumnWidth:boolean;tableLayout:"auto"|"fixed";
 isSticky:boolean;stickyClassName:string;offsetHeader:number;offsetSummary:number;offsetScroll:number;
 headerHolderClass:string;headerHolderStyle:Record<string,JSONValue>;
 sectionStyle:Record<string,JSONValue>;
 scrollXStyle:Record<string,JSONValue>;scrollYStyle:Record<string,JSONValue>;scrollTableStyle:Record<string,JSONValue>;
 classes:Record<string,boolean>;scrollInfo:[number,number];shadowStart:boolean;shadowEnd:boolean;
 stickyOffsets:{start:number[];end:number[];widths:(number|undefined)[]};
 bodyColGroup:ColPlan[];headerColGroup:ColPlan[];headerRows:HeaderCell[][];
 bodyFixed:CellLayout[];headerFixed:CellLayout[][];headerScrollbar:boolean;headerUseBodyColGroup:boolean;
 expandedStyle:Record<string,JSONValue>;emptyStyle:Record<string,JSONValue>;
}
export interface SummaryCell {index:number;colSpan?:number;rowSpan?:number;align?:string;className?:string;source?:string;}
export interface SummaryRow {cells:SummaryCell[];}
export interface Summary {fixed?:unknown;rows:SummaryRow[];}
export interface SummaryLayout {
 placement:"body"|"top"|"bottom"|"none";tfootClass:string;holderClass:string;
 holderStyle:Record<string,JSONValue>;tableStyle:Record<string,JSONValue>;colGroup:ColPlan[];
 rows:{cells:{className:string;style:Record<string,JSONValue>;colSpan:number;rowSpan?:number;align?:string;visible:boolean}[]}[];
}
export interface ExpandIconPlan {classNames:string[];ariaLabel:string;ariaExpanded:boolean;}
export interface FlatRow extends Row {indent:number;index:number;renderIndex:number;expanded:boolean;expandable:boolean;hasNestChildren:boolean;expandedMounted:boolean;expandIconColumnIndex:number;paddingLeft:string;icon?:ExpandIconPlan;}
export interface Spec {
 virtual?:boolean;listItemHeight?:number;screens?:string[];
 rows:Row[];columns:Column[];pagination?:false|Pagination;rowSelection?:RowSelection;
 sortDirections?:SortOrder[];childrenColumnName?:string;expandedRowKeys?:Key[];
 direction?:"ltr"|"rtl";scrollToFirstRowOnChange?:boolean;locale?:Record<string,JSONValue>;
 expandable?:Expandable;scroll?:{x?:number|string|true;y?:number|string};tableLayout?:"auto"|"fixed";prefixCls?:string;showHeader?:boolean;sticky?:boolean|Sticky;
 onRow?:(record:Row,index:number)=>NativeAttributes;rowClassName?:string|((record:Row,index:number,indent:number)=>string);onHeaderRow?:(columns:Column[],index:number)=>NativeAttributes;
}
export interface NativeAttributes {[name:string]:unknown;className?:string;style?:Record<string,JSONValue>;colSpan?:number|null;rowSpan?:number|null;}
export interface PresentationPart {className?:string;style?:Record<string,JSONValue>;}
export interface CellSemantics {body?:{row?:PresentationPart;cell?:PresentationPart};header?:{row?:PresentationPart;cell?:PresentationPart};}
export interface PresentedCell {
 key?:Key;columnKey:Key;columnIndex:number;kind:"data"|"selection"|"expand"|"placeholder"|"scrollbar";component:"td"|"th";attrs:Record<string,JSONValue>;
 className:string;style:Record<string,JSONValue>;colSpan:number;rowSpan:number;visible:boolean;selectionRender?:SelectionRenderInfo;
 append?:{paddingLeft:string;icon?:ExpandIconPlan};
}
export interface PresentedRow {key?:Key;index:number;indent?:number;component:"tr";attrs:Record<string,JSONValue>;className:string;style:Record<string,JSONValue>;cells:PresentedCell[];}
export interface CellPresentation {body:PresentedRow[];header:PresentedRow[];}
export declare function cellPresentation(state:State,spec:Spec,metrics?:Metrics,semantics?:CellSemantics):CellPresentation;
export interface Sticky {offsetHeader?:number;offsetSummary?:number;offsetScroll?:number;}
export interface StickyInfo {isSticky:boolean;stickyClassName:string;offsetHeader:number;offsetSummary:number;offsetScroll:number;}
export declare function stickyInfo(sticky:Spec["sticky"],prefixCls?:string):StickyInfo;
/** Only original hook frontiers/caches; data and columns remain in Spec. */
export interface State {version:1;memory:Record<string,JSONValue>;}
export interface SortState {key:Key;sortOrder?:SortOrder;multiplePriority:number|false;}
export interface FilterState {key:Key;filteredKeys?:FilterKey[]|null;forceFiltered?:boolean;}
export interface SorterInfo {columnKey?:Key;field?:Column["dataIndex"];order?:SortOrder;}
export interface HeaderCell {key?:Key;columnKey:Key;colSpan:number;rowSpan?:number;colStart:number;colEnd:number;isLeaf:boolean;hasSubColumns:boolean;scrollbar?:boolean;}
export interface LeafColumn {key:Key;kind:"data"|"selection"|"expand"|"placeholder";dataIndex?:Column["dataIndex"];fixed?:Column["fixed"];width?:number|string;align?:Column["align"];internal?:Record<string,JSONValue>;}
export interface SelectionControl {type:"checkbox"|"radio";attrs:Record<string,JSONValue>;className:string;style:Record<string,JSONValue>;}
export interface SelectionRenderInfo {checked:boolean;index:number;origin:SelectionControl;}
export interface SelectionPlan {keys:Key[];rawKeys?:Key[]|null;header:{checked:boolean;indeterminate:boolean;disabled:boolean;hidden:boolean;control?:SelectionControl;originControl?:SelectionControl;title?:unknown};rows:{key:Key;checked:boolean;indeterminate:boolean;disabled:boolean;ariaLabel:string;control?:SelectionControl}[];selections:Key[];}
export interface FilterDropdownProps {prefixCls:string;selectedKeys:FilterKey[];filters?:FilterItem[]|null;visible:boolean;setSelectedKeys:(keys:FilterKey[])=>void;confirm:(options?:{closeDropdown?:boolean})=>void;clearFilters:(options?:{confirm?:boolean;closeDropdown?:boolean})=>void;close:()=>void;}
export interface FilterNode {type:string;props:Record<string,JSONValue>;children?:JSONValue;}
export interface FilterDropdownPlan {key:Key;open:boolean;selectedKeys:FilterKey[];search:string;resetDisabled:boolean;filtered:boolean;custom:boolean;dropdownProps:Record<string,JSONValue>;trigger:FilterNode;content:FilterNode;treeFilterKeys?:Key[];customProps?:{prefixCls:string;selectedKeys:FilterKey[];visible:boolean};menuTemplate?:FilterNode;emptyTemplate?:FilterNode;}
export declare function filterPresentation(state:State,spec:Spec):FilterDropdownPlan[];
export interface LayoutColumn {key?:Key;fixed?:Column["fixed"];width?:number|string;colSpan?:number;rowSpan?:number;children?:LayoutColumn[];internal?:Record<string,JSONValue>;}
export interface Plan {
 columnTree:LayoutColumn[];
 sortedRows:Row[];filteredRows:Row[];pageRows:Row[];flatRows:FlatRow[];
 expansion:{all?:ExpandIconPlan & {expandable:boolean};type:false|"row"|"nest";keys:Key[];expandRowByClick:boolean;indentSize:number};
 leafColumns:LeafColumn[];headerRows:HeaderCell[][];
 sortStates:SortState[];filters:Record<string,FilterKey[]|null>;filterStates:FilterState[];
 sorter:SorterInfo|SorterInfo[];
 pagination:{enabled:boolean;current?:number;pageSize?:number;total?:number;param:Record<string,JSONValue>};
 selection?:SelectionPlan;filterDropdowns:FilterDropdownPlan[];
}
export type Action={type:"expandAll"}|{type:"expand";key:Key}|{type:"rowClick";key:Key}|{type:"sync"}|{type:"sort";key:Key}|{type:"paginate";current:number;pageSize?:number;recommendPage?:number}|
 {type:"filterOpen";key:Key;open:boolean}|{type:"filterKeys";key:Key;keys:Key[]}|
 {type:"filterSearch";key:Key;search:string}|{type:"filterConfirm";key:Key;closeDropdown?:boolean}|
 {type:"filterReset";key:Key;confirm?:boolean;closeDropdown?:boolean}|{type:"filterClose";key:Key}|{type:"filterTreeCheck";key:Key;keys:Key[]|{checked:Key[];halfChecked:Key[]};nodeKey:Key;checked:boolean}|{type:"filterCheckAll";key:Key;checked:boolean}|{type:"filterMenuOpen";key:Key;keys:Key[]}|
 {type:"selectRow";key:Key;shiftKey?:boolean;nativeEvent?:unknown}|{type:"selectAll"}|{type:"selection";key:Key};
export type Event={type:"expandAll";expanded:boolean}|{type:"expand";expanded:boolean;row:RowRef}|{type:"expandedRowsChange";keys:Key[]}|{type:"change";pagination:Record<string,JSONValue>;filters:Record<string,FilterKey[]|null>;sorter:SorterInfo|SorterInfo[];extra:{action:"sort"|"filter"|"paginate";currentDataSource:Row[]}}|
 {type:"paginationChange";current:number;pageSize?:number;recommendPage?:number}|
 {type:"selectionChange";keys:Key[];rows:RowRef[];method:"single"|"all"|"invert"|"none"|"multiple"}|
 {type:"select";row:RowRef;selected:boolean;rows:RowRef[];shiftKey:boolean;nativeEvent:unknown}|
 {type:"selectAll"|"selectMultiple";selected:boolean;rows:RowRef[];changeRows:RowRef[]}|
 {type:"selectInvert";keys:Key[]}|{type:"selectNone"}|{type:"selectionCustom";key:Key;changeableRowKeys:Key[]}|{type:"filterOpen";key:Key;open:boolean}|{type:"scrollTop"};
export interface Result {state:State;plan:Plan;events:Event[];}
export interface RenderContext {pagination?:{current:number;pageSize:number};expandedKeys:Key[];selectedKeys?:Key[]|null;}
export declare function renderContext(plan:Plan):RenderContext;
/** Read-only SSR/prepared-frame projection; never use for live transitions. */
export declare function resolvedSpec(spec:Spec,context:unknown):Spec;
export declare function initial(spec:Spec):State;
export declare function initialPlan(spec:Spec,metrics?:Metrics):{state:State;plan:Plan;layout?:Layout};
export declare function readState(value:unknown,spec:Spec):State;
export declare function plan(state:State,spec:Spec):Plan;
export declare function transition(state:State,action:Action|readonly Action[],spec:Spec):Result;
export declare function cellValue(record:JSONValue,dataIndex:Column["dataIndex"]):JSONValue|undefined;
export declare function cellText(value:JSONValue|undefined):string;
export declare function recordValue(row:Row,childrenColumnName?:string):JSONValue;
export declare function recordValues(rows:readonly Row[],childrenColumnName?:string):JSONValue[];
export declare function layout(plan:Plan,spec:Spec,metrics?:Metrics):Layout;
export declare function summaryLayout(plan:Plan,spec:Spec,summary:Summary,metrics?:Metrics):SummaryLayout;
export interface ScrollTarget {scrollLeft:number;scrollWidth:number;clientWidth:number;}
export interface ScrollSnapshot {scrollInfo:[number,number];shadowStart:boolean;shadowEnd:boolean;}
export interface ScrollTimers {setTimeout:(callback:()=>void,delay:number)=>unknown;clearTimeout:(handle:unknown)=>void;}
export declare function createScrollController(options:{header:()=>ScrollTarget|undefined;body:()=>ScrollTarget|VirtualBodyRef|undefined;summary?:()=>ScrollTarget|undefined;sticky?:()=>{setScrollLeft:(left:number)=>void}|undefined;virtualScrollX?:()=>number|undefined;timers?:ScrollTimers}):{scroll:(event:{currentTarget?:ScrollTarget;scrollLeft?:number})=>ScrollSnapshot;dispose:()=>void;};
export interface StickyScrollPlan {className:string;style:Record<string,string|number>;thumb:{className:string;style:Record<string,string|number>};}
export interface StickyMouseEvent {pageX:number;preventDefault:()=>void;}
export declare function createStickyScrollController(options:{body:()=>HTMLElement|undefined;container:()=>HTMLElement|Window;scrollbarSize:()=>number;onScroll:(event:{scrollLeft:number})=>void;onChange:(plan:StickyScrollPlan|null)=>void;offsetScroll?:number;prefix?:string;direction?:"ltr"|"rtl"}):{sync:()=>void;snapshot:()=>StickyScrollPlan|null;mouseDown:(event:StickyMouseEvent)=>void;setScrollLeft:(left:number)=>void;checkScrollBarVisible:()=>void;dispose:()=>void;};
export declare function containerWidth(element:HTMLElement,width:number,prefixCls?:string):number;
export declare function wheelScroll(scrollLeft:number,deltaX:number,scrollWidth:number,clientWidth:number,direction?:"ltr"|"rtl"):number;
export interface ScrollTo {top?:number;key?:Key;index?:number;offset?:number;align?:"start"|"center"|"end"|"nearest";}
export interface VirtualListScroll {left?:number;top?:number;key?:Key;index?:number;offset?:number;align?:"auto"|"top"|"bottom";}
export interface VirtualListRef {nativeElement?:HTMLElement;scrollTo:(config:VirtualListScroll)=>void;getScrollInfo:()=>{x:number;y:number};}
export interface VirtualBodyRef {nativeElement?:HTMLElement;scrollLeft:number;scrollTop:number;scrollTo:(config:ScrollTo)=>void;}
export declare function createVirtualBodyRef(list:()=>VirtualListRef|null|undefined):VirtualBodyRef;
export declare function scrollTo(body:HTMLElement|VirtualBodyRef,config:ScrollTo,rows:Row[]):void;
export interface VirtualInputScheduler {raf:(callback:()=>void,frames?:number)=>number;cancelRaf:(id:number|null|undefined)=>void;setTimeout:(callback:()=>void,ms:number)=>number;clearTimeout:(id:number|null|undefined)=>void;setInterval:(callback:()=>void,ms:number)=>number;clearInterval:(id:number|null|undefined)=>void;}
export interface VirtualInput {enabled:()=>boolean;inVirtual:()=>boolean;top:()=>number;max:()=>number;left:()=>number;scrollWidth:()=>number|undefined;rtl:()=>boolean;height:()=>number|undefined;itemHeight:()=>number;scroll:(top:number)=>void;scrollHorizontal:(left:number)=>void;triggerScroll:()=>void;scheduler:VirtualInputScheduler;}
export declare function mountVirtualInput(holder:HTMLElement,input:VirtualInput):{update:()=>void;dispose:()=>void;};
export declare function virtualScrollbarPresentation(props:VirtualScrollbarProps):{root:ElementPlan;thumb:ElementPlan};
export interface ElementPlan {component:string;attrs:Record<string,JSONValue>;className:string;style:Record<string,JSONValue>;}
export interface VirtualMetrics extends Metrics {scrollTop?:number;heights?:[Key,number][];fillerHeight?:number;holderWidth?:number;holderHeight?:number;scrollMoving?:boolean;}
export interface VirtualCellPlan extends ElementPlan {columnKey:Key;columnIndex:number;kind:LeafColumn['kind'];colSpan:number;rowSpan:number;domPresent:boolean;contentRequired:boolean;selectionRender?:SelectionRenderInfo;append?:PresentedCell['append'];}
export interface VirtualRowPlan {key:Key;index:number;renderIndex:number;indent:number;extra:boolean;wrapper?:ElementPlan;row:ElementPlan;cells:VirtualCellPlan[];expanded?:{row:ElementPlan;cell:ElementPlan;contentRequired:boolean};}
export interface VirtualRange {start:number;end:number;offset?:number;scrollHeight?:number;useVirtual:boolean;inVirtual:boolean|null|undefined;containerHeight:number;maxScrollHeight:number;verticalScrollbar:boolean;horizontalScrollbar:boolean;}
export interface VirtualScrollbarProps {prefixCls:string;scrollOffset:number;scrollRange:number;rtl:boolean;spinSize:number;containerSize:number;horizontal?:boolean;style?:Record<string,JSONValue>;showScrollBar?:boolean|'optional';}
export interface VirtualPresentation {bodyKind:'virtual'|'table';scrollX:number;scrollY:number;itemHeight:number;columnsOffset:number[];leafColumns:LeafColumn[];range:VirtualRange;root?:ElementPlan;holder?:ElementPlan;filler?:ElementPlan;inner?:ElementPlan;rows:VirtualRowPlan[];extraRows:VirtualRowPlan[];scrollbars:{vertical?:VirtualScrollbarProps;horizontal?:VirtualScrollbarProps};renderContext:{start:number;end:number;offset?:number;rows:Key[];extra:Key[]};}
export declare function virtualItemHeight(token:{fontSize:number;lineHeight:number;lineWidth:number;padding:number;paddingXS:number;paddingSM:number},size?:string):number;
export declare function virtualPresentation(state:State,spec:Spec,metrics?:VirtualMetrics,semantics?:CellSemantics,onRow?:(row:Row,choice?:SelectionPlan["rows"][number])=>void):VirtualPresentation;
export declare function prepareVirtualPresentation(state:State,spec:Spec,componentWidth:number|undefined):(metrics:VirtualMetrics,semantics:CellSemantics)=>VirtualPresentation;
export declare function createVirtualScrollbar(options:{element:()=>HTMLElement;thumb:()=>HTMLElement;props:()=>VirtualScrollbarProps;onScroll:(offset:number,horizontal?:boolean)=>void;onChange:(plan:{root:ElementPlan;thumb:ElementPlan})=>void;onStartMove?:()=>void;onStopMove?:()=>void;}):{sync:()=>void;snapshot:()=>{root:ElementPlan;thumb:ElementPlan};mouseDown:(event:MouseEvent)=>void;thumbMouseDown:(event:MouseEvent)=>void;delayHidden:()=>void;dispose:()=>void;};
