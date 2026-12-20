import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const response = await page.goto("/components/input?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("h1")).toHaveText("Input 输入框");
  return errors;
}

async function mode(page: Page, value: string, status = 200) {
  const result = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/actions/input-region",
  );
  await page.locator("#input-region-mode").evaluate((node, value) => {
    if (!(node instanceof HTMLInputElement)) throw Error("mode editor missing");
    node.value = value;
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  expect((await result).status()).toBe(status);
  if (status === 200)
    await expect(page.locator("#input-region-value")).toHaveAttribute("data-mode", value);
}

async function range(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("input missing");
    return {
      value: node.value,
      focused: document.activeElement === node,
      start: node.selectionStart,
      end: node.selectionEnd,
      direction: node.selectionDirection,
    };
  });
}

async function edit(page: Page, id: string, value: string) {
  await page.locator(`#${id}`).fill(value);
  await page
    .locator(`#${id}`)
    .evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 7, "backward"));
}

test("bare and affix roots, UTF16 count and real keyboard clear notification @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#input-bare")).toHaveAttribute("data-antgo-component", "input");
  await expect(page.locator("#input-bare-root")).toHaveCount(0);
  await expect(page.locator("#input-affix-root > #input-affix")).toHaveCount(1);
  await expect(page.locator('#input-count-root [data-antgo-part="input-count"]')).toHaveText(
    "4 / 20",
  );
  const clear = page.locator('#input-count-root [data-antgo-part="input-clear-icon"]');
  await page.locator("#input-count").focus();
  await page.keyboard.press("Tab");
  await expect(clear).toBeFocused();
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/actions/input-clear",
  );
  await page.keyboard.press("Enter");
  expect((await response).status()).toBe(200);
  await expect(page.locator("#input-count")).toHaveValue("");
  await expect(page.locator("#input-count")).toBeFocused();
  await expect(page.locator("#input-clear-result")).toHaveValue("已收到清除回调");
  await expect(clear).toHaveCSS("visibility", "hidden");
  expect(await clear.getAttribute("tabindex")).toBeNull();
  expect(await clear.evaluate((node) => node.tabIndex)).toBe(0);
  await page.keyboard.press("Tab");
  await expect(page.locator("#input-clear-result")).toBeFocused();
  expect(errors).toEqual([]);
});

test("finite disabled semantic states keep the native input and caller configuration", async ({
  page,
}) => {
  const errors = await open(page);
  await edit(page, "input-semantic", "semantic draft");
  await page.locator("#input-semantic").evaluate((node) => {
    (globalThis as unknown as { input66Node: Element }).input66Node = node;
  });
  const before = await range(page, "input-semantic");
  await page.locator("#input-toggle-disabled").check();
  await expect(page.locator("#input-semantic")).toBeDisabled();
  await expect(page.locator("#input-semantic-root")).toHaveClass(/input-demo-disabled/);
  await expect(page.locator("#input-semantic-root")).not.toHaveClass(/input-demo-enabled/);
  await page.locator("#input-toggle-disabled").uncheck();
  await expect(page.locator("#input-semantic")).toBeEnabled();
  await expect(page.locator("#input-semantic-root")).toHaveClass(/input-demo-enabled/);
  await expect(page.locator("#input-semantic-root")).not.toHaveClass(/input-demo-disabled/);
  expect(
    await page
      .locator("#input-semantic")
      .evaluate((node) => (globalThis as unknown as { input66Node: Element }).input66Node === node),
  ).toBe(true);
  const after = await range(page, "input-semantic");
  expect({ ...after, focused: before.focused }).toEqual(before);
  await expect(page.locator("#input-semantic-root")).toHaveClass(/input-provider/);
  await expect(page.locator("#input-semantic")).toHaveAttribute("autocomplete", "email");
  await expect(page.locator("#input-empty-default")).toHaveAttribute(
    "data-antgo-component",
    "input",
  );
  expect(await page.locator("#input-empty-default").getAttribute("autocomplete")).toBeNull();
  expect(errors).toEqual([]);
});

for (const kind of ["bare", "affix"] as const)
  test(`local four variants preserve ${kind} input node, draft and backward selection`, async ({
    page,
  }) => {
    const errors = await open(page),
      id = `input-live-${kind}`;
    await edit(page, id, "A😀B backward selection");
    await page.locator(`#${id}`).evaluate((node) => {
      (globalThis as unknown as { input66Live: Element }).input66Live = node;
    });
    const before = await range(page, id);
    for (const variant of ["filled", "underlined", "borderless", "outlined"]) {
      await page
        .locator(`#input-variant-${variant}`)
        .evaluate((node) => (node as HTMLElement).click());
      const root = kind === "bare" ? page.locator(`#${id}`) : page.locator(`#${id}-root`);
      await expect(root).toHaveAttribute("data-antgo-input-variant", variant);
      expect(await range(page, id)).toEqual(before);
      expect(
        await page
          .locator(`#${id}`)
          .evaluate(
            (node) => (globalThis as unknown as { input66Live: Element }).input66Live === node,
          ),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  });

test("real HTTP bare/affix/semantic/count transitions preserve one uncontrolled identity", async ({
  page,
}) => {
  const errors = await open(page);
  await edit(page, "input-region-value", "latest draft survives topology");
  const before = await range(page, "input-region-value");
  for (const value of ["affix", "semantic", "count", "bare"]) {
    await mode(page, value);
    expect(await range(page, "input-region-value")).toEqual(before);
    const root = page.locator(
      value === "bare" ? "#input-region-value" : "#input-region-value-root",
    );
    await expect(root).toHaveAttribute("data-antgo-input-affix", String(value !== "bare"));
  }
  await mode(page, "controlled");
  await expect(page.locator("#input-region-value")).toHaveValue("服务端受控值");
  await mode(page, "bare");
  await expect(page.locator("#input-region-value")).toHaveValue("服务端受控值");
  await mode(page, "reset");
  await expect(page.locator("#input-region-value")).toHaveValue("同一输入身份的草稿");
  expect(errors).toEqual([]);
});

test("a blurred input retains its range across Region replacement without stealing focus", async ({
  page,
}) => {
  const errors = await open(page);
  const id = "input-region-value";
  await edit(page, id, "A😀B draft with a selection");
  await page.locator("#input-region-mode").focus();
  const before = await range(page, id);
  expect(before).toMatchObject({ focused: false, start: 2, end: 7, direction: "backward" });
  for (const value of ["affix", "semantic", "bare"]) {
    await mode(page, value);
    expect(await range(page, id)).toEqual(before);
    await expect(page.locator("#input-region-mode")).toBeFocused();
  }
  await mode(page, "controlled");
  await expect(page.locator("#input-region-value")).toHaveValue("服务端受控值");
  expect((await range(page, id)).start).not.toBe(before.start);
  expect(errors).toEqual([]);
});

test("latest edits during an HTTP wait project into a different native root topology", async ({
  page,
}) => {
  const errors = await open(page);
  let release = () => {},
    received = false;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/actions/input-region", async (route) => {
    const response = await route.fetch();
    received = true;
    await gate;
    await route.fulfill({ response });
  });
  const pending = mode(page, "affix");
  await expect.poll(() => received).toBe(true);
  await edit(page, "input-region-value", "edited after request started");
  const before = await range(page, "input-region-value");
  release();
  await pending;
  expect(await range(page, "input-region-value")).toEqual(before);
  expect(errors).toEqual([]);
});

test("Unique freezes the open Input request while HTTP prepares its next structure", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#input-unique-trigger-trigger button").click();
  await expect(page.locator('#input-unique-value[data-antgo-component="input"]')).toBeVisible();
  await edit(page, "input-unique-value", "owned popup draft");
  const before = await range(page, "input-unique-value");
  await mode(page, "affix");
  const trigger = page.locator("#input-unique-trigger-trigger button");
  // Open Unique requests retain their captured content until the next request.
  await expect(page.locator("#input-unique-value")).toBeVisible();
  await expect(page.locator("#input-unique-value")).toHaveAttribute("data-mode", "bare");
  expect(await range(page, "input-unique-value")).toEqual(before);
  await expect(page.locator("#input-unique-value")).toHaveCSS("font-size", "13px");
  await trigger.click();
  await expect(page.locator('[role="tooltip"]')).toBeHidden();
  await trigger.click();
  await expect(page.locator("#input-unique-value-root")).toBeVisible();
  await expect(page.locator("#input-unique-value")).toHaveAttribute("data-mode", "affix");
  await expect(page.locator("#input-unique-value-root")).toHaveCSS("font-size", "13px");
  await edit(page, "input-unique-value", "new request draft");
  const affix = await range(page, "input-unique-value");
  await mode(page, "bare");
  expect(await range(page, "input-unique-value")).toEqual(affix);
  await expect(page.locator("#input-unique-value")).toHaveAttribute("data-mode", "affix");
  await trigger.click();
  expect(errors).toEqual([]);
});

test("failed owned-style insertion restores the original root, caret and source", async ({
  page,
}) => {
  const errors = await open(page);
  await edit(page, "input-region-value", "draft before owned style fault");
  const before = await range(page, "input-region-value");
  const html = await page.locator("#input-value-region").evaluate((node) => node.outerHTML);
  await page.evaluate(() => {
    const witness = globalThis as unknown as { input66Original: Element | null };
    witness.input66Original = document.getElementById("input-region-value");
    const original = Element.prototype.append;
    Element.prototype.append = function (...nodes: Parameters<Element["append"]>) {
      original.apply(this, nodes);
      if (
        this === document.head &&
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle === "input-region-value-root",
        )
      ) {
        Element.prototype.append = original;
        throw Error("Input owned style after-original fault");
      }
    };
  });
  const result = page.waitForResponse((r) => new URL(r.url()).pathname === "/actions/input-region");
  await page.locator("#input-region-mode").evaluate((node) => {
    const input = node as HTMLInputElement;
    input.value = "affix";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect((await result).status()).toBe(200);
  await expect.poll(() => errors.join(" ")).toContain("Input owned style after-original fault");
  expect(await range(page, "input-region-value")).toEqual(before);
  expect(
    await page
      .locator("#input-region-value")
      .evaluate(
        (node) => (globalThis as unknown as { input66Original: Element }).input66Original === node,
      ),
  ).toBe(true);
  expect(await page.locator("#input-value-region").evaluate((node) => node.outerHTML)).toBe(html);
  await mode(page, "affix");
  await expect(page.locator("#input-region-value")).toHaveValue(before.value);
  expect(errors.filter((e) => e.includes("Input owned style after-original fault"))).toHaveLength(
    1,
  );
});

test("public destroy/mount recreates uncontrolled Input defaults without duplicate listeners", async ({
  page,
}) => {
  const errors = await open(page);
  await mode(page, "count");
  const initial = await page.locator("#input-region-value").inputValue();
  await edit(page, "input-region-value", "remounted draft");
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src,
      tree = document.getElementById("input-region-demo");
    if (!src || !tree) throw Error("runtime or region demo missing");
    const runtime = await import(src);
    await runtime.destroy(tree);
    await runtime.mount(tree);
    await runtime.mount(tree);
  });
  await expect(page.locator("#input-region-value")).toHaveValue(initial);
  await page.locator('#input-region-value-root [data-antgo-part="input-clear-icon"]').click();
  await expect(page.locator("#input-region-value")).toHaveValue("");
  await expect(page.locator('#input-region-value-root [data-antgo-part="input-count"]')).toHaveText(
    "0 / 30",
  );
  expect(errors).toEqual([]);
});

for (const mutation of [
  "affix",
  "identity",
  "semantic-state",
  "part-owner",
  "readonly",
  "bare-style",
] as const)
  test(`Input ${mutation} admission failure leaves the old HTTP region untouched`, async ({
    page,
  }) => {
    const errors = await open(page);
    await edit(page, "input-region-value", "admission protected draft");
    const before = await range(page, "input-region-value");
    await page.route("**/actions/input-region", async (route) => {
      const response = await route.fetch(),
        result = await response.json();
      result.fragments[0].html = await page.evaluate(
        ({ html, mutation }) => {
          const doc = new DOMParser().parseFromString(html, "text/html"),
            input = doc.getElementById("input-region-value");
          if (!(input instanceof HTMLInputElement)) throw Error("response input missing");
          const root = input.closest<HTMLElement>('[data-antgo-component="input"]');
          if (!root) throw Error("response root missing");
          const c = JSON.parse(root.dataset.antgoProps ?? "");
          if (mutation === "affix") c.affix = !c.affix;
          if (mutation === "identity") input.id = "changed-control-id";
          if (mutation === "semantic-state") c.semantics[0].key = "unknown";
          if (mutation === "part-owner") input.dataset.antgoSemanticPartOwner = "other-owner";
          if (mutation === "readonly") input.readOnly = true;
          if (mutation === "bare-style") c.semantics[0].styles[1].properties.color = "red";
          root.dataset.antgoProps = JSON.stringify(c);
          return doc.body.innerHTML;
        },
        { html: result.fragments[0].html, mutation },
      );
      await route.fulfill({ response, json: result });
    });
    const response = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/actions/input-region",
    );
    await page.locator("#input-region-mode").evaluate((node) => {
      const input = node as HTMLInputElement;
      input.value = "bare";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect((await response).status()).toBe(200);
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(await range(page, "input-region-value")).toEqual(before);
    await expect(page.locator("#input-region-value")).toHaveAttribute(
      "data-antgo-component",
      "input",
    );
  });

test.describe("Input mobile touch", { tag: "@chromium-only" }, () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("dark documentation fits the viewport and real tap clears count input", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const errors = await open(page);
    await expect(page.locator(".docs-site")).toHaveClass(/docs-dark/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await expect(page.locator(".docs-notice")).toHaveCSS("background-color", "rgb(17, 26, 44)");
    await expect(page.locator(".docs-notice")).toHaveCSS("color", "rgba(255, 255, 255, 0.65)");
    await page.locator("#input-count").tap();
    const response = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/actions/input-clear",
    );
    await page.locator('#input-count-root [data-antgo-part="input-clear-icon"]').tap();
    expect((await response).status()).toBe(200);
    await expect(page.locator("#input-count")).toHaveValue("");
    await expect(page.locator("#input-count")).toBeFocused();
    expect(errors).toEqual([]);
  });
});

test("semantic structural class ownership survives mount and disabled updates", async ({
  page,
}) => {
  const errors = await open(page);
  const clear = page.locator('#input-clear-class-root [data-antgo-part="input-clear-icon"]');
  const count = page.locator('#input-clear-class-root [data-antgo-part="input-count"]');
  for (const disabled of [false, true, false]) {
    await page.locator("#input-toggle-disabled").setChecked(disabled);
    await expect(clear).toHaveClass(/ant-input-clear-icon-hidden/);
    await expect(clear).toHaveCSS("visibility", "hidden");
    await expect(count).toHaveAttribute("data-antgo-count-has-suffix", "true");
    await expect(count).toHaveCSS("margin-inline-end", "4px");
  }
  expect(errors).toEqual([]);
});

test("Showcase Input formats the live numeric tooltip in the browser", async ({ page }) => {
  const healthy = await openComponent(page, "/components/input?example=input-demo-tooltip");
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const stage = page.locator(".demo-stage");
  const field = stage.getByPlaceholder("Input a number");
  await field.hover();
  await field.fill("-1234567.80");
  await expect(page.locator(".ant-tooltip:visible")).toContainText("-1,234,567.80");
  await field.fill("bad");
  await expect(page.locator(".ant-tooltip:visible")).toContainText("Invalid number");
  await expect(field).toBeFocused();
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase Input switches focus target and preserves the draft locally", async ({ page }) => {
  const healthy = await openComponent(page, "/components/input?example=input-demo-focus");
  const stage = page.locator(".demo-stage");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await stage.locator("input:visible").fill("typed");
  await stage.getByRole("switch").click();
  await expect(stage.locator("textarea:visible")).toHaveValue("typed");
  await stage.getByRole("button", { name: "Focus to select all" }).click();
  await expect(stage.locator("textarea:visible")).toBeFocused();
  expect(posts).toEqual([]);
  await healthy();
});
