import { writeFile } from "node:fs/promises";
import { expect, type Page, test } from "../../tools/web/testing";
import { createComponentAudit } from "./fixtures/component-audit";
import { feedbackClicks } from "./fixtures/feedback-origin";
import { modalMethodNativeFactory } from "./fixtures/modal-method-native";

const audit = createComponentAudit({
  nativeFactory: modalMethodNativeFactory,
  query: "modal-method",
  httpName: "modal-method",
  artifactName: "modal-method",
  route: "/components/modal",
  host: "#modal-method-audit-host",
  root: ".ant-modal-root,.sample-modal-root",
  roots: ".ant-modal-root,.sample-modal-root",
  popups: ":not(*)",
  auditWindow: "modalMethodAudit",
  oracleWindow: "modalMethodOracle",
  title: "Modal",
});
type Entry = { name: string; data: unknown };
type MethodWindow = Window & {
  modalMethodOracle: { events: Entry[]; release(action: string, reject: boolean): void };
  modalMethodAudit: { errors: string[]; csp: string[] };
};
const dialog = (side: Page, key: string) =>
  side.locator(
    `[data-modal-method="${key}"] [role="dialog"]:visible,[data-modal-method="${key}"][role="dialog"]:visible`,
  );
const comparable = (page: Page, oracle: Page) =>
  feedbackClicks(page, oracle, ["ok", "cancel", "reject"]);
async function release(oracle: Page, action: string, reject = false) {
  await oracle.evaluate(
    ({ action, reject }) =>
      (window as unknown as MethodWindow).modalMethodOracle.release(action, reject),
    { action, reject },
  );
}
async function stable(side: Page) {
  await expect
    .poll(() =>
      side.evaluate(
        () =>
          [...document.querySelectorAll(".ant-modal-root,.sample-modal-root")]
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
async function inspect(page: Page, oracle: Page, stage: string) {
  for (const side of [page, oracle]) {
    for (const panel of await side.locator(".ant-modal:visible,.sample-modal:visible").all())
      await expect(panel).toHaveCSS("opacity", "1");
    await stable(side);
  }
  const precise = await audit.presentation(page, oracle, "", stage);
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath(`method-${stage}-go.png`),
  });
  await oracle.screenshot({
    caret: "initial",
    path: test.info().outputPath(`method-${stage}-native.png`),
  });
  return precise;
}
async function action(page: Page, oracle: Page, name: string, key: string) {
  const response = page.waitForResponse((reply) =>
    new URL(reply.url()).pathname.endsWith(
      `/modal-method/${name === "reject" ? "http" : new URL(page.url()).searchParams.get("profile")}/${name}`,
    ),
  );
  await audit.click(page, oracle, `${key}-${name === "reject" ? "ok" : name}`);
  const reply = await response;
  expect(reply.status()).toBe(name === "reject" ? 500 : 200);
  expect(await reply.finished()).toBeNull();
  await release(oracle, `${name}:${key}`, name === "reject");
  return reply;
}
async function gone(page: Page, oracle: Page, key: string) {
  for (const side of [page, oracle]) await expect(dialog(side, key)).toHaveCount(0);
}

test("Modal methods five types, real OK events and afterClose agree with native", async ({
  page,
}) => {
  const run = await audit.open(page, "basic"),
    oracle = await audit.native(page, "basic");
  try {
    let precise: Awaited<ReturnType<typeof inspect>> | undefined;
    for (const kind of ["info", "success", "error", "warning", "confirm"]) {
      const key = `method-basic-${kind}`;
      await audit.click(page, oracle, `modal-method-open-${kind}`);
      for (const side of [page, oracle]) {
        await expect(dialog(side, key)).toHaveClass(new RegExp(`ant-modal-confirm-${kind}`));
        await expect(dialog(side, key).locator(".ant-modal-confirm-btns button")).toHaveCount(
          kind === "confirm" ? 2 : 1,
        );
      }
      if (kind === "confirm") precise = await inspect(page, oracle, "basic");
      await action(page, oracle, "ok", key);
      await gone(page, oracle, key);
    }
    await audit.healthy(page, oracle, run, await comparable(page, oracle));
    expect(run.ledger.filter((entry) => entry.name === "ok")).toHaveLength(5);
    expect(run.ledger.filter((entry) => entry.callback).map((entry) => entry.name)).toEqual(
      Array.from({ length: 5 }, () => ["ok", "button-click", "after-close"]).flat(),
    );
    expect(run.ledger.filter((entry) => entry.name === "after-close")).toHaveLength(5);
    expect(precise?.actual).toEqual(precise?.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("Modal method instances update independently and explicit destruction completes lifecycle", async ({
  page,
}) => {
  const run = await audit.open(page, "lifecycle"),
    oracle = await audit.native(page, "lifecycle");
  try {
    await audit.click(page, oracle, "modal-method-open-many");
    for (const side of [page, oracle])
      await expect(side.locator(".ant-modal:visible")).toHaveCount(2);
    await audit.click(page, oracle, "modal-method-update");
    for (const side of [page, oracle]) {
      await expect(dialog(side, "method-beta").locator(".ant-modal-confirm-title")).toHaveText(
        "Updated beta",
      );
      await expect(dialog(side, "method-alpha").locator(".ant-modal-confirm-title")).toHaveText(
        "Alpha",
      );
      await expect(side.locator(".ant-modal:visible")).toHaveCount(2);
    }
    const precise = await inspect(page, oracle, "lifecycle");
    await audit.click(page, oracle, "modal-method-destroy-one");
    await gone(page, oracle, "method-beta");
    for (const side of [page, oracle]) await expect(dialog(side, "method-alpha")).toHaveCount(1);
    await audit.click(page, oracle, "modal-method-destroy-all");
    await gone(page, oracle, "method-alpha");
    await audit.healthy(page, oracle, run, await comparable(page, oracle));
    expect(run.ledger.filter((entry) => entry.name === "after-close")).toHaveLength(2);
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

async function holdRejection(page: Page) {
  let unlock!: () => void;
  let announced!: () => void;
  const held = new Promise<void>((resolve) => {
      announced = resolve;
    }),
    gate = new Promise<void>((resolve) => {
      unlock = resolve;
    });
  await page.route(
    "**/events/modal-method/http/reject",
    async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(500);
      announced();
      await gate;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/events/modal-method/http/reject",
  );
  return { held, reply, unlock };
}

async function rejectionHealth(page: Page, errors: string[], diagnostic: string) {
  const health = await page.evaluate(() => (window as unknown as MethodWindow).modalMethodAudit);
  expect(health.csp).toEqual([]);
  expect(health.errors).toEqual([`Error: ${diagnostic}`]);
  expect(
    errors.every(
      (error) =>
        error.includes(diagnostic) ||
        error ===
          "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
    ),
  ).toBe(true);
  return health;
}

test("Modal method drops an unpainted loading icon on early HTTP rejection", async ({ page }) => {
  const run = await audit.open(page, "http");
  await page.locator("#modal-method-open-reject").click();
  const draft = page.getByLabel("HTTP method draft", { exact: true });
  await draft.fill("Keep this draft");
  await stable(page);

  const button = page.locator("#method-http-reject-ok");
  const icon = button.locator(".ant-btn-loading-icon");
  const { held, reply, unlock } = await holdRejection(page);
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000));
  try {
    await button.click();
    await held;
    await expect(button).toHaveClass(/ant-btn-loading/);
    await expect(icon).toHaveClass(/ant-btn-loading-icon-motion-enter-start/);
    await expect(icon).toHaveCSS("opacity", "0");
    await expect(icon).toHaveCSS("width", "0px");
  } finally {
    unlock();
  }
  const response = await reply;
  expect(response.status()).toBe(500);
  await expect(button).not.toHaveClass(/ant-btn-loading/);
  // No animation frame has run. A collapsed icon cannot rely on a future transitionend.
  expect(await icon.count()).toBe(0);
  await page.clock.runFor(96);
  await expect(icon).toHaveCount(0);
  await expect(button).toBeEnabled();
  await expect(draft).toHaveValue("Keep this draft");
  await page.clock.resume();
  await page.locator("#method-http-reject-cancel").click();
  await expect(dialog(page, "method-http-reject")).toHaveCount(0);
  await rejectionHealth(
    page,
    run.errors,
    `antgo: event request failed (500): ${await response.text()}`,
  );
  expect(await page.locator("[style]").count()).toBe(0);
});

test("Modal method real HTTP rejection clears loading, retains draft and permits cancellation", async ({
  page,
}) => {
  const run = await audit.open(page, "http"),
    oracle = await audit.native(page, "http");
  try {
    await audit.click(page, oracle, "modal-method-open-ok");
    await action(page, oracle, "ok", "method-http-ok");
    await gone(page, oracle, "method-http-ok");
    await audit.click(page, oracle, "modal-method-open-reject");
    for (const side of [page, oracle])
      await side
        .getByLabel("HTTP method draft", { exact: true })
        .fill("Retained after HTTP rejection 😀");
    const { held, reply, unlock } = await holdRejection(page);
    try {
      await audit.click(page, oracle, "method-http-reject-ok");
      await held;
      for (const side of [page, oracle]) {
        const button = side.locator("#method-http-reject-ok");
        const icon = button.locator(".ant-btn-loading-icon");
        await expect(button).toHaveClass(/ant-btn-loading/);
        // Reversing an unpainted icon can leave both endpoints collapsed, with no transitionend.
        await expect(icon).toBeVisible();
        await expect(icon).toHaveCSS("opacity", "1");
        await expect(icon).not.toHaveClass(/ant-btn-loading-icon-motion/);
      }
    } finally {
      unlock();
    }
    expect((await reply).status()).toBe(500);
    await release(oracle, "reject:method-http-reject", true);
    for (const side of [page, oracle]) {
      await expect(side.locator("#method-http-reject-ok")).not.toHaveClass(/ant-btn-loading/);
      await expect(side.locator("#method-http-reject-ok .ant-btn-loading-icon")).toHaveCount(0);
      await expect(dialog(side, "method-http-reject")).toHaveCount(1);
      await expect(side.getByLabel("HTTP method draft", { exact: true })).toHaveValue(
        "Retained after HTTP rejection 😀",
      );
    }
    const precise = await inspect(page, oracle, "http");
    await action(page, oracle, "cancel", "method-http-reject");
    await gone(page, oracle, "method-http-reject");
    const projection = await comparable(page, oracle);
    const expected = await oracle.evaluate(
      () => (window as unknown as MethodWindow).modalMethodOracle.events,
    );
    await expect
      .poll(() =>
        run.ledger
          .filter((entry) => entry.callback)
          .map((entry) => projection({ name: entry.name, data: entry.envelope.data })),
      )
      .toEqual(expected);
    await expect
      .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
      .toBe(true);
    const rejected = run.ledger.filter((entry) => entry.status === 500);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.name).toBe("reject");
    const diagnostic = `antgo: event request failed (500): ${rejected[0]?.body}`;
    for (const entry of run.ledger) {
      expect(entry.failure).toBeUndefined();
      if (entry.status === 500) continue;
      expect(entry.status).toBe(200);
      const body = JSON.parse(entry.body as string);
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
        expect(body[name]).toEqual(entry.envelope[name]);
    }
    const health = await rejectionHealth(page, run.errors, diagnostic);
    expect(run.nativeErrors).toEqual([]);
    expect(await page.locator("[style]").count()).toBe(0);
    await writeFile(
      test.info().outputPath("modal-method-http-business.json"),
      JSON.stringify(
        {
          expected,
          ledger: run.ledger,
          health,
          errors: run.errors,
          expectedFailure: diagnostic,
          passed: true,
          precisionAccepted: false,
        },
        null,
        2,
      ),
    );
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await audit.closeOracle(oracle, run);
  }
});

test("Modal method Go drafts and server updates survive Region refresh and Holder removal", async ({
  page,
}) => {
  const run = await audit.open(page, "content"),
    oracle = await audit.native(page, "content"),
    rendererLedger: unknown[] = [];
  try {
    await audit.click(page, oracle, "modal-method-open-draft");
    for (const side of [page, oracle])
      await side.getByLabel("Method Go draft", { exact: true }).fill("Go draft 😀");
    await audit.click(page, oracle, "modal-method-repeat");
    for (const side of [page, oracle]) {
      await expect(side.getByLabel("Method Go draft", { exact: true })).toHaveValue("Go draft 😀");
      await expect(side.locator(".sample-modal:visible")).toHaveCount(1);
    }
    const boundary = async (button: string, action: string, pathname: string) => {
      const response = page.waitForResponse(
        (response) => new URL(response.url()).pathname === pathname,
      );
      // The native Modal module retains the last document click for 100ms.
      // Both asynchronous first renders must open on the same side of that
      // deadline, even if only one HTTP reply arrived during that window.
      if (action === "render-first") {
        let clicked = () => {};
        const delivered = new Promise<void>((resolve) => {
          clicked = resolve;
        });
        await page.route(
          "**/queries/modal-method/content/render",
          async (route) => {
            const response = await route.fetch();
            await delivered;
            await Promise.all(
              [page, oracle].map((side) =>
                side.evaluate(() => new Promise<void>((done) => window.setTimeout(done, 100))),
              ),
            );
            await route.fulfill({ response });
          },
          { times: 1 },
        );
        try {
          await audit.click(page, oracle, button);
        } finally {
          clicked();
        }
      } else await audit.click(page, oracle, button);
      const reply = await response,
        envelope = reply.request().postDataJSON();
      expect(reply.status()).toBe(200);
      expect(await reply.finished()).toBeNull();
      const body = await reply.json();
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
        rendererLedger.push({ path: pathname, envelope, body, finished: true, status: 200 });
      await release(oracle, action);
    };
    await boundary("modal-method-refresh", "refresh", "/actions/modal-method/content/refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#modal-method-content-revision")).toHaveText("1");
      await expect(side.getByLabel("Method Go draft", { exact: true })).toHaveValue("Go draft 😀");
    }
    await action(page, oracle, "cancel", "method-draft");
    await gone(page, oracle, "method-draft");
    await boundary(
      "modal-method-render-first",
      "render-first",
      "/queries/modal-method/content/render",
    );
    for (const side of [page, oracle]) {
      await side.getByLabel("Method Renderer draft", { exact: true }).fill("Bound draft 😀");
      // The first zoom frame can be stable at 20% scale. Click only when
      // the pointer will stay over Render second after the dialog updates.
      const panel = dialog(side, "method-server");
      await expect(panel).toHaveCSS("opacity", "1");
      await expect(panel).toHaveCSS("transform", "none");
    }
    await boundary(
      "modal-method-render-second",
      "render-second",
      "/queries/modal-method/content/render",
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("[data-modal-method-version='Server second']")).toHaveText(
        "Server second",
      );
      await expect(side.getByLabel("Method Renderer draft", { exact: true })).toHaveValue(
        "Bound draft 😀",
      );
      await expect(side.locator(".sample-modal:visible")).toHaveCount(1);
      await expect(side.locator("#modal-method-render-second:hover")).toHaveCount(1);
    }
    const precise = await inspect(page, oracle, "content");
    await boundary("modal-method-remove", "remove", "/actions/modal-method/content/remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#modal-method-content-removed")).toHaveText("Removed");
      await expect(side.locator(".sample-modal-root")).toHaveCount(0);
      await expect(side.getByLabel("Method Renderer draft", { exact: true })).toHaveCount(0);
    }
    await audit.healthy(page, oracle, run, await comparable(page, oracle));
    expect(rendererLedger).toHaveLength(2);
    expect(precise.actual).toEqual(precise.expected);
  } finally {
    await writeFile(
      test.info().outputPath("modal-method-renderer-http.json"),
      JSON.stringify(rendererLedger, null, 2),
    );
    await audit.closeOracle(oracle, run);
  }
});

test("Modal method slow OK releases old request after a fresh Holder Region @development", async ({
  page,
}) => {
  const run = await audit.open(page, "content");
  let releaseOld = () => {},
    announce = () => {},
    delivered = () => {};
  const held = new Promise<void>((resolve) => {
    announce = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  const fulfilled = new Promise<void>((resolve) => {
    delivered = resolve;
  });
  let server: { status: number; body: string; envelope: unknown } | undefined;
  try {
    await page.locator("#modal-method-open-draft").click();
    const draft = page.getByLabel("Method Go draft", { exact: true });
    await draft.fill("Pending request draft 😀");
    await page.route(
      "**/events/modal-method/content/ok",
      async (route) => {
        const response = await route.fetch();
        server = {
          status: response.status(),
          body: await response.text(),
          envelope: route.request().postDataJSON(),
        };
        expect(server.status).toBe(200);
        announce();
        await gate;
        await route.fulfill({ response });
        delivered();
      },
      { times: 1 },
    );
    await page.locator("#method-draft-ok").click();
    await held;
    await expect(page.locator("#method-draft-ok")).toHaveClass(/ant-btn-loading/);
    const refreshed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/modal-method/content/refresh",
    );
    await page.locator("#modal-method-refresh").click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator("#modal-method-content-revision")).toHaveText("1");
    await expect(draft).toHaveValue("Pending request draft 😀");
    await expect(page.locator("#method-draft-ok")).not.toHaveClass(/ant-btn-loading/);
    releaseOld();
    await fulfilled;
    await expect
      .poll(() =>
        run.ledger
          .filter((entry) => entry.name === "ok")
          .every((entry) => entry.finished || !!entry.failure),
      )
      .toBe(true);
    await expect(dialog(page, "method-draft")).toHaveCount(1);
    await expect(draft).toHaveValue("Pending request draft 😀");
    await expect(page.locator("#method-draft-ok")).not.toHaveClass(/ant-btn-loading/);
    const submitted = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/events/modal-method/content/ok",
    );
    await page.locator("#method-draft-ok").click();
    expect((await submitted).status()).toBe(200);
    await expect(dialog(page, "method-draft")).toHaveCount(0);
    await expect
      .poll(() => run.ledger.filter((entry) => entry.name === "after-close").length)
      .toBe(1);
    await expect
      .poll(() =>
        run.ledger.every(
          (entry) => (entry.finished && entry.body !== undefined) || !!entry.failure,
        ),
      )
      .toBe(true);
    expect(run.ledger.filter((entry) => entry.name === "ok")).toHaveLength(2);
    expect(run.errors).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as MethodWindow).modalMethodAudit)).toEqual(
      { errors: [], csp: [] },
    );
    expect(await page.locator("[style]").count()).toBe(0);
    await writeFile(
      test.info().outputPath("modal-method-pending-region.json"),
      JSON.stringify({ server, ledger: run.ledger, errors: run.errors, passed: true }, null, 2),
    );
  } finally {
    releaseOld();
  }
});
