type Parent = { sync(): void };
type SelectData = { value: number; options: readonly { value: number; label: string }[] };
type HeaderData = { year: SelectData; month: SelectData; mode: string };

// New parent registrations/controllers already read their current getters.
// This cache records only the last painted inputs, never Calendar business state.
export function headerSynchronizer() {
  const seen = new Map<string, { parent: Parent; signature: string }>();
  return (parents: { year?: Parent; month?: Parent; mode?: Parent }, data: HeaderData): void => {
    for (const name of ["year", "month", "mode"] as const) {
      const parent = parents[name];
      if (!parent) {
        seen.delete(name);
        continue;
      }
      const signature = JSON.stringify(data[name]),
        previous = seen.get(name);
      if (previous?.parent === parent && previous.signature !== signature) parent.sync();
      seen.set(name, { parent, signature });
    }
  };
}
