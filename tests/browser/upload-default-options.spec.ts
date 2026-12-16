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
const fileOf = (envelope: Record<string, unknown>) =>
  readComputed((envelope.data as { file: unknown }).file) as FileInfo;

async function open(page: Page) {
  const entries: Entry[] = [],
    errors: string[] = [],
    jobs: Promise<void>[] = [],
    requests = new Map<unknown, Entry>(),
    multipart = watchMultipart(page);
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/(events|queries)\/upload-default-options\//.test(path))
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
        if (!response) throw Error("Upload default options response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { uploadDefaultOptionsHealth: health });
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
  const response = await page.goto(`/components/upload?default=normal&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const run = { entries, errors, jobs, multipart };
  runs.set(page, run);
  return run;
}
async function healthy(page: Page, run: Run) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.jobs);
  for (const entry of run.entries) {
    expect(entry.failure).toBeUndefined();
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { uploadDefaultOptionsHealth: Health }).uploadDefaultOptionsHealth,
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
    () => (window as unknown as { uploadDefaultOptionsHealth: Health }).uploadDefaultOptionsHealth,
  );
  await writeFile(
    test.info().outputPath("upload-default-options-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

type Receipt = {
  route: string;
  method: string;
  headers: Record<string, string>;
  fields: Record<string, string[]>;
  files: { field: string; name: string; type: string; size: number; sha256: string }[];
};
test("DefaultOptions replaces transport fields while the real XHR keeps files and callbacks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(() => {
    const calls: { credentials: boolean; url: string }[] = [];
    Object.assign(window, { uploadDefaultXHR: calls });
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      const call = { credentials: this.withCredentials, url: "" };
      calls.push(call);
      this.addEventListener(
        "loadend",
        () => {
          call.url = this.responseURL;
        },
        { once: true },
      );
      return send.call(this, body);
    };
  });
  const run = await open(page),
    files = [uploadPayload("route.txt"), uploadPayload("clear.txt")];
  await chooseUpload(page, "upload-default-options-control", files);
  await expect
    .poll(() => run.multipart.filter((entry) => entry.finished && entry.response).length)
    .toBe(2);
  await expect(
    page.locator("#upload-default-options-control-root .ant-upload-list-item-name"),
  ).toHaveText(files.map((file) => file.name));
  await expect(
    page.locator("#upload-default-options-control-root .ant-upload-list-item-uploading"),
  ).toHaveCount(0);
  for (const entry of run.multipart) {
    const receipt = entry.response as unknown as Receipt,
      item = receipt.files[0],
      file = files.find((file) => file.name === item.name);
    if (!file) throw Error("unexpected uploaded file");
    const routed = file.name === "route.txt",
      route = `/upload/default-options/${routed ? "routed" : "original"}`;
    expect(new URL(entry.url).pathname).toBe(route);
    expect(entry.method).toBe(routed ? "PUT" : "POST");
    expect(entry.status).toBe(200);
    expect(entry.failure).toBeUndefined();
    expect(entry.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(receipt.route).toBe(route);
    expect(receipt.method).toBe(entry.method);
    expect(receipt.files).toEqual([
      {
        field: routed ? "document" : "attachment",
        name: file.name,
        type: file.mimeType,
        size: file.buffer.length,
        sha256: createHash("sha256").update(file.buffer).digest("hex"),
      },
    ]);
    expect(receipt.fields).toEqual(
      routed ? { count: ["0"], approved: ["false"], "tags[]": ["alpha", "beta"] } : {},
    );
    expect(receipt.headers).toEqual({
      "X-Original": "",
      "X-Plan": routed ? "routed" : "",
      "X-Requested-With": routed ? "" : "XMLHttpRequest",
    });
  }
  await expect(page.locator("#upload-default-options-result")).toHaveValue(/route\.txt/);
  await expect(page.locator("#upload-default-options-result")).toHaveValue(/clear\.txt/);
  expect(
    JSON.parse(await page.locator("#upload-default-options-result").inputValue()),
  ).toHaveLength(2);
  const callbacks = run.entries.filter((entry) => entry.path.startsWith("/events/")),
    done = callbacks
      .map((entry) => fileOf(entry.envelope))
      .filter((file) => file.status === "done");
  expect(done).toHaveLength(2);
  for (const file of done) {
    const routed = file.name === "route.txt";
    expect(file.xhr).toEqual({
      kind: "xml-http-request",
      readyState: 4,
      status: 200,
      statusText: "OK",
      responseURL: new URL(`/upload/default-options/${routed ? "routed" : "original"}`, page.url())
        .href,
    });
  }
  const queries = run.entries.filter((entry) => entry.path.startsWith("/queries/"));
  expect(queries).toHaveLength(2);
  for (const entry of queries) {
    const options = readComputed((entry.envelope.data as { options: unknown }).options) as Record<
      string,
      unknown
    >;
    expect(options).toMatchObject({
      filename: "attachment",
      method: "post",
      data: { original: "discard" },
      headers: { "X-Original": "original", "X-Requested-With": "original" },
      withCredentials: true,
    });
  }
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { uploadDefaultXHR: { credentials: boolean; url: string }[] })
          .uploadDefaultXHR,
    ),
  ).toEqual(
    expect.arrayContaining([
      { credentials: false, url: new URL("/upload/default-options/routed", page.url()).href },
      { credentials: true, url: new URL("/upload/default-options/original", page.url()).href },
    ]),
  );
  await healthy(page, run);
  await page.mouse.move(2, 2);
  await page
    .locator("#upload-default-options")
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await expect
    .poll(() =>
      page
        .locator("#upload-default-options")
        .evaluate(
          (node) =>
            node
              .getAnimations({ subtree: true })
              .filter((animation) => animation.playState === "running").length,
        ),
    )
    .toBe(0);
  await page.screenshot({
    path: test.info().outputPath("upload-default-options.png"),
    caret: "initial",
  });
});
