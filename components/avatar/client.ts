import {
  type AvatarConfig,
  type JSONValue,
  parseAvatarConfig,
  type ValueBinding,
} from "../../internal/browser/generated/protocol";
import * as trustedRules from "../../internal/browser/generated/theme.mjs";
import type {
  ComponentContext,
  InstanceSnapshot,
  Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  currentAvatarContext,
  validateAvatarContext,
  validateAvatarSize,
} from "../../internal/browser/shared/avatar-context";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { imageURL } from "../../internal/browser/shared/image-url";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import {
  observeScreens,
  points,
  validateBreakpoints,
  validateQueries,
} from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
  semanticCSS,
} from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/avatarstyles/rules.json";

type Mode = "image" | "element" | "icon" | "letter";
function modeFor(source: AvatarConfig["srcKind"], icon: boolean, exists: boolean): Mode {
  if (source === "url" && exists) return "image";
  if (source === "element") return "element";
  if (icon) return "icon";
  return "letter";
}
function style(
  c: AvatarConfig,
  id: string,
  screens: Record<string, boolean>,
  mounted: boolean,
  scale: number,
): string {
  const properties: Record<string, string> = {};
  if (c.kind === "avatar") {
    const f: unknown = Reflect.get(trustedRules, "avatarSizeStyle");
    if (typeof f !== "function") throw Error("avatar: missing trusted size rule");
    const result: unknown = f({
      size: c.size,
      hasIcon: c.hasIcon,
      hasChildren: c.hasChildren,
      screens,
    });
    if (!isRecord(result) || !isRecord(result.styles)) throw Error("avatar: invalid trusted style");
    for (const [k, v] of Object.entries(result.styles)) {
      if (typeof v !== "string") throw Error("avatar: invalid style value");
      properties[k] = v;
    }
  }
  const order = Object.keys(properties).sort();
  for (const layer of c.styles)
    for (const name of layer.order ?? Object.keys(layer.properties).sort()) {
      if (!Object.hasOwn(properties, name)) order.push(name);
      properties[name] = layer.properties[name] ?? "";
    }
  let css = semanticCSS(
    id,
    [{ key: "static", classNames: {}, styles: [{ part: "root", properties, order }] }],
    ["root"],
  );
  if (c.kind === "avatar") {
    const selector = `[data-antgo-semantic-owner="${quote(id)}"][data-antgo-semantic-state="static"] > [data-antgo-avatar-letter="${quote(id)}"]`;
    css += `${selector}{${mounted ? `transform:scale(${scale});` : "opacity:0;"}}`;
  }
  return css;
}
function textValue(context: ComponentContext, binding: ValueBinding): string {
  const { codec, value } = context.models.source(binding);
  if (codec.kind !== "string" || codec.nullable || typeof value !== "string")
    throw Error("avatar: slot binding needs a present non-null string");
  return value;
}
function read(root: HTMLElement): AvatarConfig {
  const prefix = componentPrefix(root),
    c = parseAvatarConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    root.tagName !== (c.kind === "group" ? "DIV" : "SPAN") ||
    root.dataset.antgoAvatarKind !== c.kind ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    !c.rootPrefix ||
    !c.iconPrefix
  )
    throw Error("avatar: invalid root ownership");
  if (c.srcKind === "url") imageURL(c.src, true);
  validateAvatarSize(c.size);
  validateAvatarContext(c.context);
  validateDOMEvents(c.events);
  if (
    !["", "circle", "square"].includes(c.shape) ||
    c.styles.length !== 1 ||
    c.styles[0]?.part !== "root" ||
    !Number.isFinite(c.gap) ||
    Math.abs(c.gap) > Number.MAX_SAFE_INTEGER
  )
    throw Error("avatar: invalid descriptor");
  if (c.kind === "group") {
    if (
      c.context?.owner !== root.id ||
      c.size ||
      c.srcBinding ||
      c.srcSetBinding ||
      c.textBinding ||
      c.onClick ||
      c.onError ||
      c.events.length
    )
      throw Error("avatar: invalid Group descriptor");
  } else {
    if (!["circle", "square"].includes(c.shape)) throw Error("avatar: missing shape");
    const modes = new Set<string>();
    for (const node of root.querySelectorAll<HTMLTemplateElement>(
      ":scope > template[data-antgo-avatar-source]",
    )) {
      const mode = node.dataset.antgoAvatarSource ?? "";
      if (!["element", "icon", "letter"].includes(mode) || modes.has(mode))
        throw Error("avatar: invalid prepared branch");
      modes.add(mode);
      validatePreparedContent(node.content);
    }
    const originalMode = modeFor(c.srcKind, c.hasIcon, true);
    const fallback = c.hasIcon ? "icon" : "letter";
    const expected = new Set(originalMode === "image" ? [fallback] : [originalMode]);
    const flag = root.dataset.antgoAvatarExists;
    if (flag !== "true" && flag !== "false") throw Error("avatar: invalid image existence state");
    const initial = originalMode === "image" && flag === "false" ? fallback : originalMode;
    if (
      modes.size !== expected.size ||
      [...modes].some((k) => !expected.has(k)) ||
      root.dataset.antgoAvatarMode !== initial
    )
      throw Error("avatar: branch/source mismatch");
  }
  style(c, root.id, {}, false, 1);
  if (!prefix) throw Error("avatar: missing prefix");
  return c;
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  const c = read(root);
  if (c.kind === "avatar") currentAvatarContext(root, c.context, context.parentOf);
  for (const binding of [c.srcBinding, c.srcSetBinding, c.textBinding])
    if (binding) textValue(context, binding);
  if (c.preserveImageWhen) context.models.condition(c.preserveImageWhen);
  if (c.kind === "avatar")
    validateBreakpoints(context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token);
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const c = read(root),
      prefix = componentPrefix(root);
    register({
      component: "avatar",
      rules: rules.component,
      rootPrefix: c.rootPrefix,
      iconPrefix: c.iconPrefix,
    });
    context.events.devWarning(root, c.warnings);
    if (c.kind === "group") {
      owner.cleanup(ownSemanticStyle(root, style(c, root.id, {}, false, 1), "motion", "avatar"));
      return { update: () => {}, snapshot: () => ({ kind: "group" }), restore: () => {} };
    }
    const sheet = ownMutableStyle(root, "avatar", style(c, root.id, {}, false, 1));
    owner.cleanup(sheet.dispose);
    mountDOMEvents(root, c.events, context, owner.signal);
    const onClick = c.onClick;
    if (onClick)
      root.addEventListener(
        "click",
        (event) => context.events.emit(root, "avatar.click", onClick, domSnapshot(root, event)),
        { signal: owner.signal },
      );
    let screens: Record<string, boolean> = {},
      scale = 1,
      exists = root.dataset.antgoAvatarExists === "true",
      src = c.src,
      srcSet = c.srcSet,
      mode = root.dataset.antgoAvatarMode as Mode;
    let sourceKind = c.srcKind,
      previousText: string | undefined,
      queries: Record<string, string> = {};
    let mounted = false,
      skipMeasure = false,
      previousWidth = 0,
      previousGap = c.gap;
    const sources = new Map<string, HTMLTemplateElement>();
    for (const node of root.querySelectorAll<HTMLTemplateElement>(
      ":scope > template[data-antgo-avatar-source]",
    ))
      sources.set(node.dataset.antgoAvatarSource ?? "", node);
    const live = () =>
      [...root.childNodes].filter(
        (n) => !(n instanceof HTMLTemplateElement && n.hasAttribute("data-antgo-avatar-source")),
      );
    const letter = () =>
      root.querySelector<HTMLElement>(
        `:scope > [data-antgo-avatar-letter="${CSS.escape(root.id)}"]`,
      );
    const draw = () => {
      root.dataset.antgoAvatarExists = String(exists);
      const effective = { ...c, src, srcSet };
      if (c.textBinding) effective.hasChildren = (previousText ?? "") !== "";
      sheet.write(style(effective, root.id, screens, mounted, scale));
      const set = (suffix: string, value: boolean) => {
        context.themes.componentClass(
          root,
          `${prefix}-${suffix}`,
          value || c.baseClass.split(/\s+/).includes(`${prefix}-${suffix}`),
        );
      };
      // These flags are immutable without a real Go render, except URL failure.
      // A Popover may temporarily own the same class through openClass.
      if (c.srcKind === "url" || c.srcBinding)
        set("image", Boolean(c.srcBinding ? src : c.srcTruthy) && exists);
    };
    const measure = () => {
      const node = letter();
      if (!node) return;
      const width = node.offsetWidth,
        avatar = root.offsetWidth;
      if (skipMeasure && width === previousWidth && c.gap === previousGap) {
        skipMeasure = false;
        return;
      }
      skipMeasure = false;
      previousWidth = width;
      previousGap = c.gap;
      if (width && avatar && c.gap * 2 < avatar) scale = Math.min(1, (avatar - c.gap * 2) / width);
      draw();
    };
    const ro = new ResizeObserver(() => {
      if (!owner.signal.aborted) {
        try {
          transact(measure);
        } catch (error) {
          context.report(error);
        }
      }
    });
    owner.cleanup(() => ro.disconnect());
    const watch = () => {
      ro.disconnect();
      const node = letter();
      if (node) ro.observe(node);
    };
    const switchMode = (next: Mode) => {
      if (next === mode) return;
      let node: Node;
      if (next === "image") {
        const img = document.createElement("img");
        img.dataset.antgoReset = "false";
        if (src) img.setAttribute("src", src);
        if (c.srcSetPresent || c.srcSetBinding) img.setAttribute("srcset", srcSet);
        // Image attrs are retained from SSR rather than inferred from global defaults.
        for (const [name, value] of Object.entries(imageAttrs))
          if (value !== null) img.setAttribute(name, value);
        node = img;
      } else {
        const source = sources.get(next);
        if (!source) throw Error("avatar: missing selected branch");
        const fragment = source.content.cloneNode(true) as DocumentFragment;
        const old = live();
        for (const id of validatePreparedContent(fragment).keys()) {
          const existing = document.getElementById(id);
          if (
            existing &&
            !old.some((n) => n === existing || (n instanceof Element && n.contains(existing)))
          )
            throw Error(`avatar: prepared ID conflicts with document: ${id}`);
        }
        if (next === "letter") {
          const span = document.createElement("span");
          span.className = `${prefix}-string`;
          span.dataset.antgoAvatarLetter = root.id;
          span.append(fragment);
          node = span;
        } else node = fragment;
      }
      const inserted = node instanceof DocumentFragment ? [...node.childNodes] : [node];
      for (const child of live()) if (child instanceof Element) context.destroyOwned(child);
      for (const child of live()) child.remove();
      mode = next;
      root.dataset.antgoAvatarMode = next;
      root.insertBefore(node, root.firstChild);
      for (const child of inserted) if (child instanceof Element) context.mountOwned(child);
      watch();
    };
    const original = root.querySelector<HTMLImageElement>(":scope > img");
    const imageAttrs: Record<string, string | null> = {};
    for (const name of ["alt", "crossorigin", "draggable"])
      imageAttrs[name] = original?.getAttribute(name) ?? null;
    const select = () => modeFor(sourceKind, c.hasIcon, exists);
    let busy = false;
    const transact = (run: () => void) => {
      if (busy) throw Error("avatar: reentrant content transition");
      const old = live(),
        saved = new Map<string, InstanceSnapshot>(),
        undos: (() => void)[] = [],
        dom = checkpointDOM(root),
        model = context.models.snapshot(),
        focus = captureFocus(),
        order = context.themes.styleOrder(),
        native = context.checkpointNative(),
        oldCSS = sheet.read();
      const before = {
        scale,
        exists,
        src,
        srcSet,
        mode,
        sourceKind,
        previousText,
        previousWidth,
        previousGap,
        skipMeasure,
      };
      for (const node of old)
        if (node instanceof Element) {
          for (const [id, snapshot] of context.captureTree(node)) saved.set(id, snapshot);
          undos.push(context.checkpointRegions(node));
        }
      const batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        run();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (f: () => void) => {
            try {
              f();
            } catch (e) {
              errors.push(e);
            }
          };
        for (const node of live())
          if (!old.includes(node) && node instanceof Element)
            attempt(() => context.destroyOwned(node));
        attempt(() => context.models.restore(model));
        for (const undo of undos) attempt(undo);
        attempt(dom);
        ({
          scale,
          exists,
          src,
          srcSet,
          mode,
          sourceKind,
          previousText,
          previousWidth,
          previousGap,
          skipMeasure,
        } = before);
        for (const node of old)
          if (node instanceof Element) {
            attempt(() => context.mountOwned(node));
            attempt(() => context.restoreTree(node, saved));
          }
        attempt(() => sheet.write(oldCSS));
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(native);
        attempt(watch);
        if (errors.length > 1)
          throw new AggregateError(errors, "avatar: transition and rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
    };
    const errorSeen = new WeakMap<HTMLImageElement, string>();
    const updateBody = () => {
      const nextSrc = c.srcBinding ? textValue(context, c.srcBinding) : c.src;
      if (c.srcBinding) imageURL(nextSrc, true);
      const nextSet = c.srcSetBinding ? textValue(context, c.srcSetBinding) : c.srcSet;
      if (nextSrc !== src || nextSet !== srcSet) {
        src = nextSrc;
        srcSet = nextSet;
        exists = true;
        scale = 1;
        skipMeasure = true;
        const oldImage = root.querySelector<HTMLImageElement>(":scope > img");
        if (oldImage) errorSeen.delete(oldImage);
      }
      if (c.srcBinding) sourceKind = "url";
      switchMode(select());
      const img = root.querySelector<HTMLImageElement>(":scope > img");
      if (mode === "image" && img) {
        if (src) {
          if (img.getAttribute("src") !== src) img.setAttribute("src", src);
        } else img.removeAttribute("src");
        if (c.srcSetPresent || c.srcSetBinding) img.setAttribute("srcset", srcSet);
        else img.removeAttribute("srcset");
      }
      if (c.textBinding) {
        const text = textValue(context, c.textBinding);
        if (text !== previousText) {
          previousText = text;
          const target = letter();
          if (target) target.textContent = text;
          const source = sources.get("letter");
          if (source) source.content.textContent = text;
        }
      }
      draw();
    };
    const update = () => {
      if (!busy) transact(updateBody);
    };
    root.addEventListener(
      "error",
      (event) => {
        const target = event.target;
        if (
          !(target instanceof HTMLImageElement) ||
          target.parentElement !== root ||
          mode !== "image"
        )
          return;
        const errorKey = `${src}\0${srcSet}`;
        if (errorSeen.get(target) === errorKey) return;
        try {
          transact(() => {
            const failed = src;
            const prevent =
              c.preserveImage ||
              (c.preserveImageWhen !== undefined && context.models.condition(c.preserveImageWhen));
            if (!prevent) {
              exists = false;
              switchMode(select());
              draw();
            }
            if (c.onError) context.events.emit(root, "avatar.error", c.onError, { src: failed });
          });
          errorSeen.set(target, errorKey);
        } catch (error) {
          context.report(error);
        }
      },
      { capture: true, signal: owner.signal },
    );
    const token = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token;
    validateBreakpoints(token);
    for (const point of points)
      queries[point] =
        `(${point === "xs" ? "max" : "min"}-width: ${token[point === "xs" ? "screenXSMax" : `screen${point.toUpperCase()}`]}px)`;
    let unsubscribe: () => void = () => {};
    const subscribe = () => {
      unsubscribe();
      unsubscribe = observeScreens(context.themes, queries, (next) => {
        screens = next;
        if (c.size?.kind === "responsive") draw();
      });
    };
    owner.cleanup(() => unsubscribe());
    subscribe();
    mounted = true;
    update();
    watch();
    owner.cleanup(context.models.subscribe(update));
    if (original?.complete && original.naturalWidth === 0 && src)
      queueMicrotask(() => {
        if (!owner.signal.aborted && mode === "image") original.dispatchEvent(new Event("error"));
      });
    return {
      update,
      snapshot: () => ({
        kind: "avatar",
        src,
        srcSet,
        sourceKind,
        exists,
        scale,
        queries,
        width: letter()?.offsetWidth ?? previousWidth,
        gap: c.gap,
        srcIdentity: c.srcIdentity,
        responsive:
          c.size?.kind === "responsive" &&
          Object.keys(c.size.values ?? {}).some((k) => points.includes(k)),
        mode,
      }),
      restore: (saved: JSONValue) => {
        if (isRecord(saved) && saved.kind === "group") return;
        if (
          !isRecord(saved) ||
          saved.kind !== "avatar" ||
          typeof saved.exists !== "boolean" ||
          typeof saved.scale !== "number" ||
          !Number.isFinite(saved.scale) ||
          !isRecord(saved.queries) ||
          typeof saved.width !== "number" ||
          typeof saved.gap !== "number"
        )
          throw Error("avatar: invalid snapshot");
        const same =
          saved.src === src &&
          saved.srcSet === srcSet &&
          saved.sourceKind === sourceKind &&
          saved.srcIdentity === c.srcIdentity;
        scale = same ? saved.scale : 1;
        exists = same ? saved.exists : true;
        previousWidth = saved.width;
        previousGap = saved.gap;
        skipMeasure = true;
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(saved.queries)) {
          if (typeof v !== "string") throw Error("avatar: invalid saved query");
          next[k] = v;
        }
        validateQueries(next);
        if (
          saved.responsive ===
          (c.size?.kind === "responsive" &&
            Object.keys(c.size.values ?? {}).some((k) => points.includes(k)))
        )
          queries = next;
        subscribe();
        transact(() => {
          switchMode(select());
          updateBody();
        });
        if (previousGap !== c.gap) measure();
      },
      restoreOwned: (snapshots) => {
        for (const node of live())
          if (node instanceof Element) context.restoreTree(node, snapshots);
      },
    };
  });

export const project = projectOwnedStyle;
