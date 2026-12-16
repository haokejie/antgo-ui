import type { AsyncContent } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";

export function validateAsyncContent(source: AsyncContent | undefined) {
  if (
    source &&
    (!source.slot ||
      source.binding.kind !== "query" ||
      !source.binding.targets?.includes(source.slot))
  )
    throw Error("content: invalid asynchronous slot");
}

// Region revisions track stale responses across replacements. A fresh element
// can start above revision one, while an empty response is still a loaded slot.
const loadedSlots = new WeakSet<HTMLElement>();

export function createAsyncContent(
  root: HTMLElement,
  context: ComponentContext,
  signal: AbortSignal,
) {
  let intent: { source: AsyncContent; slot: HTMLElement } | undefined;
  const event = "content.load";
  return (source: AsyncContent | undefined, container: ParentNode | undefined) => {
    const slot = source
      ? container?.querySelector<HTMLElement>(
          `[data-antgo-region][id="${CSS.escape(source.slot)}"]`,
        )
      : undefined;
    if (intent?.source === source && intent?.slot === slot) return;
    const previous = intent;
    const next = source && slot ? { source, slot } : undefined;
    intent = next;
    context.events.onRollback(() => {
      if (intent === next) intent = previous;
    });
    context.events.afterCommit(() => {
      if (signal.aborted || intent !== next) return;
      if (previous) {
        context.events.cancel(root, event);
        previous.slot.removeAttribute("aria-busy");
      }
      if (!next?.slot.isConnected || loadedSlots.has(next.slot) || next.slot.hasChildNodes())
        return;
      next.slot.setAttribute("aria-busy", "true");
      const current = () => intent === next && !signal.aborted && next.slot.isConnected;
      next.slot.removeAttribute("data-antgo-content-load-error");
      void context.events
        .request(root, event, next.source.binding, {}, current, undefined, undefined, () => {
          loadedSlots.add(next.slot);
        })
        .catch((error: unknown) => {
          if (current() && !(error instanceof DOMException && error.name === "AbortError")) {
            next.slot.setAttribute("data-antgo-content-load-error", "");
            context.report(error);
          }
        })
        .finally(() => {
          if (current()) next.slot.removeAttribute("aria-busy");
        });
    });
  };
}
