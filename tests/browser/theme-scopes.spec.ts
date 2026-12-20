import { expect, recordConsoleError, test } from "../../tools/web/testing";

test("SSR scopes inherit algorithms and component overrides, and inherit=false resets", async ({
  page,
  request,
}) => {
  const response = await request.get("/themes");
  const html = await response.text();
  expect(response.status()).toBe(200);
  expect(html.indexOf("data-antgo-theme-style")).toBeLessThan(html.indexOf("<body>"));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  await page.goto("/themes");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#theme-static-button")).toHaveCSS("height", "36px");
  await expect(page.locator("#theme-static-button")).toHaveCSS("border-radius", "12px");
  await expect(page.locator("#theme-static-button")).toHaveCSS(
    "background-color",
    "rgb(123, 44, 191)",
  );
  await expect(page.locator("#theme-parent-button")).toHaveCSS("height", "28px");
  await expect(page.locator("#theme-parent-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await expect(page.locator("#theme-child-button")).toHaveCSS("height", "28px");
  await expect(page.locator("#theme-child-button")).toHaveCSS("border-radius", "0px");
  await expect(page.locator("#theme-child-button")).toHaveCSS("padding-left", "4px");
  await expect(page.locator("#theme-child-button")).toHaveCSS("font-weight", "600");
  await expect(page.locator("#theme-isolated-button")).toHaveCSS("height", "32px");
  await expect(page.locator("#theme-isolated-panel")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  expect(errors).toEqual([]);
});

test("local arbitrary tokens retain fields, identity, selection and controlled values without HTTP", async ({
  page,
}) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/actions/")) requests.push(r.url());
  });
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  await page.goto("/themes");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-draft").fill("kept draft");
  await page.locator("#theme-controlled").fill("kept model");
  await page.locator("#theme-live-check").check();
  await page.locator("#theme-primary").fill("#7b2cbf");
  await page.locator("#theme-apply-color").click();
  await expect(page.locator("#theme-live-button")).toHaveCSS(
    "background-color",
    "rgb(123, 44, 191)",
  );
  await page.locator("#theme-draft").evaluate((node) => {
    node.dataset.identity = "original";
    node.focus();
    (node as HTMLInputElement).setSelectionRange(1, 5);
  });
  await page.locator("#theme-set-dark").dispatchEvent("click");
  await expect(page.locator("#theme-live-panel")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await expect(page.locator("#theme-draft")).toBeFocused();
  const selection = await page.locator("#theme-draft").evaluate((node) => ({
    identity: node.dataset.identity,
    start: (node as HTMLInputElement).selectionStart,
    end: (node as HTMLInputElement).selectionEnd,
  }));
  expect(selection).toEqual({ identity: "original", start: 1, end: 5 });
  await page.locator("#theme-set-compact").click();
  await expect(page.locator("#theme-live-button")).toHaveCSS("height", "28px");
  await page.locator("#theme-radius-zero").click();
  await expect(page.locator("#theme-live-button")).toHaveCSS("border-radius", "0px");
  await expect(page.locator("#theme-draft")).toHaveValue("kept draft");
  await expect(page.locator("#theme-controlled")).toHaveValue("kept model");
  await expect(page.locator("#theme-live-check")).toBeChecked();
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test("owned messages follow live theme while retaining their original deadline", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/themes");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-message").click();
  const message = page.locator('[data-antgo-message-key][role="alert"]');
  await expect(message).toHaveText("消息继承创建者主题");
  await expect(message).toHaveAttribute("data-antgo-theme", "theme-live");
  await page.clock.fastForward(1000);
  await page.locator("#theme-set-dark").click();
  await expect(message).toHaveCSS("background-color", "rgb(31, 31, 31)");
  await page.clock.fastForward(2100);
  await expect(message).toHaveCount(0);
});

test("Region restores live theme context and removes owned scope styles", async ({ page }) => {
  const contexts: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/theme-region"))
      contexts.push(request.postDataJSON().context);
  });
  await page.goto("/themes/region");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-region-light").click();
  await page.locator("#theme-region-draft").fill("region draft");
  await page.locator("#theme-region-request").fill("nested");
  await expect(page.locator("#theme-region-label")).toHaveText("当前版本：nested");
  await expect(page.locator("#theme-region-button")).toHaveCSS(
    "background-color",
    "rgb(19, 135, 82)",
  );
  await expect(page.locator("#theme-region-nested-button")).toHaveCSS(
    "background-color",
    "rgb(216, 94, 0)",
  );
  await expect(page.locator("#theme-region-draft")).toHaveValue("region draft");
  await expect(page.locator('[data-antgo-theme-style="theme-region-added"]')).toHaveCount(1);
  await page.locator("#theme-region-request").fill("plain");
  await expect(page.locator("#theme-region-label")).toHaveText("当前版本：plain");
  await expect(page.locator('[data-antgo-theme-style="theme-region-added"]')).toHaveCount(0);
  expect(contexts).toHaveLength(2);
  expect(contexts[0]).toMatchObject({
    origin: "theme-region",
    regions: { "theme-region-editor": "theme-region" },
  });
});

test("theme changes during resource waiting rebase new child scopes on the latest parent", async ({
  page,
}) => {
  let release: () => void = () => {
    throw new Error("gate not initialized");
  };
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route("**/checkbox-*.css", async (route) => {
    waiting = true;
    await gate;
    await route.continue();
  });
  await page.goto("/themes/region");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-region-draft").fill("live draft");
  await page.locator("#theme-region-request").fill("lazy");
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#theme-region-light").click();
  release();
  await expect(page.locator("#theme-region-lazy")).toBeVisible();
  await expect(page.locator("#theme-region-nested-button")).toHaveCSS(
    "background-color",
    "rgb(216, 94, 0)",
  );
  await expect(page.locator("#theme-region-draft")).toHaveValue("live draft");
  await page.locator("#theme-region-lazy").check();
  await page.mouse.move(0, 0);
  await expect(page.locator("#theme-region-lazy-root .ant-checkbox")).toHaveCSS(
    "background-color",
    "rgb(216, 94, 0)",
  );
});

test("older server theme commands preserve a newer local theme choice", async ({ page }) => {
  let release: () => void = () => {
    throw new Error("gate not initialized");
  };
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route("**/actions/theme-region", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/themes/region");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-region-request").fill("server-theme");
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#theme-region-light").click();
  release();
  await expect(page.locator("#theme-region-label")).toHaveText("当前版本：server-theme");
  await expect(page.locator("#theme-region-button")).toHaveCSS(
    "background-color",
    "rgb(19, 135, 82)",
  );
});

test("failed themed fragment mounting restores styles, DOM and working controls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  await page.goto("/themes/region");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-region-light").click();
  await page.locator("#theme-region-draft").fill("draft before failure");
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let injected = false;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (!injected && this instanceof HTMLElement && this.id === "theme-region-nested-button") {
        injected = true;
        throw new Error("injected theme mount failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#theme-region-request").fill("nested");
  await expect.poll(() => errors.join(" ")).toContain("injected theme mount failure");
  await expect(page.locator("#theme-region-label")).toHaveText("当前版本：initial");
  await expect(page.locator("#theme-region-draft")).toHaveValue("draft before failure");
  await expect(page.locator('[data-antgo-theme-style="theme-region-added"]')).toHaveCount(0);
  await expect(page.locator("#theme-region-button")).toHaveCSS(
    "background-color",
    "rgb(19, 135, 82)",
  );
  await page.locator("#theme-region-request").fill("plain");
  await expect(page.locator("#theme-region-label")).toHaveText("当前版本：plain");
  await page.locator("#theme-region-request").fill("nested");
  await expect(page.locator("#theme-region-nested-button")).toBeVisible();
  await expect(page.locator('[data-antgo-theme-style="theme-region-added"]')).toHaveCount(1);
});

test("invalid theme groups are rejected before any model or style change", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  await page.goto("/themes");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-controlled").fill("keep this");
  await page.evaluate(async () => {
    const node = document.getElementById("theme-apply-color");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!node || !script) throw new Error("fixture missing");
    const runtime = (await import(script.src)) as {
      destroy: (node: HTMLElement) => void;
      mount: (node: HTMLElement) => Promise<void>;
    };
    runtime.destroy(node);
    const props = JSON.parse(node.dataset.antgoProps ?? "");
    props.onClick = {
      kind: "local",
      commands: [
        { type: "model.set", target: "theme-value", data: "must not commit" },
        {
          type: "theme.set",
          target: "theme-live",
          data: { token: { fontFamily: "x;}body{color:red}" } },
        },
      ],
    };
    node.dataset.antgoProps = JSON.stringify(props);
    await runtime.mount(node);
  });
  await page.locator("#theme-apply-color").click();
  await expect.poll(() => errors.join(" ")).toContain("CSS declaration separator");
  await expect(page.locator("#theme-controlled")).toHaveValue("keep this");
  await expect(page.locator("#theme-live-button")).toHaveCSS(
    "background-color",
    "rgb(22, 119, 255)",
  );
});

test("strict nonce CSP permits dynamic and new Region theme styles", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const response = await page.goto("/themes/region?csp=1");
  expect(response?.headers()["content-security-policy"]).toContain("strict-dynamic");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-region-light").click();
  await page.locator("#theme-region-request").fill("lazy");
  await expect(page.locator("#theme-region-lazy")).toBeVisible();
  await expect(page.locator("#theme-region-nested-button")).toHaveCSS(
    "background-color",
    "rgb(216, 94, 0)",
  );
  const nonces = await page.evaluate(() => {
    const script = document.getElementById("antgo-config") as HTMLScriptElement;
    return {
      page: script.nonce,
      styles: [...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-theme-style]")].map(
        (node) => node.nonce,
      ),
    };
  });
  expect(nonces.page).toBeTruthy();
  expect(nonces.styles.every((nonce) => nonce === nonces.page)).toBe(true);
  expect(errors).toEqual([]);
});

test("CSP-blocked theme styles cannot report a ready runtime", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/themes/region?csp=1", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: html.replace(/(<style[^>]*?) nonce="[^"]*"/g, "$1") });
  });
  await page.goto("/themes/region?csp=1");
  await expect.poll(() => errors.join(" ")).toContain("stylesheet is not ready");
  expect(await page.locator("html").getAttribute("data-antgo-ready")).not.toBe("true");
});

test("a removed and recreated scope rejects an older command with the same ID", async ({
  page,
}) => {
  let release: () => void = () => {
    throw new Error("gate missing");
  };
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  let requestID = "";
  await page.route("**/actions/theme-region", async (route) => {
    const payload = route.request().postDataJSON();
    if (payload.data.value !== "waiting-theme") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const result = await response.json();
    result.fragments = [];
    result.operations = [
      { type: "theme.set", target: "theme-region-added", data: { algorithm: ["dark"] } },
    ];
    requestID = payload.request;
    waiting = true;
    await gate;
    await route.fulfill({ response, json: result });
  });
  await page.goto("/themes/region");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.locator("#theme-region-light").click();
  await page.locator("#theme-region-request").fill("nested");
  await expect(page.locator("#theme-region-nested-button")).toBeVisible();
  await page.evaluate(async () => {
    const source = document.getElementById("theme-region-request");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!source?.parentElement || !script) throw new Error("fixture missing");
    const node = source.cloneNode(true) as HTMLElement;
    if (!(node instanceof HTMLInputElement)) throw new Error("bare fixture missing");
    node.id = "second-theme-input";
    node.dataset.antgoStateKey = "id-second-theme-input";
    node.dataset.antgoSemanticOwner = node.id;
    node.dataset.antgoSemanticPartOwner = node.id;
    source.parentElement.append(node);
    const runtime = (await import(script.src)) as { mount: (node: HTMLElement) => Promise<void> };
    await runtime.mount(node);
  });
  await page.locator("#second-theme-input").fill("waiting-theme");
  await expect.poll(() => waiting).toBe(true);
  await page.locator("#theme-region-request").fill("plain");
  await expect(page.locator("#theme-region-label")).toHaveText("当前版本：plain");
  await page.locator("#theme-region-request").fill("nested");
  await expect(page.locator("#theme-region-nested-button")).toBeVisible();
  await page.evaluate((request) => {
    document.addEventListener("antgo:event-complete", (event) => {
      if ((event as CustomEvent<{ request: string }>).detail.request === request)
        document.documentElement.dataset.testOldThemeComplete = "true";
    });
  }, requestID);
  release();
  await expect(page.locator("html")).toHaveAttribute("data-test-old-theme-complete", "true");
  await expect(page.locator("#theme-region-nested-button")).toHaveCSS(
    "background-color",
    "rgb(216, 94, 0)",
  );
});

test("bound radius updates during slider drag and flushes the last sample on release", async ({
  page,
}) => {
  const posts: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.goto("/themes?csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const button = page.locator("#theme-radius-button");
  const slider = page.locator("#theme-radius");
  await expect(button).toHaveCSS("border-radius", "6px");
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw Error("missing radius slider");
  const handle = slider.getByRole("slider");
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
  await expect(handle).toHaveAttribute("aria-valuenow", "12");
  await expect(button).toHaveCSS("border-radius", "12px");
  await page.mouse.move(box.x, box.y + box.height / 2);
  await page.mouse.up();
  await expect(button).toHaveCSS("border-radius", "0px");
  await expect(page.locator("#theme-static-button")).toHaveCSS("border-radius", "12px");
  expect(posts).toEqual([]);
  expect(errors).toEqual([]);
});
