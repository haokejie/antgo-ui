import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";

export function syncPercentIndicator(
  holder: HTMLElement,
  value: number | undefined,
  automatic: boolean,
) {
  if (value === undefined) {
    if (holder.hasAttribute("percent")) holder.removeAttribute("percent");
  } else if (holder.getAttribute("percent") !== String(value)) {
    holder.setAttribute("percent", String(value));
  }
  // Preserve caller-owned indicator children. Only the built-in label owns
  // its text node, and rounding an automatic estimate never changes the input.
  if (holder.dataset.antgoSpinPercentText !== "true") return;
  if (holder.childElementCount) throw Error("spin: percent text must be a leaf");
  const label = value === undefined ? "" : `${automatic ? Math.round(value) : value}%`;
  if (holder.textContent !== label) holder.textContent = label;
}
export function percentCSS(css: string, id: string, value: number): string {
  return `${css}[data-antgo-component="spin"][data-antgo-semantic-owner="${quote(id)}"]{--antgo-spin-percent:${value};}`;
}
export function ownSpinStyle(root: HTMLElement, css: string, hasPercent: boolean, initial: number) {
  if (!hasPercent || !css.includes("var(--antgo-spin-percent)")) {
    return { dispose: ownSemanticStyle(root, css) };
  }
  const sheet = ownMutableStyle(root, "", percentCSS(css, root.id, initial), "component");
  let current = initial;
  return {
    dispose: sheet.dispose,
    update(value: number) {
      if (value === current) return;
      sheet.write(percentCSS(css, root.id, value));
      current = value;
    },
  };
}
