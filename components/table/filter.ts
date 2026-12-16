import {
  parseCheckboxConfig,
  parseRadioConfig,
  parseTreeConfig,
  type TableConfig,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { registerButtonParent } from "../../internal/browser/shared/button-parent";
import { registerCheckboxParent } from "../../internal/browser/shared/checkbox-parent";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { registerDropdownParent } from "../../internal/browser/shared/dropdown-parent";
import { registerInputParent } from "../../internal/browser/shared/input-parent";
import { queryLogical } from "../../internal/browser/shared/logical-tree";
import { registerMenuControlledParent } from "../../internal/browser/shared/menu-controlled-parent";
import { registerRadioParent } from "../../internal/browser/shared/radio-parent";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle } from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { registerTreeParent } from "../../internal/browser/shared/tree-parent";
import {
  filterComponents,
  filterOwnedNodes,
  paintFilterContent,
  paintFilterTrigger,
} from "./filter-view";
import type { Action, FilterNode, Key, Plan } from "./native_gen.mjs";

type Options = {
  root: HTMLElement;
  config: TableConfig;
  context: ComponentContext;
  signal: AbortSignal;
  current: () => Plan;
  perform: (action: Action) => void;
  transaction: (work: () => void) => void;
  checkpoint: () => () => void;
};
type Registration = { popup: HTMLElement; sync: () => void; dispose: () => void };
function keyText(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number")
    throw Error("table: original Menu key is missing");
  return String(value);
}
function menuKeys(value: unknown): string[] {
  if (!Array.isArray(value)) throw Error("table: original filter Menu items are missing");
  return value.flatMap((item) => {
    if (item === null) return [];
    if (!isRecord(item)) throw Error("table: invalid filter Menu item");
    return [keyText(item.key), ...(item.children === undefined ? [] : menuKeys(item.children))];
  });
}
function stringKeys(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((key) => typeof key !== "string"))
    throw Error("table: original Menu keys must be strings");
  return value as string[];
}
function bool(props: Record<string, unknown>, name: string, absent = false): boolean {
  const value = props[name];
  if (value === undefined) return absent;
  if (typeof value !== "boolean") throw Error(`table: original filter ${name} must be boolean`);
  return value;
}
function walk(parent: ParentNode, visit: (node: HTMLElement) => void): void {
  for (const child of parent.children) {
    if (!(child instanceof HTMLElement)) continue;
    visit(child);
    walk(child instanceof HTMLTemplateElement ? child.content : child, visit);
  }
}
function realControl(node: HTMLElement | null, kind: string): HTMLElement | undefined {
  if (!node) return undefined;
  return node.dataset.antgoComponent === kind
    ? node
    : (node.closest<HTMLElement>(`[data-antgo-component="${kind}"]`) ?? undefined);
}

// Native FilterDropdown owns all draft keys, search and visibility. These maps
// only associate its plan with the actual mounted child component capabilities.
export function createFilters(options: Options) {
  const { root, context } = options,
    dropdowns = new Map<HTMLTemplateElement, ReturnType<typeof registerDropdownParent>>(),
    registrations = new Map<HTMLElement, Registration>(),
    wrappers = new Map<HTMLElement, AbortController>(),
    variableSurfaces = new Map<HTMLElement, () => void>(),
    adopted = new WeakMap<HTMLElement, Map<string, Node[]>>(),
    retiring = new Map<HTMLElement, object>(),
    styles = ownMutableStyle(root, "filters", "/* Table filter geometry */");
  const current = (key: Key) => {
    const found = options.current().filterDropdowns.find((item) => item.key === key);
    if (!found) throw Error("table: original filter controller is unavailable");
    return found;
  };
  const base = (key: Key) =>
    `${root.id}-filter-${sha256(new TextEncoder().encode(String(key))).slice(0, 16)}`;
  const action = (value: Action) => options.transaction(() => options.perform(value));
  const bubble = (event: Event) => {
    if (event.type === "click" || (event instanceof KeyboardEvent && event.keyCode === 13))
      event.stopPropagation();
  };
  const nativeNode = (key: Key, type: string) => {
    const matches = filterComponents(current(key).content, type);
    if (matches.length !== 1) throw Error(`table: missing or duplicate original filter ${type}`);
    return matches[0] as FilterNode;
  };
  const menu = (key: Key) => filterComponents(current(key).content, "Menu")[0];
  const menuChoice = (key: Key, value: string) => {
    const template = current(key).menuTemplate;
    if (!template) throw Error("table: original Menu source is missing");
    const matches: FilterNode[] = [];
    const visit = (items: unknown) => {
      if (!Array.isArray(items)) throw Error("table: original Menu source items are missing");
      for (const item of items) {
        if (item === null) continue;
        if (!isRecord(item)) throw Error("table: invalid original Menu source item");
        if (keyText(item.key) === value)
          matches.push(
            ...filterComponents(item.label, "Checkbox"),
            ...filterComponents(item.label, "Radio"),
          );
        if (item.children !== undefined) visit(item.children);
      }
    };
    visit(template.props.items);
    if (matches.length !== 1)
      throw Error("table: original Menu choice source is missing or duplicated");
    return matches[0] as FilterNode;
  };
  const register = (
    node: HTMLElement,
    popup: HTMLElement,
    make: () => Omit<Registration, "popup">,
  ) => {
    if (registrations.has(node)) return;
    registrations.set(node, { popup, ...make() });
  };
  function containsPhysical(node: HTMLElement, target: HTMLElement): boolean {
    if (node === target || node.contains(target)) return true;
    let found = false;
    walk(node instanceof HTMLTemplateElement ? node.content : node, (child) => {
      if (child === target) found = true;
    });
    return found;
  }
  function release(node: HTMLElement): void {
    for (const [target, registration] of registrations)
      if (containsPhysical(node, target)) {
        registration.dispose();
        registrations.delete(target);
      }
    context.destroyOwned(node);
  }
  function retire(popup: HTMLElement, node: HTMLElement): void {
    if (retiring.has(node)) return;
    const token = {};
    retiring.set(node, token);
    // The enclosing Input/Menu/command transaction can still restore this exact
    // physical declaration. Keep its controllers until that transaction commits.
    context.events.onRollback(() => {
      if (retiring.get(node) === token) retiring.delete(node);
    });
    context.events.afterCommit(() => {
      if (retiring.get(node) !== token) return;
      retiring.delete(node);
      for (const [slot, physical] of adopted.get(popup) ?? [])
        if (physical.includes(node)) adopted.get(popup)?.delete(slot);
      release(node);
    });
  }
  function prepareVariables(surface: HTMLElement): void {
    if (variableSurfaces.has(surface)) return;
    surface.dataset.antgoTableStyle = "";
    variableSurfaces.set(
      surface,
      context.themes.registerComponentVariables(
        surface,
        "Table",
        `${componentPrefix(root)}-css-var`,
      ),
    );
  }
  function prepareChildren(popup: HTMLElement, key: Key): void {
    if (current(key).custom) return;
    const id = base(key),
      get = (name: string) => popup.querySelector<HTMLElement>(`[id="${CSS.escape(id + name)}"]`);
    const search = realControl(get("-search"), "input");
    if (search)
      register(search, popup, () =>
        registerInputParent(search, {
          value: () => current(key).search,
          change: (value) => action({ type: "filterSearch", key, search: value }),
        }),
      );
    for (const [name, kind] of [
      ["-reset", "filterReset"],
      ["-confirm", "filterConfirm"],
    ] as const) {
      const button = get(name);
      if (button)
        register(button, popup, () => {
          const parent = registerButtonParent(button, {
            owner: root,
            disabled: () => {
              const type = kind === "filterReset" ? "link" : "primary",
                node = filterComponents(current(key).content, "Button").find(
                  (node) => node.props.type === type,
                );
              if (!node) throw Error("table: original filter Button is missing");
              return node.props.disabled === undefined ? undefined : bool(node.props, "disabled");
            },
            click: () => action({ type: kind, key }),
          });
          return { sync: parent.sync, dispose: parent };
        });
    }
    const menuRoot = get("-menu");
    if (menuRoot) {
      register(menuRoot, popup, () =>
        registerMenuControlledParent(menuRoot, {
          frame: () => {
            const node = menu(key);
            return {
              keys: node ? menuKeys(node.props.items) : [],
              selectedKeys: stringKeys(current(key).selectedKeys),
              openKeys: node ? stringKeys(node.props.openKeys) : [],
            };
          },
          select: (keys) => action({ type: "filterKeys", key, keys }),
          open: (keys) => action({ type: "filterMenuOpen", key, keys }),
          checkpoint: options.checkpoint,
          prepare: prepareVariables,
          bubble,
        }),
      );
      const choices = new Set<HTMLElement>();
      const collect = (node: HTMLElement) => {
        if (node instanceof HTMLInputElement && node.hasAttribute("data-table-filter-choice"))
          choices.add(node);
      };
      for (const node of queryLogical<HTMLElement>(menuRoot, "input[data-table-filter-choice]"))
        collect(node);
      const bank = menuRoot.nextElementSibling;
      if (bank instanceof HTMLElement && bank.dataset.antgoMenuBank === menuRoot.id)
        walk(bank, collect);
      for (const input of choices) {
        // The filter option contains a check control and a separate title.
        const row = input.closest<HTMLElement>('[role="menuitem"]');
        const menuPrefix = menuRoot.dataset.antgoPrefix;
        if (row && menuPrefix) row.classList.remove(`${menuPrefix}-item-only-child`);
        const value = input.getAttribute("data-table-filter-choice");
        if (value === null) throw Error("table: filter choice key is missing");
        const kind = (input as HTMLInputElement).type,
          node = realControl(input, kind);
        if (!node) throw Error("table: actual filter choice controller is missing");
        register(node, popup, () => {
          const disabled =
            kind === "checkbox"
              ? parseCheckboxConfig(JSON.parse(node.dataset.antgoProps ?? "")).disabled
              : parseRadioConfig(JSON.parse(node.dataset.antgoProps ?? "")).disabled;
          const state = () => menuChoice(key, value).props;
          if (kind === "radio")
            return registerRadioParent(node, {
              checked: () => bool(state(), "checked"),
              disabled: () => bool(state(), "disabled", disabled),
            });
          if (kind !== "checkbox") throw Error("table: unknown filter choice control");
          return registerCheckboxParent(node, {
            checked: () => bool(state(), "checked"),
            indeterminate: () => bool(state(), "indeterminate"),
            disabled: () => bool(state(), "disabled", disabled),
          });
        });
      }
    }
    const all = realControl(get("-check-all"), "checkbox");
    if (all)
      register(all, popup, () => {
        const declared = parseCheckboxConfig(JSON.parse(all.dataset.antgoProps ?? ""));
        return registerCheckboxParent(all, {
          checked: () => bool(nativeNode(key, "Checkbox").props, "checked"),
          indeterminate: () => bool(nativeNode(key, "Checkbox").props, "indeterminate"),
          disabled: () => bool(nativeNode(key, "Checkbox").props, "disabled", declared.disabled),
          change: (checked) => action({ type: "filterCheckAll", key, checked }),
        });
      });
    const tree = realControl(get("-tree-root"), "tree");
    if (tree)
      register(tree, popup, () => {
        const declared = parseTreeConfig(JSON.parse(tree.dataset.antgoProps ?? ""));
        if (declared.parent?.kind !== "table-filter")
          throw Error("table: Tree filter parent kind is missing");
        return registerTreeParent(tree, {
          frame: () => ({
            props: {
              prefixCls: componentPrefix(tree),
              direction: declared.rtl ? "rtl" : "ltr",
              disabled: declared.disabled,
              ...nativeNode(key, "Tree").props,
            },
            filterKeys: current(key).treeFilterKeys ?? [],
            loadDataEnabled: false,
            semanticOwner: tree.id,
            semanticState: declared.disabled ? "disabled" : "normal",
          }),
          event: (name, args) => {
            if (name !== "Check") return;
            const info = args[1];
            if (!isRecord(info) || !isRecord(info.node) || typeof info.checked !== "boolean")
              throw Error("table: invalid original Tree check event");
            const nodeKey = info.node.key;
            if (typeof nodeKey !== "string" && typeof nodeKey !== "number")
              throw Error("table: original Tree check key is missing");
            action({
              type: "filterTreeCheck",
              key,
              keys: args[0] as Extract<Action, { type: "filterTreeCheck" }>["keys"],
              nodeKey,
              checked: info.checked,
            });
          },
          nodeDisabled: (node) => node.disabled === true,
          checkpoint: options.checkpoint,
        });
      });
  }
  function preparePopup(key: Key, frame: HTMLElement): void {
    prepareVariables(frame);
    const previous = new Set(registrations.keys());
    try {
      for (const popup of frame.querySelectorAll<HTMLElement>(
        `[data-antgo-table-filter-popup="${CSS.escape(root.id)}"][data-antgo-table-filter-column="${CSS.escape(String(key))}"]`,
      )) {
        if (!wrappers.has(popup)) {
          const controller = new AbortController();
          wrappers.set(popup, controller);
          popup.addEventListener("click", bubble, { signal: controller.signal });
          popup.addEventListener("keydown", bubble, { signal: controller.signal });
        }
        prepareChildren(popup, key);
      }
    } catch (error) {
      for (const [node, registration] of registrations)
        if (!previous.has(node)) {
          registration.dispose();
          registrations.delete(node);
        }
      throw error;
    }
  }
  function component(popup: HTMLElement, key: Key, type: string, node: FilterNode): Node[] {
    let pool = adopted.get(popup);
    if (!pool) {
      pool = new Map();
      adopted.set(popup, pool);
    }
    const slot = type === "Button" ? `Button-${node.props.type}` : type;
    const previous = pool.get(slot);
    if (
      previous?.some(
        (node) => node.parentNode || (node instanceof HTMLElement && retiring.has(node)),
      )
    ) {
      for (const node of previous) if (node instanceof HTMLElement) retiring.delete(node);
      return previous;
    }
    const suffix =
      type === "Menu"
        ? "-menu"
        : type === "Empty"
          ? "-empty"
          : type === "Tree"
            ? "-tree-root"
            : type === "Input"
              ? "-search"
              : type === "Checkbox"
                ? "-check-all"
                : type === "Button"
                  ? node.props.type === "link"
                    ? "-reset"
                    : "-confirm"
                  : "";
    if (!suffix) throw Error(`table: unsupported filter component ${type}`);
    const element = popup.querySelector<HTMLElement>(`[id="${CSS.escape(base(key) + suffix)}"]`);
    if (element) {
      let actual: HTMLElement | undefined = element;
      if (type === "Input") actual = realControl(element, "input");
      if (type === "Checkbox") actual = realControl(element, "checkbox");
      if (!actual) throw Error("table: actual filter component root is missing");
      const output = filterOwnedNodes(actual, type);
      pool.set(slot, output);
      return output;
    }
    if (type !== "Menu" && type !== "Empty") throw Error(`table: prepared ${type} is missing`);
    const template = popup.querySelector<HTMLTemplateElement>(
      `template[data-antgo-table-filter-template="${type.toLowerCase()}"]`,
    );
    if (!template) throw Error(`table: prepared ${type} source is missing`);
    const fragment = template.content.cloneNode(true) as DocumentFragment,
      output = [...fragment.childNodes];
    pool.set(slot, output);
    // A clone that failed its first mount must not survive in the adoption pool.
    context.events.onRollback(() => {
      if (pool.get(slot) !== output) return;
      pool.delete(slot);
      for (const node of output)
        if (node instanceof HTMLElement) {
          retiring.delete(node);
          release(node);
          node.remove();
        }
    });
    return output;
  }
  const openSources = new WeakSet<HTMLTemplateElement>();
  return {
    sync() {
      const css: string[] = [];
      for (const plan of options.config.showHeader ? options.current().filterDropdowns : []) {
        const source = root.ownerDocument.getElementById(base(plan.key));
        if (!(source instanceof HTMLTemplateElement))
          throw Error("table: actual filter Dropdown source is missing");
        if (!dropdowns.has(source)) {
          const trigger = root.ownerDocument.getElementById(`${source.id}-trigger`);
          if (!trigger) throw Error("table: actual filter trigger is missing");
          trigger.addEventListener("click", (event) => event.stopPropagation(), {
            signal: options.signal,
          });
          dropdowns.set(
            source,
            registerDropdownParent(source, {
              open: () => current(plan.key).open,
              change: (open, origin) => {
                if (origin === "trigger") action({ type: "filterOpen", key: plan.key, open });
              },
              prepare: (frame) => preparePopup(plan.key, frame),
            }),
          );
        }
        // A closed filter does not need a second native transaction on
        // every table measurement. Open filters still track popup content.
        const wasOpen = openSources.has(source);
        if (plan.open !== wasOpen) {
          context.events.onRollback(() => {
            if (wasOpen) openSources.add(source);
            else openSources.delete(source);
          });
          if (plan.open) openSources.add(source);
          else openSources.delete(source);
        }
        if (plan.open || wasOpen) dropdowns.get(source)?.sync();
        const trigger = root.ownerDocument.getElementById(`${source.id}-trigger`);
        if (trigger) css.push(paintFilterTrigger(trigger, current(plan.key)));
        for (const popup of wrappers.keys()) {
          if (!popup.isConnected || popup.dataset.antgoTableFilterColumn !== String(plan.key))
            continue;
          css.push(
            paintFilterContent(
              popup,
              current(plan.key),
              (type, node) => component(popup, plan.key, type, node),
              (node) => retire(popup, node),
            ),
          );
          prepareChildren(popup, plan.key);
          context.mountOwned(popup);
        }
      }
      styles.write(css.join(""));
      for (const [node, registration] of registrations) {
        if (!registration.popup.isConnected) {
          registration.dispose();
          registrations.delete(node);
        } else if (![...retiring.keys()].some((physical) => containsPhysical(physical, node)))
          registration.sync();
      }
      for (const [surface, release] of variableSurfaces)
        if (!surface.isConnected) {
          release();
          variableSurfaces.delete(surface);
        }
      for (const [popup, controller] of wrappers)
        if (!popup.isConnected) {
          controller.abort();
          wrappers.delete(popup);
        }
    },
    dispose() {
      for (const release of variableSurfaces.values()) release();
      variableSurfaces.clear();
      for (const physical of retiring.keys()) release(physical);
      retiring.clear();
      for (const control of dropdowns.values()) control.dispose();
      for (const registration of registrations.values()) registration.dispose();
      for (const controller of wrappers.values()) controller.abort();
      dropdowns.clear();
      registrations.clear();
      wrappers.clear();
      styles.dispose();
    },
  };
}
