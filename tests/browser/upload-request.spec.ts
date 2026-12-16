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
  const multipart = watchMultipart(page);
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  page.on("console", (e) => recordConsoleError(e, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/(queries|events|actions)\/upload-request\//.test(path))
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
    Object.assign(window, { uploadRequestHealth: state });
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
  const response = await page.goto(`/components/upload?request=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, entries, pending, multipart };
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
            window as unknown as { uploadRequestHealth: Health }
          ).uploadRequestHealth.complete.includes(request as string),
        request,
      ),
    )
    .toBe(true);
}
async function region(page: Page, name: "close" | "restore") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/upload-request/lifecycle/${name}`,
  );
  await page.locator(`#upload-request-lifecycle-${name}`).click();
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
    .locator(`#upload-request-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-request-${group}.png`),
  });
}
type Rejection = { file: string; role: "action" | "data" };
function metadata(entry: Entry) {
  return readComputed((entry.envelope.data as Decision).file) as {
    name: string;
    uid: string;
    size: number;
  };
}
async function bytes(
  run: Awaited<ReturnType<typeof open>>,
  files: UploadPayload[],
  profile: string,
) {
  await expect
    .poll(() => run.multipart.filter((entry) => entry.finished && entry.response).length)
    .toBe(files.length);
  expect(run.multipart).toHaveLength(files.length);
  for (const entry of run.multipart) {
    const actual = entry.response?.files[0],
      file = files.find((file) => file.name === actual?.name);
    if (!file) throw Error("unexpected multipart file");
    const data = run.entries.find(
      (entry) =>
        entry.path === `/queries/upload-request/${profile}` &&
        (entry.envelope.data as Decision).kind === "data" &&
        metadata(entry).name === file.name,
    );
    if (!data) throw Error("missing actual Data callback");
    const uid = metadata(data).uid,
      category = file.name.startsWith("report-") ? "report" : "other";
    expect(new URL(entry.url).pathname).toBe(`/upload/request/${profile}/${category}`);
    expect(entry.method).toBe("POST");
    expect(entry.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(entry.status).toBe(200);
    expect(entry.failure).toBeUndefined();
    expect(entry.response?.ok).toBe(true);
    expect(entry.response?.files).toEqual([
      {
        field: "attachment",
        name: file.name,
        size: file.buffer.length,
        sha256: createHash("sha256").update(file.buffer).digest("hex"),
        type: file.mimeType,
      },
    ]);
    expect(entry.response?.fields).toEqual({
      purpose: [`request-${profile}`],
      originalName: [file.name],
      bytes: [String(file.buffer.length)],
      uid: [uid],
      category: [category === "report" ? "报告" : "附件"],
    });
    expect(entry.response?.demoHeader).toBe(`request-${profile}`);
  }
}
async function finish(
  page: Page,
  run: Awaited<ReturnType<typeof open>>,
  expected: Rejection[] = [],
) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.pending);
  const failures = run.entries.filter((entry) => entry.status === 500);
  expect(failures).toHaveLength(expected.length);
  const diagnostics: string[] = [];
  for (const rejection of expected) {
    const failed = failures.filter(
      (entry) =>
        metadata(entry).name === rejection.file &&
        (entry.envelope.data as Decision).kind === rejection.role,
    );
    expect(failed).toHaveLength(1);
    expect(failed[0].path).toBe("/queries/upload-request/lifecycle");
    diagnostics.push(`antgo: event request failed (500): ${failed[0].text}`);
  }
  for (const entry of run.entries) {
    if (entry.failure !== undefined) {
      expect(entry.path).toBe("/queries/upload-request/lifecycle");
      expect((entry.envelope.data as Decision).kind).toBe("data");
      expect(entry.failure).toBe(uploadAbortCode(page));
      expect(entry.finished).toBe(false);
      continue;
    }
    expect(entry.finished).toBe(true);
    if (entry.status === 500) continue;
    expect(entry.status).toBe(200);
    expect(entry.body?.outcome).toBe("ok");
    for (const name of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[name]).toEqual(entry.envelope[name]);
    if (entry.path.startsWith("/queries/")) {
      const data = entry.envelope.data as Decision;
      expect(entry.body?.operations).toEqual([
        expect.objectContaining({
          type: "upload.process",
          target: `${data.owner}-root`,
          data: expect.objectContaining({
            request: data.request,
            kind: data.kind,
            uid: metadata(entry).uid,
          }),
        }),
      ]);
      if (data.kind !== "before") expect(Object.hasOwn(data, "fileList")).toBe(false);
    }
  }
  const health = await page.evaluate(
    () => (window as unknown as { uploadRequestHealth: Health }).uploadRequestHealth,
  );
  expect(health.csp).toEqual([]);
  expect([...health.errors].sort()).toEqual([...diagnostics].sort());
  const network500 =
    "Failed to load resource: the server responded with a status of 500 (Internal Server Error)";
  expect(
    run.errors.filter(
      (error) =>
        error !== network500 && !diagnostics.some((diagnostic) => error.includes(diagnostic)),
    ),
  ).toEqual([]);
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
    test.info().outputPath("upload-request-http.json"),
    JSON.stringify({ ...run, pending: undefined, health, diagnostics, passed: true }, null, 2),
  );
}

test.describe("Upload request desktop", () => {
  test.use({ viewport: { width: 1440, height: 1050 } });
  test("Go Action and Data preserve each original file and batch order while returning different real multipart targets", async ({
    page,
  }) => {
    const run = await open(page, "route"),
      id = "upload-request-route-control",
      files = [uploadPayload("report-a.txt"), uploadPayload("notes.txt")];
    let release = () => {},
      announce = () => {};
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      ready = new Promise<void>((resolve) => {
        announce = resolve;
      });
    await page.route("**/queries/upload-request/route", async (route) => {
      const data = route.request().postDataJSON().data as Decision;
      if (
        data.kind !== "action" ||
        (readComputed(data.file) as { name: string }).name !== "report-a.txt"
      ) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      announce();
      await gate;
      await route.fulfill({ response });
    });
    try {
      await chooseUpload(page, id, files);
      await ready;
      await expect
        .poll(() =>
          run.entries.some(
            (entry) =>
              entry.path === "/queries/upload-request/route" &&
              (entry.envelope.data as Decision).kind === "data" &&
              metadata(entry).name === "notes.txt" &&
              entry.finished,
          ),
        )
        .toBe(true);
      expect(
        run.entries.filter(
          (entry) =>
            (entry.envelope.data as Decision).kind === "data" &&
            metadata(entry).name === "report-a.txt",
        ),
      ).toHaveLength(0);
      expect(run.multipart).toHaveLength(0);
      await names(page, id, []);
      release();
      await names(
        page,
        id,
        files.map((file) => file.name),
      );
      await bytes(run, files, "route");
      for (const file of files) {
        const calls = run.entries.filter(
          (entry) =>
            entry.path === "/queries/upload-request/route" && metadata(entry).name === file.name,
        );
        expect(calls.map((entry) => (entry.envelope.data as Decision).kind)).toEqual([
          "before",
          "action",
          "data",
        ]);
        expect(metadata(calls[1])).toEqual(metadata(calls[0]));
        expect(metadata(calls[2])).toEqual(metadata(calls[0]));
        expect(metadata(calls[0]).size).toBe(file.buffer.length);
      }
      await expect(page.getByLabel("按文件请求结果", { exact: true })).toHaveValue(/report-a\.txt/);
      await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
      await capture(page, "route");
      await finish(page, run);
    } finally {
      release();
    }
  });
  test("Action and Data rejection each stop their whole batch and a fresh selection remains usable", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      id = "upload-request-lifecycle-control";
    const rejected: Rejection[] = [
      { file: "restricted.txt", role: "action" },
      { file: "missing-fields.txt", role: "data" },
    ];
    for (const [index, rejection] of rejected.entries()) {
      await chooseUpload(page, id, [
        uploadPayload(rejection.file),
        uploadPayload(`sibling-${index}.txt`),
      ]);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { uploadRequestHealth: Health }).uploadRequestHealth.errors
                .length,
          ),
        )
        .toBe(index + 1);
      await names(page, id, ["existing.txt"]);
      expect(run.multipart).toHaveLength(0);
    }
    const fresh = uploadPayload("report-recovered.txt");
    await chooseUpload(page, id, [fresh]);
    await names(page, id, ["existing.txt", fresh.name]);
    await bytes(run, [fresh], "lifecycle");
    await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
    await capture(page, "lifecycle");
    await finish(page, run, rejected);
  });
  test("closing a pending Data request cancels only its owner and fresh restored selection uploads original bytes", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      id = "upload-request-lifecycle-control";
    let release = () => {},
      announce = () => {},
      settle = () => {};
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      ready = new Promise<void>((resolve) => {
        announce = resolve;
      }),
      settled = new Promise<void>((resolve) => {
        settle = resolve;
      });
    await page.route("**/queries/upload-request/lifecycle", async (route) => {
      const data = route.request().postDataJSON().data as Decision;
      if (
        data.kind !== "data" ||
        (readComputed(data.file) as { name: string }).name !== "pending.txt"
      ) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      announce();
      await gate;
      if (!route.request().failure()) await route.fulfill({ response });
      settle();
    });
    try {
      await chooseUpload(page, id, [uploadPayload("pending.txt")]);
      await ready;
      await names(page, id, ["existing.txt"]);
      expect(run.multipart).toHaveLength(0);
      await region(page, "close");
      await expect(page.locator(`#${id}-root`)).toHaveCount(0);
      await expect
        .poll(() => run.entries.filter((entry) => entry.failure === uploadAbortCode(page)).length)
        .toBe(1);
      await region(page, "restore");
      await expect(page.locator("#upload-request-lifecycle-revision")).toHaveText("内容版本：1");
      release();
      await settled;
      const fresh = uploadPayload("fresh.txt");
      await chooseUpload(page, id, [fresh]);
      await names(page, id, ["existing.txt", fresh.name]);
      await bytes(run, [fresh], "lifecycle");
      await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
      await capture(page, "lifecycle");
      await finish(page, run);
    } finally {
      release();
    }
  });
});
test.describe("Upload request narrow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("touch selection uses real Go Action and Data without losing file bytes or overflowing the page", async ({
    page,
  }) => {
    const run = await open(page, "route"),
      id = "upload-request-route-control",
      file = uploadPayload("report-touch.txt");
    await chooseUpload(page, id, [file], true);
    await names(page, id, [file.name]);
    await bytes(run, [file], "route");
    await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
    await capture(page, "route");
    await finish(page, run);
  });
});
