import { isRecord } from "../../internal/browser/shared/schema";
import type { ContentRole, ElementProps } from "./native_gen.mjs";

export type SourceResolver = (role: ContentRole, source: string) => HTMLElement;
const roles: readonly ContentRole[] = [
  "extra",
  "icon",
  "previewIcon",
  "removeIcon",
  "downloadIcon",
  "item",
  "progressFormat",
];

const attributes: Record<string, string> = {
  className: "class",
  title: "title",
  href: "href",
  target: "target",
  rel: "rel",
  src: "src",
  alt: "alt",
  crossOrigin: "crossorigin",
  role: "role",
  tabIndex: "tabindex",
  "aria-label": "aria-label",
};

export function applyElement(node: HTMLElement, props: Record<string, unknown>): void {
  for (const [name, attribute] of Object.entries(attributes)) {
    const value = props[name];
    if (value === undefined || value === null) node.removeAttribute(attribute);
    else if (typeof value === "string" || typeof value === "number")
      node.setAttribute(attribute, String(value));
    else throw Error(`upload: invalid native ${name}`);
  }
}

export function glyph(root: HTMLElement, name: string): DocumentFragment {
  const templates = [
    ...root.querySelectorAll<HTMLTemplateElement>("template[data-antgo-upload-icon]"),
  ].filter((template) => template.closest('[data-antgo-component="upload"]') === root);
  const source = templates.find((template) => template.dataset.antgoUploadIcon === name);
  if (!source) throw Error(`upload: missing prepared glyph ${name}`);
  return source.content.cloneNode(true) as DocumentFragment;
}

// Only the fixed source's thumbnail DOM and built-in glyphs reach this adapter.
// Buttons, Tooltip and Progress keep their existing component owners.
export function sourceNode(root: HTMLElement, value: unknown, resolve?: SourceResolver): Node {
  if (value === undefined || value === null || typeof value === "boolean")
    return document.createDocumentFragment();
  if (typeof value === "string" || typeof value === "number")
    return document.createTextNode(String(value));
  if (Array.isArray(value)) {
    const fragment = document.createDocumentFragment();
    for (const child of value) fragment.append(sourceNode(root, child, resolve));
    return fragment;
  }
  if (
    !isRecord(value) ||
    value.__uploadNode !== true ||
    typeof value.type !== "string" ||
    !isRecord(value.props)
  )
    throw Error("upload: invalid native thumbnail node");
  if (value.type === "AntgoUploadContent" || value.type === "AntgoUploadPending") {
    const role = value.props.role,
      source = value.type === "AntgoUploadPending" ? "" : value.props.source;
    if (!resolve || !roles.includes(role as ContentRole) || typeof source !== "string")
      throw Error("upload: missing owned content resolver");
    return resolve(role as ContentRole, source);
  }
  if (
    [
      "LoadingOutlined",
      "PaperClipOutlined",
      "PictureOutlined",
      "FileOutlined",
      "EyeOutlined",
      "DeleteOutlined",
      "DownloadOutlined",
    ].includes(value.type)
  )
    return glyph(root, value.type);
  if (!["div", "a", "img", "span"].includes(value.type))
    throw Error(`upload: unsupported native thumbnail ${value.type}`);
  const style = value.props.style;
  if (style !== undefined && (!isRecord(style) || Object.keys(style).length !== 0))
    throw Error("upload: unexpected native thumbnail style");
  const node = document.createElement(value.type);
  applyElement(node, value.props);
  if (value.type !== "img") node.append(sourceNode(root, value.props.children, resolve));
  return node;
}

export function plannedElement(props: ElementProps): HTMLElement {
  if (!["span", "a"].includes(props.tag)) throw Error("upload: unsupported action element");
  const node = document.createElement(props.tag);
  applyElement(node, props);
  return node;
}
