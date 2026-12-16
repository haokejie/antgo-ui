import type { SemanticResolverRef, SemanticRuntime } from "../generated/protocol";
import { sha256 } from "./sha256";

const namePattern = /^go:[a-z][a-z0-9-]{0,63}@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const componentPattern = /^[A-Z][A-Za-z0-9]{0,63}$/;
export function validateSemanticRuntime(runtime: SemanticRuntime | undefined): void {
  if (!runtime) return;
  const names = new Set<string>();
  let previous = "";
  for (const definition of runtime.definitions) {
    if (
      !namePattern.test(definition.name) ||
      !componentPattern.test(definition.component) ||
      names.has(definition.name) ||
      definition.name <= previous
    )
      throw Error("semantic: invalid registered resolver");
    previous = definition.name;
    names.add(definition.name);
  }
  const identity = runtime.definitions
    .map((entry) => `${entry.name}\0${entry.component}`)
    .join("\n");
  if (sha256(new TextEncoder().encode(identity)) !== runtime.stamp)
    throw Error("semantic: invalid resolver registry stamp");
}
export function validateSemanticReference(
  ref: SemanticResolverRef,
  component: string,
  runtime: SemanticRuntime | undefined,
): void {
  if (
    !runtime ||
    ref.component !== component ||
    ref.registry !== runtime.stamp ||
    !runtime.definitions.some((entry) => entry.name === ref.name && entry.component === component)
  )
    throw Error("semantic: unknown resolver or registry mismatch");
}
