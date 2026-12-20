import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => recordConsoleError(e, errors));
  const response = await page.goto("/components/grid?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  return page.evaluate(
    async ({ id, action }) => {
      const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!url) throw Error("missing entry");
      const m = await import(url);
      await m[action](document.getElementById(id));
    },
    { id, action },
  );
}
async function region(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/grid-regions");
  await page.locator("#grid-region-editor").fill(mode);
  return response;
}
test("Grid SSR keeps highest declared gutter and defers responsive alignment without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/components/grid?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Grid 栅格", exact: true })).toHaveCount(1);
  await expect(page.locator("#grid-responsive-row")).toHaveCSS("margin-inline-start", "-24px");
  await expect(page.locator("#grid-responsive-a")).toHaveCSS("padding-inline-start", "24px");
  await expect(page.locator("#grid-responsive-row")).not.toHaveClass(
    /ant-row-top|ant-row-bottom|ant-row-center/,
  );
  await expect(page.locator("template#grid-observer")).toHaveCount(1);
  for (const selector of ["#grid-responsive-row", "#grid-responsive-a"])
    await expect(page.locator(selector)).toHaveClass(/\bcss-13xtzji\b/);
  await expect(page.locator("#grid-screen-xs")).not.toBeChecked();
  await expect(page.locator("pre code")).toContainText("grid.Row");
  await context.close();
});
test("seven breakpoints update Row, Col and model at their real boundaries @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  for (const [width, point, span, gap] of [
    [390, "xs", 24, 4],
    [575, "xs", 24, 4],
    [576, "sm", 18, 0],
    [767, "sm", 18, 0],
    [768, "md", 12, 12],
    [991, "md", 12, 12],
    [992, "lg", 8, 12],
    [1199, "lg", 8, 12],
    [1200, "xl", 6, 12],
    [1599, "xl", 6, 12],
    [1600, "xxl", 4, 12],
    [1919, "xxl", 4, 12],
    [1920, "xxxl", 3, 24],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator("#grid-responsive-row")).toHaveAttribute(
      "data-antgo-semantic-state",
      point,
    );
    await expect(page.locator("#grid-responsive-a")).toHaveCSS("padding-inline-start", `${gap}px`);
    const basis = await page
      .locator("#grid-responsive-a")
      .evaluate((e) => parseFloat(getComputedStyle(e).flexBasis));
    expect(basis).toBeCloseTo((span / 24) * 100, 3);
    await expect(page.locator(`#grid-screen-${point}`)).toBeChecked();
    await expect(page.locator("#grid-screen-reply")).toHaveValue(/^\{/);
    await expect
      .poll(async () => JSON.parse(await page.locator("#grid-screen-reply").inputValue())[point])
      .toBe(true);
  }
  await expect(page.locator("#grid-responsive-row")).toHaveClass(/grid-caller/);
  expect(errors).toEqual([]);
});
test("Grid global media minima differ from observer screen thresholds", async ({ page }) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const errors = await open(page);
  await expect(page.locator("#grid-global-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  await expect(page.locator("#grid-global-col")).toHaveCSS("flex-basis", "50%");
  await expect(page.locator("#grid-global-col")).toHaveCSS("padding-inline-start", "0px");
  await expect(page.locator("#grid-cache-col")).toHaveCSS("flex-basis", "25%");
  expect(errors).toEqual([]);
});
test("flex, shorthand order and responsive custom variables keep native priority", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#grid-flex-fixed")).toHaveCSS("flex", "0 0 120px");
  await expect(page.locator("#grid-flex-auto")).toHaveCSS("flex", "1 1 auto");
  await expect(page.locator("#grid-flex-two")).toHaveCSS("flex", "2 2 auto");
  await expect(page.locator("#grid-flex-auto")).toHaveCSS("min-width", "0px");
  await expect(page.locator("#grid-style-row")).toHaveCSS("margin-inline-start", "3px");
  await expect(page.locator("#grid-style-col")).toHaveCSS("padding-inline-start", "9px");
  await expect(page.locator("#grid-style-col")).toHaveCSS("padding-inline-end", "3px");
  await expect(page.locator("#grid-style-col")).toHaveCSS("flex", "1 1 auto");
  expect(
    await page
      .locator("#grid-style-col")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--ant-col-sm-flex").trim()),
  ).toBe("2 2 auto");
  await expect(page.locator("#grid-style-local-row")).toHaveCSS("margin-inline-start", "7px");
  await expect(page.locator("#grid-style-local-row")).toHaveCSS("row-gap", "3px");
  await expect(page.locator("#grid-style-local-col")).toHaveCSS("padding-inline-start", "7px");
  await expect(page.locator("#grid-style-local-col")).toHaveCSS("padding-inline-end", "7px");
  expect(errors).toEqual([]);
});
test("nested Row resets layout while Compact retains independent ownership", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#grid-outer-col")).toHaveCSS("padding-inline-start", "12px");
  await expect(page.locator("#grid-inner-col")).toHaveCSS("padding-inline-start", "0px");
  await expect(page.locator("#grid-compact-input")).toHaveCSS("height", "24px");
  await expect(page.locator("#grid-compact-input")).toHaveAttribute(
    "data-antgo-compact-first",
    "true",
  );
  expect(errors).toEqual([]);
});
test("Grid font overrides inherit host line-height and RTL classes preserve host direction", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["grid-host-row", "grid-host-col"]) {
    await expect(page.locator(`#${id}`)).toHaveCSS("font-size", "19px");
    await expect(page.locator(`#${id}`)).toHaveCSS("line-height", "38px");
    await expect(page.locator(`#${id}`)).toHaveCSS("color", "rgb(1, 2, 3)");
    await expect(page.locator(`#${id}`)).toHaveCSS("direction", "rtl");
  }
  await expect(page.locator("#grid-rtl-class")).toHaveClass(/ant-row-rtl/);
  await expect(page.locator("#grid-rtl-class-col")).toHaveCSS("direction", "ltr");
  await expect(page.locator("#grid-dir-col")).toHaveCSS("direction", "rtl");
  expect(errors).toEqual([]);
});
test("Regions restore each target current gutter and preserve keyed drafts", async ({ page }) => {
  const errors = await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#grid-live-first")).toHaveCSS("padding-inline-start", "4px");
  await page.locator("#grid-draft-first").fill("新的草稿");
  expect((await region(page, "span")).status()).toBe(200);
  const rowWidth = (await page.locator("#grid-live-row").boundingBox())?.width ?? 0;
  expect(rowWidth).toBeGreaterThan(0);
  expect((await page.locator("#grid-live-first").boundingBox())?.width).toBeCloseTo(
    rowWidth / 2,
    0,
  );
  await expect(page.locator("#grid-live-first")).toHaveCSS("padding-inline-start", "4px");
  await expect(page.locator("#grid-live-last")).toHaveCSS("padding-inline-start", "6px");
  await expect(page.locator("#grid-draft-first")).toHaveValue("新的草稿");
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(page.locator("#grid-live-first")).toHaveCSS("padding-inline-start", "20px");
  expect((await region(page, "flex")).status()).toBe(200);
  await expect(page.locator("#grid-live-first")).toHaveCSS("padding-inline-start", "20px");
  expect((await region(page, "nested")).status()).toBe(200);
  await expect(page.locator("#grid-live-first")).toHaveCSS("padding-inline-start", "0px");
  expect((await region(page, "again")).status()).toBe(200);
  await expect(page.locator("#grid-live-first")).toHaveCSS("padding-inline-start", "20px");
  await expect(page.locator("#grid-region-editor")).toBeFocused();
  expect(errors).toEqual([]);
});
test("dynamic breakpoints refresh the mounted Row while Col keeps its numeric CSS media", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const errors = await open(page);
  const themed = [page.locator("#grid-cache-row"), page.locator("#grid-cache-col")];
  for (const node of themed) await expect(node).toHaveClass(/\bcss-wtzu5g\b/);
  await expect(page.locator("#grid-cache-row")).toHaveAttribute("data-antgo-semantic-state", "xs");
  await expect(page.locator("#grid-cache-col")).toHaveCSS("padding-inline-start", "4px");
  await page.locator("#grid-theme-breakpoint").click();
  await expect(page.locator("#grid-cache-row")).toHaveClass(/grid-new-key/);
  for (const node of themed) {
    await expect(node).toHaveClass(/\bcss-13xtzji\b/);
    await expect(node).not.toHaveClass(/\bcss-wtzu5g\b/);
  }
  await expect(page.locator("#grid-cache-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  await expect(page.locator("#grid-cache-col")).toHaveCSS("padding-inline-start", "0px");
  await expect(page.locator("#grid-cache-col")).toHaveCSS("flex-basis", "25%");
  await page.setViewportSize({ width: 580, height: 900 });
  await expect(page.locator("#grid-cache-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  await expect(page.locator("#grid-cache-col")).toHaveCSS("flex-basis", "50%");
  const response = page.waitForResponse("**/actions/grid-remount");
  await page.locator("#grid-cache-editor").fill("remount");
  expect((await response).status()).toBe(200);
  await expect(page.locator("#grid-cache-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  await expect(page.locator("#grid-cache-col")).toHaveCSS("flex-basis", "50%");
  await expect(page.locator("#grid-cache-row")).toHaveClass(/grid-caller/);
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(page.locator("#grid-cache-row")).toHaveAttribute("data-antgo-semantic-state", "sm");
  expect(errors).toEqual([]);
});
test("explicit Grid remount reads the new Row queries and preserves Col media", async ({
  page,
}) => {
  await page.setViewportSize({ width: 580, height: 900 });
  const errors = await open(page);
  await expect(page.locator("#grid-cache-row")).toHaveAttribute("data-antgo-semantic-state", "sm");
  await page.locator("#grid-theme-breakpoint").click();
  await expect(page.locator("#grid-cache-row")).toHaveClass(/grid-new-key/);
  await expect(page.locator("#grid-cache-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  await runtime(page, "grid-cache-row", "destroy");
  await runtime(page, "grid-cache-row", "mount");
  await expect(page.locator("#grid-cache-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  await expect(page.locator("#grid-cache-col")).toHaveCSS("flex-basis", "50%");
  expect(errors).toEqual([]);
});
test("component font updates use nonce styles and leave numeric media unchanged", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#grid-theme-font").click();
  await expect(page.locator("#grid-cache-row")).toHaveCSS("font-size", "19px");
  await expect(page.locator("#grid-cache-col")).toHaveCSS("font-size", "19px");
  expect(
    await page
      .locator("style[data-antgo-component-style]")
      .evaluateAll((nodes) =>
        nodes.every(
          (n) => (n as HTMLStyleElement).nonce === document.getElementById("antgo-config")?.nonce,
        ),
      ),
  ).toBe(true);
  await expect(page.locator('[data-antgo-component="grid"][style]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
for (const fault of ["owner", "point", "gutter", "missing"] as const)
  test(`invalid Grid ${fault} layout rejects without replacing either Region`, async ({ page }) => {
    const errors = await open(page);
    await page
      .locator("#grid-live-first")
      .evaluate((e) => ((window as unknown as Record<string, unknown>).gridOld = e));
    await page.route("**/actions/grid-regions", async (route) => {
      const data = route.request().postDataJSON();
      const layout = data.context.layouts["grid-region-last"];
      if (fault === "missing") delete data.context.layouts["grid-region-last"];
      else if (fault === "owner") layout.grid.owner = "wrong";
      else if (fault === "point") layout.grid.point = "bad";
      else layout.grid.horizontal = { scalar: { text: "1px;display:none" } };
      await route.continue({ postData: JSON.stringify(data) });
    });
    expect((await region(page, "span")).status()).toBe(fault === "owner" ? 200 : 400);
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(
      await page
        .locator("#grid-live-first")
        .evaluate((e) => e === (window as unknown as Record<string, unknown>).gridOld),
    ).toBe(true);
    await expect(page.locator("#grid-region-editor")).toBeFocused();
  });
test("independent native Grid vectors compare every selected computed property", async ({
  page,
  context,
  browserName,
}) => {
  const errors = await open(page);
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/grid.json"), "utf8"),
  ) as {
    cases: {
      id: string;
      group: string;
      viewport: { width: number; height: number };
      parts: {
        target: string;
        name: string;
        tag: string;
        computed: Record<string, string>;
        notComputed?: Record<string, string>;
        classContains?: string[];
        classNotContains?: string[];
      }[];
      expectedScreens?: Record<string, boolean>;
    }[];
  };
  // Firefox serializes flex-flow without the default direction or wrap.
  // Recompute only the shorthand from the locked fixture in a blank document.
  const flows = new Set(
    fixture.cases.flatMap((row) =>
      row.parts.flatMap((part) => (part.computed["flex-flow"] ? [part.computed["flex-flow"]] : [])),
    ),
  );
  const serialized = new Map<string, string>();
  if (browserName === "firefox") {
    const reference = await context.newPage();
    try {
      for (const flow of flows) {
        serialized.set(
          flow,
          await reference.evaluate((value) => {
            const box = document.body.appendChild(document.createElement("div"));
            box.style.flexFlow = value;
            if (!box.style.flexFlow) throw Error("invalid fixture flex-flow");
            const result = getComputedStyle(box).flexFlow;
            box.remove();
            return result;
          }, flow),
        );
      }
    } finally {
      await reference.close();
    }
  }
  await page.locator("#grid-audit-details summary").click();
  for (const row of fixture.cases) {
    const current = row.group === "theme" ? await context.newPage() : page;
    if (current !== page) {
      current.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text());
      });
      current.on("pageerror", (e) => errors.push(e.message));
      await current.goto(`/components/grid?csp=strict&audit=${row.id}`);
      await expect(current.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await current.locator("#grid-audit-details summary").click();
    }
    const id = row.group === "viewport" ? "responsive" : row.id;
    await current.setViewportSize(row.viewport);
    if (row.expectedScreens)
      await expect
        .poll(async () =>
          Object.fromEntries(
            await Promise.all(
              Object.keys(row.expectedScreens ?? {}).map(async (p) => [
                p,
                await current.locator(`#grid-audit-screen-${id}-${p}`).isChecked(),
              ]),
            ),
          ),
        )
        .toEqual(row.expectedScreens);
    for (const part of row.parts) {
      const root = current.locator(`#grid-audit-${id}-${part.target}-${part.name}`);
      await expect(root).toHaveJSProperty("tagName", part.tag);
      const computed = { ...part.computed };
      const flow = computed["flex-flow"];
      if (flow) {
        const [direction, wrap] = flow.split(" ");
        if (!direction || !wrap) throw Error("incomplete fixture flex-flow");
        computed["flex-direction"] = direction;
        computed["flex-wrap"] = wrap;
        if (browserName === "firefox") {
          const expected = serialized.get(flow);
          if (!expected) throw Error("missing Firefox flex-flow serialization");
          computed["flex-flow"] = expected;
        }
      }
      await expect
        .poll(
          () =>
            root.evaluate((e, expected) => {
              const css = getComputedStyle(e);
              return Object.fromEntries(
                Object.keys(expected).map((name) => [name, css.getPropertyValue(name)]),
              );
            }, computed),
          { message: `${row.id}/${part.target}-${part.name}` },
        )
        .toEqual(computed);
      for (const [name, value] of Object.entries(part.notComputed ?? {}))
        await expect(root).not.toHaveCSS(name, value);
      const classes = (await root.getAttribute("class"))?.split(/\s+/) ?? [];
      for (const name of part.classContains ?? []) expect(classes).toContain(name);
      for (const name of part.classNotContains ?? []) expect(classes).not.toContain(name);
    }
    if (current !== page) await current.close();
  }
  expect(fixture.cases).toHaveLength(56);
  expect(errors).toEqual([]);
});
test("touch Grid demo and expanded audit scroll internally without page overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  await page.locator("#grid-theme-compact").tap();
  await page.locator("#grid-audit-details summary").tap();
  const scroller = page.locator(".demo-grid-audit-scroll");
  expect(await scroller.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  await scroller.evaluate((e) => (e.scrollLeft = 100));
  expect(await scroller.evaluate((e) => e.scrollLeft)).toBe(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#grid-audit-details summary").tap();
  expect(errors).toEqual([]);
  await context.close();
});

test("external destroy and remount reuse the first numeric profile and restore responsive ownership", async ({
  page,
}) => {
  const errors = await open(page);
  await runtime(page, "grid-global-row", "destroy");
  await runtime(page, "grid-global-row", "mount");
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#grid-global-col")).toHaveCSS("flex-basis", "50%");
  await expect(page.locator("#grid-global-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "none",
  );
  expect(errors).toEqual([]);
});
test("missing Row context in a returned Col rejects and rolls back both targets", async ({
  page,
}) => {
  const errors = await open(page);
  await page
    .locator("#grid-live-first")
    .evaluate((e) => ((window as unknown as Record<string, unknown>).gridOld = e));
  await page.route("**/actions/grid-regions", async (route) => {
    const data = route.request().postDataJSON();
    delete data.context.layouts["grid-region-last"].grid;
    await route.continue({ postData: JSON.stringify(data) });
  });
  expect((await region(page, "span")).status()).toBe(200);
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  expect(
    await page
      .locator("#grid-live-first")
      .evaluate((e) => e === (window as unknown as Record<string, unknown>).gridOld),
  ).toBe(true);
  await expect(page.locator("#grid-region-editor")).toBeFocused();
});
test("late component stylesheet insertion fault rolls back Regions and all managed head positions", async ({
  page,
}) => {
  const errors = await open(page);
  const before = await page.evaluate(() => {
    const original = Element.prototype.append;
    (window as unknown as Record<string, unknown>).gridAppend = original;
    (window as unknown as Record<string, unknown>).gridOld =
      document.getElementById("grid-live-first");
    let failed = false;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      original.apply(this, nodes);
      if (
        !failed &&
        nodes.some(
          (n) =>
            n instanceof HTMLStyleElement && n.dataset.antgoComponentStyle === "grid-live-last",
        )
      ) {
        failed = true;
        throw Error("grid component append fault");
      }
    };
    return [...document.head.querySelectorAll("style")].map((n) => ({
      id: n.id,
      text: n.textContent,
    }));
  });
  await region(page, "nested");
  await expect.poll(() => errors.some((e) => e.includes("grid component append fault"))).toBe(true);
  expect(
    await page
      .locator("#grid-live-first")
      .evaluate((e) => e === (window as unknown as Record<string, unknown>).gridOld),
  ).toBe(true);
  expect(
    await page.evaluate(() =>
      [...document.head.querySelectorAll("style")].map((n) => ({ id: n.id, text: n.textContent })),
    ),
  ).toEqual(before);
  await expect(page.locator("#grid-region-editor")).toBeFocused();
  await page.evaluate(() => {
    Element.prototype.append = (window as unknown as Record<string, unknown>)
      .gridAppend as typeof Element.prototype.append;
  });
});
for (const fault of ["add", "remove"] as const)
  test(`media ${fault} after-original failure cleans every resource and permits a correct remount`, async ({
    page,
  }) => {
    const errors = await open(page);
    if (fault === "add") await runtime(page, "grid-global-row", "destroy");
    const result = await page.evaluate(async (fault) => {
      const proto = Object.getPrototypeOf(
        window.matchMedia("(min-width: 500px)"),
      ) as MediaQueryList;
      const originalAdd = proto.addEventListener;
      const originalRemove = proto.removeEventListener;
      let failed = false;
      const current = new Set<MediaQueryList>();
      proto.addEventListener = function (...args: Parameters<MediaQueryList["addEventListener"]>) {
        originalAdd.apply(this, args);
        current.add(this);
        if (fault === "add" && !failed && this.media.includes("600px")) {
          failed = true;
          throw Error("grid media add fault");
        }
      };
      proto.removeEventListener = function (
        ...args: Parameters<MediaQueryList["removeEventListener"]>
      ) {
        originalRemove.apply(this, args);
        current.delete(this);
        if (fault === "remove" && !failed && this.media.includes("600px")) {
          failed = true;
          throw Error("grid media remove fault");
        }
      };
      const before = [...document.head.querySelectorAll("style")].map((n) => n.id);
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!entry) throw Error("missing entry");
      const m = await import(entry);
      let error = "";
      try {
        await m[fault === "add" ? "mount" : "destroy"](document.getElementById("grid-global-row"));
      } catch (e) {
        error = String(e);
      } finally {
        proto.addEventListener = originalAdd;
        proto.removeEventListener = originalRemove;
      }
      return {
        error,
        before,
        after: [...document.head.querySelectorAll("style")].map((n) => n.id),
      };
    }, fault);
    expect(result.error).toContain(`grid media ${fault} fault`);
    expect(result.after).toEqual(result.before);
    if (fault === "add") await runtime(page, "grid-global-row", "mount");
    await page.setViewportSize({ width: 610, height: 900 });
    await expect(page.locator("#grid-global-row")).toHaveAttribute(
      "data-antgo-semantic-state",
      "sm",
    );
    expect(errors).toEqual([]);
  });

test("equal media queries deduplicate listeners and preserve simultaneous XS and min matches", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    const active: Record<string, number> = {};
    (window as unknown as Record<string, unknown>).gridMedia = active;
    window.matchMedia = (query: string) => {
      const mql = original(query);
      const add = mql.addEventListener.bind(mql),
        remove = mql.removeEventListener.bind(mql);
      mql.addEventListener = (...args: Parameters<MediaQueryList["addEventListener"]>) => {
        active[query] = (active[query] ?? 0) + 1;
        add(...args);
      };
      mql.removeEventListener = (...args: Parameters<MediaQueryList["removeEventListener"]>) => {
        active[query] = (active[query] ?? 0) - 1;
        remove(...args);
      };
      return mql;
    };
  });
  const errors = await open(page);
  await page.setViewportSize({ width: 575, height: 900 });
  await expect(page.locator("#grid-equal-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "md-xs",
  );
  await expect(page.locator("#grid-equal-col")).toHaveCSS("padding-inline-start", "12px");
  expect(
    await page.evaluate(
      () =>
        (window as unknown as Record<string, Record<string, number>>).gridMedia?.[
          "(min-width: 575px)"
        ],
    ),
  ).toBe(1);
  await runtime(page, "grid-equal-row", "destroy");
  expect(
    await page.evaluate(
      () =>
        (window as unknown as Record<string, Record<string, number>>).gridMedia?.[
          "(min-width: 575px)"
        ],
    ),
  ).toBe(0);
  await runtime(page, "grid-equal-row", "mount");
  await page.setViewportSize({ width: 574, height: 900 });
  await expect(page.locator("#grid-equal-row")).toHaveAttribute("data-antgo-semantic-state", "xs");
  await expect(page.locator("#grid-equal-col")).toHaveCSS("padding-inline-start", "4px");
  expect(errors).toEqual([]);
});
test("observer publishes one initial typed callback, ignores unchanged screens and stops after destroy", async ({
  page,
}) => {
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/grid-breakpoint")) calls++;
  });
  const errors = await open(page);
  await expect.poll(() => calls).toBe(1);
  await expect(page.locator("#grid-screen-reply")).toHaveValue(/"lg":true/);
  await page.setViewportSize({ width: 1450, height: 900 });
  await expect(page.locator("#grid-responsive-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "xl",
  );
  expect(calls).toBe(1);
  await runtime(page, "grid-observer", "destroy");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#grid-responsive-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "xs",
  );
  expect(calls).toBe(1);
  await runtime(page, "grid-observer", "mount");
  await expect.poll(() => calls).toBe(2);
  await expect(page.locator("#grid-screen-xs")).toBeChecked();
  expect(errors).toEqual([]);
});
test("tampered Row CSS owner marker rejects before mount and can be restored", async ({ page }) => {
  const errors = await open(page);
  await runtime(page, "grid-global-row", "destroy");
  await page.locator("#grid-global-row").evaluate((e) => (e.dataset.antgoGridRow = "other"));
  await expect(runtime(page, "grid-global-row", "mount")).rejects.toThrow("missing Row owner");
  await page.locator("#grid-global-row").evaluate((e) => (e.dataset.antgoGridRow = e.id));
  await runtime(page, "grid-global-row", "mount");
  expect(errors).toEqual([]);
});

test("a failed initial numeric profile is discarded and a later mount uses its own media", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const errors = await open(page);
  await page.evaluate(() => {
    const original = Element.prototype.append;
    (window as unknown as Record<string, unknown>).gridAppend = original;
    let failed = false;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      original.apply(this, nodes);
      if (
        !failed &&
        nodes.some(
          (n) =>
            n instanceof HTMLStyleElement &&
            n.dataset.antgoComponentStyle === "grid-live-last:layout",
        )
      ) {
        failed = true;
        throw Error("grid unpublished media fault");
      }
    };
  });
  expect((await region(page, "local500")).status()).toBe(200);
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  await expect(page.locator("#grid-live-first")).toHaveClass(/ant-col/);
  await page.evaluate(() => {
    Element.prototype.append = (window as unknown as Record<string, unknown>)
      .gridAppend as typeof Element.prototype.append;
  });
  expect((await region(page, "local600")).status()).toBe(200);
  await expect(page.locator("#grid-live-first")).toHaveClass(/tentative-col/);
  await expect(page.locator("#grid-live-first")).toHaveCSS("flex-basis", "25%");
});
test("late failed observer publication sends no transient Go callback", async ({ page }) => {
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/grid-breakpoint")) calls++;
  });
  const errors = await open(page);
  await expect.poll(() => calls).toBe(1);
  await page.evaluate(() => {
    const original = Element.prototype.append;
    (window as unknown as Record<string, unknown>).gridAppend = original;
    let failed = false;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      original.apply(this, nodes);
      if (
        !failed &&
        nodes.some(
          (n) =>
            n instanceof HTMLStyleElement && n.dataset.antgoComponentStyle === "grid-live-last",
        )
      ) {
        failed = true;
        throw Error("grid observer publication fault");
      }
    };
  });
  await region(page, "observer");
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  await expect(page.locator("#grid-region-observer-first")).toHaveCount(0);
  expect(calls).toBe(1);
  await page.evaluate(() => {
    Element.prototype.append = (window as unknown as Record<string, unknown>)
      .gridAppend as typeof Element.prototype.append;
  });
  await region(page, "observer");
  await expect.poll(() => calls).toBe(3);
});

test("Showcase Grid changes gutter and column count locally", async ({ page }) => {
  const healthy = await openComponent(page, "/components/grid?example=grid-demo-playground");
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.url());
  });
  const sample = page.locator("#grid-playground");
  const cells = sample.locator(".demo-grid-playground-row > .ant-col:visible");
  await expect(cells).toHaveCount(8);
  const first = await cells.first().elementHandle();
  await sample.getByRole("slider", { name: "Horizontal Gutter (px)" }).press("ArrowRight");
  await expect(cells.first()).toHaveCSS("padding-left", "12px");
  await sample.getByRole("slider", { name: "Vertical Gutter (px)" }).press("ArrowRight");
  await expect(sample.locator(".demo-grid-playground-row")).toHaveCSS("row-gap", "24px");
  await sample.getByRole("slider", { name: "Column Count" }).press("ArrowRight");
  await expect(cells).toHaveCount(12);
  await expect(sample.locator("code")).toContainText("Gutter: [24, 24] · Span: 4");
  expect(await first.evaluate((n) => n.isConnected)).toBe(true);
  expect(requests).toEqual([]);
  await healthy();
});
