import {
  type JSONValue,
  parsePaginationConfig,
  type ValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountElementDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import {
  identifyFocusPart,
  registerFocusControl,
} from "../../internal/browser/shared/focus-control";
import { resolveVariant, validateVariantSource } from "../../internal/browser/shared/form-variant";
import { mountedScreens } from "../../internal/browser/shared/mounted-screens";
import {
  notifyPaginationParentChange,
  notifyPaginationParentShowSizeChange,
  observePaginationParent,
  readPaginationParent,
} from "../../internal/browser/shared/pagination-parent";
import { validateQueries } from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import { registerSelectParent } from "../../internal/browser/shared/select-parent";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/paginationstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import "./logic.js";

type Numeric = number | null;
function writeControlValue(control: HTMLInputElement, value: string): void {
  if (control.value !== value) control.value = value;
  if (control.defaultValue !== value) control.defaultValue = value;
}
type Item = {
  key: string;
  type: string;
  page: string;
  active?: boolean;
  disabled?: boolean;
  controlDisabled: boolean;
  disabledClass?: boolean;
  beforeJump?: boolean;
  afterJump?: boolean;
  tabIndex: number;
};
type Plan = {
  current: number;
  pageSize: Numeric;
  allPages: string;
  hidden: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  quick: boolean;
  changer: boolean;
  items: Item[];
};
type Logic = {
  plan(props: object, current: Numeric, size: Numeric): Plan;
  change(
    props: object,
    current: Numeric,
    size: Numeric,
    input: number | string,
    page: number,
  ): {
    accepted: boolean;
    current: Numeric;
    input: number | string;
  };
  resize(
    props: object,
    current: Numeric,
    size: Numeric,
    next: number,
  ): {
    current: number;
    pageSize: number;
    input: number;
    events: { type: string; current: number; pageSize: number; recommendPage?: number }[];
  };
  input(value: string, previous: number | string, size: Numeric, total: number): number | string;
};
const logic = (globalThis as unknown as { AntgoPagination: Logic }).AntgoPagination;
const parts = ["root", "item"];
const names = ["prev", "next", "jump-prev", "jump-next"];
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
function numeric(raw: unknown): Numeric {
  const value = readComputed(raw);
  if (value !== null && !finite(value)) throw Error("pagination: invalid numeric source");
  return value;
}
function read(root: HTMLElement, context: ComponentContext) {
  const config = parsePaginationConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const prefix = componentPrefix(root);
  if (!(root instanceof HTMLTemplateElement) || root.dataset.antgoPaginationSource !== root.id)
    throw Error("pagination: invalid source");
  if (config.customSizeChanger && !config.showSizeChanger)
    throw Error("pagination: unexpected custom size changer");
  numeric(config.current);
  numeric(config.pageSize);
  numeric(config.defaultCurrent);
  numeric(config.defaultPageSize);
  validateDOMEvents(config.events);
  validateVariantSource(root, config.variantSource, context.parentOf);
  if (config.responsive) validateQueries(config.queries);
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("pagination: invalid semantics");
  const styles = prepareSemanticStyle(root.id, config.semantics, parts, {
    ownedParts: true,
    ownerWeight: 8,
  });
  const bank = root.content;
  const list = [...bank.children].find(
    (node) =>
      node instanceof HTMLTemplateElement && node.dataset.antgoPaginationListSource === root.id,
  );
  if (!(list instanceof HTMLTemplateElement)) throw Error("pagination: missing list source");
  const ul = document.getElementById(`${root.id}-root`);
  if (ul && (!(ul instanceof HTMLUListElement) || ul.dataset.antgoPaginationRoot !== root.id))
    throw Error("pagination: invalid list owner");
  for (const binding of [config.binding, config.pageSizeBinding]) {
    if (!binding) continue;
    const source = context.models.source(binding);
    if (
      source.codec.kind !== "number" ||
      source.codec.nullable ||
      !finite(logicalValue(source.codec, source.value))
    )
      throw Error("pagination: binding requires a present finite number");
  }
  return { config, prefix, styles, list, bank, ul: ul as HTMLUListElement | null };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config: c, prefix, styles, list, bank, ul: initialUL } = read(root, context);
    owner.cleanup(styles.mount(root));
    context.events.devWarning(root, c.warnings);
    const state = c.semantics[0];
    if (!state) throw Error("pagination: missing static semantics");
    const listHTML = list.innerHTML;
    const templates = new Map<string, string>();
    for (const node of bank.children) {
      if (!(node instanceof HTMLTemplateElement) || !node.dataset.antgoPaginationContent) continue;
      const name = node.dataset.antgoPaginationContent;
      if (node.dataset.antgoPaginationOwner !== root.id || templates.has(name))
        throw Error("pagination: invalid content source");
      templates.set(name, node.innerHTML);
    }
    let ul = initialUL,
      inner = numeric(c.controlled ? c.defaultCurrent : c.current),
      innerSize = numeric(c.pageSizeControlled ? c.defaultPageSize : c.pageSize),
      input: number | string = logic.plan(c, numeric(c.current), numeric(c.pageSize)).current,
      quick = "",
      xs = false,
      hash = c.hashClass,
      zero = c.zeroRuntime,
      busy = false,
      pending = false,
      ready = false,
      query = 0,
      currentSeen = numeric(c.current),
      sizeSeen = numeric(c.pageSize);
    let requested = "";
    let uiAbort: AbortController | undefined,
      variables: (() => void) | undefined,
      parent: ReturnType<typeof registerSelectParent> | undefined;
    const bodies = new Map<string, Node[]>();
    const items = new Map<string, HTMLLIElement>();
    const source = (name: string): Node[] => {
      const previous = bodies.get(name);
      if (previous) return previous;
      const html = templates.get(name);
      if (html === undefined) throw Error(`pagination: missing ${name} source`);
      const template = document.createElement("template");
      template.innerHTML = html;
      const nodes = [...template.content.childNodes];
      bodies.set(name, nodes);
      return nodes;
    };
    const raw = (binding: ValueBinding | undefined, fallback: Numeric): Numeric => {
      if (!binding) return fallback;
      const source = context.models.source(binding),
        value = logicalValue(source.codec, source.value);
      if (!finite(value)) throw Error("pagination: invalid bound value");
      return value;
    };
    const current = () => {
      const parent = readPaginationParent(root);
      if (parent) return parent.current === undefined ? inner : parent.current;
      return raw(c.binding, c.controlled ? numeric(c.current) : inner);
    };
    const size = () => {
      const parent = readPaginationParent(root);
      if (parent) return parent.pageSize === undefined ? innerSize : parent.pageSize;
      return raw(c.pageSizeBinding, c.pageSizeControlled ? numeric(c.pageSize) : innerSize);
    };
    const effectiveConfig = () => {
      const total = readPaginationParent(root)?.total;
      return total === undefined ? c : { ...c, total };
    };
    const plan = () => logic.plan(effectiveConfig(), current(), size());
    const title = (node: HTMLElement, value: string) => {
      if (c.showTitle) node.title = value;
      else node.removeAttribute("title");
    };
    const semantic = (node: HTMLElement) => {
      node.dataset.antgoSemanticPart = "item";
      node.dataset.antgoSemanticPartOwner = root.id;
    };
    const itemControl = (node: HTMLLIElement) =>
      node.querySelector<HTMLElement>("[data-antgo-pagination-control]") ?? node;
    const rememberItem = (key: string, node: HTMLLIElement) => {
      items.set(key, node);
      identifyFocusPart(root, itemControl(node), key);
    };
    const slot = (item: Item): HTMLLIElement => {
      const key = item.type === "page" ? item.key : item.type;
      let node = items.get(key);
      if (!node) {
        node = document.createElement("li");
        if (item.type === "page") {
          const a = document.createElement("a");
          a.rel = "nofollow";
          a.setAttribute("role", "button");
          a.dataset.antgoPaginationControl = "page";
          a.dataset.antgoPaginationOwner = root.id;
          a.setAttribute("aria-label", `${c.locale.page} ${item.page}`.trim());
          a.textContent = item.page;
          node.append(a);
        } else node.append(...source(item.type));
        rememberItem(key, node);
      }
      node.dataset.antgoPaginationSlot = item.key;
      node.dataset.antgoPaginationKind = item.type;
      node.dataset.antgoPaginationPage = item.page;
      node.dataset.antgoPaginationOwner = root.id;
      if (item.type === "page") {
        node.className = [
          `${prefix}-item`,
          `${prefix}-item-${item.page}`,
          item.active ? `${prefix}-item-active` : "",
          item.disabledClass ? `${prefix}-item-disabled` : "",
          item.afterJump ? `${prefix}-item-after-jump-prev` : "",
          item.beforeJump ? `${prefix}-item-before-jump-next` : "",
          state.classNames.item ?? "",
        ]
          .filter(Boolean)
          .join(" ");
        title(node, item.page);
        semantic(node);
      } else if (item.type === "prev" || item.type === "next") {
        node.className = [
          `${prefix}-${item.type}`,
          state.classNames.item ?? "",
          item.disabled ? `${prefix}-disabled` : "",
        ]
          .filter(Boolean)
          .join(" ");
        semantic(node);
      } else {
        node.className = `${prefix}-${item.type} ${prefix}-${item.type}-custom-icon`;
      }
      const control = itemControl(node);
      if (
        control !== node &&
        (control.dataset.antgoPaginationOwner !== root.id ||
          control.dataset.antgoPaginationControl !== item.type)
      )
        throw Error("pagination: invalid projected item");
      const disabled =
        item.controlDisabled || control.hasAttribute("data-antgo-pagination-disabled");
      control.tabIndex = disabled ? -1 : item.tabIndex;
      if (disabled) control.setAttribute("aria-disabled", "true");
      else control.removeAttribute("aria-disabled");
      if (item.active) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
      if (control instanceof HTMLButtonElement) control.disabled = disabled;
      return node;
    };
    const bareInput = (kind: "simple" | "quick") => {
      const node = document.createElement("input");
      node.type = "text";
      node.setAttribute("aria-label", c.locale[kind === "simple" ? "jump_to" : "page"] ?? "");
      node.disabled = c.disabled;
      node.dataset.antgoPaginationInput = kind;
      node.dataset.antgoPaginationOwner = root.id;
      return node;
    };
    const simple = (p: Plan): HTMLLIElement => {
      let node =
        ul?.querySelector<HTMLLIElement>(
          `[data-antgo-pagination-simple="${CSS.escape(root.id)}"]`,
        ) ?? null;
      if (!node) {
        node = document.createElement("li");
        node.dataset.antgoPaginationSimple = root.id;
        semantic(node);
        if (c.readOnly) node.append(document.createTextNode(String(input)));
        else {
          const control = bareInput("simple");
          control.size = 3;
          node.append(control);
        }
        const slash = document.createElement("span");
        slash.className = `${prefix}-slash`;
        slash.textContent = "/";
        node.append(slash, document.createTextNode(p.allPages));
      }
      node.className = [`${prefix}-simple-pager`, state.classNames.item ?? ""]
        .filter(Boolean)
        .join(" ");
      title(node, `${p.current}/${p.allPages}`);
      if (c.readOnly) {
        const first = node.firstChild;
        if (!(first instanceof Text)) throw Error("pagination: missing readonly text");
        first.data = String(input);
      } else {
        const control = node.querySelector("input");
        if (!(control instanceof HTMLInputElement)) throw Error("pagination: missing simple input");
        writeControlValue(control, String(input));
      }
      const last = node.lastChild;
      if (!(last instanceof Text)) throw Error("pagination: missing page count");
      last.data = p.allPages;
      return node;
    };
    const quickControl = (): HTMLDivElement => {
      const node = document.createElement("div");
      node.className = `${prefix}-options-quick-jumper`;
      node.dataset.antgoPaginationQuick = root.id;
      node.append(
        document.createTextNode(c.locale.jump_to ?? ""),
        bareInput("quick"),
        document.createTextNode(c.locale.page ?? ""),
      );
      if (c.goButton) {
        const content = source("go");
        if (c.simple) {
          const span = document.createElement("span"),
            li = document.createElement("li");
          span.dataset.antgoPaginationGo = "quick";
          span.dataset.antgoPaginationOwner = root.id;
          li.className = `${prefix}-simple-pager`;
          title(li, `${c.locale.jump_to ?? ""}${plan().current}/${plan().allPages}`);
          li.append(...content);
          span.append(li);
          node.append(span);
        } else node.append(...content);
      }
      return node;
    };
    const unbind = () => {
      uiAbort?.abort();
      uiAbort = undefined;
      parent?.dispose();
      parent = undefined;
      variables?.();
      variables = undefined;
    };
    owner.cleanup(unbind);
    const captureItems = () => {
      items.clear();
      bodies.clear();
      if (!ul) return;
      for (const li of ul.querySelectorAll<HTMLLIElement>("li[data-antgo-pagination-slot]")) {
        if (li.dataset.antgoPaginationOwner !== root.id) continue;
        const kind = li.dataset.antgoPaginationKind ?? "",
          key = li.dataset.antgoPaginationSlot ?? "";
        rememberItem(kind === "page" ? key : kind, li);
        if (names.includes(kind)) bodies.set(kind, [...li.childNodes]);
      }
    };
    const syncStyles = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const next = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (ul && next !== hash) {
        if (hash) context.themes.componentClass(ul, hash, false);
        if (next) context.themes.componentClass(ul, next, true);
      }
      hash = next;
      if (!zero) {
        activateStructuralStyle(
          "pagination",
          links.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
          scope,
        );
      }
      if (ul) {
        const variant = resolveVariant(
          root,
          c.variantSource,
          scope.settings,
          "input",
          context.parentOf,
        );
        for (const name of ["outlined", "borderless", "filled", "underlined"])
          context.themes.componentClass(
            ul,
            `${prefix}-${name}`,
            name !== "outlined" && name === variant,
          );
        context.themes.componentClass(
          ul,
          `${prefix}-mini`,
          c.size === "small" || (!c.size && c.responsive && xs),
        );
        context.themes.componentClass(
          ul,
          `${prefix}-bordered`,
          scope.result.token.wireframe === true,
        );
      }
    };
    const emit = (
      name: string,
      binding: typeof c.onChange,
      page: number,
      pageSize: Numeric,
      recommendPage?: number,
    ) => {
      if (pageSize !== null) {
        if (name === "change") notifyPaginationParentChange(root, page, pageSize, recommendPage);
        else if (name === "showSizeChange")
          notifyPaginationParentShowSizeChange(root, page, pageSize);
      } else if (readPaginationParent(root)) {
        throw Error("pagination: parent callback requires a finite page size");
      }
      if (binding) {
        if (!finite(page) || !finite(pageSize))
          throw Error("pagination: callback cannot encode nonfinite numbers");
        context.events.emit(root, `pagination.${name}`, binding, {
          current: page,
          pageSize,
          ...(recommendPage === undefined ? {} : { recommendPage }),
        });
      }
    };
    const store = (binding: ValueBinding | undefined, next: number) => {
      if (!binding) return;
      if (!finite(next)) throw Error("pagination: binding cannot store a nonfinite number");
      const source = context.models.source(binding);
      context.models.write(binding, storedValue(source.codec, next));
    };
    const renderRequest = () => {
      const renderer = c.renderer;
      if (!renderer) return;
      const signature = JSON.stringify([computedValue(current()), computedValue(size())]);
      if (signature === requested) return;
      requested = signature;
      ul?.setAttribute("aria-busy", "true");
      const request = {
        version: renderer.version,
        current: computedValue(current()),
        pageSize: computedValue(size()),
      };
      context.events.afterCommit(() => {
        if (owner.signal.aborted || signature !== requested) return;
        // Cancellation is irreversible. Keep the previous query valid until
        // every participating control has committed its new page.
        const generation = ++query;
        context.events.cancel(root, "pagination.render");
        context.events
          .request(
            root,
            "pagination.render",
            renderer.binding,
            request,
            () => !owner.signal.aborted && generation === query,
          )
          .catch((error: unknown) => {
            if (!(error instanceof DOMException && error.name === "AbortError"))
              context.report(error);
          })
          .finally(() => {
            if (!owner.signal.aborted && generation === query) ul?.removeAttribute("aria-busy");
          });
      });
    };
    const syncSizeChanger = () => {
      if (!c.customSizeChanger || !ul) return;
      const currentSize = size();
      if (currentSize === null)
        throw Error("pagination: custom size changer requires a numeric value");
      const value = String(currentSize);
      for (const output of ul.querySelectorAll<HTMLElement>("[data-antgo-pagination-size-value]")) {
        if (output.dataset.antgoPaginationSizeValue === root.id && output.textContent !== value)
          output.textContent = value;
      }
      for (const control of ul.querySelectorAll<HTMLElement>(
        "[data-antgo-pagination-size-input]",
      )) {
        if (control.dataset.antgoPaginationSizeInput !== root.id) continue;
        if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement))
          throw Error("pagination: size changer requires a native select or input");
        control.disabled = c.disabled;
        if (control.value !== value) control.value = value;
      }
    };
    const paint = (content = true) => {
      const p = plan();
      if (!Object.is(currentSeen, p.current) || !Object.is(sizeSeen, p.pageSize)) input = p.current;
      currentSeen = p.current;
      sizeSeen = p.pageSize;
      if (c.customRender && c.renderer && content) {
        syncStyles();
        if (!Object.is(current(), numeric(c.current)) || !Object.is(size(), numeric(c.pageSize))) {
          renderRequest();
        } else if (requested) {
          // The current DOM already contains this page. A slower response for
          // an earlier selection must not replace it after navigation back.
          requested = "";
          context.events.afterCommit(() => {
            if (owner.signal.aborted || requested) return;
            ++query;
            context.events.cancel(root, "pagination.render");
            ul?.removeAttribute("aria-busy");
          });
        }
        parent?.sync();
        syncSizeChanger();
        return;
      }
      if (p.hidden) {
        if (ul) {
          unbind();
          if (ready) context.destroyOwned(ul);
          ul.remove();
          ul = null;
          items.clear();
          bodies.clear();
        }
        return;
      }
      let created = false;
      if (!ul) {
        const template = document.createElement("template");
        template.innerHTML = listHTML;
        const node = template.content.firstElementChild;
        if (!(node instanceof HTMLUListElement) || node.dataset.antgoPaginationRoot !== root.id)
          throw Error("pagination: invalid reconstructed list");
        ul = node;
        root.after(ul);
        captureItems();
        created = true;
      }
      if (!c.customRender) {
        const ordered: Node[] = [];
        const total = ul.querySelector<HTMLElement>(
          `[data-antgo-pagination-total="${CSS.escape(root.id)}"]`,
        );
        if (total) ordered.push(total);
        for (const item of p.items) {
          if (c.simple && item.type === "next") ordered.push(simple(p));
          ordered.push(slot(item));
        }
        let options = ul.querySelector<HTMLLIElement>(
          `[data-antgo-pagination-options="${CSS.escape(root.id)}"]`,
        );
        if (p.changer || p.quick) {
          if (!options) {
            options = document.createElement("li");
            options.id = `${root.id}-options`;
            options.className = `${prefix}-options`;
            options.dataset.antgoPaginationOptions = root.id;
            if (p.changer) options.append(...source("select"));
          }
          const quickNode = options.querySelector(
            `[data-antgo-pagination-quick="${CSS.escape(root.id)}"]`,
          );
          if (p.quick && !quickNode) {
            const next = quickControl();
            options.append(next);
            if (ready && !created) context.mountOwned(next);
          } else if (!p.quick && quickNode) {
            if (ready) context.destroyOwned(quickNode);
            quickNode.remove();
            bodies.delete("go");
          }
          const quickInput = options.querySelector<HTMLInputElement>(
            'input[data-antgo-pagination-input="quick"]',
          );
          if (quickInput) writeControlValue(quickInput, quick);
          ordered.push(options);
        } else if (options) {
          if (ready) context.destroyOwned(options);
          parent?.dispose();
          parent = undefined;
          options.remove();
          bodies.delete("select");
          bodies.delete("go");
        }
        // React keeps existing keyed items and moves them without replacing their
        // business children. Inserting only out-of-order nodes also preserves focus.
        for (let index = 0; index < ordered.length; index++) {
          const node = ordered[index];
          if (node && ul.childNodes[index] !== node)
            ul.insertBefore(node, ul.childNodes[index] ?? null);
        }
        const wanted = new Set(ordered);
        for (const node of [...ul.childNodes]) if (!wanted.has(node)) node.remove();
        for (const [key, node] of items) {
          if (node.parentNode === ul) continue;
          if (key.startsWith("page:")) items.delete(key);
        }
      }
      if (created) {
        context.themes.apply(ul);
        bindUI();
        if (ready) context.mountOwned(ul);
      }
      syncStyles();
      parent?.sync();
      syncSizeChanger();
    };
    const save = (): JSONValue => ({
      kind: "pagination",
      inner: computedValue(inner),
      size: computedValue(innerSize),
      prop: computedValue(numeric(c.current)),
      sizeProp: computedValue(numeric(c.pageSize)),
      input: computedValue(input),
      quick,
      zeroRuntime: zero,
      requested,
    });
    const load = (value: JSONValue, restored = false) => {
      if (
        !isRecord(value) ||
        value.kind !== "pagination" ||
        typeof value.quick !== "string" ||
        typeof value.zeroRuntime !== "boolean"
      )
        throw Error("pagination: invalid snapshot");
      inner = numeric(value.inner);
      innerSize = numeric(value.size);
      const nextInput = readComputed(value.input);
      if (typeof nextInput !== "string" && typeof nextInput !== "number")
        throw Error("pagination: invalid input snapshot");
      input = nextInput;
      quick = value.quick;
      zero = value.zeroRuntime;
      if (typeof value.requested !== "string") throw Error("pagination: invalid query snapshot");
      requested = restored ? "" : value.requested;
      if (
        restored &&
        (!Object.is(numeric(value.prop), numeric(c.current)) ||
          !Object.is(numeric(value.sizeProp), numeric(c.pageSize)))
      ) {
        inner = numeric(c.current);
        innerSize = numeric(c.pageSize);
        input = plan().current;
      }
      currentSeen = plan().current;
      sizeSeen = size();
    };
    function transact(action: () => void) {
      if (busy || owner.signal.aborted) return;
      const saved = save(),
        before = ul,
        position = ul?.nextSibling ?? root.nextSibling,
        dom = before ? checkpointDOM(before) : () => {},
        sourceDOM = checkpointDOM(root),
        models = context.models.snapshot(),
        focus = captureFocus(),
        native = context.checkpointNative(),
        order = context.themes.styleOrder(),
        owned = before ? context.captureTree(before) : new Map<string, InstanceSnapshot>();
      let undone = false;
      const undo = () => {
        if (undone || owner.signal.aborted) return;
        undone = true;
        unbind();
        if (ul) context.destroyOwned(ul);
        if (ul && ul !== before) {
          ul.remove();
        }
        ul = before;
        sourceDOM();
        dom();
        if (before && !before.isConnected) root.parentNode?.insertBefore(before, position);
        load(saved);
        captureItems();
        if (before) {
          bindUI();
          context.mountOwned(before);
          context.restoreTree(before, owned);
        }
        context.themes.restoreStyleOrder(order);
        restoreFocus(focus);
        native();
      };
      const batch = context.models.batch(),
        publication = context.events.publication();
      context.events.onRollback(undo);
      busy = true;
      try {
        action();
        batch.commit();
      } catch (error) {
        const failures = [error];
        for (const action of [
          () => context.models.restore(models),
          undo,
          () => batch.rollback(),
          () => publication.rollback(),
        ]) {
          try {
            action();
          } catch (cause) {
            failures.push(cause);
          }
        }
        if (failures.length > 1) throw new AggregateError(failures, "pagination: rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
      if (pending) {
        pending = false;
        update();
      }
    }
    const run = (action: () => void) => {
      try {
        transact(action);
      } catch (error) {
        context.report(error);
      }
    };
    const change = (page: number) => {
      const result = logic.change(effectiveConfig(), current(), size(), input, page);
      if (!result.accepted) return;
      input = result.input;
      const parent = readPaginationParent(root);
      if (parent) {
        if (parent.current === undefined) inner = result.current;
      } else {
        if (!c.controlled || c.binding) inner = result.current;
        if (result.current !== null) store(c.binding, result.current);
      }
      paint();
      emit("change", c.onChange, Number(result.current), size());
    };
    const resize = (value: unknown) => {
      const nextSize = Number(value);
      if (!finite(nextSize)) throw Error("pagination: size changer produced a nonfinite number");
      const result = logic.resize(effectiveConfig(), current(), size(), nextSize);
      const parent = readPaginationParent(root);
      if (parent) {
        if (parent.current === undefined) inner = result.current;
        if (parent.pageSize === undefined) innerSize = nextSize;
      } else {
        if (!c.controlled || c.binding) inner = result.current;
        if (!c.pageSizeControlled || c.pageSizeBinding) innerSize = nextSize;
        store(c.pageSizeBinding, nextSize);
        store(c.binding, result.current);
      }
      input = result.input;
      paint();
      for (const event of result.events)
        emit(
          event.type === "size" ? "showSizeChange" : "change",
          event.type === "size" ? c.onShowSizeChange : c.onChange,
          event.current,
          event.pageSize,
          event.recommendPage,
        );
    };
    const quickGo = () => {
      if (quick === "") return;
      const value = Number(quick);
      quick = "";
      change(value);
      const control = ul?.querySelector<HTMLInputElement>(
        'input[data-antgo-pagination-input="quick"]',
      );
      if (control) writeControlValue(control, "");
    };
    const activateItem = (item: HTMLElement) => {
      const p = plan(),
        kind = item.dataset.antgoPaginationKind;
      if ((kind === "prev" && !p.hasPrev) || (kind === "next" && !p.hasNext)) return;
      change(Number(item.dataset.antgoPaginationPage));
    };
    function itemFor(target: Element | null) {
      const item = target?.closest<HTMLElement>("li[data-antgo-pagination-slot]");
      if (item?.dataset.antgoPaginationOwner !== root.id) return;
      const control = item.querySelector<HTMLElement>("[data-antgo-pagination-control]");
      if (control && !control.contains(target)) return;
      return item;
    }
    function bindUI() {
      if (!ul || uiAbort) return;
      const node = ul;
      uiAbort = new AbortController();
      const signal = uiAbort.signal;
      variables = context.themes.registerComponentVariables(node, "Pagination", prefix);
      mountElementDOMEvents(node, root, c.events, context, signal);
      const blockDisabled = (event: MouseEvent | KeyboardEvent) => {
        const target = event.target;
        if (
          !(target instanceof Element) ||
          !itemFor(target) ||
          !target.closest('[aria-disabled="true"]')
        )
          return;
        if (event instanceof KeyboardEvent && !["Enter", " ", "Spacebar"].includes(event.key))
          return;
        event.preventDefault();
        event.stopPropagation();
      };
      node.addEventListener("click", blockDisabled, { signal, capture: true });
      node.addEventListener("keydown", blockDisabled, { signal, capture: true });
      node.addEventListener(
        "click",
        (event) => {
          const target = event.target instanceof Element ? event.target : null;
          const go = target?.closest<HTMLElement>("[data-antgo-pagination-go]");
          if (go?.dataset.antgoPaginationOwner === root.id) {
            run(() => {
              if (go.dataset.antgoPaginationGo === "simple") change(Number(input));
              else quickGo();
            });
            if (c.simple && go.dataset.antgoPaginationGo === "simple") run(quickGo);
            return;
          }
          const item = itemFor(target);
          if (!item) return;
          run(() => activateItem(item));
        },
        { signal },
      );
      node.addEventListener(
        "keydown",
        (event) => {
          const target = event.target;
          if (
            target instanceof HTMLInputElement &&
            target.dataset.antgoPaginationOwner === root.id &&
            target.dataset.antgoPaginationInput === "simple" &&
            (event.key === "ArrowUp" || event.key === "ArrowDown")
          )
            event.preventDefault();
        },
        { signal },
      );
      node.addEventListener(
        "keydown",
        (event) => {
          if (event.defaultPrevented || !["Enter", " ", "Spacebar"].includes(event.key)) return;
          const target = event.target;
          if (
            !(target instanceof HTMLElement) ||
            target instanceof HTMLButtonElement ||
            (target instanceof HTMLAnchorElement && target.hasAttribute("href"))
          )
            return;
          const item = itemFor(target);
          if (!item) return;
          event.preventDefault();
          run(() => activateItem(item));
        },
        { signal },
      );
      const inputEvent = (event: Event) => {
        const control = event.target;
        if (
          !(control instanceof HTMLInputElement) ||
          control.dataset.antgoPaginationOwner !== root.id
        )
          return;
        if (control.dataset.antgoPaginationInput === "simple") {
          run(() => {
            input = logic.input(control.value, input, size(), effectiveConfig().total);
            if (event instanceof KeyboardEvent) {
              if (event.key === "ArrowUp") change(Number(input) - 1);
              else if (event.key === "ArrowDown") change(Number(input) + 1);
              else if (event.key === "Enter") change(Number(input));
            }
            writeControlValue(control, String(input));
          });
        } else if (control.dataset.antgoPaginationInput === "quick") {
          run(() => {
            if (event.type === "input") {
              if (/^\d*$/.test(control.value)) quick = control.value;
              writeControlValue(control, quick);
            }
            if (event instanceof KeyboardEvent && event.key === "Enter") quickGo();
          });
        }
      };
      node.addEventListener("input", inputEvent, { signal });
      node.addEventListener(
        "keyup",
        (event) => {
          inputEvent(event);
          if (event.key !== "Enter") return;
          const go =
            event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-antgo-pagination-go]")
              : null;
          if (go?.dataset.antgoPaginationOwner === root.id)
            run(() => {
              if (go.dataset.antgoPaginationGo === "simple") change(Number(input));
              else quickGo();
            });
        },
        { signal },
      );
      node.addEventListener(
        "focusout",
        (event) => {
          const control = event.target;
          if (
            !(control instanceof HTMLInputElement) ||
            control.dataset.antgoPaginationOwner !== root.id
          )
            return;
          if (control.dataset.antgoPaginationInput === "simple") run(() => change(Number(input)));
          else if (control.dataset.antgoPaginationInput === "quick" && !c.goButton && quick !== "")
            run(() => {
              const next = Number(quick);
              quick = "";
              writeControlValue(control, "");
              const related = event.relatedTarget;
              if (
                related instanceof Element &&
                typeof related.className === "string" &&
                (related.className.includes(`${prefix}-item-link`) ||
                  related.className.includes(`${prefix}-item`))
              )
                return;
              change(next);
            });
        },
        { signal },
      );
      if (c.customSizeChanger) {
        syncSizeChanger();
        node.addEventListener(
          "change",
          (event) => {
            const control = event.target;
            if (
              !(control instanceof HTMLInputElement || control instanceof HTMLSelectElement) ||
              control.dataset.antgoPaginationSizeInput !== root.id
            )
              return;
            const value = Number(control.value);
            if (c.disabled || control.disabled || !finite(value) || value <= 0) {
              syncSizeChanger();
              return;
            }
            run(() => resize(value));
          },
          { signal },
        );
      } else if (c.showSizeChanger) {
        const select = node.querySelector<HTMLElement>(
          `[data-antgo-component="selectbox"][id="${CSS.escape(`${c.selectID}-root`)}"]`,
        );
        if (!select) throw Error("pagination: missing owned Select");
        parent = registerSelectParent(select, {
          value: () => size(),
          change: (value) => transact(() => resize(value)),
        });
      }
    }
    const update = () => {
      if (!ready) return;
      if (busy) {
        pending = true;
        return;
      }
      transact(() => paint());
    };
    captureItems();
    if (ul) bindUI();
    owner.cleanup(
      observePaginationParent(
        root,
        update,
        c.customSizeChanger
          ? (value) => {
              if (!c.disabled && ul) transact(() => resize(value));
            }
          : undefined,
      ),
    );
    owner.cleanup(
      registerFocusControl(root, {
        focus: () => ul?.focus(),
        blur: () => ul?.blur(),
        part: (key) => {
          const item = items.get(key);
          return item ? itemControl(item) : null;
        },
      }),
    );
    owner.cleanup(
      context.models.subscribe(
        (changes) => {
          if (
            (c.binding && changes.has(c.binding.model)) ||
            (c.pageSizeBinding && changes.has(c.pageSizeBinding.model))
          )
            update();
        },
        [c.binding, c.pageSizeBinding],
      ),
    );
    const media = mountedScreens(
      context.themes,
      () => context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token,
      c.responsive,
      (screens) => {
        xs = !!screens.xs;
        syncStyles();
      },
    );
    owner.cleanup(media.dispose);
    media.start();
    context.themes.observe(
      root,
      () => {
        media.start();
        syncStyles();
      },
      { signal: owner.signal, tokens: ["screen*", "wireframe"] },
    );
    owner.cleanup(() => {
      ++query;
      context.events.cancel(root, "pagination.render");
      if (ul) {
        context.destroyOwned(ul);
        ul.remove();
        ul = null;
      }
    });
    syncStyles();
    ready = true;
    return {
      update,
      snapshot: save,
      restore: (value) => {
        load(value, true);
        paint(false);
      },
      afterMount: (tree) => {
        // Other owners can mount virtual rows without changing this pager.
        if (!tree.contains(root) && !(ul && (tree.contains(ul) || ul.contains(tree)))) return;
        // The enclosing mount already owns rollback, including children of
        // the pager recreated from its template after a public destroy.
        if (!ul) paint(false);
        else if (readPaginationParent(root)) paint();
        parent?.sync();
      },
    };
  });
