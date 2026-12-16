// Owner values stay in the existing component/model. The tracker records native
// event metadata, like React DOM's checked-property interceptor; it is not a value owner.
type Native = { read: () => boolean; sync: () => void };
export type NativeSnapshot = { checked: boolean; checkedAttribute: string | null; tracker: string };
const checked = new Map<HTMLInputElement, Native>();
function peers(input: HTMLInputElement): HTMLInputElement[] {
  if (!input.hasAttribute("name")) return [];
  const tree = input.getRootNode();
  if (!(tree instanceof Document || tree instanceof ShadowRoot)) return [];
  return [...tree.querySelectorAll<HTMLInputElement>('input[type="radio"]')].filter(
    (node) => node.getAttribute("name") === input.getAttribute("name") && node.form === input.form,
  );
}
function restorePeers(input: HTMLInputElement): void {
  for (const node of peers(input)) {
    if (node === input) continue;
    const state = checked.get(node);
    if (!state) throw Error("radio: same-name managed and unmanaged inputs cannot be mixed");
    node.checked = state.read();
  }
  // A later peer can uncheck an earlier one without invoking its JS setter.
  // React refreshes the trackers after all props have been restored.
  for (const node of peers(input)) checked.get(node)?.sync();
}
export function registerNative(input: HTMLInputElement, read: () => boolean) {
  if (checked.has(input)) throw Error("radio: duplicate native input registration");
  const descriptor = Object.getOwnPropertyDescriptor(input.constructor.prototype, "checked");
  if (Object.hasOwn(input, "checked") || !descriptor?.get || !descriptor.set)
    throw Error("radio: native checked property cannot be tracked");
  const get = descriptor.get,
    set = descriptor.set;
  let tracked = String(input.checked);
  const changed = () => {
    const next = String(input.checked),
      different = next !== tracked;
    tracked = next;
    return different;
  };
  try {
    Object.defineProperty(input, "checked", {
      configurable: true,
      enumerable: descriptor.enumerable === true,
      get() {
        return get.call(this);
      },
      set(next) {
        tracked = String(next);
        set.call(this, next);
      },
    });
    checked.set(input, { read, sync: changed });
  } catch (error) {
    checked.delete(input);
    if (!Reflect.deleteProperty(input, "checked"))
      throw new AggregateError([error, Error("radio: checked tracker cleanup failed")]);
    throw error;
  }
  return {
    changed,
    snapshot: (): NativeSnapshot => ({
      checked: input.checked,
      checkedAttribute: input.getAttribute("checked"),
      tracker: tracked,
    }),
    restore: (saved: NativeSnapshot) => {
      if (saved.checkedAttribute === null) input.removeAttribute("checked");
      else input.setAttribute("checked", saved.checkedAttribute);
      set.call(input, saved.checked);
      tracked = saved.tracker;
    },
    destroy: () => {
      checked.delete(input);
      Reflect.deleteProperty(input, "checked");
    },
  };
}
// Projection can also be used by public mount on a connected caller-owned tree.
// Retain the exact attributes and properties, not a clone or a guessed model value.
export function checkpointRadioDOM(root: HTMLElement): () => void {
  const holder = root.querySelector<HTMLElement>(':scope>[data-antgo-part="radio-holder"]'),
    input = holder?.querySelector<HTMLInputElement>(":scope>input"),
    label = root.querySelector<HTMLElement>(':scope>[data-antgo-part="radio-label"]');
  if (!holder || !input) throw Error("radio: missing planned native structure");
  const nodes = [root, holder, input, ...(label ? [label] : [])];
  const attrs = nodes.map((node) => ({
    node,
    attrs: [...node.attributes].map((attr) => [attr.name, attr.value] as const),
  }));
  const wasChecked = input.checked,
    wasDisabled = input.disabled;
  return () => {
    for (const saved of attrs) {
      for (const attr of [...saved.node.attributes]) saved.node.removeAttribute(attr.name);
      for (const [name, value] of saved.attrs) saved.node.setAttribute(name, value);
    }
    input.checked = wasChecked;
    input.disabled = wasDisabled;
  };
}

// Normal direct input changes run after ancestor click handlers. Forwarded label
// clicks have already bubbled once, and the native label lock stops their second
// bubble. A stopped event uses a microtask, retaining the browser's canceled DOM.
export function changeAfterClick(
  input: HTMLInputElement,
  event: MouseEvent,
  forwarded: boolean,
  signal: AbortSignal,
  change: () => void,
  report: (error: unknown) => void,
): void {
  let pending = true;
  const finish = (afterDispatch: boolean) => {
    if (!pending) return;
    pending = false;
    input.ownerDocument.removeEventListener("click", bubble);
    if (signal.aborted) return;
    const canceled =
      afterDispatch && event.defaultPrevented
        ? new Map([input, ...peers(input)].map((node) => [node, node.checked]))
        : undefined;
    try {
      change();
      restorePeers(input);
    } catch (error) {
      report(error);
    } finally {
      for (const [node, value] of canceled ?? []) {
        if (!node.isConnected) continue;
        // The browser's canceled activation bypasses the JS setter too. Preserve
        // the tracker from event processing while restoring that canceled DOM.
        const descriptor = Object.getOwnPropertyDescriptor(node.constructor.prototype, "checked");
        descriptor?.set?.call(node, value);
      }
    }
  };
  const bubble = (next: MouseEvent) => {
    if (next === event) finish(false);
  };
  if (forwarded || event.cancelBubble) {
    finish(false);
    return;
  }
  input.ownerDocument.addEventListener("click", bubble, { signal });
  queueMicrotask(() => finish(true));
}
