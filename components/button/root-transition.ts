import type { JSONValue } from "../../internal/browser/generated/protocol";
import {
  type CSSTransitionState,
  createCSSTransitions,
} from "../../internal/browser/shared/css-transitions";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";

type Snapshot = {
  tag: string;
  presentation: "static" | "transition" | "unrendered";
  opacity: number | null;
  transitions: CSSTransitionState[];
};
const transitions = createCSSTransitions(["opacity"]);
const projected = new WeakMap<HTMLElement, { state: Snapshot; previous: JSONValue }>();
function saved(value: JSONValue): Snapshot {
  if (
    !isRecord(value) ||
    typeof value.tag !== "string" ||
    !["BUTTON", "A"].includes(value.tag) ||
    typeof value.presentation !== "string" ||
    !["static", "transition", "unrendered"].includes(value.presentation)
  )
    throw Error("button: invalid root transition snapshot");
  const active = transitions.validate(value.transitions);
  const hasTransition = active.length > 0;
  if (value.presentation === "static") {
    if (
      active.length ||
      typeof value.opacity !== "number" ||
      !Number.isFinite(value.opacity) ||
      value.opacity < 0 ||
      value.opacity > 1
    )
      throw Error("button: inconsistent static root presentation");
  } else if (value.opacity !== null || (value.presentation === "transition") !== hasTransition)
    throw Error("button: inconsistent root transition presentation");
  return {
    tag: value.tag,
    presentation: value.presentation as Snapshot["presentation"],
    opacity: value.opacity as number | null,
    transitions: active,
  };
}
function rendered(root: HTMLElement): boolean {
  if (!root.isConnected) return false;
  for (let node: HTMLElement | null = root; node; node = node.parentElement)
    if (getComputedStyle(node).display === "none") return false;
  return true;
}
export function projectRootTransition(
  root: HTMLElement,
  previous: JSONValue | undefined,
  preserve: boolean,
): void {
  if (root.isConnected) return;
  const snapshot = preserve && previous !== undefined ? saved(previous) : undefined;
  if (snapshot?.tag === root.tagName && previous !== undefined)
    projected.set(root, { state: snapshot, previous });
  else projected.delete(root);
}

// Keep the old opacity target private until the new component state is selected.
// Releasing that target lets the browser retarget its original canonical curve.
export function mountRootTransition(root: HTMLElement) {
  let sheet: ReturnType<typeof ownMutableStyle> | undefined;
  let applied: JSONValue | undefined;
  let ready = false;
  let restoring = false;
  const projection = projected.get(root);
  const initial = projection?.state;
  projected.delete(root);
  const selector = `[id="${quote(root.id)}"]`;
  const release = () => {
    const previous = sheet;
    sheet = undefined;
    previous?.dispose();
  };
  const write = (declarations: Record<string, string>) => {
    const body = Object.entries(declarations)
      .map(([name, value]) => `${name}:${value}!important;`)
      .join("");
    const css = `${selector}{${body}}`;
    if (!sheet) sheet = ownMutableStyle(root, "button-root-transition", css);
    else sheet.write(css);
  };
  const change = (run: () => void) => {
    if (ready && !restoring) transitions.change(root, run);
    else run();
  };
  const begin = (snapshot: Snapshot) => {
    release();
    try {
      const animation = snapshot.transitions[0];
      if (snapshot.presentation === "unrendered" || !rendered(root)) {
        // An unrendered endpoint has no surviving before-change curve. Cancel
        // setup-only curves without inventing opacity for a hidden subtree.
        transitions.clear(root);
        write({ transition: "none" });
        void getComputedStyle(root).opacity;
      } else if (animation) {
        transitions.restore(root, snapshot.transitions, write, {
          opacity: String(animation.to.value),
        });
      } else {
        if (snapshot.opacity === null) throw Error("button: missing static root opacity");
        transitions.clear(root);
        write({ transition: "none", opacity: String(snapshot.opacity) });
        void getComputedStyle(root).opacity;
      }
    } catch (error) {
      transitions.clear(root);
      try {
        release();
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "button: root transition cleanup failed");
      }
      throw error;
    }
  };
  const unchanged = (snapshot: Snapshot): boolean => {
    if (snapshot.presentation === "transition" || transitions.capture(root).length) return false;
    const visible = rendered(root);
    if (snapshot.presentation === "unrendered") return !visible;
    return visible && transitions.read(root, "opacity").value === snapshot.opacity;
  };
  const controller = {
    change,
    dispose: () => {
      transitions.clear(root);
      release();
    },
    finish: () => {
      if (initial) {
        begin(initial);
        transitions.change(root, release);
      }
      ready = true;
      applied = projection?.previous;
    },
    // Native rollback runs after DOM and CSS have been restored on this node.
    // Only an in-flight curve needs to travel with the checkpoint. Region
    // replacements still need snapshot()'s exact, portable static endpoint.
    nativeSnapshot: (): JSONValue => {
      const active = transitions.capture(root);
      if (!active.length) return null;
      return { tag: root.tagName, presentation: "transition", opacity: null, transitions: active };
    },
    nativeRestore: (value: JSONValue) => {
      if (value !== null) {
        controller.restore(value, () => {});
        return;
      }
      applied = undefined;
      try {
        for (const animation of root.getAnimations()) {
          if (
            animation instanceof CSSTransition &&
            animation.transitionProperty === "opacity" &&
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target === root &&
            animation.effect.pseudoElement === null
          )
            animation.cancel();
        }
      } finally {
        transitions.clear(root);
      }
    },
    snapshot: (): JSONValue => {
      const active = transitions.capture(root);
      // Native models own active presentation. A display:none subtree has no
      // rendered before-change style, and cannot create a sampling transition.
      let presentation: Snapshot["presentation"] = "unrendered";
      let opacity: number | null = null;
      if (active.length) presentation = "transition";
      else if (rendered(root)) {
        presentation = "static";
        opacity = transitions.read(root, "opacity").value;
      }
      return { tag: root.tagName, presentation, opacity, transitions: active };
    },
    restore: (value: JSONValue, run: () => void) => {
      const snapshot = saved(value);
      if (snapshot.tag !== root.tagName || value === applied) {
        change(run);
        applied = value;
        return;
      }
      applied = undefined;
      // A global native rollback visits every Button. Preserve an already
      // exact before-change state without installing and flushing a temporary
      // stylesheet for each unchanged root on the page.
      if (unchanged(snapshot)) {
        change(run);
        applied = value;
        return;
      }
      begin(snapshot);
      restoring = true;
      try {
        run();
        transitions.change(root, release);
        applied = value;
      } catch (error) {
        transitions.clear(root);
        try {
          release();
        } catch (cleanup) {
          throw new AggregateError([error, cleanup], "button: root transition restore failed");
        }
        throw error;
      } finally {
        restoring = false;
      }
    },
  };
  return controller;
}
