// DOM测量与二分步骤沿固定antd 6.7.4 Base/Ellipsis；截取始终使用同源sliceNodes。
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { getNodesLen, sliceNodes } from "./native_gen.mjs";

export function createEllipsisMeasure(
  source: HTMLElement,
  root: HTMLElement,
  render: (nodes: unknown[], canEllipsis: boolean) => Node[],
  signal: AbortSignal,
) {
  const style = ownMutableStyle(source, "ellipsis-measure", "/* typography measurement */");
  const nodes = new Set<HTMLElement>();
  let disposed = false;
  const clear = () => {
    for (const node of nodes) node.remove();
    nodes.clear();
    style.write("/* typography measurement */");
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const node of nodes) node.remove();
    nodes.clear();
    style.dispose();
  };
  signal.addEventListener("abort", dispose, { once: true });
  return {
    measure(
      values: unknown[],
      width: number,
      rows: number,
    ): { canEllipsis: boolean; cut: number } | undefined {
      const length = getNodesLen(values);
      if (disposed || !width || !length) return undefined;
      const whiteSpace = getComputedStyle(root).whiteSpace === "nowrap" ? "normal" : "inherit";
      const common = `position:fixed;left:0px;top:0px;pointer-events:none;visibility:hidden;width:${width}px;margin:0px;padding:0px;white-space:${whiteSpace};`;
      const base = `[data-antgo-typography-measure="${quote(source.id)}"]`;
      style.write(
        `${base}{${common}display:block;}${base}[data-measure-kind="base"],${base}[data-measure-kind="desc"],${base}[data-measure-kind="symbol"]{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;}${base}[data-measure-kind="base"]{-webkit-line-clamp:${rows};}${base}[data-measure-kind="desc"]{-webkit-line-clamp:${rows - 1};}${base}[data-measure-kind="symbol"]{-webkit-line-clamp:1;}${base}[data-measure-kind="cut"]{top:400px;}`,
      );
      const make = (kind: string, values: unknown[], canEllipsis: boolean) => {
        const span = document.createElement("span");
        span.setAttribute("aria-hidden", "true");
        span.inert = true;
        span.dataset.antgoTypographyMeasure = source.id;
        span.dataset.measureKind = kind;
        span.append(...render(values, canEllipsis));
        nodes.add(span);
        root.append(span);
        return span;
      };
      try {
        const full = make("base", values, false),
          desc = make("desc", values, false),
          symbol = make("symbol", [], true);
        const overflow = full.scrollHeight > full.clientHeight;
        if (!overflow) return { canEllipsis: false, cut: length };
        const height =
          Math.max(full.clientHeight, (rows === 1 ? 0 : desc.clientHeight) + symbol.clientHeight) +
          1;
        let range: [number, number] = [0, length];
        const cut = make("cut", [], true);
        while (range[0] !== range[1]) {
          const [min, max] = range,
            mid = Math.ceil((min + max) / 2);
          cut.replaceChildren(...render(sliceNodes(values, mid), true));
          const overflow = cut.clientHeight > height;
          let target = mid;
          if (max - min === 1) target = overflow ? min : max;
          range = overflow ? [min, target] : [target, max];
        }
        return { canEllipsis: true, cut: range[0] };
      } finally {
        clear();
      }
    },
    dispose,
  };
}
