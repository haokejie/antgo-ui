import {
  parseTypographyCopyTextSource,
  type TypographyCopy,
  type TypographyCopyTextSource,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";

export function validateCopyTextSource(value: unknown): TypographyCopyTextSource {
  const source = parseTypographyCopyTextSource(value);
  const address = source.url;
  if (
    !address ||
    address.trim() !== address ||
    Array.from(address).some((character) => {
      const code = character.charCodeAt(0);
      return character === "\\" || code < 32 || code === 127;
    }) ||
    /%(?![0-9a-f]{2})/i.test(address)
  )
    throw Error("typography: invalid copy text URL");
  const absolutePath = address.startsWith("/") && !address.startsWith("//");
  const authority = /^https?:\/\/([^/?#]*)/i.exec(address)?.[1];
  if (!absolutePath && (!authority || authority.includes("@")))
    throw Error("typography: copy text URL requires HTTP(S) or a same-origin absolute path");
  const parsed = new URL(address, "https://antgo.invalid");
  if (!parsed.hostname || !["http:", "https:"].includes(parsed.protocol))
    throw Error("typography: invalid copy text URL");
  for (const [name, text] of Object.entries(source.headers)) {
    if (
      !/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(name) ||
      Array.from(text).some((character) => {
        const code = character.charCodeAt(0);
        return (code < 32 && code !== 9) || code === 127 || code > 255;
      })
    )
      throw Error("typography: invalid copy text header");
  }
  return source;
}

export function validateCopySource(copy: TypographyCopy | undefined): void {
  if (!copy?.source) return;
  if (copy.expression !== undefined || readComputed(copy.text) !== undefined)
    throw Error("typography: copy text source is exclusive with text and expression");
  validateCopyTextSource(copy.source);
}

export async function copyTextSource(
  value: TypographyCopyTextSource,
  signal: AbortSignal,
): Promise<string> {
  const source = validateCopyTextSource(value);
  signal.throwIfAborted();
  const response = await fetch(source.url, {
    method: "POST",
    headers: source.headers,
    credentials: source.withCredentials ? "include" : "same-origin",
    signal,
  });
  if (!response.ok) {
    const failure = Error(`typography: copy text request failed (${response.status})`);
    try {
      await response.body?.cancel();
    } catch (cleanupError) {
      throw new AggregateError([failure, cleanupError], failure.message);
    }
    throw failure;
  }
  const text: unknown = await response.json();
  signal.throwIfAborted();
  if (typeof text !== "string") throw Error("typography: copy text response must be a JSON string");
  return text;
}
