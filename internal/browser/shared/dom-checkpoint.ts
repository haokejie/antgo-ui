// Transaction-local browser state, separate from business models. Rollback reuses
// original nodes and restores native caller fields; it never clones a value store.
type Selection = { start: number; end: number; direction: "forward" | "backward" | "none" | null };
type Field =
  | {
      kind: "input";
      node: HTMLInputElement;
      value: string | undefined;
      checked: boolean;
      indeterminate: boolean;
      selection: Selection | null;
    }
  | { kind: "textarea"; node: HTMLTextAreaElement; value: string; selection: Selection | null }
  | { kind: "option"; node: HTMLOptionElement; selected: boolean };
function selection(node: HTMLInputElement | HTMLTextAreaElement): Selection | null {
  if (node.selectionStart === null || node.selectionEnd === null) return null;
  return { start: node.selectionStart, end: node.selectionEnd, direction: node.selectionDirection };
}
export function checkpointDOM(tree: ParentNode, afterFields?: () => void): () => void {
  const saved: {
    node: Node;
    children: Node[];
    text: string | null;
    attributes:
      | { name: string; namespace: string | null; localName: string; value: string }[]
      | undefined;
    scroll: [number, number] | undefined;
    nonce: string | undefined;
  }[] = [];
  const fields: Field[] = [],
    radioScopes = new Set<ParentNode>();
  const visit = (node: Node): void => {
    saved.push({
      node,
      children: [...node.childNodes],
      text: node.nodeValue,
      attributes:
        node instanceof Element
          ? [...node.attributes].map((a) => ({
              name: a.name,
              namespace: a.namespaceURI,
              localName: a.localName,
              value: a.value,
            }))
          : undefined,
      scroll: node instanceof Element ? [node.scrollLeft, node.scrollTop] : undefined,
      nonce: node instanceof HTMLElement ? node.nonce : undefined,
    });
    if (node instanceof HTMLInputElement) {
      fields.push({
        kind: "input",
        node,
        value: node.type === "file" ? undefined : node.value,
        checked: node.checked,
        indeterminate: node.indeterminate,
        selection: selection(node),
      });
      if (node.type === "radio") {
        const scope = node.getRootNode();
        if (
          scope instanceof Document ||
          scope instanceof DocumentFragment ||
          scope instanceof Element
        )
          radioScopes.add(scope);
      }
    } else if (node instanceof HTMLTextAreaElement)
      fields.push({ kind: "textarea", node, value: node.value, selection: selection(node) });
    else if (node instanceof HTMLOptionElement)
      fields.push({ kind: "option", node, selected: node.selected });
    for (const child of node.childNodes) visit(child);
    if (node instanceof HTMLTemplateElement) visit(node.content);
  };
  visit(tree);
  // Native radio insertion/checking can change peers outside the caller subtree.
  // The registered Radio tracker checkpoint still runs last at the runtime boundary.
  const peers = new Map<HTMLInputElement, boolean>();
  for (const scope of radioScopes)
    for (const node of scope.querySelectorAll<HTMLInputElement>("input"))
      if (node.type === "radio") peers.set(node, node.checked);
  return () => {
    const errors: unknown[] = [];
    const attempt = (work: () => void) => {
      try {
        work();
      } catch (error) {
        errors.push(error);
      }
    };
    for (const state of saved)
      attempt(() => {
        const original = new Set(state.children);
        for (const child of [...state.node.childNodes])
          if (!original.has(child)) state.node.removeChild(child);
        for (let i = 0; i < state.children.length; i++) {
          const child = state.children[i];
          if (child && state.node.childNodes[i] !== child)
            state.node.insertBefore(child, state.node.childNodes[i] ?? null);
        }
        if (state.node.nodeValue !== state.text) state.node.nodeValue = state.text;
        const node = state.node;
        if (node instanceof Element && state.attributes) {
          for (const a of [...node.attributes])
            if (
              !state.attributes.some(
                (old) => old.namespace === a.namespaceURI && old.localName === a.localName,
              )
            )
              node.removeAttributeNode(a);
          for (const a of state.attributes) {
            if (
              a.namespace === null &&
              a.localName === "nonce" &&
              node instanceof HTMLElement &&
              state.nonce !== undefined
            ) {
              if (!node.hasAttribute(a.name) || node.nonce !== state.nonce)
                node.setAttribute(a.name, state.nonce);
            } else {
              const current = node.getAttributeNodeNS(a.namespace, a.localName);
              if (current?.name !== a.name || current.value !== a.value) {
                if (current && current.name !== a.name) node.removeAttributeNode(current);
                node.setAttributeNS(a.namespace, a.name, a.value);
              }
            }
          }
        }
      });
    for (const field of fields)
      attempt(() => {
        if (field.kind === "option") {
          if (field.node.selected !== field.selected) field.node.selected = field.selected;
          return;
        }
        // File bytes and FileList ownership belong to the upload control, not this checkpoint.
        if (field.value !== undefined && field.node.value !== field.value)
          field.node.value = field.value;
        if (field.kind === "input") {
          if (field.node.checked !== field.checked) field.node.checked = field.checked;
          if (field.node.indeterminate !== field.indeterminate)
            field.node.indeterminate = field.indeterminate;
        }
        if (field.selection)
          field.node.setSelectionRange(
            field.selection.start,
            field.selection.end,
            field.selection.direction ?? "none",
          );
      });
    for (const [node, checked] of peers)
      attempt(() => {
        if (node.checked !== checked) node.checked = checked;
      });
    if (afterFields) attempt(afterFields);
    for (const state of saved)
      if (state.scroll && state.node instanceof Element) {
        const node = state.node,
          scroll = state.scroll;
        attempt(() => {
          node.scrollLeft = scroll[0];
          node.scrollTop = scroll[1];
        });
      }
    if (errors.length) throw new AggregateError(errors, "antgo: caller DOM rollback failed");
  };
}
