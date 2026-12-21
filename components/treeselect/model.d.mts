import type { ComputedValue, JSONValue } from "../../internal/browser/generated/protocol";
export type Key = string | number;
export type Node = Record<string, unknown>;
export type DisplayValue = {
    value: unknown;
    label: unknown;
    halfChecked: unknown;
    disabled: unknown;
    [name: string]: unknown;
};
export interface Fields {
    value: string;
    key: string;
    children: string;
    _title: string[];
}
export interface SearchConfig {
    searchValue?: string;
    autoClearSearchValue?: boolean;
    filterTreeNode?: boolean | ((input: string, node: Node) => boolean);
    treeNodeFilterProp?: string;
}
export interface Spec {
    id: string;
    treeData: Node[];
    open: boolean;
    optionListMounted?: boolean;
    value?: unknown;
    defaultValue?: unknown;
    multiple?: boolean;
    treeCheckable?: unknown;
    treeCheckStrictly?: boolean;
    labelInValue?: boolean;
    fieldNames?: Partial<Fields> & {
        label?: string;
    };
    treeDataSimpleMode?: boolean | {
        id?: string;
        pId?: string;
        rootPId?: unknown;
    };
    showSearch?: boolean | SearchConfig;
    searchValue?: string;
    inputValue?: string;
    autoClearSearchValue?: boolean;
    filterTreeNode?: boolean | ((input: string, node: Node) => boolean);
    treeNodeFilterProp?: string;
    treeNodeLabelProp?: string;
    showCheckedStrategy?: "SHOW_ALL" | "SHOW_PARENT" | "SHOW_CHILD";
    maxCount?: number;
    treeExpandedKeys?: Key[];
    treeDefaultExpandedKeys?: Key[];
    treeDefaultExpandAll?: boolean;
    treeLoadedKeys?: Key[];
    virtual?: boolean;
    listHeight?: number;
    listItemHeight?: number;
    listItemScrollOffset?: number;
    popupMatchSelectWidth?: boolean | number;
    prefixCls?: string;
    notFoundContent?: unknown;
    popupStyle?: Record<string, unknown>;
    treeTitleRender?: (node: Node | undefined) => unknown;
    treeIcon?: unknown;
    showTreeIcon?: boolean;
    switcherIcon?: unknown;
    treeLine?: unknown;
    treeMotion?: unknown;
    treeExpandAction?: string | boolean;
    classNames?: Record<string, unknown>;
    styles?: Record<string, unknown>;
    callbacks?: Partial<Record<"change" | "select" | "deselect" | "search" | "open" | "treeExpand" | "treeLoad" | "popupScroll" | "loadData", boolean>>;
}
export interface BaseSelectPlan {
    displayValues: DisplayValue[];
    mode: "multiple" | undefined;
    searchValue: string;
    showSearch: boolean | undefined;
    autoClearSearchValue: boolean;
    popupMatchSelectWidth: boolean | number;
    popupStyle: unknown;
    notFoundContent: unknown;
    emptyOptions: boolean;
    open: boolean;
    maxCount: unknown;
}
export interface TreeProps extends Record<string, unknown> {
    fieldNames: Fields;
    treeData: Node[];
    focusable: false;
    prefixCls: string;
    height: number;
    itemHeight: number;
    itemScrollOffset: number;
    virtual: boolean;
    multiple: boolean;
    activeKey: Key | null;
    checkable: unknown;
    checkStrictly: true;
    checkedKeys: {
        checked: Key[];
        halfChecked: Key[];
    } | null;
    selectedKeys: Key[];
    expandedKeys?: Key[];
    loadedKeys?: Key[];
    defaultExpandAll: boolean | undefined;
    loadData?: null | undefined;
}
export interface TreePlan {
    props: TreeProps;
    handlers: string[];
    loadDataEnabled: boolean;
    filterMatches: Key[];
    nodeDisabledCache: [
        unknown,
        boolean
    ][];
}
export interface RenderContext {
    value: unknown;
    searchValue: string;
    open: boolean;
    optionListMounted: boolean;
    expanded?: Key[];
    loaded?: Key[];
}
export interface Presentation {
    renderContext: RenderContext;
    ariaLive: {
        style: Record<string, unknown>;
        content: unknown;
    } | null;
    encodedAriaLive: ComputedValue;
    baseSelect: BaseSelectPlan;
    encodedBaseSelect: ComputedValue;
    encodedDisplayValues: ComputedValue[];
    tree: TreePlan | null;
    encodedTree: ComputedValue;
    rawValues: unknown[];
    checkedKeys: Key[];
    halfCheckedKeys: Key[];
    rawLabeledValues: Node[];
    halfLabeledValues: Node[];
    mergedTreeData: Node[];
    filteredTreeData: Node[];
    mergedMaxCount: unknown;
    activeKey: Key | null | undefined;
    empty: boolean;
    pendingEffects: Effect[];
}
export interface State {
    version: 1;
    memory: Record<string, JSONValue>;
}
export type Effect = {
    type: string;
    args?: unknown[];
    which?: number;
    key?: string;
    shiftKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    config?: unknown;
    open?: boolean;
};
export type Action = {
    type: "sync" | "clear" | "listDestroyed" | "listMouseDown";
} | {
    type: "search";
    text: string;
    source?: "typing" | "effect" | "blur" | "submit";
} | {
    type: "remove";
    value: unknown;
} | {
    type: "popupVisible";
    open: boolean;
} | {
    type: "keyDown" | "keyUp";
    which: number;
    key?: string;
    shiftKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
} | {
    type: "scrollTo";
    config: unknown;
} | {
    type: "nodeDisabled";
    node: Node;
} | {
    type: "treeSelect" | "treeCheck";
    keys: unknown;
    info: {
        node: Node;
        [name: string]: unknown;
    };
} | {
    type: "treeExpand" | "treeLoad";
    keys: Key[];
    info?: unknown;
} | {
    type: "treeActive";
    key: Key | null;
} | {
    type: "treeScroll";
    event: unknown;
};
export interface Result {
    state: State;
    presentation: Presentation;
    effects: Effect[];
    encodedEffects: ComputedValue[];
    nodeDisabled: boolean | undefined;
    preventDefault: boolean;
    stopPropagation: boolean;
}
export declare function initial(spec: Spec): State;
export declare function readState(raw: unknown, spec: Spec): State;
export declare function presentation(state: State, spec: Spec): Presentation;
export declare function transition(state: State, actions: Action | readonly Action[], spec: Spec): Result;
export declare function fillFieldNames(fields?: Partial<Fields> & {
    label?: string;
}): Fields;
export declare function formatStrategyValues(values: Key[], strategy: string, entities: Record<string, unknown>, fields: Fields): Key[];
export declare function isCheckDisabled(node: Node): unknown;
export declare function getAllKeys(data: Node[], fields: Fields): Key[];
export declare function toArray(value: unknown): unknown[];
export const SHOW_ALL: "SHOW_ALL", SHOW_PARENT: "SHOW_PARENT", SHOW_CHILD: "SHOW_CHILD";
export const ARIA_LIVE_STYLE: Readonly<Record<string, string | number>>;
