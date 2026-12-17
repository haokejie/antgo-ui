import {
  type JSONValue,
  type ProgressParameters,
  parseProgressConfig,
  parseProgressIndicatorConfig,
  parseProgressParameters,
  type SemanticState,
} from "../../internal/browser/generated/protocol";
import * as rules from "../../internal/browser/generated/theme.mjs";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import {
  componentPrefix,
  configuration,
  validPrefix,
} from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { queryLogical } from "../../internal/browser/shared/logical-tree";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
  semanticCSS,
  semanticStyleID,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { cssValue } from "../../internal/browser/theme/css";
import structural from "../../internal/schema/progressstyles/rules.json";
import { observeProgressParent, type ProgressParentFrame, readProgressParameters } from "./parent";

type Path = {
  kind: string;
  active?: boolean;
  gradient?: boolean;
  opacity: number;
  style: Record<string, string>;
};
type Layout = {
  percent: number;
  success: number;
  aria: number;
  status: string;
  suffixes: string[];
  infoClasses: string[];
  icon: string;
  tooltip: boolean;
  bodyClass: string;
  circleGradient: boolean;
  conic: string;
  linear: string;
  radius: string;
  strokeWidth: string;
  cap: string;
  styles: Record<string, Record<string, string>>;
  paths: Path[];
};
const parts = ["root", "body", "rail", "track", "indicator"];
const emptySemanticCSS = "/* progress semantics */";
function calculate(p: ProgressParameters): Layout {
  const f: unknown = Reflect.get(rules, "progressLayout");
  if (typeof f !== "function") throw Error("progress: missing trusted layout rule");
  const v: unknown = f(p);
  if (!isRecord(v) || !Array.isArray(v.paths) || !isRecord(v.styles) || !Number.isFinite(v.aria))
    throw Error("progress: invalid trusted layout");
  return v as Layout;
}
function read(root: HTMLElement, context: ComponentContext) {
  const c = parseProgressConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  configuration({ iconPrefixCls: c.iconPrefix });
  if (
    !(root instanceof HTMLDivElement) ||
    !validPrefix(prefix) ||
    c.semantics.length !== 1 ||
    c.semantics[0]?.key !== "static" ||
    root.dataset.antgoReset !== "false"
  )
    throw Error("progress: invalid root");
  const p = c.parameters;
  if (
    !["line", "circle", "dashboard"].includes(p.type) ||
    !["", "normal", "active", "exception", "success"].includes(p.status) ||
    !["round", "butt", "square"].includes(p.linecap) ||
    p.stepsCount < 0 ||
    !Number.isFinite(p.percent) ||
    !Number.isFinite(p.successPercent)
  )
    throw Error("progress: invalid parameters");
  const id = `antgo-progress-${sha256(new TextEncoder().encode(root.id))}`;
  if (c.gradientId !== id) throw Error("progress: invalid gradient identity");
  let parentFrame: ProgressParentFrame | undefined;
  const value = () => {
    const next = readProgressParameters(root, context, c);
    parentFrame = next.parent;
    return next.parameters;
  };
  geometry(root.id, calculate(value()), undefined);
  validateDOMEvents(c.events);
  for (const html of Object.values(c.icons)) {
    const template = document.createElement("template");
    template.innerHTML = html;
    validatePreparedContent(template.content);
  }
  return {
    c,
    prefix,
    value,
    parent: () => parentFrame,
    css: semanticCSS(root.id, c.semantics, parts, { ownedParts: true }),
  };
}
// Match rc-progress's indexed circle paths. Added steps start at their own
// geometry. Removed steps have no target. Size, rotation and content are current.
function transitionStart(previous: ProgressParameters, next: Layout): Layout | undefined {
  const before = calculate(previous);
  if (
    before.tooltip !== next.tooltip ||
    before.circleGradient !== next.circleGradient ||
    before.paths[0]?.kind !== next.paths[0]?.kind
  )
    return;
  if (before.paths.length !== next.paths.length && next.paths[0]?.kind !== "circle-step") return;

  let changed = false;
  function startStyle(from: Record<string, string>, to: Record<string, string>) {
    const style = { ...to };
    for (const property of ["stroke-dashoffset", "stroke-dasharray", "stroke"]) {
      const value = from[property];
      if (value !== to[property]) {
        changed = true;
        if (value === undefined) delete style[property];
        else style[property] = value;
      }
    }
    style.transition = "none";
    return style;
  }
  const styles = { ...next.styles };
  if (before.styles.rail && styles.rail) styles.rail = startStyle(before.styles.rail, styles.rail);
  const paths = next.paths.map((path, i) => {
    const old = before.paths[i];
    return old && old.kind === path.kind
      ? { ...path, style: startStyle(old.style, path.style) }
      : path;
  });
  if (changed) return { ...next, styles, paths };
}
const caption = (root: HTMLElement) => root.dataset.antgoProgressKind === "indicator";
function indicatorSemantic(span: HTMLElement, state: SemanticState): void {
  const semantics: SemanticState = {
      key: "static",
      classNames: {},
      styles: state.styles
        .filter((style) => style.part === "indicator")
        .map((style) => ({ ...style, part: "root" })),
    },
    css = semanticCSS(span.id, [semantics], ["root"]) || emptySemanticCSS,
    existing = document.getElementById(semanticStyleID(span.id)),
    current = existing instanceof HTMLStyleElement ? (existing.textContent ?? "") : css,
    style = ownMutableStyle(span, "", current, "component");
  span.dataset.antgoProps = JSON.stringify({ semantics: [semantics] });
  style.write(css);
  style.dispose();
}
function formatContent(
  span: HTMLElement,
  formatted: NonNullable<ProgressParentFrame["format"]>,
  context: ComponentContext,
  mount: boolean,
): void {
  const node = formatted.node,
    connected = node.isConnected;
  if (span.childNodes.length !== 1 || span.firstChild !== node) {
    for (const child of [...span.childNodes])
      if (child !== node && child instanceof HTMLElement) context.destroyOwned(child);
    span.replaceChildren(node);
  }
  if (
    mount &&
    !connected &&
    node.isConnected &&
    node instanceof HTMLElement &&
    (node.matches("[data-antgo-component]") || node.querySelector("[data-antgo-component]"))
  )
    context.mountOwned(node);
  if (formatted.title === undefined) span.removeAttribute("title");
  else span.title = formatted.title;
  delete span.dataset.antgoProgressIcon;
}
function captionCSS(root: HTMLElement): string {
  const c = parseProgressIndicatorConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLSpanElement) ||
    !root.id ||
    !root.dataset.antgoProgressIndicator ||
    root.id !== `${root.dataset.antgoProgressIndicator}-indicator` ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoReset !== "false" ||
    c.semantics.length !== 1 ||
    c.semantics[0]?.key !== "static"
  )
    throw Error("progress: invalid indicator owner");
  return semanticCSS(root.id, c.semantics, ["root"]);
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  if (caption(root)) captionCSS(root);
  else read(root, context);
};
// Tooltip indicators are prepared off-DOM. Adopt the one owned Format host
// before collecting children, so opening a tooltip never clones live Go nodes.
export const initialize = (root: HTMLElement, context: ComponentContext): void => {
  if (!caption(root)) return;
  const parent = document.getElementById(root.dataset.antgoProgressIndicator ?? "");
  if (!(parent instanceof HTMLElement)) throw Error("progress: missing indicator parent");
  const prepared = read(parent, context),
    frame = prepared.parent();
  if (frame?.semantics) indicatorSemantic(root, frame.semantics);
  if (frame?.format) formatContent(root, frame.format, context, false);
};
const selector = (id: string, piece: string) =>
  `[data-antgo-progress-owner="${quote(id)}"][data-antgo-progress-owner="${quote(id)}"][data-antgo-progress-piece="${piece}"]`;
function geometry(id: string, l: Layout, duration: string | undefined) {
  const styles = { ...l.styles };
  l.paths.forEach((path, i) => {
    styles[`path${i}`] = { ...path.style };
  });
  if (l.circleGradient) {
    styles.linear = { width: "100%", height: "100%", background: l.linear };
    styles.conic = { width: "100%", height: "100%", background: l.conic };
  }
  let out = "";
  for (const name of Object.keys(styles).sort()) {
    out += `${selector(id, name)}{`;
    for (const property of Object.keys(styles[name] ?? {}).sort()) {
      validateCSSProperty(property);
      const value = cssValue(styles[name]?.[property] ?? "");
      if (value) out += `${property}:${value};`;
    }
    out += "}";
  }
  if (duration)
    l.paths.forEach((path, i) => {
      if (path.kind !== "step")
        out += `${selector(id, `path${i}`)}[data-antgo-progress-owner="${quote(id)}"][data-antgo-progress-owner="${quote(id)}"]{transition-duration:${duration};}`;
    });
  return out || "/* progress layout */";
}
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    if (caption(root)) {
      owner.cleanup(ownSemanticStyle(root, captionCSS(root)));
      return { update: () => {}, snapshot: () => null, restore: () => {} };
    }
    const { c, prefix, value, parent, css } = read(root, context);
    register({ component: "progress", rules: structural.component, iconPrefix: c.iconPrefix });
    const semanticStyle = ownMutableStyle(root, "", css || emptySemanticCSS, "component");
    owner.cleanup(semanticStyle.dispose);
    const layoutStyle = ownMutableStyle(
      root,
      "progress-layout",
      geometry(root.id, calculate(value()), undefined),
    );
    owner.cleanup(layoutStyle.dispose);
    mountDOMEvents(root, c.events, context, owner.signal);
    context.events.devWarning(root, c.warnings);
    let ready = false,
      lastTime = 0,
      signature = "",
      previous: ProgressParameters | undefined,
      painted = value();
    let raf = 0;
    owner.cleanup(() => cancelAnimationFrame(raf));
    const paintLayout = (p: ProgressParameters, layout: Layout, duration: string) => {
      cancelAnimationFrame(raf);
      const from = previous;
      previous = undefined;
      const target = geometry(root.id, layout, duration);
      if (from && from.type !== "line" && p.type !== "line" && duration !== "0s, 0s") {
        const start = transitionStart(from, layout);
        if (start) {
          layoutStyle.write(geometry(root.id, start, undefined));
          raf = requestAnimationFrame(() => {
            raf = requestAnimationFrame(() => {
              raf = 0;
              try {
                layoutStyle.write(target);
              } catch (e) {
                context.report(e);
              }
            });
          });
          return;
        }
      }
      layoutStyle.write(target);
    };
    let selected = c.semantics[0];
    if (!selected) throw Error("progress: missing semantics");
    const locate = (piece: string) =>
      [...root.querySelectorAll<HTMLElement | SVGElement>("[data-antgo-progress-piece]")].filter(
        (n) => n.dataset.antgoProgressOwner === root.id && n.dataset.antgoProgressPiece === piece,
      );
    const source = () => {
      const node = document.getElementById(`${root.id}-tooltip`);
      return node instanceof HTMLTemplateElement && root.contains(node) ? node : undefined;
    };
    const indicators = () => {
      const found = queryLogical<HTMLElement>(root, "[data-antgo-progress-indicator]").filter(
        (n) => n.dataset.antgoProgressIndicator === root.id,
      );
      for (const n of source()?.content.querySelectorAll<HTMLElement>(
        "[data-antgo-progress-indicator]",
      ) ?? [])
        if (n.dataset.antgoProgressIndicator === root.id) found.push(n);
      const connected = found.filter((node) => node.isConnected);
      if (connected.length > 1) throw Error("progress: duplicate active indicator");
      return connected.length ? connected : found;
    };
    const info = (l: Layout) => {
      if (!painted.showInfo) return;
      const current = selected;
      if (!current) throw Error("progress: missing indicator semantics");
      const classes = [
        `${prefix}-indicator`,
        current.classNames.indicator ?? "",
        ...l.infoClasses.map((s) => `${prefix}-${s}`),
      ]
        .filter(Boolean)
        .join(" ");
      for (const span of indicators()) {
        span.className = classes;
        if (parent()?.semantics) indicatorSemantic(span, current);
        const formatted = parent()?.format;
        if (formatted) {
          formatContent(span, formatted, context, true);
          continue;
        }
        if (c.parameters.customFormat && c.formatTemplate === undefined) continue; // Real Go content is mounted once by its owner.
        let text = `${l.percent}%`;
        if (c.formatTemplate !== undefined)
          text = c.formatTemplate
            .replaceAll("{percent}", String(l.percent))
            .replaceAll("{successPercent}", String(l.success));
        if (l.icon && !c.parameters.customFormat) {
          const html = c.icons[l.icon];
          if (html === undefined) throw Error("progress: missing icon");
          if (span.dataset.antgoProgressIcon !== l.icon) {
            const t = document.createElement("template");
            t.innerHTML = html;
            for (const child of [...span.children]) context.destroyOwned(child);
            span.replaceChildren(t.content);
            span.dataset.antgoProgressIcon = l.icon;
          }
          span.removeAttribute("title");
        } else {
          for (const child of [...span.children]) context.destroyOwned(child);
          span.textContent = text;
          span.title = text;
          delete span.dataset.antgoProgressIcon;
        }
      }
    };
    // Segments are indexed in the native layout. Only append or remove the tail
    // so the browser interpolates the retained SVG paths from their live styles.
    const resizeSteps = (layout: Layout) => {
      const svg = root.querySelector<SVGSVGElement>(
        `svg[data-antgo-progress-svg="${CSS.escape(root.id)}"]`,
      );
      const first = svg?.firstElementChild;
      if (
        !svg ||
        !(first instanceof SVGCircleElement) ||
        first.dataset.antgoProgressPiece !== "path0"
      )
        throw Error("progress: missing step geometry");
      while (svg.childElementCount > layout.paths.length) svg.lastElementChild?.remove();
      while (svg.childElementCount < layout.paths.length) {
        const segment = first.cloneNode(false) as SVGCircleElement;
        segment.dataset.antgoProgressPiece = `path${svg.childElementCount}`;
        svg.append(segment);
      }
      return svg.children;
    };
    const apply = (p: ProgressParameters, duration: string) => {
      const l = calculate(p);
      const frame = parent();
      selected = frame?.semantics ?? c.semantics[0];
      if (!selected) throw Error("progress: missing current semantics");
      semanticStyle.write(
        semanticCSS(root.id, [selected], parts, { ownedParts: true }) || emptySemanticCSS,
      );
      paintLayout(p, l, duration);
      const classes = [
        prefix,
        ...l.suffixes.map((s) => `${prefix}-${s}`),
        frame?.baseClass ?? root.dataset.antgoProgressBase ?? "",
        selected.classNames.root ?? "",
        root.dataset.antgoStructuralHash ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      root.className = `${root.dataset.antgoCssVar ?? ""} ${classes}`.trim();
      root.dataset.antgoCssVarUser = classes;
      if (!c.ariaNowOverride) root.setAttribute("aria-valuenow", String(l.aria));
      const segments = c.stepCountBinding ? resizeSteps(l) : undefined;
      l.paths.forEach((path, i) => {
        const segment = segments?.item(i);
        if (segment) {
          segment.setAttribute("opacity", String(path.opacity));
          if (path.gradient) segment.setAttribute("stroke", `url(#${c.gradientId})`);
          else segment.removeAttribute("stroke");
          return;
        }
        for (const n of locate(`path${i}`)) {
          if (path.kind === "step")
            n.classList.toggle(`${prefix}-steps-item-active`, !!path.active);
          else n.setAttribute("opacity", String(path.opacity));
        }
      });
      painted = p;
      info(l);
    };
    let applying = false;
    const update = () => {
      if (!ready || applying) return;
      const next = value(),
        frame = parent(),
        key = JSON.stringify({
          parameters: next,
          semantics: frame?.semantics,
          baseClass: frame?.baseClass,
          content: frame?.key,
        });
      if (frame?.pending) {
        root.dataset.antgoProgressPending = "true";
        if (next.showInfo) info(calculate(painted));
        return;
      }
      delete root.dataset.antgoProgressPending;
      if (key === signature) return;
      const now = Date.now(),
        duration = lastTime && now - lastTime < 100 ? "0s, 0s" : ".3s, .3s, .3s, .06s";
      applying = true;
      try {
        apply(next, duration);
        lastTime = now;
        signature = key;
      } finally {
        applying = false;
      }
    };
    const sources = [
      c.binding,
      c.successBinding,
      c.stepCountBinding,
      c.stepGapBinding,
      c.gapDegreeBinding,
      c.gapPlacementBinding,
    ];
    owner.cleanup(
      context.models.subscribe((changes) => {
        if (
          !changes.size ||
          parent() ||
          sources.some((binding) => binding && changes.has(binding.model))
        )
          update();
      }),
    );
    owner.cleanup(observeProgressParent(root, update));
    return {
      update,
      snapshot: () => ({ painted: painted as unknown as JSONValue, lastTime }),
      restore: (saved, replacedRoot) => {
        if (!isRecord(saved) || typeof saved.lastTime !== "number")
          throw Error("progress: invalid snapshot");
        // Region replacement restores a snapshot after mount. A rollback on
        // the existing node must not replay the replacement animation.
        const prior = parseProgressParameters(saved.painted);
        previous = replacedRoot ? prior : undefined;
        lastTime = saved.lastTime;
        signature = "";
        update();
      },
      afterMount: () => {
        if (ready) return;
        ready = true;
        update();
      },
    };
  });

export const project = projectOwnedStyle;
