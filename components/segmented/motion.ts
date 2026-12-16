import type { JSONValue } from "../../internal/browser/generated/protocol";
import {
  animationTimeValue,
  captureAnimationTime,
  restoreAnimationTime,
} from "../../internal/browser/shared/animation-clock";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { type ThumbGeometry, thumbGeometry } from "./logic";

type GeometryPair = { from: ThumbGeometry; to: ThumbGeometry };
type Phase = "start" | "active";
type Layout = { vertical: boolean; rtl: boolean };
const models = new WeakMap<object, { effect: KeyframeEffect; property?: string }>();
function geometry(raw: unknown): ThumbGeometry {
  if (
    !isRecord(raw) ||
    Object.keys(raw).length !== 6 ||
    ["left", "right", "width", "top", "bottom", "height"].some(
      (name) => typeof raw[name] !== "number" || !Number.isFinite(raw[name]),
    )
  )
    throw Error("segmented: invalid thumb geometry");
  return raw as ThumbGeometry;
}

export function mountThumb(
  root: HTMLElement,
  group: HTMLElement,
  prefix: string,
  motionName: string,
  vertical: boolean,
  rtl: boolean,
  paint: () => void,
) {
  let thumb: HTMLDivElement | undefined;
  let style: ReturnType<typeof ownMutableStyle> | undefined;
  let pair: GeometryPair | undefined;
  let phase: Phase = "start";
  const layout = { vertical, rtl };
  // rc-segmented captures the axis in the appear style, while its geometry
  // variables follow later orientation and direction changes.
  let verticalStyle = vertical;
  let frame = 0;
  let remaining = 0;
  const restored: Animation[] = [];
  const selector = `[data-antgo-segmented-thumb-owner="${quote(root.id)}"]`.repeat(4);
  const cancelFrame = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    remaining = 0;
  };
  const clear = () => {
    cancelFrame();
    for (const animation of restored.splice(0)) animation.cancel();
    thumb?.remove();
    thumb = undefined;
    style?.dispose();
    style = undefined;
    pair = undefined;
    verticalStyle = vertical;
  };
  const finish = () => {
    clear();
    paint();
  };
  const css = (source: Layout = layout) => {
    if (!pair) throw Error("segmented: missing thumb endpoints");
    let start = pair.from.left,
      active = pair.to.left;
    if (source.vertical) {
      start = pair.from.top;
      active = pair.to.top;
    } else if (source.rtl) {
      start = -pair.from.right;
      active = -pair.to.right;
    }
    const vars = {
      "--thumb-start-left": start,
      "--thumb-start-width": pair.from.width,
      "--thumb-active-left": active,
      "--thumb-active-width": pair.to.width,
      "--thumb-start-top": start,
      "--thumb-start-height": pair.from.height,
      "--thumb-active-top": active,
      "--thumb-active-height": pair.to.height,
    };
    const axis = verticalStyle ? "top" : "left";
    const dimension = verticalStyle ? "height" : "width";
    const endpoint = phase === "start" ? "start" : "active";
    return `${selector}{transform:translate${verticalStyle ? "Y" : "X"}(var(--thumb-${endpoint}-${axis}));${dimension}:var(--thumb-${endpoint}-${dimension});${Object.entries(
      vars,
    )
      .map(([name, value]) => `${name}:${value}px;`)
      .join("")}}`;
  };
  const write = (source: Layout = layout) => {
    if (!thumb || !style) throw Error("segmented: missing active thumb");
    const motion = `${prefix}-${motionName}`;
    thumb.className = `${prefix}-thumb ${motion} ${motion}-appear ${motion}-appear-${phase}`;
    style.write(css(source));
  };
  const schedule = (frames = 2) => {
    cancelFrame();
    remaining = frames;
    const next = () => {
      frame = 0;
      remaining--;
      if (remaining > 0) frame = requestAnimationFrame(next);
      else {
        verticalStyle = vertical;
        phase = "active";
        write();
      }
    };
    frame = requestAnimationFrame(next);
  };
  const install = (source: Layout = layout) => {
    if (thumb) return;
    const node = document.createElement("div");
    node.dataset.antgoSegmentedThumbOwner = root.id;
    style = ownMutableStyle(root, "segmented", css(source));
    thumb = node;
    node.addEventListener("transitionend", (event) => {
      if (event.target === node && phase === "active") finish();
    });
    node.addEventListener("animationend", (event) => {
      if (event.target === node && phase === "active") finish();
    });
    group.prepend(node);
    write(source);
  };
  return {
    active: () => thumb !== undefined,
    select(previous: HTMLElement | undefined, next: HTMLElement | undefined) {
      const measure = (node: HTMLElement | undefined) => {
        if (!node?.offsetParent || !node.parentElement) return null;
        return thumbGeometry(
          {
            offsetLeft: node.offsetLeft,
            offsetTop: node.offsetTop,
            clientWidth: node.clientWidth,
            clientHeight: node.clientHeight,
            parentElement: node.parentElement,
          },
          vertical,
        );
      };
      const from = measure(previous),
        to = measure(next);
      if (!from || !to) {
        clear();
        return;
      }
      pair = { from, to };
      if (thumb) {
        // A replacement can have effects from the old layout axis. Once the
        // next option is known, only the current CSS transitions own the thumb.
        for (const animation of restored.splice(0)) animation.cancel();
        write();
      } else {
        phase = "start";
        install();
        schedule();
      }
    },
    snapshot(): JSONValue {
      if (!thumb || !pair) return null;
      const effects = thumb.getAnimations().map((animation) => {
        if (!(animation.effect instanceof KeyframeEffect))
          throw Error("segmented: unsupported thumb animation");
        const entry = { time: captureAnimationTime(animation) };
        const effect = new KeyframeEffect(animation.effect);
        effect.target = null;
        models.set(
          entry,
          animation instanceof CSSTransition
            ? { effect, property: animation.transitionProperty }
            : { effect },
        );
        return entry;
      });
      return {
        ...pair,
        phase,
        remaining,
        vertical,
        rtl,
        verticalStyle,
        effects,
      } as unknown as JSONValue;
    },
    restore(raw: JSONValue) {
      clear();
      if (raw === null) return;
      if (
        !isRecord(raw) ||
        !["start", "active"].includes(String(raw.phase)) ||
        typeof raw.vertical !== "boolean" ||
        typeof raw.rtl !== "boolean" ||
        typeof raw.verticalStyle !== "boolean" ||
        !Number.isInteger(raw.remaining) ||
        (raw.remaining as number) < 0 ||
        (raw.remaining as number) > 2 ||
        !Array.isArray(raw.effects)
      )
        throw Error("segmented: invalid thumb snapshot");
      pair = { from: geometry(raw.from), to: geometry(raw.to) };
      // Seed the replacement node's own CSS transitions before restoring their
      // clocks. A second, independent Animation would mask a subsequent redirect.
      const resume = raw.phase === "active" && raw.effects.length > 0;
      phase = resume ? "start" : (raw.phase as Phase);
      const previous = { vertical: raw.vertical, rtl: raw.rtl };
      verticalStyle = raw.verticalStyle;
      install(previous);
      thumb?.getBoundingClientRect();
      if (resume) {
        phase = "active";
        write(previous);
      }
      const transitions = new Map<string, CSSTransition>();
      for (const animation of thumb?.getAnimations() ?? [])
        if (animation instanceof CSSTransition)
          transitions.set(animation.transitionProperty, animation);
      for (const entry of raw.effects) {
        if (!isRecord(entry)) throw Error("segmented: invalid thumb effect");
        const model = models.get(entry);
        if (!model) throw Error("segmented: missing native thumb model");
        const effect = new KeyframeEffect(model.effect);
        effect.target = thumb ?? null;
        const transition = model.property && transitions.get(model.property);
        if (transition) {
          transition.effect = effect;
          restoreAnimationTime(transition, animationTimeValue(entry.time));
        } else {
          // Non-transition effects and endpoints absent on a changed axis
          // cannot be adopted by the new layout's CSS transition.
          const animation = new Animation(effect, document.timeline);
          restored.push(animation);
          animation.addEventListener("finish", finish, { once: true });
          restoreAnimationTime(animation, animationTimeValue(entry.time));
        }
      }
      // Apply the new layout only after restoring the old transition. The
      // browser can now reverse from its exact live position and shorten time.
      if (vertical !== previous.vertical || rtl !== previous.rtl) write();
      if (phase === "start" && (raw.remaining as number) > 0) schedule(raw.remaining as number);
    },
    destroy: clear,
  };
}
