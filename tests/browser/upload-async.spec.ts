import { writeFile } from "node:fs/promises";
import { readComputed } from "../../internal/browser/shared/computed";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import {
  assertMultipart,
  chooseUpload,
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
    if (request.method() !== "POST" || !/^\/(queries|events|actions)\/upload-async\//.test(path))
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
    Object.assign(window, { uploadAsyncHealth: state });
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
  const response = await page.goto(`/components/upload?async=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, entries, pending, multipart };
}
function row(page: Page, id: string, name: string) {
  return uploadRoot(page, id)
    .locator("[data-antgo-upload-uid]")
    .filter({ has: page.locator(`.ant-upload-list-item-name[title=${JSON.stringify(name)}]`) });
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
          (window as unknown as { uploadAsyncHealth: Health }).uploadAsyncHealth.complete.includes(
            request as string,
          ),
        request,
      ),
    )
    .toBe(true);
}
async function region(page: Page, name: "close" | "restore") {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/upload-async/lifecycle/${name}`,
  );
  await page.locator(`#upload-async-lifecycle-${name}`).click();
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
    .locator(`#upload-async-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-async-${group}.png`),
  });
}
async function finish(
  page: Page,
  run: Awaited<ReturnType<typeof open>>,
  rejected?: { file: string; role: "before" | "remove" },
) {
  await expect
    .poll(() => run.entries.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.pending);
  const failures = run.entries.filter((entry) => entry.status === 500);
  expect(failures).toHaveLength(rejected ? 1 : 0);
  let diagnostic: string | undefined;
  if (rejected) {
    const failure = failures[0];
    expect(failure.path).toBe(`/queries/upload-async/${rejected.role}`);
    expect((readComputed((failure.envelope.data as Decision).file) as { name: string }).name).toBe(
      rejected.file,
    );
    diagnostic = `antgo: event request failed (500): ${failure.text}`;
  }
  for (const entry of run.entries) {
    if (entry.failure !== undefined) {
      expect(entry.path).toBe("/queries/upload-async/before");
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
          data: expect.objectContaining({ request: data.request, kind: data.kind }),
        }),
      ]);
    }
  }
  const health = await page.evaluate(
    () => (window as unknown as { uploadAsyncHealth: Health }).uploadAsyncHealth,
  );
  expect(health.csp).toEqual([]);
  expect(health.errors).toEqual(rejected?.role === "remove" ? [diagnostic] : []);
  const network500 =
    "Failed to load resource: the server responded with a status of 500 (Internal Server Error)";
  expect(
    run.errors.filter(
      (error) =>
        error !== network500 &&
        !(rejected?.role === "remove" && diagnostic && error.includes(diagnostic)),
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
    test.info().outputPath("upload-async-http.json"),
    JSON.stringify({ ...run, pending: undefined, health, diagnostic, passed: true }, null, 2),
  );
}

test.describe("Upload async desktop", () => {
  test.use({ viewport: { width: 1440, height: 1050 } });
  test("parallel before decisions keep original batch order through reordered upload, keep, ignore and rejection responses", async ({
    page,
  }) => {
    const run = await open(page, "before"),
      id = "upload-async-before-control";
    const files = [
      "first.txt",
      "list.keep.txt",
      "omit.ignore.txt",
      "denied.reject.txt",
      "last.txt",
    ].map((name) => uploadPayload(name));
    const held = new Map<
      string,
      {
        release: () => void;
        finished: Promise<void>;
        envelope: Record<string, unknown>;
        status: number;
      }
    >();
    await page.route("**/queries/upload-async/before", async (route) => {
      const envelope = route.request().postDataJSON(),
        file = readComputed(envelope.data.file) as { name: string };
      const response = await route.fetch();
      let release = () => {},
        done = () => {};
      const gate = new Promise<void>((resolve) => {
          release = resolve;
        }),
        finished = new Promise<void>((resolve) => {
          done = resolve;
        });
      held.set(file.name, { release, finished, envelope, status: response.status() });
      await gate;
      await route.fulfill({ response });
      done();
    });
    try {
      await chooseUpload(page, id, files);
      await expect.poll(() => held.size).toBe(files.length);
      expect(run.multipart).toHaveLength(0);
      await names(page, id, []);
      for (const file of files) {
        const entry = held.get(file.name);
        if (!entry) throw Error("missing actual Go decision");
        const data = entry.envelope.data as Decision;
        expect((readComputed(data.file) as { name: string; size: number }).name).toBe(file.name);
        expect(
          (data.fileList ?? []).map((item) => (readComputed(item) as { name: string }).name),
        ).toEqual(files.map((file) => file.name));
        expect(entry.status).toBe(file.name === "denied.reject.txt" ? 500 : 200);
      }
      for (const file of files.slice(1).reverse()) {
        const entry = held.get(file.name);
        if (!entry) throw Error("missing held decision");
        entry.release();
        await entry.finished;
        await expect
          .poll(() =>
            run.entries.some(
              (value) =>
                (value.envelope.data as Decision).request ===
                  (entry.envelope.data as Decision).request && value.finished,
            ),
          )
          .toBe(true);
      }
      expect(run.multipart).toHaveLength(0);
      await names(page, id, []);
      const first = held.get("first.txt");
      if (!first) throw Error("missing first batch decision");
      first.release();
      await names(page, id, ["first.txt", "list.keep.txt", "denied.reject.txt", "last.txt"]);
      await assertMultipart(run.multipart, [files[0], files[4]], "async-before");
      await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
      await expect(page.getByLabel("异步上传列表状态", { exact: true })).toHaveValue(/first\.txt/);
      await capture(page, "before");
      await finish(page, run, { file: "denied.reject.txt", role: "before" });
    } finally {
      for (const value of held.values()) value.release();
    }
  });

  test("remove waits for Go, false vetoes and a failed HTTP decision leaves the real file", async ({
    page,
  }) => {
    const run = await open(page, "remove"),
      id = "upload-async-remove-control";
    let release = () => {},
      arrived = () => {};
    const ready = new Promise<void>((resolve) => {
        arrived = resolve;
      }),
      gate = new Promise<void>((resolve) => {
        release = resolve;
      });
    await page.route(
      "**/queries/upload-async/remove",
      async (route) => {
        const response = await route.fetch();
        arrived();
        await gate;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    try {
      await row(page, id, "removable.txt").locator("[data-antgo-upload-control=remove]").click();
      await ready;
      await names(page, id, ["removable.txt", "locked.txt", "failed.txt"]);
      release();
      await names(page, id, ["locked.txt", "failed.txt"]);
      const veto = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/queries/upload-async/remove",
      );
      await row(page, id, "locked.txt").locator("[data-antgo-upload-control=remove]").click();
      const response = await veto;
      expect(response.status()).toBe(200);
      await completed(page, (await response.json()).request);
      await names(page, id, ["locked.txt", "failed.txt"]);
      const rejected = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/queries/upload-async/remove",
      );
      await row(page, id, "failed.txt").locator("[data-antgo-upload-control=remove]").click();
      expect((await rejected).status()).toBe(500);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { uploadAsyncHealth: Health }).uploadAsyncHealth.errors.length,
          ),
        )
        .toBe(1);
      await names(page, id, ["locked.txt", "failed.txt"]);
      expect(run.multipart).toHaveLength(0);
      await capture(page, "remove");
      await finish(page, run, { file: "failed.txt", role: "remove" });
    } finally {
      release();
    }
  });

  test("unmount cancels an actual pending Go decision and its old result cannot revive a restored Upload", async ({
    page,
  }) => {
    const run = await open(page, "lifecycle"),
      id = "upload-async-lifecycle-control";
    let release = () => {},
      arrived = () => {},
      settled = () => {};
    const gate = new Promise<void>((resolve) => {
        release = resolve;
      }),
      ready = new Promise<void>((resolve) => {
        arrived = resolve;
      }),
      released = new Promise<void>((resolve) => {
        settled = resolve;
      });
    await page.route(
      "**/queries/upload-async/before",
      async (route) => {
        const response = await route.fetch();
        arrived();
        await gate;
        if (!route.request().failure()) await route.fulfill({ response });
        settled();
      },
      { times: 1 },
    );
    try {
      await chooseUpload(page, id, [uploadPayload("obsolete.txt")]);
      await ready;
      expect(run.multipart).toHaveLength(0);
      await region(page, "close");
      await expect(page.locator(`#${id}-root`)).toHaveCount(0);
      await expect
        .poll(() => run.entries.filter((entry) => entry.failure === uploadAbortCode(page)).length)
        .toBe(1);
      await region(page, "restore");
      await expect(page.locator(`#${id}-root`)).toBeVisible();
      await names(page, id, []);
      release();
      await released;
      const fresh = uploadPayload("fresh.txt");
      await chooseUpload(page, id, [fresh]);
      await names(page, id, [fresh.name]);
      await assertMultipart(run.multipart, [fresh], "async-lifecycle");
      await capture(page, "lifecycle");
      await finish(page, run);
    } finally {
      release();
    }
  });
});

test.describe("Upload async narrow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("touch selection uploads original bytes after a real Go metadata decision", async ({
    page,
  }) => {
    const run = await open(page, "before"),
      id = "upload-async-before-control",
      file = uploadPayload("touch.txt");
    await chooseUpload(page, id, [file], true);
    await names(page, id, [file.name]);
    await assertMultipart(run.multipart, [file], "async-before");
    await expect(uploadRoot(page, id).locator(".ant-upload-list-item-uploading")).toHaveCount(0);
    await capture(page, "before");
    await finish(page, run);
  });
});
