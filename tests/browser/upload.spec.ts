import { writeFile } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";
import { alignAuditViewport, createComponentAudit } from "./fixtures/component-audit";
import { waitForTransitions } from "./fixtures/settled-transitions";
import {
  assertMultipart,
  chooseUpload,
  dropUpload,
  uploadDone,
  uploadNativeFactory,
  uploadPayload,
  uploadRoot,
  watchMultipart,
} from "./fixtures/upload-native";

const audit = createComponentAudit({
  nativeFactory: uploadNativeFactory,
  sameOrigin: true,
  query: "upload",
  httpName: "upload",
  artifactName: "upload",
  route: "/components/upload",
  host: "#upload-audit-host",
  root: ".ant-upload-wrapper",
  roots: ".ant-upload-wrapper",
  popups: ":not(*)",
  auditWindow: "uploadAudit",
  oracleWindow: "uploadOracle",
  title: "Upload",
});
type UploadWindow = Window & {
  uploadOracle: { setOrigin(origin: string): void; release(action: string): void };
};
async function native(page: Page, profile: string) {
  const oracle = await audit.native(page, profile),
    origin = new URL(page.url()).origin;
  await oracle.evaluate(
    (origin) => (window as unknown as UploadWindow).uploadOracle.setOrigin(origin),
    origin,
  );
  return oracle;
}
async function release(oracle: Page, action: string) {
  await oracle.evaluate(
    (action) => (window as unknown as UploadWindow).uploadOracle.release(action),
    action,
  );
}
async function capture(page: Page, oracle: Page, profile: string) {
  for (const side of [page, oracle]) {
    await side.mouse.move(10, 10);
    await expect
      .poll(() =>
        side.evaluate(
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
  }
  await alignAuditViewport(page, oracle, "#upload-audit-host");
  for (const [side, label] of [
    [page, "go"],
    [oracle, "native"],
  ] as const) {
    // Scrolling changes the hovered element, even if the mouse stays put.
    await waitForTransitions(side, [".ant-upload-wrapper"]);
    await side.screenshot({
      caret: "initial",
      path: test.info().outputPath(`upload-${profile}-${label}.png`),
    });
  }
}

test("Upload native select and drop send the same real multipart bytes @smoke", async ({
  page,
}) => {
  const run = await audit.open(page, "basic"),
    oracle = await native(page, "basic"),
    ledgers = [watchMultipart(page), watchMultipart(oracle)];
  try {
    const selected = uploadPayload("native-select.txt"),
      dropped = uploadPayload("native-drop.txt");
    for (const side of [page, oracle]) {
      await chooseUpload(side, "upload-audit-basic", [selected]);
      await uploadDone(side, "upload-audit-basic", [selected.name]);
      await dropUpload(side, "upload-audit-drag", [dropped]);
      await uploadDone(side, "upload-audit-drag", [dropped.name]);
    }
    for (const entries of ledgers) await assertMultipart(entries, [selected, dropped], "basic");
    await capture(page, oracle, "basic");
    await audit.healthy(page, oracle, run);
    await writeFile(
      test.info().outputPath("upload-multipart.json"),
      JSON.stringify(ledgers, null, 2),
    );
    const presentation = await audit.presentation(page, oracle, "upload-audit-basic", "uploaded");
    expect(presentation.actual).toEqual(presentation.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("Upload native maxCount trims the list and one-file mode replaces the prior entry", async ({
  page,
}) => {
  const run = await audit.open(page, "limits"),
    oracle = await native(page, "limits"),
    ledgers = [watchMultipart(page), watchMultipart(oracle)];
  try {
    const files = [uploadPayload("one.txt"), uploadPayload("two.txt"), uploadPayload("three.txt")],
      old = uploadPayload("previous.txt"),
      next = uploadPayload("next.txt");
    for (const side of [page, oracle]) {
      await chooseUpload(side, "upload-audit-many", files);
      await uploadDone(side, "upload-audit-many", ["one.txt", "two.txt"]);
      for (const file of [old, next]) {
        await chooseUpload(side, "upload-audit-replace", [file]);
        await uploadDone(side, "upload-audit-replace", [file.name]);
      }
    }
    for (const entries of ledgers) await assertMultipart(entries, [...files, old, next], "limits");
    await capture(page, oracle, "limits");
    await audit.healthy(page, oracle, run);
    await writeFile(
      test.info().outputPath("upload-multipart.json"),
      JSON.stringify(ledgers, null, 2),
    );
    const presentation = await audit.presentation(page, oracle, "upload-audit-many", "max-count");
    expect(presentation.actual).toEqual(presentation.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("Upload native beforeUpload keeps or ignores files and remove veto preserves the locked entry", async ({
  page,
}) => {
  const run = await audit.open(page, "decisions"),
    oracle = await native(page, "decisions"),
    ledgers = [watchMultipart(page), watchMultipart(oracle)];
  try {
    const accepted = uploadPayload("allowed.txt"),
      files = [accepted, uploadPayload("keep.keep.txt"), uploadPayload("ignore.ignore.txt")];
    for (const side of [page, oracle]) {
      await chooseUpload(side, "upload-audit-policy", files);
      await uploadDone(side, "upload-audit-policy", ["locked.txt", "allowed.txt", "keep.keep.txt"]);
      const root = uploadRoot(side, "upload-audit-policy");
      await root
        .locator(".ant-upload-list-item")
        .filter({ hasText: "locked.txt" })
        .getByRole("button")
        .click();
      await expect(root.locator(".ant-upload-list-item-name")).toHaveText([
        "locked.txt",
        "allowed.txt",
        "keep.keep.txt",
      ]);
      await root
        .locator(".ant-upload-list-item")
        .filter({ hasText: "keep.keep.txt" })
        .getByRole("button")
        .click();
      await expect(root.locator(".ant-upload-list-item-name")).toHaveText([
        "locked.txt",
        "allowed.txt",
      ]);
    }
    for (const entries of ledgers) await assertMultipart(entries, [accepted], "decisions");
    await capture(page, oracle, "decisions");
    await audit.healthy(page, oracle, run);
    await writeFile(
      test.info().outputPath("upload-multipart.json"),
      JSON.stringify(ledgers, null, 2),
    );
    const presentation = await audit.presentation(
      page,
      oracle,
      "upload-audit-policy",
      "remove-veto",
    );
    expect(presentation.actual).toEqual(presentation.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("Upload real Go children preserve a draft through Region refresh and abort on unmount", async ({
  page,
}) => {
  const run = await audit.open(page, "content"),
    oracle = await native(page, "content"),
    ledgers = [watchMultipart(page), watchMultipart(oracle)];
  try {
    const file = uploadPayload("region-content.txt");
    for (const side of [page, oracle]) {
      await chooseUpload(side, "upload-audit-content", [file]);
      await uploadDone(side, "upload-audit-content", [file.name]);
      await side.getByLabel("Upload Go draft", { exact: true }).fill("真实上传备注 😀");
    }
    const refreshed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/upload/content/refresh",
    );
    await audit.click(page, oracle, "upload-audit-content-refresh");
    expect((await refreshed).status()).toBe(200);
    await release(oracle, "refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#upload-audit-content-revision")).toHaveText("1");
      await expect(side.getByLabel("Upload Go draft", { exact: true })).toHaveValue(
        "真实上传备注 😀",
      );
      await uploadDone(side, "upload-audit-content", [file.name]);
      const requested = side.waitForRequest((request) =>
        new URL(request.url()).searchParams.has("hold"),
      );
      await chooseUpload(side, "upload-audit-content-pending", [uploadPayload("pending.txt")]);
      await requested;
      await expect(
        uploadRoot(side, "upload-audit-content-pending").locator(".ant-upload-list-item-uploading"),
      ).toHaveCount(1);
      const progress = uploadRoot(side, "upload-audit-content-pending").getByRole("progressbar");
      await expect(progress).toHaveCount(1);
      await expect(progress).toHaveAttribute("aria-valuenow", "100");
    }
    await capture(page, oracle, "content");
    const removed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/upload/content/remove",
    );
    await audit.click(page, oracle, "upload-audit-content-remove");
    expect((await removed).status()).toBe(200);
    await release(oracle, "remove");
    for (const [index, side] of [page, oracle].entries()) {
      await expect(side.locator("#upload-audit-content-removed")).toHaveText("上传区域已卸载");
      await expect(side.getByLabel("Upload Go draft", { exact: true })).toHaveCount(0);
      await expect
        .poll(() =>
          ledgers[index]
            ?.filter((entry) => new URL(entry.url).searchParams.has("hold"))
            .map((entry) => entry.failure),
        )
        .toEqual([expect.stringMatching(/abort/i)]);
    }
    for (const entries of ledgers) await assertMultipart(entries, [file], "content");
    await audit.healthy(page, oracle, run);
    await writeFile(
      test.info().outputPath("upload-multipart.json"),
      JSON.stringify(ledgers, null, 2),
    );
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("Upload replaces a file during the remove button hover reversal", async ({ page }) => {
  const run = await audit.open(page, "limits");
  const id = "upload-audit-replace";
  const files = [uploadPayload("one.txt"), uploadPayload("two.txt"), uploadPayload("three.txt")];
  const previous = uploadPayload("previous.txt"),
    next = uploadPayload("next.txt");
  const entries = watchMultipart(page);
  await chooseUpload(page, "upload-audit-many", files);
  await uploadDone(page, "upload-audit-many", ["one.txt", "two.txt"]);
  await chooseUpload(page, id, [previous]);
  await uploadDone(page, id, [previous.name]);
  const item = uploadRoot(page, id).locator(".ant-upload-list-item");
  // Capture the browser's actual hover transition. Leaving the row for
  // the chooser reverses it while the old action is still mounted.
  await item.hover();
  const transition = await item.locator("button").evaluate(async (button) => {
    const curve = button
      .getAnimations()
      .find(
        (animation) =>
          animation instanceof CSSTransition && animation.transitionProperty === "opacity",
      );
    if (!curve?.effect) throw Error("missing remove button transition");
    await curve.ready;
    await new Promise(requestAnimationFrame);
    return curve.effect.getComputedTiming().progress;
  });
  expect(transition).toBeGreaterThan(0);
  expect(transition).toBeLessThan(1);
  await chooseUpload(page, id, [next]);
  await uploadDone(page, id, [next.name]);
  await assertMultipart(entries, [...files, previous, next], "limits");
  expect(run.errors).toEqual([]);
});
