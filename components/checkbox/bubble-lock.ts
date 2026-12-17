// Ant Design 6.7.4 components/checkbox/useBubbleLock. A label activation
// forwards a second input click; only the original click bubbles to its owner.
export function bindBubbleLock(label: HTMLElement, input: HTMLInputElement): () => void {
  const events = new AbortController();
  let frame: number | undefined;
  const clear = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
  label.addEventListener(
    "click",
    () => {
      clear();
      frame = requestAnimationFrame(() => {
        frame = undefined;
      });
    },
    { signal: events.signal },
  );
  input.addEventListener(
    "click",
    (event) => {
      if (frame !== undefined) {
        event.stopPropagation();
        clear();
      }
    },
    { signal: events.signal },
  );
  return () => {
    events.abort();
    clear();
  };
}
