import { type JSONValue, parseListyScrollControl } from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { scrollArgument } from "./logic";
import type { ScrollConfig } from "./native_gen.mjs";

type Handle = {
  scrollTo: (config: ScrollConfig | undefined) => void;
  checkpoint: () => () => void;
};
type Entry = { root: HTMLElement; handle: Handle };
const owners = new WeakMap<HTMLElement, Entry>();
export function registerListyScroll(root: HTMLElement, handle: Handle) {
  if (!root.id || root.dataset.antgoComponent !== "listy" || owners.has(root))
    throw Error("listy: invalid or duplicate scroll owner");
  const entry = { root, handle };
  owners.set(root, entry);
  return () => {
    if (owners.get(root) === entry) owners.delete(root);
  };
}
export function prepareListyScroll(root: HTMLElement, data: JSONValue): PreparedChange {
  if (root.dataset.antgoComponent !== "listy") throw Error("listy: Ref target is not a Listy");
  const parsed = parseListyScrollControl(data),
    config = scrollArgument(parsed.config) as ScrollConfig | undefined;
  let committed: Entry | undefined, undo: (() => void) | undefined;
  return {
    commit: () => {
      const entry = owners.get(root);
      if (!entry) throw Error("listy: Ref is not mounted");
      committed = entry;
      undo = entry.handle.checkpoint();
      entry.handle.scrollTo(config);
    },
    rollback: () => {
      if (committed && owners.get(root) === committed) undo?.();
    },
  };
}
