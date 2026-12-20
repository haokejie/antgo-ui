import type { ColorPickerConfig, SemanticState } from "../../internal/browser/generated/protocol";
import { quote, validateCSSProperty } from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import { geometryStyle } from "./logic";
import type { Presentation } from "./native_gen.mjs";

type View = {
  root: HTMLElement;
  trigger?: HTMLElement;
  content?: HTMLElement;
  popup?: HTMLElement;
  c: ColorPickerConfig;
  ui: Presentation;
  state: SemanticState;
  customText: boolean;
};
const popupClasses = new WeakMap<HTMLElement, Set<string>>();
const textFrames = new WeakMap<HTMLElement, string>();
const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const tokens = (value: string) => value.split(/\s+/).filter(Boolean);

function applyPopupClasses(node: HTMLElement, names: string[]) {
  // Popover owns the base classes. Only retire picker additions that no
  // longer apply, keeping shared styling active throughout a repaint.
  const owned = popupClasses.get(node) ?? new Set<string>();
  for (const name of owned) {
    if (names.includes(name)) continue;
    node.classList.remove(name);
    owned.delete(name);
  }
  let added = false;
  for (const name of names) {
    if (node.classList.contains(name)) continue;
    node.classList.add(name);
    owned.add(name);
    added = true;
  }
  popupClasses.set(node, owned);
  return added;
}

function semantic(node: HTMLElement, owner: string, part: string): void {
  node.dataset.antgoSemanticPart = part;
  node.dataset.antgoSemanticPartOwner = owner;
}

function body(view: View): void {
  const { root, trigger, c, ui, state } = view;
  if (!trigger) return;
  const selector = `[data-antgo-semantic-part="body"][data-antgo-semantic-part-owner="${CSS.escape(root.id)}"]`;
  let node = trigger.querySelector<HTMLElement>(selector);
  const cleared = node?.classList.contains(`${c.prefix}-clear`);
  if (!node || cleared !== ui.trigger.cleared) {
    const replacement = document.createElement("div");
    semantic(replacement, root.id, "body");
    if (node) node.replaceWith(replacement);
    else trigger.prepend(replacement);
    node = replacement;
  }
  if (ui.trigger.cleared) {
    const disabled = state.key === "disabled";
    node.className = classes(
      `${c.prefix}-clear`,
      state.classNames.body,
      disabled && `${c.prefix}-clear-disabled`,
    );
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", "Clear color");
    node.tabIndex = disabled ? -1 : 0;
    if (disabled) node.setAttribute("aria-disabled", "true");
    else node.removeAttribute("aria-disabled");
    return;
  }
  node.className = classes(`${c.prefix}-color-block`, state.classNames.body);
  let inner = node.firstElementChild;
  if (!(inner instanceof HTMLDivElement)) {
    inner = document.createElement("div");
    node.replaceChildren(inner);
  }
  const color = inner as HTMLDivElement;
  color.className = classes(`${c.prefix}-color-block-inner`, state.classNames.content);
  color.dataset.antgoColorpickerTriggerColor = "";
  color.dataset.antgoColorpickerOwner = c.triggerId;
  semantic(color, root.id, "content");
}

function text(view: View): void {
  const { root, trigger, c, ui, state, customText } = view;
  if (!trigger || (!c.showText && !customText)) return;
  let node = trigger.querySelector<HTMLElement>("[data-antgo-colorpicker-trigger-text]");
  if (!node) {
    node = document.createElement("div");
    node.dataset.antgoColorpickerTriggerText = "";
    semantic(node, root.id, "description");
    trigger.append(node);
  }
  const className = classes(`${c.prefix}-trigger-text`, state.classNames.description);
  if (node.className !== className) node.className = className;
  if (customText) return;
  const gradient = ui.color.colors !== undefined && !ui.color.cleared,
    frame = JSON.stringify([gradient, ui.trigger.text]);
  if (textFrames.get(node) === frame) return;
  textFrames.set(node, frame);
  if (!gradient) {
    node.textContent = ui.trigger.text.map((part) => part.text).join("");
    return;
  }
  node.replaceChildren(
    ...ui.trigger.text.map((part) => {
      const cell = document.createElement("span");
      cell.className = classes(
        `${c.prefix}-trigger-text-cell`,
        part.inactive && `${c.prefix}-trigger-text-cell-inactive`,
      );
      cell.textContent = part.text;
      return cell;
    }),
  );
}

// This painter updates source projections only. Child controls keep their own
// controllers, DOM, subscriptions and input drafts.
export function paintView(view: View, colorsOnly = false): string {
  const { root, trigger, content, popup, c, ui, state } = view,
    owner = `[data-antgo-colorpicker-owner="${quote(c.triggerId)}"]`,
    css: string[] = [geometryStyle(c.triggerId, ui)];
  // Popover rewrites its base classes on every paint. Restore picker styles
  // before touching focusable controls, since tabIndex can flush layout.
  if (popup && !colorsOnly) {
    const names = tokens(
      classes(
        c.prefix,
        c.hashClass,
        c.rootClass,
        root.dataset.antgoCssVar,
        `${c.prefix}-css-var`,
        c.rtl && `${c.prefix}-rtl`,
        state.classNames["popup.root"],
      ),
    );
    const added = applyPopupClasses(popup, names);
    // rc-trigger appends placement after the composed overlay classes.
    const placement = [...popup.classList].find((name) =>
      name.startsWith(`${popup.classList.item(0)}-placement-`),
    );
    if (placement && added) {
      popup.classList.remove(placement);
      popup.classList.add(placement);
    }
    popup.dataset.antgoColorpickerPopupOwner = c.triggerId;
    if (content) {
      applyPopupClasses(content, tokens(state.classNames["popup.container"] ?? ""));
      content.dataset.antgoColorpickerContainerOwner = c.triggerId;
    }
  }
  if (trigger?.hasAttribute("data-antgo-colorpicker-trigger")) {
    if (!colorsOnly) {
      const status = trigger.dataset.antgoFieldStatus ?? "";
      if (status && !["success", "warning", "error", "validating"].includes(status))
        throw Error("colorpicker: invalid inherited Form status");
      trigger.dataset.antgoSemanticOwner = root.id;
      trigger.dataset.antgoSemanticState = state.key;
      trigger.className = classes(
        `${c.prefix}-trigger`,
        status && `${c.prefix}-status-${status}`,
        c.size === "small" && `${c.prefix}-sm`,
        c.size === "large" && `${c.prefix}-lg`,
        trigger.dataset.antgoColorpickerProviderClass,
        c.rootClass,
        root.dataset.antgoCssVar,
        `${c.prefix}-css-var`,
        c.rtl && `${c.prefix}-rtl`,
        c.callerClass,
        c.hashClass,
        state.classNames.root,
        ui.open && `${c.prefix}-trigger-active`,
        state.key === "disabled" && `${c.prefix}-trigger-disabled`,
      );
      body(view);
    }
    text(view);
  } else if (trigger) {
    css.push(`#${CSS.escape(trigger.id)}{--ant-color-picker-value:${cssValue(ui.trigger.css)};}`);
  }
  if (content) {
    for (const node of content.querySelectorAll<HTMLElement>(
      `[data-antgo-colorpicker-clear="${CSS.escape(c.triggerId)}"]`,
    )) {
      node.classList.toggle(`${c.prefix}-clear-disabled`, ui.panel.clear.disabled);
      const tabIndex = ui.panel.clear.disabled ? -1 : 0;
      if (node.tabIndex !== tabIndex) node.tabIndex = tabIndex;
      if (ui.panel.clear.disabled) node.setAttribute("aria-disabled", "true");
      else node.removeAttribute("aria-disabled");
    }
    for (const node of content.querySelectorAll<HTMLElement>(
      `[data-antgo-colorpicker-preset-color]${owner}`,
    )) {
      const [group, index] = (node.dataset.antgoColorpickerPresetColor ?? "")
          .split(":")
          .map(Number),
        color =
          group === undefined || index === undefined
            ? undefined
            : ui.panel.presets[group]?.colors[index];
      if (!color) throw Error("colorpicker: missing source preset projection");
      const block = node.parentElement;
      if (!block) throw Error("colorpicker: missing preset block");
      block.classList.toggle(`${c.prefix}-presets-color-checked`, color.checked);
      block.classList.toggle(`${c.prefix}-presets-color-bright`, color.bright);
    }
  }
  if (popup) {
    for (const style of state.styles) {
      if (style.part !== "popup.root" && style.part !== "popup.container") continue;
      const part = style.part === "popup.root" ? "popup" : "container";
      const selector = `[data-antgo-colorpicker-${part}-owner="${quote(c.triggerId)}"]`;
      const declarations: string[] = [];
      for (const name of style.order ?? Object.keys(style.properties)) {
        validateCSSProperty(name);
        const value = style.properties[name];
        if (value === undefined) throw Error("colorpicker: missing popup style property");
        declarations.push(`${name}:${cssValue(value)};`);
      }
      if (declarations.length) css.push(`${selector.repeat(9)}{${declarations.join("")}}`);
    }
  }
  return css.join("");
}
