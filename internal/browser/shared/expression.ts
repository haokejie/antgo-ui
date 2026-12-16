import operations from "../../schema/expressions/operations.json";
import type { Expression } from "../generated/protocol";

type Operation = {
  min: number;
  max: number;
  variable?: string;
  capability?: string;
  payload?: string;
  scopes?: Record<string, string[]>;
};
type Environment = Record<string, unknown>;
const catalog: Record<string, Operation> = operations;
export function validateExpression(tree: Expression, normalize: boolean, count = false): void {
  let budget = 2048;
  const visit = (node: Expression, scope: Set<string>, depth: number): void => {
    if (--budget < 0 || depth > 16) throw new Error("expr: expression size limit");
    const op = Object.hasOwn(catalog, node.op) ? catalog[node.op] : undefined;
    if (!op || (node.args?.length ?? 0) < op.min || (node.args?.length ?? 0) > op.max)
      throw new Error("expr: invalid operator or arity");
    if (op.capability && !(count && op.capability === "input-count"))
      throw Error(`expr: ${node.op} requires ${op.capability} capability`);
    if (op.variable && !scope.has(op.variable))
      throw new Error(`expr: ${op.variable} unavailable in this scope`);
    if (
      Object.hasOwn(node, "value") !== (op.payload === "value") ||
      Object.hasOwn(node, "object") !== (op.payload === "object")
    )
      throw new Error("expr: invalid payload");
    node.args?.forEach((arg, index) => {
      visit(arg, new Set([...scope, ...(op.scopes?.[String(index)] ?? [])]), depth + 1);
    });
    if (node.object)
      for (const field of Object.values(node.object.fields)) visit(field, scope, depth + 1);
  };
  visit(tree, new Set(normalize ? ["value", "previous", "values"] : ["value"]), 0);
}
function string(value: unknown): string {
  if (typeof value !== "string") throw new Error("expr: expected string");
  if (value.length > 1000000) throw new Error("expr: string size limit");
  return value;
}
function number(value: unknown): number {
  if (typeof value !== "number") throw new Error("expr: expected number");
  return value;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("expr: expected array");
  if (value.length > 100000) throw new Error("expr: collection size limit");
  return value;
}
function key(value: unknown): string | number {
  if (
    typeof value === "string" ||
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
  )
    return value as string | number;
  throw new Error("expr: expected property key");
}
// Expressions contain data, never host objects. Keep the same clone in SSR and
// browsers rather than requiring the Web-only structuredClone API in Go.
function cloneData(value: unknown, consume: () => void, depth = 0): unknown {
  consume();
  if (depth > 64) throw Error("expr: literal depth limit");
  if (Array.isArray(value)) return array(value).map((item) => cloneData(item, consume, depth + 1));
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, cloneData(item, consume, depth + 1)]),
    );
  return value;
}
// Check aggregate size before the native join allocates its output. Arrays are
// JSON data, so their primitive conversion is the standard comma-join (holes,
// null and undefined are empty). Other values retain native JS coercion/errors.
function joined(values: unknown[], separator: string, consume: () => void, depth = 0): string {
  array(values);
  if (depth > 64) throw Error("expr: collection depth limit");
  let length = Math.max(0, values.length - 1) * separator.length;
  if (length > 1000000) throw Error("expr: string size limit");
  const pieces: string[] = [];
  for (const value of values) {
    consume();
    let text = "";
    if (value !== null && value !== undefined)
      text = Array.isArray(value) ? joined(value, ",", consume, depth + 1) : string(String(value));
    length += text.length;
    if (length > 1000000) throw Error("expr: string size limit");
    pieces.push(text);
  }
  return pieces.join(separator);
}
export type EvaluationBudget = { remaining: number; characters?: number; items?: number };
export function evaluateExpression(
  tree: Expression,
  environment: Environment,
  features: { graphemes?: (value: string) => string[] } = {},
  budget: EvaluationBudget = { remaining: 100000 },
): unknown {
  const consume = () => {
    if (--budget.remaining < 0) throw Error("expr: evaluation limit");
  };
  const visit = (node: Expression, scope: Environment): unknown => {
    consume();
    const result = execute(node, scope);
    if (typeof result === "string") {
      string(result);
      budget.characters ??= 4000000;
      budget.characters -= result.length;
      if (budget.characters < 0) throw Error("expr: cumulative string result limit");
    }
    if (Array.isArray(result)) {
      array(result);
      budget.items ??= 100000;
      budget.items -= result.length;
      if (budget.items < 0) throw Error("expr: cumulative collection result limit");
    }
    return result;
  };
  const execute = (node: Expression, scope: Environment): unknown => {
    const args = node.args ?? [];
    const arg = (index: number): unknown => visit(args[index] as Expression, scope);
    const variable = Object.hasOwn(catalog, node.op) ? catalog[node.op]?.variable : undefined;
    if (variable) return scope[variable];
    switch (node.op) {
      case "literal":
        return cloneData(node.value, consume);
      case "undefined":
        return undefined;
      case "object":
        if (!node.object) throw new Error("expr: missing object payload");
        return Object.fromEntries(
          Object.entries(node.object.fields).map(([key, value]) => [key, visit(value, scope)]),
        );
      case "array":
        return args.map((value) => visit(value, scope));
      case "get":
      case "has": {
        const object = arg(0);
        const property = key(arg(1));
        if (object === null || typeof object !== "object")
          throw new Error("expr: property lookup requires object or array");
        const present = Object.hasOwn(object, property);
        if (node.op === "has") return present;
        if (!present) return undefined;
        return (object as Record<string | number, unknown>)[property];
      }
      case "if":
        return arg(0) ? arg(1) : arg(2);
      case "coalesce":
        return arg(0) ?? arg(1);
      case "and":
        return arg(0) && arg(1);
      case "or":
        return arg(0) || arg(1);
      case "not":
        return !arg(0);
      case "string": {
        const value = arg(0);
        return Array.isArray(value) ? joined(value, ",", consume) : String(value);
      }
      case "number": {
        const value = arg(0);
        return Number(Array.isArray(value) ? joined(value, ",", consume) : value);
      }
      case "boolean":
        return Boolean(arg(0));
      case "trim":
        return string(arg(0)).trim();
      case "upper":
        return string(arg(0)).toUpperCase();
      case "lower":
        return string(arg(0)).toLowerCase();
      case "length": {
        const value = arg(0);
        return typeof value === "string" ? value.length : array(value).length;
      }
      case "codepoint":
        return string(arg(0)).codePointAt(args.length === 2 ? number(arg(1)) : 0);
      case "codepoints":
        return Array.from(string(arg(0)));
      case "graphemes":
        if (!features.graphemes) throw Error("expr: input-count capability is unavailable");
        return features.graphemes(string(arg(0)));
      case "concat":
        return joined(
          args.map((value) => string(visit(value, scope))),
          "",
          consume,
        );
      case "slice": {
        const value = arg(0);
        const start = number(arg(1));
        const end = args.length === 3 ? number(arg(2)) : undefined;
        return typeof value === "string" ? value.slice(start, end) : array(value).slice(start, end);
      }
      case "split":
        return string(arg(0)).split(string(arg(1)), 100001);
      case "join":
        return joined(array(arg(0)), string(arg(1)), consume);
      case "includes": {
        const value = arg(0);
        return typeof value === "string"
          ? value.includes(string(arg(1)))
          : array(value).includes(arg(1));
      }
      case "equal":
        return arg(0) === arg(1);
      case "less":
        return number(arg(0)) < number(arg(1));
      case "greater":
        return number(arg(0)) > number(arg(1));
      case "add":
        return number(arg(0)) + number(arg(1));
      case "subtract":
        return number(arg(0)) - number(arg(1));
      case "multiply":
        return number(arg(0)) * number(arg(1));
      case "divide":
        return number(arg(0)) / number(arg(1));
      case "remainder":
        return number(arg(0)) % number(arg(1));
      case "round":
        return Math.round(number(arg(0)));
      case "floor":
        return Math.floor(number(arg(0)));
      case "ceil":
        return Math.ceil(number(arg(0)));
      case "map":
      case "filter": {
        const values = array(arg(0));
        const callback = (item: unknown, index: number) =>
          visit(args[1] as Expression, { ...scope, item, index });
        return node.op === "map" ? values.map(callback) : values.filter(callback);
      }
      case "reduce":
        return array(arg(0)).reduce(
          (accumulator, item, index) =>
            visit(args[2] as Expression, { ...scope, accumulator, item, index }),
          arg(1),
        );
    }
    throw new Error(`expr: unknown operation ${node.op}`);
  };
  return visit(tree, environment);
}
