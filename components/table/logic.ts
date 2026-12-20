import type {
  SemanticState,
  TableColumn,
  TableConfig,
  TableRow,
  TableSummary,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { validateValue } from "../../internal/browser/runtime/models";
import { computedValue } from "../../internal/browser/shared/computed";
import { validateContainerTarget } from "../../internal/browser/shared/container-target";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { points } from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  prepareSemanticStyle,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { cssValue } from "../../internal/browser/theme/css";
import {
  type CellPresentation,
  type Column,
  cellPresentation,
  cellText,
  cellValue,
  type ElementPlan,
  type FilterKey,
  initial,
  initialPlan,
  type Key,
  type Layout,
  layout,
  type Metrics,
  nextSortDirection,
  type Plan,
  plan,
  type Row,
  readState,
  recordValue,
  resolvedSpec,
  type SortOrder,
  type Spec,
  type State,
  type SummaryLayout,
  summaryLayout,
  type VirtualMetrics,
  type VirtualPresentation,
  virtualItemHeight,
  virtualPresentation,
  virtualScrollbarPresentation,
} from "./native_gen.mjs";
import { cellSemantics, type PresentationResolver, presentationSpec } from "./presentation";
import { selectionProps } from "./selection-props";

export function sorterTip(spec: Spec, plan: Plan, key: Key) {
  const find = (items: Column[]): Column | undefined => {
    for (const item of items) {
      if (item.key === key) return item;
      const child = item.children && find(item.children);
      if (child) return child;
    }
    return undefined;
  };
  const column = find(spec.columns);
  if (!column?.sorter) return;
  const directions = column.sortDirections ?? spec.sortDirections ?? ["ascend", "descend"];
  const current = plan.sortStates.find((item) => item.key === key)?.sortOrder ?? null;
  const next = nextSortDirection(directions, current);
  const keyName =
    next === "ascend" ? "triggerAsc" : next === "descend" ? "triggerDesc" : "cancelSort";
  const title = spec.locale?.[keyName];
  return {
    title: typeof title === "string" ? title : "",
    up: directions.includes("ascend"),
    down: directions.includes("descend"),
  };
}

export const parts = [
  "root",
  "section",
  "title",
  "footer",
  "content",
  "header.wrapper",
  "header.row",
  "header.cell",
  "body.wrapper",
  "body.row",
  "body.cell",
  "pagination.root",
  "pagination.item",
];

export function key(value: unknown): Key {
  if (typeof value === "string") return value;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= Number.MAX_SAFE_INTEGER
  )
    return value;
  throw Error("table: row key must be a string or safe finite number");
}

function keys(value: unknown): Key[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) throw Error("table: selected keys must be an array or null");
  return value.map(key);
}

function order(value: unknown): SortOrder {
  if (value === null || value === "ascend" || value === "descend") return value;
  throw Error("table: invalid sort order");
}

function filterKeys(value: unknown): FilterKey[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) throw Error("table: filter keys must be an array or null");
  return value.map((item) => (typeof item === "boolean" ? item : key(item)));
}

function dataIndex(value: unknown): NonNullable<Column["dataIndex"]> {
  const part = (item: unknown): string | number => {
    if (typeof item === "string") return item;
    if (typeof item === "number" && Number.isSafeInteger(item) && item >= 0) return item;
    throw Error("table: dataIndex requires string fields or nonnegative integer indices");
  };
  return Array.isArray(value) ? value.map(part) : part(value);
}

function dimension(value: unknown): number | string {
  if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value)))
    return value;
  throw Error("table: dimension requires a finite number or string");
}

function fixed(value: unknown): NonNullable<Column["fixed"]> {
  if (typeof value === "boolean") return value;
  if (value === "start" || value === "end" || value === "left" || value === "right") return value;
  throw Error("table: invalid fixed column position");
}

type TableContext = { models: Pick<ComponentContext["models"], "source"> };

function column(value: TableColumn, childrenName: string, context?: TableContext): Column {
  if (!value.key) throw Error("table: columns require explicit stable keys");
  const result: Column = { key: value.key };
  result.title = value.titleValue;
  result.className = value.class;
  result.hidden = value.hidden;
  if (value.rowScope) result.rowScope = value.rowScope;
  if (value.colSpan !== undefined) result.colSpan = value.colSpan;
  if (value.rowSpan !== undefined) result.rowSpan = value.rowSpan;
  for (const span of [value.colSpan, value.rowSpan])
    if (span !== undefined && (!Number.isSafeInteger(span) || span < 0))
      throw Error("table: column span requires a nonnegative safe integer");
  if (value.children)
    result.children = value.children.map((child) => column(child, childrenName, context));
  if (value.dataIndex !== undefined) result.dataIndex = dataIndex(value.dataIndex);
  if (value.width !== undefined) result.width = dimension(value.width);
  if (value.minWidth !== undefined) {
    if (!Number.isFinite(value.minWidth) || value.minWidth < 0)
      throw Error("table: invalid minimum width");
    result.minWidth = value.minWidth;
  }
  if (value.ellipsis !== undefined) {
    const ellipsis = value.ellipsis;
    if (typeof ellipsis === "boolean") result.ellipsis = ellipsis;
    else {
      if (
        !isRecord(ellipsis) ||
        Object.keys(ellipsis).some((name) => name !== "showTitle") ||
        (ellipsis.showTitle !== undefined && typeof ellipsis.showTitle !== "boolean")
      )
        throw Error("table: invalid ellipsis options");
      result.ellipsis = ellipsis.showTitle === undefined ? {} : { showTitle: ellipsis.showTitle };
    }
  }
  if (value.responsive !== undefined) result.responsive = breakpoints(value.responsive);
  if (value.fixed !== undefined) result.fixed = fixed(value.fixed);
  if (value.align) {
    if (!["left", "right", "center"].includes(value.align))
      throw Error("table: invalid column alignment");
    result.align = value.align as NonNullable<Column["align"]>;
  }
  if (value.shouldCellUpdate) validateExpression(value.shouldCellUpdate, false);
  if (value.sorter) {
    const expression = value.sorter;
    validateExpression(expression, false);
    const compare = (a: Row, b: Row, sortOrder: SortOrder) => {
      const n = evaluateExpression(expression, {
        value: {
          record1: recordValue(a, childrenName),
          record2: recordValue(b, childrenName),
          sortOrder,
        },
      });
      if (typeof n !== "number" || !Number.isFinite(n))
        throw Error("table: sorter expression must return a finite number");
      return n;
    };
    result.sorter = compare;
    if (value.sortMultiple !== undefined) {
      if (!Number.isFinite(value.sortMultiple)) throw Error("table: invalid sort priority");
      result.sorter = { compare, multiple: value.sortMultiple };
    }
  } else if (value.sortMultiple !== undefined)
    throw Error("table: sort priority requires a sorter");
  if (value.sortOrder !== undefined) result.sortOrder = order(value.sortOrder);
  if (value.defaultSortOrder !== undefined) result.defaultSortOrder = order(value.defaultSortOrder);
  if (value.sortDirections)
    result.sortDirections = value.sortDirections.map((value) => order(value === "" ? null : value));
  if (value.filters !== undefined) {
    const read = (
      item: NonNullable<TableColumn["filters"]>[number],
    ): NonNullable<Column["filters"]>[number] => ({
      value: typeof item.value === "boolean" ? item.value : key(item.value),
      text: item.text,
      ...(item.children ? { children: item.children.map(read) } : {}),
    });
    result.filters = value.filters.map(read);
  }
  if (value.filteredValue !== undefined) result.filteredValue = filterKeys(value.filteredValue);
  if (value.defaultFilteredValue !== undefined)
    result.defaultFilteredValue = filterKeys(value.defaultFilteredValue);
  if (value.filterMultiple !== undefined) result.filterMultiple = value.filterMultiple;
  if (value.filtered !== undefined) result.filtered = value.filtered;
  if (value.filterOnClose !== undefined) result.filterOnClose = value.filterOnClose;
  if (value.filterMode !== undefined) result.filterMode = value.filterMode;
  if (value.filterSearchExpression !== undefined) {
    if (value.filterSearch !== undefined)
      throw Error("table: filterSearch boolean and expression are exclusive");
    const expression = value.filterSearchExpression;
    validateExpression(expression, false);
    result.filterSearch = (input, record) => {
      const matches = evaluateExpression(expression, { value: { input, record } });
      if (typeof matches !== "boolean")
        throw Error("table: filterSearch expression must return boolean");
      return matches;
    };
  } else if (value.filterSearch !== undefined) result.filterSearch = value.filterSearch;
  if (value.renderFilterDropdown) result.filterDropdown = () => value.filterDropdown;
  else if (value.filterDropdown !== undefined) result.filterDropdown = value.filterDropdown;
  if (value.renderFilterIcon) result.filterIcon = () => value.filterIcon;
  else if (value.filterIcon !== undefined) result.filterIcon = value.filterIcon;
  if (value.filterDropdownProps) {
    const props = value.filterDropdownProps;
    result.filterDropdownProps = {};
    let open = props.open;
    if (props.binding && context) {
      const source = context.models.source(props.binding);
      if (source.codec.kind !== "boolean")
        throw Error("table: filter open binding must be boolean");
      const raw = logicalValue(source.codec, source.value);
      if (raw !== undefined && typeof raw !== "boolean")
        throw Error("table: filter open binding must be boolean or absent");
      open = raw;
    }
    if (open !== undefined) result.filterDropdownProps.open = open;
    if (props.binding || props.onOpenChange) result.filterDropdownProps.onOpenChange = () => {};
  }
  result.filterResetToDefaultFilteredValue = value.filterResetToDefaultFilteredValue;
  if (value.onFilter) {
    const expression = value.onFilter;
    validateExpression(expression, false);
    result.onFilter = (filterValue, row) => {
      const selected = evaluateExpression(expression, {
        value: { value: filterValue, record: recordValue(row, childrenName) },
      });
      if (typeof selected !== "boolean")
        throw Error("table: filter expression must return boolean");
      return selected;
    };
  }
  return result;
}

export type VirtualToken = Parameters<typeof virtualItemHeight>[0];
export function readVirtualToken(raw: unknown): VirtualToken {
  if (!isRecord(raw)) throw Error("table: virtual token source is missing");
  const names = [
    "fontSize",
    "lineHeight",
    "lineWidth",
    "padding",
    "paddingXS",
    "paddingSM",
  ] as const;
  for (const name of names)
    if (typeof raw[name] !== "number" || !Number.isFinite(raw[name]))
      throw Error(`table: virtual token ${name} requires its original numeric value`);
  return raw as VirtualToken;
}

function breakpoints(input: string[]): string[] {
  if (input.some((point) => !points.includes(point)) || new Set(input).size !== input.length)
    throw Error("table: invalid responsive breakpoints");
  return input;
}

export function tableSpec(
  c: TableConfig,
  context?: TableContext,
  token?: VirtualToken,
  screens = c.renderContext?.screens ?? [],
): Spec {
  const childrenName = c.expandable?.childrenColumnName || "children";
  const seen = new Set<Key>();
  const readRow = (row: TableRow): Row => {
    const id = key(row.key);
    if (seen.has(id)) throw Error("table: duplicate row key");
    seen.add(id);
    if (!isRecord(row.record)) throw Error("table: records must be objects");
    return {
      key: id,
      record: row.record,
      ...(row.children !== undefined ? { children: row.children.map(readRow) } : {}),
    };
  };
  const rows = c.rows.map(readRow);
  const columns = c.columns.map((item) => column(item, childrenName, context));
  const columnKeys = new Set<Key>();
  const check = (items: Column[]) => {
    for (const item of items) {
      if (columnKeys.has(item.key)) throw Error("table: duplicate column key");
      columnKeys.add(item.key);
      if (item.children) check(item.children);
    }
  };
  check(columns);
  const spec: Spec = {
    rows,
    columns,
    pagination: false,
    direction: c.rtl ? "rtl" : "ltr",
    locale: c.locale,
    childrenColumnName: childrenName,
    prefixCls: c.prefix,
    showHeader: c.showHeader,
    screens: breakpoints(screens),
  };
  spec.virtual = c.virtual;
  if (c.virtual)
    spec.listItemHeight = virtualItemHeight(
      token ?? readVirtualToken(c.virtualToken),
      c.size === "middle" ? "medium" : c.size,
    );
  if (c.tableLayout !== undefined) spec.tableLayout = c.tableLayout;
  if (c.sticky) {
    validateContainerTarget(c.sticky.container);
    const sticky: Exclude<Spec["sticky"], boolean | undefined> = {};
    for (const name of ["offsetHeader", "offsetSummary", "offsetScroll"] as const) {
      const value = c.sticky[name];
      if (value !== undefined) {
        if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
          throw Error(`table: Sticky.${name} must be finite and safe`);
        sticky[name] = value;
      }
    }
    spec.sticky = c.sticky.enabled ? sticky : false;
  }
  if (c.scroll) {
    spec.scroll = {};
    if (c.scroll.x !== undefined)
      spec.scroll.x = c.scroll.x === true ? true : dimension(c.scroll.x);
    if (c.scroll.y !== undefined) spec.scroll.y = dimension(c.scroll.y);
    if (c.scroll.scrollToFirstRowOnChange !== undefined)
      spec.scrollToFirstRowOnChange = c.scroll.scrollToFirstRowOnChange;
  }
  if (c.expandable) {
    const e = c.expandable;
    spec.expandable = {
      defaultExpandAllRows: e.defaultExpandAllRows,
      showExpandAll: e.showExpandAll === true,
      expandedRowRender: e.expandedRowRender,
      expandRowByClick: e.expandRowByClick,
    };
    if (e.forceRender !== undefined) spec.expandable.forceRender = e.forceRender;
    if (e.controlled || e.binding) {
      const raw = e.binding && context ? context.models.source(e.binding).value : e.keys;
      spec.expandable.expandedRowKeys = keys(logicalValue(e.codec, raw));
    }
    if (e.defaultKeys !== undefined)
      spec.expandable.defaultExpandedRowKeys = keys(logicalValue(e.codec, e.defaultKeys));
    if (e.indentSize !== undefined) {
      if (!Number.isFinite(e.indentSize)) throw Error("table: indent size must be finite");
      spec.expandable.indentSize = e.indentSize;
    }
    if (e.showExpandColumn !== undefined) spec.expandable.showExpandColumn = e.showExpandColumn;
    if (e.columnWidth !== undefined) spec.expandable.columnWidth = dimension(e.columnWidth);
    if (e.fixed !== undefined) spec.expandable.fixed = fixed(e.fixed);
    if (e.rowExpandable) {
      const expression = e.rowExpandable;
      validateExpression(expression, false);
      spec.expandable.rowExpandable = (row) => {
        const result = evaluateExpression(expression, {
          value: { record: recordValue(row, childrenName) },
        });
        if (typeof result !== "boolean")
          throw Error("table: rowExpandable expression must return boolean");
        return result;
      };
    }
  }
  if (c.pagination) {
    const p = c.pagination;
    const number = (value: unknown, name: string): number => {
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
        throw Error(`table: ${name} must be a positive safe integer`);
      return value;
    };
    const current =
      p.currentBinding && context ? context.models.source(p.currentBinding).value : p.current;
    const size =
      p.pageSizeBinding && context ? context.models.source(p.pageSizeBinding).value : p.pageSize;
    spec.pagination = {};
    if (p.showSizeChanger !== undefined) spec.pagination.showSizeChanger = p.showSizeChanger;
    if (p.total !== undefined) {
      if (!Number.isSafeInteger(p.total) || p.total < 0)
        throw Error("table: total must be a nonnegative safe integer");
      spec.pagination.total = p.total;
    }
    if (p.currentControlled || p.currentBinding)
      spec.pagination.current = number(current, "current");
    if (p.defaultCurrent !== undefined)
      spec.pagination.defaultCurrent = number(p.defaultCurrent, "default current");
    if (p.pageSizeControlled || p.pageSizeBinding)
      spec.pagination.pageSize = number(size, "page size");
    if (p.defaultPageSize !== undefined)
      spec.pagination.defaultPageSize = number(p.defaultPageSize, "default page size");
  }
  if (c.selection) {
    const s = c.selection;
    const raw = s.binding && context ? context.models.source(s.binding).value : s.keys;
    const selected = keys(logicalValue(s.codec, raw));
    spec.rowSelection = {
      preserveSelectedRowKeys: s.preserveSelectedRowKeys,
      hideSelectAll: s.hideSelectAll,
    };
    if (s.type !== undefined) spec.rowSelection.type = s.type;
    if (s.checkStrictly !== undefined) spec.rowSelection.checkStrictly = s.checkStrictly;
    if (s.align !== undefined) spec.rowSelection.align = s.align;
    if (s.renderCell) spec.rowSelection.renderCell = (_checked, _record, _index, origin) => origin;
    if (s.renderColumnTitle) spec.rowSelection.columnTitle = () => s.columnTitleValue;
    else if (Object.hasOwn(s, "columnTitleValue"))
      spec.rowSelection.columnTitle = s.columnTitleValue;
    if (s.titleCheckboxProps !== undefined)
      spec.rowSelection.titleCheckboxProps = selectionProps(s.titleCheckboxProps);
    if (s.selections !== undefined)
      spec.rowSelection.selections = s.selections.map((item) => {
        if (item.action) return item.action;
        if (item.source === undefined) throw Error("table: custom selection content missing");
        return { key: item.key, text: item.source };
      });
    if (s.getCheckboxProps) {
      if (s.disabled) throw Error("table: selection has two checkbox prop sources");
      const expression = s.getCheckboxProps;
      validateExpression(expression, false);
      spec.rowSelection.getCheckboxProps = (row) =>
        selectionProps(
          evaluateExpression(expression, { value: { record: recordValue(row, childrenName) } }),
        );
    }
    if (s.columnWidth !== undefined) spec.rowSelection.columnWidth = dimension(s.columnWidth);
    if (s.fixed !== undefined) spec.rowSelection.fixed = fixed(s.fixed);
    if (s.controlled || s.binding) spec.rowSelection.selectedRowKeys = selected;
    else if (selected !== null) spec.rowSelection.defaultSelectedRowKeys = selected;
    if (s.disabled) {
      const expression = s.disabled;
      validateExpression(expression, false);
      spec.rowSelection.getCheckboxProps = (row) => {
        const disabled = evaluateExpression(expression, {
          value: { record: recordValue(row, childrenName) },
        });
        if (typeof disabled !== "boolean")
          throw Error("table: disabled expression must return boolean");
        return { disabled };
      };
    }
  }
  return spec;
}

export function semantics(c: TableConfig): SemanticState {
  const value = c.semantics.find((state) => state.key === "static");
  if (!value) throw Error("table: missing semantic state");
  return value;
}

export const stylePlan = (owner: string, c: TableConfig) =>
  prepareSemanticStyle(owner, c.semantics, parts, { ownerWeight: 8, ownedParts: true });

export function rootClasses(prefix: string, c: TableConfig): string[] {
  return [
    `${prefix}-css-var`,
    `${prefix}-wrapper`,
    ...(c.rtl ? [`${prefix}-wrapper-rtl`] : []),
    c.callerClass,
    c.rootClass,
    semantics(c).classNames.root ?? "",
    c.hashClass,
  ].filter(Boolean);
}

function findColumnOptional(columns: TableColumn[], id: Key): TableColumn | undefined {
  for (const column of columns) {
    if (column.key === id) return column;
    if (column.children) {
      const result = findColumnOptional(column.children, id);
      if (result) return result;
    }
  }
  return undefined;
}

// Only native Table layout declarations pass through this serializer. Both
// SSR and the browser use the resulting CSS without repeating unit rules.
export function layoutStyle(raw: Record<string, unknown>): string {
  const declarations: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === null || typeof value === "boolean" || value === "")
      continue;
    const name = key.startsWith("--")
      ? key
      : key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
    validateCSSProperty(name);
    let text: string;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw Error("table: layout CSS numbers must be finite");
      text = String(value);
      if (value !== 0 && key !== "zIndex" && !key.startsWith("--")) text += "px";
    } else if (typeof value === "string") text = value;
    else throw Error("table: layout CSS requires scalar values");
    declarations.push(`${name}:${cssValue(text)};`);
  }
  return declarations.join("");
}

export function serializeLayout(value: Layout) {
  const cell = (value: Layout["bodyFixed"][number]) => ({
    ...value,
    style: layoutStyle(value.style),
  });
  const col = (value: Layout["bodyColGroup"][number]) => ({
    ...value,
    style: layoutStyle({ width: value.width, minWidth: value.minWidth }),
  });
  return {
    ...value,
    headerHolderStyle: layoutStyle(value.headerHolderStyle),
    sectionStyle: layoutStyle(value.sectionStyle),
    scrollXStyle: layoutStyle(value.scrollXStyle),
    scrollYStyle: layoutStyle(value.scrollYStyle),
    scrollTableStyle: layoutStyle(value.scrollTableStyle),
    expandedStyle: layoutStyle(value.expandedStyle),
    emptyStyle: layoutStyle(value.emptyStyle),
    bodyFixed: value.bodyFixed.map(cell),
    headerFixed: value.headerFixed.map((row) => row.map(cell)),
    bodyColGroup: value.bodyColGroup.map(col),
    headerColGroup: value.headerColGroup.map(col),
  };
}

/** Apply the request's resolved props only when reading its prepared SSR frame. */
export function preparedSpec(c: TableConfig): Spec {
  const spec = tableSpec(c);
  if (c.renderContext === undefined) return spec;
  const {
    virtual: _virtual,
    screens: _screens,
    selectedKeys: rawSelected,
    ...nativeContext
  } = c.renderContext;
  if (Object.hasOwn(c.renderContext, "selectedKeys")) {
    if (!c.selection) throw Error("table: selectedKeys context requires row selection");
    validateValue(c.selection.codec, rawSelected);
    return resolvedSpec(spec, {
      ...nativeContext,
      selectedKeys: keys(logicalValue(c.selection.codec, rawSelected)),
    });
  }
  return resolvedSpec(spec, nativeContext);
}

export function preparedVirtualMetrics(c: TableConfig): VirtualMetrics {
  const v = c.renderContext?.virtual;
  if (!v) return {};
  const seen = new Set<Key>();
  const heights: [Key, number][] = v.heights.map((entry) => {
    const id = key(entry.key);
    if (seen.has(id) || !Number.isFinite(entry.height) || entry.height < 0)
      throw Error("table: invalid virtual measured height declaration");
    seen.add(id);
    return [id, entry.height];
  });
  return {
    scrollTop: v.scrollTop,
    scrollLeft: v.scrollLeft,
    heights,
    ...(v.fillerHeight === undefined ? {} : { fillerHeight: v.fillerHeight }),
    ...(v.holderWidth === undefined ? {} : { holderWidth: v.holderWidth }),
    ...(v.componentWidth === undefined ? {} : { componentWidth: v.componentWidth }),
    ...(v.holderHeight === undefined ? {} : { holderHeight: v.holderHeight }),
  };
}

export function nativeLayoutMetrics(metrics: VirtualMetrics): Metrics {
  const { widths, componentWidth, scrollbarSize, scrollLeft, scrollWidth, clientWidth } = metrics;
  return {
    ...(widths === undefined ? {} : { widths }),
    ...(componentWidth === undefined ? {} : { componentWidth }),
    ...(scrollbarSize === undefined ? {} : { scrollbarSize }),
    ...(scrollLeft === undefined ? {} : { scrollLeft }),
    ...(scrollWidth === undefined ? {} : { scrollWidth }),
    ...(clientWidth === undefined ? {} : { clientWidth }),
  };
}

export function virtualStyle(raw: Record<string, unknown>) {
  const style = { ...raw };
  for (const name of [
    "opacity",
    "flex",
    "flexGrow",
    "flexShrink",
    "order",
    "fontWeight",
    "lineHeight",
  ])
    if (typeof style[name] === "number") style[name] = String(style[name]);
  return layoutStyle(style);
}

export function serializeVirtual(value: VirtualPresentation) {
  const element = (node: ElementPlan) => ({ ...node, style: virtualStyle(node.style) });
  const row = (row: VirtualPresentation["rows"][number]) => ({
    ...row,
    row: element(row.row),
    ...(row.wrapper ? { wrapper: element(row.wrapper) } : {}),
    cells: row.cells.map((cell) => ({ ...cell, style: virtualStyle(cell.style) })),
    ...(row.expanded
      ? {
          expanded: {
            ...row.expanded,
            row: element(row.expanded.row),
            cell: element(row.expanded.cell),
          },
        }
      : {}),
  });
  const bars = (props: VirtualPresentation["scrollbars"]["vertical"]) => {
    if (!props) return undefined;
    const plan = virtualScrollbarPresentation(props);
    return { ...props, root: element(plan.root), thumb: element(plan.thumb) };
  };
  return {
    ...value,
    ...(value.root ? { root: element(value.root) } : {}),
    ...(value.holder ? { holder: element(value.holder) } : {}),
    ...(value.filler ? { filler: element(value.filler) } : {}),
    ...(value.inner ? { inner: element(value.inner) } : {}),
    rows: value.rows.map(row),
    extraRows: value.extraRows.map(row),
    scrollbars: {
      ...(value.scrollbars.vertical ? { vertical: bars(value.scrollbars.vertical) } : {}),
      ...(value.scrollbars.horizontal ? { horizontal: bars(value.scrollbars.horizontal) } : {}),
    },
  };
}

export function prepareVirtual(
  { config: c, prefix, state: supplied }: { config: TableConfig; prefix: string; state?: State },
  resolve?: PresentationResolver,
) {
  if (c.prefix !== prefix) throw Error("table: source prefix differs from its virtual frame");
  const base = preparedSpec(c);
  const state =
    supplied ?? (c.renderState === undefined ? initial(base) : readState(c.renderState, base));
  const spec = presentationSpec(c, base, resolve);
  const rows = new Map<Key, Row>();
  const choices: NonNullable<Plan["selection"]>["rows"] = [];
  const virtual = virtualPresentation(
    state,
    spec,
    preparedVirtualMetrics(c),
    cellSemantics(semantics(c)),
    (record, choice) => {
      rows.set(record.key, record);
      if (choice) choices.push(choice);
    },
  );
  const columns = new Map(virtual.leafColumns.map((col) => [col.key, col]));
  const cells = [...virtual.rows, ...virtual.extraRows].flatMap((row) =>
    row.cells
      .filter((cell) => cell.contentRequired && cell.kind === "data")
      .map((cell) => {
        const data = rows.get(row.key),
          col = columns.get(cell.columnKey);
        if (!data || !col) throw Error("table: virtual content source is unavailable");
        const value = cellValue(recordValue(data, base.childrenColumnName), col.dataIndex),
          source = findColumnOptional(c.columns, col.key);
        if (!source) throw Error("table: virtual source column is missing");
        return {
          row: row.key,
          column: col.key,
          value: computedValue(value),
          ...(source.render ? {} : { text: cellText(value) }),
        };
      }),
  );
  return { virtual: serializeVirtual(virtual), cells, choices };
}

export function prepare({
  config: c,
  prefix,
  omitPageRows,
}: {
  config: TableConfig;
  prefix: string;
  omitPageRows?: boolean;
}) {
  if (c.prefix !== prefix) throw Error("table: source prefix differs from its render frame");
  const spec = preparedSpec(c);
  let state: State;
  let result: Plan;
  let initialLayout: Layout | undefined;
  const metrics = nativeLayoutMetrics(preparedVirtualMetrics(c));
  if (c.renderState === undefined) {
    ({ state, plan: result, layout: initialLayout } = initialPlan(spec, metrics));
  } else {
    state = readState(c.renderState, spec);
    result = plan(state, spec);
  }
  // The row callbacks are bound in prepareVirtual. Only the body choice is
  // needed here, before any window or row content can be rendered.
  const geometry = initialLayout ?? layout(result, spec, metrics);
  const virtualBody =
    c.virtual && result.pageRows.length > 0 && (geometry.fixHeader || geometry.isSticky);
  const cells = virtualBody
    ? []
    : result.flatRows.flatMap((row) =>
        result.leafColumns
          .filter((col) => col.kind === "data")
          .map((col) => {
            const value = cellValue(recordValue(row, spec.childrenColumnName), col.dataIndex);
            const source = findColumnOptional(c.columns, col.key);
            if (!source) throw Error("table: planned column has no source");
            return {
              row: row.key,
              column: col.key,
              value: computedValue(value),
              ...(source.render ? {} : { text: cellText(value) }),
            };
          }),
      );

  return {
    state,
    plan: {
      ...result,
      sortedRows: undefined,
      filteredRows: undefined,
      pageRows: omitPageRows ? [] : result.pageRows,
    },
    sorterTips: Object.fromEntries(
      result.headerRows
        .flat()
        .map((cell) => [cell.columnKey, sorterTip(spec, result, cell.columnKey)]),
    ),
    classes: rootClasses(prefix, c),
    stateKey: "static",
    cells,
    layout: geometry,
    serializedLayout: serializeLayout(geometry),
    virtualBody,
  };
}

export function serializeSummary(value: SummaryLayout) {
  return {
    ...value,
    holderStyle: layoutStyle(value.holderStyle),
    tableStyle: layoutStyle(value.tableStyle),
    colGroup: value.colGroup.map((col) => ({
      ...col,
      style: layoutStyle({ width: col.width, minWidth: col.minWidth }),
    })),
    rows: value.rows.map((row) => ({
      cells: row.cells.map((cell) => ({ ...cell, style: layoutStyle(cell.style) })),
    })),
  };
}

export function prepareSummary({
  config: c,
  prefix,
  state: supplied,
  summary,
}: {
  config: TableConfig;
  prefix: string;
  state?: State;
  summary: TableSummary;
}) {
  if (c.prefix !== prefix) throw Error("table: source prefix differs from its render frame");
  const spec = preparedSpec(c),
    encoded = supplied ?? c.renderState,
    state = encoded === undefined ? initial(spec) : readState(encoded, spec);
  return serializeSummary(summaryLayout(plan(state, spec), spec, summary));
}

export { cellText };

export function serializePresentation(value: CellPresentation) {
  const rows = (rows: CellPresentation["body"]) =>
    rows.map((row) => ({
      ...row,
      style: layoutStyle(row.style),
      cells: row.cells.map((cell) => ({ ...cell, style: layoutStyle(cell.style) })),
    }));
  return { body: rows(value.body), header: rows(value.header) };
}

export function preparePresentation({
  config: c,
  prefix,
  state: supplied,
}: {
  config: TableConfig;
  prefix: string;
  state?: State;
}) {
  if (c.prefix !== prefix) throw Error("table: source prefix differs from its render frame");
  const spec = preparedSpec(c),
    encoded = supplied ?? c.renderState;
  const state = supplied ?? (encoded === undefined ? initial(spec) : readState(encoded, spec));
  return serializePresentation(
    cellPresentation(
      state,
      presentationSpec(c, spec),
      nativeLayoutMetrics(preparedVirtualMetrics(c)),
      cellSemantics(semantics(c)),
    ),
  );
}
