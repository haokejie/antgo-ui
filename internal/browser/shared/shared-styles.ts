import { quote } from "./semantic-styles";

// A single replacement pass keeps inserted class names literal, including $ and markers.
export function prefixCSS(rules: string, prefix: string, icon: string, ant?: string): string {
  return rules.replace(/__PREFIX__|__ICON__|__ANT__/g, (marker) => {
    if (marker === "__PREFIX__") return quote(prefix);
    if (marker === "__ICON__") return quote(icon);
    if (ant === undefined) throw Error("style: missing Ant prefix");
    return quote(ant);
  });
}

const shared = new Map<string, { node: HTMLStyleElement; owners: Set<HTMLElement> }>();
let retiring: Set<string> | undefined;

// A Region destroys the old owners before mounting their replacements. Keep
// a sheet available during that synchronous swap, including a rollback.
export function beginStyleTransfer(): () => void {
  if (retiring) return () => {};
  const pending = new Set<string>();
  retiring = pending;
  return () => {
    retiring = undefined;
    for (const id of pending) releaseUnused(id);
  };
}

function releaseUnused(id: string) {
  const entry = shared.get(id);
  if (!entry || entry.owners.size) return;
  if (retiring) {
    retiring.add(id);
    return;
  }
  shared.delete(id);
  entry.node.remove();
}

export function ownSharedStyle(root: HTMLElement, id: string, css: string): () => void {
  let entry = shared.get(id);
  if (!entry) {
    let node = document.getElementById(id);
    if (
      node &&
      (!(node instanceof HTMLStyleElement) ||
        node.dataset.antgoSharedStyle !== id ||
        node.textContent !== css)
    )
      throw Error("style: conflicting shared stylesheet");
    let created: HTMLStyleElement | undefined;
    try {
      if (!node) {
        created = document.createElement("style");
        node = created;
        created.id = id;
        created.dataset.antgoSharedStyle = id;
        created.nonce = document.getElementById("antgo-config")?.nonce ?? "";
        created.textContent = css;
        document.head.append(created);
      }
      if (!(node instanceof HTMLStyleElement) || !node.sheet || node.sheet.cssRules.length === 0)
        throw Error("style: shared stylesheet not ready");
    } catch (error) {
      if (created) {
        try {
          created.remove();
        } catch (cleanup) {
          throw new AggregateError(
            [error, cleanup],
            "style: shared stylesheet setup and cleanup failed",
          );
        }
      }
      throw error;
    }
    entry = { node, owners: new Set() };
    shared.set(id, entry);
  }
  if (
    !entry.node.isConnected ||
    entry.node.parentElement !== document.head ||
    entry.node.textContent !== css ||
    entry.node.dataset.antgoSharedStyle !== id ||
    !entry.node.sheet
  )
    throw Error("style: invalid cached shared stylesheet");
  if (entry.owners.has(root)) throw Error("style: duplicate shared style owner");
  entry.owners.add(root);
  return () => {
    if (entry?.owners.delete(root)) releaseUnused(id);
  };
}
