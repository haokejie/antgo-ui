import {
  type JSONValue,
  type MenuConfig,
  parseMenuConfig,
} from "../../internal/browser/generated/protocol";
import type { EventSource } from "../../internal/browser/runtime/events";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerFocusControl } from "../../internal/browser/shared/focus-control";
import { equalJSON } from "../../internal/browser/shared/json";
import { readSiderState } from "../../internal/browser/shared/layout-frame";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import {
  notifyMenuCandidateHover,
  notifyMenuCandidateSelect,
  observeMenuCandidateParent,
  readMenuCandidateParent,
} from "../../internal/browser/shared/menu-candidate-parent";
import {
  observeMenuControlledParent,
  readMenuControlledFrame,
  readMenuControlledParent,
} from "../../internal/browser/shared/menu-controlled-parent";
import { notifyMenuParent } from "../../internal/browser/shared/menu-parent";
import { calculateOverflow, type OverflowState } from "../../internal/browser/shared/overflow";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  prepareSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import {
  refreshTooltipGate,
  registerTooltipGate,
} from "../../internal/browser/shared/tooltip-gate";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/menustyles/rules.json";
import { controlledItems } from "./controlled-parent";
import { changeOpen, keyboardOffset, keyPath, type Mode, OVERFLOW_KEY, selectKeys } from "./logic";
import { createSubmenu } from "./popup";

const publicParts = [
  "root",
  "itemTitle",
  "list",
  "item",
  "itemIcon",
  "itemContent",
  "popup.root",
  "subMenu.item",
  "subMenu.itemTitle",
  "subMenu.list",
  "subMenu.itemContent",
  "subMenu.itemIcon",
];
function keys(raw: unknown): string[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.some((value) => typeof value !== "string"))
    throw Error("menu: keys require string[]");
  return [...raw];
}
function walk(tree: ParentNode, visit: (node: HTMLElement) => void) {
  for (const node of tree.querySelectorAll<HTMLElement>("*")) {
    visit(node);
    if (node instanceof HTMLTemplateElement) walk(node.content, visit);
  }
}
function read(root: HTMLElement, context: ComponentContext) {
  const config = parseMenuConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    bank = root.nextElementSibling;
  if (
    !(root instanceof HTMLUListElement) ||
    !(bank instanceof HTMLElement) ||
    bank.dataset.antgoMenuBank !== root.id ||
    root.dataset.antgoMenuOwner !== root.id ||
    root.getAttribute("role") !== "menu"
  )
    throw Error("menu: invalid root/source bank");
  const rows = new Map<number, HTMLElement>(),
    titles = new Map<number, HTMLElement>(),
    candidates = new Map<number, HTMLTemplateElement>();
  const collect = (node: HTMLElement) => {
    if (node.dataset.antgoMenuIndex !== undefined) {
      const index = Number(node.dataset.antgoMenuIndex);
      if (!Number.isSafeInteger(index) || !config.items[index] || rows.has(index))
        throw Error("menu: invalid item ownership");
      rows.set(index, node);
    }
    if (node.dataset.antgoMenuTitle !== undefined) {
      const index = Number(node.dataset.antgoMenuTitle);
      if (!Number.isSafeInteger(index) || titles.has(index))
        throw Error("menu: invalid title ownership");
      titles.set(index, node);
    }
  };
  if (config.primitive) {
    for (const node of root.children) {
      if (!(node instanceof HTMLLIElement)) throw Error("menu: invalid live candidate row");
      collect(node);
    }
    for (const source of bank.querySelectorAll<HTMLTemplateElement>(
      ":scope > template[data-antgo-menu-candidate-source]",
    )) {
      const index = Number(source.dataset.antgoMenuCandidateSource),
        item = config.items[index],
        row = source.content.firstElementChild;
      if (
        !Number.isSafeInteger(index) ||
        !item ||
        item.type !== "item" ||
        item.parent !== -1 ||
        item.children.length !== 0 ||
        !config.roots.includes(index) ||
        candidates.has(index) ||
        source.content.childElementCount !== 1 ||
        !(row instanceof HTMLLIElement) ||
        row.dataset.antgoMenuIndex !== String(index) ||
        row.dataset.antgoMenuKey !== item.key ||
        row.getAttribute("role") !== "menuitem"
      )
        throw Error("menu: invalid pristine candidate source");
      candidates.set(index, source);
    }
    if (candidates.size !== config.items.length || candidates.size !== config.roots.length)
      throw Error("menu: incomplete candidate sources");
    for (const [index, row] of rows)
      if (row.dataset.antgoMenuKey !== config.items[index]?.key || !candidates.has(index))
        throw Error("menu: invalid candidate row ownership");
  } else {
    walk(root, collect);
    walk(bank, collect);
  }
  const more = root.querySelector<HTMLElement>(":scope > [data-antgo-menu-overflow]");
  if (more) rows.set(-1, more);
  const seen = new Set<string>();
  for (const [index, item] of config.items.entries()) {
    if (
      !Number.isInteger(item.parent) ||
      item.parent >= index ||
      item.parent < -1 ||
      item.children.some(
        (child) => !Number.isInteger(child) || child <= index || child >= config.items.length,
      )
    )
      throw Error("menu: invalid tree");
    if ((item.type === "item" || item.type === "submenu") && seen.has(item.key))
      throw Error("menu: duplicate key");
    if (item.type === "item" || item.type === "submenu") seen.add(item.key);
    validateDOMEvents(item.events);
    if (item.parent < 0 && !config.roots.includes(index)) throw Error("menu: missing root index");
  }
  for (const index of config.roots)
    if (!config.primitive && !rows.has(index)) throw Error("menu: missing root item");
  validateDOMEvents(config.events);
  for (const [binding, codec] of [
    [config.selectedBinding, config.selectedCodec],
    [config.openBinding, config.openCodec],
  ] as const) {
    if (binding && (!codec || !equalJSON(codec, context.models.source(binding).codec)))
      throw Error("menu: binding codec mismatch");
  }
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  const parts = [
    ...publicParts,
    ...config.items.flatMap((_item, index) =>
      ["root", "title", "content", "icon", "group-title", "group-list", "popup"].map(
        (part) => `item-${index}-${part}`,
      ),
    ),
  ];
  const styles = prepareSemanticStyle(root.id, config.semantics, parts, {
    ownerWeight: 8,
    namespace: "menu",
  });
  return { config, prefix, bank, rows, titles, candidates, more, styles };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zero !== "boolean")
    throw Error("menu: invalid projected style mode");
  root.dataset.antgoMenuZero = String(previous.zero);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root, context),
      { config, prefix, bank, rows, titles, candidates, more } = c;
    const declaredItems = config.items,
      declaredRoots = config.roots,
      controlledBank = document.createElement("template");
    controlledBank.dataset.antgoMenuControlledBank = root.id;
    let controlled = false;
    const rowDisposers = new Map<number, { row: HTMLElement; dispose: () => void }>();
    owner.cleanup(() => {
      for (const registration of rowDisposers.values()) registration.dispose();
      rowDisposers.clear();
    });
    owner.cleanup(c.styles.mount(root));
    owner.cleanup(linkPortal(bank, root));
    const nativeCapture = () => context.checkpointNative();
    const sourceKeys = (kind: "selected" | "open"): string[] | undefined => {
      const parent = readMenuControlledFrame(root);
      if (parent) return [...(kind === "selected" ? parent.selectedKeys : parent.openKeys)];
      const binding = kind === "selected" ? config.selectedBinding : config.openBinding;
      if (binding) {
        const source = context.models.source(binding),
          codec = kind === "selected" ? config.selectedCodec : config.openCodec;
        if (!codec || !equalJSON(codec, source.codec)) throw Error("menu: changed binding codec");
        const raw = logicalValue(codec, source.value);
        return raw === undefined ? undefined : keys(raw);
      }
      return (kind === "selected" ? config.selectedControlled : config.openControlled)
        ? keys(kind === "selected" ? config.selectedKeys : config.openKeys)
        : undefined;
    };
    let innerSelected = keys(config.defaultSelectedKeys),
      innerOpen = keys(config.defaultOpenKeys),
      lastSelected = sourceKeys("selected"),
      lastOpen = sourceKeys("open"),
      active: string | undefined,
      inlineCache = keys(sourceKeys("open") ?? innerOpen),
      busy = false,
      repaint = false,
      navFrame = 0,
      navKey: string | undefined,
      navDelay = 0;
    const selected = () => sourceKeys("selected") ?? innerSelected,
      opened = () => sourceKeys("open") ?? innerOpen;
    const activeKey = () =>
      config.primitive ? readMenuCandidateParent(root)?.activeKey : (config.activeKey ?? active);
    const sider = config.sider ? document.getElementById(config.sider.owner) : undefined;
    if (
      config.sider &&
      (!(sider instanceof HTMLElement) || sider.dataset.antgoLayoutKind !== "sider")
    )
      throw Error("menu: invalid Sider owner");
    const collapsed = () =>
      config.inlineCollapsedControlled
        ? config.inlineCollapsed
        : sider
          ? readSiderState(sider)[0]
          : config.inlineCollapsed;
    const tooltipEnabled = () => collapsed() || (sider ? readSiderState(sider)[0] : false);
    const mode = (): Mode =>
      collapsed() && (config.mode === "inline" || config.mode === "vertical")
        ? "vertical"
        : (config.mode as Mode);
    let lastMode = mode(),
      lastCollapsed = collapsed(),
      lastTooltip = tooltipEnabled();
    const projected = root.dataset.antgoMenuZero;
    if (projected !== undefined && projected !== "true" && projected !== "false")
      throw Error("menu: invalid style mode");
    let zero = projected === undefined ? config.zeroRuntime : projected === "true",
      hash = config.hashClass;
    delete root.dataset.antgoMenuZero;
    const disabled = () =>
      config.disabled ||
      (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
    const stateKey = () => (collapsed() ? "collapsed" : "expanded");
    const currentState = () => {
      const state = config.semantics.find((state) => state.key === stateKey());
      if (!state) throw Error("menu: missing semantic profile");
      return state;
    };
    const sourceBases = new Map<HTMLElement, string>();
    const semanticClasses = new WeakMap<HTMLElement, Set<string>>();
    const capturePart = (node: HTMLElement) => {
      const part = node.dataset.antgoMenuSemanticSource ?? node.dataset.antgoMenuPart;
      if (part && node.dataset.antgoMenuPartOwner === root.id && !sourceBases.has(node)) {
        const semantic = currentState().classNames[part] ?? "";
        const remove = new Set(semantic.split(/\s+/));
        sourceBases.set(node, [...node.classList].filter((name) => !remove.has(name)).join(" "));
        semanticClasses.set(node, new Set(semantic.split(/\s+/).filter(Boolean)));
      }
    };
    const captureParts = (tree: ParentNode) => walk(tree, capturePart);
    captureParts(root);
    if (!config.primitive) captureParts(bank);
    const callerClasses = new Set((root.dataset.antgoCssVarCaller ?? "").split(/\s+/));
    const rootDynamic = new Set([
      hash,
      root.dataset.antgoCssVar ?? "",
      ...(currentState().classNames.root ?? "").split(/\s+/),
      `${prefix}-inline`,
      `${prefix}-vertical`,
      `${prefix}-horizontal`,
      `${prefix}-inline-collapsed`,
    ]);
    const rootBase = [...root.classList].filter(
      (name) => callerClasses.has(name) || !rootDynamic.has(name),
    );
    const overflowed = new Set<number>(),
      widths = new Map<number, number>(),
      anchors = new Map<number, Comment>(),
      placeholders = new Map<number, HTMLElement>();
    let overflow: OverflowState = { displayCount: null, suffixFixedStart: null, restReady: false };
    for (const index of config.roots) {
      const node = rows.get(index);
      if (node?.parentNode === root) {
        const anchor = document.createComment(`menu:${index}`);
        node.after(anchor);
        anchors.set(index, anchor);
      }
    }
    const geometryCSS = ownMutableStyle(root, "overflow", "/* Menu overflow */");
    owner.cleanup(geometryCSS.dispose);
    const popups = new Map<number, ReturnType<typeof createSubmenu>>(),
      tooltips = new Map<HTMLElement, () => void>(),
      tooltipSources = new WeakMap<HTMLElement, HTMLElement>(),
      childrenActive = new Set<number>(),
      timers = new Map<
        string,
        { at: number; timer: ReturnType<typeof setTimeout>; open: boolean }
      >();
    const itemIndex = (key: string) =>
      config.items.findIndex(
        (item) => item.key === key && (item.type === "item" || item.type === "submenu"),
      );
    const path = (index: number) =>
      index === -1 ? [OVERFLOW_KEY] : keyPath(config.items, index, overflowed);
    const descendants = (key: string) =>
      new Set(
        config.items
          .filter((_item, index) => path(index).includes(key))
          .map((item) => item.key)
          .filter((current) => current !== key),
      );
    let callbackSource: EventSource | undefined;
    const callbackTargets = [
      ...new Set(
        [
          config.onClick,
          config.onSelect,
          config.onDeselect,
          config.onOpenChange,
          config.onKeyDown,
          ...config.items.flatMap((item) => [
            item.onClick,
            item.onMouseEnter,
            item.onMouseLeave,
            item.onTitleClick,
            item.onTitleMouseEnter,
            item.onTitleMouseLeave,
          ]),
        ].flatMap((binding) => binding?.targets ?? []),
      ),
    ];
    const publish = (kind: string, binding: MenuConfig["onClick"], data: JSONValue) => {
      if (!binding) return;
      if (config.parentOwner === undefined) context.events.emit(root, kind, binding, data);
      else {
        let source = callbackSource;
        // 模式/模型刷新也会发布openChange；没有用户事务时在当前连通树捕获。
        if (!source) {
          const parent = root.ownerDocument.getElementById(config.parentOwner);
          if (!(parent instanceof HTMLElement)) throw Error("menu: missing parent element");
          source = context.events.captureSource(parent, root, binding.targets);
        }
        context.events.emitOwned(source.owner, source, kind, binding, data);
      }
    };
    const updateModel = (kind: "selected" | "open", next: string[]) => {
      const parent = readMenuControlledParent(root);
      if (parent) {
        if (kind === "selected") parent.select(next);
        else parent.open(next);
        return;
      }
      const binding = kind === "selected" ? config.selectedBinding : config.openBinding;
      if (binding) {
        const source = context.models.source(binding);
        context.models.write(binding, storedValue(source.codec, next));
      }
      if (kind === "selected") innerSelected = next;
      else innerOpen = next;
    };
    const openKey = (key: string, visible: boolean) => {
      const old = opened(),
        next = changeOpen(old, key, visible, mode(), descendants(key));
      if (equalJSON(old, next)) return;
      updateModel("open", next);
      publish("menu.openChange", config.onOpenChange, next);
      if (mode() === "inline") inlineCache = [...next];
    };
    function cancelTimer(key: string) {
      const timer = timers.get(key);
      if (timer) clearTimeout(timer.timer);
      timers.delete(key);
    }
    function request(key: string, visible: boolean, delay: number) {
      cancelTimer(key);
      if (delay === 0) {
        openKey(key, visible);
        return;
      }
      queueTimer(key, visible, delay * 1000);
    }
    function queueTimer(key: string, visible: boolean, milliseconds: number) {
      cancelTimer(key);
      const at = Date.now() + Math.max(0, milliseconds),
        timer = setTimeout(
          () => {
            timers.delete(key);
            report(() => transaction(() => openKey(key, visible), true));
          },
          Math.max(0, at - Date.now()),
        );
      timers.set(key, { at, timer, open: visible });
    }
    function adoptTooltips() {
      for (const wrapper of bank.querySelectorAll<HTMLTemplateElement>(
        "template[data-antgo-menu-tooltip]",
      )) {
        const index = Number(wrapper.dataset.antgoMenuTooltip);
        const row = rows.get(index);
        if (!row?.isConnected || !logicalContains(root, row)) continue;
        for (const source of [...wrapper.content.children])
          if (source instanceof HTMLElement) {
            row.after(source);
            const dispose = registerTooltipGate(source, { enabled: tooltipEnabled });
            tooltips.set(source, dispose);
            tooltipSources.set(row, source);
            context.mountOwned(source);
          }
      }
    }
    function placeTooltip(row: HTMLElement) {
      const source = tooltipSources.get(row);
      if (source && tooltips.has(source) && row.nextElementSibling !== source) row.after(source);
    }
    function onMounted() {
      placeControlledRows();
      hookFrames();
      if (!config.primitive) captureParts(bank);
      for (const controller of popups.values())
        if (controller.frame) {
          readMenuControlledParent(root)?.prepare?.(controller.frame);
          captureParts(controller.frame);
        }
      adoptTooltips();
    }
    function makePopup(index: number) {
      const row = rows.get(index),
        title = titles.get(index);
      if (!row || !title) return;
      const key = index === -1 ? OVERFLOW_KEY : config.items[index]?.key;
      if (key === undefined) throw Error("menu: missing submenu key");
      const controller = createSubmenu({
        root,
        bank,
        index,
        key,
        row,
        title,
        config,
        prefix,
        context,
        signal: owner.signal,
        state: stateKey,
        mode: () => {
          if (mode() === "horizontal" && index !== -1 && path(index).length > 1) return "vertical";
          return mode();
        },
        rtl: () => root.classList.contains(`${prefix}-rtl`),
        enabled: () =>
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
        commit: (run) => report(() => transaction(run)),
        onMounted,
        enter() {
          for (const parentKey of path(index)) cancelTimer(parentKey);
          if (!disabled() && !config.items[index]?.disabled) childrenActive.add(index);
          paint();
        },
        leave(event) {
          const next = event.relatedTarget;
          // Portal siblings do not bubble mouseleave through their logical parents.
          report(() =>
            transaction(() => {
              for (const parentKey of path(index)) {
                const parentIndex = parentKey === OVERFLOW_KEY ? -1 : itemIndex(parentKey);
                const parent = rows.get(parentIndex);
                if (parent && next instanceof Node && logicalContains(parent, next)) continue;
                childrenActive.delete(parentIndex);
                if (mode() !== "inline" && config.trigger === "hover")
                  request(parentKey, false, config.closeDelay);
              }
            }),
          );
        },
      });
      popups.set(index, controller);
      owner.cleanup(controller.dispose);
    }
    for (const [index, item] of config.items.entries())
      if (item.type === "submenu") makePopup(index);
    if (more) {
      makePopup(-1);
      const ul = document.createElement("ul");
      ul.id = `${root.id}-rc-menu-more-popup`;
      ul.role = "menu";
      ul.dataset.menuList = "true";
      ul.dataset.antgoMenuList = "-1";
      ul.dataset.antgoMenuListOwner = root.id;
      bank.append(ul);
      popups.get(-1)?.setList(ul);
    }
    function theme() {
      if (config.primitive) return;
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!zero && !config.suppressStructuralStyle)
        activateStructuralStyle(
          "menu",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
          config.iconPrefix,
        );
    }
    function disposeRow(index: number, row: HTMLElement) {
      const registration = rowDisposers.get(index);
      if (registration?.row === row) {
        rowDisposers.delete(index);
        registration.dispose();
      }
    }
    function removeCandidateRow(index: number, row: HTMLElement) {
      if (rows.get(index) !== row) return;
      rows.delete(index);
      disposeRow(index, row);
      for (const node of sourceBases.keys())
        if (node === row || row.contains(node)) sourceBases.delete(node);
      row.remove();
      context.destroyOwned(row);
    }
    function syncCandidateRows() {
      if (!config.primitive || owner.signal.aborted) return;
      const wanted = readMenuCandidateParent(root)?.keys ?? [],
        indices = wanted.map((key) => {
          const index = itemIndex(key);
          if (index < 0 || !candidates.has(index)) throw Error("menu: unknown candidate key");
          return index;
        }),
        retained = new Set(indices);
      for (const [index, row] of [...rows])
        if (!retained.has(index)) removeCandidateRow(index, row);
      for (const [position, index] of indices.entries()) {
        let row = rows.get(index);
        const fresh = !row;
        if (!row) {
          const source = candidates.get(index);
          if (!source) throw Error("menu: missing candidate source");
          const clone = source.content.cloneNode(true) as DocumentFragment;
          const element = clone.firstElementChild;
          if (!(element instanceof HTMLLIElement)) throw Error("menu: invalid candidate clone");
          row = element;
          rows.set(index, row);
        }
        if (root.children[position] !== row)
          root.insertBefore(row, root.children[position] ?? null);
        if (fresh) {
          capturePart(row);
          captureParts(row);
          mountRow(index, row);
          // mountPrepared collected the initially empty Menu before its mount;
          // only the Menu can admit newly materialized child controllers.
          context.mountOwned(row);
        }
      }
    }
    function restoreCandidateRows() {
      if (!config.primitive || owner.signal.aborted) return;
      for (const [index, row] of [...rows]) {
        disposeRow(index, row);
        if (row.parentElement !== root) context.destroyOwned(row);
      }
      rows.clear();
      sourceBases.clear();
      for (const element of root.children) {
        if (!(element instanceof HTMLLIElement)) throw Error("menu: invalid restored candidate");
        const index = Number(element.dataset.antgoMenuIndex);
        if (!candidates.has(index) || rows.has(index))
          throw Error("menu: invalid restored candidate index");
        rows.set(index, element);
        capturePart(element);
        captureParts(element);
        mountRow(index, element);
        context.mountOwned(element);
      }
    }
    function updateIcon(host: HTMLElement, active: boolean) {
      const frame = host.querySelector<HTMLElement>(":scope > [data-antgo-menu-icon-frame]");
      if (!frame || frame.dataset.antgoMenuIconFrame === String(active)) return;
      const current = frame.querySelector<HTMLElement>(":scope > [data-antgo-menu-icon-current]");
      const other = frame.querySelector<HTMLTemplateElement>(
        ":scope > template[data-antgo-menu-icon-other]",
      );
      if (!current || !other) throw Error("menu: invalid prepared icon");
      context.destroyOwned(current);
      const next = document.createDocumentFragment();
      next.append(...other.content.childNodes);
      other.content.append(...current.childNodes);
      current.append(next);
      frame.dataset.antgoMenuIconFrame = String(active);
      context.mountOwned(current);
    }
    function paint() {
      if (config.primitive && owner.signal.aborted) return;
      const parent = readMenuControlledFrame(root);
      if (parent) {
        if (config.selectedBinding || config.openBinding)
          throw Error("menu: controlled parent cannot share key bindings");
        const projection = controlledItems(declaredItems, declaredRoots, parent);
        config.items = projection.items;
        config.roots = projection.roots;
        controlled = true;
      } else if (controlled) {
        config.items = declaredItems;
        config.roots = declaredRoots;
        controlled = false;
      }
      placeControlledRows();
      syncCandidateRows();
      root.dataset.antgoMenuState = stateKey();
      root.dataset.antgoSemanticState = stateKey();
      if (!config.primitive) root.dataset.antgoMenuHash = hash;
      const state = currentState();
      const currentActive = activeKey();
      const classes = [
        ...rootBase,
        `${prefix}-${mode()}`,
        collapsed() && config.mode !== "horizontal" ? `${prefix}-inline-collapsed` : "",
        config.primitive ? "" : hash,
        config.primitive ? "" : (root.dataset.antgoCssVar ?? ""),
        state.classNames.root ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      if (config.parentOwner && !config.primitive) {
        const ordered = new Set(classes.split(/\s+/));
        const position = `${prefix}-${mode()}`,
          token = `${prefix}-css-var`;
        ordered.delete(position);
        ordered.delete(token);
        const head = [prefix, `${prefix}-root`];
        for (const name of head) ordered.delete(name);
        root.className = [...head, position, ...ordered, token].join(" ");
      } else root.className = classes;
      if (!config.primitive)
        root.dataset.antgoCssVarUser = [
          ...rootBase,
          `${prefix}-${mode()}`,
          collapsed() && config.mode !== "horizontal" ? `${prefix}-inline-collapsed` : "",
          state.classNames.root ?? "",
        ]
          .filter(Boolean)
          .join(" ");
      for (const [node, base] of sourceBases) {
        const part = node.dataset.antgoMenuSemanticSource ?? node.dataset.antgoMenuPart;
        if (!part) continue;
        const next = new Set((state.classNames[part] ?? "").split(/\s+/).filter(Boolean));
        const authored = new Set(base.split(/\s+/));
        for (const name of semanticClasses.get(node) ?? [])
          if (!next.has(name) && !authored.has(name)) node.classList.remove(name);
        for (const name of next) node.classList.add(name);
        semanticClasses.set(node, next);
      }
      for (const [index, item] of config.items.entries()) {
        const node = rows.get(index);
        if (!node) continue;
        const off = disabled() || item.disabled;
        if (item.type === "item") {
          updateIcon(node, selected().includes(item.key));
          node.classList.toggle(`${prefix}-item-selected`, selected().includes(item.key));
          node.classList.toggle(`${prefix}-item-active`, currentActive === item.key);
          node.classList.toggle(`${prefix}-item-disabled`, off);
          if (off) node.setAttribute("aria-disabled", "true");
          else node.removeAttribute("aria-disabled");
          if (config.primitive) {
            if (off) node.removeAttribute("tabindex");
            else node.tabIndex = -1;
          }
        } else if (item.type === "submenu") {
          for (const name of ["inline", "vertical", "horizontal"])
            node.classList.toggle(
              `${prefix}-submenu-${name}`,
              name === (mode() === "horizontal" && path(index).length > 1 ? "vertical" : mode()),
            );
          node.classList.toggle(`${prefix}-submenu-open`, opened().includes(item.key));
          node.classList.toggle(
            `${prefix}-submenu-selected`,
            config.items.some(
              (candidate, child) =>
                selected().includes(candidate.key) && path(child).includes(item.key),
            ),
          );
          node.classList.toggle(
            `${prefix}-submenu-active`,
            currentActive === item.key ||
              (mode() !== "inline" &&
                (childrenActive.has(index) ||
                  (currentActive !== undefined &&
                    path(itemIndex(currentActive)).includes(item.key)))),
          );
          node.classList.toggle(`${prefix}-submenu-disabled`, off);
          const title = titles.get(index);
          if (title) {
            updateIcon(title, opened().includes(item.key));
            title.setAttribute("aria-expanded", String(opened().includes(item.key)));
            if (off) {
              title.removeAttribute("tabindex");
              title.setAttribute("aria-disabled", "true");
            } else {
              title.tabIndex = -1;
              title.removeAttribute("aria-disabled");
            }
          }
        }
        const label = node.querySelector<HTMLElement>(
          `:scope > [data-antgo-menu-label],:scope > [data-antgo-menu-title] > [data-antgo-menu-label]`,
        );
        const raw = item.itemData.object?.fields.label;
        if (
          label &&
          raw?.kind === "string" &&
          !item.hasIcon &&
          !item.hasExtra &&
          path(index).length === 1
        ) {
          const text = readComputed(raw);
          if (typeof text !== "string") throw Error("menu: label must be a string");
          if (text) {
            const short = collapsed();
            label.textContent = short ? text.charAt(0) : text;
            label.className = short
              ? `${prefix}-inline-collapsed-noicon`
              : [
                  `${prefix}-title-content`,
                  item.type === "item" ? (state.classNames[`item-${index}-content`] ?? "") : "",
                ]
                  .filter(Boolean)
                  .join(" ");
          }
        }
      }
      const omitted = overflowed.size > 0;
      if (more) {
        more.classList.toggle(`${prefix}-submenu-disabled`, !omitted);
        more.classList.toggle(`${prefix}-submenu-open`, opened().includes(OVERFLOW_KEY) && omitted);
        const title = titles.get(-1);
        if (title) {
          title.setAttribute("aria-expanded", String(opened().includes(OVERFLOW_KEY) && omitted));
          if (omitted) {
            title.tabIndex = -1;
            title.removeAttribute("aria-disabled");
          } else {
            title.removeAttribute("tabindex");
            title.setAttribute("aria-disabled", "true");
          }
        }
      }
      for (const [index, controller] of popups) {
        const item = config.items[index],
          key = index === -1 ? OVERFLOW_KEY : item?.key;
        if (key !== undefined)
          controller.sync(
            opened().includes(key) && (index === -1 ? omitted : item?.type === "submenu"),
          );
      }
      adoptTooltips();
      if (lastTooltip !== tooltipEnabled()) {
        lastTooltip = tooltipEnabled();
        for (const source of tooltips.keys()) refreshTooltipGate(source);
      }
    }
    function placeControlledRows() {
      if (!controlled) return;
      if (!controlledBank.parentNode) bank.append(controlledBank);
      for (const [index, row] of rows) {
        if (index < 0) continue;
        const item = config.items[index];
        if (item?.type !== "null" || row.parentNode === controlledBank.content) continue;
        // Each Tooltip source must immediately follow its trigger, including
        // while a parent filter temporarily removes the row.
        const source = tooltipSources.get(row);
        if (source?.isConnected) context.destroyOwned(source);
        if (row.isConnected) context.destroyOwned(row);
        controlledBank.content.append(row);
        placeTooltip(row);
      }
      const place = (destination: HTMLElement, indices: number[]) => {
        let cursor = destination.firstElementChild;
        for (const index of indices) {
          const row = rows.get(index);
          if (!row) throw Error("menu: controlled row source is missing");
          const mounted = row.isConnected;
          if (row !== cursor) destination.insertBefore(row, cursor);
          placeTooltip(row);
          const source = tooltipSources.get(row);
          if (!mounted && row.isConnected) {
            context.mountOwned(row);
            if (source?.isConnected) context.mountOwned(source);
          }
          cursor = (tooltipSources.get(row) ?? row).nextElementSibling;
        }
      };
      place(root, config.roots);
      for (const [index, popup] of popups) {
        const item = config.items[index];
        if (index < 0 || item?.type !== "submenu") continue;
        const source = bank.querySelector<HTMLTemplateElement>(
            `template[data-antgo-menu-source="${index}"]`,
          ),
          list =
            popup.list ??
            source?.content.querySelector<HTMLElement>(`[data-antgo-menu-list="${index}"]`);
        if (list) place(list, item.children);
      }
    }
    function refresh() {
      if (config.primitive && owner.signal.aborted) return;
      if (busy) {
        repaint = true;
        return;
      }
      const nextSelected = sourceKeys("selected"),
        nextOpen = sourceKeys("open");
      if (!equalJSON(nextSelected, lastSelected)) {
        innerSelected = nextSelected ?? [];
        lastSelected = nextSelected;
      }
      if (!equalJSON(nextOpen, lastOpen)) {
        innerOpen = nextOpen ?? [];
        lastOpen = nextOpen;
      }
      const nextMode = mode(),
        nextCollapsed = collapsed();
      if (nextMode !== lastMode || nextCollapsed !== lastCollapsed) {
        // A delayed popup leave must not close a restored inline submenu.
        for (const key of timers.keys()) cancelTimer(key);
        if (nextMode === "inline") updateModel("open", inlineCache);
        else {
          updateModel("open", []);
          publish("menu.openChange", config.onOpenChange, []);
        }
        lastMode = nextMode;
        lastCollapsed = nextCollapsed;
      }
      if (mode() === "inline") inlineCache = [...opened()];
      theme();
      paint();
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      selected: innerSelected,
      open: innerOpen,
      lastSelected: lastSelected ?? null,
      lastOpen: lastOpen ?? null,
      active: active ?? null,
      inlineCache,
      lastMode,
      lastCollapsed,
      lastTooltip,
      zero,
      overflow: { ...overflow },
      overflowed: [...overflowed],
      widths: [...widths],
      popups: [...popups].map(([index, controller]) => ({ index, state: controller.snapshot() })),
      timers: [...timers].map(([key, timer]) => ({
        key,
        open: timer.open,
        remaining: Math.max(0, timer.at - Date.now()),
        at: Date.now(),
      })),
      navigation: navKey === undefined ? null : { key: navKey, frames: navDelay },
    });
    function restore(raw: JSONValue) {
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        typeof raw.zero !== "boolean" ||
        typeof raw.lastCollapsed !== "boolean" ||
        typeof raw.lastTooltip !== "boolean" ||
        !["inline", "vertical", "horizontal"].includes(String(raw.lastMode)) ||
        !(raw.active === null || typeof raw.active === "string") ||
        !Array.isArray(raw.popups) ||
        !Array.isArray(raw.timers) ||
        !Array.isArray(raw.widths) ||
        !Array.isArray(raw.overflowed)
      )
        throw Error("menu: invalid snapshot");
      if (navFrame) cancelAnimationFrame(navFrame);
      navFrame = 0;
      navKey = undefined;
      innerSelected = keys(raw.selected);
      innerOpen = keys(raw.open);
      lastSelected = raw.lastSelected === null ? undefined : keys(raw.lastSelected);
      lastOpen = raw.lastOpen === null ? undefined : keys(raw.lastOpen);
      active = raw.active === null ? undefined : raw.active;
      inlineCache = keys(raw.inlineCache);
      lastMode = raw.lastMode as Mode;
      lastCollapsed = raw.lastCollapsed;
      lastTooltip = raw.lastTooltip;
      zero = raw.zero;
      for (const key of timers.keys()) cancelTimer(key);
      for (const timer of raw.timers) {
        if (
          !isRecord(timer) ||
          typeof timer.key !== "string" ||
          typeof timer.open !== "boolean" ||
          typeof timer.remaining !== "number" ||
          typeof timer.at !== "number" ||
          !Number.isFinite(timer.remaining) ||
          timer.remaining < 0
        )
          throw Error("menu: invalid timer snapshot");
        queueTimer(timer.key, timer.open, Math.max(0, timer.remaining - (Date.now() - timer.at)));
      }
      overflowed.clear();
      for (const index of raw.overflowed) {
        if (typeof index !== "number" || !config.roots.includes(index))
          throw Error("menu: invalid overflow snapshot");
        overflowed.add(index);
      }
      widths.clear();
      for (const pair of raw.widths) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "number" ||
          typeof pair[1] !== "number" ||
          !Number.isFinite(pair[1]) ||
          pair[1] < 0
        )
          throw Error("menu: invalid width snapshot");
        widths.set(pair[0], pair[1]);
      }
      if (
        !isRecord(raw.overflow) ||
        !(raw.overflow.displayCount === null || typeof raw.overflow.displayCount === "number") ||
        typeof raw.overflow.restReady !== "boolean"
      )
        throw Error("menu: invalid overflow state");
      overflow = raw.overflow as OverflowState;
      theme();
      placeOverflow();
      paint();
      for (const entry of raw.popups) {
        if (!isRecord(entry) || typeof entry.index !== "number")
          throw Error("menu: invalid popup snapshot");
        popups.get(entry.index)?.restore(entry.state);
      }
      if (raw.navigation !== null) {
        if (
          !isRecord(raw.navigation) ||
          typeof raw.navigation.key !== "string" ||
          !Number.isInteger(raw.navigation.frames)
        )
          throw Error("menu: invalid navigation snapshot");
        focusLater(raw.navigation.key, raw.navigation.frames as number);
      }
    }
    function transaction(run: () => void, model = false) {
      if (config.primitive && owner.signal.aborted) return;
      if (busy) {
        run();
        repaint = true;
        return;
      }
      let source: EventSource | undefined;
      if (config.parentOwner !== undefined) {
        const parent = root.ownerDocument.getElementById(config.parentOwner);
        if (!(parent instanceof HTMLElement)) throw Error("menu: missing parent element");
        source = context.events.captureSource(parent, root, callbackTargets);
      }
      const saved = snapshot(),
        parentUndo = readMenuControlledParent(root)?.checkpoint(),
        candidateOwned = config.primitive
          ? new Map([...rows].map(([index, row]) => [index, context.captureTree(row)]))
          : undefined,
        state = context.models.snapshot(),
        focus = captureFocus(),
        undoRoot = checkpointDOM(root, () => {}),
        undoBank = checkpointDOM(bank, () => {}),
        undos = [...popups.values()].map((controller) => controller.checkpoint()),
        previousTooltips = new Set(tooltips.keys()),
        native = model ? nativeCapture() : undefined,
        batch = context.models.batch(),
        publication = context.events.publication();
      const previousSource = callbackSource;
      callbackSource = source;
      busy = true;
      try {
        run();
        if (!config.primitive || !owner.signal.aborted) paint();
        batch.commit();
      } catch (error) {
        if (config.primitive && owner.signal.aborted) {
          // The candidate parent completed the selection and destroyed this
          // Menu. Its successful value/publication now belongs to that parent.
          const errors = [error];
          for (const finish of [() => batch.commit(), () => publication.commit()])
            try {
              finish();
            } catch (failure) {
              errors.push(failure);
            }
          repaint = false;
          if (errors.length > 1)
            throw new AggregateError(errors, "menu: destroyed candidate finalization failed");
          throw error;
        }
        const errors: unknown[] = [error];
        for (const undo of [
          () => context.models.restore(state),
          () => batch.rollback(),
          ...[...tooltips]
            .filter(([source]) => !previousTooltips.has(source))
            .flatMap(([source, dispose]) => [
              () => context.destroyOwned(source),
              () => {
                dispose();
                tooltips.delete(source);
              },
            ]),
          undoRoot,
          undoBank,
          () => {
            if (!candidateOwned) return;
            restoreCandidateRows();
            for (const [index, snapshots] of candidateOwned) {
              const row = rows.get(index);
              if (row) context.restoreTree(row, snapshots);
            }
          },
          ...undos,
          ...(parentUndo ? [parentUndo] : []),
          () => restore(saved),
          () => context.models.refresh(),
          () => publication.rollback(),
          () => restoreFocus(focus),
          ...(native ? [native] : []),
        ])
          try {
            undo();
          } catch (rollback) {
            errors.push(rollback);
          }
        repaint = false;
        if (errors.length > 1) throw new AggregateError(errors, "menu: rollback failed");
        throw error;
      } finally {
        callbackSource = previousSource;
        busy = false;
      }
      publication.commit();
      if (config.primitive && owner.signal.aborted) {
        repaint = false;
        return;
      }
      if (repaint) {
        repaint = false;
        refresh();
      }
    }
    function report(run: () => void) {
      try {
        run();
      } catch (error) {
        context.report(error);
      }
    }
    function info(index: number, event: Event) {
      const item = config.items[index],
        row = rows.get(index);
      if (!item || !row) throw Error("menu: missing item event source");
      return {
        key: item.key,
        keyPath: [...path(index)].reverse(),
        item: { id: row.id, tagName: row.tagName, class: row.className },
        domEvent: domSnapshot(row, event),
        itemData: item.itemData,
      };
    }
    function activate(index: number, event: Event) {
      const item = config.items[index];
      if (!item) return;
      const before = selected(),
        openBefore = opened(),
        data = info(index, event);
      publish("menu.itemClick", item.onClick, data);
      let parent = item.parent;
      while (parent >= 0) {
        const ancestor = config.items[parent];
        if (!ancestor) throw Error("menu: missing event ancestor");
        if (ancestor.type === "submenu") publish("menu.submenuClick", ancestor.onClick, data);
        parent = ancestor.parent;
      }
      publish("menu.click", config.onClick, data);
      if (config.parentOwner !== undefined) {
        const parent = root.ownerDocument.getElementById(config.parentOwner);
        if (!(parent instanceof HTMLElement)) throw Error("menu: missing parent element");
        notifyMenuParent(parent);
      }
      if (config.selectable) {
        const next = selectKeys(before, item.key, config.multiple);
        updateModel("selected", next.keys);
        publish(
          next.deselect ? "menu.deselect" : "menu.select",
          next.deselect ? config.onDeselect : config.onSelect,
          { ...data, selectedKeys: next.keys },
        );
      }
      if (!config.multiple && openBefore.length && mode() !== "inline") {
        updateModel("open", []);
        publish("menu.openChange", config.onOpenChange, []);
      }
      if (config.primitive) notifyMenuCandidateSelect(root, item.key, event);
    }
    function hover(index: number, event: MouseEvent, enter: boolean, title: boolean) {
      const item = config.items[index],
        row = title ? titles.get(index) : rows.get(index);
      if (!item || !row) return;
      const data = { key: item.key, domEvent: domSnapshot(row, event) };
      if (title) {
        if (disabled() || item.disabled) return;
        publish(
          enter ? "menu.titleEnter" : "menu.titleLeave",
          enter ? item.onTitleMouseEnter : item.onTitleMouseLeave,
          data,
        );
        active = enter ? item.key : undefined;
      } else if (item.type === "submenu") {
        if (!disabled() && !item.disabled) {
          if (enter) childrenActive.add(index);
          else childrenActive.delete(index);
        }
        publish(
          enter ? "menu.mouseEnter" : "menu.mouseLeave",
          enter ? item.onMouseEnter : item.onMouseLeave,
          data,
        );
      } else {
        if (disabled() || item.disabled) return;
        publish(
          enter ? "menu.mouseEnter" : "menu.mouseLeave",
          enter ? item.onMouseEnter : item.onMouseLeave,
          data,
        );
        active = enter ? item.key : undefined;
        if (config.primitive && enter) notifyMenuCandidateHover(root, item.key);
      }
    }
    function mountRow(index: number, row: HTMLElement) {
      const item = config.items[index];
      if (!item) throw Error("menu: missing row definition");
      const previous = rowDisposers.get(index);
      if (previous) disposeRow(index, previous.row);
      const events = new AbortController(),
        abort = () => events.abort();
      owner.signal.addEventListener("abort", abort, { once: true });
      if (owner.signal.aborted) abort();
      rowDisposers.set(index, {
        row,
        dispose() {
          owner.signal.removeEventListener("abort", abort);
          events.abort();
        },
      });
      mountDOMEvents(row, item.events, context, events.signal);
      if (item.type === "group") {
        row.addEventListener("click", (event) => event.stopPropagation(), {
          signal: events.signal,
        });
        return;
      }
      if (item.type === "divider") return;
      if (item.type === "item") {
        row.addEventListener(
          "click",
          (event) =>
            report(() => {
              if (!disabled() && !item.disabled) transaction(() => activate(index, event), true);
            }),
          { signal: events.signal },
        );
        row.addEventListener(
          "keydown",
          (event) =>
            report(() => {
              if (event.which === 13 && !disabled() && !item.disabled)
                transaction(() => activate(index, event), true);
            }),
          { signal: events.signal },
        );
        row.addEventListener(
          "focusin",
          () =>
            report(() =>
              transaction(() => {
                active = item.key;
              }),
            ),
          { signal: events.signal },
        );
      }
      row.addEventListener(
        "mouseenter",
        (event) => report(() => transaction(() => hover(index, event, true, false))),
        { signal: events.signal },
      );
      row.addEventListener(
        "mouseleave",
        (event) =>
          report(() => {
            if (
              item.type === "submenu" &&
              event.relatedTarget instanceof Node &&
              logicalContains(row, event.relatedTarget)
            )
              return;
            transaction(() => hover(index, event, false, false));
          }),
        { signal: events.signal },
      );
    }
    for (const [index, row] of rows) if (index >= 0) mountRow(index, row);
    // A tap can synthesize mouse events on a different title under the mouse pointer.
    let touchInput = false;
    for (const [index, title] of titles) {
      const key = index === -1 ? OVERFLOW_KEY : config.items[index]?.key;
      if (key === undefined) continue;
      const disabledTitle = () =>
        disabled() || config.items[index]?.disabled || (index === -1 && !overflowed.size);
      if (config.trigger === "hover") {
        title.addEventListener(
          "pointerenter",
          (event) => {
            touchInput = event.pointerType === "touch";
          },
          { signal: owner.signal },
        );
        title.addEventListener(
          "touchstart",
          () => {
            if (mode() === "inline" || disabledTitle()) return;
            touchInput = true;
            report(() =>
              transaction(() => {
                for (const [pending, timer] of timers) if (timer.open) cancelTimer(pending);
                request(key, !opened().includes(key), 0);
              }, true),
            );
          },
          { signal: owner.signal, passive: true },
        );
      }
      title.addEventListener(
        "focusin",
        () =>
          report(() =>
            transaction(() => {
              active = key;
            }),
          ),
        { signal: owner.signal },
      );
      title.addEventListener(
        "click",
        (event) =>
          report(() => {
            if (disabledTitle()) return;
            transaction(() => {
              const inline = mode() === "inline";
              if (!inline && config.trigger === "click") request(key, !opened().includes(key), 0);
              if (index >= 0)
                publish("menu.titleClick", config.items[index]?.onTitleClick, {
                  key,
                  domEvent: domSnapshot(title, event),
                });
              if (inline) request(key, !opened().includes(key), 0);
            }, true);
          }),
        { signal: owner.signal },
      );
      for (const enter of [true, false])
        title.addEventListener(
          enter ? "mouseenter" : "mouseleave",
          (event) =>
            report(() => {
              if (disabledTitle()) return;
              transaction(() => {
                if (index >= 0) hover(index, event, enter, true);
                else active = enter ? key : undefined;
                if (!touchInput && mode() !== "inline" && config.trigger === "hover")
                  request(key, enter, enter ? config.openDelay : config.closeDelay);
              });
            }),
          { signal: owner.signal },
        );
    }
    const visible = (node: HTMLElement) => {
      if (!node.offsetParent) {
        const bounds = node.getBoundingClientRect();
        if (!bounds.width && !bounds.height) return false;
      }
      return node.hasAttribute("tabindex");
    };
    const targets = () =>
      new Map<string, HTMLElement>(
        [...rows].flatMap(([index, row]) => {
          const item = index === -1 ? undefined : config.items[index];
          const target = item?.type === "item" ? row : titles.get(index);
          const key = index === -1 ? OVERFLOW_KEY : item?.key;
          return target && key !== undefined && visible(target) ? [[key, target] as const] : [];
        }),
      );
    function focusLater(key: string, frames = 1) {
      if (navFrame) cancelAnimationFrame(navFrame);
      navKey = key;
      navDelay = frames;
      const step = () => {
        navFrame = requestAnimationFrame(() => {
          navFrame = 0;
          if (owner.signal.aborted || navKey !== key) return;
          if (--navDelay > 0) {
            step();
            return;
          }
          const target = targets().get(key);
          navKey = undefined;
          if (active === key && target) {
            const link = target.querySelector<HTMLAnchorElement>("a[href]");
            (link?.getAttribute("href") ? link : target).focus();
          }
        });
      };
      step();
    }
    function focusKey(key: string) {
      active = key;
      paint();
      focusLater(key);
    }
    function navigation(event: KeyboardEvent) {
      const which = event.which;
      if (which === 27 && mode() !== "inline" && event.target === root) {
        if (opened().length) {
          updateModel("open", []);
          publish("menu.openChange", config.onOpenChange, []);
        }
        if (config.onKeyDown) publish("menu.keyDown", config.onKeyDown, domSnapshot(root, event));
        return;
      }
      if (![37, 38, 39, 40, 13, 27, 36, 35].includes(which)) {
        if (config.onKeyDown) publish("menu.keyDown", config.onKeyDown, domSnapshot(root, event));
        return;
      }
      const elements = targets();
      const currentActive = activeKey();
      let target = currentActive === undefined ? undefined : elements.get(currentActive);
      if (!target) {
        let node = document.activeElement;
        while (node instanceof HTMLElement) {
          if ([...elements.values()].includes(node)) {
            target = node;
            break;
          }
          node = node.parentElement;
        }
      }
      const key = target ? [...elements].find(([, element]) => element === target)?.[0] : undefined,
        index = key === OVERFLOW_KEY ? -1 : key === undefined ? -2 : itemIndex(key),
        pathKeys = index === -2 ? [] : path(index),
        offset = keyboardOffset(
          mode(),
          pathKeys.length === 1,
          root.classList.contains(`${prefix}-rtl`),
          which,
        );
      if (!offset && which !== 36 && which !== 35) return;
      if ([37, 38, 39, 40, 36, 35].includes(which)) event.preventDefault();
      if (which === 36 || which === 35 || offset?.sibling || !target) {
        const container =
          mode() === "inline" || !target
            ? root
            : (target.closest<HTMLElement>("[data-menu-list]") ?? root);
        const list = [...container.querySelectorAll<HTMLElement>("[data-menu-id]")].filter((node) =>
          [...elements.values()].includes(node),
        );
        let next: HTMLElement | undefined;
        if (which === 36) next = list[0];
        else if (which === 35) next = list.at(-1);
        else {
          const current = list.indexOf(target as HTMLElement);
          next =
            list[
              ((current === -1 && offset?.offset === -1 ? list.length : current) +
                (offset?.offset ?? 1) +
                list.length) %
                list.length
            ];
        }
        const nextKey = next
          ? [...elements].find(([, element]) => element === next)?.[0]
          : undefined;
        if (nextKey !== undefined) focusKey(nextKey);
      } else if (
        (offset?.inlineTrigger || offset?.offset === 1) &&
        target.getAttribute("aria-disabled") === "true"
      ) {
        if (config.onKeyDown) publish("menu.keyDown", config.onKeyDown, domSnapshot(root, event));
        return;
      } else if (offset?.inlineTrigger && key !== undefined) openKey(key, !opened().includes(key));
      else if (offset?.offset === 1 && key !== undefined) {
        openKey(key, true);
        const controller = popups.get(index);
        if (navFrame) cancelAnimationFrame(navFrame);
        let left = 5;
        const find = () => {
          navFrame = requestAnimationFrame(() => {
            navFrame = 0;
            if (owner.signal.aborted) return;
            if (--left) {
              find();
              return;
            }
            const candidates = targets(),
              first = controller?.list?.querySelector<HTMLElement>("[data-menu-id][tabindex]");
            const found = first
              ? [...candidates].find(([, node]) => node === first)?.[0]
              : undefined;
            if (found !== undefined) focusKey(found);
          });
        };
        find();
      } else if (offset?.offset === -1) {
        const parentKey = pathKeys.at(-2);
        if (parentKey !== undefined) {
          if (which === 27 && elements.has(parentKey)) event.stopPropagation();
          openKey(parentKey, false);
          focusKey(parentKey);
        }
      }
      if (config.onKeyDown) publish("menu.keyDown", config.onKeyDown, domSnapshot(root, event));
    }
    const onKey = (event: KeyboardEvent) =>
      report(() => transaction(() => navigation(event), true));
    root.addEventListener("keydown", onKey, { signal: owner.signal });
    const attachedFrames = new WeakSet<HTMLElement>();
    const hookFrames = () => {
      for (const controller of popups.values()) {
        const frame = controller.frame;
        if (frame && !attachedFrames.has(frame)) {
          attachedFrames.add(frame);
          frame.addEventListener("keydown", onKey, { signal: owner.signal });
          for (const type of ["click", "keydown"])
            frame.addEventListener(
              type,
              (event) => {
                if (!event.cancelBubble) readMenuControlledParent(root)?.bubble?.(event);
              },
              {
                signal: owner.signal,
              },
            );
        }
      }
    };
    function placeOverflow() {
      if (config.mode !== "horizontal" || !more) return;
      const destination = popups.get(-1)?.list;
      for (const index of config.roots) {
        const node = rows.get(index),
          anchor = anchors.get(index);
        if (!node || !anchor) continue;
        if (overflowed.has(index)) {
          node.classList.remove(`${prefix}-overflow-item`);
          let placeholder = placeholders.get(index);
          if (!placeholder) {
            placeholder = document.createElement("li");
            placeholder.dataset.antgoMenuPlaceholder = String(index);
            placeholder.setAttribute("aria-hidden", "true");
            placeholders.set(index, placeholder);
          }
          placeholder.className = node.className;
          if (placeholder.parentNode !== root) root.insertBefore(placeholder, anchor);
          if (destination && node.parentNode !== destination) destination.append(node);
        } else {
          node.classList.add(`${prefix}-overflow-item`);
          placeholders.get(index)?.remove();
          if (node.parentNode !== root) root.insertBefore(node, anchor);
        }
        placeTooltip(node);
      }
      const selectors = [...placeholders]
        .filter(([index]) => overflowed.has(index))
        .map(
          ([index]) =>
            `[data-antgo-menu-owner="${quote(root.id)}"] > [data-antgo-menu-placeholder="${index}"]{width:${widths.get(index) ?? 0}px;opacity:0;height:0;overflow-y:hidden;pointer-events:none;position:absolute}`,
        );
      const rest = `[data-antgo-menu-owner="${quote(root.id)}"] > [data-antgo-menu-overflow]`;
      const orders = config.roots
        .map(
          (index, order) =>
            `[data-antgo-menu-owner="${quote(root.id)}"] > [data-antgo-menu-index="${index}"]{order:${order}}`,
        )
        .join("");
      geometryCSS.write(
        `${orders}${selectors.join("")}${rest}{opacity:${overflowed.size ? 1 : 0};${overflowed.size ? "" : "height:0;overflow-y:hidden;pointer-events:none;position:absolute;"}order:${overflowed.size ? Math.max(0, (overflow.displayCount ?? 0) + 1) : Number.MAX_SAFE_INTEGER};}`,
      );
      hookFrames();
    }
    function measureOverflow() {
      if (config.mode !== "horizontal" || !more) return;
      for (const index of config.roots) {
        const row = rows.get(index);
        if (row?.parentNode === root) {
          const bounds = row.getBoundingClientRect(),
            offset = row.offsetWidth;
          widths.set(
            index,
            Math.round(offset) === Math.round(bounds.width) ? bounds.width : offset,
          );
        }
      }
      const bounds = root.getBoundingClientRect(),
        size =
          Math.round(root.offsetWidth) === Math.round(bounds.width)
            ? bounds.width
            : root.offsetWidth,
        rest = more.getBoundingClientRect().width;
      overflow = calculateOverflow(
        {
          mergedData: config.roots,
          dataCount: config.roots.length,
          containerWidth: size,
          itemWidths: widths,
          getKey: (index) => index,
          previousRestWidth: rest,
          restWidth: rest,
          prefixWidth: null,
          suffixWidth: null,
          suffix: false,
          fullySSR: true,
        },
        overflow,
      );
      overflowed.clear();
      if (overflow.restReady)
        for (const index of config.roots.slice((overflow.displayCount ?? 0) + 1))
          overflowed.add(index);
      placeOverflow();
      paint();
      hookFrames();
    }
    const observer = new ResizeObserver(() => report(() => transaction(measureOverflow)));
    if (config.mode === "horizontal") {
      observer.observe(root);
      if (more) observer.observe(more);
      for (const index of config.roots) {
        const row = rows.get(index);
        if (row) observer.observe(row);
      }
    }
    owner.cleanup(() => observer.disconnect());
    owner.cleanup(
      registerFocusControl(root, {
        focus() {
          const list = targets();
          const currentActive = activeKey();
          const target = currentActive === undefined ? undefined : list.get(currentActive);
          (target ?? list.values().next().value)?.focus();
        },
        blur() {
          const target = document.activeElement;
          if (target instanceof HTMLElement && logicalContains(root, target)) target.blur();
        },
      }),
    );
    if (sider) {
      const mutation = new MutationObserver(() => report(() => transaction(refresh, true)));
      mutation.observe(sider, { attributes: true, attributeFilter: ["data-antgo-semantic-state"] });
      owner.cleanup(() => mutation.disconnect());
    }
    document.addEventListener(
      "mousedown",
      (event) => {
        const target = event.target;
        if (!popups.size || mode() === "inline" || !(target instanceof Node)) return;
        report(() => {
          // Hidden menus may share open keys with the visible menu.
          if (!opened().length || !root.getClientRects().length) return;
          transaction(() => {
            for (const [index, controller] of popups) {
              const row = rows.get(index),
                key = index === -1 ? OVERFLOW_KEY : config.items[index]?.key;
              if (
                row &&
                key !== undefined &&
                opened().includes(key) &&
                controller.frame &&
                !controller.frame.hidden &&
                !logicalContains(row, target)
              )
                openKey(key, false);
            }
          }, true);
        });
      },
      { capture: true, signal: owner.signal },
    );
    mountDOMEvents(root, config.events, context, owner.signal);
    const unsubscribe = context.models.subscribe(
      () => report(refresh),
      [config.selectedBinding, config.openBinding, config.disabledWhen],
    );
    owner.cleanup(unsubscribe);
    if (config.primitive)
      owner.cleanup(
        observeMenuCandidateParent(root, {
          sync: () => transaction(() => {}, true),
          scrollActive() {
            if (owner.signal.aborted) return;
            const key = activeKey();
            if (key === undefined) return;
            rows.get(itemIndex(key))?.scrollIntoView({ block: "nearest", inline: "nearest" });
          },
        }),
      );
    else owner.cleanup(observeMenuControlledParent(root, () => transaction(() => {}, true)));
    context.themes.observe(root, () => report(refresh), {
      tokens: ["motion", "zIndexPopupBase"],
      signal: owner.signal,
    });
    owner.cleanup(() => {
      unsubscribe();
      if (navFrame) cancelAnimationFrame(navFrame);
      for (const key of timers.keys()) cancelTimer(key);
      for (const dispose of tooltips.values()) dispose();
      for (const index of config.roots) {
        const node = rows.get(index),
          anchor = anchors.get(index);
        if (node && anchor?.parentNode === root) {
          root.insertBefore(node, anchor);
          placeTooltip(node);
        }
        placeholders.get(index)?.remove();
        anchor?.remove();
      }
    });
    refresh();
    return {
      update: () => {
        refresh();
        hookFrames();
      },
      snapshot,
      restore,
      restoreOwned(saved) {
        for (const controller of popups.values()) controller.restoreOwned(saved);
      },
      afterMount() {
        adoptTooltips();
        hookFrames();
      },
      native: {
        snapshot: () =>
          [...popups].map(([index, controller]) => ({ index, state: controller.snapshot() })),
        restore: (raw) => {
          if (!Array.isArray(raw)) throw Error("menu: invalid native snapshot");
          for (const entry of raw) {
            if (!isRecord(entry) || typeof entry.index !== "number")
              throw Error("menu: invalid native popup");
            popups.get(entry.index)?.restore(entry.state);
          }
        },
      },
    };
  });
