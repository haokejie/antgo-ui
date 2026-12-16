import { computedValue } from "../../internal/browser/shared/computed";

export { prepareSSR } from "./logic";
export { prepareConfigSSR } from "./presentation";
// 与浏览器共用computed编码，保留UTF-16与非有限数值。
export function encodeData(data: unknown[]) {
  return data.map((item) => computedValue(item));
}

export { prepareParent } from "./parent-config";
