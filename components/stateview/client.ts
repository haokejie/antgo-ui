import { parseStateViewConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";

function descriptor(root: HTMLElement) {
  return parseStateViewConfig(JSON.parse(root.dataset.antgoProps ?? ""));
}
function reader(root: HTMLElement, context: ComponentContext, { show, text } = descriptor(root)) {
  if (show && !text && root instanceof HTMLDivElement) return () => context.models.condition(show);
  if (text && !show && root instanceof HTMLSpanElement && !root.childElementCount) {
    return () => {
      const { value, codec } = context.models.source(text);
      if (codec.kind !== "string" || codec.nullable || typeof value !== "string")
        throw Error("stateview: invalid text binding");
      return value;
    };
  }
  throw Error("stateview: invalid declaration");
}
export function validate(root: HTMLElement, context: ComponentContext) {
  reader(root, context)();
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const config = descriptor(root);
    const read = reader(root, context, config);
    function update() {
      const value = read();
      if (typeof value === "boolean") {
        if (root.hidden === value) root.hidden = !value;
      } else if (root.textContent !== value) root.textContent = value;
    }
    owner.cleanup(context.models.subscribe(update, [config.show, config.text]));
    update();
    return { update, snapshot: () => null, restore: update };
  });
