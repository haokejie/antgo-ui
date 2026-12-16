import { type JSONValue, parseFormWatch } from "../../internal/browser/generated/protocol";
import type { FormActions } from "../../internal/browser/runtime/events";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { validateQuery } from "../../internal/browser/shared/form-query";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";

function read(root: HTMLElement) {
  const config = parseFormWatch(JSON.parse(root.dataset.antgoFormWatch ?? ""));
  const scope = root.getRootNode() as ParentNode;
  const form = [
    ...scope.querySelectorAll<HTMLElement>("[data-antgo-component=form]"),
    ...document.querySelectorAll<HTMLElement>("[data-antgo-component=form]"),
  ].find((form) => form.id === config.read.form && !form.hasAttribute("data-antgo-form-watch"));
  if (!form) throw Error("form: watch target missing");
  validateQuery(config.read, form);
  if (config.onChange?.kind === "validation")
    throw Error("form: watch cannot use a validation endpoint");
  return config;
}
export function validateWatch(root: HTMLElement, _context: ComponentContext): void {
  read(root);
}
export const mountWatch: Mount = (root, context) =>
  lifecycle((owner) => {
    const config = read(root);
    let form: FormActions | undefined;
    let unsubscribe: (() => void) | undefined;
    let queued = false,
      initialized = false,
      previous: string | undefined;
    const update = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (owner.signal.aborted) return;
        if (!form) {
          root.textContent = config.placeholder;
          return;
        }
        try {
          const encoded = form.read(config.read, true, config.preserve);
          const logical = config.read.result.kind === "value" ? readComputed(encoded) : encoded;
          const key = JSON.stringify(logical);
          let text: string;
          if (logical === undefined) text = config.placeholder;
          else if (config.format === "json" || (logical !== null && typeof logical === "object"))
            text = JSON.stringify(logical);
          else text = String(logical);
          root.textContent = text;
          const changed = initialized && key !== previous;
          initialized = true;
          previous = key;
          if (changed && config.onChange)
            context.events.emit(root, "form.watch", config.onChange, encoded as JSONValue);
        } catch (error) {
          context.report(error);
        }
      });
    };
    owner.cleanup(
      context.events.observeForm(config.read.form, (next) => {
        unsubscribe?.();
        form = next;
        unsubscribe = next?.subscribe(update);
        update();
      }),
    );
    owner.cleanup(() => unsubscribe?.());
    return {
      update,
      snapshot: () => ({
        kind: "watch",
        config: JSON.parse(JSON.stringify(config)),
        initialized,
        previous: previous ?? null,
      }),
      restore: (saved) => {
        if (
          !isRecord(saved) ||
          saved.kind !== "watch" ||
          typeof saved.initialized !== "boolean" ||
          (saved.previous !== null && typeof saved.previous !== "string")
        )
          throw Error("form: invalid watch snapshot");
        if (equalJSON(saved.config, config)) {
          initialized = saved.initialized;
          previous = saved.previous === null ? undefined : saved.previous;
        }
        update();
      },
    };
  });
