import {
  type FormField,
  type FormItemContext,
  parseFormField,
  parseFormItemContext,
  parseFormItemPresentation,
  parseFormItemStatus,
} from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  boundaryContains,
  formElements,
  fragmentForm,
  itemBoundary,
} from "../../internal/browser/shared/form-boundaries";
import { equalJSON } from "../../internal/browser/shared/json";

export function itemContext(root: HTMLElement): FormItemContext {
  return parseFormItemContext(JSON.parse(root.dataset.antgoProps ?? ""));
}
export function validateItemContent(root: HTMLElement, attached = root.isConnected): HTMLElement {
  if (!(root instanceof HTMLTemplateElement)) throw Error("form: invalid ItemContent marker");
  const expected = itemContext(root);
  const form = fragmentForm(root, expected.status.form, attached);
  if (
    form.id !== expected.status.form ||
    root.dataset.antgoItemContent !== expected.owner ||
    !componentPrefix(root)
  )
    throw Error("form: ItemContent belongs to another Form");
  const owner = [...formElements(form, "[data-antgo-form-item]")].find(
    (node) => node.id === expected.owner,
  );
  if (
    !owner ||
    componentPrefix(root) !== componentPrefix(owner) ||
    !equalJSON(
      expected.status,
      parseFormItemStatus(JSON.parse(owner.dataset.antgoFormStatus ?? "")),
    ) ||
    !equalJSON(
      expected.presentation,
      parseFormItemPresentation(JSON.parse(owner.dataset.antgoItemPresentation ?? "")),
    )
  )
    throw Error("form: ItemContent parent configuration mismatch");
  const raw = owner.dataset.antgoFormItem;
  if (!!raw !== !!expected.field) throw Error("form: ItemContent named ownership mismatch");
  if (raw && expected.field) {
    const field = parseFormField(JSON.parse(raw));
    if (
      (expected.field.control && expected.field.control !== field.control) ||
      !equalJSON({ ...expected.field, control: field.control }, field)
    )
      throw Error("form: ItemContent field configuration mismatch");
  }
  if (attached && !boundaryContains(itemBoundary(owner), root))
    throw Error("form: ItemContent is outside its parent boundary");
  return form;
}
export function itemContentFields(tree: ParentNode): { id: string; field: FormField }[] {
  const nodes = [...tree.querySelectorAll<HTMLElement>("[data-antgo-item-content]")];
  if (tree instanceof HTMLElement && tree.hasAttribute("data-antgo-item-content"))
    nodes.unshift(tree);
  return nodes.flatMap((node) => {
    const context = itemContext(node);
    return context.field?.control ? [{ id: context.owner, field: context.field }] : [];
  });
}
export function suspendedItems(form: HTMLElement): Set<string> {
  const controlled = new Set(
    [...formElements(form, "[data-antgo-field-item]")].map((node) => node.dataset.antgoFieldItem),
  );
  return new Set(
    [...formElements(form, "[data-antgo-item-content]")].flatMap((node) => {
      const context = itemContext(node);
      return context.field && !context.field.control && !controlled.has(context.owner)
        ? [context.owner]
        : [];
    }),
  );
}
