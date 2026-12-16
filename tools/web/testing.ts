import type { ConsoleMessage } from "@playwright/test";

// Tests live outside tools/web, so this bridge resolves the maintainer-only dependency here.
export type { Page } from "@playwright/test";
export { expect, test } from "@playwright/test";
export { build } from "esbuild";

// Firefox can expose console.error(Error) as just "Error" in text(). Reserve
// the entry synchronously, then append the actual Error messages from handles.
export function recordConsoleError(message: ConsoleMessage, errors: string[]): void {
  if (message.type() !== "error") return;
  const raw = message.text();
  const index = errors.push(raw) - 1;
  void Promise.all(
    message.args().map((argument) =>
      argument.evaluate((value) => {
        const seen = new Set<Error | DOMException>();
        const errorMessage = (error: unknown): string | null => {
          if (!(error instanceof Error) && !(error instanceof DOMException)) return null;
          if (seen.has(error)) return "[circular Error]";
          seen.add(error);
          const parts = [`${error.name}: ${error.message}`];
          if ("errors" in error && Array.isArray(error.errors))
            for (const child of error.errors) {
              const detail = errorMessage(child);
              if (detail !== null) parts.push(detail);
            }
          return parts.join("; ");
        };
        return errorMessage(value);
      }),
    ),
  ).then(
    (details) => {
      const messages = details.filter((value): value is string => value !== null);
      if (messages.length) errors[index] = `${raw}\n${messages.join("\n")}`;
    },
    (error) => {
      errors[index] = `${raw} [console arguments unavailable: ${String(error)}]`;
    },
  );
}
