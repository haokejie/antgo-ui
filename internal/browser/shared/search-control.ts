// The control invokes Search after its own listeners on the same native event.
// stopPropagation does not prevent another listener on that same control.
export function validateSearchControl(root: HTMLElement): void {
  const kind = root.dataset.antgoSearchControl;
  if (kind === undefined) return;
  const parent = root.parentElement;
  const inputID = root.dataset.antgoSearchControlInput;
  if (
    !inputID ||
    !["standard", "native", "antd"].includes(kind) ||
    !parent ||
    parent.id !== root.dataset.antgoSearchControlOwner ||
    parent.dataset.antgoSearch !== "true" ||
    parent.dataset.antgoSearchInput !== inputID ||
    !Array.from(parent.children).some(
      (node) => node.id === inputID || node.querySelector(`input[id="${CSS.escape(inputID)}"]`),
    ) ||
    (kind === "native" && !(root instanceof HTMLButtonElement)) ||
    (kind !== "native" && !(root instanceof HTMLButtonElement || root instanceof HTMLAnchorElement))
  )
    throw Error("Search: invalid immediate control");
}

export function prepareSearchControl(
  root: HTMLElement,
  signal: AbortSignal,
  clickBlocked?: () => boolean,
) {
  const accepted = new WeakSet<Event>();
  const present = root.dataset.antgoSearchControl !== undefined;
  if (present)
    for (const type of ["mousedown", "click"])
      root.addEventListener(
        type,
        (event) => {
          accepted.delete(event);
          if (root instanceof HTMLButtonElement && root.disabled) return;
          if (type === "click" && clickBlocked?.()) return;
          accepted.add(event);
        },
        { capture: true, signal },
      );
  return {
    accepts: (event: Event) => accepted.has(event),
    attach: () => {
      if (!present) return;
      for (const type of ["mousedown", "click"])
        root.addEventListener(
          type,
          (event) => {
            // The accepted composite callback proceeds after an original local
            // action even if that action has just disabled the control.
            if (!accepted.has(event)) return;
            root.dispatchEvent(new CustomEvent(`antgo:search-${type}`, { detail: event }));
          },
          { signal },
        );
    },
  };
}
