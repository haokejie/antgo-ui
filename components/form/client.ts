import scrollIntoView from "scroll-into-view-if-needed";
import { defaultLocale } from "../../internal/browser/generated/locale";
import {
  type FormConfig,
  type FormControlAdapter,
  type FormField,
  type FormFieldData,
  type FormListOperation,
  type FormRule,
  type FormScrollOptions,
  type FormValidate,
  type JSONValue,
  parseButtonConfig,
  parseFormConfig,
  parseFormControlAdapter,
  parseFormField,
  parseFormList,
  parseFormListOperation,
  parseFormSync,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  type PreparedChange,
} from "../../internal/browser/runtime/lifecycle";
import { validateValue } from "../../internal/browser/runtime/models";
import { at, bindingPath, namePath, patchValue } from "../../internal/browser/shared/binding";
import { computedValue } from "../../internal/browser/shared/computed";
import { componentPrefix, validPrefix } from "../../internal/browser/shared/configuration";
import { mountElementDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { validateExpression } from "../../internal/browser/shared/expression";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import {
  boundaryContains,
  fieldItem,
  formBoundary,
  formContains,
  formElements,
  fragmentForm,
  itemBoundary,
  listBoundary,
  nearestForm,
} from "../../internal/browser/shared/form-boundaries";
import {
  formInitialFields,
  type InitialField,
  initializeFields,
  resetStore,
} from "../../internal/browser/shared/form-initial";
import {
  listFieldConfig,
  stableFieldName,
  synchronizedForm,
} from "../../internal/browser/shared/form-list-render";
import { mergeMessages } from "../../internal/browser/shared/form-messages";
import {
  changeQueryValues,
  type QueryContext,
  type QueryField,
  queryValues,
  readQuery,
  validateQuery,
} from "../../internal/browser/shared/form-query";
import { resetKeys } from "../../internal/browser/shared/form-reset";
import {
  debounce,
  firstFailure,
  triggers,
  type ValidationTrigger,
} from "../../internal/browser/shared/form-validation";
import { otpDeclaration } from "../../internal/browser/shared/input-otp-cell";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue } from "../../internal/browser/shared/sparse";
import {
  applyProperties,
  type NativeControl,
  nativeControl,
  validateAdapter,
  valueFromEvent,
  valueProperties,
} from "./custom-control";
import { itemContentFields, suspendedItems, validateItemContent } from "./item-content";
import { registerParentStatus } from "./parent-status";
import { logicalSubmission, projectValues, submissionCodec } from "./projection";
import {
  hasProviderCallback,
  mountProvider,
  notifyProvider,
  validateProvider,
  validateProviderForm,
} from "./provider";
import { evaluateRule } from "./rules";
import {
  paintInputStatus,
  readStatusProviders,
  resolveStatuses,
  type StatusMeta,
  statusType,
} from "./status";
import { registrationSnapshot, resetRemoved } from "./store";
import { formStyleOwners } from "./style";
import { readUpdates, updateItems } from "./update";
import { mountWatch, validateWatch } from "./watch";

type Field = {
  node: HTMLElement;
  config: FormField;
  key: string;
  control: HTMLElement;
  root: HTMLElement;
  list?: boolean;
  adapter?: FormControlAdapter;
};
type Status = {
  errors: string[];
  warnings: string[];
  touched: boolean;
  dirty: boolean;
  validating: boolean;
  sequence: number;
  validated: boolean;
  validationFailed: boolean;
  trigger?: ValidationTrigger;
  controller?: AbortController;
};
function validateRules(
  rules: FormRule[],
  config: FormConfig,
  context: ComponentContext,
  allowed: ValidationTrigger[],
  depth = 0,
): void {
  if (depth > 16) throw new Error("form: rule nesting limit");
  for (const rule of rules) {
    if (rule.transform) validateExpression(rule.transform, false);
    if (rule.fields) {
      if (rule.type !== "array" && rule.type !== "object")
        throw Error("form: fields requires an array or object rule");
      if (rule.type === "array") {
        for (const key of Object.keys(rule.fields)) {
          const index = Number(key);
          if (!Number.isInteger(index) || index < 0 || index >= 4294967295 || String(index) !== key)
            throw Error("form: invalid array rule index");
        }
      }
      validateRules(Object.values(rule.fields), config, context, allowed, depth + 1);
    }
    if (rule.defaultField) {
      if (rule.type !== "array") throw new Error("form: defaultField requires an array rule");
      validateRules([rule.defaultField], config, context, allowed, depth + 1);
    }
    if (rule.triggers && triggers(rule.triggers).some((event) => !allowed.includes(event)))
      throw new Error("form: rule triggers must be a subset of Item triggers");
    if (rule.validator) {
      const endpoint = rule.validator.binding;
      if (
        rule.equalTo ||
        endpoint.kind !== "validation" ||
        !endpoint.path ||
        !endpoint.schema ||
        endpoint.commands.length ||
        endpoint.targets?.length ||
        !equalJSON(rule.validator.values, config.codec)
      )
        throw new Error("form: invalid or incompatible validation endpoint");
    }
    if (rule.pattern !== undefined) new RegExp(rule.pattern);
    if (rule.equalTo !== undefined) {
      if (!namePath(rule.equalTo).length || !rule.message)
        throw new Error("form: invalid equality rule");
      context.models.source({ model: config.model, path: rule.equalTo });
    }
  }
}
function read(
  root: HTMLElement,
  context: ComponentContext,
  inactive = new Set<HTMLElement>(),
): {
  config: FormConfig;
  fields: Field[];
  prefix: string;
  updates: ReturnType<typeof readUpdates>;
} {
  formBoundary(root);
  const prefix = componentPrefix(root);
  const config = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (!validPrefix(config.rootPrefix)) throw Error("form: invalid root prefix");
  validateDOMEvents(config.events);
  for (const control of formElements(root, '[data-antgo-part="form-control"]')) {
    if (control.dataset.antgoFormControlOwner !== root.id)
      throw Error("form: invalid control owner");
  }
  readStatusProviders(root);
  const source = context.models.source({ model: config.model, path: [] });
  if (source.codec.kind !== "object" || !equalJSON(source.codec, config.codec))
    throw new Error("form: store codec mismatch");
  context.models.validate(config.model, config.initial);
  for (const field of config.fields?.fields ?? []) {
    if (!namePath(field.name).length) throw Error("form: empty controlled field name");
    const source = context.models.source({ model: config.model, path: field.name });
    if (field.value !== undefined) validateValue(source.codec, field.value);
  }
  triggers(config.triggers);
  validateProviderForm(root, config.provider);
  if (config.values !== undefined) {
    if (!config.onList) throw new Error("form: unexpected dynamic values");
    validateValue(config.codec, config.values);
  }
  if (config.fieldRegion) {
    const region = [...formElements(root, "[data-antgo-region]")].find(
      (node) => node.id === config.fieldRegion,
    );
    if (
      !region ||
      nearestForm(region) !== root ||
      [...formElements(root, "[data-antgo-form-list]")].some((node) => !region.contains(node))
    )
      throw Error("form: invalid renderer field Region");
  }
  const listIDs = new Set<string>();
  const listNames = new Set<string>();
  if (config.lists?.length && !config.onList) throw new Error("form: List renderer missing");
  for (const list of config.lists ?? []) {
    const source = context.models.source({ model: config.model, path: list.name });
    const name = JSON.stringify(namePath(list.name));
    if (
      source.codec.kind !== "array" ||
      source.codec.format === "sparse" ||
      !list.id ||
      listIDs.has(list.id) ||
      listNames.has(name)
    )
      throw new Error("form: invalid List registration");
    if (
      list.next < 0 ||
      list.keys.some((key) => key < 0 || key >= list.next) ||
      new Set(list.keys).size !== list.keys.length
    )
      throw new Error("form: invalid List keys");
    listIDs.add(list.id);
    listNames.add(name);
  }
  for (const marker of formElements(root, "[data-antgo-item-content]")) validateItemContent(marker);
  const suspended = suspendedItems(root);
  const fields: Field[] = [];
  const controls = new Map(formElements(root, "[id]").map((node) => [node.id, node]));
  const names = new Set<string>();
  for (const node of formElements(root, "[data-antgo-form-item]")) {
    if (inactive.has(node) || suspended.has(node.id)) continue;
    itemBoundary(node);
    if (!node.dataset.antgoFormItem) continue;
    const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
    if (field.form !== root.id) throw new Error("form: field belongs to another form");
    if (field.preserveInherited && field.preserve !== config.preserve)
      throw new Error("form: inconsistent preserve inheritance");
    const path = namePath(field.name);
    if (
      !path.length ||
      field.binding.model !== config.model ||
      !equalJSON(bindingPath(field.binding), path)
    )
      throw new Error("form: inconsistent field binding");
    if (
      !field.preserve &&
      !insideLists(path, config) &&
      typeof path[path.length - 1] === "number" &&
      at(config.codec, config.initial, path).value === undefined &&
      at(config.codec, config.initial, path.slice(0, -1)).codec.format !== "sparse"
    )
      throw new Error(
        "form: preserve=false on an absent array slot requires a missing-value codec",
      );
    const name = JSON.stringify(path);
    if (names.has(name)) throw new Error("form: duplicate field");
    names.add(name);
    const key = node.id;
    context.models.source(field.binding);
    if (field.initialValue !== undefined) {
      if (insideLists(path, config))
        throw new Error("form: Item initialValue inside List is unsupported");
      validateValue(at(config.codec, config.initial, path).codec, field.initialValue);
    }
    const control = controls.get(field.control);
    if (!control) throw new Error("form: field control missing");
    const owned = control.closest<HTMLElement>("[data-antgo-field-control]");
    if (owned?.dataset.antgoFieldControl !== field.control || owned.dataset.antgoForm !== root.id)
      throw new Error("form: field control ownership mismatch");
    for (const dependency of field.dependencies) {
      if (!namePath(dependency).length) throw new Error("form: empty dependency");
      context.models.source({ model: config.model, path: dependency });
    }
    if (field.normalize) validateExpression(field.normalize, true);
    const events = triggers(field.triggers);
    if (field.debounce < 0 || field.debounce > 2147483647)
      throw new Error("form: invalid validation debounce");
    validateRules(field.rules, config, context, events);
    if (
      field.noStyle !== (node.dataset.antgoFormNoStyle === "true") ||
      !boundaryContains(itemBoundary(node), control) ||
      fieldItem(owned) !== node
    )
      throw new Error("form: invalid field layout ownership");
    const nearest = node.parentElement?.closest<HTMLElement>('[data-antgo-part="form-item"]');
    const parent = nearest?.id ?? "";
    if (field.parent !== parent) throw new Error("form: incorrect styled Item parent");
    const rawAdapter = owned.dataset.antgoFormControlAdapter;
    if (rawAdapter !== undefined) {
      const adapter = parseFormControlAdapter(JSON.parse(rawAdapter));
      validateAdapter(adapter);
      if (owned !== control || !nativeControl(control, adapter))
        throw Error("form: custom control requires its declared native element");
      fields.push({ node, config: field, key, control, root: owned, adapter });
    } else fields.push({ node, config: field, key, control, root: owned });
  }
  for (const list of config.lists ?? []) {
    const node = [...formElements(root, "[data-antgo-form-list]")].find(
      (node) => node.id === list.id,
    );
    if (
      !(node instanceof HTMLTemplateElement) ||
      !equalJSON(parseFormList(JSON.parse(node.dataset.antgoFormList ?? "")), list)
    )
      throw new Error("form: invalid List marker");
    listBoundary(node);
    const rules = list.rules ?? [];
    for (const rule of rules)
      if (
        !rule.validator ||
        Object.keys(rule).some(
          (key) => !["validator", "message", "warningOnly", "triggers"].includes(key),
        )
      )
        throw new Error("form: List requires custom validator rules");
    validateRules(rules, config, context, triggers(list.triggers));
    fields.push({
      node,
      config: listFieldConfig(config, list, root.id),
      key: list.id,
      control: node,
      root: node,
      list: true,
    });
  }
  for (const node of formElements(root, "[data-antgo-form-list-errors]")) {
    const raw = node.dataset.antgoFormListErrors;
    if (!raw) continue;
    const path = namePath(JSON.parse(raw));
    if (!fields.some((field) => field.list && equalJSON(field.config.name, path)))
      throw new Error("form: ErrorList target missing");
  }
  return { config, fields, prefix, updates: readUpdates(root, context, config) };
}
function itemsOwner(root: HTMLElement, attached: boolean): HTMLElement {
  if (!(root instanceof HTMLTemplateElement)) throw Error("form: invalid Items marker");
  const id = root.dataset.antgoFormItems;
  if (!id) throw Error("form: missing Items owner");
  const parent = fragmentForm(root, id, attached);
  if (root.dataset.antgoFormSync) {
    synchronizedForm(root, parent);
    if (
      attached &&
      root.closest<HTMLElement>("[data-antgo-region]")?.id !== root.dataset.antgoFormSync
    )
      throw Error("form: synchronized marker outside its field Region");
    return parent;
  }
  if (
    componentPrefix(root) !== componentPrefix(parent) ||
    !equalJSON(
      parseFormConfig(JSON.parse(root.dataset.antgoProps ?? "")),
      parseFormConfig(JSON.parse(parent.dataset.antgoProps ?? "")),
    )
  )
    throw Error("form: Items configuration disagrees with owning Form");
  return parent;
}

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  if (root.hasAttribute("data-antgo-item-content")) {
    validateItemContent(root);
    return;
  }
  if (root.hasAttribute("data-antgo-form-items")) {
    itemsOwner(root, root.isConnected);
    return;
  }
  if (root.hasAttribute("data-antgo-form-provider")) {
    validateProvider(root);
    return;
  }
  if (root.hasAttribute("data-antgo-form-watch")) {
    validateWatch(root, context);
    return;
  }
  read(root, context);
};
export function initialize(root: HTMLElement, context: ComponentContext): void {
  if (
    root.hasAttribute("data-antgo-form-watch") ||
    root.hasAttribute("data-antgo-form-provider") ||
    root.hasAttribute("data-antgo-form-items") ||
    root.hasAttribute("data-antgo-item-content")
  )
    return;
  const { config } = read(root, context);
  initializeFields(context.models, config, formInitialFields(root, config));
  declareFields(context.models, config);
}

function declareFields(models: ComponentContext["models"], config: FormConfig) {
  if (!config.fields?.fields.some((field) => field.value !== undefined)) return;
  let current = models.get(config.model);
  for (const field of config.fields.fields) {
    if (field.value !== undefined)
      current = patchValue(config.codec, current, {
        path: namePath(field.name),
        value: field.value,
        merge: false,
      });
  }
  models.set(config.model, current);
}
export function reconcile(
  root: HTMLElement | undefined,
  previous: JSONValue,
  context: ComponentContext,
  remount: boolean,
): void {
  if (
    root?.hasAttribute("data-antgo-item-content") ||
    (isRecord(previous) && previous.kind === "item-content") ||
    root?.hasAttribute("data-antgo-form-items") ||
    (isRecord(previous) && previous.kind === "items") ||
    root?.hasAttribute("data-antgo-form-provider") ||
    (isRecord(previous) && previous.kind === "provider") ||
    root?.hasAttribute("data-antgo-form-watch") ||
    (isRecord(previous) && previous.kind === "watch")
  )
    return;
  const saved = registrationSnapshot(previous);
  if (!root) {
    if (saved.config.clearOnDestroy) context.models.set(saved.config.model, {});
    else
      resetRemoved(
        context.models,
        saved.config,
        saved.fields.map(({ field }) => field),
        saved.config.lists,
      );
    return;
  }
  const next = read(root, context);
  if (next.config.model !== saved.config.model)
    throw new Error("form: stable Form changed its store");
  if (remount) {
    context.models.set(
      next.config.model,
      patchValue(next.config.codec, next.config.initial, {
        path: [],
        value: context.models.get(next.config.model),
        merge: true,
      }),
    );
    initializeFields(context.models, next.config, formInitialFields(root, next.config));
    declareFields(context.models, next.config);
    return;
  }
  const names = new Set(next.fields.map((field) => JSON.stringify(field.config.name)));
  resetRemoved(
    context.models,
    next.config,
    saved.fields
      .filter(
        ({ field }) =>
          !names.has(JSON.stringify(field.name)) && !insideLists(field.name, next.config),
      )
      .map(({ field }) => field),
    (saved.config.lists ?? []).filter(
      (list) =>
        !(next.config.lists ?? []).some((current) => current.id === list.id) &&
        !insideLists(list.name, next.config),
    ),
  );
  initializeFields(
    context.models,
    next.config,
    formInitialFields(root, next.config),
    new Map(saved.fields.map(({ id, field }) => [id, field.name])),
  );
  declareFields(context.models, next.config);
}
function insideLists(path: JSONValue[], config: FormConfig): boolean {
  return (config.lists ?? []).some(
    (list) =>
      list.name.length <= path.length && equalJSON(path.slice(0, list.name.length), list.name),
  );
}
export const mount: Mount = (root, context) => {
  if (root.hasAttribute("data-antgo-form-items") || root.hasAttribute("data-antgo-item-content")) {
    const form = root.hasAttribute("data-antgo-item-content")
      ? validateItemContent(root, true)
      : itemsOwner(root, true);
    if (!context.events.mountedForms().includes(form))
      throw Error("form: fragment owner is not mounted");
    return {
      destroy: () => {},
      update: () => {},
      snapshot: () => ({
        kind: root.hasAttribute("data-antgo-item-content") ? "item-content" : "items",
      }),
      restore: () => {},
    };
  }
  if (root.hasAttribute("data-antgo-form-provider")) return mountProvider(root, context);
  if (root.hasAttribute("data-antgo-form-watch")) return mountWatch(root, context);
  return lifecycle((owner) => {
    const inactive = new Set<HTMLElement>();
    let { config, fields, prefix } = read(root, context);
    const styles = formStyleOwners(root, context);
    owner.cleanup(styles.destroy);

    let previous = context.models.get(config.model);
    const atValue = (value: JSONValue | undefined, path: (string | number)[]) =>
      at(config.codec, value, path).value;
    let submitSequence = 0;
    let validationSequence = 0;
    const validations = new Set<AbortController>();
    const silentChecks = new Set<{
      field: Field;
      values: JSONValue;
      controller: AbortController;
    }>();
    const statuses = new Map<string, Status>();
    const currentChecks = new WeakMap<AbortController, () => boolean>();
    type FieldResume = {
      field: FormField;
      values: JSONValue;
      pending: boolean;
      status: Status;
      trigger: ValidationTrigger | undefined;
    };
    const partialResumes = new Map<string, FieldResume>();
    const queryListeners = new Set<() => void>();
    let queryQueued = false;
    const publishQuery = () => {
      if (queryQueued) return;
      queryQueued = true;
      queueMicrotask(() => {
        queryQueued = false;
        if (!owner.signal.aborted) for (const listener of queryListeners) listener();
      });
    };
    const state = (field: Field): Status => {
      let value = statuses.get(field.key);
      if (!value) {
        value = {
          errors: [],
          warnings: [],
          touched: false,
          dirty: false,
          validating: false,
          sequence: 0,
          validated: false,
          validationFailed: false,
        };
        statuses.set(field.key, value);
      }
      return value;
    };
    function applyFieldMeta(data: readonly FormFieldData[]) {
      for (const change of data) {
        const field = fields.find((field) => equalJSON(field.config.name, change.name));
        if (!field) continue;
        const status = state(field);
        status.dirty = true;
        if (change.validating !== undefined) {
          invalidate(status);
          status.validating = change.validating;
          status.validated = !change.validating;
        }
        if (
          change.validating !== undefined ||
          change.errors !== undefined ||
          change.warnings !== undefined
        )
          status.validationFailed = false;
        if (change.errors !== undefined) status.errors = [...change.errors.messages];
        if (change.warnings !== undefined) status.warnings = [...change.warnings.messages];
        if (change.touched !== undefined) status.touched = change.touched;
      }
    }
    const parentStatus = registerParentStatus(context.events, root, {
      read: () =>
        fields
          .filter(
            (field) =>
              !field.list &&
              field.config.noStyle &&
              field.config.notifyParent &&
              field.config.parent,
          )
          .map((field) => {
            const own = state(field);
            const name = namePath(field.config.name);
            const list = [...(config.lists ?? [])]
              .filter(
                (list) =>
                  list.name.length < name.length &&
                  equalJSON(list.name, name.slice(0, list.name.length)),
              )
              .sort((a, b) => b.name.length - a.name.length)[0];
            let uniqueKeys = name;
            if (list) {
              const index = name[list.name.length];
              if (typeof index !== "number" || list.keys[index] === undefined)
                throw Error("form: NoStyle field outside List keys");
              uniqueKeys = [list.keys[index] as number, ...name.slice(list.name.length + 1)];
            }
            return {
              source: field.node,
              target: field.config.parent,
              key: [...name.slice(0, -1), ...uniqueKeys].join("__SPLIT__"),
              errors: own.errors,
              warnings: own.warnings,
              meta: {
                name,
                touched: own.touched,
                validating: own.validating,
                validated: own.validated && !own.validating,
              },
            };
          }),
      targets: () => formElements(root, '[data-antgo-part="form-item"]').map((node) => node.id),
      repaint: () => {
        if (!owner.signal.aborted && root.isConnected) paint();
      },
    });
    owner.cleanup(parentStatus.dispose);
    const feedbackMotion = new WeakMap<HTMLElement, Animation>();
    let painted = false;
    const paint = () => {
      // Apply every validation result together. Measure only changed feedback,
      // so validating a large form does not force a layout for each field.
      const changes: { box: HTMLElement; apply: () => void }[] = [];
      const feedback = (node: HTMLElement, children: HTMLElement[], hidden: boolean) => {
        if (
          node.hidden === hidden &&
          node.children.length === children.length &&
          children.every((child, i) => child.isEqualNode(node.children.item(i)))
        )
          return;
        const box = node.hasAttribute("data-antgo-form-list-errors") ? node : node.parentElement;
        if (!box) throw Error("form: missing feedback container");
        changes.push({
          box,
          apply() {
            node.replaceChildren(...children);
            node.hidden = hidden;
          },
        });
      };
      styles.update();
      parentStatus.publish();
      publishQuery();
      type Bucket = {
        node: HTMLElement;
        errors: string[];
        warnings: string[];
        validating: boolean;
        touched: boolean;
        validated: boolean;
        validationFailed: boolean;
      };
      const buckets = new Map<string, Bucket>();
      for (const node of formElements(root, '[data-antgo-part="form-item"]'))
        buckets.set(node.id, {
          node,
          errors: [],
          warnings: [],
          validating: false,
          touched: false,
          validated: false,
          validationFailed: false,
        });
      // Styled fields keep their own meta; NoStyle publishes through the original parent key.
      for (const field of fields) {
        if (field.config.noStyle) continue;
        const bucket = buckets.get(field.node.id);
        if (!bucket) continue;
        const own = state(field);
        bucket.errors.push(...own.errors);
        bucket.warnings.push(...own.warnings);
        bucket.validating = own.validating;
        bucket.touched = own.touched;
        bucket.validated = own.validated;
        bucket.validationFailed = own.validationFailed;
      }
      for (const bucket of buckets.values()) {
        for (const contribution of parentStatus.read(bucket.node.id)) {
          bucket.errors.push(...contribution.errors);
          bucket.warnings.push(...contribution.warnings);
        }
      }
      const providers = readStatusProviders(root);
      const metadata = new Map<string, StatusMeta>(
        [...buckets].map(([id, bucket]) => [id, bucket]),
      );
      for (const field of fields)
        if (field.config.noStyle && !field.list) metadata.set(field.node.id, state(field));
      const resolved = resolveStatuses(providers, metadata);
      for (const bucket of buckets.values()) {
        const status = resolved.get(bucket.node.id);
        if (!status) throw new Error("form: styled status missing");
        const type = status.status;
        const prefix = componentPrefix(bucket.node);
        context.themes.componentClass(
          bucket.node,
          `${prefix}-item-has-feedback`,
          status.hasFeedback && type !== "",
        );
        bucket.node.dataset.antgoStatus = type;
        for (const [suffix, active] of [
          ["has-error", type === "error"],
          ["has-warning", type === "warning"],
          ["has-success", type === "success"],
          ["is-validating", type === "validating"],
        ] as const)
          context.themes.componentClass(bucket.node, `${prefix}-item-${suffix}`, active);
        const errors = [
          ...bucket.node.querySelectorAll<HTMLElement>('[data-antgo-part="form-errors"]'),
        ].find((node) => node.id === `${bucket.node.id}-errors`);
        if (!errors) throw new Error("form: missing error element");
        errors.dataset.antgoStatus = type;
        const hide = bucket.node.dataset.antgoFormHideHelp === "true";
        const paintHelpItem = (node: HTMLElement, status: string | undefined) => {
          const names = [errors.dataset.antgoHelpClass];
          if (status) names.push(`${prefix}-item-explain-${status}`);
          node.className = names.filter(Boolean).join(" ");
          if (errors.dataset.antgoSemanticPartOwner) {
            node.dataset.antgoSemanticPart = "helpItem";
            node.dataset.antgoSemanticPartOwner = errors.dataset.antgoSemanticPartOwner;
          }
        };
        const help = errors.querySelector<HTMLElement>(":scope > [data-antgo-form-help-content]");
        if (help) {
          paintHelpItem(help, type);
          errors.hidden = hide;
          continue;
        }
        const messages =
          bucket.node.dataset.antgoFormHelpSet === "true"
            ? [{ text: bucket.node.dataset.antgoFormHelp ?? "", status: type }]
            : [
                ...bucket.errors.map((text) => ({ text, status: "error" })),
                ...bucket.warnings.map((text) => ({ text, status: "warning" })),
              ];
        feedback(
          errors,
          messages.map((message) => {
            const node = document.createElement("div");
            paintHelpItem(node, message.status);
            node.textContent = message.text;
            return node;
          }),
          hide || !messages.some((message) => message.text !== ""),
        );
      }
      for (const field of fields) {
        const own = state(field);
        const bucket = buckets.get(field.config.noStyle ? field.config.parent : field.node.id);
        const provider = resolved.get(field.node.id);
        const type = provider?.status ?? statusType(own) ?? "";
        field.root.dataset.antgoFieldStatus = type;
        const errors = field.config.noStyle ? own.errors : (bucket?.errors ?? own.errors);
        if (field.control.hasAttribute("data-antgo-input-otp")) {
          if (field.control.dataset.antgoOtpAutoInvalid === "true") {
            for (const cell of field.control.querySelectorAll<HTMLInputElement>(
              `[data-antgo-otp-wrapper="${CSS.escape(field.control.id)}"] input`,
            )) {
              if (type === "error" || errors.length) cell.setAttribute("aria-invalid", "true");
              else cell.removeAttribute("aria-invalid");
            }
          }
          continue;
        }
        if (errors.length) field.control.setAttribute("aria-invalid", "true");
        else field.control.removeAttribute("aria-invalid");
      }
      for (const input of formElements(root, "[data-antgo-status-owner]")) {
        const status = resolved.get(input.dataset.antgoStatusOwner ?? "");
        if (!status) throw new Error("form: input status missing");
        paintInputStatus(input, status, (name, active) =>
          context.themes.componentClass(input, name, active),
        );
      }
      for (const node of formElements(root, "[data-antgo-form-list-errors]")) {
        const id = node.dataset.antgoFormListErrors;
        if (!id) continue;
        const field = fields.find(
          (field) => field.list && equalJSON(field.config.name, JSON.parse(id)),
        );
        if (!field) throw new Error("form: ErrorList target missing");
        const status = state(field),
          messages = [
            ...status.errors.map((text) => ({ text, status: "error" })),
            ...status.warnings.map((text) => ({ text, status: "warning" })),
          ];
        node.dataset.antgoStatus = statusType(status) ?? "";
        feedback(
          node,
          messages.map((message) => {
            const child = document.createElement("div");
            child.className = `${prefix}-item-explain-${message.status}`;
            child.textContent = message.text;
            return child;
          }),
          messages.length === 0,
        );
      }
      const animate =
        painted &&
        changes.length > 0 &&
        root.isConnected &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches;
      painted = true;
      const token = animate
        ? context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
        : undefined;
      const time = token?.motionDurationMid;
      const duration =
        token?.motion !== false && typeof time === "string" && time.endsWith("s")
          ? Number.parseFloat(time) * (time.endsWith("ms") ? 1 : 1000)
          : 0;
      const before = duration > 0 ? changes.map(({ box }) => box.offsetHeight) : [];
      for (const { box, apply } of changes) {
        feedbackMotion.get(box)?.cancel();
        apply();
      }
      if (!before.length) return;
      const after = changes.map(({ box }) => box.offsetHeight);
      changes.forEach(({ box }, i) => {
        if (before[i] === after[i] || box.hidden) return;
        // Keep aria-invalid and live-region text current even on dismissal.
        const motion = box.animate(
          [
            { height: `${before[i]}px`, overflow: "hidden" },
            { height: `${after[i]}px`, overflow: "hidden" },
          ],
          { duration, easing: "ease-in-out" },
        );
        feedbackMotion.set(box, motion);
      });
    };
    const messages = () => {
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const form = theme.settings.locale.data.Form;
      const localized =
        isRecord(form) && isRecord(form.defaultValidateMessages)
          ? form.defaultValidateMessages
          : {};
      return mergeMessages(
        mergeMessages(
          mergeMessages(defaultLocale.Form.defaultValidateMessages, localized),
          theme.settings.formMessages ?? {},
        ),
        config.messages ?? {},
      );
    };
    const ruleErrors = async (
      field: Field,
      rule: FormRule,
      value: JSONValue | undefined,
      values: JSONValue,
      signal: AbortSignal,
      index: number,
    ): Promise<string[]> => {
      const codec = at(config.codec, values, namePath(field.config.name)).codec;
      return evaluateRule(
        rule,
        logicalValue(codec, value),
        {
          codec,
          name: namePath(field.config.name),
          label: field.config.label,
          variables: field.config.messageVariables ?? {},
          messages: messages(),
          read: (path) => at(config.codec, values, namePath(path)).value,
          remote: (remote, name, value, channel, signal) =>
            context.events.validate(
              root,
              `form.validate:${field.key}:${channel}`,
              remote.binding,
              { values, name, value: computedValue(value) },
              signal,
            ),
        },
        signal,
        String(index),
      );
    };
    const invalidate = (status: Status) => {
      status.sequence++;
      status.controller?.abort();
      delete status.controller;
      delete status.trigger;
      status.validating = false;
    };
    type CheckResult = { current: boolean; errors: string[]; warnings: string[] };
    const obsolete = (): CheckResult => ({ current: false, errors: [], warnings: [] });
    const check = async (
      field: Field,
      trigger?: ValidationTrigger,
      options?: { only: boolean; signal?: AbortSignal },
    ): Promise<CheckResult> => {
      if (!options) validationSequence++;
      if (!field.config.rules.length) return { current: true, errors: [], warnings: [] };
      const status = state(field);
      const only = options?.only ?? false;
      if (!only) invalidate(status);
      const sequence = status.sequence;
      const controller = new AbortController();
      const cancel = () => controller.abort();
      options?.signal?.addEventListener("abort", cancel, { once: true });
      if (options?.signal?.aborted) controller.abort();
      if (!only) {
        status.controller = controller;
        if (trigger) status.trigger = trigger;
        status.validated = true;
        status.dirty = true;
        status.validationFailed = false;
        status.validating = true;
        status.errors = [];
        status.warnings = [];
      }
      const values = context.models.get(config.model);
      const silent = { field, values, controller };
      if (only) silentChecks.add(silent);
      const path = namePath(field.config.name);
      const value = atValue(values, path);
      const dependencies = field.config.dependencies.map(namePath);
      const current = (): boolean => {
        if (
          owner.signal.aborted ||
          controller.signal.aborted ||
          (!only && status.sequence !== sequence) ||
          !field.node.isConnected
        )
          return false;
        const live = context.models.get(config.model);
        return (
          equalJSON(value, atValue(live, path)) &&
          dependencies.every((path) => equalJSON(atValue(values, path), atValue(live, path)))
        );
      };
      if (!only) {
        currentChecks.set(controller, current);
        paint();
      }
      const errors: string[] = [];
      const warnings: string[] = [];
      try {
        if (trigger) await debounce(field.config.debounce, controller.signal);
        if (!current()) return obsolete();
        const ordered = field.config.rules
          .map((rule, index) => ({ rule, index }))
          .filter(
            ({ rule }) => !trigger || !rule.triggers || triggers(rule.triggers).includes(trigger),
          )
          .sort((a, b) => Number(!!a.rule.warningOnly) - Number(!!b.rule.warningOnly));
        if (field.config.validationOrder === "first") {
          for (const { rule, index } of ordered) {
            const result = await ruleErrors(field, rule, value, values, controller.signal, index);
            if (!current()) return obsolete();
            (rule.warningOnly ? warnings : errors).push(...result);
            if (result.length) break;
          }
        } else {
          const promises = ordered.map(async ({ rule, index }) => ({
            messages: await ruleErrors(field, rule, value, values, controller.signal, index),
            warning: !!rule.warningOnly,
          }));
          const results =
            field.config.validationOrder === "parallel"
              ? await firstFailure(promises)
              : await Promise.all(promises);
          for (const result of results)
            (result.warning ? warnings : errors).push(...result.messages);
        }
        if (!current()) return obsolete();
        if (!only) {
          status.errors = errors;
          status.warnings = warnings;
        }
        return { current: true, errors, warnings };
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return obsolete();
        if (!only && status.sequence === sequence) status.validationFailed = true;
        throw error;
      } finally {
        options?.signal?.removeEventListener("abort", cancel);
        silentChecks.delete(silent);
        controller.abort();
        if (!only && status.sequence === sequence) {
          status.validating = false;
          delete status.controller;
          delete status.trigger;
          paint();
        }
      }
    };
    const failedFields = (selected: Field[], results: CheckResult[]) =>
      selected.flatMap((field, index) => {
        const result = results[index];
        if (!result) throw Error("form: missing validation result");
        return result.errors.length
          ? [{ name: field.config.name, errors: result.errors, warnings: result.warnings }]
          : [];
      });
    const notifyFields = (selected: Field[], results?: CheckResult[]) => {
      if (!config.onFieldsChange && !hasProviderCallback(context, config.provider, "change"))
        return;
      const snapshot = queryContext();
      const selectedKeys = new Set(selected.map((field) => field.key));
      const completed = new Map(selected.map((field, index) => [field.key, results?.[index]]));
      const allFields = snapshot.fields.map((field) => {
        const source = at(snapshot.codec, snapshot.values, field.name);
        return {
          name: field.name,
          value: computedValue(logicalValue(source.codec, source.value)),
          touched: field.touched,
          validating: field.validating,
          validated: field.validated && !field.validating && !field.validationFailed,
          errors: [...(completed.get(field.key)?.errors ?? field.errors)],
          warnings: [...field.warnings],
        };
      });
      const changedFields = allFields.filter((_, index) => {
        const field = snapshot.fields[index];
        if (!field) throw Error("form: missing field snapshot");
        return selectedKeys.has(field.key);
      });
      if (changedFields.length) notifyProvider(root, context, "change", changedFields);
      if (changedFields.length && config.onFieldsChange)
        context.events.emit(root, "form.fields-change", config.onFieldsChange, {
          changedFields,
          allFields,
        });
    };
    const notifyValues = (field: Field) => {
      if (!config.onValuesChange) return;
      const snapshot = queryContext();
      const values = changeQueryValues(snapshot, namePath(field.config.name));
      context.events.emit(root, "form.values-change", config.onValuesChange, {
        changedValues: computedValue(values.changedValues),
        allValues: computedValue(values.allValues),
      });
    };
    const runChecks = async (
      selected: Field[],
      trigger?: ValidationTrigger,
      options?: { only: boolean; signal?: AbortSignal },
      notify = true,
    ): Promise<CheckResult[]> => {
      if (!options) validationSequence++;
      const generation = submitSequence;
      const checks = selected.map((field) => check(field, trigger, options ?? { only: false }));
      if (notify) notifyFields(selected);
      const settled = await Promise.allSettled(checks);
      const failure = settled.find((result) => result.status === "rejected");
      const results = settled.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      if (
        notify &&
        !owner.signal.aborted &&
        generation === submitSequence &&
        !options?.signal?.aborted
      )
        notifyFields(selected, failure ? undefined : results);
      if (failure) throw failure.reason;
      return results;
    };
    const queueCheck = (field: Field, trigger?: ValidationTrigger) => {
      const expected = state(field),
        sequence = expected.sequence;
      queueMicrotask(() => {
        if (
          !owner.signal.aborted &&
          field.node.isConnected &&
          statuses.get(field.key) === expected &&
          expected.sequence === sequence
        )
          runChecks([field], trigger, undefined, false).catch(context.report);
      });
    };
    const resumeField = (
      field: Field,
      old: FormField,
      beforeValues: JSONValue,
      afterValues: JSONValue,
      wasPending: boolean,
      trigger: ValidationTrigger | undefined,
    ) => {
      const before = atValue(beforeValues, namePath(old.name));
      const after = atValue(afterValues, namePath(field.config.name));
      const changed = !equalJSON(before, after);
      const rulesChanged = !equalJSON(old.rules, field.config.rules);
      const dependenciesChanged =
        old.dependencies.length !== field.config.dependencies.length ||
        field.config.dependencies.some(
          (path, index) =>
            !equalJSON(
              atValue(beforeValues, namePath(old.dependencies[index] ?? path)),
              atValue(afterValues, namePath(path)),
            ),
        );
      const status = state(field);
      if (changed || rulesChanged) {
        status.errors = [];
        status.warnings = [];
        status.validating = false;
      }
      const interacted = status.validated || status.touched;
      if (wasPending) status.validating = true;
      if (
        wasPending ||
        (changed && field.list && field.config.rules.length && interacted) ||
        (rulesChanged && interacted) ||
        (dependenciesChanged &&
          (interacted || atValue(config.initial, namePath(field.config.name)) !== undefined))
      )
        queueCheck(field, trigger);
    };
    const adapters = new Map<NativeControl, { controller: AbortController; field: Field }>();
    owner.cleanup(() => {
      for (const { controller } of adapters.values()) controller.abort();
      adapters.clear();
    });
    function syncAdapters() {
      const active = new Set<HTMLElement>();
      for (const field of fields) {
        const input = field.control;
        const adapter = field.adapter;
        if (!adapter || !nativeControl(input, adapter)) continue;
        active.add(input);
        const sync = (current: Field) => {
          const source = context.models.source(current.config.binding);
          const props = valueProperties(
            current.adapter as FormControlAdapter,
            logicalValue(source.codec, source.value),
          );
          applyProperties(input, props);
        };
        sync(field);
        const previous = adapters.get(input);
        if (previous?.field.adapter?.trigger === adapter.trigger) {
          previous.field = field;
          continue;
        }
        previous?.controller.abort();
        const controller = new AbortController();
        const entry = { controller, field };
        adapters.set(input, entry);
        const signal = controller.signal;
        input.addEventListener(
          adapter.trigger,
          (event) => {
            if (event instanceof InputEvent && event.isComposing) return;
            const current = entry.field;
            const binding = current.config.binding;
            const adapter = current.adapter as FormControlAdapter;
            try {
              const next = normalize(
                input,
                context,
                binding,
                valueFromEvent(adapter, input, event),
              );
              const source = context.models.source(binding);
              valueProperties(adapter, logicalValue(source.codec, next.value));
              context.models.write(binding, next.value);
              sync(current);
              fieldChange(input, "change", next.changed);
              fieldValidate(input);
            } catch (error) {
              sync(current);
              context.report(error);
            }
          },
          { signal },
        );
        input.addEventListener("blur", () => fieldChange(input, "blur"), { signal });
      }
      for (const [input, { controller }] of adapters) {
        if (active.has(input)) continue;
        controller.abort();
        adapters.delete(input);
      }
    }
    const refreshItems = updateItems(root, context, owner.signal);
    const update = (changes: ReadonlyMap<string, "internal" | "external"> = new Map()) => {
      const registered = new Map(fields.map((field) => [field.key, field.config.name]));
      const next = read(root, context, inactive);
      fields = next.fields;
      config = next.config;
      prefix = next.prefix;
      const current = context.models.get(config.model);
      for (const pending of silentChecks) {
        const path = namePath(pending.field.config.name);
        if (
          !pending.field.node.isConnected ||
          !equalJSON(atValue(pending.values, path), atValue(current, path)) ||
          pending.field.config.dependencies.some(
            (path) =>
              !equalJSON(atValue(pending.values, namePath(path)), atValue(current, namePath(path))),
          )
        )
          pending.controller.abort();
      }
      const active = new Set(fields.map((field) => field.key));
      for (const [key, status] of statuses)
        if (!active.has(key)) {
          invalidate(status);
          statuses.delete(key);
        }
      for (const field of fields) {
        const path = namePath(field.config.name);
        const status = state(field);
        const changed = !equalJSON(atValue(previous, path), atValue(current, path));
        const dependenciesChanged = field.config.dependencies.some(
          (path) => !equalJSON(atValue(previous, namePath(path)), atValue(current, namePath(path))),
        );
        // Batched controls may begin validation after writing the field but
        // before flushing model subscribers. Only invalidate an older value.
        const checkingCurrent = status.controller && currentChecks.get(status.controller)?.();
        if ((changed || dependenciesChanged) && !checkingCurrent) {
          invalidate(status);
          status.validationFailed = false;
        }
        const previousName = registered.get(field.key);
        const established =
          previousName !== undefined && equalJSON(previousName, field.config.name);
        // A first registration receives its initial value, not an external edit.
        if (established && changed && changes.get(config.model) !== "internal") {
          status.errors = [];
          status.warnings = [];
          status.touched = true;
          status.dirty = true;
          status.validated = true;
        }
        if (
          established &&
          dependenciesChanged &&
          !checkingCurrent &&
          (status.touched || status.validated || atValue(config.initial, path) !== undefined)
        )
          queueCheck(field);
      }
      refreshItems(config, next.updates, () =>
        fields.map((field) => ({ id: field.node.id, name: field.config.name })),
      );
      previous = current;
      syncAdapters();
      paint();
      if (
        config.onList &&
        root.getAttribute("aria-busy") !== "true" &&
        (config.lists ?? []).some((list) => {
          const value = atValue(current, namePath(list.name));
          return list.keys.length !== (Array.isArray(value) ? value.length : 0);
        })
      )
        queueMicrotask(() => {
          if (
            !owner.signal.aborted &&
            root.isConnected &&
            root.getAttribute("aria-busy") !== "true"
          )
            listChange({ kind: "refresh", name: [""], indexes: [], value: null }).catch(
              context.report,
            );
        });
    };
    const collect = (): JSONValue => {
      const values = projectValues(config.codec, context.models.get(config.model), [
        ...fields.map((field) => namePath(field.config.name)),
        ...(config.lists ?? []).map((list) => namePath(list.name)),
      ]);
      validateValue(submissionCodec(config.codec), values);
      return values;
    };
    const controlFor = (name: JSONValue[]) =>
      read(root, context, inactive).fields.find(
        (field) => !field.list && equalJSON(field.config.name, name),
      )?.control;
    const focusControl = (control: HTMLElement | undefined, options?: FocusOptions) => {
      if (!control) return;
      if (control.dataset.antgoInputOtp === "true")
        otpDeclaration(control).inputs[0]?.focus(options);
      else control.focus(options);
    };
    const focus = (name: JSONValue[]) => focusControl(controlFor(name));
    const scroll = (name: JSONValue[], options: FormScrollOptions) => {
      const control = controlFor(name);
      if (!control) return;
      const { focus: shouldFocus, boundary: boundaryID, ...preferences } = options;
      const boundary = boundaryID ? document.getElementById(boundaryID) : undefined;
      if (boundary === null) throw new Error("form: scroll boundary missing");
      scrollIntoView(control, { ...preferences, ...(boundary ? { boundary } : {}) });
      if (shouldFocus) focusControl(control, { preventScroll: true });
    };
    const saveStatus = () =>
      [...statuses].map(([key, status]) => ({
        key,
        errors: [...status.errors],
        warnings: [...status.warnings],
        touched: status.touched,
        dirty: status.dirty,
        pending: !!status.controller,
        trigger: status.trigger,
        validating: status.validating && !status.controller,
        validated: status.validated,
        validationFailed: status.validationFailed,
      }));
    const restoreStatus = (saved: ReturnType<typeof saveStatus>) => {
      if (owner.signal.aborted) return;
      for (const status of statuses.values()) invalidate(status);
      statuses.clear();
      for (const { pending: _pending, trigger: _trigger, ...status } of saved)
        statuses.set(status.key, { ...status, sequence: 0 });
      for (const status of saved)
        if (status.pending) {
          const field = fields.find((field) => field.key === status.key),
            restored = statuses.get(status.key);
          if (field && restored) {
            restored.validating = true;
            queueMicrotask(() => {
              if (
                !owner.signal.aborted &&
                statuses.get(field.key) === restored &&
                field.node.isConnected
              )
                check(field, status.trigger).catch(context.report);
            });
          }
        }
      previous = context.models.get(config.model);
      paint();
    };
    const queryContext = (): QueryContext => {
      const entries: QueryField[] = fields
        .filter((field) => !inactive.has(field.node))
        .map((field) => {
          const own = state(field);
          const base: QueryField = {
            key: field.key,
            rules: field.config.rules,
            dependencies: field.config.dependencies.map(namePath),
            pending: !!own.controller,
            validated: own.validated,
            validationFailed: own.validationFailed,
            name: namePath(field.config.name),
            list: !!field.list,
            errors: [...own.errors],
            warnings: [...own.warnings],
            touched: own.touched,
            dirty: own.dirty,
            validating: own.validating,
          };
          if (!field.list)
            base.instance = {
              id: field.control.id,
              root: field.root.id,
              component: field.root.dataset.antgoComponent ?? "",
            };
          return base;
        });
      return queryValues(
        { codec: config.codec, values: previous, fields: entries },
        context.models.get(config.model),
      );
    };
    const validateFields = (request: FormValidate): (() => void) => {
      const controller = new AbortController();
      validations.add(controller);
      queueMicrotask(() => {
        if (owner.signal.aborted || controller.signal.aborted) {
          validations.delete(controller);
          return;
        }
        const execute = async () => {
          const attempt = ++validationSequence;
          fields = read(root, context, inactive).fields;
          const paths = request.read.query.names?.paths.map(namePath);
          const selected = fields.filter((field) => {
            const path = namePath(field.config.name),
              status = state(field);
            const matches =
              paths === undefined ||
              paths.some((name) =>
                request.recursive
                  ? name.length <= path.length && equalJSON(path.slice(0, name.length), name)
                  : equalJSON(name, path),
              );
            const dirty =
              status.dirty ||
              field.config.initialValue !== undefined ||
              atValue(config.initial, path) !== undefined;
            return matches && field.config.rules.length && (!request.dirty || dirty);
          });
          const results = await runChecks(selected, undefined, {
            only: request.validateOnly,
            signal: controller.signal,
          });
          if (owner.signal.aborted || controller.signal.aborted) return;
          const outOfDate =
            validationSequence !== attempt || results.some((result) => !result.current);
          const errorFields = failedFields(selected, results);
          const values = readQuery(request.read, queryContext());
          if (outOfDate || errorFields.length) {
            if (request.onFailure)
              context.events.emit(root, "form.validate-failed", request.onFailure, {
                values,
                errorFields,
                outOfDate,
                message: computedValue(errorFields[0]?.errors[0]),
              });
          } else if (request.onSuccess)
            context.events.emit(root, "form.validated", request.onSuccess, values);
        };
        execute()
          .catch(context.report)
          .finally(() => {
            controller.abort();
            validations.delete(controller);
          });
      });
      return () => {
        controller.abort();
        validations.delete(controller);
      };
    };
    const resetState = (names?: (string | number)[][]): PreparedChange => {
      const saved = saveStatus(),
        before = previous;
      const keys = resetKeys(
        root,
        fields.map((field) => ({ key: field.key, name: namePath(field.config.name) })),
        names,
      );
      const dom = context.resetFields(root, names);
      return {
        commit: () => {
          submitSequence++;
          const current = context.models.get(config.model);
          for (const field of fields) {
            const status = state(field),
              path = namePath(field.config.name);
            const changed =
              !equalJSON(atValue(previous, path), atValue(current, path)) ||
              field.config.dependencies.some(
                (path) =>
                  !equalJSON(atValue(previous, namePath(path)), atValue(current, namePath(path))),
              );
            if (keys.has(field.key) || changed) {
              invalidate(status);
              if (changed) status.validationFailed = false;
            }
            if (keys.has(field.key)) statuses.delete(field.key);
          }
          for (const pending of silentChecks) {
            const path = namePath(pending.field.config.name);
            if (
              keys.has(pending.field.key) ||
              !equalJSON(atValue(pending.values, path), atValue(current, path)) ||
              pending.field.config.dependencies.some(
                (path) =>
                  !equalJSON(
                    atValue(pending.values, namePath(path)),
                    atValue(current, namePath(path)),
                  ),
              )
            )
              pending.controller.abort();
          }
          previous = current;
          dom.commit();
          update();
        },
        rollback: () => {
          if (owner.signal.aborted) return;
          previous = context.models.get(config.model);
          dom.rollback();
          update();
          restoreStatus(saved);
          previous = before;
        },
      };
    };
    const resetAction = (names?: (string | number)[][]): PreparedChange => {
      if (!config.onList) return resetState(names);
      const controller = new AbortController();
      return {
        commit: () => {
          queueMicrotask(() => {
            if (!owner.signal.aborted && !controller.signal.aborted) {
              const operation: FormListOperation = {
                kind: "reset",
                name: [""],
                indexes: [],
                value: null,
              };
              if (names !== undefined) {
                operation.resetNames = { paths: names };
                const keys = resetKeys(
                  root,
                  fields.map((field) => ({ key: field.key, name: namePath(field.config.name) })),
                  names,
                );
                operation.resetLists = {
                  paths: fields
                    .filter((field) => field.list && keys.has(field.key))
                    .map((field) => field.config.name),
                };
                operation.value = resetStore(
                  context.models,
                  config,
                  formInitialFields(root, config),
                  names,
                );
              }
              listChange(operation).catch(context.report);
            }
          });
        },
        rollback: () => controller.abort(),
      };
    };
    owner.cleanup(
      context.events.registerForm(root, {
        change: (name) => {
          const controller = new AbortController();
          queueMicrotask(() => {
            if (owner.signal.aborted || controller.signal.aborted) return;
            try {
              fields = read(root, context, inactive).fields;
              const field = fields.find(
                (field) => field.list && equalJSON(field.config.name, name),
              );
              if (!field) throw Error("form: changed List is not registered");
              state(field).touched = true;
              state(field).dirty = true;
              notifyValues(field);
              notifyFields([field]);
              if (field.config.rules.length && triggers(field.config.triggers).includes("change"))
                runChecks([field], "change").catch(context.report);
              paint();
            } catch (error) {
              context.report(error);
            }
          });
          return () => controller.abort();
        },
        reset: resetAction,
        resetState,
        validate: validateFields,
        context: queryContext,
        subscribe: (listener) => {
          queryListeners.add(listener);
          return () => queryListeners.delete(listener);
        },
        read: (query, watch = false, preserve = false) => {
          validateQuery(query, root);
          return readQuery(query, queryContext(), watch, preserve);
        },
        focus,
        scroll,
        fields: (data) => {
          const saved = saveStatus();
          const undo = () => restoreStatus(saved);
          try {
            // Bring the form to the committed store, then apply metadata. A setFields
            // value preserves unspecified metadata, unlike an external setFieldsValue.
            const preserved = new Map(
              fields.map((field) => [JSON.stringify(field.config.name), { ...state(field) }]),
            );
            update();
            for (const field of fields) {
              const name = field.config.name;
              const valueChanged = data.some(
                (change) =>
                  change.value !== undefined &&
                  equalJSON(
                    name.slice(0, Math.min(name.length, change.name.length)),
                    change.name.slice(0, Math.min(name.length, change.name.length)),
                  ),
              );
              const old = preserved.get(JSON.stringify(name));
              if (valueChanged && old) {
                state(field).errors = old.errors;
                state(field).warnings = old.warnings;
                state(field).touched = old.touched;
                state(field).dirty = old.dirty;
                state(field).validated = old.validated;
              }
            }
            applyFieldMeta(data);
            paint();
          } catch (error) {
            undo();
            throw error;
          }
          return undo;
        },
      }),
    );
    const submit = async () => {
      const sequence = submitSequence;
      const attempt = ++validationSequence;
      fields = read(root, context, inactive).fields;
      const selected = fields.filter((field) => field.config.rules.length);
      const version = context.models.version(config.model);
      const validated = await runChecks(selected, undefined, { only: false });
      if (owner.signal.aborted || submitSequence !== sequence) return;
      const outOfDate =
        context.models.version(config.model) !== version ||
        validationSequence !== attempt ||
        validated.some((valid) => !valid.current);
      const errorFields = failedFields(selected, validated);
      const values = collect();
      if (outOfDate || errorFields.length) {
        if (config.onFailed)
          context.events.emit(root, "form.failed", config.onFailed, {
            values,
            errorFields,
            outOfDate,
            message: computedValue(errorFields[0]?.errors[0]),
          });
        const settings = context.themes.graph.require(root.dataset.antgoTheme ?? "").settings;
        const preference = config.scrollToFirstError ?? settings.formScroll;
        const first = errorFields[0];
        if (preference?.enabled && first) scroll(first.name, preference.options);
        return;
      }
      notifyProvider(
        root,
        context,
        "finish",
        computedValue(logicalSubmission(config.codec, values)),
      );
      if (config.onFinish) context.events.emit(root, "form.finish", config.onFinish, { values });
    };
    const listChange = async (operation: FormListOperation) => {
      if (!config.onList) throw new Error("form: List renderer missing");
      if (root.getAttribute("aria-busy") === "true")
        throw new Error("form: a List operation is already pending");
      const version = context.models.version(config.model);
      const values = context.models.get(config.model);
      if (config.fieldRegion && operation.kind === "reset" && !operation.resetNames)
        operation = {
          ...operation,
          value: resetStore(context.models, config, formInitialFields(root, config)),
        };
      const resetting = operation.resetNames
        ? resetKeys(
            root,
            fields.map((field) => ({ key: field.key, name: namePath(field.config.name) })),
            operation.resetNames.paths.map(namePath),
          )
        : new Set<string>();
      const lists = (config.lists ?? []).map((list) => {
        const value = at(config.codec, values, namePath(list.name)).value;
        const length = Array.isArray(value) ? value.length : 0;
        const keys = list.keys.slice(0, length);
        let next = list.next;
        while (keys.length < length) keys.push(next++);
        return { id: list.id, name: list.name, keys, next };
      });
      root.setAttribute("aria-busy", "true");
      const buttons = [...formElements(root, '[data-antgo-component="button"]')].filter(
        (button) => {
          const props = parseButtonConfig(JSON.parse(button.dataset.antgoProps ?? ""));
          return (
            (button instanceof HTMLButtonElement && button.type === "reset") ||
            props.onClick?.commands.some(
              (command) =>
                command.target === root.id &&
                (command.type === "form.list" || command.type === "form.reset"),
            )
          );
        },
      );
      const busy = (pending: boolean) => {
        for (const button of buttons) {
          button.toggleAttribute("data-antgo-form-pending", pending);
          button.dispatchEvent(new Event("antgo:button-refresh"));
        }
      };
      busy(true);
      let completed = false;
      try {
        await context.events.request(
          root,
          "form.list",
          config.onList,
          {
            values,
            lists,
            registered: fields.map((field) => ({
              id: field.node.id,
              name: field.config.name,
              reset: resetting.has(field.key),
            })),
            operation: { ...operation, value: JSON.stringify(operation.value) },
          },
          () => context.models.version(config.model) === version,
          undefined,
          config.fieldRegion ?? root.closest<HTMLElement>("[data-antgo-region]")?.id,
        );
        completed = true;
      } finally {
        root.removeAttribute("aria-busy");
        busy(false);
        if (completed && !owner.signal.aborted && root.isConnected) update();
      }
    };
    // A tooltip is inside <label>, but activating it must not toggle its field.
    const labelRoot = root instanceof HTMLTemplateElement ? root.ownerDocument : root;
    labelRoot.addEventListener(
      "click",
      (event) => {
        if (
          event.target instanceof Element &&
          event.target.closest<HTMLElement>("[data-form-label-tooltip]")?.dataset
            .formLabelTooltip === root.id
        )
          event.preventDefault();
      },
      { signal: owner.signal },
    );
    if (!(root instanceof HTMLTemplateElement))
      root.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
          submit().catch(context.report);
        },
        { signal: owner.signal },
      );
    if (!(root instanceof HTMLTemplateElement))
      root.addEventListener(
        "reset",
        (event) => {
          event.preventDefault();
          context.events.emit(
            root,
            "form.reset",
            { kind: "local", commands: [{ type: "form.reset", target: root.id, data: null }] },
            null,
          );
        },
        { signal: owner.signal },
      );
    root.addEventListener(
      "antgo:form-list",
      (event) => {
        if (!(event.target instanceof Node) || nearestForm(event.target) !== root) return;
        if (!(event instanceof CustomEvent)) throw new Error("form: invalid List event");
        listChange(parseFormListOperation(event.detail)).catch(context.report);
      },
      { signal: owner.signal },
    );
    if (!(root instanceof HTMLTemplateElement))
      mountElementDOMEvents(root, root, config.events, context, owner.signal);
    root.addEventListener(
      "antgo:form-submit",
      () => {
        submit().catch(context.report);
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "antgo:field-change",
      (event) => {
        if (!(event.target instanceof Node) || nearestForm(event.target) !== root) return;
        if (!(event instanceof CustomEvent) || !isRecord(event.detail))
          throw new Error("form: invalid change event");
        fields = read(root, context, inactive).fields;
        const control = event.detail.control;
        const field = fields.find((field) => field.config.control === control);
        if (!field) return;
        const trigger = event.detail.trigger;
        if (trigger !== "change" && trigger !== "blur")
          throw new Error("form: invalid field trigger");
        const phase = event.detail.phase;
        if (
          (phase !== "value" && phase !== "validate") ||
          typeof event.detail.changed !== "boolean"
        )
          throw Error("form: invalid field change phase");
        if (phase === "value") {
          if (trigger !== "change") throw Error("form: blur cannot change values");
          state(field).touched = true;
          state(field).dirty = true;
          if (event.detail.changed) {
            const visited = new Set<string>();
            const dependants: Field[] = [];
            const visit = (name: JSONValue[]) => {
              for (const candidate of fields) {
                if (
                  visited.has(candidate.key) ||
                  !candidate.config.dependencies.some((path) => equalJSON(path, name))
                )
                  continue;
                visited.add(candidate.key);
                const own = state(candidate);
                if (
                  own.dirty ||
                  candidate.config.initialValue !== undefined ||
                  atValue(config.initial, namePath(candidate.config.name)) !== undefined
                ) {
                  dependants.push(candidate);
                  visit(candidate.config.name);
                }
              }
            };
            visit(field.config.name);
            const checks = dependants.filter((candidate) => candidate.config.rules.length);
            if (checks.length) runChecks(checks).catch(context.report);
            notifyValues(field);
            notifyFields([field, ...dependants]);
          }
        } else {
          const selected = fields.filter((candidate) => {
            if (
              !candidate.config.rules.length ||
              !triggers(candidate.config.triggers).includes(trigger)
            )
              return false;
            return candidate.key === field.key;
          });
          if (selected.length) runChecks(selected, trigger).catch(context.report);
        }
        paint();
      },
      { signal: owner.signal },
    );
    if (config.fields) applyFieldMeta(config.fields.fields);
    update();
    owner.cleanup(context.models.subscribe(update, [config]));
    owner.cleanup(() => {
      submitSequence++;
      for (const status of statuses.values()) invalidate(status);
      for (const controller of validations) controller.abort();
      for (const pending of silentChecks) pending.controller.abort();
    });
    return {
      update,
      prepareChange: (change, models) => {
        const removed = fields.filter((field) =>
          change.removed.some(
            (tree) =>
              tree === field.root ||
              tree.contains(field.root) ||
              tree === field.node ||
              tree.contains(field.node),
          ),
        );
        const syncMarkers = change.added
          .flatMap((tree) => [...tree.querySelectorAll<HTMLElement>("[data-antgo-form-sync]")])
          .filter(
            (marker) => !!marker.dataset.antgoFormSync && marker.dataset.antgoFormItems === root.id,
          );
        if (syncMarkers.length > 1) throw Error("form: duplicate field renderer snapshots");
        const sync = syncMarkers[0] ? synchronizedForm(syncMarkers[0], root) : undefined;
        if (
          sync &&
          !syncMarkers[0]?.isConnected &&
          !change.operations?.some(
            (command) =>
              command.type === "form.sync" &&
              command.target === root.id &&
              command.data !== null &&
              parseFormSync(command.data).marker === syncMarkers[0]?.id,
          )
        )
          throw Error("form: field snapshot synchronization command missing");
        const oldProps = root.dataset.antgoProps ?? "";
        const initialFields: InitialField[] = [];
        const addedNames = new Set<string>();
        const addedFields = new Map<string, FormField>();
        for (const tree of change.added) {
          for (const { id, field } of itemContentFields(tree)) {
            if (field.form !== root.id) continue;
            addedNames.add(JSON.stringify(field.name));
            addedFields.set(id, field);
            initialFields.push({ id, name: field.name, initialValue: field.initialValue });
          }
          const nodes = [...tree.querySelectorAll<HTMLElement>("[data-antgo-form-item]")];
          if (tree instanceof HTMLElement && tree.hasAttribute("data-antgo-form-item"))
            nodes.unshift(tree);
          for (const node of nodes) {
            if (!node.dataset.antgoFormItem) continue;
            const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
            if (field.form === root.id) {
              addedNames.add(JSON.stringify(field.name));
              addedFields.set(node.id, field);
              initialFields.push({
                id: node.id,
                name: field.name,
                initialValue: field.initialValue,
              });
            }
          }
        }
        if (sync)
          for (const list of sync.lists ?? []) {
            const field = listFieldConfig(sync, list, root.id);
            addedNames.add(JSON.stringify(list.name));
            addedFields.set(list.id, field);
          }
        for (const field of removed) {
          if (
            addedFields.has(field.key) ||
            change.removed.some((tree) => tree === field.node || tree.contains(field.node))
          )
            continue;
          const continued = change.added.some((tree) => {
            const controls = [...tree.querySelectorAll<HTMLElement>("[data-antgo-field-control]")];
            if (tree instanceof HTMLElement && tree.hasAttribute("data-antgo-field-control"))
              controls.unshift(tree);
            return controls.some(
              (control) =>
                control.id === field.config.control &&
                control.dataset.antgoFieldControl === field.config.control &&
                control.dataset.antgoForm === root.id &&
                control.dataset.antgoFieldItem === field.node.id,
            );
          });
          if (continued) {
            addedNames.add(JSON.stringify(field.config.name));
            addedFields.set(field.key, field.config);
          }
        }
        resetRemoved(
          models,
          config,
          removed
            .filter(
              (field) =>
                !addedNames.has(JSON.stringify(field.config.name)) &&
                (!sync || !insideLists(field.config.name, config)),
            )
            .map((field) => field.config),
        );
        initializeFields(
          models,
          config,
          initialFields,
          new Map(fields.map((field) => [field.node.id, field.config.name])),
        );
        if (!removed.length && !sync) return { commit: () => {}, rollback: () => {} };
        const oldInactive = new Set(inactive);
        const oldResumes = new Map(partialResumes);
        const oldValues = context.models.get(config.model);
        const priorFields = [...fields];
        const pendingFields = new Set(
          priorFields.filter((field) => state(field).controller).map((field) => field.key),
        );
        const oldStatuses = new Map<string, Status>(
          [...statuses].map(([name, status]) => {
            const saved = {
              ...status,
              errors: [...status.errors],
              warnings: [...status.warnings],
              validating: status.validating && !status.controller,
            };
            delete saved.controller;
            return [name, saved];
          }),
        );
        return {
          commit: () => {
            if (sync) root.dataset.antgoProps = JSON.stringify(sync);
            for (const field of removed) {
              inactive.add(field.node);
              const status = statuses.get(field.key);
              if (status) invalidate(status);
              const replacement = addedFields.get(field.key);
              const stable =
                replacement &&
                (equalJSON(field.config.name, replacement.name) ||
                  (sync &&
                    insideLists(field.config.name, config) &&
                    insideLists(replacement.name, sync) &&
                    equalJSON(
                      stableFieldName(namePath(field.config.name), config),
                      stableFieldName(namePath(replacement.name), sync),
                    )));
              if (!stable && !addedNames.has(JSON.stringify(field.config.name)))
                statuses.delete(field.key);
              if (replacement && stable)
                partialResumes.set(field.key, {
                  field: field.config,
                  values: oldValues,
                  pending: pendingFields.has(field.key),
                  status: oldStatuses.get(field.key) as Status,
                  trigger: oldStatuses.get(field.key)?.trigger,
                });
            }
          },
          rollback: () => {
            if (sync) {
              root.dataset.antgoProps = oldProps;
              config = parseFormConfig(JSON.parse(oldProps));
            }
            partialResumes.clear();
            for (const [key, resume] of oldResumes) partialResumes.set(key, resume);
            inactive.clear();
            for (const node of oldInactive) inactive.add(node);
            for (const status of statuses.values()) invalidate(status);
            statuses.clear();
            for (const [name, status] of oldStatuses) statuses.set(name, status);
            for (const field of priorFields)
              if (pendingFields.has(field.key)) {
                state(field).validating = true;
                queueMicrotask(() => {
                  if (!owner.signal.aborted && field.node.isConnected)
                    check(field, oldStatuses.get(field.key)?.trigger).catch(context.report);
                });
              }
          },
        };
      },
      afterMount: (tree) => {
        if (!tree.contains(root) && !formContains(root, tree)) return;
        styles.update();
        for (const node of inactive) {
          if (!formContains(root, node)) {
            inactive.delete(node);
            continue;
          }
          if (!node.dataset.antgoFormItem) continue;
          const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
          const control = [...formElements(root, "[data-antgo-field-control]")].find(
            (element) => element.dataset.antgoFieldControl === field.control,
          );
          if (control && (control === tree || tree.contains(control))) inactive.delete(node);
        }
        update();
        for (const field of fields) {
          const resume = partialResumes.get(field.key);
          if (
            !resume ||
            !(
              field.node === tree ||
              tree.contains(field.node) ||
              field.root === tree ||
              tree.contains(field.root)
            )
          )
            continue;
          partialResumes.delete(field.key);
          statuses.set(field.key, {
            ...resume.status,
            errors: [...resume.status.errors],
            warnings: [...resume.status.warnings],
          });
          resumeField(
            field,
            resume.field,
            resume.values,
            context.models.get(config.model),
            resume.pending,
            resume.trigger,
          );
        }
        paint();
      },
      snapshot: () => ({
        config: JSON.parse(JSON.stringify(config)) as JSONValue,
        values: context.models.get(config.model),
        fields: fields.map((field) => ({
          id: field.node.id,
          field: JSON.parse(JSON.stringify(field.config)) as JSONValue,
        })),
        states: [...statuses].map(([name, value]) => ({
          name,
          errors: value.errors,
          warnings: value.warnings,
          touched: value.touched,
          dirty: value.dirty,
          validated: value.validated,
          validationFailed: value.validationFailed,
          validating: value.validating && !value.controller,
          pending: !!value.controller,
          pendingTrigger: value.trigger ?? null,
        })),
      }),
      restore: (snapshot) => {
        if (!isRecord(snapshot) || !Array.isArray(snapshot.states))
          throw new Error("form: invalid snapshot");
        validateValue(config.codec, snapshot.values);
        const registered = registrationSnapshot(snapshot);
        for (const status of statuses.values()) invalidate(status);
        statuses.clear();
        const pending = new Map<string, ValidationTrigger | undefined>();
        for (const saved of snapshot.states) {
          if (
            !isRecord(saved) ||
            typeof saved.name !== "string" ||
            !Array.isArray(saved.errors) ||
            !Array.isArray(saved.warnings) ||
            typeof saved.touched !== "boolean" ||
            typeof saved.dirty !== "boolean" ||
            typeof saved.validated !== "boolean" ||
            typeof saved.validationFailed !== "boolean" ||
            typeof saved.pending !== "boolean" ||
            (saved.pendingTrigger !== null &&
              saved.pendingTrigger !== "change" &&
              saved.pendingTrigger !== "blur") ||
            typeof saved.validating !== "boolean" ||
            saved.errors.some((value) => typeof value !== "string") ||
            saved.warnings.some((value) => typeof value !== "string")
          )
            throw new Error("form: invalid field snapshot");
          statuses.set(saved.name, {
            errors: saved.errors as string[],
            warnings: saved.warnings as string[],
            touched: saved.touched,
            dirty: saved.dirty,
            validated: saved.validated,
            validationFailed: saved.validationFailed,
            validating: saved.validating,
            sequence: 0,
          });
          if (saved.pending) pending.set(saved.name, saved.pendingTrigger ?? undefined);
        }
        previous = context.models.get(config.model);
        for (const field of fields) {
          const old = registered.fields.find((saved) => saved.id === field.node.id);
          if (!old) continue;
          resumeField(
            field,
            old.field,
            snapshot.values as JSONValue,
            previous,
            pending.has(field.key),
            pending.get(field.key),
          );
        }
        if (config.fields) applyFieldMeta(config.fields.fields);
        update();
      },
    };
  });
};
