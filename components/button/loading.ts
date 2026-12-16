import { type JSONValue, parseButtonConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, InstanceSnapshot } from "../../internal/browser/runtime/lifecycle";
import {
  type AnimationTimeState,
  animationTimeValue,
  captureAnimationTime,
  restoreAnimationTime,
} from "../../internal/browser/shared/animation-clock";
import { readButtonParent } from "../../internal/browser/shared/button-parent";
import {
  type CSSTransitionState,
  createCSSTransitions,
} from "../../internal/browser/shared/css-transitions";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  quote,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import { applyButtonParentSlot } from "./slots";

type Kind = "default" | "regular" | "custom";
type Phase = "none" | "appear" | "enter" | "leave";
type Step = "none" | "start" | "active" | "activated";
type Declared = {
  tag: "BUTTON" | "A";
  loading: boolean;
  delay: number;
  hasIcon: boolean;
  custom: boolean;
  provider: boolean;
  source: "default" | "local" | "provider";
  transientLoading: boolean;
};
type Spin = AnimationTimeState & {
  path: number[];
  name: string;
  index: number;
};
type Saved = {
  version: number;
  declared: Declared;
  visible: boolean;
  kind: Kind | null;
  mounted: boolean;
  defaultMounted: boolean;
  phase: Phase;
  step: Step;
  frames: number;
  width: number;
  timerPending: boolean;
  remaining: number;
  capturedAt: number;
  transitions: CSSTransitionState[];
  spins: Spin[];
  seedAppear: boolean;
  transient?: boolean;
};
const kinds: Kind[] = ["default", "regular", "custom"];
const phases: Phase[] = ["none", "appear", "enter", "leave"];
const steps: Step[] = ["none", "start", "active", "activated"];
const numericProperties = [
  "opacity",
  "width",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
] as const;
const numericTransitions = createCSSTransitions(numericProperties);
const projected = new WeakMap<
  HTMLElement,
  { prior: Saved | undefined; signature: string | undefined }
>();
const baselines = new WeakMap<HTMLElement, HTMLSpanElement | null>();
// A plan can start a new status from an old physical CSSMotion owner. This is
// transient preparation data, never part of a published snapshot.
const origins = new WeakMap<Saved, Saved>();
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
function bool(root: HTMLElement, name: string): boolean {
  const value = root.getAttribute(name);
  if (value !== "true" && value !== "false") throw Error(`button: invalid ${name}`);
  return value === "true";
}
function read(root: HTMLElement) {
  const config = parseButtonConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  applyButtonParentSlot(root, config);
  if (!Number.isSafeInteger(config.delay) || config.delay < 0)
    throw Error("button: invalid loading delay");
  const source = root.dataset.antgoBtnLoadingIconSource;
  if (source !== "default" && source !== "local" && source !== "provider")
    throw Error("button: invalid loading icon source");
  const declared: Declared = {
    tag: root.tagName as "BUTTON" | "A",
    loading: config.loading,
    delay: config.delay,
    hasIcon: bool(root, "data-antgo-btn-has-icon"),
    custom: bool(root, "data-antgo-btn-custom-loading"),
    provider: bool(root, "data-antgo-btn-provider-loading"),
    source,
    transientLoading: config.transientLoading,
  };
  if ((source === "default") === declared.custom || (source === "provider" && !declared.provider))
    throw Error("button: inconsistent loading icon source");
  const sources = new Map<Kind, HTMLTemplateElement>();
  const live: HTMLSpanElement[] = [];
  for (const node of root.children) {
    if (node.hasAttribute("data-antgo-button-icon-source")) {
      const kind = node.getAttribute("data-antgo-button-icon-source") as Kind;
      if (!(node instanceof HTMLTemplateElement) || !kinds.includes(kind) || sources.has(kind))
        throw Error("button: invalid or duplicate icon source");
      const span = node.content.firstElementChild;
      if (
        node.content.children.length !== 1 ||
        !(span instanceof HTMLSpanElement) ||
        span.dataset.antgoBtnIconKind !== kind ||
        span.dataset.antgoButtonPart !== "icon" ||
        span.dataset.antgoButtonPartOwner !== root.id
      )
        throw Error("button: invalid icon source ownership");
      validatePreparedContent(node.content);
      sources.set(kind, node);
    } else if (node.hasAttribute("data-antgo-btn-icon-kind")) {
      if (
        !(node instanceof HTMLSpanElement) ||
        !kinds.includes(node.dataset.antgoBtnIconKind as Kind)
      )
        throw Error("button: invalid live icon");
      live.push(node);
    }
  }
  const regular = declared.hasIcon && (!declared.loading || declared.delay > 0);
  const custom = declared.custom && (declared.loading || declared.transientLoading);
  if (
    !sources.has("default") ||
    sources.has("regular") !== regular ||
    sources.has("custom") !== custom
  )
    throw Error("button: missing or unreachable loading source");
  if (
    live.length > 1 ||
    live.some(
      (span) =>
        !sources.has(span.dataset.antgoBtnIconKind as Kind) ||
        span.dataset.antgoButtonPartOwner !== root.id,
    )
  )
    throw Error("button: invalid live icon ownership");
  const content = [...root.children].find(
    (node) => node.getAttribute("data-antgo-part") === "button-content",
  );
  if (
    !(
      content instanceof HTMLElement &&
      !(content instanceof HTMLTemplateElement) &&
      content.dataset.antgoButtonPart === "content" &&
      content.dataset.antgoButtonPartOwner === root.id
    ) &&
    !(
      content instanceof HTMLTemplateElement &&
      (root.dataset.antgoBtnHasContent === "false" ||
        content.dataset.antgoButtonScalar === "true") &&
      !content.content.hasChildNodes()
    )
  )
    throw Error("button: missing content insertion boundary");
  return { declared, sources, live: live[0] ?? null, content };
}
export function validateLoading(root: HTMLElement): void {
  read(root);
}

function parseSaved(value: JSONValue | undefined): Saved {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.declared))
    throw Error("button: invalid loading snapshot");
  const d = value.declared;
  if (
    !["BUTTON", "A"].includes(String(d.tag)) ||
    typeof d.loading !== "boolean" ||
    !finite(d.delay) ||
    !Number.isSafeInteger(d.delay) ||
    d.delay < 0 ||
    typeof d.hasIcon !== "boolean" ||
    typeof d.custom !== "boolean" ||
    typeof d.provider !== "boolean" ||
    !["default", "local", "provider"].includes(String(d.source)) ||
    typeof d.transientLoading !== "boolean" ||
    (value.transient !== undefined && typeof value.transient !== "boolean") ||
    typeof value.visible !== "boolean" ||
    (value.kind !== null && !kinds.includes(value.kind as Kind)) ||
    typeof value.mounted !== "boolean" ||
    typeof value.defaultMounted !== "boolean" ||
    !phases.includes(value.phase as Phase) ||
    !steps.includes(value.step as Step) ||
    !finite(value.frames) ||
    !Number.isInteger(value.frames) ||
    value.frames < 0 ||
    value.frames > 2 ||
    !finite(value.width) ||
    value.width < 0 ||
    typeof value.timerPending !== "boolean" ||
    !finite(value.remaining) ||
    value.remaining < 0 ||
    !finite(value.capturedAt) ||
    typeof value.seedAppear !== "boolean" ||
    !Array.isArray(value.transitions) ||
    !Array.isArray(value.spins)
  )
    throw Error("button: invalid loading snapshot fields");
  if (
    (value.transient === true && (!d.transientLoading || !d.loading || d.delay !== 0)) ||
    (value.phase === "none") !== (value.step === "none") ||
    (value.phase !== "none" && value.kind !== "default") ||
    (value.step === "start" || value.step === "active") !== value.frames > 0
  )
    throw Error("button: inconsistent loading motion snapshot");
  const transitions = numericTransitions.validate(value.transitions);
  const spins: Spin[] = value.spins.map((entry) => {
    if (
      !isRecord(entry) ||
      !Array.isArray(entry.path) ||
      entry.path.some((part) => !finite(part) || !Number.isInteger(part) || part < 0) ||
      typeof entry.name !== "string" ||
      !finite(entry.index) ||
      !Number.isInteger(entry.index) ||
      entry.index < 0
    )
      throw Error("button: invalid glyph animation snapshot");
    return {
      path: entry.path as number[],
      name: entry.name,
      index: entry.index,
      ...animationTimeValue(entry),
    };
  });
  return {
    version: 1,
    declared: d as Declared,
    visible: value.visible,
    kind: value.kind as Kind | null,
    mounted: value.mounted,
    defaultMounted: value.defaultMounted,
    phase: value.phase as Phase,
    step: value.step as Step,
    frames: value.frames,
    width: value.width,
    timerPending: value.timerPending,
    remaining: value.remaining,
    capturedAt: value.capturedAt,
    transitions,
    spins,
    seedAppear: value.seedAppear,
    ...(value.transient === undefined ? {} : { transient: value.transient }),
  };
}
const logicalKind = (visible: boolean, declared: Declared): Kind | null => {
  if (visible) return declared.custom ? "custom" : "default";
  return declared.hasIcon ? "regular" : null;
};
function plan(d: Declared, previous: Saved | undefined, motion: boolean | "prepare"): Saved {
  const now = performance.now();
  let visible = d.loading && d.delay === 0;
  if (d.loading && d.delay > 0 && previous) visible = previous.visible;
  let timerPending = d.loading && d.delay > 0;
  let remaining = timerPending ? d.delay : 0;
  const unchangedDelay =
    previous && previous.declared.loading === d.loading && previous.declared.delay === d.delay;
  if (unchangedDelay) {
    timerPending = previous.timerPending;
    remaining = timerPending ? Math.max(0, previous.remaining - (now - previous.capturedAt)) : 0;
  }
  const state: Saved = {
    version: 1,
    declared: d,
    visible,
    kind: logicalKind(visible, d),
    mounted: previous?.mounted ?? false,
    defaultMounted: !d.hasIcon && (!visible || !d.custom),
    phase: "none",
    step: "none",
    frames: 0,
    width: 0,
    timerPending,
    remaining,
    capturedAt: now,
    transitions: [],
    spins: [],
    seedAppear: false,
  };
  const sameMotionOwner =
    previous?.defaultMounted &&
    state.defaultMounted &&
    previous.declared.tag === d.tag &&
    !previous.declared.hasIcon &&
    !d.hasIcon;
  if (
    previous &&
    visible === previous.visible &&
    sameMotionOwner &&
    previous.kind === "default" &&
    previous.phase !== "none"
  ) {
    state.kind = "default";
    state.phase = previous.phase;
    state.step = previous.step;
    state.frames = previous.frames;
    state.width = previous.width;
    state.transitions = previous.transitions;
    state.spins = previous.spins;
    state.capturedAt = previous.capturedAt;
    return state;
  }
  if (
    previous?.kind === "default" &&
    state.kind === "default" &&
    previous.declared.tag === d.tag &&
    previous.declared.hasIcon === d.hasIcon
  ) {
    state.spins = previous.spins;
    state.capturedAt = previous.capturedAt;
    if (visible === previous.visible) {
      state.transitions = previous.transitions;
    }
  }
  if (motion === false || !state.mounted || d.hasIcon) return state;
  if (visible && state.kind === "default" && (!previous?.visible || !sameMotionOwner)) {
    state.phase = sameMotionOwner ? "enter" : "appear";
  } else if (!visible && previous?.visible && !d.provider) {
    state.kind = "default";
    state.defaultMounted = true;
    state.phase = "leave";
    state.seedAppear =
      previous.kind !== "default" || !previous.defaultMounted || previous.declared.tag !== d.tag;
  }
  if (state.phase !== "none") {
    state.step = "start";
    state.frames = 2;
    if (previous?.kind === "default" && sameMotionOwner) origins.set(state, previous);
  }
  return state;
}
const motionEnabled = (root: HTMLElement, context: ComponentContext) =>
  context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
function cloneSource(sources: Map<Kind, HTMLTemplateElement>, kind: Kind): HTMLSpanElement {
  const source = sources.get(kind)?.content.firstElementChild;
  if (!(source instanceof HTMLSpanElement)) throw Error(`button: missing ${kind} icon source`);
  return source.cloneNode(true) as HTMLSpanElement;
}
function motionClasses(name: string, phase: Exclude<Phase, "none">, step: Step | "prepare") {
  const status = `${name}-${phase}`;
  return [status, `${status}-${step === "activated" ? "active" : step}`, name];
}
function projectBranch(root: HTMLElement, state: Saved) {
  const { sources, content } = read(root);
  for (const node of [...root.children])
    if (node.hasAttribute("data-antgo-btn-icon-kind")) node.remove();
  if (state.kind) {
    const span = cloneSource(sources, state.kind);
    if (state.phase !== "none") {
      const name = `${root.dataset.antgoPrefix}-loading-icon-motion`;
      span.classList.add(...motionClasses(name, state.phase, "prepare"));
    }
    root.insertBefore(span, content);
  }
}
export function projectLoading(
  root: HTMLElement,
  previous: JSONValue | undefined,
  preserve: boolean,
): void {
  // Connected trees already own their descendants. Projection is a pure preview
  // of a new fragment; live trees restore through the mounted controller.
  if (root.isConnected) return;
  const current = read(root);
  if (!baselines.has(root))
    baselines.set(root, current.live ? (current.live.cloneNode(true) as HTMLSpanElement) : null);
  for (const node of [...root.children])
    if (node.hasAttribute("data-antgo-btn-icon-kind")) node.remove();
  const baseline = baselines.get(root);
  if (baseline) root.insertBefore(baseline.cloneNode(true), current.content);
  const old = preserve ? parseSaved(previous) : undefined;
  // Region projects before it admits new theme scopes. Prepare only physical
  // branches here; the default glyph has no managed children. Actual motion
  // policy is required from the installed scope when the controller mounts.
  projectBranch(root, plan(current.declared, old, "prepare"));
  projected.set(root, { prior: old, signature: old ? JSON.stringify(old) : undefined });
}

function pathTo(root: Element, node: Element): number[] {
  const path: number[] = [];
  for (let current = node; current !== root; ) {
    const parent = current.parentElement;
    if (!parent) throw Error("button: detached glyph animation owner");
    path.unshift([...parent.children].indexOf(current));
    current = parent;
  }
  return path;
}
function locate(root: Element, path: number[]): Element {
  let node = root;
  for (const index of path) {
    const child = node.children[index];
    if (!child) throw Error("button: missing restored glyph animation owner");
    node = child;
  }
  return node;
}
function animations(node: HTMLSpanElement) {
  const spins: Spin[] = [];
  if (typeof CSSAnimation === "undefined" || typeof node.getAnimations !== "function")
    throw Error("button: loading animation snapshot API unavailable");
  const seen = new Map<Element, Map<string, number>>();
  const liveAnimations = node.getAnimations({ subtree: true });
  for (const animation of liveAnimations) {
    if (!(animation.effect instanceof KeyframeEffect)) continue;
    const target = animation.effect.target;
    if (!(target instanceof Element)) continue;
    if (animation instanceof CSSAnimation) {
      const names = seen.get(target) ?? new Map<string, number>();
      const index = names.get(animation.animationName) ?? 0;
      names.set(animation.animationName, index + 1);
      seen.set(target, names);
      spins.push({
        path: pathTo(node, target),
        name: animation.animationName,
        index,
        ...captureAnimationTime(animation),
      });
    }
  }
  return { spins };
}

export function mountLoading(
  root: HTMLElement,
  context: ComponentContext,
  onChange: (visible: boolean) => void,
) {
  let { declared, sources, content } = read(root);
  const config = parseButtonConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const dynamicIconClasses = new Set(
    config.semantics?.flatMap((state) => (state.classNames.icon ?? "").split(/[\t\n\r\f ]+/)),
  );
  const sourceClassNames = new Set(
    [...cloneSource(sources, "default").classList].filter((name) => !dynamicIconClasses.has(name)),
  );
  const projection = projected.get(root);
  projected.delete(root);
  baselines.delete(root);
  let state = plan(declared, projection?.prior, motionEnabled(root, context));
  let skipRestore = projection?.signature;
  let live = read(root).live;
  let fresh = state.phase !== "none";
  let tracking = false;
  let disposed = false;
  let setup = true;
  let busy = false;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let deadline = 0;
  let sheet: ReturnType<typeof ownMutableStyle> | undefined;
  const events = new AbortController();
  const prefix = root.dataset.antgoPrefix;
  if (!prefix) throw Error("button: missing loading prefix");
  const motionName = `${prefix}-loading-icon-motion`;
  const selector = `${`[id="${quote(root.id)}"]`.repeat(12)}>[data-antgo-btn-icon-kind="default"]`;
  const clearWork = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    deadline = 0;
  };
  const css = (values: Record<string, string>) => {
    let declarations = "";
    for (const [property, value] of Object.entries(values)) {
      validateCSSProperty(property);
      declarations += `${property}:${cssValue(value)};`;
    }
    return `${selector}{${declarations}}`;
  };
  const write = (values: Record<string, string> | null) => {
    if (!values) {
      sheet?.dispose();
      sheet = undefined;
      return;
    }
    if (!sheet) sheet = ownMutableStyle(root, "button-loading", "/* button loading motion */");
    sheet.write(css(values));
  };
  const removeMotionClasses = (node: HTMLSpanElement) => {
    const selected = config.semantics?.find((state) => state.key === root.dataset.antgoButtonState);
    const authored = new Set([
      ...(selected?.classNames.icon ?? "").split(/[\t\n\r\f ]+/),
      ...sourceClassNames,
    ]);
    const remove = (name: string) => {
      if (!authored.has(name)) node.classList.remove(name);
    };
    for (const phase of ["appear", "enter", "leave"])
      for (const name of [phase, `${phase}-prepare`, `${phase}-start`, `${phase}-active`])
        remove(`${motionName}-${name}`);
    remove(motionName);
  };
  const classes = (phase: Phase, step: Step | "prepare") => {
    if (!live) return;
    removeMotionClasses(live);
    if (phase === "none") {
      delete live.dataset.antgoButtonMotionClasses;
      return;
    }
    const names = motionClasses(motionName, phase, step);
    live.dataset.antgoButtonMotionClasses = names.join(" ");
    live.classList.add(...names);
  };
  const values = (): Record<string, string> | null => {
    if (state.phase === "none") return null;
    const collapsed = state.phase === "leave" ? state.step !== "start" : state.step === "start";
    return {
      width: `${collapsed ? 0 : state.width}px`,
      opacity: collapsed ? "0" : "1",
      transform: `scale(${collapsed ? 0 : 1})`,
    };
  };
  const change = (run: () => void) => {
    if (!live || fresh || tracking) {
      run();
      if (live && fresh) {
        fresh = false;
        numericTransitions.capture(live);
      }
      return;
    }
    tracking = true;
    try {
      numericTransitions.change(live, run);
    } finally {
      tracking = false;
    }
  };
  const paint = (track = true) => {
    if (track) {
      change(() => paint(false));
      return;
    }
    classes(state.phase, state.step);
    write(values());
  };
  const report = (work: () => void) => {
    if (disposed) return;
    try {
      work();
    } catch (error) {
      context.report(error);
    }
  };
  const capture = (): Saved => {
    const effects = live?.dataset.antgoBtnIconKind === "default" ? animations(live) : { spins: [] };
    return {
      ...state,
      declared: { ...state.declared },
      transitions:
        live?.dataset.antgoBtnIconKind === "default"
          ? numericTransitions.capture(live, state.phase !== "none")
          : [],
      spins: effects.spins,
      remaining: timer === undefined ? 0 : Math.max(0, deadline - performance.now()),
      timerPending: timer !== undefined,
      capturedAt: performance.now(),
    };
  };
  const rebuildEffects = (saved: Saved) => {
    if (!live || state.kind !== "default") return;
    if (saved.transitions.length) {
      numericTransitions.restore(live, saved.transitions, write, { ...values() });
      if (state.phase === "none") write(null);
    }
    for (const spin of saved.spins) {
      const target = locate(live, spin.path);
      const matches = live
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation instanceof CSSAnimation &&
            animation.animationName === spin.name &&
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target === target,
        );
      const animation = matches[spin.index];
      if (!(animation instanceof CSSAnimation))
        throw Error("button: cannot restore loading glyph animation");
      restoreAnimationTime(animation, spin, events.signal);
    }
  };
  const replace = (kind: Kind | null, force: boolean, owned: boolean) => {
    const oldKind = live?.dataset.antgoBtnIconKind;
    if (oldKind === kind && !force) return false;
    if (live) numericTransitions.clear(live);
    const next = kind ? cloneSource(sources, kind) : null;
    const reuse = live && next && oldKind !== "default" && kind !== "default";
    if (owned && live) context.destroyOwned(live);
    if (reuse && live && next) {
      for (const attribute of [...live.attributes]) live.removeAttribute(attribute.name);
      for (const attribute of next.attributes) live.setAttribute(attribute.name, attribute.value);
      live.replaceChildren(...next.childNodes);
    } else {
      live?.remove();
      live = next;
      if (live) root.insertBefore(live, content);
    }
    if (live && kind === "default" && state.phase !== "none") {
      fresh = true;
      classes(state.phase, "prepare");
      if (state.phase !== "leave" && state.step === "start") write(values());
    }
    if (!setup) onChange(state.visible);
    if (owned && live) context.mountOwned(live);
    return true;
  };
  const initializePhase = () => {
    if (state.phase === "none") {
      paint();
      return;
    }
    if (!live) throw Error("button: loading motion has no live default icon");
    const origin = origins.get(state);
    if (origin) {
      const next = state;
      origins.delete(next);
      state = origin;
      try {
        paint(false);
        rebuildEffects(origin);
        fresh = false;
      } finally {
        state = next;
      }
    }
    change(() => {
      if (state.seedAppear) {
        write(null);
        classes("appear", "prepare");
        if (!live) throw Error("button: missing appearing icon");
        void live.offsetWidth;
        state.seedAppear = false;
      } else classes(state.phase, "prepare");
      if (state.phase === "leave" && state.step === "start") {
        if (!live) throw Error("button: missing leaving icon");
        state.width = live.scrollWidth;
      }
      paint(false);
    });
  };
  const scheduleFrame = () => {
    if (disposed || frame || !state.frames) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      report(() =>
        transact(() => {
          state.frames--;
          if (state.frames > 0) {
            scheduleFrame();
            return;
          }
          if (state.step === "start") {
            state.step = "active";
            if (state.phase !== "leave") {
              if (!live) throw Error("button: missing entering icon");
              state.width = live.scrollWidth;
            }
            state.frames = 2;
            paint();
            scheduleFrame();
          } else if (state.step === "active") {
            state.step = "activated";
            classes(state.phase, state.step);
            if (transientLeaveEnded()) completeMotion();
          }
        }),
      );
    });
  };
  const scheduleTimer = () => {
    if (!state.timerPending || disposed) return;
    deadline = performance.now() + state.remaining;
    timer = setTimeout(() => {
      timer = undefined;
      deadline = 0;
      report(() =>
        transact(() => {
          state.timerPending = false;
          state.remaining = 0;
          if (state.visible) return;
          const old = capture();
          old.timerPending = false;
          old.remaining = 0;
          const desired = plan({ ...declared, delay: 0 }, old, motionEnabled(root, context));
          desired.declared = declared;
          desired.timerPending = false;
          desired.remaining = 0;
          apply(desired, true);
        }),
      );
    }, state.remaining);
  };
  const apply = (next: Saved, owned: boolean) => {
    const previous = state;
    clearWork();
    state = next;
    const sameDefault =
      previous.kind === "default" &&
      next.kind === "default" &&
      previous.declared.hasIcon === next.declared.hasIcon;
    const replaced = replace(
      next.kind,
      previous.kind === "default" && next.kind === "default" && !sameDefault,
      owned,
    );
    if (!setup && !replaced) onChange(state.visible);
    if (next.phase !== "none" && next.transitions.length === 0 && next.step === "start")
      initializePhase();
    else {
      paint();
      rebuildEffects(next);
    }
    state.transitions = [];
    state.spins = [];
    scheduleFrame();
    scheduleTimer();
  };
  const transact = (work: () => void) => {
    if (busy) throw Error("button: reentrant loading transition");
    const saved = capture();
    const old = live;
    const dom = checkpointDOM(root);
    const model = context.models.snapshot();
    const focus = captureFocus();
    const styleOrder = context.themes.styleOrder();
    const native = context.checkpointNative();
    const snapshots: Map<string, InstanceSnapshot> = old ? context.captureTree(old) : new Map();
    const regions = old ? context.checkpointRegions(old) : undefined;
    const batch = context.models.batch();
    const publication = context.events.publication();
    busy = true;
    try {
      work();
      batch.commit();
    } catch (error) {
      const errors: unknown[] = [error];
      const attempt = (action: () => void) => {
        try {
          action();
        } catch (cause) {
          errors.push(cause);
        }
      };
      clearWork();
      if (live) attempt(() => context.destroyOwned(live as HTMLSpanElement));
      attempt(() => context.models.restore(model));
      if (regions) attempt(regions);
      attempt(dom);
      live = old;
      state = saved;
      fresh = false;
      if (old) {
        attempt(() => context.mountOwned(old));
        attempt(() => context.restoreTree(old, snapshots));
      }
      attempt(() => paint(false));
      attempt(() => rebuildEffects(saved));
      if (!setup) attempt(() => onChange(state.visible));
      attempt(() => batch.rollback());
      attempt(() => context.models.refresh());
      attempt(() => restoreFocus(focus));
      attempt(() => publication.rollback());
      attempt(() => context.themes.restoreStyleOrder(styleOrder));
      attempt(native);
      scheduleFrame();
      scheduleTimer();
      if (errors.length > 1)
        throw new AggregateError(errors, "button: loading transition and rollback failed");
      throw error;
    } finally {
      busy = false;
    }
    publication.commit();
  };
  const completeMotion = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    state.phase = "none";
    state.step = "none";
    state.frames = 0;
    state.width = 0;
    state.kind = logicalKind(state.visible, declared);
    replace(state.kind, false, true);
    paint();
    onChange(state.visible);
  };
  const finish = (event: Event) => {
    if (event.target !== live || (state.step !== "active" && state.step !== "activated")) return;
    report(() => transact(completeMotion));
  };
  // Closing a cached popup can cancel the wrapper's transitions, or prevent
  // them from starting. Reversals can cancel one transition while another runs.
  const transientLeaveEnded = () =>
    declared.transientLoading &&
    state.phase === "leave" &&
    state.step === "activated" &&
    live !== null &&
    !live
      .getAnimations()
      .some(
        (a) =>
          (a instanceof CSSTransition || a instanceof CSSAnimation) &&
          (a.pending || a.playState === "running" || a.playState === "paused"),
      );
  const cancelled = (event: Event) => {
    if (event.target !== live) return;
    report(() => {
      if (transientLeaveEnded()) transact(completeMotion);
    });
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearWork();
    events.abort();
    if (live) removeMotionClasses(live);
    sheet?.dispose();
    sheet = undefined;
    if (live) numericTransitions.clear(live);
  };
  try {
    replace(state.kind, false, false);
    if (state.phase !== "none" && state.transitions.length === 0 && state.step === "start")
      initializePhase();
    else {
      paint();
      rebuildEffects(state);
    }
    state.transitions = [];
    state.spins = [];
    root.addEventListener("transitionend", finish, { signal: events.signal });
    root.addEventListener("animationend", finish, { signal: events.signal });
    if (declared.transientLoading) {
      root.addEventListener("transitioncancel", cancelled, { signal: events.signal });
      root.addEventListener("animationcancel", cancelled, { signal: events.signal });
    }
    scheduleFrame();
    scheduleTimer();
    context.events.afterCommit(() => {
      if (!disposed) state.mounted = true;
    });
    setup = false;
  } catch (error) {
    try {
      dispose();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], "button: loading setup cleanup failed");
    }
    throw error;
  }
  return {
    visible: () => state.visible,
    transient: () => state.transient === true,
    setTransient(value: boolean) {
      if (disposed) throw Error("button: disposed loading controller");
      if (!declared.transientLoading) throw Error("button: transient loading was not prepared");
      if (typeof value !== "boolean") throw Error("button: invalid transient loading value");
      if ((state.transient === true) === value) return;
      const previous = capture();
      const previousLive = live;
      const dom = previousLive ? checkpointDOM(previousLive) : undefined;
      const snapshots = previousLive
        ? context.captureTree(previousLive)
        : new Map<string, InstanceSnapshot>();
      const regions = previousLive ? context.checkpointRegions(previousLive) : undefined;
      const focus = captureFocus();
      const effective = value ? { ...declared, loading: true, delay: 0 } : declared;
      let motion = motionEnabled(root, context);
      if (!value && previousLive && (previous.phase === "enter" || previous.phase === "appear")) {
        // A fast reply can reverse the icon before it expands. Both endpoints
        // are then collapsed, so the browser has no leave transition to finish.
        const style = getComputedStyle(previousLive);
        if (style.opacity === "0" && style.width === "0px") motion = false;
      }
      const next = plan(effective, previous, motion);
      if (value) next.transient = true;
      transact(() => apply(next, true));
      // An outer transaction may fail after this transition committed. Retain
      // the original icon nodes and their native caller state for that rollback.
      return () => {
        if (disposed) return;
        if (busy) throw Error("button: reentrant transient loading rollback");
        const errors: unknown[] = [];
        const attempt = (work: () => void) => {
          try {
            work();
          } catch (error) {
            errors.push(error);
          }
        };
        const batch = context.models.batch();
        const publication = context.events.publication();
        busy = true;
        try {
          clearWork();
          if (live) {
            const current = live;
            attempt(() => context.destroyOwned(current));
            attempt(() => numericTransitions.clear(current));
            if (current !== previousLive) attempt(() => current.remove());
          }
          if (regions) attempt(regions);
          if (dom) attempt(dom);
          live = previousLive;
          state = {
            ...previous,
            remaining: previous.timerPending
              ? Math.max(0, previous.remaining - (performance.now() - previous.capturedAt))
              : 0,
            capturedAt: performance.now(),
          };
          fresh = false;
          if (previousLive) {
            attempt(() => root.insertBefore(previousLive, content));
            attempt(() => context.mountOwned(previousLive));
            attempt(() => context.restoreTree(previousLive, snapshots));
          }
          attempt(() => paint(false));
          attempt(() => rebuildEffects(state));
          attempt(() => onChange(state.visible));
          attempt(() => batch.commit());
          attempt(() => restoreFocus(focus));
          scheduleFrame();
          scheduleTimer();
        } finally {
          busy = false;
          attempt(() => publication.rollback());
        }
        if (errors.length)
          throw new AggregateError(errors, "button: transient loading rollback failed");
      };
    },
    snapshot: (): JSONValue => capture() as unknown as JSONValue,
    restore(value: JSONValue) {
      const previous = parseSaved(value);
      if (readButtonParent(root)?.slot) {
        const next = read(root);
        declared = next.declared;
        sources = next.sources;
        content = next.content;
        live = next.live;
      }
      const signature = JSON.stringify(previous);
      if (skipRestore === signature) {
        skipRestore = undefined;
        return;
      }
      skipRestore = undefined;
      if (previous.transient && !declared.transientLoading)
        throw Error("button: transient snapshot is unsupported by this declaration");
      const effective = previous.transient ? { ...declared, loading: true, delay: 0 } : declared;
      const next = plan(effective, previous, motionEnabled(root, context));
      if (previous.transient) next.transient = true;
      transact(() => apply(next, true));
    },
    update() {
      if (
        (root.dataset.antgoButtonFamily === "floatbutton" || readButtonParent(root)?.slot) &&
        !declared.loading &&
        !state.visible
      ) {
        const next = read(root);
        if (next.declared.hasIcon !== declared.hasIcon) {
          declared = next.declared;
          sources = next.sources;
          content = next.content;
          live = next.live;
          const projected = plan(declared, state, motionEnabled(root, context));
          transact(() => apply(projected, true));
        }
      }
      // A changed supportMotion alone does not reset rc-motion's existing phase.
      // It is sampled only when a later visible change selects the next status.
    },
    dispose,
  };
}
