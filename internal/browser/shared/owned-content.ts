import {
  contentDescriptions as messageDescriptions,
  contentTarget as messageTarget,
} from "../../../components/message/control";
import {
  contentDescriptions as modalDescriptions,
  contentTarget as modalTarget,
} from "../../../components/modal/service-control";
import {
  contentDescriptions as notificationDescriptions,
  contentTarget as notificationTarget,
} from "../../../components/notification/control";
import {
  acceptsRender as acceptsUploadRender,
  contentDescriptions as uploadDescriptions,
  contentOrigin as uploadOrigin,
  contentOwner as uploadOwner,
  contentTarget as uploadTarget,
} from "../../../components/upload/control";
import {
  type Command,
  type PreparedContent,
  parseFormInstanceAction,
  parseMessageConfig,
  parseMessageOpen,
  parseModalServiceOpen,
  parseNotificationConfig,
  parseNotificationOpen,
  parseUploadRender,
} from "../generated/protocol";
import { equalJSON } from "./json";
import { queryLogical } from "./logical-tree";
import { validatePreparedContent } from "./prepared-content";

const holders = {
  message: { contentDescriptions: messageDescriptions, contentTarget: messageTarget },
  "modal-service": { contentDescriptions: modalDescriptions, contentTarget: modalTarget },
  notification: {
    contentDescriptions: notificationDescriptions,
    contentTarget: notificationTarget,
  },
  upload: { contentDescriptions: uploadDescriptions, contentTarget: uploadTarget },
};
function holder(root: HTMLElement) {
  const kind = root.dataset.antgoComponent;
  if (
    kind !== "message" &&
    kind !== "notification" &&
    kind !== "modal-service" &&
    kind !== "upload"
  )
    throw Error("antgo: prepared content requires its component owner");
  return { kind, ...holders[kind] };
}
const holderSelector =
  '[data-antgo-component="notification"],[data-antgo-component="message"],[data-antgo-component="modal-service"],[data-antgo-component="upload"]';

export type OwnedContent = {
  description: PreparedContent;
  target: HTMLElement;
  previous?: HTMLElement;
  content: DocumentFragment;
  ids: Map<string, HTMLElement>;
  retained?: boolean;
};

// Source templates stay inert until their component publishes the real content.
// Admission inspects the same pristine roles without mounting a second copy.
export function ownedContents(
  commands: readonly Command[],
  lookup: (id: string) => HTMLElement | null,
  depth = 0,
): OwnedContent[] {
  if (depth > 16) throw Error("antgo: owned content action nesting limit");
  return commands.flatMap((command) => {
    if (command.type === "form.instance")
      return ownedContents(parseFormInstanceAction(command.data).operations, lookup, depth + 1);
    if (command.type === "upload.render") {
      const data = parseUploadRender(command.data),
        target = lookup(command.target);
      if (target?.dataset.antgoComponent !== "upload")
        throw Error("upload: prepared content requires its Upload owner");
      if (!acceptsUploadRender(target, data)) return [];
      const replacedOwners = new Set(
        data.contents.map((entry) => uploadOwner(target, entry.uid, entry.role)),
      );
      return data.contents.flatMap((entry) => {
        if (!entry.rich) {
          if (entry.prepared) throw Error("upload: scalar content cannot carry prepared scope");
          const owner = uploadOwner(target, entry.uid, entry.role),
            previous = uploadTarget(target, owner);
          if (!previous) return [];
          return [
            {
              description: { owner, source: entry.source, html: "", models: [], themes: [] },
              target,
              previous,
              content: document.createDocumentFragment(),
              ids: new Map<string, HTMLElement>(),
            },
          ];
        }
        if (!entry.prepared) throw Error("upload: dynamic Go content requires prepared scope");
        return [
          decodeOwnedContent(
            entry.prepared,
            target,
            uploadTarget(target, entry.prepared.owner),
            entry.role === "item" ? uploadOrigin(target, entry.uid) : undefined,
            replacedOwners,
          ),
        ];
      });
    }
    let kind: keyof typeof holders;
    let description: PreparedContent | undefined;
    switch (command.type) {
      case "message.open":
        kind = "message";
        description = parseMessageOpen(command.data).prepared;
        break;
      case "notification.open":
        kind = "notification";
        description = parseNotificationOpen(command.data).prepared;
        break;
      case "modal.service.open":
        kind = "modal-service";
        description = parseModalServiceOpen(command.data).prepared;
        break;
      default:
        return [];
    }
    if (!description) return [];
    const target = lookup(command.target);
    if (target?.dataset.antgoComponent !== kind)
      throw Error(`${kind}: prepared content requires its Holder`);
    return [
      decodeOwnedContent(
        description,
        target,
        holders[kind].contentTarget(target, description.owner),
      ),
    ];
  });
}

function decodeOwnedContent(
  description: PreparedContent,
  target: HTMLElement,
  previous?: HTMLElement,
  origin?: HTMLElement,
  independentOwners: ReadonlySet<string> = new Set(),
): OwnedContent {
  if (!description.owner || /[\s\0]/.test(description.owner))
    throw Error("antgo: invalid prepared content owner");
  const template = document.createElement("template");
  template.innerHTML = description.html;
  const inspect = (tree: ParentNode): void => {
    validatePreparedContent(tree);
    for (const node of tree.querySelectorAll("template")) inspect(node.content);
  };
  inspect(template.content);
  const source = template.content.firstElementChild;
  if (
    template.content.children.length !== 1 ||
    !(source instanceof HTMLTemplateElement) ||
    source.getAttribute(`data-antgo-${holder(target).kind}-source`) !== description.source
  )
    throw Error("antgo: invalid prepared notice source");
  const content = document.createDocumentFragment();
  for (const role of source.content.children) {
    if (
      !(role instanceof HTMLTemplateElement) ||
      !role.getAttribute(`data-antgo-${holder(target).kind}-role`)
    )
      throw Error("antgo: invalid prepared notice role");
    content.append(role.content.cloneNode(true));
  }
  let retainedOrigin = false;
  if (holder(target).kind === "upload") {
    const outlets = [
      ...content.querySelectorAll<HTMLTemplateElement>("template[data-antgo-upload-origin]"),
    ].filter((outlet) => outlet.getAttribute("data-antgo-upload-origin") === description.owner);
    if (outlets.length > 1) throw Error("upload: ItemRender Origin can be adopted once");
    if (origin && outlets[0]) {
      const clone = origin.cloneNode(true) as HTMLElement;
      for (const host of clone.querySelectorAll<HTMLElement>("[data-antgo-upload-content-owner]"))
        if (independentOwners.has(host.dataset.antgoUploadContentOwner ?? "")) host.remove();
      outlets[0].replaceWith(clone);
      retainedOrigin = true;
    }
  }
  return {
    description,
    target,
    content,
    ids: validatePreparedContent(content),
    ...(previous ? { previous } : {}),
    ...(retainedOrigin ? { retained: true } : {}),
  };
}

// A stable Holder retains its actual content while the enclosing Region is
// replaced. Re-admit its scopes alongside the new parent before restoring it.
export function transferredContents(
  previous: ParentNode,
  next: ParentNode,
  excluded: ReadonlySet<string>,
): OwnedContent[] {
  const replacements = new Map(
    queryLogical<HTMLElement>(next, holderSelector).map((node) => [node.id, node]),
  );
  const result: OwnedContent[] = [];
  for (const root of queryLogical<HTMLElement>(previous, holderSelector)) {
    const target = replacements.get(root.id);
    if (
      !target ||
      root.dataset.antgoComponent !== target.dataset.antgoComponent ||
      !root.dataset.antgoStateKey ||
      root.dataset.antgoStateKey !== target.dataset.antgoStateKey
    )
      continue;
    const service = holder(root);
    const descriptions = service.contentDescriptions(root),
      independentOwners = new Set(descriptions.map((description) => description.owner));
    for (const description of descriptions) {
      if (excluded.has(description.owner)) continue;
      if (
        service.kind === "upload" &&
        [...target.querySelectorAll<HTMLElement>("[data-antgo-upload-content-owner]")].some(
          (node) => node.dataset.antgoUploadContentOwner === description.owner,
        )
      )
        continue;
      if (root.dataset.antgoTheme !== target.dataset.antgoTheme) {
        if (service.kind === "message" || service.kind === "notification") {
          const parse = service.kind === "message" ? parseMessageConfig : parseNotificationConfig;
          const source = parse(JSON.parse(root.dataset.antgoProps ?? "")).renderer;
          const destination = parse(JSON.parse(target.dataset.antgoProps ?? "")).renderer;
          // Do not admit stale HTML, models or tokens under the new Provider.
          // Only the original endpoint can receive the retained query input.
          if (source && destination && equalJSON(source, destination)) continue;
        }
        throw Error(
          `${service.kind}: reopen Renderer content after changing Holder theme identity`,
        );
      }
      const role =
          service.kind === "upload"
            ? root.querySelector<HTMLElement>(
                `[data-antgo-upload-content-owner="${CSS.escape(description.owner)}"]`,
              )
            : null,
        row = role?.closest<HTMLElement>("[data-antgo-upload-uid]"),
        origin =
          service.kind === "upload" &&
          role?.dataset.antgoUploadContentRole === "item" &&
          row?.dataset.antgoUploadUid !== undefined
            ? uploadOrigin(root, row.dataset.antgoUploadUid)
            : undefined;
      result.push({
        ...decodeOwnedContent(
          description,
          target,
          service.contentTarget(root, description.owner),
          origin,
          independentOwners,
        ),
        retained: true,
      });
    }
  }
  return result;
}
