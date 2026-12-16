import { cssValue } from "../theme/css";
import { ownSemanticStyle, quote } from "./semantic-styles";

const owners = new WeakSet<HTMLElement>();

export function measureTargetScrollbar(
  owner: HTMLElement,
  target: HTMLElement,
): { width: number; height: number } {
  const document = owner.ownerDocument;
  if (target.ownerDocument !== document)
    throw Error("scroll-lock: scrollbar target belongs to another document");
  const win = document.defaultView;
  if (!win) throw Error("scroll-lock: missing window");
  const bodyStyle = win.getComputedStyle(target),
    webkit = win.getComputedStyle(target, "::-webkit-scrollbar"),
    key = crypto.randomUUID(),
    selector = `[data-antgo-scrollbar-measure="${quote(key)}"]`,
    pseudo = ["width", "height"]
      .filter((name) => Number.parseInt(webkit.getPropertyValue(name), 10))
      .map((name) => `${name}:${cssValue(webkit.getPropertyValue(name))}`)
      .join(";");
  // No scrollbar occupies space when CSS explicitly hides both axes.
  if (bodyStyle.scrollbarWidth === "none" && !pseudo) return { width: 0, height: 0 };
  const css = `${selector}{position:absolute;left:0;top:0;width:100px;height:100px;overflow:scroll;scrollbar-color:${cssValue(bodyStyle.scrollbarColor)};scrollbar-width:${cssValue(bodyStyle.scrollbarWidth)}}${selector}::-webkit-scrollbar{${pseudo}}`;
  const release = ownSemanticStyle(owner, css, "layout", "scrollbar-measure");
  const measure = document.createElement("div");
  measure.dataset.antgoScrollbarMeasure = key;
  try {
    document.body.append(measure);
    return {
      width: measure.offsetWidth - measure.clientWidth,
      height: measure.offsetHeight - measure.clientHeight,
    };
  } finally {
    measure.remove();
    release();
  }
}

// Each portal owns its rule, as in rc-portal useScrollLocker. Nested owners can
// independently release their locks without removing another portal's rule.
export function ownScrollLock(owner: HTMLElement, initial: boolean) {
  if (owners.has(owner)) throw Error("scroll-lock: duplicate owner");
  owners.add(owner);
  let active = false,
    disposed = false,
    css = "",
    release: (() => void) | undefined;
  const write = (next: string) => {
    release?.();
    release = undefined;
    css = next;
    if (next) release = ownSemanticStyle(owner, next, "layout", "scroll-lock");
  };
  const sync = (enabled: boolean) => {
    if (disposed) throw Error("scroll-lock: disposed owner");
    if (typeof enabled !== "boolean") throw Error("scroll-lock: invalid enabled state");
    if (enabled === active) return;
    if (enabled) {
      const document = owner.ownerDocument,
        win = document.defaultView;
      if (!win) throw Error("scroll-lock: missing window");
      const width = measureTargetScrollbar(owner, document.body).width,
        overflowing =
          document.body.scrollHeight > (win.innerHeight || document.documentElement.clientHeight) &&
          win.innerWidth > document.body.offsetWidth;
      write(`html body{overflow-y:hidden;${overflowing ? `width:calc(100% - ${width}px);` : ""}}`);
    } else write("");
    active = enabled;
  };
  try {
    sync(initial);
  } catch (error) {
    release?.();
    owners.delete(owner);
    throw error;
  }
  return {
    sync,
    checkpoint(): () => void {
      const previous = { active, css };
      return () => {
        if (disposed) return;
        write(previous.css);
        active = previous.active;
      };
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      release?.();
      release = undefined;
      owners.delete(owner);
    },
  };
}
