import type { JSONValue, TransferControl } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { registerButtonParent } from "../../internal/browser/shared/button-parent";
import { registerCheckboxParent } from "../../internal/browser/shared/checkbox-parent";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { validateExpression } from "../../internal/browser/shared/expression";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerInputParent } from "../../internal/browser/shared/input-parent";
import { signature } from "../../internal/browser/shared/json";
import { registerPaginationParent } from "../../internal/browser/shared/pagination-parent";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/transferstyles/rules.json";
import { registerTransfer } from "./control";
import { changeTargetKeys, replaceHeaderDropdown } from "./controls";
import { read, readKey, validateControl } from "./descriptor";
import {
  initial,
  keys,
  type Local,
  layout,
  type Side,
  selectionState,
  semantics,
  stylePlan,
} from "./logic";
import {
  invertKeys,
  move,
  type OperationResult,
  remove,
  selectAll,
  selectItem,
} from "./native_gen.mjs";

type Parent = { sync: () => void; dispose: () => void };
type Row = { node: HTMLLIElement; checkbox?: Parent | undefined };
type Section = {
  node: HTMLElement;
  body: HTMLElement;
  header: HTMLElement;
  rows: Map<number, Row>;
  input?: Parent | undefined;
  checkbox?: Parent | undefined;
  pagination?: Parent | undefined;
  dropdown: string;
};
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  const { c } = readDeclaration(root, context, read);
  validateDOMEvents(c.events);
  if (c.filter) validateExpression(c.filter, false);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, sources, prefix } = readDeclaration(root, context, read),
      state = initial(c),
      sections = new Map<Side, Section>(),
      buttons: ((() => void) & { sync: () => void })[] = [];
    let busy = false,
      ready = false,
      disposed = false,
      restoring = false,
      hash = c.hashClass;
    const sheet = stylePlan(root.id, prefix, c).own(root);
    let frontier = "",
      pageDeps = { source: "", target: "" };
    const fragment = (name: string) => {
      const html = sources.get(name);
      if (html === undefined) throw Error(`transfer: missing source ${name}`);
      const t = document.createElement("template");
      t.innerHTML = html;
      return t.content;
    };
    const node = (tag: string, part: string) => {
      const n = document.createElement(tag);
      n.dataset.antgoSemanticPart = part;
      n.dataset.antgoSemanticPartOwner = root.id;
      return n;
    };
    const targetKeys = () =>
      keys(
        c.targetBinding
          ? logicalValue(
              context.models.source(c.targetBinding).codec,
              context.models.source(c.targetBinding).value,
            )
          : logicalValue(c.keysCodec, c.targetKeys),
      );
    const selectedKeys = () =>
      keys(
        c.selectedBinding
          ? logicalValue(
              context.models.source(c.selectedBinding).codec,
              context.models.source(c.selectedBinding).value,
            )
          : c.selectedControlled
            ? logicalValue(c.keysCodec, c.selectedKeys)
            : state.selected,
      );
    const view = () => layout(c, state, targetKeys(), selectedKeys());
    let current = view();
    const rendererFrame = () => ({
      source: { ...state.source },
      target: { ...state.target },
      targetKeys: targetKeys(),
      selectedKeys: selectedKeys(),
    });
    const preparedFrame = c.renderer ? signature(c.renderFrame ?? rendererFrame()) : "";
    let requestedFrame = "";
    function requestRender() {
      const renderer = c.renderer;
      if (!renderer) return;
      const frame = rendererFrame(),
        key = signature(frame);
      if (key === preparedFrame || key === requestedFrame) return;
      context.events.afterCommit(() => {
        const current = () => !disposed && signature(rendererFrame()) === key;
        if (!current() || requestedFrame === key) return;
        requestedFrame = key;
        void context.events
          .request(
            root,
            "transfer.render",
            renderer.binding,
            { version: renderer.version, frame: computedValue(frame) },
            current,
            undefined,
            renderer.bank,
          )
          .catch((error: unknown) => {
            if (!disposed && !(error instanceof DOMException && error.name === "AbortError"))
              context.report(error);
          })
          .finally(() => {
            if (requestedFrame === key) requestedFrame = "";
          });
      });
    }
    const itemAt = (index: number) => {
      const item = c.items[index];
      if (!item) throw Error("transfer: unknown item index");
      return item;
    };
    const recordAt = (index: number) => {
      const item = current.records[index];
      if (!item) throw Error("transfer: unknown record index");
      return item;
    };
    const sectionOf = (side: Side) => {
      const section = sections.get(side);
      if (!section) throw Error("transfer: unknown Section");
      return section;
    };
    const partClass = (side: Side, part: string) =>
      semantics(c).classNames[`${side}.${part}`] ?? "";
    const append = (parent: HTMLElement, name: string) => {
      const content = fragment(name);
      parent.append(content);
    };
    function destroy(tree: HTMLElement) {
      context.destroyOwned(tree);
      tree.remove();
    }
    function rootControl(tree: ParentNode, type: string): HTMLElement {
      const found = tree.querySelector<HTMLElement>(`[data-antgo-component="${type}"]`);
      if (!found) throw Error(`transfer: missing actual ${type}`);
      return found;
    }
    function checkbox(row: HTMLElement, side: Side, index?: number): Parent {
      return registerCheckboxParent(rootControl(row, "checkbox"), {
        checked: () =>
          index === undefined
            ? current[side].status.status === "all"
            : current[side].checked.includes(readKey(c.items[index]?.key)),
        indeterminate: () => index === undefined && current[side].status.status === "part",
        disabled: () =>
          c.disabled ||
          (index === undefined
            ? current[side].status.enabledKeys.length === 0
            : !!c.items[index]?.disabled),
        ...(index === undefined
          ? {
              change: () =>
                run(() =>
                  perform(
                    selectAll(
                      selectionState(c, state, current),
                      current[side].logical,
                      current[side].status.enabledKeys,
                      current[side].status.status !== "all",
                    ),
                  ),
                ),
            }
          : {}),
      });
    }
    function attachRows(section: Section, side: Side) {
      for (const row of section.node.querySelectorAll<HTMLLIElement>(
        `:scope>[data-antgo-semantic-part="${side}.body"] [data-antgo-transfer-item]`,
      )) {
        const index = Number(row.dataset.antgoTransferItem);
        if (!Number.isInteger(index) || !c.items[index] || section.rows.has(index))
          throw Error("transfer: invalid SSR row");
        section.rows.set(index, {
          node: row,
          checkbox: side === "target" && c.oneWay ? undefined : checkbox(row, side, index),
        });
      }
    }
    const single = root.dataset.antgoTransferSingle;
    if (single !== undefined && single !== "source" && single !== "target")
      throw Error("transfer: invalid single section");
    const sides: readonly Side[] = single ? [single] : ["source", "target"];
    for (const side of sides) {
      const sectionNode = root.querySelector<HTMLElement>(
          `:scope>[data-antgo-transfer-section="${side}"]`,
        ),
        body = sectionNode?.querySelector<HTMLElement>(
          `:scope>[data-antgo-semantic-part="${side}.body"]`,
        ),
        header = sectionNode?.querySelector<HTMLElement>(
          `:scope>[data-antgo-semantic-part="${side}.header"]`,
        );
      if (!sectionNode || !body || !header) throw Error("transfer: missing Section");
      const section: Section = {
        node: sectionNode,
        body,
        header,
        rows: new Map(),
        dropdown: `${side}-dropdown-${current[side].status.status === "all"}`,
      };
      sections.set(side, section);
      attachRows(section, side);
      if (c.showSelectAll && !c.pagination.enabled && !(side === "target" && c.oneWay))
        section.checkbox = checkbox(header, side);
      if (c.search.enabled) {
        const wrapper = body.querySelector(`.${CSS.escape(prefix)}-list-body-search-wrapper`);
        if (!wrapper) throw Error("transfer: missing search wrapper");
        const input = rootControl(wrapper, "input");
        section.input = registerInputParent(input, {
          value: () => state[side].query,
          change: (value) =>
            run(() => {
              state[side].query = value;
              state.anchors.prevSelectedIndex[current[side].logical] = null;
              paint();
              if (c.onSearch)
                context.events.emit(root, "transfer.search", c.onSearch, {
                  direction: current[side].logical,
                  value,
                });
            }),
        });
      }
      const pager = body.querySelector<HTMLElement>('[data-antgo-component="pagination"]');
      if (pager) section.pagination = attachPagination(pager, side);
    }
    function attachPagination(pager: HTMLElement, side: Side): Parent {
      return registerPaginationParent(pager, {
        current: () => state[side].current,
        pageSize: () => current[side].page.pageSize,
        total: () => current[side].filtered.length,
        change: (page) =>
          run(() => {
            state[side].current = page;
            paint();
          }),
        showSizeChange: (page, size) =>
          run(() => {
            state[side].current = page;
            if (c.pagination.pageSize === undefined) state[side].pageSize = size;
            paint();
          }),
      });
    }
    function attachButtons() {
      for (const button of root.querySelectorAll<HTMLElement>("[data-antgo-transfer-action]")) {
        const direction = button.dataset.antgoTransferAction;
        if (direction !== "left" && direction !== "right")
          throw Error("transfer: invalid move Button");
        const intrinsic = button.dataset.antgoTransferActionDisabled;
        if (intrinsic !== "true" && intrinsic !== "false")
          throw Error("transfer: missing intrinsic Button disabled");
        buttons.push(
          registerButtonParent(button, {
            owner: root,
            afterClick: true,
            disabled: () =>
              c.disabled ||
              intrinsic === "true" ||
              !current[direction === "right" ? "source" : "target"].active,
            click: () =>
              run(() =>
                perform(
                  move(current.records, targetKeys(), selectionState(c, state, current), direction),
                ),
              ),
          }),
        );
      }
    }
    attachButtons();
    function perform(result: OperationResult) {
      state.anchors = {
        prevSelectedIndex: result.state.prevSelectedIndex,
        prevDataKeys: result.state.prevDataKeys,
      };
      if (result.selectedKeys !== null && !c.selectedControlled)
        state.selected = result.selectedKeys;
      for (const event of result.events) {
        if (event.type === "select") {
          if (c.selectedBinding)
            context.models.write(
              c.selectedBinding,
              storedValue(context.models.source(c.selectedBinding).codec, [
                ...event.sourceSelectedKeys,
                ...event.targetSelectedKeys,
              ]),
            );
          if (c.onSelectChange) {
            const data = storedValue(c.selectCodec, {
              sourceSelectedKeys: event.sourceSelectedKeys,
              targetSelectedKeys: event.targetSelectedKeys,
            });
            if (data === undefined) throw Error("transfer: selection callback codec");
            context.events.emit(root, "transfer.selectChange", c.onSelectChange, data);
          }
        } else {
          changeTargetKeys(root, context, c.targetBinding, event.targetKeys, () => {
            if (c.onChange) {
              const data = storedValue(c.changeCodec, {
                targetKeys: event.targetKeys,
                direction: event.direction,
                moveKeys: event.moveKeys,
              });
              if (data === undefined) throw Error("transfer: change callback codec");
              context.events.emit(root, "transfer.change", c.onChange, data);
            }
          });
        }
      }
      paint();
    }
    function apply(data: TransferControl) {
      validateControl(data);
      if (c.disabled) return;
      const side = data.side ?? "source",
        part = current[side],
        logical = part.logical,
        selection = selectionState(c, state, current);
      if (data.action === "move") {
        if (!data.direction) throw Error("transfer: missing direction");
        perform(move(current.records, targetKeys(), selection, data.direction));
        return;
      }
      if (data.action === "select") {
        if (data.checked === undefined) throw Error("transfer: missing checked");
        perform(
          selectItem(
            current.records,
            targetKeys(),
            selection,
            logical,
            readKey(data.key),
            data.checked,
            false,
            part.filtered,
          ),
        );
        return;
      }
      if (data.action === "selectAll") {
        const selected = keys(readComputed(data.keys)),
          mode = readComputed(data.checkAll);
        if (typeof mode !== "boolean" && mode !== "replace")
          throw Error("transfer: invalid selection mode");
        perform(selectAll(selection, logical, selected, mode));
        return;
      }
      const pageItems = part.indexes
        .map((index) => recordAt(index))
        .filter((item) => !item.disabled);
      if (data.menu === "removeAll" || data.menu === "removeCurrent") {
        perform(
          remove(
            targetKeys(),
            selection,
            data.menu === "removeAll" ? part.status.enabledKeys : pageItems.map((item) => item.key),
          ),
        );
        return;
      }
      if (data.menu === "selectAll") {
        perform(
          selectAll(selection, logical, part.status.enabledKeys, part.status.status !== "all"),
        );
        return;
      }
      if (data.menu === "selectCurrent") {
        perform(
          selectAll(
            selection,
            logical,
            pageItems.map((item) => item.key),
            true,
          ),
        );
        return;
      }
      if (data.menu === "selectInvert") {
        perform(
          selectAll(
            selection,
            logical,
            invertKeys(
              part.checked,
              pageItems.map((item) => item.key),
            ),
            "replace",
          ),
        );
      }
    }
    function removeRow(section: Section, index: number, row: Row) {
      if (section.rows.get(index) !== row) return;
      section.rows.delete(index);
      row.checkbox?.dispose();
      destroy(row.node);
    }
    function createRow(section: Section, side: Side, index: number): Row {
      const li = node("li", `${side}.item`) as HTMLLIElement;
      li.dataset.antgoTransferItem = String(index);
      li.dataset.antgoTransferSide = side;
      if (!(side === "target" && c.oneWay)) append(li, `${side}-check-${index}`);
      const label = node("span", `${side}.itemContent`);
      label.className = [`${prefix}-list-content-item-text`, partClass(side, "itemContent")]
        .filter(Boolean)
        .join(" ");
      append(label, `${side}-${c.items[index]?.source}`);
      li.append(label);
      if (side === "target" && c.oneWay) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = `${prefix}-list-content-item-remove`;
        remove.setAttribute("aria-label", c.locale.remove);
        remove.dataset.antgoTransferRemove = String(index);
        append(remove, `${side}-delete-icon`);
        li.append(remove);
      }
      const row: Row = { node: li, checkbox: undefined };
      section.rows.set(index, row);
      return row;
    }
    function updateRows(section: Section, side: Side) {
      const part = current[side],
        custom = sources.has(`${side}-custom`);
      if (custom) return;
      if (part.filtered.length === 0) {
        if (section.body.querySelector(`:scope>.${CSS.escape(prefix)}-list-body-not-found`)) return;
        for (const [index, row] of [...section.rows]) removeRow(section, index, row);
        for (const child of [...section.body.children])
          if (!child.classList.contains(`${prefix}-list-body-search-wrapper`)) {
            section.pagination?.dispose();
            section.pagination = undefined;
            destroy(child as HTMLElement);
          }
        const empty = document.createElement("div");
        empty.className = `${prefix}-list-body-not-found`;
        append(empty, `${side}-empty`);
        section.body.append(empty);
        if (ready) context.mountOwned(empty);
        return;
      }
      const oldEmpty = section.body.querySelector<HTMLElement>(
        `:scope>.${CSS.escape(prefix)}-list-body-not-found`,
      );
      if (oldEmpty) destroy(oldEmpty);
      let list = section.body.querySelector<HTMLUListElement>(
        `:scope>[data-antgo-transfer-list="${side}"]`,
      );
      if (!list) {
        list = node("ul", `${side}.list`) as HTMLUListElement;
        list.dataset.antgoTransferList = side;
        section.body.append(list);
      }
      list.className = [
        `${prefix}-list-content`,
        side === "target" && c.oneWay ? `${prefix}-list-content-show-remove` : "",
        partClass(side, "list"),
      ]
        .filter(Boolean)
        .join(" ");
      for (const [index, row] of [...section.rows])
        if (!part.indexes.includes(index)) removeRow(section, index, row);
      for (const index of part.indexes) {
        let row = section.rows.get(index),
          fresh = false;
        if (!row) {
          row = createRow(section, side, index);
          fresh = true;
        }
        const item = itemAt(index),
          selected = part.checked.includes(readKey(item.key)),
          disabled = c.disabled || item.disabled;
        row.node.className = [
          `${prefix}-list-content-item`,
          partClass(side, "item"),
          disabled ? `${prefix}-list-content-item-disabled` : "",
          selected && !disabled ? `${prefix}-list-content-item-checked` : "",
        ]
          .filter(Boolean)
          .join(" ");
        row.node.title = item.renderedText;
        const remove = row.node.querySelector<HTMLButtonElement>(
          ":scope>[data-antgo-transfer-remove]",
        );
        if (remove) remove.disabled = disabled;
        list.append(row.node);
        if (fresh) {
          if (!(side === "target" && c.oneWay)) row.checkbox = checkbox(row.node, side, index);
          if (ready) context.mountOwned(row.node);
        }
        row.checkbox?.sync();
      }
      if (c.pagination.enabled && !section.pagination) {
        const content = fragment(`${side}-pagination`),
          pager = content.querySelector<HTMLElement>('[data-antgo-component="pagination"]');
        if (!pager) throw Error("transfer: missing Pagination source");
        section.body.append(content);
        section.pagination = attachPagination(pager, side);
        if (ready) context.mountOwned(section.body);
      }
      section.pagination?.sync();
    }
    function effect() {
      const fingerprint = `${current.shown.leftFingerprint}|${current.shown.rightFingerprint}`;
      if (frontier !== fingerprint) {
        frontier = fingerprint;
        if (!c.selectedControlled) {
          const next = current.shown.cleanedSelectedKeys;
          if (JSON.stringify(next) !== JSON.stringify(state.selected))
            context.events.afterCommit(() =>
              run(() => {
                if (frontier === fingerprint) {
                  state.selected = next;
                  paint();
                }
              }),
            );
        }
      }
      for (const side of ["source", "target"] as const) {
        const part = current[side],
          signature = JSON.stringify([
            part.filteredIndexes,
            state[side].query,
            state[side].pageSize,
            c.pagination,
            targetKeys(),
          ]);
        if (pageDeps[side] === signature) continue;
        pageDeps[side] = signature;
        if (c.pagination.enabled && part.page.clampedCurrent !== state[side].current) {
          const previous = state[side].current,
            next = part.page.clampedCurrent;
          context.events.afterCommit(() =>
            run(() => {
              if (pageDeps[side] === signature && state[side].current === previous) {
                state[side].current = next;
                paint();
              }
            }),
          );
        }
      }
    }
    function paint() {
      if (disposed) return;
      current = view();
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      hash = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "transfer",
          links.component + rules.component,
          prefix,
          hash,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      const semantic = semantics(c);
      root.dataset.antgoSemanticState = semantic.key;
      root.className = [
        prefix,
        c.callerClass,
        semantic.classNames.root,
        hash,
        root.dataset.antgoCssVar,
        c.disabled ? `${prefix}-disabled` : "",
        c.rtl ? `${prefix}-rtl` : "",
        c.customList ? `${prefix}-customize-list` : "",
        c.status ? `${prefix}-status-${c.status}` : "",
        c.hasFeedback ? `${prefix}-has-feedback` : "",
      ]
        .filter(Boolean)
        .join(" ");
      for (const side of sides) {
        const section = sectionOf(side);
        for (const [index, row] of [...section.rows])
          if (!current[side].indexes.includes(index)) removeRow(section, index, row);
      }
      for (const side of sides) {
        const section = sectionOf(side),
          part = current[side];
        section.node.className = [
          `${prefix}-section`,
          partClass(side, "section"),
          c.pagination.enabled ? `${prefix}-section-with-pagination` : "",
          c.footer[side === "source" ? 0 : 1] ? `${prefix}-section-with-footer` : "",
        ]
          .filter(Boolean)
          .join(" ");
        const count = section.header.querySelector<HTMLElement>(
          `[data-antgo-transfer-count="${side}"]`,
        );
        if (!count) throw Error("transfer: missing count span");
        if (!c.labels[side === "source" ? 0 : 1]) {
          const { selectedCount, totalCount } = part.status;
          const unit = totalCount > 1 ? c.locale.itemsUnit : c.locale.itemUnit;
          const total = selectedCount > 0 ? `${selectedCount}/${totalCount}` : String(totalCount);
          // Match the three text runs used by the native header. Combining
          // them changes glyph advances for proportional digits and CJK text.
          count.replaceChildren(total, " ", unit);
        }
        const dropdown = `${side}-dropdown-${part.status.status === "all"}`;
        if (c.showSelectAll && dropdown !== section.dropdown) {
          replaceHeaderDropdown(section.header, fragment(dropdown), count, destroy);
          section.dropdown = dropdown;
          if (ready) context.mountOwned(section.header);
        }
        section.checkbox?.sync();
        section.input?.sync();
        updateRows(section, side);
      }
      for (const button of buttons) button.sync();
      sheet.write(stylePlan(root.id, prefix, c));
      if (ready && !restoring) {
        effect();
        requestRender();
      }
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      state: computedValue(state),
      frontier,
      pageDeps: { ...pageDeps },
      scroll: [...sections].map(([side, section]) => ({
        side,
        top: section.body.querySelector("ul")?.scrollTop ?? 0,
      })),
    });
    function restore(raw: JSONValue) {
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        typeof raw.frontier !== "string" ||
        !isRecord(raw.pageDeps) ||
        !Array.isArray(raw.scroll)
      )
        throw Error("transfer: invalid snapshot");
      const next = readComputed(raw.state);
      if (
        !isRecord(next) ||
        !isRecord(next.source) ||
        !isRecord(next.target) ||
        !isRecord(next.anchors)
      )
        throw Error("transfer: invalid local state");
      const selected = keys(next.selected);
      for (const side of ["source", "target"] as const) {
        const value = next[side];
        if (
          !isRecord(value) ||
          typeof value.query !== "string" ||
          typeof value.current !== "number" ||
          !Number.isFinite(value.current) ||
          typeof value.pageSize !== "number" ||
          !Number.isFinite(value.pageSize)
        )
          throw Error("transfer: invalid side snapshot");
        state[side] = { query: value.query, current: value.current, pageSize: value.pageSize };
      }
      state.selected = selected;
      state.anchors = next.anchors as Local["anchors"];
      frontier = raw.frontier;
      pageDeps = { source: String(raw.pageDeps.source), target: String(raw.pageDeps.target) };
      restoring = true;
      try {
        paint();
        for (const entry of raw.scroll) {
          if (
            !isRecord(entry) ||
            (entry.side !== "source" && entry.side !== "target") ||
            typeof entry.top !== "number"
          )
            throw Error("transfer: invalid scroll snapshot");
          const list = sections.get(entry.side)?.body.querySelector("ul");
          if (list) list.scrollTop = entry.top;
        }
      } finally {
        restoring = false;
      }
    }
    function checkpoint(withModels = false) {
      const saved = snapshot(),
        dom = checkpointDOM(root),
        owned = context.captureTree(root),
        models = withModels ? context.models.snapshot() : undefined,
        focus = captureFocus(),
        previousRows = new Map(
          [...sections].map(([side, section]) => [side, new Map(section.rows)]),
        );
      return () => {
        for (const [side, section] of sections)
          for (const [index, row] of [...section.rows])
            if (previousRows.get(side)?.get(index) !== row) removeRow(section, index, row);
        if (models) context.models.restore(models);
        dom();
        for (const [side, section] of sections) {
          const rows = previousRows.get(side);
          if (!rows) throw Error("transfer: missing row checkpoint");
          section.rows = rows;
          for (const [index, row] of rows) {
            row.checkbox?.dispose();
            row.checkbox =
              side === "target" && c.oneWay ? undefined : checkbox(row.node, side, index);
          }
          section.pagination?.dispose();
          section.pagination = undefined;
          const pager = section.body.querySelector<HTMLElement>(
            '[data-antgo-component="pagination"]',
          );
          if (pager) section.pagination = attachPagination(pager, side);
        }
        restore(saved);
        context.mountOwned(root);
        context.restoreTree(root, owned);
        restoreFocus(focus);
      };
    }
    function transaction(action: () => void) {
      if (disposed || owner.signal.aborted) return;
      if (busy) {
        action();
        return;
      }
      const undo = checkpoint(true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        paint();
        batch.commit();
      } catch (error) {
        const failures = [error];
        for (const restore of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            restore();
          } catch (e) {
            failures.push(e);
          }
        throw failures.length === 1
          ? error
          : new AggregateError(failures, "transfer: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(action: () => void) {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    }
    root.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const row = target.closest<HTMLLIElement>("[data-antgo-transfer-item]");
        if (!row || !root.contains(row)) return;
        const side = row.dataset.antgoTransferSide;
        if (side !== "source" && side !== "target") throw Error("transfer: invalid row side");
        const index = Number(row.dataset.antgoTransferItem),
          item = c.items[index];
        if (!item || item.disabled || c.disabled) return;
        run(() => {
          if (target.closest("[data-antgo-transfer-remove]")) {
            perform(remove(targetKeys(), selectionState(c, state, current), [readKey(item.key)]));
            return;
          }
          if (side === "target" && c.oneWay) return;
          perform(
            selectItem(
              current.records,
              targetKeys(),
              selectionState(c, state, current),
              current[side].logical,
              readKey(item.key),
              !current[side].checked.includes(readKey(item.key)),
              event.shiftKey,
              current[side].filtered,
            ),
          );
        });
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "scroll",
      (event) => {
        const list = event.target;
        if (!(list instanceof HTMLUListElement) || !c.onScroll) return;
        const side = list.dataset.antgoTransferList;
        if (side !== "source" && side !== "target") return;
        context.events.emit(root, "transfer.scroll", c.onScroll, {
          direction: current[side].logical,
          event: domSnapshot(list, event),
        });
      },
      { capture: true, signal: owner.signal },
    );
    mountDOMEvents(root, c.events, context, owner.signal);
    const unregister = registerTransfer(root, {
      prepare(data) {
        validateControl(data);
        let undo: (() => void) | undefined;
        return {
          commit() {
            undo = checkpoint();
            transaction(() => apply(data));
          },
          rollback() {
            undo?.();
            undo = undefined;
          },
        };
      },
    });
    owner.cleanup(() => {
      unregister();
      disposed = true;
      for (const button of buttons) button();
      for (const section of sections.values()) {
        section.checkbox?.dispose();
        section.input?.dispose();
        section.pagination?.dispose();
        for (const [index, row] of [...section.rows]) removeRow(section, index, row);
      }
      sheet.dispose();
    });
    owner.cleanup(context.themes.registerComponentVariables(root, "Transfer", prefix));
    owner.cleanup(
      context.models.subscribe(() => {
        if (ready && !busy) run(paint);
      }, [c.targetBinding, c.selectedBinding]),
    );
    context.themes.observe(
      root,
      () => {
        if (ready) run(paint);
      },
      { signal: owner.signal, tokens: [] },
    );
    paint();
    ready = true;
    return {
      update: () => run(paint),
      snapshot,
      restore,
      restoreOwned: (snapshots) => {
        for (const section of sections.values()) context.restoreTree(section.node, snapshots);
      },
    };
  });
