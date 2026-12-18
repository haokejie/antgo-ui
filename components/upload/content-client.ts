import {
  type ContentNode,
  type JSONValue,
  type PreparedContent,
  parseUploadContent,
  parseUploadRender,
  type UploadConfig,
  type UploadContent,
  type UploadRender,
} from "../../internal/browser/generated/protocol";
import type {
  ComponentContext,
  InstanceSnapshot,
  PreparedChange,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue } from "../../internal/browser/shared/computed";
import { validateContent } from "../../internal/browser/shared/content";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { signature } from "../../internal/browser/shared/json";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { sha256 } from "../../internal/browser/shared/sha256";
import type { FileMetadata } from "./metadata";
import { type ContentRole, type Context, node as nativeNode, type Plan } from "./native_gen.mjs";
import type { createUploadProgress } from "./progress";

type Options = {
  root: HTMLElement;
  publicID: string;
  config: UploadConfig;
  context: ComponentContext;
  signal: AbortSignal;
  files: () => FileMetadata[];
  disabled: () => boolean;
  listType: () => string;
  commit: (action: () => void) => void;
  repaint: () => void;
  progress: () => ReturnType<typeof createUploadProgress>;
};
type Entry = { content: UploadContent; template?: HTMLTemplateElement };
type Pending = { request: string; input: string; calls: Set<string> };
const roles: readonly ContentRole[] = [
  "extra",
  "icon",
  "previewIcon",
  "removeIcon",
  "downloadIcon",
  "item",
  "progressFormat",
];
const keyOf = (uid: string, role: ContentRole) => JSON.stringify([uid, role]);
let requestSerial = 0;

export function uploadContentOwner(publicID: string, uid: string, role: ContentRole): string {
  return `${publicID}-upload-content-${sha256(new TextEncoder().encode(uid)).slice(0, 24)}-${role}`;
}
function inspect(tree: ParentNode): void {
  validatePreparedContent(tree);
  for (const template of tree.querySelectorAll("template")) inspect(template.content);
}
export function parseUploadContentSource(
  content: UploadContent,
  publicID: string,
  html: string,
): { template: HTMLTemplateElement; host: HTMLElement } {
  const container = document.createElement("template");
  container.innerHTML = html;
  inspect(container.content);
  const template = container.content.firstElementChild;
  if (
    container.content.children.length !== 1 ||
    !(template instanceof HTMLTemplateElement) ||
    template.dataset.antgoUploadSource !== content.source
  )
    throw Error("upload: invalid prepared content source");
  const role = template.content.firstElementChild;
  if (
    template.content.children.length !== 1 ||
    !(role instanceof HTMLTemplateElement) ||
    role.dataset.antgoUploadRole !== content.role
  )
    throw Error("upload: invalid prepared content role");
  const host = role.content.firstElementChild,
    owner = uploadContentOwner(publicID, content.uid, content.role);
  if (
    role.content.children.length !== 1 ||
    !(host instanceof HTMLElement) ||
    host.tagName !== "SPAN" ||
    host.id !== owner ||
    host.dataset.antgoUploadContentOwner !== owner ||
    host.dataset.antgoUploadContentSource !== content.source ||
    host.dataset.antgoUploadContentRole !== content.role
  )
    throw Error("upload: invalid prepared content host");
  if (
    content.prepared &&
    (content.prepared.owner !== owner || content.prepared.source !== content.source)
  )
    throw Error("upload: prepared content identity mismatch");
  return { template, host };
}
function scalar(content: ContentNode): unknown {
  validateContent(content, undefined);
  switch (content.kind) {
    case "undefined":
      return undefined;
    case "null":
      return null;
    case "bool":
      return content.boolean;
    case "text":
      return content.text;
    case "number":
      return content.number;
    default:
      throw Error("upload: a Go element requires rich content");
  }
}

export function createUploadContents(options: Options) {
  const { root, publicID, config, context } = options,
    entries = new Map<string, Entry>(),
    initial = new Map<string, Entry>(),
    initialTemplates = new Set<HTMLTemplateElement>(),
    hosts = new Map<string, HTMLElement>(),
    origins = new Map<string, HTMLElement>(),
    originTrees = new Map<string, Map<string, InstanceSnapshot>>();
  let pending: Pending | undefined,
    currentRequest: string | undefined,
    requested: string | undefined,
    prepared: string | undefined,
    theme = "",
    transferring = false,
    disposed = false;
  const input = () =>
    computedValue({
      fileList: options.files(),
      listType: options.listType(),
      disabled: options.disabled(),
      progress: options.progress().inputs(),
    });
  const inputKey = () => signature({ value: input(), theme });
  for (const content of config.contents) {
    const key = keyOf(content.uid, content.role);
    if (entries.has(key)) throw Error("upload: duplicate content role");
    const sources = [
      ...root.querySelectorAll<HTMLTemplateElement>("template[data-antgo-upload-source]"),
    ].filter(
      (source) =>
        source.dataset.antgoUploadSource === content.source &&
        source.closest('[data-antgo-component="upload"]') === root,
    );
    if (content.rich && sources.length !== 1)
      throw Error("upload: one finite content source required");
    const entry = readEntry(content, sources[0]?.outerHTML);
    if (content.rich && sources[0]) {
      entry.template = sources[0];
      initialTemplates.add(sources[0]);
    }
    entries.set(key, entry);
    initial.set(key, entry);
    if (content.rich) {
      const owner = uploadContentOwner(publicID, content.uid, content.role),
        active = [
          ...root.querySelectorAll<HTMLElement>("[data-antgo-upload-content-owner]"),
        ].filter((host) => host.id === owner);
      if (active.length > 1) throw Error("upload: duplicate active content host");
      if (active[0]) hosts.set(key, active[0]);
    }
  }
  function readEntry(content: UploadContent, html?: string): Entry {
    parseUploadContent(content);
    if (!content.rich) {
      scalar(content.node);
      if (content.prepared) throw Error("upload: scalar content cannot own a Go tree");
      return { content: structuredClone(content) };
    }
    if (html === undefined) throw Error("upload: missing rich content source");
    return {
      content: structuredClone(content),
      template: parseUploadContentSource(content, publicID, html).template,
    };
  }
  // Region rollback remounts the old declaration before restoring snapshots.
  // Its finite SSR banks must remain available throughout ordinary disposal.
  function discardTemplate(entry: Entry | undefined) {
    if (entry?.template && !initialTemplates.has(entry.template)) entry.template.remove();
  }
  function placeOrigin(uid: string, host: HTMLElement) {
    const outlets = [
        ...host.querySelectorAll<HTMLTemplateElement>("template[data-antgo-upload-origin]"),
      ].filter((outlet) => outlet.dataset.antgoUploadOrigin === host.id),
      origin = origins.get(uid);
    if (outlets.length > 1) throw Error("upload: ItemRender Origin must occur once");
    if (origin && outlets[0]) outlets[0].replaceWith(origin);
  }
  function detachOrigin(uid: string, host: HTMLElement) {
    const origin = origins.get(uid);
    if (origin && host.contains(origin)) {
      originTrees.set(uid, context.captureTree(origin));
      origin.remove();
    }
  }
  function mountHost(uid: string, role: ContentRole, host: HTMLElement) {
    const origin = origins.get(uid);
    if (role === "item" && origin && !host.contains(origin)) context.destroyOwned(origin);
    if (!host.isConnected) return;
    context.mountOwned(host);
    const saved = originTrees.get(uid);
    if (role === "item" && origin && host.contains(origin) && saved) {
      context.restoreTree(origin, saved);
      originTrees.delete(uid);
    }
  }
  function fill(entry: Entry, host: HTMLElement) {
    const content = entry.content;
    if (
      host.dataset.antgoUploadContentSource === content.source &&
      !host.hasAttribute("data-antgo-upload-content-pending")
    )
      return;
    const fresh = parseUploadContentSource(content, publicID, entry.template?.outerHTML ?? "").host,
      saved = context.captureTree(host),
      focus = captureFocus();
    if (content.role === "item") detachOrigin(content.uid, host);
    context.destroyOwned(host);
    host.replaceChildren(...fresh.childNodes);
    host.dataset.antgoUploadContentSource = content.source;
    host.removeAttribute("data-antgo-upload-content-pending");
    if (content.role === "item") placeOrigin(content.uid, host);
    mountHost(content.uid, content.role, host);
    if (host.isConnected) {
      context.restoreTree(host, saved);
      restoreFocus(focus);
    }
  }
  function node(uid: string, role: ContentRole, source: string): HTMLElement {
    if (disposed || !roles.includes(role)) throw Error("upload: invalid content host request");
    const key = keyOf(uid, role),
      entry = entries.get(key),
      owner = uploadContentOwner(publicID, uid, role);
    let host = hosts.get(key);
    if (!host) {
      host = [...root.querySelectorAll<HTMLElement>("[data-antgo-upload-content-owner]")].find(
        (node) => node.id === owner,
      );
      if (!host) {
        host = document.createElement("span");
        host.id = owner;
        host.dataset.antgoUploadContentOwner = owner;
        host.dataset.antgoUploadContentRole = role;
        host.dataset.antgoUploadContentPending = "true";
      }
      hosts.set(key, host);
    }
    if (entry) {
      if (!entry.content.rich || entry.content.source !== source)
        throw Error("upload: content host source mismatch");
      fill(entry, host);
    } else {
      if (
        host.dataset.antgoUploadContentSource !== source ||
        !host.hasAttribute("data-antgo-upload-content-pending")
      ) {
        if (role === "item") detachOrigin(uid, host);
        context.destroyOwned(host);
        host.replaceChildren();
      }
      host.dataset.antgoUploadContentSource = source;
      host.dataset.antgoUploadContentPending = "true";
      if (role === "item") {
        const origin = origins.get(uid);
        if (origin) context.destroyOwned(origin);
      }
    }
    return host;
  }

  function checkpoint(): () => void {
    const before = new Map(entries),
      beforeHosts = new Map(hosts),
      beforeOrigins = new Map(origins),
      beforeOriginTrees = new Map(originTrees),
      dom = checkpointDOM(root),
      detached = [...hosts.values()]
        .filter((host) => !root.contains(host))
        .map((host) => checkpointDOM(host)),
      trees = new Map([...hosts.values()].map((host) => [host, context.captureTree(host)])),
      regions = [...hosts.values()].map((host) => context.checkpointRegions(host)),
      state = { pending, currentRequest, requested, prepared, theme, transferring },
      focus = captureFocus(),
      restoreProgress = options.progress().checkpoint();
    return () => {
      if (disposed) return;
      for (const host of hosts.values()) {
        context.destroyOwned(host);
        if (![...beforeHosts.values()].includes(host)) host.remove();
      }
      dom();
      for (const restore of detached) restore();
      for (const restore of regions) restore();
      entries.clear();
      hosts.clear();
      origins.clear();
      originTrees.clear();
      for (const [key, value] of before) entries.set(key, value);
      for (const [key, value] of beforeHosts) hosts.set(key, value);
      for (const [key, value] of beforeOrigins) origins.set(key, value);
      for (const [key, value] of beforeOriginTrees) originTrees.set(key, value);
      ({ pending, currentRequest, requested, prepared, theme, transferring } = state);
      restoreProgress();
      options.repaint();
      for (const [host, saved] of trees)
        if (host.isConnected) {
          context.mountOwned(host);
          context.restoreTree(host, saved);
        }
      restoreFocus(focus);
    };
  }
  function accept(data: UploadRender): boolean {
    if (disposed || !pending || data.request !== pending.request) return false;
    if (!config.renderer || data.version !== config.renderer.version)
      throw Error("upload: Renderer version mismatch");
    return pending.input === inputKey();
  }
  function prepare(data: UploadRender): PreparedChange {
    parseUploadRender(data);
    if (!accept(data)) return { commit() {}, rollback() {} };
    const next = new Map<string, Entry>();
    for (const content of data.contents) {
      const key = keyOf(content.uid, content.role);
      if (!pending?.calls.has(key) || next.has(key))
        throw Error("upload: unexpected Renderer content role");
      if (content.rich && !content.prepared)
        throw Error("upload: dynamic rich content requires prepared source");
      next.set(key, readEntry(content, content.prepared?.html));
    }
    if (next.size !== pending?.calls.size) throw Error("upload: Renderer omitted a requested role");
    const applyProgress = options.progress().prepare(data.progress);
    let undo: (() => void) | undefined;
    return {
      commit() {
        if (!accept(data)) return;
        undo = checkpoint();
        options.commit(() => {
          for (const [key, entry] of next) {
            const previous = entries.get(key),
              host = hosts.get(key);
            discardTemplate(previous);
            if (entry.template) root.append(entry.template);
            entries.set(key, entry);
            if (host && !entry.content.rich) {
              if (entry.content.role === "item") detachOrigin(entry.content.uid, host);
              context.destroyOwned(host);
              host.remove();
              hosts.delete(key);
              const origin = origins.get(entry.content.uid);
              if (entry.content.role === "item" && origin) context.destroyOwned(origin);
            }
            const previousOwner = previous?.content.prepared?.owner;
            if (previousOwner && previousOwner !== entry.content.prepared?.owner)
              releaseOwner(previousOwner);
          }
          applyProgress();
          prepared = pending?.input;
          pending = undefined;
          options.repaint();
        });
      },
      rollback() {
        undo?.();
        undo = undefined;
      },
    };
  }
  function releaseOwner(owner: string) {
    context.events.afterCommit(() => {
      if (
        !transferring &&
        ![...entries.values()].some((value) => value.content.prepared?.owner === owner)
      )
        context.releaseContent(owner);
    });
  }
  function release(uid: string) {
    for (const [key, entry] of entries)
      if (entry.content.uid === uid) {
        const host = hosts.get(key);
        if (host) {
          context.destroyOwned(host);
          host.remove();
          hosts.delete(key);
        }
        discardTemplate(entry);
        entries.delete(key);
        if (entry.content.prepared && !transferring) releaseOwner(entry.content.prepared.owner);
      }
    for (const [key, host] of hosts)
      if (roles.some((role) => key === keyOf(uid, role))) {
        context.destroyOwned(host);
        host.remove();
        hosts.delete(key);
      }
    origins.delete(uid);
    originTrees.delete(uid);
    if (pending && roles.some((role) => pending?.calls.has(keyOf(uid, role)))) {
      pending = undefined;
      currentRequest = undefined;
      requested = undefined;
      context.events.cancel(root, "upload.render");
    }
  }
  function snapshot(): JSONValue {
    return {
      version: 1,
      progress: options.progress().snapshot(),
      entries: [...entries.values()].map((entry) => ({
        content: entry.content as unknown as JSONValue,
        html: entry.template?.outerHTML ?? null,
      })),
    };
  }
  function restore(raw: JSONValue) {
    if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.entries))
      throw Error("upload: invalid content snapshot");
    options.progress().restore(raw.progress);
    pending = undefined;
    currentRequest = undefined;
    requested = undefined;
    prepared = undefined;
    for (const row of raw.entries) {
      if (!isRecord(row)) throw Error("upload: invalid content snapshot role");
      const content = parseUploadContent(row.content),
        key = keyOf(content.uid, content.role);
      if (initial.has(key)) continue;
      if (content.rich && !content.prepared) continue;
      if (row.html !== null && typeof row.html !== "string")
        throw Error("upload: invalid snapshot source");
      const entry = readEntry(content, row.html === null ? undefined : row.html);
      discardTemplate(entries.get(key));
      entries.set(key, entry);
      if (entry.template) root.append(entry.template);
    }
    options.repaint();
  }
  function dispose() {
    if (disposed) return;
    context.events.cancel(root, "upload.render");
    pending = undefined;
    currentRequest = undefined;
    for (const uid of new Set([...entries.values()].map((entry) => entry.content.uid)))
      release(uid);
    for (const host of hosts.values()) {
      context.destroyOwned(host);
      host.remove();
    }
    hosts.clear();
    origins.clear();
    originTrees.clear();
    entries.clear();
    disposed = true;
    options.signal.removeEventListener("abort", dispose);
  }
  options.signal.addEventListener("abort", dispose, { once: true });

  return {
    values(): NonNullable<Context["contents"]> {
      const result: NonNullable<Context["contents"]> = Object.create(null);
      for (const { content } of entries.values()) {
        result[content.uid] ??= {};
        const values = result[content.uid];
        if (values)
          values[content.role] = content.rich
            ? nativeNode("AntgoUploadContent", { source: content.source, role: content.role })
            : scalar(content.node);
      }
      return result;
    },
    signature: () => signature([...entries.values()].map(({ content }) => content)),
    sync(plan: Plan, themeStamp: string, hydrating: boolean) {
      if (disposed || !config.renderer) return;
      theme = themeStamp;
      const key = inputKey();
      // Unbound lists already have their initial file slots in the SSR output.
      // A changed list, theme, or callback input still needs the Go renderer.
      if (
        hydrating &&
        !config.binding &&
        !config.disabledWhen &&
        !config.renderer.progress &&
        initial.size === plan.renderCalls.length &&
        plan.renderCalls.every(({ uid, role }) => initial.has(keyOf(uid, role)))
      ) {
        prepared = key;
        return;
      }
      if (prepared === key || requested === key) return;
      if (!Number.isSafeInteger(++requestSerial))
        throw Error("upload: Renderer request sequence exhausted");
      const request = `upload-${requestSerial}`;
      currentRequest = request;
      requested = key;
      pending = {
        request,
        input: key,
        calls: new Set(
          [...plan.renderCalls, ...options.progress().calls()].map((call) =>
            keyOf(call.uid, call.role),
          ),
        ),
      };
      context.events.afterCommit(() => {
        if (
          disposed ||
          pending?.request !== request ||
          pending.input !== inputKey() ||
          !config.renderer
        )
          return;
        const renderer = config.renderer,
          version = renderer.version,
          current = () =>
            !disposed &&
            !options.signal.aborted &&
            currentRequest === request &&
            requested === key &&
            inputKey() === key &&
            config.renderer?.version === version,
          clear = () => {
            if (currentRequest !== request) return;
            pending = undefined;
            currentRequest = undefined;
            requested = undefined;
          };
        void context.events
          .request(
            root,
            "upload.render",
            renderer.binding,
            { version, request, context: input() } as JSONValue,
            current,
          )
          .then(
            () => {
              if (pending?.request === request) clear();
            },
            (error: unknown) => {
              clear();
              if (!(error instanceof DOMException && error.name === "AbortError"))
                context.report(error);
            },
          );
      });
    },
    accept,
    prepare,
    node,
    release,
    snapshot,
    restore,
    checkpoint,
    dispose,
    contentTarget(owner: string) {
      return [...hosts.values()].find((host) => host.id === owner);
    },
    contentDescriptions(): PreparedContent[] {
      return [...entries.values()].flatMap(({ content }) =>
        content.prepared ? [structuredClone(content.prepared)] : [],
      );
    },
    description(uid: string, role: ContentRole): UploadContent | undefined {
      const content = entries.get(keyOf(uid, role))?.content;
      return content ? structuredClone(content) : undefined;
    },
    restoreOwned(saved: Map<string, InstanceSnapshot>) {
      for (const host of hosts.values()) if (host.isConnected) context.restoreTree(host, saved);
    },
    setTransferring(value: boolean) {
      const previous = transferring;
      transferring = value;
      return previous;
    },
    getOrigin(uid: string): HTMLElement | undefined {
      return origins.get(uid);
    },
    setOrigin(uid: string, origin: HTMLElement | undefined) {
      const previous = origins.get(uid),
        host = hosts.get(keyOf(uid, "item"));
      if (previous === origin) return;
      if (previous && host?.contains(previous)) {
        if (origin) previous.replaceWith(origin);
        else {
          const outlet = document.createElement("template");
          outlet.dataset.antgoUploadOrigin = host.id;
          previous.replaceWith(outlet);
        }
      }
      if (origin) origins.set(uid, origin);
      else origins.delete(uid);
      if (host && origin) placeOrigin(uid, host);
    },
  };
}
