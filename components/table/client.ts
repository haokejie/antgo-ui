import type {
  Binding,
  JSONValue,
  TableConfig,
  TableNativeProps,
  TableVirtualContext,
  ValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { registerCheckboxParent } from "../../internal/browser/shared/checkbox-parent";
import { computedValue } from "../../internal/browser/shared/computed";
import { resolveContainerTarget } from "../../internal/browser/shared/container-target";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { domSnapshot, mountElementDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerPaginationParent } from "../../internal/browser/shared/pagination-parent";
import { registerRadioParent } from "../../internal/browser/shared/radio-parent";
import { observeScreens, screenQueries } from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import { measureTargetScrollbar } from "../../internal/browser/shared/scroll-lock";
import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
  semanticCSS,
} from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerTooltipParent } from "../../internal/browser/shared/tooltip-parent";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/tablestyles/rules.json";
import { cellChildren, retainedText, shouldUpdateCell } from "./cell-update";
import { registerTable } from "./control";
import { read } from "./descriptor";
import { createFilters } from "./filter";
import { fitFixedColumns, paintNativeLayout } from "./layout-view";
import {
  cellText,
  layoutStyle,
  nativeLayoutMetrics,
  preparedSpec,
  preparedVirtualMetrics,
  readVirtualToken,
  rootClasses,
  semantics,
  sorterTip,
  stylePlan,
  tableSpec,
} from "./logic";
import {
  type Action,
  type CellPresentation,
  cellPresentation,
  cellValue,
  containerWidth,
  createScrollController,
  createStickyScrollController,
  type FlatRow,
  initial,
  type Key,
  layout,
  type Metrics,
  type Plan,
  plan,
  prepareVirtualPresentation,
  readState,
  recordValue,
  recordValues,
  renderContext,
  type Spec,
  scrollTo,
  summaryLayout,
  type Event as TableEvent,
  transition,
  type VirtualCellPlan,
  type VirtualMetrics,
  type VirtualPresentation,
  type VirtualRowPlan,
  virtualPresentation,
  wheelScroll,
} from "./native_gen.mjs";
import { cellSemantics, presentationSpec } from "./presentation";
import {
  paintNativeAttributes,
  paintPresentedCell,
  paintPresentedRow,
  presentedCSS,
} from "./presentation-view";
import { createRendererEvents } from "./renderer-events";
import { createVirtualScroller } from "./virtual-scroll";
import { paintVirtual, paintVirtualScrollbar } from "./virtual-view";

type OwnedFrame = { frame: string; source: string; snapshots: Map<string, InstanceSnapshot> };
// Runtime snapshots retain the same collection across this one owner handoff.
const ownedHandoffs = new WeakMap<object, OwnedFrame>();
const json = (value: unknown): JSONValue => JSON.parse(JSON.stringify(value));
const canonical = (value: unknown) => JSON.stringify(value);
const hashKey = (key: Key) =>
  sha256(new TextEncoder().encode(`${typeof key}\0${String(key)}`)).slice(0, 16);

export { project } from "./cell-update";
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readDeclaration(root, context, read);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, sources } = readDeclaration(root, context, read),
      sheet = stylePlan(root.id, c).own(root);
    owner.cleanup(sheet.dispose);
    const responsive = c.columns.some((column) => column.responsive !== undefined);
    let screens = c.renderContext?.screens ?? [];
    let responsiveSignature = "",
      stopScreens: (() => void) | undefined;
    owner.cleanup(() => stopScreens?.());
    // Mounting another subtree also publishes a model refresh. Track the
    // actual reads of tableSpec, including filters on nested columns, so a
    // refresh with identical inputs does not rebuild the entire virtual grid.
    const modelVersions = new Map<ValueBinding, number>();
    function modelsChanged(versions: ReadonlyMap<ValueBinding, number>) {
      for (const [{ model: name }, version] of versions)
        if (context.models.version(name) !== version) return true;
      return false;
    }
    const inputs = {
      models: {
        source(binding: ValueBinding) {
          const source = context.models.source(binding);
          modelVersions.set(binding, context.models.version(binding.model));
          return source;
        },
      },
    };
    const currentTheme = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    let paintedTheme = currentTheme();
    let cachedSpec: Spec | undefined, cachedPlan: Plan | undefined;
    function invalidateProjection() {
      cachedSpec = undefined;
      cachedPlan = undefined;
    }
    const sp = () =>
        (cachedSpec ??= tableSpec(
          c,
          inputs,
          c.virtual ? readVirtualToken(currentTheme().result.token) : undefined,
          screens,
        )),
      preparedSp = preparedSpec(c),
      prepared =
        c.renderState === undefined ? initial(preparedSp) : readState(c.renderState, preparedSp);
    const rendererSource = c.renderer
      ? canonical([root.id, c.renderer.bank, c.renderer.version])
      : "";
    let ownedFrame: OwnedFrame | undefined;
    let state = c.renderState === undefined ? initial(sp()) : readState(c.renderState, sp()),
      disposed = false,
      busy = false,
      restoring = false,
      requested = "",
      shiftKey = false;
    const rendererEvents = createRendererEvents(context.report);
    function publishBusiness(name: string, binding: Binding, data: JSONValue) {
      if (c.renderer)
        rendererEvents.publish(() =>
          context.events.request(root, name, binding, data, () => !disposed),
        );
      else context.events.emit(root, name, binding, data);
    }
    const domEvents = c.renderer
      ? new Proxy(context.events, {
          get(target, key) {
            if (key === "emit")
              return (actual: HTMLElement, name: string, binding: Binding, data: JSONValue) => {
                if (actual === root) publishBusiness(name, binding, data);
                else target.emit(actual, name, binding, data);
              };
            const value = Reflect.get(target, key, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        })
      : context.events;
    const domContext = c.renderer
      ? new Proxy(context, {
          get(target, key) {
            if (key === "events") return domEvents;
            if (key === "report") return target.report.bind(target);
            return Reflect.get(target, key, target);
          },
        })
      : context;
    let lastSelectionEvent: MouseEvent | undefined;
    const detailNodes = new Map<string, HTMLTableRowElement>(),
      rowNodes = new Map<string, HTMLTableRowElement>(),
      retired = new Set<HTMLElement>(),
      choices = new Map<HTMLElement, ReturnType<typeof registerCheckboxParent>>();
    const bodyNode = root.querySelector<HTMLTableSectionElement>("[data-antgo-table-body]");
    if (!bodyNode) throw Error("table: missing body");
    let body: HTMLElement = bodyNode;
    let hoverTarget: Element | null = null;
    function paintRowHover() {
      const row = hoverTarget?.closest<HTMLElement>("[data-antgo-table-row]");
      const index = (node: HTMLElement) =>
        Number(node.dataset.antgoTableVirtualIndex ?? node.dataset.antgoTablePresent?.slice(5));
      const cell = hoverTarget?.closest<HTMLElement>("[data-antgo-table-cell-index]");
      const start = row?.parentElement && body.contains(row) ? index(row) : Number.NaN;
      const span = (node: HTMLElement | null | undefined) =>
        Math.max(
          1,
          Number(node?.getAttribute("rowspan") ?? node?.dataset.antgoTableHoverSpan ?? 1),
        );
      const end = start + span(cell) - 1;
      for (const node of body.querySelectorAll<HTMLElement>("[data-antgo-table-cell-index]")) {
        if (node.dataset.antgoTableGeometryOwner !== root.id || !node.parentElement) continue;
        const rowIndex = index(node.parentElement);
        node.classList.toggle(
          `${prefix}-cell-row-hover`,
          rowIndex <= end && rowIndex + span(node) - 1 >= start,
        );
      }
    }
    if (c.rowHoverable !== false) {
      const hover = (target: EventTarget | null) => {
        hoverTarget =
          target instanceof Element && target.closest('[data-antgo-component="table"]') === root
            ? target
            : null;
        paintRowHover();
      };
      root.addEventListener("mouseover", (event) => hover(event.target), { signal: owner.signal });
      root.addEventListener("mouseout", (event) => hover(event.relatedTarget), {
        signal: owner.signal,
      });
    }
    for (const row of body.querySelectorAll<HTMLTableRowElement>(
      ":scope > tr[data-antgo-table-row]",
    ))
      rowNodes.set(canonical(JSON.parse(row.dataset.antgoTableRow as string)), row);
    for (const row of body.querySelectorAll<HTMLTableRowElement>(
      ":scope > tr[data-antgo-table-expanded-row]",
    ))
      detailNodes.set(canonical(JSON.parse(row.dataset.antgoTableExpandedRow as string)), row);
    let metrics: Metrics = nativeLayoutMetrics(preparedVirtualMetrics(c)),
      measureFrame = 0,
      scrollbarSize: number | undefined,
      stickyScrollbarSize: number | undefined,
      stickyController: ReturnType<typeof createStickyScrollController> | undefined,
      lastGeometry = "",
      layoutCSS = "",
      pendingScroll: { left: number; top: number } | undefined;
    let virtualScroller: ReturnType<typeof createVirtualScroller> | undefined,
      pendingVirtual: VirtualMetrics | undefined = c.renderContext?.virtual
        ? preparedVirtualMetrics(c)
        : undefined,
      virtualCSS = "",
      virtualOffset = "",
      virtualFrame = 0,
      virtualQueued = false;
    const virtualControllers = new Map<HTMLElement, ReturnType<typeof createVirtualScroller>>();
    const virtualBars = new Map<"vertical" | "horizontal", string>();
    const geometry = ownMutableStyle(root, "table-layout", "/* Table measured layout */");
    owner.cleanup(geometry.dispose);
    // Scrolling changes the window transform and thumbs, not the columns.
    // Keep their short rules separate from the full table layout sheet.
    const viewportStyle = c.virtual
      ? ownMutableStyle(root, "table-viewport", "/* Table window */")
      : undefined;
    owner.cleanup(() => viewportStyle?.dispose());
    function writeViewport() {
      viewportStyle?.write(
        virtualOffset + [...virtualBars.values()].join("") || "/* Table window */",
      );
    }
    const filters = createFilters({
      root,
      config: c,
      context,
      signal: owner.signal,
      current,
      perform,
      transaction,
      checkpoint: () => checkpoint(true),
    });
    owner.cleanup(filters.dispose);
    function ownedNode(selector: string) {
      return [...root.querySelectorAll<HTMLElement>(selector)].find(
        (node) => node.closest('[data-antgo-component="table"]') === root,
      );
    }
    function scrollBody() {
      return (
        ownedNode("[data-antgo-table-virtual-holder]") ??
        ownedNode("[data-antgo-table-scroll-body]") ??
        ownedNode("[data-antgo-table-content]")
      );
    }
    function scrollHeader() {
      return [...root.querySelectorAll<HTMLElement>("[data-antgo-table-header-holder]")].find(
        (node) => node.closest('[data-antgo-component="table"]') === root,
      );
    }
    function scrollSummary() {
      return [...root.querySelectorAll<HTMLElement>("[data-antgo-table-summary-holder]")].find(
        (node) => node.closest('[data-antgo-component="table"]') === root,
      );
    }
    const scrollController = createScrollController({
      header: () => scrollHeader() ?? undefined,
      body: () => virtualScroller?.ref ?? scrollBody() ?? undefined,
      summary: scrollSummary,
      sticky: () => (virtualScroller ? undefined : stickyController),
      virtualScrollX: () => (virtualScroller ? viewportVirtual()?.scrollX : undefined),
    });
    owner.cleanup(scrollController.dispose);
    let headerGeometry: string | undefined;
    function paintGeometry(p = current(), scrolling = false) {
      if (
        responsive &&
        canonical(p.leafColumns.map((col) => col.key)) !==
          canonical(preparedPlan.leafColumns.map((col) => col.key))
      )
        return;
      const spec = sp(),
        native = layout(p, spec, metrics);
      // Between fixed-column boundaries the native header and its shadows
      // are unchanged. Moving the scroll surface has already aligned it.
      if (virtualScroller && scalarGrid && !c.summary) {
        const next = canonical([native.classes, native.headerFixed]);
        if (scrolling && next === headerGeometry) return;
        headerGeometry = next;
      }
      const summary = c.summary && summaryLayout(p, spec, c.summary, metrics),
        presentation = presented();
      layoutCSS =
        paintNativeLayout(root, c, prefix, p, native, summary) + presentedCSS(root, presentation);
      paintPresentationHeaders(presentation);
      if (native.fixColumn && !virtualScroller && body instanceof HTMLTableSectionElement) {
        const classes = new Map<string, string>();
        for (const row of presentation.body)
          for (const cell of row.cells)
            if (cell.visible)
              classes.set(`body-${row.index}-cell-${cell.columnIndex}`, cell.className);
        for (const line of body.rows)
          for (const cell of line.cells) {
            const current = classes.get(cell.dataset.antgoTablePresent ?? "");
            if (current !== undefined && current !== cell.className) cell.className = current;
          }
      }
      paintHeaders(p);
      writeGeometry();
    }
    function writeGeometry() {
      const css = layoutCSS + virtualCSS;
      if (css !== lastGeometry) {
        lastGeometry = css;
        geometry.write(css || "/* Table measured layout */");
      }
    }
    const nativeEvents = new WeakMap<HTMLElement, TableNativeProps>();
    function wireNativeEvents(
      node: HTMLElement,
      props: TableNativeProps | undefined,
      header = false,
    ) {
      if (!props || nativeEvents.get(node) === props) return;
      nativeEvents.set(node, props);
      mountElementDOMEvents(
        node,
        root,
        props.events.filter(
          (event) =>
            event.capture || (event.type !== "click" && (!header || event.type !== "keydown")),
        ),
        domContext,
        owner.signal,
      );
    }
    function emitNative(node: HTMLElement | null, type: string, event: Event) {
      if (!node) return;
      const props = nativeEvents.get(node);
      if (!props) return;
      if (type === "click" && props.onClick)
        publishBusiness("table.native.click", props.onClick, domSnapshot(node, event));
      for (const listener of props.events) {
        if (listener.capture || listener.type !== type) continue;
        if (listener.preventDefault) event.preventDefault();
        if (listener.stopPropagation) event.stopPropagation();
        publishBusiness(`table.native.${type}`, listener.binding, domSnapshot(node, event));
      }
    }
    function presented() {
      const retained = !!c.renderer && propertyFrame(current()) !== preparedPropertyFrame;
      return cellPresentation(
        retained ? prepared : state,
        presentationSpec(c, retained ? preparedSp : sp()),
        nativeLayoutMetrics(virtualMetrics()),
        cellSemantics(semantics(c)),
      );
    }
    function paintPresentationHeaders(presentation: CellPresentation) {
      const head = root.querySelector<HTMLTableSectionElement>(
        `[data-antgo-semantic-part="header.wrapper"][data-antgo-semantic-part-owner="${CSS.escape(root.id)}"]`,
      );
      if (!head) return;
      for (const row of presentation.header) {
        const actual = head.rows[row.index];
        if (!actual) throw Error("table: missing original header row");
        paintPresentedRow(root, actual, row, "header");
        const metadata = c.elementProps.header.find((line) => line.index === row.index);
        wireNativeEvents(actual, metadata?.props, true);
        const existing = new Map(
          [...actual.cells].map((cell) => [cell.dataset.antgoTableHeader, cell]),
        );
        const kept = new Set<HTMLTableCellElement>();
        let index = 0;
        for (const cell of row.cells) {
          const key = String(cell.columnKey);
          let node = existing.get(key);
          if (!cell.visible) {
            node?.remove();
            continue;
          }
          if (!node) {
            if (cell.kind !== "scrollbar") throw Error("table: missing visible Go header cell");
            node = document.createElement("th");
            node.dataset.antgoTableHeader = key;
            node.dataset.antgoTableHeaderPosition = `${row.index}-${cell.columnIndex}`;
            mark(node, "header.cell");
          }
          paintPresentedCell(root, node, cell, row, "header");
          kept.add(node);
          wireNativeEvents(node, metadata?.cells.find((cell) => cell.column === key)?.props, true);
          if (actual.children[index] !== node)
            actual.insertBefore(node, actual.children[index] ?? null);
          index++;
        }
        for (const node of [...actual.cells]) if (!kept.has(node)) node.remove();
      }
    }
    function readMeasurements() {
      if (disposed) return;
      if (virtualScroller) {
        const virtual = viewportVirtual();
        if (!virtual) throw Error("table: missing virtual measured plan");
        metrics = {
          ...metrics,
          ...nativeLayoutMetrics(virtualScroller.metrics()),
          scrollWidth: virtual.scrollX,
        };
        paintGeometry();
        fitFixedColumns(root, current(), metrics.clientWidth ?? 0);
        virtualScroller.sync();
        return;
      }
      const section = root.querySelector<HTMLElement>("[data-antgo-table-section]"),
        target = scrollBody();
      if (!section || !target) throw Error("table: missing measured surface");
      const p = current(),
        l = layout(p, sp(), metrics);
      if (!l.measureColumnWidth) return;
      if (scrollbarSize === undefined) scrollbarSize = measureTargetScrollbar(root, target).width;
      const cells = [
        ...body.querySelectorAll<HTMLTableCellElement>(":scope > [data-antgo-table-measure] > td"),
      ];
      const next: Metrics = {
        widths: cells.map((cell) => cell.offsetWidth),
        componentWidth: containerWidth(section, section.offsetWidth, prefix),
        scrollbarSize,
        scrollLeft: target.scrollLeft,
        scrollWidth: target.scrollWidth,
        clientWidth: target.clientWidth,
      };
      if (canonical(next) !== canonical(metrics)) {
        metrics = next;
        paintGeometry(p);
      }
      fitFixedColumns(root, p, target.clientWidth);
      stickyController?.sync();
      stickyController?.checkScrollBarVisible();
    }
    function scheduleMeasure() {
      if (!measureFrame)
        measureFrame = requestAnimationFrame(() => {
          measureFrame = 0;
          try {
            readMeasurements();
          } catch (error) {
            context.report(error);
          }
        });
    }
    function scroll(target: HTMLElement | undefined, left?: number) {
      scrollController.scroll({
        ...(target ? { currentTarget: target } : {}),
        ...(left === undefined ? {} : { scrollLeft: left }),
      });
      const measured = target ?? scrollBody();
      if (!measured) throw Error("table: missing real scroll body");
      const scrollLeft = left ?? measured.scrollLeft;
      // Header scroll events also fire when the body synchronized it.
      if (virtualScroller && metrics.scrollLeft === scrollLeft) return;
      metrics = {
        ...metrics,
        scrollLeft,
        scrollWidth: measured.scrollWidth,
        clientWidth: measured.clientWidth,
      };
      paintGeometry(current(), true);
    }
    const scrollSurfaces = new WeakSet<HTMLElement>();
    function wireScrollSurface(target: HTMLElement) {
      if (scrollSurfaces.has(target) || target.hasAttribute("data-antgo-table-virtual-holder"))
        return;
      scrollSurfaces.add(target);
      target.addEventListener(
        "scroll",
        (event) => {
          try {
            scroll(target);
            if (target === scrollBody() && c.onScroll)
              publishBusiness("table.scroll", c.onScroll, domSnapshot(target, event));
          } catch (error) {
            context.report(error);
          }
        },
        { passive: true, signal: owner.signal },
      );
    }
    for (const target of [scrollBody(), scrollHeader(), scrollSummary()])
      if (target) wireScrollSurface(target);
    for (const holder of [scrollHeader(), scrollSummary()])
      if (holder)
        holder.addEventListener(
          "wheel",
          (event) => {
            if (!event.deltaX) return;
            event.preventDefault();
            try {
              scroll(
                holder,
                wheelScroll(
                  holder.scrollLeft,
                  event.deltaX,
                  holder.scrollWidth,
                  holder.clientWidth,
                  c.rtl ? "rtl" : "ltr",
                ),
              );
            } catch (error) {
              context.report(error);
            }
          },
          { passive: false, signal: owner.signal },
        );
    for (const [index, row] of (c.summary?.rows ?? []).entries()) {
      const actual = [
        ...root.querySelectorAll<HTMLElement>(`[data-antgo-table-summary-row="${index}"]`),
      ].find((node) => node.closest('[data-antgo-component="table"]') === root);
      if (!actual) continue;
      if (actual.id !== row.id) throw Error("table: Summary.Row owner differs from its plan");
      if (row.style)
        owner.cleanup(
          ownSemanticStyle(
            actual,
            semanticCSS(row.id, [{ key: "static", classNames: {}, styles: [row.style] }], ["root"]),
          ),
        );
      const binding = row.onClick;
      if (binding)
        actual.addEventListener(
          "click",
          (event) =>
            publishBusiness(`table.summary.${index}.click`, binding, domSnapshot(actual, event)),
          { signal: owner.signal },
        );
    }
    function wireSticky() {
      if (!c.sticky?.enabled || stickyController || ownedNode("[data-antgo-table-virtual-root]"))
        return;
      const style = ownMutableStyle(root, "table-sticky-scroll", "/* Table sticky scrollbar */"),
        container = [...root.querySelectorAll<HTMLElement>("[data-antgo-table-container]")].find(
          (node) => node.closest('[data-antgo-component="table"]') === root,
        );
      if (!container) throw Error("table: missing original sticky container");
      let node: HTMLDivElement | undefined;
      owner.cleanup(style.dispose);
      stickyController = createStickyScrollController({
        body: () => (virtualScroller ? undefined : (scrollBody() ?? undefined)),
        // The original useSticky explicitly resolves a null getContainer result
        // to its default window; this is separate from container.Ref resolution.
        container: () => resolveContainerTarget(c.sticky?.container) ?? window,
        scrollbarSize: () => {
          if (stickyScrollbarSize === undefined)
            stickyScrollbarSize = measureTargetScrollbar(root, root.ownerDocument.body).width;
          return stickyScrollbarSize;
        },
        prefix,
        direction: c.rtl ? "rtl" : "ltr",
        ...(c.sticky.offsetScroll === undefined ? {} : { offsetScroll: c.sticky.offsetScroll }),
        onScroll: ({ scrollLeft }) => scroll(undefined, scrollLeft),
        onChange: (plan) => {
          if (!plan) {
            node?.remove();
            node = undefined;
            style.write("/* Table sticky scrollbar hidden */");
            return;
          }
          if (!node) {
            node = document.createElement("div");
            node.dataset.antgoTableStickyScroll = "";
            node.dataset.antgoTableGeometryOwner = root.id;
            const thumb = document.createElement("div");
            thumb.dataset.antgoTableStickyThumb = "";
            thumb.dataset.antgoTableGeometryOwner = root.id;
            thumb.addEventListener("mousedown", (event) => stickyController?.mouseDown(event), {
              signal: owner.signal,
            });
            node.append(thumb);
            container.append(node);
          }
          const thumb = node.firstElementChild;
          if (!(thumb instanceof HTMLDivElement)) throw Error("table: missing sticky thumb");
          node.className = plan.className;
          thumb.className = plan.thumb.className;
          const scope = `#${CSS.escape(root.id)}`,
            geometryOwner = `[data-antgo-table-geometry-owner="${quote(root.id)}"]`;
          style.write(
            `${scope} [data-antgo-table-sticky-scroll]${geometryOwner}{${layoutStyle(plan.style)}}` +
              `${scope} [data-antgo-table-sticky-thumb]${geometryOwner}{${layoutStyle(plan.thumb.style)}}`,
          );
        },
      });
      owner.cleanup(() => {
        stickyController?.dispose();
        node?.remove();
      });
    }
    const resize = new ResizeObserver(scheduleMeasure);
    const measuredSection = root.querySelector<HTMLElement>("[data-antgo-table-section]");
    if (measuredSection) resize.observe(measuredSection);
    for (const cell of body.querySelectorAll(":scope > [data-antgo-table-measure] > td"))
      resize.observe(cell);
    owner.cleanup(() => {
      resize.disconnect();
      if (measureFrame) cancelAnimationFrame(measureFrame);
    });
    function source(name: string): DocumentFragment {
      const found = [...sources.content.children].find(
        (n) => n instanceof HTMLTemplateElement && n.dataset.antgoTableSource === name,
      );
      if (!(found instanceof HTMLTemplateElement)) throw Error(`table: missing source ${name}`);
      return found.content.cloneNode(true) as DocumentFragment;
    }
    function current() {
      if (!cachedPlan) cachedPlan = plan(state, sp());
      return cachedPlan;
    }
    function mark(node: HTMLElement, part: string) {
      node.dataset.antgoSemanticPart = part;
      node.dataset.antgoSemanticPartOwner = root.id;
    }
    function emit(name: string, binding: Binding | undefined, data: JSONValue) {
      if (binding) publishBusiness(`table.${name}`, binding, data);
    }
    function effects(events: TableEvent[]) {
      for (const event of events) {
        if (event.type === "expand")
          emit(
            "expand",
            c.expandable?.onExpand,
            json({ expanded: event.expanded, record: computedValue(event.row.record) }),
          );
        else if (event.type === "expandAll")
          emit("expandAll", c.expandable?.onExpandAll, event.expanded);
        else if (event.type === "expandedRowsChange") {
          const source = c.expandable;
          if (source?.binding)
            context.models.write(source.binding, storedValue(source.codec, event.keys));
          emit(
            "expandedRowsChange",
            source?.onExpandedRowsChange,
            json({ expandedRowKeys: event.keys }),
          );
        } else if (event.type === "change")
          emit(
            "change",
            c.onChange,
            json({
              pagination: computedValue(event.pagination),
              filters: Object.fromEntries(
                Object.entries(event.filters).map(([key, value]) => [key, computedValue(value)]),
              ),
              sorter: computedValue(event.sorter),
              extra: {
                ...event.extra,
                currentDataSource: computedValue(
                  recordValues(event.extra.currentDataSource, sp().childrenColumnName),
                ),
              },
            }),
          );
        else if (event.type === "paginationChange") {
          const p = c.pagination;
          if (p?.currentBinding) context.models.write(p.currentBinding, event.current);
          if (p?.pageSizeBinding && event.pageSize !== undefined)
            context.models.write(p.pageSizeBinding, event.pageSize);
          emit(
            "paginationChange",
            p?.onChange,
            json({
              current: event.current,
              pageSize: event.pageSize,
              recommendPage: event.recommendPage,
            }),
          );
        } else if (event.type === "selectionChange") {
          const s = c.selection;
          if (s?.binding) context.models.write(s.binding, storedValue(s.codec, event.keys));
          emit(
            "selectionChange",
            s?.onChange,
            json({
              selectedRowKeys: event.keys,
              selectedRows: computedValue(event.rows.map((row) => row.record)),
              info: { type: event.method },
            }),
          );
        } else if (event.type === "select") {
          if (c.selection?.onSelect) {
            const native = event.nativeEvent;
            if (!(native instanceof MouseEvent) || !(native.target instanceof HTMLInputElement))
              throw Error("table: selection requires its actual native input click");
            emit(
              "select",
              c.selection.onSelect,
              json({
                record: computedValue(event.row.record),
                selected: event.selected,
                selectedRows: computedValue(event.rows.map((row) => row.record)),
                nativeEvent: domSnapshot(native.target, native),
              }),
            );
          }
        } else if (event.type === "selectAll" || event.type === "selectMultiple") {
          emit(
            event.type,
            event.type === "selectAll" ? c.selection?.onSelectAll : c.selection?.onSelectMultiple,
            json({
              selected: event.selected,
              selectedRows: computedValue(event.rows.map((row) => row.record)),
              changeRows: computedValue(event.changeRows.map((row) => row.record)),
            }),
          );
        } else if (event.type === "selectInvert") {
          emit("selectInvert", c.selection?.onSelectInvert, json({ selectedRowKeys: event.keys }));
        } else if (event.type === "selectNone") {
          emit("selectNone", c.selection?.onSelectNone, {});
        } else if (event.type === "selectionCustom") {
          const item = c.selection?.selections?.find((item) => item.key === event.key);
          if (!item) throw Error("table: custom selection source missing");
          emit(
            "selectionCustom",
            item.onSelect,
            json({ changeableRowKeys: event.changeableRowKeys }),
          );
        } else if (event.type === "filterOpen") {
          const props = findColumn(c.columns, String(event.key))?.filterDropdownProps;
          if (props?.binding) context.models.write(props.binding, event.open);
          emit(`filterOpen:${String(event.key)}`, props?.onOpenChange, event.open);
        } else if (event.type === "scrollTop") {
          const content = scrollBody();
          if (virtualScroller) virtualScroller.ref.scrollTo({ top: 0 });
          else if (content) content.scrollTop = 0;
        }
      }
    }
    function applyAction(action: Action | readonly Action[]) {
      invalidateProjection();
      const result = transition(state, action, sp());
      state = result.state;
      invalidateProjection();
      if (!result.events.length) return false;
      const before = new Map(modelVersions);
      effects(result.events);
      invalidateProjection();
      return modelsChanged(before);
    }
    function perform(action: Action | readonly Action[]) {
      // A controlled change can write its own binding during the transaction.
      // Settle the source hooks with the new props before paint records those
      // versions. Otherwise opening a filter can overwrite the next edit.
      if (applyAction(action)) applyAction({ type: "sync" });
    }
    // When all Go-rendered cells are stable, sorting flat records can move the
    // existing rows without replacing their content or sending a Renderer query.
    const renderedColumns = flatColumns(c.columns).filter((column) => column.render);
    const reorderOnly =
      !c.virtual &&
      !c.expandable &&
      !c.selection &&
      !c.customStructure &&
      !c.elementProps.dynamicRows &&
      !c.summary &&
      !sources.content.querySelector(
        '[data-antgo-table-source="title"],[data-antgo-table-source="footer"]',
      ) &&
      renderedColumns.length > 0 &&
      renderedColumns.every((column) => column.shouldCellUpdate);
    const dataFrames = new WeakMap<Plan, string>(),
      businessFrames = new WeakMap<Plan, string>();
    function dataFrame(p: Plan) {
      const cached = dataFrames.get(p);
      if (cached !== undefined) return cached;
      const rows = p.flatRows.map((row) => ({
        key: row.key,
        record: recordValue(row, sp().childrenColumnName),
        renderIndex: row.renderIndex,
        expandedMounted: row.expandedMounted,
        // A regular detail stays mounted when collapsed. Only virtual rows
        // and custom expansion controls need a new Go view on every toggle.
        ...(c.virtual || c.customExpansion ? { expanded: row.expanded } : {}),
      }));
      if (
        reorderOnly &&
        rows.every(({ record }) =>
          renderedColumns.every(
            (column) =>
              column.shouldCellUpdate && !shouldUpdateCell(column.shouldCellUpdate, record, record),
          ),
        )
      ) {
        rows.sort((a, b) => canonical(a.key).localeCompare(canonical(b.key)));
        for (const row of rows) row.renderIndex = 0;
      }
      const result = canonical({
        rows,
        columns: p.leafColumns.map((col) => [col.key, col.kind]),
      });
      dataFrames.set(p, result);
      return result;
    }
    function businessFrame(p: Plan) {
      const cached = businessFrames.get(p);
      if (cached !== undefined) return cached;
      const result = canonical([
        dataFrame(p),
        c.selection?.renderCell || c.selection?.renderColumnTitle ? selectionFrame(p) : null,
        p.filterDropdowns.flatMap((filter) => {
          const column = findColumn(c.columns, String(filter.key));
          if (!column?.renderFilterDropdown && !column?.renderFilterIcon) return [];
          return [
            {
              key: filter.key,
              ...(column.renderFilterDropdown
                ? { open: filter.open, selectedKeys: filter.selectedKeys }
                : {}),
              ...(column.renderFilterIcon ? { filtered: filter.filtered } : {}),
            },
          ];
        }),
      ]);
      businessFrames.set(p, result);
      return result;
    }
    function selectionFrame(p: Plan) {
      if (!p.selection || !Object.hasOwn(p.selection, "rawKeys"))
        throw Error("table: missing original selection content frame");
      return p.selection.rawKeys;
    }
    const hasRowContent =
      c.customStructure ||
      c.customExpansion ||
      c.elementProps.dynamicRows ||
      !!c.expandable?.expandedRowRender ||
      !!c.selection?.renderCell ||
      flatColumns(c.columns).some((column) => column.render || column.onCell);
    // Plain data rows contain no Go slots or child controllers. Running an
    // owned mount per row would checkpoint the whole page for each new record.
    const scalarRows = !hasRowContent && !c.selection && !c.expandable;
    // Tree rows can have per-row indentation even without explicit Expandable props.
    const scalarGrid = c.virtual && scalarRows && !c.rows.some((row) => row.children !== undefined);
    const virtualKeys = new WeakMap<Plan, Key[]>();
    function rowKeys() {
      const rows = current();
      let keys = virtualKeys.get(rows);
      if (!keys) {
        keys = rows.flatRows.map((row) => row.key);
        virtualKeys.set(rows, keys);
      }
      return keys;
    }
    function virtualMetrics(): VirtualMetrics {
      return {
        ...metrics,
        ...(pendingVirtual ?? virtualScroller?.metrics() ?? preparedVirtualMetrics(c)),
      };
    }
    let cachedVirtual:
      | {
          spec: Spec;
          state: typeof state;
          width: number | undefined;
          metrics: string;
          heights: VirtualMetrics["heights"];
          plan: VirtualPresentation;
          project: ReturnType<typeof prepareVirtualPresentation>;
        }
      | undefined;
    function viewportVirtual(): VirtualPresentation | undefined {
      if (!c.virtual) return undefined;
      const spec = sp(),
        measured = virtualMetrics(),
        width = measured.componentWidth,
        key = canonical({ ...measured, heights: undefined });
      const cached =
        cachedVirtual?.spec === spec && cachedVirtual.state === state ? cachedVirtual : undefined;
      if (cached?.metrics === key && cached.heights === measured.heights) return cached.plan;
      // Selection, expansion and Go callbacks can change a row independently
      // of the viewport. Reuse the source only for a fixed scalar grid.
      let project = scalarGrid && cached && cached.width === width ? cached.project : undefined;
      if (!project) {
        const source = scalarGrid ? presentationSpec(c, spec) : spec;
        project = prepareVirtualPresentation(state, source, width);
      }
      const result = project(measured, cellSemantics(semantics(c)));
      cachedVirtual = {
        spec,
        state,
        width,
        metrics: key,
        heights: measured.heights,
        plan: result,
        project,
      };
      return result;
    }
    function windowFrame(value: { start: number; end: number; rows: Key[] }) {
      return { start: value.start, end: value.end, rows: value.rows };
    }
    function frame(p: Plan) {
      const virtual = hasRowContent && viewportVirtual();
      return canonical([
        businessFrame(p),
        virtual && virtual.bodyKind === "virtual" ? windowFrame(virtual.renderContext) : null,
      ]);
    }
    function propertyFrame(p: Plan) {
      const virtual = hasRowContent && viewportVirtual();
      return canonical([
        dataFrame(p),
        virtual && virtual.bodyKind === "virtual" ? windowFrame(virtual.renderContext) : null,
      ]);
    }
    const preparedPlan = plan(prepared, preparedSp);
    const preparedPropertyFrame = canonical([
      dataFrame(preparedPlan),
      hasRowContent && c.virtualFrame
        ? windowFrame(c.virtualFrame as { start: number; end: number; rows: Key[] })
        : null,
    ]);
    const preparedFrame = canonical([
      businessFrame(preparedPlan),
      hasRowContent && c.virtualFrame
        ? windowFrame(c.virtualFrame as { start: number; end: number; rows: Key[] })
        : null,
    ]);
    function requestVirtualContext(): TableVirtualContext {
      const measured = virtualMetrics();
      return {
        scrollTop: measured.scrollTop ?? 0,
        scrollLeft: measured.scrollLeft ?? 0,
        heights: (measured.heights ?? []).map(([key, height]) => ({ key, height })),
        ...(measured.fillerHeight === undefined ? {} : { fillerHeight: measured.fillerHeight }),
        ...(measured.holderWidth === undefined ? {} : { holderWidth: measured.holderWidth }),
        ...(measured.holderHeight === undefined ? {} : { holderHeight: measured.holderHeight }),
        ...(measured.componentWidth === undefined
          ? {}
          : { componentWidth: measured.componentWidth }),
      };
    }
    let rendererInFlight = false;
    function sendControlledRenderer() {
      const renderer = c.renderer;
      if (disposed || rendererInFlight || !renderer || requested === preparedFrame) return;
      const key = frame(current());
      if (key !== requested) return;
      rendererInFlight = true;
      let completed = false;
      void rendererEvents
        .ready()
        .then(async () => {
          if (disposed || requested !== key || frame(current()) !== key) return;
          // A publication in an earlier microtask may have made the owner busy again.
          if (rendererEvents.pending()) {
            completed = true;
            return;
          }
          const data = {
            version: renderer.version,
            state: computedValue(state),
            renderContext: computedValue({
              ...renderContext(current()),
              ...(responsive ? { screens } : {}),
              ...(c.virtual ? { virtual: requestVirtualContext() } : {}),
            }),
          };
          await context.events.request(
            root,
            "table.render",
            renderer.binding,
            data,
            () => !disposed && frame(current()) === key && !rendererEvents.pending(),
            undefined,
            renderer.bank,
          );
          completed = true;
        })
        .catch((error: unknown) => {
          if (!disposed && !(error instanceof DOMException && error.name === "AbortError"))
            context.report(error);
        })
        .finally(() => {
          rendererInFlight = false;
          // An accepted Renderer response replaces this owner. A live owner after a
          // guarded response still needs the latest frame once its callbacks settle.
          if (!disposed && (requested !== key || (completed && frame(current()) !== preparedFrame)))
            sendControlledRenderer();
        });
    }
    function requestRenderer() {
      const key = frame(current()),
        r = c.renderer;
      if (!r || requested === key) return;
      requested = key;
      context.events.afterCommit(() => {
        if (!disposed && requested === key) sendControlledRenderer();
      });
    }
    function selectionSource(key: Key) {
      return `selection-${hashKey(key)}`;
    }
    function ownChoice(
      node: HTMLElement,
      get: () => { checked: boolean; indeterminate: boolean; disabled: boolean },
      change: (checked: boolean) => void,
    ) {
      if (choices.has(node)) return;
      const control = registerCheckboxParent(node, {
        checked: () => get().checked,
        indeterminate: () => get().indeterminate,
        disabled: () => get().disabled,
        change,
      });
      choices.set(node, control);
    }
    function wireSelection(p: Plan) {
      if (!p.selection) return;
      const nativeProps = (node: HTMLElement, control: typeof p.selection.header.control) => {
        if (!control) return;
        const input = node.querySelector("input");
        if (!(input instanceof HTMLInputElement))
          throw Error("table: native selection input missing");
        const attrs: Record<string, JSONValue> = {};
        for (const [name, value] of Object.entries(control.attrs))
          if (
            !["checked", "defaultChecked", "disabled", "indeterminate", "skipGroup"].includes(name)
          )
            attrs[name] = value;
        paintNativeAttributes(input, attrs);
        for (const token of control.className.split(/\s+/).filter(Boolean))
          context.themes.componentClass(node, token, true);
      };
      const head = root.querySelector<HTMLElement>(`[id="${CSS.escape(root.id)}-select-all-root"]`);
      if (head) {
        ownChoice(
          head,
          () =>
            current().selection?.header ?? { checked: false, indeterminate: false, disabled: true },
          () => run(() => perform({ type: "selectAll" })),
        );
        nativeProps(head, p.selection.header.control);
      }
      for (const row of p.flatRows) {
        const id = `${root.id}-${selectionSource(row.key)}-root`,
          node = root.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
        if (node) {
          const get = () => {
            const choice = current().selection?.rows.find((choice) => choice.key === row.key);
            if (!choice) throw Error("table: missing active selection state");
            return choice;
          };
          const change = (_checked: boolean, event?: MouseEvent) => {
            const native = event ?? lastSelectionEvent;
            const input = node.querySelector("input");
            if (!native || !(input instanceof HTMLInputElement))
              throw Error("table: actual selection event missing");
            run(() =>
              perform({
                type: "selectRow",
                key: row.key,
                shiftKey,
                nativeEvent: native,
              }),
            );
          };
          if (!choices.has(node)) {
            const controller =
              c.selection?.type === "radio"
                ? registerRadioParent(node, {
                    checked: () => get().checked,
                    disabled: () => get().disabled,
                    change,
                  })
                : registerCheckboxParent(node, {
                    checked: () => get().checked,
                    indeterminate: () => get().indeterminate,
                    disabled: () => get().disabled,
                    change,
                  });
            choices.set(node, {
              sync() {
                controller.sync();
                nativeProps(node, get().control);
              },
              dispose: controller.dispose,
            });
          }
          choices.get(node)?.sync();
          nativeProps(node, get().control);
        }
      }
    }
    function retire(node: HTMLElement) {
      node.remove();
      retired.add(node);
      context.events.afterCommit(() => {
        if (!retired.delete(node) || node.isConnected) return;
        for (const [choice, control] of choices)
          if (node === choice || node.contains(choice)) {
            control.dispose();
            choices.delete(choice);
          }
        context.destroyOwned(node);
        for (const [grid, controller] of virtualControllers)
          if (!grid.isConnected && (node === grid || node.contains(grid))) {
            controller.dispose();
            virtualControllers.delete(grid);
          }
      });
    }
    function appendNode(cell: HTMLTableCellElement, node: Node) {
      cell.append(node);
    }
    function wrapExpandButton(button: HTMLButtonElement): HTMLSpanElement {
      const wrapper = document.createElement("span");
      wrapper.dataset.antgoTableExpandWrapper = "";
      wrapper.append(button);
      return wrapper;
    }
    function rowIcon(cell: HTMLTableCellElement, item: FlatRow, columnIndex: number, kind: string) {
      const expansion = current().expansion;
      const nest = expansion.type === "nest" && columnIndex === item.expandIconColumnIndex;
      let indent = cell.querySelector<HTMLElement>(
        ":scope > [data-antgo-table-indent-key],:scope > [data-antgo-table-indent-row]",
      );
      if (nest) {
        if (!indent) {
          indent = document.createElement("span");
          cell.prepend(indent);
        }
        indent.className = `${prefix}-row-indent indent-level-${item.indent}`;
        indent.dataset.antgoTableIndentKey = canonical(item.key);
      } else indent?.remove();
      const wrapper = cell.querySelector<HTMLElement>(":scope > [data-antgo-table-expand-wrapper]");
      let button = (wrapper ?? cell).querySelector<HTMLButtonElement>(
        ":scope > [data-antgo-table-expand]",
      );
      if ((nest || kind === "expand") && item.icon) {
        const wrapped = kind === "expand" && expansion.expandRowByClick;
        if (!button) {
          button = document.createElement("button");
          button.type = "button";
          cell.insertBefore(
            wrapped ? wrapExpandButton(button) : button,
            indent ? indent.nextSibling : cell.firstChild,
          );
        } else if (wrapper && !wrapped) {
          wrapper.replaceWith(button);
        } else if (!wrapper && wrapped) {
          const next = button.nextSibling;
          cell.insertBefore(wrapExpandButton(button), next);
        }
        button.dataset.antgoTableExpand = canonical(item.key);
        button.className = item.icon.classNames.join(" ");
        button.setAttribute("aria-label", item.icon.ariaLabel);
        button.setAttribute("aria-expanded", String(item.icon.ariaExpanded));
      } else (wrapper ?? button)?.remove();
    }
    function paintRows(p: Plan, presentation: CellPresentation) {
      const next = new Set<string>(),
        ordered: HTMLTableRowElement[] = [];
      const measurement = body.querySelector<HTMLTableRowElement>(
        ":scope > [data-antgo-table-measure]",
      );
      if (measurement) ordered.push(measurement);
      for (const item of p.flatRows) {
        const key = canonical(item.key);
        next.add(key);
        let row = rowNodes.get(key),
          added = false;
        if (!row) {
          row = document.createElement("tr");
          row.dataset.antgoTableRow = key;
          rowNodes.set(key, row);
          added = true;
        }
        const nativeRow = presentation.body.find((row) => row.key === item.key);
        if (!nativeRow) throw Error("table: missing real row presentation");
        row.dataset.rowKey = String(item.key);
        paintPresentedRow(root, row, nativeRow, "body");
        const metadata = c.elementProps.body.find((row) => canonical(row.row) === key);
        wireNativeEvents(row, metadata?.props);
        mark(row, "body.row");
        const existing = new Map([...row.cells].map((cell) => [cell.dataset.antgoTableCell, cell]));
        for (const [index, col] of p.leafColumns.entries()) {
          const id = String(col.key);
          const nativeCell = nativeRow.cells.find((cell) => cell.columnIndex === index);
          if (!nativeCell) throw Error("table: missing real cell presentation");
          if (!nativeCell.visible) continue;
          let cell = existing.get(id);
          const created = !cell;
          if (!cell) {
            cell = document.createElement(nativeCell.component);
            cell.dataset.antgoTableCell = id;
            row.append(cell);
          }
          mark(cell, "body.cell");
          paintPresentedCell(root, cell, nativeCell, nativeRow, "body");
          wireNativeEvents(cell, metadata?.cells.find((cell) => cell.column === id)?.props);
          cell.dataset.antgoTableCellIndex = String(index);
          cell.dataset.antgoTableGeometryOwner = root.id;
          rowIcon(cell, item, index, col.kind);
          if (col.kind === "selection") {
            if (c.selection?.renderCell) {
              const prepared = c.cells.find(
                (entry) => canonical(entry.row) === key && entry.column === id,
              );
              if (!prepared)
                throw Error("table: selection Go content requires a fresh Renderer frame");
              if (created) appendNode(cell, source(prepared.source));
              cell.dataset.antgoTableCellSource = prepared.source;
            } else if (
              !cell.querySelector(
                '[data-antgo-component="checkbox"],[data-antgo-component="radio"]',
              )
            )
              appendNode(cell, source(selectionSource(item.key)));
          } else if (col.kind === "data") {
            const record = c.cells.find((x) => canonical(x.row) === key && x.column === id),
              sourceColumn = findColumn(c.columns, id);
            if (record) {
              if (created) appendNode(cell, source(record.source));
              cell.dataset.antgoTableCellSource = record.source;
            } else if (sourceColumn?.render)
              throw Error("table: changed Go cell content requires a fresh Renderer frame");
            else if (!c.customStructure || created) {
              const text =
                retainedText(root, item.key, id) ??
                cellText(cellValue(recordValue(item, sp().childrenColumnName), col.dataIndex));
              const children = cellChildren(cell);
              if (children.length === 1 && children[0] instanceof Text) {
                if (children[0].data !== text) children[0].data = text;
              } else {
                for (const child of children) child.remove();
                if (text) cell.append(document.createTextNode(text));
              }
            }
          }
          const position = nativeRow.cells.filter(
            (cell) => cell.visible && cell.columnIndex < index,
          ).length;
          if (row.children[position] !== cell)
            row.insertBefore(cell, row.children[position] ?? null);
          existing.delete(id);
        }
        for (const cell of existing.values()) retire(cell);
        ordered.push(row);
        if (added) {
          body.append(row);
          if (!scalarRows) context.mountOwned(row);
        }
        if (p.expansion.type === "row" && item.expandedMounted) {
          const origin = c.expanded?.find((value) => canonical(value.row) === key);
          let detail = detailNodes.get(key);
          if (!detail && origin) {
            detail = document.createElement("tr");
            detail.dataset.antgoTableExpandedRow = key;
            const cell = document.createElement("td");
            cell.className = `${prefix}-cell`;
            cell.colSpan = p.leafColumns.length;
            const content = source(origin.source);
            if (Object.keys(layout(p, sp(), metrics).expandedStyle).length) {
              const fixed = document.createElement("div");
              fixed.className = `${prefix}-expanded-row-fixed`;
              fixed.dataset.antgoTableExpandedFixed = "";
              fixed.dataset.antgoTableGeometryOwner = root.id;
              fixed.append(content);
              cell.append(fixed);
            } else cell.append(content);
            detail.append(cell);
            detailNodes.set(key, detail);
            body.append(detail);
            context.mountOwned(detail);
          }
          if (detail) {
            detail.dataset.antgoTableExpandedOpen = String(item.expanded);
            detail.className = [
              `${prefix}-expanded-row ${prefix}-expanded-row-level-${item.indent + 1}`,
              detail.dataset.antgoTableExpandedClass,
            ]
              .filter(Boolean)
              .join(" ");
            ordered.push(detail);
          }
        } else {
          const detail = detailNodes.get(key);
          if (detail) {
            retire(detail);
            detailNodes.delete(key);
          }
        }
      }
      for (const [key, row] of rowNodes)
        if (!next.has(key)) {
          if (scalarRows) row.remove();
          else retire(row);
          rowNodes.delete(key);
          const detail = detailNodes.get(key);
          if (detail) {
            retire(detail);
            detailNodes.delete(key);
          }
        }
      const placeholder = body.querySelector<HTMLTableRowElement>(
        `:scope > .${prefix}-placeholder`,
      );
      if (p.flatRows.length) {
        if (placeholder) retire(placeholder);
      } else {
        let empty = placeholder;
        if (!empty) {
          empty = document.createElement("tr");
          empty.className = `${prefix}-placeholder`;
          const cell = document.createElement("td");
          cell.className = `${prefix}-cell`;
          cell.colSpan = p.leafColumns.length;
          cell.append(source("empty"));
          empty.append(cell);
          body.append(empty);
          context.mountOwned(empty);
        }
        ordered.push(empty);
      }
      for (const [index, row] of ordered.entries())
        if (body.children[index] !== row) body.insertBefore(row, body.children[index] ?? null);
    }
    function sourceTemplate(name: string): HTMLTemplateElement {
      const found = [...sources.content.children].find(
        (node) => node instanceof HTMLTemplateElement && node.dataset.antgoTableSource === name,
      );
      if (!(found instanceof HTMLTemplateElement)) throw Error(`table: missing source ${name}`);
      return found;
    }
    const sourceKeys = new Map<string, string>();
    function sourceKey(name: string) {
      let key = sourceKeys.get(name);
      if (key === undefined) {
        key = sha256(new TextEncoder().encode(sourceTemplate(name).innerHTML));
        sourceKeys.set(name, key);
      }
      return `${name}\0${key}`;
    }
    function virtualCellSource(row: VirtualRowPlan, cell: VirtualCellPlan) {
      return c.cells.find(
        (entry) =>
          canonical(entry.row) === canonical(row.key) && entry.column === String(cell.columnKey),
      );
    }
    function virtualContentKey(row: VirtualRowPlan, cell?: VirtualCellPlan) {
      if (!cell) {
        const entry = c.expanded?.find((entry) => canonical(entry.row) === canonical(row.key));
        return entry ? sourceKey(entry.source) : "";
      }
      if (cell.kind === "selection" && c.selection?.renderCell && cell.contentRequired) {
        const entry = virtualCellSource(row, cell);
        if (!entry) throw Error("table: virtual selection Go source is missing");
        return sourceKey(entry.source);
      }
      if (cell.kind === "data") {
        const entry = virtualCellSource(row, cell);
        if (entry) return sourceKey(entry.source);
        const actual = current().flatRows[row.index],
          column = current().leafColumns[cell.columnIndex];
        if (!actual || actual.key !== row.key || !column)
          throw Error("table: virtual data identity differs from current state");
        return (
          retainedText(root, row.key, String(cell.columnKey), row.extra) ??
          cellText(cellValue(recordValue(actual, sp().childrenColumnName), column.dataIndex))
        );
      }
      return `${cell.kind}\0${canonical(row.key)}`;
    }
    function selectionContent(key: Key): DocumentFragment {
      const name = selectionSource(key);
      const known = [...sources.content.children].some(
        (node) => node instanceof HTMLTemplateElement && node.dataset.antgoTableSource === name,
      );
      if (known) return source(name);
      const fragment = source("selection-origin"),
        before = `${root.id}-selection-origin`,
        after = `${root.id}-${name}`;
      for (const node of fragment.querySelectorAll<HTMLElement>("*")) {
        for (const suffix of ["", "-root", "-holder"])
          if (node.id === before + suffix) node.id = after + suffix;
        for (const attr of ["for", "data-antgo-semantic-owner", "data-antgo-semantic-part-owner"])
          if (node.getAttribute(attr) === `${before}-root`)
            node.setAttribute(attr, `${after}-root`);
        if (node.dataset.antgoStateKey === `id-${before}`)
          node.dataset.antgoStateKey = `id-${after}`;
      }
      return fragment;
    }
    function virtualContent(row: VirtualRowPlan, cell: VirtualCellPlan): Node {
      if (cell.kind === "selection") {
        if (c.selection?.renderCell) {
          const entry = virtualCellSource(row, cell);
          if (!entry) throw Error("table: virtual selection Go source is missing");
          return source(entry.source);
        }
        return selectionContent(row.key);
      }
      if (cell.kind === "data") {
        const entry = virtualCellSource(row, cell);
        if (entry) return source(entry.source);
        if (findColumn(c.columns, String(cell.columnKey))?.render)
          throw Error("table: virtual Go content requires a fresh Renderer frame");
        return document.createTextNode(virtualContentKey(row, cell));
      }
      if (cell.kind === "expand") {
        const fragment = document.createDocumentFragment(),
          plan = current(),
          actual = plan.flatRows[row.index];
        if (!actual || actual.key !== row.key)
          throw Error("table: virtual expand identity differs from current state");
        if (actual.icon) {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.antgoTableExpand = canonical(row.key);
          button.className = actual.icon.classNames.join(" ");
          button.setAttribute("aria-label", actual.icon.ariaLabel);
          button.setAttribute("aria-expanded", String(actual.icon.ariaExpanded));
          fragment.append(plan.expansion.expandRowByClick ? wrapExpandButton(button) : button);
        }
        return fragment;
      }
      if (cell.kind !== "placeholder") throw Error("table: unknown virtual cell source");
      return document.createTextNode("");
    }
    function placeVirtual(node: HTMLElement) {
      const old = body.closest<HTMLElement>(
        "[data-antgo-table-scroll-body],[data-antgo-table-content]",
      );
      if (!old) throw Error("table: missing ordinary body for Grid transition");
      old.replaceWith(node);
      retire(old);
      rowNodes.clear();
      detailNodes.clear();
    }
    function ordinaryBody() {
      const grid = ownedNode("[data-antgo-table-virtual-root]");
      if (!grid) return;
      const outer = document.createElement("div"),
        table = document.createElement("table"),
        rows = document.createElement("tbody");
      outer.className = `${prefix}-body`;
      outer.dataset.antgoTableScrollBody = "";
      outer.dataset.antgoTableGeometryOwner = root.id;
      table.dataset.antgoTableBodyTable = "";
      table.dataset.antgoTableGeometryOwner = root.id;
      rows.className = `${prefix}-tbody`;
      rows.dataset.antgoTableBody = "";
      mark(rows, "body.wrapper");
      table.append(rows);
      outer.append(table);
      grid.replaceWith(outer);
      retire(grid);
      virtualScroller = undefined;
      paintedVirtual = undefined;
      headerGeometry = undefined;
      virtualCSS = "";
      virtualBars.clear();
      virtualOffset = "";
      writeViewport();
      body = rows;
      wireScrollSurface(outer);
    }
    let paintedVirtual: typeof cachedVirtual;
    function paintVirtualRows(p: VirtualPresentation, viewportOnly = false) {
      const projection = cachedVirtual;
      const reuse = !!(
        viewportOnly &&
        paintedVirtual &&
        projection?.project === paintedVirtual.project &&
        paintedVirtual.plan.rows[0]?.cells.every(
          (cell, index) => cell.className === p.rows[0]?.cells[index]?.className,
        )
      );
      const rendered = paintVirtual(root, p, {
        prefix,
        scalar: scalarGrid,
        reuse,
        content: virtualContent,
        expanded: (row) => {
          const entry = c.expanded?.find((entry) => canonical(entry.row) === canonical(row.key));
          if (!entry) throw Error("table: virtual expanded source requires a fresh Renderer frame");
          return source(entry.source);
        },
        contentKey: virtualContentKey,
        wire: (node, row, cell) => {
          const meta = c.elementProps.body.find(
            (entry) => canonical(entry.row) === canonical(row.key),
          );
          wireNativeEvents(
            node,
            cell
              ? meta?.cells.find((entry) => entry.column === String(cell.columnKey))?.props
              : meta?.props,
          );
        },
        retire: (node) => {
          if (scalarGrid) node.remove();
          else retire(node);
        },
        mount: (node) => {
          if (scalarGrid) return;
          wireSelection(current());
          context.mountOwned(node);
        },
        place: placeVirtual,
        styles: (css, offset) => {
          virtualCSS = css;
          virtualOffset = offset;
          for (const axis of virtualBars.keys()) if (!p.scrollbars[axis]) virtualBars.delete(axis);
          // Read viewport dimensions before replacing rows. A single layout
          // can then resolve the changed rows, offset and scrollbar together.
          if (reuse && virtualScroller) virtualScroller.sync();
          else writeViewport();
          if (scalarGrid && layoutCSS) writeGeometry();
          else paintGeometry();
        },
      });
      const grid = ownedNode("[data-antgo-table-virtual-root]"),
        holder = ownedNode("[data-antgo-table-virtual-holder]");
      if (!grid || !holder) throw Error("table: missing physical Grid scroll owner");
      body = ownedNode("[data-antgo-table-body]") ?? body;
      let scroller = virtualControllers.get(grid);
      if (!scroller) {
        scroller = createVirtualScroller({
          root: grid,
          holder,
          keys: rowKeys,
          presentation: () => {
            const plan = viewportVirtual();
            if (plan?.bodyKind !== "virtual") throw Error("table: stale virtual scroll owner");
            return plan;
          },
          onChange: (scrolling) => {
            if (restoring || !grid.isConnected || virtualQueued) return;
            // Wheel and drag inputs already run on a frame. Fill the new window
            // before the browser paints the changed scrollTop.
            const flush = () => {
              virtualQueued = false;
              virtualFrame = 0;
              if (!disposed && grid.isConnected) run(() => {}, scalarGrid);
            };
            if (scrolling && scalarGrid) {
              if (virtualFrame) cancelAnimationFrame(virtualFrame);
              virtualQueued = true;
              queueMicrotask(flush);
            } else if (!virtualFrame) virtualFrame = requestAnimationFrame(flush);
          },
          onScroll: ({ x, horizontal, event }) => {
            if (!grid.isConnected) return;
            if (horizontal) scroll(grid, x);
            if (event && c.onScroll)
              publishBusiness("table.scroll", c.onScroll, domSnapshot(holder, event));
          },
          paintScrollbar: (axis, value) => {
            virtualBars.set(axis, paintVirtualScrollbar(root, axis, value));
            writeViewport();
          },
          report: context.report,
        });
        virtualControllers.set(grid, scroller);
      }
      virtualScroller = scroller;
      if (pendingVirtual) {
        const pending = pendingVirtual;
        pendingVirtual = undefined;
        scroller.restore(pending);
      }
      paintedVirtual = projection;
      scroller.observeRows(rendered.rows);
      if (!reuse) scroller.sync();
      writeViewport();
      for (const [old, controller] of virtualControllers)
        if (old !== grid && !old.isConnected)
          context.events.afterCommit(() => {
            if (!old.isConnected) {
              controller.dispose();
              virtualControllers.delete(old);
            }
          });
    }
    function paintRetainedExpansion(p: Plan) {
      for (const item of p.flatRows) {
        const key = canonical(item.key),
          row = rowNodes.get(key);
        if (row)
          for (const [index, col] of p.leafColumns.entries()) {
            const cell = row.querySelector<HTMLTableCellElement>(
              `[data-antgo-table-cell-index="${index}"]`,
            );
            if (cell) rowIcon(cell, item, index, col.kind);
          }
        const detail = detailNodes.get(key);
        if (detail) detail.dataset.antgoTableExpandedOpen = String(item.expanded);
      }
    }
    function paintHeaders(p: Plan) {
      const all = p.expansion.all;
      if (all)
        for (const node of root.querySelectorAll<HTMLElement>("[data-antgo-table-expand-all]")) {
          if (node.closest('[data-antgo-component="table"]') !== root) continue;
          const tag = all.expandable ? "button" : "span";
          const control = node.localName === tag ? node : document.createElement(tag);
          control.dataset.antgoTableExpandAll = "";
          control.className = all.classNames.join(" ");
          if (control instanceof HTMLButtonElement) {
            control.type = "button";
            control.setAttribute("aria-label", all.ariaLabel);
            control.setAttribute("aria-expanded", String(all.ariaExpanded));
          }
          if (control !== node) node.replaceWith(control);
        }
      for (const node of root.querySelectorAll<HTMLElement>("[data-antgo-table-header]")) {
        if (node.closest('[data-antgo-component="table"]') !== root) continue;
        const key = node.dataset.antgoTableHeader as string,
          order = p.sortStates.find((x) => x.key === key)?.sortOrder;
        node.classList.toggle(`${prefix}-column-sort`, !!order);
        if (order) node.setAttribute("aria-sort", order === "ascend" ? "ascending" : "descending");
        else node.removeAttribute("aria-sort");
        const slot = node.querySelector<HTMLElement>("[data-antgo-table-sort-icon]");
        if (slot && slot.closest("[data-antgo-table-header]") === node) {
          const prev = slot.firstElementChild;
          if (!(prev instanceof HTMLElement)) throw Error("table: missing sort icon");
          const next = order ?? "";
          if (prev.dataset.antgoTableSortOrder !== next) {
            const replacement = source(
              `${slot.dataset.antgoTableSortIcon}-${next}`,
            ).firstElementChild;
            if (
              !(replacement instanceof HTMLElement) ||
              replacement.dataset.antgoTableSortOrder !== next
            )
              throw Error("table: sort icon state mismatch");
            retire(prev);
            slot.append(replacement);
            context.mountOwned(replacement);
          }
          continue;
        }
        node
          .querySelector(`.${prefix}-column-sorter-up`)
          ?.classList.toggle("active", order === "ascend");
        node
          .querySelector(`.${prefix}-column-sorter-down`)
          ?.classList.toggle("active", order === "descend");
      }
      for (const sync of sortTooltips) sync(p);
    }
    const sortTooltips = [
      ...root.querySelectorAll<HTMLElement>("[data-antgo-table-sort-tip]"),
    ].flatMap((trigger) => {
      if (trigger.closest('[data-antgo-component="table"]') !== root) return [];
      const key = trigger.dataset.antgoTableSortTip as string;
      const source = trigger.nextElementSibling;
      if (!(source instanceof HTMLTemplateElement) || source.dataset.antgoComponent !== "tooltip")
        throw Error("table: missing sorter tooltip source");
      const tip = registerTooltipParent(source, {
        title: () => sorterTip(sp(), current(), key)?.title,
      });
      owner.cleanup(tip.dispose);
      // Geometry updates can repeat without changing a controlled child.
      // Its registration already publishes the initial value.
      let title = sorterTip(sp(), current(), key)?.title;
      return [
        (plan: Plan) => {
          const next = sorterTip(sp(), plan, key)?.title;
          if (next === title && !trigger.hasAttribute("aria-describedby")) return;
          const previous = title;
          context.events.onRollback(() => {
            title = previous;
          });
          title = next;
          tip.sync();
        },
      ];
    });
    let filterObserver: MutationObserver | undefined;
    owner.cleanup(() => filterObserver?.disconnect());
    function wireFilters() {
      if (!filterObserver && c.showHeader && current().filterDropdowns.length) {
        // A filter can be portaled outside the table. Only its own table
        // needs to attach controls when the popup enters the document.
        const selector = `[data-antgo-table-filter-popup="${quote(root.id)}"]`;
        filterObserver = new MutationObserver((records) => {
          if (busy || restoring || disposed) return;
          for (const record of records)
            for (const node of record.addedNodes)
              if (
                node instanceof Element &&
                (node.matches(selector) || node.querySelector(selector))
              ) {
                run(() => wireFilters());
                return;
              }
        });
        filterObserver.observe(document.body, { childList: true, subtree: true });
      }
      filters.sync();
      for (const [node, control] of choices)
        if (!node.isConnected) {
          control.dispose();
          choices.delete(node);
        }
    }
    const pagers: ReturnType<typeof registerPaginationParent>[] = [];
    for (const node of root.querySelectorAll<HTMLElement>(
      'template[data-antgo-component="pagination"]',
    )) {
      if (node.parentElement !== measuredSection?.parentElement) continue;
      const pager = registerPaginationParent(node, {
        current: () => current().pagination.current,
        pageSize: () => current().pagination.pageSize,
        total: () => current().pagination.total,
        change: (value, size, recommendPage) =>
          run(() =>
            perform({
              type: "paginate",
              current: value,
              pageSize: size,
              ...(recommendPage === undefined ? {} : { recommendPage }),
            }),
          ),
        showSizeChange: (value, size) =>
          run(() =>
            emit("showSizeChange", c.pagination?.onShowSizeChange, {
              current: value,
              pageSize: size,
            }),
          ),
      });
      owner.cleanup(pager.dispose);
      pagers.push(pager);
    }
    const pageSignature = (p: Plan) =>
      canonical([p.pagination.current, p.pagination.pageSize, p.pagination.total]);
    let publishedPage = pagers.length ? pageSignature(current()) : undefined;
    function paintCurrentRows(p: Plan, virtual: VirtualPresentation | undefined) {
      if (virtual?.bodyKind === "virtual") {
        const projection = scalarGrid
          ? virtual
          : virtualPresentation(
              state,
              presentationSpec(c, sp()),
              virtualMetrics(),
              cellSemantics(semantics(c)),
            );
        paintVirtualRows(projection);
      } else {
        ordinaryBody();
        paintRows(p, presented());
      }
    }
    function paint() {
      if (disposed) return;
      invalidateProjection();
      const theme = currentTheme();
      if (responsive) {
        const queries = screenQueries(theme.result.token);
        const signature = canonical(queries);
        if (signature !== responsiveSignature) {
          stopScreens?.();
          responsiveSignature = signature;
          stopScreens = observeScreens(context.themes, queries, (matches) => {
            screens = Object.keys(matches).filter((point) => matches[point]);
            invalidateProjection();
            if (!busy) run(() => {});
          });
        }
      }
      c.hashClass = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "table",
          links.component + rules.component,
          prefix,
          c.hashClass,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      root.className = [root.dataset.antgoCssVar, ...rootClasses(prefix, c)]
        .filter(Boolean)
        .join(" ");
      const p = current(),
        virtual = viewportVirtual();
      if (ownedFrame && (ownedFrame.source !== rendererSource || ownedFrame.frame !== frame(p)))
        ownedFrame = undefined;
      const section = root.querySelector<HTMLElement>("[data-antgo-table-section]");
      section?.classList.toggle(`${prefix}-empty`, p.pageRows.length === 0);
      if (frame(p) !== preparedFrame && c.renderer) {
        requestRenderer();
        if (propertyFrame(p) === preparedPropertyFrame) paintCurrentRows(p, virtual);
        else if (virtual?.bodyKind !== "virtual") paintRetainedExpansion(p);
      } else {
        if (
          frame(p) !== preparedFrame &&
          (c.elementProps.dynamicRows ||
            c.summary !== undefined ||
            p.leafColumns.some(
              (leaf) => leaf.kind === "data" && findColumn(c.columns, String(leaf.key))?.render,
            ) ||
            [...sources.content.children].some(
              (node) =>
                node instanceof HTMLTemplateElement &&
                ["title", "footer"].includes(node.dataset.antgoTableSource ?? ""),
            ))
        )
          throw Error("table: changed page data with Go Render/Title/Footer requires Renderer");
        paintCurrentRows(p, virtual);
      }
      wireSticky();
      paintGeometry(p);
      if (pendingScroll && (!c.renderer || frame(p) === preparedFrame)) {
        const target = scrollBody();
        if (target) {
          if (virtualScroller) virtualScroller.ref.scrollTo({ top: pendingScroll.top });
          else target.scrollTop = pendingScroll.top;
          scroll(target, pendingScroll.left);
          pendingScroll = undefined;
        }
      }
      scheduleMeasure();
      wireSelection(p);
      wireFilters();
      if (pagers.length) {
        const next = pageSignature(p);
        if (next !== publishedPage) {
          const previous = publishedPage;
          context.events.onRollback(() => {
            publishedPage = previous;
          });
          publishedPage = next;
          for (const pager of pagers) pager.sync();
        }
      }
      for (const [node, control] of choices) if (node.isConnected) control.sync();
      if (hoverTarget) paintRowHover();
      paintedTheme = theme;
    }
    function snapshot(): JSONValue {
      const target = scrollBody();
      const saved = {
        version: 1,
        state: json(state),
        rendererSource,
        scroll: pendingScroll ?? {
          left: virtualScroller?.metrics().scrollLeft ?? target?.scrollLeft ?? 0,
          top: target?.scrollTop ?? 0,
        },
        ...(c.virtual ? { virtual: json(virtualMetrics()) } : {}),
      };
      if (ownedFrame) ownedHandoffs.set(saved, ownedFrame);
      return saved;
    }
    function restore(saved: JSONValue, ownerRequested = requested) {
      if (!isRecord(saved) || saved.version !== 1) throw Error("table: invalid snapshot");
      invalidateProjection();
      state = readState(saved.state, sp());
      ownedFrame = saved.rendererSource === rendererSource ? ownedHandoffs.get(saved) : undefined;
      if (
        isRecord(saved.scroll) &&
        typeof saved.scroll.left === "number" &&
        Number.isFinite(saved.scroll.left) &&
        typeof saved.scroll.top === "number" &&
        Number.isFinite(saved.scroll.top)
      )
        pendingScroll = { left: saved.scroll.left, top: saved.scroll.top };
      if (c.virtual && isRecord(saved.virtual)) pendingVirtual = saved.virtual as VirtualMetrics;
      requested = ownerRequested;
      paint();
    }
    function restoreOwned(snapshots: Map<string, InstanceSnapshot>) {
      const previous = snapshots.get(root.id);
      if (
        !c.renderer ||
        !isRecord(previous?.data) ||
        previous.data.rendererSource !== rendererSource
      ) {
        ownedFrame = undefined;
        return;
      }
      const live = frame(current());
      if (ownedFrame && (ownedFrame.frame !== live || ownedFrame.source !== rendererSource))
        ownedFrame = undefined;
      if (!ownedFrame && live !== preparedFrame)
        ownedFrame = { frame: live, source: rendererSource, snapshots };
      if (ownedFrame && live === preparedFrame) {
        const pending = ownedFrame;
        ownedFrame = undefined;
        const content = root.querySelector<HTMLElement>("[data-antgo-table-section]");
        if (!content) throw Error("table: missing owned content section");
        context.restoreTree(content, pending.snapshots);
      }
    }
    function checkpoint(withModels: boolean, withOwned = true) {
      const saved = snapshot(),
        oldRequested = requested,
        dom = checkpointDOM(root),
        oldSortIcons = new Set(root.querySelectorAll("[data-antgo-table-sort-order]")),
        oldRows = new Map(rowNodes),
        oldDetails = new Map(detailNodes),
        oldChoices = new Set(choices.keys()),
        oldControllers = new Set(virtualControllers.keys()),
        owned = withOwned ? context.captureTree(root) : undefined,
        focus = captureFocus(),
        models = withModels ? context.models.snapshot() : undefined;
      return () => {
        restoring = true;
        try {
          if (models) context.models.restore(models);
          for (const [node, control] of choices)
            if (!oldChoices.has(node)) {
              control.dispose();
              choices.delete(node);
            }
          for (const icon of root.querySelectorAll<HTMLElement>("[data-antgo-table-sort-order]")) {
            if (!oldSortIcons.has(icon) && icon.closest('[data-antgo-component="table"]') === root)
              context.destroyOwned(icon);
          }
          if (!scalarRows)
            for (const [key, row] of rowNodes) if (!oldRows.has(key)) context.destroyOwned(row);
          for (const [node, controller] of virtualControllers)
            if (!oldControllers.has(node)) {
              controller.dispose();
              virtualControllers.delete(node);
            }
          dom();
          body = ownedNode("[data-antgo-table-body]") ?? body;
          const grid = ownedNode("[data-antgo-table-virtual-root]");
          virtualScroller = grid ? virtualControllers.get(grid) : undefined;
          for (const [key, row] of detailNodes) if (!oldDetails.has(key)) context.destroyOwned(row);
          detailNodes.clear();
          for (const [key, row] of oldDetails) detailNodes.set(key, row);
          rowNodes.clear();
          for (const [key, row] of oldRows) rowNodes.set(key, row);
          restore(saved, oldRequested);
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
    function transaction(work: () => void, viewportOnly = false) {
      if (disposed) return;
      if (busy) {
        work();
        return;
      }
      const undo = checkpoint(!viewportOnly, !viewportOnly),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        work();
        // Scroll offsets do not change columns, sort, pagination or row data.
        const viewport = viewportOnly && viewportVirtual();
        if (viewport && viewport.bodyKind === "virtual") paintVirtualRows(viewport, true);
        else paint();
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (e) {
            errors.push(e);
          }
        throw errors.length === 1 ? error : new AggregateError(errors, "table: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(work: () => void, viewportOnly = false) {
      try {
        transaction(work, viewportOnly);
      } catch (e) {
        context.report(e);
      }
    }
    root.addEventListener(
      "click",
      (event) => {
        if (
          !(event.target instanceof Element) ||
          event.target.closest('[data-antgo-component="table"]') !== root
        )
          return;
        shiftKey = event.shiftKey;
        lastSelectionEvent = event;
      },
      { capture: true, signal: owner.signal },
    );
    root.addEventListener(
      "click",
      (event) => {
        if (!(event.target instanceof Element)) return;
        const all = event.target.closest("button[data-antgo-table-expand-all]");
        if (all && all.closest('[data-antgo-component="table"]') === root) {
          event.stopPropagation();
          run(() => perform({ type: "expandAll" }));
          return;
        }
        const expand = event.target.closest<HTMLElement>("[data-antgo-table-expand]");
        if (expand && expand.closest('[data-antgo-component="table"]') === root) {
          event.stopPropagation();
          run(() =>
            perform({ type: "expand", key: JSON.parse(expand.dataset.antgoTableExpand as string) }),
          );
          return;
        }
        const expandWrapper = event.target.closest("[data-antgo-table-expand-wrapper]");
        if (expandWrapper?.closest('[data-antgo-component="table"]') === root) {
          event.stopPropagation();
          return;
        }
        const header = event.target.closest<HTMLElement>("[data-antgo-table-header]");
        if (header && header.closest('[data-antgo-component="table"]') === root) {
          const key = header.dataset.antgoTableHeader as string;
          if (findColumn(c.columns, key)?.sorter) run(() => perform({ type: "sort", key }));
          emitNative(header, "click", event);
          if (!event.cancelBubble) emitNative(header.parentElement, "click", event);
          return;
        }
        let row = event.target.closest<HTMLElement>("[data-antgo-table-row]");
        while (
          row &&
          (row.closest('[data-antgo-component="table"]') !== root || !body.contains(row))
        )
          row = row.parentElement?.closest<HTMLElement>("[data-antgo-table-row]") ?? null;
        if (!row) return;
        let cell = event.target.closest<HTMLTableCellElement>("[data-antgo-table-cell-index]");
        while (cell && cell.parentElement !== row)
          cell =
            cell.parentElement?.closest<HTMLTableCellElement>("[data-antgo-table-cell-index]") ??
            null;
        if (
          cell &&
          current().leafColumns[Number(cell.dataset.antgoTableCellIndex)]?.kind === "selection" &&
          event.target.closest('[data-antgo-component="checkbox"],[data-antgo-component="radio"]')
        ) {
          event.stopPropagation();
          return;
        }
        emitNative(cell, "click", event);
        if (event.cancelBubble) return;
        run(() =>
          perform({ type: "rowClick", key: JSON.parse(row.dataset.antgoTableRow as string) }),
        );
        emitNative(row, "click", event);
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "keydown",
      (event) => {
        if (!(event.target instanceof Element)) return;
        const header = event.target.closest<HTMLElement>("[data-antgo-table-header]");
        if (!header || header.closest('[data-antgo-component="table"]') !== root) return;
        const key = header.dataset.antgoTableHeader as string;
        if (
          event.target instanceof HTMLElement &&
          event.target.dataset.antgoDropdownTrigger === `${root.id}-selection-menu` &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          event.target.click();
          return;
        }
        if (event.keyCode === 13 && findColumn(c.columns, key)?.sorter)
          run(() => perform({ type: "sort", key }));
        emitNative(header, "keydown", event);
        if (!event.cancelBubble) emitNative(header.parentElement, "keydown", event);
      },
      { signal: owner.signal },
    );

    owner.cleanup(
      context.models.subscribe(() => {
        if (busy || restoring || disposed) return;
        if (paintedTheme === currentTheme() && !modelsChanged(modelVersions)) return;
        run(() => perform({ type: "sync" }));
      }, [...modelVersions.keys()]),
    );
    owner.cleanup(
      registerTable(root, {
        filter(command) {
          const key = command.column;
          if (!current().filterDropdowns.some((column) => column.key === key))
            throw Error("table: filter command targets an unavailable column");
          const undo = checkpoint(true);
          return {
            commit() {
              if (command.action === "keys") {
                let keys = command.keys;
                if (command.textBinding) {
                  const text = context.models.read(command.textBinding, "string");
                  keys = text ? [text] : [];
                }
                if (!keys) throw Error("table: filter keys are missing");
                perform({ type: "filterKeys", key, keys: keys as Key[] });
              } else if (command.action === "confirm")
                perform({
                  type: "filterConfirm",
                  key,
                  ...(command.closeDropdown === undefined
                    ? {}
                    : { closeDropdown: command.closeDropdown }),
                });
              else if (command.action === "clear")
                perform({
                  type: "filterReset",
                  key,
                  ...(command.confirm === undefined ? {} : { confirm: command.confirm }),
                  ...(command.closeDropdown === undefined
                    ? {}
                    : { closeDropdown: command.closeDropdown }),
                });
              else perform({ type: "filterClose", key });
              paint();
            },
            rollback: undo,
          };
        },
        prepare(command) {
          const content = scrollBody();
          if (!content) throw Error("table: missing content");
          if (command.action === "selection") {
            if (typeof command.key !== "string") throw Error("table: selection menu key missing");
            const key = command.key,
              undo = checkpoint(true);
            return {
              commit() {
                perform({ type: "selection", key });
                paint();
              },
              rollback: undo,
            };
          }
          const old = content.scrollTop,
            oldLeft = virtualScroller?.metrics().scrollLeft ?? content.scrollLeft,
            oldVirtual = virtualScroller?.metrics();
          return {
            commit() {
              const { key, ...options } = command;
              const target = virtualScroller?.ref ?? content;
              if (key === undefined) scrollTo(target, options, current().pageRows);
              else if (typeof key === "string" || typeof key === "number")
                scrollTo(target, { ...options, key }, current().pageRows);
              else throw Error("table: invalid scroll key");
            },
            rollback() {
              if (oldVirtual && virtualScroller) virtualScroller.restore(oldVirtual);
              else content.scrollTo({ top: old, left: oldLeft });
            },
          };
        },
      }),
    );
    owner.cleanup(context.themes.registerComponentVariables(root, "Table", `${prefix}-css-var`));
    const section = root.querySelector<HTMLElement>("[data-antgo-table-section]");
    if (section)
      owner.cleanup(
        context.themes.registerComponentVariables(section, "Table", `${prefix}-css-var`),
      );
    owner.cleanup(() => {
      disposed = true;
      ownedFrame = undefined;
      for (const control of choices.values()) control.dispose();
      for (const node of retired) context.destroyOwned(node);
      for (const controller of virtualControllers.values()) controller.dispose();
      virtualControllers.clear();
      if (virtualFrame) cancelAnimationFrame(virtualFrame);
    });
    busy = true;
    try {
      paint();
    } finally {
      busy = false;
    }
    return {
      update: () => run(() => perform({ type: "sync" })),
      snapshot,
      restore: (saved) => restore(saved),
      restoreOwned,
      native: { snapshot, restore, checkpoint: () => checkpoint(false, false) },
    };
  });
function flatColumns(columns: TableConfig["columns"]): TableConfig["columns"] {
  return columns.flatMap((column) =>
    column.children?.length ? flatColumns(column.children) : [column],
  );
}
function findColumn(
  columns: TableConfig["columns"],
  key: string,
): TableConfig["columns"][number] | undefined {
  for (const column of columns) {
    if (column.key === key) return column;
    const result = column.children && findColumn(column.children, key);
    if (result) return result;
  }
  return undefined;
}
