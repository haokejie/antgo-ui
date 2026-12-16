import type { WaveConfig } from "../generated/protocol";
import { cssValue } from "../theme/css";
import { validateExpression } from "./expression";

import { validateCSSProperty } from "./semantic-styles";
export function validateWave(value: WaveConfig): void {
  if (!["click", "mousedown", "mouseup", "pointerdown", "pointerup"].includes(value.triggerType))
    throw Error("wave: invalid trigger");
  const styles = (literal: Record<string, string>, dynamic: Record<string, unknown>) => {
    for (const [name, text] of Object.entries(literal)) {
      validateCSSProperty(name);
      cssValue(text);
    }
    for (const [name, item] of Object.entries(dynamic)) {
      validateCSSProperty(name);
      validateExpression(item as Parameters<typeof validateExpression>[0], false);
    }
  };
  for (const layer of value.showEffect?.layers ?? []) {
    styles(layer.style, layer.styles);
    for (const expression of [layer.duration, layer.delay, layer.easing])
      validateExpression(expression, false);
    if (layer.when) validateExpression(layer.when, false);
    if (layer.iterations < 1) throw Error("wave: invalid iterations");
    let last = -1;
    for (const frame of layer.keyframes) {
      if (frame.offset < 0 || frame.offset > 1 || frame.offset < last)
        throw Error("wave: invalid keyframe offset");
      last = frame.offset;
      styles(frame.style, frame.styles);
    }
  }
}
