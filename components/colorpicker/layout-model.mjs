// Enumerate all supported panel layouts once, outside the request path.
import { execute, shape } from "./render.mjs";

const layouts = new Set();
for (const open of [false, true]) {
  for (const format of ["hex", "rgb", "hsb"]) {
    for (const disabledAlpha of [false, true]) {
      const memory = {};
      execute(memory, { open, format, disabledAlpha });
      layouts.add(shape(memory));
    }
  }
}
export const shapes = Array.from(layouts);
