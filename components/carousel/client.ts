import type {
  Binding,
  CarouselConfig,
  CarouselControl,
  JSONValue,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { latestFrame } from "../../internal/browser/shared/frame";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/carouselstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { followCarousel, registerCarousel } from "./control";
import { read } from "./descriptor";
import {
  initial,
  layout,
  presentation,
  responsiveConfig,
  settings,
  slideChildren,
  slideCount,
  spec,
  stylePlan,
} from "./logic";
import {
  autoplay,
  type ChangeOptions,
  changeSlide,
  type GestureEvent,
  getOnDemandLazySlides,
  getPostClones,
  getPreClones,
  getTrackCSS,
  getTrackLeft,
  initializedState,
  keyHandler,
  type Metrics,
  pause,
  play,
  type Spec,
  type State,
  slideHandler,
  swipeEnd,
  swipeMove,
  swipeStart,
} from "./native_gen.mjs";
import { pagingControls } from "./paging";
import { reveal, staticLayout } from "./static";

type TaskKind =
  | "navigate"
  | "animation"
  | "animating"
  | "resize"
  | "resize-after-animation"
  | "autoplay"
  | "progressive";
type Task = {
  id: number;
  kind: TaskKind;
  data: JSONValue;
  deadline: number;
  period: number | undefined;
  handle: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>;
};
const json = (value: unknown): JSONValue => JSON.parse(JSON.stringify(value));
function placement(config: CarouselConfig, context: ComponentContext): CarouselConfig {
  if (!config.dotPlacementBinding) return config;
  const dotPlacement = context.models.read(config.dotPlacementBinding, "string");
  if (
    dotPlacement !== "start" &&
    dotPlacement !== "end" &&
    dotPlacement !== "top" &&
    dotPlacement !== "bottom"
  )
    throw Error("carousel: invalid bound dot placement");
  if (dotPlacement === config.dotPlacement) return config;
  const vertical = dotPlacement === "start" || dotPlacement === "end";
  const reverseLabels = config.settings.rtl && vertical !== config.settings.vertical;
  return {
    ...config,
    dotPlacement,
    prevLabel: reverseLabels ? config.nextLabel : config.prevLabel,
    nextLabel: reverseLabels ? config.prevLabel : config.nextLabel,
    dotsClass: config.dotsClass.replace(
      `slick-dots-${config.dotPlacement}`,
      `slick-dots-${dotPlacement}`,
    ),
    settings: {
      ...config.settings,
      vertical,
      verticalSwiping: vertical,
    },
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  placement(read(root).c, context);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c: declared, prefix } = read(root);
    let base = placement(declared, context);
    const breakpoints = [...(base.responsive ?? [])].sort((a, b) => a.maxWidth - b.maxWidth);
    let c = base;
    const child = (tree: HTMLElement, selector: string) => {
      const element = tree.querySelector<HTMLElement>(selector);
      if (!element) throw Error("carousel: missing actual Slick structure");
      return element;
    };
    const inner = child(root, ":scope > [data-antgo-carousel-inner]"),
      list = child(inner, ":scope > [data-antgo-carousel-list]"),
      track = child(list, ":scope > [data-antgo-carousel-track]");
    const rows = () => [...track.children] as HTMLDivElement[];
    const physical = new Map<number, HTMLDivElement>();
    const remember = (row: Element | null) => {
      if (!(row instanceof HTMLDivElement) || row.dataset.antgoCarouselSlide === undefined)
        throw Error("carousel: invalid physical slide");
      const index = Number(row.dataset.antgoCarouselSlide);
      if (physical.has(index)) throw Error("carousel: duplicate physical slide");
      physical.set(index, row);
    };
    for (const row of rows()) remember(row);
    for (const template of root.querySelectorAll<HTMLTemplateElement>(
      ":scope > template[data-antgo-carousel-dormant]",
    ))
      remember(template.content.firstElementChild);
    context.events.devWarning(root, base.warnings);
    const staticView = staticLayout(root, inner, list, track, physical, base, context);
    let plain = false;
    let restoredBounds: readonly [number, number] | undefined;
    const paging = pagingControls(root, inner, context);
    const arrows = new Map<string, HTMLElement>();
    for (const direction of ["previous", "next"]) {
      const live = inner.querySelector<HTMLElement>(
        `:scope > [data-antgo-carousel-arrow="${direction}"]`,
      );
      const bank = root.querySelector<HTMLTemplateElement>(
        `:scope > template[data-antgo-carousel-arrow-source="${direction}"]`,
      );
      const arrow = live ?? bank?.content.firstElementChild;
      if (!arrow && !bank) continue;
      if (
        !(arrow instanceof HTMLElement) ||
        arrow.dataset.antgoCarouselArrow !== direction ||
        (bank && bank.content.childElementCount !== 1)
      )
        throw Error("carousel: invalid arrow source");
      arrows.set(direction, arrow);
    }
    let state = initial(c),
      p = settings(c),
      clickable = true,
      ready = false,
      mounted = false,
      disposed = false,
      busy = false,
      restoring = false,
      nextTask = 0,
      adaptive: number | undefined,
      notifyReInit = false;
    const tasks = new Map<number, Task>(),
      sheet = stylePlan(root.id, c).own(root),
      css = ownMutableStyle(root, "carousel", presentation(root.id, c, state));
    owner.cleanup(sheet.dispose);
    owner.cleanup(css.dispose);
    const emit = (name: string, binding: Binding | undefined, data: JSONValue) => {
      if (binding) context.events.emit(root, `carousel.${name}`, binding, data);
    };
    const metrics = (): Metrics => ({
      listWidth: list.offsetWidth,
      trackWidth: track.offsetWidth,
      firstSlideHeight: track.querySelector<HTMLElement>('[data-index="0"]')?.offsetHeight ?? 0,
      slides: rows().map((row) => {
        const n = row as HTMLElement;
        return {
          index: Number(n.dataset.antgoCarouselSlide),
          offsetLeft: n.offsetLeft,
          offsetTop: n.offsetTop,
          offsetWidth: n.offsetWidth,
          offsetHeight: n.offsetHeight,
        };
      }),
    });
    const current = (): Spec => ({
      ...spec(c, state),
      onEdge: (direction) => emit("edge", c.onEdge, { direction }),
      swipeEvent: (direction) => emit("swipe", c.onSwipe, { direction }),
      onSwipe: (direction) => emit("swipe-end", c.onSwipeEnd, { direction }),
    });
    function notifyLazy(slides: number[]) {
      if (slides.length) emit("lazy-load", c.onLazyLoad, [...slides]);
    }
    function loadSlides(slides: number[]) {
      if (!slides.length) return;
      state.lazyLoadedList.push(...slides);
      notifyLazy(slides);
    }
    function cancel(task: Task) {
      clearTimeout(task.handle);
      clearInterval(task.handle);
      tasks.delete(task.id);
    }
    function cancelKind(kind: TaskKind) {
      for (const task of [...tasks.values()]) if (task.kind === kind) cancel(task);
    }
    function timer(
      kind: TaskKind,
      delay: number,
      data: JSONValue = null,
      period?: number,
      id = ++nextTask,
    ) {
      const task: Task = {
        id,
        kind,
        data,
        deadline: performance.now() + delay,
        period,
        handle: 0 as unknown as ReturnType<typeof setTimeout>,
      };
      tasks.set(id, task);
      const fire = () => {
        if (owner.signal.aborted || tasks.get(id) !== task) return;
        if (task.period === undefined) tasks.delete(id);
        else task.deadline = performance.now() + task.period;
        run(() => performTask(task));
      };
      if (period === undefined) task.handle = setTimeout(fire, delay);
      else if (delay === period) task.handle = setInterval(fire, period);
      else
        task.handle = setTimeout(() => {
          if (tasks.get(id) !== task) return;
          task.handle = setInterval(fire, period);
          fire();
        }, delay);
      return task;
    }
    function setAutoplay(type: "update" | "leave" | "blur" | "play") {
      if (plain) return;
      const result = autoplay(
        current(),
        type,
        [...tasks.values()].some((t) => t.kind === "autoplay"),
      );
      if (result.clearInterval) cancelKind("autoplay");
      state.autoplaying = result.autoplaying;
      if (result.interval !== undefined) notifyReInit = true;
      if (result.interval !== undefined) timer("autoplay", result.interval, null, result.interval);
    }
    function setPause(type: "paused" | "focused" | "hovered") {
      if (plain) return;
      const previous = state.autoplaying;
      const result = pause(
        current(),
        type,
        [...tasks.values()].some((t) => t.kind === "autoplay"),
      );
      if (result.clearInterval) cancelKind("autoplay");
      state.autoplaying = result.autoplaying;
      if (
        type === "paused" ||
        (type === "focused" && (previous === "hovered" || previous === "playing")) ||
        (type === "hovered" && previous === "playing")
      )
        notifyReInit = true;
    }
    function adaptHeight() {
      adaptive = p.adaptiveHeight
        ? track.querySelector<HTMLElement>(`[data-index="${state.currentSlide}"]`)?.offsetHeight
        : undefined;
    }
    function reconcileSlides(view: ReturnType<typeof layout>) {
      const selected = new Set(view.slides.map((item) => item.index));
      for (const row of rows()) {
        if (selected.has(Number(row.dataset.antgoCarouselSlide))) continue;
        context.destroyOwned(row);
        row.remove();
      }
      for (const [i, item] of view.slides.entries()) {
        const row = physical.get(item.index);
        if (
          !row ||
          row.dataset.antgoCarouselRole !== item.role ||
          Number(row.dataset.antgoCarouselSource) !== item.sourceIndex
        )
          throw Error("carousel: missing physical slide role");
        const fresh = row.parentElement !== track;
        if (track.children[i] !== row) track.insertBefore(row, track.children[i] ?? null);
        row.className = item.classes.join(" ");
        row.setAttribute("aria-hidden", String(item.ariaHidden));
        if (item.present && reveal(row) && !fresh) context.mountOwned(row);
        if (fresh) context.mountOwned(row);
      }
    }
    function responsiveControls(view: ReturnType<typeof layout>) {
      for (const direction of ["previous", "next"] as const) {
        const existing = inner.querySelector<HTMLButtonElement>(
          `:scope > [data-antgo-carousel-arrow="${direction}"]`,
        );
        if (!view.arrows && existing) {
          context.destroyOwned(existing);
          existing.remove();
        } else if (view.arrows && !existing) {
          let arrow = arrows.get(direction);
          if (!arrow) {
            const control = document.createElement("button");
            control.className = `slick-arrow slick-${direction === "next" ? "next" : "prev"}`;
            control.type = "button";
            control.dataset.role = "none";
            control.dataset.antgoCarouselArrow = direction;
            control.setAttribute("aria-label", direction === "next" ? c.nextLabel : c.prevLabel);
            arrow = control;
            arrows.set(direction, control);
          }
          if (direction === "next") list.after(arrow);
          else list.before(arrow);
          context.mountOwned(arrow);
        }
      }
      if (paging) {
        paging.reconcile(view.dots.length);
        return;
      }
      let dots = inner.querySelector<HTMLElement>(":scope > [data-antgo-carousel-dots]");
      if (!view.dots.length) {
        dots?.remove();
        return;
      }
      if (!dots) {
        dots = document.createElement("ul");
        dots.className = c.dotsClass;
        dots.dataset.antgoCarouselDots = "";
        inner.append(dots);
      }
      while (dots.children.length > view.dots.length) dots.lastElementChild?.remove();
      while (dots.children.length < view.dots.length) {
        const i = dots.children.length,
          dot = document.createElement("li"),
          button = document.createElement("button");
        button.dataset.antgoCarouselDot = String(i);
        button.textContent = String(i + 1);
        dot.append(button);
        dots.append(dot);
      }
    }
    function paint() {
      if (disposed) return;
      p = settings(c);
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      c.hashClass = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "carousel",
          links.component + rules.component,
          prefix,
          c.hashClass,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          theme.settings.iconPrefixCls,
        );
      root.className = [
        prefix,
        p.rtl && `${prefix}-rtl`,
        p.vertical && `${prefix}-vertical`,
        c.hashClass,
        root.dataset.antgoCssVar,
        c.rootClass,
      ]
        .filter(Boolean)
        .join(" ");
      root.dataset.antgoCssVarCaller = c.rootClass;
      if (plain) {
        responsiveControls({ ...layout(c, state), dots: [], arrows: false });
        staticView.show();
        css.write(staticView.css);
        return;
      }
      staticView.hide();
      inner.className = [
        "slick-slider",
        c.callerClass,
        p.vertical && "slick-vertical",
        "slick-initialized",
      ]
        .filter(Boolean)
        .join(" ");
      if (p.unslick) inner.removeAttribute("dir");
      else inner.dir = "ltr";
      const v = layout(c, state);
      if (breakpoints.length) responsiveControls(v);
      reconcileSlides(v);
      for (const direction of ["previous", "next"]) {
        const arrow = inner.querySelector<HTMLElement>(
          `:scope > [data-antgo-carousel-arrow="${direction}"]`,
        );
        if (v.arrows && !arrow) throw Error("carousel: missing arrow");
        if (arrow && declared.dotPlacementBinding)
          arrow.setAttribute("aria-label", direction === "next" ? c.nextLabel : c.prevLabel);
        if (arrow?.dataset.antgoCarouselCustomArrow) {
          arrow.setAttribute(
            "aria-disabled",
            String(direction === "previous" ? v.previousDisabled : v.nextDisabled),
          );
          arrow.dataset.antgoCarouselCurrent = String(state.currentSlide);
          arrow.dataset.antgoCarouselCount = String(slideCount(c));
        }
        arrow?.classList.toggle(
          "slick-disabled",
          direction === "previous" ? v.previousDisabled : v.nextDisabled,
        );
      }
      const dots = inner.querySelector<HTMLElement>(":scope > [data-antgo-carousel-dots]");
      if (dots && declared.dotPlacementBinding) {
        for (const side of ["start", "end", "top", "bottom"]) {
          if (side !== c.dotPlacement)
            dots.classList.replace(`slick-dots-${side}`, `slick-dots-${c.dotPlacement}`);
        }
      }
      const pages = paging?.visible() ?? dots?.children;
      if ((pages?.length ?? 0) !== v.dots.length) throw Error("carousel: dots frontier changed");
      v.dots.forEach((dot, i) => {
        pages?.[i]?.classList.toggle("slick-active", dot.active);
      });
      adaptHeight();
      css.write(presentation(root.id, c, state, adaptive));
    }
    function transition(index: number, dontAnimate = false, follow = false) {
      const previous = state.currentSlide,
        result = slideHandler({ ...current(), index, useCSS: p.useCSS && !dontAnimate }, metrics());
      if (!result.state) return;
      emit("before-change", c.onBeforeChange, {
        current: previous,
        next: result.state.currentSlide ?? previous,
      });
      if (p.lazyLoad && result.state.lazyLoadedList)
        notifyLazy(
          result.state.lazyLoadedList.filter((slide) => !state.lazyLoadedList.includes(slide)),
        );
      const old = [...tasks.values()].find((task) => task.kind === "animation");
      if (!p.waitForAnimate && old) {
        cancel(old);
        emit("after-change", c.onAfterChange, { current: previous });
      }
      Object.assign(state, result.state);
      if (!follow && state.currentSlide !== previous && c.asNavFor)
        followCarousel(c.asNavFor, state.currentSlide, dontAnimate);
      notifyReInit = true;
      paint();
      if (result.nextState)
        timer(
          "animation",
          p.speed,
          json({ state: result.nextState, current: result.state.currentSlide ?? previous }),
        );
    }
    function change(options: ChangeOptions, dontAnimate = false) {
      const target = changeSlide(current(), options);
      if (target !== undefined) transition(target, dontAnimate);
      if (p.autoplay) setAutoplay("update");
      if (p.focusOnSelect) {
        track.querySelector<HTMLElement>(".slick-current")?.focus();
      }
    }
    function navigate(action: CarouselControl) {
      if (plain) return;
      if (action.action === "autoPlay") setAutoplay(action.playType ?? "play");
      else if (action.action === "play") setAutoplay("play");
      else if (action.action === "pause") setPause("paused");
      else timer("navigate", 0, json(action));
    }
    function measure(updateTrack = true, fromMount = false) {
      const bp = breakpoints.find((value) => window.innerWidth <= value.maxWidth);
      if (bp?.maxWidth !== currentBreakpoint) {
        const wasPlain = plain;
        plain = bp?.unslick === true;
        currentBreakpoint = bp?.maxWidth;
        c = bp ? responsiveConfig(base, bp) : base;
        p = settings(c);
        if (plain) {
          for (const task of [...tasks.values()]) cancel(task);
          unlock();
          state.animating = false;
          state.dragging = false;
          state.swiping = false;
          state.autoplaying = null;
          notifyReInit = false;
          paint();
          return;
        }
        if (wasPlain) {
          if (p.autoplay) setAutoplay("play");
          if (p.lazyLoad === "progressive") timer("progressive", 1000, null, 1000);
        }
        if (!p.infinite) {
          const max = Math.max(0, slideCount(c) - p.slidesToShow);
          state.currentSlide = Math.min(state.currentSlide, max);
          state.targetSlide = state.currentSlide;
        }
        if (p.lazyLoad) loadSlides(getOnDemandLazySlides(current()));
        paint();
      }
      if (plain) return;
      const m = metrics();
      Object.assign(
        state,
        initializedState(
          fromMount
            ? { ...p, lazyLoadedList: state.lazyLoadedList, children: slideChildren(c) }
            : current(),
          m,
        ),
      );
      notifyReInit = true;
      if (updateTrack) {
        const left = getTrackLeft({ ...current(), slideIndex: state.currentSlide }, m);
        state.trackStyle = getTrackCSS({ ...current(), left });
      }
      if (!fromMount) {
        state.animating = false;
        cancelKind("animation");
        cancelKind("animating");
      }
      paint();
    }
    let currentBreakpoint: number | undefined;
    function scheduleResize(updateTrack = true) {
      cancelKind("resize");
      timer("resize", 50, { updateTrack });
    }
    function performTask(task: Task) {
      const d = task.data;
      switch (task.kind) {
        case "navigate": {
          if (!isRecord(d)) throw Error("carousel: invalid queued navigation");
          const action = d.action;
          if (action === "next" || action === "prev")
            change({ message: action === "next" ? "next" : "previous" });
          else if (action === "goTo") {
            if (typeof d.slide !== "number") throw Error("carousel: missing queued index");
            if (d.follow === true) transition(d.slide, d.dontAnimate === true, true);
            else
              change(
                { message: "index", index: d.slide, currentSlide: state.currentSlide },
                d.dontAnimate === true,
              );
          } else throw Error("carousel: invalid queued action");
          break;
        }
        case "animation": {
          if (!isRecord(d) || !isRecord(d.state) || typeof d.current !== "number")
            throw Error("carousel: invalid transition task");
          const { animating, ...next } = d.state;
          Object.assign(state, next);
          notifyReInit = true;
          timer("animating", 10, { animating: animating === true });
          emit("after-change", c.onAfterChange, { current: d.current });
          break;
        }
        case "animating":
          if (!isRecord(d) || typeof d.animating !== "boolean")
            throw Error("carousel: invalid animation frontier");
          state.animating = d.animating;
          notifyReInit = true;
          break;
        case "resize":
          if (!isRecord(d) || typeof d.updateTrack !== "boolean")
            throw Error("carousel: invalid resize task");
          measure(d.updateTrack);
          if (p.autoplay) setAutoplay("update");
          else setPause("paused");
          break;
        case "resize-after-animation":
          scheduleResize();
          break;
        case "autoplay": {
          const target = play(current());
          if (target !== false) transition(target);
          break;
        }
        case "progressive": {
          // Slick visits the next unloaded slide before its previous clone.
          const spec = current(),
            slides: number[] = [];
          const last = slideCount(c) + getPostClones(spec);
          const first = -getPreClones(spec);
          for (let i = state.currentSlide; i < last; i++) {
            if (!state.lazyLoadedList.includes(i)) {
              slides.push(i);
              break;
            }
          }
          for (let i = state.currentSlide - 1; i >= first; i--) {
            if (!state.lazyLoadedList.includes(i)) {
              slides.push(i);
              break;
            }
          }
          if (slides.length) loadSlides(slides);
          else cancel(task);
          break;
        }
      }
    }
    function keepSlide(previousRTL: boolean) {
      if (previousRTL === p.rtl) return;
      const count = slideCount(c);
      if (!count) return;
      // Slick numbers the same physical slides in reverse when switching to RTL.
      const reversed = count - 1 - (((state.currentSlide % count) + count) % count);
      state.currentSlide = p.infinite
        ? reversed
        : Math.min(reversed, Math.max(0, count - p.slidesToShow));
      state.targetSlide = state.currentSlide;
    }
    function snapshot(): JSONValue {
      return {
        version: 1,
        vertical: p.vertical,
        rtl: p.rtl,
        state: json(state),
        clickable,
        measured: [list.offsetWidth, list.offsetHeight],
        mounted,
        breakpoint: currentBreakpoint ?? null,
        adaptive: adaptive ?? null,
        nextTask,
        tasks: [...tasks.values()].map((task) => ({
          id: task.id,
          kind: task.kind,
          data: task.data,
          remaining: Math.max(0, task.deadline - performance.now()),
          period: task.period ?? null,
        })),
      };
    }
    function restore(saved: JSONValue, remount = false) {
      if (
        !isRecord(saved) ||
        saved.version !== 1 ||
        !isRecord(saved.state) ||
        !Array.isArray(saved.tasks) ||
        typeof saved.clickable !== "boolean" ||
        typeof saved.nextTask !== "number"
      )
        throw Error("carousel: invalid snapshot");
      if (
        remount &&
        Array.isArray(saved.measured) &&
        typeof saved.measured[0] === "number" &&
        typeof saved.measured[1] === "number"
      )
        restoredBounds = [saved.measured[0], saved.measured[1]];
      const raw = saved.state;
      for (const [name, initialValue] of Object.entries(initial(c))) {
        const value = raw[name];
        if (value === undefined) throw Error("carousel: missing state field");
        if (typeof initialValue === "boolean" && typeof value !== "boolean")
          throw Error("carousel: invalid boolean state");
        if (typeof value === "number" && !Number.isFinite(value))
          throw Error("carousel: nonfinite state");
      }
      if (
        typeof raw.currentSlide !== "number" ||
        typeof raw.targetSlide !== "number" ||
        !isRecord(raw.trackStyle) ||
        !isRecord(raw.touchObject) ||
        !Array.isArray(raw.lazyLoadedList)
      )
        throw Error("carousel: invalid state shape");
      for (const task of [...tasks.values()]) cancel(task);
      state = json(raw) as unknown as State;
      const bp = breakpoints.find((value) => value.maxWidth === saved.breakpoint);
      plain = bp?.unslick === true;
      currentBreakpoint = bp?.maxWidth;
      c = bp ? responsiveConfig(base, bp) : base;
      p = settings(c);
      state.slideCount = slideCount(c);
      if (remount && declared.dotPlacementBinding && typeof saved.rtl === "boolean")
        keepSlide(saved.rtl);
      clickable = saved.clickable;
      nextTask = saved.nextTask;
      adaptive = typeof saved.adaptive === "number" ? saved.adaptive : undefined;
      for (const row of saved.tasks) {
        if (
          !isRecord(row) ||
          typeof row.id !== "number" ||
          typeof row.kind !== "string" ||
          ![
            "navigate",
            "animation",
            "animating",
            "resize",
            "resize-after-animation",
            "autoplay",
            "progressive",
          ].includes(row.kind) ||
          typeof row.remaining !== "number" ||
          row.remaining < 0 ||
          (row.period !== null && typeof row.period !== "number")
        )
          throw Error("carousel: invalid timer snapshot");
        timer(
          row.kind as TaskKind,
          row.remaining,
          row.data ?? null,
          row.period === null ? undefined : (row.period as number),
          row.id,
        );
      }
      // A placement change can rotate the track without changing the list's bounds.
      // In that case the resize observer has no new geometry to report.
      if (remount && !plain && saved.vertical !== p.vertical) {
        paint();
        measure();
      } else paint();
    }
    function checkpoint(withModels: boolean) {
      const saved = snapshot(),
        dom = checkpointDOM(root),
        focus = captureFocus(),
        owned = context.captureTree(root),
        models = withModels ? context.models.snapshot() : undefined,
        style = css.read();
      return () => {
        restoring = true;
        try {
          if (models) context.models.restore(models);
          dom();
          restore(saved);
          context.restoreTree(root, owned);
          css.write(style);
          restoreFocus(focus);
        } finally {
          restoring = false;
        }
      };
    }
    function transaction(action: () => void) {
      if (disposed || owner.signal.aborted) return;
      if (busy) {
        action();
        return;
      }
      const undo = checkpoint(true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        paint();
        if (ready && notifyReInit) emit("re-init", c.onReInit, {});
        notifyReInit = false;
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const roll of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            roll();
          } catch (e) {
            errors.push(e);
          }
        throw errors.length === 1 ? error : new AggregateError(errors, "carousel: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(action: () => void) {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    }
    function gesture(event: MouseEvent | TouchEvent): GestureEvent {
      const touches =
        "touches" in event
          ? [...event.touches].map((t) => ({ pageX: t.pageX, pageY: t.pageY }))
          : undefined;
      const names: Record<string, string> = {
        touchstart: "onTouchStart",
        touchmove: "onTouchMove",
        touchend: "onTouchEnd",
        touchcancel: "onTouchCancel",
        mousedown: "onMouseDown",
        mousemove: "onMouseMove",
        mouseup: "onMouseUp",
        mouseleave: "onMouseLeave",
      };
      return {
        type: event.type,
        target: { tagName: event.target instanceof Element ? event.target.tagName : "" },
        ...(touches ? { touches } : {}),
        ...("clientX" in event ? { clientX: event.clientX, clientY: event.clientY } : {}),
        _reactName: names[event.type] ?? "",
        preventDefault: () => {
          if (event.cancelable) event.preventDefault();
        },
      };
    }
    let bodyScrollStop: (() => void) | undefined;
    function unlock() {
      bodyScrollStop?.();
      bodyScrollStop = undefined;
    }
    function start(event: MouseEvent | TouchEvent) {
      if (p.unslick || !p.touchMove) return;
      run(() => {
        if (p.verticalSwiping && !bodyScrollStop) {
          const prevent = (event: TouchEvent) => event.preventDefault();
          window.addEventListener("touchmove", prevent, { passive: false });
          bodyScrollStop = () => window.removeEventListener("touchmove", prevent);
        }
        const patch = swipeStart(gesture(event), p.swipe, p.draggable);
        if (patch !== "") {
          Object.assign(state, patch);
          notifyReInit = true;
        }
      });
    }
    // Decide scroll cancellation synchronously using the native gesture rules.
    // Share measurements across moves, and commit the accumulated patch once.
    let swipe: Partial<State> | undefined;
    let measured: Metrics | undefined;
    const notifications: (() => void)[] = [];
    const motion = latestFrame(() => {
      const next = swipe,
        callbacks = notifications.splice(0);
      swipe = undefined;
      measured = undefined;
      if (!next || !state.dragging) return;
      run(() => {
        if (next.swiping) clickable = false;
        Object.assign(state, next);
        for (const notify of callbacks) notify();
        notifyReInit = true;
      });
    }, owner.signal);
    function move(event: MouseEvent | TouchEvent) {
      if (p.unslick || !p.touchMove || !state.dragging) return;
      try {
        const currentSpec = current();
        measured ??= metrics();
        const patch = swipeMove(
          gesture(event),
          {
            ...currentSpec,
            ...swipe,
            slideIndex: state.currentSlide,
            touchObject: { ...(swipe?.touchObject ?? state.touchObject) },
            onEdge: (direction) => notifications.push(() => currentSpec.onEdge?.(direction)),
            swipeEvent: (direction) =>
              notifications.push(() => currentSpec.swipeEvent?.(direction)),
          },
          measured,
        );
        if (patch) swipe = { ...swipe, ...patch };
        motion.schedule(undefined);
      } catch (error) {
        context.report(error);
      }
    }
    function end(event: MouseEvent | TouchEvent) {
      motion.flush();
      if (p.unslick || !p.touchMove || (!state.dragging && event.type !== "touchend")) return;
      run(() => {
        const patch = swipeEnd(
            gesture(event),
            { ...current(), slideIndex: state.currentSlide },
            metrics(),
          ),
          { triggerSlideHandler, ...next } = patch;
        Object.assign(state, next);
        notifyReInit = true;
        if (triggerSlideHandler !== undefined) {
          transition(triggerSlideHandler);
          if (p.verticalSwiping) unlock();
        }
        if (event.type === "touchend") clickable = true;
      });
    }
    for (const type of ["mousedown", "touchstart"] as const)
      list.addEventListener(type, start, { signal: owner.signal, passive: false });
    for (const type of ["mousemove", "touchmove"] as const)
      list.addEventListener(type, move, { signal: owner.signal, passive: false });
    for (const type of ["mouseup", "mouseleave", "touchend", "touchcancel"] as const)
      list.addEventListener(type, end, { signal: owner.signal, passive: false });
    list.addEventListener(
      "click",
      (event) => {
        if (!clickable) {
          event.stopPropagation();
          event.preventDefault();
        }
        clickable = true;
      },
      { signal: owner.signal },
    );
    list.addEventListener(
      "keydown",
      (event) => {
        if (plain || p.unslick) return;
        const direction = keyHandler(
          {
            target: { tagName: event.target instanceof Element ? event.target.tagName : "" },
            keyCode: event.keyCode,
          },
          p.accessibility,
          p.rtl,
        );
        if (direction) run(() => change({ message: direction }));
      },
      { signal: owner.signal },
    );
    inner.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (plain || target.closest("[data-antgo-carousel-inner]") !== inner) return;
        const arrow = target.closest<HTMLElement>("[data-antgo-carousel-arrow]");
        if (arrow && inner.contains(arrow)) {
          const v = layout(c, state),
            direction = arrow.dataset.antgoCarouselArrow;
          if (
            (direction === "next" && v.nextDisabled) ||
            (direction === "previous" && v.previousDisabled)
          )
            return;
          event.preventDefault();
          run(() => change({ message: direction === "next" ? "next" : "previous" }));
          return;
        }
        const dot = target.closest<HTMLElement>("[data-antgo-carousel-dot]");
        if (dot && inner.contains(dot)) {
          const index = Number(dot.dataset.antgoCarouselDot),
            entry = layout(c, state).dots[index];
          if (!entry) throw Error("carousel: unknown dot");
          event.preventDefault();
          run(() => change(entry.options));
        }
      },
      { signal: owner.signal },
    );
    const eventRow = (event: Event) => {
      const row =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-antgo-carousel-slide]")
          : null;
      return row?.parentElement === track ? row : null;
    };
    track.addEventListener(
      "click",
      (event) => {
        const row = eventRow(event);
        if (row && p.focusOnSelect && clickable)
          run(() =>
            change({
              message: "children",
              index: Number(row.dataset.antgoCarouselSource),
              slidesToScroll: p.slidesToScroll,
              currentSlide: state.currentSlide,
            }),
          );
      },
      { signal: owner.signal },
    );
    track.addEventListener(
      "focus",
      (event) => {
        if (eventRow(event) === event.target && p.pauseOnFocus) run(() => setPause("focused"));
      },
      { capture: true, signal: owner.signal },
    );
    track.addEventListener(
      "blur",
      (event) => {
        if (eventRow(event) === event.target && p.pauseOnFocus && state.autoplaying === "focused")
          run(() => setAutoplay("blur"));
      },
      { capture: true, signal: owner.signal },
    );
    for (const type of ["mouseenter", "mouseover"] as const)
      track.addEventListener(
        type,
        () => {
          if (p.autoplay && p.pauseOnHover) run(() => setPause("hovered"));
        },
        { signal: owner.signal },
      );
    track.addEventListener(
      "mouseleave",
      () => {
        if (p.autoplay && p.pauseOnHover && state.autoplaying === "hovered")
          run(() => setAutoplay("leave"));
      },
      { signal: owner.signal },
    );
    const dotArea = (target: EventTarget | null) =>
      target instanceof Element ? target.closest("[data-antgo-carousel-dots]") : null;
    inner.addEventListener(
      "mouseover",
      (event) => {
        if (dotArea(event.target)?.parentElement === inner && p.autoplay && p.pauseOnDotsHover)
          run(() => setPause("hovered"));
      },
      { signal: owner.signal },
    );
    inner.addEventListener(
      "mouseout",
      (event) => {
        const dots = dotArea(event.target);
        if (
          dots?.parentElement === inner &&
          dots !== dotArea(event.relatedTarget) &&
          p.autoplay &&
          p.pauseOnDotsHover &&
          state.autoplaying === "hovered"
        )
          run(() => setAutoplay("leave"));
      },
      { signal: owner.signal },
    );
    mountDOMEvents(root, c.events, context, owner.signal);
    const images = [...track.querySelectorAll<HTMLImageElement>("img")];
    let loaded = 0;
    const imageReady = () => {
      if (++loaded >= images.length) scheduleResize();
    };
    for (const image of images) {
      image.addEventListener("click", () => image.parentElement?.focus(), { signal: owner.signal });
      if (!image.onload) {
        image.addEventListener("load", imageReady, { signal: owner.signal });
        image.addEventListener(
          "error",
          () => {
            imageReady();
            if (!p.lazyLoad) emit("lazy-load-error", c.onLazyLoadError, {});
          },
          { signal: owner.signal },
        );
      }
    }
    if (base.settings.lazyLoad || breakpoints.length) {
      const updateImage = (event: Event) => {
        if (event.target instanceof HTMLImageElement && eventRow(event)) scheduleResize();
      };
      track.addEventListener("load", updateImage, { capture: true, signal: owner.signal });
      track.addEventListener("error", updateImage, { capture: true, signal: owner.signal });
    }
    const observer = new ResizeObserver(() => {
      if (!mounted || restoring || disposed) return;
      // A Region restores an existing slider, but attaching an observer to
      // the new element sends an unconditional initial notification. Only
      // a real resize should interrupt the restored animation.
      const prior = restoredBounds;
      restoredBounds = undefined;
      if (prior && list.offsetWidth === prior[0] && list.offsetHeight === prior[1]) return;
      if (state.animating) {
        scheduleResize(false);
        timer("resize-after-animation", p.speed);
      } else scheduleResize();
    });
    observer.observe(list);
    window.addEventListener("resize", () => scheduleResize(), { signal: owner.signal });
    if (declared.dotPlacementBinding) {
      owner.cleanup(
        context.models.subscribe(() => {
          const next = placement(declared, context);
          if (next.dotPlacement === base.dotPlacement) return;
          base = next;
          const bp = breakpoints.find((row) => row.maxWidth === currentBreakpoint);
          c = bp ? responsiveConfig(base, bp) : base;
          const previousRTL = p.rtl;
          p = settings(c);
          keepSlide(previousRTL);
          paint();
          measure();
        }, [declared.dotPlacementBinding]),
      );
    }
    owner.cleanup(context.themes.registerComponentVariables(root, "Carousel", prefix));
    owner.cleanup(
      registerCarousel(root, {
        follow: (index, dontAnimate) => {
          if (!plain && state.currentSlide !== index)
            timer("navigate", 0, { action: "goTo", slide: index, dontAnimate, follow: true });
        },
        prepare: (action) => {
          let undo: (() => void) | undefined;
          return {
            commit() {
              undo = checkpoint(false);
              navigate(action);
              paint();
            },
            rollback() {
              undo?.();
            },
          };
        },
      }),
    );
    owner.cleanup(() => {
      disposed = true;
      observer.disconnect();
      unlock();
      for (const task of [...tasks.values()]) cancel(task);
    });
    return {
      update: paint,
      snapshot,
      restore,
      afterMount() {
        if (mounted) return;
        mounted = true;
        ready = true;
        run(() => {
          emit("init", c.onInit, {});
          if (p.lazyLoad && !plain) notifyLazy(state.lazyLoadedList);
          measure(true, true);
          if (plain) return;
          if (p.autoplay) setAutoplay("play");
          if (p.lazyLoad === "progressive") timer("progressive", 1000, null, 1000);
          if (slideCount(c) > 0)
            timer("navigate", 0, {
              action: "goTo",
              slide: p.rtl ? slideCount(c) - p.initialSlide - 1 : p.initialSlide,
              dontAnimate: false,
            });
        });
        ready = true;
      },
      prepareChange() {
        let undo: (() => void) | undefined;
        return {
          commit: () => {
            undo = checkpoint(false);
          },
          rollback: () => undo?.(),
        };
      },
    };
  });
