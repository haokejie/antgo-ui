import scrollIntoView from "scroll-into-view-if-needed";
import { type JSONValue, parseAnchorConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  resolveContainerTarget,
  validateContainerTarget,
} from "../../internal/browser/shared/container-target";
import { createCSSTransitions } from "../../internal/browser/shared/css-transitions";
import { domSnapshot } from "../../internal/browser/shared/dom-events";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { equalJSON } from "../../internal/browser/shared/json";
import { queryLogical } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  createScrollRun,
  getScroll,
  type ScrollRunState,
} from "../../internal/browser/shared/scroll";
import {
  type CSSDeclaration,
  prepareSemanticStyle,
} from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/anchorstyles/rules.json";
import { currentAnchor, offsetTop, targetID } from "./geometry";
import { type LinkData, readLink, registerControl } from "./link-client";

const parts = ["root", "item", "itemTitle", "indicator"];
const transitions = createCSSTransitions(["top", "left", "width", "height"]);
const projected = new WeakMap<HTMLElement, JSONValue>();
type Geometry = Record<"top" | "left" | "width" | "height", string>;

function read(root: HTMLElement, context: ComponentContext) {
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoAnchorKind !== "root" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static"
  )
    throw Error("anchor: invalid root");
  const config = parseAnchorConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = root.dataset.antgoPrefix;
  if (!prefix || config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("anchor: invalid root declaration");
  validateContainerTarget(config.target);
  validateContainerTarget(
    context.themes.graph.require(root.dataset.antgoTheme ?? "").settings.targetContainer,
  );
  if (config.getCurrentAnchor) validateExpression(config.getCurrentAnchor, false);
  const content = [...root.children].find(
    (node) => node instanceof HTMLDivElement && node.dataset.antgoAnchorContent === root.id,
  );
  const ink = content?.firstElementChild;
  if (
    !(content instanceof HTMLDivElement) ||
    !(ink instanceof HTMLSpanElement) ||
    ink.dataset.antgoSemanticPart !== "indicator" ||
    ink.dataset.antgoSemanticPartOwner !== root.id
  )
    throw Error("anchor: missing content or indicator");
  return { config, prefix, content, ink };
}
export function validate(root: HTMLElement, context: ComponentContext): void {
  const { config } = read(root, context);
  prepareSemanticStyle(root.id, config.semantics, parts, { ownedParts: true, ownerWeight: 4 });
}
export function project(
  root: HTMLElement,
  raw: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (!preserve) return;
  if (!isRecord(raw) || typeof raw.zeroRuntime !== "boolean")
    throw Error("anchor: invalid preserved style mode");
  root.dataset.antgoAnchorZeroPreserved = String(raw.zeroRuntime);
  projected.set(root, raw);
}

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, prefix, ink } = read(root, context);
    const plan = (geometry: Geometry | null, extra: Record<string, string> = {}) => {
      if (!geometry)
        return prepareSemanticStyle(root.id, config.semantics, parts, {
          ownedParts: true,
          ownerWeight: 4,
        });
      const style = config.semantics[0]?.styles.find((style) => style.part === "indicator");
      if (!style) throw Error("anchor: missing indicator style plan");
      const declarations: CSSDeclaration[] = (
        style.order ?? Object.keys(style.properties).sort()
      ).map((name) => [name, style.properties[name] as string, ""]);
      for (const [name, value] of Object.entries({ ...geometry, ...extra }))
        declarations.push([name, value, ""]);
      const probe = document.createElement("span").style;
      for (const declaration of declarations) probe.setProperty(...declaration);
      const order = Array.from({ length: probe.length }, (_, index) => probe.item(index));
      return prepareSemanticStyle(
        root.id,
        config.semantics,
        parts,
        { ownedParts: true, ownerWeight: 4 },
        new Map([["static", new Map([["indicator", { order, declarations }]])]]),
      );
    };
    const style = plan(null).own(root);
    owner.cleanup(() => style.dispose());
    owner.cleanup(() => transitions.clear(ink));
    const preserved = root.dataset.antgoAnchorZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("anchor: invalid style mode");
    let zero =
      preserved === undefined
        ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective
            .zeroRuntime ?? false)
        : preserved === "true";
    delete root.dataset.antgoAnchorZeroPreserved;
    let hash = config.hashClass,
      active: string | null = null,
      rawActive: string | null = null,
      geometry: Geometry | null = null,
      initialized = false;
    let restoring = projected.has(root);
    projected.delete(root);
    let registered = new Map<HTMLDivElement, LinkData>(),
      links: string[] = [],
      offsets: Record<string, number> = Object.create(null);
    let run: ReturnType<typeof createScrollRun> | undefined;
    const targetSpec = () =>
      config.target ??
      context.themes.graph.require(root.dataset.antgoTheme ?? "").settings.targetContainer;
    const target = () => resolveContainerTarget(targetSpec());
    const cancel = () => {
      run?.cancel();
      run = undefined;
    };
    owner.cleanup(cancel);
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (hash && !config.callerClass.split(/[\t\n\r\f ]+/).includes(hash))
          context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!zero)
        activateStructuralStyle(
          "anchor",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
        );
    };
    const measureInk = () => {
      const link = root.querySelector<HTMLElement>(`.${CSS.escape(`${prefix}-link-title-active`)}`);
      if (!link) return;
      const horizontal = config.direction === "horizontal";
      geometry = {
        top: horizontal ? "" : `${link.offsetTop + link.clientHeight / 2}px`,
        height: horizontal ? "" : `${link.clientHeight}px`,
        left: horizontal ? `${link.offsetLeft}px` : "",
        width: horizontal ? `${link.clientWidth}px` : "",
      };
      transitions.change(ink, () => style.write(plan(geometry)));
      if (horizontal) scrollIntoView(link, { scrollMode: "if-needed", block: "nearest" });
    };
    const paint = () => {
      for (const link of registered.values()) {
        const selected = active === link.config.href;
        context.themes.componentClass(link.root, `${link.config.prefix}-link-active`, selected);
        context.themes.componentClass(
          link.title,
          `${link.config.prefix}-link-title-active`,
          selected,
        );
      }
      context.themes.componentClass(ink, `${prefix}-ink-visible`, Boolean(active));
    };
    const activate = (href: string, force = false, emit = true) => {
      rawActive = href;
      const next = config.getCurrentAnchor
        ? evaluateExpression(config.getCurrentAnchor, { value: href })
        : href;
      if (typeof next !== "string") throw Error("anchor: GetCurrentAnchor must return a string");
      const same = next === active;
      if (same && !force) return;
      if (!same) {
        active = next;
        paint();
        measureInk();
      }
      if (emit && config.onChange)
        context.events.emit(root, "anchor.change", config.onChange, href);
    };
    const handleScroll = () => {
      if (run) return;
      const container = target(),
        sections = links.flatMap((href) => {
          const id = targetID(href),
            node = id ? root.ownerDocument.getElementById(id) : null;
          if (!node) return [];
          return [
            {
              href,
              top: offsetTop(node, container),
              ...(Object.hasOwn(offsets, href) ? { offset: offsets[href] } : {}),
            },
          ];
        });
      activate(
        currentAnchor(sections, config.targetOffset ?? config.offsetTop ?? 0, config.bounds),
      );
    };
    const start = (recipe: ScrollRunState) => {
      run = createScrollRun({
        target: target(),
        ...recipe,
        signal: owner.signal,
        onFinish: () => {
          run = undefined;
        },
        onError: (error) => {
          run = undefined;
          context.report(error);
        },
      });
    };
    owner.cleanup(
      registerControl(root, (link, event) => {
        if (config.clickOptions.preventDefault) event.preventDefault();
        if (config.clickOptions.stopPropagation) event.stopPropagation();
        if (config.onClick)
          context.events.emit(root, "anchor.click", config.onClick, {
            event: domSnapshot(link.title, event),
            href: link.config.href,
            title: link.config.title as unknown as JSONValue,
            titleID: link.title.id,
          });
        const previous = rawActive,
          href = link.config.href;
        activate(href, previous !== href);
        const id = targetID(href),
          element = id ? root.ownerDocument.getElementById(id) : null;
        if (!element) return;
        if (run) {
          if (previous === href) return;
          cancel();
        }
        const container = target(),
          from = getScroll(container),
          to =
            from +
            offsetTop(element, container) -
            (link.config.targetOffset ?? config.targetOffset ?? config.offsetTop ?? 0);
        start({
          from,
          to,
          start: Date.now(),
          duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450,
        });
      }),
    );
    const scan = () => {
      const nodes = queryLogical<HTMLElement>(root, '[data-antgo-anchor-kind="link"]').filter(
        (node) => node.dataset.antgoAnchorOwner === root.id,
      );
      const fresh = nodes
          .map(readLink)
          .sort((left, right) =>
            left.root.contains(right.root) ? 1 : right.root.contains(left.root) ? -1 : 0,
          ),
        next = new Map(fresh.map((link) => [link.root, link]));
      let changed = false;
      for (const [node, link] of registered)
        if (!next.has(node)) {
          links = links.filter((href) => href !== link.config.href);
          delete offsets[link.config.href];
          changed = true;
        }
      for (const link of fresh)
        if (!registered.has(link.root)) {
          if (!links.includes(link.config.href)) links.push(link.config.href);
          if (link.config.targetOffset !== undefined)
            offsets[link.config.href] = link.config.targetOffset;
          changed = true;
        }
      registered = next;
      paint();
      return changed;
    };
    let container = target();
    const onScroll = () => {
      try {
        handleScroll();
      } catch (error) {
        context.report(error);
      }
    };
    container?.addEventListener("scroll", onScroll, { signal: owner.signal });
    const syncTarget = () => {
      const next = target();
      if (next === container) return false;
      // A scroll run owns the old container until its last frame. Detach it
      // before the replacement starts reporting its own scroll position.
      cancel();
      container?.removeEventListener("scroll", onScroll);
      container = next;
      container?.addEventListener("scroll", onScroll, { signal: owner.signal });
      return true;
    };
    const afterMount = () => {
      const replaced = syncTarget();
      const changed = scan();
      if (restoring) return;
      if (!initialized) {
        initialized = true;
        activate("");
        handleScroll();
      } else if (changed || replaced) {
        handleScroll();
        measureInk();
      }
    };
    const registrations = () =>
      [...registered.values()].map((link) => ({
        id: link.root.id,
        href: link.config.href,
        ...(link.config.targetOffset === undefined ? {} : { offset: link.config.targetOffset }),
      }));
    const snapshot = () => ({
      kind: "root",
      zeroRuntime: zero,
      direction: config.direction,
      active,
      rawActive,
      links: [...links],
      offsets: { ...offsets },
      registrations: registrations(),
      geometry,
      target: targetSpec() ?? null,
      run: run?.snapshot() ?? null,
      transitions: transitions.capture(ink),
    });
    const restore = (raw: unknown) => {
      if (
        !isRecord(raw) ||
        raw.kind !== "root" ||
        typeof raw.zeroRuntime !== "boolean" ||
        !["vertical", "horizontal"].includes(String(raw.direction)) ||
        !(raw.active === null || typeof raw.active === "string") ||
        !(raw.rawActive === null || typeof raw.rawActive === "string") ||
        !Array.isArray(raw.links) ||
        raw.links.some((link) => typeof link !== "string") ||
        !isRecord(raw.offsets) ||
        Object.values(raw.offsets).some(
          (offset) => typeof offset !== "number" || !Number.isFinite(offset),
        ) ||
        !Array.isArray(raw.registrations) ||
        raw.registrations.some(
          (entry) =>
            !isRecord(entry) ||
            typeof entry.id !== "string" ||
            typeof entry.href !== "string" ||
            (entry.offset !== undefined &&
              (typeof entry.offset !== "number" || !Number.isFinite(entry.offset))),
        ) ||
        !(raw.geometry === null || isRecord(raw.geometry))
      )
        throw Error("anchor: invalid snapshot");
      const savedTransitions = transitions.validate(raw.transitions);
      zero = raw.zeroRuntime;
      theme();
      cancel();
      // The incoming registration list determines which hrefs still exist.
      const available = new Set([...registered.values()].map((link) => link.config.href));
      links = [
        ...(raw.links as string[]).filter((href) => available.has(href)),
        ...links.filter((href) => !(raw.links as string[]).includes(href)),
      ];
      const incoming = registrations();
      for (const href of available) {
        const old = raw.registrations.filter((entry) => isRecord(entry) && entry.href === href),
          fresh = incoming.filter((entry) => entry.href === href);
        if (
          old.length === fresh.length &&
          old.every((entry) => isRecord(entry) && fresh.some((next) => equalJSON(entry, next)))
        ) {
          if (Object.hasOwn(raw.offsets, href)) offsets[href] = raw.offsets[href] as number;
          else delete offsets[href];
          if (!(raw.links as string[]).includes(href))
            links = links.filter((link) => link !== href);
        }
      }
      rawActive = raw.rawActive;
      active = raw.active;
      paint();
      if (rawActive !== null) activate(rawActive, false, false);
      else paint();
      if (raw.geometry !== null && raw.direction === config.direction) {
        const saved = {} as Geometry;
        for (const name of ["top", "left", "width", "height"] as const) {
          if (typeof raw.geometry[name] !== "string") throw Error("anchor: invalid saved geometry");
          saved[name] = raw.geometry[name] as string;
        }
        geometry = saved;
        transitions.restore(
          ink,
          savedTransitions,
          (values) => style.write(plan(geometry, values)),
          geometry,
        );
      }
      if (raw.run !== null) {
        const savedRun = raw.run;
        if (
          !isRecord(savedRun) ||
          ["from", "to", "start", "duration"].some(
            (name) => typeof savedRun[name] !== "number" || !Number.isFinite(savedRun[name]),
          )
        )
          throw Error("anchor: invalid scroll run snapshot");
        if (equalJSON(raw.target, targetSpec() ?? null))
          start({
            from: savedRun.from as number,
            to: savedRun.to as number,
            start: savedRun.start as number,
            duration: savedRun.duration as number,
          });
      }
      restoring = false;
      initialized = true;
      handleScroll();
      measureInk();
    };
    theme();
    const update = () => {
      theme();
      if (syncTarget()) handleScroll();
    };
    context.themes.observe(root, update, { signal: owner.signal, tokens: ["motion"] });
    context.events.devWarning(root, config.warnings);
    return {
      update,
      afterMount,
      snapshot,
      restore,
      native: { snapshot, restore, change: (action) => transitions.change(ink, action) },
    };
  });
