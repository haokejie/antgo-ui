import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent, watchControlStyles } from "./component-interaction";

type Locator = ReturnType<Page["locator"]>;

type Entry = {
  path: string;
  data: Record<string, unknown>;
  finished: boolean;
  status?: number;
  body?: string;
  failure?: string;
};
type NormalWindow = Window & { colorpickerNormal: { errors: string[]; csp: string[] } };
async function drag(
  page: Page,
  target: Locator,
  mobile: boolean,
  start: [number, number],
  end: [number, number],
) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw Error("missing actual color drag surface");
  const point = (ratio: [number, number]) => ({
    x: box.x + box.width * ratio[0],
    y: box.y + box.height * ratio[1],
  });
  const from = point(start);
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ ...from, id: 1 }],
      });
      for (let i = 1; i <= 4; i++)
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            {
              ...point([
                start[0] + ((end[0] - start[0]) * i) / 4,
                start[1] + ((end[1] - start[1]) * i) / 4,
              ]),
              id: 1,
            },
          ],
        });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } finally {
      await session.detach();
    }
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 4; i++) {
      const p = point([
        start[0] + ((end[0] - start[0]) * i) / 4,
        start[1] + ((end[1] - start[1]) * i) / 4,
      ]);
      await page.mouse.move(p.x, p.y);
    }
    await page.mouse.up();
    await page.mouse.move(10, 10);
  }
}
for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  const mobile = viewport.width === 390;
  test.describe(`ColorPicker normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile, timezoneId: "UTC" });
    test("six Go color demonstrations, actual drag/touch, gradient, typed Form and Region", async ({
      page,
    }) => {
      test.setTimeout(45_000);
      const errors: string[] = [],
        ledger: Entry[] = [],
        screenshots: string[] = [],
        completed: string[] = [],
        entries = new WeakMap<object, Entry>();
      const picker = (name: string) => page.locator(`#colorpicker-normal-${name}`),
        popup = (name: string) =>
          page.locator(`.ant-popover.colorpicker-normal-${name}-owner:visible`);
      const activate = async (locator: Locator) => {
        if (mobile) await locator.tap();
        else {
          await locator.click();
          await page.mouse.move(10, 10);
        }
      };
      const open = async (name: string) => {
        await activate(picker(name));
        await expect(popup(name)).toHaveCount(1);
        await expect(popup(name)).not.toHaveClass(/\bant-zoom-big-(?:appear|enter)(?:-[\w-]+)?\b/);
        await expect(popup(name)).toHaveCSS("opacity", "1");
      };
      const close = async (name: string) => {
        await activate(picker(name));
        const retained = page.locator(`.ant-popover.colorpicker-normal-${name}-owner`);
        await expect(retained).toHaveCount(1);
        await expect(retained).not.toBeVisible();
        await expect(retained).toHaveClass(/ant-popover-hidden/);
      };
      const snapshot = async (name: string) => {
        await page.locator(`#colorpicker-${name}`).scrollIntoViewIfNeeded();
        await expect(page.locator(`#colorpicker-${name} h3`)).toBeInViewport();
        const filename = test.info().outputPath(`colorpicker-${name}-${viewport.width}.png`);
        await page.screenshot({ path: filename, caret: "initial" });
        screenshots.push(filename);
      };
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      page.on("request", (request) => {
        if (request.method() !== "POST") return;
        const entry: Entry = {
          path: new URL(request.url()).pathname,
          data: request.postDataJSON(),
          finished: false,
        };
        entries.set(request, entry);
        ledger.push(entry);
      });
      page.on("response", async (response) => {
        const entry = entries.get(response.request());
        if (!entry) return;
        entry.status = response.status();
        try {
          entry.body = (await response.body()).toString();
        } catch (error) {
          entry.failure = String(error);
        }
      });
      page.on("requestfinished", (request) => {
        const entry = entries.get(request);
        if (entry) entry.finished = true;
      });
      page.on("requestfailed", (request) => {
        const entry = entries.get(request);
        if (entry) entry.failure = request.failure()?.errorText ?? "unknown request failure";
      });
      await page.addInitScript(() => {
        const state = { errors: [] as string[], csp: [] as string[] };
        (window as unknown as NormalWindow).colorpickerNormal = state;
        document.addEventListener("antgo:error", (event) =>
          state.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          state.csp.push(event.violatedDirective),
        );
      });
      let passed = false,
        metrics: unknown,
        build: string | undefined;
      try {
        const response = await page.goto(
          "/components/color-picker?csp=strict&fixtures=1#colorpicker-basic",
        );
        expect(response?.status()).toBe(200);
        expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
        await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
        build = await page
          .locator("#antgo-config")
          .evaluate((node) => JSON.parse(node.textContent ?? "{}").build as string);
        expect(build).toBeTruthy();
        if (process.env.ANTGO_COLORPICKER_BUILD)
          expect(build).toBe(process.env.ANTGO_COLORPICKER_BUILD);
        await expect(picker("small")).toHaveClass(/ant-color-picker-sm/);
        await expect(picker("disabled")).toHaveClass(/ant-color-picker-trigger-disabled/);
        await activate(picker("disabled"));
        await expect(page.locator(".ant-popover:visible")).toHaveCount(0);
        await open("basic");
        await drag(
          page,
          popup("basic").locator(".ant-color-picker-palette"),
          mobile,
          [0.25, 0.65],
          [0.65, 0.3],
        );
        await expect(picker("basic").locator(".ant-color-picker-trigger-text")).not.toHaveText(
          "#1677FF",
        );
        await close("basic");
        completed.push("single color real mouse/touch palette, size and disabled");
        await snapshot("basic");

        await open("channels");
        await popup("channels").locator(".ant-color-picker-format-select").click();
        await activate(
          page.locator(".ant-select-dropdown:visible").getByText("HEX", { exact: true }),
        );
        await expect(page.locator(".ant-select-dropdown:visible")).toHaveCount(0);
        await popup("channels").locator(".ant-color-picker-hex-input input").fill("ff4d4f");
        await popup("channels").locator(".ant-color-picker-alpha-input input").fill("40");
        await popup("channels").locator(".ant-color-picker-alpha-input input").press("Tab");
        await expect(popup("channels").locator(".ant-color-picker-alpha-input input")).toHaveValue(
          "40%",
        );
        await activate(popup("channels").locator(".ant-color-picker-clear"));
        await expect(picker("channels").locator(".ant-color-picker-trigger-text")).toHaveText(
          "无色",
        );
        await close("channels");
        completed.push("format Select, real HEX Input, alpha InputNumber and cleared Color");

        await open("presets");
        await activate(popup("presets").locator(".ant-color-picker-presets-color").nth(1));
        await expect(picker("presets").locator(".ant-color-picker-trigger-text")).toHaveText(
          "#FF4D4F",
        );
        const gradient = popup("presets")
          .locator(".ant-collapse-header")
          .filter({ hasText: "Gradient" });
        await activate(gradient);
        // A popup above its trigger moves as the preset group expands.
        await expect(gradient).toHaveAttribute("aria-expanded", "true");
        await expect(popup("presets").locator('[class*="motion-collapse-"]')).toHaveCount(0);
        await activate(popup("presets").locator(".ant-color-picker-presets-color").last());
        await expect(
          popup("presets").locator(
            ".ant-color-picker-gradient-slider .ant-color-picker-slider-handle[role=slider]",
          ),
        ).toHaveCount(2);
        await close("presets");
        completed.push("real Collapse and single/gradient presets");

        await open("gradient");
        await expect(
          popup("gradient").locator(
            ".ant-color-picker-gradient-slider .ant-color-picker-slider-handle[role=slider]",
          ),
        ).toHaveCount(2);
        await drag(
          page,
          popup("gradient").locator(".ant-color-picker-gradient-slider"),
          mobile,
          [0, 0.5],
          [0.2, 0.5],
        );
        await expect(page.locator("#colorpicker-normal-gradient-result")).toHaveValue(
          /linear-gradient\(90deg,/,
        );
        await activate(
          popup("gradient").locator(".ant-segmented-item").filter({ hasText: "单色" }),
        );
        await expect(popup("gradient").locator(".ant-color-picker-gradient-slider")).toHaveCount(0);
        await close("gradient");
        completed.push(
          "gradient stop actual drag/touch, one Bind authority and typed CSS callback",
        );
        await snapshot("gradient");

        await open("form-field");
        await activate(popup("form-field").locator(".ant-color-picker-presets-color").nth(1));
        await close("form-field");
        await activate(page.locator("#colorpicker-normal-form-submit"));
        await expect(page.locator("#colorpicker-normal-form-output")).toHaveText(
          "已提交：rgb(255,77,79)",
        );
        completed.push("actual typed Form Submit<Color> and registered single owner");

        await open("content");
        const note = page.locator("#colorpicker-normal-content-panel-note");
        await note.fill("正常颜色面板草稿");
        await activate(popup("content").locator(".ant-color-picker-presets-color").nth(1));
        await expect(picker("content").locator(".ant-color-picker-trigger-text")).toHaveText(
          "Go: #ff4d4f",
        );
        await expect(note).toHaveValue("正常颜色面板草稿");
        await close("content");
        await activate(page.locator("#colorpicker-normal-refresh"));
        await expect(page.locator("#colorpicker-normal-revision")).toHaveText("内容版本：1");
        await open("content");
        await expect(note).toHaveValue("正常颜色面板草稿");
        await close("content");
        await snapshot("content");
        await activate(page.locator("#colorpicker-normal-remove"));
        await expect(page.locator("#colorpicker-normal-removed")).toHaveText("颜色组件已移除");
        await expect(picker("content")).toHaveCount(0);
        await expect(page.locator(".ant-popover.colorpicker-normal-content-owner")).toHaveCount(0);
        completed.push(
          "Go TextRender real HTTP, finite PanelRender/Input, closed-popup drafts, Region and cleanup",
        );

        await expect
          .poll(() => ledger.every((entry) => entry.finished && entry.body !== undefined))
          .toBe(true);
        expect(
          ledger.filter((entry) => entry.path === "/actions/colorpicker/normal/render").length,
        ).toBeGreaterThan(0);
        for (const entry of ledger) {
          expect(entry.failure, entry.path).toBeUndefined();
          expect(entry.status, entry.path).toBe(200);
          const body = JSON.parse(entry.body as string);
          expect(body.outcome).toBe("ok");
          for (const key of [
            "protocol",
            "build",
            "scope",
            "request",
            "sequence",
            "region",
            "revision",
          ])
            expect(body[key], `${entry.path}:${key}`).toEqual(entry.data[key]);
        }
        expect(errors).toEqual([]);
        metrics = await page.evaluate(() => {
          const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
            ids = new Map<string, number>();
          for (const node of document.querySelectorAll("[id]"))
            ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
          return {
            audit: (window as unknown as NormalWindow).colorpickerNormal,
            inline: document.querySelectorAll("[style]").length,
            nonce:
              !!config?.nonce &&
              [...document.querySelectorAll("style")].every(
                (node) => node.nonce === config.nonce && node.sheet !== null,
              ),
            duplicates: [...ids].filter(([, count]) => count > 1),
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
          };
        });
        expect(metrics).toMatchObject({
          audit: { errors: [], csp: [] },
          inline: 0,
          nonce: true,
          duplicates: [],
        });
        const width = metrics as { width: number; scroll: number };
        expect(width.scroll).toBe(width.width);
        passed = true;
      } finally {
        if (!passed && !page.isClosed())
          await page.screenshot({
            path: test.info().outputPath(`colorpicker-normal-failure-${viewport.width}.png`),
          });
        await writeFile(
          test.info().outputPath("colorpicker-normal.json"),
          JSON.stringify(
            {
              kind: "development-normal-demonstrations",
              scope: "Six ordinary ColorPicker examples with actual mouse/touch and Go integration",
              browser: "Browser plugin unavailable; repository headless Playwright",
              status: passed ? "passed" : "failed",
              viewport,
              build,
              errors,
              ledger,
              screenshots,
              completed,
              metrics,
            },
            null,
            2,
          ),
        );
      }
    });
  });
}

test("Showcase ColorPicker repaints the custom trigger locally without remounting", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/color-picker?example=color-picker-demo-trigger",
  );
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const stage = page.locator(".demo-stage");
  const button = stage.getByRole("button", { name: "Open" });
  const color = () => button.evaluate((el) => getComputedStyle(el).backgroundColor);
  const start = await color();
  const node = await button.elementHandle();
  await button.click();
  await page
    .locator(".ant-color-picker-select")
    .first()
    .click({ position: { x: 170, y: 70 } });
  await expect.poll(color).not.toBe(start);
  expect(await node.evaluate((el) => el.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase ColorPicker mirrors live changes from the first control and committed changes from the second", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/color-picker?example=color-picker-demo-controlled",
  );
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  const controls = page.locator(".demo-stage .ant-color-picker-trigger");
  const color = (i: number) =>
    controls
      .nth(i)
      .locator("[data-antgo-colorpicker-trigger-color]")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const palette = page.locator(".ant-color-picker-select:visible");
  const start = await color(0);
  await controls.first().click();
  await palette.click({ position: { x: 100, y: 80 } });
  await expect.poll(() => color(0)).not.toBe(start);
  const next = await color(0);
  await expect.poll(() => color(1)).toBe(next);
  await controls.first().click();
  await expect(palette).toHaveCount(0);
  await controls.nth(1).click();
  await palette.click({ position: { x: 50, y: 20 } });
  await expect.poll(() => color(1)).not.toBe(next);
  await expect.poll(() => color(0)).toBe(await color(1));
  expect(requests).toEqual([]);
  await healthy();
});

for (const width of [979, 390]) {
  test.describe(`ColorPicker gradient stops at ${width}px`, () => {
    const touch = width === 390;
    test.use({ viewport: { width, height: 854 }, hasTouch: touch });
    test("dragging either stop keeps the clear button border stable on every frame", async ({
      page,
    }) => {
      const healthy = await openComponent(
        page,
        "/components/color-picker?example=color-picker-demo-line-gradient",
      );
      const trigger = page.locator(".demo-stage .ant-color-picker-trigger").first();
      await trigger.click({ position: { x: 14, y: 14 } });
      const panel = page.locator(".ant-color-picker-inner-content:visible");
      const bar = panel.locator(".ant-color-picker-gradient-slider");
      const handles = bar.getByRole("slider");
      const clear = panel.getByRole("button", { name: "Clear color" });
      await expect(handles).toHaveCount(2);
      await expect(page.locator(".ant-popover:visible")).not.toHaveClass(
        /ant-zoom-big-(?:appear|enter)/,
      );
      const trace = await clear.evaluateHandle((node) => {
        const read = () => getComputedStyle(node).borderTop;
        const before = read();
        const borders = new Set<string>();
        const transitions = new Set<string>();
        const observe = (event: Event) => {
          if (event instanceof TransitionEvent && event.propertyName.startsWith("border-"))
            transitions.add(event.propertyName);
        };
        node.addEventListener("transitionrun", observe);
        const sample = () => {
          borders.add(read());
          frame = requestAnimationFrame(sample);
        };
        let frame = requestAnimationFrame(sample);
        return () => {
          cancelAnimationFrame(frame);
          node.removeEventListener("transitionrun", observe);
          return { before, borders: [...borders], transitions: [...transitions] };
        };
      });
      await drag(page, bar, touch, [0, 0.5], [0.26, 0.5]);
      await expect(handles.first()).toHaveAttribute("aria-valuenow", "26");
      await drag(page, bar, touch, [1, 0.5], [0.78, 0.5]);
      await expect(handles.last()).toHaveAttribute("aria-valuenow", "78");
      await expect(handles).toHaveCount(2);
      const result = await trace.evaluate((stop) => stop());
      await trace.dispose();
      expect(result.borders).toEqual([result.before]);
      expect(result.transitions).toEqual([]);
      await clear.click();
      await expect(trigger.locator(".ant-color-picker-clear")).toHaveCount(1);
      await healthy();
    });
  });
}

test("ColorPicker keeps the clear button styled as it loses focus and the popup closes", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/color-picker?example=color-picker-demo-allowClear",
  );
  const trigger = page.locator(".demo-stage .ant-color-picker-trigger").first();
  const selector = ".ant-popover .ant-color-picker-clear";
  const clear = page.locator(selector).first();
  await trigger.click();
  await expect(clear).toBeVisible();
  const finish = await watchControlStyles(page, selector);
  await clear.click();
  await expect(trigger.locator(".ant-color-picker-clear")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(clear).toBeHidden();
  expect(await finish()).toEqual({ widths: ["1px"], properties: [] });
  await healthy();
});
