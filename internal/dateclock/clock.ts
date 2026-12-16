import type { DateClock, DateValue } from "../browser/generated/protocol";
import { zoneFields, zoneFormatter } from "../dateengine/source";
import { readDateValue } from "../datevalue/native_gen.mjs";

// Never load Intl during Goja SSR. The server already supplied the same
// civil snapshot using time.LoadLocation.
const zonedClocks = new WeakMap<DateClock, Intl.DateTimeFormat>();
function formatter(clock: DateClock) {
  const existing = zonedClocks.get(clock);
  if (existing) return existing;
  if (!clock.zone || clock.zone === "Local") throw Error("date clock: missing IANA zone");
  const current = zoneFormatter(clock.zone);
  zonedClocks.set(clock, current);
  return current;
}

export function validateClock(clock: DateClock): void {
  if (
    !["utc", "fixed-offset", "snapshot", "browser", "zone"].includes(clock.domain) ||
    (clock.domain === "zone") !== (clock.zone !== undefined) ||
    !Number.isSafeInteger(clock.offsetSeconds) ||
    clock.offsetSeconds % 60 !== 0 ||
    (clock.domain !== "fixed-offset" && clock.offsetSeconds !== 0)
  )
    throw Error("date clock: invalid domain or whole-minute offset");
  if (clock.domain === "zone") formatter(clock);
}

// UTC is an internal civil projection; it does not attach an instant to a local value.
export function clockValue(epoch: number, clock: DateClock): DateValue {
  validateClock(clock);
  if (clock.domain === "snapshot") throw Error("date clock: snapshot has no ticking value");
  if (!Number.isSafeInteger(epoch)) throw Error("date clock: epoch must be a safe integer");
  if (clock.domain === "zone" || clock.domain === "browser") {
    const instant = new Date(epoch);
    if (clock.domain === "browser") {
      return readDateValue({
        kind: "local-datetime",
        civil: {
          year: instant.getFullYear(),
          month: instant.getMonth() + 1,
          day: instant.getDate(),
          hour: instant.getHours(),
          minute: instant.getMinutes(),
          second: instant.getSeconds(),
          millisecond: instant.getMilliseconds(),
        },
      });
    }
    const civil = zoneFields(formatter(clock), instant);
    return readDateValue({ kind: "local-datetime", civil });
  }
  const shift = clock.domain === "fixed-offset" ? clock.offsetSeconds : 0,
    d = new Date(epoch + shift * 1000),
    civil = {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      second: d.getUTCSeconds(),
      millisecond: d.getUTCMilliseconds(),
    };
  return readDateValue(
    clock.domain === "fixed-offset"
      ? { kind: "offset-datetime", civil, epochMs: epoch, offsetSeconds: shift }
      : { kind: "local-datetime", civil },
  );
}
