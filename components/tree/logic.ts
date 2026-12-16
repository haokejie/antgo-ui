import type {
  Codec,
  ComputedValue,
  Expression,
  JSONValue,
  SemanticStyle,
  ValueBinding,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue } from "../../internal/browser/shared/sparse";
import type { TreeParentFrame } from "../../internal/browser/shared/tree-parent";
import {
  calcRangeKeys,
  conductExpandParent,
  convertDataToEntities,
  convertDirectoryKeysToNodes,
  convertNodePropsToEventData,
  type Data,
  type Fields,
  type Flat,
  fillFieldNames,
  flattenTreeData,
  getTreeNodeProps,
  isLeafNode,
  type Key,
  MOTION_KEY,
  type NativeState,
  NativeTree,
  type NodeProps,
} from "./native_gen.mjs";

export type TreeNode = {
  data: ComputedValue;
  children: number[];
  childrenKind: "undefined" | "null" | "array";
  style: SemanticStyle;
  customTitle: boolean;
  customIcon: boolean;
  customSwitcher: boolean;
};
export type KeySource = {
  kind: "expanded" | "selected" | "checked" | "loaded";
  codec: Codec;
  controlled: boolean;
  binding?: ValueBinding;
  value?: JSONValue;
  defaultValue?: JSONValue;
};
export type TreeOptions = {
  nodes: TreeNode[];
  roots: number[];
  fieldNames: Fields;
  sources: KeySource[];
  directory: boolean;
  disabled: boolean;
  rtl: boolean;
  itemScrollOffset?: number;
  multiple: boolean;
  checkable: boolean;
  checkStrictly: boolean;
  selectable: boolean;
  defaultExpandAll: boolean;
  defaultExpandParent: boolean;
  autoExpandParent: boolean;
  expandAction: "none" | "click" | "doubleClick";
  draggable: boolean;
  nodeDraggable?: Expression;
  allowDrop?: Expression;
  filterTreeNode?: Expression;
  activeKey?: JSONValue;
  keyCodec: Codec;
  hasLoadData: boolean;
};
export type NodeView = {
  // A dormant All entry only prepares its original Go sources. It is never a
  // current TreeNode, and its neutral state flags must not drive interaction.
  sourceOnly?: true;
  index: number;
  key: ComputedValue;
  pos: string;
  level: number;
  isStart: boolean[];
  isEnd: boolean[];
  expanded: boolean;
  selected: boolean;
  checked: boolean;
  halfChecked: boolean;
  loaded: boolean;
  loading: boolean;
  active: boolean;
  leaf: boolean;
  disabled: boolean;
  selectable: boolean;
  checkable: boolean;
  disableCheckbox: boolean;
  disableCheckboxDeclared: boolean;
  isLeafDeclared: boolean;
  draggable: boolean;
  dragging: boolean;
  dragOver: boolean;
  dragOverGapTop: boolean;
  dragOverGapBottom: boolean;
  dropTarget: boolean;
  dropContainer: boolean;
  filtered: boolean;
  titleText: string;
  titleDefault: boolean;
  titleScalar: ComputedValue;
};
export type TreeResult = {
  rows: NodeView[];
  all: NodeView[];
  expanded: ComputedValue;
  selected: ComputedValue;
  checked: ComputedValue;
  halfChecked: ComputedValue;
  loaded: ComputedValue;
  active: ComputedValue;
};

import { computedValue } from "../../internal/browser/shared/computed";
import { resolveNodeStyle } from "./data-style";
import { resolveParentProps } from "./parent-props";

function keyValue(raw: unknown): Key | null | undefined {
  if (
    raw === null ||
    raw === undefined ||
    typeof raw === "string" ||
    (typeof raw === "number" && Number.isFinite(raw))
  )
    return raw;
  throw Error("tree: key must be a finite number or string");
}
function requiredKey(raw: unknown): Key {
  const key = keyValue(raw);
  if (key === null || key === undefined) throw Error("tree: missing key");
  return key;
}
function sourceValue(source: KeySource, read?: (source: KeySource) => unknown) {
  return read ? read(source) : logicalValue(source.codec, source.value);
}
const names = {
  expanded: "expandedKeys",
  selected: "selectedKeys",
  checked: "checkedKeys",
  loaded: "loadedKeys",
} as const;
type Emit = (name: string, ...args: unknown[]) => void;
type Update = Partial<NativeState> | ((state: NativeState) => Partial<NativeState> | null);
export function createTreeModel(
  options: TreeOptions,
  hooks: {
    commit?: (action: () => void) => void;
    emit?: Emit;
    enabled?: ReadonlySet<string>;
    read?: (source: KeySource) => unknown;
    load?: (node: Data) => Promise<void>;
    scroll?: (value: unknown) => void;
    indent?: () => number;
    invalidate?: () => void;
    parent?: () => TreeParentFrame;
  } = {},
) {
  const sourceFields = fillFieldNames(options.fieldNames);
  let fields = sourceFields;
  // Node data and its inline style are fixed for this model. Decode both
  // once so a virtual scroll never reparses the full source tree.
  const nodeStyles: SemanticStyle[] = [];
  const records = options.nodes.map((node) => {
    const { record, style } = resolveNodeStyle(node);
    nodeStyles.push(style);
    return record;
  });
  const byRecord = new WeakMap<object, number>();
  records.forEach((record, index) => {
    byRecord.set(record, index);
  });
  const visited = new Set<number>(),
    active = new Set<number>();
  const recordAt = (index: number): Data => {
    if (!Number.isInteger(index) || index < 0 || index >= records.length)
      throw Error("tree: invalid child index");
    if (active.has(index)) throw Error("tree: cyclic children");
    if (visited.has(index)) throw Error("tree: repeated source index");
    active.add(index);
    visited.add(index);
    const wire = options.nodes[index],
      record = records[index];
    if (!wire || !record) throw Error("tree: missing source");
    if (wire.childrenKind !== "undefined")
      Object.defineProperty(record, sourceFields.children, {
        value: wire.childrenKind === "null" ? null : wire.children.map(recordAt),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    active.delete(index);
    return record;
  };
  const treeData = options.roots.map(recordAt);
  if (visited.size !== records.length) throw Error("tree: unreachable source");
  for (const e of [options.nodeDraggable, options.allowDrop, options.filterTreeNode])
    if (e) validateExpression(e, false);
  const predicate = (expression: Expression | undefined, value: unknown) => {
    if (!expression) return true;
    const result = evaluateExpression(expression, { value });
    if (typeof result !== "boolean") throw Error("tree: predicate must return boolean");
    return result;
  };
  const native = new NativeTree();
  let queued: { update: Update; callback?: (() => void) | undefined }[] = [],
    depth = 0,
    flushing = false,
    disposed = false;
  let lastSelected: Key | null = null,
    cachedSelected: Key[] | null = null;
  let directoryExpanded: Key[] = [],
    directorySelected: Key[] = [];
  let directoryExpandedControlled = false,
    directorySelectedControlled = false;
  const emit: Emit = (name, ...args) => {
    if (!disposed) hooks.emit?.(name, ...args);
  };
  const callbacks: Record<string, (...args: unknown[]) => unknown> = {};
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
  ])
    if (hooks.parent || hooks.enabled?.has(name) || (!hooks.enabled && hooks.emit))
      callbacks[`on${name}`] = (...args) => emit(name, ...args);
  const select = callbacks.onSelect;
  if (options.directory)
    callbacks.onSelect = (keys, raw) => {
      if (!options.directory) return select?.(keys, raw);
      if (!Array.isArray(keys) || !isRecord(raw) || !isRecord(raw.node))
        throw Error("tree: invalid native selection");
      const event = raw.nativeEvent,
        key = keyValue(raw.node.key);
      if (key === null || key === undefined) throw Error("tree: missing selected key");
      const ctrl =
        event instanceof Object &&
        (("ctrlKey" in event && event.ctrlKey) || ("metaKey" in event && event.metaKey));
      const shift = event instanceof Object && "shiftKey" in event && event.shiftKey;
      let next: Key[];
      if (options.multiple && ctrl) {
        next = keys.map((n) => {
          const key = keyValue(n);
          if (key === null || key === undefined) throw Error("tree: invalid selected key");
          return key;
        });
        lastSelected = key;
        cachedSelected = next;
      } else if (options.multiple && shift)
        next = [
          ...new Set([
            ...(cachedSelected ?? []),
            ...calcRangeKeys({
              treeData,
              expandedKeys: native.state.expandedKeys,
              startKey: key,
              endKey: lastSelected,
              fieldNames: fields,
            }),
          ]),
        ];
      else {
        next = [key];
        lastSelected = key;
        cachedSelected = next;
      }
      const uncontrolled = !directorySelectedControlled;
      emit("Select", next, {
        ...raw,
        selected: true,
        selectedNodes: convertDirectoryKeysToNodes(treeData, next, fields),
      });
      if (uncontrolled) {
        directorySelected = next;
        native.setState({});
      }
    };
  const expand = callbacks.onExpand;
  if (options.directory)
    callbacks.onExpand = (keys, info) => {
      if (options.directory && !directoryExpandedControlled) {
        if (!Array.isArray(keys)) throw Error("tree: invalid expanded keys");
        directoryExpanded = keys.map(requiredKey);
        native.setState({});
      }
      return expand?.(keys, info);
    };
  if (options.directory) {
    const entities = convertDataToEntities(treeData, { fieldNames: fields }).keyEntities;
    const expanded = options.sources.find((s) => s.kind === "expanded");
    const current = expanded?.controlled ? sourceValue(expanded, hooks.read) : undefined;
    const initial =
      current || (expanded ? logicalValue(expanded.codec, expanded.defaultValue) : undefined) || [];
    if (!Array.isArray(initial)) throw Error("tree: invalid directory expanded keys");
    directoryExpanded = initial.map(requiredKey);
    if (options.defaultExpandAll) directoryExpanded = Object.values(entities).map((e) => e.key);
    else if (options.defaultExpandParent)
      directoryExpanded = conductExpandParent(directoryExpanded, entities);
    const selected = options.sources.find((s) => s.kind === "selected");
    const defaults =
      (selected ? logicalValue(selected.codec, selected.defaultValue) : undefined) || [];
    if (!Array.isArray(defaults)) throw Error("tree: invalid directory selected keys");
    directorySelected = defaults.map(requiredKey);
  }
  let currentParent: TreeParentFrame | undefined;
  const props = () => {
    const parent = hooks.parent?.();
    currentParent = parent;
    if (parent) {
      const result: Record<string, unknown> = { ...resolveParentProps(parent), ...callbacks };
      fields = result.fieldNames as Fields;
      if (parent.loadDataEnabled)
        result.loadData = (node: Data) => {
          if (!hooks.load) throw Error("tree: missing parent loadData capability");
          return hooks.load(node);
        };
      else if (Object.hasOwn(parent.props, "loadData")) result.loadData = parent.props.loadData;
      else delete result.loadData;
      return result;
    }
    const result: Record<string, unknown> = {
      ...NativeTree.defaultProps,
      ...callbacks,
      treeData,
      fieldNames: fields,
      disabled: options.disabled,
      direction: options.rtl ? "rtl" : "ltr",
      ...(options.itemScrollOffset === undefined
        ? {}
        : { itemScrollOffset: options.itemScrollOffset }),
      checkable: options.checkable,
      checkStrictly: options.checkStrictly,
      multiple: options.multiple,
      selectable: options.selectable,
      defaultExpandAll: options.directory ? false : options.defaultExpandAll,
      defaultExpandParent: options.defaultExpandParent,
      autoExpandParent: options.autoExpandParent,
      expandAction: options.expandAction === "none" ? false : options.expandAction,
      draggable: options.draggable
        ? { nodeDraggable: (data: Data) => predicate(options.nodeDraggable, data) }
        : false,
      allowDrop: (data: unknown) => predicate(options.allowDrop, data),
    };
    if (options.hasLoadData)
      result.loadData = (node: Data) => {
        if (!hooks.load) throw Error("tree: missing loadData capability");
        return hooks.load(node);
      };
    for (const source of options.sources) {
      const name = names[source.kind];
      if (source.controlled) result[name] = sourceValue(source, hooks.read);
      if (Object.hasOwn(source, "defaultValue"))
        result[`default${name[0]?.toUpperCase()}${name.slice(1)}`] = logicalValue(
          source.codec,
          source.defaultValue,
        );
    }
    if (options.directory) {
      const expanded = options.sources.find((s) => s.kind === "expanded"),
        selected = options.sources.find((s) => s.kind === "selected");
      const expandedValue = expanded?.controlled ? sourceValue(expanded, hooks.read) : undefined;
      const selectedValue = selected?.controlled ? sourceValue(selected, hooks.read) : undefined;
      directoryExpandedControlled = expandedValue !== undefined;
      directorySelectedControlled = selectedValue !== undefined;
      result.expandedKeys = directoryExpandedControlled ? expandedValue : directoryExpanded;
      result.selectedKeys = directorySelectedControlled ? selectedValue : directorySelected;
    }
    if (Object.hasOwn(options, "activeKey"))
      result.activeKey = logicalValue(options.keyCodec, options.activeKey);
    return result;
  };
  native.props = props();
  native.state = {
    ...native.state,
    ...NativeTree.getDerivedStateFromProps(native.props, native.state),
  };
  native.listRef.current = {
    scrollTo: (value) => hooks.scroll?.(value),
    getIndentWidth: () => hooks.indent?.() ?? 0,
  };
  const flush = () => {
    if (flushing || depth || disposed) return;
    flushing = true;
    try {
      while (queued.length) {
        const updates = queued;
        queued = [];
        const callbacks: (() => void)[] = [];
        for (const job of updates) {
          const update = typeof job.update === "function" ? job.update(native.state) : job.update;
          if (update) native.state = { ...native.state, ...update };
          if (job.callback) callbacks.push(job.callback);
        }
        native.props = props();
        native.state = {
          ...native.state,
          ...NativeTree.getDerivedStateFromProps(native.props, native.state),
        };
        for (const callback of callbacks) callback();
      }
    } finally {
      flushing = false;
    }
  };
  native.setState = (update, callback) => {
    if (disposed) return;
    queued.push({ update, callback });
    if (!depth && !flushing) {
      flush();
      hooks.invalidate?.();
    }
  };
  const run = <T>(action: () => T): T => {
    depth++;
    try {
      return action();
    } finally {
      depth--;
      flush();
    }
  };
  native.commitAsync = (action) => {
    if (disposed) return;
    if (hooks.commit) hooks.commit(() => run(action));
    else run(action);
  };
  let entitiesRef: NativeState["keyEntities"] | undefined;
  let currentBySource = new Map<number, import("./native_gen.mjs").Entity>(),
    currentByRecord = new WeakMap<object, number>();
  let sourceFieldSignature = "",
    sourceByKey = new Map<Key, number>(),
    structuralIndex = new WeakMap<object, Flat>(),
    currentStructural = new WeakMap<object, Flat>();
  const indexes = () => {
    const signature = JSON.stringify(fields);
    if (sourceFieldSignature !== signature) {
      sourceFieldSignature = signature;
      sourceByKey = new Map();
      structuralIndex = new WeakMap();
      for (const row of flattenTreeData(treeData, true, fields)) {
        const index = byRecord.get(row.data);
        if (index === undefined) throw Error("tree: missing original source record");
        if (hooks.parent && sourceByKey.has(row.key))
          throw Error("tree: duplicate original parent key");
        sourceByKey.set(row.key, index);
        structuralIndex.set(row.data, row);
      }
      entitiesRef = undefined;
    }
    if (entitiesRef !== native.state.keyEntities) {
      entitiesRef = native.state.keyEntities;
      currentBySource = new Map();
      currentByRecord = new WeakMap();
      currentStructural = new WeakMap();
      for (const entity of Object.values(entitiesRef)) {
        const index = hooks.parent ? sourceByKey.get(entity.key) : byRecord.get(entity.node);
        if (index === undefined) {
          if (entity.key === MOTION_KEY) continue;
          throw Error("tree: current entity has no original source");
        }
        currentBySource.set(index, entity);
        currentByRecord.set(entity.node, index);
      }
      for (const row of flattenTreeData(native.state.treeData, true, native.state.fieldNames))
        currentStructural.set(row.data, row);
    }
  };
  const nodeProps = (index: number): NodeProps => {
    indexes();
    const entity = currentBySource.get(index);
    if (!entity) throw Error("tree: source is not in the current tree");
    const data = entity.node,
      key = entity.key;
    return {
      ...data,
      ...getTreeNodeProps(key, native.getTreeNodeRequiredProps()),
      data,
      eventKey: key,
      active: native.state.activeKey === key,
    };
  };
  const eventNode = (index: number) => convertNodePropsToEventData(nodeProps(index));
  const view = (data: Data, flat?: Flat): NodeView => {
    indexes();
    const index = currentByRecord.get(data);
    if (index === undefined) throw Error("tree: unknown node record");
    const props = nodeProps(index),
      entity = native.state.keyEntities[String(props.eventKey)];
    if (!entity) throw Error("tree: missing entity");
    const leaf = isLeafNode(
      data.isLeaf,
      native.props.loadData,
      !!entity.children?.length,
      props.loaded,
    );
    const disabled = !!native.props.disabled || !!data.disabled,
      selectable =
        typeof data.selectable === "boolean" ? data.selectable : !!native.props.selectable;
    const title = flat ? flat.title : data[fields.title];
    const titleDefault = title === undefined;
    return {
      index,
      key: computedValue(props.eventKey),
      pos: props.pos,
      level: entity.level,
      isStart: flat?.isStart ?? [],
      isEnd: flat?.isEnd ?? [],
      expanded: props.expanded,
      selected: props.selected,
      checked: props.checked,
      halfChecked: props.halfChecked,
      loaded: props.loaded,
      loading: props.loading,
      active: props.active ?? false,
      leaf,
      disabled,
      selectable,
      checkable: !!native.props.checkable && data.checkable !== false,
      disableCheckbox: !!data.disableCheckbox,
      disableCheckboxDeclared: data.disableCheckbox != null,
      isLeafDeclared: !!data.isLeaf,
      draggable: !!native.props.draggable && predicate(options.nodeDraggable, data),
      dragging: native.state.draggingNodeKey === props.eventKey,
      dragOver: props.dragOver,
      dragOverGapTop: props.dragOverGapTop,
      dragOverGapBottom: props.dragOverGapBottom,
      dropTarget: native.state.dropTargetKey === props.eventKey,
      dropContainer: native.state.dropContainerKey === props.eventKey,
      filtered: currentParent
        ? currentParent.filterKeys.some((key) => key === props.eventKey)
        : !!options.filterTreeNode &&
          predicate(options.filterTreeNode, convertNodePropsToEventData(props)),
      titleText: typeof title === "string" ? title : titleDefault ? "---" : "",
      titleDefault,
      titleScalar: computedValue(titleDefault ? "---" : title),
    };
  };
  const dormant = (index: number, data: Data): NodeView => {
    const flat = structuralIndex.get(data);
    if (!flat) throw Error("tree: missing dormant source metadata");
    const title = flat.title,
      titleDefault = title === undefined;
    return {
      sourceOnly: true,
      index,
      key: computedValue(flat.key),
      pos: flat.pos,
      level: flat.pos.split("-").length - 2,
      isStart: flat.isStart,
      isEnd: flat.isEnd,
      expanded: false,
      selected: false,
      checked: false,
      halfChecked: false,
      loaded: false,
      loading: false,
      active: false,
      leaf: !flat.children.length,
      disabled: !!data.disabled,
      selectable:
        typeof data.selectable === "boolean" ? data.selectable : !!native.props.selectable,
      checkable: !!native.props.checkable && data.checkable !== false,
      disableCheckbox: !!data.disableCheckbox,
      disableCheckboxDeclared: data.disableCheckbox != null,
      isLeafDeclared: !!data.isLeaf,
      draggable: false,
      dragging: false,
      dragOver: false,
      dragOverGapTop: false,
      dragOverGapBottom: false,
      dropTarget: false,
      dropContainer: false,
      filtered: false,
      titleText: typeof title === "string" ? title : titleDefault ? "---" : "",
      titleDefault,
      titleScalar: computedValue(titleDefault ? "---" : title),
    };
  };
  return {
    native,
    records,
    nodeStyles,
    get fields() {
      return fields;
    },
    run,
    flush,
    nodeProps,
    eventNode,
    sourceIndex: (data: Data) => {
      indexes();
      return currentByRecord.get(data) ?? byRecord.get(data);
    },
    disabled(value: boolean) {
      options = { ...options, disabled: value };
    },
    sync() {
      run(() => {
        native.props = props();
        native.state = {
          ...native.state,
          ...NativeTree.getDerivedStateFromProps(native.props, native.state),
        };
        native.onUpdated();
      });
    },
    result(): TreeResult {
      indexes();
      const all = options.nodes.map((_, i) => {
        const data = records[i];
        if (!data) throw Error("tree: missing source");
        const entity = currentBySource.get(i);
        if (entity) return view(entity.node, currentStructural.get(entity.node));
        if (!hooks.parent) throw Error("tree: missing source entity");
        return dormant(i, data);
      });
      return {
        rows: native.state.flattenNodes.map((row) => view(row.data, row)),
        all,
        expanded: computedValue(native.state.expandedKeys),
        selected: computedValue(native.state.selectedKeys),
        checked: computedValue(native.state.checkedKeys),
        halfChecked: computedValue(native.state.halfCheckedKeys),
        loaded: computedValue(native.state.loadedKeys),
        active: computedValue(native.state.activeKey),
      };
    },
    snapshot(): JSONValue {
      return {
        expanded: computedValue(native.state.expandedKeys),
        selected: computedValue(native.state.selectedKeys),
        checked: computedValue(native.state.checkedKeys),
        halfChecked: computedValue(native.state.halfCheckedKeys),
        loaded: computedValue(native.state.loadedKeys),
        loading: computedValue(native.state.loadingKeys),
        active: computedValue(native.state.activeKey),
        lastSelected: computedValue(lastSelected),
        cachedSelected: computedValue(cachedSelected),
      };
    },
    restore(raw: unknown, sameOwner = false) {
      if (!isRecord(raw) || Object.keys(raw).length !== 9)
        throw Error("tree: invalid state snapshot");
      const next: Partial<NativeState> = {};
      const parent = hooks.parent?.();
      for (const kind of ["expanded", "selected", "checked", "loaded"] as const) {
        const controlled = parent
          ? Object.hasOwn(parent.props, names[kind])
          : options.sources.find((s) => s.kind === kind)?.controlled;
        if (!controlled) {
          const keys = readComputed(raw[kind]);
          if (keys !== undefined && !Array.isArray(keys) && keys !== null)
            throw Error("tree: invalid snapshot keys");
          Object.assign(next, { [names[kind]]: keys });
        }
      }
      const half = readComputed(raw.halfChecked),
        loading = readComputed(raw.loading),
        active = keyValue(readComputed(raw.active));
      if (!Array.isArray(half) || !Array.isArray(loading))
        throw Error("tree: invalid snapshot checks");
      const halfKeys = half.map((v) => {
        const key = keyValue(v);
        if (key === null || key === undefined) throw Error("tree: invalid half key");
        return key;
      });
      if (!parent || !Object.hasOwn(parent.props, "checkedKeys")) next.halfCheckedKeys = halfKeys;
      // 新owner不会继承已取消的请求；展开effect按真实loadedKeys重新发起。
      next.loadingKeys = sameOwner ? loading.map(requiredKey) : [];
      if (parent ? !Object.hasOwn(parent.props, "activeKey") : !Object.hasOwn(options, "activeKey"))
        next.activeKey = active ?? null;
      lastSelected = keyValue(readComputed(raw.lastSelected)) ?? null;
      const cached = readComputed(raw.cachedSelected);
      if (cached !== null && !Array.isArray(cached))
        throw Error("tree: invalid directory selection");
      cachedSelected =
        cached === null
          ? null
          : cached.map((v) => {
              const key = keyValue(v);
              if (key === null || key === undefined) throw Error("tree: invalid cached key");
              return key;
            });
      if (options.directory) {
        if (!directoryExpandedControlled && Array.isArray(next.expandedKeys))
          directoryExpanded = next.expandedKeys;
        if (!directorySelectedControlled && Array.isArray(next.selectedKeys))
          directorySelected = next.selectedKeys;
      } else if (Array.isArray(next.expandedKeys))
        next.flattenNodes = flattenTreeData(native.state.treeData, next.expandedKeys, fields);
      run(() => native.setState(next));
    },
    dispose() {
      disposed = true;
      native.destroyed = true;
      for (const timer of Object.values(native.delayedDragEnterLogic ?? {})) clearTimeout(timer);
      queued = [];
      native.cleanDragState();
    },
  };
}
export function prepareSSR(options: TreeOptions): TreeResult {
  const model = createTreeModel(options);
  return model.result();
}
