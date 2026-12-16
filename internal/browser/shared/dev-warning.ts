import type { DevWarning } from "../generated/protocol";

// One collector per booted page. A rolled-back publication never calls publish.
// The aggregate object stays live, matching the upstream console.warn contract.
export class DevWarnings {
  private readonly seen = new Set<string>();
  private deprecated: Record<string, string[]> | undefined;
  constructor(private readonly enabled: boolean) {}
  publish(warnings: readonly DevWarning[]): void {
    if (!this.enabled) return;
    for (const warning of warnings) {
      if (!warning.strict && warning.kind === "deprecated") {
        const first = this.deprecated === undefined;
        this.deprecated ??= Object.create(null) as Record<string, string[]>;
        const messages = this.deprecated[warning.component] ?? [];
        this.deprecated[warning.component] = messages;
        if (!messages.includes(warning.message)) messages.push(warning.message);
        if (first)
          console.warn("[antgo] There exists deprecated usage in your code:", this.deprecated);
      } else {
        const message = `[antgo: ${warning.component}] ${warning.message}`;
        if (!this.seen.has(message)) {
          this.seen.add(message);
          console.error(message);
        }
      }
    }
  }
}
