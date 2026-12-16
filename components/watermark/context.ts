import { logicalParent } from "../../internal/browser/shared/logical-tree";

type Context = { add: (panel: HTMLElement) => void; remove: (panel: HTMLElement) => void };
const providers = new WeakMap<HTMLElement, Context>();
export function provide(root: HTMLElement, context: Context): () => void {
  if (providers.has(root)) throw Error("watermark: duplicate provider");
  providers.set(root, context);
  return () => {
    if (providers.get(root) === context) providers.delete(root);
  };
}

// Modal and Drawer call this for their real content panel, using their logical owner.
export function attachPanel(panel: HTMLElement, logicalOwner: HTMLElement): () => void {
  if (panel.ownerDocument !== logicalOwner.ownerDocument)
    throw Error("watermark: panel requires the owner's document");
  const seen = new Set<Node>();
  for (let node: Node | null = logicalOwner; node; node = logicalParent(node)) {
    if (seen.has(node)) throw Error("watermark: logical owner cycle");
    seen.add(node);
    if (!(node instanceof HTMLElement)) continue;
    const provider = providers.get(node);
    if (!provider) continue;
    provider.add(panel);
    return () => provider.remove(panel);
  }
  return () => {};
}
