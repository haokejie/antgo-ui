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
    conversions = watchConversions(page);
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  page.on("console", (e) => recordConsoleError(e, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      request.method() !== "POST" ||
      !/^\/(queries|events|actions)\/upload-transform\//.test(path)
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
    Object.assign(window, { uploadTransformHealth: state });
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
  const response = await page.goto(`/components/upload?transform=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, entries, pending, multipart, conversions };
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
            window as unknown as { uploadTransformHealth: Health }
          ).uploadTransformHealth.complete.includes(request as string),
        request,
      ),
    )
    .toBe(true);
}
async function region(page: Page, name: "close" | "restore") {
  const reply = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/actions/upload-transform/lifecycle/${name}`,
  );
  await page.locator(`#upload-transform-lifecycle-${name}`).click();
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
    .locator(`#upload-transform-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-transform-${group}.png`),
  });
}
type Conversion = {
  path: string;
  requestHeaders: Record<string, string>;
  status?: number;
  headers?: Record<string, string>;
  finished: boolean;
  failure?: string;
  bodyBase64?: string;
  bodySHA256?: string;
  bodyBytes?: number;
  bodyObservation?: "captured" | "empty-fetch-body";
};
function watchConversions(page: Page) {
  const entries: Conversion[] = [],
    pending: Promise<void>[] = [],
    requests = new Map<unknown, Conversion>();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/upload-transform/")) return;
    expect(request.method()).toBe("POST");
    const entry: Conversion = { path, requestHeaders: request.headers(), finished: false };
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
        if (!response) throw Error("Transform response missing");
        const body = await response.body();
        entry.headers = await response.allHeaders();
        entry.bodyBase64 = body.toString("base64");
        entry.bodySHA256 = createHash("sha256").update(body).digest("hex");
        entry.bodyBytes = body.length;
        entry.bodyObservation = body.length === 0 ? "empty-fetch-body" : "captured";
        entry.finished = true;
      })(),
    );
  });
  return { entries, pending };
}
function metadata(entry: Entry) {
  return readComputed((entry.envelope.data as Decision).file) as {
    name: string;
    size: number;
    type: string;
    uid: string;
  };
}
async function assertBytes(
  run: Awaited<ReturnType<typeof open>>,
  files: UploadPayload[],
  profile: string,
) {
  await expect
    .poll(
      () =>
        run.conversions.entries.filter((entry) => entry.finished && entry.status === 200).length,
    )
    .toBe(files.length);
  await expect
    .poll(() => run.multipart.filter((entry) => entry.finished && entry.response).length)
    .toBe(files.length);
  await Promise.all(run.conversions.pending);
  for (const file of files) {
    const conversions = run.conversions.entries.filter(
      (entry) =>
        entry.status === 200 &&
        decodeURIComponent(entry.headers?.["x-transform-source-name"] ?? "") === file.name,
    );
    expect(conversions).toHaveLength(1);
    const conversion = conversions[0];
    expect(conversion.path).toBe(`/upload-transform/${profile}`);
    expect(conversion.requestHeaders["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
    expect(conversion.requestHeaders["x-transform-demo"]).toBe(profile);
    expect(conversion.headers?.["x-transform-source-sha256"]).toBe(
      createHash("sha256").update(file.buffer).digest("hex"),
    );
    expect(conversion.headers?.["x-transform-source-bytes"]).toBe(String(file.buffer.length));
    expect(conversion.headers?.["x-transform-request-header"]).toBe(profile);
    const call = run.entries.find(
      (entry) =>
        entry.path === `/queries/upload-transform/${profile}` &&
        (entry.envelope.data as Decision).kind === "transform" &&
        metadata(entry).name === file.name,
    );
    if (!call) throw Error("original metadata query missing");
    const original = metadata(call);
    expect(original.size).toBe(file.buffer.length);
    expect(conversion.headers?.["x-transform-source-uid"]).toBe(original.uid);
    let expectedSize: number, expectedSHA256: string;
    if (profile === "image") {
      const outputBytes = conversion.headers?.["x-transform-output-bytes"],
        outputSHA256 = conversion.headers?.["x-transform-output-sha256"];
      if (!outputBytes || !outputSHA256) throw Error("missing actual PNG output proof");
      expectedSize = Number(outputBytes);
      expectedSHA256 = outputSHA256;
      expect(expectedSize).toBeGreaterThan(0);
      expect(expectedSHA256).toMatch(/^[0-9a-f]{64}$/);
      expect(expectedSHA256).not.toBe(createHash("sha256").update(file.buffer).digest("hex"));
    } else {
      const expectedBytes = Buffer.concat([Buffer.from("已由 Go 整理\n"), file.buffer]);
      expectedSize = expectedBytes.length;
      expectedSHA256 = createHash("sha256").update(expectedBytes).digest("hex");
    }
    expect(conversion.headers?.["x-transform-output-bytes"]).toBe(String(expectedSize));
    expect(conversion.headers?.["x-transform-output-sha256"]).toBe(expectedSHA256);
    const name =
      profile === "image" || file.name.endsWith(".file.txt") ? `processed-${file.name}` : file.name;
    const entry = run.multipart.find((entry) => entry.response?.files[0]?.name === name);
    if (!entry) throw Error("transformed multipart missing");
    expect(new URL(entry.url).pathname).toBe(`/upload/transform/${profile}`);
    expect(entry.method).toBe("POST");
    expect(entry.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(entry.status).toBe(200);
    expect(entry.failure).toBeUndefined();
    expect(entry.response?.ok).toBe(true);
    expect(entry.response?.files).toEqual([
      {
        field: "attachment",
        name,
        size: expectedSize,
        sha256: expectedSHA256,
        type: profile === "image" ? "image/png" : file.mimeType,
      },
    ]);
    expect(entry.response?.fields).toEqual({
      purpose: [`transform-${profile}`],
      originalName: [file.name],
      originalBytes: [String(file.buffer.length)],
      uid: [original.uid],
    });
    expect(entry.response?.demoHeader).toBe(`transform-${profile}`);
  }
}
async function media(page: Page) {
  await page.addInitScript(() => {
    const state = { created: [] as string[], revoked: [] as string[] };
    Object.assign(window, { uploadTransformMedia: state });
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      state.created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      state.revoked.push(url);
      revoke(url);
    };
  });
}
async function finish(
  page: Page,
  run: Awaited<ReturnType<typeof open>>,
  options: { failedTransform?: boolean; media?: boolean } = {},
) {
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
      expect(entry.body?.operations).toEqual([
        expect.objectContaining({
          type: "upload.process",
          target: `${data.owner}-root`,
          data: expect.objectContaining({
            kind: data.kind,
            request: data.request,
            uid: metadata(entry).uid,
          }),
        }),
      ]);
    }
  }
  await expect
    .poll(() =>
      run.conversions.entries.every((entry) => entry.finished || entry.failure !== undefined),
    )
    .toBe(true);
  await Promise.all(run.conversions.pending);
  expect(
    run.conversions.entries.filter((entry) => entry.status === 500 && entry.finished),
  ).toHaveLength(options.failedTransform ? 1 : 0);
  const canceled = run.conversions.entries.filter((entry) => entry.failure !== undefined);
  expect(canceled).toHaveLength(options.failedTransform ? 1 : 0);
  for (const entry of canceled) {
    expect(entry.path).toBe("/upload-transform/lifecycle");
    expect(entry.failure).toBe(uploadAbortCode(page));
    expect(entry.finished).toBe(false);
  }
  const health = await page.evaluate(
    () => (window as unknown as { uploadTransformHealth: Health }).uploadTransformHealth,
  );
  expect(health.errors).toEqual([]);
  expect(health.csp).toEqual([]);
  const network500 =
    "Failed to load resource: the server responded with a status of 500 (Internal Server Error)";
  expect(run.errors.filter((error) => !(options.failedTransform && error === network500))).toEqual(
    [],
  );
  if (options.media) {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const state = (
              window as unknown as {
                uploadTransformMedia: { created: string[]; revoked: string[] };
              }
            ).uploadTransformMedia,
            revoked = [...state.revoked];
          return state.created.filter((url) => {
            const index = revoked.indexOf(url);
            if (index < 0) return true;
            revoked.splice(index, 1);
            return false;
          }).length;
        }),
      )
      .toBe(0);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { uploadTransformMedia: { created: string[] } })
            .uploadTransformMedia.created.length,
      ),
    ).toBeGreaterThan(0);
  }
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (style) => style.nonce === config.nonce && style.sheet !== null,
        )
      );
    }),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const ids = await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
  await writeFile(
    test.info().outputPath("upload-transform-http.json"),
    JSON.stringify(
      {
        ...run,
        pending: undefined,
        conversions: { entries: run.conversions.entries },
        health,
        passed: true,
      },
      null,
      2,
    ),
  );
}

test.describe("Upload transform desktop", () => {
  test.use({ viewport: { width: 1440, height: 1050 } });
  test("real text bytes become Blob or named File while Action and Data keep original metadata", async ({
    page,
  }) => {
    const run = await open(page, "text"),
      id = "upload-transform-text-control",
      files = [uploadPayload("source.txt"), uploadPayload("source.file.txt")];
    await chooseUpload(page, id, files);
    await names(page, id, ["source.txt", "processed-source.file.txt"]);
    await assertBytes(run, files, "text");
    for (const file of files) {
      const calls = run.entries.filter(
        (entry) =>
          entry.path === "/queries/upload-transform/text" && metadata(entry).name === file.name,
      );
      expect(calls.map((entry) => (entry.envelope.data as Decision).kind)).toEqual([
        "before",
        "transform",
        "action",
        "data",
      ]);
      for (const call of calls.slice(1)) expect(metadata(call)).toEqual(metadata(calls[0]));
    }
    await expect(page.getByLabel("真实转换文件回执", { exact: true })).toHaveValue(
      /processed-source\.file\.txt/,
    );
    await capture(page, "text");
    await finish(page, run);
  });
  test("default PNG thumbnail depicts the actual parsed File and transformed multipart bytes", async ({
    page,
  }) => {
    await media(page);
    const run = await open(page, "image"),
      id = "upload-transform-image-control",
      original = await page.request.get("/upload-samples/scenery.png");
    expect(original.status()).toBe(200);
    const file = { name: "scenery.png", mimeType: "image/png", buffer: await original.body() };
    await chooseUpload(page, id, [file]);
    await names(page, id, ["processed-scenery.png"]);
    await assertBytes(run, [file], "image");
    const image = uploadRoot(page, id).locator(".ant-upload-list-item-thumbnail img");
    await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect(image).toHaveJSProperty("naturalWidth", 200);
    await expect(image).toHaveJSProperty("naturalHeight", 200);
    const pixel = await image.evaluate((node) => {
      const image = node as HTMLImageElement,
        canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("2d context unavailable");
      ctx.drawImage(image, 0, 0);
      return [...ctx.getImageData(100, 100, 1, 1).data];
    });
    expect(pixel).toEqual([250, 140, 22, 255]);
    const converted = run.conversions.entries.find((entry) => entry.status === 200);
    expect(converted?.bodySHA256).not.toBe(createHash("sha256").update(file.buffer).digest("hex"));
    await capture(page, "image");
    await finish(page, run, { media: true });
  });
  test("binary transform failure keeps the original and pending unmount cannot revive a restored Upload", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      id = "upload-transform-lifecycle-control";
    await chooseUpload(page, id, [uploadPayload("unavailable.txt")]);
    await names(page, id, ["unavailable.txt"]);
    await expect
      .poll(
        () =>
          run.conversions.entries.filter((entry) => entry.status === 500 && entry.finished).length,
      )
      .toBe(1);
    expect(run.multipart).toHaveLength(0);
    await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
    let release = () => {},
      announce = () => {},
      done = () => {};
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      ready = new Promise<void>((resolve) => {
        announce = resolve;
      }),
      settled = new Promise<void>((resolve) => {
        done = resolve;
      });
    await page.route(
      (url) => url.pathname === "/upload-transform/lifecycle",
      async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        announce();
        await gate;
        if (!route.request().failure()) await route.fulfill({ response });
        done();
      },
      { times: 1 },
    );
    try {
      await chooseUpload(page, id, [uploadPayload("pending.txt")]);
      await ready;
      await names(page, id, ["unavailable.txt"]);
      await region(page, "close");
      await expect(page.locator(`#${id}-root`)).toHaveCount(0);
      await expect
        .poll(
          () =>
            run.conversions.entries.filter((entry) => entry.failure === uploadAbortCode(page))
              .length,
        )
        .toBe(1);
      await region(page, "restore");
      await names(page, id, []);
      release();
      await settled;
      const file = uploadPayload("fresh.file.txt");
      await chooseUpload(page, id, [file]);
      await names(page, id, ["processed-fresh.file.txt"]);
      await assertBytes(run, [file], "lifecycle");
      await capture(page, "lifecycle");
      await finish(page, run, { failedTransform: true });
    } finally {
      release();
    }
  });
});
test.describe("Upload transform narrow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("touch selection uploads the actual processed File under strict CSP", async ({ page }) => {
    const run = await open(page, "text"),
      id = "upload-transform-text-control",
      file = uploadPayload("touch.file.txt");
    await chooseUpload(page, id, [file], true);
    await names(page, id, ["processed-touch.file.txt"]);
    await assertBytes(run, [file], "text");
    await capture(page, "text");
    await finish(page, run);
  });
});
