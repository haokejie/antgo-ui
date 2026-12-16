import { parseThemeTokenConsumer, type ThemeTokenConsumer } from "../generated/protocol";
import { cssMetadata } from "../generated/theme-css";
import { equalJSON } from "../shared/json";
import { logicalContains, walkLogical } from "../shared/logical-tree";
import type { ThemeGraph } from "../theme/scopes";
import type { ComponentContext } from "./lifecycle";

const prefix = "antgo-token-consumer ";
type Entry = { declaration: ThemeTokenConsumer };

// The registry tracks real style-hook consumers, including transparent content.
// Facts live in the current ThemeGraph, and once/publication belongs to Events.
export class TokenConsumers {
  private readonly entries = new Map<Node, Entry>();
  constructor(private readonly context: ComponentContext) {
    if (context.themes.development)
      document.addEventListener("antgo:theme-change", (event) => {
        try {
          if (
            !(event instanceof CustomEvent) ||
            !Array.isArray(event.detail?.scopes) ||
            event.detail.scopes.some((id: unknown) => typeof id !== "string")
          )
            throw Error("theme: invalid change notification");
          const changed = new Set(event.detail.scopes);
          for (const [node, entry] of this.entries)
            if (changed.has(entry.declaration.theme)) this.publish(node, entry);
        } catch (error) {
          context.report(error);
        }
      });
  }
  private read(node: Node): ThemeTokenConsumer | undefined {
    let declaration: ThemeTokenConsumer;
    if (node instanceof Comment) {
      if (!node.data.startsWith(prefix)) return undefined;
      declaration = parseThemeTokenConsumer(JSON.parse(node.data.slice(prefix.length)));
    } else if (node instanceof HTMLElement && node.hasAttribute("data-antgo-token-consumer")) {
      declaration = parseThemeTokenConsumer({
        component: node.dataset.antgoTokenConsumer,
        theme: node.dataset.antgoTheme,
      });
      if (node.dataset.antgoComponent !== declaration.component.toLowerCase())
        throw Error("theme: token consumer component mismatch");
    } else return undefined;
    if (!Object.hasOwn(cssMetadata.components, declaration.component) || !declaration.theme)
      throw Error("theme: invalid token consumer declaration");
    return declaration;
  }
  order(tree: Node): Node[] {
    const result: Node[] = [];
    const visit = (node: Node) => {
      if (
        (node instanceof HTMLElement &&
          (node.hasAttribute("data-antgo-component") ||
            node.hasAttribute("data-antgo-token-consumer"))) ||
        (node instanceof Comment && node.data.startsWith(prefix))
      )
        result.push(node);
    };
    for (const node of walkLogical(tree)) visit(node);
    return result;
  }
  validate(tree: Node, graph: ThemeGraph): void {
    if (!this.context.themes.development) return;
    for (const node of this.order(tree)) {
      const d = this.read(node);
      if (d) graph.require(d.theme);
    }
  }
  attach(node: Node): boolean {
    if (!this.context.themes.development) return false;
    const declaration = this.read(node);
    if (!declaration) return false;
    this.context.themes.graph.require(declaration.theme);
    const old = this.entries.get(node);
    if (old) {
      if (!equalJSON(old.declaration, declaration))
        throw Error("theme: consumer changed without remount");
      return false;
    }
    const entry = { declaration };
    this.entries.set(node, entry);
    this.publish(node, entry);
    return true;
  }
  private publish(node: Node, entry: Entry): void {
    const record = this.context.themes.graph.require(entry.declaration.theme);
    const messages = record.result.tokenWarnings?.[entry.declaration.component] ?? [];
    this.context.events.devWarning(
      node,
      messages.map((message) => ({ component: "theme", kind: "token", strict: true, message })),
      () => this.entries.get(node) === entry,
    );
  }
  remove(tree: Node, retained?: ReadonlySet<Node>): void {
    for (const node of this.entries.keys())
      if (!retained?.has(node) && (node === tree || logicalContains(tree, node)))
        this.entries.delete(node);
  }
  removeNodes(nodes: readonly Node[]): void {
    for (const node of nodes) this.entries.delete(node);
  }
  cleanupRemoved(): void {
    for (const node of this.entries.keys()) if (!node.isConnected) this.entries.delete(node);
  }
}
