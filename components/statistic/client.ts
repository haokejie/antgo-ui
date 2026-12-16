import { type JSONValue, parseStatisticConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/statisticstyles/rules.json";
import { formatCounter } from "./time";

const parts = ["root", "content", "value", "title", "header", "prefix", "suffix"];
const interval = 1000 / 60;

function read(root: HTMLElement) {
  const prefix = componentPrefix(root);
  const config = parseStatisticConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    !["true", "false"].includes(root.dataset.antgoStatisticLoading ?? "") ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("statistic: invalid native root");
  validateDOMEvents(config.events);
  const styles = prepareSemanticStyle(root.id, config.semantics, parts, {
    ownedParts: true,
    ownerWeight: 4,
  });
  const timer = config.timer;
  const value = timer ? readComputed(timer.value) : undefined;
  if (timer && value !== undefined && typeof value !== "number" && typeof value !== "string")
    throw Error("statistic: invalid timer value");
  if (timer && !["number", "value"].includes(timer.changeCodec.kind))
    throw Error("statistic: invalid timer change codec");
  const node = root.querySelector<HTMLElement>(
    `[data-antgo-semantic-part="value"][data-antgo-semantic-part-owner="${CSS.escape(root.id)}"]`,
  );
  if (timer && root.dataset.antgoStatisticLoading === "false" && !node)
    throw Error("statistic: missing timer value element");
  return { config, prefix, styles, timer, value: value as number | string | undefined, node };
}

export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};

export const project = (
  root: HTMLElement,
  previous: unknown,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("statistic: invalid preserved style mode");
  root.dataset.antgoStatisticZeroPreserved = String(previous.zeroRuntime);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, prefix, styles, timer, value, node } = read(root);
    owner.cleanup(styles.mount(root));
    mountDOMEvents(root, config.events, context, owner.signal);
    context.events.devWarning(root, config.warnings);
    const preserved = root.dataset.antgoStatisticZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("statistic: invalid style mode");
    let zero =
      preserved === undefined
        ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective
            .zeroRuntime ?? false)
        : preserved === "true";
    delete root.dataset.antgoStatisticZeroPreserved;
    let hash = config.hashClass;
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const next = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!zero)
        activateStructuralStyle(
          "statistic",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
        );
    };
    theme();
    document.addEventListener("antgo:theme-change", theme, { signal: owner.signal });

    const down = timer?.type === "countdown";
    const target = timer ? new Date(value as string | number).getTime() : Number.NaN;
    let intervalID: ReturnType<typeof setInterval> | undefined;
    let firstID: ReturnType<typeof setTimeout> | undefined;
    let stopped = false,
      shown = false,
      nextTick = 0;
    const stop = () => {
      if (intervalID !== undefined) clearInterval(intervalID);
      if (firstID !== undefined) clearTimeout(firstID);
      intervalID = undefined;
      firstID = undefined;
    };
    owner.cleanup(stop);
    const paint = (now: number) => {
      if (!timer) return;
      shown = true;
      // Statistic's own default applies only to its displayed value, while update
      // deliberately keeps Date(undefined)'s NaN in the callback/finish path.
      const text = formatCounter(value === undefined ? 0 : value, now, timer.format, down);
      if (node && node.textContent !== text) node.textContent = text;
    };
    const tick = () => {
      if (!timer || owner.signal.aborted || stopped) return;
      const now = Date.now();
      nextTick = performance.now() + interval;
      try {
        paint(now);
        const diff = down ? target - now : now - target;
        if (timer.onChange) {
          const payload = storedValue(timer.changeCodec, diff);
          if (payload === undefined) throw Error("statistic: missing timer change value");
          context.events.emit(root, "statistic.timer.change", timer.onChange, payload);
        }
        if (down && target < now) {
          stopped = true;
          stop();
          if (timer.onFinish)
            context.events.emit(root, "statistic.timer.finish", timer.onFinish, {});
        }
      } catch (error) {
        context.report(error);
      }
    };
    const start = (deadline?: number) => {
      stop();
      if (!timer || stopped || owner.signal.aborted) return;
      if (deadline === undefined) {
        nextTick = performance.now() + interval;
        intervalID = setInterval(tick, interval);
      } else {
        nextTick = deadline;
        firstID = setTimeout(
          () => {
            firstID = undefined;
            tick();
            if (!stopped && !owner.signal.aborted) intervalID = setInterval(tick, interval);
          },
          Math.max(0, deadline - performance.now()),
        );
      }
    };
    start();
    if (timer) paint(Date.now());
    const snapshot = () => ({
      zeroRuntime: zero,
      ...(timer
        ? {
            timer: {
              value: timer.value,
              type: timer.type,
              stopped,
              shown,
              nextTick,
              text: node?.textContent ?? null,
            },
          }
        : {}),
    });
    const restore = (raw: JSONValue) => {
      if (!isRecord(raw) || typeof raw.zeroRuntime !== "boolean")
        throw Error("statistic: invalid snapshot");
      zero = raw.zeroRuntime;
      theme();
      if (!timer || raw.timer === undefined) return;
      if (!isRecord(raw.timer)) throw Error("statistic: invalid timer snapshot");
      const saved = raw.timer;
      if (
        !["countdown", "countup"].includes(String(saved.type)) ||
        typeof saved.stopped !== "boolean" ||
        typeof saved.shown !== "boolean" ||
        typeof saved.nextTick !== "number" ||
        !Number.isFinite(saved.nextTick) ||
        !(saved.text === null || typeof saved.text === "string")
      )
        throw Error("statistic: invalid timer snapshot");
      const previousValue = readComputed(saved.value);
      if (
        previousValue !== undefined &&
        typeof previousValue !== "number" &&
        typeof previousValue !== "string"
      )
        throw Error("statistic: invalid timer snapshot value");
      if (!equalJSON(saved.value, timer.value) || saved.type !== timer.type) return;
      stopped = saved.stopped;
      shown = saved.shown;
      if (node) {
        if (shown) paint(Date.now());
        else node.textContent = "-";
      }
      start(saved.nextTick);
    };
    return {
      update: theme,
      snapshot,
      restore,
      native: { snapshot, restore },
    };
  });
