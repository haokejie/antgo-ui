import type { GridConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import {
  columnParent,
  findColumnParent,
  gridCSS,
  mediaConfig,
  readGrid,
  rowProducer,
} from "../../internal/browser/shared/grid";
import { equalJSON } from "../../internal/browser/shared/json";
import {
  observeScreens,
  points,
  screenPoint,
  screenQueries,
  validateQueries,
} from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownSemanticStyle,
  prepareSemanticStyle,
} from "../../internal/browser/shared/semantic-styles";
import { propsOf, styleState } from "../../internal/browser/shared/style-declarations";
import { styleHashClass } from "../../internal/browser/theme/style-mode";

function gridStyles(root: HTMLElement, config: GridConfig, cleanup: (dispose: () => void) => void) {
  const model = styleState("Grid");
  const owned = prepareSemanticStyle(root.id, config.semantics, ["root"]).own(root);
  cleanup(owned.dispose);
  let point = config.row?.point ?? "static";
  const select = (next: string) => {
    const state = config.semantics.find((candidate) => candidate.key === next);
    const style = state?.styles[0];
    if (style?.part !== "root") throw Error("grid: missing root style state");
    model.apply(propsOf(style), style.numberProperties);
    point = next;
    owned.write(
      prepareSemanticStyle(
        root.id,
        config.semantics,
        ["root"],
        {},
        new Map([[point, new Map([["root", model.ordered()]])]]),
      ),
    );
  };
  return {
    select,
    point: () => point,
    snapshot: model.snapshot,
    restore: model.restore,
  };
}

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  componentPrefix(root);
  const c = readGrid(root);
  validateDOMEvents(c.events);
  if (c.kind === "col" && c.row) findColumnParent(root, c.row);
  if (c.onChange?.kind === "validation")
    throw Error("grid: observer cannot call validation endpoint");
  if (c.binding) {
    const source = context.models.source(c.binding);
    if (source.codec.kind !== "object" || source.codec.additional?.kind !== "boolean")
      throw Error("grid: observer binding requires a screen map");
  }
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const media = mediaConfig(root, readGrid(root), context.themes);
    owner.cleanup(media.dispose);
    const c = media.config;
    const styles = c.kind === "observer" ? undefined : gridStyles(root, c, owner.cleanup);
    owner.cleanup(ownSemanticStyle(root, gridCSS(root.id, componentPrefix(root), c), "layout"));
    mountDOMEvents(root, c.events, context, owner.signal);
    const publishClass = (responsive = "") => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const hash = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      const classes = [c.baseClass, responsive, hash].filter(Boolean).join(" ").trim();
      if (root.dataset.antgoCssVarUser !== classes) {
        root.className = [root.dataset.antgoCssVar, classes].filter(Boolean).join(" ");
        root.dataset.antgoCssVarUser = classes;
      }
    };
    if (c.kind === "col") {
      const update = () => publishClass();
      update();
      document.addEventListener("antgo:theme-change", update, { signal: owner.signal });
      if (!styles) throw Error("grid: missing column style model");
      if (c.row)
        owner.cleanup(
          columnParent(root, c.row, context.themes, (point) => {
            styles.select(point);
            root.dataset.antgoSemanticState = point;
          }),
        );
      else styles.select("static");
      return {
        update,
        snapshot: () => ({ kind: c.kind, style: styles.snapshot() }),
        restore: (saved) => {
          if (!isRecord(saved) || saved.kind !== "col") throw Error("grid: invalid Col snapshot");
          styles.restore(saved.style);
          styles.select(styles.point());
        },
      };
    }
    if (styles) {
      if (!c.row) throw Error("grid: missing Row style context");
      styles.select(c.row.point);
      root.dataset.antgoSemanticState = c.row.point;
    }
    // Explicit mounts can reuse markup rendered before a theme change.
    let queries = screenQueries(
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token,
    );
    let unsubscribe: (() => void) | undefined;
    owner.cleanup(() => unsubscribe?.());
    const producer = c.kind === "row" ? rowProducer(root, context.themes) : undefined;
    if (producer) owner.cleanup(producer.dispose);
    let current: Record<string, boolean> | undefined;
    let published: Record<string, boolean> | undefined;
    let queued = false;
    let mounting = true;
    const publish = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (owner.signal.aborted || !root.isConnected || !current || equalJSON(current, published))
          return;
        const value = { ...current };
        published = value;
        try {
          if (c.binding) context.models.write(c.binding, value);
          if (c.onChange) context.events.emit(root, "grid.breakpoint", c.onChange, value);
        } catch (error) {
          context.report(error);
        }
      });
    };
    const present = () => {
      if (!current || !styles) throw Error("grid: missing Row presentation");
      const point = screenPoint(current),
        state = c.semantics.find((s) => s.key === point);
      if (!state) throw Error("grid: missing selected state");
      styles.select(point);
      publishClass(state.classNames.root);
      root.dataset.antgoSemanticState = point;
      producer?.set(point);
    };
    const select = (screens: Record<string, boolean>) => {
      current = screens;
      if (c.kind === "observer") publish();
      else if (!mounting) present();
    };
    const subscribe = () => {
      unsubscribe?.();
      unsubscribe = undefined;
      unsubscribe = observeScreens(context.themes, queries, select);
    };
    const update = () => {
      if (!styles) return;
      const state = c.semantics.find((entry) => entry.key === styles.point());
      if (!state) throw Error("grid: missing current Row class");
      publishClass(state.classNames.root);
    };
    if (styles) document.addEventListener("antgo:theme-change", update, { signal: owner.signal });
    subscribe();
    return {
      afterMount: () => {
        if (!mounting) return;
        mounting = false;
        if (c.kind === "row") present();
      },
      update,
      snapshot: () => ({
        kind: c.kind,
        queries,
        previous: published ?? null,
        style: styles?.snapshot() ?? null,
      }),
      restore: (saved) => {
        if (!isRecord(saved) || saved.kind !== c.kind || !isRecord(saved.queries))
          throw Error("grid: invalid observer snapshot");
        const restored: Record<string, string> = {};
        for (const [name, value] of Object.entries(saved.queries)) {
          if (typeof value !== "string") throw Error("grid: invalid saved query");
          restored[name] = value;
        }
        validateQueries(restored);
        queries = restored;
        if (styles) styles.restore(saved.style);
        else if (saved.style !== null) throw Error("grid: invalid observer style snapshot");
        const previous = saved.previous;
        if (previous !== null) {
          if (
            !isRecord(previous) ||
            Object.entries(previous).some(
              ([p, value]) => !points.includes(p) || typeof value !== "boolean",
            )
          )
            throw Error("grid: invalid saved screens");
          published = previous as Record<string, boolean>;
        }
        subscribe();
      },
    };
  });
