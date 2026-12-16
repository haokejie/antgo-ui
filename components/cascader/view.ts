import type { CascaderConfig, SemanticState } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { computedValue } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { signature } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { type Presentation, SEARCH_MARK, scrollIntoParentView } from "./native_gen.mjs";

export function valueNode(
  value: unknown,
  document: Document,
  resolve?: (value: Record<string, unknown>) => Node | undefined,
): Node {
  if (value === null || value === undefined || value === "" || typeof value === "boolean")
    return document.createDocumentFragment();
  if (typeof value === "string" || typeof value === "number")
    return document.createTextNode(String(value));
  if (Array.isArray(value)) {
    const out = document.createDocumentFragment();
    for (const item of value) out.append(valueNode(item, document, resolve));
    return out;
  }
  if (isRecord(value) && value.__cascaderNode === true && isRecord(value.props)) {
    if (value.type === "fragment") return valueNode(value.props.children, document, resolve);
    if (value.type !== "span") throw Error("cascader: unsupported native content element");
    const node = document.createElement("span");
    if (typeof value.props.className === "string") node.className = value.props.className;
    node.append(valueNode(value.props.children, document, resolve));
    return node;
  }
  if (isRecord(value)) {
    const node = resolve?.(value);
    if (node) return node;
  }
  throw Error("cascader: object labels require a registered Go source");
}
export type Sources = Map<string, HTMLTemplateElement>;
export function createView(
  root: HTMLElement,
  c: CascaderConfig,
  sources: Sources,
  context: ComponentContext,
  selectSemantic: () => SemanticState,
) {
  let menus: HTMLElement | undefined;
  const rows = new Map<string, HTMLLIElement>();
  const liveContent = new Map<HTMLElement, readonly Node[]>();
  const source = (part: string, key: string) =>
    c.sources.find((s) => s.part === part && s.key === key);
  const body = (
    target: HTMLElement,
    part: string,
    key: string,
    fallback: unknown,
    mount: boolean,
    pathKey?: string,
  ) => {
    const entry = source(part, key),
      identity = entry?.source ?? signature(computedValue(fallback));
    if (target.dataset.antgoCascaderLiveSource === identity) {
      // Retain the server-rendered subtree. Replacing it during mount would
      // let cleanup of the original instance remove the new owner's styles.
      if (!liveContent.has(target)) liveContent.set(target, [...target.childNodes]);
      return;
    }
    context.destroyOwned(target);
    target.replaceChildren();
    if (entry) {
      const template = sources.get(entry.source);
      if (!template) throw Error("cascader: missing finite source");
      target.append(template.content.cloneNode(true));
    } else
      target.append(
        valueNode(fallback, root.ownerDocument, (value) => {
          if (
            typeof value.content !== "string" ||
            !value.content.startsWith("label:") ||
            pathKey === undefined
          )
            return;
          const label = source("searchLabel", `${pathKey}:${value.content.slice(6)}`);
          if (!label) throw Error("cascader: missing original Go search-label source");
          const template = sources.get(label.source);
          if (!template) throw Error("cascader: missing finite label source");
          return template.content.cloneNode(true);
        }),
      );
    liveContent.set(target, [...target.childNodes]);
    target.dataset.antgoCascaderLiveSource = identity;
    if (mount) context.mountOwned(target);
  };
  function release() {
    for (const row of rows.values()) context.destroyOwned(row);
    rows.clear();
    liveContent.clear();
    menus = undefined;
  }
  function paint(next: HTMLElement, p: Presentation, mount = true) {
    if (menus !== next) {
      release();
      menus = next;
      for (const li of next.querySelectorAll<HTMLLIElement>("li[data-path-key]")) {
        const key = li.dataset.pathKey;
        if (key === undefined || rows.has(key)) throw Error("cascader: invalid initial row");
        rows.set(key, li);
      }
    }
    const semantic = selectSemantic();
    next.className = p.menusClassName;
    const wanted = new Set(p.columns.flatMap((col) => col.rows.map((row) => row.pathKey)));
    for (const [key, node] of rows)
      if (!wanted.has(key)) {
        context.destroyOwned(node);
        node.remove();
        for (const target of liveContent.keys())
          if (node.contains(target)) liveContent.delete(target);
        rows.delete(key);
      }
    const columns = [...next.children].filter(
      (node): node is HTMLUListElement => node instanceof HTMLUListElement,
    );
    for (const [column, plan] of p.columns.entries()) {
      let ul = columns[column];
      if (!ul) {
        ul = root.ownerDocument.createElement("ul");
        ul.setAttribute("role", "menu");
        next.append(ul);
      }
      ul.className = [plan.className, semantic.classNames["popup.list"]].filter(Boolean).join(" ");
      ul.dataset.antgoSemanticPart = "popup.list";
      ul.dataset.antgoSemanticPartOwner = c.panel ? root.id : c.baseRoot;
      ul.dataset.antgoSemanticState = semantic.key;
      let cursor: ChildNode | null = ul.firstChild;
      for (const [index, row] of plan.rows.entries()) {
        let li = rows.get(row.pathKey);
        const fresh = !li;
        if (!li) {
          li = root.ownerDocument.createElement("li");
          rows.set(row.pathKey, li);
        }
        const [itemClass, ...states] = row.className.split(/\s+/);
        li.className = [itemClass, semantic.classNames["popup.listItem"], ...states]
          .filter(Boolean)
          .join(" ");
        li.setAttribute("role", "menuitemcheckbox");
        li.setAttribute("aria-checked", String(row.checked));
        li.dataset.pathKey = row.pathKey;
        li.dataset.antgoCascaderColumn = String(column);
        li.dataset.antgoCascaderRow = String(index);
        li.dataset.antgoSemanticPart = "popup.listItem";
        li.dataset.antgoSemanticPartOwner = c.panel ? root.id : c.baseRoot;
        li.dataset.antgoSemanticState = semantic.key;
        if (row.title === undefined) li.removeAttribute("title");
        else li.title = row.title;
        for (const [name, value] of Object.entries(row.aria))
          if (
            (name.startsWith("aria-") || name.startsWith("data-")) &&
            !name.startsWith("data-antgo-")
          )
            li.setAttribute(name, String(value));
        let checkbox = li.querySelector<HTMLElement>(":scope > [data-antgo-cascader-checkbox]");
        if (c.multiple && !p.empty) {
          if (!checkbox) {
            checkbox = root.ownerDocument.createElement("span");
            checkbox.dataset.antgoCascaderCheckbox = "";
            const inner = root.ownerDocument.createElement("span");
            inner.className = `${c.prefix}-checkbox-inner`;
            checkbox.append(inner);
            li.prepend(checkbox);
          }
          checkbox.className = [
            `${c.prefix}-checkbox`,
            row.checked ? `${c.prefix}-checkbox-checked` : "",
            !row.checked && row.halfChecked ? `${c.prefix}-checkbox-indeterminate` : "",
            row.disabled || row.disableCheckbox ? `${c.prefix}-checkbox-disabled` : "",
          ]
            .filter(Boolean)
            .join(" ");
        } else checkbox?.remove();
        let label = li.querySelector<HTMLElement>(":scope > [data-antgo-cascader-content]");
        if (!label) {
          label = root.ownerDocument.createElement("div");
          label.dataset.antgoCascaderContent = "";
          label.className = `${c.prefix}-menu-item-content`;
          li.append(label);
        }
        const search = c.sources.find((s) => {
          if (s.part !== "search") return false;
          const pair: unknown = JSON.parse(s.key);
          if (
            !Array.isArray(pair) ||
            pair.length !== 2 ||
            typeof pair[0] !== "string" ||
            typeof pair[1] !== "string"
          )
            throw Error("cascader: invalid search source key");
          return pair[0] === row.pathKey && pair[1] === (p.baseSelect?.searchValue ?? "");
        });
        let part = "label";
        if (p.empty) part = "empty";
        else if (search) part = "search";
        else if (source("option", row.pathKey)) part = "option";
        else if (Object.hasOwn(row.option, SEARCH_MARK)) part = "native";
        body(
          label,
          part,
          p.empty ? "" : (search?.key ?? row.pathKey),
          row.content,
          mount && !fresh,
          row.pathKey,
        );
        let iconPart: "loading" | "expand" | undefined;
        if (row.loading && source("loading", "")) iconPart = "loading";
        else if (!row.loading && !row.leaf && source("expand", "")) iconPart = "expand";
        let icon = li.querySelector<HTMLElement>(
          `:scope > .${CSS.escape(c.prefix)}-menu-item-loading-icon,:scope > .${CSS.escape(c.prefix)}-menu-item-expand-icon`,
        );
        if (iconPart) {
          if (!icon) {
            icon = root.ownerDocument.createElement("div");
            li.append(icon);
          }
          icon.className = `${c.prefix}-menu-item-${iconPart}-icon`;
          body(icon, iconPart, "", undefined, mount && !fresh);
        } else if (icon) {
          context.destroyOwned(icon);
          icon.remove();
        }
        // Preserve the connected pointer target across mousedown and click.
        if (li !== cursor) ul.insertBefore(li, cursor);
        cursor = li.nextSibling;
        if (fresh && mount) context.mountOwned(li);
      }
    }
    for (const column of columns.slice(p.columns.length)) column.remove();
  }
  function checkpoint() {
    const previousMenus = menus,
      previousRows = new Map(rows),
      previousContent = new Map(liveContent),
      savedNodes = new Set([...liveContent.values()].flat()),
      focus = captureFocus();
    const restoreDOM = previousMenus ? checkpointDOM(previousMenus) : undefined;
    const owned = previousMenus ? context.captureTree(previousMenus) : undefined;
    const restoreRegions = previousMenus ? context.checkpointRegions(previousMenus) : undefined;
    return () => {
      for (const nodes of liveContent.values())
        for (const node of nodes)
          if (node instanceof HTMLElement && !savedNodes.has(node)) context.destroyOwned(node);
      restoreDOM?.();
      restoreRegions?.();
      menus = previousMenus;
      rows.clear();
      for (const [key, row] of previousRows) rows.set(key, row);
      liveContent.clear();
      for (const [target, nodes] of previousContent) liveContent.set(target, nodes);
      if (previousMenus?.isConnected && owned) {
        context.mountOwned(previousMenus);
        context.restoreTree(previousMenus, owned);
      }
      restoreFocus(focus);
    };
  }
  return {
    paint,
    release,
    checkpoint,
    active(p: Presentation) {
      if (!menus || p.baseSelect?.searchValue) return;
      for (const column of menus.querySelectorAll("ul")) {
        const active = column.querySelector<HTMLElement>(
          `li.${CSS.escape(c.prefix)}-menu-item-active`,
        );
        if (active) scrollIntoParentView(active);
      }
    },
    source,
  };
}
