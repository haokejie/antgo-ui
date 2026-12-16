import { type JSONValue, parseFloatButtonConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  mount as mountButton,
  project as projectButton,
  validate as validateButton,
} from "../button/client";
import { buttonEnabled, invokeControl, projectStyle, styleOwner, visualChange } from "./common";
import { registerIconDelegate } from "./trigger-icons";

export function validate(root: HTMLElement, context: ComponentContext): void {
  validateButton(root, context);
  const config = parseFloatButtonConfig(JSON.parse(root.dataset.antgoFloatProps ?? ""));
  if (
    root.dataset.antgoFloatKind !== "button" ||
    root.dataset.antgoButtonFamily !== "floatbutton" ||
    (config.triggerOwner && config.backTopOwner) ||
    !["true", "false"].includes(root.dataset.antgoFloatAutoSpace ?? "")
  )
    throw Error("floatbutton: invalid Button family declaration");
}
export function project(
  root: HTMLElement,
  previous: unknown,
  context: ComponentContext,
  preserve: boolean,
): void {
  projectStyle(root, previous, preserve);
  if (previous !== undefined && (!isRecord(previous) || previous.kind !== "button"))
    throw Error("floatbutton: invalid Button snapshot");
  projectButton(
    root,
    isRecord(previous) ? (previous.button as JSONValue) : undefined,
    context,
    preserve,
  );
}

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    validate(root, context);
    const config = parseFloatButtonConfig(JSON.parse(root.dataset.antgoFloatProps ?? ""));
    let dispatchingClick = false,
      deferredIcon: (() => void) | undefined;
    root.addEventListener(
      "click",
      (event) => {
        const control = config.triggerOwner ?? config.backTopOwner;
        if (!control || !buttonEnabled(root)) return;
        if (!(event instanceof MouseEvent)) {
          context.report(Error("floatbutton: click must be a MouseEvent"));
          return;
        }
        if (!dispatchingClick) {
          dispatchingClick = true;
          queueMicrotask(() => {
            dispatchingClick = false;
            const resume = deferredIcon;
            deferredIcon = undefined;
            if (!resume || owner.signal.aborted) return;
            try {
              resume();
            } catch (error) {
              context.report(error);
            }
          });
        }
        try {
          invokeControl(control, root, event);
        } catch (error) {
          context.report(error);
        }
      },
      { signal: owner.signal },
    );
    let button = mountButton(root, context);
    owner.cleanup(() => button.destroy());
    const style = styleOwner(root, config, context, owner.signal, config.callerClass);
    context.events.devWarning(root, config.warnings);
    owner.cleanup(
      registerIconDelegate(root, {
        defer: (resume) => {
          if (!dispatchingClick) return false;
          deferredIcon = resume;
          return true;
        },
        change: (swap, old) => {
          const saved = button.snapshot();
          const restore = () => {
            button.destroy();
            button = mountButton(root, context);
            button.restore(saved);
          };
          visualChange(root, old ? [old] : [], context, restore, () => {
            if (old) context.destroyOwned(old);
            swap();
            button.update();
            const live = [...root.children].find(
              (node) => node instanceof HTMLElement && node.dataset.antgoBtnIconKind === "regular",
            );
            if (live instanceof HTMLElement) context.mountOwned(live);
          });
        },
      }),
    );
    return {
      update: () => {
        button.update();
        style.update();
      },
      snapshot: () => ({
        kind: "button",
        button: button.snapshot(),
        zeroRuntime: style.snapshot(),
      }),
      restore: (raw) => {
        if (!isRecord(raw) || raw.kind !== "button" || !Object.hasOwn(raw, "button"))
          throw Error("floatbutton: invalid Button snapshot");
        style.restore(raw.zeroRuntime);
        button.restore(raw.button as JSONValue);
      },
      native: {
        snapshot: () => button.native?.snapshot() ?? null,
        restore: (raw) => {
          if (button.native) button.native.restore(raw);
          else if (raw !== null) throw Error("floatbutton: invalid native Button snapshot");
        },
      },
    };
  });
