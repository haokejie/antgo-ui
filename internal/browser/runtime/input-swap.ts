import { logicalParent } from "../shared/logical-tree";

type AtomicParent = ParentNode & { moveBefore(node: Node, child: Node | null): void };

function canMove(parent: ParentNode): parent is AtomicParent {
  return "moveBefore" in parent && typeof parent.moveBefore === "function";
}

function openPath(
  input: HTMLElement,
  tree: ParentNode,
  owner?: HTMLElement,
  form?: string,
): boolean {
  for (let node: Node | null = input; node !== tree; node = node.parentNode) {
    if (!node || logicalParent(node) !== node.parentNode) return false;
    if (node === input || node === owner || !(node instanceof HTMLElement)) continue;
    if (node.matches("form,[data-antgo-region],[data-antgo-content-owner]")) return false;
    // Go element wrappers and Table's Spin do not own the Input controller.
    const component = node.dataset.antgoComponent;
    if (
      form &&
      component === "grid" &&
      (node.dataset.antgoFormControlOwner === form || node.dataset.antgoFormRowOwner === form)
    )
      continue;
    if (component && component !== "element" && !(owner && component === "spin")) return false;
  }
  return true;
}

function textControl(node: HTMLElement): HTMLInputElement | HTMLTextAreaElement | undefined {
  const controls =
    node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement
      ? [node]
      : node.querySelectorAll("input,textarea");
  const control = controls.length === 1 ? controls[0] : undefined;
  if (
    control instanceof HTMLTextAreaElement ||
    (control instanceof HTMLInputElement && control.type === "text")
  )
    return control;
}

export function nativeInputDeclaration(node: HTMLElement): Element | undefined {
  if (node.dataset.antgoComponent !== "input" || !node.dataset.antgoStateKey) return;
  if (node.hasAttribute("data-antgo-otp-auto-focus")) return;
  if (node.querySelector("[data-antgo-component],[data-antgo-content-owner],[data-antgo-region]"))
    return;
  const control = textControl(node);
  if (!control || control.hasAttribute("form")) return;
  const declaration = node.cloneNode(true) as Element;
  declaration.removeAttribute("data-antgo-instance");
  if (node.hasAttribute("data-antgo-field-control")) {
    const field = declaration.matches("input,textarea")
      ? declaration
      : declaration.querySelector("input,textarea");
    field?.removeAttribute("value");
    if (field?.tagName === "TEXTAREA") field.replaceChildren();
    const props = declaration.getAttribute("data-antgo-props");
    if (props) {
      const { value: _, ...staticProps } = JSON.parse(props);
      declaration.setAttribute("data-antgo-props", JSON.stringify(staticProps));
    }
  }
  return declaration;
}

export type InputSwap = {
  retained: ReadonlySet<HTMLElement>;
  commit(): void;
  rollback(): void;
};

// Atomic moves keep the real input connected while its renderer replaces the
// surrounding markup. Ordinary insertion would end native composition.
export function prepareInputSwap(
  target: HTMLElement,
  content: DocumentFragment,
  declarationOf: (input: HTMLElement) => Element | undefined,
  owners?: { previous: HTMLElement; next: HTMLElement },
  fields = false,
): InputSwap | undefined {
  if (!canMove(target) || !target.isConnected) return;
  const staging = target.ownerDocument.createElement("div");
  if (!canMove(staging)) return;
  const pairs: {
    current: HTMLElement;
    incoming: HTMLElement;
    before: Comment;
    after: Comment;
  }[] = [];
  for (const incoming of content.querySelectorAll<HTMLElement>('[data-antgo-component="input"]')) {
    const current = target.ownerDocument.getElementById(incoming.id);
    const form = fields ? incoming.dataset.antgoForm : undefined;
    if (
      !(current instanceof HTMLElement) ||
      (!fields &&
        (textControl(current)?.form ||
          current.hasAttribute("data-antgo-status-owner") ||
          current.hasAttribute("data-antgo-field-control"))) ||
      current.parentNode === target ||
      !target.contains(current) ||
      !incoming.parentElement ||
      (form && current.dataset.antgoForm !== form) ||
      !openPath(current, target, owners?.previous, form) ||
      !openPath(incoming, content, owners?.next, form) ||
      (owners && (!owners.previous.contains(current) || !owners.next.contains(incoming)))
    )
      continue;
    const previous = declarationOf(current);
    if (!previous?.isEqualNode(nativeInputDeclaration(incoming) ?? null)) continue;
    pairs.push({
      current,
      incoming,
      before: target.ownerDocument.createComment(""),
      after: target.ownerDocument.createComment(""),
    });
  }
  if (!pairs.length) return;
  const previousChildren = [...target.childNodes];
  const retained = new Set(pairs.map(({ current }) => current));
  let changed = false;
  const place = (children: Node[], side: "before" | "after") => {
    if (staging.parentNode !== target) target.append(staging);
    for (const { current } of pairs) {
      if (current.isConnected) staging.moveBefore(current, null);
      else staging.append(current);
    }
    for (const child of [...target.childNodes]) if (child !== staging) target.removeChild(child);
    target.append(...children);
    for (const pair of pairs) {
      const anchor = pair[side];
      const parent = anchor.parentElement;
      if (!parent || !canMove(parent)) throw Error("antgo: retained Input placement missing");
      parent.moveBefore(pair.current, anchor);
      anchor.remove();
    }
    staging.remove();
  };
  return {
    retained,
    commit() {
      for (const { current, incoming, before, after } of pairs) {
        current.before(before);
        incoming.replaceWith(after);
      }
      changed = true;
      place([...content.childNodes], "after");
    },
    rollback() {
      if (!changed) return;
      place(previousChildren, "before");
      changed = false;
    },
  };
}
