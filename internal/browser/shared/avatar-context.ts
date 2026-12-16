import { type AvatarContext, type AvatarSize, parseAvatarConfig } from "../generated/protocol";
import { equalJSON } from "./json";
import { logicalParent } from "./logical-tree";
export function validateAvatarSize(value: AvatarSize | undefined): void {
  if (!value) return;
  if (value.kind === "preset") {
    if (
      !["small", "medium", "middle", "large", "default"].includes(value.preset ?? "") ||
      value.number !== undefined ||
      value.values !== undefined
    )
      throw Error("avatar: invalid preset size");
  } else if (value.kind === "number") {
    if (
      typeof value.number !== "number" ||
      !Number.isFinite(value.number) ||
      Math.abs(value.number) > Number.MAX_SAFE_INTEGER ||
      value.preset !== undefined ||
      value.values !== undefined
    )
      throw Error("avatar: invalid numeric size");
  } else if (value.kind === "responsive") {
    if (
      value.number !== undefined ||
      value.preset !== undefined ||
      Object.entries(value.values ?? {}).some(
        ([k, n]) => k === "" || !Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER,
      )
    )
      throw Error("avatar: invalid responsive size");
  } else throw Error("avatar: invalid size kind");
}
export function validateAvatarContext(value: AvatarContext | undefined): void {
  if (!value) return;
  if (!value.owner || !["", "circle", "square"].includes(value.shape))
    throw Error("avatar: invalid Group context");
  validateAvatarSize(value.size);
}
export function currentAvatarContext(
  root: HTMLElement,
  value: AvatarContext | undefined,
  parent: (node: Node) => ParentNode | null = logicalParent,
): AvatarContext | undefined {
  validateAvatarContext(value);
  let current = parent(root);
  let group: HTMLElement | undefined;
  while (current) {
    if (
      current instanceof HTMLElement &&
      current.matches('[data-antgo-component="avatar"][data-antgo-avatar-kind="group"]')
    ) {
      group = current;
      break;
    }
    current = parent(current);
  }
  if (!value) {
    if (group) throw Error("avatar: missing Group context");
    return undefined;
  }
  group ??= document.getElementById(value.owner) ?? undefined;
  if (
    !group ||
    group.id !== value.owner ||
    group.dataset.antgoComponent !== "avatar" ||
    group.dataset.antgoAvatarKind !== "group"
  )
    throw Error("avatar: Group owner mismatch");
  const c = parseAvatarConfig(JSON.parse(group.dataset.antgoProps ?? ""));
  if (c.kind !== "group" || !equalJSON(c.context, value))
    throw Error("avatar: stale Group context");
  return value;
}
