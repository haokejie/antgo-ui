const shadows = new Map<ShadowRoot, () => void>();

export function findDOMID(id: string): HTMLElement | null {
  let result = document.getElementById(id);
  for (const root of shadows.keys()) {
    if (!root.host.isConnected) continue;
    const match = root.getElementById(id);
    if (!match) continue;
    if (result && result !== match) throw Error(`antgo: duplicate DOM ID ${id}`);
    if (match instanceof HTMLElement) result = match;
  }
  return result;
}

export function findPopupHost(selector: string, owner: HTMLElement): Element | null {
  const tree = owner.getRootNode();
  if (tree instanceof ShadowRoot) {
    const local = tree.querySelector(selector);
    if (local) return local;
  }
  const found = document.querySelector(selector);
  if (found) return found;
  for (const root of shadows.keys()) {
    if (root === tree || !root.host.isConnected) continue;
    const found = root.querySelector(selector);
    if (found) return found;
  }
  return null;
}

export function focusedElement(doc: Document = document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

// A mounted shadow tree shares the page's trusted styles and CSP nonce.
export function manageShadow(tree: ShadowRoot): () => void {
  if (shadows.has(tree)) return () => {};
  const copies = new Map<HTMLElement, HTMLElement>();
  const sync = () => {
    const current = new Set(
      document.head.querySelectorAll<HTMLElement>('link[rel="stylesheet"],style[id]'),
    );
    for (const [source, copy] of copies) {
      if (current.has(source)) continue;
      copy.remove();
      copies.delete(source);
    }
    let reference: ChildNode | null = tree.firstChild;
    for (const source of current) {
      let copy = copies.get(source);
      if (!copy) {
        copy = source.cloneNode(true) as HTMLElement;
        copy.removeAttribute("id");
        copy.nonce = source.nonce;
        copies.set(source, copy);
      } else if (copy instanceof HTMLStyleElement && copy.textContent !== source.textContent)
        copy.textContent = source.textContent;
      if (reference !== copy) tree.insertBefore(copy, reference);
      reference = copy.nextSibling;
    }
  };
  const observer = new MutationObserver(sync);
  const dispose = () => {
    observer.disconnect();
    shadows.delete(tree);
    for (const copy of copies.values()) copy.remove();
    copies.clear();
  };
  try {
    sync();
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    shadows.set(tree, dispose);
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}

export function releaseShadow(tree: ShadowRoot) {
  shadows.get(tree)?.();
}
