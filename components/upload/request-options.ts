import {
  parseUploadDefaultRequestOptions,
  type UploadDefaultRequestOptions,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import type { RequestOptions } from "./native_gen.mjs";

// Only transport declarations cross this boundary. The actual File and original
// callbacks are never replaced by JSON metadata.
export function defaultRequestOptions(
  original: RequestOptions,
  patch: UploadDefaultRequestOptions | undefined,
): RequestOptions {
  if (!patch) return original;
  parseUploadDefaultRequestOptions(patch);
  const next = { ...original };
  for (const key of [
    "action",
    "filename",
    "method",
    "data",
    "headers",
    "withCredentials",
  ] as const) {
    if (!Object.hasOwn(patch, key)) continue;
    const value = readComputed(patch[key]);
    if (key === "action" || key === "filename" || key === "method") {
      if (value !== null && typeof value !== "string")
        throw Error(`upload: default request ${key} requires a string or null`);
    } else if (key === "withCredentials") {
      if (value !== null && typeof value !== "boolean")
        throw Error("upload: default request withCredentials requires a boolean or null");
    } else if (value !== undefined && value !== null && !isRecord(value)) {
      throw Error(`upload: default request ${key} requires an object, null or undefined`);
    }
    if (key === "headers" && isRecord(value))
      for (const header of Object.values(value))
        if (header !== null && typeof header !== "string")
          throw Error("upload: default request header requires a string or null");
    Reflect.set(next, key, value);
  }
  return next;
}
