// Preserve actual cell controls when their position has not changed.
export function orderChildren(parent: ParentNode & Node, children: readonly Node[]): void {
  for (let index = 0; index < children.length; index++) {
    const child = children[index];
    if (child && parent.childNodes[index] !== child)
      parent.insertBefore(child, parent.childNodes[index] ?? null);
  }
  const wanted = new Set(children);
  for (const child of [...parent.childNodes]) if (!wanted.has(child)) parent.removeChild(child);
}
