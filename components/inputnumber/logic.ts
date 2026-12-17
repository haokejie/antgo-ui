import getMiniDecimal, {
  type DecimalClass,
  getNumberPrecision,
  num2str,
  toFixed,
  trimNumber,
  type ValueType,
  validateNumber,
} from "@rc-component/mini-decimal";
import type { Codec, Expression, JSONValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isExact, readExact } from "../../internal/browser/shared/exact";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue } from "../../internal/browser/shared/sparse";

export type NumberValue = ValueType | null | undefined;
export type Emitter = "handler" | "keyboard" | "wheel";
export type NumberOptions = {
  value: NumberValue;
  defaultValue: NumberValue;
  min: NumberValue;
  max: NumberValue;
  step: ValueType;
  precision?: number;
  decimalSeparator?: string;
  stringMode: boolean;
  valueCodec?: Codec;
  disabled: boolean;
  readOnly: boolean;
  formatter?: Expression;
  parser?: Expression;
  // Private parent capability; public formatters remain validated expressions.
  parentFormatter?: (
    value: ValueType,
    info: { userTyping: boolean; input: string },
  ) => string | undefined;
  hasParentFormatter?: () => boolean;
};
export type NumberEvent =
  | { kind: "change"; value: NumberValue }
  | { kind: "input"; value: string }
  | { kind: "step"; value: NumberValue; offset: ValueType; type: "up" | "down"; emitter: Emitter };

export function numberValue(value: unknown): NumberValue {
  if (
    value === undefined ||
    value === null ||
    typeof value === "string" ||
    typeof value === "number"
  )
    return value;
  throw Error("inputnumber: expected number, string, null or undefined");
}
export function readNumber(codec: Codec, raw: JSONValue | undefined): NumberValue {
  if (isExact(codec.kind) && raw != null) return readExact(codec.kind, raw).text;
  return numberValue(logicalValue(codec, raw));
}

export function changeValue(codec: Codec, value: NumberValue) {
  if (!isExact(codec.kind) || value == null) return value;
  return readExact(codec.kind, { kind: codec.kind, text: value });
}

const decimal = (value: NumberValue): DecimalClass => getMiniDecimal(value ?? "");
const validDecimal = (value: NumberValue): DecimalClass | null => {
  const result = decimal(value);
  return result.isInvalidate() ? null : result;
};
const decimalValue = (stringMode: boolean, value: DecimalClass): ValueType =>
  stringMode || value.isEmpty() ? value.toString() : value.toNumber();

// 与锁定rc-input-number的getDecupleSteps一致，包括整数step的字符串offset。
export function decupleSteps(step: ValueType): string {
  const value = typeof step === "number" ? num2str(step) : trimNumber(step).fullStr;
  if (!value.includes(".")) return `${step}0`;
  return trimNumber(value.replace(/(\d)\.(\d)/g, "$1$2.")).fullStr;
}

// 十进制运算只调用锁定mini-decimal；输入草稿与十进制值对应原生的两项状态。
export function createNumberState(options: NumberOptions) {
  if (options.formatter) validateExpression(options.formatter, false);
  if (options.parser) validateExpression(options.parser, false);
  let current = decimal(options.value ?? options.defaultValue);
  let externalValue = options.value;
  let disabled = options.disabled;
  let userTyping = false;
  let composing = false;
  let wheelDelta = 0;
  let wheelTime = 0;
  let inputValue = "";
  const max = validDecimal(options.max),
    min = validDecimal(options.min);
  const formatKey = JSON.stringify([computedValue(options.precision), options.formatter ?? null]);
  const controlled = () => externalValue !== undefined;
  const precision = (value: string, typing: boolean): number | undefined => {
    if (typing) return undefined;
    if (options.precision !== undefined && options.precision >= 0) return options.precision;
    return Math.max(getNumberPrecision(value), getNumberPrecision(options.step));
  };
  const parseInput = (value: string): NumberValue => {
    if (options.parser) return numberValue(evaluateExpression(options.parser, { value }));
    let result = value;
    if (options.decimalSeparator) result = result.replace(options.decimalSeparator, ".");
    return result.replace(/[^\w.-]+/g, "");
  };
  const parse = (value: string): DecimalClass | null => {
    const parsed = parseInput(value);
    const kind = options.valueCodec?.kind;
    if (!kind || !isExact(kind) || parsed == null) return decimal(parsed);
    // mini-decimal expands exponents through Number. Keep invalid input as
    // a draft and restore the previous exact value on blur.
    if (
      typeof parsed !== "string" ||
      /[eE]/.test(parsed) ||
      (kind === "bigint" && parsed.includes("."))
    )
      return null;
    return decimal(parsed);
  };
  const format = (value: ValueType, typing: boolean): string => {
    const parentText = options.parentFormatter?.(value, {
      userTyping: typing,
      input: String(inputValue),
    });
    if (parentText !== undefined) return parentText;
    if (options.formatter) {
      const result = evaluateExpression(options.formatter, {
        value: { value, info: { userTyping: typing, input: String(inputValue) } },
      });
      if (typeof result !== "string") throw Error("inputnumber: formatter must return a string");
      return result;
    }
    let result = typeof value === "number" ? num2str(value) : value;
    if (!typing) {
      const digits = precision(result, typing);
      if (
        validateNumber(result) &&
        (options.decimalSeparator || (digits !== undefined && digits >= 0))
      )
        result = toFixed(result, options.decimalSeparator || ".", digits);
    }
    return result;
  };
  const setInput = (value: DecimalClass, typing: boolean) => {
    inputValue = format(
      value.isInvalidate() ? value.toString(false) : value.toString(!typing),
      typing,
    );
  };
  const initial = options.defaultValue ?? options.value;
  if (current.isInvalidate() && (typeof initial === "string" || typeof initial === "number"))
    inputValue = Number.isNaN(initial) ? "" : String(initial);
  else inputValue = format(current.toString(), false);
  const rangeValue = (value: DecimalClass): DecimalClass | null => {
    if (max && !value.lessEquals(max)) return max;
    if (min && !min.lessEquals(value)) return min;
    return null;
  };
  const update = (
    next: DecimalClass,
    typing: boolean,
    events: NumberEvent[],
    previous = current,
  ): DecimalClass => {
    let value = next;
    let inRange = !rangeValue(value) || value.isEmpty();
    if (!value.isEmpty() && !typing) {
      value = rangeValue(value) || value;
      inRange = true;
    }
    if (!options.readOnly && !disabled && inRange) {
      const text = value.toString(),
        digits = precision(text, typing);
      if (digits !== undefined && digits >= 0) {
        value = decimal(toFixed(text, ".", digits));
        if (rangeValue(value)) value = decimal(toFixed(text, ".", digits, true));
      }
      if (!value.equals(previous)) {
        if (!controlled()) current = value;
        events.push({
          kind: "change",
          value: value.isEmpty() ? null : decimalValue(options.stringMode, value),
        });
        if (!controlled()) setInput(value, typing);
      }
      return value;
    }
    return current;
  };
  const collect = (text: string, previous = current): NumberEvent[] => {
    inputValue = text;
    const events: NumberEvent[] = [];
    if (!composing) {
      const next = parse(text);
      if (next && !next.isNaN()) update(next, true, events, previous);
    }
    events.push({ kind: "input", value: text });
    return events;
  };
  return {
    collect,
    // React compares all edits in one native task with the same rendered decimal.
    collectInBatch() {
      const previous = current;
      return (text: string) => collect(text, previous);
    },
    external(value: NumberValue): void {
      if (Object.is(value, externalValue)) return;
      externalValue = value;
      current = decimal(value);
      const parsed = parse(inputValue);
      if (
        !parsed ||
        !current.equals(parsed) ||
        !userTyping ||
        options.formatter ||
        options.hasParentFormatter?.()
      )
        setInput(current, userTyping);
    },
    disabled(value: boolean): void {
      disabled = value;
    },
    typing(value: boolean): void {
      userTyping = value;
    },
    composition(value: boolean): void {
      composing = value;
    },
    composing: () => composing,
    clear(): NumberEvent[] {
      if (disabled || options.readOnly) return [];
      userTyping = false;
      inputValue = "";
      const events: NumberEvent[] = [],
        empty = decimal(null);
      if (controlled()) setInput(current, false);
      else if (current.isEmpty()) setInput(empty, false);
      update(empty, false, events);
      return events;
    },
    flush(): NumberEvent[] {
      const events: NumberEvent[] = [],
        parsed = parse(inputValue);
      const formatted = update(!parsed || parsed.isNaN() ? current : parsed, false, events);
      if (controlled()) setInput(current, false);
      else if (!formatted.isNaN()) setInput(formatted, false);
      return events;
    },
    wheel(event: Pick<WheelEvent, "deltaMode" | "deltaY" | "timeStamp">): boolean | undefined {
      let delta = event.deltaY;
      if (event.deltaMode === 1) delta *= 40;
      if (event.deltaMode === 2) delta *= 800;
      if (!delta) return;
      const time = event.timeStamp || Date.now();
      if (time - wheelTime > 200 || Math.sign(wheelDelta) !== Math.sign(delta)) wheelDelta = 0;
      wheelTime = time;
      wheelDelta += delta;
      // rc-input-number consumes at most one step per event and keeps the remainder.
      if (Math.abs(wheelDelta) < 100) return;
      const up = wheelDelta < 0;
      wheelDelta -= Math.sign(wheelDelta) * 100;
      return up;
    },
    resetWheel(): void {
      wheelTime = 0;
      wheelDelta = 0;
    },
    step(up: boolean, emitter: Emitter, shift = false): NumberEvent[] {
      if (disabled || options.readOnly) return [];
      if (
        up
          ? !!max && !current.isInvalidate() && max.lessEquals(current)
          : !!min && !current.isInvalidate() && current.lessEquals(min)
      )
        return [];
      userTyping = false;
      const offset = shift ? decupleSteps(options.step) : options.step;
      let step = decimal(offset);
      if (!up) step = step.negate();
      const events: NumberEvent[] = [],
        next = update(current.add(step.toString()), false, events);
      events.push({
        kind: "step",
        value: decimalValue(options.stringMode, next),
        offset,
        type: up ? "up" : "down",
        emitter,
      });
      return events;
    },
    view() {
      return {
        input: inputValue,
        value: current.isInvalidate() ? null : current.toString(),
        nan: !!current.isNaN(),
        outOfRange: !current.isInvalidate() && !!rangeValue(current),
        upDisabled: !!max && !current.isInvalidate() && max.lessEquals(current),
        downDisabled: !!min && !current.isInvalidate() && current.lessEquals(min),
      };
    },
    snapshot() {
      return {
        decimal: computedValue(current.isEmpty() ? undefined : current.toString(false)),
        external: computedValue(externalValue),
        input: inputValue,
        userTyping,
        composing,
        wheelDelta,
        wheelTime,
        formatKey,
      };
    },
    restore(saved: unknown): void {
      if (
        !isRecord(saved) ||
        Reflect.ownKeys(saved).length !== 8 ||
        typeof saved.wheelDelta !== "number" ||
        !Number.isFinite(saved.wheelDelta) ||
        typeof saved.wheelTime !== "number" ||
        !Number.isFinite(saved.wheelTime) ||
        !Object.hasOwn(saved, "decimal") ||
        typeof saved.input !== "string" ||
        typeof saved.userTyping !== "boolean" ||
        typeof saved.composing !== "boolean" ||
        typeof saved.formatKey !== "string"
      )
        throw Error("inputnumber: invalid decimal snapshot");
      const value = numberValue(readComputed(saved.decimal));
      if (value !== undefined && typeof value !== "string")
        throw Error("inputnumber: invalid decimal snapshot value");
      current = decimal(value);
      externalValue = numberValue(readComputed(saved.external));
      inputValue = saved.input;
      userTyping = saved.userTyping;
      composing = saved.composing;
      wheelDelta = saved.wheelDelta;
      wheelTime = saved.wheelTime;
      // 原生的precision/formatter effect早于value effect；新配置优先于旧草稿。
      if (saved.formatKey !== formatKey && !current.isInvalidate()) setInput(current, false);
    },
  };
}

export function prepareSSR(raw: {
  value?: JSONValue;
  defaultValue?: JSONValue;
  valueCodec: Codec;
  changeCodec: Codec;
  min: unknown;
  max: unknown;
  step: unknown;
  stringMode: boolean;
  disabled: boolean;
  readOnly: boolean;
  precision?: number;
  decimalSeparator?: string;
  formatter?: Expression;
  parser?: Expression;
}) {
  const options: NumberOptions = {
    ...raw,
    value: readNumber(raw.valueCodec, raw.value),
    defaultValue: readNumber(raw.changeCodec, raw.defaultValue),
    min: numberValue(readComputed(raw.min)),
    max: numberValue(readComputed(raw.max)),
    step: numberValue(readComputed(raw.step)) ?? 1,
  };
  return createNumberState(options).view();
}
