import {
  parseTableConfig,
  parseTableControl,
  parseTableFilterControl,
  type TableControl,
  type TableFilterControl,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";

type Controller = {
  prepare: (data: TableControl) => PreparedChange;
  filter?: (data: TableFilterControl) => PreparedChange;
};
const controllers = new WeakMap<HTMLElement, Controller>();
export function registerTable(root: HTMLElement, controller: Controller) {
  if (controllers.has(root)) throw Error("table: duplicate controller");
  controllers.set(root, controller);
  return () => {
    if (controllers.get(root) === controller) controllers.delete(root);
  };
}
export function prepareCommand(root: HTMLElement, data: unknown): PreparedChange {
  const command = parseTableControl(data);
  if (command.action === "scroll") {
    if (command.top === undefined && command.index === undefined && command.key === undefined)
      throw Error("table: scroll requires top, index or key");
    if (command.index !== undefined && (!Number.isSafeInteger(command.index) || command.index < 0))
      throw Error("table: invalid scroll index");
  }
  if (
    command.key !== undefined &&
    typeof command.key !== "string" &&
    typeof command.key !== "number"
  )
    throw Error("table: invalid command key");
  if (command.action === "selection" && typeof command.key !== "string")
    throw Error("table: selection menu requires a key");
  if (!root.id || root.dataset.antgoComponent !== "table") throw Error("table: invalid target");
  parseTableConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  let change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : root.ownerDocument.getElementById(root.id);
      if (!(actual instanceof HTMLElement)) throw Error("table: missing target");
      const controller = controllers.get(actual);
      if (!controller) throw Error("table: target not mounted");
      change = controller.prepare(command);
      change.commit();
    },
    rollback() {
      change?.rollback();
    },
  };
}

export function prepareFilterCommand(root: HTMLElement, data: unknown): PreparedChange {
  const command = parseTableFilterControl(data);
  if (!command.column) throw Error("table: filter command requires a column");
  if (command.action === "keys") {
    if (!!command.keys === !!command.textBinding)
      throw Error("table: filter keys command requires keys or a text binding");
    for (const key of command.keys ?? [])
      if (
        (typeof key !== "string" && typeof key !== "number") ||
        (typeof key === "number" &&
          (!Number.isFinite(key) || Math.abs(key) > Number.MAX_SAFE_INTEGER))
      )
        throw Error("table: filter keys require finite string or number keys");
    if (command.confirm !== undefined || command.closeDropdown !== undefined)
      throw Error("table: filter keys command cannot confirm or close");
  } else if (command.keys !== undefined || command.textBinding !== undefined)
    throw Error("table: keys on another filter command");
  if (
    (command.action !== "clear" && command.confirm !== undefined) ||
    (command.action === "close" && command.closeDropdown !== undefined)
  )
    throw Error("table: filter command options do not match its action");
  if (!root.id || root.dataset.antgoComponent !== "table") throw Error("table: invalid target");
  parseTableConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  let change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : root.ownerDocument.getElementById(root.id);
      if (!(actual instanceof HTMLElement)) throw Error("table: missing target");
      const controller = controllers.get(actual);
      if (!controller?.filter) throw Error("table: filter target not mounted");
      change = controller.filter(command);
      change.commit();
    },
    rollback() {
      change?.rollback();
    },
  };
}

export function nativeElement(root: HTMLElement) {
  if (!root.isConnected || root.dataset.antgoComponent !== "table" || !controllers.has(root))
    throw Error("table: nativeElement requires the mounted Table root");
  parseTableConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  return { id: root.id, root: root.id, component: "table" };
}
