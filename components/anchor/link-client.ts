import { parseAnchorLinkConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";

// The fixed React navigation boundary rejects executable JavaScript URLs.
export function validateHref(href: string): void {
  let start = 0;
  while (start < href.length && href.charCodeAt(start) <= 0x20) start++;
  const protocol = href.slice(start).replace(/[\r\n\t]/g, "");
  if (/^javascript:/i.test(protocol)) throw Error("anchor: unsafe JavaScript href");
}

export function readLink(root: HTMLElement) {
  if (!(root instanceof HTMLDivElement) || root.dataset.antgoAnchorKind !== "link")
    throw Error("anchor: invalid link root");
  const config = parseAnchorLinkConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  validateHref(config.href);
  const title = root.firstElementChild;
  if (
    !(title instanceof HTMLAnchorElement) ||
    title.id !== `${root.id}-title` ||
    title.getAttribute("href") !== config.href ||
    root.dataset.antgoAnchorOwner !== config.owner
  )
    throw Error("anchor: invalid link title or ownership");
  return { root, title, config };
}
export type LinkData = ReturnType<typeof readLink>;
const controls = new WeakMap<HTMLElement, (link: LinkData, event: MouseEvent) => void>();
export function registerControl(
  root: HTMLElement,
  click: (link: LinkData, event: MouseEvent) => void,
): () => void {
  if (controls.has(root)) throw Error("anchor: duplicate root controller");
  controls.set(root, click);
  return () => controls.delete(root);
}

export function historyClick(href: string, replace: boolean, event: MouseEvent): void {
  if (event.defaultPrevented) return;
  if (href.startsWith("http://") || href.startsWith("https://")) {
    if (replace) {
      event.preventDefault();
      window.location.replace(href);
    }
    return;
  }
  event.preventDefault();
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
}

export function validate(root: HTMLElement, _context: ComponentContext): void {
  readLink(root);
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const link = readLink(root);
    context.events.devWarning(root, link.config.warnings);
    link.title.addEventListener(
      "click",
      (event) => {
        try {
          if (!(event instanceof MouseEvent)) throw Error("anchor: click must be a MouseEvent");
          if (link.config.owner) {
            const owner = root.ownerDocument.getElementById(link.config.owner),
              click = owner ? controls.get(owner) : undefined;
            if (!click) throw Error("anchor: missing root controller");
            click(link, event);
          }
          historyClick(link.config.href, link.config.replace, event);
        } catch (error) {
          context.report(error);
        }
      },
      { signal: owner.signal },
    );
    return {
      update: () => {},
      snapshot: () => ({ kind: "link" }),
      restore: (raw) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.kind !== "link")
          throw Error("anchor: invalid link snapshot");
      },
    };
  });
