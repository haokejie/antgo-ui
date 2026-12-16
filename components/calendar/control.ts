import {
  type CalendarControl,
  parseCalendarConfig,
  parseCalendarControl,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";

type Controller = { prepare: (data: CalendarControl) => PreparedChange };
const controllers = new WeakMap<HTMLElement, Controller>();
export function registerCalendar(root: HTMLElement, controller: Controller) {
  if (controllers.has(root)) throw Error("calendar: duplicate controller");
  controllers.set(root, controller);
  return () => {
    if (controllers.get(root) === controller) controllers.delete(root);
  };
}
export function prepareCommand(root: HTMLElement, data: unknown): PreparedChange {
  const command = parseCalendarControl(data);
  if (command.action === "change") {
    if (command.value === undefined || command.mode !== undefined)
      throw Error("calendar: change requires only a value");
    const v = readDateValue(command.value);
    if (!["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(v.kind))
      throw Error("calendar: unsupported date kind");
  } else if (command.mode === undefined || command.value !== undefined)
    throw Error("calendar: mode requires only a mode");
  if (root.dataset.antgoComponent !== "calendar" || !root.id)
    throw Error("calendar: invalid target");
  parseCalendarConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  let change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : root.ownerDocument.getElementById(root.id);
      if (!(actual instanceof HTMLElement)) throw Error("calendar: missing mounted target");
      const controller = controllers.get(actual);
      if (!controller) throw Error("calendar: target is not mounted");
      change = controller.prepare(command);
      change.commit();
    },
    rollback() {
      change?.rollback();
    },
  };
}
