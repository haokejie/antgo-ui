import type {
  JSONValue,
  SemanticState,
  SemanticStyle,
  TableConfig,
  TableNativeProps,
} from "../../internal/browser/generated/protocol";
import { parseTableNativeProps } from "../../internal/browser/generated/protocol";
import { validateDOMEvents } from "../../internal/browser/shared/dom-events";
import type { CellSemantics, Column, NativeAttributes, Row, Spec } from "./native_gen.mjs";

export function nativeStyle(
  value: SemanticStyle | undefined,
): Record<string, JSONValue> | undefined {
  if (!value) return undefined;
  const style: Record<string, JSONValue> = {};
  for (const name of value.order ?? Object.keys(value.properties)) {
    const property = name.startsWith("--")
      ? name
      : name.replace(/-([a-z])/g, (_match, char: string) => char.toUpperCase());
    const content = value.properties[name];
    if (content === undefined) throw Error("table: missing ordered native style");
    style[property] = value.numberProperties?.includes(name) ? Number(content) : content;
  }
  return style;
}

export function attributes(value: TableNativeProps): NativeAttributes {
  validateDOMEvents(value.events);
  for (const [name, content] of Object.entries(value.attrs)) {
    const lower = name.toLowerCase();
    if (
      !/^[A-Za-z_:][A-Za-z0-9_.:-]*$/.test(name) ||
      lower.startsWith("on") ||
      lower.startsWith("data-antgo") ||
      ["class", "style", "colspan", "rowspan"].includes(lower)
    )
      throw Error("table: invalid or owned native property attribute");
    if (
      content !== null &&
      typeof content !== "string" &&
      typeof content !== "number" &&
      typeof content !== "boolean"
    )
      throw Error("table: native property attribute requires a scalar");
  }
  for (const span of [value.colSpan, value.rowSpan])
    if (span !== undefined && (!Number.isSafeInteger(span) || span < 0))
      throw Error("table: native cell span requires a nonnegative safe integer");
  const result: NativeAttributes = { ...value.attrs, className: value.className };
  const style = nativeStyle(value.style);
  if (style) result.style = style;
  if (value.colSpan !== undefined) result.colSpan = value.colSpan;
  if (value.rowSpan !== undefined) result.rowSpan = value.rowSpan;
  return result;
}

export type PresentationResolver = (request: {
  kind: "cell" | "row" | "class";
  row: Row["key"];
  index: number;
  column?: string;
  indent?: number;
}) => unknown;

export function presentationSpec(c: TableConfig, base: Spec, resolve?: PresentationResolver): Spec {
  const metadata = c.elementProps;
  const body = (row: Row, index: number) => {
    const props = metadata.body.find(
      (candidate) => JSON.stringify(candidate.row) === JSON.stringify(row.key),
    );
    if (!props || props.index !== index)
      throw Error("table: current Go row properties require a fresh Renderer frame");
    return props;
  };
  const columns = (items: Column[]): Column[] =>
    items.map((column) => {
      const source = find(c.columns, String(column.key));
      const result = { ...column };
      if (column.children) result.children = columns(column.children);
      if (source?.onCell)
        result.onCell = (row, index) => {
          if (resolve)
            return attributes(
              parseTableNativeProps(
                resolve({ kind: "cell", row: row.key, index, column: source.key }),
              ),
            );
          const props = body(row, index).cells.find((cell) => cell.column === source.key);
          if (!props) throw Error("table: missing declared Go cell properties");
          return attributes(props.props);
        };
      if (source?.onHeaderCell)
        result.onHeaderCell = () => {
          const props = metadata.header
            .flatMap((row) => row.cells)
            .find((cell) => cell.column === source.key);
          if (!props) throw Error("table: missing declared Go header cell properties");
          return attributes(props.props);
        };
      return result;
    });
  const spec = { ...base, columns: columns(base.columns) };
  if (c.selection?.onCell) {
    const selectionColumn = c.selection.columnKey;
    if (selectionColumn === undefined || !base.rowSelection)
      throw Error("table: selection OnCell is missing its original column identity");
    spec.rowSelection = {
      ...base.rowSelection,
      onCell: (row, index) => {
        if (resolve)
          return attributes(
            parseTableNativeProps(
              resolve({ kind: "cell", row: row.key, index, column: selectionColumn }),
            ),
          );
        const props = body(row, index).cells.find((cell) => cell.column === selectionColumn);
        if (!props) throw Error("table: missing declared selection cell properties");
        return attributes(props.props);
      },
    };
  }
  if (metadata.onRow)
    spec.onRow = (row, index) =>
      attributes(
        resolve
          ? parseTableNativeProps(resolve({ kind: "row", row: row.key, index }))
          : body(row, index).props,
      );
  if (metadata.rowClassCallback)
    spec.rowClassName = (row, index, indent) => {
      if (!resolve) return body(row, index).rowClassName;
      const name = resolve({ kind: "class", row: row.key, index, indent });
      if (typeof name !== "string")
        throw Error("table: RowClassName resolver must return a string");
      return name;
    };
  else spec.rowClassName = metadata.rowClassName;
  if (metadata.onHeaderRow)
    spec.onHeaderRow = (_columns, index) => {
      const props = metadata.header.find((row) => row.index === index);
      if (!props) throw Error("table: missing declared Go header row properties");
      return attributes(props.props);
    };
  return spec;
}

function find(
  columns: TableConfig["columns"],
  key: string,
): TableConfig["columns"][number] | undefined {
  for (const column of columns) {
    if (column.key === key) return column;
    const nested = column.children && find(column.children, key);
    if (nested) return nested;
  }
  return undefined;
}

export function cellSemantics(s: SemanticState): CellSemantics {
  const part = (name: string) => {
    const style = nativeStyle(s.styles.find((style) => style.part === name));
    return { className: s.classNames[name] ?? "", ...(style ? { style } : {}) };
  };
  return {
    body: { row: part("body.row"), cell: part("body.cell") },
    header: { row: part("header.row"), cell: part("header.cell") },
  };
}
