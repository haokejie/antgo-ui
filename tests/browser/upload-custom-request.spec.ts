import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import {
  chooseUpload,
  type UploadPayload,
  uploadAbortCode,
  uploadPayload,
  uploadRoot,
  watchMultipart,
} from "./fixtures/upload-native";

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
type Decision = {
  owner: string;
  kind: string;
  file: unknown;
  fileList?: unknown[];
  request: string;
};
async function open(page: Page, group: string) {
  const errors: string[] = [],
    entries: Entry[] = [],
    pending: Promise<void>[] = [],
    requests = new Map<unknown, Entry>();
  const multipart = watchMultipart(page),
    streams = watchStreams(page);
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  page.on("console", (e) => recordConsoleError(e, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      request.method() !== "POST" ||
      !/^\/(queries|events|actions)\/upload-custom-request\//.test(path)
    )
      return;
    const entry: Entry = { path, envelope: request.postDataJSON(), finished: false };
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
    pending.push(
      (async () => {
        const response = await request.response();
        if (!response) throw Error("Upload async request has no response");
        entry.text = await response.text();
        if (response.status() === 200) entry.body = JSON.parse(entry.text);
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const state: Health = { errors: [], csp: [], complete: [] };
    Object.assign(window, { uploadCustomRequestHealth: state });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      state.errors.push(detail instanceof Error ? detail.message : String(detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      state.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      state.complete.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/upload?custom=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, entries, pending, multipart, streams };
}
async function names(page: Page, id: string, expected: string[]) {
  await expect
    .poll(() =>
      uploadRoot(page, id)
        .locator(".ant-upload-list-item-name")
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("title"))),
    )
    .toEqual(expected);
}
async function completed(page: Page, request: unknown) {
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (
            window as unknown as { uploadCustomRequestHealth: Health }
          ).uploadCustomRequestHealth.complete.includes(request as string),
        request,
      ),
    )
    .toBe(true);
}
async function region(page: Page, name: "close" | "restore") {
  const reply = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/actions/upload-custom-request/lifecycle/${name}`,
  );
  await page.locator(`#upload-custom-request-lifecycle-${name}`).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  await completed(page, (await response.json()).request);
}
async function capture(page: Page, group: string) {
  await page.mouse.move(2, 2);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-upload-wrapper [class]")].filter((node) =>
            [...node.classList].some((name) =>
              /-animate(?:-inline)?-(appear|enter|leave)(-|$)/.test(name),
            ),
          ).length,
      ),
    )
    .toBe(0);
  await page
    .locator(`#upload-custom-request-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-custom-request-${group}.png`),
  });
}
type StreamEntry = {
  path: string;
  method: string;
  requestHeaders: Record<string, string>;
  status?: number;
  headers?: Record<string, string>;
  finished: boolean;
  failure?: string;
  text?: string;
};
function watchStreams(page: Page) {
  const entries: StreamEntry[] = [],
    pending: Promise<void>[] = [],
    requests = new Map<unknown, StreamEntry>();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/upload-request-stream/")) return;
    const entry: StreamEntry = {
      path,
      method: request.method(),
      requestHeaders: request.headers(),
      finished: false,
    };
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = requests.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    pending.push(
      (async () => {
        entry.headers = await response.allHeaders();
      })(),
    );
  });
  page.on("requestfailed", (request) => {
    const entry = requests.get(request);
    if (entry) entry.failure = request.failure()?.errorText;
  });
  page.on("requestfinished", (request) => {
    const entry = requests.get(request);
    if (!entry) return;
    pending.push(
      (async () => {
        const response = await request.response();
        if (!response) throw Error("missing Stream response");
        entry.text = await response.text();
        entry.finished = true;
      })(),
    );
  });
  return { entries, pending };
}
function fileOf(entry: Entry) {
  return readComputed((entry.envelope.data as { file: unknown }).file) as Record<string, unknown>;
}
function changes(run: Awaited<ReturnType<typeof open>>, name: string) {
  return run.entries.filter(
    (entry) => entry.path === "/events/upload-custom-request/change" && fileOf(entry).name === name,
  );
}
function states(run: Awaited<ReturnType<typeof open>>, name: string) {
  return changes(run, name).map((entry) => {
    const file = fileOf(entry);
    return [file.status, file.percent];
  });
}
async function streamProof(
  run: Awaited<ReturnType<typeof open>>,
  file: UploadPayload,
  profile: string,
) {
  await expect
    .poll(
      () =>
        run.streams.entries.filter(
          (entry) => entry.headers?.["x-request-source-name"] === file.name,
        ).length,
    )
    .toBe(1);
  const entry = run.streams.entries.find(
    (entry) => entry.headers?.["x-request-source-name"] === file.name,
  );
  if (!entry) throw Error("missing real Stream byte receipt");
  expect(entry.path).toBe(`/upload-request-stream/${profile}`);
  expect(entry.method).toBe("POST");
  expect(entry.requestHeaders["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
  expect(entry.requestHeaders["x-request-stream"]).toBe(profile);
  expect(entry.status).toBe(200);
  expect(entry.headers?.["content-type"]).toMatch(/^application\/x-ndjson/);
  expect(entry.headers?.["x-request-source-bytes"]).toBe(String(file.buffer.length));
  expect(entry.headers?.["x-request-source-sha256"]).toBe(
    createHash("sha256").update(file.buffer).digest("hex"),
  );
  expect(entry.headers?.["x-request-header"]).toBe(profile);
  const query = run.entries.find(
    (entry) => entry.path.startsWith("/queries/") && fileOf(entry).name === file.name,
  );
  if (!query) throw Error("missing RequestInput query");
  const parsed = fileOf(query);
  expect(parsed.size).toBe(file.buffer.length);
  expect(parsed.type).toBe(file.mimeType);
  expect(entry.headers?.["x-request-source-uid"]).toBe(parsed.uid);
  const options = readComputed((query.envelope.data as { options: unknown }).options) as Record<
    string,
    unknown
  >;
  expect(options).toMatchObject({
    action: `/upload/custom-request/${profile}`,
    filename: "attachment",
    method: "POST",
    data: { purpose: `custom-${profile}` },
    headers: { "X-Upload-Demo": `custom-${profile}` },
  });
  return { entry, parsed };
}
async function finish(page: Page, run: Awaited<ReturnType<typeof open>>) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.pending);
  for (const entry of run.entries) {
    expect(entry.failure).toBeUndefined();
    expect(entry.finished).toBe(true);
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
    if (entry.path.startsWith("/queries/")) {
      const data = entry.envelope.data as Decision;
      expect(data.kind).toBe("request");
      expect(entry.body?.operations).toEqual([
        expect.objectContaining({
          type: "upload.process",
          target: `${data.owner}-root`,
          data: expect.objectContaining({
            kind: "request",
            request: data.request,
            uid: fileOf(entry).uid,
          }),
        }),
      ]);
    }
  }
  await expect
    .poll(() => run.streams.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.streams.pending);
  for (const entry of run.streams.entries) {
    if (entry.failure !== undefined) {
      expect(entry.path).toBe("/upload-request-stream/lifecycle");
      expect(entry.failure).toBe(uploadAbortCode(page));
      expect(entry.finished).toBe(false);
    } else {
      expect(entry.status).toBe(200);
      expect(entry.finished).toBe(true);
    }
  }
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { uploadCustomRequestHealth: Health }).uploadCustomRequestHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const script = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!script?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (style) => style.nonce === script.nonce && style.sheet !== null,
        )
      );
    }),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const ids = await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
  await writeFile(
    test.info().outputPath("upload-custom-request-http.json"),
    JSON.stringify(
      {
        ...run,
        pending: undefined,
        streams: { entries: run.streams.entries },
        health,
        passed: true,
      },
      null,
      2,
    ),
  );
}
async function done(page: Page, id: string, namesWanted: string[]) {
  await names(page, id, namesWanted);
  await expect(
    uploadRoot(page, id).locator(".ant-upload-list-item-uploading,.ant-upload-list-item-error"),
  ).toHaveCount(0);
}
function row(page: Page, id: string, name: string) {
  return uploadRoot(page, id)
    .locator("[data-antgo-upload-uid]")
    .filter({ has: page.locator(`.ant-upload-list-item-name[title=${JSON.stringify(name)}]`) });
}
async function success(
  run: Awaited<ReturnType<typeof open>>,
  file: UploadPayload,
  profile: string,
) {
  await expect
    .poll(() => states(run, file.name))
    .toEqual([
      ["uploading", 0],
      ["uploading", 25],
      ["uploading", 75],
      ["uploading", 100],
      ["done", 100],
    ]);
  const { parsed } = await streamProof(run, file, profile),
    last = fileOf(changes(run, file.name).at(-1) as Entry);
  expect(last.response).toEqual({
    stored: true,
    name: file.name,
    size: file.buffer.length,
    sha256: createHash("sha256").update(file.buffer).digest("hex"),
    type: file.mimeType,
    uid: parsed.uid,
  });
  expect(last.xhr).toBeUndefined();
  const events = changes(run, file.name)
    .slice(1, 4)
    .map((entry) =>
      readComputed((entry.envelope.data as { event: { percent: unknown } }).event.percent),
    );
  expect(events).toEqual([25, 75, 100]);
}

test.describe("Upload custom request desktop", () => {
  test.use({ viewport: { width: 1440, height: 1050 } });
  test("Provider and local request plans delegate real default XHR with original bytes, fields and headers", async ({
    page,
  }) => {
    const run = await open(page, "default"),
      provider = uploadPayload("provider-default.txt"),
      local = uploadPayload("local-default.txt");
    await chooseUpload(page, "upload-custom-request-provider-control", [provider]);
    await done(page, "upload-custom-request-provider-control", [provider.name]);
    await chooseUpload(page, "upload-custom-request-local-control", [local]);
    await done(page, "upload-custom-request-local-control", [local.name]);
    await expect
      .poll(() => run.multipart.filter((entry) => entry.finished && entry.response).length)
      .toBe(2);
    for (const file of [provider, local]) {
      const query = run.entries.find(
        (entry) => entry.path.startsWith("/queries/") && fileOf(entry).name === file.name,
      );
      if (!query) throw Error("missing actual CustomRequest source");
      expect(query.path).toBe(
        `/queries/upload-custom-request/${file === provider ? "provider" : "local"}`,
      );
      const input = readComputed((query.envelope.data as { options: unknown }).options) as Record<
        string,
        unknown
      >;
      expect(input).toMatchObject({
        action: "/upload/custom-request/default",
        filename: "attachment",
        method: "POST",
        data: { purpose: "custom-default" },
        headers: { "X-Upload-Demo": "custom-default" },
      });
      const entry = run.multipart.find((entry) => entry.response?.files[0]?.name === file.name);
      if (!entry) throw Error("native XHR multipart missing");
      expect(entry.status).toBe(200);
      expect(entry.failure).toBeUndefined();
      expect(entry.response?.files).toEqual([
        {
          field: "attachment",
          name: file.name,
          size: file.buffer.length,
          sha256: createHash("sha256").update(file.buffer).digest("hex"),
          type: file.mimeType,
        },
      ]);
      expect(entry.response?.fields).toEqual({ purpose: ["custom-default"] });
      expect(entry.response?.demoHeader).toBe("custom-default");
      await expect
        .poll(
          () => changes(run, file.name).filter((entry) => fileOf(entry).status === "done").length,
        )
        .toBe(1);
      expect(fileOf(changes(run, file.name).at(-1) as Entry).xhr).toMatchObject({
        kind: "xml-http-request",
        readyState: 4,
        status: 200,
        responseURL: new URL("/upload/custom-request/default", page.url()).href,
      });
    }
    expect(
      run.entries.filter((entry) => entry.path.startsWith("/queries/")).map((entry) => entry.path),
    ).toEqual(["/queries/upload-custom-request/provider", "/queries/upload-custom-request/local"]);
    expect(run.streams.entries).toHaveLength(0);
    await capture(page, "default");
    await finish(page, run);
  });
  test("Go NDJSON preserves callback order and byte receipts, reports business error, and EOF never synthesizes done", async ({
    page,
  }) => {
    const run = await open(page, "stream"),
      id = "upload-custom-request-stream-control",
      file = uploadPayload("stream.txt");
    await chooseUpload(page, id, [file]);
    await done(page, id, [file.name]);
    await success(run, file, "stream");
    const failed = uploadPayload("failed.txt");
    await chooseUpload(page, id, [failed]);
    await expect
      .poll(() => states(run, failed.name))
      .toEqual([
        ["uploading", 0],
        ["uploading", 25],
        ["error", 0],
      ]);
    const { parsed } = await streamProof(run, failed, "stream");
    const error = fileOf(changes(run, failed.name).at(-1) as Entry);
    expect(error.error).toEqual({ message: "文件处理被服务器拒绝", code: "POLICY" });
    expect(error.response).toEqual({
      stored: false,
      name: failed.name,
      size: failed.buffer.length,
      sha256: createHash("sha256").update(failed.buffer).digest("hex"),
      type: failed.mimeType,
      uid: parsed.uid,
    });
    await expect(row(page, id, failed.name).locator(".ant-upload-list-item-error")).toHaveCount(1);
    const unfinished = uploadPayload("unfinished.txt");
    await chooseUpload(page, id, [unfinished]);
    await streamProof(run, unfinished, "stream");
    await expect
      .poll(
        () =>
          run.streams.entries.find(
            (entry) => entry.headers?.["x-request-source-name"] === unfinished.name,
          )?.finished,
      )
      .toBe(true);
    await expect
      .poll(() => states(run, unfinished.name))
      .toEqual([
        ["uploading", 0],
        ["uploading", 25],
        ["uploading", 75],
      ]);
    await completed(page, changes(run, unfinished.name).at(-1)?.envelope.request);
    await expect(
      row(page, id, unfinished.name).locator(".ant-upload-list-item-uploading"),
    ).toHaveCount(1);
    await row(page, id, unfinished.name).locator("[data-antgo-upload-control=remove]").click();
    await names(page, id, [file.name, failed.name]);
    expect(run.multipart).toHaveLength(0);
    await capture(page, "stream");
    await finish(page, run);
  });
  test("Ref Abort and Region destruction cancel actual streaming work, then restored selection remains usable", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      id = "upload-custom-request-lifecycle-control",
      first = uploadPayload("pending-abort.txt"),
      second = uploadPayload("pending-close.txt"),
      fresh = uploadPayload("fresh.txt");
    await chooseUpload(page, id, [first]);
    await expect
      .poll(() => states(run, first.name))
      .toEqual([
        ["uploading", 0],
        ["uploading", 25],
      ]);
    await streamProof(run, first, "lifecycle");
    await page.locator("#upload-custom-request-lifecycle-abort").click();
    await expect
      .poll(
        () => run.streams.entries.filter((entry) => entry.failure === uploadAbortCode(page)).length,
      )
      .toBe(1);
    await expect(row(page, id, first.name).locator(".ant-upload-list-item-uploading")).toHaveCount(
      1,
    );
    await row(page, id, first.name).locator("[data-antgo-upload-control=remove]").click();
    await names(page, id, []);
    await chooseUpload(page, id, [second]);
    await expect
      .poll(() => states(run, second.name))
      .toEqual([
        ["uploading", 0],
        ["uploading", 25],
      ]);
    await streamProof(run, second, "lifecycle");
    await region(page, "close");
    await expect(page.locator(`#${id}-root`)).toHaveCount(0);
    await expect
      .poll(
        () => run.streams.entries.filter((entry) => entry.failure === uploadAbortCode(page)).length,
      )
      .toBe(2);
    await region(page, "restore");
    await names(page, id, []);
    await chooseUpload(page, id, [fresh]);
    await done(page, id, [fresh.name]);
    await success(run, fresh, "lifecycle");
    expect(run.multipart).toHaveLength(0);
    await capture(page, "lifecycle");
    await finish(page, run);
  });
});
test.describe("Upload custom request narrow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("touch selection uses Go stream progress and exact real file bytes under strict CSP", async ({
    page,
  }) => {
    const run = await open(page, "stream"),
      id = "upload-custom-request-stream-control",
      file = uploadPayload("touch-stream.txt");
    await chooseUpload(page, id, [file], true);
    await done(page, id, [file.name]);
    await success(run, file, "stream");
    expect(run.multipart).toHaveLength(0);
    await capture(page, "stream");
    await finish(page, run);
  });
});

test("Upload concurrent transforms and streaming requests stop together when their Region closes", async ({
  page,
}) => {
  const run = await open(page, "lifecycle");
  const id = "upload-custom-request-batch-control";
  const files = ["pending-first.txt", "complete.txt", "pending-second.txt"].map((name) =>
    uploadPayload(name),
  );
  const receipts = new Map<string, string>();
  page.on("response", (r) => {
    if (new URL(r.url()).pathname !== "/upload-transform/text") return;
    const h = r.headers();
    receipts.set(h["x-transform-source-name"], h["x-transform-output-sha256"]);
  });
  await chooseUpload(page, id, files);
  await names(
    page,
    id,
    files.map((f) => f.name),
  );
  await expect.poll(() => receipts.size).toBe(3);
  await expect.poll(() => run.streams.entries.length).toBe(3);
  await expect.poll(() => run.streams.entries.every((s) => s.headers !== undefined)).toBe(true);
  for (const file of files) {
    const hash = createHash("sha256").update("已由 Go 整理\n").update(file.buffer).digest("hex");
    expect(receipts.get(file.name)).toBe(hash);
    const stream = run.streams.entries.find(
      (s) => s.headers?.["x-request-source-name"] === file.name,
    );
    expect(stream?.headers?.["x-request-source-sha256"]).toBe(hash);
    expect(stream?.path).toBe("/upload-request-stream/batch");
    if (file.name.startsWith("pending")) {
      await expect
        .poll(() => states(run, file.name))
        .toEqual([
          ["uploading", 0],
          ["uploading", 25],
        ]);
    } else {
      await expect.poll(() => states(run, file.name).at(-1)).toEqual(["done", 100]);
    }
  }
  const decisions = run.entries
    .filter((entry) => entry.path === "/queries/upload-custom-request/batch")
    .map((entry) => (entry.envelope.data as Decision).kind);
  expect(decisions.filter((kind) => kind === "transform")).toHaveLength(3);
  expect(decisions.filter((kind) => kind === "request")).toHaveLength(3);
  await region(page, "close");
  await expect(page.locator(`#${id}-root`)).toHaveCount(0);
  const cancelled = uploadAbortCode(page);
  await expect
    .poll(() => run.streams.entries.filter((s) => s.failure === cancelled).length)
    .toBe(2);
  await region(page, "restore");
  await names(page, id, []);
  const fresh = uploadPayload("fresh-batch.txt");
  await chooseUpload(page, id, [fresh]);
  await done(page, id, [fresh.name]);
  await expect.poll(() => states(run, fresh.name).at(-1)).toEqual(["done", 100]);
  expect(run.streams.entries).toHaveLength(4);
  for (const file of files.filter((f) => f.name.startsWith("pending")))
    expect(states(run, file.name)).toEqual([
      ["uploading", 0],
      ["uploading", 25],
    ]);
  await expect
    .poll(() => run.entries.every((e) => e.finished && e.status === 200 && !e.failure))
    .toBe(true);
  await Promise.all([...run.pending, ...run.streams.pending]);
  expect(run.errors).toEqual([]);
  const health = await page.evaluate(
    () => (window as unknown as { uploadCustomRequestHealth: Health }).uploadCustomRequestHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  await expect(page.locator("[style]")).toHaveCount(0);
});
