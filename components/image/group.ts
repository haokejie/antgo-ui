import type { ImageItem } from "../../internal/browser/generated/protocol";
export type RegisteredImage = {
  root: HTMLElement;
  item: () => ImageItem;
  canPreview: () => boolean;
};
type Group = {
  records: Map<HTMLElement, RegisteredImage>;
  observer: (() => void) | undefined;
  open: ((root: HTMLElement, position: { x: number; y: number }) => void) | undefined;
};
const groups = new WeakMap<HTMLTemplateElement, Group>();
function group(source: HTMLTemplateElement): Group {
  let found = groups.get(source);
  if (!found) {
    found = { records: new Map(), observer: undefined, open: undefined };
    groups.set(source, found);
  }
  return found;
}
export function registerGroup(
  source: HTMLTemplateElement,
  changed: () => void,
  open: (root: HTMLElement, position: { x: number; y: number }) => void,
) {
  const record = group(source);
  if (record.observer) throw Error("image: duplicate PreviewGroup controller");
  record.observer = changed;
  record.open = open;
  return {
    images: () => [...record.records.values()].filter((item) => item.canPreview()),
    dispose: () => {
      if (record.observer === changed) {
        record.observer = undefined;
        record.open = undefined;
      }
    },
  };
}
export function registerImage(source: HTMLTemplateElement, image: RegisteredImage) {
  const record = group(source),
    previous = record.records.get(image.root);
  record.records.set(image.root, image);
  try {
    record.observer?.();
  } catch (error) {
    if (previous) record.records.set(image.root, previous);
    else record.records.delete(image.root);
    throw error;
  }
  return {
    open: (position: { x: number; y: number }) => {
      if (record.records.get(image.root) !== image || !record.open)
        throw Error("image: group is not mounted");
      record.open(image.root, position);
    },
    dispose: () => {
      if (record.records.get(image.root) === image) {
        record.records.delete(image.root);
        record.observer?.();
      }
    },
  };
}
