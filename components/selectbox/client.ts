import { clippedMeasurementCSS, measureAlign } from "../../internal/browser/floating/measure";
import {
  type JSONValue,
  parseSelectBoxConfig,
  type SemanticState,
  type TooltipAlign,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  observeBaseSelectParent,
  readBaseSelectParent,
  validateBaseSelectFrame,
} from "../../internal/browser/shared/base-select-parent";
import { readSizeBinding } from "../../internal/browser/shared/binding";
import { validateCompactAttributes } from "../../internal/browser/shared/compact";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import {
  resolveVariant,
  validateVariantSource,
  variants,
} from "../../internal/browser/shared/form-variant";
import { latestFrame } from "../../internal/browser/shared/frame";
import { inputElement } from "../../internal/browser/shared/input-control";
import { registerInputParent } from "../../internal/browser/shared/input-parent";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import {
  afterNativeEvent,
  finishStoppedNativeEvent,
} from "../../internal/browser/shared/native-event";
import {
  calculateOverflow,
  getOverflowData,
  getOverflowItemStyle,
  type OverflowState,
} from "../../internal/browser/shared/overflow";
import { findDOMID } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  hasSelectParent,
  notifySelectParentChange,
  observeSelectParent,
  readSelectParentOptions,
  readSelectParentValue,
} from "../../internal/browser/shared/select-parent";
import {
  ownMutableStyle,
  ownSemanticStyle,
  prepareSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { createTargetResize } from "../../internal/browser/shared/target-resize";
import {
  calculateRange,
  calculateScrollTarget,
  createSizeGetter,
  getHeightCorrection,
  getSpinSize,
  keepInRange,
  type ScrollToState,
} from "../../internal/browser/shared/virtual-list";
import { mountVirtualScroll } from "../../internal/browser/shared/virtual-scroll";
import { resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/selectstyles/rules.json";
import {
  comboAriaSelected,
  comboBackfill,
  comboClear,
  comboInput,
  comboNoValue,
  comboSearch,
  comboSearchGate,
} from "../autocomplete/native_gen.mjs";
import { applyOptionAttributes, optionAttributes } from "./attributes";
import { registerSelectControl, selectControlInput } from "./control";
import {
  collectOptions,
  convert2LabelValues,
  createValueCache,
  type DraftValue,
  type FlatOption,
  fillFieldNames,
  flattenOptions,
  getCachedOption,
  injectPropsWithOption,
  type LabeledValue,
  type Option,
  type OptionValue,
  optionAccessibility,
  updateValueCache,
} from "./data";
import {
  contentID,
  declaredLabelSources,
  getOptionMeta,
  hydrateOptions,
  optionSourcePath,
  packLabel,
  packOption,
  registerContent,
  renderText,
  resolveValueContent,
  unpackLabel,
  unpackOption,
  validateCachedLabelSource,
} from "./metadata";
import { preparedLabels, readPopupTemplate, validatePreparedLabels } from "./prepared";
import {
  declarations,
  optionSemanticRules,
  optionStyleCSS,
  popupStyleCSS,
  tagLabel,
} from "./presentation";
import { type RenderSlot, renderedContent, renderSlot } from "./rendered";
import { mountRootWidth, projectRootWidth } from "./root-width";
import { resolveSearchOptions, splitSearchTokens } from "./search";
import { slotDefined, slotRenderable, slotValue } from "./slots";
import { suffixKey } from "./suffix";

// Input/open/value transitions follow @rc-component/select 1.12.1 BaseSelect,
// SelectInput and OptionList. Measurement and scrolling follow virtual-list
// 1.6.0; nonce rules replace its per-element inline presentation.
const parts = [
  "root",
  "prefix",
  "suffix",
  "input",
  "placeholder",
  "content",
  "item",
  "itemContent",
  "itemRemove",
  "clear",
  "popup.root",
  "popup.list",
  "popup.listItem",
];
const fixedSlotKeys = [
  "down",
  "prefix",
  "suffix",
  "loading",
  "search",
  "clear",
  "remove",
  "selected",
  "empty",
  "rest",
  "placeholder",
];
// Ant Design 6.7.4 select/mergedBuiltinPlacements overrides SelectTrigger's
// rc defaults. Its default popupOverflow is visible, with dynamic insets.
const selectPlacements: Record<string, TooltipAlign> = {};
const placementName = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
for (const [name, points, offset] of [
  ["bottomLeft", ["tl", "bl"], [0, 4]],
  ["bottomRight", ["tr", "br"], [0, 4]],
  ["topLeft", ["bl", "tl"], [0, -4]],
  ["topRight", ["br", "tr"], [0, -4]],
] as const)
  selectPlacements[name] = {
    points: [...points],
    offset: [...offset],
    adjustX: true,
    adjustY: true,
    shiftY: true,
    htmlRegion: "visible",
    dynamicInset: true,
  };

function read(root: HTMLElement, context: ComponentContext) {
  const c = parseSelectBoxConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (c.popupTemplate && (c.mode !== "combobox" || c.baseSelect !== undefined || c.renderer))
    throw Error("selectbox: invalid popup template owner");
  const popupTemplate = readPopupTemplate(root, c.popupTemplate);
  let placements = c.builtinPlacements ?? selectPlacements;
  if (!c.builtinPlacements && c.popupOverflow === "scroll") {
    placements = Object.fromEntries(
      Object.entries(selectPlacements).map(([name, item]) => [
        name,
        { ...item, htmlRegion: "scroll" },
      ]),
    );
  }
  if (c.sizeBinding) readSizeBinding(context.models, c.sizeBinding);
  if (
    c.placementBinding &&
    !Object.hasOwn(placements, String(context.models.read(c.placementBinding, "string")))
  )
    throw Error("selectbox: invalid bound placement");
  if (c.hideSelected && c.mode !== "multiple")
    throw Error("selectbox: HideSelected requires multiple mode");
  if (!Object.hasOwn(placements, c.placement)) throw Error("selectbox: missing placement");
  for (const [name, placement] of Object.entries(placements))
    if (!placementName.test(name) || placement.points?.length !== 2)
      throw Error("selectbox: invalid builtin placement");
  validateDOMEvents(c.events);
  if (c.filterExpr) validateExpression(c.filterExpr, false);
  if (c.filterSort) validateExpression(c.filterSort, false);
  if (c.tokenSeparatorExpr) {
    validateExpression(c.tokenSeparatorExpr, false);
    if (c.tokenSeparators.length)
      throw Error("selectbox: tokenSeparators array and expression are mutually exclusive");
  }
  if (
    (typeof c.popupMatchSelectWidth !== "boolean" && typeof c.popupMatchSelectWidth !== "number") ||
    (typeof c.popupMatchSelectWidth === "number" && !Number.isFinite(c.popupMatchSelectWidth))
  )
    throw Error("selectbox: invalid popup width");
  if (
    c.maxTagCount !== undefined &&
    c.maxTagCount !== "responsive" &&
    (typeof c.maxTagCount !== "number" || !Number.isFinite(c.maxTagCount))
  )
    throw Error("selectbox: invalid tag count");
  declarations(c.popupStyle);
  if (c.suffixConditions && c.providerSuffixConditions)
    throw Error("selectbox: suffix has multiple owners");
  const conditions = c.suffixConditions ?? c.providerSuffixConditions ?? [];
  for (const condition of conditions) validateExpression(condition, false);
  const slotKeys = [...fixedSlotKeys, ...conditions.map((_, index) => `suffix-case-${index}`)];
  if (
    Object.keys(c.presentation).length !== slotKeys.length ||
    Object.keys(c.presentation).some((key) => !slotKeys.includes(key))
  )
    throw Error("selectbox: invalid presentation slots");
  const sources = new Map<string, string>();
  for (const source of root.querySelectorAll<HTMLTemplateElement>(
    ":scope > template[data-antgo-select-slot-source]",
  )) {
    const key = source.dataset.antgoSelectSlotSource,
      id = source.dataset.antgoSelectSlotId;
    if (!key || !id || !slotKeys.includes(key) || sources.has(key))
      throw Error("selectbox: invalid presentation source");
    sources.set(key, id);
  }
  for (const key of slotKeys) {
    const slot = c.presentation[key];
    if (!slot) throw Error("selectbox: missing presentation slot");
    const present = ["text", "number", "boolean", "content"].filter((name) =>
      Object.hasOwn(slot, name),
    );
    const expected = { text: "text", number: "number", bool: "boolean", element: "content" }[
      slot.kind as "text" | "number" | "bool" | "element"
    ];
    const remoteRest = key === "rest" && (c.renderer?.tag || c.renderer?.rest);
    const declaredRemoteRest =
      remoteRest && !sources.has(key) && slot.content === `${root.id}-slot-rest`;
    if (
      present.length !== (expected ? 1 : 0) ||
      (expected && present[0] !== expected) ||
      (slot.kind === "element" &&
        (!slot.content || (!declaredRemoteRest && sources.get(key) !== slot.content))) ||
      (slot.kind !== "element" && sources.has(key))
    )
      throw Error("selectbox: invalid presentation slot value");
  }
  validatePreparedLabels(root, c.preparedContent, c.virtual && c.popupMatchSelectWidth !== false);
  const prefix = componentPrefix(root);
  validateCompactAttributes(root);
  validateVariantSource(root, c.variantSource, context.parentOf);
  const variantKeys = c.variantSource.explicit
    ? [c.variantSource.explicit]
    : c.variantSource.borderless
      ? ["borderless"]
      : variants;
  const statuses =
    !c.status &&
    !root.hasAttribute("data-antgo-status-explicit") &&
    root.hasAttribute("data-antgo-field-status")
      ? ["", "success", "warning", "error", "validating"]
      : [c.status];
  const disabledKeys = !c.disabled && c.disabledWhen ? [false, true] : [c.disabled];
  const stateKeys = disabledKeys.flatMap((disabled) =>
    variantKeys.flatMap((variant) => statuses.map((status) => `${disabled}:${variant}:${status}`)),
  );
  if (
    c.semantics.length !== stateKeys.length ||
    !stateKeys.every((key, index) => c.semantics[index]?.key === key)
  )
    throw Error("selectbox: invalid finite semantics");

  const input = selectControlInput(root);
  const content = root.querySelector<HTMLElement>(
    `:scope > [data-antgo-part="select-content"][data-antgo-semantic-part-owner="${quote(root.id)}"]`,
  );
  const customInputRoot = c.customInput
    ? root.querySelector<HTMLElement>(`[id="${quote(c.customInput.root)}"]`)
    : undefined;
  if (
    c.customInput &&
    (c.mode !== "combobox" ||
      !customInputRoot ||
      customInputRoot.dataset.antgoComponent !== "input" ||
      inputElement(customInputRoot) !== input ||
      input.id !== c.customInput.id ||
      !content?.contains(customInputRoot) ||
      input.dataset.antgoComboboxOwner !== root.id)
  )
    throw Error("selectbox: invalid custom input owner");

  const downIcon = root.querySelector<HTMLTemplateElement>(
    ':scope > template[data-antgo-part="select-down-icon"]',
  );
  const suffix = root.querySelector<HTMLElement>(':scope > [data-antgo-part="select-suffix"]');

  if (
    !input ||
    !content ||
    !(downIcon instanceof HTMLTemplateElement) ||
    (input.getAttribute("role") !== "combobox" && !c.customInput?.ownedAttrs?.includes("role")) ||
    root.dataset.antgoSemanticOwner !== root.id
  )
    throw Error("selectbox: invalid SSR structure");
  const baseOnly = c.baseSelect !== undefined;
  if (baseOnly && (!c.baseSelectComponent || !c.baseSelectParts?.length))
    throw Error("selectbox: missing BaseSelect parent identity");
  if (!baseOnly && (c.baseSelectComponent !== undefined || c.baseSelectParts !== undefined))
    throw Error("selectbox: unexpected BaseSelect parent identity");
  if (c.baseSelect !== undefined) validateBaseSelectFrame(readComputed(c.baseSelect));
  const semanticParts = c.baseSelectParts ?? parts;
  const parentValue = readSelectParentValue(root);
  let value: JSONValue | undefined;
  if (parentValue) value = parentValue.value;
  else if (c.binding) value = context.models.source(c.binding).value;
  else value = c.value;
  const fields = fillFieldNames(c.fieldNames);
  const options = hydrateOptions(c.options, c.optionMetadata, fields);
  if (c.optionsExpr) {
    if (baseOnly || c.renderer || c.optionsSource || options.length || !c.searchEnabled)
      throw Error("selectbox: conflicting local suggestions");
    validateExpression(c.optionsExpr, false);
  }
  if (c.optionsSource) {
    if (baseOnly || c.renderer || !c.searchEnabled || c.optionsSource.binding.kind !== "query")
      throw Error("selectbox: invalid options source");
    context.models.get(c.optionsSource.model);
  }
  const data = collectOptions(options, fields, c.optionFilterProp, c.optionLabelProp);
  if (!baseOnly)
    convert2LabelValues(
      (c.mode && value === null ? [] : value) as DraftValue | DraftValue[],
      data.valueOptions,
      fields,
      c.optionLabelProp,
    );
  const semanticPlan = prepareSemanticStyle(root.id, c.semantics, semanticParts, {
    ownedParts: true,
    ownerWeight: 6,
  });
  const optionSemanticPlan = prepareSemanticStyle(
    root.id,
    c.semantics,
    semanticParts,
    {
      ownedParts: true,
      ownerWeight: 6,
      partSuffix: { "popup.listItem": ":not([data-antgo-select-option-style])" },
    },
    undefined,
    optionSemanticRules(root.id, options, fields, c.semantics),
  );
  return {
    c,
    popupTemplate,
    placements,
    prefix,
    input,
    customInputRoot,
    content,
    downIcon,
    suffix,
    fields,
    semanticPlan,
    optionSemanticPlan,
    ordinaryCSS: optionStyleCSS(root.id, options, fields),
    popupCSS: popupStyleCSS(root.id, c.semantics, c.popupStyle, c.popupMatchSelectWidth),
    data,
    labelSources: declaredLabelSources(options, fields),
    maxTagCount: c.maxTagCount as number | "responsive" | undefined,
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (previous !== undefined && (!isRecord(previous) || !("rootWidth" in previous)))
    throw Error("selectbox: invalid root width snapshot");
  projectRootWidth(root, previous === undefined ? undefined : previous.rootWidth, preserve);
}

// Keep surviving nodes connected. Replacing or re-appending an unchanged
// pointer target between mousedown and mouseup can cancel its native click.
function reconcileChildren(parent: HTMLElement, children: readonly Node[]): void {
  const wanted = new Set(children);
  for (const node of [...parent.childNodes]) if (!wanted.has(node)) node.remove();
  let cursor = parent.firstChild;
  for (const node of children) {
    if (node === cursor) cursor = cursor.nextSibling;
    else parent.insertBefore(node, cursor);
  }
}
function attribute(node: HTMLElement, name: string, value: string | null): void {
  if (node.getAttribute(name) === value) return;
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
}
function textContent(node: HTMLElement, value: string): void {
  if (node.textContent !== value) node.textContent = value;
}
function checkableActivation(event: MouseEvent, option: HTMLElement): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const control = target instanceof HTMLInputElement ? target : target.closest("label")?.control;
  return (
    control instanceof HTMLInputElement &&
    (control.type === "checkbox" || control.type === "radio") &&
    option.contains(control)
  );
}

// Snapshot keys distinguish unset from null and preserve string/number identity.
function keyState(value: OptionValue): JSONValue[] {
  return value === undefined ? [] : [value];
}
function stateKey(value: unknown): OptionValue {
  if (!Array.isArray(value) || value.length > 1) throw Error("selectbox: invalid cached key");
  if (!value.length) return undefined;
  const key = value[0];
  if (key === null || typeof key === "string" || (typeof key === "number" && Number.isFinite(key)))
    return key;
  throw Error("selectbox: invalid cached key");
}
function scrollSnapshot(state: ScrollToState | null): JSONValue {
  if (state === null) return null;
  if (typeof state.offset !== "number")
    throw Error("selectbox: scroll snapshot requires a numeric offset");
  return {
    times: state.times,
    index: state.index,
    key: keyState(state.key as OptionValue),
    offset: state.offset,
    ...(state.originAlign === undefined ? {} : { originAlign: state.originAlign }),
    ...(state.targetAlign === undefined ? {} : { targetAlign: state.targetAlign }),
    ...(state.lastTop === undefined ? {} : { lastTop: state.lastTop }),
  };
}
function readScrollSnapshot(value: unknown): ScrollToState | null {
  if (value === null) return null;
  const keys = ["times", "index", "key", "offset", "originAlign", "targetAlign", "lastTop"];
  if (
    !isRecord(value) ||
    Reflect.ownKeys(value).some((key) => typeof key !== "string" || !keys.includes(key)) ||
    !Object.hasOwn(value, "key") ||
    !Number.isInteger(value.times) ||
    (value.times as number) < 0 ||
    (value.times as number) > 10 ||
    typeof value.index !== "number" ||
    !Number.isFinite(value.index) ||
    typeof value.offset !== "number" ||
    !Number.isFinite(value.offset)
  )
    throw Error("selectbox: invalid pending scroll snapshot");
  for (const name of ["originAlign", "targetAlign"])
    if (Object.hasOwn(value, name) && !["auto", "top", "bottom"].includes(value[name] as string))
      throw Error("selectbox: invalid scroll alignment snapshot");
  if (
    Object.hasOwn(value, "lastTop") &&
    value.lastTop !== null &&
    (typeof value.lastTop !== "number" || !Number.isFinite(value.lastTop))
  )
    throw Error("selectbox: invalid scroll position snapshot");
  return {
    times: value.times as number,
    index: value.index,
    key: stateKey(value.key),
    offset: value.offset,
    ...(Object.hasOwn(value, "originAlign")
      ? { originAlign: value.originAlign as "auto" | "top" | "bottom" }
      : {}),
    ...(Object.hasOwn(value, "targetAlign")
      ? { targetAlign: value.targetAlign as "auto" | "top" | "bottom" }
      : {}),
    ...(Object.hasOwn(value, "lastTop") ? { lastTop: value.lastTop as number | null } : {}),
  };
}
type PopupGeometry = {
  left: number | null;
  top: number | null;
  right: number | null;
  bottom: number | null;
  arrowX: number;
  arrowY: number;
  placement: string;
};
function readPopupGeometry(value: unknown): PopupGeometry | null {
  if (value === null) return null;
  const keys = ["left", "top", "right", "bottom", "arrowX", "arrowY", "placement"];
  if (
    !isRecord(value) ||
    Reflect.ownKeys(value).length !== keys.length ||
    Reflect.ownKeys(value).some((key) => typeof key !== "string" || !keys.includes(key)) ||
    typeof value.placement !== "string" ||
    (value.placement !== "" && !placementName.test(value.placement)) ||
    [value.arrowX, value.arrowY].some((v) => typeof v !== "number" || !Number.isFinite(v)) ||
    [value.left, value.top, value.right, value.bottom].some(
      (v) => v !== null && (typeof v !== "number" || !Number.isFinite(v)),
    ) ||
    (value.left === null) === (value.right === null) ||
    (value.top === null) === (value.bottom === null)
  )
    throw Error("selectbox: invalid popup geometry snapshot");
  return { ...value } as PopupGeometry;
}
type SelectionMemo = { mode: string; values: Set<OptionValue>; search?: string };
function memoState(memo: SelectionMemo | undefined): JSONValue {
  if (!memo) return null;
  return {
    mode: memo.mode,
    values: [...memo.values].map(keyState),
    ...(memo.search === undefined ? {} : { search: memo.search }),
  };
}
function readMemo(value: unknown, aria: boolean): SelectionMemo | undefined {
  if (value === null) return undefined;
  if (
    !isRecord(value) ||
    !["", "multiple", "tags", "combobox"].includes(value.mode as string) ||
    !Array.isArray(value.values) ||
    (aria ? typeof value.search !== "string" : value.search !== undefined)
  )
    throw Error("selectbox: invalid option selection memo");
  const values = new Set(value.values.map(stateKey));
  if (values.size !== value.values.length) throw Error("selectbox: duplicate selection memo value");
  return {
    mode: value.mode as string,
    values,
    ...(aria ? { search: value.search as string } : {}),
  };
}
type SelectionView = {
  item: LabeledValue;
  tag: HTMLSpanElement;
  content: HTMLSpanElement;
  remove?: HTMLSpanElement;
};
type LabelPaint = {
  target: HTMLElement;
  label: unknown;
  role: "option" | "selection";
  render?: RenderSlot;
};
type OverflowTarget =
  | { kind: "item"; key: unknown }
  | { kind: "container" | "prefix" | "suffix" | "rest" };
function labelTitle(item: LabeledValue | undefined): string | null {
  if (typeof item?.title === "string" || typeof item?.title === "number") return String(item.title);
  if (typeof item?.label === "string" || typeof item?.label === "number") return String(item.label);
  return null;
}
function jsonFields(value: Record<string, unknown>): Record<string, JSONValue> {
  // Options and scalar labels originate in the validated JSON descriptor. Cache
  // fills add undefined fields; JSON omits these just as the source data does.
  return JSON.parse(JSON.stringify(value)) as Record<string, JSONValue>;
}

const mountSelect: Mount = (root, context) =>
  lifecycle((owner) => {
    const {
      c,
      popupTemplate,
      placements,
      prefix,
      input,
      customInputRoot,
      content,
      downIcon,
      suffix: initialSuffix,
      fields,
      semanticPlan,
      optionSemanticPlan,
      ordinaryCSS,
      popupCSS,
      maxTagCount,
      data: initialData,
      labelSources,
    } = read(root, context);
    const rtl = root.dir === "rtl" || root.dataset.antgoSelectDirection === "rtl";
    const baseOnly = c.baseSelect !== undefined;
    const mountedBaseParent = baseOnly ? readBaseSelectParent(root) : undefined;
    if (baseOnly && !mountedBaseParent) throw Error("selectbox: missing BaseSelect parent");
    const baseParent = () => {
      if (!mountedBaseParent) throw Error("selectbox: missing BaseSelect parent");
      return mountedBaseParent;
    };
    let baseView = c.baseSelect === undefined ? undefined : readComputed(c.baseSelect);
    if (baseOnly) validateBaseSelectFrame(baseView);
    const baseFrame = () => {
      const frame = baseParent().frame();
      validateBaseSelectFrame(frame);
      return frame;
    };
    const familyPrefix = mountedBaseParent?.prefix;
    const cascader = c.baseSelectComponent === "cascader";
    const customTag = !!c.renderer?.tag || !!c.baseSelectTag;
    const releaseBasePopup = (node: HTMLElement) => {
      const errors: unknown[] = [];
      for (const action of [() => baseParent().destroyPopup(), () => context.destroyOwned(node)]) {
        try {
          action();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length)
        throw new AggregateError(errors, "selectbox: BaseSelect popup cleanup failed");
    };
    let base = initialData;
    let parentOptionsSignature: string | undefined;
    const themeID = root.dataset.antgoTheme ?? "";
    const rootPrefix = context.themes.graph.require(themeID).settings.prefixCls;
    let namespace = context.themes.graph.require(themeID).namespace;
    const refreshStructure = () => {
      const theme = context.themes.graph.require(themeID);
      if (namespace.key !== theme.namespace.key) root.classList.remove(namespace.key);
      namespace = theme.namespace;
      const hash = styleHashClass(
        namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (c.hashClass && c.hashClass !== hash) root.classList.remove(c.hashClass);
      c.hashClass = hash;
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "selectbox",
          rules.component,
          prefix,
          hash,
          namespace.prefix,
          context,
          rootPrefix,
          theme.settings.iconPrefixCls,
        );
    };
    refreshStructure();
    if (semanticPlan.css || optionSemanticPlan.css) {
      // Validate the exact SSR plan before installing browser CSSOM frontiers.
      const owned = semanticPlan.own(root);
      owner.cleanup(owned.dispose);
      owned.write(optionSemanticPlan);
    }
    owner.cleanup(ownSemanticStyle(root, ordinaryCSS, "motion", "select-presentation"));
    owner.cleanup(ownSemanticStyle(root, popupCSS, "motion", "select-popup-semantic"));
    const popupSelector = `[data-antgo-select-popup="${quote(root.id)}"]`;
    // A theme change can load the dropdown's offscreen defaults after this sheet.
    // Keep measured geometry above those defaults and below user popup styles.
    const geometrySelector = popupSelector.repeat(2);
    // BaseSelect renders its live announcement immediately before the trigger.
    // Keep it out of the option list and of the selection's accessible name.
    const polite = root.ownerDocument.createElement("span");
    polite.setAttribute("aria-live", "polite");
    polite.dataset.antgoSelectLive = root.id;
    const politeCSS = `[data-antgo-select-live="${quote(root.id)}"]{width:0;height:0;position:absolute;overflow:hidden;opacity:0}`;
    owner.cleanup(() => polite.remove());
    const initialGeometry = `${geometrySelector}{left:-1000vw;top:-1000vh;right:auto;bottom:auto}`;
    const presentation = ownMutableStyle(root, "select", initialGeometry);
    owner.cleanup(() => presentation.dispose());
    const selectedSemantic = c.semantics.find(
      (state) => state.key === root.dataset.antgoSemanticState,
    );
    if (!selectedSemantic) throw Error("selectbox: invalid semantic state");
    let semantic: SemanticState = selectedSemantic;
    const rootWidthHints = c.semantics.flatMap((state) =>
      state.styles.flatMap((style) =>
        style.part === "root" && style.properties.width ? [style.properties.width] : [],
      ),
    );
    const rootWidth = mountRootWidth(root, () => rootWidthHints);
    owner.cleanup(rootWidth.dispose);
    const feedback = c.hasFeedback
      ? root.querySelector<HTMLElement>(
          `:scope > [data-antgo-part="form-feedback"][data-antgo-feedback-owner="${quote(root.dataset.antgoStatusOwner ?? "")}"], :scope > [data-antgo-part="select-suffix"] > [data-antgo-part="form-feedback"][data-antgo-feedback-owner="${quote(root.dataset.antgoStatusOwner ?? "")}"]`,
        )
      : undefined;
    if (c.hasFeedback && !feedback) throw Error("selectbox: missing Form feedback");

    const applyPart = (node: HTMLElement, part: string, classes: string, suffix = "") => {
      attribute(node, "data-antgo-semantic-part", part);
      attribute(node, "data-antgo-semantic-part-owner", root.id);
      const className = [classes, semantic.classNames[part], suffix].filter(Boolean).join(" ");
      if (node.className !== className) node.className = className;
    };
    const multiple = c.mode === "multiple" || c.mode === "tags";
    const combobox = c.mode === "combobox";
    const customOwned = new Set(c.customInput?.ownedAttrs ?? []);
    const virtual = c.virtual && c.popupMatchSelectWidth !== false;
    let initialSearchEffectDone = false;
    const preparedAtomicContent = !!(
      combobox ||
      c.preparedContent ||
      c.renderer ||
      c.ownsPresentationContent ||
      c.filterExpr ||
      c.filterSort ||
      c.optionsExpr ||
      c.tokenSeparatorExpr ||
      c.suffixConditions ||
      c.providerSuffixConditions
    );
    const atomicContent = () => preparedAtomicContent || hasSelectParent(root);
    let suffix = initialSuffix ?? undefined;
    let affixPrefix =
      root.querySelector<HTMLElement>(':scope > [data-antgo-part="select-prefix"]') ?? undefined;
    let value: unknown = logicalValue(c.valueCodec, c.value);
    let search = c.searchValue;
    let localSuggestions:
      | { query: string; options: { value: string; label: string }[] }
      | undefined;
    let optionsAttempt: string | undefined;
    let optionsPending: object | undefined;
    let optionsError = false;
    const loading = () => c.loading || optionsPending !== undefined;
    const requestOptions = () => {
      const source = c.optionsSource;
      if (!source) return;
      if (!open || disabled) {
        if (optionsPending) context.events.cancel(root, "select.options");
        const wasPending = optionsPending !== undefined;
        optionsPending = undefined;
        optionsAttempt = undefined;
        optionsError = false;
        if (wasPending) repaint = true;
        return;
      }
      if (composing || optionsAttempt === search) return;
      const query = search;
      context.events.afterCommit(() => {
        if (
          owner.signal.aborted ||
          !open ||
          disabled ||
          composing ||
          search !== query ||
          optionsAttempt === query
        )
          return;
        const request = {};
        optionsAttempt = query;
        optionsPending = request;
        optionsError = false;
        refresh();
        const current = () =>
          !owner.signal.aborted &&
          open &&
          !disabled &&
          search === query &&
          optionsPending === request;
        void context.events
          .request(root, "select.options", source.binding, { search: query }, current)
          .catch((error: unknown) => {
            if (current() && !(error instanceof DOMException && error.name === "AbortError")) {
              optionsError = true;
              context.report(error);
            }
          })
          .finally(() => {
            if (optionsPending !== request) return;
            optionsPending = undefined;
            refresh();
          });
      });
    };
    let activeValue: string | null = null;
    let inputChanged = false;
    let comboValueSignature: string | undefined;
    let customInputParent: ReturnType<typeof registerInputParent> | undefined;
    let open = c.open;
    let disabled = c.disabled;
    let cache = createValueCache();
    let labels: LabeledValue[] = [];
    let selectedMemo: SelectionMemo | undefined;
    let ariaMemo: SelectionMemo | undefined;
    let flattened: FlatOption[] = [];
    let keySource: FlatOption[] | undefined,
      windowKeys: unknown[] = [];
    let paintedTop: number | undefined;
    let displayOptions: FlatOption[] = [];
    let active = -1;
    let currentNativeEvent: Event | undefined;
    let navigationBatch: { active: number } | undefined;
    let activeTask: object | undefined;
    const notifyActive = () => {
      if (!c.onActive) return;
      // A missing option's value remains undefined; an absent row is null.
      const row = flattened[active];
      const activeValue = row ? row.value : null;
      const source = currentNativeEvent;
      context.events.afterCommit(() => {
        const task = {};
        activeTask = task;
        afterNativeEvent(source, () => {
          if (owner.signal.aborted || activeTask !== task || !c.onActive) return;
          activeTask = undefined;
          context.events.emit(root, "select.active", c.onActive, {
            value: computedValue(activeValue),
          });
        });
      });
    };
    const activate = (index: number, source: "keyboard" | "mouse" = "mouse") => {
      active = index;
      if (combobox) {
        const row = flattened[index];
        const next = comboBackfill(c.backfill ?? false, row ? row.value : null, source);
        if (next !== undefined && next !== activeValue) {
          activeValue = next;
          inputChanged = false;
        }
      }
      if (selectedMemo) notifyActive();
    };
    let composing = false;
    const compositionSnapshot = () => ({
      value: search,
      values: labels.map((item) => item.value),
      count: display().length,
      open: visible(),
    });
    let compositionSearch: ReturnType<typeof compositionSnapshot> | undefined;
    let pasted: string | null = null;
    let keyLock = false;
    let clearLock: boolean | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | undefined;
    let closeChannel: MessageChannel | undefined;
    let closeGeneration = 0;
    let closeInside = false;
    let clearUntil = 0;
    let optionsLocked = false;
    let previousSearch: string | undefined;
    let previousCount = -1;
    let previouslyOpen = false;
    let updating = 0;
    let projecting = 0;
    let transacting = false;
    let rollingBack = false;
    let repaint = false;
    let painting = false;
    let popup: HTMLDivElement | undefined;
    let popupContent: HTMLDivElement | undefined;
    let list: HTMLDivElement | undefined;
    const menuAnchor =
      c.renderer?.popup || popupTemplate ? document.createComment("select-option-list") : null;
    const menuParent = () => {
      if (!menuAnchor) return baseOnly ? undefined : popupContent;
      const parent = menuAnchor.parentElement;
      return popup && parent && popup.contains(menuAnchor) ? parent : undefined;
    };
    let holder: HTMLDivElement | undefined;
    let restoredScroll: { node: HTMLDivElement; top: number; left: number } | undefined;
    let spacer: HTMLDivElement | undefined;
    let items: HTMLDivElement | undefined;
    let accessible: HTMLDivElement | undefined;
    let scrollbar: HTMLDivElement | undefined;
    let thumb: HTMLDivElement | undefined;
    let releasePortal: (() => void) | undefined;
    let releaseVariables: (() => void) | undefined;
    let frame = 0;
    let scrollState: ScrollToState | null = null;
    let windowSearch = search;
    let restoreWindow = false;
    let scrollHeight = 0;
    // rc-virtual-list keeps its logical offset when the retained popup has no layout box.
    let scrollOffset = 0;
    let inVirtual = false;
    let useVirtual = false;
    let maxScrollHeight = Number.NaN;
    let scrollbarVisible = c.showScrollBar ?? true;
    let scrollbarTimer: ReturnType<typeof setTimeout> | undefined;
    let scrollbarUntil = 0;
    let dragging: { y: number; top: number } | undefined;
    const heights = Object.create(null) as Record<PropertyKey, number | undefined>;
    const changedHeights = new Map<unknown, number | undefined>();
    const selectionViews = new Map<HTMLElement, SelectionView>();
    let singleSelection =
      content.querySelector<HTMLElement>(":scope > [data-antgo-select-custom-selection]") ??
      undefined;
    let valueHolder =
      content.querySelector<HTMLDivElement>(':scope > [data-antgo-part="select-value"]') ??
      undefined;
    let placeholderHolder =
      content.querySelector<HTMLDivElement>(
        ':scope > [data-antgo-part="select-placeholder-holder"]',
      ) ?? undefined;
    let rest =
      content.querySelector<HTMLDivElement>(':scope > [data-antgo-part="select-rest"]') ??
      undefined;
    let restTag = rest?.querySelector<HTMLSpanElement>(":scope > span") ?? undefined;
    let restContent =
      restTag?.querySelector<HTMLSpanElement>(':scope > [data-antgo-part="select-rest-content"]') ??
      undefined;
    if (c.renderer?.tag) restContent = restTag;
    let overflowState: OverflowState = {
      displayCount: null,
      suffixFixedStart: null,
      restReady: false,
    };
    let overflowContainerWidth: number | null = null;
    const overflowWidths = new Map<unknown, number>();
    let overflowPrefixWidth: number | null = 0,
      overflowSuffixWidth: number | null = 0,
      overflowRestWidth: number | null = 0,
      overflowPreviousRestWidth: number | null = 0;
    let overflowChannel: MessageChannel | undefined;
    let overflowUpdates: (() => void)[] = [];
    const overflowTargets = new Map<HTMLElement, OverflowTarget>();
    const overflowSizes = new Map<
      HTMLElement,
      { width: number; height: number; offsetWidth: number; offsetHeight: number }
    >();
    const queueOverflow = (change: () => void) => {
      overflowUpdates.push(change);
      if (overflowChannel) return;
      const channel = new MessageChannel();
      overflowChannel = channel;
      channel.port1.onmessage = () => {
        channel.port1.close();
        channel.port2.close();
        if (overflowChannel !== channel || owner.signal.aborted) return;
        overflowChannel = undefined;
        const changes = overflowUpdates;
        overflowUpdates = [];
        update(() => {
          for (const change of changes) change();
        });
      };
      channel.port2.postMessage(null);
    };
    const overflowResize = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const node = entry.target;
        if (!(node instanceof HTMLElement)) continue;
        const target = overflowTargets.get(node);
        if (!target) continue;
        const rect = node.getBoundingClientRect();
        const size = {
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
          offsetWidth: node.offsetWidth,
          offsetHeight: node.offsetHeight,
        };
        const old = overflowSizes.get(node);
        if (
          old &&
          old.width === size.width &&
          old.height === size.height &&
          old.offsetWidth === size.offsetWidth &&
          old.offsetHeight === size.offsetHeight
        )
          continue;
        overflowSizes.set(node, size);
        const width = size.offsetWidth === Math.round(rect.width) ? rect.width : size.offsetWidth;
        const containerWidth = node.clientWidth;
        const previousRestWidth = overflowRestWidth;
        queueOverflow(() => {
          if (overflowTargets.get(node) !== target) return;
          if (target.kind === "container") overflowContainerWidth = containerWidth;
          else if (target.kind === "item") overflowWidths.set(target.key, width);
          else if (target.kind === "prefix") overflowPrefixWidth = width;
          else if (target.kind === "suffix") overflowSuffixWidth = width;
          else {
            overflowRestWidth = width;
            overflowPreviousRestWidth = previousRestWidth;
          }
        });
      }
    });
    owner.cleanup(() => {
      overflowResize.disconnect();
      overflowChannel?.port1.close();
      overflowChannel?.port2.close();
      overflowUpdates = [];
    });
    let singleText = [...content.childNodes].find((node): node is Text => node instanceof Text);
    const instances = new Map<HTMLElement, FlatOption>();
    const activationTasks = new Set<MessageChannel>();
    owner.cleanup(() => {
      for (const channel of activationTasks) {
        channel.port1.close();
        channel.port2.close();
      }
      activationTasks.clear();
    });
    const afterNativeActivation = (
      event: MouseEvent,
      node: HTMLElement,
      action: () => void,
      valid = () => true,
    ) => {
      if (!checkableActivation(event, node)) {
        action();
        return;
      }
      const channel = new MessageChannel();
      activationTasks.add(channel);
      channel.port1.onmessage = () => {
        channel.port1.close();
        channel.port2.close();
        activationTasks.delete(channel);
        if (!owner.signal.aborted && node.isConnected && valid()) action();
      };
      channel.port2.postMessage(null);
    };
    const optionViews = new WeakMap<
      HTMLElement,
      { content: HTMLDivElement; mark?: HTMLSpanElement }
    >();
    const accessibleRows = new Map<number, HTMLDivElement>();
    let accessibleSource: FlatOption[] | undefined;
    let accessibleInfo: ReturnType<typeof optionAccessibility>;
    const accessibleGroups = new WeakMap<FlatOption, HTMLDivElement>();
    let emptyOption: HTMLDivElement | undefined;
    // A custom suffix, parent or search expression does not make a plain
    // option window stateful. Keep the transaction for actual owned content.
    const ownedWindow = () =>
      !!(c.preparedContent || (labels.length && contentID(slotValue(c.presentation.selected))));
    const optionResize = new ResizeObserver(() => {
      // Observation starts with a notification for every newly visible row.
      // Its height was already read by paintOptions.
      if (inVirtual && !c.renderer) {
        collectHeight();
        if (!changedHeights.size) return;
      }
      schedule();
    });
    owner.cleanup(() => optionResize.disconnect());
    const targetResize = createTargetResize(root, owner.signal, () => {
      syncPopupSize();
      schedule();
    });
    owner.cleanup(() => targetResize.dispose());
    let geometry: PopupGeometry | null = null;
    let popupWidth = 0;
    let suffixKind: string | undefined;
    // Keep the builtin down icon already emitted by SSR until its kind changes.
    if (
      initialSuffix &&
      c.showArrow &&
      !slotDefined(c.presentation.suffix) &&
      !slotDefined(c.presentation.down) &&
      !loading() &&
      !initialSuffix.hasAttribute("data-antgo-select-custom-selection")
    )
      suffixKind = "down";
    let virtualCSS = "";
    let measurement = "";
    let inputCSS = "";
    let inputMeasurement: { value: string; width: number } | null = null;
    let placeholder =
      content.querySelector<HTMLElement>(
        `:scope > [data-antgo-part="select-placeholder"], :scope > [data-antgo-part="select-placeholder-holder"] > [data-antgo-part="select-placeholder"]`,
      ) ?? undefined;
    let clear =
      root.querySelector<HTMLButtonElement>(':scope > [data-antgo-part="select-clear"]') ??
      undefined;
    const clearBindings = new WeakSet<HTMLButtonElement>();
    const removeBindings = new WeakSet<HTMLSpanElement>();
    let flips: Record<string, boolean> = {};
    let scrollbarCSS = "";
    let overflowCSS = "";
    let valueCSS = "";
    // Use the same inline-equivalent weight as owned option declarations.
    // The temporary width must override structure and semantic width normally,
    // while preserving author !important priority just like native inline style.
    const inputSelector = `[id="${quote(input.id)}"]`.repeat(9);
    const transBtnCSS = `[data-antgo-semantic-part-owner="${quote(root.id)}"][data-antgo-semantic-part="itemRemove"],${popupSelector} [class~="${quote(`${prefix}-item-option-state`)}"]{user-select:none;-webkit-user-select:none}`;
    const measureCSS = clippedMeasurementCSS(popupSelector);
    const geometryCSS = () => {
      if (geometry === null) return initialGeometry;
      const offset = (value: number | null) => (value === null ? "auto" : `${value}px`);
      return `${geometrySelector}{left:${offset(geometry.left)};top:${offset(geometry.top)};right:${offset(geometry.right)};bottom:${offset(geometry.bottom)};--arrow-x:${geometry.arrowX}px;--arrow-y:${geometry.arrowY}px}`;
    };
    const stretchCSS = () =>
      popupWidth
        ? `${geometrySelector}{${c.popupMatchSelectWidth === true ? "width" : "min-width"}:${popupWidth}px}`
        : "";
    const basePopupCSS = () => {
      if (!baseOnly || !baseView) return "";
      const style = (
        baseView as import("../../internal/browser/shared/base-select-parent").BaseSelectFrame
      ).popupStyle;
      if (!style) return "";
      const properties: Record<string, string> = {};
      for (const [name, value] of Object.entries(style)) {
        if (typeof value !== "string")
          throw Error("selectbox: BaseSelect popup style must use encoded CSS values");
        properties[
          name.startsWith("--")
            ? name
            : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
        ] = value;
      }
      return `${popupSelector.repeat(9)}{${declarations(properties)}}`;
    };
    const popupLayerCSS = () => {
      const base = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
        .zIndexPopupBase;
      if (typeof base !== "number") throw Error("selectbox: invalid z-index base");
      const layer = resolveZIndex(root, "SelectLike", base);
      return layer.zIndex === undefined ? "" : `${geometrySelector}{z-index:${layer.zIndex}}`;
    };
    const flushStyle = () =>
      presentation.write(
        `${geometryCSS()}${stretchCSS()}${virtualCSS}${measurement}${inputCSS}${scrollbarCSS}${overflowCSS}${valueCSS}${transBtnCSS}${measureCSS}${popupLayerCSS()}${basePopupCSS()}${politeCSS}`,
      );
    const visible = () => {
      if (!open || disabled) return false;
      if (baseOnly) {
        const frame =
          baseView as import("../../internal/browser/shared/base-select-parent").BaseSelectFrame;
        return (
          !frame.emptyOptions ||
          frame.notFoundContent === undefined ||
          (frame.notFoundContent !== null &&
            frame.notFoundContent !== false &&
            frame.notFoundContent !== "")
        );
      }
      return !!displayOptions.length || slotRenderable(c.presentation.empty);
    };
    const motionName = c.animation
      ? `${prefix}-dropdown-${c.animation}`
      : (c.transitionName ?? `${rootPrefix}-slide-up`);
    const popupMotion: ReturnType<typeof createPopupMotion> = createPopupMotion({
      signal: owner.signal,
      name: () => motionName,
      enabled: () =>
        !!motionName && context.themes.graph.require(themeID).result.token.motion !== false,
      prepare: () => align(true),
      commit: (action) => {
        const restoreMotion = popupMotion.checkpoint();
        const restoreTargetResize = targetResize.checkpoint();
        const restoreDOM = popup ? checkpointDOM(popup) : undefined;
        const previousPresentation = {
          geometry,
          popupWidth,
          measurement,
          css: presentation.read(),
        };
        try {
          action();
          paintPopupSurface();
          popupMotion.afterPaint();
          if (visible() && popupMotion.classes().length === 0) align();
          if (!popupDisplayed()) {
            scrollState = null;
            remote.cancelWindow();
          }
        } catch (error) {
          const errors: unknown[] = [error];
          ({ geometry, popupWidth, measurement } = previousPresentation);
          const restoreStyle = () => presentation.write(previousPresentation.css);
          for (const restore of [
            restoreDOM,
            restoreStyle,
            restoreMotion,
            restoreTargetResize,
            () => popupMotion.afterPaint(),
          ]) {
            if (!restore) continue;
            try {
              restore();
            } catch (failure) {
              errors.push(failure);
            }
          }
          context.report(
            errors.length === 1
              ? error
              : new AggregateError(errors, "selectbox: popup motion rollback failed"),
          );
        }
      },
    });
    owner.cleanup(() => popupMotion.dispose());
    const popupDisplayed = () => visible() || popupMotion.displayed();
    const paintPopupFrame = (popup: HTMLElement) => {
      const motionClasses = popupMotion.classes();
      const hidden = !popupDisplayed();
      const placement = geometry?.placement ?? c.placement;
      if (familyPrefix) {
        const head = [
          `${prefix}-dropdown`,
          hidden && `${prefix}-dropdown-hidden`,
          c.popupClassName,
          `${familyPrefix}-dropdown`,
          rtl && `${familyPrefix}-dropdown-rtl`,
          c.rootClass,
          cascader && `${prefix}-css-var`,
        ];
        const tail = [
          !cascader && namespace.key,
          !cascader && `${prefix}-css-var`,
          `${familyPrefix}-css-var`,
          c.hashClass,
          cascader && namespace.key,
          placement && `${prefix}-dropdown-placement-${placement}`,
          ...motionClasses,
        ];
        applyPart(
          popup,
          "popup.root",
          head.filter(Boolean).join(" "),
          tail.filter(Boolean).join(" "),
        );
      } else
        applyPart(
          popup,
          "popup.root",
          [
            `${prefix}-dropdown`,
            hidden && `${prefix}-dropdown-hidden`,
            namespace.key,
            `${prefix}-css-var`,
            c.hashClass,
            c.popupClassName,
            c.rootClass,
            placement && `${prefix}-dropdown-placement-${placement}`,
            rtl && `${prefix}-dropdown-rtl`,
            ...motionClasses,
          ]
            .filter(Boolean)
            .join(" "),
        );
      popup.dataset.antgoSelectState = semantic.key;
      popup.dataset.antgoCssVar = namespace.key;
      popup.classList.toggle(
        `${prefix}-dropdown-empty`,
        baseOnly
          ? (baseView as import("../../internal/browser/shared/base-select-parent").BaseSelectFrame)
              .emptyOptions
          : !flattened.length,
      );
      popup.dataset.antgoCssVarUser = [...popup.classList]
        .filter((name) => name !== namespace.key)
        .join(" ");
      attribute(popup, "data-antgo-select-motion", popupMotion.leaving() ? "leave" : null);
      const preparedStart =
        motionClasses.includes(`${motionName}-appear-start`) ||
        motionClasses.includes(`${motionName}-enter-start`);
      attribute(popup, "data-antgo-select-motion-start", preparedStart ? "" : null);
      attribute(popup, "data-antgo-select-closed", hidden ? "" : null);
    };
    const paintPopupSurface = () => {
      if (!popup) return;
      paintPopupFrame(popup);
      if (baseOnly) baseParent().paintPopup(popup, popup);
    };
    const text = renderText;
    const rawValues = () => new Set(labels.map((item) => item.value));
    const selected = (v: OptionValue) => !combobox && (selectedMemo?.values ?? rawValues()).has(v);
    const ariaSelected = (v: OptionValue) =>
      combobox
        ? comboAriaSelected(v, ariaMemo?.search ?? search)
        : (ariaMemo?.values ?? rawValues()).has(v);
    const syncSelectionMemos = (mount = false) => {
      if (!mount && !selectedMemo) return;
      const values = rawValues();
      const update = (previous: SelectionMemo | undefined, query?: string): SelectionMemo => {
        // Preserve the pinned useCallback dependencies, including native
        // string collisions such as numeric 0 and string "0".
        if (
          previous &&
          previous.mode === c.mode &&
          previous.search === query &&
          previous.values.size === values.size &&
          [...previous.values].toString() === [...values].toString()
        )
          return previous;
        return { mode: c.mode, values, ...(query === undefined ? {} : { search: query }) };
      };
      selectedMemo = update(selectedMemo);
      ariaMemo = update(ariaMemo, search);
    };
    const lockedValue = (row: FlatOption, value: OptionValue, has = selected) =>
      !!row.group ||
      !!row.data.disabled ||
      (multiple && c.maxCount !== undefined && rawValues().size >= c.maxCount && !has(value));
    const locked = (row: FlatOption) => lockedValue(row, row.value);
    // rc navigation deliberately checks literal data.value at maxCount, while
    // row disabled presentation and activation use the flattened mapped value.
    const navigationLocked = (row: FlatOption) => lockedValue(row, row.data.value as OptionValue);
    const display = () => {
      if (baseOnly) return labels;
      if (!multiple && labels.length === 1 && labels[0]?.value === null && labels[0]?.label == null)
        return [];
      return labels.map((item) => ({ ...item, label: item.label ?? item.value }));
    };
    const inputValue = () => {
      if (combobox)
        return comboInput(comboSearch(labels[0]?.value), activeValue, inputChanged, visible());
      if (!c.searchEnabled) return "";
      if (c.mode === "multiple" && !open && c.autoClearSearchValue) return "";
      return search;
    };
    const refresh = () => {
      if (owner.signal.aborted) return;
      if (updating || painting || rollingBack) {
        repaint = true;
        return;
      }
      paint();
    };
    const projectRendered = (action: () => void) => {
      projecting++;
      updating++;
      try {
        action();
      } finally {
        updating--;
        projecting--;
      }
    };
    const preservePopupScroll = (trees: readonly ParentNode[]) => {
      const bank = c.renderer?.banks.popup;
      if (
        !bank ||
        !trees.some((tree) => tree instanceof HTMLElement && tree.id === bank) ||
        !holder ||
        !menuParent()
      )
        return () => {};
      const node = holder;
      const top = node.scrollTop;
      const left = node.scrollLeft;
      return () => {
        if (holder !== node || !menuParent()) return;
        // Origin moves this same live menu into the new Go wrapper. Browsers
        // reset its native scroll state on reparenting, even between visible
        // parents. Retain the position of that existing menu, not a new one.
        node.scrollLeft = left;
        node.scrollTop = top;
        restoredScroll = { node, top: node.scrollTop, left: node.scrollLeft };
      };
    };
    const update = (action: () => void, event?: Event, propagate = false) => {
      const previous = currentNativeEvent;
      currentNativeEvent = event ?? previous;
      try {
        rootWidth.change(() => commitUpdate(action, propagate));
      } finally {
        currentNativeEvent = previous;
      }
    };
    const commitUpdate = (action: () => void, propagate = false, render = refresh) => {
      if (rollingBack || owner.signal.aborted) return;
      if ((!atomicContent() && !baseOnly) || updating || transacting || painting) {
        updating++;
        try {
          action();
        } finally {
          if (!--updating) refresh();
          else if (projecting) repaint = true;
        }
        return;
      }
      // Labels, presentation slots and synchronous search rules share the same
      // savepoint. A rule failure cannot publish a half-painted selection.
      const restoreBaseParent = baseOnly ? baseParent().checkpoint() : undefined;
      const previous = {
        base,
        baseView,
        parentOptionsSignature,
        value,
        search,
        activeValue,
        inputChanged,
        comboValueSignature,
        open,
        disabled,
        cache,
        labels,
        selectedMemo,
        ariaMemo,
        flattened,
        displayOptions,
        active,
        activeTask,
        navigationBatch,
        composing,
        compositionSearch,
        pasted,
        keyLock,
        clearLock,
        clearUntil,
        optionsLocked,
        windowSearch,
        restoreWindow,
        previousSearch,
        previousCount,
        previouslyOpen,
        popup,
        popupContent,
        list,
        holder,
        spacer,
        items,
        accessible,
        scrollbar,
        thumb,
        releasePortal,
        releaseVariables,
        frame,
        scrollState,
        scrollHeight,
        scrollOffset,
        paintedTop,
        inVirtual,
        useVirtual,
        maxScrollHeight,
        scrollbarVisible,
        scrollbarUntil,
        dragging,
        geometry,
        popupWidth,
        suffixKind,
        virtualCSS,
        measurement,
        inputCSS,
        inputMeasurement,
        scrollbarCSS,
        placeholder,
        clear,
        flips: { ...flips },
        singleSelection,
        singleText,
        valueHolder,
        placeholderHolder,
        rest,
        restTag,
        restContent,
        affixPrefix,
        suffix,
        overflowState,
        overflowContainerWidth,
        overflowPrefixWidth,
        overflowSuffixWidth,
        overflowRestWidth,
        overflowPreviousRestWidth,
        overflowChannel,
        overflowUpdates: [...overflowUpdates],
        overflowWidths: new Map(overflowWidths),
        overflowTargets: new Map(overflowTargets),
        overflowSizes: new Map(overflowSizes),
        overflowCSS,
        valueCSS,
        repaint,
        closePending: closeChannel !== undefined,
        closeInside,
        clearTimerPending: clearTimer !== undefined,
        scrollbarTimerPending: scrollbarTimer !== undefined,
        heights: { ...heights },
        changedHeights: new Map(changedHeights),
        selectionViews: new Map([...selectionViews].map(([node, view]) => [node, { ...view }])),
        instances: new Map(instances),
        accessibleRows: new Map(accessibleRows),
        emptyOption,
        optionViews: new Map(
          [...instances.keys()].map((node) => {
            const view = optionViews.get(node);
            return [node, view ? { ...view } : undefined] as const;
          }),
        ),
        css: presentation.read(),
      };
      const liveBefore = polite.parentNode !== null;
      const restoreLive = checkpointDOM(polite);
      const restoreRoot = checkpointDOM(root),
        restorePopup = popup ? checkpointDOM(popup) : undefined;
      const restoreMotion = popupMotion.checkpoint();
      const restoreTargetResize = targetResize.checkpoint();
      const focus = captureFocus(),
        restoreNative = context.checkpointNative();
      const previousModels = context.models.snapshot(),
        styleOrder = context.themes.styleOrder();
      const children = prepared.checkpoint();
      const renderedChildren = remote.checkpoint();
      const publication = context.events.publication(),
        batch = context.models.batch();
      transacting = true;
      updating++;
      try {
        action();
        batch.commit();
        updating--;
        render();
      } catch (error) {
        const errors: unknown[] = [error];
        const attempt = (work: () => void) => {
          try {
            work();
          } catch (failure) {
            errors.push(failure);
          }
        };
        rollingBack = true;
        updating = 1;
        attempt(() => children.discard());
        attempt(() => renderedChildren.discard());
        if (frame && frame !== previous.frame) cancelAnimationFrame(frame);
        optionResize.disconnect();
        overflowResize.disconnect();
        if (overflowChannel !== previous.overflowChannel) {
          overflowChannel?.port1.close();
          overflowChannel?.port2.close();
        }
        if (clearTimer !== undefined) clearTimeout(clearTimer);
        if (scrollbarTimer !== undefined) clearTimeout(scrollbarTimer);
        closeGeneration++;
        closeChannel?.port1.close();
        closeChannel?.port2.close();
        closeChannel = undefined;
        if (releaseVariables !== previous.releaseVariables) attempt(() => releaseVariables?.());
        if (releasePortal !== previous.releasePortal) attempt(() => releasePortal?.());
        if (popup !== previous.popup && popup) {
          const rejected = popup;
          if (baseOnly) attempt(() => releaseBasePopup(rejected));
          else if (popupTemplate) attempt(() => context.destroyOwned(rejected));
          attempt(() => rejected.remove());
        }
        attempt(() => batch.rollback());
        attempt(() => context.models.restore(previousModels));
        attempt(() => context.models.refresh());
        ({
          base,
          baseView,
          parentOptionsSignature,
          value,
          search,
          activeValue,
          inputChanged,
          comboValueSignature,
          open,
          disabled,
          cache,
          labels,
          selectedMemo,
          ariaMemo,
          flattened,
          displayOptions,
          active,
          activeTask,
          navigationBatch,
          composing,
          compositionSearch,
          pasted,
          keyLock,
          clearLock,
          clearUntil,
          optionsLocked,
          windowSearch,
          restoreWindow,
          previousSearch,
          previousCount,
          previouslyOpen,
          popup,
          popupContent,
          list,
          holder,
          spacer,
          items,
          accessible,
          scrollbar,
          thumb,
          releasePortal,
          releaseVariables,
          frame,
          scrollState,
          scrollHeight,
          scrollOffset,
          paintedTop,
          inVirtual,
          useVirtual,
          maxScrollHeight,
          scrollbarVisible,
          scrollbarUntil,
          dragging,
          geometry,
          popupWidth,
          suffixKind,
          virtualCSS,
          measurement,
          inputCSS,
          inputMeasurement,
          scrollbarCSS,
          placeholder,
          clear,
          flips,
          singleSelection,
          singleText,
          valueHolder,
          placeholderHolder,
          rest,
          restTag,
          restContent,
          affixPrefix,
          suffix,
          overflowState,
          overflowContainerWidth,
          overflowPrefixWidth,
          overflowSuffixWidth,
          overflowRestWidth,
          overflowPreviousRestWidth,
          overflowChannel,
          overflowUpdates,
          overflowCSS,
          valueCSS,
          repaint,
          closeInside,
          emptyOption,
        } = previous);
        overflowWidths.clear();
        for (const [key, width] of previous.overflowWidths) overflowWidths.set(key, width);
        overflowTargets.clear();
        for (const [node, target] of previous.overflowTargets) overflowTargets.set(node, target);
        overflowSizes.clear();
        for (const [node, size] of previous.overflowSizes) overflowSizes.set(node, size);
        for (const key of Reflect.ownKeys(heights)) delete heights[key];
        Object.assign(heights, previous.heights);
        changedHeights.clear();
        for (const [key, height] of previous.changedHeights) changedHeights.set(key, height);
        selectionViews.clear();
        for (const [node, view] of previous.selectionViews) selectionViews.set(node, view);
        instances.clear();
        for (const [node, row] of previous.instances) instances.set(node, row);
        for (const [node, view] of previous.optionViews) if (view) optionViews.set(node, view);
        accessibleRows.clear();
        for (const [index, node] of previous.accessibleRows) accessibleRows.set(index, node);
        attempt(restoreRoot);
        attempt(restoreLive);
        attempt(() => {
          if (liveBefore) root.before(polite);
          else polite.remove();
        });
        attempt(() => restorePopup?.());
        attempt(() => presentation.write(previous.css));
        attempt(restoreMotion);
        if (restoreBaseParent) attempt(restoreBaseParent);
        attempt(() => children.restore());
        attempt(() => renderedChildren.restore());
        attempt(restoreTargetResize);
        attempt(syncInput);
        attempt(() => restoreFocus(focus));
        for (const node of instances.keys()) if (node.isConnected) optionResize.observe(node);
        for (const node of overflowTargets.keys())
          if (node.isConnected) overflowResize.observe(node);
        clearTimer = undefined;
        scrollbarTimer = undefined;
        if (previous.clearTimerPending)
          clearTimer = setTimeout(
            () => {
              clearLock = null;
            },
            Math.max(0, clearUntil - performance.now()),
          );
        if (previous.scrollbarTimerPending)
          scrollbarTimer = setTimeout(
            () => {
              scrollbarVisible = false;
              paintScrollbar();
            },
            Math.max(0, scrollbarUntil - performance.now()),
          );
        if (previous.closePending) setOpen(false, previous.closeInside);
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(styleOrder));
        attempt(restoreNative);
        updating = 0;
        transacting = false;
        rollingBack = false;
        painting = false;
        repaint = previous.repaint;
        const failure =
          errors.length === 1
            ? error
            : new AggregateError(errors, "selectbox: prepared selection rollback failed");
        if (propagate) throw failure;
        context.report(failure);
        return;
      }
      transacting = false;
      publication.commit();
    };
    const notifyField = (notify: () => void) => {
      if (atomicContent()) context.events.afterCommit(notify);
      else notify();
    };
    const readValue = () => {
      if (baseOnly) {
        const frame = baseFrame();
        baseView = frame;
        search = frame.searchValue;
        c.searchEnabled = Boolean(frame.showSearch);
        c.autoClearSearchValue = frame.autoClearSearchValue;
        if (frame.open !== undefined) open = frame.open;
        labels = frame.displayValues.map((item) => ({ ...item }));
        const sources = baseParent().displaySources();
        for (const item of labels) {
          const label = item.label;
          if (
            isRecord(label) &&
            Object.keys(label).length === 1 &&
            typeof label.content === "string" &&
            sources.has(label.content)
          ) {
            registerContent(label, label.content);
            labelSources.set(label.content, item.value);
          }
        }
        return;
      }
      let parentOptions = readSelectParentOptions(root);
      if (c.optionsExpr) {
        if (localSuggestions?.query !== search) {
          const results = evaluateExpression(c.optionsExpr, { value: search });
          if (!Array.isArray(results)) throw Error("selectbox: OptionsExpr must return an array");
          const seen = new Set<string>();
          const options = results.map((item) => {
            const option = typeof item === "string" ? { value: item, label: item } : item;
            if (
              !isRecord(option) ||
              typeof option.value !== "string" ||
              typeof option.label !== "string" ||
              seen.has(option.value)
            )
              throw Error("selectbox: local suggestions require unique text values and labels");
            seen.add(option.value);
            return { value: option.value, label: option.label };
          });
          localSuggestions = { query: search, options };
        }
        parentOptions = localSuggestions.options;
      }
      if (c.optionsSource) {
        const result = context.models.get(c.optionsSource.model);
        if (!isRecord(result) || typeof result.search !== "string")
          throw Error("selectbox: invalid options result");
        if (result.search === search && Array.isArray(result.options)) {
          parentOptions = result.options.map((option) => {
            const remoteValue = isRecord(option) ? (option.text ?? option.number) : undefined;
            if (
              !isRecord(option) ||
              (typeof remoteValue !== "string" && typeof remoteValue !== "number") ||
              typeof option.label !== "string" ||
              typeof option.disabled !== "boolean"
            )
              throw Error("selectbox: invalid remote option");
            return { value: remoteValue, label: option.label, disabled: option.disabled };
          });
        } else if (search !== c.searchValue || result.options !== null) parentOptions = [];
      }
      const signature = parentOptions === undefined ? undefined : JSON.stringify(parentOptions);
      if (signature !== parentOptionsSignature) {
        base =
          parentOptions === undefined
            ? initialData
            : collectOptions(
                parentOptions.map((option) => ({
                  [fields.value]: option.value,
                  [fields.label]: option.label,
                  ...("disabled" in option ? { disabled: option.disabled } : {}),
                })),
                fields,
                c.optionFilterProp,
                c.optionLabelProp,
              );
        parentOptionsSignature = signature;
      }
      const parentValue = readSelectParentValue(root);
      if (!parentValue && c.binding) {
        const source = context.models.source(c.binding);
        value = logicalValue(source.codec, source.value);
      }
      const currentValue = parentValue ? parentValue.value : value;
      let converted = convert2LabelValues(
        resolveValueContent(
          multiple && currentValue === null ? [] : currentValue,
          base.valueOptions,
        ) as DraftValue | DraftValue[],
        base.valueOptions,
        fields,
        c.optionLabelProp,
      );
      if (combobox && comboNoValue(converted[0]?.value)) converted = [];
      const updated = updateValueCache(converted, base.valueOptions, cache);
      cache = updated.cache;
      labels = updated.labeledValues;
      if (combobox) {
        const signature = JSON.stringify(computedValue(currentValue));
        if (signature !== comboValueSignature) {
          comboValueSignature = signature;
          const next = comboSearch(labels[0]?.value);
          context.events.afterCommit(() => {
            if (owner.signal.aborted || comboValueSignature !== signature || c.searchControlled)
              return;
            if (search !== next)
              update(() => {
                search = next;
              });
          });
        }
      }
      for (const item of labels) validateCachedLabelSource(item.label, item.value, labelSources);
      syncSelectionMemos();
    };
    const flattenForSearch = (query: string) => {
      const filtered = resolveSearchOptions(
        base.options,
        query,
        c.filterOption,
        c.optionFilterProp,
        c.filterExpr,
        c.filterSort,
        c.mode === "tags" ? { labels, valueOptions: base.valueOptions } : undefined,
        fields,
      );
      const rows = flattenOptions(filtered, { fieldNames: fields });
      if (!c.hideSelected) return rows;
      const hidden = rawValues();
      const remaining: typeof rows = [];
      let group: (typeof rows)[number] | undefined;
      for (const row of rows) {
        if (row.group) {
          group = row;
          continue;
        }
        if (hidden.has(row.value)) continue;
        if (group) {
          remaining.push(group);
          group = undefined;
        }
        remaining.push(row);
      }
      return remaining;
    };
    const rebuildOptions = () => {
      displayOptions = flattenForSearch(search);
      // rc-util's OptionList memo accepts new rows only while open and
      // unlocked. Search effects on a closed list still use its retained rows.
      if (!selectedMemo || (open && !optionsLocked)) {
        flattened = displayOptions;
        windowSearch = search;
      } else if (restoreWindow) flattened = flattenForSearch(windowSearch);
      restoreWindow = false;
      if (flattened.length !== previousCount || search !== previousSearch)
        activate(
          c.defaultActiveFirstOption ? flattened.findIndex((row) => !navigationLocked(row)) : -1,
        );
      previousCount = flattened.length;
    };
    const syncInput = () => {
      // Keep the native composition text until its paired input or the batch
      // microtask. Restoring a controlled value earlier changes the next event.
      if (compositionSearch) return;
      if (customInputParent) {
        customInputParent.sync();
        return;
      }
      const next = inputValue();
      // Avoid touching the IDL value/selection when an unrelated model publishes.
      if (input.value !== next) input.value = next;
      if (input.defaultValue !== next) input.defaultValue = next;
      if (multiple) {
        // rc Input's layout effect depends on syncWidth and displayed value.
        // Re-reading at an unchanged value can observe a different native
        // caret phase (notably Firefox) and overwrite the retained width.
        if (inputMeasurement?.value !== next) {
          inputCSS = `${inputCSS}${inputSelector}{width:0px}`;
          flushStyle();
          const width = input.scrollWidth;
          inputCSS = `${inputSelector}{--select-input-width:${width}}`;
          inputMeasurement = { value: next, width };
        }
      } else {
        inputCSS = "";
        inputMeasurement = null;
      }
      flushStyle();
    };
    const paintClear = (values: LabeledValue[]) => {
      const show = combobox
        ? comboClear(values.length, comboSearch(labels[0]?.value), c.allowClear, disabled)
        : c.allowClear && !disabled && (!!values.length || !!search);
      // React publishes the clear callbacks before its host commit. Keep the
      // native click target in place until root observers have read its actual
      // offset/layer coordinates; model changes still publish synchronously.
      const event = currentNativeEvent;
      if (
        !show &&
        clear &&
        event?.type === "click" &&
        event.target instanceof Node &&
        clear.contains(event.target)
      ) {
        afterNativeEvent(event, refresh);
        return;
      }
      root.classList.toggle(`${prefix}-allow-clear`, show);
      if (!show) {
        clear?.remove();
        clear = undefined;
        return;
      }
      if (!clear) {
        clear = document.createElement("button");
        clear.type = "button";
        clear.setAttribute("aria-label", c.clearLabel);
        clear.dataset.antgoPart = "select-clear";
        applyPart(clear, "clear", `${prefix}-clear`);
        root.append(clear);
      }
      attribute(clear, "hidden", null);
      attribute(clear, "aria-label", c.clearLabel);
      attribute(clear, "tabindex", c.clearTabIndex === undefined ? null : String(c.clearTabIndex));
      const label = {
        target: clear,
        label: slotValue(c.presentation.clear),
        role: "selection" as const,
      };
      releaseChangedLabels([label]);
      if (!fillLabel(label)) textContent(clear, text(label.label));
      if (!clearBindings.has(clear)) {
        clearBindings.add(clear);
        clear.addEventListener(
          "mousedown",
          (event) => {
            event.preventDefault();
            (event as MouseEvent & { _select_lazy?: boolean })._select_lazy = true;
          },
          { signal: owner.signal },
        );
        clear.addEventListener(
          "keydown",
          (event) => {
            if (event.key === "Enter" || event.key === " ") event.stopPropagation();
          },
          { signal: owner.signal },
        );
        clear.addEventListener(
          "click",
          (event) => {
            const target = clear;
            if (disabled || !target?.isConnected || event.currentTarget !== target) return;
            afterNativeActivation(event, target, () =>
              update(() => {
                if (disabled || target !== clear) return;
                if (c.onClear) context.events.emit(root, "select.clear", c.onClear, {});
                input.focus();
                if (!displayChange([], display(), "clear")) return;
                searchChange("", "effect");
                if (!baseOnly && !multiple && visible()) setOpen(false);
              }, event),
            );
          },
          { signal: owner.signal },
        );
      }
    };
    const releaseChangedLabels = (labels: LabelPaint[]) => {
      for (const { target, label, role, render } of labels) {
        if (render) continue;
        const previous =
          target.dataset.antgoSelectLabelSource ?? target.dataset.antgoSelectCustomSelection;
        if (previous && previous !== contentID(label)) {
          prepared.fill(target, undefined, role);
          if (target.childNodes.length) {
            prepared.clear(target);
          }
          attribute(target, "data-antgo-select-label-source", null);
          attribute(target, "data-antgo-select-custom-selection", null);
        }
      }
    };
    const fillLabel = ({ target, label, role, render }: LabelPaint) => {
      if (render) {
        remote.fill(role === "option" ? "window" : "selection", {
          target,
          slot: render,
          ...(!multiple && target === content ? { keep: input } : {}),
        });
        return true;
      }
      if (!prepared.fill(target, label, role)) return false;
      const id = contentID(label);
      if (!id) throw Error("selectbox: invalid prepared label marker");
      attribute(target, "data-antgo-select-label-source", id);
      if (role === "selection") attribute(target, "data-antgo-select-custom-selection", id);
      return true;
    };
    const paintLabels = (labels: LabelPaint[]) => {
      releaseChangedLabels(labels);
      for (const label of labels)
        if (!fillLabel(label)) prepared.text(label.target, text(label.label));
    };
    const paintAffixes = () => {
      if (slotRenderable(c.presentation.prefix)) {
        if (!affixPrefix) {
          affixPrefix = document.createElement("div");
          affixPrefix.dataset.antgoPart = "select-prefix";
        }
        applyPart(affixPrefix, "prefix", `${prefix}-prefix`);
        if (affixPrefix.parentNode !== root || affixPrefix.nextSibling !== content)
          root.insertBefore(affixPrefix, content);
        paintLabels([
          { target: affixPrefix, label: slotValue(c.presentation.prefix), role: "selection" },
        ]);
      } else {
        affixPrefix?.remove();
        affixPrefix = undefined;
      }
      const conditions = c.suffixConditions ?? c.providerSuffixConditions;
      let key = "suffix";
      if (conditions || !slotDefined(c.presentation.suffix)) {
        key = suffixKey(conditions ?? [], !c.suffixConditions, {
          open: visible(),
          focused: root.classList.contains(`${prefix}-focused`),
          showSearch: c.searchEnabled,
          searchValue: combobox ? comboSearch(labels[0]?.value) : search,
          loading: loading(),
        });
      }
      const suffixSlot = c.presentation[key];
      const hasSuffix =
        c.hasFeedback ||
        c.forceArrow === true ||
        !slotDefined(suffixSlot) ||
        slotRenderable(suffixSlot);
      root.classList.toggle(`${prefix}-show-arrow`, hasSuffix);
      root.classList.toggle(`${prefix}-loading`, loading());
      if (c.optionsSource) {
        if (optionsPending) root.setAttribute("aria-busy", "true");
        else root.removeAttribute("aria-busy");
        root.toggleAttribute("data-antgo-select-options-error", optionsError);
      }
      if (!hasSuffix) {
        suffix?.remove();
        suffix = undefined;
        suffixKind = undefined;
        prepared.flush();
        return;
      }
      if (!suffix) {
        suffix = document.createElement("div");
        suffix.dataset.antgoPart = "select-suffix";
      }
      applyPart(
        suffix,
        "suffix",
        `${prefix}-suffix${loading() ? ` ${prefix}-suffix-loading` : ""}`,
      );
      if (suffix.parentNode !== root || suffix.previousSibling !== content)
        root.insertBefore(suffix, content.nextSibling);
      let label: unknown;
      let kind = "empty";
      if (c.showArrow) {
        if (slotDefined(suffixSlot)) {
          label = slotValue(suffixSlot);
          kind = "custom";
        } else kind = "down";
      }
      if (kind === "down") {
        if (suffixKind !== "down") {
          // Replace through the prepared owner once. Clearing first exposes an
          // empty suffix to native checkpoints and can clamp descendant scroll.
          prepared.replace(suffix, downIcon.content.cloneNode(true));
          attribute(suffix, "data-antgo-select-label-source", null);
          attribute(suffix, "data-antgo-select-custom-selection", null);
        }
      } else paintLabels([{ target: suffix, label, role: "selection" }]);
      suffixKind = kind;
      prepared.flush();
    };
    const observeOverflow = (nodes: Map<HTMLElement, OverflowTarget>) => {
      for (const [node, target] of overflowTargets)
        if (!nodes.has(node)) {
          overflowResize.unobserve(node);
          overflowSizes.delete(node);
          overflowTargets.delete(node);
          if (!node.isConnected)
            queueOverflow(() => {
              if (target.kind === "item") overflowWidths.delete(target.key);
              else if (target.kind === "prefix") overflowPrefixWidth = null;
              else if (target.kind === "suffix") overflowSuffixWidth = null;
              else if (target.kind === "rest") {
                overflowPreviousRestWidth = overflowRestWidth;
                overflowRestWidth = null;
              }
            });
        }
      for (const [node, target] of nodes)
        if (!overflowTargets.has(node)) {
          overflowTargets.set(node, target);
          overflowResize.observe(node);
        }
    };
    const announce = (values: readonly LabeledValue[]) => {
      if (disabled || visible() || !root.classList.contains(`${prefix}-focused`)) {
        polite.remove();
        return;
      }
      // rc-select BaseSelect/Polite reads only the first 50 values. Managed
      // labels stay in their original owner and announce the scalar value.
      const text = values
        .slice(0, 50)
        .map(({ label, value }) =>
          typeof label === "number" || typeof label === "string" ? label : value,
        )
        .join(", ");
      textContent(polite, text + (values.length > 50 ? ", ..." : ""));
      if (root.previousSibling !== polite) root.before(polite);
    };
    const paintSelection = () => {
      remote.begin("selection");
      const originalDisplay = display();
      const selectionSlot = (item: LabeledValue, index: number): RenderSlot | undefined => {
        const original = originalDisplay[index] ?? item;
        if (
          !c.renderer ||
          (!c.renderer.label && !(c.renderer.tag && multiple) && !contentID(original.label))
        )
          return undefined;
        const option = base.valueOptions.get(original.value);
        const path = option ? optionSourcePath(option) : undefined;
        return renderSlot(
          `selection:${index}`,
          c.renderer.tag && multiple ? "tag" : "label",
          original.value,
          labels[index]?.label,
          {
            index,
            ...(path ? { path: [...path] } : {}),
            disabled: !!original.disabled,
            closable: !disabled && !original.disabled,
          },
        );
      };
      const values = originalDisplay.map((item, index) => {
        const slot = selectionSlot(item, index);
        const rendered = slot && c.renderer?.label ? remote.display("selection", slot) : undefined;
        return rendered ? { ...item, label: rendered.value } : item;
      });
      announce(values);
      const selectedOption = values[0]
        ? displayOptions.find((row) => row.value === values[0]?.value)?.data
        : undefined;
      const selectedTitle = root.hasAttribute("title")
        ? root.getAttribute("title")
        : labelTitle(selectedOption as LabeledValue) || labelTitle(values[0]);
      let plan = getOverflowData(values, maxTagCount, overflowContainerWidth, overflowState);
      if (multiple) {
        overflowState = calculateOverflow(
          {
            mergedData: plan.mergedData,
            dataCount: values.length,
            containerWidth: overflowContainerWidth,
            itemWidths: overflowWidths,
            getKey: (item) => item.key ?? item.value,
            previousRestWidth: overflowPreviousRestWidth,
            restWidth: overflowRestWidth,
            prefixWidth: overflowPrefixWidth,
            suffixWidth: overflowSuffixWidth,
            suffix: true,
          },
          overflowState,
        );
        plan = getOverflowData(values, maxTagCount, overflowContainerWidth, overflowState);
      }
      const measured = new Map<HTMLElement, OverflowTarget>();
      let overflowRules = "";
      const itemStyle = (
        node: HTMLElement,
        display: boolean,
        order: number,
        role: string,
        responsive = plan.shouldResponsive,
      ) => {
        attribute(node, "data-antgo-select-overflow", role);
        attribute(node, "data-antgo-select-overflow-owner", root.id);
        const style = getOverflowItemStyle(responsive, display, order);
        const props: Record<string, string> = {};
        if (style)
          for (const [key, value] of Object.entries(style))
            if (value !== undefined)
              props[key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)] = String(value);
        const hidden = !!responsive && !display;
        attribute(node, "aria-hidden", hidden ? "true" : null);
        overflowRules += `[data-antgo-select-overflow-owner="${quote(root.id)}"][data-antgo-select-overflow="${quote(role)}"]{${declarations(props)}}`;
      };
      const inputHolder = multiple
        ? content.querySelector<HTMLElement>(':scope > [data-antgo-part="select-input-holder"]')
        : undefined;
      if (multiple && !inputHolder) throw Error("selectbox: missing connected input holder");
      const anchor = inputHolder ?? customInputRoot ?? input;
      const rendered: Node[] = [];
      const labelsToFill: LabelPaint[] = [];
      const bindCustomTag = (tag: HTMLSpanElement) => {
        tag.dataset.antgoSelectCustomTag = "";
        if (removeBindings.has(tag)) return;
        removeBindings.add(tag);
        tag.addEventListener("mousedown", (event) => {
          event.preventDefault();
          event.stopPropagation();
          try {
            update(() => setOpen(!visible()), event);
          } finally {
            finishStoppedNativeEvent(event);
          }
        });
      };
      if (multiple) {
        const previous = new Map<unknown, { wrapper: HTMLElement; view: SelectionView }[]>();
        for (const wrapper of content.children) {
          if (!(wrapper instanceof HTMLElement) || wrapper === anchor || wrapper === placeholder)
            continue;
          let view = selectionViews.get(wrapper);
          if (!view && wrapper.dataset.antgoSelectTag !== undefined) {
            const value = stateKey([JSON.parse(wrapper.dataset.antgoSelectTag)]);
            const tag = wrapper.querySelector<HTMLSpanElement>(
              customTag
                ? ":scope > [data-antgo-select-custom-tag]"
                : ':scope > [data-antgo-semantic-part="item"]',
            );
            const label = customTag
              ? tag
              : tag?.querySelector<HTMLSpanElement>(
                  ':scope > [data-antgo-semantic-part="itemContent"]',
                );
            if (tag && label) {
              const remove = tag.querySelector<HTMLSpanElement>(
                ':scope > [data-antgo-semantic-part="itemRemove"]',
              );
              view = { item: { value }, tag, content: label, ...(remove ? { remove } : {}) };
              selectionViews.set(wrapper, view);
            }
          }
          if (!view) continue;
          const key = view.item.key ?? view.item.value;
          const bucket = previous.get(key) ?? [];
          bucket.push({ wrapper, view });
          previous.set(key, bucket);
        }
        const retained = new Set<HTMLElement>();
        for (const [index, item] of plan.mergedData.entries()) {
          const key = item.key ?? item.value;
          const old = previous.get(key)?.shift();
          const wrapper = old?.wrapper ?? document.createElement("div");
          let view = old?.view;
          if (!view) {
            wrapper.className = `${prefix}-content-item`;
            const tag = document.createElement("span");
            const label = customTag ? tag : document.createElement("span");
            if (label !== tag) tag.append(label);
            wrapper.append(tag);
            view = { item, tag, content: label };
          }
          view.item = item;
          selectionViews.set(wrapper, view);
          retained.add(wrapper);
          if (customTag) {
            bindCustomTag(view.tag);
          } else {
            applyPart(
              view.tag,
              "item",
              `${prefix}-selection-item${item.disabled ? ` ${prefix}-selection-item-disabled` : ""}`,
            );
            attribute(view.tag, "title", labelTitle(item));
            applyPart(view.content, "itemContent", `${prefix}-selection-item-content`);
          }
          const render = selectionSlot(item, index);
          labelsToFill.push({
            target: view.content,
            label: tagLabel(item.label ?? item.value, c.maxTagTextLength),
            role: "selection",
            ...(render ? { render } : {}),
          });
          if (!customTag && !disabled && !item.disabled) {
            if (!view.remove) {
              const remove = document.createElement("span");
              applyPart(remove, "itemRemove", `${prefix}-selection-item-remove`);
              remove.setAttribute("aria-hidden", "true");
              remove.setAttribute("unselectable", "on");
              view.tag.append(remove);
              view.remove = remove;
            }
            labelsToFill.push({
              target: view.remove,
              label: slotValue(c.presentation.remove),
              role: "selection",
            });
            if (!removeBindings.has(view.remove)) {
              removeBindings.add(view.remove);
              view.remove.addEventListener("mousedown", (event) => {
                event.preventDefault();
                event.stopPropagation();
              });
              view.remove.addEventListener("click", (event) => {
                event.stopPropagation();
                try {
                  const target = event.currentTarget;
                  if (owner.signal.aborted || !(target instanceof HTMLElement)) return;
                  afterNativeActivation(event, target, () =>
                    update(() => {
                      const current = selectionViews.get(wrapper);
                      if (!current) return;
                      // Omitted tags remain selected. Like rc-select, removal
                      // filters the complete value list by typed value identity.
                      displayChange(
                        display().filter((label) => label.value !== current.item.value),
                        [current.item],
                        "remove",
                      );
                    }, event),
                  );
                } finally {
                  finishStoppedNativeEvent(event);
                }
              });
            }
          } else if (view.remove) {
            view.remove.remove();
            delete view.remove;
          }
          itemStyle(wrapper, index <= plan.mergedDisplayCount, index, String(index));
          if (plan.shouldResponsive)
            measured.set(wrapper, { kind: "item", key: item.key ?? item.value });
          rendered.push(wrapper);
        }
        for (const wrapper of selectionViews.keys())
          if (!retained.has(wrapper)) selectionViews.delete(wrapper);
      } else if (customInputRoot) {
        content.classList.toggle(
          `${prefix}-content-has-option-style`,
          !!selectedOption?.className || !!selectedOption?.style,
        );
        valueCSS = "";
      } else if (values[0]) {
        const item = values[0];
        const hasOptionStyle = !!selectedOption?.className || !!selectedOption?.style;
        const label = item.label ?? item.value;
        if (hasOptionStyle) {
          if (!valueHolder) {
            valueHolder = document.createElement("div");
            valueHolder.dataset.antgoPart = "select-value";
          }
          valueHolder.className = `${prefix}-content-value${selectedOption?.className ? ` ${String(selectedOption.className)}` : ""}`;
          attribute(valueHolder, "data-antgo-select-owner", root.id);
          const hidden =
            !!inputValue() &&
            !(isRecord(selectedOption?.style) && Object.hasOwn(selectedOption.style, "visibility"));
          attribute(valueHolder, "data-antgo-select-value-hidden", String(hidden));
          attribute(
            valueHolder,
            "data-antgo-select-value-style",
            getOptionMeta(selectedOption)?.styleKey ?? null,
          );
          attribute(valueHolder, "title", selectedTitle);
          const render = selectionSlot(item, 0);
          labelsToFill.push({
            target: valueHolder,
            label,
            role: "selection",
            ...(render ? { render } : {}),
          });
          valueCSS = `[data-antgo-select-owner="${quote(root.id)}"][data-antgo-part="select-value"]{${hidden ? "visibility:hidden;" : ""}}`;
          rendered.push(valueHolder);
        } else if (selectionSlot(item, 0)) {
          const render = selectionSlot(item, 0);
          rendered.push(...[...content.childNodes].filter((node) => node !== input));
          labelsToFill.push({
            target: content,
            label,
            role: "selection",
            ...(render ? { render } : {}),
          });
          valueCSS = "";
        } else if (contentID(label)) {
          if (singleSelection?.tagName !== "SPAN") singleSelection = document.createElement("span");
          rendered.push(singleSelection);
          const render = selectionSlot(item, 0);
          labelsToFill.push({
            target: singleSelection,
            label,
            role: "selection",
            ...(render ? { render } : {}),
          });
          valueCSS = "";
        } else {
          if (!singleText) singleText = document.createTextNode("");
          const next = text(label);
          if (singleText.data !== next) singleText.data = next;
          rendered.push(singleText);
          valueCSS = "";
        }
        content.classList.toggle(`${prefix}-content-has-option-style`, hasOptionStyle);
      } else {
        content.classList.remove(`${prefix}-content-has-option-style`);
        valueCSS = "";
      }
      const showPlaceholder = !customInputRoot && !values.length && (!multiple || !inputValue());
      if (showPlaceholder) {
        if (!placeholder) {
          placeholder = document.createElement("div");
          applyPart(placeholder, "placeholder", `${prefix}-placeholder`);
          placeholder.dataset.antgoPart = "select-placeholder";
        }
        labelsToFill.push({
          target: placeholder,
          label: slotValue(c.presentation.placeholder),
          role: "selection",
        });
        if (multiple) {
          if (!placeholderHolder) {
            placeholderHolder = document.createElement("div");
            placeholderHolder.dataset.antgoPart = "select-placeholder-holder";
          }
          placeholderHolder.className = `${prefix}-content-item ${prefix}-content-item-prefix`;
          reconcileChildren(placeholderHolder, [placeholder]);
          itemStyle(placeholderHolder, true, -1, "prefix", plan.isResponsive);
          if (plan.shouldResponsive) measured.set(placeholderHolder, { kind: "prefix" });
          rendered.push(placeholderHolder);
        } else rendered.push(placeholder);
      } else {
        // A removed placeholder unmounts its children. Reappearance starts
        // from the prepared source rather than adopting an old DOM draft.
        placeholder = undefined;
        placeholderHolder = undefined;
      }
      if (baseOnly) baseParent().omitted?.(plan.showRest ? plan.omittedItems : []);
      if (multiple && plan.showRest) {
        if (!rest) {
          rest = document.createElement("div");
          rest.dataset.antgoPart = "select-rest";
        }
        rest.className = `${prefix}-content-item ${prefix}-content-item-rest`;
        if (!values.length) {
          rest.replaceChildren();
          restTag = undefined;
          restContent = undefined;
        } else {
          if (!restTag) {
            restTag = document.createElement("span");
            rest.append(restTag);
          }
          if (customTag) bindCustomTag(restTag);
          else applyPart(restTag, "item", `${prefix}-selection-item`);
          if (!restContent) {
            restContent = customTag ? restTag : document.createElement("span");
            if (restContent !== restTag) restTag.append(restContent);
          }
          if (!customTag) applyPart(restContent, "itemContent", `${prefix}-selection-item-content`);
          let restLabel = slotValue(c.presentation.rest);
          if (restLabel === undefined || restLabel === null)
            restLabel = `+ ${plan.omittedItems.length} ...`;
          if (!customTag)
            attribute(
              restTag,
              "title",
              typeof restLabel === "string" || typeof restLabel === "number"
                ? String(restLabel)
                : null,
            );
          labelsToFill.push({
            target: restContent,
            label: restLabel,
            role: "selection",
            ...(c.renderer && (c.renderer.rest || c.renderer.tag)
              ? {
                  render: renderSlot("rest", "rest", undefined, restLabel, {
                    isMaxTag: true,
                    omitted: plan.omittedItems.map((item) => {
                      const index = values.indexOf(item);
                      const slot =
                        selectionSlot(item, index) ??
                        renderSlot(
                          `selection:${index}`,
                          "label",
                          item.value,
                          item.label ?? item.value,
                          { index, disabled: !!item.disabled },
                        );
                      return { ...slot, kind: "label", closable: false, isMaxTag: false };
                    }),
                  }),
                }
              : {}),
          });
        }
        itemStyle(
          rest,
          plan.displayRest,
          plan.displayRest ? plan.mergedDisplayCount : Number.MAX_SAFE_INTEGER,
          "rest",
        );
        if (plan.shouldResponsive) measured.set(rest, { kind: "rest" });
        rendered.push(rest);
      }
      if (multiple) {
        itemStyle(anchor, true, plan.mergedDisplayCount, "suffix", plan.isResponsive);
        if (plan.shouldResponsive) {
          measured.set(content, { kind: "container" });
          measured.set(anchor, { kind: "suffix" });
          if (overflowState.suffixFixedStart !== null)
            overflowRules += `[data-antgo-select-overflow-owner="${quote(root.id)}"][data-antgo-select-overflow="suffix"]{position:absolute;top:0;inset-inline-start:${overflowState.suffixFixedStart}px;}`;
        }
      }
      // A custom combobox input can own a surrounding Go layout. Its native
      // control stays inside that layout when the selection changes.
      if (!customInputRoot) {
        rendered.push(anchor);
        reconcileChildren(content, rendered);
      }
      observeOverflow(measured);
      overflowCSS = overflowRules;
      flushStyle();
      for (const node of content.children)
        if (node instanceof HTMLElement)
          attribute(node, "data-antgo-select-overflow-initial", null);
      prepared.flush();
      releaseChangedLabels(labelsToFill);
      for (const label of labelsToFill)
        if (!fillLabel(label)) textContent(label.target, text(label.label));
      // SSR and runtime share this component-style flag. Its default rule has
      // lower specificity than explicit semantic placeholder visibility.
      if (placeholder)
        attribute(
          placeholder,
          "data-antgo-select-placeholder-hidden",
          String(!multiple && !!inputValue()),
        );
      content.classList.toggle(
        `${prefix}-content-has-value`,
        !multiple &&
          values[0]?.label !== null &&
          values[0]?.label !== undefined &&
          String(values[0].label).trim() !== "",
      );
      content.classList.toggle(`${prefix}-content-has-search-value`, !multiple && !!inputValue());
      if (!multiple && semantic.classNames.content) {
        const flags = [
          `${prefix}-content`,
          `${prefix}-content-has-value`,
          `${prefix}-content-has-search-value`,
          `${prefix}-content-has-option-style`,
        ];
        const ordered = [
          ...flags.filter((name) => content.classList.contains(name)),
          ...[...content.classList].filter((name) => !flags.includes(name)),
        ].join(" ");
        if (content.className !== ordered) content.className = ordered;
      }
      if (!multiple)
        attribute(
          content,
          "title",
          content.classList.contains(`${prefix}-content-has-option-style`) ? null : selectedTitle,
        );
      if (!customInputRoot) {
        input.disabled = disabled;
        input.readOnly = !c.searchEnabled;
      }
      const inputAttribute = (name: string, value: string | null) => {
        if (!customOwned.has(name)) attribute(input, name, value);
      };
      inputAttribute("aria-expanded", String(visible()));
      inputAttribute("aria-controls", null);
      inputAttribute("aria-owns", null);
      inputAttribute("aria-activedescendant", null);
      if (visible()) {
        inputAttribute("aria-controls", `${input.id}_list`);
        inputAttribute("aria-owns", `${input.id}_list`);
        inputAttribute("aria-activedescendant", `${input.id}_list_${active}`);
      }
      root.classList.toggle(`${prefix}-disabled`, disabled);
      root.classList.toggle(`${prefix}-open`, visible());
      paintClear(values);
      syncInput();
    };
    const collectHeight = () => {
      for (const [node, row] of instances) {
        if (!node.isConnected || !node.offsetParent) continue;
        const css = getComputedStyle(node);
        const number = (v: string) => {
          const n = parseFloat(v);
          return Number.isNaN(n) ? 0 : n;
        };
        const measured = node.offsetHeight + number(css.marginTop) + number(css.marginBottom);
        const key = row.key as PropertyKey;
        if (heights[key] !== measured) {
          changedHeights.set(row.key, heights[key]);
          heights[key] = measured;
        }
      }
    };
    const syncScrollTop = (top: number) => {
      if (holder) holder.scrollTop = keepInRange(top, maxScrollHeight);
    };
    const requestScroll = (index: number) => {
      scrollState = { times: 0, index, offset: 0 };
      schedule();
    };
    const syncPopupSize = () => {
      popupWidth = root.getBoundingClientRect().width;
      flushStyle();
    };
    const align = (prepare = false) => {
      if (!popup || !visible()) return;
      // A selected label can resize the trigger before the queued close. Keep
      // the last aligned position unless that size changed before leave.
      if (optionsLocked && !closeInside) {
        const width = root.getBoundingClientRect().width;
        if (width === popupWidth) return;
        // A fixed-width popup already wider than both labels retains its
        // last open alignment while the selection queues a close.
        if (
          typeof c.popupMatchSelectWidth === "number" &&
          c.popupMatchSelectWidth >= Math.max(width, popupWidth)
        )
          return;
        syncPopupSize();
      } else if (prepare) syncPopupSize();
      const classes = popupMotion.classes();
      if (classes.length && !prepare) {
        // Trigger freezes regular alignment while inMotion. Prepare and the
        // actual end commit measure the unscaled surface; active measurements
        // would publish scaled offsets and retain them on interrupted close.
        return;
      }
      const placement = { ...placements[c.placement], ...c.popupAlign };
      if (c.popupAlign?.resetOverflow)
        for (const key of ["adjustX", "adjustY", "shiftX", "shiftY"] as const)
          if (c.popupAlign[key] === undefined) delete placement[key];
      const measured = measureAlign(popup, root, placement, flips, (extra) => {
        measurement = extra;
        flushStyle();
      });
      if (measured) {
        const points = measured.align.points as [string, string];
        let left: number | null = measured.left,
          top: number | null = measured.top,
          right: number | null = null,
          bottom: number | null = null;
        if (placement.dynamicInset && points[0][1] === "r") {
          right = measured.right;
          left = null;
        }
        if (placement.dynamicInset && points[0][0] === "b") {
          bottom = measured.bottom;
          top = null;
        }
        const alignedPlacement =
          Object.entries(placements).find(
            ([, info]) => info.points?.[0] === points[0] && info.points?.[1] === points[1],
          )?.[0] ?? "";
        geometry = {
          left,
          top,
          right,
          bottom,
          arrowX: measured.arrowX,
          arrowY: measured.arrowY,
          placement: alignedPlacement,
        };
        for (const name of Object.keys(placements))
          popup.classList.toggle(`${prefix}-dropdown-placement-${name}`, name === alignedPlacement);
      }
      flushStyle();
    };
    const paintScrollbar = () => {
      if (!scrollbar || !thumb || !holder) return;
      if (!inVirtual || scrollHeight <= c.listHeight) {
        scrollbar.remove();
        dragging = undefined;
        return;
      }
      if (!scrollbar.isConnected && list) {
        list.append(scrollbar);
        scrollbarVisible = c.showScrollBar ?? true;
        if (c.showScrollBar === undefined) {
          if (scrollbarTimer !== undefined) clearTimeout(scrollbarTimer);
          scrollbarUntil = performance.now() + 3000;
          scrollbarTimer = setTimeout(() => {
            scrollbarVisible = false;
            paintScrollbar();
          }, 3000);
        }
      }
      scrollbar.classList.toggle(`${prefix}-dropdown-list-scrollbar-visible`, scrollbarVisible);
      thumb.classList.toggle(`${prefix}-dropdown-list-scrollbar-thumb-moving`, !!dragging);
      const height = holder.offsetHeight;
      if (height) scrollOffset = holder.scrollTop;
      const size = getSpinSize(height, scrollHeight);
      const max = scrollHeight - height;
      const top = max === 0 ? 0 : (scrollOffset / max) * (height - size);
      scrollbarCSS = `${popupSelector} [data-antgo-select-scrollbar]{position:absolute;visibility:${scrollbarVisible ? "visible" : "hidden"};width:8px;top:0;bottom:0;${rtl ? "left" : "right"}:0}${popupSelector} [data-antgo-select-thumb]{position:absolute;border-radius:99px;background:var(--rc-virtual-list-scrollbar-bg,rgba(0,0,0,.5));cursor:pointer;user-select:none;width:100%;height:${size}px;top:${top}px}`;
      flushStyle();
    };
    const flashScrollbar = () => {
      if (c.showScrollBar !== undefined) return;
      if (scrollbarTimer !== undefined) clearTimeout(scrollbarTimer);
      if (!scrollbarVisible) {
        scrollbarVisible = true;
        paintScrollbar();
      }
      scrollbarUntil = performance.now() + 3000;
      scrollbarTimer = setTimeout(() => {
        scrollbarVisible = false;
        paintScrollbar();
      }, 3000);
    };
    const optionSlot = (row: FlatOption, index: number): RenderSlot => {
      const path = optionSourcePath(row.data);
      return renderSlot(
        `option:${path?.join(".") ?? "tag"}:${index}`,
        "option",
        row.value,
        row.label,
        {
          index,
          ...(path ? { path: [...path] } : {}),
          disabled: !!row.data.disabled,
        },
      );
    };
    const paintOptionRow = (
      node: HTMLElement,
      row: FlatOption,
      index: number,
      reusable: boolean,
      labelsToFill: LabelPaint[],
    ) => {
      const isDisabled = locked(row),
        isSelected = selected(row.value);
      if (row.group) {
        applyOptionAttributes(node, {});
        const className = `${prefix}-item ${prefix}-item-group${row.data.className ? ` ${String(row.data.className)}` : ""}`;
        if (node.className !== className) node.className = className;
        labelsToFill.push({
          target: node,
          label: row.label === undefined ? row.data.key : row.label,
          role: "option",
          ...(c.renderer && contentID(row.label) ? { render: optionSlot(row, index) } : {}),
        });
      } else {
        applyOptionAttributes(node, optionAttributes(row.data, fields));
        applyPart(
          node,
          "popup.listItem",
          `${prefix}-item ${prefix}-item-option${row.data.className ? ` ${String(row.data.className)}` : ""}${isDisabled ? ` ${prefix}-item-option-disabled` : ""}${index === active && !isDisabled ? ` ${prefix}-item-option-active` : ""}${isSelected ? ` ${prefix}-item-option-selected` : ""}${row.groupOption ? ` ${prefix}-item-option-grouped` : ""}`,
        );
        attribute(node, "data-antgo-select-owner", root.id);
        attribute(
          node,
          "data-antgo-select-option-style",
          getOptionMeta(row.data)?.styleKey ?? null,
        );
        if (!virtual) {
          attribute(node, "id", `${input.id}_list_${index}`);
          attribute(node, "role", "option");
        }
        attribute(node, "aria-selected", virtual ? null : String(ariaSelected(row.value)));
        attribute(node, "aria-disabled", String(isDisabled));
        if (!reusable) {
          const label = document.createElement("div");
          label.className = `${prefix}-item-option-content`;
          node.append(label);
          optionViews.set(node, { content: label });
        }
        const view = optionViews.get(node);
        if (!view) throw Error("selectbox: missing option content");
        const labelValue = typeof row.label === "number" ? row.label : row.label || row.value;
        labelsToFill.push({
          target: view.content,
          label: labelValue,
          role: "option",
          ...(c.renderer && (c.renderer.option || contentID(row.label))
            ? { render: optionSlot(row, index) }
            : {}),
        });
        if (!slotRenderable(c.presentation.selected) || isSelected) {
          if (!view.mark) {
            const mark = document.createElement("span");
            mark.className = `${prefix}-item-option-state`;
            mark.setAttribute("aria-hidden", "true");
            mark.setAttribute("unselectable", "on");
            node.append(mark);
            view.mark = mark;
          }
          labelsToFill.push({
            target: view.mark,
            label: slotValue(c.presentation.selected),
            role: "selection",
          });
        } else if (view.mark) {
          view.mark.remove();
          delete view.mark;
        }
        if (!reusable) {
          node.addEventListener("mousemove", (event) => {
            const current = instances.get(node);
            if (current && !locked(current) && active !== Number(node.dataset.antgoSelectIndex)) {
              update(() => activate(Number(node.dataset.antgoSelectIndex)), event);
            }
          });
          node.addEventListener("click", (event) => {
            const current = instances.get(node);
            if (!current || locked(current)) return;
            const value = current.value;
            // Child input/change must commit before parent model writes or
            // owned mounts refresh existing controls. Microtasks are too early.
            afterNativeActivation(
              event,
              node,
              () => update(() => choose(value), event),
              () => instances.get(node)?.value === value,
            );
          });
        }
      }
      const content =
        row.group || typeof row.label === "number" ? row.label : row.label || row.value;
      const defaultTitle =
        typeof content === "string" || typeof content === "number" ? String(content) : undefined;
      let title = defaultTitle as unknown;
      if (row.group) title = row.data.title ?? defaultTitle;
      else if (row.data.title !== undefined) title = row.data.title;
      attribute(node, "title", title == null || typeof title === "boolean" ? null : String(title));
      attribute(node, "data-antgo-select-index", String(index));
    };
    const paintRetainedOptions = () => {
      remote.begin("window");
      const pending: LabelPaint[] = [];
      for (const [node, row] of instances) {
        const index = Number(node.dataset.antgoSelectIndex);
        if (!Number.isInteger(index)) throw Error("selectbox: invalid retained option index");
        paintOptionRow(node, row, index, true, pending);
      }
      paintLabels(pending);
      for (const node of accessibleRows.values())
        if (node.getAttribute("role") === "option") {
          const raw = node.getAttribute("data-antgo-select-accessible-value");
          const value = raw === null ? undefined : JSON.parse(raw);
          attribute(node, "aria-selected", String(ariaSelected(value)));
        }
    };
    const paintOptions = (restoreStatic = false, scrolling = false) => {
      if (baseOnly) return;
      remote.begin("window");
      const parent = menuParent();
      if (
        !popup ||
        !parent ||
        !list ||
        !holder ||
        !spacer ||
        !items ||
        (!popupDisplayed() && !(restoreStatic && !c.renderer))
      )
        return;
      popup.classList.toggle(`${prefix}-dropdown-empty`, !flattened.length);
      if (!flattened.length) {
        if (!emptyOption) {
          emptyOption = document.createElement("div");
          emptyOption.className = `${prefix}-item-empty`;
        }
        attribute(emptyOption, "role", "listbox");
        attribute(emptyOption, "id", `${input.id}_list`);
        list.remove();
        accessible?.remove();
        if (emptyOption.parentNode !== parent) parent.insertBefore(emptyOption, menuAnchor);
        for (const node of instances.keys()) optionResize.unobserve(node);
        instances.clear();
        items.replaceChildren();
        accessibleRows.clear();
        accessible?.replaceChildren();
        for (const key of Reflect.ownKeys(heights)) delete heights[key];
        changedHeights.clear();
        holder.scrollTop = 0;
        scrollOffset = 0;
        scrollState = null;
        virtualCSS = "";
        scrollbarCSS = "";
        prepared.flush();
        paintLabels([
          { target: emptyOption, label: slotValue(c.presentation.empty), role: "selection" },
        ]);
        prepared.flush();
        flushStyle();
        return;
      }
      emptyOption?.remove();
      if (accessible && accessible.parentNode !== parent)
        parent.insertBefore(accessible, menuAnchor);
      if (list.parentNode !== parent) parent.insertBefore(list, menuAnchor);
      prepared.flush();
      collectHeight();
      if (keySource !== flattened) {
        keySource = flattened;
        windowKeys = flattened.map((row) => row.key);
      }
      let range = calculateRange({
        itemCount: flattened.length,
        scrollTop: holder.scrollTop,
        height: c.listHeight,
        itemHeight: c.listItemHeight,
        virtual,
        heights,
        itemKeys: windowKeys,
        fillerHeight: items.offsetHeight,
      });
      const correction = getHeightCorrection({
        start: range.start,
        itemCount: flattened.length,
        itemKeys: windowKeys,
        itemHeight: c.listItemHeight,
        heights,
        changes: changedHeights,
      });
      changedHeights.clear();
      if (correction !== undefined) {
        holder.scrollTop = keepInRange(
          holder.scrollTop + correction,
          (range.scrollHeight as number) - c.listHeight,
        );
        range = calculateRange({
          itemCount: flattened.length,
          scrollTop: holder.scrollTop,
          height: c.listHeight,
          itemHeight: c.listItemHeight,
          virtual,
          heights,
          itemKeys: windowKeys,
          fillerHeight: items.offsetHeight,
        });
      }
      paintedTop = holder.scrollTop;
      inVirtual = !!range.inVirtual;
      useVirtual = range.useVirtual;
      maxScrollHeight = range.maxScrollHeight;
      scrollHeight = range.scrollHeight ?? items.offsetHeight;
      const previous = new Map<unknown, { node: HTMLElement; row: FlatOption }[]>();
      for (const node of items.children) {
        if (!(node instanceof HTMLElement)) continue;
        const row = instances.get(node);
        if (!row) continue;
        const bucket = previous.get(row.key) ?? [];
        bucket.push({ node, row });
        previous.set(row.key, bucket);
      }
      const rendered: HTMLElement[] = [];
      const nextInstances = new Map<HTMLElement, FlatOption>();
      const labelsToFill: LabelPaint[] = [];
      for (let index = range.start; index <= range.end; index++) {
        const row = flattened[index];
        if (!row) continue;
        const bucket = previous.get(row.key);
        const previousIndex = bucket?.findIndex((entry) => !!entry.row.group === !!row.group) ?? -1;
        const existing = previousIndex < 0 ? undefined : bucket?.splice(previousIndex, 1)[0];
        const reusable = existing !== undefined;
        const node = existing?.node ?? document.createElement("div");
        if (!scrolling || existing?.row !== row)
          paintOptionRow(node, row, index, reusable, labelsToFill);
        rendered.push(node);
        nextInstances.set(node, row);
      }
      for (const node of instances.keys())
        if (!nextInstances.has(node)) optionResize.unobserve(node);
      reconcileChildren(items, rendered);
      prepared.flush();
      releaseChangedLabels(labelsToFill);
      for (const label of labelsToFill)
        if (!fillLabel(label)) textContent(label.target, text(label.label));
      for (const [node, row] of nextInstances) {
        if (!instances.has(node)) optionResize.observe(node);
        instances.set(node, row);
      }
      for (const node of [...instances.keys()])
        if (!nextInstances.has(node)) instances.delete(node);
      const holderCSS = c.listHeight
        ? `max-height:${c.listHeight}px;overflow-y:${useVirtual ? "hidden" : "auto"};overflow-anchor:none`
        : "max-height:none;overflow-y:visible;overflow-anchor:auto";
      virtualCSS = `${popupSelector} [data-antgo-select-accessible]{height:0;width:0;overflow:hidden}${popupSelector} [data-antgo-select-list]{position:relative}${popupSelector} [data-antgo-select-window]{${holderCSS};${dragging ? "pointer-events:none;" : ""}}${popupSelector} [data-antgo-select-spacer]{${inVirtual ? `height:${scrollHeight}px;position:relative;overflow:hidden` : ""}}${popupSelector} [data-antgo-select-items]{display:flex;flex-direction:column;${inVirtual ? `transform:translateY(${range.offset ?? 0}px);position:absolute;top:0;left:0;right:0` : ""}}`;
      flushStyle();
      if (accessible && !scrolling) {
        if (flattened !== accessibleSource) {
          accessibleInfo = optionAccessibility(flattened);
          accessibleSource = flattened;
        }
        const rendered: HTMLElement[] = [];
        const retained = new Set<number>();
        const grouped = new Map<HTMLDivElement, HTMLDivElement[]>();
        for (const index of [active - 1, active, active + 1]) {
          const row = flattened[index];
          if (!row || row.group) continue;
          let node = accessibleRows.get(index);
          if (!node) {
            node = document.createElement("div");
            accessibleRows.set(index, node);
          }
          retained.add(index);
          const literalValue = row.data.value as OptionValue;
          const attrs = optionAttributes(row.data, fields, true);
          if (
            (typeof row.label === "string" || typeof row.label === "number") &&
            !Object.hasOwn(row.data, "aria-label")
          )
            attrs["aria-label"] = String(row.label);
          if (!Object.hasOwn(row.data, "aria-setsize"))
            attrs["aria-setsize"] = String(accessibleInfo.size);
          if (!Object.hasOwn(row.data, "aria-posinset"))
            attrs["aria-posinset"] = String(accessibleInfo.positions[index]);
          applyOptionAttributes(node, attrs);
          attribute(node, "id", `${input.id}_list_${index}`);
          attribute(
            node,
            "data-antgo-select-accessible-value",
            JSON.stringify(literalValue) ?? null,
          );
          attribute(node, "role", "option");
          attribute(node, "aria-selected", String(ariaSelected(literalValue)));
          attribute(
            node,
            "aria-disabled",
            row.data.disabled === undefined || row.data.disabled === null
              ? null
              : String(row.data.disabled),
          );
          textContent(node, text(literalValue));
          const group = accessibleInfo.groups[index];
          if (!group) rendered.push(node);
          else {
            let wrapper = accessibleGroups.get(group);
            if (!wrapper) {
              wrapper = document.createElement("div");
              wrapper.setAttribute("role", "group");
              accessibleGroups.set(group, wrapper);
            }
            const title = group.data.title ?? group.label;
            attribute(
              wrapper,
              "aria-label",
              typeof title === "string" || typeof title === "number" ? String(title) : null,
            );
            let children = grouped.get(wrapper);
            if (!children) {
              children = [];
              grouped.set(wrapper, children);
              rendered.push(wrapper);
            }
            children.push(node);
          }
        }
        for (const [wrapper, children] of grouped) reconcileChildren(wrapper, children);
        reconcileChildren(accessible, rendered);
        for (const index of accessibleRows.keys())
          if (!retained.has(index)) accessibleRows.delete(index);
      }
      collectHeight();
      if (changedHeights.size) {
        const resized = [...changedHeights].some(
          ([key, previous]) => (previous ?? c.listItemHeight) !== heights[key as PropertyKey],
        );
        if (resized || !inVirtual) schedule();
        else changedHeights.clear();
      }
      if (scrollState) {
        const result = calculateScrollTarget({
          state: scrollState,
          itemKeys: windowKeys,
          heights,
          itemHeight: c.listItemHeight,
          height: holder.clientHeight,
          scrollTop: holder.scrollTop,
          getSize: createSizeGetter(windowKeys, heights, c.listItemHeight),
        });
        if (result.targetTop !== null) syncScrollTop(result.targetTop);
        scrollState = result.nextState ?? null;
        if (scrollState) schedule();
      }
      paintScrollbar();
      if (!painting)
        remote.flush(search, visible(), popupDisplayed() && !!menuParent(), windowSearch);
    };
    const schedule = () => {
      if (frame || owner.signal.aborted) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!owner.signal.aborted && popupDisplayed()) {
          if (atomicContent()) update(() => {});
          else {
            paintOptions();
            align();
            prepared.flush();
          }
        }
      });
    };
    const paintScrolledWindow = () => {
      if (!holder || !inVirtual || !popupDisplayed() || owner.signal.aborted) return;
      if (paintedTop === holder.scrollTop) return;
      // The gesture scheduler has already coalesced wheel/touch deltas.
      // Do not wait for a second frame or realign a fixed-size popup.
      const render = () => {
        paintOptions(false, true);
        prepared.flush();
      };
      if (c.renderer) update(() => {});
      else if (ownedWindow()) commitUpdate(() => {}, false, render);
      else render();
    };
    const ensurePopup = () => {
      const initialMount = !selectedMemo;
      if (!c.renderer?.popup) {
        syncSelectionMemos(true);
        if (initialMount) notifyActive();
      }
      if (popup) return;
      const container = c.popupContainer ? findDOMID(c.popupContainer) : document.body;
      if (!(container instanceof HTMLElement))
        throw Error("selectbox: declared popup container is missing");
      popup = document.createElement("div");
      popupMotion.bind(popup);
      popup.dataset.antgoSelectPopup = root.id;
      popup.dataset.antgoTheme = themeID;
      // Mounting children can measure the popup. Apply the complete family
      // selector before Cascader and TreeSelect attach their first rows.
      paintPopupFrame(popup);
      popupContent = document.createElement("div");
      popup.append(popupContent);
      if (baseOnly) {
        const source = root.querySelector<HTMLTemplateElement>(
          ':scope > template[data-antgo-part="select-base-popup"]',
        );
        if (!source) throw Error("selectbox: missing BaseSelect popup source");
        popupContent.append(source.content.cloneNode(true));
        releasePortal = linkPortal(popup, root);
        container.append(popup);
        try {
          releaseVariables = context.themes.registerComponentVariables(popup, "Select", prefix);
          baseParent().preparePopup(popupContent, popup);
          context.mountOwned(popupContent);
        } catch (error) {
          releaseBasePopup(popup);
          releaseVariables?.();
          releaseVariables = undefined;
          releasePortal?.();
          releasePortal = undefined;
          popup.remove();
          popup = undefined;
          popupContent = undefined;
          throw error;
        }
        popup.addEventListener(
          "focusout",
          (event) => {
            if (visible()) update(() => setOpen(false, true), event);
          },
          { signal: owner.signal },
        );
        return;
      }
      if (virtual) {
        accessible = document.createElement("div");
        accessible.id = `${input.id}_list`;
        accessible.setAttribute("role", "listbox");
        accessible.dataset.antgoSelectAccessible = "";
        popupContent.append(accessible);
      }
      list = document.createElement("div");
      applyPart(list, "popup.list", `${prefix}-dropdown-list`);
      list.dataset.antgoSelectList = "";
      holder = document.createElement("div");
      holder.className = `${prefix}-dropdown-list-holder`;
      holder.dataset.antgoSelectWindow = "";
      spacer = document.createElement("div");
      spacer.dataset.antgoSelectSpacer = "";
      items = document.createElement("div");
      items.className = `${prefix}-dropdown-list-holder-inner`;
      items.dataset.antgoSelectItems = "";
      if (!virtual) {
        items.id = `${input.id}_list`;
        items.setAttribute("role", "listbox");
      }
      if (multiple) (accessible ?? items).setAttribute("aria-multiselectable", "true");
      spacer.append(items);
      holder.append(spacer);
      list.append(holder);
      popupContent.append(list);
      if (menuAnchor && popupTemplate) {
        const fragment = popupTemplate.content.cloneNode(true) as DocumentFragment;
        const marker = fragment.querySelector<HTMLElement>("[data-antgo-select-render-origin]");
        if (marker)
          marker.replaceWith(...(accessible ? [accessible, list, menuAnchor] : [list, menuAnchor]));
        popupContent.replaceChildren(fragment);
      } else if (menuAnchor) popupContent.append(menuAnchor);
      scrollbar = document.createElement("div");
      scrollbar.className = `${prefix}-dropdown-list-scrollbar ${prefix}-dropdown-list-scrollbar-vertical`;
      scrollbar.dataset.antgoSelectScrollbar = "";
      thumb = document.createElement("div");
      thumb.className = `${prefix}-dropdown-list-scrollbar-thumb`;
      thumb.dataset.antgoSelectThumb = "";
      scrollbar.append(thumb);
      if (!c.renderer?.popup) releasePortal = linkPortal(popup, root);
      container.append(popup);
      try {
        releaseVariables = context.themes.registerComponentVariables(popup, "Select", prefix);
        if (popupTemplate) context.mountOwned(popupContent);
      } catch (error) {
        if (popupTemplate) context.destroyOwned(popupContent);
        releaseVariables?.();
        releaseVariables = undefined;
        releasePortal?.();
        releasePortal = undefined;
        popup.remove();
        popup = undefined;
        popupContent = undefined;
        throw error;
      }
      list.addEventListener("mousedown", (event) => event.preventDefault(), {
        signal: owner.signal,
      });
      popup.addEventListener(
        "focusout",
        (event) => {
          if (visible()) update(() => setOpen(false, true), event);
        },
        { signal: owner.signal },
      );
      holder.addEventListener(
        "scroll",
        (event) => {
          // Native scroll events are coalesced and arrive after a synchronous
          // rollback. An event at the restored position carries no new scroll;
          // keep it from restarting a revoked scrollbar/paint job.
          if (holder && restoredScroll?.node === holder) {
            if (
              holder.scrollTop === restoredScroll.top &&
              holder.scrollLeft === restoredScroll.left
            )
              return;
            restoredScroll = undefined;
          }
          if (holder && c.onPopupScroll)
            context.events.emit(root, "select.popup-scroll", c.onPopupScroll, {
              event: domSnapshot(holder, event),
              scrollTop: holder.scrollTop,
              scrollLeft: holder.scrollLeft,
              clientHeight: holder.clientHeight,
              clientWidth: holder.clientWidth,
              scrollHeight: holder.scrollHeight,
              scrollWidth: holder.scrollWidth,
            });
          flashScrollbar();
          if (inVirtual) paintScrolledWindow();
          else schedule();
        },
        { signal: owner.signal },
      );
      holder.addEventListener("mouseenter", flashScrollbar, { signal: owner.signal });
      mountVirtualScroll(holder, {
        signal: owner.signal,
        bounds: () => {
          if (!useVirtual || !holder || !visible()) return;
          return {
            top: holder.scrollTop,
            maxTop: maxScrollHeight,
            height: c.listHeight,
            itemHeight: c.listItemHeight,
          };
        },
        vertical: (top) => {
          syncScrollTop(top);
          paintScrolledWindow();
        },
      });
      const thumbTop = () => {
        if (!holder) return 0;
        const max = scrollHeight - holder.offsetHeight || 0;
        return holder.scrollTop === 0 || max === 0
          ? 0
          : (holder.scrollTop / max) *
              (holder.offsetHeight - getSpinSize(holder.offsetHeight, scrollHeight));
      };
      const fromThumb = (top: number) => {
        if (!holder) return;
        const max = scrollHeight - holder.offsetHeight,
          offset = holder.offsetHeight - getSpinSize(holder.offsetHeight, scrollHeight);
        syncScrollTop(
          max <= 0 || offset <= 0
            ? 0
            : Math.min(
                Math.max(Math.ceil((Math.max(Math.min(top, offset), 0) / offset) * max), 0),
                max,
              ),
        );
        flashScrollbar();
        paintScrolledWindow();
      };
      scrollbar.addEventListener(
        "mousedown",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.button !== 0 || !scrollbar || thumb?.contains(event.target as Node)) return;
          fromThumb(
            event.clientY -
              scrollbar.getBoundingClientRect().top -
              getSpinSize(holder?.offsetHeight, scrollHeight) / 2,
          );
        },
        { signal: owner.signal },
      );
      thumb.addEventListener(
        "mousedown",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
          dragging = { y: event.clientY, top: thumbTop() };
          schedule();
        },
        { signal: owner.signal },
      );
      scrollbar.addEventListener("mousemove", flashScrollbar, { signal: owner.signal });
      const pending = latestFrame((event: MouseEvent) => {
        if (!dragging || !scrollbar || !holder) return;
        fromThumb(
          dragging.top +
            ((event.clientY - dragging.y) * holder.offsetHeight) /
              scrollbar.getBoundingClientRect().height,
        );
      }, owner.signal);
      document.addEventListener(
        "mousemove",
        (event) => {
          if (dragging) pending.schedule(event);
        },
        { signal: owner.signal },
      );
      document.addEventListener(
        "mouseup",
        () => {
          if (dragging) {
            pending.flush();
            dragging = undefined;
            schedule();
          }
        },
        { signal: owner.signal },
      );
    };
    const paint = () =>
      rootWidth.change(() => {
        painting = true;
        repaint = false;
        try {
          refreshStructure();
          if (c.placementBinding) {
            const next = context.models.read(c.placementBinding, "string");
            if (typeof next !== "string" || !Object.hasOwn(placements, next))
              throw Error("selectbox: invalid bound placement");
            if (c.placement !== next) {
              c.placement = next;
              flips = {};
              geometry = null;
            }
          }
          const wasDisabled = disabled;
          disabled = c.disabled || !!(c.disabledWhen && context.models.condition(c.disabledWhen));
          if (disabled && !wasDisabled) root.classList.remove(`${prefix}-focused`);
          const variant = resolveVariant(
            root,
            c.variantSource,
            context.themes.graph.require(themeID).settings,
            baseOnly ? (c.baseSelectComponent as "cascader" | "treeSelect") : "select",
            context.parentOf,
          );
          const status = root.hasAttribute("data-antgo-status-explicit")
            ? c.status
            : c.status || root.dataset.antgoFieldStatus || "";
          const next = c.semantics.find(
            (state) => state.key === `${disabled}:${variant}:${status}`,
          );
          if (!next) throw Error("selectbox: missing selected semantic state");
          semantic = next;
          root.dataset.antgoSemanticState = next.key;
          root.dataset.antgoSelectVariant = variant;

          if (disabled && !c.openControlled) open = false;
          readValue();
          if (!baseOnly) rebuildOptions();
          // useAlign clears its flip cache on logical close, before leave ends.
          if (!visible()) flips = {};
          const searchChanged = search !== previousSearch;
          // rc-select also scrolls to the first case-sensitive prefix match
          // for a combobox. This runs after resetting the default active row.
          if (
            !multiple &&
            visible() &&
            (!previouslyOpen || searchChanged) &&
            rawValues().size === 1
          ) {
            const selectedValue = rawValues().values().next().value;
            const index = flattened.findIndex((row) =>
              search ? String(row.data.value).startsWith(search) : row.data.value === selectedValue,
            );
            if (index !== -1) {
              activate(index);
              requestScroll(index);
            }
          }
          previousSearch = search;
          popupMotion.sync(visible());
          targetResize.sync(visible());
          paintAffixes();
          paintSelection();
          if (popupDisplayed()) ensurePopup();
          remote.begin("popup");
          if (c.renderer?.popup && menuAnchor && popupContent && list && visible()) {
            remote.fill("popup", {
              target: popupContent,
              slot: renderSlot("popup", "popup", undefined, undefined),
              origin: accessible ? [accessible, list, menuAnchor] : [list, menuAnchor],
            });
          }
          // CSSMotion keeps the real list present through leave. Fully hidden
          // lists retain their old semantic state without accepting a scroll job.
          paintPopupSurface();
          if (list) applyPart(list, "popup.list", `${prefix}-dropdown-list`);
          if (popupDisplayed()) {
            if (menuParent()) paintOptions();
            else remote.begin("window");
            align();
            if (visible() && !previouslyOpen) flashScrollbar();
          } else {
            if (popup) paintRetainedOptions();
            scrollState = null;
          }
          previouslyOpen = visible();
          root.classList.toggle(`${prefix}-customize-input`, !!customInputRoot);
          // Project whole ordered groups like Select + BaseSelect's className.
          // Keep classes added outside this component without moving public groups.
          const rcNames = [
            "focused",
            "multiple",
            "single",
            "allow-clear",
            "show-arrow",
            "disabled",
            "loading",
            "open",
            "customize-input",
            "show-search",
          ];
          const splitClasses = (value: string) => value.split(/[ \t\n\r\f]+/).filter(Boolean);
          const owned = new Set([
            prefix,
            namespace.key,
            `${prefix}-css-var`,
            c.hashClass,
            ...[
              "lg",
              "sm",
              "rtl",
              "in-form-item",
              "has-feedback",
              ...variants,
              ...rcNames,
              ...["success", "warning", "error", "validating"].map((name) => `status-${name}`),
            ].map((name) => `${prefix}-${name}`),
            ...splitClasses(`${c.callerClass} ${c.rootClass} ${c.compactClass}`),
            ...c.semantics.flatMap((state) => splitClasses(state.classNames.root ?? "")),
          ]);
          if (familyPrefix) {
            owned.add(familyPrefix);
            owned.add(`${familyPrefix}-css-var`);
          }
          const size = c.sizeBinding ? readSizeBinding(context.models, c.sizeBinding) : undefined;
          const large =
            size === undefined ? root.classList.contains(`${prefix}-lg`) : size === "large";
          const small =
            size === undefined ? root.classList.contains(`${prefix}-sm`) : size === "small";
          const external = [...root.classList].filter((name) => !owned.has(name));
          const classes = [
            prefix,
            familyPrefix ?? "",
            large ? `${prefix}-lg` : "",
            small ? `${prefix}-sm` : "",
            rtl ? `${prefix}-rtl` : "",
            `${prefix}-${variant}`,
            root.hasAttribute("data-antgo-field-status") ? `${prefix}-in-form-item` : "",
            status ? `${prefix}-status-${status}` : "",
            c.hasFeedback ? `${prefix}-has-feedback` : "",
            c.compactClass,
            c.callerClass,
            familyPrefix ? c.rootClass : "",
            semantic.classNames.root ?? "",
            familyPrefix ? "" : c.rootClass,
            cascader ? "" : namespace.key,
            `${prefix}-css-var`,
            familyPrefix ? `${familyPrefix}-css-var` : "",
            c.hashClass,
            cascader ? namespace.key : "",
            ...rcNames
              .filter((name) => root.classList.contains(`${prefix}-${name}`))
              .map((name) => `${prefix}-${name}`),
            ...external,
          ].flatMap(splitClasses);
          root.className = [...new Set(classes)].join(" ");
          root.dataset.antgoCssVarUser = [...root.classList]
            .filter((name) => name !== namespace.key)
            .join(" ");
          flushStyle();
          prepared.flush();
          if (atomicContent() && visible()) {
            collectHeight();
            align();
          }
          popupMotion.afterPaint();
          remote.flush(search, visible(), popupDisplayed() && !!menuParent(), windowSearch);
          requestOptions();
        } finally {
          painting = false;
        }
        if (repaint) {
          repaint = false;
          paint();
        }
      });
    const commitOpen = (next: boolean, wasOpen = visible()) => {
      if (!c.openControlled) open = next;
      if (baseOnly && wasOpen !== next) baseParent().openChange(next);
      optionsLocked = false;
      closeInside = false;
      if (wasOpen !== next && c.onOpenChange)
        context.events.emit(root, "select.open", c.onOpenChange, { open: next });
      if (!open && !multiple && !combobox) searchChange("", "effect");
    };
    const setOpen = (next: boolean, cancelIfInside = false, wasOpen?: boolean) => {
      closeGeneration++;
      closeInside = false;
      closeChannel?.port1.close();
      closeChannel?.port2.close();
      closeChannel = undefined;
      if (next) {
        optionsLocked = false;
        if (!disabled) commitOpen(true, wasOpen);
        return;
      }
      optionsLocked = true;
      closeInside = cancelIfInside;
      const generation = closeGeneration;
      closeChannel = new MessageChannel();
      closeChannel.port1.onmessage = () => {
        closeChannel?.port1.close();
        closeChannel?.port2.close();
        closeChannel = undefined;
        if (generation !== closeGeneration || owner.signal.aborted) return;
        if (
          cancelIfInside &&
          document.activeElement &&
          logicalContains(root, document.activeElement)
        ) {
          update(() => {
            optionsLocked = false;
            closeInside = false;
          });
          return;
        }
        update(() => commitOpen(false));
      };
      closeChannel.port2.postMessage(null);
    };
    const callbackOption = (v: OptionValue): Option => {
      const option = { ...getCachedOption(v, base.valueOptions, cache) };
      return injectPropsWithOption(option);
    };
    const triggerSelect = (v: OptionValue, selected: boolean, type?: "clear" | "remove") => {
      const binding = selected ? c.onSelect : c.onDeselect;
      if (!binding || (!selected && type === "clear")) return;
      const option = getCachedOption(v, base.valueOptions, cache);
      const wrapped = c.labelInValue ? { label: option?.[fields.label], value: v } : v;
      context.events.emit(root, selected ? "select.select" : "select.deselect", binding, {
        value: computedValue(wrapped),
        option: computedValue(callbackOption(v)),
      });
    };
    const change = (
      values: LabeledValue[],
      comparisonValues = labels.map((item) => item.value),
    ): boolean => {
      const next = convert2LabelValues(values, base.valueOptions, fields, c.optionLabelProp);
      const proposed = c.labelInValue
        ? next.map(({ value, label }) => ({ value, label }))
        : next.map(({ value }) => value);
      const result = multiple ? proposed : proposed[0];
      // Go nullable scalar/object models represent a cleared single value as
      // null. A value.Value model keeps the native undefined payload instead.
      const modelValue = result === undefined && c.valueCodec.kind !== "value" ? null : result;
      const changed =
        comparisonValues.length !== next.length ||
        comparisonValues.some((value, i) => value !== next[i]?.value);
      if (!hasSelectParent(root) && !c.controlled && !c.binding)
        value = !multiple && !next.length ? undefined : result;
      if (!changed) return true;
      let modelChanged = false;
      try {
        if (c.binding) {
          const normalized = normalize(root, context, c.binding, modelValue);
          modelChanged = normalized.changed;
          context.models.write(c.binding, normalized.value);
        }
      } catch (error) {
        if (atomicContent()) throw error;
        context.report(error);
        return false;
      }
      notifyField(() => fieldChange(root, "change", modelChanged));
      notifySelectParentChange(root, result);
      if (c.onChange) {
        const options = next.map((item) => callbackOption(item.value));
        context.events.emit(root, "select.change", c.onChange, {
          value: storedValue(c.changeCodec, modelValue) as JSONValue,
          option: computedValue(multiple ? options : options[0]),
        });
      }
      notifyField(() => fieldValidate(root));
      return true;
    };
    const displayChange = (
      next: LabeledValue[],
      removed: LabeledValue[],
      type: "remove" | "clear",
    ) => {
      if (baseOnly) {
        baseParent().displayChange({ type, values: removed });
        return true;
      }
      if (!change(next)) return false;
      for (const item of removed) triggerSelect(item.value, false, type);
      return true;
    };
    const setSearch = (
      next: string,
      source: "typing" | "effect" | "blur",
      comparisonValues?: OptionValue[],
    ) => {
      if (baseOnly) {
        baseParent().search(next, source);
        return;
      }
      if (!c.searchControlled) search = next;
      if (combobox) {
        activeValue = null;
        if (
          source !== "blur" &&
          !change(
            convert2LabelValues(next, base.valueOptions, fields, c.optionLabelProp),
            comparisonValues,
          )
        )
          return;
      }
      if (source !== "blur" && c.onSearch)
        context.events.emit(root, "select.search", c.onSearch, { search: next });
    };
    const splitSearch = (words: string[], comparisonValues = labels.map((item) => item.value)) => {
      const patch =
        c.mode === "tags"
          ? words.filter((word) => !base.valueOptions.get(word)?.disabled)
          : words
              .map((word) => base.labelOptions.get(word)?.value as OptionValue)
              .filter((v) => v !== undefined);
      const next = [...new Set([...comparisonValues, ...patch])];
      if (
        !change(
          convert2LabelValues(next, base.valueOptions, fields, c.optionLabelProp),
          comparisonValues,
        )
      )
        return false;
      for (const v of next) triggerSelect(v, true);
      return true;
    };
    // BaseSelect.onInternalSearch + Select.onInternalSearch, kept in one mutation
    // so model subscribers cannot render between split, search clearing and close.
    const searchChange = (
      entered: string,
      source: "typing" | "effect",
      isComposing = false,
      batch?: ReturnType<typeof compositionSnapshot>,
    ) => {
      const comparisonSearch = batch?.value ?? search;
      const comparisonValues = batch?.values;
      const comparisonCount = batch?.count ?? display().length;
      if (combobox) {
        activeValue = null;
        const gate = comboSearchGate(
          comboSearch(batch ? batch.values[0] : labels[0]?.value),
          entered,
          source === "typing",
          isComposing,
        );
        if (gate.search) setSearch(gate.search.value, gate.search.source, comparisonValues);
        if (gate.open) setOpen(true, false, batch?.open);
        return;
      }
      if (multiple && c.maxCount !== undefined && comparisonCount >= c.maxCount) return;
      const cap = c.maxCount === undefined ? undefined : c.maxCount - comparisonCount;
      const separated = isComposing
        ? null
        : splitSearchTokens(entered, c.tokenSeparators, c.tokenSeparatorExpr, cap);
      let next = entered;
      if (separated) {
        if (!splitSearch(separated, comparisonValues)) return;
        next = "";
        setOpen(false);
      }
      if (comparisonSearch !== next) setSearch(next, source);
      if (entered && source === "typing" && !separated) setOpen(true, false, batch?.open);
    };
    const submitTag = (entered: string) => {
      const formatted = entered.trim();
      if (!formatted) return;
      if (!base.valueOptions.get(formatted)?.disabled) {
        if (
          !change(
            convert2LabelValues(
              [...new Set([...rawValues(), formatted])],
              base.valueOptions,
              fields,
              c.optionLabelProp,
            ),
          )
        )
          return;
        triggerSelect(formatted, true);
      }
      if (!c.searchControlled) search = "";
    };
    const choose = (v: OptionValue) => {
      if (disabled) return;
      if (v === undefined) {
        if (!multiple) setOpen(false);
        return;
      }
      if (getCachedOption(v, base.valueOptions, cache)?.disabled) return;
      const existing = rawValues().has(v);
      const item = convert2LabelValues([v], base.valueOptions, fields, c.optionLabelProp)[0];
      if (!item) return;
      let next = [item];
      if (multiple)
        next = existing ? labels.filter((label) => label.value !== v) : [...labels, item];
      if (!change(next)) return;
      if (c.optionsSource || c.optionsExpr)
        cache = updateValueCache(next, base.valueOptions, cache).cache;
      triggerSelect(v, multiple ? !existing : true);
      if (combobox) {
        activeValue = "";
        inputChanged = false;
        if (!multiple) setOpen(false);
        return;
      }
      // The locked Select source tests its imported isMultiple function here;
      // only autoClearSearchValue enables this immediate search clearing path.
      if (c.autoClearSearchValue) {
        if (!c.searchControlled) search = "";
      }
      if (!multiple) setOpen(false);
    };
    const navigationActive = () => {
      if (!navigationBatch) {
        const batch = { active };
        navigationBatch = batch;
        queueMicrotask(() => {
          if (navigationBatch === batch) navigationBatch = undefined;
        });
      }
      return navigationBatch.active;
    };
    const move = (step: number) => {
      const previous = navigationActive();
      for (let i = 1; i <= flattened.length; i++) {
        const index =
          (((previous + step * i) % flattened.length) + flattened.length) % flattened.length;
        const row = flattened[index];
        if (!row || navigationLocked(row)) continue;
        activate(index, "keyboard");
        requestScroll(index);
        return;
      }
      activate(-1, "keyboard");
    };
    if (!customInputRoot)
      input.addEventListener(
        "input",
        (event) => {
          const batch = compositionSearch;
          compositionSearch = undefined;
          update(() => {
            let entered = input.value;
            if (
              (c.tokenSeparatorExpr ||
                c.tokenSeparators.some((token) => token === "\n" || token === "\r\n")) &&
              pasted &&
              /[\r\n]/.test(pasted)
            ) {
              const replaced = pasted
                .replace(/[\r\n]+$/, "")
                .replace(/\r\n/g, " ")
                .replace(/[\r\n]/g, " ");
              entered = entered.replace(replaced, pasted);
            }
            pasted = null;
            if (!disabled) searchChange(entered, "typing", composing, batch);
            if (combobox) inputChanged = true;
          }, event);
        },
        { signal: owner.signal },
      );
    const inputEvents = customInputRoot ? root : input;
    inputEvents.addEventListener(
      "paste",
      (event) => {
        pasted = event.clipboardData?.getData("text") || "";
      },
      { signal: owner.signal },
    );
    inputEvents.addEventListener(
      "compositionstart",
      () => {
        compositionSearch = undefined;
        composing = true;
      },
      { signal: owner.signal },
    );
    inputEvents.addEventListener(
      "compositionend",
      (event) =>
        update(() => {
          composing = false;
          if (!disabled) {
            // Firefox can deliver compositionend and its final input in one
            // native task. rc-select's two handlers still share the previous
            // render's search value until React commits that batch.
            const batch = compositionSearch ?? compositionSnapshot();
            compositionSearch = batch;
            queueMicrotask(() => {
              if (compositionSearch !== batch || owner.signal.aborted) return;
              compositionSearch = undefined;
              update(() => {}, event);
            });
            // AutoComplete publishes only from input, but still needs to
            // retain the pending native text until that input is dispatched.
            if (!combobox) searchChange(input.value, "typing");
          }
        }, event),
      { signal: owner.signal },
    );
    const inputKeyOpen = new WeakMap<KeyboardEvent, boolean>();
    inputEvents.addEventListener(
      "keydown",
      (event) =>
        update(() => {
          if (customInputRoot && event.target !== input) return;
          if (disabled) return;
          const wasOpen = visible();
          inputKeyOpen.set(event, wasOpen);
          if (event.key === "Enter" && c.mode === "tags" && !wasOpen && !composing)
            submitTag(input.value);
          if (wasOpen && (event.which === 38 || event.which === 40)) event.preventDefault();
          if (c.onInputKeyDown)
            context.events.emit(
              root,
              "select.input-key-down",
              c.onInputKeyDown,
              domSnapshot(input, event),
            );
          const excluded = new Set([
            27, 16, 8, 9, 224, 18, 91, 92, 17, 186, 187, 20, 93, 38, 37, 39,
          ]);
          if (
            !event.ctrlKey &&
            !event.altKey &&
            !event.metaKey &&
            event.which &&
            !excluded.has(event.which) &&
            !(event.which >= 112 && event.which <= 123)
          )
            setOpen(true);
        }, event),
      { signal: owner.signal },
    );
    // The original event path retains the child owner even if selection
    // synchronously moves its target. Public root DOMEvents still bubble.
    const ownsKeyEvent = (event: KeyboardEvent) =>
      event
        .composedPath()
        .find(
          (node) => node instanceof HTMLElement && node.dataset.antgoComponent === "selectbox",
        ) === root;
    const rootKeyDown = (event: KeyboardEvent) => {
      if (!ownsKeyEvent(event)) return;
      update(() => {
        if (disabled) return;
        const wasOpen = inputKeyOpen.get(event) ?? visible();
        const key = event.key;
        const which = event.which;
        if (wasOpen && key === "Escape") {
          event.stopPropagation();
          if (event.isComposing) return;
        }
        const oldClearLock = clearLock;
        if (search || clearLock === null) clearLock = !!search;
        if (clearTimer !== undefined) clearTimeout(clearTimer);
        clearUntil = performance.now() + 250;
        clearTimer = setTimeout(() => {
          clearLock = null;
        }, 250);
        if (key === "Enter" || key === " ") {
          if (key === "Enter" || !c.searchEnabled) event.preventDefault();
          if (!wasOpen) setOpen(true);
        }
        if (key === "Backspace" && !oldClearLock && multiple && !search) {
          const values = display();
          let last = values.length - 1;
          while (last >= 0 && values[last]?.disabled) last--;
          const removed = values[last];
          if (removed)
            displayChange(
              values.filter((_, index) => index !== last),
              [removed],
              "remove",
            );
        }
        if (wasOpen && (key !== "Enter" || !keyLock) && key !== " ") {
          // BaseSelect locks Enter before OptionList dispatches by `which`.
          // IME key=Enter/which=229 therefore locks without selecting; only
          // keyup or blur releases it, just like the native held-key path.
          if (key === "Enter") keyLock = true;
          if (baseOnly) {
            baseParent().optionKeyDown(event);
            return;
          }
          if (
            which === 38 ||
            which === 40 ||
            (/Mac/.test(navigator.platform) && event.ctrlKey && (which === 78 || which === 80))
          ) {
            if (which === 38 || which === 40) event.preventDefault();
            move(which === 38 || which === 80 ? -1 : 1);
          } else if (which === 13 || which === 9) {
            const row = flattened[navigationActive()];
            if (!row || row.data.disabled) {
              if (!multiple) setOpen(false);
              return;
            }
            if (!lockedValue(row, row.value, (value) => rawValues().has(value))) choose(row.value);
            else if (!multiple) setOpen(false);
            event.preventDefault();
          } else if (key === "Escape" || which === 27) {
            setOpen(false);
            event.stopPropagation();
          }
        }
      }, event);
    };
    const rootKeyUp = (event: KeyboardEvent) => {
      if (!ownsKeyEvent(event)) return;
      if (event.key === "Enter") keyLock = false;
      if (baseOnly) baseParent().optionKeyUp?.(event);
    };
    root.addEventListener("keydown", rootKeyDown, { signal: owner.signal });
    root.addEventListener("keyup", rootKeyUp, { signal: owner.signal });
    root.addEventListener(
      "mousedown",
      (event) =>
        update(() => {
          if (
            disabled ||
            // A popup mounted inside its own trigger must receive the option
            // click before closing. Its mousedown does not toggle the trigger.
            (event.target instanceof Node && popup?.contains(event.target)) ||
            (event.target instanceof Element &&
              event.target.closest(
                '[data-antgo-select-remove],[data-antgo-semantic-part="itemRemove"]',
              ))
          )
            return;
          (event as MouseEvent & { _ori_target?: Node })._ori_target = input;
          const onInput = event.target === input;
          if (!onInput) event.preventDefault();
          if ((event as MouseEvent & { _select_lazy?: boolean })._select_lazy) {
            if (visible() && !multiple) setOpen(false);
            return;
          }
          const wasVisible = visible();
          input.focus();
          if (c.openOnFocus && !wasVisible && visible()) return;
          if (!(visible() && ((!multiple && c.searchEnabled) || (multiple && onInput))))
            setOpen(!visible());
        }, event),
      { signal: owner.signal },
    );
    input.addEventListener(
      "blur",
      () => {
        keyLock = false;
      },
      { signal: owner.signal },
    );
    root.classList.toggle(`${prefix}-focused`, root.contains(document.activeElement));
    root.addEventListener(
      "focusin",
      (event) =>
        update(() => {
          root.classList.add(`${prefix}-focused`);
          if (disabled || (event.target instanceof HTMLElement && isRestoringFocus(event.target)))
            return;
          if (c.openOnFocus) setOpen(true);
          if (c.onFocus)
            context.events.emit(root, "select.focus", c.onFocus, {
              ...(domSnapshot(root, event) as Record<string, JSONValue>),
              type: "focus",
            });
        }, event),
      { signal: owner.signal },
    );
    root.addEventListener(
      "focusout",
      (event) =>
        update(() => {
          root.classList.remove(`${prefix}-focused`);
          if (search) {
            if (c.mode === "tags") submitTag(search);
            else if (c.mode === "multiple") setSearch("", "blur");
          }
          setOpen(false, true);
          if (!disabled && c.onBlur)
            context.events.emit(root, "select.blur", c.onBlur, {
              ...(domSnapshot(root, event) as Record<string, JSONValue>),
              type: "blur",
            });
          notifyField(() => fieldChange(root, "blur"));
        }, event),
      { signal: owner.signal },
    );
    mountDOMEvents(root, c.events, context, owner.signal, (_listener, event) => {
      return !(
        ["focus", "focusin", "blur", "focusout"].includes(event.type) &&
        event.target instanceof HTMLElement &&
        isRestoringFocus(event.target)
      );
    });
    for (const type of ["keydown", "mousedown", "click", "input", "mousemove", "compositionend"])
      root.addEventListener(type, finishStoppedNativeEvent, { signal: owner.signal });
    document.addEventListener(
      "mousedown",
      (event) => {
        const target =
          (event as MouseEvent & { _ori_target?: Node })._ori_target ??
          event.composedPath()[0] ??
          event.target;
        if (target instanceof Node && visible()) {
          if (!logicalContains(root, target)) update(() => setOpen(false), event);
          else if (popup?.contains(target) && !root.contains(target))
            update(() => setOpen(true), event);
        }
      },
      { signal: owner.signal },
    );
    // A scroll inside the popup moves its options, not the trigger or the
    // portal. Only scrolling their ancestors can change the alignment.
    const alignOnScroll = latestFrame(
      () => {
        if (popupDisplayed()) align();
      },
      owner.signal,
      "effect",
    );
    document.addEventListener(
      "scroll",
      (event) => {
        if (!popup || !popupDisplayed()) return;
        const scroller = event.target;
        if (
          scroller === document ||
          (scroller instanceof Element && (scroller.contains(root) || scroller.contains(popup)))
        )
          alignOnScroll.schedule(undefined);
      },
      { signal: owner.signal, capture: true },
    );
    globalThis.addEventListener("resize", schedule, { signal: owner.signal });

    owner.cleanup(
      context.models.subscribe(refresh, [
        c.binding,
        c.optionsSource,
        c.disabledWhen,
        c.sizeBinding,
        c.placementBinding,
      ]),
    );
    context.themes.observe(root, refresh, {
      signal: owner.signal,
      tokens: ["motion", "zIndexPopupBase", "fontSize", "controlHeight"],
    });
    owner.cleanup(() => {
      activeTask = undefined;
      compositionSearch = undefined;
      if (frame) cancelAnimationFrame(frame);
      if (clearTimer !== undefined) clearTimeout(clearTimer);
      if (scrollbarTimer !== undefined) clearTimeout(scrollbarTimer);
      closeGeneration++;
      closeChannel?.port1.close();
      closeChannel?.port2.close();
      const errors: unknown[] = [];
      for (const release of [
        () => {
          if (!popup) return;
          if (baseOnly) releaseBasePopup(popup);
          else if (popupTemplate) context.destroyOwned(popup);
        },
        releaseVariables,
        releasePortal,
        () => popup?.remove(),
      ]) {
        try {
          release?.();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, "selectbox: popup cleanup failed");
    });
    const prepared = preparedLabels(
      root,
      context,
      (target) => {
        if (target !== suffix || !feedback) return undefined;
        if (feedback.parentNode === suffix) return feedback;
        if (feedback.hidden && feedback.parentNode === root) return undefined;
        throw Error("selectbox: invalid feedback carrier ownership");
      },
      baseOnly ? () => baseParent().displaySources() : undefined,
    );
    const remote = renderedContent(root, c.renderer, context, owner.signal, refresh);
    if (customInputRoot && c.customInput) {
      customInputParent = registerInputParent(customInputRoot, {
        value: inputValue,
        disabled: () => (customOwned.has("disabled") ? undefined : disabled),
        childValue: c.customInput.valueOwned,
        afterChange: true,
        change: (next, compositionEnd) =>
          update(
            () => {
              // A custom TextArea calls its parent's change handler before
              // compositionend bubbles up to the combobox.
              if (compositionEnd) compositionSearch = compositionSnapshot();
              const batch = compositionSearch;
              if (!compositionEnd) compositionSearch = undefined;
              searchChange(next, "typing", composing, batch);
              inputChanged = true;
            },
            undefined,
            true,
          ),
      });
      owner.cleanup(() => customInputParent?.dispose());
    }
    owner.cleanup(
      registerSelectControl(root, {
        focus: (options) => input.focus(options),
        blur: () => input.blur(),
        remove: (value) =>
          update(() => {
            const removed = display().find((item) => item.value === value);
            if (removed)
              displayChange(
                display().filter((item) => item.value !== value),
                [removed],
                "remove",
              );
          }),
        refresh: () => {
          remote.invalidate();
          if (c.optionsSource) {
            optionsAttempt = undefined;
            refresh();
          }
        },
        scrollTo: (arg) =>
          update(() => {
            if (baseOnly) {
              baseParent().scrollTo?.(arg);
              return;
            }
            if (!holder) return;
            if (arg === null || arg === undefined) {
              flashScrollbar();
              return;
            }
            if (isRecord(arg) && ("top" in arg || "left" in arg)) {
              // Select does not supply virtual-list's scrollWidth: native X clamps to zero.
              if (arg.left !== undefined) holder.scrollLeft = 0;
              if (typeof arg.top === "number") syncScrollTop(arg.top);
              else flashScrollbar();
              schedule();
              return;
            }
            const target = typeof arg === "number" ? { index: arg } : arg;
            if (!isRecord(target)) throw Error("selectbox: invalid scroll target");
            scrollState = {
              times: 0,
              index:
                typeof target.index === "number"
                  ? target.index
                  : flattened.findIndex((row) => row.key === target.key),
              key: target.key,
              offset: typeof target.offset === "number" ? target.offset : 0,
              originAlign: target.align as "auto" | "top" | "bottom" | undefined,
            };
            schedule();
          }),
        checkpoint: () => {
          const pendingScroll = scrollState ? { ...scrollState } : null;
          const restoreMotion = popupMotion.checkpoint();
          const restoreTargetResize = targetResize.checkpoint();
          const pendingFrame = frame !== 0;
          const savedScrollbar = {
            visible: scrollbarVisible,
            until: scrollbarUntil,
            timer: scrollbarTimer !== undefined,
          };
          const savedPresentation = {
            css: presentation.read(),
            geometry,
            popupWidth,
            virtualCSS,
            scrollOffset,
            scrollbarCSS,
          };
          const savedCloseInside = closeInside;
          const renderedTree = remote.checkpoint();
          const tree = context.captureTree(root),
            native = context.checkpointNative(),
            dom = checkpointDOM(root),
            portal = popup ? checkpointDOM(popup) : undefined;
          const focus = captureFocus();
          const ancestors = new Set<HTMLElement>();
          for (const element of [input, focus?.element])
            for (let n: HTMLElement | null = element ?? null; n; n = n.parentElement)
              ancestors.add(n);
          const scroll = [...ancestors].map((node) => ({
            node,
            left: node.scrollLeft,
            top: node.scrollTop,
          }));
          const viewport = { left: window.scrollX, top: window.scrollY };
          return () => {
            // Cancel the command's work before restoring the tree: restore()
            // itself paints and must never consume a revoked scroll target.
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            scrollState = null;
            if (scrollbarTimer !== undefined) clearTimeout(scrollbarTimer);
            scrollbarTimer = undefined;
            scrollbarVisible = savedScrollbar.visible;
            scrollbarUntil = savedScrollbar.until;
            closeGeneration++;
            closeChannel?.port1.close();
            closeChannel?.port2.close();
            closeChannel = undefined;
            closeInside = savedCloseInside;
            const errors: unknown[] = [];
            const attempt = (run: () => void) => {
              try {
                run();
              } catch (error) {
                errors.push(error);
              }
            };
            if (remote.enabled) {
              const restoredModels = context.models.snapshot();
              attempt(() => renderedTree.discard());
              attempt(() => context.models.restore(restoredModels));
            }
            attempt(dom);
            attempt(() => portal?.());
            attempt(() => renderedTree.restore());
            attempt(() => context.restoreTree(root, tree));
            attempt(() => restoreFocus(focus));
            for (const p of scroll)
              attempt(() => {
                if (p.node.isConnected) {
                  p.node.scrollLeft = p.left;
                  p.node.scrollTop = p.top;
                }
              });
            attempt(() => window.scrollTo(viewport.left, viewport.top));
            // Tree/focus/scroll restoration can schedule another paint. Keep
            // only the work that existed at this command's own savepoint.
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            scrollState = pendingScroll ? { ...pendingScroll } : null;
            if (scrollbarTimer !== undefined) clearTimeout(scrollbarTimer);
            scrollbarTimer = undefined;
            scrollbarVisible = savedScrollbar.visible;
            scrollbarUntil = savedScrollbar.until;
            ({ geometry, popupWidth, virtualCSS, scrollOffset, scrollbarCSS } = savedPresentation);
            // Restore can add theme metadata or repaint a newly attached
            // scrollbar. Reapply the exact original DOM/style after state work.
            attempt(dom);
            attempt(() => portal?.());
            attempt(() => presentation.write(savedPresentation.css));
            attempt(restoreMotion);
            attempt(restoreTargetResize);
            // Focus and the final DOM/CSS replay can retarget native effects.
            // Restore their clocks only after those observers have completed.
            attempt(native);
            if (holder)
              restoredScroll = {
                node: holder,
                top: holder.scrollTop,
                left: holder.scrollLeft,
              };
            if (savedScrollbar.timer)
              scrollbarTimer = setTimeout(
                () => {
                  scrollbarVisible = false;
                  paintScrollbar();
                },
                Math.max(0, scrollbarUntil - performance.now()),
              );
            if (pendingFrame) schedule();
            if (errors.length) throw new AggregateError(errors, "selectbox: Ref rollback failed");
          };
        },
      }),
    );

    owner.cleanup(() => prepared.dispose());
    owner.cleanup(() => remote.dispose());
    let parentObserverReady = false;
    if (baseOnly)
      owner.cleanup(
        observeBaseSelectParent(root, {
          update: () => {
            if (parentObserverReady) update(() => {}, undefined, true);
          },
          current: () => ({ open: visible(), lockOptions: optionsLocked }),
          toggleOpen: (next) => update(() => setOpen(next)),
        }),
      );
    owner.cleanup(
      observeSelectParent(root, () => {
        if (parentObserverReady) update(() => {}, undefined, true);
      }),
    );
    paint();
    parentObserverReady = true;
    rootWidth.finish();
    context.events.afterCommit(() => {
      if (owner.signal.aborted || initialSearchEffectDone) return;
      initialSearchEffectDone = true;
      // BaseSelect's rawOpen effect also runs on the initial closed mount.
      // A stable Region restore retains this effect's completed generation.
      if (!open && !multiple && !combobox && search) update(() => searchChange("", "effect"));
    });
    return {
      update: refresh,
      native: {
        change: rootWidth.change,
        snapshot: rootWidth.nativeSnapshot,
        restore: rootWidth.nativeRestore,
      },
      prepareChange: (change) => {
        const plan = remote.prepareChange(change);
        const restoreScroll = preservePopupScroll(change.removed);
        return {
          commit: () => plan.commit(),
          rollback: () =>
            projectRendered(() => {
              plan.rollback();
              restoreScroll();
            }),
        };
      },
      beforeMount: (tree) => {
        const restoreScroll = preservePopupScroll([tree]);
        // Moving a focused Go child can synchronously dispatch focusout. Its
        // state effects may run, but painting must wait for the projection and
        // all child mounts to finish publishing their ownership links.
        projectRendered(() => {
          remote.beforeMount(tree);
          restoreScroll();
          if (c.renderer?.popup && menuParent() && !selectedMemo) {
            syncSelectionMemos(true);
            notifyActive();
          } else if (c.renderer?.popup && !menuParent() && selectedMemo) {
            selectedMemo = undefined;
            ariaMemo = undefined;
            previousCount = -1;
          }
        });
      },
      afterMount: (tree) => {
        projectRendered(() => remote.afterMount(tree));
        if (repaint) refresh();
      },
      restoreOwned: (snapshots) => {
        remote.restoreOwned(snapshots);
        if (baseOnly) baseParent().restoreOwned?.(snapshots);
      },
      autoFocus: c.autoFocus ? input : undefined,
      snapshot: () => ({
        rootWidth: rootWidth.snapshot(),
        renderedChildren: remote.snapshotOwners(),
        renderedFocus: remote.snapshotFocus(),
        initialSearchEffectDone,
        selectedMemo: memoState(selectedMemo),
        ariaMemo: memoState(ariaMemo),
        inputMeasurement: inputMeasurement === null ? null : { ...inputMeasurement },
        hasValue: value !== undefined,
        ...(value === undefined ? {} : { value: computedValue(value) as JSONValue }),
        search,
        activeValue,
        inputChanged,
        comboValueSignature: comboValueSignature ?? null,
        windowSearch,
        open,
        popupMotion: popupMotion.snapshot(),
        popupGeometry: geometry === null ? null : { ...geometry },
        targetResize: targetResize.snapshot(),
        popupWidth,
        pendingScroll: scrollSnapshot(scrollState),
        scrollTop: holder?.offsetHeight ? holder.scrollTop : scrollOffset,
        placeholderScroll: placeholder
          ? { left: placeholder.scrollLeft, top: placeholder.scrollTop }
          : null,
        active,
        flips: { ...flips },
        count: flattened.length,
        visible: visible(),
        closePending: closeChannel !== undefined,
        closeInside,
        clearLock,
        clearUntil,
        keyLock,
        composing,
        pasted,
        overflow: {
          ...overflowState,
          containerWidth: overflowContainerWidth,
          prefixWidth: overflowPrefixWidth,
          suffixWidth: overflowSuffixWidth,
          restWidth: overflowRestWidth,
          previousRestWidth: overflowPreviousRestWidth,
          widths: [...overflowWidths].map(([key, width]) => ({
            key: keyState(key as OptionValue),
            width,
          })),
        },
        values: [...cache.values].map(([key, item]) => ({
          key: keyState(key),
          item: jsonFields(item),
          label: packLabel(item.label),
        })),
        options: [...cache.options].map(([key, option]) => ({
          key: keyState(key),
          ...(option === undefined ? {} : { item: packOption(option, fields, true) }),
        })),
      }),
      restore: (saved, replacedRoot) => {
        if (!isRecord(saved) || !("rootWidth" in saved))
          throw Error("selectbox: invalid root width snapshot");
        rootWidth.restore(saved.rootWidth, () => {
          if (
            typeof saved.hasValue !== "boolean" ||
            typeof saved.initialSearchEffectDone !== "boolean" ||
            typeof saved.search !== "string" ||
            typeof saved.windowSearch !== "string" ||
            typeof saved.open !== "boolean" ||
            typeof saved.popupWidth !== "number" ||
            !Number.isFinite(saved.popupWidth) ||
            saved.popupWidth < 0 ||
            typeof saved.scrollTop !== "number" ||
            !Number.isFinite(saved.scrollTop) ||
            typeof saved.active !== "number" ||
            !Number.isInteger(saved.active) ||
            !isRecord(saved.flips) ||
            Object.entries(saved.flips).some(
              ([key, value]) =>
                !["bt", "tb", "lr", "rl"].includes(key) || typeof value !== "boolean",
            ) ||
            typeof saved.count !== "number" ||
            !Number.isInteger(saved.count) ||
            saved.count < 0 ||
            typeof saved.visible !== "boolean" ||
            typeof saved.closePending !== "boolean" ||
            typeof saved.closeInside !== "boolean" ||
            (saved.clearLock !== null && typeof saved.clearLock !== "boolean") ||
            typeof saved.clearUntil !== "number" ||
            !Number.isFinite(saved.clearUntil) ||
            typeof saved.keyLock !== "boolean" ||
            typeof saved.composing !== "boolean" ||
            (saved.pasted !== null && typeof saved.pasted !== "string") ||
            !Array.isArray(saved.values) ||
            !Array.isArray(saved.options) ||
            saved.hasValue !== Object.hasOwn(saved, "value")
          )
            throw Error("selectbox: invalid snapshot");
          const popupGeometry = readPopupGeometry(saved.popupGeometry);
          const placeholderScroll = saved.placeholderScroll;
          if (
            placeholderScroll !== null &&
            (!isRecord(placeholderScroll) ||
              Reflect.ownKeys(placeholderScroll).some((key) => key !== "left" && key !== "top") ||
              typeof placeholderScroll.left !== "number" ||
              !Number.isFinite(placeholderScroll.left) ||
              typeof placeholderScroll.top !== "number" ||
              !Number.isFinite(placeholderScroll.top))
          )
            throw Error("selectbox: invalid placeholder scroll snapshot");
          remote.expectOwned(saved.renderedChildren);
          remote.expectFocus(saved.renderedFocus);
          navigationBatch = undefined;
          const measurementState = saved.inputMeasurement;
          let retainedMeasurement: { value: string; width: number } | null = null;
          if (measurementState !== null) {
            if (
              !multiple ||
              !isRecord(measurementState) ||
              typeof measurementState.value !== "string" ||
              typeof measurementState.width !== "number" ||
              !Number.isSafeInteger(measurementState.width) ||
              measurementState.width < 0
            )
              throw Error("selectbox: invalid input measurement snapshot");
            retainedMeasurement = { value: measurementState.value, width: measurementState.width };
          }
          const overflow = saved.overflow;
          if (
            !isRecord(overflow) ||
            (overflow.displayCount !== null &&
              (typeof overflow.displayCount !== "number" ||
                !Number.isInteger(overflow.displayCount))) ||
            (overflow.suffixFixedStart !== null &&
              (typeof overflow.suffixFixedStart !== "number" ||
                !Number.isFinite(overflow.suffixFixedStart))) ||
            typeof overflow.restReady !== "boolean" ||
            (overflow.containerWidth !== null &&
              (typeof overflow.containerWidth !== "number" ||
                !Number.isFinite(overflow.containerWidth))) ||
            [
              overflow.prefixWidth,
              overflow.suffixWidth,
              overflow.restWidth,
              overflow.previousRestWidth,
            ].some(
              (value) => value !== null && (typeof value !== "number" || !Number.isFinite(value)),
            ) ||
            !Array.isArray(overflow.widths)
          )
            throw Error("selectbox: invalid overflow snapshot");
          const widths = new Map<unknown, number>();
          for (const entry of overflow.widths) {
            if (
              !isRecord(entry) ||
              typeof entry.width !== "number" ||
              !Number.isFinite(entry.width)
            )
              throw Error("selectbox: invalid overflow width");
            widths.set(stateKey(entry.key), entry.width);
          }
          const nextCache = createValueCache();
          for (const entry of saved.values) {
            if (!isRecord(entry) || !isRecord(entry.item))
              throw Error("selectbox: invalid cached value");
            const key = stateKey(entry.key);
            nextCache.values.set(key, {
              ...entry.item,
              value: key,
              label: unpackLabel(entry.label),
            });
          }
          for (const entry of saved.options) {
            if (!isRecord(entry) || (entry.item !== undefined && !isRecord(entry.item)))
              throw Error("selectbox: invalid cached option");
            nextCache.options.set(
              stateKey(entry.key),
              entry.item === undefined ? undefined : unpackOption(entry.item, fields),
            );
          }
          cache = nextCache;
          selectedMemo = readMemo(saved.selectedMemo, false);
          ariaMemo = readMemo(saved.ariaMemo, true);
          if (!!selectedMemo !== !!ariaMemo)
            throw Error("selectbox: inconsistent option selection memo");
          overflowState = {
            displayCount: overflow.displayCount as number | null,
            suffixFixedStart: overflow.suffixFixedStart as number | null,
            restReady: overflow.restReady,
          };
          overflowContainerWidth = overflow.containerWidth as number | null;
          overflowPrefixWidth = overflow.prefixWidth as number | null;
          overflowSuffixWidth = overflow.suffixWidth as number | null;
          overflowRestWidth = overflow.restWidth as number | null;
          overflowPreviousRestWidth = overflow.previousRestWidth as number | null;
          overflowWidths.clear();
          for (const [key, width] of widths) overflowWidths.set(key, width);
          inputMeasurement = retainedMeasurement;
          inputCSS =
            retainedMeasurement === null
              ? ""
              : `${inputSelector}{--select-input-width:${retainedMeasurement.width}}`;
          compositionSearch = undefined;
          if (combobox) {
            if (
              (saved.activeValue !== null && typeof saved.activeValue !== "string") ||
              typeof saved.inputChanged !== "boolean" ||
              (saved.comboValueSignature !== null && typeof saved.comboValueSignature !== "string")
            )
              throw Error("selectbox: invalid combobox snapshot");
            activeValue = saved.activeValue;
            inputChanged = saved.inputChanged;
            comboValueSignature = saved.comboValueSignature ?? undefined;
          }
          initialSearchEffectDone = saved.initialSearchEffectDone;
          activeTask = undefined;
          if (!c.controlled && !c.binding)
            value = saved.hasValue ? readComputed(saved.value) : undefined;
          if (!c.searchControlled) search = saved.search;
          if (!c.openControlled) open = saved.open;
          keyLock = saved.keyLock;
          composing = saved.composing;
          pasted = saved.pasted;
          clearUntil = saved.clearUntil;
          clearLock = performance.now() < clearUntil ? saved.clearLock : null;
          if (clearTimer !== undefined) clearTimeout(clearTimer);
          if (clearLock !== null)
            clearTimer = setTimeout(() => {
              clearLock = null;
            }, clearUntil - performance.now());
          active = saved.active;
          flips = { ...saved.flips } as Record<string, boolean>;
          previousCount = saved.count;
          previousSearch = saved.search;
          windowSearch = saved.windowSearch;
          scrollState = readScrollSnapshot(saved.pendingScroll);
          geometry = popupGeometry;
          popupWidth = saved.popupWidth;
          targetResize.restore(saved.targetResize);
          const keepClosedPopup = !replacedRoot || baseOnly || hasSelectParent(root);
          popupMotion.restore(saved.popupMotion, keepClosedPopup);
          restoreWindow = true;
          previouslyOpen = saved.visible;
          paint();
          // 还原原根节点或父组件托管的静态 Select 时，重建已关闭的列表。
          if (
            keepClosedPopup &&
            !c.renderer &&
            !popupDisplayed() &&
            isRecord(saved.popupMotion) &&
            saved.popupMotion.rendered === true
          ) {
            ensurePopup();
            paintPopupSurface();
            paintOptions(true);
          }
          if (holder) {
            scrollOffset = saved.scrollTop;
            holder.scrollTop = saved.scrollTop;
            if (!popupDisplayed()) paintScrollbar();
            restoredScroll = { node: holder, top: holder.scrollTop, left: holder.scrollLeft };
          }
          paintSelection();
          if (popupDisplayed()) {
            paintOptions();
            align();
          }
          popupMotion.afterPaint();
          prepared.flush();
          // A stable Region keeps the placeholder's native scroll position,
          // including scroll caused by focusing an interactive child. Its new
          // content naturally clamps the retained position to its own bounds.
          if (placeholder && placeholderScroll !== null) {
            placeholder.scrollLeft = placeholderScroll.left as number;
            placeholder.scrollTop = placeholderScroll.top as number;
          }
          if (saved.closePending) setOpen(false, saved.closeInside);
        });
      },
    };
  });

// Hold the original document-timeline phase across cold SSR adoption. In Blink,
// changing the adopted subtree while its SVG transform is running can leave
// the parent's scroll bounds cached at one angle. This synchronous hold avoids
// that invalidation without replacing nodes or resetting the animation clock.
function holdAdoptedLoading(root: HTMLElement): () => void {
  const suffix = root.querySelector<HTMLElement>(
    ':scope > [data-antgo-part="select-suffix"][data-antgo-select-custom-selection]',
  );
  const source = root.querySelector<HTMLTemplateElement>(
    ':scope > template[data-antgo-select-slot-source="loading"]',
  );
  if (
    !suffix ||
    !source ||
    suffix.dataset.antgoSelectCustomSelection !== source.dataset.antgoSelectSlotId
  )
    return () => {};
  const svg = suffix.querySelector<SVGSVGElement>(
    ':scope > [data-antgo-icon="loading"][data-antgo-icon-spin] > svg[data-icon="loading"][width="1em"]',
  );
  const span = svg?.parentElement;
  if (!span) return () => {};
  const held = span.getAnimations().flatMap((animation) => {
    if (
      !(animation instanceof CSSAnimation) ||
      animation.animationName !== "loadingCircle" ||
      !(animation.effect instanceof KeyframeEffect) ||
      animation.effect.target !== span ||
      animation.effect.getTiming().iterations !== Infinity ||
      animation.playState !== "running" ||
      typeof animation.currentTime !== "number"
    )
      return [];
    return [{ animation, time: animation.currentTime, start: animation.startTime }];
  });
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    for (const { animation, start } of held) {
      if (animation.playState === "idle") continue;
      animation.play();
      if (start !== null) animation.startTime = start;
    }
  };
  try {
    for (const { animation, time } of held) {
      animation.pause();
      animation.currentTime = time;
    }
  } catch (error) {
    release();
    throw error;
  }
  return release;
}
export const mount: Mount = (root, context) => {
  const release = holdAdoptedLoading(root);
  try {
    const mounted = mountSelect(root, context);
    context.events.onRollback(release);
    context.events.afterCommit(release);
    const destroy = mounted.destroy;
    return {
      ...mounted,
      destroy: () => {
        try {
          destroy();
        } finally {
          release();
        }
      },
    };
  } catch (error) {
    release();
    throw error;
  }
};
