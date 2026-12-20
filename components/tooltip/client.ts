import { checkpointEscapes, ownEscape } from "../../internal/browser/floating/escape";
import { measureAlign, watchPopupScroll } from "../../internal/browser/floating/measure";
import { nativePlacements } from "../../internal/browser/floating/placements";
import type { TooltipConfig } from "../../internal/browser/generated/protocol";
import {
  type JSONValue,
  parseTooltipConfig,
  parseTooltipUniqueProviderConfig,
  type TooltipAlign,
  type ValueBinding,
} from "../../internal/browser/generated/protocol";
import { cssMetadata } from "../../internal/browser/generated/theme-css";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
  type TreeChange,
} from "../../internal/browser/runtime/lifecycle";
import {
  createAsyncContent,
  validateAsyncContent,
} from "../../internal/browser/shared/async-content";
import { setButtonLoading } from "../../internal/browser/shared/button-loading";
import { computedValue } from "../../internal/browser/shared/computed";
import { componentPrefix, validPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, captureSelections, restoreFocus } from "../../internal/browser/shared/focus";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { findDOMID } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
  semanticCSS,
} from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { ownSharedStyle, prefixCSS } from "../../internal/browser/shared/shared-styles";
import { observeTooltipGate, tooltipGateEnabled } from "../../internal/browser/shared/tooltip-gate";
import {
  destroyTooltipParentContent,
  notifyTooltipParentChange,
  observeTooltipParent,
  paintTooltipParentContent,
  prepareTooltipParentContent,
  readTooltipParent,
  tooltipParentHasTitle,
  tooltipParentText,
} from "../../internal/browser/shared/tooltip-parent";
import { registerZIndex, resolveZIndex } from "../../internal/browser/shared/z-index";
import { cssValue } from "../../internal/browser/theme/css";
import { variable } from "../../internal/browser/theme/namespace";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import popoverRules from "../../internal/schema/popoverstyles/rules.json";
import arrowRules from "../../internal/schema/popupstyles/arrow.json";
import rules from "../../internal/schema/tooltipstyles/rules.json";
import { attachPopconfirm } from "../popconfirm/confirm";
import { UniqueGroup, type UniqueRequest, validRequest } from "./unique";

function overlayText(context: ComponentContext, binding: ValueBinding): string {
  const { codec, value } = context.models.source(binding);
  if (codec.kind !== "string" || codec.nullable || typeof value !== "string")
    throw Error("popover: slot binding needs a present non-null string");
  return value;
}
const family = (p: TooltipConfig) => p.kind ?? "tooltip";
const domain = (p: TooltipConfig) => (family(p) === "popover" ? "Popover" : "Tooltip");
const familyParts = (p: TooltipConfig) =>
  family(p) === "popover"
    ? [
        "root",
        "container",
        "arrow",
        "trigger",
        "title",
        "content",
        ...(p.popconfirm ? ["confirmTitle", "confirmContent", "confirmIcon"] : []),
      ]
    : ["root", "container", "arrow", "trigger"];
const structural = (p: TooltipConfig) =>
  (family(p) === "popover" ? popoverRules : rules).parts +
  arrowRules.parts.replaceAll("__DOMAIN__", family(p));
const styleIdentity = (p: TooltipConfig) =>
  `antgo-${family(p)}-style-${sha256(new TextEncoder().encode(`${p.prefix}\0${p.antPrefix.replaceAll(".", "")}`))}`;

type RetainedPortal = {
  node: HTMLElement;
  body: HTMLElement;
  holder: HTMLElement | undefined;
  back: HTMLElement | undefined;
  arrow: HTMLElement | undefined;
};
const retired = new WeakMap<
  HTMLElement,
  {
    token: string;
    data: JSONValue;
    owned: Map<string, InstanceSnapshot>;
    portal: RetainedPortal | undefined;
  }
>();
type Transfer = {
  geometryCSS: string;
  popupSelector: string;
  backgroundSelector: string;
  owned: Map<string, InstanceSnapshot>;
  node: HTMLElement;
  body: HTMLElement;
  holder: HTMLElement;
  back: HTMLElement | undefined;
};
type PopupClick = {
  controller: AbortController;
  event: Event | undefined;
  data: JSONValue | undefined;
};
const uniques = new WeakMap<object, Map<string, UniqueGroup<Transfer>>>();
const popupNodes = new WeakSet<HTMLElement>();
const resetProviders = new WeakSet<HTMLElement>();
const preparedOpen = new WeakMap<HTMLElement, boolean>();
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (root.hasAttribute("data-antgo-tooltip-provider")) {
    if (previous !== undefined && !preserve) resetProviders.add(root);
    else resetProviders.delete(root);
    return;
  }
  const c = parseTooltipConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  preparedOpen.delete(root);
  if (
    preserve &&
    isRecord(previous) &&
    typeof previous.memberInstance === "string" &&
    previous.memberInstance
  )
    root.dataset.antgoInstance = previous.memberInstance;
  else if (!preserve && previous !== undefined) delete root.dataset.antgoInstance;
  if (preserve && !c.controlled && isRecord(previous) && typeof previous.desired === "boolean")
    preparedOpen.set(root, previous.desired);
}
function createUniqueGroup(events: ComponentContext["events"]): UniqueGroup<Transfer> {
  return new UniqueGroup<Transfer>(
    (dispose) => events.afterCommit(dispose),
    (undo) => events.onRollback(undo),
  );
}
function uniqueGroup(context: ComponentContext, key: string): UniqueGroup<Transfer> {
  let groups = uniques.get(context.events);
  if (!groups) {
    groups = new Map();
    uniques.set(context.events, groups);
  }
  let group = groups.get(key);
  if (!group) {
    group = createUniqueGroup(context.events);
    groups.set(key, group);
  }
  return group;
}
function readProvider(root: HTMLElement): string {
  const c = parseTooltipUniqueProviderConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLTemplateElement) ||
    !c.group ||
    root.dataset.antgoTooltipProvider !== c.group ||
    root.id !== `antgo-tooltip-provider-${sha256(new TextEncoder().encode(c.group))}` ||
    root.content.childNodes.length
  )
    throw Error("tooltip: invalid Unique Provider");
  return c.group;
}
const mountProvider: Mount = (root, context) =>
  lifecycle((owner) => {
    const group = uniqueGroup(context, readProvider(root));
    owner.cleanup(group.bindProvider(root, () => !owner.signal.aborted));
    if (resetProviders.has(root)) {
      resetProviders.delete(root);
      context.events.onRollback(group.checkpoint());
      group.reset();
    }
    let ready = false;
    return {
      update: () => {},
      snapshot: () => group.snapshot(),
      restore: (value) => group.restore(value),
      restoreOwned: (saved) => group.restoreOwned(saved),
      afterMount: () => {
        if (!ready) {
          ready = true;
          group.resume();
        }
      },
    };
  });
const presets = [
  "blue",
  "purple",
  "cyan",
  "green",
  "magenta",
  "pink",
  "red",
  "orange",
  "yellow",
  "volcano",
  "geekblue",
  "lime",
  "gold",
];
function read(root: HTMLElement, context: ComponentContext) {
  const c = parseTooltipConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  validateAsyncContent(c.contentSource);
  if (
    !(root instanceof HTMLTemplateElement) ||
    root.dataset.antgoTooltipSource !== root.id ||
    componentPrefix(root) !== c.prefix ||
    root.dataset.antgoComponent !== family(c) ||
    (family(c) === "popover") !== (c.overlay !== undefined) ||
    !validPrefix(c.antPrefix) ||
    (c.popconfirm !== undefined && (family(c) !== "popover" || !!c.unique || c.disabled)) ||
    c.semantics.length !== 2 ||
    !c.semantics.some((s) => s.key === "open") ||
    !c.semantics.some((s) => s.key === "closed")
  )
    throw Error("tooltip: invalid owner");
  const trigger = root.previousElementSibling;
  if (
    !(trigger instanceof HTMLElement) ||
    trigger.id !== c.triggerId ||
    trigger.dataset.antgoTooltipTrigger !== root.id
  )
    throw Error("tooltip: missing forwarded trigger");
  if (
    ![
      "top",
      "bottom",
      "left",
      "right",
      "topLeft",
      "topRight",
      "bottomLeft",
      "bottomRight",
      "leftTop",
      "leftBottom",
      "rightTop",
      "rightBottom",
    ].includes(c.placement) ||
    c.triggers.some((t) => !["hover", "click", "focus", "contextMenu", "touch"].includes(t))
  )
    throw Error("tooltip: invalid actions or placement");
  for (const a of [c.align, ...Object.values(c.placements)]) {
    if (a.points && (a.points.length !== 2 || a.points.some((p) => !/^([tbc][lrc])$/.test(p))))
      throw Error("tooltip: invalid align points");
    for (const v of [a.offset, a.targetOffset])
      if (
        v &&
        (v.length !== 2 ||
          v.some(
            (n) =>
              !["number", "string"].includes(typeof n) || !Number.isFinite(parseFloat(String(n))),
          ))
      )
        throw Error("tooltip: invalid offset");
    for (const v of [a.adjustX, a.adjustY, a.shiftX, a.shiftY])
      if (v !== undefined && typeof v !== "number" && typeof v !== "boolean")
        throw Error("tooltip: invalid shift");
  }
  validatePreparedContent(root.content);
  validateDOMEvents(c.events);
  if (c.binding) context.models.read(c.binding, "boolean");
  if (c.arrowWhen) context.models.condition(c.arrowWhen);
  if (c.pointAtCenterWhen) context.models.condition(c.pointAtCenterWhen);
  if (c.titleBinding) context.models.read(c.titleBinding, "string");
  if (c.overlay) {
    for (const b of [c.overlay.titleBinding, c.overlay.contentBinding])
      if (b) overlayText(context, b);
  }
  if (![c.enterDelay, c.leaveDelay, c.zIndex ?? 0].every(Number.isFinite))
    throw Error("tooltip: invalid numeric value");
  return {
    c,
    trigger,
    source: root,
    css: semanticCSS(root.id, c.semantics, familyParts(c), { ownedParts: true }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  if (root.hasAttribute("data-antgo-tooltip-provider")) readProvider(root);
  else read(root, context);
};
export const mount: Mount = (root, context) =>
  root.hasAttribute("data-antgo-tooltip-provider")
    ? mountProvider(root, context)
    : mountMember(root, context);
const mountMember: Mount = (root, context) =>
  lifecycle((owner) => {
    let leased = false;
    let leasedHasTitle = false;
    let leasedParent = false;
    let leaseOwner: HTMLElement | undefined;
    const deferred: (() => void)[] = [];
    const presentationCleanup = (cleanup: () => void) => () => {
      if (leased) deferred.push(cleanup);
      else cleanup();
    };
    const releaseLease = () => {
      leased = false;
      leasedParent = false;
      leaseOwner = undefined;
      const errors: unknown[] = [];
      for (const cleanup of deferred.splice(0)) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length)
        throw new AggregateError(errors, "tooltip: retained presentation cleanup failed");
    };
    const { c, trigger, source, css } = read(root, context),
      ant = c.antPrefix.replaceAll(".", "");
    const loadContent = createAsyncContent(root, context, owner.signal);
    // A retained Provider presentation does not retain the departed component's
    // CSS-variable registration. Other live consumers can still supply it.
    owner.cleanup(context.themes.registerComponentVariables(root, domain(c), c.prefix));
    let nested = false;
    for (let parent = root.parentElement; parent; parent = parent.parentElement)
      if (popupNodes.has(parent)) nested = true;
    let group: UniqueGroup<Transfer> | undefined;
    if (c.unique && !nested) group = uniqueGroup(context, c.unique);
    if (group) root.dataset.antgoInstance ??= crypto.randomUUID();
    const memberInstance = () => root.dataset.antgoInstance ?? "";
    const styleOwner = document.createElement("template");
    root.dataset.antgoTooltipStyleKey ??= crypto.randomUUID();
    const popupKey = root.dataset.antgoTooltipStyleKey;
    styleOwner.id = `${root.id}:presentation:${popupKey}`;
    let stopRootRules: (() => void) | undefined;
    const useRuntimeRules = (p: TooltipConfig, theme: string) =>
      family(p) === "popover" ||
      !context.themes.graph.records.get(theme)?.result.effective.zeroRuntime;
    const rootRules = () => {
      if (useRuntimeRules(c, root.dataset.antgoTheme ?? "")) {
        stopRootRules ??= ownSharedStyle(
          root,
          styleIdentity(c),
          prefixCSS(structural(c), c.prefix, "", ant),
        );
      } else {
        stopRootRules?.();
        stopRootRules = undefined;
      }
    };
    rootRules();
    owner.cleanup(presentationCleanup(() => stopRootRules?.()));
    owner.cleanup(ownSemanticStyle(root, css));

    const popupSemanticCSS = (states: typeof c.semantics, ownerWeight = 1) => {
      if (c.popconfirm) ownerWeight = 8;
      let css = semanticCSS(styleOwner.id, states, familyParts(c), {
        ownedParts: true,
        ownerWeight,
      });
      if (c.unique) {
        const backgrounds = states.map((v) => {
          const style = v.styles.find((s) => s.part === "container");
          return { key: v.key, classNames: {}, styles: style ? [{ ...style, part: "root" }] : [] };
        });
        css += semanticCSS(`${styleOwner.id}-unique-body`, backgrounds, ["root"], { ownerWeight });
      }
      return css;
    };
    mountDOMEvents(trigger, c.events, context, owner.signal);
    context.events.devWarning(root, c.warnings);
    const geometrySelector = (part: "popup" | "unique", key: string) => {
      const owner = `[data-antgo-tooltip-${part}="${quote(root.id)}"]`,
        instance = `[data-antgo-tooltip-style-key="${quote(key)}"]`;
      // A shared popup can change prefix on handoff. Ordinary popups keep
      // their class, so the browser can limit invalidation to those elements.
      if (part === "popup" && !c.unique)
        return `.${CSS.escape(c.prefix)}:where(${owner})${instance}`;
      return owner + instance;
    };
    const selector = geometrySelector("popup", popupKey),
      backgroundSelector = geometrySelector("unique", popupKey),
      arrowSelector = `${selector}>[data-antgo-semantic-part="arrow"]`;
    let geometryCSS = `${selector}{left:-1000vw;top:-1000vh;right:auto;bottom:auto}`;
    let geometry = ownMutableStyle(styleOwner, "tooltip-align", geometryCSS);
    owner.cleanup(presentationCleanup(() => geometry.dispose()));
    let presentation: UniqueRequest | undefined;
    // Immutable request props describe the popup only. Trigger bindings/actions
    // continue to read the live component and the single Models store.
    const popupProps = () => presentation?.props ?? c;
    const layer = (props = popupProps()) => {
      const scope = context.themes.graph.require(
          popup?.dataset.antgoTheme ?? root.dataset.antgoTheme ?? "",
        ),
        base = scope.result.token.zIndexPopupBase;
      if (typeof base !== "number") throw Error("tooltip: invalid z-index base");
      return resolveZIndex(root, "Tooltip", base, props.zIndex);
    };
    owner.cleanup(registerZIndex(trigger, () => layer(c).context));
    let popupLayerRelease: (() => void) | undefined;
    owner.cleanup(() => popupLayerRelease?.());
    const tooltipVariables =
      family(c) === "popover"
        ? ownMutableStyle(
            styleOwner,
            "popover-tooltip-variables",
            "/* Popover Tooltip variables */",
          )
        : undefined;
    owner.cleanup(() => tooltipVariables?.dispose());
    const writeTooltipVariables = () => {
      if (!tooltipVariables) return;
      if (!popup) {
        tooltipVariables.write("/* Popover Tooltip variables */");
        return;
      }
      const record = context.themes.graph.require(popup.dataset.antgoTheme ?? ""),
        metadata = cssMetadata.components.Tooltip,
        token = record.result.components.Tooltip;
      if (!metadata || !token) throw Error("popover: missing Tooltip variable domain");
      const declarations = metadata.variables
        .map((entry) => {
          const value = token[entry.name];
          if (
            (typeof value !== "string" && typeof value !== "number") ||
            (typeof value === "number" && !Number.isFinite(value))
          )
            throw Error(`popover: invalid Tooltip token ${entry.name}`);
          const text = typeof value === "number" && !entry.unitless ? `${value}px` : String(value),
            name = CSS.escape(
              variable(record.namespace.prefix, entry.css.slice("--ant-".length)),
            ).replaceAll("\\<", "\\3c ");
          return `${name}:${cssValue(text)};${name === entry.css ? "" : `${entry.css}:var(${name});`}`;
        })
        .join("");
      // Native Tooltip把自身变量发布到Popover传入的prefix-css-var载体。
      tooltipVariables.write(
        `${selector}[class~="${quote(`${popupProps().prefix}-css-var`)}"]{${declarations}}`,
      );
    };
    let popupRulesKey = "";
    let popupRulesCleanup = () => {};
    const clearPopupRules = () => {
      const cleanup = popupRulesCleanup;
      popupRulesKey = "";
      popupRulesCleanup = () => {};
      cleanup();
    };
    owner.cleanup(presentationCleanup(clearPopupRules));
    const presentationStyles = ownMutableStyle(
      styleOwner,
      "tooltip-presentation",
      popupSemanticCSS(c.semantics) || "/* tooltip presentation */",
    );
    owner.cleanup(presentationCleanup(presentationStyles.dispose));
    const surfaceCleanups: (() => void)[] = [];
    const clearSurfaces = () => {
      const errors: unknown[] = [];
      for (const cleanup of surfaceCleanups.splice(0)) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, "tooltip: captured theme cleanup failed");
    };
    owner.cleanup(presentationCleanup(clearSurfaces));
    const portalOwner = () => group?.providerRoot ?? root;
    const reparent = () => {
      const portal = holder ?? popup;
      if (portal) {
        unlink?.();
        unlink = linkPortal(portal, portalOwner());
      }
    };
    let desired = preparedOpen.get(root) ?? c.open,
      open = false,
      showing = false,
      ready = false,
      initialized = false,
      busy = false,
      cacheHTML = source.innerHTML,
      cacheText: string | null = null,
      titleSignature = "",
      phase = "",
      fading = false,
      fadeDeadline = 0,
      motionDeadline = 0,
      delayDeadline = 0,
      pending: boolean | null = null;
    let popup: HTMLElement | undefined,
      container: HTMLElement | undefined,
      arrow: HTMLElement | undefined,
      holder: HTMLElement | undefined,
      back: HTMLElement | undefined,
      popupSignals: AbortController | undefined,
      transfer: Transfer | undefined,
      unlink: (() => void) | undefined;
    let confirmation: ReturnType<typeof attachPopconfirm> | undefined;
    let pendingButtonLoading: Map<HTMLElement, boolean> | undefined;
    const setConfirmationLoading = (button: HTMLElement, value: boolean) => {
      if (pendingButtonLoading) pendingButtonLoading.set(button, value);
      else setButtonLoading(button, value);
    };
    let popupClick: PopupClick | undefined;
    const clearPopupClick = () => {
      const previous = popupClick;
      popupClick = undefined;
      if (!previous) return;
      // listener之间也可能执行microtask；正在传播的click由真实bubble完成后解绑。
      if (
        previous.event &&
        previous.event.eventPhase !== Event.NONE &&
        !previous.event.cancelBubble
      )
        return;
      previous.event = undefined;
      previous.data = undefined;
      previous.controller.abort();
    };
    let motionTimer: ReturnType<typeof setTimeout> | undefined,
      fadeTimer: ReturnType<typeof setTimeout> | undefined,
      delayTimer: ReturnType<typeof setTimeout> | undefined,
      frame = 0,
      touched = false;
    let point: [number, number] | undefined;
    let flips: Record<string, boolean> = {};
    const originalOpenClasses = new Set(c.keepOpenClasses);
    const description = (trigger.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .filter((v) => v && v !== c.contentId)
      .join(" ");
    const title = () => {
      const parent = readTooltipParent(root);
      if (parent?.source) return null;
      if (parent && "title" in parent) return tooltipParentText(parent.title);
      if (c.overlay)
        return JSON.stringify({
          title: c.overlay.titleBinding ? overlayText(context, c.overlay.titleBinding) : null,
          content: c.overlay.contentBinding ? overlayText(context, c.overlay.contentBinding) : null,
        });
      return c.titleBinding ? (context.models.read(c.titleBinding, "string") as string) : null;
    };
    if (readTooltipParent(root) || c.titleBinding || c.overlay) cacheText = title();
    const hasTitle = () => {
      if (!tooltipGateEnabled(root)) return false;
      const parent = readTooltipParent(root);
      if (parent && "title" in parent) return tooltipParentHasTitle(parent.title);
      if (c.overlay)
        return (
          (c.overlay.titleBinding
            ? Boolean(overlayText(context, c.overlay.titleBinding))
            : c.overlay.titleRenderable) ||
          (c.overlay.contentBinding
            ? Boolean(overlayText(context, c.overlay.contentBinding))
            : c.overlay.contentRenderable)
        );
      return c.titleBinding ? Boolean(title()) : c.hasTitle;
    };
    const actual = () => {
      const parent = readTooltipParent(root);
      if (parent?.open !== undefined) return !c.disabled && tooltipGateEnabled(root) && parent.open;
      return (
        !c.disabled &&
        tooltipGateEnabled(root) &&
        (c.controlled || family(c) === "popover" || hasTitle()) &&
        (c.binding ? (context.models.read(c.binding, "boolean") as boolean) : desired)
      );
    };
    const displayed = () => (c.unique ? showing : open);
    const stopDelay = () => {
      if (delayTimer !== undefined) clearTimeout(delayTimer);
      delayTimer = undefined;
      delayDeadline = 0;
      pending = null;
    };
    const stopMotion = () => {
      if (motionTimer !== undefined) clearTimeout(motionTimer);
      motionTimer = undefined;
      motionDeadline = 0;
    };
    const stopFade = () => {
      if (fadeTimer !== undefined) clearTimeout(fadeTimer);
      fadeTimer = undefined;
      fadeDeadline = 0;
      fading = false;
    };
    const startFade = (remaining = 1000) => {
      stopFade();
      if (
        !(
          presentation?.motion ??
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false
        )
      )
        return;
      fading = true;
      fadeDeadline = performance.now() + remaining;
      fadeTimer = setTimeout(
        () =>
          run(() => {
            stopFade();
            paint();
          }),
        remaining,
      );
    };
    owner.cleanup(() => {
      stopDelay();
      cancelAnimationFrame(frame);
    });
    owner.cleanup(
      presentationCleanup(() => {
        stopMotion();
        stopFade();
      }),
    );
    const state = () => {
      let key = presentation?.semanticKey;
      if (!key) {
        const selected = c.binding ? context.models.read(c.binding, "boolean") : open;
        key = selected ? "open" : "closed";
      }
      const s = popupProps().semantics.find((s) => s.key === key);
      if (!s) throw Error("tooltip: missing semantic state");
      return s;
    };
    const capturePresentation = (): UniqueRequest => {
      const record = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const component = record.result.components[domain(c)];
      if (!component) throw Error("tooltip: missing theme");
      const token =
        family(c) === "popover" ? record.result.token : { ...record.result.token, ...component };
      const number = (key: string) => {
        const n = token[key];
        if (typeof n !== "number" || !Number.isFinite(n))
          throw Error(`tooltip: invalid ${key} token`);
        return n;
      };
      // Capture the raw request, independently of the currently displayed owner.
      const semantic = c.semantics.find((s) => s.key === (actual() ? "open" : "closed"));
      if (!semantic) throw Error("tooltip: missing semantic request");
      return {
        html: (readTooltipParent(root)?.source ?? source).innerHTML,
        text: title(),
        props: structuredClone(c),
        semanticKey: actual() ? "open" : "closed",
        theme: root.dataset.antgoTheme ?? "",
        cssVar: record.namespace.key,
        cssPrefix: record.namespace.prefix,
        motion: record.result.token.motion !== false,
        arrow: number("sizePopupArrow"),
        radius: number("borderRadius"),
        margin: number("marginXXS"),
      };
    };
    const writePresentation = () => {
      rootRules();
      let css = popupSemanticCSS(c.semantics);
      if (presentation) {
        const { props } = presentation;
        const hasRules = useRuntimeRules(props, presentation.theme);
        const prefixKey = `${family(props)}\0${props.prefix}\0${props.antPrefix.replaceAll(".", "")}\0${hasRules}`;
        if (popupRulesKey !== prefixKey) {
          clearPopupRules();
          if (hasRules)
            popupRulesCleanup = ownSharedStyle(
              styleOwner,
              styleIdentity(props),
              prefixCSS(structural(props), props.prefix, "", props.antPrefix.replaceAll(".", "")),
            );
          popupRulesKey = prefixKey;
        }
        const semantic = props.semantics.find((s) => s.key === presentation?.semanticKey);
        if (!semantic) throw Error("tooltip: missing semantic request");
        css = popupSemanticCSS([semantic], 2);
      } else {
        clearPopupRules();
      }
      presentationStyles.write(css || "/* tooltip presentation */");
    };
    const captureSurfaces = () => {
      clearSurfaces();
      if (!presentation) return;
      for (const node of [popup, back])
        if (node)
          surfaceCleanups.push(
            context.themes.captureSurface(
              styleOwner,
              node,
              presentation.theme,
              { key: presentation.cssVar, prefix: presentation.cssPrefix },
              domain(presentation.props),
              presentation.props.prefix,
              node === popup ? selector : backgroundSelector,
              node === popup ? "popup" : "back",
            ),
          );
    };
    const prepare = (html: string, admit = false, within?: HTMLElement) => {
      const t = document.createElement("template");
      t.innerHTML = html;
      const ids = validatePreparedContent(t.content);
      if (admit)
        for (const id of ids.keys())
          if (findDOMID(id) && !within?.contains(findDOMID(id)))
            throw Error(`tooltip: prepared ID conflicts with document: ${id}`);
      return t.content;
    };
    const host = () => {
      const p = popupProps();
      if (p.unique || !p.container) return document.body;
      const n = p.container === "inline" ? root.parentElement : findDOMID(p.container);
      if (
        !(n instanceof HTMLElement) ||
        !n.isConnected ||
        n === root ||
        n === trigger ||
        popup?.contains(n)
      )
        throw Error("tooltip: invalid popup container");
      return n;
    };
    const part = (n: HTMLElement, p: string) => {
      n.dataset.antgoSemanticPart = p;
      n.dataset.antgoSemanticPartOwner = styleOwner.id;
      n.dataset.antgoReset = "false";
    };
    const removePopup = () => {
      if (!popup) return;
      stopFade();
      clearSurfaces();
      popupSignals?.abort();
      clearPopupClick();
      popupLayerRelease?.();
      popupLayerRelease = undefined;
      confirmation?.bind(undefined);
      resize.unobserve(popup);
      destroyTooltipParentContent(root);
      context.destroyOwned(holder ?? popup);
      unlink?.();
      unlink = undefined;
      (holder ?? popup).remove();
      popup = undefined;
      container = undefined;
      arrow = undefined;
      holder = undefined;
      back = undefined;
      writeTooltipVariables();
    };
    const overlayFragment = (
      html: string,
      p: TooltipConfig,
      text: string | null,
      within: HTMLElement,
    ) => {
      if (!p.overlay) throw Error("popover: missing overlay data");
      const fragment = prepare(html, true, within),
        out = document.createDocumentFragment();
      const values: unknown = text === null ? {} : JSON.parse(text);
      if (!isRecord(values)) throw Error("popover: invalid slot snapshot");
      for (const name of ["title", "content"] as const) {
        const source = fragment.querySelector(`template[data-antgo-popover-source="${name}"]`);
        if (
          !(source instanceof HTMLTemplateElement) ||
          source.dataset.antgoPopoverOwner !== root.id
        )
          throw Error("popover: missing owned slot source");
        const binding = name === "title" ? p.overlay.titleBinding : p.overlay.contentBinding;
        let renderable = name === "title" ? p.overlay.titleRenderable : p.overlay.contentRenderable;
        if (binding) renderable = Boolean(values[name]);
        if (!renderable) continue;
        const n = document.createElement("div");
        part(n, name);
        n.dataset.antgoPopoverPart = name;
        n.dataset.antgoPopoverOwner = root.id;
        n.className = `${p.prefix}-${name}`;
        if (binding) {
          if (typeof values[name] !== "string") throw Error("popover: slot text must be string");
          n.textContent = values[name];
        } else n.append(source.content);
        out.append(n);
      }
      return out;
    };
    const drawTitle = (force = false) => {
      const p = popupProps();
      if (!container || (!force && !displayed() && !p.fresh)) return;
      if (!p.unique && (displayed() || p.fresh)) {
        cacheHTML = (readTooltipParent(root)?.source ?? source).innerHTML;
        cacheText = title();
      }
      let signature = cacheHTML;
      if (!p.overlay && cacheText !== null) signature = JSON.stringify(cacheText);
      if (p.overlay)
        signature = JSON.stringify({ html: cacheHTML, text: cacheText, overlay: p.overlay });
      if (!force && signature === titleSignature) return;
      if (p.overlay && !force && titleSignature) {
        const old: unknown = JSON.parse(titleSignature);
        if (
          isRecord(old) &&
          old.html === cacheHTML &&
          JSON.stringify(old.overlay) === JSON.stringify(p.overlay)
        ) {
          const values: unknown = cacheText === null ? {} : JSON.parse(cacheText);
          if (!isRecord(values)) throw Error("popover: invalid slot values");
          for (const name of ["title", "content"] as const) {
            const binding = name === "title" ? p.overlay.titleBinding : p.overlay.contentBinding;
            if (!binding) continue;
            const value = values[name];
            if (typeof value !== "string") throw Error("popover: slot text required");
            let node = Array.from(container.children).find(
              (n) =>
                n instanceof HTMLElement &&
                n.dataset.antgoPopoverPart === name &&
                n.dataset.antgoPopoverOwner === root.id,
            ) as HTMLElement | undefined;
            if (!value) {
              node?.remove();
              continue;
            }
            if (!node) {
              node = document.createElement("div");
              part(node, name);
              node.dataset.antgoPopoverPart = name;
              node.dataset.antgoPopoverOwner = root.id;
              const next =
                name === "title"
                  ? Array.from(container.children).find(
                      (n) =>
                        n instanceof HTMLElement &&
                        n.dataset.antgoPopoverPart === "content" &&
                        n.dataset.antgoPopoverOwner === root.id,
                    )
                  : undefined;
              container.insertBefore(node, next ?? null);
            }
            node.textContent = value;
          }
          titleSignature = signature;
          return;
        }
      }

      let fragment: DocumentFragment | undefined;
      if (p.overlay) fragment = overlayFragment(cacheHTML, p, cacheText, container);
      else if (cacheText === null) fragment = prepare(cacheHTML, true, container);
      // A text-only title (for example a Slider value) owns no components.
      // Do not checkpoint every control on the page when replacing a text node.
      const snapshots = container.childElementCount ? context.captureTree(container) : undefined;
      if (snapshots) context.destroyOwned(container);
      if (cacheText !== null && !p.overlay) container.textContent = cacheText;
      else if (fragment) container.replaceChildren(fragment);
      titleSignature = signature;
      if (popup) prepareTooltipParentContent(root, container, popup);
      if (container.childElementCount) {
        context.mountOwned(container);
        if (snapshots) context.restoreTree(container, snapshots);
      }
      confirmation?.bind(popup);
    };
    const bindPopup = (node: HTMLElement) => {
      popupLayerRelease?.();
      popupLayerRelease = registerZIndex(node, () => layer().context);
      popupSignals?.abort();
      clearPopupClick();
      popupSignals = new AbortController();
      const signal = popupSignals.signal;
      if (c.popconfirm?.onPopupClick) {
        const click: PopupClick = {
          controller: new AbortController(),
          event: undefined,
          data: undefined,
        };
        popupClick = click;
        node.addEventListener(
          "click",
          (event) => {
            click.event = event;
            click.data = domSnapshot(node, event);
          },
          { capture: true, signal: click.controller.signal },
        );
        node.addEventListener(
          "click",
          (event) => {
            if (click.event !== event) return;
            try {
              const binding = c.popconfirm?.onPopupClick;
              if (binding) {
                const detached = !node.isConnected && click.data !== undefined;
                const data =
                  detached && click.data !== undefined ? click.data : domSnapshot(node, event);
                if (detached && isRecord(data) && isRecord(data.properties)) {
                  data.properties.eventPhase = computedValue(event.eventPhase);
                  data.properties.defaultPrevented = computedValue(event.defaultPrevented);
                  data.properties.cancelBubble = computedValue(event.cancelBubble);
                  data.properties.returnValue = computedValue(event.returnValue);
                }
                run(() => context.events.emit(root, "popconfirm.popupClick", binding, data));
              }
            } finally {
              click.event = undefined;
              click.data = undefined;
              if (popupClick !== click) click.controller.abort();
            }
          },
          { signal: click.controller.signal },
        );
      }
      if (!c.unique && c.triggers.includes("hover")) {
        node.addEventListener(
          "mouseenter",
          () => {
            if (open || phase) request(true, c.enterDelay);
          },
          { signal },
        );
        node.addEventListener("mouseleave", () => request(false, c.leaveDelay), { signal });
      }
      node.addEventListener(
        "animationend",
        (e) => {
          if (e.target === node && phase) run(finishMotion);
          else if (e.target === container && fading)
            run(() => {
              stopFade();
              paint();
            });
        },
        { signal },
      );
      resize.observe(node);
    };
    owner.cleanup(
      presentationCleanup(() => {
        popupSignals?.abort();
        clearPopupClick();
      }),
    );
    const makePopup = () => {
      const p = popupProps();
      if (popup) return;
      const existingPopup = findDOMID(p.popupId),
        existingContent = findDOMID(p.contentId);
      if (
        (existingPopup && existingPopup !== transfer?.node) ||
        (existingContent && existingContent !== transfer?.body)
      )
        throw Error("tooltip: popup ID conflicts with document");
      const moved = transfer;
      transfer = undefined;
      if (moved) {
        geometryCSS = moved.geometryCSS
          .replaceAll(moved.popupSelector, selector)
          .replaceAll(moved.backgroundSelector, backgroundSelector);
        geometry.write(geometryCSS);
      }
      const node = moved?.node ?? document.createElement("div"),
        body = moved?.body ?? document.createElement("div");
      node.id = p.popupId;
      node.dataset.antgoTooltipPopup = root.id;
      node.dataset.antgoPopupKind = family(p);
      node.dataset.antgoTooltipStyleKey = popupKey;
      node.dataset.antgoTheme = presentation?.theme ?? root.dataset.antgoTheme ?? "";
      node.dataset.antgoCssVar = presentation?.cssVar ?? root.dataset.antgoCssVar ?? "";
      node.dataset.antgoSemanticOwner = styleOwner.id;
      node.dataset.antgoReset = "false";
      body.id = p.contentId;
      body.setAttribute("role", "tooltip");
      part(body, "container");
      node.replaceChildren();
      node.append(body);
      const parent = host();
      holder =
        moved?.holder ?? (!p.container || p.unique ? document.createElement("div") : undefined);
      if (holder) {
        holder.dataset.antgoTooltipPortal = root.id;
        holder.replaceChildren(node);
      }
      if (p.unique) {
        back = moved?.back ?? document.createElement("div");
        back.dataset.antgoTooltipUnique = root.id;
        back.dataset.antgoPopupKind = family(p);
        back.dataset.antgoTooltipStyleKey = popupKey;
        back.dataset.antgoTheme = presentation?.theme ?? root.dataset.antgoTheme ?? "";
        back.dataset.antgoCssVar = presentation?.cssVar ?? root.dataset.antgoCssVar ?? "";
        back.dataset.antgoSemanticOwner = `${styleOwner.id}-unique-body`;
        back.dataset.antgoReset = "false";
        holder?.append(back);
      }
      const portal = holder ?? node;
      const cleanup = linkPortal(portal, portalOwner());
      unlink = cleanup;
      popup = node;
      container = body;
      popupNodes.add(node);
      captureSurfaces();
      writeTooltipVariables();
      try {
        if (!portal.isConnected) parent.append(portal);
        drawTitle(true);
        if (moved) context.restoreTree(node, moved.owned);
        confirmation?.bind(node);
        bindPopup(node);
        if (p.unique) startFade();
      } catch (error) {
        popupSignals?.abort();
        clearPopupClick();
        confirmation?.bind(undefined);
        cleanup();
        portal.remove();
        popup = undefined;
        container = undefined;
        arrow = undefined;
        holder = undefined;
        back = undefined;
        throw error;
      }
    };
    const showArrow = (p: typeof c) =>
      p.arrowWhen ? context.models.condition(p.arrowWhen) : p.showArrow;
    const paint = () => {
      loadContent(c.contentSource, open && displayed() ? popup : undefined);
      for (const name of c.openClass.split(/\s+/).filter(Boolean))
        trigger.classList.toggle(name, open || originalOpenClasses.has(name));
      const described = [description, open ? c.contentId : ""].filter(Boolean).join(" ");
      if (described) trigger.setAttribute("aria-describedby", described);
      else trigger.removeAttribute("aria-describedby");
      if (!popup || !container) return;
      const p = popupProps();
      const s = state();
      if (!p.unique && showArrow(p)) {
        if (!arrow) {
          arrow = document.createElement("div");
          part(arrow, "arrow");
          const inner = document.createElement("span");
          inner.className = `${p.prefix}-arrow-content`;
          arrow.append(inner);
          popup.prepend(arrow);
        }
      } else if (arrow) {
        arrow.remove();
        arrow = undefined;
      }
      popup.dataset.antgoSemanticState = s.key;
      popup.dataset.antgoTooltipMotion =
        p.motionName === `${p.antPrefix}-${family(p) === "popover" ? "zoom-big" : "zoom-big-fast"}`
          ? phase
          : "";
      const color = presets.includes(p.color.replace(/-inverse$/, ""))
        ? `${p.prefix}-${p.color}`
        : "";
      const theme =
        family(p) === "tooltip" || p.popconfirm
          ? context.themes.graph.records.get(popup.dataset.antgoTheme ?? "")
          : undefined;
      popup.dataset.antgoTooltipOpen = String(open);
      popup.className = [
        p.prefix,
        phase ? `${p.motionName}-${phase} ${p.motionName}-${phase}-active ${p.motionName}` : "",
        !displayed() && !phase ? `${p.prefix}-hidden` : "",
        p.rtl ? `${p.prefix}-rtl` : "",
        color,
        p.rootClass,
        `${p.prefix}-css-var`,
        theme
          ? styleHashClass(
              theme.namespace.prefix,
              theme.result.effective.hashed ?? true,
              context.themes.development,
            )
          : "",
        presentation?.cssVar ?? root.dataset.antgoCssVar ?? "",
        p.unique ? `${p.prefix}-unique-controlled` : "",
        s.classNames.root ?? "",
        placement ? `${p.prefix}-placement-${placement}` : "",
      ]
        .filter(Boolean)
        .join(" ");
      container.dataset.antgoTooltipFade = fading ? "appear" : "";
      container.className = [
        `${p.prefix}-container`,
        s.classNames.container ?? "",
        fading
          ? `${p.antPrefix}-fade-appear ${p.antPrefix}-fade-appear-active ${p.antPrefix}-fade`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      if (back) {
        back.dataset.antgoSemanticState = s.key;
        back.className = [
          presentation?.cssVar ?? root.dataset.antgoCssVar ?? "",
          `${p.prefix}-unique-container`,
          s.classNames.container ?? "",
          placement ? `${p.prefix}-placement-${placement}` : "",
          !displayed() && !phase ? `${p.prefix}-unique-container-hidden` : "",
          displayed() && !phase ? `${p.prefix}-unique-container-visible` : "",
        ]
          .filter(Boolean)
          .join(" ");
        back.dataset.antgoTooltipMotion = phase;
      }
      if (p.overlay) {
        for (const name of ["title", "content"]) {
          for (const node of container.querySelectorAll<HTMLElement>(
            `[data-antgo-popover-part="${name}"]`,
          )) {
            if (node.dataset.antgoPopoverOwner !== root.id) continue;
            node.className = [`${p.prefix}-${name}`, s.classNames[name] ?? ""]
              .filter(Boolean)
              .join(" ");
            node.dataset.antgoSemanticPartOwner = styleOwner.id;
          }
        }
      }
      if (p.popconfirm) {
        for (const name of ["confirmTitle", "confirmContent", "confirmIcon"]) {
          for (const node of container.querySelectorAll<HTMLElement>(
            `[data-antgo-semantic-part="${name}"][data-antgo-popconfirm-baseclass]`,
          )) {
            const owner = node.dataset.antgoSemanticPartOwner;
            if (owner !== root.id && owner !== styleOwner.id) continue;
            node.className = [node.dataset.antgoPopconfirmBaseclass, s.classNames[name] ?? ""]
              .filter(Boolean)
              .join(" ");
            part(node, name);
          }
        }
      }
      if (arrow)
        arrow.className = [`${p.prefix}-arrow`, s.classNames.arrow ?? ""].filter(Boolean).join(" ");
      writeTooltipVariables();
      paintTooltipParentContent(root, container, popup);
    };
    let placement = c.placement;
    let releaseEscape: (() => void) | undefined;
    owner.cleanup(presentationCleanup(() => releaseEscape?.()));
    const syncBackgroundSize = () => {
      if (!popup || !back) return;
      const bounds = popup.getBoundingClientRect();
      const width =
        popup.offsetWidth === Math.round(bounds.width) ? bounds.width : popup.offsetWidth;
      const height =
        popup.offsetHeight === Math.round(bounds.height) ? bounds.height : popup.offsetHeight;
      const marker = "\n/* antgo-tooltip-size */\n";
      const index = geometryCSS.indexOf(marker);
      if (index >= 0) geometryCSS = geometryCSS.slice(0, index);
      geometryCSS += `${marker}${backgroundSelector}{width:${width}px;height:${height}px}`;
      geometry.write(geometryCSS);
    };
    const align = () => {
      const p = popupProps();
      if (!popup || (!displayed() && !phase)) return;
      const parameters = presentation ?? capturePresentation();
      const builtin = nativePlacements(
        showArrow(p) ? parameters.arrow : 0,
        parameters.radius,
        parameters.margin,
        p.pointAtCenterWhen ? context.models.condition(p.pointAtCenterWhen) : p.pointAtCenter,
        p.adjust,
        p.overflow,
      );
      for (const [k, v] of Object.entries(p.placements)) builtin[k] = v;
      const base = builtin[p.placement];
      if (!base) throw Error("tooltip: missing placement");
      const a: TooltipAlign = { ...base };
      if (p.align.resetOverflow) {
        delete a.adjustX;
        delete a.adjustY;
        delete a.shiftX;
        delete a.shiftY;
      }
      Object.assign(a, p.align);
      if (p.unique) a.dynamicInset = false;
      const measured = measureAlign(popup, point ?? trigger, a, flips, (extra) =>
        geometry.write(geometryCSS + extra),
      );
      if (!measured) {
        syncBackgroundSize();
        return;
      }
      const points = measured.align.points as [string, string];
      placement =
        Object.keys(builtin).find(
          (k) => JSON.stringify(builtin[k]?.points) === JSON.stringify(points),
        ) ?? "";
      let left = `${measured.left}px`,
        top = `${measured.top}px`,
        right = "auto",
        bottom = "auto";
      if (a.dynamicInset && points[0][1] === "r") {
        right = `${measured.right}px`;
        left = "auto";
      }
      if (a.dynamicInset && points[0][0] === "b") {
        bottom = `${measured.bottom}px`;
        top = "auto";
      }
      const zIndex = layer(p).zIndex,
        layerCSS = zIndex === undefined ? "" : `z-index:${zIndex};`;
      geometryCSS = `${selector}{left:${left};top:${top};right:${right};bottom:${bottom};--arrow-x:${measured.arrowX}px;--arrow-y:${measured.arrowY}px;${layerCSS}}`;
      if (arrow && a.autoArrow !== false) {
        const [x, y] = points;
        const pt = x[0],
          pl = x[1],
          tt = y[0],
          tl = y[1];
        let arrowTop = "auto",
          arrowBottom = "auto",
          arrowLeft = "auto",
          arrowRight = "auto";
        if (pt === tt || !["t", "b"].includes(pt ?? "")) arrowTop = `${measured.arrowY}px`;
        else if (pt === "t") arrowTop = "0";
        else arrowBottom = "0";
        if (pl === tl || !["l", "r"].includes(pl ?? "")) arrowLeft = `${measured.arrowX}px`;
        else if (pl === "l") arrowLeft = "0";
        else arrowRight = "0";
        geometryCSS += `${arrowSelector}{top:${arrowTop};bottom:${arrowBottom};left:${arrowLeft};right:${arrowRight}}`;
      }

      if (back)
        geometryCSS += `${backgroundSelector}{left:${measured.left}px;top:${measured.top}px;right:auto;bottom:auto;width:${popup.offsetWidth}px;height:${popup.offsetHeight}px;--arrow-x:${measured.arrowX}px;--arrow-y:${measured.arrowY}px}`;
      geometry.write(geometryCSS);
      paint();
    };
    const scheduleAlign = () => {
      if (!ready || !displayed() || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        run(align);
      });
    };
    const finishMotion = () => {
      stopMotion();
      phase = "";
      paint();
      if (!open && c.destroy && !c.unique) removePopup();
      if (c.afterChange && !c.unique)
        context.events.emit(root, "tooltip.afterOpenChange", c.afterChange, open);
      group?.complete(root.id, memberInstance(), showing);
    };
    const motion = (next: "enter" | "leave", remaining = 1000) => {
      stopMotion();
      phase = next;
      motionDeadline = performance.now() + remaining;
      motionTimer = setTimeout(() => {
        motionTimer = undefined;
        motionDeadline = 0;
        run(finishMotion);
      }, remaining);
    };
    const change = (parentSync = false) => {
      const next = actual(),
        changed = next !== open;
      open = next;
      if (c.unique) {
        if (changed || !initialized)
          group?.request(root.id, open, open ? c.enterDelay : c.leaveDelay);
        else if (parentSync && open && group?.keeps(root)) group.request(root.id, true, 0);
        if (showing) {
          drawTitle();
          align();
        }
        paint();
        return;
      }
      if (open) {
        makePopup();
        drawTitle();
      } else if (c.forceRender && !c.unique) makePopup();
      if (changed) {
        releaseEscape?.();
        releaseEscape = open ? ownEscape(root, () => request(false, 0)) : undefined;
        flips = {};
        if (
          !(
            presentation?.motion ??
            context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !==
              false
          )
        ) {
          phase = "";
          stopMotion();
          paint();
          if (!open && c.destroy && !c.unique) removePopup();
          if (c.afterChange && !c.unique)
            context.events.emit(root, "tooltip.afterOpenChange", c.afterChange, open);
        } else motion(open ? "enter" : "leave");
      }
      if (!open && c.fresh) drawTitle();
      paint();
      if (open) align();
    };
    const showUnique = (moved: Transfer | undefined, enter: boolean, title: UniqueRequest) => {
      transfer = moved;
      showing = true;
      presentation = title;
      writePresentation();
      cacheHTML = title.html;
      cacheText = title.text;
      makePopup();
      captureSurfaces();
      drawTitle();
      releaseEscape?.();
      releaseEscape = ownEscape(root, () => request(false, 0));
      flips = {};
      stopMotion();
      phase = "";
      if (
        enter &&
        (presentation?.motion ??
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false)
      )
        motion("enter");
      paint();
      align();
      if (enter && !phase) group?.complete(root.id, memberInstance(), true);
    };
    const hideUnique = () => {
      if (!showing) return;
      showing = false;
      releaseEscape?.();
      releaseEscape = undefined;
      if (
        !(
          presentation?.motion ??
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false
        )
      ) {
        stopMotion();
        phase = "";
        group?.complete(root.id, memberInstance(), false);
      } else motion("leave");
      paint();
    };
    const propose = (value: boolean, external = false) => {
      stopDelay();
      if (!external && (!tooltipGateEnabled(root) || confirmation?.allowTrigger() === false))
        return;
      if (value === open && !external) return;
      if (owner.signal.aborted && leased) {
        // The original React setter no longer renders after unmount. Keep its
        // last getter/presentation, while delivering the original callback via
        // the surviving Provider's ordinary event transaction.
        if (!leasedParent && c.binding) context.models.write(c.binding, value);
        if (leasedHasTitle && c.onChange)
          context.events.emit(portalOwner(), "tooltip.openChange", c.onChange, value);
        return;
      }
      if (family(c) === "popover" && !external && !hasTitle()) return;
      const parent = readTooltipParent(root);
      if (parent?.open === undefined) {
        if (!c.controlled) desired = external || hasTitle() ? value : false;
        if (c.binding) context.models.write(c.binding, value);
      } else notifyTooltipParentChange(root, value);
      change();
      if ((external || hasTitle()) && c.onChange)
        context.events.emit(root, "tooltip.openChange", c.onChange, value);
    };
    const take = (): Transfer | undefined => {
      stopMotion();
      stopFade();
      phase = "";
      showing = false;
      releaseEscape?.();
      releaseEscape = undefined;
      if (!popup || !container || !holder) return undefined;
      clearSurfaces();
      // The recipient registers its own z-index context on the same DOM node.
      popupLayerRelease?.();
      popupLayerRelease = undefined;
      const out: Transfer = {
        geometryCSS,
        popupSelector: selector,
        backgroundSelector,
        node: popup,
        body: container,
        holder,
        back,
        owned: context.captureTree(holder),
      };
      popupSignals?.abort();
      clearPopupClick();
      confirmation?.bind(undefined);
      resize.unobserve(popup);
      context.destroyOwned(holder);
      unlink?.();
      unlink = undefined;
      popup = undefined;
      container = undefined;
      arrow = undefined;
      holder = undefined;
      back = undefined;
      if (leased) context.events.afterCommit(releaseLease);
      return out;
    };
    const request = (value: boolean, delay: number, defer = false) => {
      stopDelay();
      if (delay !== 0 || defer) {
        pending = value;
        delayDeadline = performance.now() + delay;
        delayTimer = setTimeout(() => {
          delayTimer = undefined;
          delayDeadline = 0;
          pending = null;
          run(() => propose(value));
        }, delay);
      } else run(() => propose(value));
    };
    const snapshot = (): JSONValue => ({
      desired,
      memberInstance: memberInstance(),
      styleKey: popupKey,
      open,
      showing,
      presentation: presentation ?? null,
      uniqueKey: c.unique,
      unique: group?.snapshot() ?? null,
      cacheHTML,
      cacheText,
      titleSignature,
      phase,
      fading,
      fadeRemaining: fadeTimer === undefined ? null : Math.max(0, fadeDeadline - performance.now()),
      motionRemaining:
        motionTimer === undefined ? null : Math.max(0, motionDeadline - performance.now()),
      pending,
      delayRemaining:
        delayTimer === undefined ? null : Math.max(0, delayDeadline - performance.now()),
      geometryCSS,
      zIndex: c.zIndex ?? null,
      placement,
      present: !!popup,
      point: point ?? null,
      ...(confirmation ? { confirm: confirmation.snapshot() } : {}),
    });
    const load = (saved: JSONValue, controlled = true, preserveDOM = false) => {
      if (
        !isRecord(saved) ||
        typeof saved.desired !== "boolean" ||
        typeof saved.memberInstance !== "string" ||
        typeof saved.styleKey !== "string" ||
        !saved.styleKey ||
        typeof saved.open !== "boolean" ||
        typeof saved.showing !== "boolean" ||
        (saved.presentation !== null && !validRequest(saved.presentation)) ||
        typeof saved.uniqueKey !== "string" ||
        typeof saved.cacheHTML !== "string" ||
        typeof saved.titleSignature !== "string" ||
        (saved.cacheText !== null && typeof saved.cacheText !== "string") ||
        typeof saved.phase !== "string" ||
        typeof saved.fading !== "boolean" ||
        !["", "enter", "leave"].includes(saved.phase) ||
        typeof saved.geometryCSS !== "string" ||
        (saved.zIndex !== null && typeof saved.zIndex !== "number") ||
        typeof saved.placement !== "string" ||
        typeof saved.present !== "boolean"
      )
        throw Error("tooltip: invalid snapshot");
      const keepContent =
        preserveDOM ||
        (!!popup &&
          cacheHTML === saved.cacheHTML &&
          cacheText === saved.cacheText &&
          titleSignature === saved.titleSignature);
      prepare(saved.cacheHTML);
      const sameGroup = saved.uniqueKey === c.unique;
      if (!sameGroup) {
        // The new provider already owns its presentation. Only carry trigger
        // intent across providers; replaying the old shared state would replace
        // the new group's owner or cancel its live enter completion.
        desired = c.controlled && !c.binding ? c.open : saved.desired;
        change();
        stopDelay();
        if (typeof saved.delayRemaining === "number" && typeof saved.pending === "boolean")
          request(saved.pending, saved.delayRemaining, true);
        return;
      }
      stopDelay();
      stopMotion();
      stopFade();
      presentation =
        saved.presentation === null ? undefined : (saved.presentation as UniqueRequest);
      writePresentation();
      desired = c.controlled && !c.binding ? c.open : saved.desired;
      cacheHTML = saved.cacheHTML;
      cacheText = saved.cacheText as string | null;
      titleSignature = keepContent ? saved.titleSignature : "";
      open = controlled ? actual() : saved.open;
      showing = !!c.unique && saved.showing;
      const replayMotion = saved.open === open;
      phase = replayMotion ? saved.phase : "";
      placement = saved.placement;
      geometryCSS = saved.geometryCSS
        .replaceAll(geometrySelector("popup", saved.styleKey), selector)
        .replaceAll(geometrySelector("unique", saved.styleKey), backgroundSelector);
      if (!presentation && saved.zIndex !== (c.zIndex ?? null)) {
        const z =
          c.zIndex === undefined
            ? `var(--ant-${c.popconfirm ? "popconfirm" : family(c)}-z-index-popup)`
            : String(c.zIndex);
        // Closed geometry keeps one current layer override. Opening rebuilds
        // the geometry from the current configuration and removes this layer.
        const marker = "\n/* antgo-tooltip-layer */\n";
        const index = geometryCSS.indexOf(marker);
        if (index >= 0) geometryCSS = geometryCSS.slice(0, index);
        geometryCSS += `${marker}${selector}{z-index:${z}}`;
      }
      geometry.write(geometryCSS);
      if (group && saved.unique !== null) {
        root.dataset.antgoInstance = saved.memberInstance;
        group.restore(saved.unique);
      }
      if (saved.present || displayed() || (c.forceRender && !c.unique)) {
        const existing = !!popup;
        makePopup();
        if (existing) {
          drawTitle(!keepContent);
          captureSurfaces();
        }
      } else removePopup();
      if (replayMotion && typeof saved.motionRemaining === "number" && saved.phase)
        motion(saved.phase as "enter" | "leave", saved.motionRemaining);
      if (c.unique && saved.fading && typeof saved.fadeRemaining === "number")
        startFade(saved.fadeRemaining);
      if (typeof saved.delayRemaining === "number" && typeof saved.pending === "boolean")
        request(saved.pending, saved.delayRemaining, true);
      releaseEscape?.();
      releaseEscape = displayed() ? ownEscape(root, () => request(false, 0)) : undefined;
      if (c.unique && open !== saved.open)
        group?.request(root.id, open, open ? c.enterDelay : c.leaveDelay);
      paint();
      confirmation?.bind(popup);
      if (saved.confirm !== undefined) confirmation?.restore(saved.confirm);
      if (displayed()) align();
    };
    const localCheckpoint = (): (() => void) => {
      const saved = snapshot(),
        old = {
          popup,
          container,
          arrow,
          holder,
          back,
          releaseEscape,
          open,
          showing,
          desired,
          titleSignature,
          cacheHTML,
          cacheText,
          placement,
          point,
          flips: { ...flips },
          leased,
          leasedHasTitle,
          leasedParent,
          leaseOwner,
          presentation,
        };
      const portal = holder ?? popup,
        parent = portal?.parentNode,
        next = portal?.nextSibling;
      const undoTrigger = checkpointDOM(trigger, () => {}),
        undoPortal = portal ? checkpointDOM(portal, () => {}) : () => {},
        snapshots = portal ? context.captureTree(portal) : new Map<string, InstanceSnapshot>(),
        regions = portal ? context.checkpointRegions(portal) : () => {};
      return () => {
        const failures: unknown[] = [];
        const attempt = (f: () => void) => {
          try {
            f();
          } catch (e) {
            failures.push(e);
          }
        };
        if (popup !== old.popup) attempt(removePopup);
        popupSignals?.abort();
        clearPopupClick();
        attempt(() => unlink?.());
        unlink = undefined;
        attempt(regions);
        attempt(undoTrigger);
        attempt(undoPortal);
        popup = old.popup;
        container = old.container;
        arrow = old.arrow;
        holder = old.holder;
        back = old.back;
        open = old.open;
        showing = old.showing;
        desired = old.desired;
        titleSignature = old.titleSignature;
        presentation = old.presentation;
        leasedHasTitle = old.leasedHasTitle;
        leasedParent = old.leasedParent;
        writePresentation();
        clearSurfaces();
        captureSurfaces();
        cacheHTML = old.cacheHTML;
        cacheText = old.cacheText;
        placement = old.placement;
        point = old.point;
        flips = old.flips;
        leased = old.leased;
        leaseOwner = old.leaseOwner;
        releaseEscape = old.releaseEscape;
        transfer = undefined;
        if (portal) {
          if (!portal.isConnected && parent)
            attempt(() => parent.insertBefore(portal, next?.parentNode === parent ? next : null));
          attempt(() => {
            unlink = linkPortal(portal, leaseOwner ?? portalOwner());
          });
        }
        if (isRecord(saved)) {
          stopDelay();
          stopMotion();
          stopFade();
          phase = saved.phase as string;
          if (typeof saved.motionRemaining === "number" && phase)
            motion(phase as "enter" | "leave", saved.motionRemaining);
          if (saved.fading && typeof saved.fadeRemaining === "number")
            startFade(saved.fadeRemaining);
          if (typeof saved.delayRemaining === "number" && typeof saved.pending === "boolean")
            request(saved.pending, saved.delayRemaining, true);
          geometryCSS = saved.geometryCSS as string;
          attempt(() => {
            geometry.dispose();
            geometry = ownMutableStyle(styleOwner, "tooltip-align", geometryCSS);
          });
        }
        const restored = popup;
        if (restored) {
          attempt(() => bindPopup(restored));
          attempt(() => context.mountOwned(restored));
          attempt(() => context.restoreTree(restored, snapshots));
        }
        attempt(() => confirmation?.bind(restored));
        if (isRecord(saved) && saved.confirm !== undefined)
          attempt(() => confirmation?.restore(saved.confirm));
        if (failures.length)
          throw new AggregateError(failures, "tooltip: local restoration failed");
      };
    };
    const transact = (action: () => void, parentUndo?: () => void) => {
      if (busy || (owner.signal.aborted && !leased)) return;
      busy = true;
      const focus = captureFocus(),
        native = context.checkpointNative(),
        models = context.models.snapshot(),
        order = context.themes.styleOrder(),
        undo = parentUndo ?? localCheckpoint(),
        escapeUndo = checkpointEscapes(root),
        uniqueUndo = group?.checkpoint(memberInstance());
      const batch = context.models.batch(),
        publication = context.events.publication();
      if (uniqueUndo) context.events.onRollback(uniqueUndo);
      try {
        const loading = c.popconfirm ? new Map<HTMLElement, boolean>() : undefined;
        pendingButtonLoading = loading;
        action();
        pendingButtonLoading = undefined;
        // loading和close先完成同一次DOM选择，再更新仍挂载的真实Button。
        if (loading) {
          for (const [button, value] of loading) {
            if (owner.signal.aborted || !button.isConnected) continue;
            setButtonLoading(button, value);
          }
        }
        batch.commit();
      } catch (error) {
        pendingButtonLoading = undefined;
        const errors = [error];
        const attempt = (f: () => void) => {
          try {
            f();
          } catch (e) {
            errors.push(e);
          }
        };
        attempt(() => context.models.restore(models));
        attempt(undo);
        attempt(escapeUndo);
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(() => restoreFocus(focus));
        attempt(native);
        if (errors.length > 1)
          throw new AggregateError(errors, "tooltip: update and rollback failed");
        throw error;
      } finally {
        pendingButtonLoading = undefined;
        busy = false;
      }
      publication.commit();
    };
    function run(action: () => void) {
      if (owner.signal.aborted && !leased) return;
      try {
        transact(action);
      } catch (e) {
        context.report(e);
      }
    }
    if (c.popconfirm) {
      confirmation = attachPopconfirm(root, context, {
        config: c.popconfirm,
        signal: owner.signal,
        setOpen: (value) => propose(value, true),
        transaction: transact,
        setLoading: setConfirmationLoading,
      });
      owner.cleanup(confirmation.dispose);
    }
    const update = () => {
      if (ready && !busy) transact(change);
    };
    const syncParent = () => {
      if (!ready || owner.signal.aborted) return;
      const undo = localCheckpoint();
      context.events.onRollback(undo);
      const apply = () => change(true);
      if (busy) apply();
      else transact(apply, undo);
    };
    owner.cleanup(observeTooltipParent(root, syncParent));
    owner.cleanup(
      observeTooltipGate(root, () => {
        transact(() => {
          if (!tooltipGateEnabled(root)) {
            stopDelay();
            if (readTooltipParent(root)?.open === undefined && !c.controlled && !c.binding)
              desired = false;
          }
          if (ready) change();
        });
      }),
    );
    const resize = new ResizeObserver(scheduleAlign);
    owner.cleanup(presentationCleanup(() => resize.disconnect()));
    resize.observe(trigger);
    const realign = () => {
      flips = {};
      scheduleAlign();
    };
    watchPopupScroll(trigger, realign, owner.signal, () => popup);
    window.addEventListener("resize", realign, { passive: true, signal: owner.signal });
    context.themes.observe(
      root,
      () => {
        if (c.popconfirm)
          run(() => {
            writeTooltipVariables();
            if (open) align();
          });
        else if (open) run(align);
      },
      {
        signal: owner.signal,
        tokens: [
          "motion",
          "sizePopupArrow",
          "borderRadius",
          "marginXXS",
          "zIndexPopupBase",
          "Tooltip.*",
          "Popover.*",
        ],
      },
    );
    owner.cleanup(
      context.events.registerTooltip(root, () => {
        const undo = localCheckpoint();
        transact(align);
        return undo;
      }),
    );
    owner.cleanup(
      context.models.subscribe(() => {
        // A closed static tooltip may already have its final trigger state.
        // Avoid checkpointing every mounted control for an unrelated model.
        if (
          initialized &&
          !open &&
          !popup &&
          !c.binding &&
          !c.titleBinding &&
          !c.overlay &&
          !c.popconfirm &&
          !c.contentSource &&
          !c.unique &&
          !c.fresh &&
          !c.forceRender &&
          !actual() &&
          trigger.getAttribute("aria-describedby") === (description || null) &&
          c.openClass
            .split(/\s+/)
            .every(
              (name) => !name || trigger.classList.contains(name) === originalOpenClasses.has(name),
            )
        )
          return;
        update();
      }, [
        c.binding,
        c.titleBinding,
        c.overlay?.titleBinding,
        c.overlay?.contentBinding,
        c.arrowWhen,
        c.pointAtCenterWhen,
      ]),
    );
    const listen = (name: string, handler: (e: Event) => void) =>
      trigger.addEventListener(name, handler, { signal: owner.signal });
    if (c.triggers.includes("hover")) {
      for (const name of ["mouseenter", "pointerenter"])
        listen(name, () => {
          if (!touched) request(true, c.enterDelay);
        });
      for (const name of ["mouseleave", "pointerleave"])
        listen(name, () => {
          if (!touched) request(false, c.leaveDelay);
        });
    }
    if (c.triggers.includes("focus")) {
      // The default trigger wraps the focusable child. Keep the overlay open
      // when focus moves between controls in the same trigger.
      listen("focusin", () => request(true, 0));
      listen("focusout", (event) => {
        if (
          event instanceof FocusEvent &&
          event.relatedTarget instanceof Node &&
          trigger.contains(event.relatedTarget)
        )
          return;
        request(false, 0);
      });
    }
    const touch =
      c.triggers.includes("touch") ||
      (c.triggers.includes("hover") && !c.triggers.includes("click"));
    if (touch)
      listen("touchstart", () => {
        touched = true;
        request(!open, 0);
      });
    if (c.triggers.includes("click"))
      listen("click", () => {
        request(!open, 0);
        touched = false;
      });
    if (c.triggers.includes("contextMenu"))
      listen("contextmenu", (e) => {
        e.preventDefault();
        request(!open, 0);
      });
    if (touch || c.triggers.includes("click") || c.triggers.includes("contextMenu"))
      for (const name of ["mousedown", "contextmenu"])
        window.addEventListener(
          name,
          (e) => {
            const target = e.composedPath()[0];
            if (
              open &&
              target instanceof Node &&
              !trigger.contains(target) &&
              !(popup && logicalContains(popup, target))
            )
              request(false, 0);
          },
          { capture: true, signal: owner.signal },
        );

    if (group) {
      const unique = group;
      const unregister = unique.register({
        id: root.id,
        get instance() {
          return memberInstance();
        },
        root,
        live: () => !owner.signal.aborted && root.isConnected,
        active: () => (owner.signal.aborted ? open : actual()),
        capture: capturePresentation,
        reparent,
        resume: () => {
          if (popup) context.mountOwned(popup);
        },
        restoreOwned: (saved) => {
          if (popup) context.restoreTree(popup, saved);
        },
        discard: () => {
          stopMotion();
          stopFade();
          releaseEscape?.();
          removePopup();
        },
        dispose: releaseLease,
        take,
        show: showUnique,
        hide: hideUnique,
        checkpoint: localCheckpoint,
        run,
      });
      owner.cleanup(() => {
        const saved = unique.snapshot();
        context.events.onRollback(() => unique.restore(saved));
        unregister(leased);
      });
    }
    owner.cleanup(
      presentationCleanup(() => {
        resize.disconnect();
        removePopup();
      }),
    );
    owner.cleanup(() => {
      if (!initialized) return;
      const previous = retired.get(root),
        previousToken = root.dataset.antgoTooltipCache;
      context.events.onRollback(() => {
        if (previous) retired.set(root, previous);
        else retired.delete(root);
        if (previousToken === undefined) delete root.dataset.antgoTooltipCache;
        else root.dataset.antgoTooltipCache = previousToken;
      });
      const token = crypto.randomUUID();
      root.dataset.antgoTooltipCache = token;
      retired.set(root, {
        token,
        data: snapshot(),
        owned: popup ? context.captureTree(popup) : new Map(),
        portal:
          popup && container ? { node: popup, body: container, holder, back, arrow } : undefined,
      });
    });
    return {
      update,
      snapshot,
      prepareRemoval: (change: TreeChange) => {
        const removed = change.removed.some((tree) => tree === root || logicalContains(tree, root));
        const replaced = change.added.some(
          (tree) =>
            (tree instanceof HTMLElement && tree.id === root.id) ||
            [
              ...tree.querySelectorAll<HTMLElement>(
                "[data-antgo-component='tooltip'],[data-antgo-component='popover']:not([data-antgo-popover-panel])",
              ),
            ].some((n) => n.id === root.id),
        );
        const provider = group?.providerRoot;
        const survivor =
          provider &&
          !change.removed.some((tree) => tree === provider || logicalContains(tree, provider));
        const portal = holder ?? popup;
        if (!removed || (replaced && group?.owns(root)) || !survivor || !group?.keeps(root))
          return { commit: () => {}, rollback: () => {} };
        let committed = false;
        return {
          commit: () => {
            if (committed) return;
            committed = true;
            leasedHasTitle = hasTitle();
            leasedParent = readTooltipParent(root)?.open !== undefined;
            leased = true;
            leaseOwner = provider;
            if (portal) {
              unlink?.();
              unlink = linkPortal(portal, provider as HTMLElement);
            }
          },
          rollback: () => {
            if (!committed) return;
            releaseLease();
            committed = false;
          },
        };
      },
      restore: (saved) => load(saved),
      restoreOwned: (saved) => {
        if (!popup) return;
        const old = saved.get(root.id);
        const previous = old ? retired.get(old.root) : undefined;
        const merged = new Map(previous?.owned ?? []);
        for (const [id, snapshot] of saved) merged.set(id, snapshot);
        context.restoreTree(popup, merged);
        confirmation?.bind(popup);
      },
      afterMount: () => {
        if (ready) {
          confirmation?.bind(popup);
          return;
        }
        // Initialization can take a live sibling's portal, or overwrite its
        // pending slot. Keep that sibling outside the new tree's rollback too.
        const undoUnique = group?.checkpoint(memberInstance()),
          undoTrigger = checkpointDOM(trigger, () => {});
        context.events.onRollback(() => {
          const errors: unknown[] = [];
          for (const undo of [() => undoUnique?.(), undoTrigger]) {
            try {
              undo();
            } catch (error) {
              errors.push(error);
            }
          }
          if (errors.length)
            throw new AggregateError(errors, "tooltip: initial presentation restoration failed");
        });
        ready = true;
        busy = true;
        try {
          let restoreSelection = () => {};
          const previous = retired.get(root);
          if (previous && root.dataset.antgoTooltipCache === previous.token) {
            const kept = previous.portal;
            if (kept) {
              const portal = kept.holder ?? kept.node;
              restoreSelection = captureSelections(portal);
              for (const n of [portal, ...portal.querySelectorAll<HTMLElement>("[id]")])
                if (n.id && findDOMID(n.id))
                  throw Error(`tooltip: retained ID conflicts with document: ${n.id}`);
              popup = kept.node;
              container = kept.body;
              holder = kept.holder;
              back = kept.back;
              arrow = kept.arrow;
              unlink = linkPortal(portal, portalOwner());
              host().append(portal);
              bindPopup(popup);
              context.mountOwned(popup);
              context.restoreTree(popup, previous.owned);
              confirmation?.bind(popup);
            }
            load(previous.data, true, !!kept);
          } else change();
          restoreSelection();
          confirmation?.bind(popup);
          initialized = true;
        } finally {
          busy = false;
        }
      },
    };
  });
