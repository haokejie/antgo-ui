type Field = {
  readonly type: string;
  readonly optional?: boolean;
  readonly enum?: readonly string[];
};
type Definitions = Readonly<Record<string, Readonly<Record<string, Field>>>>;

export function validate(
  definitions: Definitions,
  type: string,
  value: unknown,
  at = type,
  depth = 0,
): void {
  if (depth > 64) throw new Error(`antgo: protocol nesting limit at ${at}`);
  const fail = (): never => {
    throw new Error(`antgo: expected ${type} at ${at}`);
  };
  if (type.startsWith("[]")) {
    if (!Array.isArray(value)) fail();
    for (const [index, item] of (value as unknown[]).entries())
      validate(definitions, type.slice(2), item, `${at}[${index}]`, depth + 1);
    return;
  }
  if (type.startsWith("map:")) {
    if (!isRecord(value)) fail();
    for (const [key, item] of Object.entries(value as Record<string, unknown>))
      validate(definitions, type.slice(4), item, `${at}.${key}`, depth + 1);
    return;
  }
  switch (type) {
    case "string":
      if (typeof value !== "string") fail();
      return;
    case "boolean":
      if (typeof value !== "boolean") fail();
      return;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) fail();
      return;
    case "integer":
      if (typeof value !== "number" || !Number.isSafeInteger(value)) fail();
      return;
    case "json":
      if (value === null || typeof value === "string" || typeof value === "boolean") return;
      if (typeof value === "number") {
        if (!Number.isFinite(value)) fail();
        return;
      }
      if (Array.isArray(value)) {
        for (const item of value) validate(definitions, "json", item, at, depth + 1);
        return;
      }
      if (isRecord(value)) {
        for (const item of Object.values(value)) validate(definitions, "json", item, at, depth + 1);
        return;
      }
      fail();
  }
  const fields = definitions[type];
  if (!fields) throw new Error(`antgo: undefined schema ${type}`);
  if (!isRecord(value)) fail();
  const object = value as Record<string, unknown>;
  for (const key of Object.keys(object))
    if (!Object.hasOwn(fields, key)) throw new Error(`antgo: unexpected field ${at}.${key}`);
  for (const [name, field] of Object.entries(fields)) {
    if (!Object.hasOwn(object, name)) {
      if (field.optional) continue;
      throw new Error(`antgo: missing field ${at}.${name}`);
    }
    validate(definitions, field.type, object[name], `${at}.${name}`, depth + 1);
    if (field.enum && !field.enum.includes(object[name] as string))
      throw new Error(`antgo: invalid enum at ${at}.${name}`);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}
