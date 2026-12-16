type Pending = { jobs: (() => void)[]; finish: () => void };
const pending = new WeakMap<Event, Pending>();

// Browsers can drain microtasks between native listeners in one dispatch.
// Component effect callbacks wait until the event has finished bubbling, so
// public root handlers still observe the synchronous input/BaseSelect order.
export function afterNativeEvent(event: Event | undefined, action: () => void): void {
  const target = event?.target;
  const document = target instanceof Node ? target.ownerDocument : undefined;
  if (!event?.currentTarget || !event.bubbles || !document || event.currentTarget === document) {
    queueMicrotask(action);
    return;
  }
  let entry = pending.get(event);
  if (!entry) {
    const jobs: (() => void)[] = [];
    const listener = (next: Event) => {
      if (next === event) finish();
    };
    const finish = () => {
      if (pending.get(event) !== entry) return;
      document.removeEventListener(event.type, listener);
      pending.delete(event);
      for (const job of jobs) queueMicrotask(job);
    };
    entry = { jobs, finish };
    pending.set(event, entry);
    document.addEventListener(event.type, listener);
  }
  entry.jobs.push(action);
}

// A SDK listener that stops propagation is the last bubbling boundary.
// Complete only after its public callback's snapshot has been emitted.
export function finishStoppedNativeEvent(event: Event): void {
  if (event.cancelBubble) pending.get(event)?.finish();
}
