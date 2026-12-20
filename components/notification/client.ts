import {
  type JSONValue,
  type NotificationArgs,
  type NotificationConfig,
  type NotificationRender,
  type PreparedContent,
  parseNotificationConfig,
  type SemanticStyle,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import { findPopupHost } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  prepareSemanticStyle,
  quote,
  type SemanticRule,
} from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/notificationstyles/rules.json";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import { type Operation, registerNotification } from "./control";
import { keyOf, read, type Source, validateOpen, validateSource } from "./descriptor";
import {
  blankSemantic,
  createTimer,
  mergeSemantic,
  mergeStyle,
  nativeIndex,
  nativeOpen,
  nativePositions,
  nonNullish,
  renderable,
} from "./logic";
import { type Key, nativeHolderDuration, nativeStack } from "./native_gen.mjs";
import { mountNoticeContent, rendererQueries } from "./reopen";

type Notice = {
  key: Key;
  args: NotificationArgs;
  request?: NotificationRender | undefined;
  defaultClose: boolean;
  source?: Source | undefined;
  prepared?: PreparedContent | undefined;
  times?: number;
};
type Row = {
  notice: Notice;
  node: HTMLDivElement;
  motion: ReturnType<typeof createPopupMotion>;
  timer: ReturnType<typeof createTimer>;
  hover: boolean;
  index: number;
  offset: number;
  serial: number;
  content: string;
  abort: AbortController;
  appliedAttrs: Set<string>;
  contentOwner: string | undefined;
  moving: boolean;
};
type List = {
  node: HTMLDivElement;
  content: HTMLDivElement;
  unlink: () => void;
  variables: () => void;
  hover: boolean;
  height: number;
  serial: number;
};

const identity = (key: Key): string => JSON.stringify([typeof key, String(key)]);
// rc-notification reconciles motions per placement, while the Holder
// updates and closes a single typed key across all placement lists.
const slot = (notice: Notice) => JSON.stringify([notice.args.placement, notice.key]);
const ownerFor = (holder: string, key: Key): string =>
  `${holder}-notice-${sha256(new TextEncoder().encode(identity(key))).slice(0, 24)}`;

export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const initial = read(root),
      c: NotificationConfig = structuredClone(initial.c),
      sources = initial.sources;
    let prefix = initial.prefix,
      hash = c.hashClass,
      queue: Notice[] = [],
      unique = 0,
      serial = 0,
      busy = false,
      restoring = false,
      ready = false,
      transferring = false,
      lastRules: SemanticRule[] = [];
    const rows = new Map<string, Row>(),
      lists = new Map<string, List>(),
      sequences = new Map<string, number>();
    const queries = rendererQueries(
      root,
      context,
      owner.signal,
      "notification",
      () => c.renderer,
      identity,
      keyOf,
      sequences,
    );
    // A dynamically mounted control can finish sizing after its notice was
    // measured. Keep the stack aligned to the live border boxes.
    const measured = new WeakMap<Element, { width: number; height: number }>();
    const sizesChanged = new ResizeObserver((entries) => {
      if (!ready || owner.signal.aborted) return;
      if (
        entries.some(({ target }) => {
          const size = measured.get(target);
          return (
            size &&
            target instanceof HTMLElement &&
            target.isConnected &&
            (target.offsetWidth !== size.width || target.offsetHeight !== size.height)
          );
        })
      )
        report(paint);
    });
    owner.cleanup(() => sizesChanged.disconnect());
    const retiring = new Set<Row>(),
      sheet = prepareSemanticStyle(root.id, [], []).own(root);
    owner.cleanup(sheet.dispose);
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const part = (node: HTMLElement, name: string) => {
      node.dataset.antgoNotificationPart = name;
      node.dataset.antgoNotificationPartOwner = root.id;
    };
    const selector = (name: string) =>
      `[data-antgo-notification-part-owner="${quote(root.id)}"][data-antgo-notification-part="${quote(name)}"]`.repeat(
        8,
      );
    const geometry = (part: string, properties: Record<string, string>): SemanticStyle => ({
      part,
      properties,
      order: Object.keys(properties),
    });
    const semanticRule = (name: string, style: SemanticStyle): SemanticRule => ({
      selector: selector(name),
      declarations: (style.order ?? Object.keys(style.properties).sort()).map((property) => [
        property,
        style.properties[property] ?? "",
        "",
      ]),
    });
    const template = (source: Source): HTMLTemplateElement => {
      const node = document.createElement("template");
      node.innerHTML = source.html;
      return node;
    };
    const role = (source: Source | undefined, name: string): DocumentFragment | undefined => {
      if (!source) return undefined;
      const role = [...template(source).content.children].find(
        (node) =>
          node instanceof HTMLTemplateElement && node.dataset.antgoNotificationRole === name,
      );
      return role instanceof HTMLTemplateElement ? role.content : undefined;
    };
    const scalar = (node: NotificationArgs["title"]): DocumentFragment => {
      const fragment = document.createDocumentFragment();
      if (node?.kind === "text") fragment.append(node.text ?? "");
      else if (node?.kind === "number") fragment.append(String(node.number));
      else if (node && !["undefined", "null", "bool"].includes(node.kind))
        throw Error("notification: scalar content requires a prepared source");
      return fragment;
    };
    const containerTarget = (): HTMLElement => {
      const explicit = c.container ? findPopupHost(c.container, root) : null;
      const inherited =
        !explicit && c.containerFallback ? findPopupHost(c.containerFallback, root) : null;
      const target = explicit || inherited || document.body;
      if (!(target instanceof HTMLElement))
        throw Error("notification: container must be an HTMLElement");
      return target;
    };
    const expandedList = (list: List, count: number) =>
      c.stack && (list.hover || count <= c.threshold);
    function listClasses(place: string, list: List, expanded: boolean) {
      list.node.className = [
        prefix,
        `${prefix}-list`,
        `${prefix}-${place}`,
        hash,
        root.dataset.antgoCssVar,
        `${prefix}-css-var`,
        c.rtl ? `${prefix}-rtl` : "",
        c.stack ? `${prefix}-stack` : "",
        expanded ? `${prefix}-stack-expanded` : "",
        list.hover ? `${prefix}-list-hovered` : "",
        c.semantics.classNames.list,
      ]
        .filter(Boolean)
        .join(" ");
    }
    function contentClasses(list: List, height: number) {
      list.content.className = [
        `${prefix}-list-content`,
        `${prefix}-list-content-${height < list.height ? "decrease" : "increase"}`,
        c.semantics.classNames.listContent,
      ]
        .filter(Boolean)
        .join(" ");
      list.height = height;
    }
    function rowClasses(row: Row, active: boolean, rootClass: string | undefined) {
      const args = row.notice.args;
      row.node.className = [
        `${prefix}-notice`,
        args.className,
        c.defaults.className,
        args.type ? `${prefix}-notice-${args.type}` : "",
        rootClass,
        args.closable !== false ? `${prefix}-notice-closable` : "",
        c.stack && active && row.index < c.threshold ? `${prefix}-notice-stack-in-threshold` : "",
        ...row.motion.classes(),
      ]
        .filter(Boolean)
        .join(" ");
    }
    function makeList(place: string): List {
      const node = document.createElement("div"),
        content = document.createElement("div");
      node.append(content);
      node.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
      node.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
      node.dataset.antgoCssVarUser = "";
      node.dataset.antgoNotificationStyle = "";
      const n = serial++;
      part(node, `list-${n}`);
      part(content, `listContent-${n}`);
      const list: List = {
        node,
        content,
        hover: false,
        height: 0,
        serial: n,
        unlink: () => {},
        variables: () => {},
      };
      listClasses(
        place,
        list,
        expandedList(
          list,
          queue.filter((item) => (item.args.placement ?? c.placement) === place).length,
        ),
      );
      contentClasses(list, 0);
      const target = containerTarget();
      target.append(node);
      list.unlink = linkPortal(node, root);
      list.variables = context.themes.registerComponentVariables(
        node,
        "Notification",
        `${prefix}-css-var`,
      );
      content.addEventListener(
        "mouseenter",
        () =>
          report(() => {
            list.hover = true;
            paint();
          }),
        { signal: owner.signal },
      );
      content.addEventListener(
        "mouseleave",
        () =>
          report(() => {
            list.hover = false;
            paint();
          }),
        { signal: owner.signal },
      );
      lists.set(place, list);
      return list;
    }
    function removeList(place: string, list: List) {
      if (lists.get(place) !== list) return;
      lists.delete(place);
      const previousBusy = busy;
      busy = true;
      try {
        list.variables();
        list.unlink();
        list.node.remove();
      } finally {
        busy = previousBusy;
      }
    }
    function fire(row: Row, name: string, binding: NotificationArgs["onClose"]) {
      if (binding) {
        const source = context.events.captureSource(root, row.node, binding.targets ?? []);
        context.events.emitOwned(root, source, `notification.${name}`, binding, {});
      }
    }
    function close(row: Row) {
      fire(row, "closableClose", row.notice.args.onClosableClose);
      fire(row, "close", row.notice.args.onClose);
      queue = queue.filter((item) => item.key !== row.notice.key);
      paint();
    }
    function setContent(row: Row) {
      if (row.notice.prepared) row.node.dataset.antgoContentOwner = row.notice.prepared.owner;
      else delete row.node.dataset.antgoContentOwner;
      const args = row.notice.args,
        source = row.notice.source,
        signature = JSON.stringify([
          source?.key,
          source?.html,
          args.title,
          args.description,
          args.icon,
          args.actions,
          args.closeIcon,
          args.closable,
          args.type,
          args.showProgress,
          args.duration,
          args.closeAttrs,
          row.notice.defaultClose,
          row.notice.prepared?.owner,
        ]);
      if (signature === row.content) return;
      const previousOwner = row.contentOwner,
        nextOwner = row.notice.prepared?.owner;
      const saved = context.captureTree(row.node);
      if (row.node.childNodes.length) context.destroyOwned(row.node);
      row.node.replaceChildren();
      row.content = signature;
      row.contentOwner = nextOwner;
      if (previousOwner && previousOwner !== nextOwner)
        context.events.afterCommit(() => context.releaseContent(previousOwner));
      const nodeFor = (name: "title" | "description" | "icon" | "actions" | "closeIcon") =>
        role(source, name) ?? scalar(args[name]);
      const piece = (name: string, body: DocumentFragment) => {
        const node = document.createElement("div");
        part(node, `${name}-${row.serial}`);
        node.className = `${prefix}-notice-${name}`;
        node.append(body);
        return node;
      };
      const title = nonNullish(args.title) ? piece("title", nodeFor("title")) : undefined;
      const description = nonNullish(args.description)
        ? piece("description", nodeFor("description"))
        : undefined;
      let body: HTMLElement | undefined;
      if (title && description) {
        body = piece("section", document.createDocumentFragment());
        body.append(title, description);
      } else body = title ?? description;
      const customIcon = renderable(args.icon),
        icon = customIcon
          ? nodeFor("icon")
          : args.type
            ? role(sources.get("defaults"), args.type)
            : undefined;
      if (icon) {
        const wrapper = piece("wrapper", document.createDocumentFragment()),
          iconNode = piece("icon", icon);
        if (!customIcon && args.type) iconNode.classList.add(`${prefix}-notice-icon-${args.type}`);
        wrapper.append(iconNode);
        if (body) wrapper.append(body);
        body = wrapper;
      }
      if (body) row.node.append(body);
      if (renderable(args.actions)) row.node.append(piece("actions", nodeFor("actions")));
      if (args.closable !== false) {
        const button = document.createElement("button");
        button.type = "button";
        part(button, `close-${row.serial}`);
        button.className = `${prefix}-notice-close`;
        button.setAttribute("aria-label", c.closeLabel);
        for (const [name, value] of Object.entries(args.closeAttrs ?? {}))
          button.setAttribute(name, value);
        const custom =
          !row.notice.defaultClose &&
          nonNullish(args.closeIcon) &&
          !(args.closeIcon?.kind === "bool" && !args.closeIcon.boolean);
        const inheritedScalar =
          args.closeIcon?.kind === "text" || args.closeIcon?.kind === "number";
        let closeBody: DocumentFragment;
        if (custom) closeBody = nodeFor("closeIcon");
        else if (inheritedScalar) closeBody = scalar(args.closeIcon);
        else
          closeBody =
            role(sources.get("defaults"), "closeIcon") ?? document.createDocumentFragment();
        const original = closeBody.childNodes.length === 1 ? closeBody.firstChild : undefined;
        if (original instanceof Element) {
          if (!original.hasAttribute("aria-label"))
            original.setAttribute("aria-label", c.closeLabel);
          for (const [name, value] of Object.entries(args.closeAttrs ?? {}))
            original.setAttribute(name, value);
        } else {
          const wrapper = document.createElement("span");
          wrapper.setAttribute("aria-label", c.closeLabel);
          for (const [name, value] of Object.entries(args.closeAttrs ?? {}))
            wrapper.setAttribute(name, value);
          wrapper.append(closeBody);
          closeBody.append(wrapper);
        }
        button.append(closeBody);
        button.addEventListener(
          "click",
          (event) => {
            event.preventDefault();
            event.stopPropagation();
            report(() => close(row));
          },
          { signal: row.abort.signal },
        );
        row.node.append(button);
      }
      const duration = readComputed(args.duration ?? c.duration);
      if (args.showProgress && typeof duration === "number" && duration > 0) {
        const progress = document.createElement("progress");
        progress.max = 100;
        progress.value = 100 - Math.min(Math.max(row.timer.snapshot().percent * 100, 0), 100);
        progress.className = `${prefix}-notice-progress`;
        part(progress, `progress-${row.serial}`);
        row.node.append(progress);
      }
      if (ready) {
        mountNoticeContent(row.node, context, saved);
      }
    }
    function makeRow(notice: Notice, list: List, index: number): Row {
      const node = document.createElement("div"),
        abort = new AbortController(),
        n = serial++;
      part(node, `root-${n}`);
      node.id = ownerFor(root.id, notice.key);
      node.dataset.antgoNotificationKey = identity(notice.key);
      node.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
      node.dataset.antgoThemeContextOnly = "";
      let row: Row;
      const motion = createPopupMotion({
        signal: abort.signal,
        name: () => `${prefix}-fade`,
        enabled: () => scope().result.token.motion !== false,
        appear: () => true,
        commit: (action) => report(action),
      });
      const timer = createTimer({
        signal: abort.signal,
        update: (percent) => {
          const progress = node.querySelector("progress");
          if (progress instanceof HTMLProgressElement)
            progress.value = 100 - Math.min(Math.max(percent * 100, 0), 100);
        },
        close: () => close(row),
        commit: (action) => report(action),
      });
      row = {
        notice,
        node,
        motion,
        timer,
        hover: false,
        index,
        offset: 0,
        serial: n,
        content: "",
        abort,
        appliedAttrs: new Set(),
        contentOwner: undefined,
        moving: false,
      };
      rows.set(slot(notice), row);
      node.addEventListener(
        "click",
        () => report(() => fire(row, "click", row.notice.args.onClick)),
        { signal: abort.signal },
      );
      node.addEventListener(
        "mouseenter",
        () =>
          report(() => {
            row.hover = true;
            paint();
          }),
        { signal: abort.signal },
      );
      node.addEventListener(
        "mouseleave",
        () =>
          report(() => {
            row.hover = false;
            paint();
          }),
        { signal: abort.signal },
      );
      motion.bind(node);
      motion.sync(true);
      rowClasses(row, true, mergeSemantic(c.semantics, notice.args.semantics).classNames.root);
      list.content.append(node);
      setContent(row);
      sizesChanged.observe(node, { box: "border-box" });
      return row;
    }
    function disposeRow(id: string, row: Row) {
      if (rows.get(id) !== row) return;
      rows.delete(id);
      sizesChanged.unobserve(row.node);
      measured.delete(row.node);
      retiring.delete(row);
      const previousBusy = busy;
      busy = true;
      try {
        row.abort.abort();
        row.motion.dispose();
        row.timer.dispose();
        context.destroyOwned(row.node);
        row.node.remove();
        if (row.contentOwner && !transferring) context.releaseContent(row.contentOwner);
      } finally {
        busy = previousBusy;
      }
    }
    function retire(id: string, row: Row) {
      if (retiring.has(row)) return;
      retiring.add(row);
      context.events.afterCommit(() => {
        retiring.delete(row);
        if (owner.signal.aborted || queue.some((item) => slot(item) === id) || rows.get(id) !== row)
          return;
        disposeRow(id, row);
        paint();
      });
    }
    function leavePlacement(row: Row, next: Notice) {
      if (row.moving) return;
      // The outgoing card remains visible for its own motion. Only the
      // destination may own live controls, DOM IDs and the Renderer scope.
      row.moving = true;
      row.node.inert = true;
      row.node.removeAttribute("id");
      if (
        !row.notice.source &&
        !row.node.querySelector("[id],[data-antgo-component],[data-antgo-region]")
      )
        return;
      context.destroyOwned(row.node);
      for (const child of row.node.querySelectorAll("*")) {
        for (const name of [
          "id",
          "name",
          "form",
          "data-antgo-component",
          "data-antgo-region",
          "data-antgo-theme",
          "data-antgo-content-owner",
        ])
          child.removeAttribute(name);
      }
      delete row.node.dataset.antgoContentOwner;
      const old = row.contentOwner;
      row.contentOwner = undefined;
      row.content = "";
      if (old && old !== next.prepared?.owner)
        context.events.afterCommit(() => context.releaseContent(old));
    }
    function paint() {
      if (c.stackBinding) c.stack = context.models.read(c.stackBinding, "boolean") as boolean;
      if (c.thresholdBinding) c.threshold = readNumberBinding(context.models, c.thresholdBinding);
      const [, stackConfig] = nativeStack(c.stack ? { threshold: c.threshold } : false);
      const theme = scope();
      hash = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "notification",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      const groups = new Map<string, Notice[]>();
      for (const item of queue) {
        const place = item.args.placement ?? c.placement;
        const group = groups.get(place) ?? [];
        group.push(item);
        groups.set(place, group);
      }
      const byKey = new Map(queue.map((item) => [item.key, item]));
      for (const [id, row] of rows) {
        const next = byKey.get(row.notice.key);
        if (next && slot(next) !== id) leavePlacement(row, next);
      }
      for (const place of groups.keys()) if (!lists.has(place)) makeList(place);
      const css: SemanticRule[] = [];
      for (const [place, list] of lists) {
        const notices = groups.get(place) ?? [],
          keys = notices.map((item) => ({ key: String(item.key) })),
          expanded = expandedList(list, notices.length),
          sizes: Record<string, { width: number; height: number }> = {};
        for (const notice of notices) {
          const id = slot(notice),
            row = rows.get(id) ?? makeRow(notice, list, nativeIndex(keys, notice.key) ?? 0);
          row.notice = notice;
          if (row.moving) {
            row.moving = false;
            row.node.inert = false;
            row.node.id = ownerFor(root.id, notice.key);
          }
          row.motion.sync(true);
          setContent(row);
          const semantic = mergeSemantic(c.semantics, notice.args.semantics);
          rowClasses(row, true, semantic.classNames.root);
          const provisional = semantic.styles.map((style) =>
            semanticRule(`${style.part}-${row.serial}`, style),
          );
          sheet.write(
            prepareSemanticStyle(root.id, [], [], {}, undefined, [
              ...lastRules,
              ...css,
              ...provisional,
            ]),
          );
          const size = { width: row.node.offsetWidth, height: row.node.offsetHeight };
          sizes[String(notice.key)] = size;
          measured.set(row.node, size);
        }
        const computed = getComputedStyle(list.content),
          gap = Number.parseFloat(computed.rowGap || computed.gap) || 0;
        const [positions, height, topHeight, topWidth] = nativePositions(
          notices,
          sizes,
          c.stack && !expanded ? stackConfig : undefined,
          gap,
        );
        listClasses(place, list, expanded);
        contentClasses(list, height);
        const listGeometry: Record<string, string> = {};
        if (c.top !== undefined) listGeometry["--notification-top"] = `${c.top}px`;
        if (c.bottom !== undefined) listGeometry["--notification-bottom"] = `${c.bottom}px`;
        css.push(
          semanticRule(
            `list-${list.serial}`,
            mergeStyle(
              "list",
              c.semantics.styles.find((s) => s.part === "list"),
              geometry("list", listGeometry),
            ),
          ),
        );
        css.push(
          semanticRule(
            `listContent-${list.serial}`,
            mergeStyle(
              "listContent",
              c.semantics.styles.find((s) => s.part === "listContent"),
              geometry("listContent", {
                height: `${height}px`,
                "--top-notificiation-height": `${topHeight ?? 0}px`,
                "--top-notificiation-width": `${topWidth ?? 0}px`,
              }),
            ),
          ),
        );
        for (const [id, row] of [...rows]) {
          if (row.node.parentNode !== list.content) continue;
          const active = notices.some((n) => slot(n) === id),
            args = row.notice.args;
          if (!active) {
            row.motion.sync(false);
            if (row.timer.snapshot().walking) row.timer.pause();
            if (!row.motion.displayed()) {
              retire(id, row);
              continue;
            }
          } else {
            row.index = nativeIndex(keys, row.notice.key) ?? row.index;
            row.offset = positions.get(String(row.notice.key)) ?? row.offset;
          }
          const semantic = mergeSemantic(c.semantics, args.semantics);
          for (const name of row.appliedAttrs) row.node.removeAttribute(name);
          if (!row.moving) row.node.id = ownerFor(root.id, row.notice.key);
          row.appliedAttrs = new Set(Object.keys(args.attrs));
          for (const [name, value] of Object.entries(args.attrs))
            if (!row.moving || name.toLowerCase() !== "id") row.node.setAttribute(name, value);
          if (row.moving) row.node.inert = true;
          rowClasses(row, active, semantic.classNames.root);
          row.node.setAttribute("role", args.role);
          row.node.dataset.notificationIndex = String(row.index);
          for (const part of [
            "wrapper",
            "title",
            "description",
            "actions",
            "icon",
            "section",
            "close",
            "progress",
          ]) {
            const node = row.node.querySelector<HTMLElement>(
              `[data-antgo-notification-part="${part}-${row.serial}"]`,
            );
            if (node) {
              node.className = [
                `${prefix}-notice-${part}`,
                semantic.classNames[part],
                part === "icon" && !renderable(args.icon) && args.type
                  ? `${prefix}-notice-icon-${args.type}`
                  : "",
              ]
                .filter(Boolean)
                .join(" ");
            }
          }
          for (const style of semantic.styles)
            css.push(
              semanticRule(
                `${style.part}-${row.serial}`,
                style.part === "root"
                  ? mergeStyle(
                      "root",
                      geometry("root", { "--notification-index": String(row.index) }),
                      style,
                      geometry("root", { "--notification-y": `${row.offset}px` }),
                    )
                  : style,
              ),
            );
          row.motion.afterPaint();
          if (active && !restoring)
            row.timer.set(
              readComputed(args.duration ?? c.duration),
              (args.pauseOnHover ?? c.pauseOnHover) && (row.hover || (c.stack && list.hover)),
            );
        }
        if (notices.length === 0 && !list.content.children.length) removeList(place, list);
      }
      lastRules = css;
      sheet.write(prepareSemanticStyle(root.id, [], [], {}, undefined, css));
    }
    const notice = (
      args: NotificationArgs,
      source?: Source,
      prepared?: PreparedContent,
    ): Notice => {
      const key = keyOf(args.key) ?? `rc-notification-${unique++}`;
      const merged = {
        ...c.defaults,
        ...args,
        placement: args.placement ?? c.placement,
        duration: args.duration ?? c.duration,
        showProgress: args.showProgress ?? c.showProgress,
        pauseOnHover: args.pauseOnHover ?? c.pauseOnHover,
        semantics: args.semantics ?? blankSemantic(),
      };
      return {
        key,
        args: merged,
        defaultClose: args.closeIcon === undefined,
        ...(source ? { source } : {}),
        ...(prepared ? { prepared } : {}),
      };
    };
    function apply(op: Operation) {
      if (op.kind === "notification.open") {
        let args = op.data.args,
          source: Source | undefined;
        if (op.data.source !== undefined) {
          source = sources.get(op.data.source);
          if (!source || op.data.source === "defaults")
            throw Error("notification: undeclared source");
          const index = [...sources.keys()]
            .filter((key) => key !== "defaults")
            .indexOf(op.data.source);
          args = c.sources[index];
        }
        if (!args) throw Error("notification: open requires Args or a declared source");
        if (op.data.prepared) {
          const prepared = op.data.prepared,
            key = keyOf(args.key);
          if (key === undefined || prepared.owner !== ownerFor(root.id, key))
            throw Error("notification: prepared owner mismatch");
          const fragment = document.createElement("template");
          fragment.innerHTML = prepared.html;
          validateSource(fragment.content);
          const sourceNode = fragment.content.firstElementChild;
          if (
            !(sourceNode instanceof HTMLTemplateElement) ||
            sourceNode.dataset.antgoNotificationSource !== prepared.source
          )
            throw Error("notification: invalid dynamic source");
          source = { key: prepared.source, html: sourceNode.innerHTML };
        }
        const item = notice(args, source, op.data.prepared);
        if (item.prepared) item.request = queries.current(item.key)?.request;
        queue = nativeOpen(queue, item, c.maxCount);
      } else if (op.kind === "notification.destroy") {
        const key = keyOf(op.data.key);
        if (key === undefined) {
          queue = [];
          for (const k of sequences.keys()) sequences.set(k, (sequences.get(k) ?? 0) + 1);
        } else {
          queue = queue.filter((item) => item.key !== key);
          const id = identity(key);
          sequences.set(id, (sequences.get(id) ?? 0) + 1);
        }
      } else if (op.kind === "notification.config") {
        const next = op.data;
        for (const name of [
          "top",
          "bottom",
          "maxCount",
          "duration",
          "placement",
          "showProgress",
          "pauseOnHover",
          "rtl",
          "container",
        ] as const) {
          const value = next[name];
          if (value !== undefined)
            Object.assign(c, {
              [name]:
                name === "duration"
                  ? computedValue(nativeHolderDuration(readComputed(value)))
                  : value,
            });
        }
        if (next.prefix !== undefined) prefix = next.prefix;
        if (next.closeIcon !== undefined) c.defaults.closeIcon = next.closeIcon;
        if (next.closable !== undefined) c.defaults.closable = next.closable;
        for (const list of lists.values()) {
          const target = containerTarget();
          target.append(list.node);
        }
      } else {
        queries.submit(op.data);
      }
      paint();
      if (op.kind === "notification.open" && op.data.prepared && op.data.args) {
        const key = keyOf(op.data.args.key);
        if (key !== undefined) {
          const notice = queue.find((item) => item.key === key);
          const row = notice && rows.get(slot(notice));
          if (row) queries.restore(identity(key), row.node, row.timer);
        }
      }
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      config: structuredClone(c) as unknown as JSONValue,
      theme: root.dataset.antgoTheme ?? "",
      prefix,
      unique,
      queue: queue.map((item) => ({
        key: computedValue(item.key),
        args: item.args as unknown as JSONValue,
        source: item.source ?? null,
        request: (item.request as unknown as JSONValue) ?? null,
        prepared: (item.prepared as unknown as JSONValue) ?? null,
        times: item.times ?? 0,
        defaultClose: item.defaultClose,
      })),
      rows: [...rows].map(([id, row]) => ({
        id: row.moving ? null : identity(row.notice.key),
        slot: id,
        hover: row.hover,
        index: row.index,
        offset: row.offset,
        motion: row.motion.snapshot(),
        timer: row.timer.snapshot(),
      })),
      lists: [...lists].map(([placement, list]) => ({
        placement,
        hover: list.hover,
        height: list.height,
      })),
    });
    function restore(raw: JSONValue, rollback = false) {
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        !Array.isArray(raw.queue) ||
        !Array.isArray(raw.rows) ||
        !Array.isArray(raw.lists) ||
        typeof raw.prefix !== "string" ||
        !Number.isSafeInteger(raw.unique)
      )
        throw Error("notification: invalid snapshot");
      if (rollback) {
        const next = parseNotificationConfig(raw.config);
        Object.assign(c, next);
        prefix = raw.prefix;
      }
      unique = raw.unique as number;
      const moving = !rollback && raw.theme !== (root.dataset.antgoTheme ?? "");
      const previousRows = raw.rows;
      queue = raw.queue
        .filter((item) => {
          if (!moving || !isRecord(item) || item.prepared === null) return true;
          queries.move(item, previousRows);
          return false;
        })
        .map((item) => {
          if (!isRecord(item) || typeof item.defaultClose !== "boolean")
            throw Error("notification: invalid queue snapshot");
          const args = item.args as unknown as NotificationArgs,
            key = keyOf(item.key as NotificationArgs["key"]);
          if (key === undefined) throw Error("notification: invalid queue key");
          const savedSource = item.source === null ? undefined : (item.source as Source),
            prepared = item.prepared === null ? undefined : (item.prepared as PreparedContent);
          if (savedSource && !prepared) {
            const source = sources.get(savedSource.key),
              index = [...sources.keys()]
                .filter((key) => key !== "defaults")
                .indexOf(savedSource.key),
              current = c.sources[index];
            if (!source || !current || keyOf(current.key) !== key)
              throw Error("notification: restored finite source is not declared");
            return { ...notice(current, source), times: item.times as number };
          }
          return {
            key,
            args,
            source: savedSource,
            request: queries.retained(raw.config, item.request),
            prepared,
            times: item.times as number,
            defaultClose: item.defaultClose,
          };
        });
      restoring = true;
      try {
        paint();
        for (const state of raw.rows) {
          if (!isRecord(state) || typeof state.slot !== "string")
            throw Error("notification: invalid row snapshot");
          const row = rows.get(state.slot);
          if (!row) continue;
          row.hover = state.hover as boolean;
          row.index = state.index as number;
          row.offset = state.offset as number;
          row.motion.restore(state.motion);
          row.timer.restore(state.timer as ReturnType<Row["timer"]["snapshot"]>);
        }
        for (const state of raw.lists) {
          if (!isRecord(state) || typeof state.placement !== "string")
            throw Error("notification: invalid list snapshot");
          const list = lists.get(state.placement);
          if (list) {
            list.hover = state.hover as boolean;
            list.height = state.height as number;
          }
        }
        paint();
      } finally {
        restoring = false;
      }
    }
    function checkpoint(captureNative = false, captureModels = false): () => void {
      const saved = snapshot(),
        doms = [...lists.values()].map((list) => checkpointDOM(list.node)),
        tree = context.captureTree(root),
        models = captureModels ? context.models.snapshot() : undefined,
        focus = captureFocus(),
        beforeRows = new Map(rows),
        rowState = new Map(
          [...rows.values()].map((row) => [
            row,
            {
              notice: row.notice,
              moving: row.moving,
              content: row.content,
              contentOwner: row.contentOwner,
              appliedAttrs: new Set(row.appliedAttrs),
            },
          ]),
        ),
        regions = [...lists.values()].map((list) => context.checkpointRegions(list.node)),
        requests = new Map(sequences),
        beforeLists = new Map(lists),
        native = captureNative ? context.checkpointNative() : () => {};
      return () => {
        for (const [id, row] of [...rows]) if (!beforeRows.has(id)) disposeRow(id, row);
        for (const [place, list] of [...lists])
          if (!beforeLists.has(place)) removeList(place, list);
        if (models !== undefined) context.models.restore(models);
        for (const undo of doms) undo();
        for (const [row, state] of rowState) Object.assign(row, state);
        for (const undo of regions) undo();
        sequences.clear();
        for (const [id, value] of requests) sequences.set(id, value);
        for (const [id, row] of beforeRows) rows.set(id, row);
        for (const [place, list] of beforeLists) lists.set(place, list);
        restore(saved, true);
        for (const list of lists.values()) context.mountOwned(list.node);
        context.restoreTree(root, tree);
        native();
        restoreFocus(focus);
      };
    }
    function transaction(action: () => void) {
      if (owner.signal.aborted) return;
      if (busy) {
        action();
        return;
      }
      const undo = checkpoint(true, true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        paint();
        batch.commit();
      } catch (error) {
        const failures = [error];
        for (const run of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            run();
          } catch (failure) {
            failures.push(failure);
          }
        throw failures.length === 1
          ? error
          : new AggregateError(failures, "notification: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function report(action: () => void) {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    }
    const unregister = registerNotification(root, {
      contentTarget(owner) {
        return [...rows.values()].find(
          (row) =>
            !row.moving && (ownerFor(root.id, row.notice.key) === owner || row.node.id === owner),
        )?.node;
      },
      contentDescriptions() {
        const prepared = new Map<string, PreparedContent>();
        for (const item of queue)
          if (item.prepared) prepared.set(item.prepared.owner, item.prepared);
        for (const row of rows.values())
          if (!row.moving && row.notice.prepared)
            prepared.set(row.notice.prepared.owner, row.notice.prepared);
        return [...prepared.values()].map((value) => structuredClone(value));
      },
      prepare(op) {
        if (op.kind === "notification.open") validateOpen(op.data, sources);
        let undo: (() => void) | undefined;
        return {
          commit() {
            undo = checkpoint();
            transaction(() => apply(op));
          },
          rollback() {
            undo?.();
            undo = undefined;
          },
        };
      },
    });
    owner.cleanup(() => {
      unregister();
      context.events.cancel(root, "notification.render");
      for (const [id, row] of [...rows]) disposeRow(id, row);
      for (const [place, list] of [...lists]) removeList(place, list);
    });
    owner.cleanup(
      context.models.subscribe(() => {
        if (ready && !busy) report(paint);
      }, [c.stackBinding, c.thresholdBinding]),
    );
    context.themes.observe(
      root,
      () => {
        if (ready) report(paint);
      },
      { signal: owner.signal, tokens: ["motion"] },
    );
    paint();
    ready = true;
    return {
      update: () => paint(),
      snapshot,
      // Lifecycle's second argument identifies a replacement root, not rollback.
      restore: (raw) => restore(raw),
      restoreOwned: (snapshots) => {
        queries.children(snapshots);
        for (const list of lists.values()) context.restoreTree(list.node, snapshots);
      },
      native: { snapshot, restore: (raw) => restore(raw, true), checkpoint: () => checkpoint() },
      prepareRemoval(change) {
        const candidates = change.added.flatMap((tree) => [
          ...(tree instanceof HTMLElement ? [tree] : []),
          ...tree.querySelectorAll<HTMLElement>('[data-antgo-component="notification"]'),
        ]);
        const next = candidates.find(
          (candidate) =>
            candidate.id === root.id &&
            candidate.dataset.antgoComponent === "notification" &&
            !!root.dataset.antgoStateKey &&
            candidate.dataset.antgoStateKey === root.dataset.antgoStateKey &&
            !change.reset?.some((tree) => tree === candidate || logicalContains(tree, candidate)),
        );
        const previous = transferring;
        return {
          commit() {
            transferring = !!next;
          },
          rollback() {
            transferring = previous;
          },
        };
      },
    };
  });
