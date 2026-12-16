import {
  type Binding,
  parseButtonConfig,
  parseProgressConfig,
  parseProgressIndicatorConfig,
  parseTooltipConfig,
} from "../../internal/browser/generated/protocol";
import { sha256 } from "../../internal/browser/shared/sha256";

export type PrototypeRole = "remove" | "download" | "error" | "progress";

const ownerAttributes = [
  "data-antgo-semantic-owner",
  "data-antgo-semantic-part-owner",
  "data-antgo-button-owner",
  "data-antgo-button-part-owner",
  "data-antgo-search-part-owner",
  "data-antgo-tooltip-trigger",
  "data-antgo-tooltip-source",
  "data-antgo-tooltip-popup",
  "data-antgo-tooltip-content",
  "data-antgo-tooltip-arrow",
  "data-antgo-tooltip-background",
  "data-antgo-progress-owner",
  "data-antgo-progress-svg",
  "data-antgo-progress-indicator",
];
const singleReferences = [
  "for",
  "form",
  "list",
  "aria-activedescendant",
  "aria-details",
  "aria-errormessage",
];
const listReferences = [
  "aria-controls",
  "aria-describedby",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
  "headers",
];
const svgReferences = [
  "fill",
  "stroke",
  "mask",
  "clip-path",
  "filter",
  "marker-start",
  "marker-mid",
  "marker-end",
];

// querySelectorAll intentionally does not cross template.content. The internal
// Button glyph banks and Tooltip source must receive the same identities too.
function elements(fragment: DocumentFragment): Element[] {
  const result: Element[] = [];
  for (const element of fragment.querySelectorAll("*")) {
    result.push(element);
    if (element.localName === "template")
      result.push(...elements((element as HTMLTemplateElement).content));
  }
  return result;
}

export function clonePrototype(
  root: HTMLElement,
  publicID: string,
  uid: string,
  role: PrototypeRole,
): DocumentFragment {
  if (!publicID || !["remove", "download", "error", "progress"].includes(role))
    throw Error("upload: invalid prototype identity");
  const templates = [
    ...root.querySelectorAll<HTMLTemplateElement>(
      `template[data-antgo-upload-prototype="${role}"]`,
    ),
  ].filter((node) => node.closest('[data-antgo-component="upload"]') === root);
  if (templates.length !== 1) throw Error(`upload: one ${role} prototype required`);
  const source = templates[0];
  if (!source) throw Error(`upload: missing ${role} prototype`);
  const fragment = source.content.cloneNode(true) as DocumentFragment,
    nodes = elements(fragment),
    from = `${publicID}-prototype`,
    rowOwner = `${publicID}-file-${sha256(new TextEncoder().encode(uid)).slice(0, 24)}`;
  const controls = nodes.filter((node) =>
    role === "progress"
      ? node.getAttribute("data-antgo-component") === "progress" &&
        node.getAttribute("data-antgo-progress-kind") !== "indicator"
      : node.getAttribute("data-antgo-upload-control") === role,
  );
  if (role !== "error" && controls.length !== 1)
    throw Error(`upload: one ${role} prototype control required`);
  if (
    role === "error" &&
    (nodes.filter((node) => node.getAttribute("data-antgo-component") === "tooltip").length !== 1 ||
      nodes.filter((node) => node.hasAttribute("data-antgo-upload-error-trigger")).length !== 1 ||
      nodes.filter((node) => node.hasAttribute("data-antgo-upload-error-outlet")).length !== 1)
  )
    throw Error("upload: invalid error tooltip prototype");
  const identity = (value: string) =>
    value === from || value.startsWith(`${from}-`) ? rowOwner + value.slice(from.length) : value;
  const gradients = new Map<string, string>();
  for (const node of nodes) {
    if (
      node.getAttribute("data-antgo-component") !== "progress" ||
      node.getAttribute("data-antgo-progress-kind") === "indicator"
    )
      continue;
    const config = parseProgressConfig(JSON.parse(node.getAttribute("data-antgo-props") ?? "")),
      expected = `antgo-progress-${sha256(new TextEncoder().encode(node.id))}`;
    if (config.gradientId !== expected) throw Error("upload: invalid progress prototype gradient");
    gradients.set(
      expected,
      `antgo-progress-${sha256(new TextEncoder().encode(identity(node.id)))}`,
    );
  }
  const reference = (value: string) => {
    for (const [oldID, newID] of gradients) {
      if (value === oldID) return newID;
      if (value === `${oldID}-conic`) return `${newID}-conic`;
    }
    return identity(value);
  };
  const selector = (value: string) => {
    // Internal containers are ID selectors. Arbitrary user CSS is not rewritten.
    if (value === `#${from}` || value === `#${CSS.escape(from)}`) return `#${CSS.escape(rowOwner)}`;
    return value;
  };
  const binding = (value: Binding | undefined) => {
    if (!value) return;
    if (value.targets) value.targets = value.targets.map(identity);
    for (const command of value.commands) command.target = identity(command.target);
  };
  const attribute = (node: Element, name: string, rewrite: (value: string) => string) => {
    const value = node.getAttribute(name);
    if (value !== null) node.setAttribute(name, rewrite(value));
  };
  for (const node of nodes) {
    attribute(node, "id", reference);
    for (const name of ownerAttributes) attribute(node, name, identity);
    attribute(node, "data-antgo-state-key", (value) =>
      value.startsWith("id-") ? `id-${identity(value.slice(3))}` : value,
    );
    for (const name of singleReferences) attribute(node, name, reference);
    for (const name of listReferences)
      attribute(node, name, (value) => value.replace(/\S+/g, reference));
    for (const name of ["href", "xlink:href"])
      attribute(node, name, (value) =>
        value.startsWith("#") ? `#${reference(value.slice(1))}` : value,
      );
    for (const name of svgReferences)
      attribute(node, name, (value) =>
        value.replace(/^url\(#([^\s)]+)\)$/, (_, id: string) => `url(#${reference(id)})`),
      );

    const kind = node.getAttribute("data-antgo-component"),
      raw = node.getAttribute("data-antgo-props");
    if (kind !== null && !["button", "tooltip", "progress"].includes(kind))
      throw Error(`upload: unsupported prototype component ${kind}`);
    if (raw === null) continue;
    if (kind === "button") {
      const config = parseButtonConfig(JSON.parse(raw));
      binding(config.onClick);
      for (const event of config.events) binding(event.binding);
      node.setAttribute("data-antgo-props", JSON.stringify(config));
    } else if (kind === "tooltip") {
      const config = parseTooltipConfig(JSON.parse(raw));
      config.triggerId = identity(config.triggerId);
      config.contentId = identity(config.contentId);
      config.popupId = identity(config.popupId);
      config.container = selector(config.container);
      config.unique = identity(config.unique);
      binding(config.onChange);
      binding(config.afterChange);
      for (const event of config.events) binding(event.binding);
      node.setAttribute("data-antgo-props", JSON.stringify(config));
    } else if (kind === "progress") {
      if (node.getAttribute("data-antgo-progress-kind") === "indicator") {
        parseProgressIndicatorConfig(JSON.parse(raw));
      } else {
        const config = parseProgressConfig(JSON.parse(raw)),
          gradient = gradients.get(config.gradientId);
        if (!gradient) throw Error("upload: missing progress prototype gradient");
        config.gradientId = gradient;
        for (const event of config.events) binding(event.binding);
        node.setAttribute("data-antgo-props", JSON.stringify(config));
      }
    }
  }
  return fragment;
}
