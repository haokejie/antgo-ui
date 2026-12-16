import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import {
  assertMultipart,
  chooseUpload,
  uploadDone,
  uploadPayload,
  uploadRoot,
  watchMultipart,
} from "./fixtures/upload-native";

type Run = {
  errors: string[];
  json: {
    status: number;
    finished: boolean;
    path: string;
    envelope: Record<string, unknown>;
    body: Record<string, unknown>;
  }[];
  pending: Promise<void>[];
  multipart: ReturnType<typeof watchMultipart>;
};
type MediaHealth = {
  errors: string[];
  csp: string[];
  created: string[];
  revoked: string[];
  completed: string[];
};
async function open(page: Page, group: string): Promise<Run> {
  const errors: string[] = [],
    json: Run["json"] = [],
    pending: Promise<void>[] = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const multipart = watchMultipart(page);
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (
      response.request().method() !== "POST" ||
      !/^\/(events|actions)\/upload-pictures\//.test(path)
    )
      return;
    pending.push(
      (async () => {
        json.push({
          path,
          status: response.status(),
          finished: (await response.finished()) === null,
          envelope: response.request().postDataJSON(),
          body: await response.json(),
        });
      })(),
    );
  });
  await page.addInitScript(() => {
    const state: MediaHealth = { errors: [], csp: [], created: [], revoked: [], completed: [] };
    Object.assign(window, { uploadPicturesHealth: state });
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
    document.addEventListener("antgo:error", (event) =>
      state.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      state.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      state.completed.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/upload?pictures=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  expect(response?.headers()["content-security-policy"]).toMatch(/img-src[^;]*blob:/);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, json, pending, multipart };
}
function row(page: Page, id: string, name: string) {
  return uploadRoot(page, id)
    .locator("[data-antgo-upload-uid]")
    .filter({ has: page.getByText(name, { exact: true }) });
}
async function stable(page: Page) {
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
}
async function capture(page: Page, group: string) {
  await stable(page);
  await page.locator(`#upload-picture-${group}`).scrollIntoViewIfNeeded();
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-picture-${group}.png`),
  });
}
async function samplePNG(page: Page, name: string) {
  const response = await page.request.get("/upload-samples/scenery.png");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
  return { name, mimeType: "image/png", buffer: await response.body() };
}
async function feedback(page: Page, kind: "preview" | "download") {
  const field = page.getByLabel("Upload picture feedback", { exact: true });
  await expect
    .poll(async () => (await field.inputValue()).split(String.fromCharCode(10), 1)[0])
    .toBe(kind);
  const text = await field.inputValue();
  return JSON.parse(text.slice(text.indexOf(String.fromCharCode(10)) + 1)) as Record<
    string,
    unknown
  >;
}
async function newPage(page: Page, click: () => Promise<unknown>, expected: string) {
  const created = page.context().waitForEvent("page");
  await click();
  const popup = await created;
  try {
    await popup.waitForURL(new URL(expected, page.url()).href);
    await popup.waitForLoadState("domcontentloaded");
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  } finally {
    await popup.close();
  }
}
async function finish(page: Page, run: Run, requireBlob = false) {
  await Promise.all(run.pending);
  for (const entry of run.json) {
    expect(entry.status).toBe(200);
    expect(entry.finished).toBe(true);
    expect(entry.body.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body[field]).toEqual(entry.envelope[field]);
  }
  expect(run.errors).toEqual([]);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const state = (window as unknown as { uploadPicturesHealth: MediaHealth })
          .uploadPicturesHealth;
        const revoked = [...state.revoked];
        return state.created.filter((url) => {
          const index = revoked.indexOf(url);
          if (index < 0) return true;
          revoked.splice(index, 1);
          return false;
        }).length;
      }),
    )
    .toBe(0);
  const media = await page.evaluate(
    () => (window as unknown as { uploadPicturesHealth: MediaHealth }).uploadPicturesHealth,
  );
  expect(media.errors).toEqual([]);
  expect(media.csp).toEqual([]);
  if (requireBlob) expect(media.created.length).toBeGreaterThan(0);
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
  await writeFile(
    test.info().outputPath("upload-pictures-http.json"),
    JSON.stringify({ ...run, pending: undefined, media, passed: true }, null, 2),
  );
}

test.describe("Upload pictures desktop", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });
  test("server-seeded picture rows start statically without inline enter or appear motion", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const observed: string[] = [];
      Object.assign(window, { uploadPictureStartup: observed });
      new MutationObserver((records) => {
        for (const record of records) {
          const node = record.target;
          if (!(node instanceof Element) || !node.hasAttribute("data-antgo-upload-uid")) continue;
          for (const value of [record.oldValue ?? "", node.getAttribute("class") ?? ""])
            if (/-animate-inline-(appear|enter)(-|$)/.test(value)) observed.push(value);
        }
      }).observe(document, {
        subtree: true,
        attributes: true,
        attributeOldValue: true,
        attributeFilter: ["class"],
      });
    });
    const startup = [];
    for (const group of ["card", "circle"]) {
      const run = await open(page, group);
      const state = await page.evaluate(() => ({
        observed: (window as unknown as { uploadPictureStartup: string[] }).uploadPictureStartup,
        rows: [...document.querySelectorAll<HTMLElement>("[data-antgo-upload-uid]")].map((row) => ({
          classes: row.className,
          inlineHeight: row.style.height,
          height: row.getBoundingClientRect().height,
        })),
      }));
      expect(state.observed).toEqual([]);
      expect(state.rows.length).toBeGreaterThan(0);
      for (const row of state.rows) {
        expect(row.classes).not.toMatch(/-animate-inline-(appear|enter)(-|$)/);
        expect(row.inlineHeight).toBe("");
        expect(row.height).toBeGreaterThan(0);
      }
      await finish(page, run);
      startup.push({ group, ...state });
    }
    await writeFile(
      test.info().outputPath("upload-picture-startup.json"),
      JSON.stringify(startup, null, 2),
    );
  });
  test("picture list generates the default PNG thumbnail, sends real bytes and preserves typed action metadata", async ({
    page,
  }) => {
    const run = await open(page, "list"),
      id = "upload-picture-list-control";
    const seeded = row(page, id, "sample-photo.svg");
    await expect(seeded.locator("img")).toHaveAttribute("src", "/upload-samples/scenery.png");
    await expect(seeded.locator("img")).toHaveJSProperty("naturalWidth", 96);
    await expect(row(page, id, "notes.txt").locator("img")).toHaveCount(0);
    const pageCount = page.context().pages().length;
    await seeded.locator(".ant-upload-list-item-thumbnail").click();
    expect(await feedback(page, "preview")).toMatchObject({
      uid: "picture-photo",
      name: "sample-photo.svg",
      type: "image/svg+xml",
      status: "done",
      url: "/upload-samples/scenery.svg",
      thumbUrl: "/upload-samples/scenery.png",
    });
    expect(page.context().pages()).toHaveLength(pageCount);
    await row(page, id, "notes.txt").hover();
    await row(page, id, "notes.txt").locator("[data-antgo-upload-control=download]").click();
    const downloaded = await feedback(page, "download");
    expect(downloaded).toMatchObject({
      uid: "picture-note",
      name: "notes.txt",
      type: "text/plain",
      url: "/upload-samples/notes.txt",
    });
    expect(downloaded).not.toHaveProperty("thumbUrl");
    expect(page.context().pages()).toHaveLength(pageCount);
    const png = await samplePNG(page, "local-scene.png"),
      note = uploadPayload("uploaded-note.txt");
    await chooseUpload(page, id, [png, note]);
    await uploadDone(page, id, ["sample-photo.svg", "notes.txt", png.name, note.name]);
    const local = row(page, id, png.name).locator("img");
    await expect(local).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect(local).toHaveJSProperty("naturalWidth", 200);
    await expect(local).toHaveJSProperty("naturalHeight", 200);
    await expect(row(page, id, note.name).locator("img")).toHaveCount(0);
    await stable(page);
    await row(page, id, png.name).locator(".ant-upload-list-item-thumbnail").click();
    const previewed = await feedback(page, "preview");
    expect(previewed.name).toBe(png.name);
    expect(previewed.status).toBe("done");
    expect(previewed.thumbUrl).toMatch(/^data:image\/png;base64,/);
    expect(previewed.originFileObj).toMatchObject({
      kind: "file",
      name: png.name,
      size: png.buffer.length,
      type: "image/png",
    });
    await assertMultipart(run.multipart, [png, note], "pictures-list");
    const media = await page.evaluate(
      () => (window as unknown as { uploadPicturesHealth: MediaHealth }).uploadPicturesHealth,
    );
    expect(media.created.length).toBeGreaterThan(0);
    await capture(page, "list");
    const removed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/upload-pictures/list/remove",
    );
    await page.locator("#upload-picture-list-unmount").click();
    const response = await removed;
    expect(response.status()).toBe(200);
    const body = await response.json();
    await expect
      .poll(() =>
        page.evaluate(
          (request) =>
            (
              window as unknown as { uploadPicturesHealth: MediaHealth }
            ).uploadPicturesHealth.completed.includes(request),
          body.request,
        ),
      )
      .toBe(true);
    await expect(page.locator("#upload-picture-list-removed")).toHaveText("图片列表已卸载");
    await expect(uploadRoot(page, id)).toHaveCount(0);
    await finish(page, run, true);
  });
  test("picture-card keeps source append order, real noopener preview and URL download without callbacks", async ({
    page,
  }) => {
    const run = await open(page, "card"),
      id = "upload-picture-card-control",
      photo = row(page, id, "sample-photo.svg");
    expect(
      await uploadRoot(page, id)
        .locator(".ant-upload-list")
        .evaluate((node) =>
          node.lastElementChild?.contains(document.getElementById("upload-picture-card-control")),
        ),
    ).toBe(true);
    await photo.hover();
    expect(
      await photo
        .locator(".ant-upload-list-item-actions")
        .evaluate((node) => [...node.children].map((child) => child.tagName)),
    ).toEqual(["A", "BUTTON", "BUTTON"]);
    const preview = photo.locator(".ant-upload-list-item-actions a");
    await expect(preview).toHaveAttribute("href", "/upload-samples/scenery.svg");
    await expect(preview).toHaveAttribute("target", "_blank");
    await expect(preview).toHaveAttribute("rel", "noopener noreferrer");
    await newPage(page, () => preview.click(), "/upload-samples/scenery.svg");
    await photo.hover();
    await newPage(
      page,
      () => photo.locator("[data-antgo-upload-control=download]").click(),
      "/upload-samples/scenery.svg",
    );
    await row(page, id, "notes.txt").hover();
    await row(page, id, "notes.txt").locator("[data-antgo-upload-control=remove]").click();
    await uploadDone(page, id, ["sample-photo.svg"]);
    await capture(page, "card");
    expect(run.multipart).toHaveLength(0);
    expect(run.json).toHaveLength(0);
    await finish(page, run);
  });
  test("picture-circle keeps default preview while disabled hides remove and disables the chooser", async ({
    page,
  }) => {
    const run = await open(page, "circle"),
      enabled = row(page, "upload-picture-circle-control", "sample-photo.svg"),
      disabled = row(page, "upload-picture-disabled-root", "sample-photo.svg");
    await expect(enabled.locator("img")).toHaveJSProperty("naturalWidth", 96);
    await expect(disabled.locator("img")).toHaveJSProperty("naturalWidth", 96);
    await expect(
      page.locator("#upload-picture-disabled-root input[data-antgo-upload-input]"),
    ).toBeDisabled();
    await expect(page.locator("#upload-picture-disabled-choose")).toBeDisabled();
    await expect(disabled.locator("[data-antgo-upload-control=remove]")).toHaveCount(0);
    await expect(disabled.locator("[data-antgo-upload-control=download]")).toHaveCount(0);
    await disabled.hover();
    const preview = disabled.locator(".ant-upload-list-item-actions a");
    await expect(preview).toHaveAttribute("href", "/upload-samples/scenery.svg");
    await newPage(page, () => preview.click(), "/upload-samples/scenery.svg");
    await enabled.hover();
    await enabled.locator("[data-antgo-upload-control=remove]").click();
    await uploadDone(page, "upload-picture-circle-control", []);
    await capture(page, "circle");
    await finish(page, run);
  });
});
test.describe("Upload pictures narrow", () => {
  test.use({ viewport: { width: 390, height: 1000 }, hasTouch: true });
  test("circle thumbnail and wrapped chooser stay available to touch under strict CSP", async ({
    page,
  }) => {
    const run = await open(page, "circle"),
      id = "upload-picture-circle-control",
      png = await samplePNG(page, "touch-scene.png");
    await chooseUpload(page, id, [png], true);
    await uploadDone(page, id, ["sample-photo.svg", png.name]);
    await expect(row(page, id, png.name).locator("img")).toHaveAttribute(
      "src",
      /^data:image\/png;base64,/,
    );
    await expect(row(page, id, png.name).locator("img")).toHaveJSProperty("naturalWidth", 200);
    await assertMultipart(run.multipart, [png], "pictures-circle");
    await capture(page, "circle");
    await finish(page, run, true);
  });
});
