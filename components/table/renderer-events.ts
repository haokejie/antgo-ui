// Automatic Renderer replacement must wait for the Table callbacks it would
// otherwise unmount. This tracks request lifetimes, never selection or row state.
export function createRendererEvents(report: (error: unknown) => void): {
  publish: (start: () => Promise<void>) => void;
  ready: () => Promise<void>;
  pending: () => boolean;
} {
  const pending = new Set<Promise<void>>();
  return {
    pending: () => pending.size !== 0,
    publish(start) {
      let started: Promise<void>;
      try {
        started = start();
      } catch (error) {
        started = Promise.reject(error);
      }
      const job = Promise.resolve(started)
        .catch((error: unknown) => {
          if (!(error instanceof DOMException && error.name === "AbortError")) report(error);
        })
        .finally(() => pending.delete(job));
      pending.add(job);
    },
    async ready() {
      // A callback may publish another callback before its response settles.
      while (pending.size) await Promise.allSettled([...pending]);
    },
  };
}
