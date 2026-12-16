import { parseDescriptionsConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import {
  observeScreens,
  pointKeys,
  screenPoint,
  screenQueries,
  validateBreakpoints,
  validateQueries,
} from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/descriptionsstyles/rules.json";

const profileKeys = pointKeys;
function read(root: HTMLElement) {
  const prefix = componentPrefix(root);
  if (!(root instanceof HTMLDivElement) || root.dataset.antgoSemanticOwner !== root.id)
    throw Error("descriptions: invalid root");
  const config = parseDescriptionsConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  validateDOMEvents(config.events);
  validateQueries(config.queries);
  const profiles = new Map(config.profiles.map((p) => [p.key, p]));
  if (profiles.size !== profileKeys.length || profileKeys.some((key) => !profiles.has(key)))
    throw Error("descriptions: incomplete profiles");
  const initial = profiles.get("ssr");
  if (!initial) throw Error("descriptions: missing SSR profile");
  const count = initial.rows.reduce((n, row) => n + row.items.length, 0);
  for (const profile of profiles.values()) {
    const indices = profile.rows.flatMap((row) => {
      if (!row.items.length) throw Error("descriptions: empty row");
      return row.items.map((item) => item.index);
    });
    if (
      !Number.isFinite(profile.column) ||
      indices.length !== count ||
      indices.some((index, i) => index !== i) ||
      profile.rows.some((row) => row.items.some((item) => !Number.isFinite(item.span)))
    )
      throw Error("descriptions: invalid row profile");
  }
  const parts = ["root", "header", "title", "extra"];
  for (let i = 0; i < count; i++)
    parts.push(`item-${i}-cell`, `item-${i}-label`, `item-${i}-content`);
  const semantic = new Map(config.semantics.map((s) => [s.key, s]));
  if (semantic.size !== profileKeys.length || profileKeys.some((key) => !semantic.has(key)))
    throw Error("descriptions: incomplete semantic profiles");
  const view = [...root.children].find((node) => node.classList.contains(`${prefix}-view`));
  const body = view?.querySelector(":scope > table > tbody");
  if (!(body instanceof HTMLTableSectionElement)) throw Error("descriptions: missing table");
  const layout = root.dataset.antgoDescriptionsLayout;
  if (layout !== "horizontal" && layout !== "vertical") throw Error("descriptions: invalid layout");
  const bordered = root.dataset.antgoDescriptionsBordered;
  if (bordered !== "true" && bordered !== "false")
    throw Error("descriptions: invalid bordered state");
  const kinds = layout === "vertical" || bordered === "true" ? ["label", "content"] : ["item"];
  const cells = new Map<string, HTMLTableCellElement>();
  for (const row of body.children)
    for (const node of row.children) {
      if (!(node instanceof HTMLTableCellElement)) throw Error("descriptions: invalid cell");
      const index = Number(node.dataset.antgoDescriptionsIndex);
      const kind = node.dataset.antgoDescriptionsCell ?? "";
      const key = `${index}:${kind}`;
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= count ||
        !kinds.includes(kind) ||
        cells.has(key)
      )
        throw Error("descriptions: invalid cell identity");
      cells.set(key, node);
    }
  if (cells.size !== count * kinds.length) throw Error("descriptions: incomplete cells");
  const nodes: { node: HTMLElement; part: string; base: string }[] = [];
  for (const node of [
    root,
    ...root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part-owner]"),
  ]) {
    if (node !== root && node.dataset.antgoSemanticPartOwner !== root.id) continue;
    const part = node === root ? "root" : (node.dataset.antgoSemanticPart ?? "");
    const base = node.dataset.antgoDescriptionsBaseclass;
    if (!parts.includes(part) || base === undefined)
      throw Error("descriptions: invalid semantic target");
    nodes.push({ node, part, base });
  }
  const styles = prepareSemanticStyle(root.id, config.semantics, parts, {
    ownedParts: true,
    ownerWeight: 4,
  });
  return {
    prefix,
    config,
    profiles,
    semantic,
    styles,
    body,
    cells,
    nodes,
    layout,
    bordered: bordered === "true",
  };
}

export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const project = (
  root: HTMLElement,
  previous: unknown,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("descriptions: invalid preserved style mode");
  root.dataset.antgoDescriptionsZeroPreserved = String(previous.zeroRuntime);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root);
    owner.cleanup(c.styles.mount(root));
    mountDOMEvents(root, c.config.events, context, owner.signal);
    let hash = c.config.hashClass;
    const preserved = root.dataset.antgoDescriptionsZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("descriptions: invalid projected style mode");
    let zero =
      preserved === undefined
        ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective
            .zeroRuntime ?? false)
        : preserved === "true";
    delete root.dataset.antgoDescriptionsZeroPreserved;
    const initialPoint = root.dataset.antgoSemanticState;
    if (!initialPoint || !c.profiles.has(initialPoint))
      throw Error("descriptions: invalid mounted layout");
    let current = initialPoint;
    let layoutKey = JSON.stringify(c.profiles.get(initialPoint)?.rows);
    const apply = (key: string) => {
      const profile = c.profiles.get(key),
        state = c.semantic.get(key);
      if (!profile || !state) throw Error("descriptions: unknown profile");
      const undo = checkpointDOM(root);
      const nextLayout = JSON.stringify(profile.rows);
      try {
        if (nextLayout !== layoutKey) {
          const rows: HTMLTableRowElement[] = [];
          const cell = (index: number, kind: string, span: number) => {
            const node = c.cells.get(`${index}:${kind}`);
            if (!node) throw Error("descriptions: missing projected cell");
            node.setAttribute("colspan", String(span));
            return node;
          };
          for (const row of profile.rows) {
            const first = document.createElement("tr");
            first.className = `${c.prefix}-row`;
            if (c.layout === "vertical") {
              const second = document.createElement("tr");
              second.className = `${c.prefix}-row`;
              for (const item of row.items) {
                first.append(cell(item.index, "label", item.span));
                second.append(cell(item.index, "content", item.span));
              }
              rows.push(first, second);
            } else {
              for (const item of row.items) {
                if (c.bordered)
                  first.append(
                    cell(item.index, "label", 1),
                    cell(item.index, "content", item.span * 2 - 1),
                  );
                else first.append(cell(item.index, "item", item.span));
              }
              rows.push(first);
            }
          }
          c.body.replaceChildren(...rows);
        }
        root.dataset.antgoSemanticState = key;
        for (const { node, part, base } of c.nodes) {
          const user = [base, state.classNames[part] ?? "", node === root ? hash : ""]
            .filter(Boolean)
            .join(" ");
          node.className =
            node === root ? [root.dataset.antgoCssVar, user].filter(Boolean).join(" ") : user;
          if (node === root) root.dataset.antgoCssVarUser = user;
        }
      } catch (error) {
        undo();
        throw error;
      }
      layoutKey = nextLayout;
      current = key;
      if (profile.exceed) context.events.devWarning(root, c.config.warnings);
    };
    // The upstream useBreakpoint subscription is tied to the mounted instance.
    // Token changes update its styles, but only a remount takes new thresholds.
    let queries = screenQueries(
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token,
    );
    const observe = () =>
      observeScreens(context.themes, queries, (screens) => apply(screenPoint(screens)));
    let stopMedia = observe();
    owner.cleanup(() => stopMedia());
    const update = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      hash = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!zero)
        activateStructuralStyle(
          "descriptions",
          rules.component,
          c.prefix,
          hash,
          scope.namespace.prefix,
          context,
        );
      validateBreakpoints(scope.result.token);
      apply(current);
    };
    update();
    document.addEventListener("antgo:theme-change", update, { signal: owner.signal });
    return {
      update,
      snapshot: () => ({ zeroRuntime: zero, queries }),
      restore: (saved) => {
        if (!isRecord(saved) || typeof saved.zeroRuntime !== "boolean" || !isRecord(saved.queries))
          throw Error("descriptions: invalid snapshot");
        const previous: Record<string, string> = {};
        for (const [name, value] of Object.entries(saved.queries)) {
          if (typeof value !== "string") throw Error("descriptions: invalid saved query");
          previous[name] = value;
        }
        validateQueries(previous);
        if (Object.keys(previous).some((name) => previous[name] !== queries[name])) {
          const release = stopMedia;
          queries = previous;
          stopMedia = observe();
          release();
        }
        zero = saved.zeroRuntime;
        update();
      },
    };
  });
