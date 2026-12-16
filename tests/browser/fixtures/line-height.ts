import type { Page } from "../../../tools/web/testing";

// The reference document must preserve a unitless line-height on descendants
// with different font sizes. CSSOM alone serializes both forms in pixels.
export async function inheritedLineHeights(page: Page, hostSelector: string) {
  return page.evaluate((selector) => {
    const host = document.querySelector(selector);
    if (!host) throw Error(`Missing reference host ${selector}`);
    function lineHeight(node: Element) {
      const value = getComputedStyle(node).lineHeight;
      if (typeof node.computedStyleMap === "function") {
        const typed = node.computedStyleMap().get("line-height");
        return typed instanceof CSSUnitValue && typed.unit === "number"
          ? String(typed.value)
          : value;
      }
      if (!value.endsWith("px")) return value;
      // Gecko has no CSS Typed OM. Measure the inherited value at a second
      // font size. An absolute line box retains its original pixel height.
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(
        "[data-audit-line-height]{display:none!important;font-size:1024px!important;line-height:inherit!important}",
      );
      const probe = document.createElement("span");
      probe.setAttribute("data-audit-line-height", "");
      const before = [...document.adoptedStyleSheets];
      try {
        document.adoptedStyleSheets = [...before, sheet];
        node.append(probe);
        const computed = getComputedStyle(probe);
        if (computed.lineHeight === value) return value;
        if (!computed.lineHeight.endsWith("px") || computed.fontSize !== "1024px")
          throw Error("Unable to measure inherited line height");
        return String(Number.parseFloat(computed.lineHeight) / 1024);
      } finally {
        probe.remove();
        document.adoptedStyleSheets = before;
      }
    }
    return { body: lineHeight(document.body), host: lineHeight(host) };
  }, hostSelector);
}
