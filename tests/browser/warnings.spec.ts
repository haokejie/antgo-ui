import { expect, type Page, test } from "../../tools/web/testing";

type Diagnostic = { type: string; args: unknown[] };
async function open(page: Page, query = "") {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("[antgo: Switch]"))
      faults.push(message.text());
  });
  await page.addInitScript(() => {
    const records: { type: string; args: unknown[] }[] = [];
    (globalThis as unknown as { phase36Diagnostics: typeof records }).phase36Diagnostics = records;
    for (const type of ["warn", "error"] as const) {
      const original = console[type];
      console[type] = (...args: unknown[]) => {
        records.push({ type, args });
        original.apply(console, args);
      };
    }
  });
  const response = await page.goto(`/configuration/warnings?csp=strict${query}`);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return faults;
}
async function diagnostics(page: Page): Promise<Diagnostic[]> {
  // Playwright's object transport drops own __proto__ keys. JSON preserves the console object.
  return JSON.parse(
    await page.evaluate(() =>
      JSON.stringify(
        (globalThis as unknown as { phase36Diagnostics: Diagnostic[] }).phase36Diagnostics,
      ),
    ),
  ) as Diagnostic[];
}
const deprecated = '`size="default"` is deprecated. Please use `size="medium"` instead.';

test("SSR diagnostic documentation exposes its own API example and table", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/configuration/warnings?csp=strict");
  await expect(page.getByRole("heading", { name: "开发诊断", exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Go 用法", exact: true })).toHaveCount(1);
  await expect(page.getByRole("table", { name: "开发诊断参数" })).toContainText(
    "Options.Development",
  );
  await expect(page.getByRole("table", { name: "开发诊断参数" })).toContainText("Warning.Strict");
  await expect(page.locator("pre code")).toContainText("WarningHandler");
  await expect(page.getByText("HTMLType", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "已接入参数", exact: true })).toHaveCount(0);
  await context.close();
});
test("development inherits warning objects and independently deduplicates strict and aggregate output", async ({
  page,
}) => {
  const faults = await open(page);
  expect(await diagnostics(page)).toEqual([
    {
      type: "warn",
      args: ["[antgo] There exists deprecated usage in your code:", { Switch: [deprecated] }],
    },
    { type: "error", args: [`[antgo: Switch] ${deprecated}`] },
  ]);
  for (const id of ["warning-aggregate-a", "warning-strict", "warning-middle", "warning-medium"]) {
    await page.locator(`#${id}`).click();
    await expect(page.locator(`#${id}`)).toHaveAttribute("aria-checked", "true");
  }
  expect((await diagnostics(page)).length).toBe(2);
  expect(faults).toEqual([]);
});
test("modern sizes do not produce warnings, including the compatible middle spelling", async ({
  page,
}) => {
  const faults = await open(page, "&initial=medium");
  expect(await diagnostics(page)).toEqual([]);
  await page.locator("#warning-update").fill("middle");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "middle");
  await page.locator("#warning-update").fill("medium");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "medium");
  expect(await diagnostics(page)).toEqual([]);
  expect(faults).toEqual([]);
});
test("Region restores strict=false and an empty local object restores strict diagnostics", async ({
  page,
}) => {
  const faults = await open(page, "&initial=medium");
  const update = page.locator("#warning-update");
  await update.fill("aggregate");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "aggregate");
  expect((await diagnostics(page)).map((item) => item.type)).toEqual(["warn"]);
  await update.fill("empty");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "empty");
  await update.fill("strict");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "strict");
  await update.fill("aggregate");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "aggregate");
  expect((await diagnostics(page)).map((item) => item.type)).toEqual(["warn", "error"]);
  expect(faults).toEqual([]);
});
test("production suppresses diagnostics in SSR and later Region mounts", async ({ page }) => {
  const faults = await open(page, "&mode=production");
  const production = await page.evaluate(() => ({
    configuration: JSON.parse(document.getElementById("antgo-config")?.textContent ?? ""),
    controls: [...document.querySelectorAll<HTMLElement>('[data-antgo-component="switcher"]')].map(
      (root) => JSON.parse(root.dataset.antgoProps ?? ""),
    ),
  }));
  expect(production.configuration.development).toBe(false);
  expect(production.controls.every((config) => config.warnings === undefined)).toBe(true);
  await page.locator("#warning-update").fill("strict");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "strict");
  expect(await diagnostics(page)).toEqual([]);
  expect(faults).toEqual([]);
});
test("public destroy/mount retains page-level diagnostic caches without duplicate console output", async ({
  page,
}) => {
  const faults = await open(page);
  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const runtime = await import(entry?.src ?? "");
    const panel = document.getElementById("warning-panel");
    if (!panel) throw Error("missing panel");
    runtime.destroy(panel);
    await runtime.mount(panel);
    await runtime.mount(panel);
  });
  expect((await diagnostics(page)).length).toBe(2);
  await page.locator("#warning-aggregate-a").click();
  await expect(page.locator("#warning-aggregate-a")).toHaveAttribute("aria-checked", "true");
  expect(faults).toEqual([]);
});
test("late mount failure discards diagnostics and leaves the next successful warning publishable", async ({
  page,
}) => {
  const faults = await open(page, "&initial=medium");
  await page.locator("#warning-region-switch").click();
  await page.evaluate(() => {
    const add = EventTarget.prototype.addEventListener;
    let once = true;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (
        once &&
        this instanceof HTMLElement &&
        this.id === "warning-region-switch" &&
        type === "keydown"
      ) {
        once = false;
        throw Error("phase36 late warning mount failure");
      }
      return add.call(this, type, listener, options);
    };
  });
  const update = page.locator("#warning-update");
  await update.fill("strict");
  await expect.poll(() => faults.join(" ")).toContain("phase36 late warning mount failure");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "medium");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("aria-checked", "true");
  await expect(update).toBeFocused();
  expect(
    (await diagnostics(page)).filter((item) => String(item.args[0]).startsWith("[antgo")),
  ).toEqual([]);
  faults.length = 0;
  await update.fill("empty");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "empty");
  expect(
    (await diagnostics(page)).filter((item) => String(item.args[0]).startsWith("[antgo:")),
  ).toHaveLength(1);
  expect(faults).toEqual([]);
});
test("aggregate object updates live while usage and breaking diagnostics keep ordinary error behavior", async ({
  page,
}) => {
  const faults = await open(page, "&initial=medium");
  await page.route("**/actions/warning-region", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    const responseHTML = data.fragments[0].html as string;
    const variants = [
      { component: "A", kind: "deprecated", message: "one", strict: false },
      { component: "A", kind: "deprecated", message: "two", strict: false },
      { component: "__proto__", kind: "deprecated", message: "three", strict: false },
      { component: "Switch", kind: "usage", message: "ordinary usage", strict: false },
      { component: "Switch", kind: "breaking", message: "ordinary breaking", strict: false },
    ];
    const updated = await page.evaluate(
      ({ html, warnings }) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        const root = template.content.querySelector<HTMLElement>("[data-antgo-component]");
        if (!root) throw Error("missing response control");
        const config = JSON.parse(root.dataset.antgoProps ?? "");
        config.warnings = warnings;
        root.dataset.antgoProps = JSON.stringify(config);
        return template.innerHTML;
      },
      { html: responseHTML, warnings: variants },
    );
    data.fragments[0].html = updated;
    await route.fulfill({ response, json: data });
  });
  await page.locator("#warning-update").fill("aggregate");
  await expect(page.locator("#warning-region-switch")).toHaveAttribute("title", "aggregate");
  expect(
    await page.evaluate(() => {
      const aggregate = (globalThis as unknown as { phase36Diagnostics: Diagnostic[] })
        .phase36Diagnostics[0]?.args[1];
      return (
        aggregate !== null &&
        typeof aggregate === "object" &&
        Object.hasOwn(aggregate, "__proto__") &&
        Object.getPrototypeOf(aggregate) === null
      );
    }),
  ).toBe(true);
  expect(await diagnostics(page)).toEqual([
    {
      type: "warn",
      args: [
        "[antgo] There exists deprecated usage in your code:",
        { A: ["one", "two"], ["__proto__"]: ["three"] },
      ],
    },
    { type: "error", args: ["[antgo: Switch] ordinary usage"] },
    { type: "error", args: ["[antgo: Switch] ordinary breaking"] },
  ]);
  expect(faults).toEqual([]);
});
test("real touch and dynamic themes preserve state without inline styles or overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const faults = await open(page);
  await page.locator("#warning-aggregate-a").tap();
  await page.locator("#warning-dark").tap();
  await expect(page.locator("#warning-panel")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await expect(page.locator("#warning-aggregate-a")).toHaveAttribute("aria-checked", "true");
  await page.locator("#warning-compact").tap();
  await expect(page.locator("#warning-region-switch")).toHaveCSS("height", "20px");
  expect(await page.evaluate(() => document.querySelectorAll("[style]").length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await diagnostics(page)).length).toBe(2);
  expect(faults).toEqual([]);
  await context.close();
});
