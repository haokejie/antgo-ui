import {
  type Binding,
  type JSONValue,
  parseTreeConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { latestFrame } from "../../internal/browser/shared/frame";
import { createHeightMotion } from "../../internal/browser/shared/height-motion";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import {
  observeTreeParent,
  readTreeParent,
  validateTreeParentFrame,
} from "../../internal/browser/shared/tree-parent";
import {
  calculateScrollTarget,
  createSizeGetter,
  getSpinSize,
  keepInHorizontalRange,
  keepInRange,
  type ScrollToState,
} from "../../internal/browser/shared/virtual-list";
import { mountVirtualScroll } from "../../internal/browser/shared/virtual-scroll";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/treestyles/rules.json";
import { registerTreeScroll, type TreeScroll } from "./control";
import { createTreeModel, type KeySource, type NodeView } from "./logic";
import {
  type Data,
  findExpandedKeys,
  getDropIndicatorStyle,
  getExpandRange,
  getMinimumRangeTransitionRange,
  getScrollOffsetByThumbTop,
  MOTION_KEY,
  type NativeEvent,
} from "./native_gen.mjs";
import { parentSemantics } from "./parent-config";
import { resolveParentProps } from "./parent-props";
import { treePresentation } from "./presentation";

function read(root: HTMLElement, context: ComponentContext) {
  const c = parseTreeConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    list = root.querySelector<HTMLElement>(":scope>[role=tree]"),
    source = root.nextElementSibling;
  if (
    !list ||
    root.id !== `${list.id}-root` ||
    list.dataset.antgoTreeOwner !== root.id ||
    root.dataset.antgoTreeList !== list.id ||
    !(source instanceof HTMLTemplateElement) ||
    source.dataset.antgoTreeSources !== root.id ||
    root.dataset.antgoTreeBaseclass === undefined
  )
    throw Error("tree: invalid native owner");
  const holder = list.querySelector<HTMLElement>("[data-antgo-tree-holder]"),
    filler = list.querySelector<HTMLElement>("[data-antgo-tree-filler]"),
    inner = list.querySelector<HTMLElement>("[data-antgo-tree-inner]");
  if (
    !holder ||
    !filler ||
    !inner ||
    [holder, filler, inner].some((node) => node.dataset.antgoTreeOwner !== root.id)
  )
    throw Error("tree: missing virtual-list structure");
  const icons = source.nextElementSibling;
  if (!(icons instanceof HTMLTemplateElement) || icons.dataset.antgoTreeIcons !== root.id)
    throw Error("tree: missing default icon source");
  if (c.highlightBinding) context.models.read(c.highlightBinding, "string");
  for (const name of ["expanded", "selected", "checked", "loaded"])
    if (c.sources.filter((s) => s.kind === name).length !== 1)
      throw Error("tree: invalid key sources");
  for (const item of c.sources)
    if (item.binding && !equalJSON(item.codec, context.models.source(item.binding).codec))
      throw Error("tree: binding codec mismatch");
  if (c.parent) {
    if (c.parent.kind === "table-filter") {
      if (
        c.parent.source !== undefined ||
        c.parent.state !== undefined ||
        c.parent.semanticOwner !== root.id
      )
        throw Error("tree: invalid Table filter parent");
    } else if (
      !c.parent.source ||
      c.parent.state === undefined ||
      c.parent.source.treeRoot !== root.id ||
      c.parent.semanticOwner !== c.parent.source.baseRoot
    )
      throw Error("tree: parent does not address this Tree");
  }
  validateDOMEvents(c.events);
  return { c, list, source, icons, holder, filler, inner, prefix: componentPrefix(root) };
}
export const identity = (root: HTMLElement): string => root.dataset.antgoTreeList ?? "";
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};

// A load response can replace the Region containing its own Tree. Only the
// committed replacement with the same loader may receive that completion.
const loadOwners = new WeakMap<
  HTMLElement,
  {
    binding: Binding;
    complete: (node: Data) => void;
  }
>();
type Slot = { template: HTMLTemplateElement; host: HTMLElement | undefined };
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, list, source, icons, holder, filler, inner, prefix } = read(root, context);
    const parent = c.parent ? readTreeParent(root) : undefined;
    const treeSelectParent = !!c.parent && c.parent.kind !== "table-filter";
    if (c.parent && !parent) throw Error("tree: missing actual parent capability");
    const parentState = () => {
      if (!parent) throw Error("tree: missing parent");
      const frame = parent.frame();
      validateTreeParentFrame(frame);
      if (
        c.parent?.kind === "table-filter" &&
        (frame.semanticOwner !== root.id || !["normal", "disabled"].includes(frame.semanticState))
      )
        throw Error("tree: invalid Table filter frame identity");
      return frame;
    };
    let ready = false,
      busy = false,
      painting = false,
      repaint = false,
      restoring = false,
      hash = c.hashClass;
    let top = 0,
      left = 0,
      scrollTarget: ScrollToState | null = null,
      barVisible = true,
      barUntil = 0;
    let barTimer: ReturnType<typeof setTimeout> | undefined,
      loadFrame = 0,
      measureQueued = false,
      scrolling = false;
    const heights = new Map<string | number, number>(),
      loadTasks = new Map<string, { alive: boolean }>();
    const rows = new Map<number, HTMLElement>(),
      slots = new Map<string, Slot>(),
      hosts = new WeakMap<HTMLElement, Slot>();
    const cache = new Map<KeySource, { raw: JSONValue | undefined; logical: unknown }>();
    const readSource = (item: KeySource) => {
      const raw = item.binding ? context.models.source(item.binding).value : item.value,
        previous = cache.get(item);
      if (previous && previous.raw === raw) return previous.logical;
      const logical = logicalValue(item.codec, raw);
      cache.set(item, { raw, logical });
      return logical;
    };
    const off = () => c.disabled || !!(c.disabledWhen && context.models.condition(c.disabledWhen));
    const loadKey = (key: unknown) => JSON.stringify(computedValue(key));
    const flags = new Set<string>();
    for (const name of [
      "Expand",
      "Select",
      "Check",
      "Load",
      "Click",
      "DoubleClick",
      "MouseEnter",
      "MouseLeave",
      "RightClick",
      "DragStart",
      "DragEnter",
      "DragOver",
      "DragLeave",
      "DragEnd",
      "Drop",
      "Focus",
      "Blur",
      "KeyDown",
      "MouseDown",
      "ActiveChange",
    ]) {
      const prop = `on${name}`;
      if (Object.hasOwn(c, prop)) flags.add(name);
    }
    for (const item of c.sources)
      if (item.binding)
        flags.add(
          { expanded: "Expand", selected: "Select", checked: "Check", loaded: "Load" }[item.kind],
        );
    if (parent)
      for (const name of ["Select", "Check", "Expand", "Load", "ActiveChange"]) flags.add(name);
    const loader = parent?.loadBinding ?? c.loadData;
    function completeReplacement(node: Data) {
      if (!owner.signal.aborted || !loader) return;
      const next = root.ownerDocument.getElementById(root.id);
      if (!next || next === root || next.dataset.antgoKey !== root.dataset.antgoKey) return;
      const target = loadOwners.get(next);
      if (target && equalJSON(target.binding, loader)) target.complete(node);
    }
    const model = createTreeModel(
      { ...c, disabled: off(), hasLoadData: !!c.loadData },
      {
        read: readSource,
        ...(parent ? { parent: parentState } : {}),
        enabled: flags,
        emit: (name, ...args) => emit(name, args),
        commit: (action) => transaction(() => model.run(action)),
        scroll: (arg) => scroll(arg),
        indent: () =>
          root.querySelector<HTMLElement>(
            `[data-antgo-tree-measurer] .${CSS.escape(`${prefix}-indent-unit`)}`,
          )?.offsetWidth ?? 0,
        invalidate: () => {
          if (ready && !restoring) report(() => {});
        },
        load: async (node) => {
          if (parent) {
            if (!parent.load) throw Error("tree: missing parent loader");
            return parent.load(node, () => completeReplacement(node));
          }
          if (!c.loadData) throw Error("tree: missing loader");
          const key = loadKey(node.key),
            task = { alive: true };
          loadTasks.set(key, task);
          try {
            await context.events.request(
              root,
              "tree.load",
              c.loadData,
              nodeInfo(node),
              () => !owner.signal.aborted && task.alive && loadTasks.get(key) === task,
              `node:${key}`,
              undefined,
              () => completeReplacement(node),
            );
          } finally {
            task.alive = false;
            if (loadTasks.get(key) === task) loadTasks.delete(key);
          }
        },
      },
    );
    for (const node of [
      ...inner.querySelectorAll<HTMLElement>("[data-antgo-tree-node]"),
      ...source.content.querySelectorAll<HTMLElement>("[data-antgo-tree-node]"),
    ]) {
      if (node.dataset.antgoTreeOwner !== root.id) continue;
      const index = Number(node.dataset.antgoTreeNode);
      if (!Number.isInteger(index) || index < 0 || index >= c.nodes.length || rows.has(index))
        throw Error("tree: invalid row source");
      rows.set(index, node);
    }
    const browser = root.dataset.antgoRenderMode === "browser";
    if (!browser && rows.size !== c.nodes.length) throw Error("tree: missing prepared row");
    if (
      browser &&
      (c.parent ||
        c.draggable ||
        c.nodes.some((node) => node.customTitle || node.customIcon || node.customSwitcher))
    )
      throw Error("tree: browser rows cannot contain Go slots");
    const part = (row: HTMLElement, name: string) =>
      Array.from(row.querySelectorAll<HTMLElement>("[data-antgo-tree-part]")).find(
        (node) => node.dataset.antgoTreeOwner === root.id && node.dataset.antgoTreePart === name,
      );
    for (const template of source.content.querySelectorAll<HTMLTemplateElement>(
      "template[data-antgo-tree-slot]",
    )) {
      const name = template.dataset.antgoTreeSlot;
      if (!name || slots.has(name)) throw Error("tree: duplicate content slot");
      slots.set(name, { template, host: undefined });
    }
    const ownSlot = (index: number, name: string, host?: HTMLElement) => {
      const key = `${index}-${name}`;
      let slot = slots.get(key);
      if (!slot) {
        const template = document.createElement("template");
        template.dataset.antgoTreeSlot = key;
        template.dataset.antgoTreeOwner = root.id;
        source.content.append(template);
        slot = { template, host: undefined };
        slots.set(key, slot);
      }
      if (host) {
        slot.host = host;
        hosts.set(host, slot);
      }
      return slot;
    };
    for (const view of model.result().all) {
      const row = rows.get(view.index);
      if (!row) continue;
      if (c.nodes[view.index]?.customIcon || c.iconKind === "custom") {
        const node = part(row, "icon");
        if (node && c.showIcon) ownSlot(view.index, "icon", node);
      }
      if (c.nodes[view.index]?.customSwitcher || (c.switcherKind === "custom" && !view.leaf)) {
        const node = part(row, "switcher");
        if (node && !view.loading) ownSlot(view.index, "switcher", node);
      }
      if (c.showLine && c.leafIcon === "custom" && view.leaf) {
        const node = part(row, "switcher");
        if (node) ownSlot(view.index, "leaf", node);
      }
      if (c.customLoadingIcon && view.loading) {
        const node = part(row, "switcher");
        if (node) ownSlot(view.index, "loading", node);
      }
    }
    const park = (host: HTMLElement) => {
      const slot = hosts.get(host);
      if (!slot) return;
      context.destroyOwned(host);
      slot.template.content.append(...host.childNodes);
      slot.host = undefined;
      hosts.delete(host);
    };
    const custom = (host: HTMLElement, index: number, name: string) => {
      const slot = slots.get(`${index}-${name}`);
      if (!slot) throw Error(`tree: missing prepared ${index}-${name}`);
      if (slot.host === host) return;
      park(host);
      delete host.dataset.antgoTreeBuiltin;
      host.replaceChildren(slot.template.content);
      slot.host = host;
      hosts.set(host, slot);
      if (ready && root.contains(host)) context.mountOwned(host);
    };
    const defaultIcon = (kind: string, className: string) => {
      const template = icons.content.querySelector<HTMLTemplateElement>(
        `template[data-antgo-tree-icon-kind="${kind}"]`,
      );
      if (!template) throw Error(`tree: missing default ${kind} icon`);
      const fragment = template.content.cloneNode(true);
      if (!(fragment instanceof DocumentFragment)) throw Error("tree: invalid icon cache");
      const element = fragment.firstElementChild;
      if (!(element instanceof HTMLElement)) throw Error("tree: invalid default icon root");
      for (const word of className.split(/\s+/).filter(Boolean)) element.classList.add(word);
      return fragment;
    };
    const icon = (host: HTMLElement, kind: string, className: string) => {
      if (host.dataset.antgoTreeBuiltin === `${kind}:${className}` && !hosts.has(host)) return;
      park(host);
      host.replaceChildren(kind ? defaultIcon(kind, className) : document.createDocumentFragment());
      host.dataset.antgoTreeBuiltin = `${kind}:${className}`;
    };
    const make = (tag: string, partName: string, index?: number) => {
      const node = document.createElement(tag);
      node.dataset.antgoTreeOwner = root.id;
      node.dataset.antgoTreePart = partName;
      if (index !== undefined && ["itemIcon", "itemTitle", "itemSwitcher"].includes(partName)) {
        node.dataset.antgoSemanticPart = `node-${index}-${partName}`;
        node.dataset.antgoSemanticPartOwner = root.id;
      }
      return node;
    };
    const firstResult = model.result();
    let lastResult = firstResult;
    const currentItemHeight = () => {
      if (c.itemHeight !== undefined) return c.itemHeight;
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        global = scope.result.token,
        tokens = scope.result.components.Tree;
      const padding = global.paddingXS,
        height = tokens?.titleHeight || global.controlHeightSM;
      if (typeof padding !== "number" || typeof height !== "number")
        throw Error("tree: invalid row height token");
      return padding / 2 + height;
    };
    const dropStyle = () => {
      const state = model.native.state;
      if (!state.dropAllowed || state.dropTargetKey === null || state.dropPosition === null)
        return {};
      const raw = getDropIndicatorStyle({
        dropPosition: state.dropPosition,
        dropLevelOffset: state.dropLevelOffset ?? 0,
        indent: state.indent ?? 0,
        direction: c.rtl ? "rtl" : "ltr",
      });
      return Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, `${value}px`]));
    };
    const presentation = (result = model.result()) =>
      treePresentation(
        root.id,
        c,
        motionNode ? { ...result, rows: transitionRows } : result,
        off(),
        {
          nodeStyles: model.nodeStyles,
          top,
          left,
          itemHeight: currentItemHeight(),
          holderWidth: holder.offsetWidth,
          holderHeight: holder.offsetHeight,
          fillerHeight: filler.offsetHeight,
          heights,
          barVisible,
          moving: scrolling,
          motion: motionStyle,
          drop: dropStyle(),
        },
      );
    let motionStyle: Record<string, string> = {},
      previousRows = firstResult.rows,
      previousExpanded = model.native.state.expandedKeys;
    let motionRows: number[] = [],
      motionAt = -1,
      motionNode: HTMLElement | undefined,
      motion: ReturnType<typeof createHeightMotion> | undefined,
      motionStart: boolean | undefined,
      transitionRows: NodeView[] = [];
    const initial = treePresentation(root.id, c, firstResult, off(), {
      nodeStyles: model.nodeStyles,
      top: 0,
      left: 0,
      itemHeight: currentItemHeight(),
      holderWidth: 0,
      holderHeight: 0,
      fillerHeight: 0,
    });
    let scrollRange = initial.range;
    let restoredTop: number | undefined;
    const style = initial.prepared.own(root);
    owner.cleanup(style.dispose);
    const motionEnabled = () =>
      c.motion &&
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
    const newMotion = (appear: boolean) =>
      createHeightMotion({
        signal: owner.signal,
        appear,
        name: () => `${c.rootPrefix}-motion-collapse`,
        enabled: motionEnabled,
        commit: (action) =>
          transaction(() => {
            action();
            paintMotion();
            if (motion && !motion.classes().length) finishMotion();
          }),
        write: (declarations) => {
          motionStyle = declarations ?? {};
        },
      });
    const finishMotion = (notify = true) => {
      if (!motionNode) return;
      for (const node of [...motionNode.children])
        if (node instanceof HTMLElement && node.dataset.antgoTreeNode !== undefined) parkRow(node);
      motion?.dispose();
      motion = undefined;
      motionNode.remove();
      motionNode = undefined;
      motionRows = [];
      transitionRows = [];
      motionAt = -1;
      motionStart = undefined;
      motionStyle = {};
      if (notify) model.native.onListChangeEnd();
      repaint = true;
    };
    const paintMotion = () => {
      if (!motionNode || !motion) return;
      const current = motion.style();
      const declarations: Record<string, string> = { ...motionStyle };
      if (current.height !== null) declarations.height = `${current.height}px`;
      if (current.opacity !== null) declarations.opacity = String(current.opacity);
      motionStyle = declarations;
      motionNode.className = [`${prefix}-treenode-motion`, ...motion.classes()].join(" ");
      style.write(presentation().prepared);
      motion.afterPaint();
    };
    const plainRows =
      !c.leafIconBinding &&
      !c.customLoadingIcon &&
      c.leafIcon !== "custom" &&
      c.iconKind !== "custom" &&
      c.switcherKind !== "custom" &&
      !c.nodes.some((node) => node.customTitle || node.customIcon || node.customSwitcher);
    const owned = (node: HTMLElement, visible: boolean) => {
      // Built-in tree labels and icons have no child controllers to transfer.
      if (plainRows) return;
      if (visible) {
        if (ready) context.mountOwned(node);
      } else context.destroyOwned(node);
    };
    const parkRow = (node: HTMLElement) => {
      if (node.parentNode === source.content) return;
      if (browser) {
        rows.delete(Number(node.dataset.antgoTreeNode));
        node.remove();
        return;
      }
      owned(node, false);
      source.content.append(node);
    };
    const before = (row: HTMLElement, node: HTMLElement, next?: HTMLElement) => {
      if (node.parentNode !== row) row.insertBefore(node, next ?? null);
    };
    const actualView = (value: NodeView): NodeView => {
      if (value.sourceOnly) throw Error("tree: dormant source cannot handle an actual row");
      if (!treeSelectParent || value.disabled) return value;
      if (!parent) throw Error("tree: missing actual parent capability");
      return { ...value, disabled: parent.nodeDisabled(model.nodeProps(value.index).data) };
    };
    const draw = (raw: NodeView) => {
      const view = actualView(raw);
      let row = rows.get(view.index);
      if (!row && browser) {
        row = document.createElement("div");
        row.id = `${list.id}-node-${view.index}`;
        row.dataset.antgoTreeOwner = root.id;
        row.dataset.antgoTreeNode = String(view.index);
        row.dataset.antgoSemanticPart = `node-${view.index}-item`;
        row.dataset.antgoSemanticPartOwner = root.id;
        rows.set(view.index, row);
      }
      const data = model.records[view.index],
        sem = c.semantics.find((s) => s.key === (off() ? "disabled" : "normal"));
      if (!row || !data || !sem) throw Error("tree: invalid row presentation");
      const classes = [
        typeof data.className === "string" ? data.className : "",
        `${prefix}-treenode`,
        sem.classNames.item ?? "",
      ];
      const flags: Record<string, boolean> = {
        [`${prefix}-treenode-disabled`]: view.disabled,
        [`${prefix}-treenode-switcher-${view.expanded ? "open" : "close"}`]: !view.isLeafDeclared,
        [`${prefix}-treenode-checkbox-checked`]: view.checked,
        [`${prefix}-treenode-checkbox-indeterminate`]: view.halfChecked,
        [`${prefix}-treenode-selected`]: view.selected,
        [`${prefix}-treenode-loading`]: view.loading,
        [`${prefix}-treenode-active`]: view.active,
        [`${prefix}-treenode-leaf-last`]: !!view.isEnd.at(-1),
        [`${prefix}-treenode-draggable`]: view.draggable,
        dragging: view.dragging,
        "drop-target": view.dropTarget,
        "drop-container": view.dropContainer,
        "drag-over": !view.disabled && view.dragOver,
        "drag-over-gap-top": !view.disabled && view.dragOverGapTop,
        "drag-over-gap-bottom": !view.disabled && view.dragOverGapBottom,
        "filter-node": view.filtered,
        [`${prefix}-treenode-leaf`]: view.leaf,
      };
      for (const [name, on] of Object.entries(flags)) if (on) classes.push(name);
      row.className = classes.filter(Boolean).join(" ");
      const attr = (name: string, value: string | boolean | undefined) => {
        if (value === undefined) row.removeAttribute(name);
        else row.setAttribute(name, String(value));
      };
      attr("role", "treeitem");
      attr("aria-expanded", view.leaf ? undefined : view.expanded);
      attr("aria-selected", view.selectable && !view.disabled ? view.selected : undefined);
      attr(
        "aria-checked",
        view.checkable && !view.disabled ? (view.halfChecked ? "mixed" : view.checked) : undefined,
      );
      attr("aria-disabled", view.disabled);
      attr("draggable", view.draggable && !view.disabled);
      let indent = part(row, "indent");
      if (!indent) {
        indent = make("span", "indent");
        row.prepend(indent);
      }
      indent.className = `${prefix}-indent`;
      indent.setAttribute("aria-hidden", "true");
      indent.replaceChildren(
        ...Array.from({ length: view.level }, (_, i) => {
          const unit = document.createElement("span");
          unit.className = [
            `${prefix}-indent-unit`,
            view.isStart[i] ? `${prefix}-indent-unit-start` : "",
            view.isEnd[i] ? `${prefix}-indent-unit-end` : "",
          ]
            .filter(Boolean)
            .join(" ");
          return unit;
        }),
      );
      let selector = part(row, "content");
      if (!selector) {
        selector = make("span", "content");
        row.append(selector);
      }
      const state = view.leaf ? "normal" : view.expanded ? "open" : "close";
      selector.className = [
        `${prefix}-node-content-wrapper`,
        `${prefix}-node-content-wrapper-${state}`,
        !view.disabled && (view.selected || view.dragging) ? `${prefix}-node-selected` : "",
      ]
        .filter(Boolean)
        .join(" ");
      selector.title = view.titleText;
      let title = part(row, "title");
      if (!title) {
        title = make("span", "title");
        selector.append(title);
      }
      title.className = [`${prefix}-title`, sem.classNames.itemTitle ?? ""]
        .filter(Boolean)
        .join(" ");
      title.dataset.antgoSemanticPart = `node-${view.index}-itemTitle`;
      title.dataset.antgoSemanticPartOwner = root.id;
      if (!c.nodes[view.index]?.customTitle) {
        const scalar = readComputed(view.titleScalar);
        const textOf = (value: unknown): string => {
          if (typeof value === "string" || typeof value === "number") return String(value);
          if (Array.isArray(value)) return value.map(textOf).join("");
          if (value === null || value === undefined || typeof value === "boolean") return "";
          throw Error("tree: title data is not a renderable scalar; use Node.Title");
        };
        const text = textOf(scalar);
        const term = c.highlightBinding
          ? (context.models.read(c.highlightBinding, "string") as string)
          : "";
        const start = term ? text.indexOf(term) : -1;
        if (start < 0) {
          if (title.textContent !== text || title.childElementCount) title.textContent = text;
        } else if (title.textContent !== text || title.firstElementChild?.textContent !== term) {
          const match = document.createElement("mark");
          match.textContent = term;
          title.replaceChildren(text.slice(0, start), match, text.slice(start + term.length));
        }
      }
      let switcher = part(row, "switcher");
      const nodeSwitcher = !!data.switcherIcon && c.nodes[view.index]?.customSwitcher;
      const hideSwitcher = !view.leaf && !nodeSwitcher && c.switcherKind === "false";
      if (hideSwitcher) {
        if (switcher) {
          park(switcher);
          switcher.remove();
        }
      } else {
        if (!switcher) {
          switcher = make("span", "switcher");
          before(row, switcher, selector);
        }
        switcher.className = [
          `${prefix}-switcher`,
          `${prefix}-switcher-${view.leaf ? "noop" : view.expanded ? "open" : "close"}`,
          sem.classNames.itemSwitcher ?? "",
        ]
          .join(" ")
          .trim();
        if (!view.leaf)
          switcher.className = switcher.className.replace(
            `${prefix}-switcher-${view.expanded ? "open" : "close"}`,
            `${prefix}-switcher_${view.expanded ? "open" : "close"}`,
          );
        switcher.dataset.antgoSemanticPart = `node-${view.index}-itemSwitcher`;
        switcher.dataset.antgoSemanticPartOwner = root.id;
        if (nodeSwitcher) custom(switcher, view.index, "switcher");
        else if (view.loading) {
          if (c.customLoadingIcon) custom(switcher, view.index, "loading");
          else icon(switcher, "loading", `${prefix}-switcher-loading-icon`);
        } else if (view.leaf) {
          if (!c.showLine || c.leafIcon === "none") icon(switcher, "", "");
          else if (c.leafIcon === "custom") custom(switcher, view.index, "leaf");
          else if (c.leafIcon === "file") icon(switcher, "file", `${prefix}-switcher-line-icon`);
          else {
            park(switcher);
            if (switcher.dataset.antgoTreeBuiltin !== "line") {
              const line = document.createElement("span");
              line.className = `${prefix}-switcher-leaf-line`;
              switcher.replaceChildren(line);
              switcher.dataset.antgoTreeBuiltin = "line";
            }
          }
        } else if (c.switcherKind === "custom") custom(switcher, view.index, "switcher");
        else if (c.switcherKind === "null") icon(switcher, "", "");
        else
          icon(
            switcher,
            c.showLine ? (view.expanded ? "minus-square" : "plus-square") : "caret-down",
            c.showLine ? `${prefix}-switcher-line-icon` : `${prefix}-switcher-icon`,
          );
      }
      let drop = part(row, "drop-indicator");
      if (
        !view.disabled &&
        model.native.state.dropAllowed &&
        model.native.state.dropTargetKey === readComputed(view.key)
      ) {
        if (!drop) {
          drop = make("div", "drop-indicator");
          drop.className = `${prefix}-drop-indicator`;
          drop.dataset.antgoSemanticPart = "drop-indicator";
          drop.dataset.antgoSemanticPartOwner = root.id;
          selector.append(drop);
        }
      } else drop?.remove();
      let check = part(row, "checkbox");
      if (!view.checkable) {
        check?.remove();
      } else {
        if (!check) {
          check = make("span", "checkbox");
          before(row, check, selector);
        }
        check.className = [
          `${prefix}-checkbox`,
          view.checked ? `${prefix}-checkbox-checked` : "",
          !view.checked && view.halfChecked ? `${prefix}-checkbox-indeterminate` : "",
          view.disabled || view.disableCheckbox ? `${prefix}-checkbox-disabled` : "",
        ]
          .filter(Boolean)
          .join(" ");
        check.setAttribute("role", "checkbox");
        check.setAttribute("aria-checked", view.halfChecked ? "mixed" : String(view.checked));
        if (view.disabled || view.disableCheckboxDeclared)
          check.setAttribute("aria-disabled", String(view.disabled || view.disableCheckbox));
        else check.removeAttribute("aria-disabled");
        check.setAttribute("aria-labelledby", row.id);
        if (!check.firstElementChild) {
          const body = document.createElement("span");
          body.className = `${prefix}-checkbox-inner`;
          check.append(body);
        }
      }
      let image = part(row, "icon");
      const show = c.showIcon || (!!c.loadData && view.loading);
      if (!show) {
        if (image) {
          park(image);
          image.remove();
        }
      } else {
        if (!image) {
          image = make("span", "icon");
          selector.insertBefore(image, title);
        }
        image.dataset.antgoSemanticPart = `node-${view.index}-itemIcon`;
        image.dataset.antgoSemanticPartOwner = root.id;
        const customize = c.showIcon && (!!data.icon || c.iconKind !== "none");
        image.className = [
          sem.classNames.itemIcon ?? "",
          `${prefix}-iconEle`,
          `${prefix}-icon__${customize ? "customize" : view.leaf ? "docu" : view.expanded ? "open" : "close"}`,
          !customize && view.loading ? `${prefix}-icon_loading` : "",
        ]
          .filter(Boolean)
          .join(" ");
        if (customize) {
          if (c.nodes[view.index]?.customIcon || c.iconKind === "custom")
            custom(image, view.index, "icon");
          else
            icon(
              image,
              view.isLeafDeclared ? "file" : view.expanded ? "folder-open" : "folder",
              "",
            );
        } else icon(image, "", "");
      }
    };
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (!treeSelectParent && hash) context.themes.componentClass(root, hash, false);
        if (!treeSelectParent && next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!treeSelectParent && !scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "tree",
          links.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
    };
    const clearMotion = () => finishMotion(false);
    const paint = (viewportOnly = false) => {
      if (painting) {
        repaint = true;
        return;
      }
      painting = true;
      try {
        if (!viewportOnly && parent && treeSelectParent) {
          const frame = parentState();
          c.semantics = parentSemantics(frame);
          // Scalar presentation follows the same resolved class defaults as SSR.
          const resolved = resolveParentProps(frame);
          for (const name of [
            "checkable",
            "checkStrictly",
            "multiple",
            "selectable",
            "showIcon",
            "blockNode",
            "showLine",
            "virtual",
            "focusable",
            "motion",
          ] as const)
            c[name] = Boolean(resolved[name]);
          c.disabled = Boolean(resolved.disabled);
          c.rtl = resolved.direction === "rtl";
          for (const [name, source] of [
            ["height", "height"],
            ["itemHeight", "itemHeight"],
            ["itemScrollOffset", "itemScrollOffset"],
          ] as const) {
            const value = resolved[source];
            if (value === undefined) delete c[name];
            else if (typeof value === "number" && Number.isFinite(value)) c[name] = value;
            else throw Error("tree: invalid original parent dimension");
          }
        }
        if (!viewportOnly) {
          if (c.showIconWhen) c.showIcon = context.models.condition(c.showIconWhen);
          if (c.showLineWhen) c.showLine = context.models.condition(c.showLineWhen);
          if (c.leafIconBinding) {
            const kind = context.models.read(c.leafIconBinding, "string");
            if (kind !== "line" && kind !== "file" && kind !== "custom")
              throw Error("tree: invalid leaf icon");
            c.leafIcon = kind;
          }
          model.disabled(off());
          model.sync();
          lastResult = model.result();
        }
        const result = lastResult,
          sem = c.semantics.find((s) => s.key === (off() ? "disabled" : "normal"));
        if (!sem) throw Error("tree: missing semantics");
        if (!viewportOnly) {
          root.dataset.antgoSemanticState = sem.key;
          root.className = [
            root.dataset.antgoTreeBaseclass ?? "",
            c.showLineWhen && c.showLine ? `${prefix}-show-line` : "",
            c.showIconWhen && !c.showIcon ? `${prefix}-icon-hide` : "",
            treeSelectParent ? "" : hash,
            treeSelectParent ? "" : (root.dataset.antgoCssVar ?? ""),
            sem.classNames.root ?? "",
            off() ? `${prefix}-disabled` : "",
          ]
            .filter(Boolean)
            .join(" ");
          list.className = `${prefix}-list`;
          if (c.focusable && !off()) list.tabIndex = c.tabIndex;
          else list.removeAttribute("tabindex");
        }
        const active = result.rows.find((row) => row.active);
        if (active) {
          const node = rows.get(active.index);
          if (node) list.setAttribute("aria-activedescendant", node.id);
        } else list.removeAttribute("aria-activedescendant");
        if (motionNode && !motionEnabled()) finishMotion();
        if (
          !viewportOnly &&
          ready &&
          !restoring &&
          motionEnabled() &&
          !model.native.state.draggingNodeKey
        ) {
          const diff = findExpandedKeys(previousExpanded, model.native.state.expandedKeys);
          if (diff.key !== null && !motionNode) {
            const shorter = diff.add ? previousRows : result.rows,
              longer = diff.add ? result.rows : previousRows;
            const keyed = (row: NodeView) => {
              const key = readComputed(row.key);
              if (typeof key !== "string" && typeof key !== "number")
                throw Error("tree: invalid motion key");
              return { ...row, key };
            };
            const range = getMinimumRangeTransitionRange(
              getExpandRange(shorter.map(keyed), longer.map(keyed), diff.key),
              c.virtual,
              c.height,
              currentItemHeight(),
            );
            motionRows = range.map((row) => row.index);
            motionAt = shorter.findIndex((row) => readComputed(row.key) === diff.key) + 1;
            // rc-tree renders a motion placeholder even for an unloaded
            // branch. Its empty range still locks expansion until motion ends.
            const anchor = shorter[motionAt - 1];
            if (!anchor && motionRows.length) throw Error("tree: missing motion anchor");
            if (anchor) {
              motionNode = make("div", "motion");
              motionNode.dataset.antgoSemanticPart = "motion";
              motionNode.dataset.antgoSemanticPartOwner = root.id;
              transitionRows = [...shorter];
              transitionRows.splice(motionAt, 0, {
                ...anchor,
                index: -1,
                key: computedValue(MOTION_KEY),
              });
              motion = newMotion(diff.add);
              motion.bind(motionNode);
              motionStart = diff.add;
              model.native.onListChangeStart();
            }
          }
        }
        const plan = presentation(result);
        scrollRange = plan.range;
        top = keepInRange(top, (plan.range.scrollHeight ?? Number.NaN) - (c.height ?? Number.NaN));
        const visible = (motionNode ? transitionRows : result.rows).slice(
          plan.range.start,
          plan.range.end + 1,
        );
        // Filtered parent sources retain their Go content in templates. Only
        // actual visible rows participate in TreeSelect's render-time rules.
        // The last full paint already prepared the detached rows. A scroll
        // only moves those rows into and out of the visible window.
        if (browser) {
          // The window owns scalar rows. Collapsed and offscreen nodes have
          // no business components to preserve, so release them on eviction.
          for (const row of visible)
            if (row.index !== -1 && (!viewportOnly || !rows.has(row.index))) draw(row);
          if (motionNode)
            for (const index of motionRows) {
              const row = result.all[index];
              if (row && !rows.has(index)) draw(row);
            }
          if (active && rows.has(active.index))
            list.setAttribute("aria-activedescendant", `${list.id}-node-${active.index}`);
        } else if (treeSelectParent) {
          // Filtered rows are prepared lazily. Apply the latest selection and
          // disabled state to a parked row only as it enters the window.
          for (const row of visible)
            if (row.index !== -1 && (!viewportOnly || rows.get(row.index)?.parentNode !== inner))
              draw(row);
        } else if (!viewportOnly) {
          for (const row of result.all) if (row.index !== -1) draw(row);
        }
        let order: HTMLElement[] = visible.map((view) => {
          const row = view.index === -1 ? motionNode : rows.get(view.index);
          if (!row) throw Error("tree: missing visible row");
          return row;
        });
        if (motionNode) {
          if (!order.includes(motionNode)) {
            finishMotion();
            order = model
              .result()
              .rows.slice(plan.range.start, plan.range.end + 1)
              .map((view) => {
                const row = rows.get(view.index);
                if (!row) throw Error("tree: missing visible row");
                return row;
              });
          } else
            for (const index of motionRows) {
              const row = rows.get(index);
              if (row && row.parentNode !== motionNode) {
                motionNode.append(row);
                owned(row, true);
              }
            }
        }
        const live = new Set(order);
        for (const node of [...inner.children])
          if (node instanceof HTMLElement && !live.has(node)) {
            if (node === motionNode) continue;
            if (node.dataset.antgoTreeNode !== undefined) parkRow(node);
            else node.remove();
          }
        let cursor = inner.firstElementChild;
        for (const node of order) {
          const entering = node.parentNode !== inner;
          if (node !== cursor) inner.insertBefore(node, cursor);
          if (!browser && entering && node !== motionNode) owned(node, true);
          cursor = node.nextElementSibling;
        }
        style.write(plan.prepared);
        if (motion && motionStart !== undefined) {
          if (!motionStart) motion.sync(true);
          motion.sync(motionStart);
          motionStart = undefined;
        }
        paintMotion();
        previousRows = result.rows;
        previousExpanded = [...model.native.state.expandedKeys];
        if (holder.scrollTop !== top) {
          holder.scrollTop = top;
          if (restoring) restoredTop = holder.scrollTop;
        }
        syncBars(plan.range.verticalScrollbar, plan.range.horizontalScrollbar);
        if (ready) queueMeasure();
      } finally {
        painting = false;
      }
    };
    const queueMeasure = () => {
      if (measureQueued) return;
      measureQueued = true;
      queueMicrotask(() => {
        measureQueued = false;
        if (owner.signal.aborted) return;
        let changed = false;
        const all = lastResult.all;
        for (const row of [...inner.children])
          if (row instanceof HTMLElement && row.offsetParent) {
            const index = Number(row.dataset.antgoTreeNode);
            const key =
              row === motionNode
                ? MOTION_KEY
                : readComputed(all[index]?.key ?? computedValue(undefined));
            if (typeof key !== "string" && typeof key !== "number")
              throw Error("tree: invalid measured key");
            const css = getComputedStyle(row),
              value =
                row.offsetHeight +
                (parseFloat(css.marginTop) || 0) +
                (parseFloat(css.marginBottom) || 0);
            if (heights.get(key) !== value) {
              heights.set(key, value);
              changed = true;
            }
          }
        if (changed) viewport(() => {});
        if (scrollTarget) settleScroll();
        if (c.loadData && !loadFrame)
          loadFrame = requestAnimationFrame(() => {
            loadFrame = 0;
            defaultLoads();
          });
      });
    };
    const defaultLoads = () => {
      for (const row of model.result().rows) {
        const node = rows.get(row.index);
        if (
          !node ||
          !inner.contains(node) ||
          !row.expanded ||
          row.loading ||
          row.loaded ||
          row.leaf
        )
          continue;
        if (
          model.native.state.keyEntities[String(model.nodeProps(row.index).eventKey)]?.children
            ?.length
        )
          continue;
        report(() => {
          const result = model.native.onNodeLoad(model.eventNode(row.index));
          result?.catch((error) => {
            if (!owner.signal.aborted) context.report(error);
          });
        });
      }
    };
    const hideBar = () => {
      barTimer = undefined;
      barUntil = 0;
      if (!bars.size) {
        barVisible = false;
        return;
      }
      viewport(() => {
        barVisible = false;
      });
    };
    const barShow = () => {
      if (!scrollRange.useVirtual) return;
      barVisible = true;
      barUntil = Date.now() + 3000;
      if (barTimer !== undefined) clearTimeout(barTimer);
      barTimer = setTimeout(hideBar, 3000);
    };
    let barDrag: { axis: "v" | "h"; page: number; start: number } | undefined;
    const bars = new Map<string, HTMLElement>();
    const barGeometry = (axis: "v" | "h") => {
      const horizontal = axis === "h",
        plan = presentation();
      const size = horizontal ? holder.offsetWidth : holder.offsetHeight;
      const range = horizontal ? (c.scrollWidth ?? 0) : (plan.range.scrollHeight ?? 0);
      const spin = getSpinSize(size, range),
        scrollRange = range - size || 0,
        offsetRange = size - spin || 0;
      const offset = horizontal ? left : top;
      return {
        size,
        spin,
        scrollRange,
        offsetRange,
        top: offset === 0 || scrollRange === 0 ? 0 : (offset / scrollRange) * offsetRange,
      };
    };
    const pagePosition = (event: MouseEvent | TouchEvent, horizontal: boolean) => {
      const point = "touches" in event ? event.touches[0] : event;
      return point ? (horizontal ? point.pageX : point.pageY) : Number.NaN;
    };
    const barScroll = (axis: "v" | "h", thumb: number) => {
      const geometry = barGeometry(axis),
        value = getScrollOffsetByThumbTop(thumb, geometry.scrollRange, geometry.offsetRange);
      if (axis === "h") left = value;
      else top = value;
      barShow();
    };
    const barDown = (event: MouseEvent | TouchEvent, axis: "v" | "h", bar: HTMLElement) => {
      event.stopPropagation();
      event.preventDefault();
      const horizontal = axis === "h",
        page = pagePosition(event, horizontal),
        geometry = barGeometry(axis);
      if (!Number.isFinite(page)) return;
      if (bar.firstElementChild?.contains(event.target instanceof Node ? event.target : null)) {
        barDrag = { axis, page, start: geometry.top };
        scrolling = true;
      } else if (!(event instanceof MouseEvent) || event.button === 0) {
        const rect = bar.getBoundingClientRect();
        const start = horizontal ? (c.rtl ? rect.right : rect.left) : rect.top;
        barScroll(axis, (horizontal && c.rtl ? start - page : page - start) - geometry.spin / 2);
      }
    };
    const pendingBar = latestFrame((event: MouseEvent | TouchEvent) => {
      if (!barDrag) return;
      const current = barDrag,
        horizontal = current.axis === "h",
        bar = bars.get(current.axis);
      if (!bar) return;
      const geometry = barGeometry(current.axis),
        rect = bar.getBoundingClientRect();
      const delta =
        ((pagePosition(event, horizontal) - current.page) * geometry.size) /
        (horizontal ? rect.width : rect.height);
      viewport(() =>
        barScroll(current.axis, current.start + (horizontal && c.rtl ? -delta : delta)),
      );
    }, owner.signal);
    const barMove = (event: MouseEvent | TouchEvent) => {
      if (barDrag) pendingBar.schedule(event);
    };
    const barUp = () => {
      pendingBar.flush();
      if (barDrag)
        viewport(() => {
          barDrag = undefined;
          scrolling = false;
        });
    };
    window.addEventListener("mousemove", barMove, { passive: true, signal: owner.signal });
    window.addEventListener("touchmove", barMove, { passive: true, signal: owner.signal });
    window.addEventListener("mouseup", barUp, { passive: true, signal: owner.signal });
    window.addEventListener("touchcancel", barUp, { passive: true, signal: owner.signal });
    window.addEventListener("touchend", barUp, { passive: true, signal: owner.signal });
    for (const node of list.querySelectorAll(":scope>[data-antgo-tree-scrollbar]")) node.remove();
    function syncBars(vertical: boolean, horizontal: boolean) {
      for (const [axis, visible] of [
        ["v", vertical],
        ["h", horizontal],
      ] as const) {
        let bar = bars.get(axis);
        if (!visible) {
          bar?.remove();
          bars.delete(axis);
          continue;
        }
        if (!bar) {
          bar = make("div", `scrollbar-${axis}`);
          bar.dataset.antgoTreeScrollbar = axis;
          bar.dataset.antgoSemanticPart = `scrollbar-${axis}`;
          bar.dataset.antgoSemanticPartOwner = root.id;
          const thumb = make("div", `scrollbar-${axis}-thumb`);
          thumb.dataset.antgoSemanticPart = `scrollbar-${axis}-thumb`;
          thumb.dataset.antgoSemanticPartOwner = root.id;
          thumb.className = `${prefix}-list-scrollbar-thumb`;
          bar.append(thumb);
          const actual = bar;
          actual.addEventListener(
            "mousedown",
            (event) => report(() => barDown(event, axis, actual)),
            { signal: owner.signal },
          );
          actual.addEventListener(
            "touchstart",
            (event) => report(() => barDown(event, axis, actual)),
            { passive: false, signal: owner.signal },
          );
          list.append(bar);
          bars.set(axis, bar);
        }
        bar.className = [
          `${prefix}-list-scrollbar`,
          `${prefix}-list-scrollbar-${axis === "v" ? "vertical" : "horizontal"}`,
          barVisible ? `${prefix}-list-scrollbar-visible` : "",
        ]
          .filter(Boolean)
          .join(" ");
      }
    }
    const snapshot = (): JSONValue => ({
      tree: model.snapshot(),
      top,
      left,
      heights: [...heights],
      barVisible,
      barRemaining: barUntil ? Math.max(0, barUntil - Date.now()) : null,
      motion: motion?.snapshot() ?? null,
      transition: transitionRows.map((row) => row.index),
      motionRows,
      motionAt,
    });
    const load = (raw: unknown, rollback = false) => {
      if (
        !isRecord(raw) ||
        typeof raw.top !== "number" ||
        !Number.isFinite(raw.top) ||
        typeof raw.left !== "number" ||
        !Number.isFinite(raw.left) ||
        !Array.isArray(raw.heights) ||
        typeof raw.barVisible !== "boolean" ||
        !Array.isArray(raw.motionRows) ||
        typeof raw.motionAt !== "number" ||
        !Number.isInteger(raw.motionAt) ||
        !Array.isArray(raw.transition)
      )
        throw Error("tree: invalid snapshot");
      restoring = true;
      try {
        model.restore(raw.tree, rollback);
        top = raw.top;
        left = raw.left;
        heights.clear();
        for (const pair of raw.heights) {
          if (
            !Array.isArray(pair) ||
            pair.length !== 2 ||
            !(
              typeof pair[0] === "string" ||
              (typeof pair[0] === "number" && Number.isFinite(pair[0]))
            ) ||
            typeof pair[1] !== "number" ||
            !Number.isFinite(pair[1])
          )
            throw Error("tree: invalid height cache");
          heights.set(pair[0], pair[1]);
        }
        barVisible = raw.barVisible;
        if (barTimer !== undefined) clearTimeout(barTimer);
        barTimer = undefined;
        barUntil = 0;
        if (raw.barRemaining !== null) {
          if (
            typeof raw.barRemaining !== "number" ||
            !Number.isFinite(raw.barRemaining) ||
            raw.barRemaining < 0 ||
            raw.barRemaining > 3000
          )
            throw Error("tree: invalid scrollbar deadline");
          if (scrollRange.useVirtual) {
            barUntil = Date.now() + raw.barRemaining;
            barTimer = setTimeout(hideBar, raw.barRemaining);
          }
        }
        clearMotion();
        // A new owner can already have loaded children. Restore an empty
        // placeholder only when rolling back the same owner's transaction.
        if (motionEnabled() && (raw.motionRows.length || (rollback && raw.motion !== null))) {
          motionRows = raw.motionRows.map((value) => {
            if (typeof value !== "number" || !Number.isInteger(value) || !rows.has(value))
              throw Error("tree: invalid motion source");
            return value;
          });
          motionAt = raw.motionAt;
          motionNode = make("div", "motion");
          motionNode.dataset.antgoSemanticPart = "motion";
          motionNode.dataset.antgoSemanticPartOwner = root.id;
          const all = model.result().all;
          const anchorIndex = raw.transition[motionAt - 1];
          if (
            typeof anchorIndex !== "number" ||
            !Number.isInteger(anchorIndex) ||
            !all[anchorIndex]
          )
            throw Error("tree: missing motion snapshot anchor");
          const anchor = all[anchorIndex];
          transitionRows = raw.transition.map((value) => {
            if (value === -1) return { ...anchor, index: -1, key: computedValue(MOTION_KEY) };
            if (typeof value !== "number" || !Number.isInteger(value) || !all[value])
              throw Error("tree: invalid transition row");
            return all[value];
          });
          motion = newMotion(false);
          motion.bind(motionNode);
          motion.restore(raw.motion);
          model.native.onListChangeStart();
        }
        paint();
      } finally {
        restoring = false;
      }
    };
    function transaction(action: () => void, viewportOnly = false) {
      if (owner.signal.aborted) return;
      if (busy) {
        action();
        repaint = true;
        return;
      }
      const saved = snapshot(),
        dom = checkpointDOM(root),
        inactive = viewportOnly ? checkpointRowOrder() : checkpointDOM(source.content),
        childState = context.captureTree(inner),
        regions = context.checkpointRegions(inner),
        slotHosts = new Map([...slots].map(([name, slot]) => [name, slot.host])),
        models = context.models.snapshot(),
        batch = context.models.batch(),
        publication = context.events.publication(),
        focus = captureFocus(),
        native = viewportOnly && plainRows ? undefined : context.checkpointNative();
      const restoreParent = parent?.checkpoint();
      busy = true;
      try {
        const apply = () => {
          if (viewportOnly) action();
          else model.run(action);
          paint(viewportOnly);
        };
        if (motion) motion.change(apply);
        else apply();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (undo: () => void) => {
            try {
              undo();
            } catch (e) {
              errors.push(e);
            }
          };
        attempt(() => batch.rollback());
        attempt(() => context.models.restore(models));
        attempt(dom);
        attempt(inactive);
        attempt(() => {
          for (const [name, slot] of slots) {
            if (slot.host) hosts.delete(slot.host);
            slot.host = slotHosts.get(name);
            if (slot.host) hosts.set(slot.host, slot);
          }
          bars.clear();
          for (const node of list.querySelectorAll<HTMLElement>(
            ":scope>[data-antgo-tree-scrollbar]",
          ))
            if (node.dataset.antgoTreeScrollbar) bars.set(node.dataset.antgoTreeScrollbar, node);
        });
        if (restoreParent) attempt(restoreParent);
        attempt(() => load(saved, true));
        attempt(() => context.mountOwned(inner));
        attempt(() => context.restoreTree(inner, childState));
        attempt(regions);
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => restoreFocus(focus));
        if (native) attempt(native);
        repaint = false;
        throw errors.length === 1 ? error : new AggregateError(errors, "tree: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
      if (repaint) {
        repaint = false;
        refresh();
      }
    }
    function checkpointRowOrder() {
      // No dormant row is edited during a scroll. Only its parent/order can change.
      const nodes = [...source.content.childNodes];
      return () => {
        for (const node of nodes) source.content.append(node);
      };
    }
    function viewport(action: () => void) {
      const simple =
        ready &&
        (!parent || treeSelectParent) &&
        !motionNode &&
        !restoring &&
        !loader &&
        scrollRange.useVirtual &&
        !model.native.state.draggingNodeKey;
      report(action, simple);
    }
    const report = (action: () => void, viewportOnly = false) => {
      try {
        transaction(action, viewportOnly);
      } catch (error) {
        context.report(error);
      }
    };
    const refresh = () => {
      if (!ready) return;
      if (busy || painting) {
        repaint = true;
        return;
      }
      theme();
      report(() => {});
    };
    const encodeKey = (key: unknown) => {
      const value = storedValue(c.keyCodec, key);
      if (value === undefined) throw Error("tree: undefined key requires value.Value");
      return value;
    };
    const dataNode = (data: Data): JSONValue => {
      const index = model.sourceIndex(data);
      if (index === undefined) throw Error("tree: unknown event data");
      return { key: encodeKey(model.nodeProps(index).eventKey), data: computedValue(data) };
    };
    function nodeInfo(raw: unknown): JSONValue {
      if (!isRecord(raw)) throw Error("tree: invalid event node");
      const entity = model.native.state.keyEntities[String(raw.key)];
      if (!entity) throw Error("tree: missing event entity");
      const result: Record<string, JSONValue> = {
        key: encodeKey(raw.key),
        data: computedValue(entity.node),
        pos: typeof raw.pos === "string" ? raw.pos : "",
      };
      for (const name of [
        "expanded",
        "selected",
        "checked",
        "loaded",
        "loading",
        "halfChecked",
        "dragOver",
        "dragOverGapTop",
        "dragOverGapBottom",
        "active",
      ])
        result[name] = raw[name] === true;
      return result;
    }
    const eventData = (event: unknown, node: Element = list) => {
      const actual =
        isRecord(event) && event.nativeEvent instanceof Event ? event.nativeEvent : event;
      if (!(actual instanceof Event)) throw Error("tree: expected actual native event");
      return domSnapshot(node, actual);
    };
    function emit(name: string, args: unknown[]) {
      if (parent) {
        parent.event(name, args);
        return;
      }
      if (owner.signal.aborted) return;
      const write = (kind: string, value: unknown) => {
        const source = c.sources.find((s) => s.kind === kind);
        if (source?.binding) context.models.write(source.binding, storedValue(source.codec, value));
      };
      let binding: Binding | undefined, data: JSONValue;
      if (name === "ActiveChange") {
        binding = c.onActiveChange;
        data = computedValue(args[0]);
      } else if (["Expand", "Select", "Check", "Load"].includes(name)) {
        const info = args[1];
        if (!isRecord(info)) throw Error("tree: invalid native key event");
        let kind = "expanded";
        if (name === "Check") kind = "checked";
        else if (name === "Load") kind = "loaded";
        else if (name === "Select") kind = "selected";
        write(kind, args[0]);
        const detail: Record<string, JSONValue> = { node: nodeInfo(info.node) };
        for (const field of ["event", "expanded", "selected", "checked"])
          if (Object.hasOwn(info, field)) {
            const value = info[field];
            if (typeof value !== "string" && typeof value !== "boolean")
              throw Error("tree: invalid event flag");
            detail[field] = value;
          }
        if (info.nativeEvent !== undefined) detail.nativeEvent = eventData(info.nativeEvent);
        for (const field of ["selectedNodes", "checkedNodes"]) {
          if (Object.hasOwn(info, field)) {
            const value = info[field];
            if (!Array.isArray(value)) throw Error("tree: invalid node collection");
            detail[field] = value.map((item) => {
              if (!isRecord(item)) throw Error("tree: invalid record");
              return dataNode(item);
            });
          }
        }
        if (Object.hasOwn(info, "halfCheckedKeys")) {
          if (!Array.isArray(info.halfCheckedKeys)) throw Error("tree: invalid half check keys");
          detail.halfCheckedKeys = info.halfCheckedKeys.map(encodeKey);
        }
        if (Object.hasOwn(info, "checkedNodesPositions")) {
          if (!Array.isArray(info.checkedNodesPositions))
            throw Error("tree: invalid node positions");
          detail.checkedNodesPositions = info.checkedNodesPositions.map((item) => {
            if (!isRecord(item) || !isRecord(item.node) || typeof item.pos !== "string")
              throw Error("tree: invalid checked position");
            return { node: dataNode(item.node), pos: item.pos };
          });
        }
        if (name === "Check") {
          binding = c.onCheck;
          data = { value: computedValue(args[0]), info: detail };
        } else {
          if (!Array.isArray(args[0])) throw Error("tree: invalid event keys");
          data = { keys: args[0].map(encodeKey), info: detail };
          if (name === "Expand") binding = c.onExpand;
          else if (name === "Select") binding = c.onSelect;
          else binding = c.onLoad;
        }
      } else if (["Focus", "Blur", "KeyDown", "MouseDown"].includes(name)) {
        data = eventData(args[0]);
        if (name === "Focus") binding = c.onFocus;
        else if (name === "Blur") binding = c.onBlur;
        else if (name === "KeyDown") binding = c.onKeyDown;
        else binding = c.onMouseDown;
      } else {
        let event: unknown, node: unknown, info: Record<string, unknown> | undefined;
        if (name === "Click" || name === "DoubleClick") {
          [event, node] = args;
          binding = name === "Click" ? c.onClick : c.onDoubleClick;
        } else {
          if (!isRecord(args[0])) throw Error("tree: invalid mouse event");
          info = args[0];
          event = info.event;
          node = info.node;
          if (name === "MouseEnter") binding = c.onMouseEnter;
          else if (name === "MouseLeave") binding = c.onMouseLeave;
          else if (name === "RightClick") binding = c.onRightClick;
          else if (name === "DragStart") binding = c.onDragStart;
          else if (name === "DragEnter") binding = c.onDragEnter;
          else if (name === "DragOver") binding = c.onDragOver;
          else if (name === "DragLeave") binding = c.onDragLeave;
          else if (name === "DragEnd") binding = c.onDragEnd;
          else if (name === "Drop") binding = c.onDrop;
        }
        data = { event: eventData(event, receiver ?? list), node: nodeInfo(node) };
        if (info && isRecord(data)) {
          if (Object.hasOwn(info, "expandedKeys")) {
            if (!Array.isArray(info.expandedKeys)) throw Error("tree: invalid drag expanded keys");
            data.expandedKeys = info.expandedKeys.map(encodeKey);
          }
          if (name === "Drop") {
            data.dragNode = info.dragNode === null ? null : nodeInfo(info.dragNode);
            if (
              !Array.isArray(info.dragNodesKeys) ||
              typeof info.dropPosition !== "number" ||
              typeof info.dropToGap !== "boolean"
            )
              throw Error("tree: invalid drop info");
            data.dragNodesKeys = info.dragNodesKeys.map(encodeKey);
            data.dropPosition = info.dropPosition;
            data.dropToGap = info.dropToGap;
          }
        }
      }
      if (binding) context.events.emit(root, `tree.${name}`, binding, data);
    }
    let receiver: HTMLElement | undefined;
    const eventNode = (event: Event) => {
      if (!(event.target instanceof Element)) return null;
      let node = event.target.closest<HTMLElement>("[data-antgo-tree-node]");
      while (node && node !== root) {
        if (node.dataset.antgoTreeOwner === root.id) {
          const index = Number(node.dataset.antgoTreeNode);
          return { row: node, index, props: model.nodeProps(index), data: model.eventNode(index) };
        }
        node = node.parentElement?.closest<HTMLElement>("[data-antgo-tree-node]") ?? null;
      }
      return null;
    };
    const nativeEvent = (event: Event): NativeEvent => ({
      nativeEvent: event,
      ...(event instanceof KeyboardEvent ? { key: event.key } : {}),
      shiftKey: event instanceof MouseEvent ? event.shiftKey : false,
      ctrlKey: event instanceof MouseEvent ? event.ctrlKey : false,
      metaKey: event instanceof MouseEvent ? event.metaKey : false,
      ...(event instanceof MouseEvent ? { clientX: event.clientX, clientY: event.clientY } : {}),
      target: event.target,
      currentTarget: receiver ?? list,
      relatedTarget: event instanceof MouseEvent ? event.relatedTarget : null,
      preventDefault: () => event.preventDefault(),
      persist: () => {},
    });
    list.addEventListener("mousedown", (event) => report(() => model.native.onMouseDown(event)), {
      signal: owner.signal,
    });
    window.addEventListener("mouseup", () => model.native.onGlobalMouseUp(), {
      signal: owner.signal,
    });
    list.addEventListener(
      "click",
      (event) =>
        report(() => {
          const node = eventNode(event);
          if (!node) return;
          const target = event.target instanceof Element ? event.target : null;
          if (!target) return;
          const current = model.result().all[node.index];
          const view = current ? actualView(current) : undefined;
          if (!view) return;
          if (target.closest("[data-antgo-tree-part=switcher]")) {
            if (!view.leaf && !view.loading)
              model.native.onNodeExpand(nativeEvent(event), node.data);
            return;
          }
          if (target.closest("[data-antgo-tree-part=checkbox]")) {
            if (!view.disabled && view.checkable && !view.disableCheckbox)
              model.native.onNodeCheck(nativeEvent(event), node.data, !view.checked);
            return;
          }
          const selector = part(node.row, "content");
          if (!selector?.contains(target)) return;
          receiver = selector;
          try {
            model.native.onNodeClick(nativeEvent(event), node.data);
            if (!view.disabled) {
              if (view.selectable) model.native.onNodeSelect(nativeEvent(event), node.data);
              else if (view.checkable && !view.disableCheckbox)
                model.native.onNodeCheck(nativeEvent(event), node.data, !view.checked);
            }
          } finally {
            receiver = undefined;
          }
        }),
      { signal: owner.signal },
    );
    list.addEventListener(
      "dblclick",
      (event) =>
        report(() => {
          const node = eventNode(event);
          if (!node) return;
          receiver = part(node.row, "content");
          if (!receiver?.contains(event.target instanceof Node ? event.target : null)) {
            receiver = undefined;
            return;
          }
          try {
            model.native.onNodeDoubleClick(nativeEvent(event), node.data);
          } finally {
            receiver = undefined;
          }
        }),
      { signal: owner.signal },
    );
    list.addEventListener(
      "contextmenu",
      (event) =>
        report(() => {
          const node = eventNode(event);
          if (node) {
            receiver = part(node.row, "content");
            if (!receiver?.contains(event.target instanceof Node ? event.target : null)) {
              receiver = undefined;
              return;
            }
            try {
              model.native.onNodeContextMenu(nativeEvent(event), node.data);
            } finally {
              receiver = undefined;
            }
          }
          if (c.onContextMenu)
            context.events.emit(root, "tree.contextMenu", c.onContextMenu, eventData(event));
        }),
      { signal: owner.signal },
    );
    for (const [type, method] of [
      ["mouseover", "onNodeMouseEnter"],
      ["mouseout", "onNodeMouseLeave"],
    ] as const) {
      // Moving rows under a stationary pointer also fires these events.
      if (type === "mouseover" ? !c.onMouseEnter : !c.onMouseLeave) continue;
      list.addEventListener(
        type,
        (event) =>
          report(() => {
            const node = eventNode(event);
            if (!node) return;
            const selector = part(node.row, "content");
            if (
              !selector?.contains(event.target instanceof Node ? event.target : null) ||
              (event.relatedTarget instanceof Node && selector.contains(event.relatedTarget))
            )
              return;
            receiver = selector;
            try {
              model.native[method](nativeEvent(event), node.data);
            } finally {
              receiver = undefined;
            }
          }),
        { signal: owner.signal },
      );
    }
    list.addEventListener(
      "mousemove",
      () => {
        if (model.native.state.activeKey !== null) report(() => model.native.onActiveChange(null));
      },
      {
        signal: owner.signal,
      },
    );
    list.addEventListener(
      "focusin",
      (event) => {
        if (event.target instanceof HTMLElement && isRestoringFocus(event.target)) return;
        report(() => model.native.onFocus(event));
      },
      { signal: owner.signal },
    );
    list.addEventListener(
      "focusout",
      (event) => {
        if (event.target instanceof HTMLElement && isRestoringFocus(event.target)) return;
        report(() => model.native.onBlur(event));
      },
      { signal: owner.signal },
    );
    list.addEventListener(
      "keydown",
      (event) => report(() => model.native.onKeyDown(nativeEvent(event))),
      { signal: owner.signal },
    );
    for (const type of [
      "dragstart",
      "dragenter",
      "dragover",
      "dragleave",
      "dragend",
      "drop",
    ] as const)
      list.addEventListener(
        type,
        (event) =>
          report(() => {
            const node = eventNode(event);
            if (!node) return;
            const current = model.result().all[node.index];
            const view = current ? actualView(current) : undefined;
            if (!view?.draggable || (type === "dragstart" && view.disabled)) return;
            event.stopPropagation();
            if (type === "dragenter" || type === "dragover" || type === "drop")
              event.preventDefault();
            receiver = node.row;
            try {
              if (type === "dragstart") {
                finishMotion();
                try {
                  event.dataTransfer?.setData("text/plain", "");
                } catch {}
                model.native.onNodeDragStart(nativeEvent(event), node.props);
              } else if (type === "dragenter")
                model.native.onNodeDragEnter(nativeEvent(event), node.props);
              else if (type === "dragover")
                model.native.onNodeDragOver(nativeEvent(event), node.props);
              else if (type === "dragleave")
                model.native.onNodeDragLeave(nativeEvent(event), node.props);
              else if (type === "dragend")
                model.native.onNodeDragEnd(nativeEvent(event), node.props);
              else model.native.onNodeDrop(nativeEvent(event), node.props);
            } finally {
              receiver = undefined;
            }
          }),
        { signal: owner.signal },
      );
    holder.addEventListener(
      "scroll",
      (event) => {
        // A virtual scroll first updates the logical offset. Its native
        // scroll event still belongs to onScroll, except during restoration.
        const restored = restoredTop;
        restoredTop = undefined;
        if (holder.scrollTop === restored) return;
        if (holder.scrollTop !== top)
          viewport(() => {
            top = holder.scrollTop;
            barShow();
          });
        // Wheel/touch already painted this offset. Its native notification
        // still belongs to the caller, without another Tree transaction.
        try {
          if (parent) parent.event("Scroll", [eventData(event, holder)]);
          else if (c.onScroll)
            context.events.emit(root, "tree.scroll", c.onScroll, eventData(event, holder));
        } catch (error) {
          context.report(error);
        }
      },
      { passive: true, signal: owner.signal },
    );
    mountVirtualScroll(holder, {
      signal: owner.signal,
      bounds: () => {
        if (!ready || !c.height || !scrollRange.useVirtual) return;
        return {
          top,
          maxTop: (scrollRange.scrollHeight ?? 0) - c.height,
          left,
          maxLeft: c.scrollWidth ? c.scrollWidth - holder.clientWidth : 0,
          height: c.height,
          itemHeight: currentItemHeight(),
        };
      },
      vertical: (next, limit) => {
        const value = keepInRange(next, limit);
        if (value !== top)
          viewport(() => {
            top = value;
            barShow();
          });
      },
      ...(c.scrollWidth
        ? {
            horizontal: (delta: number) => {
              const value = keepInHorizontalRange(
                left + (c.rtl ? -delta : delta),
                c.scrollWidth,
                holder.clientWidth,
              );
              if (value !== left)
                viewport(() => {
                  left = value;
                  barShow();
                });
            },
          }
        : {}),
    });
    function scroll(value: TreeScroll | unknown) {
      if (value === undefined || value === null) {
        barShow();
        return;
      }
      if (typeof value === "number") {
        top = keepInRange(
          value,
          (presentation().range.scrollHeight ?? Number.NaN) - (c.height ?? Number.NaN),
        );
        return;
      }
      if (!isRecord(value)) throw Error("tree: invalid scroll argument");
      if (typeof value.left === "number")
        left = keepInHorizontalRange(value.left, c.scrollWidth, holder.clientWidth);
      if (typeof value.top === "number") {
        top = keepInRange(
          value.top,
          (presentation().range.scrollHeight ?? Number.NaN) - (c.height ?? Number.NaN),
        );
        return;
      }
      if (value.autoExpand === true)
        model.native.setExpandedKeys(
          [...new Set([...model.native.state.expandedKeys, value.key])].map((key) => {
            if (typeof key !== "string" && typeof key !== "number")
              throw Error("tree: invalid scroll key");
            return key;
          }),
        );
      const result = model.result(),
        keys = result.rows.map((row) => readComputed(row.key));
      const index = typeof value.index === "number" ? value.index : keys.indexOf(value.key);
      if (index < 0) return;
      scrollTarget = {
        index,
        offset: typeof value.offset === "number" ? value.offset : 0,
        originAlign: value.align === "top" || value.align === "bottom" ? value.align : "auto",
        times: 0,
      };
      settleScroll();
    }
    function settleScroll() {
      if (!scrollTarget) return;
      const result = model.result(),
        keys = result.rows
          .map((row) => readComputed(row.key))
          .map((key) => {
            if (typeof key !== "number" && typeof key !== "string")
              throw Error("tree: invalid scroll key");
            return key;
          }),
        itemHeight = currentItemHeight();
      const next = calculateScrollTarget({
        state: scrollTarget,
        itemKeys: keys,
        itemHeight,
        heights,
        scrollTop: top,
        height: holder.clientHeight,
        getSize: createSizeGetter(keys, heights, itemHeight),
        containerAvailable: holder.isConnected,
      });
      scrollTarget = next.nextState ?? null;
      if (next.targetTop !== null)
        top = keepInRange(
          next.targetTop,
          (presentation().range.scrollHeight ?? Number.NaN) - (c.height ?? Number.NaN),
        );
      repaint = true;
    }
    owner.cleanup(
      registerTreeScroll(root, {
        scrollTo: (value) =>
          transaction(() => {
            // Earlier commands in this batch may have expanded the target's ancestors.
            // Resolve the target against those rows before model subscribers run.
            if (c.sources.some((source) => source.kind === "expanded" && source.binding))
              model.sync();
            scroll(value);
          }),
        checkpoint: () => {
          const saved = snapshot();
          return () => load(saved);
        },
      }),
    );
    if (loader) {
      loadOwners.set(root, {
        binding: loader,
        complete: (node) => {
          const key = node.key;
          if (typeof key !== "string" && typeof key !== "number")
            throw Error("tree: load response missing node key");
          const native = model.native;
          if (native.state.keyEntities[String(key)]?.key !== key) return;
          transaction(() =>
            model.run(() => {
              const keys = [...new Set([...(native.state.loadedKeys ?? []), key])];
              if (flags.has("Load")) emit("Load", [keys, { event: "load", node }]);
              native.setState({
                loadingKeys: native.state.loadingKeys.filter((item) => item !== key),
                ...(!Object.hasOwn(native.props, "loadedKeys") ? { loadedKeys: keys } : {}),
              });
            }),
          );
        },
      });
      owner.cleanup(() => {
        loadOwners.delete(root);
      });
    }
    mountDOMEvents(list, c.events, context, owner.signal);
    const resize = new ResizeObserver(() => {
      if (ready) viewport(() => {});
    });
    resize.observe(holder);
    resize.observe(inner);
    owner.cleanup(() => resize.disconnect());
    owner.cleanup(
      context.models.subscribe(refresh, [
        c.highlightBinding,
        c.disabledWhen,
        c.showIconWhen,
        c.showLineWhen,
        c.leafIconBinding,
        ...c.sources.map((source) => source.binding),
      ]),
    );
    if (parent)
      owner.cleanup(
        observeTreeParent(root, {
          update: () => {
            if (ready) transaction(() => {});
          },
          keyDown: (event) => transaction(() => model.native.onKeyDown(nativeEvent(event))),
          scrollTo: (value) => transaction(() => scroll(value)),
        }),
      );
    context.themes.observe(root, refresh, {
      signal: owner.signal,
      tokens: ["motion", "paddingXS", "controlHeightSM", "Tree.titleHeight"],
    });
    owner.cleanup(() => {
      if (loadFrame) cancelAnimationFrame(loadFrame);
      if (barTimer !== undefined) clearTimeout(barTimer);
      for (const task of loadTasks.values()) task.alive = false;
      loadTasks.clear();
      motion?.dispose();
      model.dispose();
      window.removeEventListener("dragend", model.native.onWindowDragEnd);
    });
    return {
      beforeMount() {
        if (!ready) {
          theme();
          paint();
        }
      },
      afterMount() {
        if (ready) return;
        // A server-rendered Tree inside a deferred popup also needs its
        // structural sheet before the first measurement.
        theme();
        if (browser) paint();
        ready = true;
        queueMeasure();
        barShow();
      },
      update: refresh,
      snapshot,
      // Runtime passes replacedRoot as a second argument. Only a local
      // rollback may restore the old owner's loading keys and empty motion.
      restore: (saved) => load(saved),
      native: { snapshot, restore: load },
    };
  });
