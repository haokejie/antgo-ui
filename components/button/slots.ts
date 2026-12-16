import type { ButtonConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { readButtonParent } from "../../internal/browser/shared/button-parent";
import { componentPrefix } from "../../internal/browser/shared/configuration";

const skeletons = new WeakMap<HTMLElement, HTMLSpanElement>();
const fragments = new WeakMap<DocumentFragment, Node[]>();
const mounts = new WeakMap<HTMLElement, Set<HTMLElement>>();
function children(node: Node | null): Node[] {
  if (!node) return [];
  if (!(node instanceof DocumentFragment)) return [node];
  let values = fragments.get(node);
  if (!values) {
    values = [...node.childNodes];
    fragments.set(node, values);
  }
  return values;
}
function write(root: HTMLElement, nodes: Node[]) {
  if (
    root.childNodes.length === nodes.length &&
    nodes.every((node, index) => root.childNodes[index] === node)
  )
    return false;
  root.replaceChildren(...nodes);
  return true;
}
export function mountButtonParentSlots(root: HTMLElement, context: ComponentContext): void {
  const targets = mounts.get(root);
  mounts.delete(root);
  for (const target of targets ?? [])
    if (target.isConnected && target.querySelector("[data-antgo-component]"))
      context.mountOwned(target);
}

// Upload action Buttons have no loading transition. Their parent supplies real
// icon/content nodes; the Button keeps its own banks and icon-only declaration.
// Upload may switch between text and a real icon when it replaces
// an action. Keep the prepared content span detached while no text exists.
const contentSlots = new WeakMap<HTMLElement, HTMLSpanElement>();

export function applyButtonParentSlot(root: HTMLElement, config: ButtonConfig): boolean {
  const parent = readButtonParent(root);
  if (!parent?.slot) return false;
  if (
    parent.owner.dataset.antgoComponent !== "upload" ||
    !["remove", "download"].includes(root.dataset.antgoUploadControl ?? "") ||
    config.loading ||
    config.transientLoading ||
    root.dataset.antgoBtnLoadingVisible === "true"
  )
    throw Error("button: parent slots require a non-loading Upload action");
  const slot = parent.slot();
  if (
    typeof slot.hasIcon !== "boolean" ||
    typeof slot.hasContent !== "boolean" ||
    (slot.icon !== null && !(slot.icon instanceof Node)) ||
    (slot.content !== null && !(slot.content instanceof Node)) ||
    slot.hasIcon !== (slot.icon !== null) ||
    slot.hasContent !== (slot.content !== null)
  )
    throw Error("button: invalid parent slot");
  let boundary = [...root.children].find(
    (node) => node.getAttribute("data-antgo-part") === "button-content",
  );
  if (!(boundary instanceof HTMLSpanElement || boundary instanceof HTMLTemplateElement))
    throw Error("button: missing parent content boundary");
  const content = boundary instanceof HTMLSpanElement ? boundary : contentSlots.get(root);
  if (!content) throw Error("button: missing prepared parent content");
  if (!slot.hasContent && boundary === content) {
    const placeholder = document.createElement("template");
    placeholder.dataset.antgoPart = "button-content";
    contentSlots.set(root, content);
    content.replaceWith(placeholder);
    boundary = placeholder;
  } else if (slot.hasContent && boundary !== content) {
    boundary.replaceWith(content);
    boundary = content;
  }
  const bank = [...root.children].find(
    (node) => node.getAttribute("data-antgo-button-icon-source") === "regular",
  );
  if (bank && !(bank instanceof HTMLTemplateElement))
    throw Error("button: invalid parent regular source");
  let live = [...root.children].find(
    (node) => node.getAttribute("data-antgo-btn-icon-kind") === "regular",
  );
  if (live && !(live instanceof HTMLSpanElement))
    throw Error("button: invalid parent regular icon");
  let skeleton = skeletons.get(root);
  if (!skeleton) {
    let source: Element | null | undefined;
    if (bank instanceof HTMLTemplateElement) source = bank.content.firstElementChild;
    else {
      const declaredSource = [...root.children].find(
        (node) => node.getAttribute("data-antgo-button-icon-source") === "default",
      );
      if (declaredSource instanceof HTMLTemplateElement)
        source = declaredSource.content.firstElementChild;
    }
    if (!(source instanceof HTMLSpanElement)) throw Error("button: missing parent icon skeleton");
    skeleton = source.cloneNode(false) as HTMLSpanElement;
    skeleton.dataset.antgoBtnIconKind = "regular";
    skeleton.dataset.antgoButtonPart = "icon";
    skeleton.dataset.antgoButtonPartOwner = root.id;
    skeleton.classList.remove(`${componentPrefix(root)}-loading-icon`);
    skeleton.classList.add(`${componentPrefix(root)}-icon`);
    skeletons.set(root, skeleton);
  }
  root.dataset.antgoBtnHasIcon = String(slot.hasIcon);
  root.dataset.antgoBtnHasContent = String(slot.hasContent);
  const changed = mounts.get(root) ?? new Set<HTMLElement>();
  if (write(content, children(slot.content))) changed.add(content);
  if (slot.hasIcon) {
    if (!bank) {
      const source = document.createElement("template");
      source.dataset.antgoButtonIconSource = "regular";
      source.content.append(skeleton.cloneNode(false));
      root.append(source);
    }
    if (!(live instanceof HTMLSpanElement)) {
      live = skeleton.cloneNode(false) as HTMLSpanElement;
      root.insertBefore(live, boundary);
    }
    if (write(live as HTMLSpanElement, children(slot.icon))) changed.add(live as HTMLSpanElement);
  } else {
    live?.remove();
    bank?.remove();
  }
  if (changed.size) mounts.set(root, changed);
  return true;
}
