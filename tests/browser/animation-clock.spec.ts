import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

type TimeState = {
  time: number | null;
  clock: unknown;
  startedAt: number | null;
  rate: number;
  paused: boolean;
  finished: boolean;
  pending: boolean;
};
type ClockAPI = {
  captureAnimationTime(animation: Animation): TimeState;
  animationTimeValue(value: unknown): TimeState;
  restoreAnimationTime(animation: Animation, state: TimeState): void;
  clockValue(value: unknown): unknown;
};
type Handle = { node: HTMLElement; animation: Animation };
type ClockRig = {
  api: ClockAPI;
  make(kind: "spin" | "transition"): Handle;
  view(handle: Handle): unknown;
  model(handle: Handle): KeyframeEffect | null;
  attach(handle: Handle, model: KeyframeEffect | null): void;
  frame(): Promise<void>;
  remove(...handles: Handle[]): void;
};
type ClockWindow = {
  animationClock81: ClockAPI;
  readStaticOpacity(node: HTMLElement): number;
  animationClockRig81: ClockRig;
  createPopupMotion: typeof import("../../internal/browser/shared/css-motion").createPopupMotion;
  button: typeof import("../../components/button/root-transition");
  opacity: ReturnType<
    typeof import("../../internal/browser/shared/css-transitions").createCSSTransitions
  >;
};
let bundle: Promise<string> | undefined;
async function setup(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../.."),
      contents: `
        import { createPopupMotion } from "./internal/browser/shared/css-motion.ts";
        import * as button from "./components/button/root-transition.ts";
        import * as api from "./internal/browser/shared/animation-clock.ts";
        import { createCSSTransitions } from "./internal/browser/shared/css-transitions.ts";
        globalThis.animationClock81 = api;
        const opacity = createCSSTransitions(["opacity"]);
        globalThis.button = button;
        globalThis.createPopupMotion = createPopupMotion;
        globalThis.opacity = opacity;
        globalThis.readStaticOpacity = (node) => opacity.read(node, "opacity").value;
      `,
      loader: "ts",
    },
    bundle: true,
    format: "iife",
    write: false,
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing repository animation clock bundle");
    return code;
  });
  await page.setContent(`<!doctype html><html lang="en"><head><title>Animation clock contract</title>
<style>
body{margin:0}.spin,.transition{width:14px;height:14px}
.spin{animation:loadingCircle 1s linear infinite}
@keyframes loadingCircle{to{transform:rotate(360deg)}}
.transition{opacity:0;transition:opacity 350.03125ms cubic-bezier(.2,.8,.3,1) -13.123456789ms}
.transition.on{opacity:1}
</style></head><body></body></html>`);
  await page.addScriptTag({ content: await bundle });
  await page.evaluate(() => {
    const state = globalThis as unknown as ClockWindow;
    const api = state.animationClock81;
    let serial = 0;
    const make: ClockRig["make"] = (kind) => {
      const node = document.createElement("div");
      node.id = `clock81-${++serial}`;
      node.className = kind;
      document.body.append(node);
      getComputedStyle(node).transform;
      if (kind === "transition") {
        node.classList.add("on");
        getComputedStyle(node).opacity;
      }
      const animation = node.getAnimations()[0];
      if (
        !animation ||
        (kind === "spin" && !(animation instanceof CSSAnimation)) ||
        (kind === "transition" && !(animation instanceof CSSTransition))
      )
        throw Error(`missing real native ${kind}`);
      return { node, animation };
    };
    const css = (node: HTMLElement, pseudo: string | null = null) => {
      const computed = getComputedStyle(node, pseudo);
      return Object.fromEntries(
        Array.from(computed, (key) => [key, computed.getPropertyValue(key)]),
      );
    };
    const view: ClockRig["view"] = ({ node, animation }) => {
      const effect = animation.effect;
      if (!(effect instanceof KeyframeEffect)) throw Error("missing native keyframe model");
      return {
        time: animation.currentTime,
        startTime: animation.startTime,
        timeline: animation.timeline?.currentTime,
        rate: animation.playbackRate,
        pending: animation.pending,
        playState: animation.playState,
        timing: effect.getTiming(),
        computed: effect.getComputedTiming(),
        frames: effect.getKeyframes(),
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
      };
    };
    state.animationClockRig81 = {
      api,
      make,
      view,
      // Assigning a CSSAnimation effect changes its synthetic offset-0 frame.
      // Keep both glyph effects native; only transitions attach a source clone.
      model(handle) {
        if (!(handle.animation instanceof CSSTransition)) return null;
        if (!(handle.animation.effect instanceof KeyframeEffect))
          throw Error("missing source model");
        const model = new KeyframeEffect(handle.animation.effect);
        model.target = null;
        return model;
      },
      attach(handle, model) {
        if (model) {
          model.target = handle.node;
          handle.animation.effect = model;
        }
      },
      frame: () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
      remove(...handles) {
        for (const handle of handles) {
          handle.animation.cancel();
          handle.node.remove();
        }
      },
    };
  });
  return errors;
}

test("static opacity checkpoints retain native precision across rounded CSS values", async ({
  page,
}) => {
  const errors = await setup(page);
  const values = [0, 1, 0.7, 0.67543212, 0.67543225, 0.33333334321];
  const actual = await page.evaluate((values) => {
    const node = document.createElement("button");
    document.body.append(node);
    const { readStaticOpacity } = globalThis as unknown as ClockWindow;
    try {
      return values.map((value) => {
        node.style.opacity = String(value);
        const measured = readStaticOpacity(node);
        if (node.childNodes.length || node.getAnimations().length)
          throw Error("opacity sampling left temporary content or animations on the button");
        return measured;
      });
    } finally {
      node.remove();
    }
  }, values);
  expect(actual).toEqual(values.map(Math.fround));
  expect(errors).toEqual([]);
});

test("animation clock restores running native twins in the timeline domain after a busy job", async ({
  page,
}) => {
  const errors = await setup(page);
  const rows = await page.evaluate(async () => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const rows = [];
    for (const kind of ["transition", "spin"] as const) {
      for (const busy of [20, 40]) {
        // Both native clocks start in the same job. Never pause the live source
        // and never add performance.now() elapsed time to its native timeline.
        const native = rig.make(kind),
          source = rig.make(kind);
        await rig.frame();
        await rig.frame();
        await Promise.all([native.animation.ready, source.animation.ready]);
        const before = { native: rig.view(native), source: rig.view(source) };
        const originalEffect = source.animation.effect;
        const saved = rig.api.animationTimeValue(rig.api.captureAnimationTime(source.animation));
        saved.clock = rig.api.clockValue(saved.clock);
        const nativeSaved = rig.api.animationTimeValue(
          rig.api.captureAnimationTime(native.animation),
        );
        const model = rig.model(source);
        const afterCapture = rig.view(source);
        const until = performance.now() + busy;
        while (performance.now() < until) {
          // Deliberately block this job while document.timeline stays fixed.
        }
        const target = rig.make(kind),
          targetEffect = target.animation.effect;
        rig.attach(target, model);
        rig.api.restoreAnimationTime(target.animation, saved);
        const immediate = {
          native: rig.view(native),
          source: rig.view(source),
          restored: rig.view(target),
        };
        const immediateClocks = {
          native: rig.api.captureAnimationTime(native.animation),
          restored: rig.api.captureAnimationTime(target.animation),
        };
        await rig.frame();
        const nextFrame = {
          native: rig.view(native),
          source: rig.view(source),
          restored: rig.view(target),
        };
        const nextClocks = {
          native: rig.api.captureAnimationTime(native.animation),
          restored: rig.api.captureAnimationTime(target.animation),
        };
        rows.push({
          kind,
          busy,
          before,
          afterCapture,
          immediate,
          immediateClocks,
          nextFrame,
          nextClocks,
          nativeSaved,
          sourceEffectUnchanged: source.animation.effect === originalEffect,
          glyphTargetEffectUnchanged: kind !== "spin" || target.animation.effect === targetEffect,
          saved,
        });
        rig.remove(native, source, target);
      }
    }
    return { rows, remaining: document.getAnimations().length };
  });
  for (const row of rows.rows) {
    expect(row.before.source, `${row.kind}/${row.busy}: initial twins`).toEqual(row.before.native);
    expect(row.afterCapture, `${row.kind}/${row.busy}: capture purity`).toEqual(row.before.source);
    expect(row.sourceEffectUnchanged).toBe(true);
    expect(row.glyphTargetEffectUnchanged).toBe(true);
    expect(row.saved).toEqual(row.nativeSaved);
    expect(row.immediateClocks.restored).toEqual(row.immediateClocks.native);
    expect(row.nextClocks.restored).toEqual(row.nextClocks.native);
    expect(row.saved.startedAt).not.toBeNull();
    expect(row.saved.pending).toBe(false);
    expect(row.saved.paused).toBe(false);
    expect(row.immediate.source).toEqual(row.immediate.native);
    expect(row.nextFrame.source).toEqual(row.nextFrame.native);
    expect(row.immediate.restored, `${row.kind}/${row.busy}: same job`).toEqual(
      row.immediate.native,
    );
    expect(row.nextFrame.restored, `${row.kind}/${row.busy}: next RAF`).toEqual(
      row.nextFrame.native,
    );
  }
  expect(rows.remaining).toBe(0);
  expect(errors).toEqual([]);
});

test("loadingCircle capture preserves native synthetic frames and long fractional paused clocks", async ({
  page,
}) => {
  const errors = await setup(page);
  const rows = await page.evaluate(async () => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const rows = [];
    for (const requested of [
      0,
      141.567891,
      999.9999,
      1000.12345,
      600001.12345,
      3600000.5,
      9e8 + 0.125,
    ]) {
      const source = rig.make("spin"),
        target = rig.make("spin");
      source.animation.pause();
      target.animation.pause();
      await Promise.all([source.animation.ready, target.animation.ready]);
      source.animation.currentTime = requested;
      const sourceEffect = source.animation.effect,
        targetEffect = target.animation.effect,
        before = rig.view(source);
      const saved = rig.api.animationTimeValue(rig.api.captureAnimationTime(source.animation));
      saved.clock = rig.api.clockValue(saved.clock);
      const after = rig.view(source);
      rig.api.restoreAnimationTime(target.animation, saved);
      rows.push({
        requested,
        before,
        after,
        restored: rig.view(target),
        sourceEffectUnchanged: source.animation.effect === sourceEffect,
        targetEffectUnchanged: target.animation.effect === targetEffect,
        saved,
      });
      rig.remove(source, target);
    }
    return { rows, remaining: document.getAnimations().length };
  });
  for (const row of rows.rows) {
    expect(row.sourceEffectUnchanged).toBe(true);
    expect(row.targetEffectUnchanged).toBe(true);
    expect(row.after, `source purity at ${row.requested}`).toEqual(row.before);
    expect(row.restored, `restored native clock at ${row.requested}`).toEqual(row.before);
    expect(row.saved.paused).toBe(true);
    expect(row.saved.pending).toBe(false);
    expect(row.saved.clock).toMatchObject({ kind: "linear-infinite" });
  }
  expect(rows.remaining).toBe(0);
  expect(errors).toEqual([]);
});

test("settled paused clocks restore directly into fresh pending native targets", async ({
  page,
}) => {
  const errors = await setup(page);
  const rows = await page.evaluate(async () => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const rows = [];
    for (const kind of ["transition", "spin"] as const) {
      const source = rig.make(kind);
      source.animation.pause();
      await source.animation.ready;
      source.animation.currentTime = 141.567891;
      const before = rig.view(source),
        effect = source.animation.effect,
        saved = rig.api.animationTimeValue(rig.api.captureAnimationTime(source.animation));
      // This is the physical reconstruction path: the target has never been
      // paused or awaited. Restoration must settle it in this same job.
      const target = rig.make(kind),
        freshPending = target.animation.pending;
      rig.attach(target, rig.model(source));
      rig.api.restoreAnimationTime(target.animation, saved);
      const immediate = rig.view(target),
        immediateClock = rig.api.captureAnimationTime(target.animation),
        after = rig.view(source);
      await rig.frame();
      rows.push({
        kind,
        freshPending,
        before,
        after,
        immediate,
        immediateClock,
        saved,
        nextSource: rig.view(source),
        nextTarget: rig.view(target),
        sameEffect: source.animation.effect === effect,
      });
      rig.remove(source, target);
    }
    return { rows, remaining: document.getAnimations().length };
  });
  for (const row of rows.rows) {
    expect(row.freshPending).toBe(true);
    expect(row.saved.paused).toBe(true);
    expect(row.saved.pending).toBe(false);
    expect(row.sameEffect).toBe(true);
    expect(row.after).toEqual(row.before);
    expect(row.immediate).toEqual(row.before);
    expect(row.immediateClock).toEqual(row.saved);
    expect(row.nextTarget).toEqual(row.nextSource);
  }
  expect(rows.remaining).toBe(0);
  expect(errors).toEqual([]);
});

type PendingMode = "initial-play" | "initial-pause" | "running-pause" | "zero-rate" | "zero-seek";
async function pendingCases(page: Page, modes: PendingMode[]) {
  return page.evaluate(async (modes: PendingMode[]) => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const rows = [];
    for (const kind of ["transition", "spin"] as const) {
      for (const mode of modes) {
        const source = rig.make(kind);
        if (mode !== "initial-play" && mode !== "initial-pause") {
          await rig.frame();
          await rig.frame();
          await source.animation.ready;
        }
        if (mode === "zero-rate" || mode === "zero-seek") source.animation.playbackRate = 0;
        if (mode === "zero-seek") source.animation.currentTime = 141.567891;
        const pause = mode !== "initial-play";
        if (pause) source.animation.pause();
        const before = rig.view(source),
          effect = source.animation.effect;
        const saved = rig.api.animationTimeValue(rig.api.captureAnimationTime(source.animation));
        const target = rig.make(kind);
        rig.attach(target, rig.model(source));
        rig.api.restoreAnimationTime(target.animation, saved);
        const after = rig.view(source),
          immediate = rig.view(target),
          immediateClock = rig.api.captureAnimationTime(target.animation);
        await rig.frame();
        rows.push({
          kind,
          mode,
          pause,
          before,
          after,
          immediate,
          immediateClock,
          nextSource: rig.view(source),
          nextTarget: rig.view(target),
          sameEffect: source.animation.effect === effect,
          saved,
        });
        rig.remove(source, target);
      }
    }
    return { rows, remaining: document.getAnimations().length };
  }, modes);
}
function assertPending(rows: Awaited<ReturnType<typeof pendingCases>>) {
  for (const row of rows.rows) {
    expect(row.saved.pending).toBe(true);
    expect(row.saved.paused).toBe(row.pause);
    expect(row.sameEffect).toBe(true);
    expect(row.after, `${row.kind}/${row.mode}: source purity`).toEqual(row.before);
    expect(row.immediate, `${row.kind}/${row.mode}: same job`).toEqual(row.before);
    expect(row.immediateClock).toEqual(row.saved);
    expect(row.nextTarget, `${row.kind}/${row.mode}: next RAF`).toEqual(row.nextSource);
  }
  expect(rows.remaining).toBe(0);
}

test("animation clock preserves genuine initial pending play and pause states before and after RAF", async ({
  page,
}) => {
  const errors = await setup(page);
  assertPending(await pendingCases(page, ["initial-play", "initial-pause"]));
  expect(errors).toEqual([]);
});

test("external imperative running-to-pending-pause restores the complete native view", async ({
  page,
}) => {
  const errors = await setup(page);
  assertPending(await pendingCases(page, ["running-pause", "zero-rate", "zero-seek"]));
  expect(errors).toEqual([]);
});

test("external pause releases its presentation when resumed, sought, cancelled or removed", async ({
  page,
}) => {
  const errors = await setup(page);
  const result = await page.evaluate(async () => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const rows = [];
    for (const kind of ["transition", "spin"] as const) {
      for (const action of ["play", "seek", "cancel", "remove"] as const) {
        const source = rig.make(kind);
        await rig.frame();
        await rig.frame();
        await source.animation.ready;
        source.animation.pause();
        const saved = rig.api.animationTimeValue(rig.api.captureAnimationTime(source.animation));
        const target = rig.make(kind);
        rig.attach(target, rig.model(source));
        rig.api.restoreAnimationTime(target.animation, saved);
        await rig.frame();
        await Promise.all([source.animation.ready, target.animation.ready]);
        const styles = (handle: Handle) => {
          const css = getComputedStyle(handle.node);
          return [css.opacity, css.transform];
        };
        const before = [styles(source), styles(target)];
        const retentions = target.node.getAnimations().filter((item) => item !== target.animation);
        for (const item of [source, target]) {
          if (action === "play") item.animation.play();
          if (action === "seek") item.animation.currentTime = 100.25;
          if (action === "cancel") item.animation.cancel();
          if (action === "remove") item.node.remove();
        }
        await rig.frame();
        await rig.frame();
        rows.push({
          kind,
          action,
          before,
          after: [styles(source), styles(target)],
          retained: retentions.filter((animation) => animation.playState !== "idle").length,
        });
        rig.remove(source, target);
      }
    }
    return { rows, remaining: document.getAnimations().length };
  });
  for (const row of result.rows) {
    expect(row.before[1], row.kind).toEqual(row.before[0]);
    expect(row.after[1], row.action).toEqual(row.after[0]);
    expect(row.retained, row.action).toBe(0);
  }
  expect(result.remaining).toBe(0);
  expect(errors).toEqual([]);
});

test("terminal transition capture is pure and restored finish emits exactly one real own end", async ({
  page,
}) => {
  const errors = await setup(page);
  const result = await page.evaluate(async () => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const source = rig.make("transition");
    const sourceEnds: { property: string; own: boolean }[] = [];
    source.node.addEventListener("transitionend", (event) => {
      sourceEnds.push({ property: event.propertyName, own: event.target === source.node });
    });
    await rig.frame();
    await rig.frame();
    await source.animation.ready;
    source.animation.finish();
    const effect = source.animation.effect,
      before = rig.view(source),
      saved = rig.api.animationTimeValue(rig.api.captureAnimationTime(source.animation)),
      after = rig.view(source);
    const target = rig.make("transition"),
      targetEnds: { property: string; own: boolean }[] = [];
    target.node.addEventListener("transitionend", (event) => {
      targetEnds.push({ property: event.propertyName, own: event.target === target.node });
    });
    rig.attach(target, rig.model(source));
    rig.api.restoreAnimationTime(target.animation, saved);
    const restored = rig.view(target);
    for (let i = 0; i < 4; i++) await rig.frame();
    const result = {
      before,
      after,
      restored,
      saved,
      sameEffect: source.animation.effect === effect,
      sourceEnds,
      targetEnds,
    };
    rig.remove(source, target);
    return { ...result, remaining: document.getAnimations().length };
  });
  expect(result.sameEffect).toBe(true);
  expect(result.saved.finished).toBe(true);
  expect(result.saved.clock).toBeNull();
  expect(result.after).toEqual(result.before);
  expect(result.restored).toEqual(result.before);
  expect(result.sourceEnds).toEqual([{ property: "opacity", own: true }]);
  expect(result.targetEnds).toEqual([{ property: "opacity", own: true }]);
  expect(result.remaining).toBe(0);
  expect(errors).toEqual([]);
});

test("repeated snapshots preserve an external pause after ready at fractional playback rates", async ({
  page,
}) => {
  const errors = await setup(page);
  const data = await page.evaluate(async () => {
    const rig = (globalThis as unknown as ClockWindow).animationClockRig81;
    const rows = [];
    for (const kind of ["transition", "spin"] as const) {
      for (const rate of [1, 0.5, 1.25]) {
        const source = rig.make(kind);
        await rig.frame();
        await rig.frame();
        await source.animation.ready;
        source.animation.playbackRate = rate;
        source.animation.pause();
        await source.animation.ready;
        await rig.frame();
        const before = rig.view(source);
        const first = rig.api.captureAnimationTime(source.animation);
        const target = rig.make(kind);
        rig.attach(target, rig.model(source));
        rig.api.restoreAnimationTime(target.animation, first);
        const after = rig.view(source),
          copy = rig.view(target);
        const second = rig.api.animationTimeValue(rig.api.captureAnimationTime(target.animation));
        // A later replacement has a new timeline tick but the same held time.
        await rig.frame();
        const next = rig.make(kind);
        rig.attach(next, rig.model(target));
        rig.api.restoreAnimationTime(next.animation, second);
        rig.api.restoreAnimationTime(target.animation, second);
        rows.push({
          kind,
          rate,
          before,
          after,
          copy,
          held: rig.view(source),
          again: rig.view(target),
          next: rig.view(next),
        });
        rig.remove(source, target, next);
      }
    }
    return { rows, remaining: document.getAnimations().length };
  });
  for (const row of data.rows) {
    const label = `${row.kind}/${row.rate}`;
    expect(row.after, label).toEqual(row.before);
    expect(row.copy, label).toEqual(row.before);
    expect(row.again, label).toEqual(row.held);
    expect(row.next, label).toEqual(row.held);
  }
  expect(data.remaining).toBe(0);
  expect(errors).toEqual([]);
});

for (const owner of ["transition", "button"] as const) {
  test(`external opacity pause survives ${owner} reconstruction and releases on connected disposal`, async ({
    page,
  }) => {
    const errors = await setup(page);
    const row = await page.evaluate(async (owner) => {
      const {
        button,
        opacity: transitions,
        animationClockRig81: { frame },
      } = globalThis as unknown as ClockWindow;
      const make = (id: string) => {
        const element = document.createElement("button");
        element.id = id;
        element.className = "transition";
        return element;
      };
      const get = (node: HTMLElement) => {
        const transition = node
          .getAnimations()
          .find((a) => a instanceof CSSTransition && a.transitionProperty === "opacity");
        if (!transition) throw Error("missing native opacity transition");
        return transition;
      };
      const view = (node: HTMLElement) => {
        const a = get(node);
        if (!(a.effect instanceof KeyframeEffect)) throw Error("missing native keyframes");
        return {
          value: getComputedStyle(node).opacity,
          time: a.currentTime,
          state: a.playState,
          pending: a.pending,
          rate: a.playbackRate,
          computed: a.effect.getComputedTiming(),
          frames: a.effect.getKeyframes(),
        };
      };
      const source = make("old"),
        target = make(owner === "button" ? "old" : "next");
      document.body.append(source);
      const origin = button.mountRootTransition(source);
      origin.finish();
      getComputedStyle(source).opacity;
      origin.change(() => source.classList.add("on"));
      const native = get(source);
      await frame();
      await frame();
      await native.ready;
      native.pause();
      const before = view(source);
      let captured: ReturnType<typeof view>;
      target.classList.add("on");
      let dispose: () => void;
      if (owner === "button") {
        const snapshot = origin.snapshot();
        captured = view(source);
        button.projectRootTransition(target, snapshot, true);
        origin.dispose();
        source.replaceWith(target);
        const projected = button.mountRootTransition(target);
        projected.finish();
        dispose = projected.dispose;
      } else {
        const saved = transitions.validate(transitions.capture(source));
        captured = view(source);
        document.body.append(target);
        transitions.restore(
          target,
          saved,
          (styles) => {
            target.style.cssText = Object.entries(styles)
              .map(([key, value]) => `${key}:${value}`)
              .join(";");
          },
          { opacity: "1" },
        );
        dispose = () => transitions.clear(target);
      }
      const after = source.isConnected ? view(source) : null,
        copy = view(target);
      const live = get(target);
      await live.ready;
      await frame();
      const settled = source.isConnected ? view(source) : null,
        restored = view(target);
      const extra = target.getAnimations().filter((item) => item !== live);
      dispose();
      await frame();
      await frame();
      const report = {
        before,
        captured,
        after,
        copy,
        settled,
        restored,
        connected: target.isConnected,
        retained: extra.filter((a) => a.playState !== "idle").length,
        remaining: target.getAnimations().filter((a) => a !== live).length,
        state: live.playState,
        styles: document.querySelectorAll("style[data-antgo-component-style]").length,
      };
      if (source.isConnected) origin.dispose();
      native.cancel();
      live.cancel();
      source.remove();
      target.remove();
      return report;
    }, owner);
    expect(row.before.pending).toBe(true);
    expect(row.captured).toEqual(row.before);
    if (owner === "transition") expect(row.after).toEqual(row.before);
    else expect(row.after).toBeNull();
    expect(row.copy).toEqual(row.before);
    if (owner === "transition") expect(row.restored).toEqual(row.settled);
    else expect(row.restored).toEqual({ ...row.before, pending: false });
    expect(row.connected).toBe(true);
    expect(row.state).toBe("paused");
    expect(row.retained).toBe(0);
    expect(row.remaining).toBe(0);
    expect(row.styles).toBe(0);
    expect(errors).toEqual([]);
  });
}

test("disposing or unbinding a popup releases only its paused frame while the node stays connected", async ({
  page,
}) => {
  const errors = await setup(page);
  const rows = await page.evaluate(async () => {
    const { animationClockRig81: rig, createPopupMotion } = globalThis as unknown as ClockWindow;
    const results = [];
    for (const action of ["dispose", "unbind"]) {
      const owner = new AbortController();
      const motion = createPopupMotion({
        signal: owner.signal,
        name: () => "fade",
        enabled: () => true,
        commit: (work) => work(),
      });
      const source = rig.make("transition");
      motion.seed(true);
      motion.bind(source.node);
      await rig.frame();
      await rig.frame();
      await source.animation.ready;
      source.animation.pause();
      const saved = motion.snapshot();
      const target = rig.make("transition");
      motion.bind(target.node);
      motion.restore(saved);
      motion.afterPaint();
      await target.animation.ready;
      const before = getComputedStyle(target.node).opacity;
      const expected = getComputedStyle(source.node).opacity;
      if (action === "dispose") motion.dispose();
      else motion.bind(undefined);
      await rig.frame();
      const animations = target.node.getAnimations();
      results.push({
        action,
        expected,
        before,
        connected: target.node.isConnected,
        state: target.animation.playState,
        onlyNative: animations.length === 1 && animations[0] === target.animation,
      });
      owner.abort();
      rig.remove(source, target);
    }
    return results;
  });
  for (const row of rows) {
    expect(row.before, row.action).toBe(row.expected);
    expect(row.connected, row.action).toBe(true);
    expect(row.state, row.action).toBe("paused");
    expect(row.onlyNative, row.action).toBe(true);
  }
  expect(errors).toEqual([]);
});
