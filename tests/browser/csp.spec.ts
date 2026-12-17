import { expect, type Page, test } from "../../tools/web/testing";

const guide = "/configuration/csp";

function diagnostics(page: Page) {
  const messages: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().startsWith("[antgo: CSP]"))
      messages.push(message.text());
  });
  return messages;
}

test("strict CSP guide loads from quick start and both theme changes reuse the response nonce", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") errors.push(message.text());
  });
  await page.goto("/getting-started");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const link = page.getByRole("link", { name: "严格 CSP 接入指南" });
  await expect(link).toHaveAttribute("href", guide);
  const response = await page.goto(guide);
  await expect(page).toHaveTitle("CSP 接入 · AntGo UI");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.getByRole("table", { name: "CSP 权限" })).toContainText("connect-src");
  await expect(page.getByText("go run ./examples/csp", { exact: true })).toBeVisible();
  const header = response?.headers()["content-security-policy"];
  expect(header).toContain("style-src-attr 'none'");
  const green = page.getByRole("button", { name: "切换为绿色" });
  const blue = page.getByRole("button", { name: "恢复蓝色" });
  await green.click();
  await expect(blue).toHaveCSS("background-color", "rgb(19, 135, 82)");
  await blue.click();
  await expect(green).toHaveCSS("background-color", "rgb(22, 119, 255)");
  const nonce = await page.evaluate(() => {
    const value = document.getElementById("antgo-config")?.nonce;
    const managed = document.querySelectorAll<HTMLElement>("script,style,link[integrity]");
    return [...managed].every((node) => node.nonce === value) ? value : undefined;
  });
  expect(nonce).toBeTruthy();
  expect(header).toContain(`'nonce-${nonce}'`);
  expect(errors).toEqual([]);
});

test("development identifies blocked fetch verification even when boot fails", async ({ page }) => {
  const messages = diagnostics(page);
  await page.route(guide, async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    const policy = headers["content-security-policy"];
    if (!policy) throw Error("missing CSP response header");
    headers["content-security-policy"] = policy.replace("connect-src 'self'", "connect-src 'none'");
    await route.fulfill({ response, headers });
  });
  await page.goto(guide);
  await expect
    .poll(() => messages)
    .toEqual([expect.stringMatching(/connect-src blocked base-.*\.css.*fetch.*'self'/)]);
  expect(await page.locator("html").getAttribute("data-antgo-ready")).toBeNull();
});

test("the early listener reports blocked runtime and managed styles once without disclosing sensitive values", async ({
  page,
}) => {
  const messages = diagnostics(page);
  await page.route(guide, async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace(/(<style\b[^>]*?) nonce="[^"]*"/g, "$1")
      .replace(/(<script type="module" src="[^"]+)(") nonce="[^"]*"/, "$1?token=private-value$2");
    await route.fulfill({ response, body: html });
  });
  await page.goto(guide);
  await expect.poll(() => messages.length).toBe(2);
  expect(messages).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/style-src-elem.*PageProps.Nonce/),
      expect.stringMatching(/script-src-elem.*runtime-.*\.js.*strict-dynamic/),
    ]),
  );
  const nonce = await page
    .locator("#antgo-config")
    .evaluate((node) => (node as HTMLScriptElement).nonce);
  expect(messages.join(" ")).not.toContain(nonce);
  expect(messages.join(" ")).not.toContain("private-value");
  expect(await page.locator("html").getAttribute("data-antgo-ready")).toBeNull();
});

test("development ignores report-only policy and unrelated host violations", async ({ page }) => {
  const messages = diagnostics(page);
  await page.route(guide, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "content-security-policy-report-only": "connect-src 'none'; report-uri /csp-test-report",
      },
    });
  });
  await page.route("/csp-test-report", (route) => route.fulfill({ status: 204 }));
  const report = page.waitForRequest("/csp-test-report");
  await page.goto(guide);
  await report;
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const blocked = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (e) => {
          if (e.disposition === "enforce") resolve(e.effectiveDirective);
        });
        const unrelated = document.createElement("style");
        unrelated.textContent = "body{color:red}";
        document.head.append(unrelated);
      }),
  );
  expect(blocked).toBe("style-src-elem");
  expect(messages).toEqual([]);
});

test("blocked images are matched to component content without logging the URL", async ({
  page,
}) => {
  const messages = diagnostics(page);
  await page.route(guide, async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    const policy = headers["content-security-policy"];
    if (!policy) throw Error("missing CSP response header");
    headers["content-security-policy"] = policy.replace(/img-src [^;]+/, "img-src 'none'");
    await route.fulfill({ response, headers });
  });
  await page.goto(guide);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const addImage = (component: boolean) =>
    page.evaluate((inside) => {
      const parent = inside
        ? document.querySelector("button[data-antgo-component]")
        : document.body;
      if (!parent) throw Error("missing component");
      const image = document.createElement("img");
      image.src = inside ? "/private-image.png?token=secret" : "/host-image.png";
      return new Promise<void>((resolve) => {
        document.addEventListener("securitypolicyviolation", (e) => {
          if (e.blockedURI === image.src) resolve();
        });
        parent.append(image);
      });
    }, component);
  await addImage(false);
  expect(messages).toEqual([]);
  await addImage(true);
  await expect.poll(() => messages).toEqual([expect.stringContaining("img-src blocked")]);
  expect(messages[0]).not.toMatch(/private-image|secret/);
});

test("production never requests the diagnostics script, including on blocked CSS", async ({
  page,
}) => {
  const messages = diagnostics(page);
  const requests: string[] = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.route(`${guide}?mode=production`, async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    const policy = headers["content-security-policy"];
    if (!policy) throw Error("missing CSP response header");
    headers["content-security-policy"] = policy.replace(/style-src [^;]+/, "style-src 'none'");
    await route.fulfill({ response, headers });
  });
  const failure = page.waitForEvent("pageerror");
  await page.goto(`${guide}?mode=production`);
  expect((await failure).message).toContain("initial stylesheet failed to load");
  expect(requests.some((url) => url.includes("csp-diagnostics-"))).toBe(false);
  expect(messages).toEqual([]);
});
