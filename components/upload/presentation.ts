import type { JSONValue } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { registerButtonParent } from "../../internal/browser/shared/button-parent";
import { createHeightMotion } from "../../internal/browser/shared/height-motion";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle } from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { registerTooltipParent } from "../../internal/browser/shared/tooltip-parent";
import { registerProgressParent } from "../progress/parent";
import type { createUploadContents } from "./content-client";
import type { ItemPlan, Plan } from "./native_gen.mjs";
import { applyElement, plannedElement, sourceNode } from "./nodes";
import type { createUploadProgress } from "./progress";
import { createProgressMotion } from "./progress-motion";
import { clonePrototype } from "./prototypes";

type Options = {
  root: HTMLElement;
  publicID: string;
  prefix: string;
  rootPrefix: string;
  context: ComponentContext;
  signal: AbortSignal;
  motion: () => boolean;
  commit: (action: () => void) => void;
  remove: (uid: string) => void;
  preview: (uid: string, event: MouseEvent | KeyboardEvent) => void;
  download: (uid: string) => void;
  contents: ReturnType<typeof createUploadContents>;
  progress: ReturnType<typeof createUploadProgress>;
  action: (
    uid: string,
    role: "remove" | "download",
    event: MouseEvent,
    button: HTMLElement,
    customIcon: unknown,
  ) => void;
};
type RowMotion = Pick<
  ReturnType<typeof createHeightMotion>,
  | "bind"
  | "style"
  | "sync"
  | "afterPaint"
  | "classes"
  | "displayed"
  | "snapshot"
  | "restore"
  | "dispose"
>;
type Row = {
  uid: string;
  node: HTMLDivElement;
  main: HTMLElement;
  icon: HTMLElement;
  name: HTMLElement;
  actions: HTMLElement;
  plan: ItemPlan;
  abort: AbortController;
  motion: RowMotion;
  style: ReturnType<typeof ownMutableStyle>;
  remove?: { root: HTMLElement; parent: ReturnType<typeof registerButtonParent> };
  download?: { root: HTMLElement; parent: ReturnType<typeof registerButtonParent> };
  preview?: HTMLElement;
  iconSignature: string;
  defaultReady: boolean;
  extra: Node | undefined;
  extraSignature: string | undefined;
  previewSignature: string | undefined;
  slots: Map<
    "remove" | "download",
    {
      signature: string;
      icon: Node | null;
      content: Node | null;
      hasIcon: boolean;
      hasContent: boolean;
    }
  >;
  mounts: Set<HTMLElement>;
  error?: { source: HTMLTemplateElement; parent: ReturnType<typeof registerTooltipParent> };
  progress?: { root: HTMLElement; parent: ReturnType<typeof registerProgressParent> };
  progressHolder: HTMLDivElement;
  progressMotion: ReturnType<typeof createProgressMotion>;
  gateAt: number;
  gate?: ReturnType<typeof setTimeout> | undefined;
};
type SavedRow = { uid: string; gateAt: number; motion: JSONValue; progressMotion: JSONValue };
function part<T extends HTMLElement>(node: T, name: string): T {
  node.dataset.antgoUploadPart = name;
  return node;
}
function requirePart(root: HTMLElement, name: string): HTMLElement {
  const node = [...root.children].find(
    (node) => node instanceof HTMLElement && node.dataset.antgoUploadPart === name,
  );
  if (!(node instanceof HTMLElement)) throw Error(`upload: missing prepared ${name}`);
  return node;
}
function element(plan: ItemPlan["nameProps"]): HTMLElement {
  if (!["span", "a"].includes(plan.tag)) throw Error("upload: unsupported filename element");
  return part(document.createElement(plan.tag), "name");
}

export function createPresentation(options: Options) {
  const { root, publicID, prefix, context } = options;
  const list = [...root.querySelectorAll<HTMLElement>("[data-antgo-upload-list]")].find(
    (node) => node.closest('[data-antgo-component="upload"]') === root,
  );
  const rows = new Map<string, Row>();
  let initial = true;
  let pending = new Map<string, SavedRow>();
  let destroyed = false;
  function owned<T extends HTMLElement>(tree: ParentNode, selector: string): T | undefined {
    return [...tree.querySelectorAll<T>(selector)].find(
      (node) => node.closest('[data-antgo-component="upload"]') === root,
    );
  }
  function mark(node: HTMLElement, name: string) {
    node.dataset.antgoSemanticOwner = root.id;
    node.dataset.antgoSemanticPartOwner = root.id;
    node.dataset.antgoSemanticState = root.dataset.antgoSemanticState ?? "static";
    node.dataset.antgoSemanticPart = name;
  }
  function clearProgress(row: Row) {
    if (!row.progress) return;
    context.destroyOwned(row.progress.root);
    row.progress.parent.dispose();
    row.progress.root.remove();
    delete row.progress;
  }
  function clearError(row: Row) {
    if (!row.error) return;
    context.destroyOwned(row.error.source);
    row.error.parent.dispose();
    row.error.source.remove();
    delete row.error;
  }
  function dispose(row: Row) {
    if (rows.get(row.uid) !== row) return;
    rows.delete(row.uid);
    clearTimeout(row.gate);
    row.abort.abort();
    context.destroyOwned(row.node);
    row.remove?.parent();
    row.download?.parent();
    row.error?.parent.dispose();
    row.progress?.parent.dispose();
    row.style.dispose();
    row.motion.dispose();
    row.progressMotion.dispose();
    row.node.remove();
    options.contents.release(row.uid);
  }
  const resolve =
    (row: Row, buttonSlot = false) =>
    (role: Parameters<typeof options.contents.node>[1], source: string) => {
      const host = options.contents.node(row.uid, role, source);
      if (!buttonSlot && !host.isConnected) row.mounts.add(host);
      return host;
    };
  function slot(row: Row, role: "remove" | "download") {
    const props = row.plan[role === "remove" ? "removeButtonProps" : "downloadButtonProps"];
    if (!props) throw Error("upload: missing action Button slot props");
    const signature = JSON.stringify([props.icon, props.children]),
      previous = row.slots.get(role);
    if (previous?.signature === signature) return previous;
    const piece = (value: unknown): Node | null => {
        const result = sourceNode(root, value, resolve(row, true));
        if (!(result instanceof DocumentFragment)) return result;
        if (result.childNodes.length > 1)
          throw Error("upload: action slot requires one source root");
        return result.firstChild;
      },
      next = {
        signature,
        icon: piece(props.icon),
        content: piece(props.children),
        hasIcon: !!props.icon,
        hasContent:
          props.children !== undefined && props.children !== null && props.children !== false,
      };
    if (next.icon instanceof HTMLElement && next.icon.hasAttribute("data-antgo-icon"))
      next.icon.tabIndex = -1;
    row.slots.set(role, next);
    return next;
  }
  function bindRemove(row: Row, button: HTMLElement) {
    const parent = registerButtonParent(button, {
      owner: root,
      disabled: () => row.plan.removeButtonProps?.disabled === true,
      click: (event) =>
        options.action(
          row.uid,
          "remove",
          event,
          button,
          row.plan.removeButtonProps?.icon ?? row.plan.removeButtonProps?.children,
        ),
      slot: () => slot(row, "remove"),
    });
    row.remove = { root: button, parent };
  }
  function bindDownload(row: Row, button: HTMLElement) {
    const parent = registerButtonParent(button, {
      owner: root,
      disabled: () => row.plan.downloadButtonProps?.disabled === true,
      click: (event) =>
        options.action(
          row.uid,
          "download",
          event,
          button,
          row.plan.downloadButtonProps?.icon ?? row.plan.downloadButtonProps?.children,
        ),
      slot: () => slot(row, "download"),
    });
    row.download = { root: button, parent };
  }
  function bindError(row: Row, source: HTMLTemplateElement) {
    row.error = {
      source,
      parent: registerTooltipParent(source, {
        title: () => {
          const title = row.plan.tooltipTitle;
          if (
            title === undefined ||
            title === null ||
            ["string", "number", "boolean"].includes(typeof title)
          )
            return title as string | number | boolean | null | undefined;
          throw Error("upload: error tooltip requires scalar metadata");
        },
      }),
    };
  }
  function bindProgress(row: Row, node: HTMLElement) {
    const parent = registerProgressParent(node, {
      percent: () => {
        const value = row.plan.progressProps?.percent;
        return value === undefined ? 0 : (value as number);
      },
      frame: (parameters) => options.progress.frame(row.uid, node, parameters),
    });
    row.progress = {
      root: node,
      parent: {
        ...parent,
        dispose() {
          parent.dispose();
          options.progress.release(row.uid, node);
        },
      },
    };
  }
  function create(plan: ItemPlan, motionName: string, deadline: number): Row {
    if (!list) throw Error("upload: prepared list is missing");
    const existing = [...list.children].find(
      (node) => node instanceof HTMLDivElement && node.dataset.antgoUploadUid === plan.uid,
    );
    const node = existing instanceof HTMLDivElement ? existing : document.createElement("div");
    const owner = `${publicID}-file-${sha256(new TextEncoder().encode(plan.uid)).slice(0, 24)}`;
    node.id = owner;
    node.dataset.antgoUploadUid = plan.uid;
    const adopted = [...node.querySelectorAll<HTMLElement>('[data-antgo-upload-part="item"]')].find(
      (candidate) =>
        candidate.closest("[data-antgo-upload-uid]") === node &&
        candidate.closest('[data-antgo-component="upload"]') === root,
    );
    const main = adopted ?? part(document.createElement("div"), "item");
    const icon = adopted ? requirePart(main, "icon") : part(document.createElement("div"), "icon");
    const name = adopted ? requirePart(main, "name") : element(plan.nameProps);
    const preparedActions = adopted
      ? main.querySelector<HTMLElement>('[data-antgo-upload-part="actions"]')
      : null;
    if (adopted && plan.actions && !preparedActions)
      throw Error("upload: missing prepared actions");
    const actions = preparedActions ?? part(document.createElement("span"), "actions");
    const preparedProgress = adopted
      ? owned<HTMLDivElement>(main, '[data-antgo-upload-part="progress"]')
      : undefined;
    const progressHolder = preparedProgress ?? part(document.createElement("div"), "progress");
    const abort = new AbortController();
    options.signal.addEventListener("abort", () => abort.abort(), { once: true });
    const style = ownMutableStyle(
      root,
      `upload-motion-${sha256(new TextEncoder().encode(plan.uid))}`,
      `#${CSS.escape(node.id)}{}`,
    );
    if (
      deadline !== 2000 ||
      ![`${prefix}-animate`, `${prefix}-animate-inline`].includes(motionName)
    )
      throw Error("upload: unsupported native list motion");
    const heightMotion = () =>
      createHeightMotion({
        signal: abort.signal,
        name: () => motionName,
        enabled: options.motion,
        appear: !initial,
        deadline: 2000,
        commit: options.commit,
        write: (values) => {
          const css = Object.entries(values ?? {})
            .map(([name, value]) => `${name}:${value};`)
            .join("");
          style.write(`#${CSS.escape(node.id)}{${css}}`);
        },
      });
    let motion: RowMotion;
    if (motionName === `${prefix}-animate-inline`) {
      const appear = !initial;
      let initialized = false;
      const inline = createProgressMotion({
        signal: abort.signal,
        name: () => motionName,
        enabled: options.motion,
        appear: () => appear,
        commit: options.commit,
      });
      motion = {
        ...inline,
        sync(visible) {
          if (!initialized) {
            initialized = true;
            if (!appear) {
              inline.seed(visible);
              return;
            }
          }
          inline.sync(visible);
        },
        restore(saved) {
          initialized = true;
          inline.restore(saved);
        },
        style: () => ({ height: null, opacity: null }),
      };
    } else motion = heightMotion();
    const progressMotion = createProgressMotion({
      signal: abort.signal,
      name: () => `${options.rootPrefix}-fade`,
      enabled: options.motion,
      commit: options.commit,
    });
    const row: Row = {
      uid: plan.uid,
      node,
      main,
      icon,
      name,
      actions,
      plan,
      abort,
      style,
      motion,
      progressHolder,
      progressMotion,
      iconSignature: JSON.stringify(plan.icon),
      defaultReady: !!adopted,
      extra: [...name.children].find((child) =>
        child.classList.contains(`${prefix}-list-item-extra`),
      ),
      extraSignature: adopted ? JSON.stringify(plan.extra) : undefined,
      previewSignature: adopted ? JSON.stringify(plan.previewLink?.children) : undefined,
      slots: new Map(),
      mounts: new Set(),
      gateAt: Date.now() + 300,
    };
    motion.bind(node);
    progressMotion.bind(progressHolder);
    rows.set(row.uid, row);
    const remove = adopted
      ? owned<HTMLElement>(main, '[data-antgo-upload-control="remove"]')
      : undefined;
    if (remove) bindRemove(row, remove);
    const download = adopted
      ? owned<HTMLElement>(main, '[data-antgo-upload-control="download"]')
      : undefined;
    if (download) bindDownload(row, download);
    const preview = adopted
      ? owned<HTMLElement>(main, '[data-antgo-upload-part="preview"]')
      : undefined;
    if (preview) row.preview = preview;
    const error = adopted
      ? owned<HTMLTemplateElement>(node, 'template[data-antgo-component="tooltip"]')
      : undefined;
    if (error) bindError(row, error);
    const progress = adopted
      ? owned<HTMLElement>(
          main,
          '[data-antgo-component="progress"]:not([data-antgo-progress-kind="indicator"])',
        )
      : undefined;
    if (progress) bindProgress(row, progress);
    const saved = pending.get(row.uid);
    if (saved) {
      row.gateAt = saved.gateAt;
      motion.restore(saved.motion);
      progressMotion.restore(saved.progressMotion);
      pending.delete(row.uid);
    }
    node.addEventListener(
      "click",
      (event) => {
        if (!(event instanceof MouseEvent) || !(event.target instanceof Node)) return;
        const name = row.name.contains(event.target);
        if (name && event.defaultPrevented) return;
        if (
          name ||
          (row.icon.tagName === "A" && row.icon.contains(event.target)) ||
          row.preview?.contains(event.target)
        )
          options.preview(row.uid, event);
      },
      { signal: abort.signal },
    );
    node.addEventListener(
      "keydown",
      (event) => {
        if (
          (event.key === "Enter" || event.key === " ") &&
          row.name.tagName === "SPAN" &&
          row.plan.nameProps.role === "button" &&
          (event.target === row.name || row.name.contains(event.target as Node))
        )
          options.preview(row.uid, event);
      },
      { signal: abort.signal },
    );
    if (row.gateAt > Date.now())
      row.gate = setTimeout(() => {
        row.gate = undefined;
        if (!abort.signal.aborted) options.commit(() => {});
      }, row.gateAt - Date.now());
    return row;
  }
  function paintMotion(row: Row) {
    const moving = row.motion.style();
    const declarations = [
      ...(moving.height === null ? [] : [`height:${moving.height}px;`]),
      ...(moving.opacity === null ? [] : [`opacity:${moving.opacity};`]),
    ].join("");
    row.style.write(`#${CSS.escape(row.node.id)}{${declarations}}`);
    row.node.className = [row.plan.rootClass, ...row.motion.classes()].filter(Boolean).join(" ");
  }
  function update(row: Row) {
    const plan = row.plan;
    paintMotion(row);
    if (row.defaultReady) options.contents.setOrigin(row.uid, row.main);
    let body: Node;
    if (!Object.hasOwn(plan, "itemContent")) {
      initializeDefault(row);
      updateDefault(row);
      options.contents.setOrigin(row.uid, row.main);
      body = row.main;
    } else {
      body = sourceNode(root, plan.itemContent, resolve(row));
      const owner = `${publicID}-upload-content-${sha256(new TextEncoder().encode(row.uid)).slice(0, 24)}-item`,
        outlets =
          body instanceof HTMLElement || body instanceof DocumentFragment
            ? [
                ...body.querySelectorAll<HTMLTemplateElement>("template[data-antgo-upload-origin]"),
              ].filter((outlet) => outlet.dataset.antgoUploadOrigin === owner)
            : [];
      if (outlets.length > 1) throw Error("upload: ItemRender Origin must occur once");
      if ((row.defaultReady && body.contains(row.main)) || outlets.length === 1) {
        initializeDefault(row);
        updateDefault(row);
        options.contents.setOrigin(row.uid, row.main);
        if (outlets[0]) outlets[0].replaceWith(row.main);
      } else if (row.defaultReady) {
        row.main.remove();
        context.destroyOwned(row.main);
        clearError(row);
        clearProgress(row);
        row.progressHolder.remove();
        row.progressMotion.seed(false);
      }
    }
    const keep = body instanceof DocumentFragment ? [...body.childNodes] : [body],
      anchor = row.error?.source ?? null;
    for (const child of keep)
      if (child.parentNode !== row.node || child.nextSibling !== anchor)
        row.node.insertBefore(child, anchor);
    for (const child of [...row.node.childNodes])
      if (!keep.includes(child) && child !== anchor) {
        if (child instanceof HTMLElement) context.destroyOwned(child);
        child.remove();
      }
    const mounts = [...row.mounts].filter((tree) => tree.isConnected);
    row.mounts.clear();
    for (const tree of mounts) {
      if (mounts.some((parent) => parent !== tree && parent.contains(tree))) continue;
      if (tree.matches("[data-antgo-component]") || tree.querySelector("[data-antgo-component]"))
        context.mountOwned(tree);
    }
  }
  function initializeDefault(row: Row) {
    if (row.defaultReady) return;
    const icon = sourceNode(root, row.plan.icon, resolve(row));
    if (!(icon instanceof HTMLElement)) throw Error("upload: thumbnail root must be an element");
    row.icon = part(icon, "icon");
    row.iconSignature = JSON.stringify(row.plan.icon);
    row.main.append(row.icon, row.name);
    row.defaultReady = true;
    row.mounts.add(row.main);
  }
  function updateDefault(row: Row) {
    const plan = row.plan;
    row.main.className = plan.className;
    mark(row.main, "item");
    const iconSignature = JSON.stringify(plan.icon);
    if (row.iconSignature !== iconSignature) {
      const next = sourceNode(root, plan.icon, resolve(row));
      if (!(next instanceof HTMLElement)) throw Error("upload: thumbnail root must be an element");
      context.destroyOwned(row.icon);
      row.icon.replaceWith(part(next, "icon"));
      row.icon = next;
      row.iconSignature = iconSignature;
    }
    if (row.name.tagName.toLowerCase() !== plan.nameProps.tag) {
      const next = element(plan.nameProps);
      row.name.replaceWith(next);
      row.name = next;
    }
    row.name.className = plan.nameProps.className ?? "";
    const extraSignature = JSON.stringify(plan.extra);
    if (row.extraSignature !== extraSignature) {
      const extra = sourceNode(root, plan.extra, resolve(row));
      if (row.extra instanceof HTMLElement) context.destroyOwned(row.extra);
      if (row.extra?.parentNode) row.extra.parentNode.removeChild(row.extra);
      row.extra =
        extra instanceof DocumentFragment && extra.childNodes.length === 0 ? undefined : extra;
      row.extraSignature = extraSignature;
    }
    for (const child of [...row.name.childNodes])
      if (child !== row.extra && child.nodeType !== Node.TEXT_NODE) child.remove();
    let text = [...row.name.childNodes].find((child) => child.nodeType === Node.TEXT_NODE);
    if (!text) {
      text = document.createTextNode(plan.displayName);
      row.name.prepend(text);
    }
    text.textContent = plan.displayName;
    if (row.extra && row.extra.parentNode !== row.name) row.name.append(row.extra);
    for (const name of ["title", "href", "target", "rel", "download", "role", "tabIndex"])
      if (["string", "number"].includes(typeof plan.nameProps[name]))
        row.name.setAttribute(name, String(plan.nameProps[name]));
      else row.name.removeAttribute(name);
    if (plan.actions) {
      applyElement(row.actions, plan.actions);
      if (row.actions.parentElement !== row.main)
        row.main.insertBefore(
          row.actions,
          row.progressHolder.parentElement === row.main ? row.progressHolder : null,
        );
    }
    for (const role of ["remove", "download"] as const) {
      const wanted = plan.actionOrder.includes(role),
        props = role === "remove" ? plan.removeButtonProps : plan.downloadButtonProps;
      if (wanted && !props) throw Error(`upload: missing native ${role} Button props`);
      if (wanted) {
        if (!row[role]) {
          const fragment = clonePrototype(root, publicID, row.uid, role),
            node = fragment.querySelector<HTMLElement>(`[data-antgo-upload-control="${role}"]`);
          if (!node) throw Error(`upload: ${role} prototype has no Button`);
          row.actions.append(fragment);
          if (role === "remove") bindRemove(row, node);
          else bindDownload(row, node);
          row.mounts.add(node);
        }
        row[role]?.parent.sync();
      } else {
        const registered = row[role];
        if (!registered) continue;
        context.destroyOwned(registered.root);
        registered.parent();
        registered.root.remove();
        delete row[role];
      }
    }
    if (plan.actionOrder.includes("preview")) {
      if (!plan.previewLink) throw Error("upload: missing native preview link");
      if (!row.preview) {
        row.preview = part(plannedElement(plan.previewLink), "preview");
      }
      applyElement(row.preview, plan.previewLink);
      const previewSignature = JSON.stringify(plan.previewLink.children);
      if (row.previewSignature !== previewSignature) {
        const next = document.createDocumentFragment();
        next.append(sourceNode(root, plan.previewLink.children, resolve(row)));
        context.destroyOwned(row.preview);
        row.preview.replaceChildren(next);
        row.previewSignature = previewSignature;
      }
    } else if (row.preview) {
      row.preview.remove();
      delete row.preview;
      row.previewSignature = undefined;
    }
    let cursor = row.actions.firstChild;
    for (const role of plan.actionOrder) {
      const node = role === "preview" ? row.preview : row[role]?.root;
      if (!node) throw Error(`upload: missing native ${role} action`);
      if (node !== cursor) row.actions.insertBefore(node, cursor);
      cursor = node.nextSibling;
    }
    if (!plan.actions) row.actions.remove();
    if (plan.tooltipTitle !== undefined && !row.error) {
      const fragment = clonePrototype(root, publicID, row.uid, "error");
      const trigger = fragment.querySelector<HTMLElement>("[data-antgo-upload-error-trigger]");
      const source = fragment.querySelector<HTMLTemplateElement>(
        'template[data-antgo-component="tooltip"]',
      );
      const outlet = trigger?.querySelector<HTMLTemplateElement>(
        "template[data-antgo-upload-error-outlet]",
      );
      if (!trigger || !source || !outlet) throw Error("upload: invalid error prototype");
      const children = [...row.main.childNodes];
      outlet.replaceWith(...children);
      row.main.replaceWith(trigger);
      row.main = trigger;
      part(trigger, "item");
      row.node.append(fragment);
      row.main.className = plan.className;
      mark(row.main, "item");
      bindError(row, source);
      row.mounts.add(source);
    } else if (plan.tooltipTitle === undefined) clearError(row);
    row.error?.parent.sync();
    row.progressMotion.sync(plan.showProgress);
    row.progressHolder.className = [
      `${prefix}-list-item-progress`,
      ...row.progressMotion.classes(),
    ].join(" ");
    if (row.progressMotion.displayed()) {
      if (!row.main.contains(row.progressHolder)) row.main.append(row.progressHolder);
      if (plan.progressProps && !row.progress) {
        row.progressHolder.append(clonePrototype(root, publicID, row.uid, "progress"));
        const node = row.progressHolder.querySelector<HTMLElement>(
          '[data-antgo-component="progress"]:not([data-antgo-progress-kind="indicator"])',
        );
        if (!node) throw Error("upload: progress prototype has no Progress");
        bindProgress(row, node);
        row.mounts.add(node);
      }
      row.progress?.parent.sync();
    } else {
      clearProgress(row);
      row.progressHolder.remove();
    }
  }
  return {
    gates(): Record<string, boolean> {
      return Object.fromEntries([...rows].map(([uid, row]) => [uid, Date.now() >= row.gateAt]));
    },
    paint(plan: Plan) {
      if (destroyed) return;
      if (!list) {
        if (plan.list.enabled) throw Error("upload: missing list outlet");
        return;
      }
      list.className = String(plan.list.className ?? "");
      mark(list, "list");
      const active = new Set(plan.items.map((item) => item.uid));
      let cursor = list.firstElementChild;
      for (const item of plan.items) {
        let row = rows.get(item.uid);
        if (!row) {
          if (
            typeof plan.list.motionName !== "string" ||
            typeof plan.list.motionDeadline !== "number"
          )
            throw Error("upload: missing native list motion");
          row = create(item, plan.list.motionName, plan.list.motionDeadline);
        }
        row.plan = item;
        row.motion.sync(true);
        // Keep a leaving file in its slot until its height or width collapses.
        while (
          cursor instanceof HTMLElement &&
          cursor.dataset.antgoUploadUid !== undefined &&
          !active.has(cursor.dataset.antgoUploadUid)
        )
          cursor = cursor.nextElementSibling;
        if (row.node !== cursor) list.insertBefore(row.node, cursor);
        cursor = row.node.nextElementSibling;
        update(row);
        row.motion.afterPaint();
        row.progressMotion.afterPaint();
      }
      for (const row of [...rows.values()]) {
        if (active.has(row.uid)) continue;
        row.motion.sync(false);
        paintMotion(row);
        row.motion.afterPaint();
        if (!row.motion.displayed()) context.events.afterCommit(() => dispose(row));
      }
      initial = false;
    },
    snapshot(): JSONValue {
      return [...rows.values()].map((row) => ({
        uid: row.uid,
        gateAt: row.gateAt,
        motion: row.motion.snapshot(),
        progressMotion: row.progressMotion.snapshot(),
      }));
    },
    restore(raw: JSONValue) {
      if (!Array.isArray(raw)) throw Error("upload: invalid row snapshots");
      const next = new Map<string, SavedRow>();
      for (const value of raw) {
        if (
          !isRecord(value) ||
          typeof value.uid !== "string" ||
          typeof value.gateAt !== "number" ||
          !Number.isFinite(value.gateAt)
        )
          throw Error("upload: invalid row snapshot");
        next.set(value.uid, value as unknown as SavedRow);
      }
      for (const row of [...rows.values()]) {
        const saved = next.get(row.uid);
        if (!saved) {
          dispose(row);
          continue;
        }
        row.gateAt = saved.gateAt;
        row.motion.restore(saved.motion);
        row.progressMotion.restore(saved.progressMotion);
        next.delete(row.uid);
      }
      pending = next;
    },
    destroy() {
      destroyed = true;
      for (const row of [...rows.values()]) dispose(row);
    },
  };
}
