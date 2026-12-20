import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { chooseUpload, uploadPayload, watchMultipart } from "./fixtures/upload-native";

type FileInfo = {
  uid: string;
  name: string;
  status?: string;
  percent?: number;
  response?: unknown;
  error?: unknown;
  xhr?: unknown;
};
type Entry = {
  path: string;
  envelope: Record<string, unknown>;
  status?: number;
  finished: boolean;
  failure?: string;
  text?: string;
  body?: Record<string, unknown>;
};
type Health = { errors: string[]; csp: string[]; complete: string[] };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
const root = (page: Page, id: string) => page.locator(`#${id}-root`);
const fileOf = (envelope: Record<string, unknown>) =>
  readComputed((envelope.data as { file: unknown }).file) as FileInfo;

async function open(page: Page, group: string) {
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>(),
    multipart = watchMultipart(page),
    observations: Record<string, unknown> = {};
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/(events|actions|queries)\/upload-progress\//.test(path))
      return;
    const entry = { path, envelope: request.postDataJSON(), finished: false };
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = requests.get(response.request());
    if (entry) entry.status = response.status();
  });
  page.on("requestfailed", (request) => {
    const entry = requests.get(request);
    if (entry) entry.failure = request.failure()?.errorText;
  });
  page.on("requestfinished", (request) => {
    const entry = requests.get(request);
    if (!entry) return;
    jobs.push(
      (async () => {
        const response = await request.response();
        if (!response) throw Error("Upload Progress response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { uploadProgressHealth: health });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      health.errors.push(detail instanceof Error ? detail.message : String(detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/upload?progress=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const run = { entries, errors, jobs, multipart, observations };
  runs.set(page, run);
  return run;
}
async function completed(page: Page, request: string) {
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (
            window as unknown as { uploadProgressHealth: Health }
          ).uploadProgressHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
}
async function invoke(page: Page, id: string, path: string, touch = false) {
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === path);
  if (touch) await page.locator(`#${id}`).tap();
  else await page.locator(`#${id}`).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  await completed(page, (await response.json()).request);
  return response.request().postDataJSON() as Record<string, unknown>;
}
async function select(
  page: Page,
  group: string,
  file: ReturnType<typeof uploadPayload>,
  touch = false,
) {
  const path = `/events/upload-progress/${group}/change`,
    reply = page.waitForResponse((response) => new URL(response.url()).pathname === path);
  await chooseUpload(page, `upload-progress-${group}-control`, [file], touch);
  const response = await reply;
  expect(response.status()).toBe(200);
  await completed(page, (await response.json()).request);
  return fileOf(response.request().postDataJSON());
}
async function capture(page: Page, group: string) {
  await page.mouse.move(2, 2);
  await expect
    .poll(() =>
      page
        .locator(".ant-upload-wrapper [class]")
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) =>
              [...node.classList].some((name) =>
                /-animate(?:-inline)?-(appear|enter|leave)(-|$)/.test(name),
              ),
            ).length,
        ),
    )
    .toBe(0);
  await page
    .locator(`#upload-progress-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await expect
    .poll(() =>
      page
        .locator(`#upload-progress-${group}`)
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
  await page.screenshot({
    path: test.info().outputPath(`upload-progress-${group}.png`),
    caret: "initial",
  });
}
async function healthy(page: Page, run: Run) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.jobs);
  for (const entry of run.entries) {
    if (entry.failure !== undefined) {
      expect(entry.path).toBe("/queries/upload-progress/content");
      expect(entry.failure).toBe("net::ERR_ABORTED");
      expect(entry.finished).toBe(false);
      continue;
    }
    expect(entry.failure).toBeUndefined();
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { uploadProgressHealth: Health }).uploadProgressHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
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
  const ids = await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const health = await page.evaluate(
    () => (window as unknown as { uploadProgressHealth: Health }).uploadProgressHealth,
  );
  await writeFile(
    test.info().outputPath("upload-progress-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

const progressRoot = (page: Page, profile: string) =>
  root(page, `upload-progress-${profile}-control`).locator(
    '.ant-upload-list-item-progress [data-antgo-component="progress"]:not([data-antgo-progress-kind="indicator"])',
  );
async function update(page: Page, profile: string, action: string, touch = false) {
  return invoke(
    page,
    `upload-progress-${profile}-${action}`,
    `/events/upload-progress/${profile}/change`,
    touch,
  );
}
async function start(
  page: Page,
  profile: string,
  file: ReturnType<typeof uploadPayload>,
  touch = false,
) {
  await select(page, profile, file, touch);
  await update(page, profile, "start", touch);
  const bar = progressRoot(page, profile);
  await expect(bar).toBeVisible();
  return bar;
}

test.describe("Upload Progress desktop", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });
  test("static Progress props reach the real line and circle while file progress keeps their roots", async ({
    page,
  }) => {
    const run = await open(page, "static"),
      line = await start(page, "line", uploadPayload("line.txt"));
    const original = await line.elementHandle();
    await update(page, "line", "set-0");
    // aria-valuenow reports the file percent independently of the success track.
    await expect(line).toHaveAttribute("aria-valuenow", "43.6");
    await expect(line).toHaveAttribute("aria-label", "文件处理进度");
    await expect(line).toHaveAttribute("aria-describedby", "upload-progress-static-explanation");
    await expect(line).toHaveClass(/upload-progress-static-root/);
    await expect(line).toHaveClass(/upload-progress-static-line/);
    const rail = line.locator(".ant-progress-rail"),
      track = line.locator(".ant-progress-track").first();
    await expect(rail).toHaveCSS("height", "14px");
    await expect(rail).toHaveCSS("width", "288px");
    run.observations.lineRailWidth = await rail.evaluate(
      (node) => node.getBoundingClientRect().width,
    );
    await expect(rail).toHaveCSS("background-color", "rgb(240, 229, 255)");
    await expect(track).toHaveClass(/upload-progress-static-track/);
    await expect
      .poll(() => track.evaluate((node) => getComputedStyle(node).backgroundImage))
      .toContain("linear-gradient");
    await expect(line.locator(".ant-progress-indicator")).toHaveCSS("font-weight", "600");
    await expect(line.locator(".ant-progress-track-success")).toHaveCSS(
      "background-color",
      "rgb(82, 196, 26)",
    );
    await expect
      .poll(() =>
        line.evaluate((node) => {
          const rail = node.querySelector(".ant-progress-rail"),
            success = node.querySelector(".ant-progress-track-success");
          if (!rail || !success) throw Error("missing independent success track");
          return success.getBoundingClientRect().width / rail.getBoundingClientRect().width;
        }),
      )
      .toBeCloseTo(0.2, 2);
    await update(page, "line", "set-1");
    await expect(line).toHaveAttribute("aria-valuenow", "78.2");
    expect(await line.evaluate((node, before) => node === before, original)).toBe(true);

    const circle = await start(page, "circle", uploadPayload("circle.txt"));
    await update(page, "circle", "set-0");
    await expect(circle).toHaveAttribute("aria-valuenow", "72.4");
    await expect(circle).toHaveAttribute("aria-label", "圆环处理进度");
    await expect(circle.locator(".ant-progress-body")).toHaveCSS("width", "76px");
    const id = await circle.getAttribute("id");
    if (!id) throw Error("actual circle Progress has no ID");
    const gradient = `antgo-progress-${createHash("sha256").update(id).digest("hex")}-conic`;
    await expect(circle.locator("mask")).toHaveAttribute("id", gradient);
    await expect(circle.locator("foreignObject")).toHaveAttribute("mask", `url(#${gradient})`);
    expect(run.entries).toHaveLength(7);
    expect(run.multipart).toEqual([]);
    await healthy(page, run);
    await capture(page, "static");
  });
  test("real Go format, rounding and semantics follow progress and success binding while drafts survive", async ({
    page,
  }) => {
    const run = await open(page, "content"),
      bar = await start(page, "content", uploadPayload("go-progress.txt")),
      input = page.getByRole("textbox", { name: "Go 进度备注", exact: true });
    await expect(input).toBeVisible();
    const originalProgress = await bar.elementHandle(),
      originalInput = await input.elementHandle();
    await input.fill("处理记录草稿");
    await update(page, "content", "set-0");
    await expect(bar.locator('.ant-progress-indicator [id$="-text"]')).toHaveText(
      "Go：31.4%，已核对 10.0%",
    );
    await expect(bar.locator(".ant-progress-steps-item-active")).toHaveCount(3);
    await expect(bar).toHaveClass(/upload-progress-go-low/);
    await expect(bar.locator(".ant-progress-indicator")).toHaveCSS("color", "rgb(114, 46, 209)");
    await expect(input).toHaveValue("处理记录草稿");
    run.observations.inputIdentityAfterFirstProgress = await input.evaluate(
      (node, before) => node === before,
      originalInput,
    );

    let release = () => {},
      ready = false;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const contentURL = (url: URL) => url.pathname === "/queries/upload-progress/content";
    await page.route(contentURL, async (route) => {
      const response = await route.fetch();
      ready = true;
      await held;
      await route.fulfill({ response });
    });
    try {
      await update(page, "content", "set-1");
      await expect.poll(() => ready).toBe(true);
      await input.click();
      await expect(input).toBeFocused();
      release();
      await expect(bar.locator('.ant-progress-indicator [id$="-text"]')).toHaveText(
        "Go：68.6%，已核对 10.0%",
      );
      await expect(input).toHaveValue("处理记录草稿");
      await expect(input).toBeFocused();
      await expect(bar.locator(".ant-progress-steps-item-active")).toHaveCount(5);
      await expect(bar).toHaveClass(/upload-progress-go-high/);
      await expect(bar.locator(".ant-progress-indicator")).toHaveCSS("color", "rgb(8, 151, 156)");
      run.observations.inputIdentityAfterSecondProgress = await input.evaluate(
        (node, before) => node === before,
        originalInput,
      );
    } finally {
      release();
      await page.unroute(contentURL);
    }
    const callbackCount = run.entries.filter((entry) => entry.path.startsWith("/events/")).length;
    await page.locator("#upload-progress-content-success-set").click();
    await expect(bar.locator('.ant-progress-indicator [id$="-text"]')).toHaveText(
      "Go：68.6%，已核对 18.0%",
    );
    await expect(input).toHaveValue("处理记录草稿");
    expect(await bar.evaluate((node, before) => node === before, originalProgress)).toBe(true);
    expect(run.entries.filter((entry) => entry.path.startsWith("/events/"))).toHaveLength(
      callbackCount,
    );
    expect(callbackCount).toBe(4);
    expect(run.multipart).toEqual([]);
    await healthy(page, run);
    await capture(page, "content");
  });
});

test.describe("Upload Progress touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("named format and floor rounding follow actual file progress without a Renderer query", async ({
    page,
  }) => {
    const run = await open(page, "named"),
      bar = await start(page, "named", uploadPayload("steps.txt"), true);
    const original = await bar.elementHandle();
    await update(page, "named", "set-0", true);
    await expect(bar.locator(".ant-progress-indicator")).toHaveText("已处理 43.6%");
    await expect(bar.locator(".ant-progress-steps-item")).toHaveCount(7);
    await expect(bar.locator(".ant-progress-steps-item-active")).toHaveCount(3);
    await update(page, "named", "set-1", true);
    await expect(bar.locator(".ant-progress-indicator")).toHaveText("已处理 61.7%");
    await expect(bar.locator(".ant-progress-steps-item-active")).toHaveCount(4);
    expect(await bar.evaluate((node, before) => node === before, original)).toBe(true);
    expect(run.entries).toHaveLength(4);
    expect(run.entries.some((entry) => entry.path.startsWith("/queries/"))).toBe(false);
    expect(run.multipart).toEqual([]);
    await healthy(page, run);
    await capture(page, "named");
  });
});
