import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import {
  assertMultipart,
  chooseUpload,
  type UploadPayload,
  uploadAbortCode,
  uploadPayload,
  watchMultipart,
} from "./fixtures/upload-native";

type Entry = {
  kind: "event" | "preview";
  path: string;
  requestHeaders: Record<string, string>;
  envelope?: Record<string, unknown>;
  status?: number;
  headers?: Record<string, string>;
  finished: boolean;
  failure?: string;
  body?: unknown;
};
type Health = { errors: string[]; csp: string[]; complete: string[] };
type Run = Awaited<ReturnType<typeof open>>;
const runs = new WeakMap<Page, Run>();
const root = (page: Page, id: string) => page.locator(`#${id}-root`);
const row = (page: Page, id: string, name: string) =>
  root(page, id)
    .locator(".ant-upload-list-item")
    .filter({
      has: page.locator(`.ant-upload-list-item-name[title="${name}"]`),
    });
const events = (run: Run) => run.entries.filter((entry) => entry.kind === "event");
const previews = (run: Run) => run.entries.filter((entry) => entry.kind === "preview");
const fileOf = (entry: Entry) => {
  if (!entry.envelope) throw Error("callback envelope missing");
  return readComputed((entry.envelope.data as { file: unknown }).file) as {
    name: string;
    uid: string;
    status?: string;
  };
};

async function open(page: Page, group: string) {
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>(),
    multipart = watchMultipart(page);
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST") return;
    const kind = path.startsWith("/upload-preview-file/") ? "preview" : "event";
    if (kind === "event" && !/^\/(events|actions)\/upload-preview\//.test(path)) return;
    const entry: Entry = {
      kind,
      path,
      requestHeaders: request.headers(),
      envelope: kind === "event" ? request.postDataJSON() : undefined,
      finished: false,
    };
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = requests.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    entry.headers = response.headers();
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
        if (!response) throw Error("preview response missing");
        entry.body = await response.json();
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { uploadPreviewHealth: health });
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
  const response = await page.goto(`/components/upload?preview=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  const html = await response?.text();
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const run = { entries, errors, jobs, multipart, html };
  runs.set(page, run);
  return run;
}

async function png(page: Page, name: string): Promise<UploadPayload> {
  const response = await page.request.get("/upload-samples/scenery.png");
  expect(response.status()).toBe(200);
  return { name, mimeType: "image/png", buffer: await response.body() };
}
function receipt(entry: Entry, file: UploadPayload, control: string) {
  expect(entry.requestHeaders["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
  expect(entry.requestHeaders["x-preview-control"]).toBe(control);
  expect(entry.status).toBe(200);
  expect(entry.headers?.["x-preview-source-sha256"]).toBe(
    createHash("sha256").update(file.buffer).digest("hex"),
  );
  expect(entry.headers?.["x-preview-source-bytes"]).toBe(String(file.buffer.length));
  expect(decodeURIComponent(entry.headers?.["x-preview-source-name"] ?? "")).toBe(file.name);
  expect(entry.headers?.["x-preview-source-uid"]).toBeTruthy();
}
async function loaded(page: Page, id: string, name: string, url?: string) {
  const image = row(page, id, name).locator("img");
  await expect(image).toHaveCount(1);
  if (url !== undefined) await expect(image).toHaveAttribute("src", url);
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => [node.naturalWidth, node.naturalHeight]))
    .toEqual([96, 64]);
}
async function region(page: Page, name: "close" | "restore") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/upload-preview/lifecycle/${name}`,
  );
  await page.locator(`#upload-preview-lifecycle-${name}`).tap();
  const response = await reply;
  expect(response.status()).toBe(200);
  const request = (await response.json()).request;
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (
            window as unknown as { uploadPreviewHealth: Health }
          ).uploadPreviewHealth.complete.includes(request),
        request,
      ),
    )
    .toBe(true);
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
    .locator(`#upload-preview-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.screenshot({
    path: test.info().outputPath(`upload-preview-${group}.png`),
    caret: "initial",
  });
}
async function healthy(page: Page, run: Run) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.jobs);
  for (const entry of events(run)) {
    expect(entry.failure).toBeUndefined();
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    const body = entry.body as Record<string, unknown>;
    expect(body.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[field]).toEqual(entry.envelope?.[field]);
  }
  for (const entry of previews(run)) {
    if (entry.failure !== undefined) {
      expect(entry.path).toBe("/upload-preview-file/lifecycle");
      expect(entry.failure).toBe(uploadAbortCode(page));
      expect(entry.finished).toBe(false);
    } else {
      expect(entry.finished).toBe(true);
      expect(entry.status).toBe(200);
      expect(typeof entry.body).toBe("string");
    }
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { uploadPreviewHealth: Health }).uploadPreviewHealth,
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
    () => (window as unknown as { uploadPreviewHealth: Health }).uploadPreviewHealth,
  );
  await writeFile(
    test.info().outputPath("upload-preview-http.json"),
    JSON.stringify({ ...run, html: undefined, jobs: undefined, health }, null, 2),
  );
});

test.describe("Upload custom preview desktop", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });
  test("real File bytes feed custom previews; the final upload record publishes its late result", async ({
    page,
  }) => {
    const run = await open(page, "source"),
      text = uploadPayload("document.txt"),
      image = await png(page, "photo.png"),
      keepID = "upload-preview-keep-control",
      uploadID = "upload-preview-upload-control";
    await chooseUpload(page, keepID, [text, image]);
    await loaded(page, keepID, text.name);
    await loaded(page, keepID, image.name);
    await expect.poll(() => events(run).filter((entry) => entry.finished).length).toBe(2);
    expect(previews(run)).toHaveLength(2);
    for (const file of [text, image]) {
      const entry = previews(run).find(
        (entry) => decodeURIComponent(entry.headers?.["x-preview-source-name"] ?? "") === file.name,
      );
      if (!entry) throw Error("preview receipt missing");
      receipt(entry, file, "keep");
    }
    expect(run.multipart).toEqual([]);

    const gates: { release: () => void; ready: boolean; url?: string }[] = [];
    await page.route(
      (url) => url.pathname === "/upload-preview-file/source",
      async (route) => {
        if (route.request().headers()["x-preview-control"] !== "upload") return route.continue();
        let release = () => {};
        const held = new Promise<void>((resolve) => {
          release = resolve;
        });
        const gate = { release, ready: false, url: undefined as string | undefined };
        gates.push(gate);
        const response = await route.fetch();
        gate.url = await response.json();
        gate.ready = true;
        await held;
        await route.fulfill({ response });
      },
    );
    try {
      const posted = { ...image, name: "uploaded.png" };
      await chooseUpload(page, uploadID, [posted]);
      await assertMultipart(run.multipart, [posted], "preview-source");
      await expect(row(page, uploadID, posted.name)).toHaveClass(/ant-upload-list-item-done/);
      await expect
        .poll(() => events(run).some((entry) => entry.finished && fileOf(entry).status === "done"))
        .toBe(true);
      await expect.poll(() => gates.length).toBeGreaterThan(1);
      await expect.poll(() => gates.every((gate) => gate.ready)).toBe(true);
      const callbackCount = events(run).length,
        latest = gates[gates.length - 1];
      for (const gate of gates.slice(0, -1)) gate.release();
      await expect
        .poll(
          () =>
            previews(run).filter(
              (entry) => entry.requestHeaders["x-preview-control"] === "upload" && entry.finished,
            ).length,
        )
        .toBe(gates.length - 1);
      expect(await row(page, uploadID, posted.name).locator("img").count()).toBe(0);
      latest.release();
      await loaded(page, uploadID, posted.name, latest.url);
      expect(events(run)).toHaveLength(callbackCount);
      for (const entry of previews(run).filter(
        (entry) => entry.requestHeaders["x-preview-control"] === "upload",
      ))
        receipt(entry, posted, "upload");
      await healthy(page, run);
      await capture(page, "source");
    } finally {
      for (const gate of gates) gate.release();
    }
  });

  test("IsImageURL uses the same image and icon branches in SSR and the mounted list", async ({
    page,
  }) => {
    const run = await open(page, "predicate"),
      yes = "upload-preview-true-control",
      no = "upload-preview-false-control";
    await loaded(page, yes, "as-image.txt", "/upload-preview-samples/document.svg");
    await expect(row(page, yes, "as-image-empty.txt").locator("img")).toHaveCount(0);
    await expect(row(page, yes, "as-image-empty.txt").locator(".anticon-picture")).toHaveCount(1);
    await expect(row(page, no, "hide-image.png").locator("img")).toHaveCount(0);
    await expect(row(page, no, "hide-image.png").locator(".anticon-file")).toHaveCount(1);
    expect(
      await page.evaluate((html) => {
        const doc = new DOMParser().parseFromString(html ?? "", "text/html");
        return [
          doc.querySelectorAll("#upload-preview-true-control-root img").length,
          doc.querySelectorAll("#upload-preview-true-control-root .anticon-picture").length,
          doc.querySelectorAll("#upload-preview-false-control-root img").length,
          doc.querySelectorAll("#upload-preview-false-control-root .anticon-file").length,
        ];
      }, run.html),
    ).toEqual([1, 1, 0, 1]);
    expect(run.entries).toEqual([]);
    expect(run.multipart).toEqual([]);
    await healthy(page, run);
    await capture(page, "predicate");
  });
});

test.describe("Upload custom preview touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("owner removal aborts a real pending preview and the restored owner accepts a fresh file", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      id = "upload-preview-lifecycle-control",
      pending = uploadPayload("pending.txt");
    await chooseUpload(page, id, [pending], true);
    await expect.poll(() => previews(run)[0]?.status).toBe(200);
    receipt(previews(run)[0], pending, "lifecycle");
    expect(previews(run)[0].finished).toBe(false);
    await expect.poll(() => events(run).filter((entry) => entry.finished).length).toBe(1);
    await region(page, "close");
    await expect(root(page, id)).toHaveCount(0);
    await expect.poll(() => previews(run)[0]?.failure).toBe(uploadAbortCode(page));
    await region(page, "restore");
    await expect(root(page, id)).toBeVisible();
    await expect(root(page, id).locator(".ant-upload-list-item")).toHaveCount(0);
    const fresh = await png(page, "fresh.png");
    await chooseUpload(page, id, [fresh], true);
    await loaded(page, id, fresh.name);
    await expect.poll(() => previews(run).filter((entry) => entry.finished).length).toBe(1);
    receipt(previews(run)[1], fresh, "lifecycle");
    await expect
      .poll(
        () =>
          events(run).filter((entry) => entry.path.startsWith("/events/") && entry.finished).length,
      )
      .toBe(2);
    expect(
      events(run)
        .filter((entry) => entry.path.startsWith("/events/"))
        .map((entry) => fileOf(entry).name),
    ).toEqual([pending.name, fresh.name]);
    expect(run.multipart).toEqual([]);
    await healthy(page, run);
    await capture(page, "lifecycle");
  });
});
