import type {
  Binding,
  CalendarControl,
  DateValue,
  JSONValue,
  ValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerRadioGroupParent } from "../../internal/browser/shared/radio-group-parent";
import { isRecord } from "../../internal/browser/shared/schema";
import { registerSelectParent } from "../../internal/browser/shared/select-parent";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import { createDateEngine } from "../../internal/dateengine/source";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import rules from "../../internal/schema/calendarstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { registerCalendar } from "./control";
import { read } from "./descriptor";
import { orderChildren } from "./dom";
import { headerSynchronizer } from "./header-sync";
import { cellClasses, clockValue, input, lang, rootClasses, semantic, signature } from "./logic";
import {
  buildPanel,
  type Cell,
  changeMode,
  header,
  headerChange,
  type Mode,
  type Panel,
  type Source,
  select,
  type Transition,
} from "./native_gen.mjs";

type Row = { node: HTMLTableRowElement; cells: Map<string, HTMLTableCellElement> };
const json = (value: unknown): JSONValue => JSON.parse(JSON.stringify(value));
const day = (v: DateValue) => JSON.stringify([v.kind, v.civil?.year, v.civil?.month, v.civil?.day]);
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readDeclaration(root, context, read);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { styles, c, prefix, sources } = readDeclaration(root, context, read),
      sheet = styles.own(root);
    owner.cleanup(sheet.dispose);
    const foundTable = root.querySelector<HTMLTableElement>(`table.${CSS.escape(prefix)}-content`),
      foundPanel = root.querySelector<HTMLElement>("[data-antgo-calendar-panel-type]");
    if (!foundTable || !foundPanel || !foundTable.tBodies[0])
      throw Error("calendar: missing panel structure");
    const table = foundTable,
      panel = foundPanel,
      tbody = table.tBodies[0] as HTMLTableSectionElement;
    let inner = readDateValue(c.value),
      innerMode = c.mode as Mode,
      ready = false,
      busy = false,
      restoring = false,
      disposed = false,
      requested = "";
    let rows = new Map<string, Row>(),
      cellPlans = new Map<HTMLElement, { value: DateValue; disabled: boolean; source: Source }>();
    const retired = new Set<HTMLElement>(),
      leases = new Map<HTMLElement, () => void>();
    let monthNode: HTMLElement | undefined,
      yearParent: ReturnType<typeof registerSelectParent> | undefined,
      monthParent: ReturnType<typeof registerSelectParent> | undefined,
      modeParent: ReturnType<typeof registerRadioGroupParent> | undefined;
    const originalClasses = root.className;
    function bound(b: ValueBinding) {
      const source = context.models.source(b);
      return logicalValue(source.codec, source.value);
    }
    function value() {
      const raw = c.binding ? bound(c.binding) : c.controlled ? c.value : inner;
      const v = readDateValue(raw);
      return v.kind === "undefined" ? readDateValue(c.value) : v;
    }
    function mode(): Mode {
      const m = c.modeBinding ? bound(c.modeBinding) : c.modeControlled ? c.mode : innerMode;
      if (m !== "month" && m !== "year") throw Error("calendar: invalid mode source");
      return m;
    }
    function now() {
      return !ready || c.clock.domain === "snapshot" ? c.now : clockValue(Date.now(), c.clock);
    }
    function currentInput() {
      return input(c, value(), mode(), now());
    }
    function frameKey(v = value(), m = mode(), n = now()) {
      return `${signature(v)}|${m}|${day(n)}`;
    }
    function state() {
      return semantic(c, mode());
    }
    function source(name: string) {
      const html = sources.get(name);
      if (html === undefined) throw Error("calendar: missing finite source");
      const t = document.createElement("template");
      t.innerHTML = html;
      return t.content;
    }
    function emit(name: string, binding: Binding | undefined, data: JSONValue) {
      if (binding) context.events.emit(root, `calendar.${name}`, binding, data);
    }
    function writeValue(v: DateValue, changed: boolean) {
      if (c.binding && changed) {
        const n = normalize(root, context, c.binding, v);
        context.models.write(c.binding, n.value);
        fieldChange(root, "change", n.changed);
        fieldValidate(root);
      } else if (!c.controlled && !c.binding) inner = v;
    }
    function perform(t: Transition, changeValue: boolean) {
      const changed = t.events.some((e) => e.type === "change");
      if (changeValue) writeValue(t.value, changed);
      else if (c.modeBinding) context.models.write(c.modeBinding, t.mode);
      else if (!c.modeControlled) innerMode = t.mode;
      for (const e of t.events) {
        if (e.type === "change") emit("change", c.onChange, { value: json(e.value) });
        else if (e.type === "panelChange")
          emit("panelChange", c.onPanelChange, { value: json(e.value), mode: e.mode ?? mode() });
        else emit("select", c.onSelect, { value: json(e.value), source: e.source ?? "date" });
      }
    }
    function apply(command: CalendarControl) {
      if (command.action === "mode") {
        if (!command.mode) throw Error("calendar: missing mode");
        perform(changeMode(currentInput(), command.mode), false);
      } else {
        if (!command.value) throw Error("calendar: missing value");
        perform(select(currentInput(), command.value, "customize"), true);
      }
    }
    function disposeNode(node: HTMLElement) {
      retired.delete(node);
      leases.get(node)?.();
      leases.delete(node);
      node.remove();
      context.destroyOwned(node);
    }
    function retire(node: HTMLElement) {
      node.remove();
      retired.add(node);
      context.events.afterCommit(() => {
        if (retired.has(node)) disposeNode(node);
      });
    }
    function ownPart(node: HTMLElement, part: string) {
      node.dataset.antgoSemanticPart = part;
      node.dataset.antgoSemanticPartOwner = root.id;
    }
    function getHeader() {
      return header(currentInput());
    }
    function selectRoot(name: string) {
      return root.querySelector<HTMLElement>(`[id="${CSS.escape(root.id)}-${name}-root"]`);
    }
    function bindMonth(node: HTMLElement) {
      monthNode = node;
      const parent = registerSelectParent(node, {
        value: () => getHeader().month,
        options: () => getHeader().monthOptions,
        change: (raw) => {
          if (typeof raw !== "number") throw Error("calendar: numeric month required");
          transaction(() => perform(headerChange(currentInput(), "month", raw), true));
        },
      });
      monthParent = parent;
      leases.set(node, () => {
        parent.dispose();
        if (monthNode === node) {
          monthNode = undefined;
          monthParent = undefined;
        }
      });
    }
    if (!c.customHeader) {
      const year = selectRoot("year"),
        group = root.querySelector<HTMLElement>(`[id="${CSS.escape(root.id)}-mode"]`);
      if (!year || !group) throw Error("calendar: missing header controls");
      yearParent = registerSelectParent(year, {
        value: () => getHeader().year,
        options: () => getHeader().yearOptions,
        change: (raw) => {
          if (typeof raw !== "number") throw Error("calendar: numeric year required");
          transaction(() => perform(headerChange(currentInput(), "year", raw), true));
        },
      });
      owner.cleanup(yearParent.dispose);
      modeParent = registerRadioGroupParent(group, {
        value: mode,
        change: (raw) => {
          if (raw !== "month" && raw !== "year") throw Error("calendar: invalid header mode");
          transaction(() => perform(changeMode(currentInput(), raw), false));
        },
      });
      owner.cleanup(modeParent.dispose);
      const month = selectRoot("month");
      if (month) bindMonth(month);
    }
    const syncHeaderInputs = headerSynchronizer();
    function syncHeader() {
      if (c.customHeader) return;
      const holder = root.querySelector<HTMLElement>("[data-antgo-calendar-header]");
      if (!holder) throw Error("calendar: missing header");
      if (mode() === "month" && !monthNode) {
        const fragment = source("control-month"),
          node = fragment.querySelector<HTMLElement>("[data-antgo-component=selectbox]");
        if (!node) throw Error("calendar: missing month Select source");
        const switcher = holder.querySelector<HTMLElement>(`[id="${CSS.escape(root.id)}-mode"]`);
        holder.insertBefore(fragment, switcher);
        bindMonth(node);
        if (ready) context.mountOwned(node);
      } else if (mode() === "year" && monthNode) {
        const old = monthNode;
        monthNode = undefined;
        monthParent = undefined;
        retire(old);
      }
      const h = getHeader();
      syncHeaderInputs(
        {
          ...(yearParent ? { year: yearParent } : {}),
          ...(monthParent ? { month: monthParent } : {}),
          ...(modeParent ? { mode: modeParent } : {}),
        },
        {
          year: { value: h.year, options: h.yearOptions },
          month: { value: h.month, options: h.monthOptions },
          mode: mode(),
        },
      );
      holder.className = [`${prefix}-calendar-header`, state().classNames.header]
        .filter(Boolean)
        .join(" ");
    }
    function contentKey(cell: Cell, engine: ReturnType<typeof createDateEngine>) {
      return `${cell.type}:${engine.format(cell.value, cell.type === "month" ? "YYYY-MM" : "YYYY-MM-DD")}`;
    }
    function paintCell(node: HTMLTableCellElement, cell: Cell, key: string, newNode: boolean) {
      const s = state(),
        record = c.cells.find((v) => v.key === key && v.mode === mode());
      node.dataset.antgoCalendarCell = key;
      node.dataset.antgoCalendarValue = JSON.stringify(cell.value);
      node.className = cellClasses(prefix, s, cell);
      ownPart(node, "item");
      if (cell.title === undefined) node.removeAttribute("title");
      else node.title = cell.title;
      cellPlans.set(node, {
        value: cell.value,
        disabled: cell.disabled,
        source: cell.type === "month" ? "month" : "date",
      });
      if (newNode) {
        if (record?.full) node.append(source(record.source));
        else {
          const box = document.createElement("div"),
            label = document.createElement("div"),
            body = document.createElement("div");
          box.className = `${prefix}-cell-inner ${prefix}-calendar-date`;
          label.className = `${prefix}-calendar-date-value`;
          body.className = `${prefix}-calendar-date-content`;
          ownPart(body, "itemContent");
          if (record) body.append(source(record.source));
          box.append(label, body);
          node.append(box);
        }
      }
      if (!record?.full) {
        const box = node.firstElementChild,
          label = box?.firstElementChild,
          body = box?.lastElementChild;
        if (
          !(box instanceof HTMLElement) ||
          !(label instanceof HTMLElement) ||
          !(body instanceof HTMLElement)
        )
          throw Error("calendar: missing cell content");
        box.className = [
          `${prefix}-cell-inner`,
          `${prefix}-calendar-date`,
          cell.contentToday && `${prefix}-calendar-date-today`,
        ]
          .filter(Boolean)
          .join(" ");
        label.textContent = cell.text;
        body.className = [`${prefix}-calendar-date-content`, s.classNames.itemContent]
          .filter(Boolean)
          .join(" ");
      }
      return !!record;
    }
    function paintPanel(plan: Panel, n: DateValue) {
      const s = state(),
        type = plan.type,
        engine = createDateEngine({ now: n, locale: lang(c).locale });
      panel.className = [
        `${prefix}-${type}-panel`,
        type === "date" && c.showWeek && `${prefix}-date-panel-show-week`,
      ]
        .filter(Boolean)
        .join(" ");
      panel.dataset.antgoCalendarPanelType = type;
      const body = table.parentElement;
      if (!body) throw Error("calendar: missing body");
      body.className = [`${prefix}-body`, s.classNames.body].filter(Boolean).join(" ");
      table.className = [`${prefix}-content`, s.classNames.content].filter(Boolean).join(" ");
      if (plan.headers.length) {
        const h = table.tHead ?? table.createTHead(),
          tr = document.createElement("tr");
        for (let index = 0; index < plan.headers.length; index++) {
          const th = document.createElement("th"),
            text = plan.headers[index] ?? "";
          if (index === 0 && c.showWeek) {
            const span = document.createElement("span");
            span.dataset.antgoCalendarWeekLabel = "true";
            span.textContent = text;
            th.append(span);
          } else th.textContent = text;
          tr.append(th);
        }
        h.replaceChildren(tr);
      } else table.tHead?.remove();
      const oldCells = new Map<string, HTMLTableCellElement>();
      for (const row of rows.values()) for (const [key, node] of row.cells) oldCells.set(key, node);
      const nextRows = new Map<string, Row>();
      cellPlans = new Map();
      const orderedRows: Node[] = [],
        added: HTMLElement[] = [];
      for (let index = 0; index < plan.rows.length; index++) {
        const row = plan.rows[index];
        if (!row) continue;
        const node = rows.get(row.key)?.node ?? document.createElement("tr"),
          cells = new Map<string, HTMLTableCellElement>(),
          ordered: Node[] = [];
        node.dataset.antgoCalendarRow = row.key;
        if (row.week) {
          let week = node.querySelector<HTMLTableCellElement>(":scope>[data-antgo-calendar-week]");
          if (!week) {
            week = document.createElement("td");
            week.dataset.antgoCalendarWeek = "true";
            const inner = document.createElement("div");
            inner.className = `${prefix}-cell-inner`;
            week.append(inner);
          }
          week.className = [
            `${prefix}-cell`,
            `${prefix}-cell-week`,
            row.week.disabled && `${prefix}-cell-disabled`,
          ]
            .filter(Boolean)
            .join(" ");
          if (week.firstElementChild) week.firstElementChild.textContent = row.week.text;
          week.dataset.antgoCalendarValue = JSON.stringify(row.week.value);
          cellPlans.set(week, {
            value: row.week.value,
            disabled: row.week.disabled,
            source: "date",
          });
          ordered.push(week);
        }
        for (const cell of row.cells) {
          const key = contentKey(cell, engine),
            existing = oldCells.get(key),
            td = existing ?? document.createElement("td");
          oldCells.delete(key);
          const custom = paintCell(td, cell, key, !existing);
          ordered.push(td);
          cells.set(key, td);
          if (custom && !existing && ready) added.push(td);
        }
        orderChildren(node, ordered);
        orderedRows.push(node);
        nextRows.set(row.key, { node, cells });
      }
      orderChildren(tbody, orderedRows);
      for (const node of oldCells.values()) {
        if (c.cells.length) retire(node);
        else node.remove();
      }
      for (const [key, row] of rows)
        if (!nextRows.has(key)) {
          row.node.remove();
        }
      rows = nextRows;
      for (const node of added) context.mountOwned(node);
    }
    for (const tr of tbody.rows) {
      const cells = new Map<string, HTMLTableCellElement>();
      for (const td of tr.cells)
        if (td.dataset.antgoCalendarCell) cells.set(td.dataset.antgoCalendarCell, td);
      rows.set(tr.dataset.antgoCalendarRow ?? String(rows.size), { node: tr, cells });
    }
    function requestRenderer(key: string, n: DateValue) {
      const renderer = c.renderer;
      if (!renderer || requested === key) return;
      requested = key;
      context.events.afterCommit(() => {
        if (!owner.signal.aborted && frameKey() === key)
          context.events.emit(root, "calendar.render", renderer.binding, {
            version: renderer.version,
            value: json(value()),
            mode: mode(),
            now: json(n),
          });
      });
    }
    function updateStyle() {
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      c.hashClass = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "calendar",
          links.component + rules.component,
          prefix,
          c.hashClass,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          theme.settings.iconPrefixCls,
          theme,
        );
    }
    function paint() {
      if (disposed) return;
      updateStyle();
      const s = state(),
        n = now();
      root.className = [rootClasses(prefix, c, s), root.dataset.antgoCssVar]
        .filter(Boolean)
        .join(" ");
      root.dataset.antgoSemanticState = s.key;
      syncHeader();
      const key = frameKey(value(), mode(), n),
        frame = frameKey(c.value, c.mode as Mode, c.now);
      if (c.renderer && key !== frame) {
        requestRenderer(key, n);
        return;
      }
      const i = currentInput();
      paintPanel(buildPanel(i), n);
    }
    function snapshot(): JSONValue {
      return {
        version: 1,
        inner: json(inner),
        mode: innerMode,
        controlled: c.controlled,
        modeControlled: c.modeControlled,
      };
    }
    function restore(saved: JSONValue) {
      if (
        !isRecord(saved) ||
        saved.version !== 1 ||
        (saved.mode !== "month" && saved.mode !== "year")
      )
        throw Error("calendar: invalid snapshot");
      if (!c.controlled && !c.binding && saved.controlled === false)
        inner = readDateValue(saved.inner);
      if (!c.modeControlled && !c.modeBinding && saved.modeControlled === false)
        innerMode = saved.mode;
      paint();
    }
    function checkpoint(withModels: boolean, withOwned = true) {
      const saved = snapshot(),
        dom = checkpointDOM(root),
        oldRows = new Map(rows),
        oldPlans = new Map(cellPlans),
        oldMonth = monthNode,
        oldMonthParent = monthParent,
        oldRetired = new Set(retired),
        owned = withOwned ? context.captureTree(root) : undefined,
        focus = captureFocus(),
        models = withModels ? context.models.snapshot() : undefined,
        oldRequested = requested;
      return () => {
        restoring = true;
        try {
          if (models) context.models.restore(models);
          if (monthNode && monthNode !== oldMonth) disposeNode(monthNode);
          for (const row of rows.values())
            for (const node of row.cells.values())
              if (![...oldRows.values()].some((r) => [...r.cells.values()].includes(node)))
                disposeNode(node);
          dom();
          rows = oldRows;
          cellPlans = oldPlans;
          monthNode = oldMonth;
          monthParent = oldMonthParent;
          for (const node of [...retired]) if (!oldRetired.has(node)) retired.delete(node);
          requested = oldRequested;
          restore(saved);
          if (owned) {
            context.mountOwned(root);
            context.restoreTree(root, owned);
          }
          restoreFocus(focus);
        } finally {
          restoring = false;
        }
      };
    }
    function transaction(work: () => void) {
      if (disposed) return;
      if (busy) {
        work();
        return;
      }
      const undo = checkpoint(true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        work();
        paint();
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (e) {
            errors.push(e);
          }
        throw errors.length === 1 ? error : new AggregateError(errors, "calendar: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(work: () => void) {
      try {
        transaction(work);
      } catch (e) {
        context.report(e);
      }
    }
    root.addEventListener(
      "click",
      (event) => {
        const target =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>("td[data-antgo-calendar-value]")
            : null;
        if (!target || !root.contains(target)) return;
        const cell = cellPlans.get(target);
        if (cell && !cell.disabled)
          run(() => perform(select(currentInput(), cell.value, cell.source), true));
      },
      { signal: owner.signal },
    );
    owner.cleanup(
      registerCalendar(root, {
        prepare(command) {
          const undo = checkpoint(false);
          return { commit: () => transaction(() => apply(command)), rollback: undo };
        },
      }),
    );
    owner.cleanup(
      context.models.subscribe(() => {
        if (!busy && !restoring) paint();
      }, [c.binding, c.modeBinding]),
    );
    context.themes.observe(root, updateStyle, { signal: owner.signal, tokens: ["screen*"] });
    owner.cleanup(
      context.themes.registerComponentVariables(root, "Calendar", `${prefix}-calendar`),
    );
    owner.cleanup(() => {
      disposed = true;
      for (const node of [...retired]) disposeNode(node);
      for (const stop of leases.values()) stop();
      leases.clear();
      root.className = originalClasses;
    });
    paint();
    ready = true;
    if (c.clock.domain === "browser") {
      if (c.clockValue) inner = now();
      paint();
    }
    return {
      update: paint,
      snapshot,
      restore,
      // Runtime already saves every child native boundary in this transaction.
      // Only business/content transactions need the children's logical snapshots.
      native: { snapshot, restore, checkpoint: () => checkpoint(false, false) },
    };
  });
