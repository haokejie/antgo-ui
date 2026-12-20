import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Diagnostic = { type: "warn" | "error"; args: unknown[] };
type Capture = { diagnostics: Diagnostic[]; changes: string[][] };
const layoutMessages = [
  "Component Token `colorBgBody` of Layout is deprecated. Please use `bodyBg` instead.",
  "Component Token `colorBgHeader` of Layout is deprecated. Please use `headerBg` instead.",
  "Component Token `colorBgTrigger` of Layout is deprecated. Please use `triggerBg` instead.",
] as const;
const skeletonMessages = [
  "Component Token `color` of Skeleton is deprecated. Please use `gradientFromColor` instead.",
  "Component Token `colorGradientEnd` of Skeleton is deprecated. Please use `gradientToColor` instead.",
] as const;
const tokenDiagnostics = (messages: readonly string[]): Diagnostic[] =>
  messages.map((message) => ({ type: "error", args: [`[antgo: theme] ${message}`] }));
async function open(page: Page, view: string, suffix = "") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("[antgo: theme]"))
      recordConsoleError(message, errors);
  });
  await page.addInitScript(() => {
    const capture: Capture = { diagnostics: [], changes: [] };
    (globalThis as unknown as { tokenWarningCapture: Capture }).tokenWarningCapture = capture;
    for (const type of ["warn", "error"] as const) {
      const original = console[type];
      console[type] = (...args: unknown[]) => {
        capture.diagnostics.push({ type, args });
        original.apply(console, args);
      };
    }
    document.addEventListener("antgo:theme-change", (event) => {
      if (event instanceof CustomEvent) capture.changes.push(event.detail.scopes);
    });
  });
  const response = await page.goto(
    `/configuration/token-warnings?csp=strict&view=${view}${suffix}`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function diagnostics(page: Page): Promise<Diagnostic[]> {
  return JSON.parse(
    await page.evaluate(() =>
      JSON.stringify(
        (
          globalThis as unknown as { tokenWarningCapture: Capture }
        ).tokenWarningCapture.diagnostics.filter((item) =>
          String(item.args[0]).startsWith("[antgo"),
        ),
      ),
    ),
  ) as Diagnostic[];
}
async function changes(page: Page, scope: string) {
  return page.evaluate(
    (scope) =>
      (
        globalThis as unknown as { tokenWarningCapture: Capture }
      ).tokenWarningCapture.changes.filter((ids) => ids.includes(scope)).length,
    scope,
  );
}
async function theme(page: Page, scope: string, mode: string) {
  const before = await changes(page, scope);
  await page.locator(`#${scope}-${mode}`).click();
  await expect.poll(() => changes(page, scope)).toBeGreaterThan(before);
}
async function styles(page: Page) {
  return page.locator("head style").evaluateAll((nodes) =>
    nodes.map((node) => ({
      id: node.id,
      text: node.textContent,
      rules: Array.from((node as HTMLStyleElement).sheet?.cssRules ?? [], (rule) => rule.cssText),
    })),
  );
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  await page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const root = document.getElementById(id);
      if (!entry || !root) throw Error("missing runtime entry or public root");
      const module = await import(entry.src);
      await module[action](root);
    },
    { id, action },
  );
}
async function update(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/token-warning-region-development");
  await page.locator("#token-warning-region-editor").fill(mode);
  return response;
}
async function commentCount(page: Page, component?: string) {
  return page.evaluate((component) => {
    const prefix = "antgo-token-consumer ";
    let count = 0;
    const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const data = (node as Comment).data;
      if (
        data.startsWith(prefix) &&
        (!component || JSON.parse(data.slice(prefix.length)).component === component)
      )
        count++;
    }
    return count;
  }, component);
}

test("dynamic legacy tokens warn in consumer order while modern overrides keep computed colors", async ({
  page,
}) => {
  const errors = await open(page, "primary");
  expect(await diagnostics(page)).toEqual([]);
  const root = await page.locator("#token-warning-layout").elementHandle();
  await expect(page.locator("#token-warning-layout")).toHaveCSS(
    "background-color",
    "rgb(237, 242, 250)",
  );
  await theme(page, "token-warning-scope", "legacy");
  expect(await diagnostics(page)).toEqual(
    tokenDiagnostics([...layoutMessages, ...skeletonMessages]),
  );
  await expect(page.locator("#token-warning-layout-header")).toHaveCSS(
    "background-color",
    "rgb(18, 64, 106)",
  );
  await theme(page, "token-warning-scope", "both");
  await expect(page.locator("#token-warning-layout")).toHaveCSS(
    "background-color",
    "rgb(237, 242, 250)",
  );
  await expect(page.locator("#token-warning-layout-header")).toHaveCSS(
    "background-color",
    "rgb(18, 64, 106)",
  );
  await theme(page, "token-warning-scope", "modern");
  await theme(page, "token-warning-scope", "legacy");
  expect(await diagnostics(page)).toEqual(
    tokenDiagnostics([...layoutMessages, ...skeletonMessages]),
  );
  expect(
    await root?.evaluate((node) => node === document.getElementById("token-warning-layout")),
  ).toBe(true);
  expect(errors).toEqual([]);
});

for (const initial of ["legacy", "both", "falsy"])
  test(`SSR ${initial} facts preserve falsy overrides and modern token precedence`, async ({
    page,
  }) => {
    const errors = await open(page, "primary", `&initial=${initial}`);
    const expected = tokenDiagnostics([...layoutMessages, ...skeletonMessages]);
    expect(await diagnostics(page)).toEqual(expected);
    const facts = await page.evaluate(() => {
      const config = JSON.parse(document.getElementById("antgo-config")?.textContent ?? "");
      return config.themes.find(
        (scope: { definition: { id: string } }) => scope.definition.id === "token-warning-scope",
      ).result.tokenWarnings;
    });
    if (initial === "falsy") {
      expect(facts).toEqual({ Layout: layoutMessages, Skeleton: skeletonMessages });
      await expect(page.locator("#token-warning-layout")).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)",
      );
    } else {
      expect(facts).toEqual({ Layout: layoutMessages, Skeleton: skeletonMessages });
      await expect(page.locator("#token-warning-layout")).toHaveCSS(
        "background-color",
        "rgb(237, 242, 250)",
      );
    }
    expect(errors).toEqual([]);
  });

test("strict=false aggregates prop deprecation but token errors use their independent once channel", async ({
  page,
}) => {
  const errors = await open(page, "strict", "&initial=legacy");
  expect(await diagnostics(page)).toEqual([
    ...tokenDiagnostics([...layoutMessages, ...skeletonMessages]),
    {
      type: "warn",
      args: [
        "[antgo] There exists deprecated usage in your code:",
        { Switch: ['`size="default"` is deprecated. Please use `size="medium"` instead.'] },
      ],
    },
  ]);
  await page.locator("#token-warning-strict-switch").click();
  await expect(page.locator("#token-warning-strict-switch")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await theme(page, "token-warning-strict-scope", "modern");
  await theme(page, "token-warning-strict-scope", "legacy");
  expect(await diagnostics(page)).toHaveLength(6);
  expect(errors).toEqual([]);
});

test("transparent Skeleton keeps no element root and public destroy/mount retains page once state", async ({
  page,
}) => {
  const errors = await open(page, "transparent");
  await expect(page.locator("#token-unused-root")).toHaveCount(0);
  expect(
    await page
      .locator("#token-transparent-host")
      .evaluate((host) => [...host.children].map((node) => node.id)),
  ).toEqual(["token-transparent-before", "token-transparent-input", "token-transparent-after"]);
  expect(await commentCount(page)).toBe(1);
  await page.locator("#token-transparent-input").fill("public mount draft");
  await runtime(page, "token-transparent-host", "destroy");
  await theme(page, "token-warning-transparent-scope", "legacy");
  expect(await diagnostics(page)).toEqual([]);
  await runtime(page, "token-transparent-host", "mount");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  await runtime(page, "token-transparent-host", "mount");
  await runtime(page, "token-transparent-host", "destroy");
  await runtime(page, "token-transparent-host", "mount");
  expect(await commentCount(page)).toBe(1);
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  await expect(page.locator("#token-transparent-input")).toHaveValue("保留草稿");
  expect(errors).toEqual([]);
});

test("removing a destroyed transparent consumer leaves no stale declaration for theme changes", async ({
  page,
}) => {
  const errors = await open(page, "transparent");
  await runtime(page, "token-transparent-host", "destroy");
  const host = await page.locator("#token-transparent-host").elementHandle();
  await host?.evaluate((node) => node.remove());
  await theme(page, "token-warning-transparent-scope", "legacy");
  expect(await diagnostics(page)).toEqual([]);
  await host?.evaluate((node) =>
    document.getElementById("token-warning-transparent-scope-panel")?.append(node),
  );
  await runtime(page, "token-transparent-host", "mount");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  expect(errors).toEqual([]);
});

test("Form reset replaces transparent content once and the rebuilt consumer receives later facts", async ({
  page,
}) => {
  const errors = await open(page, "reset");
  await page.locator("#token-warning-reset-input").fill("changed model");
  const old = await page.locator("#token-warning-reset-input").elementHandle();
  await page.locator("#token-warning-reset").click();
  await expect(page.locator("#token-warning-reset-input")).toHaveValue("表单初值");
  expect(
    await old?.evaluate((node) => node === document.getElementById("token-warning-reset-input")),
  ).toBe(false);
  expect(await commentCount(page, "Form")).toBe(1);
  expect(await commentCount(page, "Skeleton")).toBe(1);
  await theme(page, "token-warning-reset-scope", "legacy");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  await page.locator("#token-warning-reset-input").fill("second model");
  await page.locator("#token-warning-reset").click();
  await expect(page.locator("#token-warning-reset-input")).toHaveValue("表单初值");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  expect(await commentCount(page, "Form")).toBe(1);
  expect(await commentCount(page, "Skeleton")).toBe(1);
  expect(errors).toEqual([]);
});

test("Provider-only and failed Go Region renders publish nothing before the next real consumer", async ({
  page,
}) => {
  const errors = await open(page, "region");
  expect(await diagnostics(page)).toEqual([]);
  await page.locator("#token-region-placeholder").fill("preserved placeholder");
  const old = await page.locator("#token-region-placeholder").elementHandle();
  const before = await styles(page);
  for (const mode of ["late", "bad"]) {
    expect((await update(page, mode)).status()).toBe(500);
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(
      await old?.evaluate((node) => node === document.getElementById("token-region-placeholder")),
    ).toBe(true);
    await expect(page.locator("#token-region-placeholder")).toHaveValue("preserved placeholder");
    await expect(page.locator("#token-warning-region")).toHaveAttribute("data-antgo-revision", "1");
    await expect(page.locator("#token-warning-region-editor")).toBeFocused();
    expect(await styles(page)).toEqual(before);
    expect(await diagnostics(page)).toEqual([]);
    errors.length = 0;
  }
  expect((await update(page, "loaded")).status()).toBe(200);
  await expect(page.locator("#token-region-input")).toHaveValue("透明内容草稿");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  expect((await update(page, "layout")).status()).toBe(200);
  await expect(page.locator("#token-region-layout")).toBeVisible();
  expect(await diagnostics(page)).toEqual(
    tokenDiagnostics([...skeletonMessages, ...layoutMessages]),
  );
  expect(errors).toEqual([]);
});

test("late client Region mount failure rolls back comment consumers without consuming warning once", async ({
  page,
}) => {
  const errors = await open(page, "region");
  const old = await page.locator("#token-region-placeholder").elementHandle();
  const before = await styles(page);
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      original.call(this, type, listener, options);
      if (
        this instanceof HTMLInputElement &&
        this.id === "token-region-input" &&
        type === "input"
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("token warning Region mount fault");
      }
    };
  });
  expect((await update(page, "both")).status()).toBe(200);
  await expect.poll(() => errors.join(" ")).toContain("token warning Region mount fault");
  expect(await diagnostics(page)).toEqual([]);
  await expect(page.locator("#token-warning-region")).toHaveAttribute("data-antgo-revision", "1");
  expect(
    await old?.evaluate((node) => node === document.getElementById("token-region-placeholder")),
  ).toBe(true);
  expect(await styles(page)).toEqual(before);
  await expect(page.locator("#token-warning-region-editor")).toBeFocused();
  errors.length = 0;
  await update(page, "loaded");
  await expect(page.locator("#token-region-input")).toBeVisible();
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  await update(page, "layout");
  await expect(page.locator("#token-region-layout")).toBeVisible();
  expect(await diagnostics(page)).toEqual(
    tokenDiagnostics([...skeletonMessages, ...layoutMessages]),
  );
  expect(errors).toEqual([]);
});

test("prepared trigger failure leaks no warnings and successful activation publishes only once", async ({
  page,
}) => {
  const errors = await open(page, "prepared");
  expect(await diagnostics(page)).toEqual([]);
  await expect(page.locator("#token-warning-prepared-input")).toHaveCount(0);
  const before = await styles(page);
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      original.call(this, type, listener, options);
      if (
        this instanceof HTMLInputElement &&
        this.id === "token-warning-prepared-input" &&
        type === "input"
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("token warning prepared mount fault");
      }
    };
  });
  await page.setViewportSize({ width: 550, height: 900 });
  await expect.poll(() => errors.join(" ")).toContain("token warning prepared mount fault");
  await expect(page.locator("#token-warning-prepared-input")).toHaveCount(0);
  await expect(page.locator("#token-warning-prepared-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  expect(await diagnostics(page)).toEqual([]);
  expect(await styles(page)).toEqual(before);
  errors.length = 0;
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#token-warning-prepared-input")).toHaveValue("预备内容");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  await page.locator("#token-warning-prepared-input").fill("discard on hide");
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.locator("#token-warning-prepared-input")).toHaveCount(0);
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#token-warning-prepared-input")).toHaveValue("预备内容");
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  expect(errors).toEqual([]);
});

test("failed theme stylesheet publication restores colors and leaves retry diagnostics publishable", async ({
  page,
}) => {
  const errors = await open(page, "primary");
  const before = await styles(page);
  await page.evaluate(() => {
    const original = CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty = function (name, value, priority) {
      original.call(this, name, value, priority);
      const owner = this.parentRule?.parentStyleSheet?.ownerNode;
      if (
        owner instanceof HTMLStyleElement &&
        owner.id === "antgo-theme-style-token-warning-scope"
      ) {
        CSSStyleDeclaration.prototype.setProperty = original;
        throw Error("token warning theme style fault");
      }
    };
  });
  await page.locator("#token-warning-scope-legacy").click();
  await expect.poll(() => errors.join(" ")).toContain("token warning theme style fault");
  expect(await diagnostics(page)).toEqual([]);
  await expect.poll(() => styles(page)).toEqual(before);
  expect(await changes(page, "token-warning-scope")).toBe(0);
  errors.length = 0;
  await theme(page, "token-warning-scope", "legacy");
  expect(await diagnostics(page)).toEqual(
    tokenDiagnostics([...layoutMessages, ...skeletonMessages]),
  );
  expect(errors).toEqual([]);
});

test("after-dispatch theme failure discards queued token warnings and leaves retry publishable", async ({
  page,
}) => {
  const errors = await open(page, "primary");
  const before = await styles(page);
  const calculations: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/token-warning-theme-development"))
      calculations.push(request.url());
  });
  await page.evaluate(() => {
    const original = document.dispatchEvent;
    document.dispatchEvent = function (event) {
      const result = original.call(this, event);
      if (
        event instanceof CustomEvent &&
        event.type === "antgo:theme-change" &&
        Array.isArray(event.detail?.scopes) &&
        event.detail.scopes.includes("token-warning-scope")
      ) {
        document.dispatchEvent = original;
        throw Error("token warning after-dispatch fault");
      }
      return result;
    };
  });
  await page.locator("#token-warning-scope-legacy").click();
  await expect.poll(() => errors.join(" ")).toContain("token warning after-dispatch fault");
  // The real event was dispatched before the failure; its warning jobs must still roll back.
  expect(await changes(page, "token-warning-scope")).toBe(1);
  expect(await diagnostics(page)).toEqual([]);
  await expect.poll(() => styles(page)).toEqual(before);
  await expect(page.locator("#token-warning-layout")).toHaveCSS(
    "background-color",
    "rgb(237, 242, 250)",
  );
  errors.length = 0;
  await theme(page, "token-warning-scope", "legacy");
  expect(await diagnostics(page)).toEqual(
    tokenDiagnostics([...layoutMessages, ...skeletonMessages]),
  );
  expect(calculations).toEqual([]);
  expect(errors).toEqual([]);
});

test("Go algorithm HTTP facts survive the result cache without rerunning or rewarning", async ({
  page,
}) => {
  const errors = await open(page, "algorithm");
  const requests: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/token-warning-theme-development"))
      requests.push(request.postDataJSON());
  });
  const response = page.waitForResponse("**/actions/token-warning-theme-development");
  await page.locator("#token-warning-go").click();
  const data = await (await response).json();
  expect(data.result.tokenWarnings).toEqual({ Skeleton: [skeletonMessages[0]] });
  expect(data.result.effective.components.Skeleton.algorithm).toEqual({
    mode: "custom",
    names: ["go:warning-tokens@1"],
  });
  await expect.poll(() => diagnostics(page)).toEqual(tokenDiagnostics([skeletonMessages[0]]));
  await theme(page, "token-warning-algorithm-scope", "modern");
  const before = await changes(page, "token-warning-algorithm-scope");
  await page.locator("#token-warning-go").click();
  await expect.poll(() => changes(page, "token-warning-algorithm-scope")).toBeGreaterThan(before);
  expect(requests).toHaveLength(1);
  expect(await diagnostics(page)).toEqual(tokenDiagnostics([skeletonMessages[0]]));
  expect(errors).toEqual([]);
});

for (const kind of ["forged", "duplicate"])
  test(`invalid ${kind} Go theme facts reject atomically and a valid retry still warns`, async ({
    page,
  }) => {
    const errors = await open(page, "algorithm");
    const before = await styles(page);
    await page.route("**/actions/token-warning-theme-development", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      let messages = ["forged token warning"];
      if (kind === "duplicate") messages = [skeletonMessages[0], skeletonMessages[0]];
      data.result.tokenWarnings = { Skeleton: messages };
      await route.fulfill({ response, json: data });
    });
    await page.locator("#token-warning-go").click();
    await expect.poll(() => errors.join(" ")).toContain("theme: invalid token warning message");
    expect(await diagnostics(page)).toEqual([]);
    await expect.poll(() => styles(page)).toEqual(before);
    expect(await changes(page, "token-warning-algorithm-scope")).toBe(0);
    await page.unroute("**/actions/token-warning-theme-development");
    errors.length = 0;
    await page.locator("#token-warning-go").click();
    await expect.poll(() => diagnostics(page)).toEqual(tokenDiagnostics([skeletonMessages[0]]));
    expect(errors).toEqual([]);
  });

test("invalid transparent consumer comment is rejected before Region DOM, CSS or warnings change", async ({
  page,
}) => {
  const errors = await open(page, "region");
  const before = await styles(page);
  const old = await page.locator("#token-region-placeholder").elementHandle();
  await page.locator("#token-region-placeholder").fill("comment admission draft");
  await page.route("**/actions/token-warning-region-development", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.fragments[0].html = (data.fragments[0].html as string).replace(
      /<!--antgo-token-consumer .*?-->/,
      '<!--antgo-token-consumer {"component":"Skeleton","theme":"missing-token-scope"}-->',
    );
    expect(data.fragments[0].html).toContain("missing-token-scope");
    await route.fulfill({ response, json: data });
  });
  await update(page, "loaded");
  await expect.poll(() => errors.join(" ")).toContain("theme: unknown scope missing-token-scope");
  await expect(page.locator("#token-region-input")).toHaveCount(0);
  await expect(page.locator("#token-warning-region")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#token-region-placeholder")).toHaveValue("comment admission draft");
  expect(
    await old?.evaluate((node) => node === document.getElementById("token-region-placeholder")),
  ).toBe(true);
  expect(await styles(page)).toEqual(before);
  expect(await diagnostics(page)).toEqual([]);
  await page.unroute("**/actions/token-warning-region-development");
  errors.length = 0;
  await update(page, "loaded");
  await expect(page.locator("#token-region-input")).toBeVisible();
  expect(await diagnostics(page)).toEqual(tokenDiagnostics(skeletonMessages));
  expect(errors).toEqual([]);
});

test("production omits token facts and consumer markers from pages, Regions and Go responses", async ({
  page,
}) => {
  const errors = await open(page, "transparent", "&initial=legacy&mode=production");
  const configuration = await page.locator("#antgo-config").textContent();
  const config = JSON.parse(configuration ?? "");
  expect(config.development).toBe(false);
  expect(
    config.themes.every(
      (scope: { result: { tokenWarnings?: unknown } }) => scope.result.tokenWarnings === undefined,
    ),
  ).toBe(true);
  await expect(page.locator("[data-antgo-token-consumer]")).toHaveCount(0);
  expect(await commentCount(page)).toBe(0);
  await theme(page, "token-warning-transparent-scope", "both");
  expect(await diagnostics(page)).toEqual([]);
  await page.goto("/configuration/token-warnings?view=region&mode=production&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const region = page.waitForResponse("**/actions/token-warning-region-production");
  await page.locator("#token-warning-region-editor").fill("both");
  const regionData = await (await region).json();
  expect(JSON.stringify(regionData)).not.toContain("tokenWarnings");
  expect(JSON.stringify(regionData)).not.toContain("antgo-token-consumer");
  await expect(page.locator("#token-region-input")).toBeVisible();
  await page.goto("/configuration/token-warnings?view=algorithm&mode=production&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const calculation = page.waitForResponse("**/actions/token-warning-theme-production");
  await page.locator("#token-warning-go").click();
  const data = await (await calculation).json();
  expect(data.result.tokenWarnings).toBeUndefined();
  await expect.poll(() => changes(page, "token-warning-algorithm-scope")).toBe(1);
  expect(await diagnostics(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("390px diagnostics keep the migration table scrollable and prepared input usable", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page, "");
  expect(
    await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
    })),
  ).toEqual({ viewport: 390, document: 390 });
  const table = page.locator(".token-warning-table");
  await expect(table).toHaveCount(1);
  await expect(table).toHaveCSS("overflow-x", "auto");
  const scroll = await table.evaluate((node) => {
    node.scrollLeft = 60;
    return {
      client: node.clientWidth,
      content: node.scrollWidth,
      offset: node.scrollLeft,
    };
  });
  expect(scroll.content).toBeGreaterThan(scroll.client);
  expect(scroll.offset).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.goto("/configuration/token-warnings?csp=strict&view=prepared");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const sider = page.locator("#token-warning-prepared-sider");
  await expect(sider).toHaveAttribute("data-antgo-semantic-state", "true-true");
  const input = page.locator("#token-warning-prepared-input");
  await input.scrollIntoViewIfNeeded();
  const bounds = await input.boundingBox();
  expect(bounds).not.toBeNull();
  if (!bounds) throw Error("prepared input has no bounding box");
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  await input.tap();
  await expect(input).toBeFocused();
  await input.fill("真实触摸预备草稿");
  await expect(input).toHaveValue("真实触摸预备草稿");
  await expect(input).toBeFocused();
  await expect(sider).toHaveAttribute("data-antgo-semantic-state", "true-true");
  expect(
    await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
    })),
  ).toEqual({ viewport: 390, document: 390 });
  expect(errors).toEqual([]);
  await context.close();
});
