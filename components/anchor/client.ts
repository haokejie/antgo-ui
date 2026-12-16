import type { JSONValue } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { isRecord } from "../../internal/browser/shared/schema";
import * as link from "./link-client";
import * as anchor from "./root-client";

const client = (root: HTMLElement) => {
  if (root.dataset.antgoAnchorKind === "root") return anchor;
  if (root.dataset.antgoAnchorKind === "link") return link;
  throw Error("anchor: invalid component kind");
};
export const validate = (root: HTMLElement, context: ComponentContext): void =>
  client(root).validate(root, context);
export const project = (
  root: HTMLElement,
  raw: JSONValue | undefined,
  context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  if (!isRecord(raw) || raw.kind !== root.dataset.antgoAnchorKind) return;
  if (root.dataset.antgoAnchorKind === "root") anchor.project(root, raw, context, preserve);
};
export const mount: Mount = (root, context) => client(root).mount(root, context);
