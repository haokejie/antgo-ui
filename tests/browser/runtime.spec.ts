import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("shared models drive controls and disabled conditions without HTTP", async ({ page }) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/actions/")) requests.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#continue")).toBeDisabled();
  await page.locator("#enabled").check();
  await expect(page.locator("#enabled-mirror")).toBeChecked();
  await expect(page.locator("#continue")).toBeEnabled();
  await page.locator("#toggle").click();
  await expect(page.locator("#enabled")).not.toBeChecked();
  await expect(page.locator("#enabled-mirror")).not.toBeChecked();
  await expect(page.locator("#continue")).toBeDisabled();
  await page.locator("#toggle-twice").click();
  await expect(page.locator("#enabled")).not.toBeChecked();
  await page.locator("#name").fill("张三");
  await expect(page.locator("#name-mirror")).toHaveValue("张三");
  await page.locator("#runtime-input").getByRole("button", { name: "清除" }).click();
  await expect(page.locator("#name")).toHaveValue("");
  await expect(page.locator("#name-mirror")).toHaveValue("");
  await expect(page.locator("#name")).toBeFocused();
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test("static controlled values stay owned and uncontrolled values update", async ({ page }) => {
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#static-checked").click();
  await expect(page.locator("#static-checked")).not.toBeChecked();
  await page.locator("#uncontrolled-checked").check();
  await expect(page.locator("#uncontrolled-checked")).toBeChecked();
  await page.locator("#static-input").fill("new value");
  await expect(page.locator("#static-input")).toHaveValue("固定值");
  await page.locator("#name").evaluate((node) => {
    const input = node as HTMLInputElement;
    input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    input.value = "中文输入";
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, data: "中文输入", isComposing: true }),
    );
    input.dispatchEvent(
      new CompositionEvent("compositionend", { bubbles: true, data: "中文输入" }),
    );
  });
  await expect(page.locator("#name-mirror")).toHaveValue("中文输入");
});

test("typed Go endpoint responds with model update and owned feedback", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const response = page.waitForResponse("**/actions/runtime");
  await page.locator("#server-action").click();
  const result = await (await response).json();
  expect(result.outcome).toBe("ok");
  expect(result.operations).toHaveLength(2);
  expect(result).not.toHaveProperty("script");
  await expect(page.locator("#server-reply")).toHaveValue("Go 端点已响应");
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("服务端事件成功");
  expect(errors).toEqual([]);
});

test("new user edits survive an older server model assignment", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let intercepted = false;
  await page.route("**/actions/runtime", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    result.operations = [{ type: "model.set", target: "runtime-name", data: "stale server value" }];
    intercepted = true;
    await gate;
    await route.fulfill({ response, json: result });
  });
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.evaluate(() => {
    document.addEventListener(
      "antgo:event-complete",
      () => {
        document.documentElement.dataset.eventComplete = "true";
      },
      { once: true },
    );
  });
  await page.locator("#name").fill("initial");
  await page.locator("#server-action").click();
  await expect.poll(() => intercepted).toBe(true);
  await page.locator("#name").fill("new user edit");
  const response = page.waitForResponse("**/actions/runtime");
  release?.();
  await response;
  await expect(page.locator("html")).toHaveAttribute("data-event-complete", "true");
  await expect(page.locator("#name")).toHaveValue("new user edit");
  await expect(page.locator("#name-mirror")).toHaveValue("new user edit");
});

for (const order of ["in order", "reversed"]) {
  test(`independent HTTP channels keep the newer model result with ${order} responses`, async ({
    page,
  }) => {
    const errors: string[] = [],
      entries: {
        path: string;
        request: string;
        status: number;
        release: () => void;
      }[] = [],
      finished: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, errors));
    page.on("requestfinished", (request) => {
      if (/\/actions\/(runtime|echo)$/.test(request.url()))
        finished.push(request.postDataJSON().request);
    });
    await page.addInitScript(() => {
      const completed: string[] = [];
      Object.assign(window, { modelResponsesCompleted: completed });
      document.addEventListener("antgo:event-complete", (event) =>
        completed.push((event as CustomEvent<{ request: string }>).detail.request),
      );
    });
    await page.route(/\/actions\/(runtime|echo)$/, async (route) => {
      const response = await route.fetch(),
        result = await response.json();
      expect(result.outcome).toBe("ok");
      expect(
        result.operations.some((command: { target: string }) => command.target === "server-reply"),
      ).toBe(true);
      await new Promise<void>((release) => {
        entries.push({
          path: new URL(route.request().url()).pathname,
          request: result.request,
          status: response.status(),
          release,
        });
      });
      await route.fulfill({ response });
    });
    await page.goto("/runtime?csp=strict");
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await page.locator("#server-action").click();
    await expect.poll(() => entries.length).toBe(1);
    await page.locator("#query").fill("newer query result");
    await expect.poll(() => entries.length).toBe(2);
    const older = entries.find((entry) => entry.path === "/actions/runtime"),
      newer = entries.find((entry) => entry.path === "/actions/echo");
    if (!older || !newer) throw Error("missing independent event requests");
    const responses = order === "in order" ? [older, newer] : [newer, older];
    for (const entry of responses) {
      entry.release();
      await expect
        .poll(() =>
          page.evaluate(
            (request) =>
              (
                window as unknown as { modelResponsesCompleted: string[] }
              ).modelResponsesCompleted.includes(request),
            entry.request,
          ),
        )
        .toBe(true);
      await expect(page.locator("#server-reply")).toHaveValue(
        order === "in order" && entry === older ? "Go 端点已响应" : "newer query result",
      );
    }
    await expect.poll(() => finished.length).toBe(2);
    expect(entries.map((entry) => entry.status)).toEqual([200, 200]);
    expect(errors).toEqual([]);
  });
}

test("invalid response commands report an error without partial model changes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.route("**/actions/runtime", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    result.operations = [
      { type: "model.set", target: "server-reply", data: "must not apply" },
      { type: "model.set", target: "missing-model", data: "invalid" },
    ];
    await route.fulfill({ response, json: result });
  });
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#server-action").click();
  await expect.poll(() => errors.join(" ")).toContain("unknown model missing-model");
  await expect(page.locator("#server-reply")).toHaveValue("尚未请求");
});

test("repeated mounting does not duplicate events and destruction cleans owners", async ({
  page,
}) => {
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    if (!script) throw new Error("missing runtime script");
    const runtime = await import(script.src);
    await runtime.mount(document);
    await runtime.mount(document);
  });
  await page.locator("#toggle").click();
  await expect(page.locator("#enabled")).toBeChecked();
  await page.locator("#server-action").click();
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toBeVisible();
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    const owner = document.getElementById("runtime-feedback-owner");
    if (!script || !owner) throw new Error("missing owner");
    const runtime = await import(script.src);
    runtime.destroy(owner);
  });
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveCount(0);
});

test("query channels cancel old waits and show the latest result", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let oldSeen = false;
  let newSeen = false;
  let oldDone = false;
  let oldCancelled = false;
  page.on("requestfailed", (request) => {
    if (request.url().endsWith("/actions/echo") && request.postDataJSON().data.value === "old")
      oldCancelled = true;
  });
  await page.route("**/actions/echo", async (route) => {
    const data = route.request().postDataJSON();
    const response = await route.fetch();
    if (data.data.value === "old") {
      oldSeen = true;
      await gate;
    } else newSeen = true;
    await route.fulfill({ response });
    if (data.data.value === "old") oldDone = true;
  });
  await page.goto("/runtime");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#query").fill("old");
  await expect.poll(() => oldSeen).toBe(true);
  await page.locator("#query").fill("latest");
  await expect.poll(() => newSeen).toBe(true);
  await expect(page.locator("#server-reply")).toHaveValue("latest");
  await expect.poll(() => oldCancelled).toBe(true);
  release?.();
  await expect.poll(() => oldDone).toBe(true);
  await expect(page.locator("#server-reply")).toHaveValue("latest");
});
