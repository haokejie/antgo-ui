import {
  type Binding,
  type CascaderConfig,
  type JSONValue,
  parseCascaderConfig,
  parseValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  type BaseSelectDisplayValue,
  registerBaseSelectParent,
} from "../../internal/browser/shared/base-select-parent";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { equalJSON, signature } from "../../internal/browser/shared/json";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/cascaderstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { preparedSpec, spec } from "./logic";
import {
  type Action,
  fillFieldNames,
  initial,
  type Path,
  presentation,
  readState,
  toPathKey,
  toPathOptions,
  transition,
} from "./native_gen.mjs";
import { createView, type Sources } from "./view";

const json = (value: unknown) => structuredClone(value) as JSONValue;
const fields = [
  "data-antgo-form",
  "data-antgo-field-item",
  "data-antgo-field-control",
  "data-antgo-input-status",
  "data-antgo-status-explicit",
  "data-antgo-field-status",
  "data-antgo-has-feedback",
  "data-antgo-status-owner",
];
function base(root: HTMLElement, c: CascaderConfig) {
  if (c.panel) return root;
  const target = root.parentNode?.querySelector(`[id="${CSS.escape(c.baseRoot)}"]`);
  if (!(target instanceof HTMLElement) || target.dataset.antgoComponent !== "selectbox")
    throw Error("cascader: actual Select root missing");
  return target;
}
function read(root: HTMLElement, context?: ComponentContext) {
  const c = parseCascaderConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (c.panel ? !(root instanceof HTMLDivElement) : !(root instanceof HTMLTemplateElement))
    throw Error("cascader: invalid root");
  if (root.dataset.antgoPrefix !== c.prefix || !root.id) throw Error("cascader: invalid owner");
  const bank = root instanceof HTMLTemplateElement ? root.content : root,
    sources: Sources = new Map();
  for (const template of Array.from(bank.children)) {
    if (
      !(template instanceof HTMLTemplateElement) ||
      !template.hasAttribute("data-antgo-cascader-source")
    )
      continue;
    const id = template.dataset.antgoCascaderSource;
    if (!id || sources.has(id)) throw Error("cascader: invalid source");
    validatePreparedContent(template.content);
    sources.set(id, template);
  }
  for (const source of c.sources)
    if (!sources.has(source.source)) throw Error("cascader: missing prepared source");
  if (context) {
    if (c.binding) {
      const source = context.models.source(c.binding);
      if (!equalJSON(source.codec, c.valueCodec)) throw Error("cascader: binding codec mismatch");
    }
    if (c.disabledWhen) context.models.condition(c.disabledWhen);
    if (c.searchBinding) context.models.read(c.searchBinding, "string");
    if (c.openBinding) context.models.read(c.openBinding, "boolean");
  }
  return { c, sources, trigger: base(root, c) };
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
    root.dataset.antgoCascaderRendered !== "true" ||
    !isRecord(previous) ||
    !isRecord(previous.field)
  )
    return;
  const { c, trigger } = read(root),
    field = previous.field;
  if (!c.renderer || field.bank !== c.renderer.bank || field.version !== c.renderer.version) return;
  if (!isRecord(field.attrs) || typeof field.control !== "string" || field.control !== c.baseRoot)
    throw Error("cascader: invalid field restoration");
  if (c.binding || trigger.dataset.antgoFieldControl) return;
  c.binding = parseValueBinding(field.binding);
  c.controlled = true;
  for (const [name, value] of Object.entries(field.attrs)) {
    if (!fields.includes(name) || typeof value !== "string")
      throw Error("cascader: invalid field attribute");
    trigger.setAttribute(name, value);
    root.setAttribute(name, value);
  }
  root.dataset.antgoProps = JSON.stringify(c);
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, sources, trigger } = read(root, context),
      theme = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    let parent: ReturnType<typeof registerBaseSelectParent> | undefined,
      disposed = false,
      painting = false;
    let state =
      c.renderState === undefined
        ? initial(preparedSpec(c))
        : readState(c.renderState, preparedSpec(c));
    let menus: HTMLElement | undefined, popupListeners: AbortController | undefined;
    let resumedPath: Path | undefined;
    let stopVariables: (() => void) | undefined;
    const declaredOpen = () => {
      if (c.openBinding) {
        const value = context.models.read(c.openBinding, "boolean");
        if (typeof value !== "boolean") throw Error("cascader: invalid bound open");
        return value;
      }
      return c.open ?? c.defaultOpen ?? false;
    };
    const sp = () => {
      const input: { value?: unknown; search?: string; open?: boolean; disabled?: boolean } = {
        disabled: c.disabled || !!(c.disabledWhen && context.models.condition(c.disabledWhen)),
      };
      if (c.binding)
        input.value = logicalValue(c.valueCodec, context.models.source(c.binding).value);
      if (c.searchBinding) {
        const value = context.models.read(c.searchBinding, "string");
        if (typeof value !== "string") throw Error("cascader: invalid bound search");
        input.search = value;
      }
      const parentState = parent?.current();
      input.open = parentState?.open ?? declaredOpen();
      const plan = spec(c, input);
      if (parentState) plan.lockOptions = parentState.lockOptions;
      return plan;
    };
    const current = () => presentation(state, sp());
    const loadTasks = new Map<string, object>();
    const semantic = () => {
      if (c.panel) {
        const value = c.semantics.find((state) => state.key.startsWith(`${!!sp().disabled}:`));
        if (!value) throw Error("cascader: missing Panel semantic state");
        return value;
      }
      const key = trigger.dataset.antgoSemanticState;
      const value = c.semantics.find((state) => state.key === key);
      if (!value) throw Error("cascader: missing actual semantic state");
      return value;
    };
    const view = createView(root, c, sources, context, semantic);
    if (c.panel)
      owner.cleanup(
        prepareSemanticStyle(
          root.id,
          c.semantics,
          [
            "root",
            "prefix",
            "suffix",
            "input",
            "placeholder",
            "content",
            "item",
            "itemContent",
            "itemRemove",
            "popup.root",
            "popup.list",
            "popup.listItem",
          ],
          { ownedParts: true, ownerWeight: 6 },
        ).mount(root),
      );
    owner.cleanup(() => {
      disposed = true;
      popupListeners?.abort();
      view.release();
      stopVariables?.();
      parent?.dispose();
    });
    function field() {
      if (!c.binding || !c.renderer || !trigger.dataset.antgoForm) return;
      return {
        bank: c.renderer.bank,
        version: c.renderer.version,
        control: c.baseRoot,
        binding: c.binding,
        attrs: Object.fromEntries(
          fields
            .filter((name) => trigger.hasAttribute(name))
            .map((name) => [name, trigger.getAttribute(name)]),
        ),
      };
    }
    function snapshot(): JSONValue {
      const source = field();
      const activePath = c.loadData && (c.panel || sp().open) ? current().activePath : undefined;
      return json({
        version: 1,
        state,
        ...(source ? { field: source } : {}),
        ...(activePath?.length ? { activePath: computedValue(activePath) } : {}),
      });
    }
    function load(raw: JSONValue) {
      if (!isRecord(raw) || raw.version !== 1) throw Error("cascader: invalid snapshot");
      state = readState(raw.state, sp());
      if (raw.activePath !== undefined) {
        const path = readComputed(raw.activePath);
        if (
          !Array.isArray(path) ||
          !path.every((part) => typeof part === "string" || typeof part === "number")
        )
          throw Error("cascader: invalid active branch");
        resumedPath = path;
      }
      const settled = current().loadingKeys.filter((key) => !loadTasks.has(key));
      if (settled.length)
        state = transition(
          state,
          settled.map((key) => ({ type: "loadSettled", key })),
          sp(),
        ).state;
      paint();
    }
    function emit(name: string, binding: Binding | undefined, data: JSONValue) {
      if (binding) context.events.emit(root, `cascader.${name}`, binding, data);
    }
    function effects(list: ReturnType<typeof transition>["effects"]) {
      for (const effect of list) {
        if (effect.type === "change") {
          let changed = true;
          if (c.binding) {
            const normalized = normalize(trigger, context, c.binding, effect.value);
            context.models.write(c.binding, normalized.value);
            changed = normalized.changed;
          }
          fieldChange(trigger, "change", changed);
          emit("change", c.onChange, {
            value: computedValue(effect.value),
            selectedOptions: computedValue(effect.options),
          } as JSONValue);
          fieldValidate(trigger);
        } else if (effect.type === "search") {
          if (c.searchBinding) context.models.write(c.searchBinding, effect.text);
          emit("search", c.onSearch, { search: effect.text });
        } else if (effect.type === "open") {
          if (c.openBinding) context.models.write(c.openBinding, effect.open);
          emit("open", c.onOpenChange, { open: effect.open });
        } else if (effect.type === "toggleOpen") {
          if (!parent) throw Error("cascader: missing actual open owner");
          parent.toggleOpen(effect.open);
        } else if (effect.type === "loadData" && c.loadData) {
          const binding = c.loadData;
          const { options } = effect;
          const field = fillFieldNames(sp().fieldNames).value;
          const key = toPathKey(options.map((option) => option?.[field]));
          context.events.afterCommit(() => {
            if (disposed || loadTasks.has(key) || !current().loadingKeys.includes(key)) return;
            const request = {};
            loadTasks.set(key, request);
            const valid = () =>
              !disposed && loadTasks.get(key) === request && current().loadingKeys.includes(key);
            void context.events
              .request(
                root,
                "cascader.loadData",
                binding,
                { selectedOptions: computedValue(options) } as JSONValue,
                valid,
                `path:${key}`,
              )
              .catch((error: unknown) => {
                if (valid() && !(error instanceof DOMException && error.name === "AbortError"))
                  context.report(error);
              })
              .finally(() => {
                if (loadTasks.get(key) !== request) return;
                loadTasks.delete(key);
                if (!disposed)
                  safe(() => {
                    attempt({ type: "loadSettled", key });
                  });
              });
          });
        }
      }
    }
    function perform(action: Action | readonly Action[]) {
      const result = transition(state, action, sp());
      state = result.state;
      effects(result.effects);
      return result;
    }
    function attempt(action: Action | readonly Action[], before?: () => void) {
      const saved = snapshot(),
        undoNative = context.checkpointNative(),
        models = context.models.snapshot(),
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
          undoNative,
          () => load(saved),
          () => context.models.refresh(),
          () => publication.rollback(),
        ])
          try {
            undo();
          } catch (rollback) {
            errors.push(rollback);
          }
        if (errors.length > 1) throw new AggregateError(errors, "cascader: event rollback failed");
        throw error;
      }
    }
    function safe(action: () => void) {
      try {
        action();
      } catch (error) {
        context.report(error);
      }
    }
    function rowEvent(event: Event, kind: "click" | "doubleclick" | "hover" | "mousedown") {
      const target = event.target instanceof Element ? event.target : null,
        li = target?.closest<HTMLLIElement>("li[data-antgo-cascader-row]");
      if (!li || !menus?.contains(li)) return;
      if (
        kind === "hover" &&
        event instanceof MouseEvent &&
        event.relatedTarget instanceof Node &&
        li.contains(event.relatedTarget)
      )
        return;
      const action: Action = {
        type: "row",
        column: Number(li.dataset.antgoCascaderColumn),
        index: Number(li.dataset.antgoCascaderRow),
        event: kind,
      };
      if (kind === "click" && target?.closest("[data-antgo-cascader-checkbox]")) {
        action.event = "checkbox";
        event.stopPropagation();
      }
      const result = attempt(action);
      if (result.preventDefault) event.preventDefault();
      if (result.stopPropagation) event.stopPropagation();
    }
    function listen(next: HTMLElement) {
      popupListeners?.abort();
      popupListeners = new AbortController();
      for (const [name, kind] of [
        ["click", "click"],
        ["dblclick", "doubleclick"],
        ["mouseover", "hover"],
        ["mousedown", "mousedown"],
      ] as const)
        next.addEventListener(name, (event) => safe(() => rowEvent(event, kind)), {
          signal: popupListeners.signal,
        });
    }
    function preparePopup(content: HTMLElement, overlay: HTMLElement) {
      const next = content.querySelector<HTMLElement>(
        `[data-antgo-cascader-menus="${CSS.escape(root.id)}"]`,
      );
      overlay.dataset.antgoCascaderStyle = "";
      overlay.classList.add(`${c.prefix}-css-var`);
      stopVariables?.();
      stopVariables = context.themes.registerComponentVariables(
        overlay,
        "Cascader",
        `${c.prefix}-css-var`,
      );
      if (!next) {
        popupListeners?.abort();
        view.release();
        menus = undefined;
        return;
      }
      menus = next;
      listen(next);
      paintPopup(false);
    }
    function paintPopup(mount = true) {
      if (menus) {
        const p = sp();
        // Closing resets the active path. Keep the visible columns in place
        // while BaseSelect plays the exit transition.
        if (mount && !c.panel && !p.open && !menus.closest("[data-antgo-select-closed]")) return;
        if (resumedPath && (c.panel || p.open)) {
          const path = resumedPath,
            names = fillFieldNames(p.fieldNames),
            item = toPathOptions(path, p.options ?? [], names).at(-1)?.option;
          resumedPath = undefined;
          if (Array.isArray(item?.[names.children]) && !equalJSON(current().activePath, path))
            perform({ type: "active", path });
        }
        view.paint(menus, current(), mount);
        view.active(current());
      }
    }
    function releasePopup() {
      popupListeners?.abort();
      popupListeners = undefined;
      view.release();
      menus = undefined;
      stopVariables?.();
      stopVariables = undefined;
      if (!disposed) perform({ type: "listDestroyed" });
    }
    function checkpoint() {
      const saved = json(state),
        pending = requested,
        previousOmitted = omitted,
        previousMenus = menus,
        restoreView = view.checkpoint();
      return () => {
        state = readState(saved, sp());
        requested = pending;
        omitted = previousOmitted;
        restoreView();
        menus = previousMenus;
        if (menus) listen(menus);
      };
    }
    function frame() {
      const plan = current().baseSelect;
      if (!plan) throw Error("cascader: Panel cannot own BaseSelect");
      return {
        searchValue: plan.searchValue,
        showSearch: plan.showSearch,
        emptyOptions: plan.emptyOptions,
        autoClearSearchValue: plan.autoClearSearchValue,
        notFoundContent: plan.notFoundContent,
        popupStyle: Object.fromEntries(
          Object.entries(plan.popupStyle).map(([name, value]) => {
            if (typeof value !== "string") throw Error("cascader: invalid BaseSelect popup style");
            return [name, value];
          }),
        ),
        open: c.openControlled ? declaredOpen() : undefined,
        displayValues: plan.displayValues.map((item) => {
          const source = [...c.sources]
            .reverse()
            .find((s) => (s.part === "tag" || s.part === "display") && s.key === item.value);
          return source ? { ...item, label: { content: source.source } } : { ...item };
        }),
      };
    }
    const preparedOmitted = isRecord(c.renderContext) ? c.renderContext.omitted : undefined;
    if (
      preparedOmitted !== undefined &&
      (!Array.isArray(preparedOmitted) ||
        preparedOmitted.some((value) => typeof value !== "string"))
    )
      throw Error("cascader: invalid prepared collapsed paths");
    let omitted = (preparedOmitted ?? []) as string[];
    const renderInput = () => {
      const s = sp();
      return {
        ...(Object.hasOwn(s, "value") ? { value: s.value } : {}),
        searchValue: current().baseSelect?.searchValue ?? "",
        open: s.open,
        disabled: s.disabled ?? false,
        ...(c.renderRest ? { omitted } : {}),
      };
    };
    const initialInput = renderInput();
    let initialRest = c.renderContext === undefined;
    let prepared = signature(c.renderContext ?? initialInput),
      requested: string | undefined;
    function request() {
      const renderer = c.renderer;
      if (!renderer) return;
      const input = renderInput(),
        key = signature(input);
      if (prepared === key || requested === key) return;
      // A renderer response replaces the popup. Publish the closed state once
      // the exiting surface is hidden, even when the server replies immediately.
      if (!c.panel && !input.open && menus && !menus.closest("[data-antgo-select-closed]")) return;
      context.events.afterCommit(() => {
        const valid = () => !disposed && signature(renderInput()) === key;
        if (!valid() || requested === key) return;
        requested = key;
        void context.events
          .request(
            root,
            "cascader.render",
            renderer.binding,
            {
              version: renderer.version,
              // The native snapshot already encodes each slot. Keep it as JSON
              // and let readState validate it without wrapping every entry twice.
              state: JSON.stringify(state),
              renderContext: computedValue(input),
            },
            valid,
            undefined,
            renderer.bank,
          )
          .catch((error: unknown) => {
            if (!disposed && !(error instanceof DOMException && error.name === "AbortError"))
              context.report(error);
          })
          .finally(() => {
            if (requested === key) requested = undefined;
          });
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
            "cascader",
            links.component + rules.component,
            c.prefix,
            c.hashClass,
            actual.namespace.prefix,
            context,
            c.rootPrefix,
            c.iconPrefix,
          );
        if (c.panel) {
          const p = current();
          root.className = [
            `${c.prefix}-panel`,
            c.rtl ? `${c.prefix}-panel-rtl` : "",
            p.empty ? `${c.prefix}-panel-empty` : "",
            c.callerClass,
            c.rootClass,
            semantic().classNames.root,
            c.hashClass,
            root.dataset.antgoCssVar,
            `${c.prefix}-css-var`,
          ]
            .filter(Boolean)
            .join(" ");
          root.dataset.antgoSemanticState = semantic().key;
          if (!menus && !p.empty) {
            menus = root.querySelector<HTMLElement>("[data-antgo-cascader-menus]") ?? undefined;
            if (menus) listen(menus);
          }
          paintPopup();
        } else {
          trigger.dataset.antgoCascaderStyle = "";
          parent?.sync();
          paintPopup();
        }
        request();
      } finally {
        painting = false;
      }
    }
    if (!c.panel) {
      owner.cleanup(
        context.themes.registerComponentVariables(trigger, "Cascader", `${c.prefix}-css-var`),
      );
      parent = registerBaseSelectParent(trigger, {
        prefix: c.prefix,
        frame,
        ...(c.renderRest
          ? {
              omitted: (values: readonly BaseSelectDisplayValue[]) => {
                const next = values.map((item) => {
                  if (typeof item.value !== "string")
                    throw Error("cascader: invalid collapsed path");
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
        displaySources: () => sources,
        checkpoint,
        displayChange: (info) => {
          if (info.type === "clear") {
            attempt({ type: "clear" }, () => emit("clear", c.onClear, {}));
          } else
            for (const item of info.values) {
              if (!Array.isArray(item.valueCells))
                throw Error("cascader: removed tag has no original path");
              attempt({ type: "remove", path: item.valueCells as never });
            }
        },
        search: (text, source) => {
          attempt({ type: "search", text, source });
        },
        openChange: (open) => {
          attempt({ type: "popupVisible", open });
        },
        optionKeyDown: (event) => {
          if (!menus) return;
          const result = attempt({ type: "keyDown", which: event.which || event.keyCode });
          if (result.preventDefault) event.preventDefault();
          if (result.stopPropagation) event.stopPropagation();
        },
        optionKeyUp: (event) => {
          if (!menus) return;
          const result = attempt({ type: "keyUp", which: event.which || event.keyCode });
          if (result.preventDefault) event.preventDefault();
          if (result.stopPropagation) event.stopPropagation();
        },
        preparePopup,
        paintPopup: (_content, popup) => {
          paintPopup();
          if (popup.hasAttribute("data-antgo-select-closed")) request();
        },
        destroyPopup: releasePopup,
      });
    } else {
      menus = root.querySelector<HTMLElement>("[data-antgo-cascader-menus]") ?? undefined;
      if (menus) listen(menus);
      stopVariables = context.themes.registerComponentVariables(
        root,
        "Cascader",
        `${c.prefix}-css-var`,
      );
    }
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
        [c.binding, c.searchBinding, c.openBinding, c.disabledWhen],
      ),
    );
    return {
      update,
      snapshot,
      restore: load,
      native: {
        snapshot,
        restore: (raw) => {
          if (!isRecord(raw) || raw.version !== 1) throw Error("cascader: invalid native snapshot");
          state = readState(raw.state, sp());
        },
        checkpoint,
      },
    };
  });
