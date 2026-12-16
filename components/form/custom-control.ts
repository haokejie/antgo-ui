import type {
  Codec,
  FormControlAdapter,
  JSONValue,
} from "../../internal/browser/generated/protocol";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue } from "../../internal/browser/shared/sparse";

export type NativeControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function validateAdapter(adapter: FormControlAdapter) {
  const tag = adapter.tag ?? "input";
  if (
    (adapter.multiple && tag !== "select") ||
    (adapter.valueProp === "checked" && tag !== "input")
  )
    throw Error("form: invalid value property for native control");
  if (adapter.valueProps) validateExpression(adapter.valueProps, false);
  if (adapter.fromEvent) validateExpression(adapter.fromEvent, false);
}

export function nativeControl(
  node: HTMLElement,
  adapter: FormControlAdapter,
): node is NativeControl {
  switch (adapter.tag ?? "input") {
    case "input":
      return node instanceof HTMLInputElement && node.type !== "file";
    case "textarea":
      return node instanceof HTMLTextAreaElement;
    case "select":
      return node instanceof HTMLSelectElement && node.multiple === !!adapter.multiple;
  }
}

export function valueProperties(adapter: FormControlAdapter, value: unknown) {
  const props = adapter.valueProps
    ? evaluateExpression(adapter.valueProps, { value })
    : { [adapter.valueProp]: value };
  if (!isRecord(props) || Object.keys(props).some((name) => name !== "value" && name !== "checked"))
    throw Error("form: GetValueProps requires value and/or checked");
  const tag = adapter.tag ?? "input";
  if (Object.hasOwn(props, "checked") && tag !== "input")
    throw Error("form: checked requires a native input");
  if (props.checked != null && typeof props.checked !== "boolean")
    throw Error("form: native input checked requires a boolean");
  let normalized: string | string[] | undefined;
  if (Object.hasOwn(props, "value")) {
    const text = props.value;
    if (adapter.multiple) {
      if (text != null && !Array.isArray(text))
        throw Error("form: multiple select requires an array");
      normalized = Array.from(text ?? [], nativeText);
    } else {
      normalized = nativeText(text);
      if (tag === "textarea") normalized = normalized.replace(/\r\n?/g, "\n");
    }
  }
  return {
    ...(normalized !== undefined ? { value: normalized } : {}),
    ...(Object.hasOwn(props, "checked") ? { checked: props.checked === true } : {}),
  };
}

function nativeText(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "string" && typeof value !== "number")
    throw Error("form: native control value requires text or a number");
  return String(value);
}

export function prepareFormControl(input: {
  adapter: FormControlAdapter;
  codec: Codec;
  value?: JSONValue;
}) {
  validateAdapter(input.adapter);
  return valueProperties(input.adapter, logicalValue(input.codec, input.value));
}

export function applyProperties(control: NativeControl, props: ReturnType<typeof valueProperties>) {
  if (Array.isArray(props.value) && control instanceof HTMLSelectElement) {
    const selected = new Set(props.value);
    for (const option of control.options) option.selected = selected.has(option.value);
  } else if (typeof props.value === "string" && control.value !== props.value) {
    control.value = props.value;
  }
  if (props.checked !== undefined && control instanceof HTMLInputElement)
    control.checked = props.checked;
}

export function valueFromEvent(adapter: FormControlAdapter, input: NativeControl, event: Event) {
  const checked = input instanceof HTMLInputElement ? input.checked : false;
  const values =
    input instanceof HTMLSelectElement
      ? Array.from(input.selectedOptions, (option) => option.value)
      : [];
  const value = adapter.valueProp === "checked" ? checked : adapter.multiple ? values : input.value;
  return adapter.fromEvent
    ? evaluateExpression(adapter.fromEvent, {
        value: { type: event.type, value: input.value, checked, values },
      })
    : value;
}
