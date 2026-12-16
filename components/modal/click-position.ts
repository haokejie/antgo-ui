// antd 6.6.7 Modal.tsx owns this document-level listener for the module's
// lifetime. It survives Modal destruction and retains no component node.
const services = new WeakMap<Document, { value: { x: number; y: number } | null }>();
export function observeMousePosition(document: Document) {
  let current = services.get(document);
  if (!current) {
    const entry = { value: null as { x: number; y: number } | null };
    current = entry;
    services.set(document, entry);
    document.documentElement.addEventListener(
      "click",
      (event) => {
        entry.value = { x: event.pageX, y: event.pageY };
        // Native schedules one clear per click; an earlier clear may clear a newer
        // point. Debouncing changes the pinned behavior.
        setTimeout(() => {
          entry.value = null;
        }, 100);
      },
      true,
    );
  }
  const entry = current;
  return { read: () => entry.value };
}
