import { type JSONValue, parseListConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { mountedScreens } from "../../internal/browser/shared/mounted-screens";
import { registerPaginationParent } from "../../internal/browser/shared/pagination-parent";
import {
  screenPoint,
  validateBreakpoints,
  validateQueries,
} from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/liststyles/rules.json";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import { paginationPlan, styles } from "./logic";

function read(root: HTMLElement) {
  const config = parseListConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (root.dataset.antgoListBaseclass === undefined) throw Error("list: missing root classes");
  for (const column of root.querySelectorAll<HTMLElement>("[data-antgo-list-column]"))
    if (
      column.dataset.antgoListOwner === root.id &&
      (!Number.isInteger(Number(column.dataset.antgoListColumn)) ||
        Number(column.dataset.antgoListColumn) < 0)
    )
      throw Error("list: invalid column owner");
  if (
    config.textItems &&
    (config.textItems.length !== config.length || config.grid || config.renderer)
  )
    throw Error("list: invalid text item source");
  validateDOMEvents(config.events);
  validateQueries(config.queries);
  return config;
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root),
      prefix = componentPrefix(root);
    let ready = false,
      busy = false,
      changing = false,
      point = "ssr",
      current = c.defaultCurrent,
      size = c.defaultPageSize,
      hash = c.hashClass;
    let queryTicket = 0;
    let request = 0,
      pending = false;
    const parents = new Map<HTMLElement, ReturnType<typeof registerPaginationParent>>();
    const source = (
      binding: typeof c.currentBinding,
      declared: number | undefined,
    ): number | undefined => {
      if (!binding) return declared;
      const raw = context.models.source(binding).value;
      if (raw === undefined) return undefined;
      if (typeof raw !== "number" || !Number.isFinite(raw))
        throw Error("list: pagination binding must be a finite number");
      return raw;
    };
    const plan = () => {
      const currentValue = source(c.currentBinding, c.current),
        pageSize = source(c.pageSizeBinding, c.pageSize);
      const pagination = { ...c.paginationProps };
      if (currentValue !== undefined) pagination.current = currentValue;
      else delete pagination.current;
      if (pageSize !== undefined) pagination.pageSize = pageSize;
      else delete pagination.pageSize;
      const breakpoint = point === "ssr" || point === "none" ? undefined : point.split("-")[0];
      return paginationPlan({
        length: c.length,
        pagination: c.pagination ? pagination : false,
        paginationCurrent: current,
        paginationSize: size,
        ...(c.grid ? { grid: c.columns } : {}),
        ...(breakpoint ? { currentBreakpoint: breakpoint } : {}),
      });
    };
    const prepared = (p = plan()) => {
      return prepareSemanticStyle(
        root.id,
        [
          {
            key: "static",
            classNames: {},
            styles: styles(c.style, p.colStyle, c.loadingPlaceholder),
          },
        ],
        ["root", "column", "loading"],
        { ownedParts: true, ownerWeight: 8 },
      );
    };
    const sheet = prepared().own(root);
    owner.cleanup(sheet.dispose);
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      if (responsive) validateBreakpoints(scope.result.token);
      const next = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "list",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
          scope,
        );
    };
    const textItems = c.textItems;
    const container =
      textItems &&
      root.querySelector<HTMLElement>(`[data-antgo-list-container="${CSS.escape(root.id)}"]`);
    if (textItems && !container) throw Error("list: missing browser item host");
    let visible =
      container && root.dataset.antgoRenderMode === "server"
        ? JSON.stringify(plan().indices)
        : undefined;
    const paint = () => {
      theme();
      const next = plan();
      if (textItems && container) {
        const indices = next.indices;
        const page = JSON.stringify(indices);
        if (page !== visible) {
          const items = indices.map((index) => {
            const text = textItems[index];
            if (typeof text !== "string") throw Error("list: invalid browser item index");
            const item = document.createElement("li");
            item.className = `${prefix}-item`;
            item.textContent = text;
            return item;
          });
          container.replaceChildren(...items);
          visible = page;
        }
      }
      sheet.write(prepared(next));
      root.className = [root.dataset.antgoListBaseclass ?? "", root.dataset.antgoCssVar ?? "", hash]
        .filter(Boolean)
        .join(" ");
      if (pending) root.setAttribute("aria-busy", "true");
      else root.removeAttribute("aria-busy");
      for (const parent of parents.values()) parent.sync();
    };
    const snapshot = (): JSONValue => ({
      version: 1,
      current,
      size,
      point,
      queries: media.snapshot(),
    });
    const restore = (raw: unknown) => {
      if (
        !isRecord(raw) ||
        Object.keys(raw).sort().join() !== "current,point,queries,size,version" ||
        raw.version !== 1 ||
        typeof raw.current !== "number" ||
        !Number.isFinite(raw.current) ||
        typeof raw.size !== "number" ||
        !Number.isFinite(raw.size) ||
        typeof raw.point !== "string"
      )
        throw Error("list: invalid snapshot");
      media.restore(raw.queries);
      if (!c.rendererResponse) {
        current = raw.current;
        size = raw.size;
      }
      paint();
    };
    const signature = () => {
      const next = plan();
      return JSON.stringify([next.current, next.pageSize]);
    };
    let requested = signature();
    const query = () => {
      const renderer = c.renderer;
      if (!renderer || !ready) return;
      const next = plan(),
        sourceSignature = signature();
      if (requested === sourceSignature) return;
      const previous = requested,
        sequence = ++request;
      requested = sourceSignature;
      pending = true;
      paint();
      void context.events
        .request(
          root,
          "list.render",
          renderer.binding,
          { version: renderer.version, current: next.current, pageSize: next.pageSize },
          () => !owner.signal.aborted && request === sequence && signature() === sourceSignature,
        )
        .catch((error) => {
          if (!owner.signal.aborted && request === sequence) {
            requested = previous;
            context.report(error);
          }
        })
        .finally(() => {
          if (!owner.signal.aborted && request === sequence) {
            pending = false;
            paint();
          }
        });
    };
    const scheduleQuery = () => {
      if (!c.renderer) return;
      const previousTicket = queryTicket,
        ticket = ++queryTicket;
      context.events.onRollback(() => {
        queryTicket = previousTicket;
      });
      context.events.afterCommit(() => {
        if (!owner.signal.aborted && ticket === queryTicket) query();
      });
    };
    const change = (nextCurrent: number, nextSize: number) => {
      if (changing) return;
      const previousCurrent = current,
        previousSize = size;
      context.events.onRollback(() => {
        current = previousCurrent;
        size = previousSize;
      });
      changing = true;
      try {
        current = nextCurrent;
        size = nextSize;
        if (c.currentBinding) context.models.write(c.currentBinding, nextCurrent);
        if (c.pageSizeBinding) context.models.write(c.pageSizeBinding, nextSize);
        paint();
        // 与用户分页事件同一 publication：失败时不会启动额外请求。
        scheduleQuery();
      } catch (error) {
        current = previousCurrent;
        size = previousSize;
        throw error;
      } finally {
        changing = false;
      }
    };
    const attach = () => {
      for (const [node, parent] of parents) {
        if (!node.isConnected || !root.contains(node)) {
          parent.dispose();
          parents.delete(node);
        }
      }
      for (const id of c.paginators) {
        const node = document.getElementById(id);
        if (
          !(node instanceof HTMLElement) ||
          !root.contains(node) ||
          node.dataset.antgoComponent !== "pagination"
        )
          throw Error("list: missing actual Pagination source");
        if (parents.has(node)) continue;
        parents.set(
          node,
          registerPaginationParent(node, {
            current: () => plan().current,
            pageSize: () => plan().pageSize,
            change,
            showSizeChange: change,
          }),
        );
      }
    };
    const refresh = () => {
      if (!ready || busy || changing) return;
      busy = true;
      try {
        paint();
      } finally {
        busy = false;
      }
    };
    owner.cleanup(
      context.models.subscribe(
        (changes) => {
          if (
            (c.currentBinding && changes.has(c.currentBinding.model)) ||
            (c.pageSizeBinding && changes.has(c.pageSizeBinding.model))
          ) {
            refresh();
            scheduleQuery();
          }
        },
        [c.currentBinding, c.pageSizeBinding],
      ),
    );
    owner.cleanup(() => {
      request++;
      for (const parent of parents.values()) parent.dispose();
      parents.clear();
    });
    context.events.devWarning(root, c.warnings);
    mountDOMEvents(root, c.events, context, owner.signal);
    const responsive = c.grid && Object.keys(c.columns).some((name) => name !== "column");
    const media = mountedScreens(
      context.themes,
      () => context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token,
      responsive,
      (screens) => {
        point = screenPoint(screens);
        refresh();
      },
    );
    owner.cleanup(media.dispose);
    context.themes.observe(
      root,
      () => {
        media.start();
        refresh();
      },
      { signal: owner.signal, tokens: ["screen*"] },
    );
    return {
      beforeMount() {
        if (!ready) {
          attach();
          paint();
        }
      },
      afterMount() {
        attach();
        if (ready) return;
        ready = true;
        media.start();
      },
      update: refresh,
      snapshot,
      restore,
      native: { snapshot, restore },
    };
  });
