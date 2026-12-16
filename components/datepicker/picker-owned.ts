import type { DatePickerConfig, JSONValue } from "../../internal/browser/generated/protocol";
import type { InstanceSnapshot } from "../../internal/browser/runtime/lifecycle";
import { projectFieldAssociations } from "../../internal/browser/shared/fields";
import { restoreFocus } from "../../internal/browser/shared/focus";
import { isRecord } from "../../internal/browser/shared/schema";

export function pickerFieldSnapshot(root: HTMLElement, c: DatePickerConfig) {
  if (!c.renderer || !c.binding || !root.dataset.antgoForm) return undefined;
  return {
    bank: c.renderer.bank,
    version: c.renderer.version,
    form: root.dataset.antgoForm,
    item: root.dataset.antgoFieldItem ?? "",
    control: root.dataset.antgoFieldControl ?? "",
    binding: JSON.parse(JSON.stringify(c.binding)) as JSONValue,
  };
}
// An isolated renderer replaces the picker while its Form.Item stays live.
// Preserve the native controls' label, validation and help associations without
// copying value, focus, validation results or arbitrary HTML into a snapshot.
export function projectPickerField(root: HTMLElement, previous: HTMLElement, c: DatePickerConfig) {
  const selector = c.range
    ? "input[data-antgo-datepicker-range-input]"
    : 'input[data-antgo-part="datepicker-input"]';
  if (!c.multiple) {
    const source = previous.querySelectorAll<HTMLInputElement>(selector);
    const inputs = root.querySelectorAll<HTMLInputElement>(selector);
    if (source.length !== inputs.length)
      throw Error("datepicker: field inputs changed during projection");
    for (const [index, input] of inputs.entries()) {
      const from = source[index];
      if (!from) throw Error("datepicker: field input identity changed");
      projectFieldAssociations(input, from);
    }
  }
  const owner = previous.dataset.antgoStatusOwner;
  if (!owner) return;
  root.dataset.antgoStatusOwner = owner;
  const hasFeedback = previous.dataset.antgoHasFeedback;
  if (hasFeedback !== "true" && hasFeedback !== "false")
    throw Error("datepicker: missing Form feedback state");
  root.dataset.antgoHasFeedback = hasFeedback;
  root.dataset.antgoFieldStatus = previous.dataset.antgoFieldStatus ?? "";
  if (hasFeedback === "true") {
    const suffix =
      ':scope > [data-antgo-part="datepicker-input-holder"] > [data-antgo-part="datepicker-suffix"]';
    const old = previous.querySelector<HTMLElement>(suffix);
    const slot = old?.querySelector<HTMLElement>(':scope > [data-antgo-part="form-feedback"]');
    if (!old || !slot || slot.dataset.antgoFeedbackOwner !== owner)
      throw Error("datepicker: missing feedback owner");
    const target = root.querySelector<HTMLElement>(suffix);
    if (target) target.append(slot.cloneNode(true));
    else {
      const input = root.querySelector('[data-antgo-part="datepicker-input"]');
      if (!input) throw Error("datepicker: missing feedback input");
      input.after(old.cloneNode(true));
    }
    c.hasFeedback = true;
  }
}

// Renderer requests do not render the surrounding Form again. Its status
// still reaches the ordinary Input children in cells and in the footer.
export function pickerSource(root: HTMLElement, html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const owner = root.dataset.antgoStatusOwner;
  if (
    root.dataset.antgoDatepickerRendered === "true" &&
    owner &&
    root.dataset.antgoHasFeedback === "false"
  ) {
    for (const node of template.content.querySelectorAll<HTMLElement>(
      '[data-antgo-component="input"]:not([data-antgo-status-owner])',
    )) {
      if (node.closest("[data-antgo-form-item],form")) continue;
      node.dataset.antgoStatusOwner = owner;
      node.dataset.antgoHasFeedback = "false";
      node.dataset.antgoFieldStatus =
        node.dataset.antgoInputStatus || root.dataset.antgoFieldStatus || "";
    }
  }
  return template.content;
}

export function panelFocus(popup: HTMLElement | undefined) {
  const active = popup?.ownerDocument.activeElement;
  if (!popup || !active) return -1;
  return [...popup.querySelectorAll("[data-antgo-datepicker-panel]")].indexOf(active);
}

// Use the runtime's one snapshot collection for visible and retained hidden portals.
export function restorePickerOwned(
  identity: string,
  snapshots: Map<string, InstanceSnapshot>,
  popup: () => HTMLElement | undefined,
  attach: () => void,
  restore: (tree: ParentNode, saved: Map<string, InstanceSnapshot>) => void,
) {
  const previous = snapshots.get(identity)?.data;
  if (!popup() && isRecord(previous) && previous.popupMounted === true) attach();
  const tree = popup();
  if (!tree) return;
  restore(tree, snapshots);
  if (
    isRecord(previous) &&
    typeof previous.panelFocus === "number" &&
    previous.panelFocus >= 0 &&
    tree.ownerDocument.activeElement === tree.ownerDocument.body
  ) {
    const panel = tree.querySelectorAll<HTMLElement>("[data-antgo-datepicker-panel]")[
      previous.panelFocus
    ];
    if (panel)
      restoreFocus({
        element: panel,
        owner: null,
        key: "",
        type: "",
        value: null,
        start: null,
        end: null,
        direction: null,
      });
  }
}
