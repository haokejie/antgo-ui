import {
  type DatePickerControl,
  parseDatePickerConfig,
  parseDatePickerControl,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";

type Controller = { prepare(command: DatePickerControl): PreparedChange };
const controllers = new WeakMap<HTMLElement, Controller>();
export function registerDatePicker(root: HTMLElement, controller: Controller) {
  if (controllers.has(root)) throw Error("datepicker: duplicate controller");
  controllers.set(root, controller);
  return () => {
    if (controllers.get(root) === controller) controllers.delete(root);
  };
}
export function prepareCommand(root: HTMLElement, data: unknown): PreparedChange {
  const command = parseDatePickerControl(data);
  const allowed: Record<DatePickerControl["action"], string[]> = {
    focus: ["action", "preventScroll", "index"],
    blur: ["action"],
    open: ["action", "open"],
    pickerValue: ["action", "value", "index"],
    mode: ["action", "mode", "index"],
    remove: ["action", "value"],
  };
  if (Object.keys(command).some((key) => !allowed[command.action].includes(key)))
    throw Error("datepicker: control fields do not match action");
  if (
    (command.action === "open" && typeof command.open !== "boolean") ||
    (command.action === "mode" && !command.mode) ||
    ((command.action === "pickerValue" || command.action === "remove") && !command.value)
  )
    throw Error("datepicker: incomplete control");
  if (command.value) {
    const value = readDateValue(command.value);
    if (!["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(value.kind))
      throw Error("datepicker: invalid cursor");
  }
  if (root.dataset.antgoComponent !== "datepicker" || !root.id)
    throw Error("datepicker: invalid target");
  const c = parseDatePickerConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (command.index !== undefined && (!c.range || (command.index !== 0 && command.index !== 1)))
    throw Error("datepicker: index requires a range endpoint");
  if (command.action === "remove" && !c.multiple)
    throw Error("datepicker: remove requires multiple");
  let change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : root.ownerDocument.getElementById(root.id);
      if (!(actual instanceof HTMLElement)) throw Error("datepicker: missing mounted target");
      const controller = controllers.get(actual);
      if (!controller) throw Error("datepicker: target is not mounted");
      change = controller.prepare(command);
      change.commit();
    },
    rollback() {
      change?.rollback();
    },
  };
}
