export type TooltipGate = { enabled: () => boolean };
type GateRegistration = { gate: TooltipGate };
type ObserverRegistration = { notify: () => void };
type Entry = { gate?: GateRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();

function entry(source: HTMLElement): Entry {
  const current = entries.get(source);
  if (current) return current;
  const next: Entry = {};
  entries.set(source, next);
  return next;
}
function release(source: HTMLElement, current: Entry): void {
  if (entries.get(source) === current && !current.gate && !current.observer) entries.delete(source);
}

// The parent owns the predicate. Tooltip keeps its existing open state and lifecycle.
export function registerTooltipGate(source: HTMLElement, gate: TooltipGate): () => void {
  if (typeof gate.enabled !== "function") throw Error("tooltip: invalid gate");
  const current = entry(source);
  if (current.gate) throw Error("tooltip: duplicate gate owner");
  const registration = { gate };
  current.gate = registration;
  return () => {
    if (entries.get(source) !== current || current.gate !== registration) return;
    delete current.gate;
    release(source, current);
  };
}

export function tooltipGateEnabled(source: HTMLElement): boolean {
  const gate = entries.get(source)?.gate;
  if (!gate) return true;
  const enabled = gate.gate.enabled();
  if (typeof enabled !== "boolean") throw Error("tooltip: gate must return a boolean");
  return enabled;
}

export function observeTooltipGate(source: HTMLElement, notify: () => void): () => void {
  const current = entry(source);
  if (current.observer) throw Error("tooltip: duplicate gate observer");
  const registration = { notify };
  current.observer = registration;
  return () => {
    if (entries.get(source) !== current || current.observer !== registration) return;
    delete current.observer;
    release(source, current);
  };
}

// Call within the parent's presentation transaction when its predicate changes.
export function refreshTooltipGate(source: HTMLElement): void {
  const current = entries.get(source);
  if (!current?.gate) throw Error("tooltip: missing gate owner");
  current.observer?.notify();
}
