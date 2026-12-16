import {
  type BadgeConfig,
  type BadgeValue,
  type JSONValue,
  parseBadgeConfig,
  type ValueBinding,
} from "../../internal/browser/generated/protocol";
import type {
  ComponentContext,
  InstanceSnapshot,
  Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix, validPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/badgestyles/rules.json";

const parts = ["root", "indicator", "content", "custom", "text", "corner"];
const presets = [
  "blue",
  "purple",
  "cyan",
  "green",
  "magenta",
  "pink",
  "red",
  "orange",
  "yellow",
  "volcano",
  "geekblue",
  "lime",
  "gold",
];
const retired = new WeakMap<HTMLElement, { token: string; data: JSONValue }>();
const scalar = (v: BadgeValue): string | number | boolean | null | undefined => {
  switch (v.kind) {
    case "text":
      return v.text;
    case "number":
      return v.number;
    case "bool":
      return v.boolean;
    case "null":
      return null;
    default:
      return undefined;
  }
};
function valid(v: BadgeValue, content = true): void {
  const keys = Object.keys(v).filter((k) => k !== "kind");
  const expected = ({ text: "text", number: "number", bool: "boolean" } as Record<string, string>)[
    v.kind
  ];
  if (
    (expected ? keys.length !== 1 || keys[0] !== expected : keys.length !== 0) ||
    (!content && v.kind === "content") ||
    (v.kind === "number" &&
      (!Number.isFinite(v.number) || Math.abs(v.number ?? 0) > Number.MAX_SAFE_INTEGER))
  )
    throw Error("badge: invalid scalar");
}
function bound(context: ComponentContext, binding: ValueBinding): BadgeValue {
  const source = context.models.source(binding);
  if (!["string", "number", "boolean", "value"].includes(source.codec.kind))
    throw Error("badge: scalar binding required");
  let value = source.value;
  if (source.codec.kind === "value" && value != null) {
    if (!isRecord(value)) throw Error("badge: invalid value codec");
    if (value.kind === "undefined") value = undefined;
    else if (value.kind === "null") value = null;
    else if (value.kind === "string") value = value.scalar;
    else if (value.kind === "number") value = Number(value.number);
    else if (value.kind === "boolean") value = value.scalar;
    else throw Error("badge: bound value must be scalar");
  }
  if (value === undefined) return { kind: "undefined" };
  if (value === null) return { kind: "null" };
  if (typeof value === "string") return { kind: "text", text: value };
  if (typeof value === "boolean") return { kind: "bool", boolean: value };
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= Number.MAX_SAFE_INTEGER
  )
    return { kind: "number", number: value };
  throw Error("badge: invalid bound scalar");
}
const truthy = (v: BadgeValue) => v.kind === "content" || Boolean(scalar(v));
const renderable = (v: BadgeValue) =>
  v.kind === "content" || (scalar(v) != null && scalar(v) !== false && scalar(v) !== "");
const zero = (v: BadgeValue) => scalar(v) === 0 || scalar(v) === "0";
const text = (v: BadgeValue) => (v.kind === "content" ? "" : String(scalar(v)));
function resolve(c: BadgeConfig, context: ComponentContext) {
  const count = c.binding ? bound(context, c.binding) : c.count;
  const original = count.kind === "undefined" ? ({ kind: "null" } as BadgeValue) : count;
  const body = c.textBinding ? bound(context, c.textBinding) : c.text;
  const dotProp = c.dotBinding ? (context.models.read(c.dotBinding, "boolean") as boolean) : c.dot;
  const showZero = c.zeroBinding
    ? (context.models.read(c.zeroBinding, "boolean") as boolean)
    : c.showZero;
  const numbered: BadgeValue =
    Number(scalar(original)) > c.overflowCount
      ? { kind: "text", text: `${c.overflowCount}+` }
      : original;
  const isZero = zero(numbered) || zero(body);
  const hasStatus =
    (c.status !== undefined || c.color !== undefined) &&
    (original.kind === "null" || (isZero && !showZero));
  const status = !c.hasChildren && hasStatus && (truthy(body) || c.status !== undefined || !isZero);
  const dot = dotProp && !isZero;
  const display: BadgeValue = dot ? { kind: "text", text: "" } : numbered;
  const hidden = ((!renderable(display) && !renderable(body)) || (isZero && !showZero)) && !dot;
  const showText =
    !hidden && (scalar(body) === 0 ? showZero : truthy(body) && scalar(body) !== true);
  return { original, body, dotProp, showZero, hasStatus, status, dot, display, hidden, showText };
}
function read(root: HTMLElement, context: ComponentContext) {
  const c = parseBadgeConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  for (const v of [c.count, c.text, c.title]) valid(v);
  if (
    ![c.antPrefix, c.iconPrefix, c.scrollPrefix].every(validPrefix) ||
    (!["undefined", "text", "null"].includes(c.title.kind) &&
      !(c.title.kind === "bool" && c.title.boolean === false)) ||
    (c.status !== undefined &&
      !["", "success", "processing", "default", "error", "warning"].includes(c.status)) ||
    (c.customRoot && c.count.kind !== "content") ||
    (c.binding && c.count.kind === "content")
  )
    throw Error("badge: invalid scalar or prefix contract");
  if (
    !Number.isFinite(c.overflowCount) ||
    Math.abs(c.overflowCount) > Number.MAX_SAFE_INTEGER ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoBadgeKind !== c.kind ||
    !["small", "medium", "default"].includes(c.size)
  )
    throw Error("badge: invalid descriptor");
  if (c.kind === "badge") {
    if (
      !(root instanceof HTMLSpanElement) ||
      c.semantics.length !== 8 ||
      new Set(c.semantics.map((s) => s.key)).size !== 8
    )
      throw Error("badge: invalid root/states");
    for (const s of [false, true])
      for (const d of [false, true])
        for (const z of [false, true])
          if (!c.semantics.some((v) => v.key === `${s}-${d}-${z}`))
            throw Error("badge: missing state");
    const source = root.querySelector<HTMLTemplateElement>(
        ":scope > template[data-antgo-badge-source]",
      ),
      body = root.querySelector<HTMLTemplateElement>(":scope > template[data-antgo-badge-text]");
    if (
      !source ||
      source.dataset.antgoBadgeSource !== root.id ||
      !body ||
      body.dataset.antgoBadgeText !== root.id
    )
      throw Error("badge: missing prepared sources");
    validatePreparedContent(source.content);
    validatePreparedContent(body.content);
    if (
      c.customRoot &&
      (source.content.childElementCount !== 1 ||
        source.content.firstElementChild?.getAttribute("data-antgo-badge-custom") !== root.id)
    )
      throw Error("badge: custom count requires one forwarded root");
    resolve(c, context);
  } else if (
    !(root instanceof HTMLDivElement) ||
    c.semantics.length !== 1 ||
    c.semantics[0]?.key !== "ribbon" ||
    !["start", "end"].includes(c.placement)
  )
    throw Error("badge: invalid ribbon");
  validateDOMEvents(c.events);
  const css = semanticCSS(root.id, c.semantics, parts, { ownedParts: true });
  return { c, prefix, css };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
type Digit = {
  fallbackValue: number;
  fallbackCount: number;
  node: HTMLElement;
  value: number;
  count: number;
  next: number;
  nextCount: number;
  timer?: ReturnType<typeof setTimeout> | undefined;
  deadline: number;
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { c, prefix, css } = read(root, context);
    register({
      component: c.kind === "ribbon" ? "badge-ribbon" : "badge",
      rules: c.kind === "ribbon" ? rules.ribbon : rules.component,
      rootPrefix: c.antPrefix,
      iconPrefix: c.iconPrefix,
    });
    owner.cleanup(ownSemanticStyle(root, css));
    mountDOMEvents(root, c.events, context, owner.signal);
    context.events.devWarning(root, c.warnings);
    if (c.kind === "ribbon") return { update: () => {}, snapshot: () => null, restore: () => {} };
    const source = root.querySelector<HTMLTemplateElement>(
      ":scope > template[data-antgo-badge-source]",
    );
    const textSource = root.querySelector<HTMLTemplateElement>(
      ":scope > template[data-antgo-badge-text]",
    );
    if (!source || !textSource) throw Error("badge: missing sources");
    let current = resolve(c, context),
      cache = { original: current.original, display: current.display, dot: current.dot };
    let visible = !current.hidden,
      phase = "",
      deadline = 0,
      ready = false,
      busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let raf = 0,
      raf2 = 0;
    let indicator = [...root.children].find(
      (e) =>
        e instanceof HTMLElement &&
        e.dataset.antgoSemanticPartOwner === root.id &&
        (e.dataset.antgoSemanticPart === "indicator" || e.dataset.antgoSemanticPart === "custom"),
    ) as HTMLElement | undefined;
    let liveText = [...root.children].find(
      (e) =>
        e instanceof HTMLElement &&
        e.dataset.antgoSemanticPart === "text" &&
        e.dataset.antgoSemanticPartOwner === root.id,
    ) as HTMLElement | undefined;
    let customStyle = { ...c.customStyle };
    let releaseCacheStyle: (() => void) | undefined;
    let cacheCSS = "";
    owner.cleanup(() => releaseCacheStyle?.());
    let customHTML = source.innerHTML,
      textHTML = textSource.innerHTML;
    let countSignature = "",
      textSignature = JSON.stringify(current.body);
    const digits = new Map<number, Digit>();
    const clearDigit = (d: Digit) => {
      if (d.timer !== undefined) clearTimeout(d.timer);
      d.timer = undefined;
      d.deadline = 0;
    };
    const stopMotion = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      deadline = 0;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(raf2);
      raf = 0;
      raf2 = 0;
    };
    owner.cleanup(() => {
      stopMotion();
      for (const d of digits.values()) clearDigit(d);
    });
    const state = () => {
      const key = `${current.status}-${current.dotProp}-${current.showZero}`;
      const s = c.semantics.find((s) => s.key === key);
      if (!s) throw Error("badge: missing semantics");
      return s;
    };
    const part = (node: HTMLElement, name: string) => {
      node.dataset.antgoSemanticPart = name;
      node.dataset.antgoSemanticPartOwner = root.id;
      node.dataset.antgoReset = "false";
    };
    const owned = (node: HTMLElement | undefined, action: "mount" | "destroy") => {
      if (node) {
        if (action === "mount") context.mountOwned(node);
        else context.destroyOwned(node);
      }
    };
    const removeIndicator = () => {
      releaseCacheStyle?.();
      releaseCacheStyle = undefined;
      cacheCSS = "";
      for (const d of digits.values()) clearDigit(d);
      digits.clear();
      owned(indicator, "destroy");
      indicator?.remove();
      indicator = undefined;
      countSignature = "";
    };
    const makePrepared = (html: string, insert = false) => {
      const t = document.createElement("template");
      t.innerHTML = html;
      const ids = validatePreparedContent(t.content);
      if (insert)
        for (const id of ids.keys())
          if (document.getElementById(id))
            throw Error(`badge: prepared ID conflicts with document: ${id}`);
      return t.content;
    };
    const ordinaryText = (v: BadgeValue): string =>
      v.kind === "undefined" || v.kind === "null" || v.kind === "bool" ? "" : text(v);
    const unit = (value: string, offset = 0, active = true) => {
      const n = document.createElement("span");
      n.dataset.antgoReset = "false";
      n.className = `${c.scrollPrefix}-only-unit${active ? " current" : ""}`;
      n.textContent = value;
      if (offset) {
        n.dataset.antgoBadgeUnit = "true";
        n.dataset.antgoBadgeOffset = String(offset);
      }
      return n;
    };
    const drawDigit = (d: Digit, char: string) => {
      if (d.value === d.next || Number.isNaN(d.value) || Number.isNaN(d.next)) {
        d.node.dataset.antgoBadgeStatic = "true";
        d.node.dataset.antgoBadgeShift = "0";
        d.node.replaceChildren(unit(char));
        return;
      }
      const direction = d.count < d.nextCount ? 1 : -1;
      const list = Array.from({ length: 11 }, (_, i) => d.next + i),
        prevIndex = list.findIndex((n) => n % 10 === d.value);
      const selected = direction < 0 ? list.slice(0, prevIndex + 1) : list.slice(prevIndex);
      d.node.replaceChildren(
        ...selected.map((n, i) =>
          unit(String(n % 10), direction < 0 ? i - prevIndex : i, i === prevIndex),
        ),
      );
      d.node.dataset.antgoBadgeStatic = "false";
      let offset = 0,
        step = d.value;
      while ((step + 10) % 10 !== d.next) {
        step += direction;
        offset += direction;
      }
      d.node.dataset.antgoBadgeShift = String(offset);
    };
    // Mirrors the native settled state. Its independent effect timer remains pending.
    const settle = (d: Digit, char: string) => {
      d.value = d.next;
      d.count = d.nextCount;
      drawDigit(d, char);
    };
    const scheduleFallback = (d: Digit, wait = 1000, capture = true) => {
      clearDigit(d);
      if (capture) {
        d.fallbackValue = d.next;
        d.fallbackCount = d.nextCount;
      }
      d.deadline = performance.now() + wait;
      d.timer = setTimeout(() => {
        d.timer = undefined;
        d.deadline = 0;
        if (owner.signal.aborted) return;
        try {
          transact(() => {
            d.value = d.fallbackValue;
            d.count = d.fallbackCount;
            drawDigit(d, d.node.dataset.antgoBadgeChar ?? "");
          });
        } catch (error) {
          context.report(error);
        }
      }, wait);
    };
    const digitEvents = (d: Digit) =>
      d.node.addEventListener(
        "transitionend",
        (event) => {
          if (event.target !== d.node || owner.signal.aborted) return;
          try {
            transact(() => settle(d, d.node.dataset.antgoBadgeChar ?? ""));
          } catch (error) {
            context.report(error);
          }
        },
        { signal: owner.signal },
      );
    const rolling = (v: BadgeValue) => {
      if (!indicator) return;
      const number = Number(scalar(v)),
        raw = text(v);
      if (!truthy(v) || !Number.isInteger(number)) {
        for (const d of digits.values()) clearDigit(d);
        digits.clear();
        indicator.textContent = ordinaryText(v);
        return;
      }
      let bdi = indicator.querySelector(":scope > bdi");
      if (!bdi) {
        bdi = document.createElement("bdi");
        indicator.replaceChildren(bdi);
      }
      const chars = Array.from(raw),
        used = new Set<number>();
      chars.forEach((char, index) => {
        const key = chars.length - index,
          next = Number(char),
          abs = Math.abs(number);
        used.add(key);
        let d = digits.get(key);
        let created = false;
        if (!d) {
          const node = document.createElement("span");
          node.className = `${c.scrollPrefix}-only`;
          node.dataset.antgoReset = "false";
          node.dataset.antgoBadgeDigit = root.id;
          d = {
            node,
            value: next,
            count: abs,
            next,
            nextCount: abs,
            fallbackValue: next,
            fallbackCount: abs,
            deadline: 0,
          };
          digits.set(key, d);
          digitEvents(d);
          created = true;
        }
        const changed = !Object.is(d.next, next);
        d.next = next;
        d.nextCount = abs;
        d.node.dataset.antgoBadgeChar = char;
        drawDigit(d, char);
        if (created || changed) scheduleFallback(d);
        bdi.append(d.node);
      });
      for (const [key, d] of digits)
        if (!used.has(key)) {
          clearDigit(d);
          d.node.remove();
          digits.delete(key);
        }
      const activeNodes = new Set([...digits.values()].map((d) => d.node));
      for (const node of [...bdi.children])
        if (!activeNodes.has(node as HTMLElement)) node.remove();
    };
    const paint = (animate = true) => {
      current = resolve(c, context);
      if (!current.hidden)
        cache = { original: current.original, display: current.display, dot: current.dot };
      const s = state();
      root.dataset.antgoSemanticState = s.key;
      const className = [
        root.dataset.antgoBadgeBase ?? "",
        root.dataset.antgoStructuralHash ?? "",
        s.classNames.root ?? "",
        current.hasStatus ? `${prefix}-status` : "",
        !c.hasChildren ? `${prefix}-not-a-wrapper` : "",
      ]
        .filter(Boolean)
        .join(" ");
      root.dataset.antgoCssVarUser = className;
      root.className = `${root.dataset.antgoCssVar ?? ""} ${className}`.trim();
      let kind = "normal";
      if (current.status) kind = "status";
      else if (cache.original.kind === "content") kind = "custom";
      if (
        indicator &&
        indicator.dataset.antgoBadgeIndicatorKind !== undefined &&
        indicator.dataset.antgoBadgeIndicatorKind !== kind
      )
        removeIndicator();
      if (current.status || visible) {
        if (!indicator) {
          if (kind === "custom") {
            const content = makePrepared(customHTML, true);
            const node = content.firstElementChild;
            if (c.customRoot || node?.getAttribute("data-antgo-badge-custom") === root.id) {
              if (!(node instanceof HTMLElement) || content.childElementCount !== 1)
                throw Error("badge: invalid custom root");
              indicator = node;
              root.insertBefore(content, source);
            } else if (content.childNodes.length)
              throw Error("badge: multi-root count updates require a forwarded root");
          } else {
            indicator = document.createElement(current.status ? "span" : "sup");
            root.insertBefore(indicator, source);
            part(indicator, "indicator");
          }
          if (indicator) {
            indicator.dataset.antgoBadgeIndicatorKind = kind;
            owned(indicator, "mount");
          }
        }
        if (indicator) {
          indicator.dataset.antgoBadgeIndicatorKind = kind;
          const motion = phase
            ? `${prefix}-zoom ${prefix}-zoom-${phase} ${prefix}-zoom-${phase}-active`
            : "";
          if (kind === "status")
            indicator.className = [
              `${prefix}-status-dot`,
              c.status ? `${prefix}-status-${c.status}` : "",
              presets.includes(c.color ?? "") ? `${prefix}-color-${c.color}` : "",
              s.classNames.indicator ?? "",
            ]
              .filter(Boolean)
              .join(" ");
          else if (kind === "custom") {
            const old = indicator.dataset.antgoBadgeCustomClass ?? indicator.className;
            indicator.dataset.antgoBadgeCustomClass = old;
            indicator.className = `${old} ${motion}`.trim();
          } else {
            indicator.className = [
              c.scrollPrefix,
              c.status ? `${prefix}-status-${c.status}` : "",
              cache.dot ? `${prefix}-dot` : `${prefix}-count`,
              c.size === "small" ? `${prefix}-count-sm` : "",
              !cache.dot && truthy(cache.display) && text(cache.display).length > 1
                ? `${prefix}-multiple-words`
                : "",
              presets.includes(c.color ?? "") ? `${prefix}-color-${c.color}` : "",
              s.classNames.indicator ?? "",
              motion,
            ]
              .filter(Boolean)
              .join(" ");
            indicator.setAttribute("data-show", String(!current.hidden));
            let title: string | undefined;
            if (c.title.kind === "text") title = c.title.text;
            else if (
              c.title.kind === "undefined" &&
              ["text", "number"].includes(cache.original.kind)
            )
              title = text(cache.original);
            if (title === undefined) indicator.removeAttribute("title");
            else indicator.title = title;
            const signature = JSON.stringify(cache.display);
            if (signature !== countSignature) {
              if (!animate) {
                for (const d of digits.values()) clearDigit(d);
                digits.clear();
              }
              rolling(cache.display);
              countSignature = signature;
            }
          }
        }
      } else if (indicator) removeIndicator();
      if (current.showText) {
        if (!liveText) {
          liveText = document.createElement("span");
          liveText.className = `${prefix}-status-text`;
          part(liveText, "text");
          root.insertBefore(liveText, source);
          textSignature = "";
        }
        const signature = JSON.stringify(current.body);
        if (signature !== textSignature) {
          owned(liveText, "destroy");
          liveText.replaceChildren(
            current.body.kind === "content"
              ? makePrepared(textHTML, true)
              : document.createTextNode(ordinaryText(current.body)),
          );
          owned(liveText, "mount");
          textSignature = signature;
        }
      } else if (liveText) {
        owned(liveText, "destroy");
        liveText.remove();
        liveText = undefined;
        textSignature = "";
      }
    };
    const finish = () => {
      stopMotion();
      phase = "";
      visible = !resolve(c, context).hidden;
      paint();
    };
    const scheduleMotion = (next: string, wait = 1000) => {
      stopMotion();
      phase = next;
      deadline = performance.now() + wait;
      timer = setTimeout(() => {
        timer = undefined;
        deadline = 0;
        if (!owner.signal.aborted) {
          try {
            transact(finish);
          } catch (error) {
            context.report(error);
          }
        }
      }, wait);
      raf = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (!owner.signal.aborted) {
            try {
              transact(() => paint());
            } catch (error) {
              context.report(error);
            }
          }
        });
      });
    };
    root.addEventListener(
      "animationend",
      (event) => {
        if (event.target === indicator && phase) {
          try {
            transact(finish);
          } catch (error) {
            context.report(error);
          }
        }
      },
      { signal: owner.signal },
    );
    const saveDigits = (): JSONValue[] =>
      [...digits]
        .sort(([a], [b]) => b - a)
        .map(([key, d]) => ({
          key,
          value: String(d.value),
          count: String(d.count),
          next: String(d.next),
          nextCount: String(d.nextCount),
          fallbackValue: String(d.fallbackValue),
          fallbackCount: String(d.fallbackCount),
          char: d.node.dataset.antgoBadgeChar ?? "",
          html: d.node.innerHTML,
          shift: d.node.dataset.antgoBadgeShift ?? "0",
          stationary: d.node.dataset.antgoBadgeStatic ?? "true",
          remaining: d.timer === undefined ? null : Math.max(0, d.deadline - performance.now()),
        }));
    const restoreDigits = (saved: JSONValue) => {
      if (!Array.isArray(saved)) throw Error("badge: invalid digits snapshot");
      for (const d of digits.values()) clearDigit(d);
      digits.clear();
      if (!saved.length) return;
      if (indicator?.tagName !== "SUP") throw Error("badge: missing digits holder");
      const bdi = document.createElement("bdi");
      for (const item of saved) {
        if (
          !isRecord(item) ||
          typeof item.key !== "number" ||
          !Number.isSafeInteger(item.key) ||
          item.key < 1 ||
          typeof item.value !== "string" ||
          typeof item.next !== "string" ||
          typeof item.count !== "string" ||
          typeof item.nextCount !== "string" ||
          typeof item.fallbackValue !== "string" ||
          typeof item.fallbackCount !== "string" ||
          typeof item.html !== "string" ||
          typeof item.char !== "string" ||
          typeof item.shift !== "string" ||
          typeof item.stationary !== "string" ||
          !["true", "false"].includes(item.stationary) ||
          !Number.isInteger(Number(item.shift)) ||
          Math.abs(Number(item.shift)) > 9
        )
          throw Error("badge: invalid digit snapshot");
        const node = document.createElement("span");
        node.className = `${c.scrollPrefix}-only`;
        node.dataset.antgoReset = "false";
        node.dataset.antgoBadgeDigit = root.id;
        node.dataset.antgoBadgeChar = item.char;
        node.dataset.antgoBadgeShift = item.shift;
        node.dataset.antgoBadgeStatic = item.stationary;
        node.append(makePrepared(item.html));
        const d: Digit = {
          node,
          value: Number(item.value),
          count: Number(item.count),
          next: Number(item.next),
          nextCount: Number(item.nextCount),
          fallbackValue: Number(item.fallbackValue),
          fallbackCount: Number(item.fallbackCount),
          deadline: 0,
        };
        if (
          [d.value, d.next, d.fallbackValue].some(
            (n) => !Number.isNaN(n) && (!Number.isInteger(n) || n < 0 || n > 9),
          ) ||
          !Number.isFinite(d.count) ||
          !Number.isFinite(d.nextCount) ||
          !Number.isFinite(d.fallbackCount)
        )
          throw Error("badge: invalid digit values");
        digitEvents(d);
        if (item.remaining !== null) {
          if (
            typeof item.remaining !== "number" ||
            !Number.isFinite(item.remaining) ||
            item.remaining < 0 ||
            item.remaining > 1000
          )
            throw Error("badge: invalid digit deadline");
          scheduleFallback(d, item.remaining, false);
        }
        if (digits.has(item.key)) throw Error("badge: duplicate digit key");
        digits.set(item.key, d);
        bdi.append(node);
      }
      indicator.replaceChildren(bdi);
    };
    const snapshot = (): JSONValue => ({
      cache: cache as unknown as JSONValue,
      visible,
      phase,
      remaining: timer === undefined ? null : Math.max(0, deadline - performance.now()),
      customHTML,
      customStyle,
      textHTML,
      digits: saveDigits(),
    });
    const loadSnapshot = (saved: JSONValue, controlled = true) => {
      if (
        !isRecord(saved) ||
        !isRecord(saved.cache) ||
        typeof saved.visible !== "boolean" ||
        typeof saved.phase !== "string" ||
        !["", "enter", "leave"].includes(saved.phase) ||
        typeof saved.customHTML !== "string" ||
        typeof saved.textHTML !== "string"
      )
        throw Error("badge: invalid visual snapshot");
      const old = saved.cache as unknown as typeof cache;
      valid(old.original);
      valid(old.display);
      if (typeof old.dot !== "boolean") throw Error("badge: invalid cache");
      current = resolve(c, context);
      if (controlled && !current.hidden) {
        visible = true;
        phase = "";
        stopMotion();
        if (
          saved.visible &&
          saved.phase === "enter" &&
          JSON.stringify(current.display) === JSON.stringify(old.display) &&
          typeof saved.remaining === "number"
        )
          scheduleMotion("enter", saved.remaining);
      } else {
        cache = old;
        visible = saved.visible;
        phase = saved.phase;
        if (current.hidden) {
          customHTML = saved.customHTML;
          textHTML = saved.textHTML;
          if (
            !isRecord(saved.customStyle) ||
            Object.values(saved.customStyle).some((v) => typeof v !== "string")
          )
            throw Error("badge: invalid cached original style");
          customStyle = { ...saved.customStyle } as Record<string, string>;
          if (old.original.kind === "content") {
            const states = c.semantics.map((s) => ({
              key: s.key,
              classNames: {},
              styles: [
                {
                  part: "custom",
                  properties: {
                    ...(s.styles.find((p) => p.part === "custom")?.properties ?? {}),
                    ...customStyle,
                  },
                },
              ],
            }));
            const css = semanticCSS(root.id, states, parts, { ownedParts: true });
            releaseCacheStyle?.();
            releaseCacheStyle = ownSemanticStyle(root, css, "motion", "badge-count");
            cacheCSS = css;
          }
        }
        makePrepared(customHTML);
        makePrepared(textHTML);
        if (saved.remaining !== null) {
          if (
            typeof saved.remaining !== "number" ||
            !Number.isFinite(saved.remaining) ||
            saved.remaining < 0 ||
            saved.remaining > 1000
          )
            throw Error("badge: invalid deadline");
          scheduleMotion(phase, saved.remaining);
        }
      }
      if (current.hidden && visible && phase === "") {
        if (
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion === false
        )
          visible = false;
        else scheduleMotion("leave");
      }
      countSignature = "";
      paint(false);
      if (
        JSON.stringify(old.display) === JSON.stringify(cache.display) &&
        visible &&
        saved.visible &&
        saved.digits !== undefined
      )
        restoreDigits(saved.digits);
    };
    const transact = (change: () => void) => {
      if (busy || owner.signal.aborted) return;
      busy = true;
      const focus = captureFocus(),
        undo = checkpointDOM(root, () => restoreFocus(focus)),
        native = context.checkpointNative(),
        models = context.models.snapshot(),
        order = context.themes.styleOrder();
      const snapshots = context.captureTree(root),
        regions = context.checkpointRegions(root),
        saved = snapshot(),
        oldCurrent = current,
        oldIndicator = indicator,
        oldText = liveText,
        oldDigits = [...digits]
          .sort(([a], [b]) => b - a)
          .map(([key, d]) => ({
            key,
            d,
            value: d.value,
            count: d.count,
            next: d.next,
            nextCount: d.nextCount,
            fallbackValue: d.fallbackValue,
            fallbackCount: d.fallbackCount,
            remaining: d.timer === undefined ? null : Math.max(0, d.deadline - performance.now()),
          })),
        oldCountSignature = countSignature,
        oldTextSignature = textSignature,
        oldCacheCSS = cacheCSS;
      const batch = context.models.batch(),
        publication = context.events.publication();
      try {
        change();
        batch.commit();
      } catch (error) {
        const errors = [error];
        const attempt = (action: () => void) => {
          try {
            action();
          } catch (e) {
            errors.push(e);
          }
        };
        if (indicator !== oldIndicator) attempt(() => owned(indicator, "destroy"));
        if (liveText !== oldText) attempt(() => owned(liveText, "destroy"));
        attempt(() => context.models.restore(models));
        attempt(regions);
        attempt(undo);
        indicator = oldIndicator;
        liveText = oldText;
        for (const d of digits.values()) clearDigit(d);
        digits.clear();
        for (const item of oldDigits) {
          const d = item.d;
          clearDigit(d);
          Object.assign(d, {
            value: item.value,
            count: item.count,
            next: item.next,
            nextCount: item.nextCount,
            fallbackValue: item.fallbackValue,
            fallbackCount: item.fallbackCount,
          });
          if (item.remaining !== null) scheduleFallback(d, item.remaining, false);
          digits.set(item.key, d);
        }
        countSignature = oldCountSignature;
        textSignature = oldTextSignature;
        if (isRecord(saved) && isRecord(saved.cache)) {
          cache = saved.cache as unknown as typeof cache;
          visible = saved.visible as boolean;
          phase = saved.phase as string;
          stopMotion();
          if (phase && typeof saved.remaining === "number") scheduleMotion(phase, saved.remaining);
          current = oldCurrent;
        }
        for (const node of [oldIndicator, oldText]) {
          attempt(() => owned(node, "mount"));
          if (node) attempt(() => context.restoreTree(node, snapshots));
        }
        attempt(() => {
          releaseCacheStyle?.();
          releaseCacheStyle = undefined;
          cacheCSS = "";
          if (oldCacheCSS) {
            releaseCacheStyle = ownSemanticStyle(root, oldCacheCSS, "motion", "badge-count");
            cacheCSS = oldCacheCSS;
          }
        });
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(native);
        if (errors.length > 1)
          throw new AggregateError(errors, "badge: update and rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
    };
    const updateNow = () => {
      if (!ready || busy || owner.signal.aborted) return;
      transact(() => {
        const next = resolve(c, context),
          wasHidden = current.hidden;
        const motion =
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
        if (next.hidden !== wasHidden) {
          if (!motion || next.status) {
            stopMotion();
            phase = "";
            visible = !next.hidden;
          } else {
            visible = true;
            scheduleMotion(next.hidden ? "leave" : "enter");
          }
        }
        paint();
      });
    };
    owner.cleanup(context.models.subscribe(updateNow));
    owner.cleanup(() => {
      const token = crypto.randomUUID();
      root.dataset.antgoBadgeCache = token;
      retired.set(root, { token, data: snapshot() });
    });
    // SSR already owns the initial digit nodes. Adopt their right-side keys.
    if (indicator && c.count.kind !== "content") {
      const nodes = [
          ...indicator.querySelectorAll<HTMLElement>(":scope > bdi > [data-antgo-badge-digit]"),
        ],
        chars = Array.from(text(cache.display));
      nodes.forEach((node, i) => {
        const char = chars[i] ?? "",
          n = Number(char),
          count = Math.abs(Number(scalar(cache.display)));
        const d: Digit = {
          node,
          value: n,
          count,
          next: n,
          nextCount: count,
          fallbackValue: n,
          fallbackCount: count,
          deadline: 0,
        };
        digits.set(chars.length - i, d);
        node.dataset.antgoBadgeChar = char;
        digitEvents(d);
        scheduleFallback(d);
      });
    }
    countSignature = JSON.stringify(cache.display);
    paint(false);
    const previous = retired.get(root);
    if (previous && root.dataset.antgoBadgeCache === previous.token) loadSnapshot(previous.data);
    return {
      update: updateNow,
      snapshot,
      afterMount: () => {
        ready = true;
        updateNow();
      },
      restore: (saved) => {
        loadSnapshot(saved);
      },
      restoreOwned: (saved: Map<string, InstanceSnapshot>) => {
        for (const node of [indicator, liveText]) if (node) context.restoreTree(node, saved);
      },
    };
  });

export const project = projectOwnedStyle;
