import type { ContentNode, ContentRuntime } from "../generated/protocol";
import { sha256 } from "./sha256";

const name = /^go:[a-z][a-z0-9-]{0,63}@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export function validateContentRuntime(runtime: ContentRuntime | undefined): void {
  if (!runtime) return;
  const roots = runtime.roots ?? [];
  if (
    roots.some(
      (value, index) =>
        !runtime.names.includes(value) || (index > 0 && value <= (roots[index - 1] ?? "")),
    )
  )
    throw Error("content: invalid root capabilities");
  if (
    runtime.names.some(
      (value, index) =>
        !name.test(value) || (index > 0 && value <= (runtime.names[index - 1] ?? "")),
    ) ||
    sha256(
      new TextEncoder().encode(
        runtime.names.map((value) => value + (roots.includes(value) ? "\0root" : "")).join("\n"),
      ),
    ) !== runtime.stamp
  )
    throw Error("content: invalid registry");
}
export function validateContent(
  node: ContentNode | undefined,
  runtime: ContentRuntime | undefined,
): void {
  if (!node) return;
  const count = [node.text, node.number, node.boolean, node.ref].filter(
    (value) => value !== undefined,
  ).length;
  switch (node.kind) {
    case "undefined":
    case "null":
      if (count === 0) return;
      break;
    case "text":
      if (count === 1 && node.text !== undefined) return;
      break;
    case "builtin":
      if (count === 1 && (node.text === "empty.default" || node.text === "empty.simple")) return;
      break;
    case "number":
      if (
        count === 1 &&
        node.number !== undefined &&
        Number.isFinite(node.number) &&
        Math.abs(node.number) <= Number.MAX_SAFE_INTEGER
      )
        return;
      break;
    case "bool":
      if (count === 1 && node.boolean !== undefined) return;
      break;
    case "ref":
      if (
        count === 1 &&
        node.ref &&
        runtime &&
        node.ref.registry === runtime.stamp &&
        runtime.names.includes(node.ref.name)
      )
        return;
      break;
  }
  throw Error("content: invalid node or registry mismatch");
}

export function validateRootRef(
  ref: import("../generated/protocol").ContentRef,
  runtime: ContentRuntime | undefined,
): void {
  validateContent({ kind: "ref", ref }, runtime);
  if (!runtime?.roots?.includes(ref.name))
    throw Error("content: reference has no native root capability");
}
