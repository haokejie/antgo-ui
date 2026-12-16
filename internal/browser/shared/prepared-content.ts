export function readRegionRevision(node: HTMLElement): number {
  const value = Number(node.dataset.antgoRevision);
  if (!node.id || node.dataset.antgoRegion !== node.id || !Number.isSafeInteger(value) || value < 1)
    throw Error("antgo: invalid Region DOM metadata");
  return value;
}
// Same admission for server fragments and explicitly prepared finite content.
export function validatePreparedContent(tree: ParentNode): Map<string, HTMLElement> {
  if (tree.querySelector('script,style,link[rel="stylesheet"]'))
    throw Error("antgo: fragments must not contain executable scripts or unmanaged styles");
  const ids = new Map<string, HTMLElement>();
  for (const node of tree.querySelectorAll<HTMLElement>("*")) {
    for (const attribute of node.attributes)
      if (
        attribute.name.toLowerCase().startsWith("on") ||
        attribute.name.toLowerCase() === "srcdoc"
      )
        throw Error("antgo: inline script attributes are forbidden in fragments");
    if (node.id) {
      if (ids.has(node.id)) throw Error("antgo: duplicate fragment ID");
      ids.set(node.id, node);
    }
    if (node.hasAttribute("data-antgo-region") && readRegionRevision(node) !== 1)
      throw Error("antgo: nested Region must have an initial revision");
  }
  return ids;
}
