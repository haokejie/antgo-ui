import {
  parseColorPickerConfig,
  parseTooltipConfig,
} from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { preparedSpec, stylePlan } from "./logic";
import { initial, readState } from "./native_gen.mjs";
export function read(root: HTMLElement) {
  const c = parseColorPickerConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  if (
    !(root instanceof HTMLTemplateElement) ||
    root.id !== `${c.triggerId}-root` ||
    c.prefix !== prefix
  )
    throw Error("colorpicker: invalid owner identity");
  const tree = root.getRootNode();
  if (!(tree instanceof Document || tree instanceof DocumentFragment))
    throw Error("colorpicker: owner is outside its prepared tree");
  const source = tree.getElementById(c.popoverId),
    trigger = tree.getElementById(c.triggerId);
  if (
    !(source instanceof HTMLTemplateElement) ||
    source.dataset.antgoComponent !== "popover" ||
    !(trigger instanceof HTMLElement)
  )
    throw Error("colorpicker: missing real Popover/trigger");
  const popup = parseTooltipConfig(JSON.parse(source.dataset.antgoProps ?? "")),
    sources = new Map<string, HTMLTemplateElement>();
  for (const node of root.content.children) {
    if (
      !(node instanceof HTMLTemplateElement) ||
      !node.dataset.antgoColorpickerSource ||
      sources.has(node.dataset.antgoColorpickerSource)
    )
      throw Error("colorpicker: invalid prepared source");
    validatePreparedContent(node.content);
    sources.set(node.dataset.antgoColorpickerSource, node);
  }
  for (const name of ["panel", "hue", "gradient", "format", "input-hex", "input-rgb", "input-hsb"])
    if (!sources.has(name)) throw Error(`colorpicker: missing ${name} source`);
  const sp = preparedSpec(c);
  if (c.renderState === undefined) initial(sp);
  else readState(c.renderState, sp);
  const styles = stylePlan(root.id, c);
  return { styles, c, prefix, source, trigger, popup, sources };
}
