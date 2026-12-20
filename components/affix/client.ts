import {
  type AffixConfig,
  type JSONValue,
  parseAffixConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { activateAffixStyle } from "../../internal/browser/shared/affix-style";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  resolveContainerTarget,
  validateContainerTarget,
} from "../../internal/browser/shared/container-target";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  prepareSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { variable } from "../../internal/browser/theme/namespace";
import { styleHashClass } from "../../internal/browser/theme/style-mode";

const triggerEvents = [
  "resize",
  "scroll",
  "touchstart",
  "touchmove",
  "touchend",
  "pageshow",
  "load",
];
const emptyGeometry = "/* affix geometry */";
type Target = Window | HTMLElement | null;
type Geometry = { width: number; height: number; top?: number; bottom?: number };
type ViewState = { affixed: boolean; geometry: Geometry | null };
type Work = { generation: "paint" | "effect"; kind: "update" | "lazy" };
type Snapshot = ViewState & {
  zeroRuntime: boolean;
  preparing: boolean;
  renderPending: boolean;
  pendingGeometry: Geometry | null;
  effectsPending: boolean;
  effectView: ViewState;
  resizeSizes: (string | null)[];
  work: Work[];
};
type Generation = {
  view: ViewState;
  active: boolean;
  updateFrame: number;
  lazyFrame: number;
  updateOrder: number;
  lazyOrder: number;
};

function readOffsets(config: AffixConfig, context: ComponentContext) {
  if (config.offsetTopBinding)
    config.offsetTop = readNumberBinding(context.models, config.offsetTopBinding);
  if (config.offsetBottomBinding)
    config.offsetBottom = readNumberBinding(context.models, config.offsetBottomBinding);
}
function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root);
  const config = parseAffixConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static" ||
    Object.keys(config.semantics[0].classNames).length !== 0 ||
    config.semantics[0].styles.length !== 1 ||
    config.semantics[0].styles[0]?.part !== "root"
  )
    throw Error("affix: invalid placeholder root");
  const children = [...root.children];
  const track = children.find((node) => node.hasAttribute("data-antgo-affix-track"));
  const fixed = (track ? [...track.children] : children).filter((node) =>
    node.hasAttribute("data-antgo-affix-fixed"),
  );
  const placeholders = children.filter((node) => node.hasAttribute("data-antgo-affix-placeholder"));
  if (
    (track && (!(track instanceof HTMLDivElement) || track.children.length !== 1)) ||
    fixed.length !== 1 ||
    !(fixed[0] instanceof HTMLDivElement) ||
    fixed[0].id !== `${root.id}-fixed` ||
    placeholders.length > 1 ||
    children.length !== 1 + placeholders.length ||
    placeholders.some(
      (node) => !(node instanceof HTMLDivElement) || node.getAttribute("aria-hidden") !== "true",
    )
  )
    throw Error("affix: invalid fixed/placeholder ownership");
  if (config.offsetTop !== undefined && !Number.isFinite(config.offsetTop))
    throw Error("affix: offsetTop must be finite");
  if (config.offsetBottom !== undefined && !Number.isFinite(config.offsetBottom))
    throw Error("affix: offsetBottom must be finite");
  readOffsets(config, context);
  validateContainerTarget(config.target);
  validateContainerTarget(
    context.themes.graph.require(root.dataset.antgoTheme ?? "").settings.targetContainer,
  );
  validateDOMEvents(config.events);
  const styles = prepareSemanticStyle(root.id, config.semantics, ["root"]);
  return { config, prefix, fixed: fixed[0], track, styles };
}

function savedGeometry(value: JSONValue | undefined): Geometry | null {
  if (value !== null && !isRecord(value)) throw Error("affix: invalid saved geometry");
  let geometry: Geometry | null = null;
  if (isRecord(value)) {
    const saved = value;
    if (
      typeof saved.width !== "number" ||
      !Number.isFinite(saved.width) ||
      saved.width < 0 ||
      typeof saved.height !== "number" ||
      !Number.isFinite(saved.height) ||
      saved.height < 0 ||
      (saved.top === undefined) === (saved.bottom === undefined)
    )
      throw Error("affix: invalid saved geometry");
    if (saved.top !== undefined) {
      if (typeof saved.top !== "number" || !Number.isFinite(saved.top))
        throw Error("affix: invalid saved top");
      geometry = { width: saved.width, height: saved.height, top: saved.top };
    } else {
      if (typeof saved.bottom !== "number" || !Number.isFinite(saved.bottom))
        throw Error("affix: invalid saved bottom");
      geometry = { width: saved.width, height: saved.height, bottom: saved.bottom };
    }
  }
  return geometry;
}

function savedView(value: JSONValue | undefined): ViewState {
  if (!isRecord(value) || typeof value.affixed !== "boolean")
    throw Error("affix: invalid saved view");
  const geometry = savedGeometry(value.geometry);
  if (value.affixed !== (geometry !== null)) throw Error("affix: inconsistent saved view");
  return { affixed: value.affixed, geometry };
}
function savedSizes(value: JSONValue | undefined): (string | null)[] {
  if (!Array.isArray(value) || value.length === 0) throw Error("affix: invalid resize baseline");
  return value.map((size) => {
    if (size === null) return null;
    if (typeof size !== "string") throw Error("affix: invalid resize size");
    const parts: unknown = JSON.parse(size);
    if (
      !Array.isArray(parts) ||
      parts.length !== 4 ||
      parts.some(
        (n, index) =>
          !(index >= 2 && n === null) &&
          (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0),
      )
    )
      throw Error("affix: invalid resize dimensions");
    return size;
  });
}
function snapshot(value: JSONValue | undefined): Snapshot {
  if (
    !isRecord(value) ||
    typeof value.zeroRuntime !== "boolean" ||
    typeof value.preparing !== "boolean" ||
    typeof value.renderPending !== "boolean" ||
    typeof value.effectsPending !== "boolean" ||
    !Array.isArray(value.work) ||
    value.work.length > 4
  )
    throw Error("affix: invalid snapshot");
  const view = savedView(value),
    effectView = savedView(value.effectView),
    pendingGeometry = savedGeometry(value.pendingGeometry);
  if (!value.renderPending && pendingGeometry !== null)
    throw Error("affix: inconsistent pending paint");
  if (!value.effectsPending && JSON.stringify(view) !== JSON.stringify(effectView))
    throw Error("affix: inconsistent effect view");
  const work: Work[] = [],
    seen = new Set<string>();
  for (const entry of value.work) {
    if (
      !isRecord(entry) ||
      !["paint", "effect"].includes(String(entry.generation)) ||
      !["update", "lazy"].includes(String(entry.kind)) ||
      (!value.effectsPending && entry.generation === "effect")
    )
      throw Error("affix: invalid queued work");
    const key = `${String(entry.generation)}:${String(entry.kind)}`;
    if (seen.has(key)) throw Error("affix: duplicate queued work");
    seen.add(key);
    work.push({
      generation: entry.generation as Work["generation"],
      kind: entry.kind as Work["kind"],
    });
  }
  return {
    ...view,
    zeroRuntime: value.zeroRuntime,
    preparing: value.preparing,
    renderPending: value.renderPending,
    pendingGeometry,
    effectsPending: value.effectsPending,
    effectView,
    resizeSizes: savedSizes(value.resizeSizes),
    work,
  };
}

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) {
    delete root.dataset.antgoAffixPreserved;
    return;
  }
  root.dataset.antgoAffixPreserved = JSON.stringify(snapshot(previous));
};

function targetRect(target: Exclude<Target, null>): { top: number; bottom: number } {
  if (target === window) return { top: 0, bottom: window.innerHeight };
  return (target as HTMLElement).getBoundingClientRect();
}
function fixedOffsets(
  config: AffixConfig,
  outer: DOMRect,
  target: { top: number; bottom: number },
) {
  let offsetTop = config.offsetTop;
  if (offsetTop === undefined && config.offsetBottom === undefined) offsetTop = 0;
  let top: number | undefined;
  let bottom: number | undefined;
  if (offsetTop !== undefined && Math.round(target.top) > Math.round(outer.top) - offsetTop)
    top = offsetTop + target.top;
  if (
    config.offsetBottom !== undefined &&
    Math.round(target.bottom) < Math.round(outer.bottom) + config.offsetBottom
  )
    bottom = config.offsetBottom + window.innerHeight - target.bottom;
  return { top, bottom };
}
// Keep the outer box in normal flow for getBoundingClientRect and callbacks.
// Only the inner track follows the compositor, including before the first RAF
// and on the frame that crosses back out of the fixed range.
function stickyCSS(
  root: HTMLElement,
  config: AffixConfig,
  container: HTMLElement,
  travel: number,
): string {
  if (!CSS.supports("position", "sticky") || container.scrollWidth > container.clientWidth)
    return "";
  for (let node: HTMLElement | null = root; node && node !== container; node = node.parentElement) {
    const css = getComputedStyle(node);
    if (
      css.overflowY !== "visible" ||
      css.transform !== "none" ||
      css.position === "fixed" ||
      css.writingMode !== "horizontal-tb"
    )
      return "";
    if (
      node === root &&
      (!["block", "flow-root"].includes(css.display) ||
        !["static", "relative"].includes(css.position))
    )
      return "";
  }
  const viewport = container === document.documentElement;
  const css = getComputedStyle(container);
  if (!viewport && !["auto", "scroll", "hidden"].includes(css.overflowY)) return "";
  const top = config.offsetBottom === undefined;
  const offset = config.offsetTop ?? config.offsetBottom ?? 0;
  if (offset < 0 || offset + root.offsetHeight > container.clientHeight) return "";
  let inset = offset;
  if (!viewport) {
    inset -= Number.parseFloat(top ? css.borderTopWidth : css.borderBottomWidth);
    inset -= Number.parseFloat(top ? css.paddingTop : css.paddingBottom);
  }
  const selector = `[id="${quote(root.id)}"]`;
  const edge = top ? "top" : "bottom";
  const opposite = top ? "bottom" : "top";
  const spacer = top ? "after" : "before";
  // A sticky box normally stops at its parent's edge. Give it the full
  // scroll range, balancing the margin inside this formatting context so
  // neither the following content nor the scroll extent moves.
  return (
    `${selector}:not([hidden]){display:flow-root;position:relative}` +
    `${selector}::${spacer}{content:"";display:block;margin-${edge}:${travel}px}` +
    `${selector}>[data-antgo-affix-track]{position:sticky;${edge}:${inset}px;margin-${opposite}:-${travel}px}`
  );
}

function geometryCSS(
  id: string,
  geometry: Geometry | null,
  variablePrefix: string,
  track: boolean,
  sticky: string,
): string {
  if (!geometry) return sticky || emptyGeometry;
  const root = `[id="${quote(id)}"]`;
  const parent = track ? `${root}>[data-antgo-affix-track]` : root;
  let edge: string;
  if (sticky) edge = "top:0;";
  else if (geometry.top !== undefined) edge = `top:${geometry.top}px;`;
  else edge = `bottom:${geometry.bottom}px;`;
  const size = `width:${geometry.width}px;height:${geometry.height}px;`;
  const aliasTokens = [
    ["antgo-affix-native-font-family", "font-family"],
    ["antgo-affix-native-font-size", "font-size"],
    ["antgo-affix-native-z-index-popup", "affix-z-index-popup"],
  ] as const;
  const aliases = aliasTokens
    .map(
      ([alias, source]) =>
        `${CSS.escape(variable(variablePrefix, alias))}:var(${CSS.escape(variable(variablePrefix, source))});`,
    )
    .join("");
  // The transform makes this track the fixed containing block. Its measured
  // height replaces the space otherwise provided by the in-flow placeholder.
  const anchor = sticky
    ? `${parent}{transform:translateZ(0);height:${geometry.height}px;z-index:var(${CSS.escape(variable(variablePrefix, "affix-z-index-popup"))})}`
    : "";
  return (
    sticky +
    anchor +
    `${parent}>[data-antgo-affix-fixed]{position:fixed;${edge}${size}${aliases}}` +
    `${root}>[data-antgo-affix-placeholder]{${sticky ? "position:absolute;top:0;left:0;" : ""}${size}}`
  );
}

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, prefix, fixed, track, styles } = read(root, context);
    owner.cleanup(styles.mount(root));
    const projected = root.dataset.antgoAffixPreserved;
    const preserved = projected === undefined ? undefined : snapshot(JSON.parse(projected));
    delete root.dataset.antgoAffixPreserved;
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    let zeroRuntime = preserved?.zeroRuntime ?? scope().result.effective.zeroRuntime ?? false;
    let affixed = preserved?.affixed ?? false,
      geometry = preserved?.geometry ?? null,
      preparing = preserved?.preparing ?? false;
    let hash = config.hashClass;
    let renderPending = false,
      pendingGeometry: Geometry | null = null,
      effectsPending = false;
    let epoch = 0,
      order = 0;
    const generations = new Set<Generation>();
    const createGeneration = (view: ViewState): Generation => {
      const generation = {
        view,
        active: true,
        updateFrame: 0,
        lazyFrame: 0,
        updateOrder: 0,
        lazyOrder: 0,
      };
      generations.add(generation);
      return generation;
    };
    let paintGeneration = createGeneration({ affixed, geometry });
    let effectGeneration = preserved?.effectsPending
      ? createGeneration(preserved.effectView)
      : paintGeneration;
    let currentTarget: Target | undefined,
      currentListener: EventListener | undefined,
      listenerGeneration: Generation | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let placeholder = [...root.children].find((node) =>
      node.hasAttribute("data-antgo-affix-placeholder"),
    ) as HTMLDivElement | undefined;
    const style = ownMutableStyle(root, "affix-geometry", emptyGeometry);
    owner.cleanup(style.dispose);
    let sticky = "";
    let scrollport: HTMLElement | null = null;
    let travel = 0,
      portHeight = 0;
    const writeGeometry = () =>
      style.write(geometryCSS(root.id, geometry, scope().namespace.prefix, !!track, sticky));
    const updateTrack = () => {
      if (!track) return;
      travel = scrollport?.scrollHeight ?? 0;
      portHeight = scrollport?.clientHeight ?? 0;
      const next = scrollport ? stickyCSS(root, config, scrollport, travel) : "";
      if (next === sticky) return;
      sticky = next;
      writeGeometry();
    };
    const guard = (action: () => void) => {
      if (owner.signal.aborted) return;
      try {
        action();
      } catch (error) {
        context.report(error);
      }
    };
    const refreshRange = () => {
      if (
        scrollport &&
        (scrollport.scrollHeight !== travel || scrollport.clientHeight !== portHeight)
      )
        updateTrack();
    };
    // An element can gain content and jump to its new end in a single RAF,
    // before scroll dispatch. The viewport already reports document resizes.
    const contentChanges = track ? new MutationObserver(() => guard(refreshRange)) : undefined;
    owner.cleanup(() => contentChanges?.disconnect());
    const cancelGeneration = (generation: Generation) => {
      cancelAnimationFrame(generation.updateFrame);
      cancelAnimationFrame(generation.lazyFrame);
      generation.updateFrame = 0;
      generation.lazyFrame = 0;
    };
    const cancelFrames = () => {
      for (const generation of generations) cancelGeneration(generation);
    };
    const target = () => resolveContainerTarget(config.target ?? scope().settings.targetContainer);
    const unlisten = () => {
      if (currentListener)
        for (const name of triggerEvents) currentTarget?.removeEventListener(name, currentListener);
    };
    const synchronizeTarget = (generation = effectGeneration) => {
      const next = target();
      if (next === currentTarget && generation === listenerGeneration) return false;
      if (track && next !== currentTarget) {
        if (scrollport) resize.unobserve(scrollport);
        contentChanges?.disconnect();
        const container = next instanceof Window ? document.documentElement : next;
        scrollport = container !== root && container?.contains(root) ? container : null;
        if (scrollport) {
          resize.observe(scrollport);
          if (scrollport !== document.documentElement)
            contentChanges?.observe(scrollport, { childList: true, subtree: true });
        }
        updateTrack();
      }
      unlisten();
      currentTarget = next;
      listenerGeneration = generation;
      currentListener = (event) => {
        if (event.type === "scroll" && scrollport) guard(refreshRange);
        queueLazy(generation);
      };
      for (const name of triggerEvents)
        currentTarget?.addEventListener(name, currentListener, { signal: owner.signal });
      return true;
    };
    owner.cleanup(unlisten);
    const classes = () => {
      fixed.className = affixed
        ? [config.rootClass, hash, prefix, scope().namespace.key].filter(Boolean).join(" ")
        : "";
    };
    const paint = () => {
      writeGeometry();
      if (geometry) {
        if (!placeholder) {
          placeholder = document.createElement("div");
          placeholder.dataset.antgoAffixPlaceholder = "";
          placeholder.setAttribute("aria-hidden", "true");
          root.insertBefore(placeholder, track ?? fixed);
        }
      } else {
        placeholder?.remove();
        placeholder = undefined;
      }
      classes();
    };
    const updateTheme = () => {
      const theme = scope();
      hash = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!zeroRuntime) activateAffixStyle(prefix, hash, theme.namespace.prefix, context);
      if (geometry) writeGeometry();
      classes();
    };
    const renderer = new MessageChannel();
    const cancelTasks = () => {
      epoch++;
      renderPending = false;
      pendingGeometry = null;
      effectsPending = false;
    };
    const queueEffects = () => {
      if (effectsPending) return;
      effectsPending = true;
      renderer.port2.postMessage({ epoch, kind: "effects" });
    };
    const queuePaint = (next: Geometry | null) => {
      pendingGeometry = next;
      if (renderPending) return;
      renderPending = true;
      renderer.port2.postMessage({ epoch, kind: "paint" });
    };
    // DOM commit and passive cleanup are distinct tasks. Already queued RAFs keep
    // the immutable view of the render/effect that created them, even after paint.
    renderer.port1.onmessage = (message: MessageEvent<unknown>) =>
      guard(() => {
        if (!isRecord(message.data) || message.data.epoch !== epoch) return;
        if (message.data.kind === "paint") {
          if (!renderPending) return;
          renderPending = false;
          const next = pendingGeometry;
          pendingGeometry = null;
          if (next === geometry) return;
          geometry = next;
          affixed = next !== null;
          paintGeneration = createGeneration({ affixed, geometry });
          paint();
          queueEffects();
        } else if (message.data.kind === "effects") {
          if (!effectsPending) return;
          effectsPending = false;
          const previous = effectGeneration;
          effectGeneration = paintGeneration;
          if (previous !== effectGeneration) {
            cancelGeneration(previous);
            previous.active = false;
            generations.delete(previous);
          }
          synchronizeTarget(effectGeneration);
        } else throw Error("affix: invalid layout task");
      });
    owner.cleanup(() => {
      cancelTasks();
      renderer.port1.close();
      renderer.port2.close();
      cancelFrames();
      for (const generation of generations) generation.active = false;
      if (timer !== undefined) clearTimeout(timer);
      placeholder?.remove();
      fixed.className = "";
    });
    const measure = (generation: Generation) => {
      if (!preparing || !generation.active) return;
      const node = target();
      if (!node) return;
      const outer = root.getBoundingClientRect();
      if (outer.top === 0 && outer.left === 0 && outer.width === 0 && outer.height === 0) return;
      const { top, bottom } = fixedOffsets(config, outer, targetRect(node));
      let next: Geometry | null = null;
      if (top !== undefined) next = { top, width: outer.width, height: outer.height };
      else if (bottom !== undefined) next = { bottom, width: outer.width, height: outer.height };
      const nextAffixed = next !== null;
      preparing = false;
      queuePaint(next);
      if (generation.view.affixed !== nextAffixed && config.onChange)
        context.events.emit(root, "affix.change", config.onChange, { affixed: nextAffixed });
    };
    const prepareMeasure = (generation: Generation) => {
      preparing = true;
      measure(generation);
    };
    const queueUpdate = (generation = paintGeneration) => {
      if (owner.signal.aborted || !generation.active || generation.updateFrame) return;
      generation.updateOrder = ++order;
      generation.updateFrame = requestAnimationFrame(() => {
        generation.updateFrame = 0;
        guard(() => {
          if (!synchronizeTarget()) updateTrack();
          prepareMeasure(generation);
        });
      });
    };
    const queueLazy = (generation: Generation) => {
      if (owner.signal.aborted || !generation.active || generation.lazyFrame) return;
      generation.lazyOrder = ++order;
      generation.lazyFrame = requestAnimationFrame(() => {
        generation.lazyFrame = 0;
        guard(() => {
          synchronizeTarget();
          if (generation.view.geometry) {
            const node = target();
            if (node) {
              const offsets = fixedOffsets(config, root.getBoundingClientRect(), targetRect(node));
              if (
                (offsets.top !== undefined && generation.view.geometry.top === offsets.top) ||
                (offsets.bottom !== undefined && generation.view.geometry.bottom === offsets.bottom)
              )
                return;
            }
          }
          prepareMeasure(generation);
        });
      });
    };
    const capture = (): Snapshot => {
      const pending: { order: number; work: Work }[] = [];
      for (const generation of [
        paintGeneration,
        ...(effectGeneration === paintGeneration ? [] : [effectGeneration]),
      ]) {
        const name = generation === paintGeneration ? "paint" : "effect";
        if (generation.updateFrame)
          pending.push({
            order: generation.updateOrder,
            work: { generation: name, kind: "update" },
          });
        if (generation.lazyFrame)
          pending.push({ order: generation.lazyOrder, work: { generation: name, kind: "lazy" } });
      }
      pending.sort((a, b) => a.order - b.order);
      return {
        zeroRuntime,
        affixed,
        geometry,
        preparing,
        renderPending,
        pendingGeometry,
        effectsPending,
        effectView: effectGeneration.view,
        resizeSizes: [root, ...fixed.children].map((node) => sizes.get(node) ?? null),
        work: pending.map((entry) => entry.work),
      };
    };
    const restore = (saved: Snapshot, remeasure: boolean) => {
      cancelFrames();
      cancelTasks();
      for (const generation of generations) generation.active = false;
      generations.clear();
      zeroRuntime = saved.zeroRuntime;
      affixed = saved.affixed;
      geometry = saved.geometry;
      preparing = saved.preparing;
      paintGeneration = createGeneration({ affixed, geometry });
      effectGeneration = saved.effectsPending
        ? createGeneration(saved.effectView)
        : paintGeneration;
      updateTheme();
      paint();
      restoreSizes(saved);
      synchronizeTarget();
      // A previous effects task was queued before any next paint. Preserve that
      // task ordering together with pending RAF ordering during rollback.
      if (saved.effectsPending) queueEffects();
      if (saved.renderPending) queuePaint(saved.pendingGeometry);
      for (const work of saved.work) {
        const generation = work.generation === "paint" ? paintGeneration : effectGeneration;
        if (work.kind === "update") queueUpdate(generation);
        else queueLazy(generation);
      }
      if (remeasure) queueUpdate(paintGeneration);
    };
    owner.cleanup(
      context.events.registerAffix(root, () => {
        const generation = paintGeneration,
          before = generation.updateFrame;
        queueUpdate(generation);
        const scheduled = generation.updateFrame;
        return () => {
          if (!before && generation.updateFrame === scheduled) {
            cancelAnimationFrame(scheduled);
            generation.updateFrame = 0;
          }
        };
      }),
    );
    mountDOMEvents(root, config.events, context, owner.signal);
    const sizes = new Map<Element, string>();
    const restoreSizes = (saved: Snapshot) => {
      sizes.clear();
      for (const [index, node] of [root, ...fixed.children].entries()) {
        const size = saved.resizeSizes[index];
        if (size !== undefined && size !== null) sizes.set(node, size);
      }
    };
    // A rollback remounts observers on the original DOM. Their initial delivery
    // must retain the old size baseline, so pending paint is not measured twice.
    if (preserved) restoreSizes(preserved);
    const resize = new ResizeObserver((entries) =>
      guard(() => {
        for (const entry of entries) {
          if (entry.target === scrollport) {
            updateTrack();
            continue;
          }
          const node = entry.target,
            rect = node.getBoundingClientRect();
          const native = node as HTMLElement;
          const size = JSON.stringify([
            Math.floor(rect.width),
            Math.floor(rect.height),
            native.offsetWidth,
            native.offsetHeight,
          ]);
          if (sizes.get(node) === size) continue;
          sizes.set(node, size);
          const generation = paintGeneration;
          // The upstream observer delays the callback by a microtask and filters on
          // floored bounding/offset sizes, rather than forcing on every subpixel RO.
          queueMicrotask(() => guard(() => queueUpdate(generation)));
        }
      }),
    );
    resize.observe(root);
    const children = new Set<Element>();
    const observeChildren = () => {
      const next = new Set(fixed.children);
      for (const child of children)
        if (!next.has(child)) {
          resize.unobserve(child);
          children.delete(child);
          sizes.delete(child);
        }
      for (const child of next)
        if (!children.has(child)) {
          children.add(child);
          resize.observe(child);
        }
    };
    owner.cleanup(() => resize.disconnect());
    const mutation = new MutationObserver(() => guard(observeChildren));
    mutation.observe(fixed, { childList: true });
    owner.cleanup(() => mutation.disconnect());
    observeChildren();
    const update = () => {
      updateTheme();
      synchronizeTarget();
      queueUpdate(paintGeneration);
    };
    if (config.offsetTopBinding || config.offsetBottomBinding)
      owner.cleanup(
        context.models.subscribe(() => {
          const { offsetTop, offsetBottom } = config;
          readOffsets(config, context);
          if (config.offsetTop !== offsetTop || config.offsetBottom !== offsetBottom) {
            updateTrack();
            queueUpdate(paintGeneration);
          }
        }, [config.offsetTopBinding, config.offsetBottomBinding]),
      );
    context.themes.observe(root, () => guard(update), {
      signal: owner.signal,
      tokens: ["zIndexPopupBase"],
    });
    updateTheme();
    paint();
    synchronizeTarget();
    if (preserved) {
      if (preserved.effectsPending) queueEffects();
      if (preserved.renderPending) queuePaint(preserved.pendingGeometry);
      for (const work of preserved.work) {
        const generation = work.generation === "paint" ? paintGeneration : effectGeneration;
        if (work.kind === "update") queueUpdate(generation);
        else queueLazy(generation);
      }
    }
    queueUpdate(paintGeneration);
    timer = setTimeout(() => {
      timer = undefined;
      guard(() => {
        if (synchronizeTarget()) queueUpdate(paintGeneration);
      });
    });
    return {
      update,
      snapshot: capture,
      restore: (value) => restore(snapshot(value), true),
      native: { snapshot: capture, restore: (value) => restore(snapshot(value), false) },
      afterMount: () => {
        if (synchronizeTarget()) queueUpdate(paintGeneration);
      },
    };
  });
