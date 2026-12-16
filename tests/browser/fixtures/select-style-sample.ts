import type { Page } from "../../../tools/web/testing";

// Only CSSOM property names and string values are packed for transport.
// Geometry stays on Playwright's native channel, including signed zero.
export async function sampleSelectStyle(
  control: ReturnType<Page["locator"]>,
  nativeOnly: boolean,
  mode: "integration" | "presentation",
) {
  const { view, styles } = await control.evaluate(
    (input, { nativeOnly, mode }) => {
      const root = input.closest(".ant-select");
      if (!root) throw Error(`missing ${mode} style root`);
      if (
        mode === "presentation" &&
        nativeOnly &&
        document.querySelectorAll(".ant-select").length !== 1
      )
        throw Error("ambiguous native presentation owner");
      const popups = [...document.querySelectorAll<HTMLElement>(".ant-select-dropdown")].filter(
        (node) => nativeOnly || node.dataset.antgoSelectPopup === root.id,
      );
      const r = (selector: string) =>
          [...root.querySelectorAll(selector)].filter(
            (node) =>
              mode === "presentation" ||
              !node.closest<HTMLElement>("[data-antgo-feedback-slot]")?.hidden,
          ),
        p = (selector: string) => popups.flatMap((node) => [...node.querySelectorAll(selector)]);
      const parts: Record<string, Element[]> = {
        root: [root],
        prefix: r(".ant-select-prefix"),
        content: r(".ant-select-content"),
        contentValue: r(".ant-select-content-value"),
        contentItem: r(".ant-select-content-item"),
        contentSuffix: r(".ant-select-content-item-suffix"),
        input: [input],
        placeholder: r(".ant-select-placeholder"),
        item: r(".ant-select-selection-item"),
        itemContent: r(".ant-select-selection-item-content"),
        itemRemove: r(".ant-select-selection-item-remove"),
        suffix: r(".ant-select-suffix"),
        clear: r(".ant-select-clear"),
        icons: r(".anticon"),
        iconSVG: r(".anticon svg"),
        iconPath: r(".anticon svg path"),
        restStrong: r(".ant-select-content-item-rest strong"),
        popup: popups,
        list: p(".ant-select-dropdown-list"),
        holder: p(".ant-select-dropdown-list-holder"),
        filler: p(".ant-select-dropdown-list-holder > div"),
        listItems: p(".ant-select-dropdown-list-holder-inner"),
        group: p(".ant-select-item-group"),
        option: p(".ant-select-item-option"),
        optionContent: p(".ant-select-item-option-content"),
        optionState: p(".ant-select-item-option-state"),
        popupIcons: p(".anticon"),
        popupIconSVG: p(".anticon svg"),
        popupIconPath: p(".anticon svg path"),
        empty: p(".ant-select-item-empty"),
        emptyRoot: p(".ant-empty"),
        emptyImage: p(".ant-empty-image"),
        emptySVG: p(".ant-empty-image svg"),
        emptyDescription: p(".ant-empty-description"),
        emptyStrong: p(".ant-select-item-empty > strong"),
        ariaList: p(`[id="${CSS.escape(input.id)}_list"]`),
        ariaItems: p(`[id="${CSS.escape(input.id)}_list"] > *`),
      };
      const dictionaries = new Map<string, number>();
      const css = (node: Element, pseudo: string | null = null) => {
        const style = getComputedStyle(node, pseudo);
        const entries = Array.from(style, (name) => {
          const value = style.getPropertyValue(name);
          if (typeof name !== "string" || typeof value !== "string")
            throw Error("invalid CSSOM property");
          return [name, value];
        });
        const content = JSON.stringify(Object.fromEntries(entries));
        const known = dictionaries.get(content);
        if (known !== undefined) return known;
        const index = dictionaries.size;
        dictionaries.set(content, index);
        return index;
      };
      const view = Object.fromEntries(
        Object.entries(parts).map(([part, nodes]) => [
          part,
          nodes.map((node) => {
            const rect = node.getBoundingClientRect();
            return {
              tag: node.tagName,
              rect: {
                x: rect.x,
                y: rect.y,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              },
              clientWidth: node.clientWidth,
              clientHeight: node.clientHeight,
              scrollWidth: node.scrollWidth,
              scrollHeight: node.scrollHeight,
              css: css(node),
              before: css(node, "::before"),
              after: css(node, "::after"),
            };
          }),
        ]),
      );
      return { view, styles: [...dictionaries.keys()] };
    },
    { nativeOnly, mode },
  );
  const dictionaries = styles.map((text) => JSON.parse(text) as Record<string, string>);
  const read = (index: number) => {
    const css = dictionaries[index];
    if (!css) throw Error("missing Select style dictionary");
    return css;
  };
  return Object.fromEntries(
    Object.entries(view).map(([part, nodes]) => [
      part,
      nodes.map((node) => ({
        ...node,
        css: read(node.css),
        before: read(node.before),
        after: read(node.after),
      })),
    ]),
  );
}
