import {
  type AnchorContext,
  type FloatGroupContext,
  type LayoutContext,
  parseLayoutContext,
  parseTooltipUniqueProviderConfig,
} from "../generated/protocol";
import { currentAppContext, validateAppContext } from "./app-context";
import { currentAvatarContext, validateAvatarContext } from "./avatar-context";
import { currentFormVariantContext, validateFormVariantContext } from "./form-variant";
import { currentFrame, validateFrame } from "./layout-frame";
import { currentRadioContext } from "./radio-context";
import { currentGridLayout, validateGridContext } from "./responsive";
import { semanticCSS } from "./semantic-styles";

function validateFloatGroupContext(frame: FloatGroupContext | undefined): void {
  if (!frame) return;
  semanticCSS(
    "float-group-context",
    [{ key: "group", classNames: frame.classNames, styles: frame.styles }],
    ["root", "icon", "content"],
  );
}
export function validateAnchorContext(frame: AnchorContext | undefined): void {
  if (!frame) return;
  if (!frame.owner || /[\t\n\r \0]/.test(frame.owner)) throw Error("anchor: invalid context owner");
  if (!["vertical", "horizontal"].includes(frame.direction))
    throw Error("anchor: invalid context direction");
  if (frame.semantics.key !== "static") throw Error("anchor: invalid context semantic state");
  semanticCSS("anchor-context", [frame.semantics], ["root", "item", "itemTitle", "indicator"]);
}
export function readLayout(root: HTMLElement, current = false): LayoutContext {
  const value = parseLayoutContext(JSON.parse(root.dataset.antgoLayout ?? ""));
  validateAppContext(value.app);
  validateAppContext(value.tooltipProvider?.app);
  if (current) {
    const app = currentAppContext(root);
    if (app) value.app = app;
    else delete value.app;
  }
  validateAnchorContext(value.anchor);
  validateAnchorContext(value.tooltipProvider?.anchor);
  if (value.compact && !["", "small", "medium", "middle", "large"].includes(value.compact.size))
    throw Error("compact: invalid size");
  if ((value.tooltipUnique === "") !== (value.tooltipProvider === undefined))
    throw Error("tooltip: invalid Provider context");
  if (value.tooltipProvider) {
    const provider = value.tooltipProvider;
    validateFloatGroupContext(provider.floatGroup);
    if (!provider.theme) throw Error("tooltip: missing Provider theme");
    validateGridContext(provider.grid);
    validateAvatarContext(provider.avatar);
    validateFormVariantContext(provider.formVariant);
    if (current) {
      const id = `antgo-tooltip-provider-${sha256(new TextEncoder().encode(value.tooltipUnique))}`;
      const marker = document.getElementById(id);
      if (
        !(marker instanceof HTMLTemplateElement) ||
        !marker.isConnected ||
        marker.dataset.antgoTooltipProvider !== value.tooltipUnique ||
        parseTooltipUniqueProviderConfig(JSON.parse(marker.dataset.antgoProps ?? "")).group !==
          value.tooltipUnique ||
        marker.dataset.antgoTheme !== provider.theme
      )
        throw Error("tooltip: missing live Provider origin");
      const raw = currentFormVariantContext(marker, provider.formVariant, true);
      if (raw) provider.formVariant = raw;
      else delete provider.formVariant;
    }
    validateFrame(provider.layout, provider.sider);
  }
  validateAvatarContext(value.avatar);
  validateFloatGroupContext(value.floatGroup);
  validateFormVariantContext(value.formVariant);
  const formVariant = currentFormVariantContext(root, value.formVariant, current);
  if (formVariant) value.formVariant = formVariant;
  const avatar = currentAvatarContext(root, value.avatar);
  if (avatar) value.avatar = avatar;
  validateGridContext(value.grid);
  validateFrame(value.layout, value.sider);
  const radio = currentRadioContext(root, value.radio, current);
  if (radio) value.radio = radio;
  if (current) {
    const grid = currentGridLayout(root, value.grid);
    if (grid) value.grid = grid;
    const frame = currentFrame(root, value.layout, value.sider);
    if (frame.layout) value.layout = frame.layout;
    if (frame.sider) value.sider = frame.sider;
  }
  return value;
}

import { sha256 } from "./sha256";
export function validateCompactAttributes(root: HTMLElement): void {
  const orientation = root.dataset.antgoCompact;
  if (orientation === undefined) return;
  if (
    !["horizontal", "vertical"].includes(orientation) ||
    !["true", "false"].includes(root.dataset.antgoCompactFirst ?? "") ||
    !["true", "false"].includes(root.dataset.antgoCompactLast ?? "")
  )
    throw Error("compact: invalid item state");
}
