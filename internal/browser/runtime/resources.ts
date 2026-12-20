import type { Asset, PageConfig, Resource } from "../generated/protocol";
import { sha256 } from "../shared/sha256";

type Style = {
  node: HTMLLinkElement;
  sha256: string;
  ready: Promise<void>;
  holders: number;
  committed: boolean;
};
export type ResourceLease = { commit: () => void; rollback: () => void };
export class Resources {
  private readonly styles = new Map<string, Style>();
  private readonly verified = new Map<string, { hash: string; ready: Promise<void> }>();
  private readonly prefix: string;
  private readonly nonce: string;
  constructor(private readonly config: PageConfig) {
    const base = new URL(`${config.assetPrefix}${config.build}/`, location.origin);
    if (
      !config.assetPrefix.startsWith("/") ||
      config.assetPrefix.startsWith("//") ||
      !config.assetPrefix.endsWith("/") ||
      base.origin !== location.origin
    )
      throw new Error("antgo: invalid asset prefix");
    this.prefix = base.href;
    this.nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce ?? "";
  }
  async initial(): Promise<void> {
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]');
    await Promise.all(
      Array.from(links, async (style) => {
        if (!style.href.startsWith(this.prefix)) return;
        try {
          if (!/^sha256-[A-Za-z0-9+/]{43}=$/.test(style.integrity))
            throw new Error("antgo: initial stylesheet integrity is missing");
          const digest = [...atob(style.integrity.slice(7))]
            .map((character) => character.charCodeAt(0).toString(16).padStart(2, "0"))
            .join("");
          const bytes = await this.fetchChecked({ url: style.href, sha256: digest });
          const expected = new CSSStyleSheet();
          expected.replaceSync(new TextDecoder().decode(bytes));
          if (!style.sheet || style.sheet.cssRules.length !== expected.cssRules.length)
            throw new Error("antgo: initial stylesheet rules are missing");
        } catch (cause) {
          throw new Error("antgo: initial stylesheet failed to load", { cause });
        }
      }),
    );
  }
  private url(asset: Asset): string {
    const url = new URL(asset.url, location.origin);
    if (
      url.origin !== location.origin ||
      !url.href.startsWith(this.prefix) ||
      url.search ||
      url.hash ||
      !/^[a-f0-9]{64}$/.test(asset.sha256) ||
      !/^[\w.-]+$/.test(url.href.slice(this.prefix.length))
    )
      throw new Error("antgo: invalid resource URL or fingerprint");
    return url.href;
  }
  private async fetchChecked(asset: Asset): Promise<Uint8Array> {
    const response = await fetch(this.url(asset), { cache: "force-cache" });
    if (!response.ok) throw new Error(`antgo: resource request failed (${response.status})`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (sha256(bytes) !== asset.sha256) throw new Error("antgo: resource checksum mismatch");
    return bytes;
  }
  private verify(asset: Asset): Promise<void> {
    const url = this.url(asset);
    const known = this.verified.get(url);
    if (known) {
      if (known.hash !== asset.sha256) throw new Error("antgo: conflicting resource fingerprints");
      return known.ready;
    }
    // Keep the verification result, not another copy of each loaded script.
    const ready = this.fetchChecked(asset).then(() => undefined);
    this.verified.set(url, { hash: asset.sha256, ready });
    ready.catch(() => this.verified.delete(url));
    return ready;
  }
  async prepare(resources: Resource[], known: (id: string) => boolean): Promise<ResourceLease> {
    const descriptions = new Map<string, Resource>();
    const fingerprints = new Map<string, string>();
    for (const resource of resources) {
      if (
        !known(resource.id) ||
        resource.build !== this.config.build ||
        descriptions.has(resource.id)
      )
        throw new Error("antgo: resource build or identity mismatch");
      descriptions.set(resource.id, resource);
      for (const asset of [...resource.js, ...resource.css]) {
        const url = this.url(asset);
        if (fingerprints.has(url) && fingerprints.get(url) !== asset.sha256)
          throw Error("antgo: resource checksum mismatch (conflicting resource fingerprints)");
        fingerprints.set(url, asset.sha256);
      }
    }
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const ordered: Resource[] = [];
    const visit = (id: string) => {
      if (visiting.has(id)) throw new Error("antgo: resource dependency cycle");
      if (visited.has(id)) return;
      const resource = descriptions.get(id);
      if (!resource) throw new Error(`antgo: missing resource description ${id}`);
      visiting.add(id);
      for (const dependency of resource.imports) visit(dependency);
      visiting.delete(id);
      visited.add(id);
      ordered.push(resource);
    };
    for (const id of descriptions.keys()) visit(id);
    const held: Style[] = [];
    let released = false;
    const release = (commit: boolean) => {
      if (released) return;
      released = true;
      for (const style of held) {
        style.holders--;
        style.committed ||= commit;
        if (style.holders === 0 && !style.committed) {
          style.node.remove();
          this.styles.delete(style.node.href);
        }
      }
    };
    try {
      await Promise.all(
        ordered.flatMap((resource) => resource.js).map((asset) => this.verify(asset)),
      );
      for (const resource of ordered) {
        for (const asset of resource.css) {
          const url = this.url(asset);
          let style = this.styles.get(url);
          if (style && style.sha256 !== asset.sha256)
            throw new Error("antgo: conflicting stylesheet fingerprint");
          if (!style) {
            const integrity =
              "sha256-" +
              btoa(
                String.fromCharCode(
                  ...(asset.sha256.match(/../g) as string[]).map((value) =>
                    Number.parseInt(value, 16),
                  ),
                ),
              );
            const existing = [
              ...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
            ].find((node) => node.href === url);
            if (existing && existing.integrity !== integrity)
              throw new Error("antgo: initial stylesheet fingerprint mismatch");
            const node = existing ?? document.createElement("link");
            const ready = existing
              ? Promise.resolve()
              : new Promise<void>((resolve, reject) => {
                  node.addEventListener("load", () => resolve(), { once: true });
                  node.addEventListener(
                    "error",
                    () => reject(new Error("antgo: stylesheet failed to load")),
                    { once: true },
                  );
                });
            ready.catch(() => release(false));
            style = {
              node,
              sha256: asset.sha256,
              ready,
              holders: 0,
              committed: existing !== undefined,
            };
            this.styles.set(url, style);
            if (!existing) {
              node.rel = "stylesheet";
              node.integrity = integrity;
              if (this.nonce) node.nonce = this.nonce;
              node.href = url;
              document.head.append(node);
            }
          }
          style.holders++;
          held.push(style);
        }
      }
      await Promise.all(held.map((style) => style.ready));
      return { commit: () => release(true), rollback: () => release(false) };
    } catch (error) {
      release(false);
      throw error;
    }
  }
}
