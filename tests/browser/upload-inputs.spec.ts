import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import {
  chooseUpload,
  dropUpload,
  type MultipartEntry,
  type UploadPayload,
  uploadDone,
  uploadPayload,
  watchMultipart,
} from "./fixtures/upload-native";

type JSONEntry = {
  path: string;
  status: number;
  finished: boolean;
  envelope: Record<string, unknown>;
  body: Record<string, unknown>;
};
type ExpectedUpload = {
  file: UploadPayload;
  route: string;
  profile: string;
  fields?: Record<string, string[]>;
};
async function open(page: Page, group: string) {
  const errors: string[] = [],
    json: JSONEntry[] = [],
    pending: Promise<void>[] = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const multipart = watchMultipart(page);
  page.on("response", (response) => {
    const pathname = new URL(response.url()).pathname;
    if (
      response.request().method() !== "POST" ||
      !/^\/(events|actions)\/upload-inputs\//.test(pathname)
    )
      return;
    pending.push(
      (async () => {
        json.push({
          path: pathname,
          status: response.status(),
          finished: (await response.finished()) === null,
          envelope: response.request().postDataJSON(),
          body: await response.json(),
        });
      })(),
    );
  });
  await page.addInitScript(() => {
    const health = { errors: [] as string[], csp: [] as string[] };
    const completed: string[] = [];
    Object.assign(window, { uploadInputsHealth: health, uploadInputsCompleted: completed });
    document.addEventListener("antgo:error", (event) =>
      health.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      completed.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/upload?inputs=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, json, pending, multipart };
}
async function assertUploads(entries: MultipartEntry[], expected: ExpectedUpload[]) {
  const ordered = (value: unknown) =>
    Object.fromEntries(
      Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
    );
  const key = (route: string, file: unknown, fields: unknown, header: unknown) =>
    JSON.stringify({ route, file: ordered(file), fields: ordered(fields), header });
  const actual = () =>
    entries
      .filter((entry) => entry.finished && entry.response)
      .map((entry) =>
        key(
          new URL(entry.url).pathname,
          entry.response?.files[0],
          entry.response?.fields,
          entry.response?.demoHeader,
        ),
      )
      .sort();
  const wanted = expected
    .map(({ file, route, profile, fields }) =>
      key(
        route,
        {
          field: "attachment",
          name: file.name,
          size: file.buffer.length,
          sha256: createHash("sha256").update(file.buffer).digest("hex"),
          type: file.mimeType,
        },
        fields ?? { purpose: [profile] },
        profile,
      ),
    )
    .sort();
  await expect.poll(actual).toEqual(wanted);
  expect(entries).toHaveLength(expected.length);
  for (const entry of entries) {
    expect(entry.method).toBe("POST");
    expect(entry.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(entry.status).toBe(200);
    expect(entry.failure).toBeUndefined();
    expect(entry.response?.ok).toBe(true);
    expect(entry.response?.files).toHaveLength(1);
  }
}
async function finish(page: Page, run: Awaited<ReturnType<typeof open>>) {
  await Promise.all(run.pending);
  for (const entry of run.json) {
    expect(entry.status).toBe(200);
    expect(entry.finished).toBe(true);
    expect(entry.body.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { uploadInputsHealth: { errors: string[]; csp: string[] } })
          .uploadInputsHealth,
    ),
  ).toEqual({ errors: [], csp: [] });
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
  await writeFile(
    test.info().outputPath("upload-inputs-http.json"),
    JSON.stringify({ ...run, pending: undefined, passed: true }, null, 2),
  );
}
async function paste(page: Page, file: UploadPayload) {
  return page.evaluate(
    (item) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(item.bytes)], item.name, { type: item.mimeType }));
      const event = new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      });
      // Firefox can discard clipboardData supplied to ClipboardEvent's constructor.
      // Use the same file-backed transfer for this scripted paste on both engines.
      if (event.clipboardData?.files.length !== data.files.length)
        Object.defineProperty(event, "clipboardData", { value: data });
      if (event.clipboardData?.files[0]?.name !== item.name)
        throw Error("Paste fixture lost the submitted file");
      document.dispatchEvent(event);
      return event.defaultPrevented;
    },
    { name: file.name, mimeType: file.mimeType, bytes: [...file.buffer] },
  );
}
async function action(page: Page, name: "remove" | "restore") {
  const response = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/upload-inputs/paste/${name}`,
  );
  await page.locator(`#upload-input-paste-${name}`).click();
  const reply = await response;
  expect(reply.status()).toBe(200);
  const body = await reply.json();
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (window as unknown as { uploadInputsCompleted: string[] }).uploadInputsCompleted.includes(
            request,
          ),
        body.request,
      ),
    )
    .toBe(true);
}
async function capture(page: Page, group: string) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-upload-wrapper [class]")].filter((node) =>
            [...node.classList].some((name) => /-animate-(appear|enter|leave)(-|$)/.test(name)),
          ).length,
      ),
    )
    .toBe(0);
  await page.locator(`#upload-${group}`).scrollIntoViewIfNeeded();
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-inputs-${group}.png`),
  });
}

test.describe("Upload inputs desktop", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });
  test("real directory chooser retains paths and disabled document paste unmounts without extra requests", async ({
    page,
  }) => {
    const run = await open(page, "directory"),
      folder = test.info().outputPath("selection-folder");
    const first = uploadPayload("shared.txt", "目录第一份\n\0A"),
      second = uploadPayload("shared.txt", "目录第二份\n\0B");
    for (const [sub, file] of [
      ["甲", first],
      ["乙", second],
    ] as const) {
      await mkdir(path.join(folder, sub), { recursive: true });
      await writeFile(path.join(folder, sub, file.name), file.buffer);
    }
    await writeFile(path.join(folder, "ignored.bin"), Buffer.from([0, 1, 2]));
    await expect(page.locator("#upload-input-directory")).toHaveAttribute("directory", "directory");
    await expect(page.locator("#upload-input-directory")).toHaveAttribute(
      "webkitdirectory",
      "webkitdirectory",
    );
    const chooser = page.waitForEvent("filechooser");
    await page.locator("#upload-input-directory-choose").click();
    const picker = await chooser;
    const selected = await page.evaluateHandle(() => {
      const types: string[] = [];
      document.addEventListener(
        "change",
        (event) => {
          const input = event.target;
          if (!(input instanceof HTMLInputElement) || input.id !== "upload-input-directory")
            throw Error("Expected the actual directory input");
          for (const file of input.files ?? []) {
            if (file.name === "shared.txt") types.push(file.type);
          }
        },
        { capture: true, once: true },
      );
      return types;
    });
    await picker.setFiles(folder);
    // Chromium may finish setFiles before the directory change event is dispatched.
    await uploadDone(page, "upload-input-directory", ["shared.txt", "shared.txt"]);
    const types = await selected.jsonValue();
    await selected.dispose();
    expect(types).toHaveLength(2);
    // Firefox's directory chooser may omit File.type. File parts without a
    // declared MIME type use the multipart binary media type.
    expect(types[0]).toBe(types[1]);
    if (types[0] === "") {
      first.mimeType = "application/octet-stream";
      second.mimeType = "application/octet-stream";
    } else expect(types[0]).toBe("text/plain");
    await expect(page.getByLabel("Upload directory paths", { exact: true })).toHaveValue(
      ["selection-folder/乙/shared.txt", "selection-folder/甲/shared.txt"].sort().join("\n"),
    );
    await expect(
      page.locator("#upload-input-paste-root input[data-antgo-upload-input]"),
    ).toBeDisabled();
    await expect(page.locator("#upload-input-paste-choose")).toBeDisabled();
    await page.getByLabel("Upload input note", { exact: true }).fill("焦点在备注里");
    const pasted = uploadPayload("pasted.txt");
    expect(await paste(page, pasted)).toBe(true);
    await uploadDone(page, "upload-input-paste-root", [pasted.name]);
    await action(page, "remove");
    await expect(page.locator("#upload-input-paste-removed")).toHaveText("粘贴监听已卸载");
    expect(await paste(page, uploadPayload("must-not-upload.txt"))).toBe(false);
    await action(page, "restore");
    const restored = uploadPayload("restored-paste.txt");
    expect(await paste(page, restored)).toBe(true);
    await uploadDone(page, "upload-input-paste-root", [restored.name]);
    await assertUploads(run.multipart, [
      ...[first, second].map((file) => ({
        file,
        route: "/upload/inputs/directory",
        profile: "inputs-directory",
      })),
      ...[pasted, restored].map((file) => ({
        file,
        route: "/upload/inputs/paste",
        profile: "inputs-paste",
      })),
    ]);
    await capture(page, "directory");
    await finish(page, run);
  });
  test("Accept object native mode, pre-uid Provider filter and explicit empty override follow source", async ({
    page,
  }) => {
    const run = await open(page, "accept");
    for (const id of ["native", "filter"])
      await expect(page.locator(`#upload-input-accept-${id}`)).toHaveAttribute("accept", ".txt");
    await expect(page.locator("#upload-input-accept-clear")).toHaveAttribute("accept", "");
    const native = { ...uploadPayload("native.bin"), mimeType: "application/octet-stream" };
    await dropUpload(page, "upload-input-accept-native", [native]);
    await uploadDone(page, "upload-input-accept-native", [native.name]);
    const allowed = uploadPayload("allow.txt", "small"),
      denied = uploadPayload("deny.txt", "small"),
      large = uploadPayload("allow-large.txt", "x".repeat(80));
    await chooseUpload(page, "upload-input-accept-filter", [allowed, denied, large]);
    await uploadDone(page, "upload-input-accept-filter", [allowed.name]);
    const cleared = uploadPayload("deny-clear.txt", "x".repeat(90));
    await chooseUpload(page, "upload-input-accept-clear", [cleared]);
    await uploadDone(page, "upload-input-accept-clear", [cleared.name]);
    await assertUploads(run.multipart, [
      { file: native, route: "/upload/inputs/accept-native", profile: "inputs-accept-native" },
      { file: allowed, route: "/upload/inputs/accept-filter", profile: "inputs-accept-filter" },
      { file: cleared, route: "/upload/inputs/accept-clear", profile: "inputs-accept-clear" },
    ]);
    await capture(page, "accept");
    await finish(page, run);
  });
  test("original names resolve different multipart actions and exact per-file data", async ({
    page,
  }) => {
    const run = await open(page, "dynamic"),
      files = [uploadPayload("report-original.txt"), uploadPayload("photo-original.txt")];
    await chooseUpload(page, "upload-input-dynamic", files);
    await uploadDone(
      page,
      "upload-input-dynamic",
      files.map((file) => file.name),
    );
    await assertUploads(
      run.multipart,
      files.map((file) => {
        const category = file.name.includes("report-") ? "report" : "other";
        return {
          file,
          route: `/upload/inputs/dynamic/${category}`,
          profile: "inputs-dynamic",
          fields: {
            purpose: ["inputs-dynamic"],
            originalName: [file.name],
            bytes: [String(file.buffer.length)],
            category: [category],
          },
        };
      }),
    );
    await capture(page, "dynamic");
    await finish(page, run);
  });
});
test.describe("Upload inputs narrow", () => {
  test.use({ viewport: { width: 390, height: 1000 }, hasTouch: true });
  test("three new groups remain readable and touch chooser keeps dynamic request fields", async ({
    page,
  }) => {
    const run = await open(page, "normal");
    for (const group of ["directory", "accept", "dynamic"])
      await expect(page.locator(`#upload-${group}`)).toHaveCount(1);
    const file = uploadPayload("report-touch.txt");
    await chooseUpload(page, "upload-input-dynamic", [file], true);
    await uploadDone(page, "upload-input-dynamic", [file.name]);
    await assertUploads(run.multipart, [
      {
        file,
        route: "/upload/inputs/dynamic/report",
        profile: "inputs-dynamic",
        fields: {
          purpose: ["inputs-dynamic"],
          originalName: [file.name],
          bytes: [String(file.buffer.length)],
          category: ["report"],
        },
      },
    ]);
    await capture(page, "dynamic");
    await finish(page, run);
  });
});
