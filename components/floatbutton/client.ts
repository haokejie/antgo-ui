import type { JSONValue } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { isRecord } from "../../internal/browser/shared/schema";
import * as backtop from "./backtop-client";
import * as button from "./button-client";
import * as group from "./group-client";

function client(root: HTMLElement) {
  switch (root.dataset.antgoFloatKind) {
    case "button":
      return button;
    case "group":
      return group;
    case "backtop":
      return backtop;
    default:
      throw Error("floatbutton: invalid component kind");
  }
}
function differentKind(root: HTMLElement, raw: unknown): boolean {
  if (raw === undefined) return false;
  if (!isRecord(raw) || !["button", "group", "backtop"].includes(String(raw.kind)))
    throw Error("floatbutton: invalid component snapshot");
  return raw.kind !== root.dataset.antgoFloatKind;
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  client(root).validate(root, context);
};
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  context: ComponentContext,
  preserve: boolean,
): void => {
  if (differentKind(root, previous)) {
    client(root).project(root, undefined, context, false);
    return;
  }
  client(root).project(root, previous, context, preserve);
};
export const mount: Mount = (root, context) => {
  const mounted = client(root).mount(root, context);
  return {
    ...mounted,
    restore: (raw) => {
      if (!differentKind(root, raw)) mounted.restore(raw);
    },
  };
};
