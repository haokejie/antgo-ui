import { measureAlign, watchPopupScroll } from "../../internal/browser/floating/measure";
import { nativePlacements } from "../../internal/browser/floating/placements";
import type { DropdownConfig, JSONValue } from "../../internal/browser/generated/protocol";
import type { ComponentContext, InstanceSnapshot } from "../../internal/browser/runtime/lifecycle";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { readDropdownParent } from "../../internal/browser/shared/dropdown-parent";
import { invokeFocusControl } from "../../internal/browser/shared/focus-control";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { findDOMID } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { createTargetResize } from "../../internal/browser/shared/target-resize";
import { registerZIndex, resolveZIndex } from "../../internal/browser/shared/z-index";
import { popupPlacement } from "./logic";

type Options = {
  root: HTMLTemplateElement;
  trigger: HTMLElement;
  prefix: string;
  config: DropdownConfig;
  signal: AbortSignal;
  context: ComponentContext;
  hash: () => string;
  ready: () => boolean;
  commit: (run: () => void) => void;
  enter: () => void;
  leave: () => void;
};
type Geometry = {
  left: number | null;
  right: number | null;
  top: number | null;
  bottom: number | null;
  arrowX: number;
  arrowY: number;
};
export function createDropdownPopup(options: Options) {
  const { root, trigger, prefix, config, signal, context } = options,
    nodes = [...root.content.childNodes],
    initial = checkpointDOM(root.content),
    css = ownMutableStyle(root, "popup", "/* Dropdown popup geometry */"),
    selector = `[data-antgo-dropdown-popup="${quote(root.id)}"]`.repeat(2),
    alignPoint = !config.disabled && config.triggers.includes("contextMenu");
  let frame: HTMLDivElement | undefined,
    arrow: HTMLDivElement | undefined,
    unlink: (() => void) | undefined,
    releaseLayer: (() => void) | undefined,
    mounted = false,
    shown = false,
    width = 0,
    measurement = "",
    placement = config.placement,
    geometry: Geometry | null = null,
    flips: Record<string, boolean> = {};
  const motion = createPopupMotion({
    signal,
    name: () => config.motionName,
    enabled: () =>
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
    prepare: () => {
      syncWidth();
      align();
    },
    commit: (run) =>
      options.commit(() => {
        run();
        paint();
      }),
  });
  function write() {
    let value = measurement;
    const base = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
      .zIndexPopupBase;
    if (typeof base !== "number") throw Error("dropdown: invalid z-index base");
    const authored = config.semantics.some((state) =>
        state.styles.some(
          (style) => style.part === "root" && Object.hasOwn(style.properties, "z-index"),
        ),
      ),
      layer = resolveZIndex(root, "Dropdown", base);
    if (!authored && layer.zIndex !== undefined) value += `${selector}{z-index:${layer.zIndex}}`;
    if (width && !alignPoint) value += `${selector}{min-width:${width}px}`;
    if (geometry) {
      const g = geometry,
        px = (n: number | null) => (n === null ? "auto" : `${n}px`);
      value += `${selector}{left:${px(g.left)};top:${px(g.top)};right:${px(g.right)};bottom:${px(g.bottom)};--arrow-x:${g.arrowX}px;--arrow-y:${g.arrowY}px}`;
    }
    if (!shown) value += `${selector}{pointer-events:none}`;
    css.write(value);
  }
  function ensure() {
    if (frame) return;
    frame = document.createElement("div");
    frame.id = config.popupId;
    frame.dataset.antgoDropdownPopup = root.id;
    frame.dataset.antgoReset = "false";
    frame.dataset.antgoPrefix = prefix;
    frame.dataset.antgoDropdownStyle = root.id;
    frame.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
    frame.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
    frame.dataset.antgoSemanticOwner = root.id;
    frame.dataset.antgoSemanticState = "static";
    frame.dataset.antgoSemanticPart = "root";
    frame.dataset.antgoSemanticPartOwner = root.id;
    frame.hidden = true;
    if (config.arrow) {
      arrow = document.createElement("div");
      arrow.className = `${prefix}-arrow`;
      frame.append(arrow);
    }
    frame.append(...nodes);
    const host = config.container ? findDOMID(config.container) : root.ownerDocument.body;
    if (!(host instanceof HTMLElement)) throw Error("dropdown: PopupContainer is missing");
    unlink = linkPortal(frame, root);
    const base = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
      .zIndexPopupBase;
    if (typeof base !== "number") throw Error("dropdown: invalid z-index base");
    const layer = resolveZIndex(root, "Dropdown", base);
    if (layer.zIndex)
      releaseLayer = registerZIndex(frame, () => {
        const current = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
          .zIndexPopupBase;
        if (typeof current !== "number") throw Error("dropdown: invalid z-index base");
        return resolveZIndex(root, "Dropdown", current).context;
      });
    host.append(frame);
    motion.bind(frame);
    frame.addEventListener("mouseenter", options.enter, { signal });
    frame.addEventListener("mouseleave", options.leave, { signal });
    context.themes.apply(frame);
    readDropdownParent(root)?.prepare?.(frame);
    mounted = true;
    context.mountOwned(frame);
  }
  function destroy() {
    if (!frame) return;
    releaseLayer?.();
    releaseLayer = undefined;
    if (mounted) context.destroyOwned(frame);
    mounted = false;
    for (const node of nodes) root.content.append(node);
    frame.remove();
    unlink?.();
    unlink = undefined;
    frame = undefined;
    arrow = undefined;
    motion.bind(undefined);
    initial();
  }
  function syncWidth() {
    width = trigger.getBoundingClientRect().width;
    write();
  }
  let point: [number, number] | null = null;
  function plans() {
    const token = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token;
    return nativePlacements(
      config.arrow ? Number(token.sizePopupArrow) : 0,
      Number(token.borderRadius),
      Number(token.marginXXS),
      config.arrow && config.pointAtCenter,
      config.adjust,
      config.overflow,
    );
  }
  function align() {
    if (!frame || frame.hidden || !shown) return;
    const classes = motion.classes();
    if (classes.length && !classes.some((name) => name.endsWith("-prepare"))) return;
    const placements = plans(),
      plan = { ...placements[config.placement], ...config.align };
    if (config.align.resetOverflow)
      for (const key of ["adjustX", "adjustY", "shiftX", "shiftY"] as const)
        if (config.align[key] === undefined) delete plan[key];
    const measured = measureAlign(
      frame,
      alignPoint && point ? point : trigger,
      plan,
      flips,
      (extra) => {
        measurement = extra;
        write();
      },
    );
    if (!measured) return;
    const pair = measured.align.points;
    if (pair?.length !== 2) throw Error("dropdown: missing measured points");
    const [popupPoint, targetPoint] = pair;
    if (!popupPoint || !targetPoint) throw Error("dropdown: invalid measured points");
    placement = popupPlacement(placements, pair, alignPoint);
    geometry = {
      left: plan.dynamicInset && popupPoint[1] === "r" ? null : measured.left,
      right: plan.dynamicInset && popupPoint[1] === "r" ? measured.right : null,
      top: plan.dynamicInset && popupPoint[0] === "b" ? null : measured.top,
      bottom: plan.dynamicInset && popupPoint[0] === "b" ? measured.bottom : null,
      arrowX: measured.arrowX,
      arrowY: measured.arrowY,
    };
    paintClass();
    write();
  }
  function paintClass() {
    if (!frame) return;
    const state = config.semantics[0];
    if (!state) throw Error("dropdown: missing semantics");
    const before = [
      prefix,
      !motion.displayed() ? `${prefix}-hidden` : "",
      config.rootClass,
      state.classNames.root ?? "",
      config.rtl ? `${prefix}-rtl` : "",
      config.arrow ? `${prefix}-show-arrow` : "",
    ];
    const after = [
      `${prefix}-css-var`,
      options.hash(),
      placement ? `${prefix}-placement-${placement}` : "",
      ...motion.classes(),
    ];
    const base = [...before, ...after].filter(Boolean).join(" ");
    frame.className = [...before, root.dataset.antgoCssVar, ...after].filter(Boolean).join(" ");
    frame.dataset.antgoCssVarUser = base;
  }
  function paint() {
    if (!options.ready()) return;
    if (!frame && !shown && !config.forceRender) return;
    ensure();
    if (!frame) return;
    motion.sync(shown);
    // The structural hidden class owns normal visibility. Preserve native
    // hiding if a zero-runtime consumer has not supplied those styles.
    frame.hidden =
      !motion.displayed() &&
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective.zeroRuntime ===
        true;
    paintClass();
    write();
    motion.afterPaint();
    align();
    if (!shown && !motion.displayed() && config.destroy) destroy();
  }
  const resize = createTargetResize(trigger, signal, () =>
    options.commit(() => {
      syncWidth();
      align();
    }),
  );
  function sync(visible: boolean) {
    shown = visible;
    if (!visible) flips = {};
    resize.sync(visible);
    paint();
  }
  function snapshot(): JSONValue {
    return {
      version: 1,
      motion: motion.snapshot(),
      shown,
      width,
      placement,
      geometry,
      point,
      resize: resize.snapshot(),
      exists: frame !== undefined,
    };
  }
  function restore(raw: unknown) {
    if (
      !isRecord(raw) ||
      Object.keys(raw).sort().join() !==
        "exists,geometry,motion,placement,point,resize,shown,version,width" ||
      raw.version !== 1 ||
      typeof raw.shown !== "boolean" ||
      typeof raw.exists !== "boolean" ||
      typeof raw.width !== "number" ||
      !Number.isFinite(raw.width) ||
      raw.width < 0 ||
      typeof raw.placement !== "string" ||
      (raw.placement !== "" && !Object.hasOwn(plans(), raw.placement)) ||
      !(
        raw.point === null ||
        (Array.isArray(raw.point) &&
          raw.point.length === 2 &&
          raw.point.every((n) => typeof n === "number" && Number.isFinite(n)))
      )
    )
      throw Error("dropdown: invalid popup snapshot");
    geometry = null;
    if (raw.geometry !== null) {
      const g = raw.geometry;
      if (
        !isRecord(g) ||
        Object.keys(g).sort().join() !== "arrowX,arrowY,bottom,left,right,top" ||
        !["left", "top", "right", "bottom"].every(
          (key) => g[key] === null || (typeof g[key] === "number" && Number.isFinite(g[key])),
        ) ||
        !["arrowX", "arrowY"].every((key) => typeof g[key] === "number" && Number.isFinite(g[key]))
      )
        throw Error("dropdown: invalid popup geometry");
      geometry = g as Geometry;
    }
    width = raw.width;
    placement = raw.placement;
    point = raw.point as [number, number] | null;
    shown = raw.shown;
    if (!raw.exists && frame) destroy();
    motion.restore(raw.motion);
    resize.restore(raw.resize);
    resize.sync(shown);
    paint();
  }
  const onAlign = () => {
    if (frame && shown && !frame.hidden) options.commit(align);
  };
  watchPopupScroll(trigger, onAlign, signal, () => frame);
  window.addEventListener("resize", onAlign, { signal });
  signal.addEventListener(
    "abort",
    () => {
      resize.dispose();
      motion.dispose();
      destroy();
      css.dispose();
    },
    { once: true },
  );
  return {
    sync,
    paint,
    align,
    snapshot,
    restore,
    point(next: [number, number]) {
      point = next;
    },
    contains(node: Node) {
      return frame?.contains(node) ?? false;
    },
    leaving: () => motion.leaving(),
    focus() {
      const target = nodes.find((node): node is HTMLElement => node instanceof HTMLElement);
      if (!target) return false;
      const active = target.ownerDocument.activeElement;
      if (!invokeFocusControl(target, "focus")) target.focus({ preventScroll: true });
      for (const selector of ['[role="menu"]', "[tabindex]"]) {
        if (target.ownerDocument.activeElement !== active) break;
        target.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      }
      return target.ownerDocument.activeElement !== active;
    },
    restoreOwned(saved: Map<string, InstanceSnapshot>) {
      if (frame) context.restoreTree(frame, saved);
    },
    checkpoint() {
      const saved = snapshot(),
        undo = frame ? checkpointDOM(frame) : undefined,
        owned = frame ? context.captureTree(frame) : undefined;
      return () => {
        undo?.();
        restore(saved);
        if (frame && owned) context.restoreTree(frame, owned);
      };
    },
    nativeSnapshot: () => motion.snapshot(),
    nativeRestore(raw: JSONValue) {
      motion.restore(raw);
      paintClass();
      write();
      motion.afterPaint();
    },
  };
}
