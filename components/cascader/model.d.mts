import type { ComputedValue, JSONValue } from "../../internal/browser/generated/protocol";
export type Key = string | number;
export type Path = Key[];
export type Value = Path | Path[];
export type Option = Record<string, unknown>;
export interface Fields {
    label: string;
    value: string;
    key: string;
    children: string;
}
export interface SearchConfig {
    matchInputWidth?: boolean;
    limit?: number | false;
    autoClearSearchValue?: boolean;
    searchValue?: string;
    filter?: (text: string, path: Option[], fields: {
        label: string;
    }) => boolean;
    render?: (text: string, path: Option[], prefix: string, fields: Fields) => unknown;
    sort?: (a: Option[], b: Option[], text: string, fields: Fields) => number;
}
export interface Spec {
    id: string;
    options?: Option[];
    fieldNames?: Partial<Fields>;
    value?: Value | null;
    defaultValue?: Value | null;
    multiple?: boolean;
    panel?: boolean;
    open: boolean;
    lockOptions?: boolean;
    showSearch?: boolean | SearchConfig;
    searchValue?: string;
    autoClearSearchValue?: boolean;
    showCheckedStrategy?: "SHOW_PARENT" | "SHOW_CHILD";
    changeOnSelect?: boolean;
    checkStrictly?: boolean;
    expandTrigger?: "click" | "hover";
    disabled?: boolean;
    direction?: "ltr" | "rtl";
    prefixCls?: string;
    popupPrefixCls?: string;
    popupMatchSelectWidth?: boolean | number;
    popupStyle?: Record<string, unknown>;
    notFoundContent?: unknown;
    displayRender?: (labels: unknown[], options: (Option | undefined | null)[]) => unknown;
    optionRender?: (option: Option) => unknown;
    callbacks?: {
        change?: boolean;
        search?: boolean;
        open?: boolean;
        loadData?: boolean;
    };
}
/** Original source values retain undefined and raw paths separately from display keys. */
export interface DisplayValue {
    label: unknown;
    value: string;
    key: string;
    valueCells: Path;
    disabled: unknown;
    title?: unknown;
}
export interface BaseSelectPlan {
    displayValues: DisplayValue[];
    mode: "multiple" | undefined;
    searchValue: string;
    showSearch: boolean;
    autoClearSearchValue: boolean;
    popupMatchSelectWidth: boolean | number;
    popupStyle: Record<string, unknown>;
    notFoundContent: unknown;
    emptyOptions: boolean;
    open: boolean;
}
export interface Row {
    option: Option;
    label: unknown;
    content: unknown;
    value: unknown;
    path: Path;
    pathKey: string;
    leaf: boolean;
    loading: boolean;
    checked: boolean;
    halfChecked: boolean;
    disabled: boolean;
    disableCheckbox: unknown;
    selectable: boolean;
    active: boolean;
    title: string | undefined;
    className: string;
    aria: Record<string, unknown>;
}
export interface Column {
    className: string;
    rows: Row[];
    previousPath: Path;
    activeValue: Key | undefined;
}
export interface Presentation {
    baseSelect: BaseSelectPlan | null;
    encodedBaseSelect: ComputedValue;
    encodedDisplayValues: ComputedValue[];
    rawValues: Path[];
    checkedValues: Path[];
    halfCheckedValues: Path[];
    missingValues: Path[];
    activePath: Path;
    loadingKeys: string[];
    columns: Column[];
    empty: boolean;
    menusClassName: string;
}
export interface State {
    version: 1;
    panel: boolean;
    memory: Record<string, JSONValue>;
}
export type Action = {
    type: "sync";
} | {
    type: "loadSettled";
    key: string;
} | {
    type: "search";
    text: string;
    source: "typing" | "effect" | "submit" | "blur";
} | {
    type: "clear";
} | {
    type: "remove";
    path: Path;
} | {
    type: "active";
    path: Path;
} | {
    type: "popupVisible";
    open: boolean;
} | {
    type: "listDestroyed";
} | {
    type: "row";
    column: number;
    index: number;
    event: "click" | "hover" | "checkbox" | "doubleclick" | "mousedown";
} | {
    type: "keyDown";
    which: number;
} | {
    type: "keyUp";
    which: number;
};
export type Effect = {
    type: "change";
    value: Value | undefined;
    options: (Option | null | undefined)[] | (Option | null | undefined)[][] | undefined;
} | {
    type: "search";
    text: string;
} | {
    type: "open" | "toggleOpen";
    open: boolean;
} | {
    type: "loadData";
    options: (Option | null | undefined)[];
};
export interface Result {
    state: State;
    presentation: Presentation;
    effects: Effect[];
    preventDefault: boolean;
    stopPropagation: boolean;
}
export declare function initial(spec: Spec): State;
export declare function readState(raw: unknown, spec: Spec): State;
export declare function presentation(state: State, spec: Spec): Presentation;
export declare function transition(state: State, action: Action | readonly Action[], spec: Spec): Result;
export declare function fillFieldNames(fields?: Partial<Fields>): Fields;
export declare function toPathKey(path: unknown[]): string;
export declare function toPathKeys(paths: unknown[][]): string[];
export declare function toPathValueStr(key: string): string[];
export declare function toRawValues(value: unknown): Path[];
export declare function toPathOptions(path: unknown[], options: Option[], fields: Fields, stringMode?: boolean): {
    value: unknown;
    index: number | undefined;
    option: Option | null | undefined;
}[];
export declare function isLeaf(option: Option, fields: Fields): boolean;
export declare function scrollIntoParentView(element: HTMLElement): void;
export const SHOW_PARENT: "SHOW_PARENT", SHOW_CHILD: "SHOW_CHILD", SEARCH_MARK: string, VALUE_SPLIT: string;
