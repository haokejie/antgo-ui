import {
  type JSONValue,
  parseBackTopConfig,
  parseContainerTarget,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  resolveScrollTarget,
  subscribeScrollTarget,
  validateScrollTarget,
} from "../../internal/browser/shared/container-target";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  createScrollRun,
  getScroll,
  type ScrollRunState,
  type ScrollTarget,
} from "../../internal/browser/shared/scroll";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/backtopstyles/rules.json";
import { createScrollThrottle } from "./logic";

const projected = new WeakMap<HTMLElement, JSONValue>();
const targets = new WeakMap<object, ScrollTarget>();
type Saved = {
  kind: "backtop";
  version: 1;
  visible: boolean;
  listeningHeight: number;
  zeroRuntime: boolean;
  motion: JSONValue;
  target: JSONValue;
  pending: { pending: true } | null;
  runs: ScrollRunState[];
};
function shape(raw: unknown): Saved {
  if (
    !isRecord(raw) ||
    Object.keys(raw).sort().join() !==
      "kind,listeningHeight,motion,pending,runs,target,version,visible,zeroRuntime" ||
    raw.kind !== "backtop" ||
    raw.version !== 1 ||
    typeof raw.visible !== "boolean" ||
    typeof raw.zeroRuntime !== "boolean" ||
    typeof raw.listeningHeight !== "number" ||
    !Number.isFinite(raw.listeningHeight) ||
    !isRecord(raw.motion) ||
    !Array.isArray(raw.runs) ||
    !(raw.pending === null || isRecord(raw.pending))
  )
    throw Error("backtop: invalid snapshot");
  if (
    raw.pending !== null &&
    (Object.keys(raw.pending).join() !== "pending" || raw.pending.pending !== true)
  )
    throw Error("backtop: invalid scroll frame");
  if (raw.target !== null) validateScrollTarget(parseContainerTarget(raw.target));
  for (const run of raw.runs)
    if (
      !isRecord(run) ||
      Object.keys(run).sort().join() !== "duration,from,start,to" ||
      [run.from, run.to, run.start, run.duration].some(
        (value) => typeof value !== "number" || !Number.isFinite(value),
      ) ||
      typeof run.duration !== "number" ||
      run.duration <= 0 ||
      run.to !== 0
    )
      throw Error("backtop: invalid scroll run");
  return raw as Saved;
}
function read(root: HTMLElement) {
  const config = parseBackTopConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    source = root.nextElementSibling;
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    !(source instanceof HTMLTemplateElement) ||
    source.id !== root.dataset.antgoBacktopSource ||
    source.dataset.antgoBacktopSourceOwner !== root.id
  )
    throw Error("backtop: invalid owner/source");
  validateScrollTarget(config.target);
  validateDOMEvents(config.events);
  const nodes = [...(root.hasChildNodes() ? root.childNodes : source.content.childNodes)],
    candidates = nodes.flatMap((node) =>
      node instanceof Element
        ? [
            ...(node.matches(`[data-antgo-backtop-child="${CSS.escape(root.id)}"]`) ? [node] : []),
            ...node.querySelectorAll(`[data-antgo-backtop-child="${CSS.escape(root.id)}"]`),
          ]
        : [],
    );
  if (candidates.length !== (config.childRef ? 1 : 0))
    throw Error("backtop: Child renderer must forward attrs to one Element");
  const child = candidates[0];
  if (child && !nodes.includes(child)) throw Error("backtop: motion ref must be a child root");
  return {
    config,
    prefix,
    source,
    nodes,
    child,
    base: new Set(
      (child?.getAttribute("data-antgo-backtop-baseclass") ?? "").split(/\s+/).filter(Boolean),
    ),
    styles: prepareSemanticStyle(root.id, config.semantics, ["root", "child"], {
      ownerWeight: 4,
      ownedParts: true,
    }),
  };
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
function paintChild(c: ReturnType<typeof read>, classes: string[]) {
  if (c.child)
    c.child.setAttribute(
      "class",
      [...classes, ...[...c.base].filter((name) => !classes.includes(name))].join(" "),
    );
}
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (!preserve) return;
  const saved = shape(previous),
    c = read(root),
    abort = new AbortController(),
    motion = createPopupMotion({
      signal: abort.signal,
      name: () => `${c.config.rootPrefix}-fade`,
      enabled: () => true,
      present: () => root.isConnected,
      commit: (action) => action(),
    });
  motion.restore(saved.motion);
  const destination = motion.displayed() ? root : c.source.content;
  for (const node of c.nodes) destination.append(node);
  paintChild(c, motion.classes());
  projected.set(root, previous as JSONValue);
  motion.dispose();
  abort.abort();
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root),
      { config, source, nodes, child, prefix } = c,
      initial = projected.get(root);
    context.events.devWarning(root, config.warnings);
    projected.delete(root);
    const preserved = initial === undefined ? undefined : shape(initial);
    owner.cleanup(c.styles.mount(root));
    let visible = preserved?.visible ?? config.visibilityHeight === 0,
      listeningHeight = preserved?.listeningHeight ?? config.visibilityHeight,
      zero = preserved?.zeroRuntime ?? config.zeroRuntime,
      hash = config.hashClass,
      ready = false,
      working = false,
      pending = false,
      mounted = nodes.some((node) => node.parentNode === root);
    const target = (): ScrollTarget => resolveScrollTarget(root, config.target);
    const runMap = new Map<ReturnType<typeof createScrollRun>, ScrollTarget>();
    const stopRuns = () => {
      for (const run of runMap.keys()) run.cancel();
      runMap.clear();
    };
    owner.cleanup(stopRuns);
    const motion = createPopupMotion({
      signal: owner.signal,
      name: () => `${config.rootPrefix}-fade`,
      enabled: () =>
        context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
      appear: () => !ready,
      present: () => root.isConnected,
      commit: (action) => safe(() => mutate(action)),
    });
    owner.cleanup(motion.dispose);
    if (child) motion.bind(child);
    if (preserved) motion.restore(preserved.motion);
    function theme() {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!zero)
        activateStructuralStyle(
          "backtop",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
          config.iconPrefix,
          scope,
        );
    }
    const throttle = createScrollThrottle<ScrollTarget>((container) =>
      safe(() => {
        const next = getScroll(container) >= listeningHeight;
        if (next !== visible)
          mutate(() => {
            visible = next;
          });
      }),
    );
    owner.cleanup(throttle.cancel);
    function begin(container: ScrollTarget, state?: ScrollRunState) {
      const duration =
        state?.duration ??
        (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : config.duration);
      if (duration <= 0) {
        createScrollRun({ target: container, to: 0, duration });
        return;
      }
      if (owner.signal.aborted) return;
      const run = createScrollRun({
        target: container,
        to: 0,
        duration,
        signal: owner.signal,
        ...(state ? { from: state.from, start: state.start } : {}),
        onFinish() {
          runMap.delete(run);
        },
        onError(error) {
          runMap.delete(run);
          context.report(error);
        },
      });
      runMap.set(run, container);
    }
    function capture(): JSONValue {
      const waiting = throttle.snapshot();
      let savedPending: JSONValue | null = null;
      if (waiting) {
        savedPending = { pending: true };
        targets.set(savedPending, waiting.value);
      }
      const runs = [...runMap].map(([run, container]) => {
        const state = run.snapshot();
        targets.set(state, container);
        return state;
      });
      return {
        kind: "backtop",
        version: 1,
        visible,
        listeningHeight,
        zeroRuntime: zero,
        motion: motion.snapshot(),
        target: config.target ?? null,
        pending: savedPending,
        runs,
      };
    }
    function restoreRuns(saved: Saved) {
      stopRuns();
      for (const run of saved.runs) {
        if (!targets.has(run)) throw Error("backtop: scroll snapshot lost its native target");
        begin(targets.get(run) ?? null, run);
      }
    }
    function prepareSaved(raw: JSONValue) {
      const saved = shape(raw);
      visible = saved.visible;
      zero = saved.zeroRuntime;
      motion.restore(saved.motion);
      const same = equalJSON(saved.target, config.target ?? null);
      listeningHeight = same ? saved.listeningHeight : config.visibilityHeight;
      return { saved, same };
    }
    function restore(raw: JSONValue) {
      const { saved, same } = prepareSaved(raw);
      throttle.cancel();
      theme();
      paint();
      restoreRuns(saved);
      if (!same) throttle.request(target());
      else if (saved.pending !== null) {
        if (!targets.has(saved.pending))
          throw Error("backtop: scroll frame lost its native target");
        throttle.request(targets.get(saved.pending) ?? null);
      }
    }
    function destroyChildren() {
      for (const node of nodes) if (node instanceof Element) context.destroyOwned(node);
      const comments = nodes.filter(
        (node): node is Comment =>
          node instanceof Comment && node.data.startsWith("antgo-token-consumer "),
      );
      if (comments.length) {
        const fragment = document.createDocumentFragment();
        fragment.append(...comments);
        context.destroyOwned(fragment);
      }
    }
    function paint() {
      motion.sync(visible);
      paintChild(c, motion.classes());
      if (motion.displayed()) {
        for (const node of nodes) if (node.parentNode !== root) root.append(node);
        if (!mounted && ready) context.mountOwned(root);
        mounted = true;
      } else {
        if (mounted && ready) destroyChildren();
        for (const node of nodes) source.content.append(node);
        mounted = false;
      }
      motion.afterPaint();
    }
    function mutate(action?: () => void) {
      if (working) {
        pending = true;
        action?.();
        return;
      }
      do {
        pending = false;
        const saved = capture(),
          undoRoot = checkpointDOM(root),
          undoSource = checkpointDOM(source),
          models = context.models.snapshot(),
          focus = captureFocus(),
          order = context.themes.styleOrder(),
          native = context.checkpointNative(),
          old = context.captureTree(root),
          wasMounted = mounted,
          batch = context.models.batch(),
          publication = context.events.publication();
        working = true;
        try {
          action?.();
          paint();
          batch.commit();
        } catch (error) {
          const errors: unknown[] = [error];
          const attempt = (undo: () => void) => {
            try {
              undo();
            } catch (cause) {
              errors.push(cause);
            }
          };
          if (mounted && !wasMounted) attempt(destroyChildren);
          attempt(() => context.models.restore(models));
          attempt(undoRoot);
          attempt(undoSource);
          attempt(() => {
            prepareSaved(saved);
            mounted = wasMounted;
            paintChild(c, motion.classes());
            theme();
          });
          if (wasMounted) {
            attempt(() => context.mountOwned(root));
            attempt(() => context.restoreTree(root, old));
          }
          attempt(() => batch.rollback());
          attempt(() => context.models.refresh());
          attempt(() => context.themes.restoreStyleOrder(order));
          attempt(() => restoreFocus(focus));
          attempt(() => publication.rollback());
          attempt(() => restoreRuns(shape(saved)));
          attempt(() => motion.afterPaint());
          attempt(native);
          pending = false;
          if (errors.length > 1)
            throw new AggregateError(errors, "backtop: presentation rollback failed");
          throw error;
        } finally {
          working = false;
        }
        publication.commit();
        action = undefined;
      } while (pending);
    }
    function safe(action: () => void) {
      try {
        action();
      } catch (error) {
        context.report(error);
      }
    }
    root.addEventListener(
      "click",
      (event) =>
        safe(() => {
          begin(target());
          if (config.onClick)
            context.events.emit(root, "backtop.click", config.onClick, domSnapshot(root, event));
        }),
      { signal: owner.signal },
    );
    mountDOMEvents(root, config.events, context, owner.signal);
    subscribeScrollTarget(root, config.target, owner.signal, (next, changed) => {
      if (changed) {
        stopRuns();
        throttle.cancel();
      }
      throttle.request(next);
    });
    context.themes.observe(
      root,
      () =>
        safe(() => {
          theme();
          mutate();
        }),
      { signal: owner.signal, tokens: ["motion", "screen*"] },
    );
    owner.cleanup(() => {
      if (mounted) destroyChildren();
      for (const node of nodes) source.content.append(node);
    });
    theme();
    paint();
    return {
      update() {
        safe(() => {
          theme();
          if (working) pending = true;
          else mutate();
        });
      },
      snapshot: capture,
      restore,
      restoreOwned(saved) {
        if (mounted)
          for (const node of nodes) if (node instanceof Element) context.restoreTree(node, saved);
      },
      afterMount() {
        if (ready) return;
        ready = true;
        if (preserved) {
          restore(initial as JSONValue);
        } else safe(() => mutate());
        if (!preserved) throttle.request(target());
      },
      native: {
        snapshot: () => motion.snapshot(),
        restore: (raw) => {
          motion.restore(raw);
          paintChild(c, motion.classes());
          motion.afterPaint();
        },
      },
    };
  });
