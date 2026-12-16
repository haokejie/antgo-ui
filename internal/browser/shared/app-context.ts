import { type AppContext, parseAppContext, parseLayoutContext } from "../generated/protocol";
import { readComputed } from "./computed";
import { logicalParent } from "./logical-tree";

export function validateAppContext(frame: AppContext | undefined): void {
  if (!frame) return;
  if (
    !frame.id ||
    Array.from(frame.id).some((char) => {
      const code = char.charCodeAt(0);
      return code <= 0x20 || (code >= 0x7f && code <= 0x9f);
    }) ||
    new TextEncoder().encode(frame.id).length > 512 ||
    frame.message !== `${frame.id}-message` ||
    frame.notification !== `${frame.id}-notification` ||
    frame.modal !== `${frame.id}-modal`
  )
    throw Error("app: invalid instance identities");
  for (const [value, fields] of [
    [
      frame.messageConfig,
      "top,duration,prefixCls,transitionName,maxCount,pauseOnHover,rtl,getContainer,stack,classNames,styles",
    ],
    [
      frame.notificationConfig,
      "top,bottom,maxCount,placement,duration,prefixCls,showProgress,pauseOnHover,rtl,getContainer,stack,closeIcon,classNames,styles",
    ],
  ] as const) {
    readComputed(value);
    if (
      value.kind !== "object" ||
      !value.object ||
      Object.keys(value.object.fields).some((key) => !fields.split(",").includes(key))
    )
      throw Error("app: invalid inherited options");
  }
}

export function currentAppContext(root: HTMLElement): AppContext | undefined {
  const seen = new Set<Node>();
  for (let node: Node | null = root; node; node = logicalParent(node)) {
    if (seen.has(node)) throw Error("app: cyclic context ancestry");
    seen.add(node);
    if (!(node instanceof HTMLElement)) continue;
    if (node.hasAttribute("data-antgo-app-context")) {
      const frame = parseAppContext(JSON.parse(node.dataset.antgoAppContext ?? ""));
      validateAppContext(frame);
      return frame;
    }
    if (node.hasAttribute("data-antgo-layout")) {
      const frame = parseLayoutContext(JSON.parse(node.dataset.antgoLayout ?? "")).app;
      validateAppContext(frame);
      return frame;
    }
  }
  return undefined;
}
