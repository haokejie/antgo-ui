import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, recordConsoleError, test } from "../../tools/web/testing";

type RequestEntry = {
  path: string;
  data: Record<string, unknown>;
  finished: boolean;
  status?: number;
  body?: string;
  failure?: string;
};
type RegionWindow = Window & { tableRegion: { errors: string[]; csp: string[] } };

test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });
test("Table page-two Go drafts survive an outer Region refresh with one fresh content query", async ({
  page,
}) => {
  const errors: string[] = [],
    ledger: RequestEntry[] = [],
    entries = new WeakMap<object, RequestEntry>(),
    renderPath = "/actions/table/normal/render",
    root = page.locator("#table-normal-content"),
    rows = root.locator(".ant-table-tbody > tr[data-row-key]"),
    note = page.locator("#table-normal-content-note-c"),
    footer = page.locator("#table-normal-content-footer-note");
  let passed = false,
    build: string | undefined,
    metrics: unknown;
  const renders = () => ledger.filter((entry) => entry.path === renderPath);
  const settled = () => ledger.every((entry) => entry.finished && entry.body !== undefined);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (request.method() !== "POST") return;
    const entry: RequestEntry = {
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
    (window as unknown as RegionWindow).tableRegion = state;
    document.addEventListener("antgo:error", (event) =>
      state.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      state.csp.push(event.violatedDirective),
    );
  });
  const pageTwo = async () => {
    await expect(root.locator(".ant-pagination-item-2")).toHaveClass(/ant-pagination-item-active/);
    await expect
      .poll(() =>
        rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-row-key"))),
      )
      .toEqual(["c", "d"]);
    await expect(root.locator(".ant-table-title")).toHaveText("Visible: c, d");
    await expect(page.locator("#table-normal-content-note-a")).toHaveCount(0);
  };
  try {
    const response = await page.goto("/components/table?csp=strict&examples=normal#table-content");
    expect(response?.status()).toBe(200);
    expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    build = await page
      .locator("#antgo-config")
      .evaluate((node) => JSON.parse(node.textContent ?? "{}").build as string);
    expect(build).toBeTruthy();
    if (process.env.ANTGO_TABLE_BUILD) expect(build).toBe(process.env.ANTGO_TABLE_BUILD);
    expect(renders()).toHaveLength(0);
    await root.locator(".ant-pagination-item-2").click();
    await page.mouse.move(10, 10);
    await pageTwo();
    await expect(note).toHaveValue("Gamma seed");
    await expect.poll(settled).toBe(true);
    expect(renders()).toHaveLength(1);
    const firstRequest = renders()[0].data.data as {
      version: string;
      state: unknown;
      renderContext: unknown;
    };
    expect(Object.keys(firstRequest).sort()).toEqual(["renderContext", "state", "version"]);
    expect(firstRequest.version).toBe("table-normal@1");
    expect(readComputed(firstRequest.renderContext)).toEqual({
      pagination: { current: 2, pageSize: 2 },
      expandedKeys: [],
    });
    expect(readComputed(firstRequest.state)).toMatchObject({
      version: 1,
      memory: expect.any(Object),
    });
    await note.fill("Page two row draft");
    await footer.fill("Page two footer draft");
    const before = renders().length;
    await page.locator("#table-normal-refresh").click();
    await page.mouse.move(10, 10);
    await expect(page.locator("#table-normal-revision")).toHaveText("内容版本：1");
    await pageTwo();
    await expect(note).toHaveValue("Page two row draft");
    await expect(footer).toHaveValue("Page two footer draft");
    await expect.poll(() => renders().length).toBe(before + 1);
    await expect.poll(settled).toBe(true);
    expect(renders()).toHaveLength(2);
    expect(renders()[1].data.data).toEqual(firstRequest);
    expect(ledger.filter((entry) => entry.path === "/actions/table/normal/refresh")).toHaveLength(
      1,
    );
    await expect(root).toHaveCount(1);
    for (const entry of ledger) {
      expect(entry.failure, entry.path).toBeUndefined();
      expect(entry.status, entry.path).toBe(200);
      const body = JSON.parse(entry.body as string);
      expect(body.outcome).toBe("ok");
      for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
        expect(body[key], `${entry.path}:${key}`).toEqual(entry.data[key]);
    }
    expect(errors).toEqual([]);
    metrics = await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
        ids = new Map<string, number>();
      for (const node of document.querySelectorAll("[id]"))
        ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
      return {
        audit: (window as unknown as RegionWindow).tableRegion,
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
    await root.locator(".ant-table-thead").scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("table-region-page-two.png") });
    passed = true;
  } finally {
    if (!passed && !page.isClosed())
      await page.screenshot({ path: test.info().outputPath("table-region-failure.png") });
    await writeFile(
      test.info().outputPath("table-region.json"),
      JSON.stringify(
        {
          kind: "development-targeted-region-regression",
          scope: "Page-two visible Go content and drafts across an outer Region refresh",
          browser: "Browser plugin not available; repository headless Playwright",
          status: passed ? "passed" : "failed",
          build,
          errors,
          ledger,
          metrics,
        },
        null,
        2,
      ),
    );
  }
});
