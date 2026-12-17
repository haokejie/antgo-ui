import { writeFile } from "node:fs/promises";
import { expect, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import {
  assertMultipart,
  chooseUpload,
  dropUpload,
  uploadDone,
  uploadPayload,
  uploadRoot,
  watchMultipart,
} from "./fixtures/upload-native";

for (const width of [1440, 390])
  test.describe(`Upload normal ${width}`, () => {
    test.use({ viewport: { width, height: 1000 }, hasTouch: width === 390 });
    test("Upload six groups use real multipart bytes, decisions, models and Region cancellation", async ({
      page,
    }) => {
      const errors: string[] = [],
        events: {
          path: string;
          status: number;
          finished: boolean;
          envelope: Record<string, unknown>;
          body: Record<string, unknown>;
        }[] = [],
        pending: Promise<void>[] = [];
      page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      const multipart = watchMultipart(page);
      page.on("response", (response) => {
        if (
          response.request().method() !== "POST" ||
          !/^\/(events|actions)\/upload\//.test(new URL(response.url()).pathname)
        )
          return;
        pending.push(
          (async () => {
            events.push({
              path: new URL(response.url()).pathname,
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
        Object.assign(window, { uploadHealth: health });
        document.addEventListener("antgo:error", (event) =>
          health.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          health.csp.push(event.violatedDirective),
        );
      });
      const response = await page.goto("/components/upload?csp=strict&fixtures=1");
      expect(response?.status()).toBe(200);
      expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      const tap = async (id: string) => {
        const target = page.locator(`#${id}`);
        if (width === 390) await target.tap();
        else await target.click();
      };
      const capture = async (group: string) => {
        await page.locator(`#upload-${group}`).scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                [...document.querySelectorAll(".ant-upload-wrapper")]
                  .flatMap((node) => node.getAnimations({ subtree: true }))
                  .filter(
                    (animation) =>
                      Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                      (animation.pending || animation.playState === "running"),
                  ).length,
            ),
          )
          .toBe(0);
        await page.screenshot({
          caret: "initial",
          path: test.info().outputPath(`upload-${width}-${group}.png`),
        });
      };
      const files = [];
      const basic = uploadPayload("实际字节.txt");
      files.push(basic);
      await chooseUpload(page, "upload-normal-basic", [basic], width === 390);
      await uploadDone(page, "upload-normal-basic", [basic.name]);
      await expect(page.getByLabel("Upload response", { exact: true })).toHaveValue(
        new RegExp(`${basic.name} · ${basic.buffer.length} bytes · SHA-256 [a-f0-9]{64}`),
      );
      await capture("basic");

      const dragged = uploadPayload("drop.txt");
      files.push(dragged);
      if (width === 1440) await dropUpload(page, "upload-normal-drag", [dragged]);
      else {
        const chooser = page.waitForEvent("filechooser");
        await uploadRoot(page, "upload-normal-drag").locator(".ant-upload-drag").tap();
        await (await chooser).setFiles([dragged]);
      }
      await uploadDone(page, "upload-normal-drag", [dragged.name]);
      await capture("drag");

      const many = [
        uploadPayload("first.txt"),
        uploadPayload("second.txt"),
        uploadPayload("third.txt"),
      ];
      files.push(...many);
      await chooseUpload(page, "upload-normal-many", many, width === 390);
      await uploadDone(page, "upload-normal-many", ["first.txt", "second.txt"]);
      for (const name of ["old.txt", "replacement.txt"]) {
        const file = uploadPayload(name);
        files.push(file);
        await chooseUpload(page, "upload-normal-replace", [file], width === 390);
        await uploadDone(page, "upload-normal-replace", [name]);
      }
      await capture("limits");

      const accepted = uploadPayload("accepted.txt");
      files.push(accepted);
      await chooseUpload(
        page,
        "upload-normal-policy",
        [accepted, uploadPayload("keep.keep.txt"), uploadPayload("ignore.ignore.txt")],
        width === 390,
      );
      await uploadDone(page, "upload-normal-policy", [
        "locked.txt",
        "accepted.txt",
        "keep.keep.txt",
      ]);
      await uploadRoot(page, "upload-normal-policy")
        .locator(".ant-upload-list-item")
        .filter({ hasText: "locked.txt" })
        .getByRole("button")
        .click();
      await expect(
        uploadRoot(page, "upload-normal-policy").locator(".ant-upload-list-item-name"),
      ).toHaveText(["locked.txt", "accepted.txt", "keep.keep.txt"]);
      await uploadRoot(page, "upload-normal-policy")
        .locator(".ant-upload-list-item")
        .filter({ hasText: "keep.keep.txt" })
        .getByRole("button")
        .click();
      await expect(
        uploadRoot(page, "upload-normal-policy").locator(".ant-upload-list-item-name"),
      ).toHaveText(["locked.txt", "accepted.txt"]);
      await capture("decisions");

      const bound = uploadPayload("bound.txt");
      files.push(bound);
      await chooseUpload(page, "upload-normal-bound", [bound], width === 390);
      await uploadDone(page, "upload-normal-bound", [bound.name]);
      await tap("upload-normal-clear");
      await uploadDone(page, "upload-normal-bound", []);
      const field = uploadPayload("form.txt");
      files.push(field);
      await chooseUpload(page, "upload-normal-field", [field], width === 390);
      await uploadDone(page, "upload-normal-field", [field.name]);
      const submitted = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/events/upload/normal/finish",
      );
      await tap("upload-normal-submit");
      expect((await submitted).status()).toBe(200);
      await expect(page.getByLabel("Upload form result", { exact: true })).toHaveValue("form.txt");
      await capture("model");

      const content = uploadPayload("region.txt");
      files.push(content);
      await chooseUpload(page, "upload-normal-content", [content], width === 390);
      await uploadDone(page, "upload-normal-content", [content.name]);
      await page.getByLabel("Upload Go draft", { exact: true }).fill("上传备注 draft 😀");
      const refreshed = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/actions/upload/normal/refresh",
      );
      await tap("upload-normal-content-refresh");
      expect((await refreshed).status()).toBe(200);
      await expect(page.locator("#upload-normal-content-revision")).toHaveText("1");
      await expect(page.getByLabel("Upload Go draft", { exact: true })).toHaveValue(
        "上传备注 draft 😀",
      );
      await uploadDone(page, "upload-normal-content", [content.name]);
      const held = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/upload/normal" &&
          new URL(request.url()).searchParams.has("hold"),
      );
      await chooseUpload(
        page,
        "upload-normal-content-pending",
        [uploadPayload("pending.txt")],
        width === 390,
      );
      await held;
      await expect(
        uploadRoot(page, "upload-normal-content-pending").locator(
          ".ant-upload-list-item-uploading",
        ),
      ).toHaveCount(1);
      const progress = uploadRoot(page, "upload-normal-content-pending").getByRole("progressbar");
      await expect(progress).toHaveCount(1);
      await expect(progress).toHaveAttribute("aria-valuenow", "100");
      await capture("content");
      const removed = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/actions/upload/normal/remove",
      );
      await tap("upload-normal-content-remove");
      expect((await removed).status()).toBe(200);
      await expect(page.locator("#upload-normal-content-removed")).toHaveText("上传区域已卸载");
      await expect(page.getByLabel("Upload Go draft", { exact: true })).toHaveCount(0);
      await expect
        .poll(() =>
          multipart
            .filter((entry) => new URL(entry.url).searchParams.has("hold"))
            .map((entry) => entry.failure),
        )
        .toEqual([expect.stringMatching(/abort/i)]);
      await assertMultipart(multipart, files, "normal");
      await Promise.all(pending);
      for (const entry of events) {
        expect(entry.status).toBe(200);
        expect(entry.finished).toBe(true);
        expect(entry.body.outcome).toBe("ok");
        for (const name of [
          "protocol",
          "build",
          "scope",
          "request",
          "sequence",
          "region",
          "revision",
        ])
          expect(entry.body[name]).toEqual(entry.envelope[name]);
      }
      expect(errors).toEqual([]);
      expect(
        await page.evaluate(
          () =>
            (window as unknown as { uploadHealth: { errors: string[]; csp: string[] } })
              .uploadHealth,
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
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await writeFile(
        test.info().outputPath("upload-normal-http.json"),
        JSON.stringify({ width, multipart, events, errors, passed: true }, null, 2),
      );
    });
  });

for (const demo of ["defaultFileList", "fileList", "picture-style", "picture-card"]) {
  test(`Showcase Upload ${demo} collapses a removed file in its original slot`, async ({
    page,
  }) => {
    const healthy = await openComponent(page, `/components/upload?example=upload-demo-${demo}`);
    const items = page.locator(".demo-stage .ant-upload-list-item-container");
    const count = await items.count();
    const item = items.first();
    await item.hover();
    const sample = await item.evaluateHandle((node) => {
      const height = node.getBoundingClientRect().height;
      const state = { faded: false, moved: false };
      function record() {
        if (!node.isConnected) return;
        const rect = node.getBoundingClientRect();
        const opacity = Number(getComputedStyle(node).opacity);
        if (node.previousElementSibling) state.moved = true;
        if (rect.height > 0 && rect.height < height && opacity > 0 && opacity < 1)
          state.faded = true;
        requestAnimationFrame(record);
      }
      record();
      return state;
    });
    await item.locator('[data-antgo-upload-control="remove"]').click();
    await expect(items).toHaveCount(count - 1);
    expect(await sample.jsonValue()).toEqual({ faded: true, moved: false });
    await healthy();
  });
}
