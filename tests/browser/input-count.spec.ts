import { expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page, query = "") {
  const response = await page.goto(`/components/input?csp=strict&fixtures=1${query}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function errors(page: Page) {
  const result: string[] = [];
  page.on("pageerror", (error) => result.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") result.push(message.text());
  });
  return result;
}
const counter = (page: Page, id: string) =>
  page.locator(`#${id}-root [data-antgo-part="input-count"]`);

test("Count strategies use one live model without converting UTF-16 into code points", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  await expect(counter(page, "input-count-utf16")).toHaveText("17 / 5");
  await expect(counter(page, "input-count-codepoints")).toHaveText("11 / 5");
  await expect(counter(page, "input-count-graphemes")).toHaveText("3 / 5");
  await page.locator("#input-count-codepoints").fill("A😀é");
  await expect(counter(page, "input-count-utf16")).toHaveText("5 / 5");
  await expect(counter(page, "input-count-codepoints")).toHaveText("4 / 5");
  await expect(counter(page, "input-count-graphemes")).toHaveText("3 / 5");
  await page.locator('#input-count-graphemes-root [data-antgo-part="input-clear-icon"]').click();
  for (const id of ["utf16", "codepoints", "graphemes"]) {
    await expect(page.locator(`#input-count-${id}`)).toHaveValue("");
    await expect(counter(page, `input-count-${id}`)).toHaveText("0 / 5");
  }
  expect(health).toEqual([]);
});

test("Count max warns without trimming while explicit exceed formatter clips input only", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  await expect(page.locator("#input-count-clip")).toHaveValue("é👨‍👩‍👧‍👦🇨🇳ABC");
  await expect(counter(page, "input-count-clip")).toHaveText("6 / 5");
  await page.locator("#input-count-warn").fill("ABCDE12345");
  await expect(page.locator("#input-count-warn")).toHaveValue("ABCDE12345");
  await expect(page.locator("#input-count-warn-root")).toHaveAttribute(
    "data-antgo-input-out-of-range",
    "true",
  );
  await page.locator("#input-count-clip").fill("é👨‍👩‍👧‍👦🇨🇳ABCD");
  await expect(page.locator("#input-count-clip")).toHaveValue("é👨‍👩‍👧‍👦🇨🇳AB");
  await expect(counter(page, "input-count-clip")).toHaveText("5 / 5");
  await expect(page.locator("#input-count-report")).toHaveValue("é👨‍👩‍👧‍👦🇨🇳AB");
  expect(health).toEqual([]);
});

test("Count preserves custom inline element identity and updates escaped text and attributes", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  const node = await counter(page, "input-count-warn").locator("strong").elementHandle();
  await page.locator("#input-count-warn").fill('<b title="x">&');
  await expect(counter(page, "input-count-warn")).toHaveText("14 / 5");
  expect(
    await counter(page, "input-count-warn")
      .locator("strong")
      .evaluate((current, old) => current === old, node),
  ).toBe(true);
  await expect(counter(page, "input-count-warn").locator("strong")).toHaveAttribute(
    "title",
    '<b title="x">&',
  );
  await expect(counter(page, "input-count-warn").locator("b")).toHaveCount(0);
  await expect(counter(page, "input-count-legacy-format")).toHaveText("长度 4");
  await page.locator("#input-count-zero").fill("abcdefgh");
  await expect(page.locator("#input-count-zero")).toHaveValue("abcdef");
  await expect(counter(page, "input-count-zero")).toHaveText("6");
  await expect(page.locator("#input-count-zero-root")).toHaveAttribute(
    "data-antgo-input-out-of-range",
    "false",
  );
  expect(health).toEqual([]);
});

test("real HTTP Count replacement retains draft and selection without running exceed on configuration", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  const input = page.locator("#input-count-region-value");
  await input.fill("ABCDE");
  await input.focus();
  await input.evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("input missing");
    node.setSelectionRange(1, 3, "backward");
  });
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/actions/input-count-refresh",
  );
  await page.locator("#input-count-refresh").evaluate((n) => (n as HTMLButtonElement).click());
  expect((await response).status()).toBe(200);
  await expect(counter(page, "input-count-region-value")).toHaveText("5 / 3");
  await expect(input).toHaveValue("ABCDE");
  await expect(input).toBeFocused();
  expect(
    await input.evaluate((n) => {
      const i = n as HTMLInputElement;
      return [i.selectionStart, i.selectionEnd, i.selectionDirection];
    }),
  ).toEqual([1, 3, "backward"]);
  await input.press("ControlOrMeta+ArrowRight");
  expect(await input.evaluate((n) => (n as HTMLInputElement).selectionStart)).toBe(5);
  await input.pressSequentially("Z");
  await expect(input).toHaveValue("ABC");
  expect(health).toEqual([]);
});

test("a changed Count Region preserves the pending IME draft without locking the next edit", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  const editor = page.locator("#input-count-region-value");
  const before = await editor.elementHandle();
  await editor.focus();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrived!: () => void;
  const received = new Promise<void>((resolve) => {
    arrived = resolve;
  });
  await page.route("**/actions/input-count-refresh", async (route) => {
    const response = await route.fetch();
    arrived();
    await pending;
    await route.fulfill({ response });
  });
  try {
    await page.locator("#input-count-refresh").dispatchEvent("click");
    await received;
    await editor.evaluate((element: HTMLInputElement) => {
      element.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      element.value = "候选内容草稿";
      element.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          data: element.value,
          inputType: "insertCompositionText",
          isComposing: true,
        }),
      );
    });
    await expect(counter(page, "input-count-region-value")).toHaveText("6 / 5");
  } finally {
    release();
  }
  await expect(counter(page, "input-count-region-value")).toHaveText("6 / 3");
  expect(await before?.evaluate((element) => element.isConnected)).toBe(false);
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("候选内容草稿");
  // Only the detached input belonged to the old composition. The replacement
  // receives an ordinary keyboard edit, with no intervening compositionend.
  await editor.press("End");
  await editor.pressSequentially("X");
  await expect(editor).toHaveValue("候选内");
  await expect(counter(page, "input-count-region-value")).toHaveText("3 / 3");
  expect(health).toEqual([]);
});

test("composition allows intermediate count then cuts once at composition end", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/input-count-change") {
      const body = r.postDataJSON();
      sent.push(body.data.value);
    }
  });
  await page.locator("#input-count-clip").focus();
  await page.locator("#input-count-clip").evaluate((n) => {
    const i = n as HTMLInputElement;
    i.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    i.value = "ABCDEFG";
    i.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        data: "ABCDEFG",
        isComposing: true,
        inputType: "insertCompositionText",
      }),
    );
  });
  await expect(page.locator("#input-count-clip")).toHaveValue("ABCDEFG");
  await expect(counter(page, "input-count-clip")).toHaveText("7 / 5");
  await page
    .locator("#input-count-clip")
    .evaluate((n) =>
      n.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "ABCDEFG" })),
    );
  await expect(page.locator("#input-count-clip")).toHaveValue("ABCDE");
  await page
    .locator("#input-count-clip")
    .evaluate((n) =>
      n.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "ABCDE" })),
    );
  await expect.poll(() => sent).toEqual(["ABCDEFG", "ABCDE"]);
  expect(health).toEqual([]);
});

test("exceed formatter may grow once and restores the captured native range", async ({ page }) => {
  const health = errors(page);
  await open(page, "&count-audit=dynamic:exceed-grow");
  await page.locator("#count-audit-initial").evaluate((n) => (n as HTMLButtonElement).click());
  await expect(page.locator("#count-audit-signal")).toHaveValue("initial");
  await page.locator("#native-input").click();
  await page.keyboard.insertText("CDE");
  await expect(page.locator("#native-input")).toHaveValue("ABCDE!");
  expect(
    await page.locator("#native-input").evaluate((n) => (n as HTMLInputElement).selectionStart),
  ).toBe(5);
  expect(health).toEqual([]);
});

test("a failing peer count formatter rolls back the shared native edit and can recover", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  const previous = await page.locator("#input-count-utf16").inputValue();
  await page.evaluate(async () => {
    const peer = document.getElementById("input-count-codepoints-root");
    if (!peer) throw Error("peer missing");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script) throw Error("entry missing");
    const api = (await import(script.src)) as {
      destroy: (tree: ParentNode) => void;
      mount: (tree: ParentNode) => Promise<void>;
    };
    api.destroy(peer);
    const config = JSON.parse(peer.dataset.antgoProps ?? "");
    const field = (name: string) => ({
      op: "get",
      args: [{ op: "value" }, { op: "literal", value: name }],
    });
    config.count.formatter = {
      kind: "expression",
      expression: {
        op: "if",
        args: [
          { op: "equal", args: [field("value"), { op: "literal", value: "reject" }] },
          { op: "object", object: { fields: { bad: { op: "literal", value: true } } } },
          field("count"),
        ],
      },
    };
    peer.dataset.antgoProps = JSON.stringify(config);
    await api.mount(peer);
  });
  await page.locator("#input-count-utf16").fill("reject");
  await expect.poll(() => health.length).toBe(1);
  expect(health[0]).toContain("count formatter must return renderable");
  for (const id of ["utf16", "codepoints", "graphemes"])
    await expect(page.locator(`#input-count-${id}`)).toHaveValue(previous);
  await page.locator("#input-count-utf16").fill("valid");
  for (const id of ["utf16", "codepoints", "graphemes"])
    await expect(page.locator(`#input-count-${id}`)).toHaveValue("valid");
  expect(health).toHaveLength(1);
});

test("clear bypasses exceed even with a truthy negative max and a growing formatter", async ({
  page,
}) => {
  const health = errors(page);
  await open(page);
  await page.evaluate(async () => {
    const root = document.getElementById("input-count-warn-root");
    if (!root) throw Error("count root missing");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script) throw Error("entry missing");
    const api = (await import(script.src)) as {
      destroy: (tree: ParentNode) => void;
      mount: (tree: ParentNode) => Promise<void>;
    };
    api.destroy(root);
    const config = JSON.parse(root.dataset.antgoProps ?? "");
    config.count.max = -1;
    config.count.exceedFormatter = {
      op: "concat",
      args: [
        { op: "get", args: [{ op: "value" }, { op: "literal", value: "value" }] },
        { op: "literal", value: "!" },
      ],
    };
    root.dataset.antgoProps = JSON.stringify(config);
    await api.mount(root);
  });
  await page.locator('#input-count-warn-root [data-antgo-part="input-clear-icon"]').click();
  await expect(page.locator("#input-count-warn")).toHaveValue("");
  await expect(counter(page, "input-count-warn")).toHaveText("0 / -1");
  expect(health).toEqual([]);
});

test("Count actions remain usable with a real 390px touch viewport and dark styles", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage(),
      health = errors(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page);
    await expect(page.locator(".docs-site")).toHaveClass(/docs-dark/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.locator("#input-count-clip").tap();
    await page.locator("#input-count-clip").fill("ABCDEZ");
    await expect(page.locator("#input-count-clip")).toHaveValue("ABCDE");
    await page.locator('#input-count-clip-root [data-antgo-part="input-clear-icon"]').tap();
    await expect(page.locator("#input-count-clip")).toHaveValue("");
    await expect(counter(page, "input-count-clip")).toHaveText("0 / 5");
    expect(health).toEqual([]);
  } finally {
    await context.close();
  }
});

for (const mode of ["content", "join", "clones"] as const)
  test(`Count ${mode} budget rejects bulk output before materialization`, async ({ page }) => {
    const health = errors(page);
    await open(page);
    await page.evaluate(async (mode) => {
      const root = document.getElementById("input-count-warn-root");
      if (!root) throw Error("root missing");
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      if (!script) throw Error("entry missing");
      const api = (await import(script.src)) as {
        destroy: (tree: ParentNode) => void;
        mount: (tree: ParentNode) => Promise<void>;
      };
      api.destroy(root);
      const config = JSON.parse(root.dataset.antgoProps ?? "");
      const value = { op: "get", args: [{ op: "value" }, { op: "literal", value: "value" }] };
      config.count.formatter = {
        kind: "expression",
        expression: {
          op: "if",
          args: [
            { op: "equal", args: [value, { op: "literal", value: "burst" }] },
            {
              op: "map",
              args: [
                { op: "split", args: [value, { op: "literal", value: "" }] },
                {
                  op: "literal",
                  value: mode === "clones" ? Array(60000).fill(0) : "x".repeat(600000),
                },
              ],
            },
            { op: "literal", value: "bounded" },
          ],
        },
      };
      if (mode === "join")
        config.count.formatter.expression.args[1] = {
          op: "join",
          args: [config.count.formatter.expression.args[1], { op: "literal", value: "" }],
        };
      root.dataset.antgoProps = JSON.stringify(config);
      await api.mount(root);
    }, mode);
    await page.locator("#input-count-warn").fill("burst");
    await expect.poll(() => health.length).toBe(1);
    const expected = {
      content: "count output limit",
      join: "expr: string size limit",
      clones: "expr: evaluation limit",
    };
    expect(health[0]).toContain(expected[mode]);
    await expect(page.locator("#input-count-warn")).toHaveValue("ABCDE123");
    await expect(counter(page, "input-count-warn")).toHaveText("bounded");
    await page.locator("#input-count-warn").fill("valid");
    await expect(page.locator("#input-count-warn")).toHaveValue("valid");
    expect(health).toHaveLength(1);
  });

test("email exceed commits its value and reports the unsupported native selection effect once", async ({
  page,
}) => {
  const health = errors(page);
  const values: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/input-audit-change")
      values.push(r.postDataJSON().data.value);
  });
  await open(page, "&count-audit=dynamic:exceed-selection-type-email");
  await page.locator("#native-input").fill("12345");
  await expect(page.locator("#native-input")).toHaveValue("123");
  await expect(page.locator('[data-antgo-part="input-count"]')).toHaveText("123|3|3");
  await expect.poll(() => health.length).toBe(1);
  expect(health[0]).toContain("does not support selection");
  await expect.poll(() => values).toEqual(["123"]);
  await expect(page.locator("#native-input")).toHaveCount(1);
});
