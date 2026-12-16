import { parseFloatBackTopConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  resolveScrollTarget,
  subscribeScrollTarget,
  validateScrollTarget,
} from "../../internal/browser/shared/container-target";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { equalJSON } from "../../internal/browser/shared/json";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  easeInOutCubic,
  getScroll,
  type ScrollTarget,
  scrollProgress,
  setScroll,
} from "../../internal/browser/shared/scroll";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { clickData, hasControl, registerControl, tokens, visualChange } from "./common";

type Run = { from: number; start: number; duration: number; target: ScrollTarget; frame: number };
function read(root: HTMLElement) {
  if (!(root instanceof HTMLTemplateElement) || root.dataset.antgoFloatKind !== "backtop")
    throw Error("floatbutton: invalid BackTop root");
  const config = parseFloatBackTopConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  validateScrollTarget(config.target);
  let button = root.content.querySelector<HTMLElement>(`#${CSS.escape(config.buttonID)}`);
  if (!button) {
    const previous = root.previousElementSibling;
    if (previous instanceof HTMLElement && previous.id === config.buttonID) button = previous;
    else if (
      previous instanceof HTMLTemplateElement &&
      previous.previousElementSibling instanceof HTMLElement &&
      previous.previousElementSibling.id === config.buttonID
    )
      button = previous.previousElementSibling;
  }
  if (button?.dataset.antgoFloatKind !== "button")
    throw Error("floatbutton: missing BackTop button source");
  const nodes: HTMLElement[] = [button];
  const tooltip = button.dataset.antgoTooltipTrigger;
  if (tooltip) {
    const next = button.nextElementSibling;
    if (!(next instanceof HTMLTemplateElement) || next.id !== tooltip)
      throw Error("floatbutton: missing BackTop Tooltip source");
    nodes.push(next);
  }
  return { config, button, nodes, cache: root.content };
}
export function validate(root: HTMLElement, _context: ComponentContext): void {
  read(root);
}

export function project(
  root: HTMLElement,
  previous: unknown,
  _context: ComponentContext,
  preserve: boolean,
): void {
  const c = read(root);
  if (root.isConnected && hasControl(root)) return;
  const signal = new AbortController(),
    motion = createPopupMotion({
      signal: signal.signal,
      name: () => `${c.config.rootPrefix}-fade`,
      enabled: () => true,
      commit: (action) => action(),
    });
  if (preserve) {
    if (!isRecord(previous) || previous.kind !== "backtop")
      throw Error("floatbutton: invalid BackTop snapshot");
    motion.restore(previous.motion);
  } else motion.sync(c.config.visibilityHeight === 0);
  const base = new Set(tokens(c.button.dataset.antgoFloatMotionBase ?? c.button.className));
  c.button.dataset.antgoFloatMotionBase = [...base].join(" ");
  for (const name of motionNames(c.config.rootPrefix))
    if (!base.has(name)) c.button.classList.remove(name);
  const classes = motion.classes();
  for (const name of classes) c.button.classList.add(name);
  setEnterStart(c.button, classes);
  if (motion.displayed()) {
    for (const node of c.nodes) root.parentNode?.insertBefore(node, root);
  } else for (const node of c.nodes) c.cache.append(node);
  motion.dispose();
  signal.abort();
}
function motionNames(prefix: string): string[] {
  const name = `${prefix}-fade`;
  return [
    name,
    ...["appear", "enter", "leave"].flatMap((phase) => [
      `${name}-${phase}`,
      ...["prepare", "start", "active", "activated"].map((step) => `${name}-${phase}-${step}`),
    ]),
  ];
}

function setEnterStart(button: HTMLElement, classes: readonly string[]): void {
  button.toggleAttribute(
    "data-antgo-float-backtop-enter-start",
    classes.some((name) => /-(?:appear|enter)-start$/.test(name)),
  );
}

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root),
      { config, button, nodes, cache } = c;
    const target = (): ScrollTarget => resolveScrollTarget(root, config.target);
    let visible = config.visibilityHeight === 0,
      progress = 0,
      ready = false,
      first = true,
      applying = false,
      pending = false,
      scrollFrame = 0,
      resizeFrame = 0;
    let links: (() => void)[] = [],
      motionClasses = new Set<string>();
    const base = new Set(tokens(button.dataset.antgoFloatMotionBase ?? button.className));
    button.dataset.antgoFloatMotionBase = [...base].join(" ");
    const motion = createPopupMotion({
      signal: owner.signal,
      name: () => `${config.rootPrefix}-fade`,
      enabled: () =>
        context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
      appear: () => first,
      end: (event) => {
        if (!(event instanceof AnimationEvent) || event.pseudoElement) return false;
        const name = visible ? "antFadeIn" : "antFadeOut";
        return event.animationName === name || event.animationName.endsWith(`-${name}`);
      },
      commit: (action) => safe(() => mutate(action)),
    });
    owner.cleanup(() => motion.dispose());
    const runs = new Set<Run>();
    const stopRuns = () => {
      for (const run of runs) cancelAnimationFrame(run.frame);
      runs.clear();
    };
    owner.cleanup(stopRuns);
    const sheet =
      config.showProgress && config.ownProgress
        ? ownMutableStyle(root, "progress", "/* floatbutton scroll progress */")
        : undefined;
    owner.cleanup(() => sheet?.dispose());
    const writeProgress = () => {
      if (sheet) {
        // Button's ordinary style uses six owner attributes plus its state selector.
        const selector = `[data-antgo-button-owner="${quote(button.id)}"]`.repeat(8);
        sheet.write(
          `${selector}{--${CSS.escape(config.rootPrefix)}-float-btn-progress:${progress}turn;}`,
        );
      }
    };
    const link = () => {
      if (!links.length) links = nodes.map((node) => linkPortal(node, root));
    };
    const unlink = () => {
      for (const release of links.reverse()) release();
      links = [];
    };
    if (button.isConnected) link();
    owner.cleanup(() => {
      for (const node of nodes) context.destroyOwned(node);
      unlink();
      for (const node of nodes) cache.append(node);
    });
    const save = () => ({
      kind: "backtop",
      visible,
      progress,
      motion: motion.snapshot(),
      target: config.target ?? null,
      runs: [...runs].map((run) => ({ from: run.from, start: run.start, duration: run.duration })),
    });
    const exact = (raw: unknown) => {
      if (
        !isRecord(raw) ||
        raw.kind !== "backtop" ||
        typeof raw.visible !== "boolean" ||
        typeof raw.progress !== "number" ||
        !Number.isFinite(raw.progress) ||
        raw.progress < 0 ||
        raw.progress > 1
      )
        throw Error("floatbutton: invalid BackTop snapshot");
      visible = raw.visible;
      progress = raw.progress;
      motion.restore(raw.motion);
    };
    const paint = () => {
      motion.sync(visible);
      const shown = motion.displayed(),
        was = button.isConnected;
      if (!shown && was) {
        if (ready) for (const node of nodes) context.destroyOwned(node);
        unlink();
        for (const node of nodes) cache.append(node);
      }
      // 子控件挂载会读取布局。先设置淡入类，避免把未淡入的样式作为过渡起点。
      const classes = motion.classes();
      const next = new Set(classes);
      for (const name of motionClasses)
        if (!next.has(name) && !base.has(name)) context.themes.componentClass(button, name, false);
      for (const name of next) context.themes.componentClass(button, name, true);
      motionClasses = next;
      setEnterStart(button, classes);
      if (shown && !was) {
        for (const node of nodes) root.parentNode?.insertBefore(node, root);
        link();
        if (ready) for (const node of nodes) context.mountOwned(node);
      }
      if (shown) {
        motion.bind(button);
        motion.afterPaint();
      }
      writeProgress();
    };
    function mutate(work?: () => void) {
      if (applying) {
        if (work) throw Error("floatbutton: reentrant BackTop update");
        pending = true;
        return;
      }
      let action = work;
      do {
        pending = false;
        const prior = save();
        applying = true;
        try {
          visualChange(
            root,
            nodes,
            context,
            () => {
              unlink();
              exact(prior);
              if (button.isConnected) link();
            },
            () => {
              action?.();
              paint();
            },
          );
        } finally {
          applying = false;
        }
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
    const scheduleRun = (run: Run) => {
      run.frame = requestAnimationFrame(() => {
        if (owner.signal.aborted) return;
        try {
          const elapsed = Date.now() - run.start;
          setScroll(
            run.target,
            easeInOutCubic(Math.min(elapsed, run.duration), run.from, 0, run.duration),
          );
          if (elapsed < run.duration) scheduleRun(run);
          else runs.delete(run);
        } catch (error) {
          runs.delete(run);
          context.report(error);
        }
      });
    };
    const restoreRuns = (raw: unknown) => {
      if (!isRecord(raw) || !Array.isArray(raw.runs))
        throw Error("floatbutton: invalid scroll snapshot");
      stopRuns();
      if (!equalJSON(raw.target, config.target ?? null)) return;
      for (const item of raw.runs) {
        if (
          !isRecord(item) ||
          typeof item.from !== "number" ||
          !Number.isFinite(item.from) ||
          typeof item.start !== "number" ||
          !Number.isFinite(item.start) ||
          typeof item.duration !== "number" ||
          !Number.isFinite(item.duration) ||
          item.duration <= 0
        )
          throw Error("floatbutton: invalid scroll animation");
        const run = {
          from: item.from,
          start: item.start,
          duration: item.duration,
          target: target(),
          frame: 0,
        };
        runs.add(run);
        scheduleRun(run);
      }
    };
    owner.cleanup(
      registerControl(root, (source, event) => {
        if (source !== button) throw Error("floatbutton: BackTop owner mismatch");
        const container = target(),
          duration = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
            ? 0
            : config.duration;
        if (duration <= 0) setScroll(container, 0);
        else {
          const run = {
            from: getScroll(container),
            start: Date.now(),
            duration,
            target: container,
            frame: 0,
          };
          runs.add(run);
          scheduleRun(run);
        }
        if (config.onClick)
          context.events.emit(root, "floatbutton.backTop.click", config.onClick, clickData(event));
      }),
    );
    const syncScroll = () => {
      const container = target(),
        next = getScroll(container) >= config.visibilityHeight;
      if (config.showProgress) progress = scrollProgress(container);
      if (next !== visible)
        mutate(() => {
          visible = next;
        });
      else writeProgress();
    };
    const onScroll = () => {
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        safe(syncScroll);
      });
    };
    subscribeScrollTarget(root, config.target, owner.signal, onScroll);
    if (config.showProgress)
      window.addEventListener(
        "resize",
        () => {
          if (resizeFrame) cancelAnimationFrame(resizeFrame);
          resizeFrame = requestAnimationFrame(() => {
            resizeFrame = 0;
            safe(() => {
              progress = scrollProgress(target());
              writeProgress();
            });
          });
        },
        { signal: owner.signal },
      );
    owner.cleanup(() => {
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(resizeFrame);
    });
    paint();
    first = false;
    return {
      update: syncScroll,
      afterMount: () => {
        ready = true;
        syncScroll();
      },
      snapshot: save,
      restore: (raw) => {
        exact(raw);
        restoreRuns(raw);
        mutate(() => {
          const container = target();
          visible = getScroll(container) >= config.visibilityHeight;
          if (config.showProgress) progress = scrollProgress(container);
        });
      },
      native: {
        snapshot: save,
        restore: (raw) => {
          exact(raw);
          restoreRuns(raw);
          paint();
        },
        checkpoint: () => {
          const saved = save(),
            original = [...runs].map((run) => ({ ...run }));
          return () => {
            exact(saved);
            stopRuns();
            for (const run of original) {
              runs.add(run);
              scheduleRun(run);
            }
            paint();
          };
        },
      },
    };
  });
