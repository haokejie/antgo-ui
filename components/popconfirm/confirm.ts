import type { JSONValue, PopconfirmConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { validPrefix } from "../../internal/browser/shared/configuration";
import { domSnapshot } from "../../internal/browser/shared/dom-events";
import { isRecord } from "../../internal/browser/shared/schema";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { acceptsTriggerClick } from "../../internal/browser/shared/trigger-control";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/popconfirmstyles/rules.json";
import { type ConfirmState, createConfirmAction } from "./action";

type Options = {
  config: PopconfirmConfig;
  signal: AbortSignal;
  setOpen: (value: boolean) => void;
  transaction: (action: () => void) => void;
  setLoading: (button: HTMLElement, value: boolean) => void;
};

function saved(raw: unknown): ConfirmState {
  if (
    !isRecord(raw) ||
    Object.keys(raw).sort().join() !== "clicked,loading,pending" ||
    typeof raw.clicked !== "boolean" ||
    typeof raw.loading !== "boolean" ||
    typeof raw.pending !== "boolean" ||
    (raw.pending && (!raw.clicked || !raw.loading))
  )
    throw Error("popconfirm: invalid action snapshot");
  return { clicked: raw.clicked, loading: raw.loading, pending: raw.pending };
}

// Tooltip 提供唯一的开关及事务；本适配器只持有 ActionButton 的点击/Promise 状态。
export function attachPopconfirm(root: HTMLElement, context: ComponentContext, options: Options) {
  const config = options.config;
  if (!validPrefix(config.prefix)) throw Error("popconfirm: invalid prefix");
  let popup: HTMLElement | undefined,
    confirm: HTMLElement | undefined,
    listeners: AbortController | undefined,
    variables: (() => void) | undefined;
  const current = () => !options.signal.aborted && root.isConnected;
  const makeAction = (button: HTMLElement) => {
    const channel = crypto.randomUUID();
    return createConfirmAction<JSONValue>({
      confirm(data) {
        const binding = config.onConfirm;
        if (!binding) return;
        if (binding.kind === "local") {
          context.events.emit(root, "popconfirm.confirm", binding, data);
          return;
        }
        return context.events.request(root, "popconfirm.confirm", binding, data, current, channel);
      },
      close: () => options.setOpen(false),
      loading(value) {
        if (!config.loadingOverride && button === confirm && button.isConnected)
          options.setLoading(button, value);
      },
      transaction: options.transaction,
      current,
    });
  };
  const actions = new WeakMap<HTMLElement, ReturnType<typeof makeAction>>();
  let action: ReturnType<typeof makeAction> | undefined;
  const report = (error: unknown) => {
    if (!(error instanceof DOMException && error.name === "AbortError")) context.report(error);
  };
  const theme = () => {
    if (!popup) return;
    const scope = context.themes.graph.require(popup.dataset.antgoTheme ?? "");
    if (!(scope.result.effective.zeroRuntime ?? false))
      activateStructuralStyle(
        "popconfirm",
        rules.component,
        config.prefix,
        styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        ),
        scope.namespace.prefix,
        context,
        scope.settings.prefixCls,
        scope.settings.iconPrefixCls,
      );
    context.themes.apply(popup);
  };
  const bind = (node?: HTMLElement) => {
    listeners?.abort();
    listeners = undefined;
    confirm = undefined;
    action = undefined;
    if (popup !== node) {
      variables?.();
      variables = undefined;
      popup = node;
      if (popup) {
        popup.dataset.antgoPopconfirmPopup = root.id;
        popup.dataset.antgoPopconfirmPrefix = config.prefix;
        variables = context.themes.registerComponentVariables(popup, "Popconfirm", config.prefix);
      }
    }
    if (!popup) return;
    theme();
    const buttons = [
      ...popup.querySelectorAll<HTMLElement>("[data-antgo-popconfirm-action]"),
    ].filter((node) => node.dataset.antgoPopconfirmOwner === root.id);
    const ok = buttons.filter((node) => node.dataset.antgoPopconfirmAction === "confirm"),
      cancel = buttons.filter((node) => node.dataset.antgoPopconfirmAction === "cancel");
    if (
      ok.length !== 1 ||
      cancel.length > 1 ||
      buttons.length !== ok.length + cancel.length ||
      buttons.some(
        (button) =>
          !["BUTTON", "A"].includes(button.tagName) ||
          !button.id ||
          button.dataset.antgoComponent !== "button",
      )
    )
      throw Error("popconfirm: invalid action buttons");
    confirm = ok[0];
    if (!confirm) throw Error("popconfirm: missing confirm button");
    action = actions.get(confirm);
    if (!action) {
      action = makeAction(confirm);
      actions.set(confirm, action);
    }
    const events = new AbortController();
    listeners = events;
    for (const button of buttons)
      button.addEventListener(
        "click",
        (event) => {
          if (
            !current() ||
            !acceptsTriggerClick(button, event) ||
            (button === confirm ? config.confirmOverride : config.cancelOverride)
          )
            return;
          const data = domSnapshot(button, event);
          try {
            let result: Promise<void> | undefined;
            options.transaction(() => {
              if (button === confirm) {
                if (!action) throw Error("popconfirm: missing confirmation action");
                result = action.click(data);
              } else {
                options.setOpen(false);
                if (config.onCancel)
                  context.events.emit(root, "popconfirm.cancel", config.onCancel, data);
              }
            });
            result?.catch(report);
          } catch (error) {
            report(error);
          }
        },
        { signal: events.signal },
      );
    if (!config.loadingOverride && action.snapshot().loading) options.setLoading(confirm, true);
  };
  document.addEventListener("antgo:theme-change", theme, { signal: options.signal });
  return {
    bind,
    allowTrigger: () => !config.disabled,
    snapshot: (): JSONValue =>
      action?.snapshot() ?? { clicked: false, loading: false, pending: false },
    restore(raw: unknown): void {
      const state = saved(raw);
      if (action) action.restore(state);
    },
    dispose(): void {
      listeners?.abort();
      variables?.();
      action?.dispose();
      popup = undefined;
      confirm = undefined;
    },
  };
}
