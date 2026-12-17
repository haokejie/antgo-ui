import fs from "node:fs";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Request = {
  event: string;
  data: { value?: string; source?: string; event?: { type: string; targetID: string } };
};
async function open(page: Page, profile?: string) {
  const errors: string[] = [];
  const requests: Request[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (r) => {
    if (
      /\/actions\/input-search(?:-change|-clear|-enter|-values)?$/.test(new URL(r.url()).pathname)
    )
      requests.push(r.postDataJSON());
  });
  const response = await page.goto(
    `/components/input?csp=strict&fixtures=1${profile ? `&search-audit=${profile}` : ""}`,
  );
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, requests };
}

const native = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/input-search.json"), "utf8"),
) as {
  rows: {
    id: string;
    settled: {
      input: { value: string; type: string };
      parts: {
        target: string;
        rect: { width: number; height: number };
        computed: Record<string, string>;
      }[];
    };
  }[];
};
const references = new Set([
  "custom-antd",
  "custom-native",
  "custom-native-loading",
  "provider-search",
]);
for (const row of native.rows.filter((r) => !references.has(r.id))) {
  test(`Search native standard structure and size: ${row.id}`, {
    tag: "@chromium-fixture",
  }, async ({ page }) => {
    const { errors } = await open(page, row.id);
    await expect(page.locator("#native-input")).toHaveAttribute("type", row.settled.input.type);
    await expect(page.locator("#native-input")).toHaveValue(row.settled.input.value);
    for (const target of ["root", "button"]) {
      const expected = row.settled.parts.find((p) => p.target === target);
      if (!expected) throw Error(`missing sealed native ${target}`);
      const node = page.locator(
        target === "root" ? "#native-input-search" : "#native-input-search-button",
      );
      const rect = await node.boundingBox();
      expect(rect).not.toBeNull();
      expect(rect?.height).toBeCloseTo(expected.rect.height, 1);
      expect(rect?.width).toBeCloseTo(expected.rect.width, 1);
      await expect(node).toHaveCSS("font-size", expected.computed["font-size"] ?? "");
      if (target === "button") {
        for (const property of [
          "color",
          "background-color",
          "border-top-color",
          "padding",
          "line-height",
          "flex",
          "min-width",
          "min-height",
        ]) {
          if (expected.computed[property])
            await expect(node).toHaveCSS(property, expected.computed[property] ?? "");
        }
      }
    }
    if (row.id === "decorated") {
      const selectors: Record<string, string> = {
        input: "#native-input",
        suffix: '[data-antgo-part="input-suffix"]',
        clear: '[data-antgo-part="input-clear-icon"]',
        count: '[data-antgo-part="input-count"]',
      };
      for (const [target, selector] of Object.entries(selectors)) {
        const expected = row.settled.parts.find((part) => part.target === target);
        if (!expected) throw Error(`missing decorated native ${target}`);
        const actual = await page.locator(selector).boundingBox();
        expect(actual?.width).toBeCloseTo(expected.rect.width, 1);
      }
    }
    expect(errors).toEqual([]);
  });
}

test("Search Enter lock and clear callback order use native proposals", async ({ page }) => {
  const { errors, requests } = await open(page, "events");
  await page.locator("#native-input").fill("query");
  await expect.poll(() => requests.length).toBe(1);
  requests.length = 0;
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect
    .poll(() => requests.map((r) => r.event))
    .toEqual(["input.press-enter", "input.search"]);
  expect(requests[1]?.data).toMatchObject({
    value: "query",
    source: "input",
    event: { type: "keydown", targetID: "native-input" },
  });
  requests.length = 0;
  await page.locator('#native-input-root [data-antgo-part="input-clear-icon"]').click();
  await expect
    .poll(() => requests.map((r) => r.event))
    .toEqual(["input.search", "input.change", "input.clear"]);
  expect(requests[0]?.data).toMatchObject({
    value: "",
    source: "clear",
    event: { type: "click", targetID: "native-input" },
  });
  await expect(page.locator("#native-input")).toBeFocused();
  expect(errors).toEqual([]);
});

test("Search button preserves existing input focus and searches current native text", async ({
  page,
}) => {
  const { errors, requests } = await open(page, "events");
  await page.locator("#native-input").fill("current query");
  await expect.poll(() => requests.length).toBe(1);
  requests.length = 0;
  await page.locator("#native-input-search-button").click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]?.data).toMatchObject({
    value: "current query",
    source: "input",
    event: { type: "click" },
  });
  await expect(page.locator("#native-input")).toBeFocused();
  expect(errors).toEqual([]);
});

test("Search loading suppresses Enter and button while clear still notifies", async ({ page }) => {
  const { errors, requests } = await open(page, "loading-events");
  await page.locator("#native-input").focus();
  await page.keyboard.press("Enter");
  await page.locator("#native-input-search-button").click();
  await page.locator('#native-input-root [data-antgo-part="input-clear-icon"]').click();
  await expect
    .poll(() => requests.map((r) => r.event))
    .toEqual(["input.search", "input.change", "input.clear"]);
  expect(requests[0]?.data).toMatchObject({ value: "", source: "clear" });
  expect(errors).toEqual([]);
});

test("Search IME suppression and controlled clear do not create another value store", async ({
  page,
}) => {
  const pending = new Set<unknown>();
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/actions/input-search")) pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  let capture = await open(page, "composition");
  await page.locator("#native-input").focus();
  await page.locator("#native-input").dispatchEvent("compositionstart", { data: "文" });
  await page.keyboard.press("Enter");
  await page.locator("#native-input").dispatchEvent("compositionend", { data: "文" });
  await page.keyboard.press("Enter");
  await expect
    .poll(() => capture.requests.map((r) => r.event))
    .toEqual(["input.press-enter", "input.search"]);
  // Finish this scenario's actual HTTP work before navigating to the next
  // fixture; navigation otherwise aborts Firefox's still-pending callbacks.
  await expect.poll(() => pending.size).toBe(0);
  expect(capture.errors).toEqual([]);
  capture = await open(page, "controlled");
  await page.locator('#native-input-root [data-antgo-part="input-clear-icon"]').click();
  await expect.poll(() => capture.requests.length).toBe(3);
  expect(capture.requests[0]?.data).toMatchObject({ value: "", source: "clear" });
  await expect(page.locator("#native-input")).toHaveValue("fixed");
  await page.locator("#native-input-search-button").click();
  await expect.poll(() => capture.requests.length).toBe(4);
  expect(capture.requests[3]?.data.value).toBe("fixed");
  expect(capture.errors).toEqual([]);
});

test("Search callbacks preserve native Text-node metadata in mouse snapshots", async ({ page }) => {
  const capture = await open(page, "enter-text");
  const response = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/actions/input-search",
  );
  await page.locator("#native-input-search-button").evaluate((button) => {
    const text = button.querySelector('[data-antgo-button-part="content"]')?.firstChild;
    if (!(text instanceof Text)) throw Error("missing native Button text node");
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    // Firefox exposes a native Text here. Use that actual DOM type in both
    // engines so the transport contract also stays covered on Chromium.
    Object.defineProperty(event, "rangeParent", { value: text });
    Object.defineProperty(event, "rangeOffset", { value: 0 });
    button.dispatchEvent(event);
  });
  const payload = (await response).postDataJSON();
  expect(payload.event).toBe("input.search");
  expect(payload.data.event.properties.rangeParent).toEqual({
    kind: "object",
    object: {
      fields: {
        kind: { kind: "string", scalar: "node" },
        nodeType: { kind: "number", number: "3" },
        nodeName: { kind: "string", scalar: "#text" },
      },
    },
  });
  expect(payload.data.event.properties.rangeOffset).toEqual({ kind: "number", number: "0" });
  await expect.poll(() => capture.requests.length).toBe(1);
  expect(capture.errors).toEqual([]);
});

test("Search HTTP replacement preserves draft, Ref focus and active Enter lock", async ({
  page,
}) => {
  const { errors, requests } = await open(page);
  const input = page.locator("#search-region-value");
  await input.fill("latest draft");
  await input.evaluate((n) => (n as HTMLInputElement).setSelectionRange(2, 7, "backward"));
  await page.keyboard.down("Enter");
  await expect.poll(() => requests.length).toBe(1);
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/actions/input-search-refresh",
  );
  await page.locator("#search-refresh").evaluate((n) => (n as HTMLElement).click());
  expect((await response).status()).toBe(200);
  await expect(page.locator("#search-region-value-search")).toHaveAttribute(
    "data-antgo-search-variant",
    "filled",
  );
  await expect(input).toHaveValue("latest draft");
  await expect(input).toBeFocused();
  expect(
    await input.evaluate((n) => [
      (n as HTMLInputElement).selectionStart,
      (n as HTMLInputElement).selectionEnd,
    ]),
  ).toEqual([2, 7]);
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await page.keyboard.press("Enter");
  await expect.poll(() => requests.length).toBe(2);
  expect(errors).toEqual([]);
});

test("Search live variant keeps input and standard button appearance coordinated", async ({
  page,
}) => {
  const { errors } = await open(page);
  const input = page.locator("#search-variant-value");
  await input.fill("keep draft");
  const searchButton = page.locator("#search-variant-value-search-button");
  await searchButton.evaluate((node) => {
    const root = node as HTMLElement;
    root.dataset.search69WaveCount = "0";
    root.addEventListener("antgo:wave", () => {
      root.dataset.search69WaveCount = String(Number(root.dataset.search69WaveCount) + 1);
    });
  });
  let waveCount = 0;
  for (const variant of ["filled", "underlined", "borderless", "outlined", "filled", "outlined"]) {
    await page.locator(`#search-variant-${variant}`).click();
    await expect(page.locator("#search-variant-value-search")).toHaveAttribute(
      "data-antgo-search-variant",
      variant,
    );
    await expect(page.locator("#search-variant-value-search-button")).toHaveAttribute(
      "data-antgo-btn-variant",
      variant === "outlined" ? "solid" : "text",
    );
    await expect(input).toHaveValue("keep draft");
    await searchButton.click();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    if (variant === "outlined") waveCount++;
    await expect(searchButton).toHaveAttribute("data-search69-wave-count", String(waveCount));
  }
  expect(errors).toEqual([]);
});

test("Search clear precedes Form value notification and retains its empty native proposal", async ({
  page,
}) => {
  const { errors, requests } = await open(page, "normalized");
  await page.locator('#native-input-root [data-antgo-part="input-clear-icon"]').click();
  await expect
    .poll(() => requests.map((r) => r.event))
    .toEqual(["input.search", "form.values-change", "input.change", "input.clear"]);
  expect(requests[0]?.data).toMatchObject({ value: "", source: "clear" });
  await expect(page.locator("#native-input")).toHaveValue("normalized");
  expect(errors).toEqual([]);
});
