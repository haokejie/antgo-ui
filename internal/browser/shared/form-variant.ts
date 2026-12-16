import {
  type ConfigResolved,
  type FormVariantContext,
  parseFormConfig,
  type VariantSource,
} from "../generated/protocol";
import { nearestForm } from "./form-boundaries";
import { logicalParent } from "./logical-tree";

export const variants = ["outlined", "borderless", "filled", "underlined"] as const;
export function validateFormVariantContext(value: FormVariantContext | undefined): void {
  if (value && (!value.owner || (value.variant !== "" && !variants.includes(value.variant))))
    throw Error("form: invalid variant context");
}
// The owner remains fixed, while its raw declaration can change locally.
export function currentFormVariantContext(
  root: HTMLElement,
  value: FormVariantContext | undefined,
  current = false,
): FormVariantContext | undefined {
  validateFormVariantContext(value);
  const form = nearestForm(root);
  if (!value) {
    if (form) throw Error("form: missing Region variant context");
    return undefined;
  }
  if (!form || form.id !== value.owner) throw Error("form: variant owner mismatch");
  const c = parseFormConfig(JSON.parse(form.dataset.antgoProps ?? ""));
  if (!current && c.variant !== value.variant) throw Error("form: stale variant context");
  return { owner: form.id, variant: c.variant };
}
function rawFormVariant(
  root: HTMLElement,
  source: VariantSource,
  parent = logicalParent,
): FormVariantContext["variant"] {
  const form = nearestForm(root, parent);
  if ((form?.id ?? undefined) !== source.formOwner) throw Error("variant: Form owner mismatch");
  return form ? parseFormConfig(JSON.parse(form.dataset.antgoProps ?? "")).variant : "";
}
export function validateVariantSource(
  root: HTMLElement,
  source: VariantSource,
  parent = logicalParent,
): void {
  rawFormVariant(root, source, parent);
}
export function variantState(
  root: HTMLElement,
  source: VariantSource,
  settings: ConfigResolved,
  component:
    | "card"
    | "input"
    | "inputSearch"
    | "inputPassword"
    | "textArea"
    | "otp"
    | "select"
    | "cascader"
    | "treeSelect"
    | "inputNumber"
    | "mentions"
    | "datePicker"
    | "timePicker"
    | "rangePicker",
  parent = logicalParent,
  fallback?: "input",
): { value: (typeof variants)[number]; configured: boolean } {
  const raw = rawFormVariant(root, source, parent);
  const componentValue = settings[component]?.variant;
  const fallbackValue = fallback ? settings[fallback]?.variant : undefined;
  const declared =
    source.explicit ||
    (source.borderless ? "borderless" : "") ||
    raw ||
    componentValue ||
    fallbackValue ||
    settings.variant;
  return { value: declared || "outlined", configured: !!declared };
}
export function resolveVariant(
  root: HTMLElement,
  source: VariantSource,
  settings: ConfigResolved,
  component:
    | "card"
    | "input"
    | "inputSearch"
    | "inputPassword"
    | "textArea"
    | "otp"
    | "select"
    | "cascader"
    | "treeSelect"
    | "inputNumber"
    | "mentions"
    | "datePicker"
    | "timePicker"
    | "rangePicker",
  parent = logicalParent,
  fallback?: "input",
): (typeof variants)[number] {
  return variantState(root, source, settings, component, parent, fallback).value;
}
