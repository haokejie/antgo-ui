// React's native value tracking observes script writes separately from browser
// edits. Callers keep that event metadata; this owns only the native accessor.
export function ownNativeInputValue(
  input: HTMLInputElement | HTMLTextAreaElement,
  onSet: (value: string) => void,
  component: string,
): () => void {
  const prototype =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
  const get = descriptor?.get,
    set = descriptor?.set;
  if (!descriptor || !get || !set || Object.hasOwn(input, "value"))
    throw Error(`${component}: native value tracker unavailable`);
  Object.defineProperty(input, "value", {
    configurable: true,
    enumerable: descriptor.enumerable === true,
    get() {
      return get.call(this);
    },
    set(next: string) {
      onSet(String(next));
      set.call(this, next);
    },
  });
  return () => {
    Reflect.deleteProperty(input, "value");
  };
}
