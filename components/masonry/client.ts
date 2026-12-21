import {
  type ComputedValue,
  type JSONValue,
  parseMasonryConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { equalJSON } from "../../internal/browser/shared/json";
import { mountedScreens } from "../../internal/browser/shared/mounted-screens";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { pointKeys, screenPoint } from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { createTargetResize } from "../../internal/browser/shared/target-resize";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/masonrystyles/rules.json";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import { keyOf, presentation, recordOf } from "./logic";
import type { ItemHeight } from "./native_gen.mjs";
import { projectItems, transferItems } from "./transfer";

function read(root: HTMLElement) {
  const c = parseMasonryConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    bank = root.nextElementSibling;
  if (
    !(bank instanceof HTMLTemplateElement) ||
    bank.dataset.antgoMasonrySources !== root.id ||
    root.dataset.antgoMasonryBaseclass === undefined ||
    c.rendererColumns.length !== c.items.length
  )
    throw Error("masonry: invalid source bank");
  validateDOMEvents(c.events);
  validatePreparedContent(bank.content);
  const sources = new Map<number, HTMLTemplateElement>();
  for (const node of bank.content.children) {
    if (!(node instanceof HTMLTemplateElement) || node.dataset.antgoMasonryOwner !== root.id)
      throw Error("masonry: invalid item source");
    const index = Number(node.dataset.antgoMasonrySource);
    if (!Number.isInteger(index) || index < 0 || index >= c.items.length || sources.has(index))
      throw Error("masonry: invalid source index");
    sources.set(index, node);
  }
  if (sources.size !== c.items.length) throw Error("masonry: missing source");
  const keys = c.items.map(keyOf);
  if (new Set(keys.map(String)).size !== keys.length) throw Error("masonry: duplicate motion key");
  return { c, bank, sources, keys, records: c.items.map(recordOf), prefix: componentPrefix(root) };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readDeclaration(root, context, read);
};
export function project(
  root: HTMLElement,
  _previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
  previousRoot?: HTMLElement,
) {
  if (root.isConnected || !preserve || !previousRoot) return;
  projectItems(root, previousRoot, read(previousRoot).keys, read(root).keys);
}
type Row = {
  node: HTMLElement;
  motion: ReturnType<typeof createPopupMotion>;
  resize: ReturnType<typeof createTargetResize> | undefined;
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, bank, sources, keys, records, prefix } = readDeclaration(root, context, read);
    let shown = false,
      ready = false,
      busy = false,
      dirty = false,
      restoring = false,
      point = "ssr",
      hash = c.hashClass;
    let heights: ItemHeight[] = [],
      lastLayout: ComputedValue | null = null,
      frame = 0,
      awaitLayoutPaint = false,
      request = 0,
      requested = "",
      pending = false;
    const rows = new Map<string, Row>();
    const view = () =>
      presentation(
        root.id,
        c,
        point,
        heights,
        shown,
        new Map([...rows].map(([key, row]) => [key, row.motion.classes()])),
      );
    const sheet = view().prepared.own(root);
    owner.cleanup(sheet.dispose);
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const media = mountedScreens(
      context.themes,
      () => scope().result.token,
      true,
      (screens) => {
        const next = screenPoint(screens);
        if (next !== point)
          report(() => {
            point = next;
            paint();
            publishLayout();
            renderRequest();
            schedule();
          });
      },
    );
    const theme = () => {
      const theme = scope(),
        next = styleHashClass(
          theme.namespace.prefix,
          theme.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "masonry",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
    };
    const makeRow = (index: number, itemClass: string) => {
      const source = sources.get(index),
        key = keys[index];
      if (!source || key === undefined) throw Error("masonry: missing item source");
      const node = document.createElement("div");
      node.dataset.antgoMasonryOwner = root.id;
      node.dataset.antgoMasonryItem = String(index);
      node.dataset.antgoSemanticPart = `item-${index}`;
      node.dataset.antgoSemanticPartOwner = root.id;
      node.append(source.content);
      const motion = createPopupMotion({
        signal: owner.signal,
        name: () => `${prefix}-item-fade`,
        enabled: () => scope().result.token.motion !== false,
        appear: () => true,
        commit: (action) => transaction(action),
      });
      motion.bind(node);
      motion.sync(true);
      node.className = [`${prefix}-item`, itemClass, ...motion.classes()].filter(Boolean).join(" ");
      root.append(node);
      const resize = c.fresh ? createTargetResize(node, owner.signal, schedule) : undefined;
      resize?.sync(true);
      rows.set(String(key), { node, motion, resize });
    };
    const paint = () => {
      theme();
      root.dataset.antgoSemanticState = point;
      const semantic = c.semantics.find((state) => state.key === point);
      if (!semantic) throw Error("masonry: missing semantic profile");
      root.className = [
        root.dataset.antgoMasonryBaseclass ?? "",
        semantic.classNames.root ?? "",
        hash,
        root.dataset.antgoCssVar ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      root.toggleAttribute("data-antgo-masonry-vars", root.classList.contains(`${prefix}-css-var`));
      // 首次连接时就具备原生 start 类与几何，不能先暴露 opacity:1 的裸节点。
      sheet.write(view().prepared);
      if (shown && rows.size < c.items.length) {
        for (const index of c.items.keys()) {
          if (!rows.has(String(keys[index]))) makeRow(index, semantic.classNames.item ?? "");
        }
        // 同一轮绘制中的项目一起挂载，避免每一项都触发全页的快照与模型刷新。
        if (ready) context.mountOwned(root);
      }
      const result = view();
      sheet.write(result.prepared);
      for (const item of result.rows) {
        const row = rows.get(String(item.key));
        if (!row) throw Error("masonry: missing mounted item");
        row.node.className = [`${prefix}-item`, item.className].filter(Boolean).join(" ");
        row.motion.afterPaint();
      }
      if (pending) root.setAttribute("aria-busy", "true");
      else root.removeAttribute("aria-busy");
    };
    function schedule() {
      if (owner.signal.aborted || !ready || !shown) return;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (owner.signal.aborted) return;
        if (awaitLayoutPaint) {
          // A Region can finish mounting late in the current frame. Start the
          // transition on a fresh clock after the restored layout is painted.
          awaitLayoutPaint = false;
          schedule();
          return;
        }
        const next: ItemHeight[] = keys.map((key, index) => {
          const record = records[index],
            row = rows.get(String(key));
          if (!record) throw Error("masonry: missing measured record");
          const column = record.column;
          if (column !== undefined && column !== null && typeof column !== "number")
            throw Error("masonry: invalid item column");
          return [key, row ? row.node.getBoundingClientRect().height : 0, column];
        });
        if (!equalJSON(computedValue(next), computedValue(heights)))
          report(() => {
            heights = next;
            paint();
            publishLayout();
            renderRequest();
          });
      });
    }
    const rootResize = createTargetResize(root, owner.signal, schedule);
    owner.cleanup(rootResize.dispose);
    const publishLayout = () => {
      if (!ready || !shown || !c.itemsDeclared) return;
      const current = view();
      if (c.items.some((item) => !current.positions.has(keyOf(item)))) return;
      const items = c.items.map((item, index) => {
        const position = current.positions.get(keyOf(item));
        if (!position) throw Error("masonry: missing measured position");
        return { ...records[index], column: position.column };
      });
      const next = computedValue(items);
      if (lastLayout !== null && equalJSON(lastLayout, next)) return;
      lastLayout = next;
      if (c.onLayoutChange)
        context.events.emit(
          root,
          "masonry.layoutChange",
          c.onLayoutChange,
          items.map((item) => computedValue(item)),
        );
    };
    const renderRequest = () => {
      const renderer = c.renderer;
      if (!renderer || !ready || !shown) return;
      const current = view();
      if (keys.some((key) => !current.positions.has(key))) return;
      const columns = keys.map((key) => {
        const position = current.positions.get(key);
        if (!position) throw Error("masonry: missing renderer position");
        return position.column;
      });
      if (
        !c.items.some((item, index) => item.render && columns[index] !== c.rendererColumns[index])
      )
        return;
      const signature = JSON.stringify(columns);
      if (requested === signature) return;
      const previous = requested;
      requested = signature;
      const sequence = ++request;
      pending = true;
      context.events.onRollback(() => {
        requested = previous;
        request++;
      });
      context.events.afterCommit(() => {
        if (owner.signal.aborted || sequence !== request) return;
        void context.events
          .request(
            root,
            "masonry.render",
            renderer.binding,
            { version: renderer.version, columns },
            () => {
              if (owner.signal.aborted || sequence !== request) return false;
              const positions = view().positions;
              return (
                JSON.stringify(keys.map((key) => positions.get(key)?.column ?? 0)) === signature
              );
            },
          )
          .catch((error) => {
            if (!owner.signal.aborted && sequence === request) {
              requested = "";
              context.report(error);
            }
          })
          .finally(() => {
            if (!owner.signal.aborted && sequence === request) {
              pending = false;
              paint();
            }
          });
      });
    };
    const snapshot = (): JSONValue => ({
      version: 1,
      queries: media.snapshot(),
      shown,
      heights: computedValue(heights),
      lastLayout,
      point,
      rootResize: rootResize.snapshot(),
      rows: [...rows].map(([key, row]) => ({
        key,
        motion: row.motion.snapshot(),
        resize: row.resize?.snapshot() ?? null,
      })),
    });
    const restore = (raw: unknown, replaced = false) => {
      if (
        !isRecord(raw) ||
        Object.keys(raw).sort().join() !==
          "heights,lastLayout,point,queries,rootResize,rows,shown,version" ||
        raw.version !== 1 ||
        typeof raw.shown !== "boolean" ||
        typeof raw.point !== "string" ||
        !pointKeys.includes(raw.point) ||
        !Array.isArray(raw.rows)
      )
        throw Error("masonry: invalid snapshot");
      const values = readComputed(raw.heights);
      if (!Array.isArray(values)) throw Error("masonry: invalid height snapshot");
      const next: ItemHeight[] = [];
      for (const value of values) {
        if (
          !Array.isArray(value) ||
          value.length < 2 ||
          value.length > 3 ||
          (typeof value[0] !== "string" && typeof value[0] !== "number") ||
          typeof value[1] !== "number" ||
          !Number.isFinite(value[1])
        )
          throw Error("masonry: invalid item measurement");
        const tuple: ItemHeight = [value[0], value[1]];
        if (value[2] !== undefined) {
          if (value[2] !== null && (typeof value[2] !== "number" || !Number.isFinite(value[2])))
            throw Error("masonry: invalid measured column");
          tuple[2] = value[2];
        }
        next.push(tuple);
      }
      if (raw.lastLayout !== null) {
        const previous = readComputed(raw.lastLayout);
        if (!Array.isArray(previous)) throw Error("masonry: invalid layout snapshot");
      }
      restoring = true;
      try {
        media.restore(raw.queries);
        shown = raw.shown;
        // Removed rows still contribute to the starting positions of surviving
        // cards. The next measurement includes only live rows.
        heights = next;
        lastLayout = raw.lastLayout === null ? null : computedValue(readComputed(raw.lastLayout));
        paint();
        rootResize.restore(raw.rootResize);
        for (const entry of raw.rows) {
          if (
            !isRecord(entry) ||
            Object.keys(entry).sort().join() !== "key,motion,resize" ||
            typeof entry.key !== "string"
          )
            throw Error("masonry: invalid motion snapshot");
          const row = rows.get(entry.key);
          if (!row) continue;
          row.motion.restore(entry.motion);
          if (row.resize && entry.resize !== null) row.resize.restore(entry.resize);
        }
        paint();
        if (replaced) {
          const state = c.semantics.find((entry) => entry.key === point);
          if (!state) throw Error("masonry: missing restored profile");
          const motion = scope().result.token.motion !== false;
          awaitLayoutPaint =
            motion &&
            !c.rendererResponse &&
            (keys.length !== heights.length || heights.some(([key], i) => keys[i] !== key));
          transferItems(root, rows, owner.signal, prefix, state.classNames.item ?? "", motion);
        }
        if (c.rendererResponse && !c.fresh && frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      } finally {
        restoring = false;
      }
      if (!c.rendererResponse) schedule();
    };
    function transaction(action: () => void) {
      if (owner.signal.aborted) return;
      if (busy) {
        action();
        dirty = true;
        return;
      }
      const saved = snapshot(),
        pendingBefore = pending,
        requestedBefore = requested,
        previousRows = new Map(rows),
        dom = checkpointDOM(root),
        sourcesDOM = checkpointDOM(bank.content),
        children = context.captureTree(root),
        regions = context.checkpointRegions(root),
        models = context.models.snapshot(),
        focus = captureFocus(),
        native = context.checkpointNative(),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        paint();
        batch.commit();
      } catch (error) {
        const failures: unknown[] = [error],
          attempt = (undo: () => void) => {
            try {
              undo();
            } catch (error) {
              failures.push(error);
            }
          };
        attempt(() => context.models.restore(models));
        attempt(() => batch.rollback());
        attempt(dom);
        attempt(sourcesDOM);
        attempt(() => {
          for (const [key, row] of rows)
            if (!previousRows.has(key)) {
              context.destroyOwned(row.node);
              row.motion.dispose();
              row.resize?.dispose();
              rows.delete(key);
            }
        });
        attempt(() => restore(saved));
        attempt(() => context.mountOwned(root));
        attempt(() => context.restoreTree(root, children));
        attempt(regions);
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => restoreFocus(focus));
        attempt(native);
        pending = pendingBefore;
        requested = requestedBefore;
        dirty = false;
        throw failures.length === 1
          ? error
          : new AggregateError(failures, "masonry: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
      if (dirty) {
        dirty = false;
        paint();
      }
    }
    const report = (action: () => void) => {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    };
    root.addEventListener("load", schedule, { capture: true, signal: owner.signal });
    root.addEventListener("error", schedule, { capture: true, signal: owner.signal });
    mountDOMEvents(root, c.events, context, owner.signal);
    context.themes.observe(
      root,
      () => {
        if (ready && !restoring)
          report(() => {
            media.start();
            paint();
            schedule();
          });
      },
      { signal: owner.signal, tokens: ["screen*", "motion"] },
    );
    owner.cleanup(() => {
      media.dispose();
      request++;
      if (frame) cancelAnimationFrame(frame);
      for (const row of rows.values()) {
        row.motion.dispose();
        row.resize?.dispose();
      }
      rows.clear();
    });
    return {
      beforeMount() {
        if (!ready) paint();
      },
      afterMount() {
        if (ready) return;
        ready = true;
        media.start();
        rootResize.sync(true);
        report(() => {
          shown = true;
          paint();
          publishLayout();
          schedule();
        });
      },
      update() {
        if (ready)
          report(() => {
            paint();
            schedule();
          });
      },
      snapshot,
      restore,
      native: { snapshot, restore },
    };
  });
