// Portals keep their logical owner while their DOM is hosted elsewhere.
// Only runtime code can register links; untrusted HTML attributes are not authority.
const portals = new Map<HTMLElement, HTMLElement>();
export function linkPortal(portal: HTMLElement, owner: HTMLElement): () => void {
  if (
    portals.has(portal) ||
    portal === owner ||
    logicalContains(portal, owner) ||
    portal.ownerDocument !== owner.ownerDocument
  )
    throw Error("portal: invalid ownership link");
  portals.set(portal, owner);
  return () => {
    if (portals.get(portal) === owner) portals.delete(portal);
  };
}
export function logicalParent(node: Node): ParentNode | null {
  return node instanceof HTMLElement ? (portals.get(node) ?? node.parentNode) : node.parentNode;
}
export function logicalContains(tree: Node, node: Node): boolean {
  let current: Node | null = node;
  const seen = new Set<Node>();
  while (current) {
    if (current === tree) return true;
    if (seen.has(current)) throw Error("portal: ownership cycle");
    seen.add(current);
    current = logicalParent(current);
  }
  return false;
}
export function closestLogical<T extends HTMLElement>(node: Node, selector: string): T | null {
  let current: Node | null = node;
  const seen = new Set<Node>();
  while (current) {
    if (current instanceof HTMLElement && current.matches(selector)) return current as T;
    if (seen.has(current)) throw Error("portal: ownership cycle");
    seen.add(current);
    current = logicalParent(current);
  }
  return null;
}
export function queryLogical<T extends HTMLElement>(tree: ParentNode, selector: string): T[] {
  if (!portals.size) return Array.from(tree.querySelectorAll<T>(selector));
  const out = new Set<T>(
    [...tree.querySelectorAll<T>(selector)].filter((node) => logicalContains(tree, node)),
  );
  for (const portal of portals.keys())
    if (logicalContains(tree, portal) && !tree.contains(portal)) {
      if (portal.matches(selector)) out.add(portal as T);
      for (const n of portal.querySelectorAll<T>(selector))
        if (logicalContains(tree, n)) out.add(n);
    }
  return [...out];
}

// Include comment consumers as well as elements, without crossing a nested
// portal's independent logical ownership boundary.
export function walkLogical(tree: Node): Node[] {
  const out = new Set<Node>();
  const visit = (root: Node) => {
    if (logicalContains(tree, root)) out.add(root);
    const document = root instanceof Document ? root : root.ownerDocument;
    const walker = document?.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT,
    );
    if (!walker) return;
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (logicalContains(tree, node)) out.add(node);
  };
  visit(tree);
  for (const portal of portals.keys())
    if (logicalContains(tree, portal) && !tree.contains(portal)) visit(portal);
  return [...out];
}
