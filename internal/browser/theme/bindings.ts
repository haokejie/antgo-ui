import type { Models } from "../runtime/models";
import { latestFrame } from "../shared/frame";
import type { Themes } from "./scopes";

// Read committed values on the frame. A rollback or Region replacement may
// have changed the model or removed the scope since the input event.
export function connectThemeBindings(
  themes: Themes,
  models: Models,
  report: (error: unknown) => void,
) {
  const pending = new Set<string>();
  const releases = new Map<string, () => void>();
  const render = latestFrame(
    () => {
      const ids = [...pending];
      pending.clear();
      const previous = themes.graph;
      const snapshot = themes.snapshot();
      try {
        const next = previous.withBindings(models, ids);
        if (next === previous) return;
        themes.install(themes.prepare(next, themes.resources));
        themes.publish(previous);
      } catch (error) {
        if (themes.graph !== previous) themes.restore(snapshot);
        report(error);
      }
    },
    undefined,
    "effect",
  );
  const bind = (id: string) => {
    releases.get(id)?.();
    releases.delete(id);
    pending.delete(id);
    const bindings = themes.graph.records.get(id)?.bindings;
    if (!bindings) return;
    const update = () => {
      pending.add(id);
      render.schedule(undefined);
    };
    releases.set(id, models.subscribe(update, Object.values(bindings), { deferred: true }));
    update();
  };
  for (const id of themes.graph.records.keys()) bind(id);
  themes.onBindingsChanged = bind;
  return () => {
    themes.onBindingsChanged = undefined;
    for (const release of releases.values()) release();
    releases.clear();
    pending.clear();
    render.cancel();
  };
}
