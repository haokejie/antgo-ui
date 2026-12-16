import type { Themes } from "../theme/scopes";
import { equalJSON } from "./json";
import { observeScreens, screenQueries, validateQueries } from "./responsive";
import { isRecord } from "./schema";

// Grid's useBreakpoint subscribes when refreshOnChange changes. A live theme
// update leaves that subscription in place; only a new mount reads new tokens.
export function mountedScreens(
  themes: Themes,
  token: () => Record<string, unknown>,
  responsive: boolean,
  update: (screens: Record<string, boolean>) => void,
) {
  let queries: Record<string, string> | null = null;
  let release: (() => void) | undefined;
  const subscribe = (next: Record<string, string>) => {
    if (equalJSON(queries, next)) return;
    const previous = release;
    release = observeScreens(themes, next, update);
    queries = next;
    previous?.();
  };
  return {
    start() {
      if (responsive && !release) subscribe(screenQueries(token()));
    },
    snapshot: () => queries,
    restore(raw: unknown) {
      if (raw === null) return;
      if (!isRecord(raw)) throw Error("grid: invalid saved queries");
      const saved: Record<string, string> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (typeof value !== "string") throw Error("grid: invalid saved query");
        saved[key] = value;
      }
      validateQueries(saved);
      if (responsive) subscribe(saved);
    },
    dispose() {
      release?.();
      release = undefined;
      queries = null;
    },
  };
}
