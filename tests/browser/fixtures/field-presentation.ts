import { expect, type Page } from "../../../tools/web/testing";

type NodeView = {
  tag?: string;
  classes?: string[];
  attrs?: Record<string, string>;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: NodeView[];
};

// The SDK exposes the label and live message even before the field fails.
// Assert the exact ownership and visibility of those extensions separately,
// then compare every native attribute, active icon and computed style.
export async function fieldPresentation(
  page: Page,
  view: NodeView[],
  selector: string,
  label: string,
  feedback?: "success" | "warning",
) {
  const controls = page.locator(selector);
  const owner = await controls
    .first()
    .evaluate(
      (node) => node.closest<HTMLElement>("[data-antgo-field-item]")?.dataset.antgoFieldItem,
    );
  if (!owner) throw Error("missing Form.Item owner");
  await expect(page.locator(`[id="${owner}-label"]`)).toHaveText(label);
  await expect(page.locator(`[id="${owner}-errors"]`)).toHaveCount(1);
  let count = 0,
    icons = 0;
  const visit = (node: NodeView, icon = false, bound = true): NodeView => {
    if (bound && (node.tag === "INPUT" || node.tag === "TEXTAREA")) {
      expect(node.attrs?.["aria-labelledby"]).toBe(`${owner}-label`);
      expect(node.attrs?.["aria-describedby"]).toBe(`${owner}-errors`);
      if (!node.attrs) throw Error("missing attributes");
      delete node.attrs["aria-labelledby"];
      delete node.attrs["aria-describedby"];
      count++;
    }
    if (
      node.attrs?.inert === "" &&
      node.attrs["aria-hidden"] === "true" &&
      node.css?.display === "contents"
    ) {
      expect(node.tag).toBe("SPAN");
      expect(node.attrs).toEqual({ inert: "", "aria-hidden": "true" });
      expect(node.children?.map((child) => child.classes?.[1])).toEqual(
        ["success", "warning", "error", "validating"].map(
          (status) => `ant-form-item-feedback-icon-${status}`,
        ),
      );
      const active = node.children?.filter((child) => child.attrs?.hidden === undefined);
      expect(active).toHaveLength(1);
      const slot = active?.[0];
      if (!slot || !feedback) throw Error("unexpected Form feedback");
      expect(slot.classes).toContain(`ant-form-item-feedback-icon-${feedback}`);
      expect(slot.css?.display).not.toBe("none");
      for (const other of node.children ?? [])
        if (other !== slot) expect(other.css?.display).toBe("none");
      icons++;
      return visit(slot, true);
    }
    if (icon)
      for (const key of ["css", "before", "after"] as const) {
        const style = node[key];
        if (style && "interactivity" in style) {
          expect(style.interactivity).toBe("inert");
          // Identical styles may share the same object in the browser capture.
          node[key] = { ...style, interactivity: "auto" };
        }
      }
    if (node.children) node.children = node.children.map((child) => visit(child, icon, bound));
    return node;
  };
  const root = view[0];
  if (!root) throw Error("missing control");
  visit(root);
  expect(count).toBe(await controls.count());
  expect(count).toBeGreaterThan(0);
  expect(icons).toBe(feedback ? 1 : 0);
  // A picker footer inherits status while remaining an independent input.
  for (const popup of view.slice(1)) visit(popup, false, false);
  expect(icons).toBe(feedback ? view.length : 0);
}

// A real pointer down closes the open panel. Keep both trees alive until
// that request finishes, then release the same click to remove the Region.
export async function removeOpenPicker(page: Page, oracle: Page, id: string) {
  for (const side of [oracle, page]) {
    const remove = side.locator(`#${id}-remove`);
    await remove.hover();
    const closed =
      side === page
        ? page.waitForResponse(
            (r) =>
              new URL(r.url()).pathname.endsWith(`/${id}/open`) &&
              r.request().postDataJSON().data.open === false,
          )
        : undefined;
    await side.mouse.down();
    try {
      await expect(side.locator(`.ant-picker-dropdown.${id}-owner:visible`)).toHaveCount(0);
      if (closed) {
        const response = await closed;
        expect(response.status()).toBe(200);
        await response.body();
      }
    } finally {
      await side.mouse.up();
    }
  }
}
