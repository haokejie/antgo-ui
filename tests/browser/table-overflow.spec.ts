import { writeFile } from "node:fs/promises";
import { expect, recordConsoleError, test } from "../../tools/web/testing";

for (const viewport of [
  { width: 1440, height: 1100 },
  { width: 390, height: 844 },
]) {
  test(`Table normal demo avoids extra scroll frames and preserves native body scrolling at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, errors));
    const response = await page.goto("/components/table?csp=strict&fixtures=1");
    expect(response?.status()).toBe(200);
    await expect(page.locator('html[data-antgo-ready="true"]')).toHaveCount(1);
    const frames = await page
      .locator("#table-basic [data-antgo-component=table]")
      .evaluateAll((nodes) =>
        nodes.map((root) => {
          const frame = root.parentElement;
          if (!frame) throw Error("Table demo frame missing");
          const style = getComputedStyle(frame),
            container = root.querySelector(".ant-table-container");
          if (!container) throw Error("Native Table container missing");
          return {
            id: root.id,
            overflowX: style.overflowX,
            overflowY: style.overflowY,
            width: frame.getBoundingClientRect().width,
            clientHeight: frame.clientHeight,
            scrollHeight: frame.scrollHeight,
            shadowBottom: getComputedStyle(container, "::after").bottom,
          };
        }),
      );
    expect(frames.map((frame) => frame.id)).toEqual(["table-normal-basic", "table-normal-empty"]);
    for (const frame of frames) {
      expect(frame.overflowX).toBe("visible");
      expect(frame.overflowY).toBe("visible");
      expect(frame.shadowBottom).toBe("-1px");
    }
    const layout = await page.evaluate(() => ({
      viewport: innerWidth,
      scrollX,
      documentWidth: document.documentElement.scrollWidth,
      basic: document.getElementById("table-basic")?.getBoundingClientRect().toJSON(),
    }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewport);
    expect(layout.basic?.right).toBeLessThanOrEqual(layout.viewport);
    await writeFile(
      test.info().outputPath("initial-layout.json"),
      JSON.stringify({ frames, layout }, null, 2),
    );
    await page.screenshot({
      path: test.info().outputPath(`table-overflow-${viewport.width}.png`),
      caret: "initial",
    });
    const body = page.locator("#table-scroll .ant-table-body");
    await expect(body).toHaveCSS("overflow-y", "scroll");
    await expect(body).toHaveCSS("overflow-x", "auto");
    const dimensions = await body.evaluate((node) => ({
      clientHeight: node.clientHeight,
      scrollHeight: node.scrollHeight,
    }));
    expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);
    await body.hover();
    await page.mouse.wheel(0, 160);
    await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    await page.mouse.wheel(240, 0);
    await expect.poll(() => body.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    expect(await page.locator("[style]").count()).toBe(0);
    expect(errors).toEqual([]);
    await writeFile(
      test.info().outputPath("overflow.json"),
      JSON.stringify({ viewport, frames, dimensions, errors }, null, 2),
    );
  });
}
