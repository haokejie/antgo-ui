import { ownEscape } from "../../internal/browser/floating/escape";
import type { ImageConfig, ImageItem, JSONValue } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerFocusLock } from "../../internal/browser/shared/focus-lock";
import { imageURL } from "../../internal/browser/shared/image-url";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownScrollLock } from "../../internal/browser/shared/scroll-lock";
import {
  ownMutableStyle,
  prepareSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { resolveZIndex } from "../../internal/browser/shared/z-index";
import { previewParts, selected } from "./logic";
import { createImageTransform, type TransformSaved } from "./transform";
export type PreviewSaved = {
  motion: JSONValue;
  transform: TransformSaved;
  mouse: { x: number; y: number } | null;
  shown: boolean;
  reported: boolean | null;
  transition: boolean;
};
export function scaleStep(c: ImageConfig, context: ComponentContext) {
  if (!c.scaleStepBinding) return c.scaleStep;
  const step = readNumberBinding(context.models, c.scaleStepBinding);
  if (step <= 0) throw Error("image: bound ScaleStep must be positive");
  return step;
}
export function createPreview(options: {
  root: HTMLElement;
  bank: HTMLTemplateElement;
  config: ImageConfig;
  context: ComponentContext;
  signal: AbortSignal;
  open: () => boolean;
  items: () => ImageItem[];
  current: () => number;
  close: () => void;
  navigate: (next: number, previous: number) => void;
  commit: (run: () => void) => void;
  hash: () => string;
}) {
  const { root, bank, config: c, context, signal } = options,
    id = root.id,
    prefix = c.previewPrefix;
  const templates = new Map<string, { source: HTMLTemplateElement; html: string }>();
  for (const node of bank.content.children) {
    if (!(node instanceof HTMLTemplateElement))
      throw Error("image: invalid preview source element");
    if (node.dataset.antgoImageOwner !== id) throw Error("image: invalid preview slot owner");
    const part = node.dataset.antgoImageSlot;
    if (!part || templates.has(part)) throw Error("image: duplicate preview source");
    templates.set(part, { source: node, html: node.innerHTML });
  }
  let portal: HTMLDivElement | undefined,
    body: HTMLDivElement | undefined,
    image: HTMLImageElement | undefined,
    footer: HTMLDivElement | undefined,
    holder: HTMLDivElement | undefined,
    events: AbortController | undefined;
  let actionNodes: ChildNode[] = [],
    requestedFrame = "",
    renderInFlight = false;
  let unlink: (() => void) | undefined,
    variables: (() => void) | undefined,
    releaseEscape: (() => void) | undefined,
    lock: ReturnType<typeof registerFocusLock> | undefined,
    semantic: ReturnType<ReturnType<typeof prepareSemanticStyle>["own"]> | undefined;
  let mouse: { x: number; y: number } | null = null,
    trigger: HTMLElement | null = null,
    shown = false,
    reported: boolean | null = null,
    transition = true,
    lastOpen = false,
    previewSource = "",
    previewError = false,
    probe: HTMLImageElement | undefined,
    probeGeneration = 0;
  const scroll = ownScrollLock(root, false),
    sheet = ownMutableStyle(root, "image-preview", "/* image preview presentation */");
  const emit = (name: string, binding: ImageConfig["onTransform"], data: JSONValue) => {
    if (binding) context.events.emit(root, `image.${name}`, binding, data);
  };
  const engine = createImageTransform({
    signal,
    image: () => image,
    open: options.open,
    movable: () => c.movable,
    wheel: () => c.wheel,
    bounds: () => ({ min: c.minScale, max: c.maxScale, step: scaleStep(c, context) }),
    commit: options.commit,
    paint: () => paint(),
    change: (transform, action) =>
      emit("transform", c.onTransform, { transform: { ...transform }, action }),
  });
  const motion = createPopupMotion({
    signal,
    name: () => c.motionName,
    enabled: () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      return scope.result.token.motion !== false;
    },
    appear: () => true,
    commit: (action) =>
      options.commit(() => {
        action();
        paint();
      }),
  });
  function take(part: string): DocumentFragment {
    const record = templates.get(part);
    if (!record) throw Error(`image: missing ${part} source`);
    if (record.source.content.childNodes.length) return record.source.content;
    const fresh = document.createElement("template");
    fresh.innerHTML = record.html;
    return fresh.content;
  }
  function part<T extends HTMLElement>(name: string, node: T, base: string) {
    node.className = [
      base,
      selected(c.previewSemantics, options.open(), options.current()).classNames[name] ?? "",
    ]
      .filter(Boolean)
      .join(" ");
    node.dataset.antgoSemanticPart = name;
    node.dataset.antgoSemanticPartOwner = `${id}-preview`;
    return node;
  }
  function place(node: HTMLElement) {
    if (c.inline) {
      const anchor = root instanceof HTMLTemplateElement ? root : bank;
      const parent = anchor.parentNode;
      if (!parent) throw Error("image: inline owner has no parent");
      parent.insertBefore(node, anchor.nextSibling);
    } else if (c.containerSelector !== undefined) {
      const container = document.querySelector(c.containerSelector);
      if (!(container instanceof HTMLElement))
        throw Error("image: preview container does not exist");
      container.append(node);
    } else {
      if (!holder) {
        holder = document.createElement("div");
        document.body.append(holder);
      }
      holder.append(node);
    }
  }
  function make() {
    if (portal) return;
    const node = document.createElement("div");
    portal = node;
    node.id = `${id}-preview`;
    node.role = "dialog";
    node.setAttribute("aria-modal", "true");
    node.tabIndex = -1;
    node.dataset.antgoImagePreview = id;
    node.dataset.antgoImageStyle = "true";
    node.dataset.antgoPrefix = root.dataset.antgoPrefix ?? "";
    node.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
    node.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
    node.dataset.antgoSemanticOwner = node.id;
    node.dataset.antgoSemanticState = String(options.open());
    node.dataset.antgoReset = "false";
    const mask = part("mask", document.createElement("div"), `${prefix}-mask`);
    mask.dataset.antgoImageMask = id;
    node.append(mask);
    body = part("body", document.createElement("div"), `${prefix}-body`);
    body.append(take("image"));
    node.append(body);
    if (c.closeIcon) {
      const close = part("close", document.createElement("button"), `${prefix}-close`);
      close.dataset.antgoImageAction = "close";
      close.append(take("close"));
      node.append(close);
    }
    if (c.kind === "group" && options.items().length > 1) {
      for (const kind of ["prev", "next"]) {
        const button = document.createElement("button");
        if (kind === "next") button.type = "button";
        button.className = `${prefix}-switch ${prefix}-switch-${kind}`;
        button.dataset.antgoImageAction = kind;
        button.append(take(kind));
        node.append(button);
      }
    }
    footer = part("footer", document.createElement("div"), `${prefix}-footer`);
    if (c.kind === "group" && options.items().length > 0) {
      const count = document.createElement("div");
      count.className = `${prefix}-progress`;
      count.dataset.antgoImageCount = id;
      count.append(document.createElement("bdi"));
      footer.append(count);
    }
    const actions = take("actions");
    actionNodes = [...actions.childNodes];
    footer.append(actions);
    node.append(footer);
    image =
      body.querySelector<HTMLImageElement>(
        `img[data-antgo-image-preview-img="${CSS.escape(id)}"]`,
      ) ?? undefined;
    attach(node);
    context.mountOwned(node);
  }
  function attach(node: HTMLDivElement) {
    const mask = node.querySelector<HTMLElement>("[data-antgo-image-mask]");
    if (!mask) throw Error("image: missing mask");
    semantic = prepareSemanticStyle(node.id, c.previewSemantics, previewParts, {
      ownerWeight: 8,
    }).own(node);
    motion.bind(node);
    write();
    place(node);
    unlink = linkPortal(node, root);
    context.themes.apply(node);
    variables = context.themes.registerComponentVariables(
      node,
      "Image",
      root.dataset.antgoPrefix ?? "",
    );
    lock = registerFocusLock(node, { enabled: false });
    const controller = new AbortController();
    events = controller;
    const eventSignal = controller.signal;
    node.addEventListener(
      "click",
      (event) => {
        const target =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>("[data-antgo-image-action]")
            : null;
        if (target && node.contains(target)) {
          if (target instanceof HTMLButtonElement && target.disabled) return;
          const action = target.dataset.antgoImageAction;
          if (action) options.commit(() => dispatch(action));
        } else if (event.target === mask && c.maskClosable) options.commit(options.close);
      },
      { signal: eventSignal },
    );
    engine.bind(image);
  }
  function dispatch(action: string) {
    if (action === "close") options.close();
    else if (action === "prev" || action === "next") {
      const current = options.current(),
        next = current + (action === "prev" ? -1 : 1);
      if (next >= 0 && next <= options.items().length - 1) {
        transition = false;
        engine.reset(action);
        options.navigate(next, current);
        paint();
        queueMicrotask(() => {
          if (signal.aborted) return;
          options.commit(() => {
            transition = true;
            paint();
          });
        });
      }
    } else {
      engine.action(action);
      paint();
    }
  }
  function updateImage() {
    if (!image) return;
    const item = options.items()[options.current()];
    const src = item?.src ?? "";
    imageURL(src, true);
    const common = item?.attrs ?? [];
    const names = [
      "alt",
      "crossorigin",
      "decoding",
      "draggable",
      "loading",
      "referrerpolicy",
      "sizes",
      "srcset",
      "usemap",
      "fetchpriority",
      "width",
      "height",
    ];
    for (const name of names) image.removeAttribute(name);
    for (const attr of common) image.setAttribute(attr.name, String(attr.value));
    const alt = c.previewAlt ?? (c.kind === "group" ? undefined : c.alt);
    if (alt !== undefined) image.alt = alt;
    else image.removeAttribute("alt");
    if (src !== previewSource) {
      previewSource = src;
      previewError = false;
      probeGeneration++;
      const generation = probeGeneration;
      probe = new Image();
      probe.onload = () => {};
      probe.onerror = () => {
        if (signal.aborted || generation !== probeGeneration) return;
        options.commit(() => {
          previewError = true;
          paint();
        });
      };
      probe.src = src;
      if (!src) previewError = true;
    }
    const resolved = previewError && c.fallback ? c.fallback : src;
    if (image.getAttribute("src") !== resolved) {
      if (resolved) image.src = resolved;
      else image.removeAttribute("src");
    }
  }
  function syncNavigation() {
    if (!portal || !footer || c.kind !== "group") return;
    const count = options.items().length;
    for (const kind of ["prev", "next"]) {
      const old = portal.querySelector<HTMLButtonElement>(
        `:scope>[data-antgo-image-action="${kind}"]`,
      );
      if (count <= 1) {
        old?.remove();
        continue;
      }
      if (!old) {
        const button = document.createElement("button");
        if (kind === "next") button.type = "button";
        button.className = `${prefix}-switch ${prefix}-switch-${kind}`;
        button.dataset.antgoImageAction = kind;
        button.append(take(kind));
        portal.insertBefore(button, footer);
      }
    }
    const old = footer.querySelector<HTMLElement>(":scope>[data-antgo-image-count]");
    if (count < 1) old?.remove();
    else if (!old) {
      const counter = document.createElement("div");
      counter.className = `${prefix}-progress`;
      counter.dataset.antgoImageCount = id;
      counter.append(document.createElement("bdi"));
      footer.prepend(counter);
    }
  }
  function zIndex() {
    const token = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
      .zIndexPopupBase;
    if (typeof token !== "number") throw Error("image: invalid z-index base");
    return resolveZIndex(root, "ImagePreview", token, c.zIndex).zIndex;
  }
  function write() {
    const owner = quote(id),
      selector = `[data-antgo-image-preview="${owner}"]`,
      transform = engine.value();
    let css = `${selector} [data-antgo-image-action="flipY"] svg{transform:rotate(90deg)}`;
    const z = zIndex();
    if (z) css += `${selector}{z-index:${z}}`;
    if (mouse)
      css += `${selector}>[data-antgo-semantic-part="body"]{transform-origin:${mouse.x}px ${mouse.y}px}`;
    css += `${selector} [data-antgo-image-preview-img]{transform:translate3d(${transform.x}px, ${transform.y}px, 0) scale3d(${transform.flipX ? "-" : ""}${transform.scale}, ${transform.flipY ? "-" : ""}${transform.scale}, 1) rotate(${transform.rotate}deg)${!transition || engine.touching() ? ";transition-duration:0s" : ""}}`;
    sheet.write(css);
    if (!portal) return;
    const state = selected(c.previewSemantics, options.open(), options.current());
    portal.dataset.antgoSemanticState = state.key;
    portal.className = [
      prefix,
      c.previewRootClass,
      state.classNames.root,
      options.hash(),
      root.dataset.antgoCssVar,
      `${root.dataset.antgoPrefix}-css-var`,
      ...motion.classes(),
      c.movable ? `${prefix}-movable` : "",
      engine.moving() ? `${prefix}-moving` : "",
    ]
      .filter(Boolean)
      .join(" ");
    portal.dataset.antgoCssVarUser = [prefix, c.previewRootClass].filter(Boolean).join(" ");
    portal.dataset.antgoCssVarCaller = c.previewRootClass;
    const alt = c.previewAlt ?? (c.kind === "group" ? undefined : c.alt);
    if (alt === undefined) portal.removeAttribute("aria-label");
    else portal.setAttribute("aria-label", alt);
    for (const node of portal.querySelectorAll<HTMLElement>(
      `[data-antgo-semantic-part-owner="${CSS.escape(id)}-preview"]`,
    )) {
      const name = node.dataset.antgoSemanticPart;
      if (!name) continue;
      const base = `${prefix}-${name}`;
      node.className = [base, state.classNames[name]].filter(Boolean).join(" ");
      if (name === "mask") {
        if (!c.mask) node.classList.add(`${prefix}-mask-hidden`);
        if (c.maskBlur) node.classList.add(`${c.rootPrefix}-mask-blur`);
      }
    }
    const scale = transform.scale,
      count = options.items().length,
      current = options.current();
    for (const button of portal.querySelectorAll<HTMLButtonElement>(
      "button[data-antgo-image-action]",
    )) {
      const action = button.dataset.antgoImageAction;
      let disabled = false;
      if (action === "zoomOut") disabled = scale <= c.minScale;
      else if (action === "zoomIn") disabled = scale === c.maxScale;
      else if (action === "prev") disabled = current === 0;
      else if (action === "next") disabled = current === count - 1;
      button.disabled = disabled;
      if (button.classList.contains(`${prefix}-actions-action`))
        button.classList.toggle(`${prefix}-actions-action-disabled`, disabled);
      if (action === "prev" || action === "next")
        button.classList.toggle(`${prefix}-switch-disabled`, disabled);
    }
    const countNode = portal.querySelector<HTMLElement>("[data-antgo-image-count]");
    if (countNode) {
      const bdi = countNode.dataset.antgoImageCustomCount ? null : countNode.firstElementChild;
      if (bdi) bdi.textContent = `${current + 1} / ${count}`;
    }
  }
  function liveFrame() {
    const renderer = c.renderer;
    if (!renderer || !options.open()) return;
    const items = options.items(),
      current = options.current(),
      item = items[current];
    if (!item || !Number.isSafeInteger(current)) return;
    const alt = c.previewAlt ?? item.attrs.find((entry) => entry.name === "alt")?.value;
    return {
      version: renderer.version,
      current,
      total: items.length,
      image: { src: item.src, ...(typeof alt === "string" ? { alt } : {}) },
      transform: { ...engine.value() },
    };
  }
  function liveRegion(id: string) {
    const tree = root.getRootNode();
    const region =
      tree instanceof Document || tree instanceof ShadowRoot ? tree.getElementById(id) : null;
    if (!(region instanceof HTMLElement) || region.dataset.antgoRegion !== id)
      throw Error("image: missing live preview region");
    return region;
  }
  function applyLive(bank: HTMLTemplateElement) {
    if (!portal || !body || !footer) return;
    validatePreparedContent(bank.content);
    const nodes = new Map<string, HTMLTemplateElement>();
    for (const child of bank.content.children) {
      if (!(child instanceof HTMLTemplateElement) || child.dataset.antgoImageOwner !== id)
        throw Error("image: invalid live preview slot");
      const name = child.dataset.antgoImageSlot;
      if (!name || nodes.has(name)) throw Error("image: duplicate live preview slot");
      nodes.set(name, child);
    }
    const get = (name: string) => {
      const template = nodes.get(name);
      if (!template) throw Error(`image: missing live preview slot ${name}`);
      return template.content.cloneNode(true) as DocumentFragment;
    };
    const focus = captureFocus();
    const drop = (node: ChildNode) => {
      if (node instanceof HTMLElement) context.destroyOwned(node);
      node.remove();
    };
    if (c.customImage) {
      const fragment = get("image"),
        marker = `img[data-antgo-image-preview-img="${CSS.escape(id)}"]`;
      const received = fragment.querySelector<HTMLImageElement>(marker);
      const previous = image;
      if (received && previous) received.replaceWith(previous);
      for (const child of [...body.childNodes]) drop(child);
      body.append(fragment);
      image = body.querySelector<HTMLImageElement>(marker) ?? undefined;
      if (image !== previous) engine.bind(image);
    }
    if (c.customActions) {
      const fragment = get("actions"),
        selector = '[data-antgo-semantic-part="actions"]';
      const received = fragment.querySelector(selector);
      const previous = footer.querySelector(selector);
      if (received && previous) received.replaceWith(previous);
      for (const child of actionNodes) if (child.parentNode === footer) drop(child);
      actionNodes = [...fragment.childNodes];
      footer.append(fragment);
    }
    if (c.customCount) {
      const fragment = get("count");
      const counter = footer.querySelector<HTMLElement>("[data-antgo-image-count]");
      if (!counter) throw Error("image: missing preview counter");
      for (const child of [...counter.childNodes]) drop(child);
      counter.append(fragment);
      counter.dataset.antgoImageCustomCount = "true";
    }
    context.mountOwned(portal);
    restoreFocus(focus);
  }
  function requestRender() {
    const renderer = c.renderer,
      frame = liveFrame();
    if (!renderer || !frame || renderInFlight) return;
    const key = JSON.stringify(frame);
    if (requestedFrame === key) return;
    context.events.afterCommit(() => {
      const valid = () => !signal.aborted && JSON.stringify(liveFrame()) === key;
      if (!valid() || renderInFlight || requestedFrame === key) return;
      requestedFrame = key;
      renderInFlight = true;
      void (async () => {
        if (!valid()) return;
        const region = liveRegion(renderer.bank);
        const revision = region.dataset.antgoRevision;
        await context.events.request(
          root,
          "image.render",
          renderer.binding,
          frame,
          valid,
          undefined,
          renderer.bank,
        );
        if (!valid()) return;
        const committed = liveRegion(renderer.bank);
        // An overtaken query may complete without publishing its fragment.
        if (revision === committed.dataset.antgoRevision) return;
        const bank = committed.firstElementChild;
        if (!(bank instanceof HTMLTemplateElement) || bank.dataset.antgoImageLive !== id)
          throw Error("image: invalid live preview response");
        options.commit(() => applyLive(bank));
      })()
        .catch((error: unknown) => {
          if (!signal.aborted && !(error instanceof DOMException && error.name === "AbortError"))
            context.report(error);
        })
        .finally(() => {
          renderInFlight = false;
          if (!signal.aborted) requestRender();
        });
    });
  }
  function destroy() {
    if (!portal) return;
    events?.abort();
    events = undefined;
    engine.bind(undefined);
    releaseEscape?.();
    releaseEscape = undefined;
    lock?.dispose();
    lock = undefined;
    variables?.();
    variables = undefined;
    unlink?.();
    unlink = undefined;
    motion.bind(undefined);
    context.destroyOwned(portal);
    portal.remove();
    portal = undefined;
    body = undefined;
    footer = undefined;
    actionNodes = [];
    image = undefined;
    semantic?.dispose();
    semantic = undefined;
    previewSource = "";
    probeGeneration++;
    probe = undefined;
  }
  function paint() {
    if (signal.aborted) return;
    const open = options.open();
    if (open !== lastOpen) {
      if (open) {
        trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        reported = null;
        shown = true;
      } else {
        requestedFrame = "";
        engine.reset("close");
      }
      lastOpen = open;
    }
    motion.sync(open);
    if (open || motion.displayed()) make();
    if (portal) {
      updateImage();
      syncNavigation();
      write();
      lock?.sync(c.focusTrap && open);
      if (open && !releaseEscape)
        releaseEscape = ownEscape(portal, () => options.commit(options.close));
      if (!open) {
        releaseEscape?.();
        releaseEscape = undefined;
      }
      if (open)
        scroll.sync(
          !c.inline &&
            (c.containerSelector === undefined || portal.parentElement === document.body),
        );
      motion.afterPaint();
      if (open) requestRender();
    }
    if (!motion.classes().length && shown && reported !== open) {
      reported = open;
      if (!open) {
        destroy();
        scroll.sync(false);
        trigger?.focus();
        trigger = null;
      }
      emit("afterOpenChange", c.afterOpenChange, open);
    }
  }
  const key = (event: KeyboardEvent) => {
    if (!options.open() || c.kind !== "group" || options.items().length <= 1) return;
    if (event.keyCode === 37) options.commit(() => dispatch("prev"));
    else if (event.keyCode === 39) options.commit(() => dispatch("next"));
  };
  window.addEventListener("keydown", key, { signal });
  function snapshot(): PreviewSaved {
    return {
      motion: motion.snapshot(),
      transform: engine.snapshot(),
      mouse: mouse ? { ...mouse } : null,
      shown,
      reported,
      transition,
    };
  }
  function restore(saved: unknown) {
    if (
      !isRecord(saved) ||
      typeof saved.shown !== "boolean" ||
      (saved.reported !== null && typeof saved.reported !== "boolean") ||
      typeof saved.transition !== "boolean"
    )
      throw Error("image: invalid preview snapshot");
    const position = saved.mouse;
    if (
      position !== null &&
      (!isRecord(position) ||
        typeof position.x !== "number" ||
        !Number.isFinite(position.x) ||
        typeof position.y !== "number" ||
        !Number.isFinite(position.y))
    )
      throw Error("image: invalid click position");
    mouse = position === null ? null : { x: position.x as number, y: position.y as number };
    shown = saved.shown;
    reported = saved.reported;
    transition = saved.transition;
    engine.restore(saved.transform);
    motion.restore(saved.motion);
    lastOpen = options.open();
    paint();
  }
  function dispose() {
    motion.dispose();
    engine.dispose();
    destroy();
    holder?.remove();
    holder = undefined;
    scroll.dispose();
    sheet.dispose();
    probeGeneration++;
  }
  function checkpoint() {
    const saved = snapshot(),
      original = portal,
      parent = portal?.parentNode,
      next = portal?.nextSibling,
      originalHolder = holder,
      undoDOM = portal ? checkpointDOM(portal) : () => {},
      undoBank = checkpointDOM(bank.content),
      previousActions = actionNodes,
      previousFrame = requestedFrame,
      owned = portal ? context.captureTree(portal) : new Map(),
      regions = portal ? context.checkpointRegions(portal) : () => {},
      scrollUndo = scroll.checkpoint(),
      focusUndo = lock?.checkpoint();
    return () => {
      if (signal.aborted) return;
      if (portal !== original) {
        destroy();
        if (original) {
          portal = original;
          body =
            original.querySelector<HTMLDivElement>(":scope>[data-antgo-semantic-part=body]") ??
            undefined;
          footer =
            original.querySelector<HTMLDivElement>(":scope>[data-antgo-semantic-part=footer]") ??
            undefined;
          image =
            original.querySelector<HTMLImageElement>("[data-antgo-image-preview-img]") ?? undefined;
          holder = originalHolder;
          if (parent) parent.insertBefore(original, next?.parentNode === parent ? next : null);
          undoDOM();
          attach(original);
          context.restoreTree(original, owned);
        }
      } else undoDOM();
      actionNodes = previousActions;
      requestedFrame = previousFrame;
      const restoredImage =
        body?.querySelector<HTMLImageElement>("[data-antgo-image-preview-img]") ?? undefined;
      if (restoredImage !== image) {
        image = restoredImage;
        engine.bind(image);
      }
      undoBank();
      regions();
      restore(saved);
      scrollUndo();
      focusUndo?.();
    };
  }
  return {
    paint,
    checkpoint,
    position: (value: { x: number; y: number }) => {
      mouse = value;
    },
    snapshot,
    restore,
    dispose,
    portal: () => portal,
    scrollCheckpoint: scroll.checkpoint,
  };
}
