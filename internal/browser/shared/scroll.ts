// Ant Design 6.6.7 getScroll/useScroll/scrollTo/easeInOutCubic, MIT.
export type ScrollTarget = Window | Document | HTMLElement | null;

// A same-origin frame has its own Document constructor.
function isScrollDocument(target: ScrollTarget): target is Document {
  return target !== null && "nodeType" in target && target.nodeType === 9;
}

export function getScroll(target: ScrollTarget): number {
  if (target instanceof Window) return target.pageYOffset;
  if (isScrollDocument(target)) return target.documentElement.scrollTop;
  return target?.scrollTop ?? 0;
}

export function scrollProgress(target: ScrollTarget): number {
  const scroll = getScroll(target);
  let element: HTMLElement | null = null;
  if (target instanceof Window) element = target.document.documentElement;
  else if (isScrollDocument(target)) element = target.documentElement;
  else if (target instanceof HTMLElement) element = target;
  if (!element) return 0;
  return progressValue(scroll, element.scrollHeight, element.clientHeight);
}

export function progressValue(scroll: number, height: number, client: number): number {
  const max = Math.max(height - client, 0);
  return max > 0 ? Math.min(Math.max(scroll / max, 0), 1) : 0;
}

export function easeInOutCubic(time: number, begin: number, end: number, duration: number): number {
  const change = end - begin;
  let phase = time / (duration / 2);
  if (phase < 1) return (change / 2) * phase * phase * phase + begin;
  phase -= 2;
  return (change / 2) * (phase * phase * phase + 2) + begin;
}

export function setScroll(target: ScrollTarget, top: number): void {
  if (target instanceof Window) target.scrollTo(window.pageXOffset, top);
  else if (isScrollDocument(target)) target.documentElement.scrollTop = top;
  else (target as HTMLElement).scrollTop = top;
}

export type ScrollRunState = { from: number; to: number; start: number; duration: number };
export type ScrollRunOptions = {
  target: ScrollTarget;
  to: number;
  duration?: number;
  from?: number;
  start?: number;
  signal?: AbortSignal;
  onFinish?: () => void;
  onError?: (error: unknown) => void;
};

// Each call owns exactly one native scrollTo run. Parallelism and replacement
// belong to the caller, as BackTop and Anchor use different policies.
export function createScrollRun(options: ScrollRunOptions) {
  const state: ScrollRunState = {
    from: options.from ?? getScroll(options.target),
    to: options.to,
    start: options.start ?? Date.now(),
    duration: options.duration ?? 450,
  };
  let frame = 0,
    cancelled = false;
  const cancel = () => {
    cancelled = true;
    cancelAnimationFrame(frame);
    options.signal?.removeEventListener("abort", cancel);
  };
  const finish = () => {
    cancel();
    options.onFinish?.();
  };
  const tick = () => {
    if (cancelled) return;
    try {
      const elapsed = Date.now() - state.start;
      setScroll(
        options.target,
        easeInOutCubic(Math.min(elapsed, state.duration), state.from, state.to, state.duration),
      );
      if (elapsed < state.duration) frame = requestAnimationFrame(tick);
      else finish();
    } catch (error) {
      cancel();
      if (options.onError) options.onError(error);
      else throw error;
    }
  };
  if (options.signal?.aborted) cancel();
  else if (state.duration <= 0) {
    setScroll(options.target, state.to);
    finish();
  } else {
    options.signal?.addEventListener("abort", cancel, { once: true });
    frame = requestAnimationFrame(tick);
  }
  return { cancel, snapshot: (): ScrollRunState => ({ ...state }) };
}
