import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import {
  assertMultipart,
  chooseUpload,
  uploadPayload,
  watchMultipart,
} from "./fixtures/upload-native";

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
const rows = (page: Page, id: string) => root(page, id).locator(".ant-upload-list-item");
const fileOf = (envelope: Record<string, unknown>) =>
  readComputed((envelope.data as { file: unknown }).file) as FileInfo;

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
    if (request.method() !== "POST" || !/^\/(events|actions)\/upload-ref\//.test(path)) return;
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
        if (!response) throw Error("Upload Ref response missing");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { uploadRefHealth: health });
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
  const response = await page.goto(`/components/upload?ref=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const run = { entries, errors, jobs, multipart };
  runs.set(page, run);
  return run;
}
async function completed(page: Page, request: string) {
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (window as unknown as { uploadRefHealth: Health }).uploadRefHealth.complete.includes(
            request,
          ),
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
  const path = `/events/upload-ref/${group}/change`,
    reply = page.waitForResponse((response) => new URL(response.url()).pathname === path);
  await chooseUpload(page, `upload-ref-${group}-control`, [file], touch);
  const response = await reply;
  expect(response.status()).toBe(200);
  await completed(page, (await response.json()).request);
  return fileOf(response.request().postDataJSON());
}
async function snapshot(page: Page, group: string, name: string, status?: string) {
  const id = `upload-ref-${group}-snapshot`;
  await expect(rows(page, id)).toHaveCount(1);
  await expect(root(page, id).locator(".ant-upload-list-item-name")).toHaveAttribute("title", name);
  if (status !== undefined)
    await expect(rows(page, id)).toHaveClass(new RegExp(`ant-upload-list-item-${status}(?: |$)`));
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
    .locator(`#upload-ref-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await expect
    .poll(() =>
      page
        .locator(`#upload-ref-${group}`)
        .evaluate(
          (node) =>
            node
              .getAnimations({ subtree: true })
              .filter((animation) => animation.playState === "running").length,
        ),
    )
    .toBe(0);
  await page.screenshot({
    path: test.info().outputPath(`upload-ref-${group}.png`),
    caret: "initial",
  });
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
    () => (window as unknown as { uploadRefHealth: Health }).uploadRefHealth,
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
    () => (window as unknown as { uploadRefHealth: Health }).uploadRefHealth,
  );
  await writeFile(
    test.info().outputPath("upload-ref-http.json"),
    JSON.stringify({ ...run, jobs: undefined, health }, null, 2),
  );
});

test.describe("Upload Ref desktop", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });
  test("native callbacks update the live File and Capture reads each resulting list in command order", async ({
    page,
  }) => {
    const run = await open(page, "manual"),
      file = uploadPayload("manual.txt"),
      group = "manual",
      path = "/events/upload-ref/manual/change";
    const initial = await select(page, group, file);
    expect(initial.name).toBe(file.name);
    expect(initial.status).toBeUndefined();
    await page.locator("#upload-ref-manual-capture").click();
    await snapshot(page, group, file.name);
    const started = fileOf(await invoke(page, "upload-ref-manual-start", path));
    expect(started).toMatchObject({
      uid: initial.uid,
      name: file.name,
      status: "uploading",
      percent: 0,
    });
    await snapshot(page, group, file.name, "uploading");
    const progress = await invoke(page, "upload-ref-manual-progress", path);
    expect(fileOf(progress)).toMatchObject({ uid: initial.uid, status: "uploading", percent: 40 });
    expect(readComputed((progress.data as { event: { percent: unknown } }).event.percent)).toBe(40);
    await snapshot(page, group, file.name, "uploading");
    await expect(
      root(page, "upload-ref-manual-snapshot").locator("[role=progressbar]"),
    ).toHaveAttribute("aria-valuenow", "40");
    const failed = fileOf(await invoke(page, "upload-ref-manual-error", path));
    expect(failed).toMatchObject({
      uid: initial.uid,
      status: "error",
      error: { name: "Error", message: "文件处理未完成" },
      response: { stage: "review" },
    });
    await snapshot(page, group, file.name, "error");
    const succeeded = fileOf(await invoke(page, "upload-ref-manual-success", path));
    expect(succeeded).toMatchObject({
      uid: initial.uid,
      status: "done",
      percent: 100,
      response: { ok: true, source: "Ref.OnSuccess" },
    });
    expect(succeeded.xhr).toBeUndefined();
    await snapshot(page, group, file.name, "done");
    expect(run.entries).toHaveLength(5);
    expect(run.multipart).toEqual([]);
    await healthy(page, run);
    await capture(page, group);
  });
  test("a completed default request supplies the same real XHR to Ref.OnSuccess without another upload", async ({
    page,
  }) => {
    const run = await open(page, "xhr"),
      file = uploadPayload("xhr.txt"),
      path = "/events/upload-ref/xhr/change";
    await chooseUpload(page, "upload-ref-xhr-control", [file]);
    await assertMultipart(run.multipart, [file], "ref-xhr");
    await expect(page.locator("#upload-ref-xhr-success")).toBeVisible();
    await expect
      .poll(() =>
        run.entries.some((entry) => entry.finished && fileOf(entry.envelope).status === "done"),
      )
      .toBe(true);
    const first = run.entries
      .map((entry) => fileOf(entry.envelope))
      .find((file) => file.status === "done");
    if (!first) throw Error("completed native XHR callback missing");
    expect(first.xhr).toEqual({
      kind: "xml-http-request",
      readyState: 4,
      status: 200,
      statusText: "OK",
      responseURL: new URL("/upload/ref/xhr", page.url()).href,
    });
    const before = run.entries.length;
    const again = fileOf(await invoke(page, "upload-ref-xhr-success", path));
    expect(again).toMatchObject({
      uid: first.uid,
      status: "done",
      percent: 100,
      response: { ok: true, source: "Ref.XHR", server: first.response },
    });
    expect(again.xhr).toEqual(first.xhr);
    expect(run.entries).toHaveLength(before + 1);
    expect(run.multipart).toHaveLength(1);
    await snapshot(page, "xhr", file.name, "done");
    await healthy(page, run);
    await capture(page, "xhr");
  });
});

test.describe("Upload Ref touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("Capture identifies the actual wrapper and reads the fresh list after owner removal and restoration", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      group = "lifecycle",
      id = "upload-ref-lifecycle-control",
      old = uploadPayload("old.txt");
    const initial = await select(page, group, old, true);
    await page.locator("#upload-ref-lifecycle-capture").tap();
    await snapshot(page, group, old.name);
    await expect(page.locator("#upload-ref-lifecycle-native-id")).toHaveValue(`${id}-root`);
    await expect(page.locator("#upload-ref-lifecycle-native-component")).toHaveValue("upload");
    await root(page, id).evaluate((node) => Object.assign(window, { uploadRefOldRoot: node }));
    await invoke(page, "upload-ref-lifecycle-close", "/actions/upload-ref/lifecycle/close", true);
    await expect(root(page, id)).toHaveCount(0);
    await expect(page.locator("#upload-ref-lifecycle-capture")).toHaveCount(0);
    await invoke(
      page,
      "upload-ref-lifecycle-restore",
      "/actions/upload-ref/lifecycle/restore",
      true,
    );
    await expect(root(page, id)).toBeVisible();
    expect(
      await root(page, id).evaluate(
        (node) => node === (window as unknown as { uploadRefOldRoot: Element }).uploadRefOldRoot,
      ),
    ).toBe(false);
    await expect(rows(page, id)).toHaveCount(0);
    await page.locator("#upload-ref-lifecycle-capture").tap();
    await expect(rows(page, "upload-ref-lifecycle-snapshot")).toHaveCount(0);
    const fresh = uploadPayload("fresh.txt"),
      current = await select(page, group, fresh, true);
    expect(current.uid).not.toBe(initial.uid);
    await page.locator("#upload-ref-lifecycle-capture").tap();
    await snapshot(page, group, fresh.name);
    await expect(page.locator("#upload-ref-lifecycle-native-id")).toHaveValue(
      await root(page, id).evaluate((node) => node.id),
    );
    expect(run.multipart).toEqual([]);
    expect(run.entries).toHaveLength(4);
    await healthy(page, run);
    await capture(page, group);
  });
});
