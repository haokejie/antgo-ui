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

type JSONEntry = {
  path: string;
  status?: number;
  finished: boolean;
  failure?: string;
  envelope: Record<string, unknown>;
  body?: Record<string, unknown>;
};
type Health = { errors: string[]; csp: string[]; completed: string[] };

async function open(page: Page, group: string) {
  const errors: string[] = [],
    json: JSONEntry[] = [],
    pending: Promise<void>[] = [],
    requested: string[] = [],
    requests = new Map<unknown, JSONEntry>();
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const multipart = watchMultipart(page);
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/(queries|events|actions)\/upload-content\//.test(path))
      return;
    requested.push(path);
    const entry: JSONEntry = { path, finished: false, envelope: request.postDataJSON() };
    json.push(entry);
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
        if (!response) throw Error("Upload JSON request finished without a response");
        entry.body = await response.json();
        entry.finished = true;
      })(),
    );
  });
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [], completed: [] };
    Object.assign(window, { uploadContentHealth: health });
    document.addEventListener("antgo:error", (event) =>
      health.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
    document.addEventListener("antgo:event-complete", (event) =>
      health.completed.push((event as CustomEvent<{ request: string }>).detail.request),
    );
  });
  const response = await page.goto(`/components/upload?content=${group}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, json, pending, requested, multipart };
}

function row(page: Page, id: string, name: string) {
  return uploadRoot(page, id)
    .locator("[data-antgo-upload-uid]")
    .filter({ has: page.locator(`.ant-upload-list-item-name[title=${JSON.stringify(name)}]`) });
}

async function done(page: Page, id: string, names: string[]) {
  const root = uploadRoot(page, id);
  await expect
    .poll(() =>
      root
        .locator(".ant-upload-list-item-name")
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("title"))),
    )
    .toEqual(names);
  await expect(root.locator(".ant-upload-list-item-uploading")).toHaveCount(0);
  await expect(root.locator(".ant-upload-list-item-error")).toHaveCount(0);
}

async function feedback(page: Page, label: string, kind: string) {
  const field = page.getByLabel(label, { exact: true });
  await expect.poll(async () => (await field.inputValue()).split("\n", 1)[0]).toBe(kind);
  const text = await field.inputValue();
  return JSON.parse(text.slice(text.indexOf("\n") + 1)) as Record<string, unknown>;
}

async function action(page: Page, name: "refresh" | "unmount", touch = false) {
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/upload-content/item/${name}`,
  );
  const button = page.locator(`#upload-content-item-${name}`);
  if (touch) await button.tap();
  else await button.click();
  const response = await reply;
  expect(response.status()).toBe(200);
  const body = await response.json();
  await expect
    .poll(() =>
      page.evaluate(
        (request) =>
          (
            window as unknown as { uploadContentHealth: Health }
          ).uploadContentHealth.completed.includes(request),
        body.request,
      ),
    )
    .toBe(true);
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
  await expect
    .poll(() =>
      page
        .locator(".ant-upload-list-picture-card .ant-upload-list-item")
        .evaluateAll((nodes) =>
          nodes.every((node) => getComputedStyle(node, "::before").opacity === "0"),
        ),
    )
    .toBe(true);
  await page
    .locator(`#upload-content-${group}`)
    .evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => scrollBy(0, -84));
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`upload-content-${group}.png`),
  });
}

async function finish(page: Page, run: Awaited<ReturnType<typeof open>>, expectedError?: string) {
  if (expectedError) {
    expect(run.errors).toHaveLength(1);
    expect(run.errors[0]).toContain(expectedError);
    expect(run.errors[0]).not.toMatch(/AggregateError|rollback failed|transaction order mismatch/);
  } else expect(run.errors).toEqual([]);
  await expect
    .poll(() => run.json.every((entry) => entry.finished || entry.failure !== undefined))
    .toBe(true);
  await Promise.all(run.pending);
  for (const entry of run.json) {
    if (entry.failure !== undefined) {
      expect(entry.path).toMatch(/^\/queries\/upload-content\//);
      expect(entry.failure).toBe(uploadAbortCode(page));
      expect(entry.finished).toBe(false);
      expect(entry.body).toBeUndefined();
      continue;
    }
    expect(entry.status).toBe(200);
    expect(entry.finished).toBe(true);
    expect(entry.body?.outcome).toBe("ok");
    for (const field of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(entry.body?.[field]).toEqual(entry.envelope[field]);
  }
  expect(
    await page.evaluate(() => {
      const { errors, csp } = (window as unknown as { uploadContentHealth: Health })
        .uploadContentHealth;
      return { errors, csp };
    }),
  ).toEqual({ errors: expectedError ? [`Error: ${expectedError}`] : [], csp: [] });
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
  expect(ids.length).toBe(new Set(ids).size);
  await writeFile(
    test.info().outputPath("upload-content-http.json"),
    JSON.stringify({ ...run, pending: undefined, passed: true }, null, 2),
  );
}

test.describe("Upload content desktop", () => {
  test.use({ viewport: { width: 1440, height: 1050 } });
  test("scalar slots and three file predicates work without Renderer queries", async ({ page }) => {
    const run = await open(page, "scalar"),
      id = "upload-content-scalar-control";
    const photo = row(page, id, "photo.svg"),
      locked = row(page, id, "locked.txt"),
      noDownload = row(page, id, "no-download.txt");
    await expect(locked.locator(".ant-upload-list-item-extra")).toHaveText("本地计算");
    await expect(photo.locator('.ant-upload-list-item-actions a svg[data-icon="eye"]')).toHaveCount(
      1,
    );
    await expect(locked.locator(".ant-upload-list-item-actions a")).toHaveCount(0);
    await expect(locked.locator("[data-antgo-upload-control=remove]")).toHaveCount(0);
    await expect(noDownload.locator("[data-antgo-upload-control=download]")).toHaveCount(0);
    await expect(
      photo.locator('[data-antgo-upload-control=download] svg[data-icon="download"]'),
    ).toHaveCount(1);
    await photo.hover();
    await photo.locator(".ant-upload-list-item-actions a").click();
    expect(await feedback(page, "Scalar 文件动作结果", "preview")).toMatchObject({
      uid: "content-photo",
      name: "photo.svg",
      status: "done",
      url: "/upload-samples/scenery.svg",
    });
    await photo.hover();
    await photo.locator("[data-antgo-upload-control=download]").click();
    expect(await feedback(page, "Scalar 文件动作结果", "download")).toMatchObject({
      uid: "content-photo",
      thumbUrl: "/upload-samples/scenery.png",
    });
    await noDownload.hover();
    await noDownload.locator("[data-antgo-upload-control=remove]").click();
    await done(page, id, ["photo.svg", "locked.txt"]);
    expect(run.requested.filter((path) => path.startsWith("/queries/"))).toEqual([]);
    expect(run.multipart).toHaveLength(0);
    await capture(page, "scalar");
    await finish(page, run);
  });

  test("Go slots follow uploading and done, and custom icon callbacks keep native Button events", async ({
    page,
  }) => {
    const run = await open(page, "slots"),
      id = "upload-content-slots-control",
      file = uploadPayload("rendered-slots.txt");
    const photo = row(page, id, "photo.svg");
    await expect(photo.locator("[data-upload-content-status=done]")).toHaveText("Go：done");
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/upload/content/slots", async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    try {
      await chooseUpload(page, id, [file]);
      const selected = row(page, id, file.name);
      await expect(selected.locator("[data-upload-content-status=uploading]")).toHaveText(
        "Go：uploading",
      );
      await expect(
        selected.locator('[data-upload-content-glyph=icon] svg[data-icon="file"]'),
      ).toHaveCount(1);
      release();
      await done(page, id, ["photo.svg", file.name]);
      await expect(selected.locator("[data-upload-content-status=done]")).toHaveText("Go：done");
      await assertMultipart(run.multipart, [file], "content-slots");
      await photo.hover();
      const button = photo.locator("[data-antgo-upload-control=download]");
      await button.evaluate((node) =>
        node.addEventListener(
          "click",
          (event) => {
            const mouse = event as MouseEvent;
            Object.assign(window, {
              uploadContentClick: {
                currentTargetID: node.id,
                clientX: mouse.clientX,
                clientY: mouse.clientY,
                button: mouse.button,
              },
            });
          },
          { capture: true, once: true },
        ),
      );
      await button.click();
      const original = await feedback(page, "Go 槽位文件动作结果", "download");
      const icon = await feedback(page, "Go 图标点击结果", "download");
      expect(readComputed(icon.file)).toEqual(original);
      const actual = await page.evaluate(
        () =>
          (window as unknown as { uploadContentClick: Record<string, unknown> }).uploadContentClick,
      );
      const iconEvent = icon.event as {
        type: string;
        currentTargetID: string;
        properties: Record<string, unknown>;
      };
      expect({
        ...iconEvent,
        properties: Object.fromEntries(
          Object.entries(iconEvent.properties).map(([key, value]) => [key, readComputed(value)]),
        ),
      }).toMatchObject({
        type: "click",
        currentTargetID: actual.currentTargetID,
        properties: { button: actual.button, clientX: actual.clientX, clientY: actual.clientY },
      });
      expect(run.requested.indexOf("/events/upload-content/download")).toBeLessThan(
        run.requested.indexOf("/events/upload-content/download-icon"),
      );
      await photo.hover();
      await photo.locator("[data-antgo-upload-control=remove]").click();
      expect(readComputed((await feedback(page, "Go 图标点击结果", "remove")).file)).toMatchObject({
        uid: "content-photo",
        name: "photo.svg",
      });
      await done(page, id, [file.name]);
      expect(run.json.some((entry) => entry.path === "/queries/upload-content/slots")).toBe(true);
      await capture(page, "slots");
      await finish(page, run);
    } finally {
      release();
    }
  });

  test("ItemRender adopts Origin once, keeps draft through files and Region, and forwards all three actions", async ({
    page,
  }) => {
    const run = await open(page, "item"),
      id = "upload-content-item-control",
      file = uploadPayload("rendered-item.txt");
    const draft = page.getByLabel("文件备注 locked.txt", { exact: true });
    await expect(row(page, id, "locked.txt").locator(".ant-upload-list-item")).toHaveCount(1);
    await draft.fill("逐项备注保留 😀");
    await chooseUpload(page, id, [file]);
    await done(page, id, ["locked.txt", file.name]);
    await expect(page.getByLabel(`文件备注 ${file.name}`, { exact: true })).toBeVisible();
    await expect(draft).toHaveValue("逐项备注保留 😀");
    await assertMultipart(run.multipart, [file], "content-item");
    const seed = row(page, id, "locked.txt");
    await seed.getByRole("button", { name: "预览文件", exact: true }).click();
    expect(await feedback(page, "条目文件动作结果", "preview")).toMatchObject({
      uid: "content-locked",
      name: "locked.txt",
    });
    await seed.locator("button[id$='-download']").click();
    expect(await feedback(page, "条目文件动作结果", "download")).toMatchObject({
      uid: "content-locked",
      url: "/upload-samples/notes.txt",
    });
    await action(page, "refresh");
    await expect(page.locator("#upload-content-item-revision")).toHaveText("版本：1");
    await expect(draft).toHaveValue("逐项备注保留 😀");
    await done(page, id, ["locked.txt", file.name]);
    await row(page, id, file.name).getByRole("button", { name: "移除此项", exact: true }).click();
    await done(page, id, ["locked.txt"]);
    await capture(page, "item");
    await action(page, "unmount");
    await expect(page.locator("#upload-content-item-removed")).toBeVisible();
    await expect(page.locator("[data-upload-content-item]")).toHaveCount(0);
    await expect(page.locator(`#${id}-root`)).toHaveCount(0);
    await finish(page, run);
  });

  test("a real Input mount failure restores Upload files and drafts, then Region retry succeeds", async ({
    page,
  }) => {
    const run = await open(page, "item"),
      id = "upload-content-item-control",
      file = uploadPayload("rollback-item.txt");
    const draft = page.getByLabel("文件备注 locked.txt", { exact: true });
    await draft.fill("回滚后保留的备注 😀");
    await chooseUpload(page, id, [file]);
    await done(page, id, ["locked.txt", file.name]);
    await page.getByLabel(`文件备注 ${file.name}`, { exact: true }).fill("新增文件备注");
    await expect(draft).toHaveValue("回滚后保留的备注 😀");
    await assertMultipart(run.multipart, [file], "content-item");
    const savedRoot = await page.locator(`#${id}-root`).elementHandle();
    if (!savedRoot) throw Error("missing actual Upload root");
    const revision = await page
      .locator("#upload-content-item-region")
      .getAttribute("data-antgo-revision");
    if (revision === null) throw Error("missing actual Upload Region revision");
    await page.evaluate(() => {
      const original = EventTarget.prototype.addEventListener;
      const fault = { fired: 0 };
      Object.assign(window, { uploadContentFault: fault });
      EventTarget.prototype.addEventListener = function (
        ...args: Parameters<EventTarget["addEventListener"]>
      ) {
        if (
          fault.fired === 0 &&
          this instanceof HTMLInputElement &&
          this.getAttribute("aria-label") === "文件备注 locked.txt" &&
          document.querySelector("#upload-content-item-revision")?.textContent === "版本：1"
        ) {
          fault.fired++;
          EventTarget.prototype.addEventListener = original;
          throw Error("Upload injected Input mount failure");
        }
        return original.apply(this, args);
      };
    });
    const failed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/upload-content/item/refresh",
    );
    await page.locator("#upload-content-item-refresh").click();
    expect((await failed).status()).toBe(200);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { uploadContentFault: { fired: number } }).uploadContentFault
              .fired,
        ),
      )
      .toBe(1);
    await expect.poll(() => run.errors.join("\n")).toContain("Upload injected Input mount failure");
    await expect(page.locator("#upload-content-item-revision")).toHaveText("版本：0");
    await expect(page.locator("#upload-content-item-region")).toHaveAttribute(
      "data-antgo-revision",
      revision,
    );
    expect(
      await page.locator(`#${id}-root`).evaluate((node, original) => node === original, savedRoot),
    ).toBe(true);
    await expect(draft).toHaveValue("回滚后保留的备注 😀");
    await expect(page.getByLabel(`文件备注 ${file.name}`, { exact: true })).toHaveValue(
      "新增文件备注",
    );
    await done(page, id, ["locked.txt", file.name]);
    await action(page, "refresh");
    await expect(page.locator("#upload-content-item-revision")).toHaveText("版本：1");
    await expect(draft).toHaveValue("回滚后保留的备注 😀");
    await expect(page.getByLabel(`文件备注 ${file.name}`, { exact: true })).toHaveValue(
      "新增文件备注",
    );
    await done(page, id, ["locked.txt", file.name]);
    await action(page, "unmount");
    await expect(page.locator(`#${id}-root`)).toHaveCount(0);
    await finish(page, run, "Upload injected Input mount failure");
  });
});

test.describe("Upload content narrow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("real item Input and action buttons stay usable by touch across Region refresh", async ({
    page,
  }) => {
    const run = await open(page, "item"),
      id = "upload-content-item-control";
    const draft = page.getByLabel("文件备注 locked.txt", { exact: true });
    await draft.tap();
    await draft.fill("触摸备注");
    await action(page, "refresh", true);
    await expect(draft).toHaveValue("触摸备注");
    const seed = row(page, id, "locked.txt");
    await seed.locator("button[id$='-download']").tap();
    expect(await feedback(page, "条目文件动作结果", "download")).toMatchObject({
      uid: "content-locked",
    });
    await capture(page, "item");
    await action(page, "unmount", true);
    await expect(page.locator(`#${id}-root`)).toHaveCount(0);
    expect(run.multipart).toHaveLength(0);
    await finish(page, run);
  });
});
