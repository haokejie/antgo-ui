import {
  defaultLocale,
  languageNamePattern,
  localeKinds,
  maxLanguageNameLength,
} from "../generated/locale";
import {
  type ConfigResolved,
  type ConfigSpec,
  type ContentRuntime,
  type LocaleSpec,
  parseConfigSpec,
  type SemanticRuntime,
} from "../generated/protocol";
import { readComputed } from "./computed";
import { validateContainerTarget } from "./container-target";
import { validateContent, validateRootRef } from "./content";
import { validateExpression } from "./expression";
import { mergeMessages } from "./form-messages";
import { imageURL } from "./image-url";
import { isRecord } from "./schema";
import { validateSemanticReference } from "./semantic-resolvers";
import { semanticCSS } from "./semantic-styles";
import { validateSpaceSize } from "./space-size";
import { validateWave } from "./wave-config";

const languageName = new RegExp(languageNamePattern);
export function validateLocale(locale: LocaleSpec): void {
  if (locale.name.length > maxLanguageNameLength || !languageName.test(locale.name))
    throw new Error("locale: invalid language name");
  const visit = (value: unknown, path: string): void => {
    let kind: string = typeof value;
    if (Array.isArray(value)) kind = "array";
    if (value === null || !Object.hasOwn(localeKinds, path) || !localeKinds[path]?.includes(kind))
      throw new Error(`locale: invalid value or unknown path ${path}`);
    if (
      typeof value === "number" &&
      (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    )
      throw new Error("locale: unsafe number");
    if (Array.isArray(value)) for (const item of value) visit(item, `${path}.*`);
    else if (isRecord(value))
      for (const [name, item] of Object.entries(value)) {
        if (!name || name.includes(".") || name.includes("*"))
          throw new Error(`locale: invalid key ${name}`);
        visit(item, path ? `${path}.${name}` : name);
      }
  };
  visit(locale.data, "");
}
export function validPrefix(value: string): boolean {
  if (value.length === 0) return false;
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (
      code <= 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      (character.length === 1 && code >= 0xd800 && code <= 0xdfff)
    )
      return false;
  }
  return true;
}
export function configuration(
  value: unknown,
  semantics?: SemanticRuntime,
  contents?: ContentRuntime,
): ConfigSpec {
  const spec = parseConfigSpec(value);
  const emptyComponents = new Set<string>();
  for (const slot of spec.renderEmpty ?? []) {
    if (
      !/^(\*|[A-Z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)?)$/.test(slot.component) ||
      emptyComponents.has(slot.component) ||
      slot.content.kind === "builtin"
    )
      throw Error("config: invalid RenderEmpty entry");
    validateContent(slot.content, contents);
    emptyComponents.add(slot.component);
  }
  if (spec.prefixCls !== undefined && !validPrefix(spec.prefixCls))
    throw new Error("config: invalid prefixCls");
  if (spec.iconPrefixCls !== undefined && !validPrefix(spec.iconPrefixCls))
    throw new Error("config: invalid iconPrefixCls");
  validateContainerTarget(spec.targetContainer);
  if (spec.affix)
    semanticCSS(
      "defaults",
      [{ key: "affix", classNames: {}, styles: [{ part: "root", properties: spec.affix.style }] }],
      ["root"],
    );
  if (spec.locale) validateLocale(spec.locale);
  if (spec.wave) validateWave(spec.wave);

  if (
    spec.popupMatchSelectWidth !== undefined &&
    typeof spec.popupMatchSelectWidth !== "boolean" &&
    (typeof spec.popupMatchSelectWidth !== "number" ||
      !Number.isFinite(spec.popupMatchSelectWidth) ||
      Math.abs(spec.popupMatchSelectWidth) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("config: popupMatchSelectWidth requires boolean or a finite safe number");
  if (spec.select) {
    const d = spec.select.semantic;
    for (const rule of spec.select.suffixRender ?? []) {
      validateExpression(rule.when, false);
      validateContent(rule.content, contents);
    }
    if (d.resolve) validateSemanticReference(d.resolve, "Select", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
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
      ],
    );
    for (const node of [
      spec.select.clearIcon,
      spec.select.loadingIcon,
      spec.select.menuItemSelectedIcon,
      spec.select.removeIcon,
      spec.select.suffixIcon,
      spec.select.searchIcon,
    ])
      validateContent(node, contents);
    const search = spec.select.showSearch;
    if (search) {
      const objectFields = [
        search.searchValue,
        search.filterOption,
        search.filterExpr,
        search.filterSort,
        search.optionFilterProp,
        search.autoClearSearchValue,
        search.onSearch,
        search.searchIcon,
      ];
      if (
        (!search.object && objectFields.some((v) => v !== undefined)) ||
        (search.object && !search.enabled) ||
        (search.filterOption !== undefined && search.filterExpr !== undefined)
      )
        throw Error("config: invalid Select search union");
      if (search.filterExpr) validateExpression(search.filterExpr, false);
      if (search.filterSort) validateExpression(search.filterSort, false);
      validateContent(search.searchIcon, contents);
    }
  }
  for (const clear of [
    spec.autoComplete?.allowClear,
    spec.select?.allowClear,
    spec.treeSelect?.allowClear,
    spec.cascader?.allowClear,
    spec.inputNumber?.allowClear,
  ]) {
    if (!clear) continue;
    if (
      (!clear.object &&
        (clear.icon !== undefined ||
          clear.label !== undefined ||
          clear.disabled !== undefined ||
          clear.tabIndex !== undefined)) ||
      (clear.object && !clear.enabled) ||
      (clear.label !== undefined && clear.label !== null && typeof clear.label !== "string")
    )
      throw Error("config: invalid Select or InputNumber clear union");
    validateContent(clear.icon, contents);
  }
  if (spec.inputNumber) {
    const d = spec.inputNumber.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "InputNumber", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "prefix", "suffix", "input", "actions", "clear"],
    );
  }
  if (spec.button) {
    const d = spec.button.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Button", semantics);
    validateContent(spec.button.loadingIcon, contents);
    if (spec.button.loadingIcon?.kind === "builtin")
      throw Error("config: Button loadingIcon does not support builtin content");
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "icon", "content"],
    );
  }
  if (spec.inputPassword) {
    const d = spec.inputPassword.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "InputPassword", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "input", "prefix", "suffix", "clear", "count"],
    );
    if (spec.inputPassword.icons) {
      validateContent(spec.inputPassword.icons.hidden, contents);
      validateContent(spec.inputPassword.icons.visible, contents);
    }
  }
  if (spec.inputSearch) {
    const d = spec.inputSearch.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "InputSearch", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "input",
        "prefix",
        "suffix",
        "clear",
        "count",
        "button",
        "button.root",
        "button.icon",
        "button.content",
      ],
    );
    validateContent(spec.inputSearch.searchIcon, contents);
  }
  if (spec.otp) {
    const d = spec.otp.semantic;
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "input", "separator"],
    );
    if (d.resolve) validateSemanticReference(d.resolve, "OTP", semantics);
  }
  if (spec.textArea) {
    const d = spec.textArea.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "TextArea", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "textarea", "clear", "count"],
    );
    const clear = spec.textArea.allowClear;
    if (clear) {
      if (
        (!clear.object &&
          (clear.icon !== undefined ||
            clear.disabled !== undefined ||
            clear.tabIndex !== undefined ||
            clear.label !== undefined)) ||
        (clear.object && !clear.enabled)
      )
        throw Error("config: invalid TextArea clear union");
      validateContent(clear.icon, contents);
    }
  }
  if (spec.input) {
    const d = spec.input.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Input", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "input", "prefix", "suffix", "clear", "count"],
    );
    const clear = spec.input.allowClear;
    if (clear) {
      if (
        (!clear.object &&
          (clear.icon !== undefined ||
            clear.disabled !== undefined ||
            clear.tabIndex !== undefined ||
            clear.label !== undefined)) ||
        (clear.object && !clear.enabled)
      )
        throw Error("config: invalid Input clear union");
      validateContent(clear.icon, contents);
    }
  }
  if (spec.switch) {
    if (spec.switch.resolve) validateSemanticReference(spec.switch.resolve, "Switch", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: spec.switch.classNames, styles: spec.switch.styles },
        {
          key: "ordinary",
          classNames: {},
          styles: [{ part: "root", properties: spec.switch.style }],
        },
      ],
      ["root", "content", "indicator"],
    );
  }
  if (spec.divider) {
    if (spec.divider.resolve) validateSemanticReference(spec.divider.resolve, "Divider", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: spec.divider.classNames, styles: spec.divider.styles },
        {
          key: "ordinary",
          classNames: {},
          styles: [{ part: "root", properties: spec.divider.style }],
        },
      ],
      ["root", "rail", "content"],
    );
  }
  if (spec.spin) {
    const d = spec.spin.semantic;
    const spin = spec.spin;
    const owners =
      Number(spin.indicator !== undefined) +
      Number(spin.indicatorNode !== undefined) +
      Number(spin.emptyIndicator === true);
    if (owners > 1) throw new Error("config: Spin indicator owners are mutually exclusive");
    if (spin.indicator) validateRootRef(spin.indicator, contents);
    if (spin.indicatorNode) {
      validateContent(spin.indicatorNode, contents);
      const node = spin.indicatorNode;
      if (node.kind === "ref") {
        if (!node.ref) throw new Error("config: Spin indicator reference is missing");
        validateRootRef(node.ref, contents);
      } else if (!["undefined", "null", "bool", "number", "text"].includes(node.kind)) {
        throw new Error("config: Spin indicator requires a native root or scalar fallback");
      }
    }
    if (d.resolve) validateSemanticReference(d.resolve, "Spin", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "section", "indicator", "description", "container", "tip", "mask"],
    );
  }
  for (const [name, d, parts] of [
    ["Radio", spec.radio, ["root", "icon", "label"]],
    ["Checkbox", spec.checkbox, ["root", "icon", "label"]],
    [
      "Form",
      spec.formPresentation?.semantic,
      ["root", "label", "content", "help", "helpItem", "extra"],
    ],
    ["Progress", spec.progress, ["root", "body", "rail", "track", "indicator"]],
    ["Badge", spec.badge, ["root", "indicator"]],
    ["Ribbon", spec.ribbon, ["root", "content", "indicator"]],
  ] as const) {
    if (!d) continue;
    if (d.resolve) validateSemanticReference(d.resolve, name, semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        {
          key: "ordinary",
          classNames: {},
          styles: [{ part: name === "Ribbon" ? "indicator" : "root", properties: d.style }],
        },
      ],
      [...parts],
    );
  }
  for (const [name, d, parts] of [
    ["Tooltip", spec.formPresentation?.tooltipOptions, ["root", "container", "arrow", "ordinary"]],
    ["Tooltip", spec.tooltip, ["root", "container", "arrow", "ordinary"]],
    ["Popover", spec.popover, ["root", "container", "arrow", "title", "content", "ordinary"]],
    [
      "Popconfirm",
      spec.popconfirm,
      ["root", "container", "arrow", "title", "content", "icon", "ordinary"],
    ],
  ] as const) {
    if (!d) continue;
    if (d.semantic.resolve) validateSemanticReference(d.semantic.resolve, name, semantics);
    semanticCSS(
      "defaults",
      [
        {
          key: "popup",
          classNames: d.semantic.classNames,
          styles: [...d.semantic.styles, { part: "ordinary", properties: d.semantic.style }],
        },
      ],
      [...parts],
    );
    if (d.trigger?.some((t) => !["hover", "focus", "click", "contextMenu", "touch"].includes(t)))
      throw Error(`${name}: invalid provider trigger`);
  }

  for (const node of [spec.formPresentation?.tooltipTitle, spec.formPresentation?.tooltipIcon]) {
    if (!node) continue;
    if (node.kind === "builtin") throw Error("Form: invalid tooltip content");
    validateContent(node, contents);
  }
  if (spec.tabs) {
    for (const n of [
      spec.tabs.addIcon,
      spec.tabs.removeIcon,
      spec.tabs.moreIcon,
      spec.tabs.more?.icon,
    ])
      validateContent(n, contents);
  }
  if (spec.card || spec.cardMeta || spec.tabs) {
    for (const [d, name, parts] of [
      [
        spec.card?.semantic,
        "Card",
        ["root", "header", "body", "extra", "title", "actions", "cover"],
      ],
      [spec.cardMeta, "CardMeta", ["root", "section", "avatar", "title", "description"]],
      [
        spec.tabs?.semantic,
        "Tabs",
        ["root", "item", "remove", "indicator", "body", "content", "header", "popup.root"],
      ],
    ] as const) {
      if (!d) continue;
      if (d.resolve) validateSemanticReference(d.resolve, name, semantics);
      semanticCSS(
        "defaults",
        [
          { key: "semantic", classNames: d.classNames, styles: d.styles },
          { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
        ],
        [...parts],
      );
    }
  }
  if (spec.result) {
    const d = spec.result;
    if (d.resolve) validateSemanticReference(d.resolve, "Result", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "icon", "title", "subTitle", "extra", "body"],
    );
  }
  if (spec.descriptions) {
    const d = spec.descriptions;
    if (d.resolve) validateSemanticReference(d.resolve, "Descriptions", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "header", "title", "extra", "label", "content"],
    );
  }
  if (spec.segmented) {
    const d = spec.segmented;
    if (d.resolve) validateSemanticReference(d.resolve, "Segmented", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "item", "label", "icon"],
    );
  }
  for (const [name, component, parts] of [
    ["calendar", "Calendar", ["root", "header", "body", "content", "item", "itemContent"]],
    ["slider", "Slider", ["root", "tracks", "track", "rail", "handle"]],
    ["tree", "Tree", ["root", "item", "itemIcon", "itemTitle", "itemSwitcher"]],
    ["masonry", "Masonry", ["root", "item"]],
    ["listy", "Listy", ["root", "item", "groupHeader"]],
    ["typography", "Typography", ["root", "actions", "action", "textarea"]],
    ["message", "Message", ["list", "listContent", "root", "wrapper", "icon", "title"]],
  ] as const) {
    const defaults = spec[name];
    if (!defaults) continue;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, component, semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      [...parts],
    );
  }
  if (spec.notification) {
    const defaults = spec.notification.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Notification", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      [
        "list",
        "listContent",
        "wrapper",
        "root",
        "title",
        "description",
        "actions",
        "icon",
        "section",
        "close",
        "progress",
      ],
    );
    validateContent(spec.notification.closeIcon, contents);
  }
  if (spec.treeSelect) {
    const d = spec.treeSelect.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "TreeSelect", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "prefix",
        "suffix",
        "input",
        "placeholder",
        "content",
        "item",
        "itemContent",
        "itemRemove",
        "popup.root",
        "popup.item",
        "popup.itemTitle",
        "popup.itemSwitcher",
      ],
    );
    if (
      spec.treeSelect.variant &&
      !["outlined", "borderless", "filled", "underlined"].includes(spec.treeSelect.variant)
    )
      throw Error("config: invalid TreeSelect variant");
    validateContent(spec.treeSelect.switcherIcon, contents);
  }
  if (spec.cascader) {
    const d = spec.cascader.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Cascader", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "prefix",
        "suffix",
        "input",
        "placeholder",
        "content",
        "item",
        "itemContent",
        "itemRemove",
        "popup.root",
        "popup.list",
        "popup.listItem",
      ],
    );
    if (
      spec.cascader.variant &&
      !["outlined", "borderless", "filled", "underlined"].includes(spec.cascader.variant)
    )
      throw Error("config: invalid Cascader variant");
    for (const node of [
      spec.cascader.expandIcon,
      spec.cascader.loadingIcon,
      spec.cascader.removeIcon,
      spec.cascader.suffixIcon,
      spec.cascader.clearIcon,
      spec.cascader.searchIcon,
    ])
      validateContent(node, contents);
  }
  if (spec.colorPicker) {
    const defaults = spec.colorPicker.semantic;
    if (Object.hasOwn(defaults.classNames, "popupOverlayInner"))
      throw Error("colorpicker: popupOverlayInner is a style only");
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "ColorPicker", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      [
        "root",
        "body",
        "content",
        "description",
        "popup.root",
        "popup.container",
        "popupOverlayInner",
      ],
    );
  }
  if (spec.table) {
    if (spec.table.scroll) {
      const { x, y } = spec.table.scroll;
      if (
        x !== undefined &&
        x !== true &&
        typeof x !== "string" &&
        !(typeof x === "number" && Number.isFinite(x))
      )
        throw Error("config: Table scroll.x requires a finite number, string or true");
      if (
        y !== undefined &&
        typeof y !== "string" &&
        !(typeof y === "number" && Number.isFinite(y))
      )
        throw Error("config: Table scroll.y requires a finite number or string");
    }
    const defaults = spec.table.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Table", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      [
        "root",
        "section",
        "title",
        "footer",
        "content",
        "header.wrapper",
        "header.row",
        "header.cell",
        "body.wrapper",
        "body.row",
        "body.cell",
        "pagination.root",
        "pagination.item",
      ],
    );
  }
  if (spec.rangePicker) {
    const defaults = spec.rangePicker;
    if (
      defaults.variant &&
      !["outlined", "borderless", "filled", "underlined"].includes(defaults.variant)
    )
      throw Error("config: invalid RangePicker variant");
    semanticCSS(
      "defaults",
      [{ key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] }],
      ["root"],
    );
    validateContent(defaults.separator, contents);
  }
  for (const [name, defaults, panelParts] of [
    ["DatePicker", spec.datePicker, ["popup.header", "popup.body"]],
    ["TimePicker", spec.timePicker, []],
  ] as const) {
    if (!defaults) continue;
    const d = defaults.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, name, semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "prefix",
        "input",
        "suffix",
        "popup.root",
        ...panelParts,
        "popup.content",
        "popup.item",
        "popup.footer",
        "popup.container",
      ],
    );
    if (
      defaults.variant &&
      !["outlined", "borderless", "filled", "underlined"].includes(defaults.variant)
    )
      throw Error(`config: invalid ${name} variant`);
    const clear = defaults.allowClear;
    if (
      clear &&
      ((!clear.object &&
        (clear.icon !== undefined ||
          clear.disabled !== undefined ||
          clear.tabIndex !== undefined ||
          clear.label !== undefined)) ||
        (clear.object && !clear.enabled))
    )
      throw Error(`config: invalid ${name} clear union`);
    validateContent(defaults.suffix, contents);
    validateContent(defaults.suffixIcon, contents);
    validateContent(defaults.clearIcon, contents);
    validateContent(clear?.icon, contents);
  }
  if (spec.mentions) {
    const d = spec.mentions.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Mentions", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "textarea", "popup", "suffix"],
    );
    const clear = spec.mentions.allowClear;
    if (
      clear &&
      ((!clear.object &&
        (clear.icon !== undefined ||
          clear.disabled !== undefined ||
          clear.tabIndex !== undefined ||
          clear.label !== undefined)) ||
        (clear.object && !clear.enabled))
    )
      throw Error("config: invalid Mentions clear union");
    validateContent(clear?.icon, contents);
  }
  if (spec.tour) {
    const d = spec.tour.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Tour", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "cover",
        "close",
        "mask",
        "section",
        "footer",
        "actions",
        "indicator",
        "indicators",
        "header",
        "title",
        "description",
      ],
    );
    validateContent(spec.tour.closeIcon, contents);
  }
  if (spec.transfer) {
    const defaults = spec.transfer.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Transfer", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      [
        "root",
        "section",
        "header",
        "title",
        "body",
        "list",
        "item",
        "itemIcon",
        "itemContent",
        "footer",
        "actions",
        "source.section",
        "source.header",
        "source.title",
        "source.body",
        "source.list",
        "source.item",
        "source.itemIcon",
        "source.itemContent",
        "source.footer",
        "target.section",
        "target.header",
        "target.title",
        "target.body",
        "target.list",
        "target.item",
        "target.itemIcon",
        "target.itemContent",
        "target.footer",
      ],
    );
    validateContent(spec.transfer.selectionsIcon, contents);
  }
  if (spec.image) {
    const image = spec.image;
    const parts = [
      "root",
      "image",
      "cover",
      "placeholder.progress.root",
      "placeholder.progress.content",
      "placeholder.progress.rail",
      "placeholder.progress.indicator",
      "popup.root",
      "popup.mask",
      "popup.body",
      "popup.footer",
      "popup.actions",
      "popup.close",
    ];
    const defaults = image.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Image", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      parts,
    );
    if (image.preview) {
      const preview = image.preview;
      validateContent(preview.closeIcon, contents);
      semanticCSS(
        "defaults",
        [{ key: "semantic", classNames: preview.classNames, styles: preview.styles }],
        parts,
      );
      if (
        preview.mask?.boolean !== undefined &&
        (preview.mask.enabled !== undefined ||
          preview.mask.blur !== undefined ||
          preview.mask.closable !== undefined)
      )
        throw Error("image: preview mask boolean and object are exclusive");
    }
  }
  if (spec.list) {
    semanticCSS(
      "defaults",
      [{ key: "ordinary", classNames: {}, styles: [{ ...spec.list.style, part: "root" }] }],
      ["root"],
    );
    const item = spec.list.item;
    if (item) {
      if (item.class || Object.keys(item.style).length || item.resolve)
        throw Error("config: List.Item supports only actions/extra semantic defaults");
      semanticCSS(
        "defaults",
        [{ key: "semantic", classNames: item.classNames, styles: item.styles }],
        ["actions", "extra"],
      );
    }
  }
  if (spec.pagination) {
    const d = spec.pagination.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Pagination", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "item"],
    );
  }
  if (spec.upload) {
    const defaults = spec.upload.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Upload", semantics);
    semanticCSS(
      "upload-defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        {
          key: "ordinary",
          classNames: {},
          styles: [{ part: "trigger", properties: defaults.style }],
        },
      ],
      ["root", "list", "item", "trigger"],
    );
    const accept = spec.upload.accept === undefined ? undefined : readComputed(spec.upload.accept);
    if (accept !== undefined && accept !== null && typeof accept !== "string") {
      if (
        !isRecord(accept) ||
        Object.keys(accept).some((key) => key !== "format" && key !== "filter") ||
        (accept.format !== undefined &&
          accept.format !== null &&
          typeof accept.format !== "string") ||
        (Object.hasOwn(accept, "filter") && accept.filter !== "native")
      )
        throw Error("config: invalid Upload.accept object");
    }
    if (spec.upload.acceptFilter) {
      if (!isRecord(accept) || accept.filter !== undefined)
        throw Error("config: Upload.acceptFilter requires an accept object without native filter");
      validateExpression(spec.upload.acceptFilter, false);
    }
    if (spec.upload.progress !== undefined) {
      const progress = readComputed(spec.upload.progress);
      if (progress !== undefined && progress !== null && !isRecord(progress))
        throw Error("config: Upload.progress requires an object or null");
    }
  }
  if (spec.app)
    semanticCSS(
      "app-defaults",
      [
        {
          key: "style",
          classNames: {},
          styles: [{ part: "root", properties: spec.app.style ?? {} }],
        },
      ],
      ["root"],
    );
  if (spec.modal) {
    for (const node of [
      spec.modal.infoIcon,
      spec.modal.successIcon,
      spec.modal.errorIcon,
      spec.modal.warningIcon,
    ])
      validateContent(node, contents);
  }
  if (spec.drawer) {
    const drawer = spec.drawer;
    if (
      drawer.mask?.boolean !== undefined &&
      (drawer.mask.enabled !== undefined ||
        drawer.mask.blur !== undefined ||
        drawer.mask.closable !== undefined)
    )
      throw Error("drawer: mask boolean and object are exclusive");
    if (drawer.closable) {
      const close = drawer.closable;
      if (
        close.boolean !== undefined &&
        (close.disabled !== undefined ||
          close.placement !== "" ||
          close.closeIcon !== undefined ||
          Object.keys(close.attrs).length)
      )
        throw Error("drawer: closable boolean and object are exclusive");
      if (!["", "start", "end"].includes(close.placement))
        throw Error("drawer: invalid close placement");
      validateContent(close.closeIcon, contents);
    }
    validateContent(drawer.closeIcon, contents);
    const d = drawer.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Drawer", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "mask",
        "header",
        "title",
        "extra",
        "section",
        "body",
        "footer",
        "wrapper",
        "dragger",
        "close",
        "content",
      ],
    );
  }
  if (spec.splitter) {
    const d = spec.splitter;
    if (d.resolve) validateSemanticReference(d.resolve, "Splitter", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "panel", "dragger.default", "dragger.active"],
    );
  }
  if (spec.steps) {
    const d = spec.steps;
    if (d.resolve) validateSemanticReference(d.resolve, "Steps", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "item",
        "itemWrapper",
        "itemIcon",
        "itemSection",
        "itemHeader",
        "itemTitle",
        "itemSubtitle",
        "itemContent",
        "itemRail",
      ],
    );
  }
  if (spec.timeline) {
    const d = spec.timeline;
    if (d.resolve) validateSemanticReference(d.resolve, "Timeline", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "item",
        "itemWrapper",
        "itemIcon",
        "itemSection",
        "itemHeader",
        "itemTitle",
        "itemContent",
        "itemRail",
      ],
    );
  }
  if (spec.statistic) {
    const d = spec.statistic;
    if (d.resolve) validateSemanticReference(d.resolve, "Statistic", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "content", "value", "title", "header", "prefix", "suffix"],
    );
  }
  if (spec.qrcode) {
    const d = spec.qrcode;
    if (d.resolve) validateSemanticReference(d.resolve, "QRCode", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "cover"],
    );
  }
  if (spec.borderBeam) {
    const d = spec.borderBeam;
    if (d.resolve || Object.keys(d.classNames).length || d.styles.length)
      throw Error("config: BorderBeam supports Class and Style only");
    semanticCSS(
      "defaults",
      [{ key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] }],
      ["root"],
    );
  }
  if (spec.rate) {
    const d = spec.rate;
    if (d.resolve || Object.keys(d.classNames).length || d.styles.length)
      throw Error("config: Rate supports Class and Style only");
    semanticCSS(
      "defaults",
      [{ key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] }],
      ["root"],
    );
  }
  if (spec.breadcrumb) {
    const d = spec.breadcrumb.semantic;
    validateContent(spec.breadcrumb.separator, contents);
    validateContent(spec.breadcrumb.dropdownIcon, contents);
    if (d.resolve) validateSemanticReference(d.resolve, "Breadcrumb", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "item", "separator"],
    );
  }
  if (spec.dropdown) {
    const d = spec.dropdown;
    if (d.resolve) validateSemanticReference(d.resolve, "Dropdown", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "menu", "item", "itemTitle", "itemIcon", "itemContent"],
    );
  }
  if (spec.menu) {
    const d = spec.menu.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Menu", semantics);
    if (spec.menu.expandIcon) validateRootRef(spec.menu.expandIcon, contents);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "itemTitle",
        "list",
        "item",
        "itemIcon",
        "itemContent",
        "popup.root",
        "subMenu.item",
        "subMenu.itemTitle",
        "subMenu.list",
        "subMenu.itemContent",
        "subMenu.itemIcon",
      ],
    );
  }
  if (spec.collapse) {
    const d = spec.collapse.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Collapse", semantics);
    if (spec.collapse.expandIcon) validateRootRef(spec.collapse.expandIcon, contents);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "header", "title", "body", "icon"],
    );
  }
  if (spec.watermark) {
    const d = spec.watermark;
    if (d.resolve || Object.keys(d.classNames).length || d.styles.length)
      throw Error("config: Watermark supports Class and Style only");
    semanticCSS(
      "defaults",
      [{ key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] }],
      ["root"],
    );
  }

  if (spec.floatButton) validateContent(spec.floatButton.backTopIcon, contents);
  if (spec.floatButtonGroup) {
    const d = spec.floatButtonGroup.semantic;
    validateContent(spec.floatButtonGroup.closeIcon, contents);
    if (d.resolve) validateSemanticReference(d.resolve, "FloatButtonGroup", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      [
        "root",
        "list",
        "item",
        "itemIcon",
        "itemContent",
        "trigger",
        "triggerIcon",
        "triggerContent",
      ],
    );
  }
  if (spec.skeleton) {
    if (spec.skeleton.resolve)
      validateSemanticReference(spec.skeleton.resolve, "Skeleton", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: spec.skeleton.classNames, styles: spec.skeleton.styles },
        {
          key: "ordinary",
          classNames: {},
          styles: [{ part: "root", properties: spec.skeleton.style }],
        },
      ],
      ["root", "header", "section", "avatar", "title", "paragraph"],
    );
  }
  if (spec.space) {
    if (spec.space.size) validateSpaceSize(spec.space.size);
    const defaults = spec.space.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Space", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      ["root", "item", "separator"],
    );
  }
  if (spec.empty) {
    validateContent(spec.empty.image, contents);
    if (spec.empty.image?.kind === "text") imageURL(spec.empty.image.text ?? "");
    const defaults = spec.empty.semantic;
    if (defaults.resolve) validateSemanticReference(defaults.resolve, "Empty", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: defaults.classNames, styles: defaults.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: defaults.style }] },
      ],
      ["root", "image", "description", "footer"],
    );
  }
  if (spec.alert) {
    const a = spec.alert;
    if (!["", "outlined", "filled"].includes(a.variant))
      throw Error("config: invalid Alert variant");
    if (a.close && a.closable !== undefined)
      throw Error("config: Alert close object and closable are mutually exclusive");
    if (a.close)
      for (const name of Object.keys(a.close.attrs))
        if (
          !/^(?:aria-|data-)[A-Za-z0-9_.:-]+$/.test(name) ||
          name.toLowerCase().startsWith("data-antgo")
        )
          throw Error("config: invalid Alert close attribute");
    for (const node of [
      a.closeIcon,
      a.close?.icon,
      a.successIcon,
      a.infoIcon,
      a.warningIcon,
      a.errorIcon,
    ])
      validateContent(node, contents);
    const d = a.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Alert", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "icon", "section", "title", "description", "actions", "close"],
    );
  }
  if (spec.tag) {
    if (!["", "filled", "solid", "outlined"].includes(spec.tag.variant))
      throw Error("config: invalid tag variant");
    for (const name of Object.keys(spec.tag.closeAttrs))
      if (
        !/^(?:aria-|data-)[A-Za-z0-9_.:-]+$/.test(name) ||
        name.toLowerCase().startsWith("data-antgo")
      )
        throw Error("config: invalid Tag close attribute");
    if (spec.tag.closeRenderer && spec.tag.closeIcon)
      throw Error("config: Tag close content and renderer are mutually exclusive");
    validateContent(spec.tag.closeIcon, contents);
    if (spec.tag.closeRenderer) validateRootRef(spec.tag.closeRenderer, contents);
    const d = spec.tag.semantic;
    if (d.resolve) validateSemanticReference(d.resolve, "Tag", semantics);
    semanticCSS(
      "defaults",
      [
        { key: "semantic", classNames: d.classNames, styles: d.styles },
        { key: "ordinary", classNames: {}, styles: [{ part: "root", properties: d.style }] },
      ],
      ["root", "icon", "content", "close", "item"],
    );
  }
  if (spec.avatar)
    semanticCSS(
      "defaults",
      [{ key: "root", classNames: {}, styles: [{ part: "root", properties: spec.avatar.style }] }],
      ["root"],
    );
  if (spec.layout)
    semanticCSS(
      "defaults",
      [{ key: "root", classNames: {}, styles: [{ part: "root", properties: spec.layout.style }] }],
      ["root"],
    );
  if (spec.carousel)
    semanticCSS(
      "defaults",
      [
        {
          key: "inner",
          classNames: {},
          styles: [{ part: "root", properties: spec.carousel.style }],
        },
      ],
      ["root"],
    );
  if (spec.flex)
    semanticCSS(
      "defaults",
      [{ key: "root", classNames: {}, styles: [{ part: "root", properties: spec.flex.style }] }],
      ["root"],
    );
  return spec;
}
export function resolveConfiguration(
  spec: ConfigSpec,
  parent?: ConfigResolved,
  semantics?: SemanticRuntime,
  contents?: ContentRuntime,
): ConfigResolved {
  configuration(spec, semantics, contents);
  const base: ConfigResolved = parent ?? {
    prefixCls: "ant",
    iconPrefixCls: "anticon",
    size: "middle",
    disabled: false,
    direction: "ltr",
    locale: { name: "en_US", data: defaultLocale },
  };
  const result = { ...base, ...spec };
  if (base.formMessages || spec.formMessages)
    result.formMessages = mergeMessages(base.formMessages ?? {}, spec.formMessages ?? {});
  return result;
}
export function componentPrefix(root: HTMLElement): string {
  const prefix = root.dataset.antgoPrefix;
  if (!prefix || !validPrefix(prefix))
    throw new Error("config: missing or invalid component prefix");
  return prefix;
}
