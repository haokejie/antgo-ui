import {
  type Command,
  type ConfigResolved,
  type ConfigSpec,
  type JSONValue,
  type LayoutContext,
  type PageConfig,
  parseThemeChange,
  parseThemeResolved,
  parseTokenChange,
  type ThemeContext,
  type ThemeDefinition,
  type ThemeScope,
  type ThemeSpec,
  type WaveConfig,
} from "../generated/protocol";
import { cssMetadata } from "../generated/theme-css";
import { currentAppContext } from "../shared/app-context";
import { readLayout } from "../shared/compact";
import { configuration, resolveConfiguration } from "../shared/configuration";
import { equalJSON } from "../shared/json";
import { logicalContains, queryLogical } from "../shared/logical-tree";
import { validateBreakpoints } from "../shared/responsive";
import { ownMutableStyle, replayOrderedStyle } from "../shared/semantic-styles";
import { validateWave } from "../shared/wave-config";
import { ThemeComputer } from "./computer";
import { ROOT_SCOPE, serialize, styleID, validID } from "./css";
import { paintEmptyGraphic } from "./graphics";
import { merge, type Resolved, validateResolved, validateToken } from "./index";
import { type Namespace, namespace, variable } from "./namespace";

type ScopeRecord = {
  namespace: Namespace;
  definition: ThemeDefinition;
  result: Resolved;
  settings: ConfigResolved;
  revision: number;
};
export type ThemeAddition = { scope: ThemeScope; parent: string; owners: Set<string> };
export class ThemeGraph {
  constructor(
    readonly computer: ThemeComputer,
    readonly records = new Map<string, ScopeRecord>(),
    readonly epochs = new Map<string, number>(),
  ) {}
  require(id: string): ScopeRecord {
    const record = this.records.get(id);
    if (!record) throw new Error(`theme: unknown scope ${id}`);
    return record;
  }
  copy(): ThemeGraph {
    return new ThemeGraph(this.computer, new Map(this.records), new Map(this.epochs));
  }
  static initial(scopes: ThemeScope[], computer: ThemeComputer): ThemeGraph {
    const graph = new ThemeGraph(computer);
    const pending = new Map<string, ThemeScope>();
    for (const scope of scopes) {
      if (pending.has(scope.definition.id)) throw new Error("theme: duplicate scope");
      pending.set(scope.definition.id, scope);
    }
    const active = new Set<string>();
    const visit = (id: string, depth = 0): void => {
      if (graph.records.has(id)) return;
      if (depth > 64 || active.has(id)) throw new Error("theme: cyclic/deep scope graph");
      const scope = pending.get(id);
      if (!scope) throw new Error(`theme: missing scope ${id}`);
      graph.definition(scope.definition);
      active.add(id);
      if (scope.definition.parent) visit(scope.definition.parent, depth + 1);
      const result = parseThemeResolved(scope.result);
      validateResolved(result, computer.registered);
      const parent = scope.definition.parent ? graph.require(scope.definition.parent) : undefined;
      const expected = merge(parent?.result.effective, scope.definition.spec);
      if (!equalJSON(expected, merge(undefined, result.effective)))
        throw new Error("theme: SSR inheritance mismatch");
      const settings = resolveConfiguration(
        scope.definition.config,
        parent?.settings,
        computer.semantics,
        computer.contents,
      );
      graph.records.set(id, {
        namespace: namespace(scope.definition, settings, parent?.namespace),
        definition: scope.definition,
        result,
        settings,
        revision: 1,
      });
      computer.remember(result);
      graph.epochs.set(id, 1);
      active.delete(id);
    };
    for (const id of pending.keys()) visit(id);
    graph.require(ROOT_SCOPE);
    return graph;
  }
  private definition(definition: ThemeDefinition): void {
    if (
      !validID(definition.id) ||
      (definition.id === ROOT_SCOPE && (definition.parent !== "" || definition.owner !== "")) ||
      (definition.id !== ROOT_SCOPE && !definition.parent)
    )
      throw new Error("theme: invalid scope definition");
    this.computer.spec(definition.spec);
    if (!definition.explicitTheme && definition.spec.cssVar !== undefined)
      throw Error("theme: cssVar requires an explicit theme definition");
    configuration(definition.config, this.computer.semantics, this.computer.contents);
  }
  descendants(id: string, parent: string): boolean {
    let current = id;
    const seen = new Set<string>();
    while (current) {
      if (current === parent) return true;
      if (seen.has(current)) throw new Error("theme: scope cycle");
      seen.add(current);
      current = this.require(current).definition.parent;
    }
    return false;
  }
  additions(
    removed: Set<string>,
    additions: ThemeAddition[],
    answers: Resolved[] = [],
  ): ThemeGraph {
    if (
      additions.length === 0 &&
      ![...this.records.values()].some((record) => removed.has(record.definition.owner))
    )
      return this;
    const next = this.copy();
    for (const [id, record] of next.records)
      if (removed.has(record.definition.owner)) {
        next.records.delete(id);
        next.epochs.set(id, record.revision + 1);
      }
    const pending = new Map<string, ThemeAddition>();
    for (const addition of additions) {
      const id = addition.scope.definition.id;
      if (next.records.has(id) || pending.has(id))
        throw new Error("theme: fragment scope conflicts with live scope");
      pending.set(id, addition);
    }
    const active = new Set<string>();
    const visit = (id: string, depth = 0): void => {
      if (next.records.has(id)) return;
      const addition = pending.get(id);
      if (!addition || active.has(id) || depth > 64)
        throw new Error("theme: missing/cyclic fragment parent");
      const definition = addition.scope.definition;
      next.definition(definition);
      if (!addition.owners.has(definition.owner))
        throw new Error("theme: fragment scope owner outside Region");
      const received = parseThemeResolved(addition.scope.result);
      validateResolved(received, this.computer.registered);
      this.computer.remember(received);
      active.add(id);
      visit(definition.parent, depth + 1);
      if (!next.descendants(definition.parent, addition.parent))
        throw new Error("theme: fragment escaped its inherited scope");
      const result = this.computer.resolve(
        definition.spec,
        next.require(definition.parent).result,
        received,
        answers,
      );
      const revision = (next.epochs.get(id) ?? 0) + 1;
      next.epochs.set(id, revision);
      const settings = resolveConfiguration(
        definition.config,
        next.require(definition.parent).settings,
        this.computer.semantics,
        this.computer.contents,
      );
      next.records.set(id, {
        namespace: namespace(definition, settings, next.require(definition.parent).namespace),
        definition,
        result,
        settings,
        revision,
      });
      active.delete(id);
    };
    for (const id of pending.keys()) visit(id);
    for (const record of next.records.values())
      if (record.definition.parent) next.require(record.definition.parent);
    return next;
  }
  wave(id: string, wave: WaveConfig): ThemeGraph {
    validateWave(wave);
    return this.configure(id, {
      ...this.require(id).definition.config,
      wave: structuredClone(wave),
    });
  }
  configure(id: string, config: ConfigSpec): ThemeGraph {
    this.require(id);
    configuration(config, this.computer.semantics, this.computer.contents);
    const next = this.copy();
    const done = new Set<string>();
    const visit = (key: string): void => {
      if (done.has(key)) return;
      const previous = this.require(key);
      if (previous.definition.parent) visit(previous.definition.parent);
      if (key === id || this.descendants(key, id)) {
        const definition =
          key === id
            ? {
                ...previous.definition,
                config: structuredClone(config),
              }
            : previous.definition;
        const settings = resolveConfiguration(
          definition.config,
          definition.parent ? next.require(definition.parent).settings : undefined,
          this.computer.semantics,
          this.computer.contents,
        );
        if (
          !equalJSON(settings, previous.settings) ||
          !equalJSON(definition, previous.definition)
        ) {
          const revision = (next.epochs.get(key) ?? 0) + 1;
          next.epochs.set(key, revision);
          next.records.set(key, { ...previous, definition, settings, revision });
        }
      }
      done.add(key);
    };
    for (const key of next.records.keys()) visit(key);
    return next;
  }

  change(id: string, spec: ThemeSpec, answers: Resolved[] = []): ThemeGraph {
    this.require(id);
    this.computer.spec(spec);
    const next = this.copy();
    const done = new Set<string>();
    const visit = (key: string): void => {
      if (done.has(key)) return;
      const previous = this.require(key);
      if (previous.definition.parent) visit(previous.definition.parent);
      const affected = key === id || this.descendants(key, id);
      if (affected) {
        const definition =
          key === id
            ? { ...previous.definition, spec: structuredClone(spec), explicitTheme: true }
            : previous.definition;
        const parent = definition.parent ? next.require(definition.parent).result : undefined;
        const result = this.computer.resolve(definition.spec, parent, previous.result, answers);
        const style = namespace(
          definition,
          previous.settings,
          definition.parent ? next.require(definition.parent).namespace : undefined,
        );
        if (
          !equalJSON(result, previous.result) ||
          !equalJSON(definition, previous.definition) ||
          !equalJSON(style, previous.namespace)
        ) {
          const revision = (next.epochs.get(key) ?? 0) + 1;
          next.epochs.set(key, revision);
          next.records.set(key, {
            definition,
            result,
            settings: previous.settings,
            namespace: style,
            revision,
          });
        }
      }
      done.add(key);
    };
    for (const key of next.records.keys()) visit(key);
    return next;
  }
}

export type PreparedThemes = {
  graph: ThemeGraph;
  resources: Set<string>;
  css: Map<string, string>;
};
export type ThemeSnapshot = PreparedThemes & {
  nodes: Map<string, HTMLStyleElement>;
  order: ChildNode[];
};
function themeChanges(previous: ThemeGraph, current: ThemeGraph) {
  const changed = new Set<string>();
  for (const [id, record] of previous.records)
    if (current.records.get(id)?.revision !== record.revision) changed.add(id);
  for (const id of current.records.keys()) if (!previous.records.has(id)) changed.add(id);
  const keys = new Set<string>();
  for (const id of changed) {
    const old = previous.records.get(id);
    const next = current.records.get(id);
    if (old) keys.add(old.namespace.key);
    if (next) keys.add(next.namespace.key);
  }
  const affected = new Set(changed);
  for (const [id, record] of current.records) if (keys.has(record.namespace.key)) affected.add(id);
  return { changed, affected };
}

export class Themes {
  readonly development: boolean;
  readonly computer: ThemeComputer;
  graph: ThemeGraph;
  resources: Set<string>;
  private nodes = new Map<string, HTMLStyleElement>();
  private css = new Map<string, string>();
  private readonly nonce: string;
  private initialized = false;
  // Registered presentation surfaces may outlive their requested CSS-variable
  // table. Keep the captured namespace, and expose genuinely unbound variables.
  private readonly surfaces = new Map<HTMLElement, { publish: (graph: ThemeGraph) => void }>();
  private readonly componentVariables = new Map<
    HTMLElement,
    Map<string, { component: string; prefix: string }>
  >();
  // Keep the public event's revision list exact. CSS-variable namespaces can
  // also be shared by otherwise independent providers.
  private readonly affected = new WeakMap<Event, ReadonlySet<string>>();
  observe(root: HTMLElement, update: () => void, options: AddEventListenerOptions): () => void {
    const onChange = (event: Event) => {
      if (this.affected.get(event)?.has(root.dataset.antgoTheme ?? "")) update();
    };
    document.addEventListener("antgo:theme-change", onChange, options);
    return () => document.removeEventListener("antgo:theme-change", onChange);
  }
  private refreshSurfaces(): void {
    for (const surface of this.surfaces.values()) surface.publish(this.graph);
  }
  registerComponentVariables(root: HTMLElement, component: string, prefix: string): () => void {
    const domains =
      this.componentVariables.get(root) ?? new Map<string, { component: string; prefix: string }>();
    if (domains.has(component)) throw Error("theme: duplicate component variables");
    if (!cssMetadata.components[component]) throw Error(`theme: unknown component ${component}`);
    const registration = { component, prefix };
    domains.set(component, registration);
    this.componentVariables.set(root, domains);
    const release = () => {
      if (this.componentVariables.get(root) !== domains || domains.get(component) !== registration)
        return false;
      domains.delete(component);
      if (!domains.size) this.componentVariables.delete(root);
      return true;
    };
    try {
      this.refreshSurfaces();
    } catch (error) {
      release();
      try {
        this.refreshSurfaces();
      } catch (restore) {
        throw new AggregateError([error, restore], "theme: component variables restoration failed");
      }
      throw error;
    }
    return () => {
      if (release()) this.refreshSurfaces();
    };
  }
  captureSurface(
    owner: HTMLElement,
    node: HTMLElement,
    theme: string,
    captured: Namespace,
    component: string,
    componentPrefix: string,
    selector: string,
    identity: string,
  ): () => void {
    if (this.surfaces.has(node)) throw Error("theme: duplicate captured surface");
    const metadata = cssMetadata.components[component];
    if (!metadata) throw Error(`theme: unknown captured component ${component}`);
    const { prefix, key } = captured;
    const names = (variables: typeof cssMetadata.global) => {
      const names = new Set(variables.map((v) => v.css));
      for (const v of variables) names.add(variable(prefix, v.css.slice("--ant-".length)));
      return [...names];
    };
    const globalNames = names(cssMetadata.global),
      componentNames = names(metadata.variables);
    const style = ownMutableStyle(owner, `captured-theme-${identity}`, "/* captured theme */");
    const surface = {
      publish: (graph: ThemeGraph) => {
        const matches = (namespace: Namespace) =>
          namespace.key === key && namespace.prefix === prefix;
        const available = [...graph.records.values()].some((r) => matches(r.namespace));
        const registered = [...this.componentVariables].some(([root, domains]) =>
          [...domains.values()].some((registration) => {
            const record = graph.records.get(root.dataset.antgoTheme ?? "");
            return (
              registration.component === component &&
              registration.prefix === componentPrefix &&
              !!record &&
              matches(record.namespace)
            );
          }),
        );
        let unbound = [...globalNames, ...componentNames];
        if (available) unbound = registered ? [] : componentNames;
        // Keep Provider globals in the real CSS cascade while its component
        // hook's variable overrides are unregistered.
        node.toggleAttribute("data-antgo-theme-unregistered", !registered);
        style.write(
          !unbound.length
            ? "/* captured theme */"
            : `${selector}{${unbound.map((name) => `${CSS.escape(name)}:initial;`).join("")}}`,
        );
        node.dataset.antgoTheme = theme;
        node.dataset.antgoCssVar = key;
      },
    };
    this.surfaces.set(node, surface);
    try {
      surface.publish(this.graph);
    } catch (error) {
      this.surfaces.delete(node);
      node.removeAttribute("data-antgo-theme-unregistered");
      style.dispose();
      throw error;
    }
    return () => {
      if (this.surfaces.get(node) === surface) {
        this.surfaces.delete(node);
        node.removeAttribute("data-antgo-theme-unregistered");
      }
      style.dispose();
    };
  }
  constructor(
    config: PageConfig,
    private readonly changeNative: (run: () => void, scopes?: ReadonlySet<string>) => void,
  ) {
    this.development = config.development ?? false;
    const node = document.getElementById("antgo-config");
    if (!(node instanceof HTMLScriptElement)) throw new Error("theme: missing nonce context");
    this.nonce = node.nonce ?? "";
    this.computer = new ThemeComputer(config);
    this.graph = ThemeGraph.initial(config.themes, this.computer);
    this.resources = new Set(config.resources);
    const expected = this.prepare(this.graph, this.resources);
    for (const node of document.querySelectorAll<HTMLStyleElement>(
      "style[data-antgo-theme-style]",
    )) {
      const id = node.dataset.antgoThemeStyle ?? "";
      if (
        this.nodes.has(id) ||
        !expected.css.has(id) ||
        node.id !== styleID(id) ||
        node.parentElement !== document.head
      )
        throw new Error("theme: invalid SSR style ownership");
      this.nodes.set(id, node);
    }
    for (const [id, css] of expected.css) {
      const node = this.nodes.get(id);
      if (!node || node.textContent !== css)
        throw new Error(`theme: missing or mismatched SSR CSS ${id}`);
      this.ready(node, css);
    }
    this.css = expected.css;
    this.initialized = true;
  }
  prepare(
    graph: ThemeGraph,
    resources: ReadonlySet<string>,
    removed: readonly ParentNode[] = [],
  ): PreparedThemes {
    for (const node of document.querySelectorAll<HTMLElement>(
      '[data-antgo-grid-observer="true"]',
    )) {
      if (removed.some((tree) => tree === node || logicalContains(tree, node))) continue;
      const record = graph.records.get(node.dataset.antgoTheme ?? "");
      if (record) validateBreakpoints(record.result.token);
    }
    if (
      graph === this.graph &&
      this.css.size === graph.records.size &&
      resources.size === this.resources.size &&
      [...resources].every((id) => this.resources.has(id))
    )
      return { graph, resources: new Set(resources), css: new Map(this.css) };
    const css = new Map<string, string>();
    for (const [id, record] of graph.records) {
      css.set(id, serialize(id, record.result, resources, record.namespace));
      const existing = document.getElementById(styleID(id));
      if (
        existing &&
        existing !== this.nodes.get(id) &&
        (this.initialized ||
          !(existing instanceof HTMLStyleElement) ||
          existing.dataset.antgoThemeStyle !== id)
      )
        throw new Error("theme: style ID conflicts with DOM");
    }
    return { graph, resources: new Set(resources), css };
  }
  private ready(node: HTMLStyleElement, css: string): void {
    const expected = new CSSStyleSheet();
    expected.replaceSync(css);
    if (
      !node.sheet ||
      expected.cssRules.length === 0 ||
      node.sheet.cssRules.length !== expected.cssRules.length
    )
      throw new Error("theme: stylesheet is not ready (check CSP nonce)");
  }
  snapshot(): ThemeSnapshot {
    return {
      ...this.prepare(this.graph, this.resources),
      nodes: new Map(this.nodes),
      order: this.styleOrder(),
    };
  }
  install(plan: PreparedThemes): void {
    const sameResources =
      plan.resources.size === this.resources.size &&
      [...plan.resources].every((id) => this.resources.has(id));
    if (plan.graph === this.graph && sameResources) return;
    // Installing a new stylesheet can also affect components outside a changed scope.
    const scopes = sameResources ? themeChanges(this.graph, plan.graph).affected : undefined;
    const before = this.snapshot();
    try {
      this.changeNative(() => {
        const nodes = new Map<string, HTMLStyleElement>();
        for (const [id, css] of plan.css) {
          const node = this.nodes.get(id) ?? document.createElement("style");
          node.id = styleID(id);
          node.dataset.antgoThemeStyle = id;
          if (this.nonce) node.nonce = this.nonce;
          const changed = this.css.get(id) !== css;
          if (changed || node.textContent !== css) node.textContent = css;
          if (!node.isConnected || changed) document.head.append(node);
          nodes.set(id, node);
          this.ready(node, css);
        }
        for (const [id, node] of this.nodes) if (!nodes.has(id)) node.remove();
        this.nodes = nodes;
        this.graph = plan.graph;
        this.apply(document, true);
        this.resources = plan.resources;
        this.css = new Map(plan.css);
      }, scopes);
    } catch (error) {
      try {
        this.restore(before);
      } catch (rollback) {
        throw new AggregateError([error, rollback], "theme: style commit and rollback failed");
      }
      throw error;
    }
  }
  restore(snapshot: ThemeSnapshot): void {
    this.changeNative(() => {
      for (const [id, node] of this.nodes) if (!snapshot.nodes.has(id)) node.remove();
      for (const [id, node] of snapshot.nodes) {
        const css = snapshot.css.get(id);
        if (css === undefined) throw new Error("theme: missing rollback CSS");
        node.textContent = css;
        if (!node.isConnected) document.head.append(node);
        this.ready(node, css);
      }
      for (const node of document.querySelectorAll<HTMLStyleElement>(
        "style[data-antgo-theme-style]",
      ))
        if (!snapshot.nodes.has(node.dataset.antgoThemeStyle ?? "")) node.remove();
      this.nodes = new Map(snapshot.nodes);
      this.restoreStyleOrder(snapshot.order);
      this.graph = snapshot.graph;
      this.resources = new Set(snapshot.resources);
      this.css = new Map(snapshot.css);
      this.apply(document, true);
    });
  }
  styleOrder(): ChildNode[] {
    return [...document.head.childNodes];
  }
  restoreStyleOrder(order: readonly ChildNode[]): void {
    const owned = new Set<Node>(this.nodes.values());
    let anchor: ChildNode | null = null;
    for (const original of [...order].reverse()) {
      const shared =
        original instanceof HTMLStyleElement && original.dataset.antgoSharedStyle === original.id;
      const component =
        original instanceof HTMLStyleElement ? original.dataset.antgoComponentStyle : undefined;
      const current =
        shared || component ? document.getElementById((original as HTMLElement).id) : original;
      if (!current) continue;
      const managed =
        owned.has(current) ||
        (shared &&
          current instanceof HTMLStyleElement &&
          current.dataset.antgoSharedStyle === current.id) ||
        (component &&
          current instanceof HTMLStyleElement &&
          current.dataset.antgoComponentStyle === component);
      if (managed && (current.parentNode !== document.head || current.nextSibling !== anchor)) {
        document.head.insertBefore(current, anchor);
        if (current instanceof HTMLStyleElement) replayOrderedStyle(current);
      }
      if (current.parentNode === document.head) anchor = current;
    }
  }
  componentClass(root: HTMLElement, name: string, enabled: boolean): void {
    const original = root.dataset.antgoCssVarUser ?? "";
    const classes = new Set(original.split(/[\t\n\f\r ]+/));
    const callers = new Set((root.dataset.antgoCssVarCaller ?? "").split(/[\t\n\f\r ]+/));
    const wanted = enabled || callers.has(name);
    let next = original;
    if (wanted && !classes.has(name))
      next += `${next && !/[\t\n\f\r ]$/.test(next) ? " " : ""}${name}`;
    else if (!wanted && classes.has(name))
      // A remount may temporarily remove a state class before snapshot restore.
      // Preserve separators so restoring it does not normalize caller metadata.
      next = next
        .split(/([\t\n\f\r ]+)/)
        .filter((token) => token !== name)
        .join("");
    if (next !== original || root.dataset.antgoCssVarUser === undefined)
      root.dataset.antgoCssVarUser = next;
    root.classList.toggle(name, wanted || root.dataset.antgoCssVar === name);
  }
  apply(tree: ParentNode, transitional = false): void {
    const nodes = queryLogical<HTMLElement>(tree, "[data-antgo-theme]");
    if (tree instanceof HTMLElement && tree.hasAttribute("data-antgo-theme")) nodes.unshift(tree);
    for (const node of nodes) {
      const surface = this.surfaces.get(node);
      if (surface) {
        surface.publish(this.graph);
        continue;
      }
      const record = this.graph.records.get(node.dataset.antgoTheme ?? "");
      if (!record && transitional) continue;
      if (!record) throw Error("theme: unknown scope during class publication");
      if (node instanceof SVGSVGElement && node.hasAttribute("data-antgo-empty-graphic"))
        paintEmptyGraphic(node, record.result.token);
      const key = record.namespace.key;
      const old = node.dataset.antgoCssVar;
      const userClasses = new Set(
        (node.dataset.antgoCssVarUser ?? [...node.classList].join(" ")).split(/[\t\n\f\r ]+/),
      );
      node.dataset.antgoCssVarUser ??= [...userClasses].join(" ");
      const nativeElement =
        node.hasAttribute("data-antgo-theme-context-only") ||
        ["element", "affix", "watermark"].includes(node.dataset.antgoComponent ?? "") ||
        (node.dataset.antgoComponent === "anchor" && node.dataset.antgoAnchorKind === "link");
      if (old && (old !== key || nativeElement) && !userClasses.has(old))
        node.classList.remove(old);
      if (nativeElement) {
        // Context carriers and components without a style hook keep the scope
        // marker without publishing a CSS variable class on their outer node.
        delete node.dataset.antgoCssVar;
        continue;
      }
      if (!node.classList.contains(key)) node.classList.add(key);
      if (old !== key) node.dataset.antgoCssVar = key;
    }
  }
  publish(previous: ThemeGraph): void {
    this.apply(document);
    const { changed, affected } = themeChanges(previous, this.graph);
    if (!changed.size) return;
    const event = new CustomEvent("antgo:theme-change", { detail: { scopes: [...changed] } });
    this.affected.set(event, affected);
    document.dispatchEvent(event);
  }
  validate(tree: ParentNode, graph = this.graph): void {
    const nodes = queryLogical<HTMLElement>(tree, "[data-antgo-theme]");
    if (tree instanceof HTMLElement && tree.hasAttribute("data-antgo-theme")) nodes.unshift(tree);
    for (const node of nodes) {
      if (this.surfaces.has(node)) continue;
      const record = graph.require(node.dataset.antgoTheme ?? "");
      if (node.dataset.antgoGridObserver === "true") validateBreakpoints(record.result.token);
    }
  }
  versions(): Map<string, number> {
    return new Map([...this.graph.records].map(([id, record]) => [id, record.revision]));
  }
  context(root: HTMLElement, regions: string[]): ThemeContext {
    const scopes: ThemeDefinition[] = [];
    const seen = new Set<string>();
    const revisions: Record<string, number> = Object.create(null);
    const visit = (id: string): void => {
      if (seen.has(id)) return;
      const record = this.graph.require(id);
      if (record.definition.parent) visit(record.definition.parent);
      seen.add(id);
      scopes.push(record.definition);
      revisions[id] = record.revision;
    };
    const origin = root.dataset.antgoTheme ?? "";
    visit(origin);
    const contexts: Record<string, string> = Object.create(null);
    const layouts: Record<string, LayoutContext> = Object.create(null);
    let originLayout = root.hasAttribute("data-antgo-layout") ? readLayout(root, true) : undefined;
    const app = currentAppContext(root);
    if (!originLayout && app) originLayout = { app, tooltipUnique: "" };
    if (originLayout?.tooltipProvider) visit(originLayout.tooltipProvider.theme);
    for (const id of regions) {
      const node = document.getElementById(id);
      const theme = node?.dataset.antgoTheme;
      if (!theme) throw new Error("theme: Region context missing");
      visit(theme);
      contexts[id] = theme;
      if (!(node instanceof HTMLElement)) throw Error("layout: missing Region root");
      layouts[id] = readLayout(node, true);
      const provider = layouts[id]?.tooltipProvider;
      if (provider) visit(provider.theme);
    }
    return {
      scopes,
      regions: contexts,
      layouts,
      revisions,
      origin,
      registry: this.computer.stamp,
      ...(originLayout ? { originLayout } : {}),
    };
  }
  command(
    graph: ThemeGraph,
    command: Command,
    getModel: (name: string) => JSONValue,
    versions?: Map<string, number>,
    answers: Resolved[] = [],
  ): ThemeGraph {
    if (command.type === "theme.apply") {
      const change = parseThemeChange(command.data);
      this.computer.spec(change.spec);
      validateResolved(change.result, this.computer.registered);
      if (
        change.spec.inherit !== false ||
        !equalJSON(merge(undefined, change.spec), merge(undefined, change.result.effective))
      )
        throw new Error("theme: precomputed snapshot configuration mismatch");
      if (
        versions?.has(command.target) &&
        versions.get(command.target) !== this.graph.records.get(command.target)?.revision
      )
        return graph;
      return graph.change(command.target, change.spec, [change.result, ...answers]);
    }
    if (command.type === "theme.set") {
      const spec = this.computer.spec(command.data);
      if (
        versions?.has(command.target) &&
        versions.get(command.target) !== this.graph.records.get(command.target)?.revision
      )
        return graph;
      return graph.change(command.target, spec, answers);
    }
    if (command.type !== "theme.token") throw new Error("theme: unknown command");
    const change = parseTokenChange(command.data);
    if (Object.hasOwn(change, "value") === Object.hasOwn(change, "model"))
      throw new Error("theme: token change requires one value or model");
    const value = change.model === undefined ? change.value : getModel(change.model);
    const component = change.component ?? "";
    if (change.component !== undefined && component === "")
      throw new Error("theme: empty component name");
    validateToken({ [change.name]: value }, component);
    if (
      versions?.has(command.target) &&
      versions.get(command.target) !== this.graph.records.get(command.target)?.revision
    )
      return graph;
    const record = graph.require(command.target);
    const spec = structuredClone(record.definition.spec);
    if (component) {
      const components = { ...spec.components };
      const settings = components[component] ?? {};
      components[component] = {
        ...settings,
        token: { ...settings.token, [change.name]: value as JSONValue },
      };
      spec.components = components;
    } else spec.token = { ...spec.token, [change.name]: value as JSONValue };
    this.computer.spec(spec);
    return graph.change(command.target, spec, answers);
  }
  lifetime(id: string): HTMLStyleElement | undefined {
    return this.nodes.get(id);
  }
}
