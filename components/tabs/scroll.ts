// Ant Design 6.7.4, rc-tabs useTouchMove and TabNavList (MIT).
// Releasing a drag decays its last velocity at the native 20 ms cadence.
export function bindTabScroll(
  wrap: HTMLElement,
  signal: AbortSignal,
  move: (x: number, y: number) => boolean,
  release: () => void,
) {
  const tick = 20;
  const decay = 0.995 ** tick;
  let touch: Touch | undefined;
  let last = 0;
  let vx = 0,
    vy = 0;
  let momentum: number | undefined;
  let unlock: number | undefined;
  let wheelX = false;

  const stop = () => {
    clearInterval(momentum);
    momentum = undefined;
  };
  const offset = (x: number, y: number) => {
    if (!move(x, y)) return false;
    clearTimeout(unlock);
    unlock = window.setTimeout(release, 100);
    return true;
  };
  const end = (event: TouchEvent) => {
    if (
      !touch ||
      !Array.from(event.changedTouches).some((point) => point.identifier === touch?.identifier)
    )
      return;
    touch = undefined;
    if (event.type === "touchcancel" || Math.max(Math.abs(vx), Math.abs(vy)) < 0.1) return;
    momentum = window.setInterval(() => {
      if (Math.max(Math.abs(vx), Math.abs(vy)) < 0.01) {
        stop();
        return;
      }
      vx *= decay;
      vy *= decay;
      if (!offset(vx * tick, vy * tick)) stop();
    }, tick);
  };
  const passive = { signal, passive: true };
  wrap.addEventListener(
    "touchstart",
    (event) => {
      stop();
      touch = event.touches[0];
      vx = vy = 0;
      last = 0;
    },
    passive,
  );
  const doc = wrap.ownerDocument;
  doc.addEventListener(
    "touchmove",
    (event) => {
      if (!touch) return;
      const next = Array.from(event.touches).find(
        (point) => point.identifier === touch?.identifier,
      );
      if (!next) return;
      const dx = next.screenX - touch.screenX;
      const dy = next.screenY - touch.screenY;
      touch = next;
      if (!offset(dx, dy)) return;
      const now = Date.now();
      if (last && now > last) {
        vx = dx / (now - last);
        vy = dy / (now - last);
      }
      last = now;
    },
    { signal, passive: false },
  );
  doc.addEventListener("touchend", end, passive);
  doc.addEventListener("touchcancel", end, passive);
  wrap.addEventListener(
    "wheel",
    (event) => {
      const x = Math.abs(event.deltaX),
        y = Math.abs(event.deltaY);
      if (x !== y) wheelX = x > y;
      const delta = -(wheelX ? event.deltaX : event.deltaY);
      if (offset(delta, delta)) event.preventDefault();
    },
    { signal, passive: false },
  );
  signal.addEventListener(
    "abort",
    () => {
      stop();
      clearTimeout(unlock);
    },
    { once: true },
  );
}
