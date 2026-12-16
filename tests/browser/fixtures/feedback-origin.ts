import { expect, type Page } from "../../../tools/web/testing";

type Entry = { name: string; data: unknown };

// Each Firefox page may have a separate screen origin. Project the raw Go
// click onto the oracle window while retaining the entire transport ledger.
export async function feedbackClicks(page: Page, oracle: Page, names: string[]) {
  const origin = (side: Page) =>
    side.evaluate(() => ({ screenX: window.screenX, screenY: window.screenY }));
  const [local, remote] = await Promise.all([origin(page), origin(oracle)]);
  return (entry: Entry) => {
    if (!names.includes(entry.name)) return entry;
    const copy = structuredClone(entry);
    const { event } = copy.data as {
      event: {
        properties: Record<"screenX" | "screenY" | "timeStamp", { kind: "number"; number: string }>;
      };
    };
    // Event timestamps are relative to independent navigation clocks.
    event.properties.timeStamp = { kind: "number", number: "0" };
    for (const axis of ["screenX", "screenY"] as const) {
      const value = Number(event.properties[axis].number);
      expect(Number.isFinite(value)).toBe(true);
      if (local[axis] !== remote[axis])
        event.properties[axis].number = String(value - local[axis] + remote[axis]);
    }
    return copy;
  };
}
