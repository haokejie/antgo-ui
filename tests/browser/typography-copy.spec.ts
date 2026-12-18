import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Entry = {
  path: string;
  headers: Record<string, string>;
  postData: string | null;
  status?: number;
  responseHeaders?: Record<string, string>;
  body?: string;
  terminal?: "finished" | "failed";
  failure?: string;
  envelope?: Record<string, unknown>;
};
type Health = { errors: string[]; csp: string[]; complete: string[] };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
const plainPath = "/sources/typography-copy/plain";
const plainText = "AntGo UI 异步复制内容";
const htmlText = "<strong>AntGo UI</strong> · <em>格式化内容</em>";
const copyButton = (page: Page, id: string) =>
  page.locator(`#${id}`).locator("button.ant-typography-copy");
const callbacks = (run: Run) =>
  run.entries.filter((entry) => entry.path === "/events/typography-copy/copied");

// The real system clipboard is shared, so keep these cases in file order.
test.describe.configure({ mode: "default" });

async function open(page: Page, group: string) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>(),
    observations: Record<string, unknown> = {};
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!/^\/(sources|events|actions)\/typography-copy\//.test(path)) return;
    expect(request.method()).toBe("POST");
    const entry: Entry = { path, headers: request.headers(), postData: request.postData() };
    if (!path.startsWith("/sources/")) entry.envelope = request.postDataJSON();
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = requests.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    entry.responseHeaders = response.headers();
  });
  page.on("requestfailed", (request) => {
    const entry = requests.get(request);
    if (!entry) return;
    entry.terminal = "failed";
    entry.failure = request.failure()?.errorText;
  });
  page.on("requestfinished", (request) => {
    const entry = requests.get(request);
    if (!entry) return;
    jobs.push(
      (async () => {
        const response = await request.response();
        if (!response) throw Error("Typography copy response missing");
        entry.body = await response.text();
        entry.terminal = "finished";
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { typographyCopyHealth: health });
    document.addEventListener("antgo:error", (event) => {
      const describe = (error: unknown): string => {
        if (!(error instanceof Error)) return String(error);
        const nested = error instanceof AggregateError ? [...error.errors].map(describe) : [];
        return [error.stack ?? error.message, ...nested].join("\n");
      };
      health.errors.push(describe((event as CustomEvent).detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/typography?copy=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle(/Typography/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const identity = await page.locator("#antgo-config").evaluate((node) => {
    const config = JSON.parse(node.textContent ?? "{}");
    return { build: config.build, protocol: config.protocol, resources: config.resources.length };
  });
  const run = { entries, errors, jobs, observations, identity };
  runs.set(page, run);
  expect(entries).toEqual([]);
  return run;
}

async function healthState(page: Page) {
  return page.evaluate(
    () => (window as unknown as { typographyCopyHealth: Health }).typographyCopyHealth,
  );
}
async function action(page: Page, name: "refresh" | "remove") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/typography-copy/${name}`,
  );
  await page.locator(`#typography-copy-${name}`).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  const request = (await response.json()).request;
  await expect.poll(async () => (await healthState(page)).complete.includes(request)).toBe(true);
}
async function healthy(
  page: Page,
  run: Run,
  rejected: Entry[] = [],
  expectedErrors: RegExp[] = [],
) {
  await expect.poll(() => run.entries.every((entry) => entry.terminal !== undefined)).toBe(true);
  await Promise.all(run.jobs);
  for (const entry of run.entries) {
    if (entry.path.startsWith("/sources/")) {
      expect(entry.postData).toBeNull();
      expect(entry.responseHeaders?.["x-copy-request-bytes"]).toBe("0");
      expect(entry.responseHeaders?.["x-copy-source-received"]).toBe(
        entry.headers["x-copy-source"],
      );
      expect(entry.status).toBe(entry === run.observations.unavailable ? 503 : 200);
    }
    if (entry === run.observations.unavailable) {
      expect(entry.path).toBe(plainPath);
      expect(entry.status).toBe(503);
      if (entry.terminal === "failed") expect(entry.failure).toContain("ERR_ABORTED");
      else {
        expect(entry.terminal).toBe("finished");
        expect(entry.failure).toBeUndefined();
      }
      continue;
    }
    if (rejected.includes(entry)) {
      expect(entry.terminal).toBe("failed");
      expect(entry.failure).toContain("ERR_ABORTED");
      continue;
    }
    expect(entry.failure, entry.path).toBeUndefined();
    expect(entry.terminal).toBe("finished");
    if (entry.path.startsWith("/sources/")) continue;
    expect(entry.status).toBe(200);
    const body = JSON.parse(entry.body ?? "");
    expect(body.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[field]).toEqual(entry.envelope?.[field]);
  }
  const health = await healthState(page);
  expect(health.errors).toHaveLength(expectedErrors.length);
  for (const [index, pattern] of expectedErrors.entries())
    expect(health.errors[index]).toMatch(pattern);
  for (const error of run.errors)
    expect(
      expectedErrors.some((pattern) => pattern.test(error)) ||
        ((run.observations.unavailable as Entry | undefined)?.status === 503 &&
          /Failed to load resource: the server responded with a status of 503/.test(error)),
      error,
    ).toBe(true);
  expect(health.csp).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const ids = await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(
    await page.evaluate(() => {
      const nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce;
      return (
        !!nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (node) => node.nonce === nonce && !!node.sheet,
        )
      );
    }),
  ).toBe(true);
}
async function screenshot(page: Page, id: string, name: string) {
  await page.locator(`#${id}`).scrollIntoViewIfNeeded();
  await page.mouse.move(2, 2);
  await expect
    .poll(() =>
      page
        .locator(`#${id}`)
        .evaluate(
          (node) =>
            node
              .getAnimations({ subtree: true })
              .filter(
                (animation) =>
                  animation.playState === "running" &&
                  animation.effect?.getComputedTiming().iterations !== Infinity,
              ).length,
        ),
    )
    .toBe(0);
  await page.screenshot({ path: test.info().outputPath(name), caret: "initial" });
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  await writeFile(
    test.info().outputPath("typography-copy-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health: await healthState(page) }, null, 2),
  );
});

test.describe("Typography async copy desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("real plain and HTML clipboard writes use per-click Go sources and OnCopy", async ({
    page,
  }) => {
    const run = await open(page, "normal"),
      plain = copyButton(page, "typography-copy-plain");
    await page.evaluate((text) => navigator.clipboard.writeText(text), "before async copy");
    let release = () => {},
      ready = false;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      match = (url: URL) => url.pathname === plainPath;
    await page.route(match, async (route) => {
      const response = await route.fetch();
      ready = true;
      await gate;
      await route.fulfill({ response });
    });
    try {
      await plain.click();
      await expect.poll(() => ready).toBe(true);
      await expect(plain.locator('[data-icon="loading"]')).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("before async copy");
      expect(callbacks(run)).toHaveLength(0);
      release();
      await expect(plain).toHaveClass(/ant-typography-copy-success/);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(plainText);
      await expect(page.locator("#typography-copy-feedback")).toHaveValue("已收到 click 复制回调");
    } finally {
      release();
      await page.unroute(match);
    }
    await action(page, "refresh");
    await plain.click();
    await expect(plain).toHaveClass(/ant-typography-copy-success/);
    await expect.poll(() => callbacks(run).length).toBe(2);
    expect(run.entries.filter((entry) => entry.path === plainPath)).toHaveLength(2);
    for (const entry of callbacks(run)) {
      expect(entry.envelope?.data).toMatchObject({
        type: "click",
        currentTargetID: "typography-copy-plain-source-copy",
      });
    }
    await screenshot(page, "typography-copy-async", "typography-copy-plain.png");
    const html = copyButton(page, "typography-copy-html-text");
    await html.click();
    await expect(html).toHaveClass(/ant-typography-copy-success/);
    const payload = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return Promise.all(
        items.map(async (item) =>
          Object.fromEntries(
            await Promise.all(
              item.types.map(async (type) => [type, await (await item.getType(type)).text()]),
            ),
          ),
        ),
      );
    });
    expect(
      payload.some(
        (item) => item["text/plain"] === htmlText && item["text/html"]?.includes(htmlText),
      ),
    ).toBe(true);
    run.observations.clipboardHTML = payload;
    await healthy(page, run);
    await screenshot(page, "typography-copy-html", "typography-copy-html.png");
  });

  test("503 and invalid JSON retry cleanly, while real pending removal aborts without late clipboard or callback", async ({
    page,
  }) => {
    const run = await open(page, "async"),
      plain = copyButton(page, "typography-copy-plain"),
      match = (url: URL) => url.pathname === plainPath;
    let result = "unavailable";
    await page.route(match, async (route) => {
      const url = new URL(route.request().url());
      if (result) url.searchParams.set("result", result);
      await route.continue({ url: url.href });
    });
    try {
      await page.evaluate(
        (text) => navigator.clipboard.writeText(text),
        "unchanged after source error",
      );
      await plain.click();
      await expect.poll(async () => (await healthState(page)).errors.length).toBe(1);
      await expect(plain.locator('[data-icon="loading"]')).toHaveCount(0);
      await expect(plain).not.toHaveClass(/ant-typography-copy-success/);
      const unavailable = run.entries.find((entry) => entry.path === plainPath);
      if (!unavailable) throw Error("actual 503 copy source request missing");
      await expect.poll(() => unavailable.status).toBe(503);
      run.observations.unavailable = unavailable;
      result = "invalid";
      await plain.click();
      await expect.poll(async () => (await healthState(page)).errors.length).toBe(2);
      await expect(plain.locator('[data-icon="loading"]')).toHaveCount(0);
      await expect(plain).not.toHaveClass(/ant-typography-copy-success/);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        "unchanged after source error",
      );
      expect(callbacks(run)).toHaveLength(0);
      result = "";
      await plain.click();
      await expect(plain).toHaveClass(/ant-typography-copy-success/);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(plainText);
      await expect.poll(() => callbacks(run).length).toBe(1);
      await action(page, "refresh");
      await page.evaluate(
        (text) => navigator.clipboard.writeText(text),
        "pending copy stays unchanged",
      );
      result = "pending";
      await plain.click();
      await expect(plain.locator('[data-icon="loading"]')).toBeVisible();
      await expect
        .poll(() => run.entries.filter((entry) => entry.path === plainPath).length)
        .toBe(4);
      const pending = run.entries.filter((entry) => entry.path === plainPath)[3];
      if (!pending) throw Error("actual pending copy request missing");
      await expect.poll(() => pending.status).toBe(200);
      await action(page, "remove");
      await expect(page.locator("#typography-copy-removed")).toBeVisible();
      await expect(plain).toHaveCount(0);
      await expect.poll(() => pending.terminal).toBe("failed");
      expect(pending.failure).toContain("ERR_ABORTED");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        "pending copy stays unchanged",
      );
      expect(callbacks(run)).toHaveLength(1);
      result = "";
      await action(page, "refresh");
      await plain.click();
      await expect(plain).toHaveClass(/ant-typography-copy-success/);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(plainText);
      await expect.poll(() => callbacks(run).length).toBe(2);
      run.observations.pending = pending;
      await healthy(
        page,
        run,
        [pending],
        [/typography: copy text request failed \(503\)/, /SyntaxError:[\s\S]*(?:JSON|json)/],
      );
      await screenshot(page, "typography-copy-async", "typography-copy-recovered.png");
    } finally {
      await page.unroute(match);
    }
  });
});

test.describe("Typography async copy touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("empty JSON string falls back to real children on a touch copy", async ({ page }) => {
    const run = await open(page, "fallback"),
      copy = copyButton(page, "typography-copy-fallback-text");
    await copy.tap();
    await expect(copy).toHaveClass(/ant-typography-copy-success/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("空结果时复制这段正文");
    expect(callbacks(run)).toHaveLength(0);
    await expect.poll(() => run.entries.length).toBe(1);
    await healthy(page, run);
    expect(JSON.parse(run.entries[0]?.body ?? "null")).toBe("");
    await screenshot(page, "typography-copy-fallback", "typography-copy-fallback-390.png");
  });
});

test("copy switches real Go tooltip content and the edit confirmation uses its declared root", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.context().grantPermissions(["clipboard-write"]);
  await page.goto("/components/typography?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const copy = page.locator("#typography-rich-copy .ant-typography-copy");
  await copy.hover();
  await expect(page.locator("[role=tooltip] strong")).toHaveText("复制项目编号");
  const readyLabel = await copy.getAttribute("aria-label");
  await copy.click();
  await expect(page.locator("[role=tooltip] em")).toHaveText("已复制项目编号");
  await expect(copy).not.toHaveAttribute("aria-label", readyLabel ?? "");
  await expect(page.locator("[role=tooltip] strong")).toHaveText("复制项目编号");
  await expect(page.locator("[role=tooltip] em")).toHaveCount(0);
  await page.locator("#typography-rich-copy .ant-typography-edit").click();
  await expect(
    page.locator("span.ant-typography-edit-content-confirm").locator('svg[data-icon="enter"]'),
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});
