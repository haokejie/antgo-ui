import type { JSONValue } from "../../internal/browser/generated/protocol";
import {
  type CSSWidthEndpoint,
  type CSSWidthNativeModel,
  type CSSWidthTransitionState,
  createWidthTransitions,
} from "../../internal/browser/shared/css-transitions";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";

type Snapshot = {
  tag: string;
  presentation: "static" | "transition" | "unrendered" | "uninterpolable" | "unrestorable";
  width: CSSWidthEndpoint | null;
  transitions: CSSWidthTransitionState[];
  nativeModel: CSSWidthNativeModel | null;
};
const projected = new WeakMap<HTMLElement, { state: Snapshot; previous: JSONValue }>();
// Native savepoints belong to the same DOM node, including a remounted
// controller. They are not portable Region presentation snapshots.
const nativeSnapshots = new WeakMap<object, HTMLElement>();
function saved(value: JSONValue, transitions: ReturnType<typeof createWidthTransitions>): Snapshot {
  const keys = ["tag", "presentation", "width", "transitions", "nativeModel"];
  if (
    !isRecord(value) ||
    Reflect.ownKeys(value).length !== keys.length ||
    Reflect.ownKeys(value).some((key) => typeof key !== "string" || !keys.includes(key)) ||
    typeof value.tag !== "string" ||
    !value.tag ||
    !["static", "transition", "unrendered", "uninterpolable", "unrestorable"].includes(
      value.presentation as string,
    )
  )
    throw Error("selectbox: invalid root width snapshot");
  const active = transitions.validate(value.transitions);
  let nativeModel: CSSWidthNativeModel | null = null;
  if (value.presentation === "unrestorable") {
    if (
      !isRecord(value.nativeModel) ||
      Reflect.ownKeys(value.nativeModel).length !== 2 ||
      value.nativeModel.kind !== "native-model" ||
      typeof value.nativeModel.active !== "boolean" ||
      value.width !== null ||
      active.length
    )
      throw Error("selectbox: inconsistent native root width model");
    nativeModel = value.nativeModel as CSSWidthNativeModel;
  } else if (value.nativeModel !== null)
    throw Error("selectbox: unexpected native root width model");
  let width: CSSWidthEndpoint | null = null;
  if (value.presentation === "static") {
    if (active.length) throw Error("selectbox: inconsistent static root width snapshot");
    width = transitions.validateEndpoint(value.width);
  } else if (value.width !== null || (value.presentation === "transition") !== !!active.length)
    throw Error("selectbox: inconsistent root width snapshot");
  return {
    tag: value.tag,
    presentation: value.presentation as Snapshot["presentation"],
    width,
    transitions: active,
    nativeModel,
  };
}
function rendered(root: HTMLElement): boolean {
  if (!root.isConnected) return false;
  for (let node: HTMLElement | null = root; node; node = node.parentElement)
    if (getComputedStyle(node).display === "none") return false;
  return true;
}
export function projectRootWidth(
  root: HTMLElement,
  previous: JSONValue | undefined,
  preserve: boolean,
): void {
  if (root.isConnected) return;
  const snapshot =
    preserve && previous !== undefined ? saved(previous, createWidthTransitions()) : undefined;
  if (snapshot?.tag === root.tagName && previous !== undefined)
    projected.set(root, { state: snapshot, previous });
  else projected.delete(root);
}

// A replaced root needs the surviving before-change presentation before its
// first Select paint measures the target. Finish releases only the temporary
// target, so current props and the browser's own transition rules win.
export function mountRootWidth(root: HTMLElement, hints: () => readonly string[] = () => []) {
  const transitions = createWidthTransitions(hints);
  let sheet: ReturnType<typeof ownMutableStyle> | undefined;
  let applied: JSONValue | undefined;
  let ready = false;
  let restoring = false;
  let changing = 0;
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
    if (!sheet) sheet = ownMutableStyle(root, "select-root-width", css);
    else sheet.write(css);
  };
  const change = (run: () => void) => {
    if (!ready || restoring || changing) {
      run();
      return;
    }
    changing++;
    try {
      transitions.change(root, run);
    } finally {
      changing--;
    }
  };
  const begin = (snapshot: Snapshot) => {
    if (snapshot.presentation === "unrestorable")
      throw Error("selectbox: root width replacement requires a recoverable native endpoint model");
    release();
    try {
      const animation = snapshot.transitions[0];
      if (
        snapshot.presentation === "unrendered" ||
        snapshot.presentation === "uninterpolable" ||
        !rendered(root)
      ) {
        transitions.clear(root);
        write({ transition: "none" });
        void getComputedStyle(root).width;
      } else if (animation) {
        transitions.restore(root, snapshot.transitions, write, {
          width: animation.to.css,
        });
      } else {
        if (snapshot.width === null) throw Error("selectbox: missing static root width");
        transitions.clear(root);
        const width = transitions.validateEndpoint(snapshot.width);
        write({ transition: "none", width: width.css });
        void getComputedStyle(root).width;
      }
    } catch (error) {
      transitions.clear(root);
      try {
        release();
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "selectbox: root width cleanup failed");
      }
      throw error;
    }
  };
  const unchanged = (snapshot: Snapshot): boolean => {
    if (snapshot.presentation === "unrestorable" || snapshot.presentation === "transition")
      return false;
    const active = transitions.captureWidth(root);
    if (!Array.isArray(active) || active.length) return false;
    const visible = rendered(root);
    if (snapshot.presentation === "unrendered") return !visible;
    if (!visible) return false;
    const width = transitions.readWidth(root);
    if (snapshot.presentation === "uninterpolable") return width === null;
    return (
      width !== null &&
      !("kind" in width) &&
      snapshot.width !== null &&
      width.css === snapshot.width.css
    );
  };
  if (initial) begin(initial);
  const controller = {
    change,
    dispose: () => {
      transitions.clear(root);
      release();
    },
    finish: () => {
      if (initial) transitions.change(root, release);
      ready = true;
      applied = projection?.previous;
    },
    snapshot: (): JSONValue => {
      const captured = transitions.captureWidth(root);
      const active = Array.isArray(captured) ? captured : [];
      let presentation: Snapshot["presentation"] = "unrendered";
      let width: CSSWidthEndpoint | null = null;
      let nativeModel: CSSWidthNativeModel | null = null;
      if (!Array.isArray(captured)) {
        nativeModel = captured;
        presentation = "unrestorable";
      } else if (active.length) presentation = "transition";
      else if (rendered(root)) {
        const sampled = transitions.readWidth(root);
        if (sampled !== null && "kind" in sampled) {
          nativeModel = sampled;
          presentation = "unrestorable";
        } else {
          width = sampled;
          presentation = width === null ? "uninterpolable" : "static";
        }
      }
      return { tag: root.tagName, presentation, width, transitions: active, nativeModel };
    },
    nativeSnapshot: (): JSONValue => {
      const captured = transitions.captureWidth(root);
      let value: JSONValue;
      if (!Array.isArray(captured)) {
        value = {
          tag: root.tagName,
          presentation: "unrestorable",
          width: null,
          transitions: [],
          nativeModel: captured,
        };
      } else if (captured.length) {
        value = {
          tag: root.tagName,
          presentation: "transition",
          width: null,
          transitions: captured,
          nativeModel: null,
        };
      } else value = { tag: root.tagName, presentation: "static-css" };
      nativeSnapshots.set(value, root);
      return value;
    },
    nativeRestore: (value: JSONValue): void => {
      if (!isRecord(value) || nativeSnapshots.get(value) !== root || value.tag !== root.tagName)
        throw Error("selectbox: native root width snapshot belongs to another node");
      if (value.presentation !== "static-css") {
        if (value.presentation !== "transition" && value.presentation !== "unrestorable")
          throw Error("selectbox: invalid native root width snapshot");
        controller.restore(value, () => {});
        return;
      }
      const keys = ["tag", "presentation"];
      if (
        Reflect.ownKeys(value).length !== keys.length ||
        Reflect.ownKeys(value).some((key) => typeof key !== "string" || !keys.includes(key))
      )
        throw Error("selectbox: invalid static native root width snapshot");
      // The transaction has already restored its authoritative DOM and CSS.
      // Do not sample a static endpoint or release a surrounding Region's
      // temporary target; only discard curves created by the abandoned work.
      applied = undefined;
      const errors: unknown[] = [];
      try {
        if (typeof CSSTransition === "undefined" || typeof root.getAnimations !== "function")
          throw Error("selectbox: native root width observation is unavailable");
        for (const animation of root.getAnimations()) {
          if (
            !(animation instanceof CSSTransition) ||
            animation.transitionProperty !== "width" ||
            !(animation.effect instanceof KeyframeEffect) ||
            animation.effect.target !== root ||
            animation.effect.pseudoElement !== null
          )
            continue;
          try {
            animation.cancel();
          } catch (error) {
            errors.push(error);
          }
        }
      } catch (error) {
        errors.push(error);
      } finally {
        transitions.clear(root);
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length)
        throw new AggregateError(errors, "selectbox: native root width rollback failed");
    },
    restore: (value: JSONValue, run: () => void) => {
      const snapshot = saved(value, transitions);
      if (snapshot.tag !== root.tagName || value === applied) {
        change(run);
        applied = value;
        return;
      }
      applied = undefined;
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
          throw new AggregateError([error, cleanup], "selectbox: root width restore failed");
        }
        throw error;
      } finally {
        restoring = false;
      }
    },
  };
  return controller;
}
