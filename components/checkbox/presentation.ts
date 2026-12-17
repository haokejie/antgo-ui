import type {
  CheckboxConfig,
  CheckboxGroupOption,
  SemanticState,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { mountElementDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";

type Config = CheckboxConfig | CheckboxGroupOption;
const parts = ["root", "icon", "label"];
const stateKey = (checked: boolean, disabled: boolean, indeterminate: boolean) =>
  `${checked}-${disabled}-${indeterminate}`;

export function readAppearance(node: HTMLElement, config: Config) {
  if (config.events) validateDOMEvents(config.events);
  const states = config.semantics;
  if (!states) return "";
  const fixed = states.length === 1 && states[0]?.key === "static";
  if (
    !node.id ||
    node.dataset.antgoSemanticOwner !== node.id ||
    !states.some((s) => s.key === node.dataset.antgoSemanticState) ||
    (!fixed &&
      (states.length !== 8 ||
        states.some(
          (state, index) => state.key !== stateKey(!!(index & 4), !!(index & 2), !!(index & 1)),
        )))
  )
    throw Error("checkbox: invalid semantic state");
  return semanticCSS(node.id, states, parts, { ownedParts: true, ownerWeight: 6 });
}

function caller(node: HTMLElement, state: SemanticState) {
  return [node.dataset.antgoCheckboxBase, state.classNames.root].filter(Boolean).join(" ");
}

export function mountAppearance(
  root: HTMLElement,
  node: HTMLElement,
  input: HTMLInputElement,
  box: HTMLElement,
  config: Config,
  css: string,
  context: ComponentContext,
) {
  const controller = new AbortController();
  const release = ownSemanticStyle(node, css);
  const states = config.semantics;
  const label = node.querySelector<HTMLElement>(':scope>[data-antgo-part="checkbox-label"]');
  if (config.events) {
    const hover = (listener: NonNullable<Config["events"]>[number]) =>
      listener.type === "mouseenter" || listener.type === "mouseleave";
    mountElementDOMEvents(node, root, config.events.filter(hover), context, controller.signal);
    mountElementDOMEvents(
      input,
      root,
      config.events.filter((listener) => !hover(listener)),
      context,
      controller.signal,
    );
  }
  const prefix = root.dataset.antgoPrefix;
  const standalone = node === root;
  return {
    update() {
      const dynamic = states && states.length > 1;
      if (!dynamic && !standalone) return;
      const key = stateKey(input.checked, input.disabled, input.indeterminate);
      const state = dynamic ? states.find((s) => s.key === key) : states?.[0];
      if (dynamic && !state) throw Error("checkbox: missing semantic state");
      const classes = state ? caller(node, state) : node.dataset.antgoCssVarCaller;
      if (standalone) node.dataset.antgoCssVarCaller = classes ?? "";
      const rootClasses = [
        `${prefix}-wrapper`,
        standalone && node.dataset.antgoCheckboxDirection === "rtl" && `${prefix}-rtl`,
        input.checked && `${prefix}-wrapper-checked`,
        input.disabled && `${prefix}-wrapper-disabled`,
        standalone ? node.dataset.antgoStructuralHash : `${prefix}-group-item`,
        classes,
      ]
        .filter(Boolean)
        .join(" ");
      const cssVarClass = standalone ? `${prefix}-css-var` : "";
      if (standalone) node.dataset.antgoCssVarUser = `${rootClasses} ${cssVarClass}`;
      const full = [rootClasses, node.dataset.antgoCssVar, cssVarClass].filter(Boolean).join(" ");
      if (node.className !== full) node.className = full;
      if (!state || !dynamic) return;
      node.dataset.antgoSemanticState = key;
      box.className = [
        prefix,
        state.classNames.icon,
        "ant-wave-target",
        input.checked && `${prefix}-checked`,
        input.disabled && `${prefix}-disabled`,
        input.indeterminate && `${prefix}-indeterminate`,
      ]
        .filter(Boolean)
        .join(" ");
      if (label)
        label.className = [`${prefix}-label`, state.classNames.label].filter(Boolean).join(" ");
    },
    dispose() {
      controller.abort();
      release();
    },
  };
}
