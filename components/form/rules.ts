import type {
  Codec,
  FormRule,
  FormValidator,
  JSONValue,
} from "../../internal/browser/generated/protocol";
import { type NamePath, namePath } from "../../internal/browser/shared/binding";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { interpolate } from "../../internal/browser/shared/form-messages";
import { equalJSON } from "../../internal/browser/shared/json";
import { maxArrayLength } from "../../internal/browser/shared/sparse";
import { checkConstraints } from "./constraints";

export type RuleContext = {
  codec?: Codec | undefined;
  name: NamePath;
  label: string;
  variables?: Record<string, string>;
  messages: Record<string, unknown>;
  read: (path: JSONValue[]) => JSONValue | undefined;
  remote: (
    validator: FormValidator,
    path: NamePath,
    value: unknown,
    channel: string,
    signal: AbortSignal,
  ) => Promise<string[]>;
};

// rc-form evaluates an array's defaultField only after its own rule succeeds.
// Every recursion has a distinct transport channel and retains the original store.
export async function evaluateRule(
  rule: FormRule,
  value: unknown,
  context: RuleContext,
  signal: AbortSignal,
  channel: string,
  nested = false,
): Promise<string[]> {
  const { validator: remote, defaultField, fields, ...base } = rule;
  const { transform } = base;
  delete base.warningOnly;
  delete base.equalTo;
  delete base.triggers;
  const input = transform ? evaluateExpression(transform, { value }) : value;
  let errors: string[] = [];
  if (remote) {
    errors = [...(await context.remote(remote, context.name, input, channel, signal))];
  } else if (rule.equalTo !== undefined) {
    if (!equalJSON(input, context.read(rule.equalTo))) {
      if (rule.message === undefined) throw Error("form: EqualTo requires an explicit message");
      errors = [rule.message];
    }
  } else {
    errors = checkConstraints(
      base,
      input,
      nested,
      context.codec?.kind === "date",
      context.name.map(String).join("."),
      context.messages,
    );
  }
  if (errors.length && rule.message !== undefined) errors = [rule.message];
  if (signal.aborted) throw new DOMException("Obsolete validation", "AbortError");
  // Explicit children run even after parent errors. Defer the outer array
  // defaultField until every explicit check succeeds.
  if (input && (fields || (nested && defaultField))) {
    const current = input;
    // Enumerable property order puts integer keys first, including explicit
    // indices missing from the current array. Treat "__proto__" as a literal.
    const children: Record<string, FormRule> = Object.create(null);
    if (nested && defaultField)
      for (const key of Object.keys(current)) children[key] = defaultField;
    if (fields) Object.assign(children, fields);
    // Synchronous children report in enumeration order. A subtree waiting on
    // validators reports after its last response, regardless of nesting depth.
    let completed = 0;
    const results = await Promise.all(
      Object.entries(children).map(async ([key, child]) => {
        // A transformed value with the wrong type can have non-index keys.
        const index = Number(key);
        const part =
          rule.type === "array" &&
          Number.isSafeInteger(index) &&
          index >= 0 &&
          index < maxArrayLength &&
          String(index) === key
            ? index
            : key;
        let codec: Codec | undefined;
        if (context.codec?.kind === "array") codec = context.codec.items;
        if (context.codec?.kind === "object") {
          const { properties, additional } = context.codec;
          codec = properties && Object.hasOwn(properties, key) ? properties[key] : additional;
        }
        const childValue = Object.hasOwn(current, key)
          ? (current as Record<string, unknown>)[key]
          : undefined;
        let order = 0;
        const remote: RuleContext["remote"] = async (...args) => {
          const messages = await context.remote(...args);
          order = ++completed;
          return messages;
        };
        const messages = await evaluateRule(
          child,
          childValue,
          { ...context, codec, remote, name: namePath([...context.name, part]) },
          signal,
          `${channel}.fields.${JSON.stringify(part)}`,
          true,
        );
        return { messages, order };
      }),
    );
    if (signal.aborted) throw new DOMException("Obsolete validation", "AbortError");
    for (const result of results.sort((a, b) => a.order - b.order)) errors.push(...result.messages);
  }
  // rc-form interpolates messages returned from fields with the outer rule.
  if (nested) return errors;
  if (!errors.length && defaultField && Array.isArray(value)) {
    const results = await Promise.all(
      Object.keys(value).map((key) => {
        const index = Number(key);
        return evaluateRule(
          defaultField,
          value[index],
          {
            ...context,
            codec: context.codec?.kind === "array" ? context.codec.items : undefined,
            name: namePath([...context.name, index]),
          },
          signal,
          `${channel}.${index}`,
        );
      }),
    );
    return results.flat();
  }
  const name = context.name.map(String).join(".");
  return errors.map((message) =>
    interpolate(message, {
      ...rule,
      name,
      label: context.label || name,
      enum: (rule.enum ?? []).join(", "),
      ...context.variables,
    }),
  );
}
