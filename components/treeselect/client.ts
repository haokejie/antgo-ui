import {
  type Binding,
  type JSONValue,
  parseTreeSelectConfig,
  parseValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { registerBaseSelectParent } from "../../internal/browser/shared/base-select-parent";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { equalJSON, signature } from "../../internal/browser/shared/json";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerTreeParent } from "../../internal/browser/shared/tree-parent";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/treeselectstyles/rules.json";
import { ariaCSS, type Inputs, preparedSpec, spec } from "./logic";
import {
  type Action,
  type Effect,
  initial,
  presentation,
  readState,
  transition,
} from "./native_gen.mjs";

const json = (v: unknown) => structuredClone(v) as JSONValue;
const fieldAttrs = [
  "data-antgo-form",
  "data-antgo-field-item",
  "data-antgo-field-control",
  "data-antgo-input-status",
  "data-antgo-status-explicit",
  "data-antgo-field-status",
  "data-antgo-has-feedback",
  "data-antgo-status-owner",
];
function read(root: HTMLElement, context?: ComponentContext) {
  if (!(root instanceof HTMLTemplateElement) || !root.id)
    throw Error("treeselect: invalid controller");
  const c = parseTreeSelectConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const trigger = root.parentNode?.querySelector(`[id="${CSS.escape(c.baseRoot)}"]`);
  if (!(trigger instanceof HTMLDivElement) || trigger.dataset.antgoComponent !== "selectbox")
    throw Error("treeselect: actual Select root missing");
  const sources = new Map<string, HTMLTemplateElement>();
  for (const child of root.content.children) {
    if (!(child instanceof HTMLTemplateElement) || !child.dataset.antgoTreeselectSource)
      throw Error("treeselect: invalid source bank");
    const id = child.dataset.antgoTreeselectSource;
    if (sources.has(id)) throw Error("treeselect: duplicate Go source");
    validatePreparedContent(child.content);
    sources.set(id, child);
  }
  for (const s of c.sources)
    if (s.part !== undefined && !sources.has(s.source))
      throw Error("treeselect: missing finite bank source");
  if (context) {
    if (c.binding && !equalJSON(context.models.source(c.binding).codec, c.valueCodec))
      throw Error("treeselect: value codec mismatch");
    if (c.disabledWhen) context.models.condition(c.disabledWhen);
    for (const source of [c.expanded, c.loaded])
      if (source.binding && !equalJSON(context.models.source(source.binding).codec, source.codec))
        throw Error("treeselect: key codec mismatch");
  }
  return { c, trigger, sources };
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  read(root, context);
};
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
) {
  if (
    !preserve ||
    root.dataset.antgoTreeselectRendered !== "true" ||
    !isRecord(previous) ||
    !isRecord(previous.field)
  )
    return;
  const { c, trigger } = read(root),
    field = previous.field;
  if (!c.renderer || field.bank !== c.renderer.bank || field.version !== c.renderer.version) return;
  if (!isRecord(field.attrs) || field.control !== c.baseRoot)
    throw Error("treeselect: invalid Form restoration");
  if (c.binding || trigger.dataset.antgoFieldControl) return;
  c.binding = parseValueBinding(field.binding);
  c.controlled = true;
  for (const [name, value] of Object.entries(field.attrs)) {
    if (!fieldAttrs.includes(name) || typeof value !== "string")
      throw Error("treeselect: invalid Form attribute");
    trigger.setAttribute(name, value);
    root.setAttribute(name, value);
  }
  root.dataset.antgoProps = JSON.stringify(c);
}
function valueNode(value: unknown, document: Document): Node {
  if (value == null || typeof value === "boolean") return document.createTextNode("");
  if (typeof value === "string" || typeof value === "number")
    return document.createTextNode(String(value));
  if (Array.isArray(value)) {
    const out = document.createDocumentFragment();
    for (const child of value) out.append(valueNode(child, document));
    return out;
  }
  throw Error("treeselect: aria value is not a renderable scalar");
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, trigger, sources } = read(root, context),
      theme = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    let state =
      c.renderState === undefined
        ? initial(preparedSpec(c))
        : readState(c.renderState, preparedSpec(c));
    let parent: ReturnType<typeof registerBaseSelectParent> | undefined,
      tree: ReturnType<typeof registerTreeParent> | undefined,
      treeRoot: HTMLElement | undefined,
      list: HTMLElement | undefined,
      popup: HTMLElement | undefined,
      popupEvents: AbortController | undefined,
      stopPopupVariables: (() => void) | undefined;
    let emptyNodes: Node[] = [];
    let painting = false,
      disposed = false,
      keyboard: KeyboardEvent | undefined,
      requested: string | undefined;
    const pending: Effect[] = [];
    let flushTask: object | undefined;
    const loadTasks = new Map<string, object>();
    const loader = c.loadData;
    const declaredOpen = () => {
      if (c.openBinding) {
        const value = context.models.read(c.openBinding, "boolean");
        if (typeof value !== "boolean") throw Error("treeselect: invalid bound open");
        return value;
      }
      return c.open ?? c.defaultOpen ?? false;
    };
    const semantic = () => {
      const s = c.semantics.find((s) => s.key === trigger.dataset.antgoSemanticState);
      if (!s) throw Error("treeselect: missing actual semantic state");
      return s;
    };
    const sp = () => {
      const input: Inputs = {
        open: parent?.current()?.open ?? declaredOpen(),
        optionListMounted: list !== undefined,
        semanticKey: semantic().key,
      };
      if (c.binding)
        input.value = logicalValue(c.valueCodec, context.models.source(c.binding).value);
      if (c.searchBinding) {
        const value = context.models.read(c.searchBinding, "string");
        if (typeof value !== "string") throw Error("treeselect: invalid bound search");
        input.searchValue = value;
      }
      if (c.expanded.binding)
        input.expanded = logicalValue(
          c.expanded.codec,
          context.models.source(c.expanded.binding).value,
        );
      if (c.loaded.binding)
        input.loaded = logicalValue(c.loaded.codec, context.models.source(c.loaded.binding).value);
      if (!c.listItemHeightExplicit) {
        const token = theme().result.token;
        if (typeof token.controlHeightSM !== "number" || typeof token.paddingXXS !== "number")
          throw Error("treeselect: invalid item height tokens");
        input.listItemHeight = token.controlHeightSM + token.paddingXXS;
      }
      return spec(c, input);
    };
    const current = () => presentation(state, sp());
    function field() {
      if (!c.binding || !c.renderer || !trigger.dataset.antgoForm) return;
      return {
        bank: c.renderer.bank,
        version: c.renderer.version,
        control: c.baseRoot,
        binding: c.binding,
        attrs: Object.fromEntries(
          fieldAttrs
            .filter((name) => trigger.hasAttribute(name))
            .map((name) => [name, trigger.getAttribute(name)]),
        ),
      };
    }
    function snapshot(): JSONValue {
      const f = field();
      return json({ version: 1, state, ...(f ? { field: f } : {}) });
    }
    function restoreState(raw: JSONValue) {
      if (!isRecord(raw) || raw.version !== 1) throw Error("treeselect: invalid snapshot");
      state = readState(raw.state, sp());
    }
    function stateCheckpoint() {
      const saved = json(state),
        before = requested,
        priorOmitted = omitted,
        queue = [...pending];
      return () => {
        state = readState(saved, sp());
        requested = before;
        omitted = priorOmitted;
        pending.splice(0, pending.length, ...queue);
      };
    }
    function contentCheckpoint() {
      const restore = stateCheckpoint(),
        previousEmpty = [...emptyNodes],
        previousList = list,
        previousTree = treeRoot,
        dom = previousList ? checkpointDOM(previousList) : undefined,
        owned = previousTree ? context.captureTree(previousTree) : undefined,
        regions = previousList ? context.checkpointRegions(previousList) : undefined;
      return () => {
        restore();
        if (treeRoot !== previousTree) releaseTree();
        dom?.();
        regions?.();
        list = previousList;
        emptyNodes = previousEmpty;
        if (previousTree) {
          bindTree(previousTree);
          if (previousTree.isConnected) {
            context.mountOwned(previousTree);
            if (owned) context.restoreTree(previousTree, owned);
          }
        }
      };
    }
    function emit(name: string, binding: Binding | undefined, data: JSONValue) {
      if (binding) context.events.emit(root, `treeselect.${name}`, binding, data);
    }
    function treeEffect(effect: Effect) {
      if (!tree) {
        if (current().tree === null) return;
        pending.push(effect);
        scheduleTreeEffects();
        return;
      }
      if (effect.type === "forwardTreeKeyDown") {
        if (!keyboard) throw Error("treeselect: missing original keyboard event");
        tree.keyDown(keyboard);
      } else tree.scrollTo(effect.config);
    }
    function scheduleTreeEffects() {
      if (flushTask) return;
      const task = {};
      flushTask = task;
      queueMicrotask(() => {
        if (disposed || flushTask !== task) return;
        flushTask = undefined;
        safe(() => {
          for (const effect of pending.splice(0)) treeEffect(effect);
        });
      });
    }
    function effects(result: ReturnType<typeof transition>) {
      for (const [index, effect] of result.effects.entries()) {
        const finite = readComputed(result.encodedEffects[index]);
        if (!isRecord(finite)) throw Error("treeselect: malformed original effect");
        const args = Array.isArray(finite.args) ? finite.args : [];
        if (effect.type === "change") {
          let changed = true;
          if (c.binding) {
            const n = normalize(trigger, context, c.binding, args[0]);
            context.models.write(c.binding, n.value);
            changed = n.changed;
          }
          fieldChange(trigger, "change", changed);
          emit("change", c.onChange, {
            value: computedValue(args[0]),
            labelList: computedValue(args[1]),
            extra: computedValue(args[2]),
          } as JSONValue);
          fieldValidate(trigger);
        } else if (effect.type === "select" || effect.type === "deselect")
          emit(effect.type, effect.type === "select" ? c.onSelect : c.onDeselect, {
            value: computedValue(args[0]),
            option: computedValue(args[1]),
          } as JSONValue);
        else if (effect.type === "search") {
          if (typeof args[0] !== "string") throw Error("treeselect: invalid original search");
          if (c.searchBinding) context.models.write(c.searchBinding, args[0]);
          emit("search", c.onSearch, { search: args[0] });
        } else if (effect.type === "open") {
          if (typeof args[0] !== "boolean") throw Error("treeselect: invalid original open");
          if (c.openBinding) context.models.write(c.openBinding, args[0]);
          emit("open", c.onOpenChange, { open: args[0] });
        } else if (effect.type === "toggleOpen") {
          if (typeof effect.open !== "boolean" || !parent)
            throw Error("treeselect: missing actual open owner");
          parent.toggleOpen(effect.open);
        } else if (effect.type === "treeExpand" || effect.type === "treeLoad") {
          const source = effect.type === "treeExpand" ? c.expanded : c.loaded;
          if (source.binding)
            context.models.write(source.binding, storedValue(source.codec, args[0]));
          emit(effect.type, effect.type === "treeExpand" ? c.onTreeExpand : c.onTreeLoad, {
            keys: computedValue(args[0]),
          } as JSONValue);
        } else if (effect.type === "popupScroll") {
          const holder = treeRoot?.querySelector<HTMLElement>("[data-antgo-tree-holder]");
          if (!holder) throw Error("treeselect: actual Tree scroll holder missing");
          emit("popupScroll", c.onPopupScroll, {
            event: args[0] as JSONValue,
            scrollTop: holder.scrollTop,
            scrollLeft: holder.scrollLeft,
            clientHeight: holder.clientHeight,
            clientWidth: holder.clientWidth,
            scrollHeight: holder.scrollHeight,
            scrollWidth: holder.scrollWidth,
          });
        } else if (effect.type === "forwardTreeKeyDown" || effect.type === "scrollTo")
          treeEffect(effect);
        else if (effect.type === "loadData")
          throw Error("treeselect: loader must use actual Tree Promise channel");
        else throw Error(`treeselect: unknown original effect ${effect.type}`);
      }
    }
    function perform(action: Action | readonly Action[]) {
      const result = transition(state, action, sp());
      state = result.state;
      effects(result);
      return result;
    }
    function attempt(action: Action | readonly Action[], before?: () => void) {
      const models = context.models.snapshot(),
        restore = contentCheckpoint(),
        native = context.checkpointNative(),
        batch = context.models.batch(),
        publication = context.events.publication();
      try {
        before?.();
        const result = perform(action);
        paint();
        batch.commit();
        publication.commit();
        return result;
      } catch (error) {
        const errors: unknown[] = [error];
        for (const undo of [
          () => context.models.restore(models),
          () => batch.rollback(),
          restore,
          native,
          () => context.models.refresh(),
          () => publication.rollback(),
        ])
          try {
            undo();
          } catch (rollback) {
            errors.push(rollback);
          }
        if (errors.length > 1) throw new AggregateError(errors, "treeselect: rollback failed");
        throw error;
      }
    }
    function safe(run: () => void) {
      try {
        run();
      } catch (error) {
        context.report(error);
      }
    }
    function releaseTree() {
      if (treeRoot) context.destroyOwned(treeRoot);
      tree?.dispose();
      tree = undefined;
      treeRoot = undefined;
    }
    function bindTree(node: HTMLElement) {
      if (treeRoot === node && tree) return;
      releaseTree();
      treeRoot = node;
      tree = registerTreeParent(node, {
        frame: () => {
          const p = current().tree;
          if (!p) throw Error("treeselect: actual Tree has no original plan");
          return {
            props: p.props,
            filterKeys: p.filterMatches,
            loadDataEnabled: p.loadDataEnabled,
            semanticOwner: c.baseRoot,
            semanticState: semantic().key,
          };
        },
        checkpoint: stateCheckpoint,
        nodeDisabled: (node) => {
          // Match the SSR fast path for OptionList's null leftMaxCount.
          if (c.maxCount === undefined) return false;
          const result = transition(state, { type: "nodeDisabled", node }, sp());
          state = result.state;
          if (typeof result.nodeDisabled !== "boolean")
            throw Error("treeselect: missing original nodeDisabled result");
          return result.nodeDisabled;
        },
        event: (name, args) => {
          if (name === "Select" || name === "Check") {
            if (!isRecord(args[1]) || !isRecord(args[1].node))
              throw Error("treeselect: invalid actual Tree selection");
            attempt({
              type: name === "Select" ? "treeSelect" : "treeCheck",
              keys: args[0],
              info: args[1] as { node: Record<string, unknown> },
            });
          } else if (name === "Expand" || name === "Load") {
            if (!Array.isArray(args[0])) throw Error("treeselect: invalid actual Tree keys");
            attempt({
              type: name === "Expand" ? "treeExpand" : "treeLoad",
              keys: args[0],
              info: args[1],
            });
          } else if (name === "ActiveChange") {
            const key = args[0];
            if (key !== null && typeof key !== "string" && typeof key !== "number")
              throw Error("treeselect: invalid active key");
            attempt({ type: "treeActive", key });
          } else if (name === "Scroll" && c.onPopupScroll) {
            // OptionList forwards onScroll without changing selection or search.
            // The Tree has already moved its window. Keep that work local.
            effects(transition(state, { type: "treeScroll", event: args[0] }, sp()));
          }
        },
        ...(loader
          ? {
              loadBinding: loader,
              load: async (node: Record<string, unknown>, afterCommit: () => void) => {
                const actual = treeRoot,
                  key = signature(computedValue(node.key)),
                  task = {};
                loadTasks.set(key, task);
                try {
                  await context.events.request(
                    root,
                    "treeselect.load",
                    loader,
                    { node: computedValue(node) } as JSONValue,
                    () =>
                      !disposed &&
                      treeRoot === actual &&
                      !!actual?.isConnected &&
                      loadTasks.get(key) === task,
                    `node:${key}`,
                    undefined,
                    afterCommit,
                  );
                } finally {
                  if (loadTasks.get(key) === task) loadTasks.delete(key);
                }
              },
            }
          : {}),
      });
      scheduleTreeEffects();
    }
    function setAria() {
      if (!list) return;
      const aria = current().ariaLive;
      let node = list.querySelector<HTMLElement>(":scope > [data-antgo-treeselect-live]");
      if (!aria) {
        node?.remove();
        return;
      }
      if (!node) {
        node = document.createElement("span");
        node.setAttribute("aria-live", "assertive");
        node.dataset.antgoTreeselectLive = root.id;
        node.dataset.antgoSemanticOwner = root.id;
        node.dataset.antgoSemanticState = "aria";
        list.prepend(node);
      }
      const key = signature(computedValue(aria.content));
      if (node.dataset.antgoTreeselectLiveValue !== key) {
        node.replaceChildren(valueNode(aria.content, root.ownerDocument));
        node.dataset.antgoTreeselectLiveValue = key;
      }
    }
    function paintList(mount = true) {
      if (!list) return;
      const p = current();
      const source = list.querySelector<HTMLTemplateElement>(
        ":scope > template[data-antgo-treeselect-tree-source]",
      );
      if (!source) throw Error("treeselect: finite actual Tree source missing");
      if (p.tree) {
        list.className = "";
        list.removeAttribute("role");
        for (const child of emptyNodes) {
          if (child instanceof HTMLElement) context.destroyOwned(child);
          child.parentNode?.removeChild(child);
        }
        emptyNodes = [];
        delete list.dataset.antgoTreeselectEmptyActive;
        let actual = list.querySelector<HTMLElement>(`:scope > [id="${CSS.escape(c.treeRoot)}"]`);
        let fresh = false;
        if (!actual) {
          const fragment = source.content.cloneNode(true);
          list.insertBefore(fragment, source);
          actual = list.querySelector<HTMLElement>(`:scope > [id="${CSS.escape(c.treeRoot)}"]`);
          fresh = true;
        }
        if (!actual) throw Error("treeselect: actual Tree root not prepared");
        bindTree(actual);
        tree?.sync();
        if (fresh && mount) context.mountOwned(actual);
      } else {
        const actual = list.querySelector<HTMLElement>(`:scope > [id="${CSS.escape(c.treeRoot)}"]`);
        releaseTree();
        if (actual) {
          const nodes = actual.nextElementSibling,
            icons = nodes?.nextElementSibling;
          if (
            !(nodes instanceof HTMLTemplateElement) ||
            nodes.dataset.antgoTreeSources !== actual.id ||
            !(icons instanceof HTMLTemplateElement) ||
            icons.dataset.antgoTreeIcons !== actual.id
          )
            throw Error("treeselect: invalid owned Tree source siblings");
          actual.remove();
          nodes.remove();
          icons.remove();
        }
        list.className = `${c.selectPrefix}-empty`;
        list.setAttribute("role", "listbox");
        if (list.dataset.antgoTreeselectEmptyActive !== "true") {
          const empty = c.sources.find((s) => s.part === "empty"),
            template = empty ? sources.get(empty.source) : undefined;
          if (!template) throw Error("treeselect: empty source missing");
          const fragment = template.content.cloneNode(true) as DocumentFragment;
          emptyNodes = [...fragment.childNodes];
          list.insertBefore(fragment, source);
          list.dataset.antgoTreeselectEmptyActive = "true";
          if (mount)
            for (const node of emptyNodes)
              if (node instanceof HTMLElement) context.mountOwned(node);
        }
      }
      setAria();
    }
    function preparePopup(content: HTMLElement, overlay: HTMLElement) {
      popup = overlay;
      popup.dataset.antgoTreeselectStyle = "";
      stopPopupVariables?.();
      stopPopupVariables = context.themes.registerComponentVariables(
        popup,
        "TreeSelect",
        `${c.prefix}-css-var`,
      );
      list =
        content.querySelector<HTMLElement>(
          `[data-antgo-treeselect-list="${CSS.escape(root.id)}"]`,
        ) ?? undefined;
      if (!list) {
        emptyNodes = [];
        return;
      }
      emptyNodes =
        list.dataset.antgoTreeselectEmptyActive === "true"
          ? [...list.childNodes].filter(
              (node) =>
                !(
                  node instanceof HTMLTemplateElement &&
                  node.hasAttribute("data-antgo-treeselect-tree-source")
                ) &&
                !(node instanceof HTMLElement && node.hasAttribute("data-antgo-treeselect-live")),
            )
          : [];
      popupEvents?.abort();
      popupEvents = new AbortController();
      list.addEventListener(
        "mousedown",
        (event) => {
          const r = attempt({ type: "listMouseDown" });
          if (r.preventDefault) event.preventDefault();
          if (r.stopPropagation) event.stopPropagation();
        },
        { signal: popupEvents.signal },
      );
      perform({ type: "sync" });
      paintList(false);
    }
    function destroyPopup() {
      popupEvents?.abort();
      popupEvents = undefined;
      releaseTree();
      list = undefined;
      emptyNodes = [];
      popup = undefined;
      stopPopupVariables?.();
      stopPopupVariables = undefined;
      if (!disposed) perform({ type: "listDestroyed" });
    }
    const sourceFor = (part: string, value: unknown) =>
      [...c.sources]
        .reverse()
        .find(
          (source) =>
            source.part === part &&
            source.value !== undefined &&
            (Object.is(readComputed(source.value), value) || readComputed(source.value) === value),
        );
    function frame() {
      const p = current().baseSelect;
      return {
        displayValues: p.displayValues.map((item) => {
          const value = item.value;
          if (
            value !== null &&
            value !== undefined &&
            typeof value !== "string" &&
            !(typeof value === "number" && Number.isFinite(value))
          )
            throw Error("treeselect: display value must be scalar");
          const source = sourceFor("tag", item.value) ?? sourceFor("display", item.value);
          return source
            ? { ...item, value, label: { content: source.source } }
            : { ...item, value };
        }),
        searchValue: p.searchValue,
        showSearch: p.showSearch,
        autoClearSearchValue: p.autoClearSearchValue,
        emptyOptions: p.emptyOptions,
        notFoundContent: p.notFoundContent,
        open: c.openControlled ? declaredOpen() : undefined,
        popupStyle: Object.fromEntries(Object.entries(c.popupStyle ?? {})),
      };
    }
    const previousOmitted = isRecord(c.renderContext) ? c.renderContext.omitted : undefined;
    if (
      previousOmitted !== undefined &&
      (!Array.isArray(previousOmitted) ||
        previousOmitted.some((value) => typeof value !== "string" && typeof value !== "number"))
    )
      throw Error("treeselect: invalid collapsed values");
    let omitted = (previousOmitted ?? []) as (string | number)[];
    const renderInput = () => ({
      ...current().renderContext,
      ...(c.renderRest ? { omitted } : {}),
    });
    const initialInput = renderInput();
    let initialRest = c.renderContext === undefined;
    let prepared = signature(c.renderContext ?? initialInput);
    function request() {
      if (!c.renderer) return;
      const input = renderInput(),
        key = signature(input);
      if (prepared === key || requested === key) return;
      requested = key;
      context.events.afterCommit(() => {
        if (!disposed && requested === key && c.renderer)
          context.events.emit(
            root,
            "treeselect.render",
            c.renderer.binding,
            {
              version: c.renderer.version,
              state: JSON.stringify(state),
              renderContext: computedValue(input),
            } as JSONValue,
            { waitForMutations: true },
          );
      });
    }
    function paint() {
      if (painting || disposed) return;
      painting = true;
      try {
        const actual = theme();
        c.hashClass = styleHashClass(
          actual.namespace.prefix,
          actual.result.effective.hashed ?? true,
          context.themes.development,
        );
        if (!actual.result.effective.zeroRuntime)
          activateStructuralStyle(
            "treeselect",
            links.component + rules.component.replaceAll("__TREE_PREFIX__", quote(c.treePrefix)),
            c.prefix,
            c.hashClass,
            actual.namespace.prefix,
            context,
            c.rootPrefix,
            c.iconPrefix,
          );
        parent?.sync();
        paintList();
        request();
      } finally {
        painting = false;
      }
    }
    owner.cleanup(ownSemanticStyle(root, ariaCSS(root.id), "motion", "treeselect-aria"));
    owner.cleanup(
      context.themes.registerComponentVariables(trigger, "TreeSelect", `${c.prefix}-css-var`),
    );
    owner.cleanup(() => {
      disposed = true;
      flushTask = undefined;
      loadTasks.clear();
      popupEvents?.abort();
      releaseTree();
      stopPopupVariables?.();
      parent?.dispose();
    });
    const keyEvent = (event: KeyboardEvent, type: "keyDown" | "keyUp") => {
      const previous = keyboard;
      keyboard = event;
      try {
        const r = attempt({
          type,
          which: event.which || event.keyCode,
          key: event.key,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
        });
        if (r.preventDefault) event.preventDefault();
        if (r.stopPropagation) event.stopPropagation();
      } finally {
        keyboard = previous;
      }
    };
    parent = registerBaseSelectParent(trigger, {
      prefix: c.prefix,
      frame,
      ...(c.renderRest
        ? {
            omitted: (values) => {
              const next = values.map((item) => {
                if (typeof item.value !== "string" && typeof item.value !== "number")
                  throw Error("treeselect: invalid collapsed value");
                return item.value;
              });
              // The first BaseSelect measurement describes the already rendered SSR tags.
              if (initialRest) {
                initialRest = false;
                prepared = signature({ ...initialInput, omitted: next });
              }
              if (signature(omitted) === signature(next)) return;
              omitted = next;
              request();
            },
          }
        : {}),
      checkpoint: contentCheckpoint,
      displaySources: () => sources,
      scrollTo: (value) => {
        attempt({ type: "scrollTo", config: value });
      },
      restoreOwned: (snapshots) => {
        // BaseSelect recreates its retained popup during restore, after the
        // runtime has enumerated the Region's initial component nodes.
        if (popup) context.restoreTree(popup, snapshots);
      },
      displayChange: (info) => {
        if (info.type === "clear") attempt({ type: "clear" }, () => emit("clear", c.onClear, {}));
        else for (const item of info.values) attempt({ type: "remove", value: item.value });
      },
      search: (text, source) => {
        attempt({ type: "search", text, source });
      },
      openChange: (open) => {
        attempt({ type: "popupVisible", open });
      },
      optionKeyDown: (event) => keyEvent(event, "keyDown"),
      optionKeyUp: (event) => keyEvent(event, "keyUp"),
      preparePopup,
      paintPopup: () => paintList(),
      destroyPopup,
    });
    paint();
    const update = () => {
      perform({ type: "sync" });
      paint();
    };
    // The parent owns external value/open/search changes. BaseSelect has
    // separate size and placement bindings and receives this frame via sync.
    owner.cleanup(
      context.models.subscribe(
        (changes) => {
          if (changes.size && !disposed && !painting) update();
        },
        [
          c.binding,
          c.searchBinding,
          c.openBinding,
          c.expanded.binding,
          c.loaded.binding,
          c.disabledWhen,
        ],
      ),
    );
    return {
      update,
      snapshot,
      restore: (raw) => {
        restoreState(raw);
        paint();
      },
      native: { snapshot, restore: restoreState, checkpoint: contentCheckpoint },
    };
  });
