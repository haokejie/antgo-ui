import { expect, type Page, test } from "../../tools/web/testing";

function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}
async function open(page: Page, query = "") {
  const response = await page.goto(`/components/input?csp=strict&fixtures=1${query}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function invoke(page: Page, id: string) {
  await page.locator(`#${id}`).evaluate((n) => (n as HTMLElement).click());
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}
async function range(page: Page, id = "input-methods") {
  return page.locator(`#${id}`).evaluate((node) => {
    if (!(node instanceof HTMLInputElement)) throw Error("input missing");
    return {
      value: node.value,
      start: node.selectionStart,
      end: node.selectionEnd,
      direction: node.selectionDirection,
      focused: document.activeElement === node,
    };
  });
}

test("public Ref uses the actual affix input and native cursor/select/range/blur methods", async ({
  page,
}) => {
  const errors = health(page);
  await open(page);
  const value = await page.locator("#input-methods").inputValue();
  await invoke(page, "input-focus-all");
  expect(await range(page)).toMatchObject({ start: 0, end: value.length, focused: true });
  await invoke(page, "input-blur");
  expect((await range(page)).focused).toBe(false);
  await invoke(page, "input-selection");
  expect(await range(page)).toMatchObject({
    start: 1,
    end: 3,
    direction: "backward",
    focused: false,
  });
  await invoke(page, "input-focus-start");
  expect(await range(page)).toMatchObject({ start: 0, end: 0, focused: true });
  await invoke(page, "input-focus-end");
  expect(await range(page)).toMatchObject({ start: value.length, end: value.length });
  await invoke(page, "input-blur");
  await invoke(page, "input-select");
  expect(await range(page)).toMatchObject({ start: 0, end: value.length, focused: true });
  expect(errors).toEqual([]);
});

test("PressEnter snapshot and general native event callbacks preserve Enter lock order", async ({
  page,
}) => {
  const errors = health(page),
    requests: { event: string; data: Record<string, unknown> }[] = [];
  page.on("request", (r) => {
    if (["/actions/input-enter", "/actions/input-dom"].includes(new URL(r.url()).pathname))
      requests.push(r.postDataJSON());
  });
  await open(page);
  await page.locator("#input-methods").focus();
  requests.length = 0;
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect
    .poll(() => requests.map((x) => x.event))
    .toEqual(["input.press-enter", "dom.keydown.bubble", "dom.keydown.bubble", "dom.keyup.bubble"]);
  if (!requests[0]) throw Error("Enter snapshot missing");
  expect(requests[0].data.currentTargetID).toBe("input-methods");
  expect((requests[0].data.properties as Record<string, unknown>).key).toEqual({
    kind: "string",
    scalar: "Enter",
  });
  expect((requests[0].data.properties as Record<string, unknown>).defaultPrevented).toEqual({
    kind: "boolean",
    scalar: true,
  });
  await expect(page.locator("#input-enter-report")).not.toHaveValue("按 Enter 查看键盘快照");
  expect(errors).toEqual([]);
});

test("a real HTTP replacement preserves a held Enter lock, latest draft and range", async ({
  page,
}) => {
  const errors = health(page);
  let enter = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/input-enter") enter++;
  });
  await open(page);
  await page.locator("#input-methods").fill("HTTP 😀 draft");
  await page
    .locator("#input-methods")
    .evaluate((n) => (n as HTMLInputElement).setSelectionRange(1, 4, "backward"));
  const before = await range(page),
    old = await page.locator("#input-methods").elementHandle();
  await page.keyboard.down("Enter");
  await expect.poll(() => enter).toBe(1);
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/actions/input-methods-refresh",
  );
  await invoke(page, "input-methods-refresh");
  expect((await response).status()).toBe(200);
  await expect.poll(() => old?.evaluate((n) => n.isConnected)).toBe(false);
  expect(await range(page)).toEqual(before);
  await page.keyboard.down("Enter");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(enter).toBe(1);
  await page.keyboard.up("Enter");
  await page.keyboard.press("Enter");
  await expect.poll(() => enter).toBe(2);
  expect(errors).toEqual([]);
});

test("after-original selection failure restores body focus, target range/scroll and publishes no transient callbacks", async ({
  page,
}) => {
  const errors = health(page),
    requests: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/input-audit-dom") requests.push(r.url());
  });
  await open(page, "&events-audit=bare-ref-cursors-focus-blur");
  await invoke(page, "input-audit-step-1");
  const before = await range(page, "native-input");
  requests.length = 0;
  await page.evaluate(() => {
    const original = HTMLInputElement.prototype.setSelectionRange;
    let once = true;
    HTMLInputElement.prototype.setSelectionRange = function (...args: Parameters<typeof original>) {
      const result = original.apply(this, args);
      if (once && this.id === "native-input" && args[0] === 0 && args[1] === 0) {
        once = false;
        throw Error("Input selection after-original fault");
      }
      return result;
    };
  });
  await invoke(page, "input-audit-step-2");
  await expect.poll(() => errors.join(" ")).toContain("Input selection after-original fault");
  expect(await range(page, "native-input")).toEqual(before);
  expect(requests).toEqual([]);
  await expect(page.locator("#input-audit-signal")).toHaveValue("input-audit-step-1");
  await invoke(page, "input-audit-step-2");
  expect(await range(page, "native-input")).toMatchObject({ focused: true, start: 0, end: 0 });
  expect(errors).toHaveLength(1);
});

test("email cursor exception is reported and rolled back instead of leaving focus or leaking callbacks", async ({
  page,
}) => {
  const errors = health(page),
    requests: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/input-audit-dom") requests.push(r.url());
  });
  await open(page, "&events-audit=bare-ref-cursor-type-email");
  const before = await range(page, "native-input");
  await invoke(page, "input-audit-step-1");
  await expect.poll(() => errors.join(" ")).toContain("selection");
  expect(await range(page, "native-input")).toEqual(before);
  expect(requests).toEqual([]);
  await expect(page.locator("#input-audit-signal")).toHaveValue("none");
});

for (const mutation of [
  "wrong-target",
  "wrong-branch",
  "invalid-cursor",
  "unsafe-offset",
  "unknown-action",
] as const)
  test(`Input command ${mutation} rejects the whole HTTP update before replacement`, async ({
    page,
  }) => {
    const errors = health(page);
    await open(page);
    await page.locator("#input-methods").fill("admission draft");
    const before = await range(page),
      old = await page.locator("#input-methods").elementHandle();
    await page.route("**/actions/input-methods-refresh", async (route) => {
      const response = await route.fetch(),
        reply = await response.json();
      let target = "input-methods",
        data: unknown = { action: "focus" };
      if (mutation === "wrong-target") target = "input-methods-root";
      if (mutation === "wrong-branch")
        data = { action: "blur", focus: { cursor: "all", preventScroll: true } };
      if (mutation === "invalid-cursor")
        data = { action: "focus", focus: { cursor: "invalid", preventScroll: false } };
      if (mutation === "unsafe-offset")
        data = { action: "selection", selection: { start: 9007199254740992, end: 1 } };
      if (mutation === "unknown-action") data = { action: "unknown" };
      reply.operations.push({ type: "input.control", target, data });
      await route.fulfill({ response, json: reply });
    });
    await invoke(page, "input-methods-refresh");
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(await range(page)).toEqual(before);
    expect(await old?.evaluate((n) => n.isConnected)).toBe(true);
  });

test.describe("Input methods touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("dark methods use native focus with a visible selected input", async ({ page }) => {
    const errors = health(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page);
    await expect(page.locator(".docs-site")).toHaveClass(/docs-dark/);
    await page.locator("#input-focus-all").tap();
    const value = await page.locator("#input-methods").inputValue();
    await expect
      .poll(() => range(page))
      .toMatchObject({ focused: true, start: 0, end: value.length });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    expect(errors).toEqual([]);
  });
});

test("late HTTP focus uses the latest UTF16 value and wins over a newly mounted AutoFocus request", async ({
  page,
}) => {
  const errors = health(page);
  let release: () => void = () => {
    throw Error("release unavailable");
  };
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route("**/actions/input-methods-refresh", async (route) => {
    const response = await route.fetch(),
      reply = await response.json();
    reply.fragments[0].html = await page.evaluate((html) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      const source = template.content.querySelector<HTMLElement>('[data-antgo-component="input"]');
      if (!source) throw Error("source Input missing");
      const clone = source.cloneNode(true) as HTMLElement;
      clone.id = "input-methods-auto-root";
      clone.dataset.antgoStateKey = "id-input-methods-auto";
      clone.dataset.antgoSemanticOwner = clone.id;
      const input = clone.querySelector("input");
      if (!input) throw Error("affix input missing");
      input.id = "input-methods-auto";
      input.autofocus = true;
      for (const part of clone.querySelectorAll<HTMLElement>("[data-antgo-semantic-part-owner]"))
        part.dataset.antgoSemanticPartOwner = clone.id;
      template.content.append(clone);
      return template.innerHTML;
    }, reply.fragments[0].html);
    reply.operations.push({
      type: "input.control",
      target: "input-methods",
      data: { action: "focus", focus: { cursor: "end", preventScroll: true } },
    });
    waiting = true;
    await gate;
    await route.fulfill({ response, json: reply });
  });
  await open(page);
  await page.locator("#input-methods-refresh").evaluate((n) => (n as HTMLButtonElement).click());
  await expect.poll(() => waiting).toBe(true);
  const latest = "latest 😀 text while waiting";
  await page.locator("#input-methods").fill(latest);
  release();
  await expect(page.locator("#input-methods-auto")).toBeAttached();
  await expect
    .poll(() => range(page))
    .toMatchObject({ value: latest, start: latest.length, end: latest.length, focused: true });
  await expect(page.locator("#input-methods-auto")).not.toBeFocused();
  expect(errors).toEqual([]);
});

test("a failed local focus transaction restores the held Enter lock as well as both native controls", async ({
  page,
}) => {
  const errors = health(page);
  let enters = 0;
  const pending = new Set<unknown>();
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/actions/input-audit-")) {
      pending.add(r);
      if (r.postDataJSON().event === "input.press-enter") enters++;
    }
  });
  page.on("requestfinished", (r) => pending.delete(r));
  page.on("requestfailed", (r) => pending.delete(r));
  await open(page, "&events-audit=bare-enter-lock-repeat-and-blur");
  await page.evaluate(async () => {
    const source = document.getElementById("input-audit-signal"),
      driver = document.getElementById("input-audit-init"),
      script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!(source instanceof HTMLInputElement) || !driver || !script)
      throw Error("public mount fixture missing");
    const peer = source.cloneNode(true) as HTMLInputElement;
    peer.id = "input-fault-email";
    peer.type = "email";
    peer.dataset.antgoStateKey = "id-input-fault-email";
    peer.dataset.antgoSemanticOwner = peer.id;
    peer.dataset.antgoSemanticPartOwner = peer.id;
    const action = driver.cloneNode(true) as HTMLElement;
    action.id = "input-lock-fault";
    action.dataset.antgoStateKey = "id-input-lock-fault";
    action.dataset.antgoSemanticOwner = action.id;
    // This fault fixture changes a prepared Button's identity. Keep both its
    // live parts and inert icon sources under that same explicit new owner.
    const reownParts = (tree: ParentNode) => {
      for (const part of tree.querySelectorAll<HTMLElement>("[data-antgo-button-part-owner]")) {
        if (part.dataset.antgoButtonPartOwner !== driver.id)
          throw Error("unexpected cloned Button part owner");
        part.dataset.antgoButtonPartOwner = action.id;
      }
    };
    reownParts(action);
    for (const source of action.querySelectorAll<HTMLTemplateElement>(
      "template[data-antgo-button-icon-source]",
    ))
      reownParts(source.content);
    const config = JSON.parse(action.dataset.antgoProps ?? "");
    config.onClick.commands = [
      {
        type: "input.control",
        target: peer.id,
        data: { action: "focus", focus: { cursor: "all", preventScroll: true } },
      },
    ];
    action.dataset.antgoProps = JSON.stringify(config);
    document.body.append(peer, action);
    const runtime = await import(script.src);
    await runtime.mount(peer);
    await runtime.mount(action);
  });
  await page.locator("#native-input").focus();
  await expect.poll(() => pending.size).toBe(0);
  await page.keyboard.down("Enter");
  await expect.poll(() => enters).toBe(1);
  await expect.poll(() => pending.size).toBe(0);
  const before = await range(page, "native-input"),
    peer = await range(page, "input-fault-email");
  await invoke(page, "input-lock-fault");
  await expect.poll(() => errors.join(" ")).toContain("selection");
  expect(await range(page, "native-input")).toEqual(before);
  expect(await range(page, "input-fault-email")).toEqual(peer);
  await page.keyboard.down("Enter");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect.poll(() => pending.size).toBe(0);
  expect(enters).toBe(1);
  await page.keyboard.up("Enter");
  await page.keyboard.press("Enter");
  await expect.poll(() => enters).toBe(2);
  expect(errors).toHaveLength(1);
});
