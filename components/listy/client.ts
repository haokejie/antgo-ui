import type { JSONValue } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { domSnapshot, mountDOMEvents } from "../../internal/browser/shared/dom-events";
import { latestFrame } from "../../internal/browser/shared/frame";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import type { ScrollToState } from "../../internal/browser/shared/virtual-list";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/listystyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { registerListyScroll } from "./control";
import { read } from "./descriptor";
import {
  declarations,
  geometryStyle,
  key,
  type Plan,
  plan,
  prepare,
  semantic,
  stylePlan,
  tokenInput,
} from "./logic";
import {
  calculateScrollTarget,
  createSizeGetter,
  getHeightCorrection,
  getPageXY,
  keepInHorizontalRange,
  keepInRange,
  mountVirtualInput,
  rawScroll,
  type ScrollConfig,
  scrollByThumb,
  scrollbar,
  scrollToTrack,
  stickyHeader,
  toTaggedKey,
  virtualScroll,
} from "./native_gen.mjs";

type Row = { node: HTMLElement; source: string };
export const validate = (root: HTMLElement, context: ComponentContext) => {
  readDeclaration(root, context, read);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, sources, holder, inner } = readDeclaration(root, context, read);
    owner.cleanup(ownSemanticStyle(root, stylePlan(root.id, c)));
    const initial = plan(c),
      geometry = ownMutableStyle(root, "listy", prepare({ id: root.id, config: c }).geometryCSS),
      margin = ownMutableStyle(root, "listy-scroll", "/* Listy target margin */");
    owner.cleanup(geometry.dispose);
    owner.cleanup(margin.dispose);
    const heights = new Map<string, number>(),
      rows = new Map<string, Row>();
    let top = holder.scrollTop,
      left = holder.scrollLeft,
      frame = 0,
      painting = false,
      disposed = false,
      sticky: Row | undefined,
      stickyHolder: HTMLElement | undefined,
      scrollTarget: ScrollToState | null = null;
    let input: ReturnType<typeof mountVirtualInput> | undefined;
    const yBar = makeBar(false),
      xBar = makeBar(true);
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    let measured:
      | { theme: ReturnType<typeof scope>; top: number; width: number; plan: Plan }
      | undefined;
    const current = () => {
      const theme = scope(),
        width = holder.clientWidth;
      if (measured && measured.theme === theme && measured.top === top && measured.width === width)
        return measured.plan;
      const value = plan(
        c,
        top,
        heights,
        tokenInput(theme.result.token, theme.result.components.Listy ?? {}),
        width,
        initial,
      );
      measured = { theme, top, width, plan: value };
      return value;
    };
    for (const node of inner.querySelectorAll<HTMLElement>("[data-antgo-listy-row]")) {
      if (node.dataset.antgoListyOwner !== root.id) continue;
      const tagged = node.dataset.antgoListyRow,
        source = node.dataset.antgoListySourceLive;
      if (!tagged || !source || rows.has(tagged)) throw Error("listy: invalid SSR row ownership");
      rows.set(tagged, { node, source });
    }
    function render(source: string, part: string, tagged: string): Row {
      const template = sources.get(source);
      if (!template) throw Error("listy: missing finite Go source");
      const node = document.createElement("div");
      node.dataset.antgoListyOwner = root.id;
      node.dataset.antgoListyRow = tagged;
      node.dataset.antgoListySourceLive = source;
      node.dataset.antgoSemanticPart = part;
      node.dataset.antgoSemanticPartOwner = root.id;
      node.append(template.content.cloneNode(true));
      return { node, source };
    }
    // Text nodes need no component, Region or theme lifecycle. Retain the
    // full lifecycle for markup and invisible declarations in comments.
    const needsMount = (node: HTMLElement) =>
      node.childElementCount > 0 ||
      [...node.childNodes].some((child) => child.nodeType !== Node.TEXT_NODE);
    function dispose(row: Row) {
      resize.unobserve(row.node);
      if (needsMount(row.node)) context.destroyOwned(row.node);
      row.node.remove();
    }
    function schedule() {
      if (disposed || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        attempt(() => paint());
      });
    }
    const resize = new ResizeObserver(schedule);
    owner.cleanup(() => resize.disconnect());
    resize.observe(holder);
    resize.observe(inner);
    for (const row of rows.values()) resize.observe(row.node);
    function setClasses(row: Row, part: "item" | "groupHeader", fixed = false) {
      const state = semantic(c);
      const next = [
        `${c.prefix}-${part === "item" ? "item" : "group-header"}`,
        state.classNames[part],
        fixed ? `${c.prefix}-group-header-fixed` : "",
        !initial.options.virtual && part === "groupHeader" && c.sticky
          ? `${c.prefix}-group-header-sticky`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      if (row.node.className !== next) row.node.className = next;
    }
    function measure(p: Plan) {
      const changes = new Map<string, number | undefined>();
      for (const [tagged, row] of rows) {
        if (!row.node.offsetParent) continue;
        const style = getComputedStyle(row.node),
          height =
            row.node.offsetHeight +
            (Number.parseFloat(style.marginTop) || 0) +
            (Number.parseFloat(style.marginBottom) || 0);
        if (heights.get(tagged) !== height) {
          changes.set(tagged, heights.get(tagged));
          heights.set(tagged, height);
          measured = undefined;
        }
      }
      const correction = getHeightCorrection({
        start: p.range.start,
        itemCount: p.rows.length,
        itemKeys: p.keys,
        itemHeight: p.options.itemHeight,
        heights,
        changes,
      });
      if (correction !== undefined) {
        top = keepInRange(top + correction, current().range.maxScrollHeight);
        holder.scrollTop = top;
      }
      return changes.size > 0;
    }
    function paint() {
      if (painting || disposed) return;
      painting = true;
      try {
        const theme = scope();
        c.hashClass = styleHashClass(
          theme.namespace.prefix,
          theme.result.effective.hashed ?? true,
          context.themes.development,
        );
        const rootClass = [
          c.prefix,
          c.rtl ? `${c.prefix}-rtl` : "",
          c.callerClass,
          semantic(c).classNames.root,
          c.rootClass,
          c.rowHoverable !== false ? `${c.prefix}-hoverable` : "",
          c.hashClass,
          root.dataset.antgoCssVar,
          `${c.prefix}-css-var`,
        ]
          .filter(Boolean)
          .join(" ");
        if (root.className !== rootClass) root.className = rootClass;
        if (!theme.result.effective.zeroRuntime)
          activateStructuralStyle(
            "listy",
            links.component + rules.component,
            c.prefix,
            c.hashClass,
            theme.namespace.prefix,
            context,
            c.rootPrefix,
            c.iconPrefix,
          );
        let p = current();
        if (p.options.virtual) {
          if (c.scrollWidth) left = keepInHorizontalRange(left, c.scrollWidth, holder.clientWidth);
          const visible = p.rows.slice(p.range.start, p.range.end + 1),
            wanted = new Set(visible.map((row) => row.taggedKey));
          for (const [tagged, row] of rows)
            if (!wanted.has(tagged)) {
              dispose(row);
              rows.delete(tagged);
            }
          let before: ChildNode | null = inner.firstChild;
          for (const descriptor of visible) {
            const part = descriptor.type === "item" ? "item" : "groupHeader",
              source =
                descriptor.type === "item"
                  ? descriptor.item.source
                  : c.groups.find((group) => group.key === descriptor.groupKey)?.source;
            if (!source) throw Error("listy: missing group source");
            let row = rows.get(descriptor.taggedKey),
              fresh = false;
            if (!row) {
              row = render(source, part, descriptor.taggedKey);
              rows.set(descriptor.taggedKey, row);
              fresh = true;
            }
            setClasses(row, part);
            if (row.node !== before) inner.insertBefore(row.node, before);
            before = row.node.nextSibling;
            if (fresh) {
              if (needsMount(row.node)) context.mountOwned(row.node);
              resize.observe(row.node);
            }
          }
          if (measure(p)) {
            p = current();
            schedule();
          }
        }
        const getSize = createSizeGetter(p.keys, heights, p.options.itemHeight),
          header = stickyHeader({
            enabled: c.sticky,
            grouped: c.grouped,
            groupKeys: p.groupKeys,
            groupItems: p.groupItems,
            prefixCls: c.prefix,
            getSize,
            scrollTop: top,
            ...(c.scrollWidth ? { scrollWidth: c.scrollWidth, offsetX: left, rtl: c.rtl } : {}),
            virtual: !!p.range.inVirtual,
            containerAvailable: root.isConnected,
          });
        if (header) {
          const group = c.groups.find((group) => group.key === header.key);
          if (!group?.stickySource) throw Error("listy: missing independent sticky source");
          if (sticky?.source !== group.stickySource) {
            if (sticky) dispose(sticky);
            sticky = render(
              group.stickySource,
              "groupHeader",
              `sticky:${toTaggedKey(header.key, "group")}`,
            );
            sticky.node.dataset.antgoListySticky = "";
            if (!stickyHolder) {
              stickyHolder = document.createElement("div");
              stickyHolder.className = `${c.prefix}-group-header-holder`;
              root.append(stickyHolder);
            }
            stickyHolder.append(sticky.node);
            if (needsMount(sticky.node)) context.mountOwned(sticky.node);
          }
          setClasses(sticky, "groupHeader", true);
        } else if (sticky) {
          dispose(sticky);
          sticky = undefined;
          stickyHolder?.remove();
          stickyHolder = undefined;
        }
        const barPlan = yBar.paint(p),
          horizontal = xBar.paint(p);
        geometry.write(
          geometryStyle(
            root.id,
            c,
            p,
            header?.style,
            barPlan?.style,
            barPlan?.thumbStyle,
            yBar.dragging() || xBar.dragging(),
            c.scrollWidth ? left : 0,
            horizontal,
          ),
        );
        input?.update();
        if (scrollTarget) {
          const result = calculateScrollTarget({
            state: scrollTarget,
            itemKeys: p.keys,
            heights,
            itemHeight: p.options.itemHeight,
            height: holder.clientHeight,
            scrollTop: top,
            getSize,
            containerAvailable: holder.isConnected,
          });
          scrollTarget = result.nextState ?? null;
          if (result.targetTop !== null) {
            top = keepInRange(result.targetTop, p.range.maxScrollHeight);
            holder.scrollTop = top;
          }
          if (scrollTarget) schedule();
        }
      } finally {
        painting = false;
      }
    }
    function snapshot(): JSONValue {
      return { top, left, heights: [...heights].map(([key, height]) => [key, height]) };
    }
    function restore(saved: JSONValue) {
      if (
        !isRecord(saved) ||
        typeof saved.top !== "number" ||
        !Number.isFinite(saved.top) ||
        typeof saved.left !== "number" ||
        !Number.isFinite(saved.left) ||
        !Array.isArray(saved.heights)
      )
        throw Error("listy: invalid viewport snapshot");
      measured = undefined;
      heights.clear();
      for (const entry of saved.heights) {
        if (
          !Array.isArray(entry) ||
          typeof entry[0] !== "string" ||
          typeof entry[1] !== "number" ||
          !Number.isFinite(entry[1])
        )
          throw Error("listy: invalid measured height snapshot");
        heights.set(entry[0], entry[1]);
      }
      top = saved.top;
      left = saved.left;
      paint();
      holder.scrollTop = top;
      if (!initial.options.virtual || !c.scrollWidth) holder.scrollLeft = left;
    }
    function restoreOwned(snapshots: Map<string, InstanceSnapshot>) {
      for (const row of rows.values()) context.restoreTree(row.node, snapshots);
      if (sticky) context.restoreTree(sticky.node, snapshots);
    }
    function checkpoint() {
      const saved = snapshot(),
        owned = context.captureTree(root),
        pending = scrollTarget ? { ...scrollTarget } : null;
      return () => {
        scrollTarget = pending;
        restore(saved);
        restoreOwned(owned);
      };
    }
    function attempt(action: () => void) {
      try {
        action();
      } catch (error) {
        context.report(error);
      }
    }
    function scroll(config: ScrollConfig | undefined) {
      const p = current();
      if (!p.options.virtual) {
        let target: HTMLElement | undefined, header: HTMLElement | null | undefined;
        if (isRecord(config) && ("key" in config || "groupKey" in config)) {
          const item = "key" in config,
            tagged = toTaggedKey(key(item ? config.key : config.groupKey), item ? "item" : "group");
          target = Array.from(holder.querySelectorAll<HTMLElement>("[data-key]")).find(
            (node) => node.dataset.key === tagged,
          );
          header = target
            ?.closest(`.${CSS.escape(`${c.prefix}-group-section`)}`)
            ?.querySelector<HTMLElement>(`.${CSS.escape(`${c.prefix}-group-header`)}`);
        }
        const result = rawScroll(config, {
          prefixCls: c.prefix,
          stickyGroup: c.sticky && c.grouped,
          containerAvailable: true,
          targetAvailable: !!target,
          previousMarginTop: target?.style.scrollMarginTop ?? "",
          previousMarginBottom: target?.style.scrollMarginBottom ?? "",
          ...(header
            ? {
                header: { rect: header.getBoundingClientRect(), offsetHeight: header.offsetHeight },
              }
            : {}),
        });
        for (const action of result.actions) {
          if (action.type === "top") holder.scrollTop = action.value;
          else if (action.type === "left") holder.scrollLeft = action.value;
          else if (action.type === "target") {
            if (!target) throw Error("listy: source scroll target disappeared");
            const old = margin.read();
            margin.write(
              `[data-key="${quote(action.key)}"]${`[data-antgo-listy-owner="${quote(root.id)}"]`.repeat(10)}{${declarations({ scrollMarginTop: action.marginTop, scrollMarginBottom: action.marginBottom })}}`,
            );
            try {
              target.scrollIntoView(action.options);
            } finally {
              margin.write(old);
            }
          }
        }
        top = holder.scrollTop;
        left = holder.scrollLeft;
        return;
      }
      const delegated = virtualScroll(config, {
        sticky: c.sticky,
        grouped: c.grouped,
        itemGroups: p.itemGroups,
        containerAvailable: true,
      });
      if (!delegated.called) return;
      const next = delegated.config;
      if (next == null) {
        showBar();
        return;
      }
      if (typeof next === "number") {
        top = keepInRange(next, p.range.maxScrollHeight);
        holder.scrollTop = top;
        paint();
        return;
      }
      if (next.left !== undefined) {
        left = next.left;
        if (!c.scrollWidth) holder.scrollLeft = left;
      }
      if (next.top !== undefined) {
        top = keepInRange(next.top, p.range.maxScrollHeight);
        holder.scrollTop = top;
      }
      if (next.key !== undefined)
        scrollTarget = {
          index: -1,
          key: next.key,
          offset: next.offset ?? 0,
          originAlign: next.align,
          times: 0,
        };
      showBar();
      paint();
      schedule();
    }
    let barVisible = false,
      barTimer: ReturnType<typeof setTimeout> | undefined;
    function showBar() {
      if (!barVisible) schedule();
      barVisible = true;
      if (barTimer !== undefined) clearTimeout(barTimer);
      barTimer = setTimeout(() => {
        barTimer = undefined;
        barVisible = false;
        schedule();
      }, 3000);
    }
    function syncTop(next: number) {
      const p = current();
      top = keepInRange(next, p.range.maxScrollHeight);
      holder.scrollTop = top;
      showBar();
      paint();
    }
    function syncLeft(next: number) {
      left = keepInHorizontalRange(next, c.scrollWidth, holder.clientWidth);
      showBar();
      paint();
    }
    function makeBar(horizontal: boolean) {
      const barAttr = horizontal ? "data-antgo-listy-bar-x" : "data-antgo-listy-bar",
        thumbAttr = horizontal ? "data-antgo-listy-thumb-x" : "data-antgo-listy-thumb";
      let bar = root.querySelector<HTMLElement>(`:scope > [${barAttr}]`) ?? undefined,
        thumb = bar?.querySelector<HTMLElement>(`[${thumbAttr}]`) ?? undefined,
        barBound: HTMLElement | undefined,
        barSignals: AbortController | undefined,
        drag: { point: number; startTop: number } | undefined,
        dragSignals: AbortController | undefined;
      function currentBar(p = current()) {
        return scrollbar({
          prefixCls: c.prefix,
          rtl: c.rtl,
          scrollOffset: horizontal ? left : top,
          horizontal,
          scrollRange: horizontal ? (c.scrollWidth ?? 0) : (p.range.scrollHeight ?? 0),
          containerSize: horizontal ? holder.offsetWidth : holder.offsetHeight,
          visible: barVisible,
          dragging: !!drag,
        });
      }
      function stopDrag() {
        drag = undefined;
        dragSignals?.abort();
        dragSignals = undefined;
        schedule();
      }
      function startDrag(event: MouseEvent | TouchEvent) {
        event.preventDefault();
        event.stopPropagation();
        const current = currentBar();
        drag = { point: getPageXY(event, horizontal), startTop: current.top };
        dragSignals?.abort();
        dragSignals = new AbortController();
        const signal = dragSignals.signal;
        const pending = latestFrame((event: MouseEvent | TouchEvent) => {
          if (!drag || !bar) return;
          const plan = currentBar(),
            next = scrollByThumb({
              horizontal,
              rtl: c.rtl,
              point: getPageXY(event, horizontal),
              pageXY: drag.point,
              startTop: drag.startTop,
              rect: bar.getBoundingClientRect(),
              containerSize: horizontal ? holder.offsetWidth : holder.offsetHeight,
              dragging: true,
              enableScrollRange: plan.enableScrollRange,
              enableOffsetRange: plan.enableOffsetRange,
            });
          if (next !== undefined) attempt(() => (horizontal ? syncLeft(next) : syncTop(next)));
        }, signal);
        const finish = () => {
          pending.flush();
          stopDrag();
        };
        window.addEventListener("mousemove", pending.schedule, { passive: true, signal });
        window.addEventListener("touchmove", pending.schedule, { passive: true, signal });
        window.addEventListener("mouseup", finish, { passive: true, signal });
        window.addEventListener("touchend", finish, { passive: true, signal });
        window.addEventListener("touchcancel", finish, { passive: true, signal });
        showBar();
        paint();
      }
      function paintBar(p: Plan) {
        if (
          !p.options.virtual ||
          !(horizontal ? p.range.horizontalScrollbar : p.range.verticalScrollbar)
        ) {
          if (bar) {
            stopDrag();
            bar.remove();
            barSignals?.abort();
            barSignals = undefined;
            bar = undefined;
            thumb = undefined;
            barBound = undefined;
          }
          return;
        }
        if (!bar) {
          bar = document.createElement("div");
          bar.setAttribute(barAttr, "");
          bar.dataset.antgoListyOwner = root.id;
          thumb = document.createElement("div");
          thumb.setAttribute(thumbAttr, "");
          thumb.dataset.antgoListyOwner = root.id;
          bar.append(thumb);
          root.append(bar);
        }
        if (!thumb) throw Error("listy: missing scrollbar thumb");
        if (barBound !== bar) {
          const currentBarNode = bar,
            currentThumb = thumb;
          barBound = bar;
          barSignals?.abort();
          barSignals = new AbortController();
          const signal = barSignals.signal;
          bar.addEventListener("touchstart", (event) => event.preventDefault(), {
            passive: false,
            signal,
          });
          bar.addEventListener("mousemove", showBar, { signal });
          bar.addEventListener(
            "mousedown",
            (event) => {
              event.stopPropagation();
              event.preventDefault();
              if (event.button !== 0 || currentThumb.contains(event.target as Node)) return;
              const p = currentBar(),
                next = scrollToTrack({
                  horizontal,
                  point: getPageXY(event, horizontal),
                  rect: currentBarNode.getBoundingClientRect(),
                  rtl: c.rtl,
                  spinSize: p.spinSize,
                  enableScrollRange: p.enableScrollRange,
                  enableOffsetRange: p.enableOffsetRange,
                });
              if (next !== undefined) attempt(() => (horizontal ? syncLeft(next) : syncTop(next)));
            },
            { signal },
          );
          thumb.addEventListener("mousedown", (event) => attempt(() => startDrag(event)), {
            signal,
          });
          thumb.addEventListener("touchstart", (event) => attempt(() => startDrag(event)), {
            passive: false,
            signal,
          });
        }
        const result = currentBar(p);
        if (bar.className !== result.className) bar.className = result.className;
        if (thumb.className !== result.thumbClassName) thumb.className = result.thumbClassName;
        return result;
      }
      owner.cleanup(() => {
        dragSignals?.abort();
        barSignals?.abort();
      });
      return { paint: paintBar, dragging: () => !!drag };
    }
    holder.addEventListener(
      "scroll",
      (event) => {
        if (disposed) return;
        const moved = top !== holder.scrollTop;
        top = holder.scrollTop;
        if (!initial.options.virtual || !c.scrollWidth) left = holder.scrollLeft;
        showBar();
        if (moved && initial.options.virtual) attempt(paint);
        if (c.onScroll)
          context.events.emit(root, "listy.scroll", c.onScroll, domSnapshot(holder, event));
      },
      { passive: true, signal: owner.signal },
    );
    holder.addEventListener("mouseenter", showBar, { signal: owner.signal });
    if (initial.options.virtual) {
      input = mountVirtualInput(holder, {
        ...(c.scrollWidth
          ? {
              x: {
                left: () => left,
                width: c.scrollWidth,
                rtl: c.rtl,
                scroll: (next: number) => attempt(() => syncLeft(next)),
              },
            }
          : {}),
        enabled: () => current().range.useVirtual,
        inVirtual: () => !!current().range.inVirtual,
        top: () => top,
        max: () => current().range.maxScrollHeight,
        height: () => c.height,
        itemHeight: () => current().options.itemHeight,
        scroll: (next) => attempt(() => syncTop(next)),
      });
      owner.cleanup(input.dispose);
    }
    owner.cleanup(registerListyScroll(root, { scrollTo: scroll, checkpoint }));
    mountDOMEvents(root, c.events, context, owner.signal);
    owner.cleanup(context.themes.registerComponentVariables(root, "Listy", `${c.prefix}-css-var`));
    context.themes.observe(root, () => attempt(paint), {
      signal: owner.signal,
      tokens: ["fontHeight", "paddingSM", "Listy.*"],
    });
    owner.cleanup(() => {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      if (barTimer !== undefined) clearTimeout(barTimer);
    });
    if (initial.range.verticalScrollbar || initial.range.horizontalScrollbar) showBar();
    paint();
    return {
      update: () => attempt(paint),
      snapshot,
      restore,
      restoreOwned,
      native: { snapshot, restore },
    };
  });
