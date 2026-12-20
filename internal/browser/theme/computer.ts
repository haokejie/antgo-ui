import {
  type ContentRuntime,
  type PageConfig,
  parseThemeResponse,
  type SemanticRuntime,
  type ThemeSpec,
  VERSION,
} from "../generated/protocol";
import { validateContentRuntime } from "../shared/content";
import { equalJSON } from "../shared/json";
import { validateSemanticRuntime } from "../shared/semantic-resolvers";
import { deriveTheme } from "./derive";
import { merge, type Resolved, specification, validateResolved } from "./index";

class CalculationRequired extends Error {
  constructor(readonly effective: ThemeSpec) {
    super("theme: server calculation required");
  }
}

// Each App explicitly names its Go capabilities and endpoint. No browser code
// attempts to evaluate Go functions or replace them with a built-in algorithm.
export class ThemeComputer {
  readonly contents: ContentRuntime | undefined;
  readonly semantics: SemanticRuntime | undefined;
  readonly registered: ReadonlySet<string>;
  readonly stamp: string;
  private readonly cache: Resolved[] = [];
  private readonly builtins = new Map<string, Resolved>();
  constructor(private readonly config: PageConfig) {
    this.contents = config.contentRuntime;
    validateContentRuntime(this.contents);
    this.semantics = config.semanticRuntime;
    validateSemanticRuntime(this.semantics);
    const runtime = config.themeRuntime;
    const names = runtime.algorithms;
    if (
      new Set(names).size !== names.length ||
      names.some((name) => !/^go:[a-z][a-z0-9-]{0,63}@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name))
    )
      throw new Error("theme: invalid registered Go algorithms");
    this.registered = new Set(names);
    this.stamp = runtime.stamp;
    if (!/^[a-f0-9]{64}$/.test(runtime.stamp)) throw new Error("theme: invalid registry stamp");
    if (runtime.endpoint !== undefined) {
      const url = new URL(runtime.endpoint, location.href);
      if (
        url.origin !== location.origin ||
        !runtime.endpoint.startsWith("/") ||
        runtime.endpoint.startsWith("//") ||
        url.pathname !== runtime.endpoint ||
        /[\\%<>'"\s]/.test(runtime.endpoint) ||
        url.search ||
        url.hash
      )
        throw new Error("theme: invalid theme endpoint");
    }
  }
  spec(value: unknown): ThemeSpec {
    return specification(value, this.registered);
  }
  remember(result: Resolved): void {
    validateResolved(result, this.registered);
    const effective = merge(undefined, result.effective);
    const previous = this.cache.findIndex((entry) =>
      equalJSON(merge(undefined, entry.effective), effective),
    );
    if (previous >= 0) this.cache.splice(previous, 1);
    this.cache.push(result);
    if (this.cache.length > 32) this.cache.shift();
  }
  resolve(
    spec: ThemeSpec,
    parent?: Resolved,
    previous?: Resolved,
    answers: Resolved[] = [],
    live = false,
  ): Resolved {
    this.spec(spec);
    const effective = merge(parent?.effective, spec);
    const custom =
      (effective.algorithm ?? []).some((name) => this.registered.has(name)) ||
      Object.values(effective.components ?? {}).some(
        (settings) =>
          settings.algorithm?.mode === "custom" &&
          settings.algorithm.names.some((name) => this.registered.has(name)),
      );
    if (custom && live) throw Error("theme: live token bindings require browser algorithms");
    if (previous && equalJSON(effective, merge(undefined, previous.effective))) return previous;
    if (!custom) {
      if (parent && equalJSON(effective, parent.effective)) return parent;
      const key = JSON.stringify(effective);
      const cached = this.builtins.get(key);
      if (cached) return cached;
      const result = deriveTheme(effective, previous);
      this.builtins.set(key, result);
      if (this.builtins.size > 16)
        this.builtins.delete(this.builtins.keys().next().value as string);
      return result;
    }
    const found = [...answers, ...this.cache].find((entry) =>
      equalJSON(effective, merge(undefined, entry.effective)),
    );
    if (found) return found;
    if (!this.config.themeRuntime.endpoint)
      throw new Error("theme: new Go calculation requires an explicit theme endpoint");
    throw new CalculationRequired(effective);
  }
  // A transaction retries its pure planning only after a concrete missing result
  // has arrived. Every attempt rereads live models, scopes and Region revisions.
  async settle<T>(
    build: (answers: Resolved[]) => T,
    current: () => boolean,
    signal: AbortSignal,
    answers: Resolved[] = [],
  ): Promise<T | undefined> {
    while (current()) {
      try {
        return build(answers);
      } catch (error) {
        if (!(error instanceof CalculationRequired)) throw error;
        if (!this.config.themeRuntime.endpoint)
          throw new Error("theme: missing explicit theme endpoint");
        const response = await fetch(this.config.themeRuntime.endpoint, {
          method: "POST",
          credentials: this.config.transport.credentials,
          headers: { ...this.config.transport.headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            protocol: VERSION,
            build: this.config.build,
            registry: this.stamp,
            effective: error.effective,
          }),
          signal,
        });
        if (!current()) return undefined;
        if (!response.ok)
          throw new Error(
            `theme: calculation failed (${response.status}): ${await response.text()}`,
          );
        const message = parseThemeResponse(await response.json());
        if (
          message.protocol !== VERSION ||
          message.build !== this.config.build ||
          message.registry !== this.stamp
        )
          throw new Error("theme: calculation response identity mismatch");
        validateResolved(message.result, this.registered);
        if (!equalJSON(merge(undefined, message.result.effective), error.effective))
          throw new Error("theme: calculation returned a different configuration");
        answers.push(message.result);
        this.remember(message.result);
      }
    }
    return undefined;
  }
}
