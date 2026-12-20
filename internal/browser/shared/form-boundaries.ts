import { logicalContains, logicalParent, queryLogical } from "./logical-tree";

// Form's unstyled fields use inert markers rather than layout wrappers.
export type Boundary = { start: HTMLElement; end: HTMLElement };
export function itemBoundary(item: HTMLElement): Boundary {
  if (item.dataset.antgoFormNoStyle !== "true") return { start: item, end: item };
  return markerBoundary(item, "item");
}
export function listBoundary(list: HTMLElement): Boundary {
  return markerBoundary(list, "list");
}
function markerBoundary(start: HTMLElement, kind: "item" | "list"): Boundary {
  if (!(start instanceof HTMLTemplateElement)) throw Error("form: invalid field boundary marker");
  const attribute = kind === "item" ? "data-antgo-form-item-end" : "data-antgo-form-list-end";
  const end = [...(start.parentNode?.querySelectorAll<HTMLElement>(`[${attribute}]`) ?? [])].find(
    (node) => node.getAttribute(attribute) === start.id,
  );
  if (!end || end.parentNode !== start.parentNode)
    throw Error(
      kind === "item" ? "form: missing NoStyle end marker" : "form: missing List end marker",
    );
  const boundary = { start, end };
  const stack: string[] = [];
  for (const node of boundaryNodes(boundary))
    if (node instanceof HTMLElement) {
      if (node.dataset.antgoFormNoStyle === "true") stack.push(`item:${node.id}`);
      if (node.hasAttribute("data-antgo-form-list")) stack.push(`list:${node.id}`);
      if (node.dataset.antgoFormItemEnd && stack.pop() !== `item:${node.dataset.antgoFormItemEnd}`)
        throw Error("form: crossing NoStyle boundaries");
      if (node.dataset.antgoFormListEnd && stack.pop() !== `list:${node.dataset.antgoFormListEnd}`)
        throw Error("form: crossing List boundaries");
    }
  if (stack.length) throw Error("form: unclosed field boundaries");
  return boundary;
}
export function boundaryNodes(boundary: Boundary): Node[] {
  const nodes: Node[] = [];
  for (let node: Node | null = boundary.start; node; node = node.nextSibling) {
    nodes.push(node);
    if (node === boundary.end) return nodes;
  }
  throw new Error("form: invalid field boundary order");
}
export function boundaryContains(boundary: Boundary, node: Node): boolean {
  return boundaryNodes(boundary).some((root) => root === node || root.contains(node));
}
export function fieldItem(control: HTMLElement): HTMLElement {
  const form = nearestForm(control);
  const id = control.dataset.antgoFieldItem;
  const tree = control.getRootNode();
  const local =
    id && (tree instanceof Document || tree instanceof DocumentFragment)
      ? tree.getElementById(id)
      : null;
  // A projected field may live in a separate portal or an unattached subtree.
  const item =
    form && local?.hasAttribute("data-antgo-form-item") && nearestForm(local) === form
      ? local
      : form && formElements(form, "[data-antgo-form-item]").find((node) => node.id === id);
  if (
    !item ||
    form?.id !== control.dataset.antgoForm ||
    !boundaryContains(itemBoundary(item), control)
  )
    throw new Error("form: missing field owner");
  return item;
}

const formSelector =
  '[data-antgo-component="form"]:not([data-antgo-form-provider]):not([data-antgo-form-items]):not([data-antgo-item-content]):not([data-antgo-form-watch])';

export function isFormRoot(node: Node): node is HTMLElement {
  return node instanceof HTMLElement && node.matches(formSelector);
}

export function formBoundary(root: HTMLElement): Boundary {
  if (!isFormRoot(root)) throw Error("form: invalid controller root");
  if (root.dataset.antgoFormTransparent !== "true") {
    if (root instanceof HTMLTemplateElement) throw Error("form: missing transparent boundary");
    return { start: root, end: root };
  }
  if (!(root instanceof HTMLTemplateElement) || !root.id || !root.parentNode)
    throw Error("form: invalid transparent boundary");
  const ends = [...root.parentNode.childNodes].filter(
    (node): node is HTMLTemplateElement =>
      node instanceof HTMLTemplateElement && node.dataset.antgoFormEnd === root.id,
  );
  if (ends.length !== 1) throw Error("form: missing or duplicate transparent end marker");
  const end = ends[0];
  if (!end) throw Error("form: missing transparent end marker");
  const boundary = { start: root, end };
  boundaryNodes(boundary);
  return boundary;
}

function precedingForm(node: Node): HTMLElement | undefined {
  const closed: string[] = [];
  for (let sibling = node.previousSibling; sibling; sibling = sibling.previousSibling) {
    if (!(sibling instanceof HTMLTemplateElement)) continue;
    if (sibling.dataset.antgoFormEnd) closed.push(sibling.dataset.antgoFormEnd);
    if (isFormRoot(sibling) && sibling.dataset.antgoFormTransparent === "true") {
      if (closed.length) {
        if (closed.pop() !== sibling.id) throw Error("form: crossing transparent boundaries");
      } else {
        const boundary = formBoundary(sibling);
        if (!boundaryContains(boundary, node)) throw Error("form: invalid transparent owner");
        return sibling;
      }
    }
  }
  if (closed.length) throw Error("form: unclosed transparent boundary");
  return undefined;
}

// Region validation supplies its real insertion parent for a detached fragment.
// Portal links remain authoritative over the physical popup container.
export function nearestForm(
  node: Node,
  parent: (node: Node) => ParentNode | null = logicalParent,
): HTMLElement | undefined {
  const seen = new Set<Node>();
  let current: Node | null = node;
  while (current) {
    if (seen.has(current)) throw Error("form: ownership cycle");
    seen.add(current);
    if (isFormRoot(current)) return current;
    const next = parent(current);
    if (logicalParent(current) === current.parentNode) {
      const owner = precedingForm(current);
      if (owner) return owner;
    }
    current = next;
  }
  return undefined;
}

export function formContains(root: HTMLElement, node: Node): boolean {
  const boundary = formBoundary(root);
  return boundary.start === boundary.end
    ? logicalContains(root, node)
    : boundaryNodes(boundary).some((child) => logicalContains(child, node));
}

export function formElements<T extends HTMLElement = HTMLElement>(
  root: HTMLElement,
  selector: string,
): T[] {
  const boundary = formBoundary(root);
  const found = new Set<T>();
  if (boundary.start === boundary.end) {
    for (const node of queryLogical<T>(root, selector)) found.add(node);
  } else {
    for (const child of boundaryNodes(boundary)) {
      if (!(child instanceof HTMLElement) || child === root || child === boundary.end) continue;
      if (child.matches(selector)) found.add(child as T);
      for (const node of queryLogical<T>(child, selector)) found.add(node);
    }
  }
  return [...found].filter((node) => nearestForm(node) === root);
}

export function fragmentForm(node: HTMLElement, id: string, attached: boolean): HTMLElement {
  let owner = nearestForm(node);
  if (!owner && !attached) {
    const existing = document.getElementById(id);
    if (existing && isFormRoot(existing)) owner = existing;
  }
  if (!owner || owner.id !== id || (attached && !formContains(owner, node)))
    throw Error("form: fragment belongs to another Form");
  return owner;
}
