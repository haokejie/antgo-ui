import { validateDateValue } from "../../datevalue/native_gen.mjs";
import type {
  Codec,
  Condition,
  JSONValue,
  Model,
  ModelPatch,
  ValueBinding,
} from "../generated/protocol";
import { at, bindingPath, namePath, patchValue, unsetValue } from "../shared/binding";
import { readComputed } from "../shared/computed";
import { isExact, readExact } from "../shared/exact";
import { equalJSON } from "../shared/json";
import { isRecord } from "../shared/schema";
import { isSparse, sparseArray } from "../shared/sparse";

export function validateValue(codec: Codec, value: unknown, depth = 0): asserts value is JSONValue {
  if (depth > 64) throw new Error("antgo: model nesting limit");
  if (isSparse(codec) && (codec.kind !== "array" || !codec.items))
    throw new Error("antgo: sparse format requires array item codec");
  if (
    codec.length !== undefined &&
    (codec.kind !== "array" ||
      isSparse(codec) ||
      !codec.items ||
      !Number.isSafeInteger(codec.length) ||
      codec.length < 0)
  )
    throw new Error(
      "antgo: fixed length requires a dense array item codec and a nonnegative safe integer",
    );
  if (
    (codec.kind === "date" || isExact(codec.kind)) &&
    (codec.format !== undefined ||
      codec.items !== undefined ||
      codec.additional !== undefined ||
      Object.keys(codec.properties ?? {}).length !== 0 ||
      (codec.required?.length ?? 0) !== 0)
  )
    throw new Error(`antgo: ${codec.kind} codec must remain an atomic leaf`);
  if (value === null && (codec.nullable || codec.kind === "null")) return;
  const fail = (): never => {
    throw new Error(`antgo: value does not match model codec ${codec.kind}`);
  };
  switch (codec.kind) {
    case "bigint":
    case "decimal":
      readExact(codec.kind, value);
      return;
    case "date":
      validateDateValue(value);
      return;
    case "value":
      readComputed(value);
      return;
    case "boolean":
      if (typeof value !== "boolean") fail();
      return;
    case "string":
      if (typeof value !== "string") fail();
      return;
    case "number":
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        (codec.format === "integer" && !Number.isSafeInteger(value))
      )
        fail();
      return;
    case "path":
      namePath(value);
      if (!Array.isArray(value) || !value.length) fail();
      return;
    case "array":
      if (isSparse(codec)) {
        if (!codec.items) fail();
        for (const item of Object.values(sparseArray(value).entries))
          validateValue(codec.items as Codec, item, depth + 1);
        return;
      }
      if (!Array.isArray(value) || !codec.items) fail();
      if (codec.length !== undefined && (value as unknown[]).length !== codec.length) fail();
      for (const item of value as unknown[]) validateValue(codec.items as Codec, item, depth + 1);
      return;
    case "object":
      if (!isRecord(value)) fail();
      for (const name of codec.required ?? []) if (!Object.hasOwn(value as object, name)) fail();
      for (const [name, item] of Object.entries(value as Record<string, unknown>)) {
        const property =
          codec.properties && Object.hasOwn(codec.properties, name)
            ? codec.properties[name]
            : codec.additional;
        if (!property) fail();
        validateValue(property as Codec, item, depth + 1);
      }
      return;
    default:
      fail();
  }
}

export class Models {
  private readonly values = new Map<string, JSONValue>();
  private readonly codecs = new Map<string, Codec>();
  private readonly versions = new Map<string, number>();
  // HTTP responses advance the value version without invalidating a newer
  // request's local-edit fence. Response order belongs to each model target.
  private readonly localVersions = new Map<string, number>();
  private readonly responses = new Map<string, number>();
  private response: ModelVersions | undefined;
  private readonly listeners = new Set<
    (changes: ReadonlyMap<string, "internal" | "external">) => void
  >();
  private readonly changes = new Map<string, "internal" | "external">();
  private batching = 0;
  private dirty = false;

  constructor(models: Model[]) {
    for (const model of models) {
      if (!model.name || this.values.has(model.name))
        throw new Error(`antgo: duplicate or empty model ${model.name}`);
      validateValue(model.codec, model.initial);
      this.values.set(model.name, structuredClone(model.initial));
      this.codecs.set(model.name, model.codec);
      this.versions.set(model.name, 0);
      this.localVersions.set(model.name, 0);
    }
  }
  get(name: string): JSONValue {
    if (!this.values.has(name)) throw new Error(`antgo: unknown model ${name}`);
    return structuredClone(this.values.get(name) as JSONValue);
  }
  validate(name: string, value: unknown): asserts value is JSONValue {
    const codec = this.codecs.get(name);
    if (!codec) throw new Error(`antgo: unknown model ${name}`);
    validateValue(codec, value);
  }
  source(binding: ValueBinding): { codec: Codec; value: JSONValue | undefined } {
    const codec = this.codecs.get(binding.model);
    if (!codec) throw new Error(`state: unknown binding model ${binding.model}`);
    return at(codec, this.get(binding.model), bindingPath(binding));
  }
  read(binding: ValueBinding, kind: "string" | "boolean"): string | boolean {
    const source = this.source(binding);
    if (source.codec.kind !== kind) throw new Error("state: binding type mismatch");
    if (source.value === undefined || source.value === null) return kind === "string" ? "" : false;
    if (typeof source.value !== kind) throw new Error("state: invalid bound value");
    return source.value as string | boolean;
  }
  patched(name: string, value: JSONValue, patch: ModelPatch): JSONValue {
    const codec = this.codecs.get(name);
    if (!codec) throw new Error("state: unknown patch model");
    const next = patchValue(codec, value, patch);
    this.validate(name, next);
    return next;
  }
  write(binding: ValueBinding, value: JSONValue | undefined): void {
    if (value === undefined) {
      const source = this.source({ model: binding.model, path: [] });
      this.set(
        binding.model,
        unsetValue(source.codec, this.get(binding.model), bindingPath(binding)),
        "internal",
      );
      return;
    }
    this.set(
      binding.model,
      this.patched(binding.model, this.get(binding.model), {
        path: binding.path,
        value,
        merge: false,
      }),
      "internal",
    );
  }
  set(name: string, value: JSONValue, source: "internal" | "external" = "external"): void {
    this.validate(name, value);
    if (this.response?.request !== undefined) {
      // Even an unchanged answer supersedes older HTTP assignments to this model.
      this.responses.set(name, Math.max(this.responses.get(name) ?? 0, this.response.request));
    }
    if (JSON.stringify(this.values.get(name)) === JSON.stringify(value)) return;
    this.values.set(name, structuredClone(value));
    this.versions.set(name, this.version(name) + 1);
    if (this.response?.request === undefined) this.localVersions.set(name, this.version(name));
    this.changes.set(name, this.changes.get(name) === "external" ? "external" : source);
    this.dirty = true;
    if (!this.batching) this.flush();
  }
  private flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const changes = new Map(this.changes);
    this.changes.clear();
    for (const listener of this.listeners) listener(changes);
  }
  batch(): { commit: () => void; rollback: () => void } {
    const depth = ++this.batching,
      dirty = this.dirty,
      changes = new Map(this.changes);
    let closed = false;
    const close = () => {
      if (closed) return false;
      if (this.batching !== depth) throw Error("antgo: model transaction order mismatch");
      closed = true;
      this.batching--;
      return true;
    };
    return {
      commit: () => {
        if (!close()) return;
        if (!this.batching) this.flush();
      },
      rollback: () => {
        if (!close()) return;
        this.dirty = dirty;
        this.changes.clear();
        for (const [name, source] of changes) this.changes.set(name, source);
      },
    };
  }
  refresh(): void {
    this.dirty = true;
    if (!this.batching) this.flush();
  }
  snapshot(): ModelState {
    return {
      values: structuredClone(this.values),
      codecs: structuredClone(this.codecs),
      versions: new Map(this.versions),
      localVersions: new Map(this.localVersions),
      responses: new Map(this.responses),
    };
  }
  restore(snapshot: ModelState): void {
    // An inner runtime savepoint must not discard its parent's pending changes.
    if (this.batching <= 1) this.changes.clear();
    this.values.clear();
    this.codecs.clear();
    this.versions.clear();
    this.localVersions.clear();
    this.responses.clear();
    for (const [name, value] of snapshot.values) this.values.set(name, structuredClone(value));
    for (const [name, codec] of snapshot.codecs) this.codecs.set(name, structuredClone(codec));
    for (const [name, version] of snapshot.versions) this.versions.set(name, version);
    for (const [name, version] of snapshot.localVersions) this.localVersions.set(name, version);
    for (const [name, request] of snapshot.responses) this.responses.set(name, request);
  }
  preview(additions: Model[]): Models {
    const preview = new Models([]);
    preview.restore(this.snapshot());
    for (const model of additions) {
      if (!model.name) throw new Error("antgo: empty fragment model name");
      validateValue(model.codec, model.initial);
      const existing = preview.codecs.get(model.name);
      if (existing) {
        if (!equalJSON(existing, model.codec))
          throw new Error(`antgo: model codec changed for ${model.name}`);
        continue;
      }
      preview.codecs.set(model.name, structuredClone(model.codec));
      preview.values.set(model.name, structuredClone(model.initial));
      preview.versions.set(model.name, 0);
      preview.localVersions.set(model.name, 0);
    }
    return preview;
  }
  version(name: string): number {
    this.get(name);
    return this.versions.get(name) as number;
  }
  snapshotVersions(request?: number): ModelVersions {
    if (request !== undefined && (!Number.isSafeInteger(request) || request < 1))
      throw Error("antgo: invalid model response order");
    const versions: ModelVersions = new Map(this.versions);
    if (request !== undefined) Object.defineProperty(versions, "request", { value: request });
    return versions;
  }
  current(name: string, versions?: ModelVersions): boolean {
    if (!versions) return true;
    if (versions.request !== undefined)
      return (
        (this.localVersions.get(name) ?? 0) <= (versions.get(name) ?? 0) &&
        (this.responses.get(name) ?? 0) <= versions.request
      );
    return !versions.has(name) || versions.get(name) === this.version(name);
  }
  withResponse<T>(versions: ModelVersions | undefined, commit: () => T): T {
    const previous = this.response;
    this.response = versions;
    try {
      return commit();
    } finally {
      this.response = previous;
    }
  }
  subscribe(listener: (changes: ReadonlyMap<string, "internal" | "external">) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  condition(condition: Condition, depth = 0): boolean {
    if (depth > 64) throw new Error("antgo: condition nesting limit");
    switch (condition.op) {
      case "ref": {
        if (!condition.model || condition.value !== undefined || condition.args !== undefined)
          throw new Error("antgo: malformed ref condition");
        const value = this.get(condition.model);
        if (typeof value !== "boolean") throw new Error("antgo: condition requires boolean model");
        return value;
      }
      case "eq":
        if (!condition.model || condition.value === undefined || condition.args !== undefined)
          throw new Error("antgo: malformed equality condition");
        this.validate(condition.model, condition.value);
        return equalJSON(this.get(condition.model), condition.value);
      case "not":
        if (
          condition.model !== undefined ||
          condition.value !== undefined ||
          condition.args?.length !== 1
        )
          throw new Error("antgo: malformed not condition");
        return !this.condition(condition.args[0] as Condition, depth + 1);
      case "and":
      case "or": {
        if (
          condition.model !== undefined ||
          condition.value !== undefined ||
          !condition.args?.length
        )
          throw new Error("antgo: malformed combined condition");
        // Evaluate every branch so a short circuit cannot conceal an invalid reference.
        const values = condition.args.map((arg) => this.condition(arg, depth + 1));
        return condition.op === "and" ? values.every(Boolean) : values.some(Boolean);
      }
    }
  }
}

export type ModelState = {
  values: Map<string, JSONValue>;
  codecs: Map<string, Codec>;
  versions: Map<string, number>;
  localVersions: Map<string, number>;
  responses: Map<string, number>;
};

export type ModelVersions = Map<string, number> & { readonly request?: number };
