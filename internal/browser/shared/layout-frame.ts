import type { LayoutOwner, SiderOwner } from "../generated/protocol";
export function validateFrame(
  layout: LayoutOwner | undefined,
  sider: SiderOwner | undefined,
): void {
  if (layout && !layout.owner) throw Error("layout: invalid Layout owner");
  if (sider && !sider.owner) throw Error("layout: invalid Sider owner");
}
export function nearestLayout(
  root: HTMLElement,
  owner: LayoutOwner | undefined,
): HTMLElement | undefined {
  const local = root.parentElement?.closest<HTMLElement>(
    '[data-antgo-component="layout"][data-antgo-layout-kind="layout"]',
  );
  if (!owner) {
    if (local) throw Error("layout: missing parent Layout");
    return undefined;
  }
  const result = local ?? document.getElementById(owner.owner);
  if (!result || result.id !== owner.owner || result.dataset.antgoLayoutKind !== "layout")
    throw Error("layout: parent Layout mismatch");
  return result;
}
export function currentFrame(
  root: HTMLElement,
  layout: LayoutOwner | undefined,
  sider: SiderOwner | undefined,
): { layout?: LayoutOwner; sider?: SiderOwner } {
  validateFrame(layout, sider);
  const current = nearestLayout(root, layout);
  const side = root.parentElement?.closest<HTMLElement>(
    '[data-antgo-component="layout"][data-antgo-layout-kind="sider"]',
  );
  if (!sider && side) throw Error("layout: missing current Sider context");
  if (sider && (!side || side.id !== sider.owner)) throw Error("layout: Sider owner mismatch");
  return {
    ...(current ? { layout: { owner: current.id } } : {}),
    ...(side ? { sider: { owner: side.id, collapsed: readSiderState(side)[0] } } : {}),
  };
}
export function readSiderState(root: HTMLElement): [boolean, boolean] {
  const match = /^(true|false)-(true|false)$/.exec(root.dataset.antgoSemanticState ?? "");
  if (!match) throw Error("layout: invalid Sider state");
  return [match[1] === "true", match[2] === "true"];
}
