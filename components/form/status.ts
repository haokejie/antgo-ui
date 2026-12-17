function feedbackProxy(root: HTMLElement) {
  const marker = root.dataset.antgoOtpFeedbackSuppressed;
  if (marker === undefined) return undefined;
  const parent = root.closest<HTMLElement>('[data-antgo-input-otp="true"]');
  if (!parent || parent.id !== marker) throw Error("form: invalid OTP feedback proxy");
  return parseInputOTP(JSON.parse(parent.dataset.antgoProps ?? ""));
}
const feedbackSuppressed = (root: HTMLElement): boolean => feedbackProxy(root) !== undefined;
// ColorTrigger consumes Form status without rendering a feedback icon slot.
const statusOnly = (root: HTMLElement): boolean =>
  root.hasAttribute("data-antgo-colorpicker-trigger");
function feedbackSelector(root: HTMLElement): string {
  if (root.dataset.antgoComponent === "inputnumber")
    return ":scope > [data-antgo-semantic-part=suffix] > [data-antgo-part=form-feedback]";
  if (root.dataset.antgoComponent === "datepicker")
    return ":scope > [data-antgo-part=datepicker-input-holder] > [data-antgo-part=datepicker-suffix] > [data-antgo-part=form-feedback]";
  if (root.dataset.antgoComponent === "mentions")
    return ":scope > [data-antgo-part=mentions-suffix] > [data-antgo-part=form-feedback]";
  if (root.dataset.antgoComponent === "selectbox")
    return ":scope > [data-antgo-part=form-feedback], :scope > [data-antgo-part=select-suffix] > [data-antgo-part=form-feedback]";
  if (root.dataset.antgoInputTextarea === "true")
    return ":scope > [data-antgo-part=input-suffix] > [data-antgo-part=textarea-feedback] > [data-antgo-part=form-feedback]";
  return ":scope > [data-antgo-part=input-suffix] > [data-antgo-part=form-feedback]";
}

import {
  type FormItemStatus,
  parseFormItemStatus,
  parseInputOTP,
} from "../../internal/browser/generated/protocol";
import {
  type Boundary,
  boundaryNodes,
  formElements,
  itemBoundary,
} from "../../internal/browser/shared/form-boundaries";
import { logicalContains } from "../../internal/browser/shared/logical-tree";

// 状态沿已登记的 Portal 归属继承；命名字段仍由 fieldItem 校验物理边界。
const statusContains = (boundary: Boundary, node: Node) =>
  boundaryNodes(boundary).some((root) => logicalContains(root, node));

export type StatusMeta = {
  errors: string[];
  warnings: string[];
  validating: boolean;
  touched: boolean;
  validated: boolean;
  validationFailed: boolean;
};
export type StatusName = "" | "success" | "warning" | "error" | "validating";
export type StatusProvider = { node: HTMLElement; config: FormItemStatus; boundary: Boundary };
export type FeedbackState = { status: StatusName; errors: string[]; warnings: string[] };
export type ResolvedStatus = {
  status: StatusName;
  hasFeedback: boolean;
  icon: FeedbackState | undefined;
};

// The undefined result is significant: NoStyle then inherits its parent's status.
export function statusType(
  meta: StatusMeta,
  feedback = false,
  explicit?: StatusName,
): StatusName | undefined {
  if (explicit !== undefined) return explicit;
  if (meta.validating) return "validating";
  if (meta.errors.length) return "error";
  if (meta.warnings.length) return "warning";
  if (!meta.validationFailed && (meta.touched || (feedback && meta.validated))) return "success";
  return undefined;
}
export function readStatusProviders(root: HTMLElement): Map<string, StatusProvider> {
  const result = new Map<string, StatusProvider>();
  const stack: StatusProvider[] = [];
  const children = new Map<string, StatusProvider[]>();
  const feedback = new Map<string, boolean>();
  for (const node of formElements(root, "[data-antgo-form-item]")) {
    const config = parseFormItemStatus(JSON.parse(node.dataset.antgoFormStatus ?? ""));
    if (
      config.form !== root.id ||
      config.noStyle !== (node.dataset.antgoFormNoStyle === "true") ||
      !node.id ||
      result.has(node.id)
    )
      throw new Error("form: invalid status provider");
    // Providers must be in DOM order, and the nearest declared boundary is the
    // parent. This also rejects crossed NoStyle ranges and forged inheritance.
    while (
      stack.length &&
      !statusContains((stack[stack.length - 1] as StatusProvider).boundary, node)
    )
      stack.pop();
    const parent = stack[stack.length - 1]?.node.id ?? "";
    if (config.parent !== parent) throw new Error("form: invalid status parent");
    const provider = { node, config, boundary: itemBoundary(node) };
    result.set(node.id, provider);
    const siblings = children.get(parent) ?? [];
    siblings.push(provider);
    children.set(parent, siblings);
    feedback.set(
      node.id,
      config.noStyle && config.feedback === undefined
        ? (feedback.get(parent) ?? false)
        : (config.feedback ?? false),
    );
    stack.push(provider);
  }
  for (const input of formElements(root, "[data-antgo-status-owner]")) {
    const owner = result.get(input.dataset.antgoStatusOwner ?? "");
    if (!owner || !statusContains(owner.boundary, input))
      throw new Error("form: invalid input status owner");
    if (children.get(owner.node.id)?.some((child) => statusContains(child.boundary, input)))
      throw new Error("form: input skipped its nearest status provider");
    const holders = input.querySelectorAll<HTMLElement>(feedbackSelector(input));
    if (holders.length > 1) throw new Error("form: duplicate input feedback");
    if (statusOnly(input) && holders.length)
      throw Error("form: ColorPicker trigger must not render a feedback slot");
    if (
      feedback.get(owner.node.id) &&
      !feedbackSuppressed(input) &&
      !statusOnly(input) &&
      holders.length !== 1
    )
      throw new Error("form: input feedback container missing");
    if (feedbackSuppressed(input) && holders.length)
      throw Error("form: OTP proxy must suppress feedback");
    for (const holder of holders) {
      if (
        holder.dataset.antgoFeedbackOwner !== owner.node.id ||
        holder.getAttribute("aria-hidden") !== "true" ||
        holder.hasAttribute("inert") !==
          (input.dataset.antgoComponent === "selectbox" ? holder.hidden : true)
      )
        throw new Error("form: invalid feedback ownership");
      const seen = new Set<string>();
      for (const slot of holder.children) {
        if (
          !(slot instanceof HTMLElement) ||
          !["success", "warning", "error", "validating"].includes(
            slot.dataset.antgoFeedbackSlot ?? "",
          ) ||
          seen.has(slot.dataset.antgoFeedbackSlot ?? "")
        )
          throw new Error("form: invalid feedback slot");
        seen.add(slot.dataset.antgoFeedbackSlot as string);
      }
      for (const text of holder.querySelectorAll<HTMLElement>("[data-antgo-feedback-text]"))
        if (
          !["status", "errors", "warnings", "error-count", "warning-count"].includes(
            text.dataset.antgoFeedbackText ?? "",
          )
        )
          throw new Error("form: invalid feedback text source");
    }
  }
  return result;
}

export function resolveStatuses(
  providers: Map<string, StatusProvider>,
  metadata: Map<string, StatusMeta>,
): Map<string, ResolvedStatus> {
  const result = new Map<string, ResolvedStatus>();
  for (const [id, { config }] of providers) {
    const parent = result.get(config.parent);
    const meta = metadata.get(id) ?? {
      errors: [],
      warnings: [],
      validating: false,
      touched: false,
      validated: false,
      validationFailed: false,
    };
    const own = statusType(meta, config.feedback === true, config.status);
    const inheritedStatus = config.noStyle ? parent?.status : undefined;
    const automaticSuccess = own === "success" && config.status === undefined;
    const status =
      automaticSuccess && inheritedStatus ? inheritedStatus : (own ?? inheritedStatus ?? "");
    const inherited = config.noStyle && config.feedback === undefined;
    const hasFeedback = inherited ? (parent?.hasFeedback ?? false) : (config.feedback ?? false);
    let icon: FeedbackState | undefined;
    if (inherited) icon = parent?.icon;
    else if (hasFeedback && status) icon = { status, errors: meta.errors, warnings: meta.warnings };
    result.set(id, { status, hasFeedback, icon });
  }
  return result;
}

export function paintInputStatus(
  root: HTMLElement,
  resolved: ResolvedStatus,
  setClass: (name: string, active: boolean) => void,
): void {
  const proxy = feedbackProxy(root);
  if (proxy)
    resolved = { ...resolved, status: proxy.status || resolved.status, hasFeedback: false };
  if (statusOnly(root)) resolved = { ...resolved, hasFeedback: false, icon: undefined };
  const custom = root.dataset.antgoInputStatus ?? "";
  const allowed =
    root.dataset.antgoComponent === "selectbox"
      ? ["success", "warning", "error", "validating"]
      : ["error", "warning"];
  if (custom && !allowed.includes(custom))
    throw Error(
      root.dataset.antgoComponent === "selectbox"
        ? "form: invalid Select status override"
        : "form: invalid Input status override",
    );
  const status = root.dataset.antgoStatusExplicit === "true" ? custom : custom || resolved.status;
  root.dataset.antgoFieldStatus = status;
  root.dataset.antgoHasFeedback = String(resolved.hasFeedback);
  const prefix = root.dataset.antgoPrefix;
  if (!prefix) throw new Error("form: status control prefix missing");
  for (const name of ["success", "warning", "error", "validating"])
    setClass(`${prefix}-status-${name}`, status === name);
  if (statusOnly(root)) return;
  const holder = root.querySelector<HTMLElement>(feedbackSelector(root));
  if (!holder && resolved.hasFeedback) throw new Error("form: input feedback container missing");
  // rc-input places the control's status immediately after its variant,
  // including when Form adds status after the initial render.
  if (status && root.dataset.antgoComponent === "input" && !root.dataset.antgoInputTextarea) {
    const classes = [...root.classList],
      name = `${prefix}-status-${status}`;
    const variant = classes.indexOf(`${prefix}-${root.dataset.antgoInputVariant}`);
    const at = classes.indexOf(name);
    if (variant !== -1 && at > variant + 1) {
      classes.splice(at, 1);
      classes.splice(variant + 1, 0, name);
      root.className = classes.join(" ");
    }
  }
  if (!holder) {
    return;
  }
  const info = resolved.icon;
  let visible = false;
  for (const slot of holder.children) {
    if (!(slot instanceof HTMLElement)) throw new Error("form: invalid feedback node");
    slot.hidden = !info || slot.dataset.antgoFeedbackSlot !== info.status;
    visible ||= !slot.hidden;
    for (const text of slot.querySelectorAll<HTMLElement>("[data-antgo-feedback-text]")) {
      const separator = text.dataset.antgoFeedbackSeparator ?? "";
      switch (text.dataset.antgoFeedbackText) {
        case "status":
          text.textContent = info?.status ?? "";
          break;
        case "errors":
          text.textContent = info?.errors.join(separator) ?? "";
          break;
        case "warnings":
          text.textContent = info?.warnings.join(separator) ?? "";
          break;
        case "error-count":
          text.textContent = String(info?.errors.length ?? 0);
          break;
        case "warning-count":
          text.textContent = String(info?.warnings.length ?? 0);
          break;
      }
    }
  }
  if (root.dataset.antgoComponent === "selectbox") {
    const suffix = root.querySelector<HTMLElement>(':scope > [data-antgo-part="select-suffix"]');
    if (!suffix) throw Error("form: Select feedback suffix is missing");
    if (visible) {
      // Move while hidden, before its native animation can start.
      holder.inert = false;
      if (holder.parentNode !== suffix) suffix.append(holder);
      holder.hidden = false;
    } else {
      holder.hidden = true;
      holder.inert = true;
      if (holder.parentNode !== root) root.insertBefore(holder, root.firstChild);
    }
  } else holder.hidden = !visible;
}
