import type { PageConfig, SpinDefaults } from "../../internal/browser/generated/protocol";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; pageErrors: string[] };
const url = "/components/spin/defaults?csp=strict";
const root = (page: Page, id: string) => page.locator(`#${id}`);
const custom = (page: Page, id: string) => root(page, id).locator("[data-spin-default-source]");
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, log.errors);
  });
  return log;
}
function healthy(log: Health) {
  expect(log.errors).toEqual([]);
  expect(log.pageErrors).toEqual([]);
}
async function navigate(page: Page, app = "a") {
  const response = await page.goto(`${url}&app=${app}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function open(page: Page, app = "a") {
  const log = watch(page);
  await navigate(page, app);
  return log;
}
async function source(page: Page, id: string, origin: string, percent: string | null = "37") {
  const node = custom(page, id);
  await expect(node).toHaveCount(1);
  await expect(node).toHaveAttribute("data-spin-default-source", origin);
  await expect(node).toHaveAttribute("aria-label", `加载指示器 ${origin}`);
  if (percent === null) expect(await node.getAttribute("percent")).toBeNull();
  else await expect(node).toHaveAttribute("percent", percent);
  await expect(root(page, id).locator(".ant-spin-dot-item")).toHaveCount(0);
}
async function empty(page: Page, id: string) {
  await expect(custom(page, id)).toHaveCount(0);
  await expect(root(page, id).locator(".ant-spin-dot-item")).toHaveCount(0);
  await expect(root(page, id).getByRole("progressbar", { includeHidden: true })).toHaveCount(0);
}
async function dots(page: Page, id: string, percent: string | null = null) {
  await expect(custom(page, id)).toHaveCount(0);
  await expect(root(page, id).locator(".ant-spin-dot-item")).toHaveCount(4);
  const progress = root(page, id).getByRole("progressbar", { includeHidden: true });
  if (percent === null) await expect(progress).toHaveCount(0);
  else await expect(progress).toHaveAttribute("aria-valuenow", percent);
}
async function wire(page: Page) {
  const json = await root(page, "antgo-config").textContent();
  if (!json) throw Error("missing PageConfig");
  return JSON.parse(json) as PageConfig;
}
function providerDefaults(config: PageConfig): SpinDefaults {
  const defaults = config.themes.find(
    (scope) => scope.definition.id === "spin-default-provider-scope",
  )?.definition.config.spin;
  if (!defaults?.indicator) throw Error("missing finite Provider indicator");
  return defaults;
}
async function replace(page: Page, mode: string, app = "a") {
  const region = root(page, "spin-default-region"),
    revision = Number(await region.getAttribute("data-antgo-revision"));
  const response = page.waitForResponse(`**/actions/spin-defaults-${app}`);
  await root(page, "spin-default-request").fill(mode);
  expect((await response).status()).toBe(200);
  await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
  await expect(root(page, "spin-default-version")).toHaveText(mode);
}
async function runtime(page: Page, action: "mount" | "destroy", id: string) {
  await page.evaluate(
    async ({ action, id }) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
        node = document.getElementById(id);
      if (!script || !node) throw Error("missing public runtime/root");
      const module = await import(script.src);
      await module[action](node);
    },
    { action, id },
  );
}

test("App indicator SSR has three priority levels and a dedicated public example", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false }),
    page = await context.newPage();
  expect((await page.goto(url))?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "Spin App 默认指示器", exact: true }),
  ).toHaveCount(1);
  await expect(root(page, "spin-default-example")).toContainText("SpinIndicator:");
  const api = root(page, "spin-default-api");
  await expect(api.locator("tbody tr td:first-child")).toHaveText([
    "Props.Indicator / RenderIndicator / EmptyIndicator",
    "SpinConfig.Indicator / EmptyIndicator",
    "Options.SpinIndicator / EmptySpinIndicator",
  ]);
  await expect(api.locator("tbody tr").nth(1)).toContainText("content.Use(ref)");
  for (const [id, origin] of [
    ["app", "a"],
    ["provider", "provider"],
    ["provider-reset", "a"],
    ["local", "local"],
    ["local-null", "provider"],
  ]) {
    const node = custom(page, `spin-default-${id}`);
    await expect(node).toHaveAttribute("data-spin-default-source", origin ?? "");
    await expect(node).toHaveAttribute("percent", "37");
  }
  await expect(page.getByRole("progressbar", { includeHidden: true })).toHaveCount(0);
  await context.close();
});

test("local and Provider nullish selection preserve the independent App fallback", async ({
  page,
}) => {
  const log = await open(page);
  await source(page, "spin-default-app", "a");
  await source(page, "spin-default-provider", "provider");
  await source(page, "spin-default-provider-reset", "a");
  await source(page, "spin-default-local", "local");
  await source(page, "spin-default-local-null", "provider");
  await source(page, "spin-default-provider-null", "a", null);
  for (const name of ["false", "zero", "empty", "true", "text"])
    await dots(page, `spin-default-local-${name}`);
  for (const name of ["false", "zero", "empty"]) await dots(page, `spin-default-provider-${name}`);
  await empty(page, "spin-default-local-fragment");
  await empty(page, "spin-default-provider-fragment");
  healthy(log);
});

test("two independent Apps retain their defaults during later HTTP Region responses", async ({
  browser,
}) => {
  const context = await browser.newContext(),
    a = await context.newPage(),
    b = await context.newPage(),
    aLog = await open(a, "a"),
    bLog = await open(b, "b");
  await source(a, "spin-default-app", "a");
  await source(b, "spin-default-app", "b");
  await replace(a, "empty", "a");
  await source(a, "spin-default-kept", "a");
  await replace(b, "same", "b");
  await source(b, "spin-default-kept", "b");
  await source(a, "spin-default-app", "a");
  healthy(aLog);
  healthy(bLog);
  await context.close();
});

for (const app of ["none", "empty", "false"] as const) {
  test(`App ${app} fallback does not replace higher local or Provider choices`, async ({
    page,
  }) => {
    const log = await open(page, app);
    for (const id of ["spin-default-app", "spin-default-provider-reset"]) {
      if (app === "empty") await empty(page, id);
      else await dots(page, id, "37");
    }
    if (app === "empty") await empty(page, "spin-default-provider-null");
    else await dots(page, "spin-default-provider-null");
    await source(page, "spin-default-provider", "provider");
    await source(page, "spin-default-local", "local");
    await source(page, "spin-default-local-null", "provider");
    await empty(page, "spin-default-local-fragment");
    healthy(log);
  });
}

test("Provider finite nodes are serialized without flattening the App default into ConfigSpec", async ({
  page,
}) => {
  const log = await open(page),
    config = await wire(page),
    defaults = providerDefaults(config),
    appScope = config.themes.find((scope) => scope.definition.id === "antgo-theme-root");
  expect(appScope).toBeDefined();
  expect(appScope?.definition.config.spin).toBeUndefined();
  expect(defaults).not.toHaveProperty("indicatorNode");
  expect(defaults.indicator?.kind).toBe("ref");
  await source(page, "spin-default-app", "a");
  await source(page, "spin-default-provider-reset", "a");
  healthy(log);
});

test("loading hide and show reuse the Spin owner while selecting the same App root", async ({
  page,
}) => {
  const log = await open(page),
    original = await root(page, "spin-default-live").elementHandle();
  await source(page, "spin-default-live", "a");
  await root(page, "spin-default-toggle").click();
  await expect(root(page, "spin-default-live")).toHaveAttribute("aria-busy", "false");
  await empty(page, "spin-default-live");
  await root(page, "spin-default-toggle").click();
  await expect(root(page, "spin-default-live")).toHaveAttribute("aria-busy", "true");
  await source(page, "spin-default-live", "a");
  expect(
    await original?.evaluate((node) => node === document.getElementById("spin-default-live")),
  ).toBe(true);
  healthy(log);
});

test("an App native root mounts its Input only while shown and recreates it after hide", async ({
  page,
}) => {
  const log = await open(page, "owned"),
    input = root(page, "spin-default-live-owned"),
    original = await input.elementHandle();
  await source(page, "spin-default-live", "owned");
  await input.fill("owned live draft");
  await input.evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 7, "backward"));
  await root(page, "spin-default-toggle").click();
  await expect(input).toHaveCount(0);
  expect(await original?.evaluate((node) => node.isConnected)).toBe(false);
  await root(page, "spin-default-toggle").click();
  await expect(input).toHaveValue("指示器草稿");
  expect(
    await original?.evaluate((node) => node === document.getElementById("spin-default-live-owned")),
  ).toBe(false);
  await input.fill("recreated input works");
  await expect(input).toHaveValue("recreated input works");
  healthy(log);
});

test("public destroy and remount preserve the prepared App choice and subsequent local actions", async ({
  page,
}) => {
  const log = await open(page),
    original = await root(page, "spin-default-live").elementHandle();
  await runtime(page, "destroy", "spin-default-live");
  await runtime(page, "mount", "spin-default-live");
  await source(page, "spin-default-live", "a");
  expect(
    await original?.evaluate((node) => node === document.getElementById("spin-default-live")),
  ).toBe(true);
  await root(page, "spin-default-toggle").click();
  await empty(page, "spin-default-live");
  await root(page, "spin-default-toggle").click();
  await source(page, "spin-default-live", "a");
  healthy(log);
});

for (const app of ["a", "b"] as const) {
  test(`Region replacement restores App ${app} after Provider and local overrides`, async ({
    page,
  }) => {
    const log = await open(page, app),
      input = root(page, "spin-default-draft"),
      body = root(page, "spin-default-body-draft");
    await input.fill(`body draft ${app}`);
    await expect(body).toHaveAttribute("readonly", "");
    await expect(body).toHaveValue(`body draft ${app}`);
    for (const mode of ["provider", "empty", "local", "fragment", "same"]) {
      await replace(page, mode, app);
      if (mode === "fragment") await empty(page, "spin-default-kept");
      else {
        let origin: string = app;
        if (mode === "provider") origin = "provider";
        if (mode === "local") origin = "local";
        await source(page, "spin-default-kept", origin);
      }
      await expect(input).toHaveValue(`body draft ${app}`);
      await expect(body).toHaveAttribute("readonly", "");
      await expect(body).toHaveValue(`body draft ${app}`);
    }
    healthy(log);
  });
}

test("a failed Region keeps the old nodes and draft before a successful App fallback retry", async ({
  page,
}) => {
  const log = await open(page),
    region = root(page, "spin-default-region"),
    input = root(page, "spin-default-draft"),
    body = root(page, "spin-default-body-draft"),
    oldRoot = await root(page, "spin-default-kept").elementHandle(),
    oldInput = await input.elementHandle(),
    revision = await region.getAttribute("data-antgo-revision");
  await input.fill("failed request draft");
  await expect(body).toHaveAttribute("readonly", "");
  await expect(body).toHaveValue("failed request draft");
  const before = await page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent })));
  const response = page.waitForResponse("**/actions/spin-defaults-a");
  await root(page, "spin-default-request").fill("bad");
  const failure = await response;
  expect(failure.status()).toBe(500);
  expect(await failure.text()).toBe("spin defaults: intentional failed Region\n");
  await expect.poll(() => log.errors.join("\n")).toContain("500");
  await expect(region).toHaveAttribute("data-antgo-revision", revision ?? "");
  expect(
    await oldRoot?.evaluate((node) => node === document.getElementById("spin-default-kept")),
  ).toBe(true);
  expect(
    await oldInput?.evaluate((node) => node === document.getElementById("spin-default-draft")),
  ).toBe(true);
  await expect(input).toHaveValue("failed request draft");
  await expect(body).toHaveAttribute("readonly", "");
  await expect(body).toHaveValue("failed request draft");
  await source(page, "spin-default-kept", "a");
  expect(
    await page
      .locator("head style")
      .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent }))),
  ).toEqual(before);
  expect(log.pageErrors).toEqual([]);
  log.errors.length = 0;
  await replace(page, "empty");
  await source(page, "spin-default-kept", "a");
  await expect(input).toHaveValue("failed request draft");
  await expect(body).toHaveAttribute("readonly", "");
  await expect(body).toHaveValue("failed request draft");
  healthy(log);
});

test("real local theme buttons retain the App source while changing only their scope", async ({
  page,
}) => {
  const log = await open(page),
    indicator = await custom(page, "spin-default-themed").elementHandle();
  await root(page, "spin-default-theme-dark").click();
  await expect(root(page, "spin-default-theme-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await source(page, "spin-default-themed", "a");
  await expect(root(page, "spin-default-themed")).toHaveCSS("font-size", "14px");
  await root(page, "spin-default-theme-compact").click();
  await expect(root(page, "spin-default-themed")).toHaveCSS("font-size", "12px");
  await expect(root(page, "spin-default-app")).toHaveCSS("font-size", "14px");
  await source(page, "spin-default-themed", "a");
  await root(page, "spin-default-theme-normal").click();
  await expect(root(page, "spin-default-themed")).toHaveCSS("font-size", "14px");
  expect(
    await indicator?.evaluate(
      (node) => node === document.querySelector("#spin-default-themed [data-spin-default-source]"),
    ),
  ).toBe(true);
  healthy(log);
});

test("390px real taps operate an App-owned input without inline styles or invalid nonce sheets", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage(),
    log = await open(page, "owned"),
    input = root(page, "spin-default-live-owned");
  await input.tap();
  await expect(input).toBeFocused();
  await input.fill("触摸默认指示器草稿");
  await expect(input).toHaveValue("触摸默认指示器草稿");
  await root(page, "spin-default-toggle").tap();
  await expect(input).toHaveCount(0);
  await root(page, "spin-default-toggle").tap();
  await expect(input).toHaveValue("指示器草稿");
  await root(page, "spin-default-theme-compact").tap();
  await expect(root(page, "spin-default-themed")).toHaveCSS("font-size", "12px");
  await source(page, "spin-default-themed", "owned");
  expect(
    await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      viewport: innerWidth,
    })),
  ).toEqual({ page: 390, viewport: 390 });
  await expect(page.locator("[style]")).toHaveCount(0);
  const styles = await page.evaluate(() => {
    const nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce;
    // Query and read in one browser evaluation. Locator.evaluateAll queries the
    // array before a separate evaluation, while Wave can release its styles.
    return {
      hasNonce: Boolean(nonce),
      nodes: [...document.querySelectorAll("head style")].map((node) => {
        const isHTMLStyleElement = node instanceof HTMLStyleElement;
        return {
          id: node.id,
          type: node.getAttribute("type"),
          isHTMLStyleElement,
          nonceMatches: isHTMLStyleElement && node.nonce === nonce,
          sheet: isHTMLStyleElement && Boolean(node.sheet),
          isConnected: node.isConnected,
        };
      }),
    };
  });
  expect(styles.hasNonce, JSON.stringify(styles)).toBe(true);
  expect(styles.nodes).toEqual(
    styles.nodes.map((node) => ({
      ...node,
      isHTMLStyleElement: true,
      nonceMatches: true,
      sheet: true,
      isConnected: true,
    })),
  );
  healthy(log);
  await context.close();
});

for (const fault of [
  "unknown-field",
  "bare-ref",
  "empty-and-node",
  "builtin",
  "registry",
] as const) {
  test(`invalid Provider ${fault} is rejected before initial boot and a clean page can retry`, async ({
    page,
  }) => {
    const log = watch(page);
    await page.route("**/components/spin/defaults?csp=strict&app=a", async (route) => {
      const response = await route.fetch(),
        html = (await response.text()).replace(
          /(<script[^>]*id="antgo-config"[^>]*>)([\s\S]*?)(<\/script>)/,
          (_all, start, json, end) => {
            const config = JSON.parse(json) as PageConfig,
              defaults = providerDefaults(config),
              node = defaults.indicator;
            if (node?.kind !== "ref" || !node.ref) throw Error("expected native Provider Ref");
            if (fault === "unknown-field") Object.assign(defaults, { indicatorNode: node });
            else if (fault === "bare-ref") Object.assign(defaults, { indicator: { ...node.ref } });
            else if (fault === "empty-and-node") defaults.emptyIndicator = true;
            else if (fault === "builtin")
              defaults.indicator = { kind: "builtin", text: "empty.simple" };
            else node.ref.registry = "0".repeat(64);
            return start + JSON.stringify(config) + end;
          },
        );
      await route.fulfill({ response, body: html });
    });
    await page.goto(`${url}&app=a`);
    let diagnostic = "config: Spin indicator owners are mutually exclusive";
    if (fault === "unknown-field" || fault === "bare-ref") diagnostic = "antgo: unexpected field";
    if (fault === "builtin")
      diagnostic = "config: Spin indicator requires a native root or scalar fallback";
    if (fault === "registry") diagnostic = "content: invalid node or registry mismatch";
    await expect.poll(() => [...log.errors, ...log.pageErrors].join("\n")).toContain(diagnostic);
    expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
    await source(page, "spin-default-app", "a");
    await page.unrouteAll();
    const retry = watch(page);
    await navigate(page);
    await source(page, "spin-default-provider", "provider");
    await source(page, "spin-default-provider-reset", "a");
    healthy(retry);
  });
}
