import {
  type FormConfig,
  type FormUpdate,
  type JSONValue,
  parseFormUpdate,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { at, namePath } from "../../internal/browser/shared/binding";
import { formElements } from "../../internal/browser/shared/form-boundaries";
import { equalJSON } from "../../internal/browser/shared/json";

export function readUpdates(root: HTMLElement, context: ComponentContext, form: FormConfig) {
  const result = new Map<HTMLElement, FormUpdate>();
  for (const marker of formElements(root, "[data-antgo-form-update]")) {
    const descriptor = parseFormUpdate(JSON.parse(marker.dataset.antgoFormUpdate ?? ""));
    const { binding, region, dependencies } = descriptor;
    if (
      !(marker instanceof HTMLTemplateElement) ||
      !region ||
      marker.nextElementSibling?.id !== region ||
      marker.nextElementSibling.getAttribute("data-antgo-region") !== region ||
      binding.kind !== "query" ||
      !binding.path ||
      !binding.schema ||
      binding.commands.length ||
      binding.targets?.length !== 1 ||
      binding.targets[0] !== region
    )
      throw Error("form: invalid update renderer");
    context.models.validate(form.model, descriptor.initial);
    for (const path of dependencies) {
      if (!namePath(path).length) throw Error("form: empty update dependency");
      context.models.source({ model: form.model, path });
    }
    result.set(marker, descriptor);
  }
  return result;
}

type UpdateState = { previous: JSONValue; latest: JSONValue; region: string; attempt: number };

// Each Item has its own query channel. A fast second edit compares against
// the last completed snapshot, so cancelling the first query cannot hide a
// dependency change that still needs to be rendered.
export function updateItems(root: HTMLElement, context: ComponentContext, signal: AbortSignal) {
  const states = new Map<HTMLElement, UpdateState>();
  const cancel = (state: UpdateState) => {
    state.attempt++;
    context.events.cancel(root, "form.update", state.region);
  };
  signal.addEventListener(
    "abort",
    () => {
      for (const state of states.values()) cancel(state);
      states.clear();
    },
    { once: true },
  );
  return (
    form: FormConfig,
    items: Map<HTMLElement, FormUpdate>,
    registered: () => { id: string; name: JSONValue[] }[],
  ) => {
    for (const [marker, state] of states)
      if (!items.has(marker)) {
        cancel(state);
        states.delete(marker);
      }
    const current = context.models.get(form.model);
    for (const [marker, config] of items) {
      const { initial, region, dependencies, binding } = config;
      const state = states.get(marker) ?? {
        previous: initial,
        latest: initial,
        region,
        attempt: 0,
      };
      states.set(marker, state);
      if (equalJSON(current, state.latest)) continue;
      state.latest = current;
      const previous = state.previous;
      const changed = dependencies.length
        ? dependencies.some(
            (path) =>
              !equalJSON(
                at(form.codec, previous, namePath(path)).value,
                at(form.codec, current, namePath(path)).value,
              ),
          )
        : !equalJSON(previous, current);
      if (!changed) {
        cancel(state);
        state.previous = current;
        continue;
      }
      const attempt = ++state.attempt;
      const active = () => !signal.aborted && marker.isConnected && state.attempt === attempt;
      queueMicrotask(() => {
        if (!active()) return;
        context.events
          .request(
            root,
            "form.update",
            binding,
            { previous, current, registered: registered() },
            active,
            region,
            region,
          )
          .then(() => {
            if (active()) state.previous = current;
          })
          .catch((error) => {
            if (active()) context.report(error);
          });
      });
    }
  };
}
