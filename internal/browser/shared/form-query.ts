import {
  type Codec,
  type FormQuery,
  type FormRead,
  type FormRule,
  type JSONValue,
  parseFormConfig,
  parseFormField,
} from "../generated/protocol";
import { validateValue } from "../runtime/models";
import { at, type NamePath, namePath } from "./binding";
import { computedValue } from "./computed";
import { evaluateExpression, validateExpression } from "./expression";
import { formElements } from "./form-boundaries";
import { equalJSON } from "./json";
import { logicalValue } from "./sparse";

export type QueryField = {
  key: string;
  rules: FormRule[];
  dependencies: NamePath[];
  pending: boolean;
  validated: boolean;
  validationFailed: boolean;
  name: NamePath;
  list: boolean;
  errors: string[];
  warnings: string[];
  touched: boolean;
  dirty: boolean;
  validating: boolean;
  instance?: { id: string; root: string; component: string };
};
export type QueryContext = { codec: Codec; values: JSONValue; fields: QueryField[] };

// Preview query state without touching live validators or notifying watchers.
export function queryValues(
  context: QueryContext,
  values: JSONValue,
  preserveMessages = false,
): QueryContext {
  const before = context.values,
    after = values;
  return {
    ...context,
    values,
    fields: context.fields.map((field) => {
      const changed = !equalJSON(
        at(context.codec, before, field.name).value,
        at(context.codec, after, field.name).value,
      );
      const dependencies = field.dependencies.some(
        (path) =>
          !equalJSON(at(context.codec, before, path).value, at(context.codec, after, path).value),
      );
      if (!changed && !dependencies) return field;
      return {
        ...field,
        validating: false,
        pending: false,
        validationFailed: false,
        touched: changed && !preserveMessages ? true : field.touched,
        dirty: changed && !preserveMessages ? true : field.dirty,
        validated: changed && !preserveMessages ? true : field.validated,
        errors: changed && !preserveMessages ? [] : field.errors,
        warnings: changed && !preserveMessages ? [] : field.warnings,
      };
    }),
  };
}
export function queryReset(
  context: QueryContext,
  values: JSONValue,
  keys: ReadonlySet<string>,
): QueryContext {
  const result = queryValues(context, values, true);
  return {
    ...result,
    fields: result.fields.map((field) =>
      keys.has(field.key)
        ? {
            ...field,
            errors: [],
            warnings: [],
            touched: false,
            dirty: false,
            validating: false,
            pending: false,
            validated: false,
            validationFailed: false,
          }
        : field,
    ),
  };
}
export function queryMetadata(
  context: QueryContext,
  changes: import("../generated/protocol").FormFieldData[],
): QueryContext {
  return {
    ...context,
    fields: context.fields.map((field) => {
      const result = { ...field };
      for (const change of changes)
        if (same(field.name, namePath(change.name))) {
          if (
            change.validating !== undefined ||
            change.errors !== undefined ||
            change.warnings !== undefined
          )
            result.validationFailed = false;
          result.dirty = true;
          if (change.errors) result.errors = [...change.errors.messages];
          if (change.warnings) result.warnings = [...change.warnings.messages];
          if (change.touched !== undefined) result.touched = change.touched;
          if (change.validating !== undefined) {
            result.validating = change.validating;
            result.pending = false;
            result.validated = !change.validating;
          }
        }
      return result;
    }),
  };
}
export function queryContextFromDOM(
  root: HTMLElement,
  values: JSONValue,
  previous?: QueryContext,
): QueryContext {
  const config = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const result: QueryField[] = [];
  const controls = new Map([...formElements(root, "[id]")].map((node) => [node.id, node]));
  for (const node of formElements(root, "[data-antgo-form-item]")) {
    if (!node.dataset.antgoFormItem) continue;
    const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
    const control = controls.get(field.control);
    const owner = control?.closest<HTMLElement>("[data-antgo-field-control]");
    if (
      !control ||
      !owner?.id ||
      owner.dataset.antgoFieldControl !== field.control ||
      owner.dataset.antgoForm !== root.id
    )
      throw Error("form: query control ownership mismatch");
    result.push({
      key: node.id,
      rules: field.rules,
      dependencies: field.dependencies.map(namePath),
      name: namePath(field.name),
      list: false,
      errors: [],
      warnings: [],
      touched: false,
      dirty: false,
      validating: false,
      pending: false,
      validated: false,
      validationFailed: false,
      instance: {
        id: field.control,
        root: owner.id,
        component: owner.dataset.antgoComponent ?? "",
      },
    });
  }
  for (const list of config.lists ?? [])
    result.push({
      key: list.id,
      rules: list.rules ?? [],
      dependencies: [],
      name: namePath(list.name),
      list: true,
      errors: [],
      warnings: [],
      touched: false,
      dirty: false,
      validating: false,
      pending: false,
      validated: false,
      validationFailed: false,
    });

  if (!previous) return { codec: config.codec, values, fields: result };
  return {
    codec: config.codec,
    values,
    fields: result.map((field) => {
      const old = previous.fields.find((saved) => saved.key === field.key);
      if (!old) return field;
      const changed =
        !equalJSON(
          at(previous.codec, previous.values, old.name).value,
          at(config.codec, values, field.name).value,
        ) || !equalJSON(field.rules, old.rules);
      return {
        ...field,
        errors: changed ? [] : old.errors,
        warnings: changed ? [] : old.warnings,
        touched: old.touched,
        dirty: old.dirty,
        validating: old.pending || (!changed && old.validating),
        pending: old.pending,
        validated: old.validated,
        validationFailed: changed ? false : old.validationFailed,
      };
    }),
  };
}
const same = (a: NamePath, b: NamePath) => equalJSON(a, b);
const prefix = (a: NamePath, b: NamePath) =>
  a.length <= b.length && a.every((part, index) => part === b[index]);
export function queryPath(value: unknown, path: NamePath): unknown {
  for (const part of path) {
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, part))
      return undefined;
    value = (value as Record<string | number, unknown>)[part];
  }
  return value;
}
function put(object: object, key: string | number, value: unknown): void {
  Object.defineProperty(object, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}
function assign(root: unknown, path: NamePath, value: unknown, index = 0): unknown {
  if (index === path.length) return structuredClone(value);
  const key = path[index] as string | number;
  let result: Record<string, unknown> | unknown[];
  if (!root && typeof key === "number") result = [];
  else if (Array.isArray(root)) result = root.slice();
  else result = root == null ? {} : Object.fromEntries(Object.entries(Object(root)));
  if (Array.isArray(result) && typeof key === "number" && key >= 4294967295)
    throw Error("form: query array index exceeds JavaScript length");
  const current = Object.hasOwn(result, key)
    ? (result as Record<string | number, unknown>)[key]
    : undefined;
  put(result, key, assign(current, path, value, index + 1));
  return result;
}
function fields(
  ctx: QueryContext,
  names: FormQuery["names"],
  includeChildren = false,
): { name: NamePath; field: QueryField | undefined }[] {
  return names
    ? names.paths.flatMap<{ name: NamePath; field: QueryField | undefined }>((raw) => {
        const name = namePath(raw);
        const matches = ctx.fields.filter((field) =>
          includeChildren ? prefix(name, field.name) : same(name, field.name),
        );
        return matches.length
          ? matches.map((field) => ({ name: field.name, field }))
          : [{ name, field: undefined }];
      })
    : ctx.fields.map((field) => ({ name: field.name, field }));
}
export function fieldsQueryValue(ctx: QueryContext, query: FormQuery, source?: unknown): unknown {
  const logical = source ?? logicalValue(ctx.codec, ctx.values);
  if (query.all && !query.filter) return logical;
  let result: unknown = {};
  const lists: NamePath[] = [];
  for (const entry of fields(ctx, query.names, true)) {
    if (entry.field?.list) {
      lists.push(entry.name);
      continue;
    }
    const meta = entry.field
      ? {
          touched: entry.field.touched,
          validating: entry.field.validating,
          errors: entry.field.errors,
          warnings: entry.field.warnings,
          name: entry.field.name,
          validated:
            entry.field.validated && !entry.field.validating && !entry.field.validationFailed,
        }
      : null;
    if (!query.filter || evaluateExpression(query.filter, { value: meta }))
      result = assign(result, entry.name, queryPath(logical, entry.name));
  }
  for (const name of lists) if (!queryPath(result, name)) result = assign(result, name, []);
  return result;
}
export function changeQueryValues(
  ctx: QueryContext,
  name: NamePath,
): { changedValues: unknown; allValues: unknown } {
  const logical = logicalValue(ctx.codec, ctx.values);
  const value = queryPath(logical, name);
  return {
    changedValues: assign({}, name, value),
    allValues: assign(
      fieldsQueryValue(ctx, { kind: "values", all: false, allTouched: false }, logical),
      name,
      value,
    ),
  };
}
export function validateQuery(read: FormRead, root: HTMLElement): void {
  if (read.instance !== undefined && root.dataset.antgoInstance !== read.instance)
    throw Error("form: instance is no longer mounted");
  const config = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    root.dataset.antgoComponent !== "form" ||
    root.hasAttribute("data-antgo-form-watch") ||
    root.id !== read.form ||
    config.model !== read.model
  )
    throw Error("form: query target mismatch");
  const query = read.query;
  const single = ["value", "errors", "warnings", "touched", "validating", "instance"].includes(
    query.kind,
  );
  if (
    single !== Object.hasOwn(query, "name") ||
    (query.name !== undefined && !namePath(query.name).length)
  )
    throw Error("form: query requires one field path");
  if (single && (query.names !== undefined || query.all || query.allTouched || query.filter))
    throw Error("form: invalid single-field query options");
  if (query.names)
    for (const path of query.names.paths)
      if (!namePath(path).length) throw Error("form: empty query name");
  if (query.all && query.names) throw Error("form: query All conflicts with Names");
  if (query.kind !== "values" && (query.all || query.filter))
    throw Error("form: values options used by another query");
  if (query.kind !== "fields-touched" && query.allTouched)
    throw Error("form: allTouched used by another query");
  if (query.filter) validateExpression(query.filter, false);
  for (const selector of read.selectors ?? []) validateExpression(selector, false);
  const kind = read.result.kind;
  if (
    (read.selectors?.length || ["value", "values", "instance"].includes(query.kind)) &&
    kind !== "value"
  )
    throw Error("form: lossless query requires value codec");
  if (
    !read.selectors?.length &&
    ["touched", "fields-touched", "validating", "fields-validating"].includes(query.kind) &&
    kind !== "boolean"
  )
    throw Error("form: query requires boolean result");
  if (
    !read.selectors?.length &&
    ["errors", "warnings", "fields-errors"].includes(query.kind) &&
    kind !== "array"
  )
    throw Error("form: query requires array result");
}
export function readQuery(
  read: FormRead,
  ctx: QueryContext,
  watch = false,
  preserve = false,
): JSONValue {
  const query = read.query;
  const name = query.name ? namePath(query.name) : [];
  const selected = fields(ctx, query.names);
  let result: unknown;
  switch (query.kind) {
    case "value":
      result = queryPath(
        watch && !preserve
          ? fieldsQueryValue(ctx, { kind: "values", all: false, allTouched: false })
          : logicalValue(ctx.codec, ctx.values),
        name,
      );
      break;
    case "values":
      result = fieldsQueryValue(
        ctx,
        query,
        watch && !preserve
          ? fieldsQueryValue(ctx, { kind: "values", all: false, allTouched: false })
          : undefined,
      );
      break;
    case "errors":
      result = ctx.fields.find((field) => same(field.name, name))?.errors ?? [];
      break;
    case "warnings":
      result = ctx.fields.find((field) => same(field.name, name))?.warnings ?? [];
      break;
    case "fields-errors":
      result = selected.map(({ name, field }) => ({
        name,
        errors: field?.errors ?? [],
        warnings: field?.warnings ?? [],
      }));
      break;
    case "touched":
      result = ctx.fields.some((field) => prefix(name, field.name) && field.touched);
      break;
    case "fields-touched":
      if (!query.names)
        result = query.allTouched
          ? ctx.fields.every((field) => field.touched || field.list)
          : ctx.fields.some((field) => field.touched);
      else {
        const groups = query.names.paths.map((path) =>
          ctx.fields.some((field) => prefix(namePath(path), field.name) && field.touched),
        );
        result = query.allTouched ? groups.every(Boolean) : groups.some(Boolean);
      }
      break;
    case "validating":
      result = ctx.fields.some((field) => same(name, field.name) && field.validating);
      break;
    case "fields-validating":
      result = selected.some(({ field }) => field?.validating);
      break;
    case "instance":
      result = ctx.fields.find((field) => same(field.name, name))?.instance;
      break;
  }
  for (const selector of read.selectors ?? [])
    result = evaluateExpression(selector, { value: result });
  const encoded = read.result.kind === "value" ? computedValue(result) : structuredClone(result);
  validateValue(read.result, encoded);
  return encoded;
}
