import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("Go SSR and precomputed snapshots switch locally while preserving control identity", async ({
  page,
}) => {
  const computations: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/theme-compute")) computations.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.goto("/themes/go?csp=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#go-button")).toHaveCSS("height", "36px");
  await page.locator("#go-draft").fill("kept draft");
  await page.locator("#go-check").check();
  await page.locator("#go-draft").evaluate((node) => {
    node.dataset.identity = "original";
    node.focus();
    (node as HTMLInputElement).setSelectionRange(1, 4);
  });
  await page.locator("#go-preset").dispatchEvent("click");
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(19, 135, 82)");
  await expect(page.locator("#go-button")).toHaveCSS("border-radius", "0px");
  await expect(page.locator("#go-draft")).toBeFocused();
  expect(
    await page.locator("#go-draft").evaluate((node) => ({
      identity: node.dataset.identity,
      start: (node as HTMLInputElement).selectionStart,
      end: (node as HTMLInputElement).selectionEnd,
    })),
  ).toEqual({ identity: "original", start: 1, end: 4 });
  await page.locator("#go-initial").click();
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(123, 44, 191)");
  await expect(page.locator("#go-check")).toBeChecked();
  await expect(page.locator("#go-draft")).toHaveValue("kept draft");
  expect(computations).toEqual([]);
  expect(errors).toEqual([]);
});

test("new Go calculations rebase on live models and keep grouped model and style changes atomic", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  let waiting = false;
  await page.route("**/actions/theme-compute", async (route) => {
    requests++;
    if (requests > 1) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/themes/go");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#go-primary").fill("#d85e00");
  await page.locator("#go-group").click();
  await expect.poll(() => waiting).toBe(true);
  await expect(page.locator("#go-status")).toHaveValue("尚未应用");
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(123, 44, 191)");
  await page.locator("#go-status").fill("edited while waiting");
  await page.locator("#go-draft").fill("latest draft");
  await page.locator("#go-primary").fill("#138752");
  release();
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(19, 135, 82)");
  await expect(page.locator("#go-status")).toHaveValue("edited while waiting");
  await expect(page.locator("#go-draft")).toHaveValue("latest draft");
  expect(requests).toBe(2);
});

test("a newer local selection prevents an older Go result from committing", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let delivered = false;
  await page.route("**/actions/theme-compute", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
    delivered = true;
  });
  await page.goto("/themes/go");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#go-primary").fill("#d85e00");
  await page.locator("#go-group").click();
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#go-builtin").click();
  await expect(page.locator("#go-button")).toHaveCSS("height", "32px");
  release();
  await expect.poll(() => delivered).toBe(true);
  // Absence of a late commit must be observed after fetch delivery, not just
  // while the earlier calculation is still blocked by the test gate.
  await page.waitForTimeout(100);
  await expect(page.locator("#go-button")).toHaveCSS("height", "32px");
  await expect(page.locator("#go-status")).toHaveValue("尚未应用");
});

for (const failure of ["server error", "registry mismatch", "configuration mismatch"] as const) {
  test(`Go ${failure} leaves grouped models and theme unchanged`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      recordConsoleError(message, errors);
    });
    await page.route("**/actions/theme-compute", async (route) => {
      if (failure === "server error") {
        await route.fulfill({ status: 422, body: "custom derivative rejected" });
        return;
      }
      const response = await route.fetch();
      const result = await response.json();
      if (failure === "registry mismatch") result.registry = "wrong";
      else result.result.effective.token.colorPrimary = "#000000";
      await route.fulfill({ response, json: result });
    });
    await page.goto("/themes/go");
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await page.locator("#go-primary").fill("#d85e00");
    await page.locator("#go-group").click();
    const expected = {
      "server error": "calculation failed (422)",
      "registry mismatch": "response identity mismatch",
      "configuration mismatch": "returned a different configuration",
    }[failure];
    await expect.poll(() => errors.join(" ")).toContain(expected);
    await expect(page.locator("#go-status")).toHaveValue("尚未应用");
    await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(123, 44, 191)");
  });
}

test("custom Go Region results restore the registered context without an extra calculation", async ({
  page,
}) => {
  let computations = 0;
  let registry = "";
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/theme-compute")) computations++;
    if (request.url().endsWith("/actions/go-theme-region"))
      registry = request.postDataJSON().context.registry;
  });
  await page.goto("/themes/go?csp=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#go-region-draft").fill("keep Region draft");
  await page.locator("#go-region-request").fill("nested");
  await expect(page.locator("#go-added-button")).toHaveCSS("height", "44px");
  await expect(page.locator("#go-added-button")).toHaveCSS("border-radius", "0px");
  await expect(page.locator("#go-region-draft")).toHaveValue("keep Region draft");
  expect(registry).toMatch(/^[a-f0-9]{64}$/);
  expect(computations).toBe(0);
  const nonces = await page.evaluate(() => ({
    page: (document.getElementById("antgo-config") as HTMLScriptElement).nonce,
    style: (document.getElementById("antgo-theme-style-go-added") as HTMLStyleElement).nonce,
  }));
  expect(nonces.style).toBe(nonces.page);
  expect(nonces.page).toBeTruthy();
});

test("destroying a component aborts its pending Go calculation without committing a group", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  const failed: string[] = [];
  const errors: string[] = [];
  page.on("requestfailed", (request) => {
    if (request.url().endsWith("/actions/theme-compute"))
      failed.push(request.failure()?.errorText ?? "failed");
  });
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await page.route("**/actions/theme-compute", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/themes/go");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#go-primary").fill("#d85e00");
  await page.locator("#go-group").click();
  await expect.poll(() => waiting).toBe(true);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const node = document.getElementById("go-group");
    if (!script || !node) throw new Error("missing fixture");
    const runtime = await import(script.src);
    runtime.destroy(node);
  });
  await expect.poll(() => failed.length).toBe(1);
  release();
  await expect(page.locator("#go-status")).toHaveValue("尚未应用");
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(123, 44, 191)");
  expect(errors).toEqual([]);
});

test("delayed custom fragments rebase on a newer custom parent through the explicit endpoint", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let computations = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/theme-compute")) computations++;
  });
  await page.route("**/actions/go-theme-region", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/themes/go");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#go-region-request").fill("nested");
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#go-primary").fill("#d85e00");
  await page.locator("#go-apply").click();
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(216, 94, 0)");
  await page.locator("#go-region-draft").fill("draft during custom computation");
  release();
  await expect(page.locator("#go-added-button")).toHaveCSS("background-color", "rgb(216, 94, 0)");
  await expect(page.locator("#go-added-button")).toHaveCSS("height", "44px");
  await expect(page.locator("#go-region-draft")).toHaveValue("draft during custom computation");
  expect(computations).toBe(2);
});

test("an omitted explicit endpoint permits snapshots and rejects new Go calculations", async ({
  page,
}) => {
  const errors: string[] = [];
  let computations = 0;
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/theme-compute")) computations++;
  });
  await page.route("**/themes/go", async (route) => {
    const response = await route.fetch();
    let html = await response.text();
    html = html.replace(
      /(<script[^>]*id="antgo-config"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_all, open, json, close) => {
        const config = JSON.parse(json);
        delete config.themeRuntime.endpoint;
        return open + JSON.stringify(config) + close;
      },
    );
    await route.fulfill({ response, body: html });
  });
  await page.goto("/themes/go");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#go-preset").click();
  await expect(page.locator("#go-button")).toHaveCSS("background-color", "rgb(19, 135, 82)");
  await page.locator("#go-primary").fill("#d85e00");
  await page.locator("#go-group").click();
  await expect.poll(() => errors.join(" ")).toContain("requires an explicit theme endpoint");
  await expect(page.locator("#go-status")).toHaveValue("尚未应用");
  expect(computations).toBe(0);
});
