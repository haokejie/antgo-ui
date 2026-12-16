// Go children expose their real rendered root. No wrapper, HTML parsing, or
// mutation observer is needed to discover that root at a runtime mount boundary.
export function childHost(root: HTMLElement, single: boolean): HTMLElement | null {
  const boundary = root.dataset.antgoBorderbeamBoundary;
  if (!boundary || !/^[a-f0-9]{64}$/.test(boundary))
    throw Error("borderbeam: invalid child boundary");
  let node = root.previousSibling;
  if (!(node instanceof Comment) || node.data !== `antgo-borderbeam:${boundary}:end`)
    throw Error("borderbeam: missing child end boundary");
  let host: HTMLElement | null = null,
    eligible = single;
  for (node = node.previousSibling; node; node = node.previousSibling) {
    if (node instanceof Comment && node.data === `antgo-borderbeam:${boundary}:start`)
      return eligible ? host : null;
    if (node instanceof Comment || node instanceof HTMLTemplateElement) continue;
    if (node instanceof Text && !node.data.trim()) continue;
    if (node instanceof HTMLElement && !host) host = node;
    else eligible = false;
  }
  throw Error("borderbeam: missing child start boundary");
}

export function hostIdentity(host: HTMLElement | null): string | null {
  return host
    ? JSON.stringify([
        host.namespaceURI,
        host.localName,
        host.id,
        host.dataset.antgoComponent ?? null,
        host.dataset.antgoStateKey ?? null,
      ])
    : null;
}

export function borderInset(widths: readonly number[]): string {
  if (widths.length !== 4 || widths.some((width) => !Number.isFinite(width)))
    throw Error("borderbeam: invalid initial border widths");
  return widths.map((width) => `-${width}px`).join(" ");
}
