import Schema, { type RuleItem, type ValidateMessages } from "@rc-component/async-validator";
import rangeRule from "@rc-component/async-validator/es/rule/range";
import requiredRule from "@rc-component/async-validator/es/rule/required";
import { format } from "@rc-component/async-validator/es/util";
import type {
  Codec,
  DateValue,
  FormRule,
  FormValidator,
  JSONValue,
} from "../../internal/browser/generated/protocol";
import { type NamePath, namePath } from "../../internal/browser/shared/binding";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { interpolate } from "../../internal/browser/shared/form-messages";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { maxArrayLength } from "../../internal/browser/shared/sparse";
import { dateValueStatus } from "../../internal/datevalue/native_gen.mjs";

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

function messagesForName(messages: object, name: string): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(messages).map(([key, message]) => {
      if (typeof message === "string")
        return [key, (...args: unknown[]) => format(message, name, ...args.slice(1))];
      if (isRecord(message)) return [key, messagesForName(message, name)];
      return [key, message];
    }),
  );
}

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
  const { validator: remote, defaultField, fields, transform, ...base } = rule;
  delete base.warningOnly;
  delete base.equalTo;
  delete base.triggers;
  // User paths never become keys in async-validator's plain-object error maps.
  // async-validator sets fullField before selecting a nested validator.
  // A nested required rule therefore also checks its default string type.
  const descriptor: RuleItem & { fullField?: string } = base as RuleItem;
  if (nested) descriptor.fullField = context.name.map(String).join(".");
  let input = value;
  const dateRule = context.codec?.kind === "date" && !remote && rule.equalTo === undefined;
  if (dateRule && (base.type === undefined || base.type === "date")) {
    if (transform) input = evaluateExpression(transform, { value });
    const status = input === undefined || input === null ? "empty" : dateValueStatus(input);
    const epoch = status === "valid" ? (input as DateValue).epochMs : undefined;
    const bounds = base.min !== undefined || base.max !== undefined || base.len !== undefined;
    if (status === "valid" && bounds && epoch === undefined)
      throw Error(
        "form: numeric date bounds require an explicit instant; civil dates have no epoch",
      );
    descriptor.type = "date";
    descriptor.validator = (rule, current, _callback, source, options) => {
      const errors: string[] = [];
      requiredRule(rule, status === "empty" ? undefined : current, source, errors, options, "date");
      if (status === "invalid") {
        const message = (options.messages as ValidateMessages).types?.date;
        if (message === undefined) throw Error("form: missing date validation message");
        errors.push(format(message, rule.fullField, "date"));
      }
      if (status === "valid" && bounds) rangeRule(rule, epoch, source, errors, options);
      return errors;
    };
  } else if (dateRule && !transform) {
    const status = input === undefined || input === null ? "empty" : dateValueStatus(input);
    const method = Schema.validators[base.type as keyof typeof Schema.validators];
    if (!method) throw Error("form: unknown date field rule type");
    descriptor.validator = (rule, current, _callback, source, options) => {
      let errors: string[] = [];
      method(
        rule,
        status === "empty" ? undefined : current,
        (messages) => {
          errors = messages ?? [];
        },
        source,
        options,
      );
      return errors;
    };
  } else if (transform) {
    descriptor.transform = (current) => {
      input = evaluateExpression(transform, { value: current });
      return input;
    };
  }
  if (rule.pattern !== undefined) descriptor.pattern = new RegExp(rule.pattern);
  if (rule.equalTo !== undefined) {
    const expected = context.read(rule.equalTo);
    descriptor.asyncValidator = (_rule, current) =>
      equalJSON(current, expected) ? Promise.resolve() : Promise.reject(new Error(rule.message));
  }
  let transportFailure: { error: unknown } | undefined;
  if (remote)
    descriptor.asyncValidator = async (_rule, current) => {
      let messages: string[];
      try {
        messages = await context.remote(remote, context.name, current, channel, signal);
      } catch (error) {
        transportFailure = { error };
        throw error;
      }
      if (messages.length) return Promise.reject(messages);
    };
  const validator = new Schema({ value: [descriptor] });
  validator.messages(context.messages as ValidateMessages);
  validator.messages(
    messagesForName(validator.messages(), context.name.map(String).join(".")) as ValidateMessages,
  );
  let errors: string[] = [];
  try {
    await validator.validate({ value: input }, { suppressWarning: true });
  } catch (error) {
    if (transportFailure) throw transportFailure.error;
    if (!isRecord(error) && !(error instanceof Error)) throw error;
    if (!("errors" in error) || !Array.isArray(error.errors)) throw error;
    errors = error.errors.map((item) => {
      if (!isRecord(item) || typeof item.message !== "string")
        throw new Error("form: invalid validation result");
      return item.message;
    });
  }
  if (signal.aborted) throw new DOMException("Obsolete validation", "AbortError");
  // async-validator applies explicit fields to the transformed object even
  // when a parent constraint fails. rc-form defers its outer defaultField until
  // every explicit rule succeeds. Keep literal keys out of Schema's error maps.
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
