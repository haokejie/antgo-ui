import type { DatePickerConfig, SemanticState } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import {
  type ColumnType,
  mountTimeColumn,
  type ScrollProps,
  type Panel as TimePanel,
  type UnitValue,
} from "../../internal/pickertime/native_gen.mjs";
import { language, signature, timeCellKey } from "./logic";
export type TimeColumns = Map<
  string,
  { node: HTMLElement; control: ReturnType<typeof mountTimeColumn>; signature: string }
>;

function mountColumn(node: HTMLElement, props: ScrollProps) {
  return mountTimeColumn(node, props, {
    render(view) {
      node.setAttribute("role", view.role);
      const label = view["aria-label"];
      if (label === undefined) node.removeAttribute("aria-label");
      else node.setAttribute("aria-label", label);
      view.children.forEach(({ props: cell }, index) => {
        const li = node.children[index];
        if (!(li instanceof HTMLLIElement)) throw Error("datepicker: missing time unit");
        cell.ref?.(li);
        li.tabIndex = cell.tabIndex;
        li.setAttribute("role", cell.role);
        li.setAttribute("aria-label", cell["aria-label"]());
        li.setAttribute("aria-disabled", String(cell["aria-disabled"]));
        li.setAttribute("aria-selected", String(cell["aria-selected"]));
      });
    },
  });
}

// The popup keeps its DOM while hidden. Pending scroll selections and frame
// callbacks belong to a single opening, even if the value does not change.
export function releaseTimeColumns(columns: TimeColumns) {
  for (const column of columns.values()) column.control.dispose();
  columns.clear();
}

type TimeView = {
  popup: HTMLElement | undefined;
  c: DatePickerConfig;
  prefix: string;
  s: SemanticState;
  context: ComponentContext;
  timeColumns: TimeColumns;
  source: (name: string) => DocumentFragment;
  retire: (node: HTMLElement) => void;
  mark: (node: HTMLElement, part: string) => void;
  run: (work: () => void) => void;
  applyTime: (
    type: ColumnType,
    action: "select" | "hover" | "leave" | "doubleClick",
    value: UnitValue,
  ) => void;
  order: (parent: Node, nodes: readonly Node[]) => void;
};
export function paintTimeView(view: TimeView, plan: TimePanel | null) {
  const { popup, c, prefix, s, context, timeColumns, source, retire, mark, run, applyTime, order } =
    view;
  if (!popup) return;
  const body = popup.querySelector<HTMLElement>("[data-antgo-datepicker-panel]");
  if (!body) throw Error("datepicker: missing panel");
  let time = body.querySelector<HTMLElement>("[data-antgo-datepicker-time-panel]");
  const date = body.querySelector<HTMLElement>("[data-antgo-datepicker-date-panel]"),
    wrapper = body.querySelector<HTMLElement>("[data-antgo-datepicker-datetime]");
  if (!plan) {
    releaseTimeColumns(timeColumns);
    if (time) retire(time);
    if (wrapper && date) {
      body.insertBefore(date, wrapper);
      wrapper.remove();
    }
    return;
  }
  let parent: HTMLElement = body;
  if (c.picker !== "time") {
    let layout = wrapper;
    if (!layout) {
      layout = document.createElement("div");
      layout.className = `${prefix}-datetime-panel`;
      layout.dataset.antgoDatepickerDatetime = "";
      body.prepend(layout);
      if (date) layout.append(date);
    }
    parent = layout;
  }
  if (!time) {
    time = document.createElement("div");
    time.className = `${prefix}-time-panel`;
    time.dataset.antgoDatepickerTimePanel = "";
    parent.append(time);
  }

  if (c.picker !== "time") {
    let header = time.querySelector<HTMLElement>("[data-antgo-datepicker-time-header]");
    if (!header) {
      const wrap = document.createElement("div");
      wrap.className = [`${prefix}-header`, s.classNames["popup.header"]].filter(Boolean).join(" ");
      mark(wrap, "popup.header");
      header = document.createElement("div");
      header.className = `${prefix}-header-view`;
      header.dataset.antgoDatepickerTimeHeader = "";
      wrap.append(header);
      time.prepend(wrap);
    }
    header.textContent = plan.headerText;
  }
  let content = time.querySelector<HTMLElement>("[data-antgo-datepicker-time-content]");
  if (!content) {
    content =
      time.querySelector<HTMLElement>(`.${prefix}-content`) ?? document.createElement("div");
    content.dataset.antgoDatepickerTimeContent = "";
    if (!content.parentNode) time.append(content);
  }
  content.className = [`${prefix}-content`, s.classNames["popup.content"]]
    .filter(Boolean)
    .join(" ");
  mark(content, "popup.content");
  const ordered: HTMLElement[] = [];
  for (const column of plan.columns) {
    const type = column.type;
    let ul = [...content.children].find(
      (node) => node instanceof HTMLElement && node.dataset.antgoDatepickerTimeColumn === type,
    ) as HTMLElement | undefined;
    if (!ul) {
      ul = document.createElement("ul");
      ul.dataset.antgoDatepickerTimeColumn = type;
      ul.dataset.type = type;
      ul.className = `${prefix}-time-panel-column`;
      content.append(ul);
    }
    const existing = new Map(
      [...ul.children]
        .filter((node): node is HTMLElement => node instanceof HTMLElement)
        .map((node) => [node.dataset.antgoDatepickerTimeKey, node]),
    );
    const empty = !existing.size;
    const units: HTMLElement[] = [],
      added: HTMLElement[] = [];
    for (const unit of column.units) {
      const key = timeCellKey(type, unit.value),
        previous = existing.get(key),
        node = previous ?? document.createElement("li");
      existing.delete(key);
      node.dataset.antgoDatepickerTimeUnit = JSON.stringify(unit.value);
      node.dataset.antgoDatepickerTimeKey = key;
      node.dataset.value = String(unit.value);
      node.className = [
        `${prefix}-time-panel-cell`,
        s.classNames["popup.item"],
        unit.selected && `${prefix}-time-panel-cell-selected`,
        unit.disabled && `${prefix}-time-panel-cell-disabled`,
      ]
        .filter(Boolean)
        .join(" ");
      mark(node, "popup.item");
      const record = c.timeCells?.find((row) => row.key === key);
      if (!previous) {
        if (record) node.append(source(record.source));
        else {
          const inner = document.createElement("div");
          inner.className = `${prefix}-time-panel-cell-inner`;
          inner.textContent = unit.label;
          node.append(inner);
        }
        if (record) added.push(node);
      } else if (!record && node.firstElementChild) node.firstElementChild.textContent = unit.label;
      units.push(node);
    }
    order(ul, units);
    for (const node of existing.values()) {
      if (c.timeCells?.length) retire(node);
      else node.remove();
    }
    if (empty && added.length > 1) context.mountOwned(ul);
    else for (const node of added) context.mountOwned(node);
    const props: ScrollProps = {
      locale: language(c),
      units: column.units,
      value: column.value,
      type,
      ...(column.optionalValue !== undefined ? { optionalValue: column.optionalValue } : {}),
      changeOnScroll: (c.time ?? c.showTime)?.changeOnScroll ?? false,
      onChange: (value) => {
        // A fractional popup position can emit a scroll event even when the
        // selected unit is already aligned. Repainting it would reset the
        // pending wheel selection in a different column.
        if (column.value !== value) run(() => applyTime(type, "select", value));
      },
      onHover: (value) =>
        run(() => applyTime(type, value === null ? "leave" : "hover", value ?? 0)),
    };
    const key = signature({
        units: column.units,
        value: column.value,
        optionalValue: column.optionalValue,
        changeOnScroll: props.changeOnScroll,
      }),
      old = timeColumns.get(type);
    if (old && old.node !== ul) {
      old.control.dispose();
      timeColumns.delete(type);
    }
    const live = timeColumns.get(type);
    if (live) {
      if (live.signature !== key) {
        live.control.update(props);
        live.signature = key;
      }
    } else timeColumns.set(type, { node: ul, control: mountColumn(ul, props), signature: key });
    ordered.push(ul);
  }
  for (const [type, column] of timeColumns)
    if (!plan.columns.some((c) => c.type === type)) {
      column.control.dispose();
      timeColumns.delete(type);
      retire(column.node);
    }
  order(content, ordered);
}
