import { isDeepStrictEqual } from "node:util";
import { readComputed } from "../../internal/browser/shared/computed";
import {
  type ColorSnapshot,
  decodeColor,
  describe,
  encodeColor,
  restoreColor,
  snapshotColor,
} from "../../internal/colorengine/native_gen.mjs";
import { expect, type Page, test } from "../../tools/web/testing";
import { colorpickerNativeFactory } from "./fixtures/colorpicker-native";
import { alignAuditViewport, createComponentAudit } from "./fixtures/component-audit";

test.use({ timezoneId: "UTC" });
const { open, native, healthy, presentation, closeOracle } = createComponentAudit({
  nativeFactory: colorpickerNativeFactory,
  query: "colorpicker",
  httpName: "colorpicker",
  artifactName: "colorpicker",
  route: "/components/color-picker",
  host: "#colorpicker-audit-host",
  root: "#__ID__",
  roots: "#colorpicker-audit-host .ant-color-picker-trigger",
  popups: ".ant-popover,.ant-select-dropdown",
  auditWindow: "colorpickerAudit",
  oracleWindow: "colorpickerOracle",
  title: "ColorPicker",
});
const popup = (page: Page, id: string) => page.locator(`.ant-popover.${id}-owner:visible`);
async function openPicker(page: Page, id: string) {
  await page.locator(`#${id}`).click();
  await expect(popup(page, id)).toHaveCount(1);
  await expect(popup(page, id)).not.toHaveClass(/\bant-zoom-big-(?:appear|enter)(?:-[\w-]+)?\b/);
  await expect(popup(page, id)).toHaveCSS("opacity", "1");
}
async function closePicker(page: Page, id: string, outside: string) {
  await page.locator(`#${outside}-outside`).click();
  const retained = page.locator(`.ant-popover.${id}-owner`);
  await expect(retained).toHaveCount(1);
  await expect(retained).not.toBeVisible();
  await expect(retained).toHaveClass(/ant-popover-hidden/);
}
async function format(page: Page, id: string, label: string) {
  await popup(page, id).locator(".ant-color-picker-format-select").click();
  const menu = page.locator(".ant-select-dropdown:visible"),
    option = menu.getByText(label, { exact: true });
  await expect(menu).toHaveCSS("opacity", "1");
  await expect(menu).not.toHaveClass(/ant-slide-(?:up|down)-(?:appear|enter)/);
  await option.hover();
  // The format popup lives inside the Select trigger. Pressing an option must
  // keep the popup open until that option receives the native click.
  await page.mouse.down();
  try {
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    await expect(option).toBeVisible();
    await expect(menu).not.toHaveClass(/ant-slide-(?:up|down)-leave/);
  } finally {
    await page.mouse.up();
  }
  await expect(menu).toHaveCount(0);
}
async function drag(
  page: Page,
  selector: string,
  start: [number, number],
  end: [number, number],
  beforeRelease?: () => Promise<void>,
) {
  const target = page.locator(selector);
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw Error("missing real ColorPicker drag surface");
  await page.mouse.move(box.x + box.width * start[0], box.y + box.height * start[1]);
  await page.mouse.down();
  try {
    // Each point in this oracle comparison represents a distinct displayed frame.
    for (let i = 1; i <= 3; i++) {
      await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
      await page.mouse.move(
        box.x + box.width * (start[0] + ((end[0] - start[0]) * i) / 3),
        box.y + box.height * (start[1] + ((end[1] - start[1]) * i) / 3),
      );
    }
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    await beforeRelease?.();
  } finally {
    await page.mouse.up();
  }
  await page.mouse.move(10, 10);
}
async function fullTail(page: Page, oracle: Page, id: string, stage: string) {
  await alignAuditViewport(page, oracle, "#colorpicker-audit-host");
  // Hiding carets writes inline styles to unrelated inputs during CSP checks.
  for (const [name, side] of [
    ["go", page],
    ["native", oracle],
  ] as const)
    await side.screenshot({
      caret: "initial",
      path: test.info().outputPath(`${stage}-${name}.png`),
    });
  const view = await presentation(page, oracle, id, stage);
  if (id === "cp-gradient" || id === "cp-content-form-region") {
    // Collapse generates an ID for the open preset panel in each renderer.
    // Verify the actual control relationship before comparing the two trees.
    for (const [side, roots] of [
      [page, view.actual],
      [oracle, view.expected],
    ] as const) {
      const groups = side.locator(`.ant-popover.${id}-owner .ant-collapse-item`);
      await expect(groups).toHaveCount(id === "cp-gradient" ? 2 : 1);
      const header = groups.first().locator(":scope > .ant-collapse-header");
      await expect(header).toHaveAttribute("aria-expanded", "true");
      if (id === "cp-gradient") {
        await expect(groups.last().locator(":scope > .ant-collapse-header")).not.toHaveAttribute(
          "aria-controls",
        );
      }
      const target = await header.getAttribute("aria-controls");
      if (!target) throw Error("missing expanded preset panel id");
      if (side === page) expect(target).toBe(`${id}-presets-panel-0`);
      else expect(target).toMatch(/^_r_[0-9a-z]+_$/);
      await expect(side.locator(`[id="${target}"]`)).toHaveCount(1);
      await expect(groups.first().locator(":scope > .ant-collapse-panel-active")).toHaveAttribute(
        "id",
        target,
      );
      let matches = 0;
      const visit = (node: (typeof roots)[number]) => {
        if (node.attrs?.["aria-controls"] === target) {
          expect(node.attrs["aria-expanded"]).toBe("true");
          node.attrs["aria-controls"] = "expanded-preset";
          matches++;
        }
        node.children?.forEach(visit);
      };
      roots.forEach(visit);
      expect(matches).toBe(1);
    }
  }
  if (id === "cp-gradient") {
    // The two runtimes allocate different radio names. Both names must be
    // unique to the two inputs of this Segmented group.
    for (const [side, roots] of [
      [page, view.actual],
      [oracle, view.expected],
    ] as const) {
      const group = side.locator(`.ant-popover.${id}-owner .ant-segmented`);
      const radios = group.locator('input[type="radio"]');
      await expect(radios).toHaveCount(2);
      const name = await radios.first().getAttribute("name");
      if (!name) throw Error("missing mode radio name");
      if (side === page) expect(name).toBe(`${id}-mode-name`);
      else expect(name).toMatch(/^_r_[0-9a-z]+_$/);
      await expect(radios.last()).toHaveAttribute("name", name);
      await expect(side.locator(`input[name="${name}"]`)).toHaveCount(2);
      let count = 0;
      const visit = (node: (typeof roots)[number]) => {
        if (node.attrs?.name === name) {
          expect(node.attrs.type).toBe("radio");
          node.attrs.name = "mode";
          count++;
        }
        node.children?.forEach(visit);
      };
      roots.forEach(visit);
      expect(count).toBe(2);
    }
  }
  if (id === "cp-content-form-region") {
    const owner = await page.locator(`#${id}`).getAttribute("data-antgo-field-item");
    if (!owner) throw Error("missing ColorPicker Form.Item");
    const attrs = view.actual[0]?.attrs;
    if (!attrs) throw Error("missing ColorPicker trigger");
    await expect(page.locator(`#${owner}-label`)).toHaveText("Accent color");
    await expect(page.locator(`#${owner}-errors`)).toHaveCount(1);
    expect(attrs["aria-labelledby"]).toBe(`${owner}-label`);
    expect(attrs["aria-describedby"]).toBe(`${owner}-errors`);
    delete attrs["aria-labelledby"];
    delete attrs["aria-describedby"];
  }
  return view;
}
function exact(actual: unknown, expected: unknown, stage: string) {
  expect(
    isDeepStrictEqual(actual, expected),
    `Exact ColorPicker presentation differs; see colorpicker-${stage}.json`,
  ).toBe(true);
}

test("ColorPicker @smoke native HEX, controlled proposal, disabled and Provider/legacy styles", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic"),
    id = "cp-basic";
  try {
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}`)).toHaveClass(/provider-root/);
      await expect(side.locator(`#${id}`)).toHaveClass(/local-root/);
      await expect(side.locator(`#${id} .ant-color-picker-color-block`)).toHaveClass(
        /provider-body/,
      );
      await expect(side.locator(`#${id} .ant-color-picker-color-block-inner`)).toHaveClass(
        /provider-content/,
      );
      await expect(side.locator(`#${id} .ant-color-picker-trigger-text`)).toHaveCSS(
        "color",
        "rgb(90, 60, 30)",
      );
      await expect(side.locator(`#${id}-disabled`)).toHaveClass(
        /ant-color-picker-trigger-disabled/,
      );
      await side.locator(`#${id}-disabled`).click();
      await expect(side.locator(".ant-popover:visible")).toHaveCount(0);
      await openPicker(side, id);
      await expect(popup(side, id)).toHaveClass(/provider-popup/);
      await expect(popup(side, id).locator(".ant-popover-arrow")).toHaveCount(0);
      const container = popup(side, id).locator(".ant-popover-container");
      await expect(container).toHaveClass(/provider-container/);
      await expect(container).toHaveClass(/local-container/);
      await expect(container).toHaveCSS("padding", "10px");
      await expect(container).toHaveCSS("width", "360px");
      await popup(side, id).locator(".ant-color-picker-hex-input input").fill("ff4d4f");
      await expect(side.locator(`#${id} .ant-color-picker-trigger-text`)).toHaveText("#FF4D4F");
      await closePicker(side, id, id);
      await openPicker(side, `${id}-controlled`);
      const inherited = popup(side, `${id}-controlled`).locator(".ant-popover-container");
      await expect(inherited).toHaveClass(/provider-container/);
      await expect(inherited).not.toHaveClass(/local-container/);
      await expect(inherited).toHaveCSS("width", "340px");
      await expect(inherited).toHaveCSS("padding", "10px");
      await popup(side, `${id}-controlled`)
        .locator(".ant-color-picker-hex-input input")
        .fill("ff4d4f");
      await expect(side.locator(`#${id}-controlled .ant-color-picker-trigger-text`)).toHaveText(
        "#1677FF",
      );
      await closePicker(side, `${id}-controlled`, id);
    }
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "basic-final");
    exact(view.actual, view.expected, "basic-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("ColorPicker RGB/HSB/HEX, alpha InputNumber, palette/hue drags and transparent clear", async ({
  page,
}) => {
  const run = await open(page, "channels"),
    oracle = await native(page, "channels"),
    id = "cp-channels";
  try {
    for (const side of [page, oracle]) {
      await openPicker(side, id);
      const panel = popup(side, id);
      await expect(panel.locator(".ant-color-picker-rgb-input input").nth(0)).toHaveValue("22");
      await expect(panel.locator(".ant-color-picker-alpha-input input")).toHaveValue("60%");
      await panel.locator(".ant-color-picker-rgb-input input").nth(0).fill("100");
      await panel.locator(".ant-color-picker-rgb-input input").nth(0).press("Tab");
      await panel.locator(".ant-color-picker-alpha-input input").fill("50");
      await panel.locator(".ant-color-picker-alpha-input input").press("Tab");
      await expect(panel.locator(".ant-color-picker-alpha-input input")).toHaveValue("50%");
      await format(side, id, "HSB");
      await expect(panel.locator(".ant-color-picker-hsb-input input")).toHaveCount(3);
      await format(side, id, "HEX");
      await expect(panel.locator(".ant-color-picker-hex-input input")).toHaveCount(1);
      // Reopen at the final label width. The previous arrow offset may
      // still describe the HSB label when closing interrupts alignment.
      const formatControl = panel.locator(".ant-color-picker-format-select");
      const menu = side.locator(".ant-select-dropdown:visible");
      await formatControl.click();
      await expect(menu).toHaveCSS("width", "68px");
      const labelWidth = await formatControl.evaluate((node) => getComputedStyle(node).width);
      await expect(menu).toHaveCSS("min-width", labelWidth);
      await expect(menu).toHaveCSS("opacity", "1");
      await side.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(panel).toBeVisible();

      await drag(
        side,
        `.ant-popover.${id}-owner .ant-color-picker-palette`,
        [0.3, 0.6],
        [0.65, 0.35],
      );
      await drag(
        side,
        `.ant-popover.${id}-owner .ant-color-picker-slider-group > div.ant-color-picker-slider:nth-of-type(1)`,
        [0.25, 0.5],
        [0.55, 0.5],
      );
      await drag(
        side,
        `.ant-popover.${id}-owner .ant-color-picker-slider-group > div.ant-color-picker-slider:nth-of-type(2)`,
        [0.25, 0.5],
        [0.65, 0.5],
      );
      await panel.locator(".ant-color-picker-clear").click();
      await expect(side.locator(`#${id} .ant-color-picker-trigger-text`)).toHaveText("无色");
      await closePicker(side, id, id);
    }
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "channels-final");
    exact(view.actual, view.expected, "channels-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("ColorPicker gradient add/delete and drag stops, Segmented mode and Collapse presets", async ({
  page,
}) => {
  const run = await open(page, "gradient"),
    oracle = await native(page, "gradient"),
    id = "cp-gradient";
  try {
    for (const side of [page, oracle]) {
      await openPicker(side, id);
      const panel = popup(side, id),
        handles = panel.locator(
          ".ant-color-picker-gradient-slider .ant-color-picker-slider-handle[role=slider]",
        );
      await expect(handles).toHaveCount(2);
      for (const key of ["Delete", "Backspace"]) {
        await handles.first().press(key);
        await expect(handles).toHaveCount(2);
      }
      const track = panel.locator(".ant-color-picker-gradient-slider"),
        box = await track.boundingBox();
      if (!box) throw Error("missing real gradient slider");
      await track.click({ position: { x: box.width / 2, y: box.height / 2 } });
      await expect(handles).toHaveCount(3);
      await handles.nth(1).press("Delete");
      await expect(handles).toHaveCount(2);
      await track.click({ position: { x: box.width / 2, y: box.height / 2 } });
      await expect(handles).toHaveCount(3);
      await handles.last().press("Delete");
      await expect(handles).toHaveCount(2);
      await panel.locator(".ant-color-picker-hex-input input").fill("ffffff");
      await expect(handles.last()).toHaveAttribute("aria-valuenow", "50");
      await drag(
        side,
        `.ant-popover.${id}-owner .ant-color-picker-gradient-slider`,
        [0, 0.5],
        [0.2, 0.5],
        // rc-slider completes with the latest committed value on mouseup.
        () => expect(handles.first()).toHaveAttribute("aria-valuenow", "20"),
      );
      await panel.locator(".ant-segmented-item").filter({ hasText: "单色" }).click();
      await expect(panel.locator(".ant-color-picker-gradient-slider")).toHaveCount(0);
      await expect(panel.locator(".ant-segmented-thumb")).toHaveCount(0);
      await panel.locator(".ant-color-picker-presets-color").nth(2).click();
      await expect(side.locator(`#${id} .ant-color-picker-trigger-text`)).toHaveText("#52C41A");
      await closePicker(side, id, id);
    }
    await healthy(page, oracle, run);
    const view = await fullTail(page, oracle, id, "gradient-final");
    exact(view.actual, view.expected, "gradient-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("ColorPicker typed Form, actual Go Renderer, popup Input draft, Region and removal", async ({
  page,
}) => {
  const run = await open(page, "content-form-region"),
    oracle = await native(page, "content-form-region"),
    id = "cp-content-form-region";
  try {
    await alignAuditViewport(page, oracle, "#colorpicker-audit-host");
    for (const side of [page, oracle]) {
      await openPicker(side, id);
      await side.locator(`#${id}-panel-note`).fill("Color panel draft");
      await popup(side, id).locator(".ant-color-picker-presets-color").nth(1).click();
      await expect(side.locator(`#${id} .ant-color-picker-trigger-text`)).toHaveText("Go: #ff4d4f");
      await expect(side.locator(`#${id}-panel-note`)).toHaveValue("Color panel draft");
      await closePicker(side, id, id);
      await side.locator(`#${id}-submit`).click();
    }
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) => entry.name === "finish" && entry.finished && entry.status === 200,
          ).length,
      )
      .toBe(1);
    const render = run.ledger
      .filter((entry) => entry.path === "/actions/colorpicker/content-form-region/render")
      .at(-1)?.envelope.data as { version: string; state: unknown; renderContext: unknown };
    expect(Object.keys(render).sort()).toEqual(["renderContext", "state", "version"]);
    expect(render.version).toBe("colorpicker-audit@1");
    const context = readComputed(render.renderContext) as {
      color: ColorSnapshot;
      open: boolean;
      format?: string;
    };
    expect(describe(context.color).hexString).toBe("#ff4d4f");
    expect(context.format).toBeUndefined();
    await oracle.locator(`#${id}-refresh`).click();
    const response = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/colorpicker/content-form-region/refresh",
    );
    await page.locator(`#${id}-refresh`).click();
    expect((await response).status()).toBe(200);
    await expect(page.locator(`#${id}-revision`)).toHaveText("1");
    await oracle.evaluate(() =>
      (
        window as unknown as { colorpickerOracle: { release(action: string): void } }
      ).colorpickerOracle.release("refresh"),
    );
    await expect(oracle.locator(`#${id}-revision`)).toHaveText("1");
    await alignAuditViewport(page, oracle, "#colorpicker-audit-host");
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-revision`)).toHaveText("1");
      await expect(side.locator(`#${id} .ant-color-picker-trigger-text`)).toHaveText("Go: #ff4d4f");
      await openPicker(side, id);
      await expect(side.locator(`#${id}-panel-note`)).toHaveValue("Color panel draft");
      await closePicker(side, id, id);
    }
    const view = await fullTail(page, oracle, id, "content-before-remove");
    await oracle.locator(`#${id}-remove`).click();
    const removed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/actions/colorpicker/content-form-region/remove",
    );
    await page.locator(`#${id}-remove`).click();
    expect((await removed).status()).toBe(200);
    await expect(page.locator(`#${id}-removed`)).toHaveText("Removed");
    await oracle.evaluate(() =>
      (
        window as unknown as { colorpickerOracle: { release(action: string): void } }
      ).colorpickerOracle.release("remove"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toHaveText("Removed");
      await expect(side.locator(`#${id}`)).toHaveCount(0);
      await expect(side.locator(`.ant-popover.${id}-owner`)).toHaveCount(0);
    }
    // React retains the same mutable AggregationColor through submit, so
    // rendering the HSB panel populates its cache. The Go Form retains the
    // immutable change snapshot. Verify the complete wire data and check
    // that reading HSB reproduces the actual renderer's cached channels.
    const change = run.ledger.find((entry) => entry.name === `${id}/change`)?.envelope.data as {
      value: unknown;
    };
    const finish = run.ledger.find((entry) => entry.name === "finish")?.envelope.data as {
      values: { accent: unknown };
    };
    expect(finish.values.accent).toEqual(change.value);
    const original = decodeColor(finish.values.accent);
    if (!original) throw Error("missing submitted color");
    expect(encodeColor(original)).toEqual(finish.values.accent);
    const live = restoreColor(original);
    live.toHsb();
    const rendered = snapshotColor(live);
    expect(rendered).toEqual(context.color);
    await healthy(page, oracle, run, (entry) => {
      if (entry.name !== "finish") return entry;
      const data = entry.data as typeof finish;
      return {
        ...entry,
        data: { ...data, values: { ...data.values, accent: encodeColor(rendered) } },
      };
    });
    exact(view.actual, view.expected, "content-before-remove");
  } finally {
    await closeOracle(oracle, run);
  }
});
