import { measureAlign, watchPopupScroll } from "../../internal/browser/floating/measure";
import type {
  JSONValue,
  MenuConfig,
  TooltipAlign,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { createHeightMotion } from "../../internal/browser/shared/height-motion";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { createTargetResize } from "../../internal/browser/shared/target-resize";
import { resolveZIndex } from "../../internal/browser/shared/z-index";
import type { Mode } from "./logic";

type Options = {
  root: HTMLElement;
  bank: HTMLElement;
  index: number;
  key: string;
  row: HTMLElement;
  title: HTMLElement;
  config: MenuConfig;
  prefix: string;
  context: ComponentContext;
  signal: AbortSignal;
  mode: () => Mode;
  state: () => string;
  rtl: () => boolean;
  enabled: () => boolean;
  commit: (run: () => void) => void;
  onMounted: () => void;
  enter: () => void;
  leave: (event: MouseEvent) => void;
};
type Geometry = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  arrowX: number;
  arrowY: number;
};
export function createSubmenu(options: Options) {
  const { root, bank, index, row, title, config, prefix, context, signal } = options;
  const source = bank.querySelector<HTMLTemplateElement>(
      `template[data-antgo-menu-source="${index}"]`,
    ),
    shell = bank.querySelector<HTMLTemplateElement>(`template[data-antgo-menu-shell="${index}"]`);
  const listId = title.getAttribute("aria-controls");
  if (!listId) throw Error("menu: missing popup ID");
  const placementPoints: Record<string, string[]> = {
    topLeft: ["bl", "tl"],
    topRight: ["br", "tr"],
    bottomLeft: ["tl", "bl"],
    bottomRight: ["tr", "br"],
    leftTop: options.rtl() ? ["tl", "tr"] : ["tr", "tl"],
    leftBottom: options.rtl() ? ["bl", "br"] : ["br", "bl"],
    rightTop: options.rtl() ? ["tr", "tl"] : ["tl", "tr"],
    rightBottom: options.rtl() ? ["br", "bl"] : ["bl", "br"],
  };
  const placements: Record<string, TooltipAlign> = {
    ...Object.fromEntries(
      Object.entries(placementPoints).map(([name, points]) => [
        name,
        { points, adjustX: 1, adjustY: 1, shiftX: true, shiftY: true },
      ]),
    ),
    ...config.builtinPlacements,
  };
  let placement: string | null = options.mode() === "horizontal" ? "bottomLeft" : "rightTop";
  let list =
    document.getElementById(listId) ?? source?.content.querySelector<HTMLElement>("ul") ?? null;
  let inlineMounted = list?.parentNode === row;
  let frame: HTMLDivElement | undefined,
    unlink: (() => void) | undefined,
    shown = false,
    lastLogical = false,
    lastMode = options.mode(),
    visibilityFrame = 0,
    visibilityPending: boolean | undefined;
  let geometry: Geometry | null = null,
    measurement = "",
    held: Record<string, string> | null = null;
  const css = ownMutableStyle(root, `submenu-${index}`, "/* Menu submenu motion */");
  const selector = `[data-antgo-menu-popup="${quote(root.id)}"][data-antgo-menu-popup-index="${index}"]`,
    listSelector = `[data-antgo-menu-list-owner="${quote(root.id)}"][data-antgo-menu-list="${index}"]`;
  const write = () => {
    let value = measurement;
    const base = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
      .zIndexPopupBase;
    if (typeof base !== "number") throw Error("menu: invalid z-index base");
    const layer = resolveZIndex(root, "Menu", base);
    if (layer.zIndex !== undefined) value += `${selector}{z-index:${layer.zIndex}}`;
    if (geometry)
      value += `${selector}{left:${geometry.left}px;top:${geometry.top}px;right:auto;bottom:auto;--arrow-x:${geometry.arrowX}px;--arrow-y:${geometry.arrowY}px}`;
    if (frame && lastMode === "horizontal")
      value += `${selector}{min-width:${title.getBoundingClientRect().width}px}`;
    const style = height.style(),
      declarations = {
        ...(style.height === null ? {} : { height: `${style.height}px` }),
        ...(style.opacity === null ? {} : { opacity: String(style.opacity) }),
        ...held,
      };
    if (list?.parentNode === row && Object.keys(declarations).length)
      value += `${listSelector}{${Object.entries(declarations)
        .map(([name, value]) => `${name}:${value};`)
        .join("")}}`;
    css.write(value);
  };
  // A portal can outlive the layout box of its title (for example under ShowWhen).
  const hasAnchor = () => title.getClientRects().length > 0;
  const resize = createTargetResize(title, signal, () => options.commit(paint));
  const popup = createPopupMotion({
    signal,
    name: () => `${config.rootPrefix}-${lastMode === "horizontal" ? "slide-up" : "zoom-big"}`,
    enabled: () => options.enabled() && hasAnchor(),
    prepare: align,
    commit: (run) =>
      options.commit(() => {
        run();
        paint();
      }),
  });
  const height = createHeightMotion({
    signal,
    name: () => `${config.rootPrefix}-motion-collapse`,
    enabled: options.enabled,
    commit: (run) =>
      options.commit(() => {
        run();
        paint();
      }),
    write: (values) => {
      held = values;
      write();
    },
  });
  function ensure() {
    if (frame) return;
    frame = document.createElement("div");
    frame.dataset.antgoMenuPopup = root.id;
    frame.dataset.antgoPrefix = prefix;
    frame.dataset.antgoMenuPopupIndex = String(index);
    if (root.dataset.antgoDropdownStyle !== undefined) {
      frame.dataset.antgoDropdownStyle = root.dataset.antgoDropdownStyle;
      frame.dataset.antgoReset = "false";
    }
    frame.dataset.antgoMenuOwner = root.id;
    frame.dataset.antgoMenuState = options.state();
    frame.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
    frame.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
    frame.hidden = true;
    if (shell) frame.append(...shell.content.childNodes);
    else {
      const marker = document.createElement("template");
      marker.dataset.antgoMenuOrigin = String(index);
      frame.append(marker);
    }
    const marker = frame.querySelector<HTMLTemplateElement>(
      `template[data-antgo-menu-origin="${index}"]`,
    );
    if (marker && list) marker.before(list);
    unlink = linkPortal(frame, row);
    const host = config.popupContainer
      ? document.getElementById(config.popupContainer)
      : document.body;
    if (!(host instanceof HTMLElement)) throw Error("menu: PopupContainer is missing");
    host.append(frame);
    popup.bind(frame);
    frame.addEventListener("mouseenter", options.enter, { signal });
    frame.addEventListener("mouseleave", options.leave, { signal });
    context.themes.apply(frame);
    context.mountOwned(frame);
    options.onMounted();
  }
  function setPlacement(next: string | null) {
    if (!frame || placement === next) return;
    if (placement) frame.classList.remove(`${prefix}-submenu-placement-${placement}`);
    placement = next;
    if (placement) frame.classList.add(`${prefix}-submenu-placement-${placement}`);
  }
  function align() {
    if (!frame || frame.hidden || lastMode === "inline") return;
    const classes = popup.classes();
    if (classes.length && !classes.some((name) => name.endsWith("-prepare"))) return;
    const item = index >= 0 ? config.items[index] : undefined;
    let requested = lastMode === "horizontal" ? "bottomLeft" : "rightTop";
    if (lastMode === "vertical" && !config.builtinPlacements && !item?.popupOffset) {
      const anchor = title.getBoundingClientRect();
      const space = Math.max(
        anchor.left,
        title.ownerDocument.documentElement.clientWidth - anchor.right,
      );
      // Shifting a side popup over its own title would block the next tap.
      const width = list?.parentNode === frame ? list.offsetWidth : frame.offsetWidth;
      if (width > space) requested = options.rtl() ? "bottomRight" : "bottomLeft";
      // The placement class determines which edge gets the gap.
      setPlacement(requested);
    }
    const plan = {
      ...placements[requested],
      ...(item?.popupOffset !== undefined ? { offset: item.popupOffset } : {}),
    };
    const measured = measureAlign(frame, title, plan, {}, (extra) => {
      measurement = extra;
      write();
    });
    if (measured) {
      const next =
        Object.entries(placements).find(
          ([, value]) => value.points?.join(",") === measured.align.points?.join(","),
        )?.[0] ?? null;
      setPlacement(next);
      geometry = {
        left: measured.left,
        top: measured.top,
        right: measured.right,
        bottom: measured.bottom,
        arrowX: measured.arrowX,
        arrowY: measured.arrowY,
      };
      write();
    }
  }
  function paint() {
    height.change(paintInner);
  }
  function paintInner() {
    const mode = options.mode();
    if (mode !== lastMode) placement = mode === "horizontal" ? "bottomLeft" : "rightTop";
    lastMode = mode;
    const inline = mode === "inline";
    resize.sync(!inline && shown);
    const visible = !inline && shown && hasAnchor();
    // The inline list still belongs to the row until the popup adopts it.
    if (inline || (!visible && !config.forceSubMenuRender && list?.parentNode === row)) {
      if (frame) frame.hidden = true;
      if (!list) return;
      const expanded = inline && shown;
      height.sync(expanded);
      if (!expanded && !height.displayed() && !config.forceSubMenuRender && !inlineMounted) return;
      if (list.parentNode !== row) {
        row.append(list);
        inlineMounted = true;
        context.mountOwned(list);
        options.onMounted();
      }
      height.bind(list);
      height.sync(expanded);
      list.className = [
        prefix,
        options.rtl() ? `${prefix}-rtl` : "",
        `${prefix}-sub`,
        `${prefix}-inline`,
        ...height.classes(),
        !height.displayed() ? `${prefix}-hidden` : "",
      ]
        .filter(Boolean)
        .join(" ");
      list.hidden = !height.displayed();
      write();
      height.afterPaint();
      return;
    }
    if (!visible && !frame && !config.forceSubMenuRender) return;
    ensure();
    if (!frame) return;
    const marker = frame.querySelector<HTMLTemplateElement>(
      `template[data-antgo-menu-origin="${index}"]`,
    );
    if (marker && list && list.parentNode !== marker.parentNode) {
      marker.before(list);
      context.mountOwned(list);
      options.onMounted();
    }
    popup.sync(visible);
    const item = index >= 0 ? config.items[index] : undefined,
      theme = item?.theme || config.theme;
    frame.className = [
      `${prefix}-submenu`,
      `${prefix}-submenu-popup`,
      prefix,
      `${prefix}-${theme}`,
      options.rtl() ? `${prefix}-submenu-rtl` : "",
      row.dataset.antgoMenuPopupClass ?? "",
      root.dataset.antgoMenuPopupRootClass ?? "",
      root.dataset.antgoMenuHash ?? "",
      root.dataset.antgoCssVar ?? "",
      `${prefix}-css-var`,
      placement ? `${prefix}-submenu-placement-${placement}` : "",
      ...popup.classes(),
      !popup.displayed() ? `${prefix}-submenu-hidden` : "",
    ]
      .filter(Boolean)
      .join(" ");
    frame.dataset.antgoMenuState = options.state();
    frame.hidden = !popup.displayed();
    frame.dataset.antgoMenuPart = `item-${index}-popup`;
    frame.dataset.antgoMenuPartOwner = root.id;
    if (list) {
      list.hidden = !marker;
      list.className = [
        prefix,
        options.rtl() ? `${prefix}-rtl` : "",
        `${prefix}-sub`,
        `${prefix}-vertical`,
      ]
        .filter(Boolean)
        .join(" ");
    }
    write();
    popup.afterPaint();
    if (!popup.classes().length) align();
  }
  function sync(visible: boolean) {
    const mode = options.mode();
    if (mode !== lastMode) {
      if (visibilityFrame) cancelAnimationFrame(visibilityFrame);
      visibilityFrame = 0;
      visibilityPending = undefined;
      shown = false;
      lastLogical = false;
      lastMode = mode;
    }
    if (mode === "inline") {
      shown = visible;
      lastLogical = visible;
      paint();
      return;
    }
    if (lastLogical !== visible) {
      lastLogical = visible;
      visibilityPending = visible;
      if (visibilityFrame) cancelAnimationFrame(visibilityFrame);
      visibilityFrame = requestAnimationFrame(() => {
        visibilityFrame = 0;
        const pending = visibilityPending;
        visibilityPending = undefined;
        if (pending === undefined || signal.aborted) return;
        options.commit(() => {
          shown = pending;
          paint();
        });
      });
    }
    paint();
  }
  const snapshot = (): JSONValue => ({
    shown,
    lastLogical,
    lastMode,
    placement,
    visibilityPending: visibilityPending ?? null,
    geometry,
    resize: resize.snapshot(),
    popup: popup.snapshot(),
    height: height.snapshot(),
  });
  function restore(raw: unknown) {
    if (
      !isRecord(raw) ||
      typeof raw.shown !== "boolean" ||
      typeof raw.lastLogical !== "boolean" ||
      !["inline", "vertical", "horizontal"].includes(String(raw.lastMode)) ||
      !(
        raw.placement === null ||
        (typeof raw.placement === "string" && Object.hasOwn(placements, raw.placement))
      ) ||
      !(raw.visibilityPending === null || typeof raw.visibilityPending === "boolean") ||
      !isRecord(raw.popup) ||
      !isRecord(raw.height)
    )
      throw Error("menu: invalid submenu snapshot");
    shown = raw.shown;
    lastLogical = raw.lastLogical;
    lastMode = raw.lastMode as Mode;
    placement = raw.placement;
    geometry = null;
    if (raw.geometry !== null) {
      if (
        !isRecord(raw.geometry) ||
        Object.keys(raw.geometry).sort().join() !== "arrowX,arrowY,bottom,left,right,top" ||
        typeof raw.geometry.arrowX !== "number" ||
        !Number.isFinite(raw.geometry.arrowX) ||
        typeof raw.geometry.arrowY !== "number" ||
        !Number.isFinite(raw.geometry.arrowY) ||
        typeof raw.geometry.left !== "number" ||
        !Number.isFinite(raw.geometry.left) ||
        typeof raw.geometry.top !== "number" ||
        !Number.isFinite(raw.geometry.top) ||
        typeof raw.geometry.right !== "number" ||
        !Number.isFinite(raw.geometry.right) ||
        typeof raw.geometry.bottom !== "number" ||
        !Number.isFinite(raw.geometry.bottom)
      )
        throw Error("menu: invalid popup coordinates");
      geometry = {
        left: raw.geometry.left,
        top: raw.geometry.top,
        right: raw.geometry.right,
        bottom: raw.geometry.bottom,
        arrowX: raw.geometry.arrowX,
        arrowY: raw.geometry.arrowY,
      };
    }
    resize.restore(raw.resize);
    popup.restore(raw.popup);
    height.restore(raw.height);
    visibilityPending = raw.visibilityPending === null ? undefined : raw.visibilityPending;
    paint();
    if (visibilityPending !== undefined) {
      lastLogical = !visibilityPending;
      sync(visibilityPending);
    }
  }
  const onAlign = () => {
    if (frame && !frame.hidden && lastMode !== "inline") options.commit(align);
  };
  window.addEventListener("resize", onAlign, { signal });
  watchPopupScroll(title, onAlign, signal, () => frame, root);
  return {
    sync,
    paint,
    align,
    snapshot,
    restore,
    get frame() {
      return frame;
    },
    get list() {
      return list;
    },
    setList(next: HTMLElement) {
      list = next;
    },
    checkpoint() {
      const saved = snapshot(),
        oldFrame = frame,
        oldParent = list?.parentNode,
        oldNext = list?.nextSibling,
        undoPopup = popup.checkpoint(),
        undoHeight = height.checkpoint(),
        oldCSS = css.read();
      return () => {
        if (frame && frame !== oldFrame) {
          context.destroyOwned(frame);
          if (shell) shell.content.append(...frame.childNodes);
          unlink?.();
          unlink = undefined;
          frame.remove();
          frame = oldFrame;
        }
        if (list && oldParent)
          oldParent.insertBefore(
            list,
            oldNext && oldNext.parentNode === oldParent ? oldNext : null,
          );
        restore(saved);
        undoPopup();
        undoHeight();
        css.write(oldCSS);
      };
    },
    restoreOwned(saved: Parameters<ComponentContext["restoreTree"]>[1]) {
      if (frame) context.restoreTree(frame, saved);
      if (list) context.restoreTree(list, saved);
    },
    dispose() {
      if (visibilityFrame) cancelAnimationFrame(visibilityFrame);
      resize.dispose();
      popup.dispose();
      height.dispose();
      if (frame) {
        context.destroyOwned(frame);
        if (list && source) source.content.append(list);
        if (shell) shell.content.append(...frame.childNodes);
        unlink?.();
        frame.remove();
      }
      css.dispose();
    },
  };
}
