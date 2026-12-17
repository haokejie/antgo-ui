import { writeFile } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { createComponentAudit } from "./fixtures/component-audit";
import { feedbackClicks } from "./fixtures/feedback-origin";
import { messageNativeFactory } from "./fixtures/message-native";

const { open, native, click, closeOracle, healthy, presentation } = createComponentAudit({
  nativeFactory: messageNativeFactory,
  query: "message",
  httpName: "message",
  artifactName: "message",
  route: "/components/message",
  host: "#message-audit-host",
  root: ".ant-message-list,.sample-message-list",
  roots: ".ant-message-list,.sample-message-list",
  popups: ":not(*)",
  auditWindow: "messageAudit",
  oracleWindow: "messageOracle",
  title: "Message",
});
type MessageWindow = Window & { messageOracle: { release(action: string): void } };
const listSelector = ".ant-message-list,.sample-message-list";
const rows = (side: Page) =>
  side.locator(
    ".ant-message-list-content > .ant-message-notice,.sample-message-list-content > .sample-message-notice",
  );
const keyed = (side: Page, key: string) => side.locator(`[data-audit-key="${key}"]`);
async function stable(side: Page) {
  await expect
    .poll(() =>
      side.evaluate(
        (selector) =>
          [...document.querySelectorAll(selector)]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
        listSelector,
      ),
    )
    .toBe(0);
}
async function view(page: Page, oracle: Page, profile: string) {
  for (const side of [page, oracle]) await stable(side);
  const result = await presentation(page, oracle, "", profile);
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`message-${profile}-go.png`),
  });
  await oracle.screenshot({
    caret: "initial",
    path: test.info().outputPath(`message-${profile}-native.png`),
  });
  return result;
}
async function cleared(page: Page, oracle: Page) {
  for (const side of [page, oracle]) await expect(side.locator(listSelector)).toHaveCount(0);
}
async function release(oracle: Page, action: string) {
  await oracle.evaluate(
    (action) => (window as unknown as MessageWindow).messageOracle.release(action),
    action,
  );
}

test("Message six semantic parts, five type icons, plain content and actual click DTO match native", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  try {
    for (const kind of ["info", "success", "warning", "error", "loading", "plain"])
      await click(page, oracle, `message-open-${kind}`);
    for (const side of [page, oracle]) {
      await expect(rows(side)).toHaveCount(6);
      await expect(
        keyed(side, "basic-plain").locator(".ant-message-notice-wrapper,.ant-message-notice-icon"),
      ).toHaveCount(0);
      await expect(keyed(side, "basic-plain").locator(".ant-message-notice-title")).toHaveText(
        "Message plain",
      );
      await expect(side.locator(".provider-list")).toHaveCount(1);
      await expect(side.locator(".holder-content")).toHaveCount(1);
      await expect(side.locator(".provider-root.local-root")).toHaveCount(6);
      await expect(side.locator(".provider-wrapper")).toHaveCount(5);
      await expect(side.locator(".provider-icon")).toHaveCount(5);
      await expect(side.locator(".provider-title.holder-title.local-title")).toHaveCount(6);
    }
    const coordinates: { x: number; y: number }[] = [];
    for (const side of [page, oracle]) {
      await stable(side);
      const content = side.locator(".ant-message-list-content");
      await expect(content).toHaveCSS("pointer-events", "none");
      await expect(keyed(side, "basic-info")).toHaveCSS("pointer-events", "auto");
      const outside = await content.evaluate((list) => {
        const box = list.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + 2, box.top + 4);
        return !!hit && !list.contains(hit);
      });
      expect(outside).toBe(true);
      const box = await keyed(side, "basic-info").boundingBox();
      if (!box) throw Error("missing native Message row bounds");
      const point = { x: Math.floor(box.x + 4), y: Math.floor(box.y + 4) };
      coordinates.push(point);
      await side.mouse.click(point.x, point.y);
    }
    await expect.poll(() => run.ledger.filter((entry) => entry.name === "click").length).toBe(1);
    const clicked = run.ledger.find((entry) => entry.name === "click")?.envelope.data as {
      event: { type: string; properties: Record<string, unknown> };
    };
    expect(clicked.event.type).toBe("click");
    expect(clicked.event.properties.button).toEqual({ kind: "number", number: "0" });
    expect(clicked.event.properties.clientX).toEqual({
      kind: "number",
      number: String(coordinates[0]?.x),
    });
    expect(clicked.event.properties.clientY).toEqual({
      kind: "number",
      number: String(coordinates[0]?.y),
    });
    // The loading icon never settles. Compare both pages at the same point
    // in their real rotation, then resume before exercising destruction.
    const sample = async (side: Page) => {
      const icon = side.locator(".ant-message-list .anticon-loading");
      await expect(icon).toHaveCount(1);
      const animation = await icon.evaluateHandle(async (node) => {
        const active = node.getAnimations();
        const spin = active[0];
        if (active.length !== 1 || !(spin instanceof CSSAnimation) || spin.playState !== "running")
          throw Error("missing Message loading animation");
        spin.pause();
        await spin.ready;
        spin.currentTime = 125;
        return spin;
      });
      const timing = await animation.evaluate((spin) => ({
        name: spin.animationName,
        time: spin.currentTime,
        duration: spin.effect?.getTiming().duration,
        iterations: String(spin.effect?.getTiming().iterations),
      }));
      expect(timing).toEqual({
        name: "loadingCircle",
        time: 125,
        duration: 1000,
        iterations: "Infinity",
      });
      return animation;
    };
    const spins = await Promise.all([sample(page), sample(oracle)]);
    const precise = await view(page, oracle, "basic").finally(async () => {
      for (const spin of spins) {
        await spin.evaluate((animation) => animation.play());
        await spin.dispose();
      }
    });
    await click(page, oracle, "message-destroy");
    await cleared(page, oracle);
    await healthy(page, oracle, run, await feedbackClicks(page, oracle, ["click"]));
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Message maxCount, stack expansion and same-key update follow native queue lifecycle @smoke", async ({
  page,
}) => {
  const run = await open(page, "queue"),
    oracle = await native(page, "queue");
  try {
    await click(page, oracle, "message-open-four");
    for (const side of [page, oracle]) {
      await expect(rows(side)).toHaveCount(3);
      await expect(keyed(side, "queue-a")).toHaveCount(0);
      await expect(side.locator(".ant-message-stack:not(.ant-message-stack-expanded)")).toHaveCount(
        1,
      );
      await side.locator(".ant-message-list-content").hover();
      await expect(side.locator(".ant-message-stack-expanded")).toHaveCount(1);
    }
    const originals = await Promise.all(
      [page, oracle].map((side) => keyed(side, "queue-c").elementHandle()),
    );
    await click(page, oracle, "message-update");
    for (const [index, side] of [page, oracle].entries()) {
      const original = originals[index];
      if (!original) throw Error("missing same-key Message queue row");
      await expect(keyed(side, "queue-c")).toHaveText("Updated queue-c");
      expect(
        await keyed(side, "queue-c").evaluate((node, original) => node === original, original),
      ).toBe(true);
      await expect(keyed(side, "queue-c").locator(".anticon-check-circle")).toHaveCount(1);
    }
    await click(page, oracle, "message-destroy-one");
    for (const side of [page, oracle]) {
      await expect(keyed(side, "queue-b")).toHaveCount(0);
      await expect(rows(side)).toHaveCount(2);
      await side.mouse.move(4, 4);
    }
    const precise = await view(page, oracle, "queue");
    await click(page, oracle, "message-destroy");
    await cleared(page, oracle);
    await healthy(page, oracle, run, await feedbackClicks(page, oracle, ["click"]));
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Message hover pauses remaining duration, updates retain elapsed time and null duration persists", async ({
  page,
}) => {
  const run = await open(page, "timer"),
    oracle = await native(page, "timer");
  try {
    // The audit installed one context clock. Both pages share this clock.
    await page.clock.pauseAt(new Date(Date.UTC(2026, 10, 12, 12, 0, 10)));
    await click(page, oracle, "message-open-timed");
    for (const side of [page, oracle])
      await expect(keyed(side, "timed")).toHaveText("Timed message");
    await page.clock.runFor(400);
    for (const side of [page, oracle]) {
      await stable(side);
      const box = await keyed(side, "timed").boundingBox();
      if (!box) throw Error("missing timed Message row");
      await side.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await expect(side.locator(".ant-message-list-hovered")).toHaveCount(1);
    }
    await page.clock.runFor(1800);
    for (const side of [page, oracle]) await expect(keyed(side, "timed")).toHaveCount(1);
    await click(page, oracle, "message-update");
    for (const side of [page, oracle])
      await expect(side.locator(".ant-message-list-hovered")).toHaveCount(0);
    await page.clock.runFor(80);
    for (const side of [page, oracle])
      await expect(keyed(side, "timed")).toHaveText("Updated timed");
    await page.clock.runFor(1000);
    for (const side of [page, oracle]) await expect(keyed(side, "timed")).toHaveCount(1);
    await page.clock.runFor(500);
    for (const side of [page, oracle]) await expect(keyed(side, "timed")).toHaveCount(0);
    await click(page, oracle, "message-open-no-pause");
    await page.clock.runFor(80);
    for (const side of [page, oracle]) {
      const box = await keyed(side, "no-pause").boundingBox();
      if (!box) throw Error("missing no-pause Message row");
      await side.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    }
    await page.clock.runFor(1900);
    await cleared(page, oracle);
    await click(page, oracle, "message-open-persistent");
    await page.clock.runFor(5000);
    for (const side of [page, oracle]) await expect(keyed(side, "persistent")).toHaveCount(1);
    await page.clock.resume();
    const precise = await view(page, oracle, "timer");
    await click(page, oracle, "message-destroy");
    await cleared(page, oracle);
    await healthy(page, oracle, run, await feedbackClicks(page, oracle, ["click"]));
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Message Go Input and Renderer retain keyed drafts through Provider and Region lifecycle", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content");
  const rendererLedger: unknown[] = [];
  const rendererSameNodes: boolean[] = [];
  try {
    await click(page, oracle, "message-open-draft");
    const originals = await Promise.all(
      [page, oracle].map((side) =>
        side.getByLabel("Message draft", { exact: true }).elementHandle(),
      ),
    );
    for (const side of [page, oracle])
      await side.getByLabel("Message draft", { exact: true }).fill("Edited draft 😀");
    await click(page, oracle, "message-repeat-draft");
    for (const [index, side] of [page, oracle].entries()) {
      const original = originals[index];
      if (!original) throw Error("missing finite Message Input");
      await expect(side.getByLabel("Message draft", { exact: true })).toHaveValue(
        "Edited draft 😀",
      );
      expect(
        await side
          .getByLabel("Message draft", { exact: true })
          .evaluate((node, original) => node === original, original),
      ).toBe(true);
    }
    const boundary = async (id: string, action: string, pathname: string) => {
      const response = page.waitForResponse(
        (response) => new URL(response.url()).pathname === pathname,
      );
      await click(page, oracle, id);
      const reply = await response;
      expect(reply.status()).toBe(200);
      expect(await reply.finished()).toBeNull();
      const body = await reply.json(),
        envelope = reply.request().postDataJSON();
      expect(body.outcome).toBe("ok");
      for (const name of [
        "protocol",
        "build",
        "scope",
        "request",
        "sequence",
        "region",
        "revision",
      ])
        expect(body[name]).toEqual(envelope[name]);
      if (pathname.startsWith("/queries/"))
        rendererLedger.push({
          path: pathname,
          status: reply.status(),
          finished: true,
          envelope,
          body,
        });
      await release(oracle, action);
    };
    await boundary("message-refresh", "refresh", "/actions/message/content/refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#message-content-revision")).toHaveText("1");
      await expect(side.getByLabel("Message draft", { exact: true })).toHaveValue(
        "Edited draft 😀",
      );
    }
    await boundary("message-render-first", "render-first", "/queries/message/content/render");
    for (const side of [page, oracle]) {
      await expect(side.getByLabel("Renderer draft", { exact: true })).toHaveValue("Bound seed");
      await side.getByLabel("Renderer draft", { exact: true }).fill("Renderer draft 😀");
    }
    const rendered = await Promise.all(
      [page, oracle].map((side) =>
        side.getByLabel("Renderer draft", { exact: true }).elementHandle(),
      ),
    );
    await boundary("message-render-second", "render-second", "/queries/message/content/render");
    for (const [index, side] of [page, oracle].entries()) {
      const original = rendered[index];
      if (!original) throw Error("missing dynamic Message Input");
      await expect(side.locator("[data-message-version='Server second']")).toHaveText(
        "Server second",
      );
      await expect(side.getByLabel("Renderer draft", { exact: true })).toHaveValue(
        "Renderer draft 😀",
      );
      rendererSameNodes.push(
        await side
          .getByLabel("Renderer draft", { exact: true })
          .evaluate((node, original) => node === original, original),
      );
    }
    const precise = await view(page, oracle, "content");
    await boundary("message-remove", "remove", "/actions/message/content/remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#message-content-removed")).toHaveText("Removed");
      await expect(side.getByLabel("Message draft", { exact: true })).toHaveCount(0);
      await expect(side.getByLabel("Renderer draft", { exact: true })).toHaveCount(0);
    }
    await cleared(page, oracle);
    await healthy(page, oracle, run, await feedbackClicks(page, oracle, ["click"]));
    expect(rendererLedger).toHaveLength(2);
    expect.soft(rendererSameNodes).toEqual([true, true]);
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await writeFile(
      test.info().outputPath("message-renderer-http.json"),
      JSON.stringify(rendererLedger, null, 2),
    );
    await closeOracle(oracle, run);
  }
});

test("Showcase Message changes its stack and threshold without replacing open notices", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/message?example=message-demo-stack");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const trigger = page.getByRole("button", { name: "Show Message" });
  for (let i = 0; i < 4; i++) await trigger.click();
  const list = page.locator(".ant-message-stack");
  await expect(list).toBeVisible();
  await expect(list).not.toHaveClass(/ant-message-stack-expanded/);
  const notices = page.locator(".ant-message-notice");
  await expect(notices).toHaveCount(4);
  const first = await notices.first().elementHandle();
  await page.getByRole("slider").press("ArrowRight");
  await expect(list).toHaveClass(/ant-message-stack-expanded/);
  await page.getByRole("switch").click();
  await expect(list).toHaveCount(0);
  await expect(notices).toHaveCount(4);
  expect(await first?.evaluate((n) => n.isConnected)).toBe(true);
  await page.getByRole("button", { name: "Destroy all" }).click();
  await expect(notices).toHaveCount(0);
  expect(posts).toEqual([]);
  await healthy();
});
