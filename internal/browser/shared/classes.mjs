// Preserve the caller's ordering, including repeated class names.
export function classes(...values) {
  const result = [];
  for (const value of values) {
    if (!value) continue;
    if (typeof value === "string" || typeof value === "number") result.push(String(value));
    else if (Array.isArray(value)) {
      const nested = classes(...value);
      if (nested) result.push(nested);
    } else if (typeof value === "object") {
      for (const name in value) if (name && value[name]) result.push(name);
    }
  }
  return result.join(" ");
}
