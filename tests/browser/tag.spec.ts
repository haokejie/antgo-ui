import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Health = { pageErrors: string[]; consoleErrors: string[] };
type NativePart = {
  target: string;
  tag: string;
  classTokens: string[];
  attributes: Record<string, string | null>;
  computed: Record<string, string>;
};
type NativeCase = {
  id: string;
  input: { provider?: { variant?: string } };
  theme: string;
  viewport: { width: number; height: number };
  parts: NativePart[];
  childTags: string[];
  text: string;
};
type NativeState = {
  theme: string;
  input: { id: string };
  state: "hover" | "active" | "focus";
  part: "root" | "close";
  computed: Record<string, string>;
  focusVisible: boolean;
};
const ownPart = (page: Page, id: string, part: string) =>
  page.locator(
    `#${id} [data-antgo-semantic-part="${part}"][data-antgo-semantic-part-owner="${id}"]`,
  );
const items = (page: Page, id: string) =>
  page.locator(`#${id} [data-antgo-tag-item-owner="${id}"]`);

function health(page: Page): Health {
  const result: Health = { pageErrors: [], consoleErrors: [] };
  page.on("pageerror", (error) => result.pageErrors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, result.consoleErrors);
  });
  return result;
}
async function navigate(page: Page, suffix = "") {
  const response = await page.goto(`/components/tag?csp=strict&fixtures=1${suffix}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function open(page: Page) {
  const log = health(page);
  await navigate(page);
  return log;
}
function healthy(log: Health) {
  expect(log.pageErrors).toEqual([]);
  expect(log.consoleErrors).toEqual([]);
}
async function selection(page: Page, id: string) {
  return items(page, id).evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("aria-checked") === "true"),
  );
}
async function expectSelection(page: Page, id: string, expected: boolean[]) {
  await expect.poll(() => selection(page, id)).toEqual(expected);
}
async function change(page: Page, endpoint: string, action: () => Promise<unknown>) {
  const response = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint && response.request().method() === "POST",
  );
  await action();
  const result = await response;
  expect(result.status()).toBe(200);
  return result.request().postDataJSON() as { event: string; data: unknown };
}
async function revision(page: Page) {
  return Number(await page.locator("#tag-region-target").getAttribute("data-antgo-revision"));
}
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/tag-region");
  await page.locator("#tag-region-editor").fill(mode);
  return response;
}
async function replaceSuccessfully(page: Page, mode: string) {
  const before = await revision(page);
  expect((await replace(page, mode)).status()).toBe(200);
  await expect(page.locator("#tag-region-target")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent })));
}
async function runtime(page: Page, id: string, action: "destroy" | "mount") {
  await page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const root = document.getElementById(id);
      if (!entry || !root) throw Error("missing Tag public runtime root or entry");
      const module = await import(entry.src);
      await module[action](root);
    },
    { id, action },
  );
}
async function fixture(): Promise<{
  cases: NativeCase[];
  stateEvidence: { cases: NativeState[] };
}> {
  return JSON.parse(await readFile(path.resolve(__dirname, "../conformance/tag.json"), "utf8"));
}
function allowedAuditDiagnostic(message: string) {
  return (
    message ===
      '[antgo: Tag] `bordered={false}` is deprecated. Please use `variant="filled"` instead.' ||
    message ===
      '[antgo: Tag] `color="xxx-inverse"` is deprecated. Please use `variant="solid"` instead.'
  );
}

test("Clickable Tag keeps its wave aligned after the close icon", async ({ page }) => {
  const log = await open(page);
  const tag = page.locator("#tag-wave");
  const close = ownPart(page, "tag-wave", "close");
  await expect(close).toBeVisible();
  await tag.click();
  const wave = tag.locator("[data-antgo-wave-default]");
  await expect(wave).toHaveCSS("margin-inline-start", "0px");
  const delta = await wave.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const owner = node.parentElement?.getBoundingClientRect();
    if (!owner) throw Error("Missing wave owner");
    return Math.max(Math.abs(rect.left - owner.left), Math.abs(rect.right - owner.right));
  });
  expect(delta).toBeLessThanOrEqual(1);
  await close.click();
  await expect(tag).toBeHidden();
  healthy(log);
});

test("Tag family SSR exposes native roots, selection roles, close controls and registered content", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const response = await page.goto("/components/tag?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Tag 标签", exact: true })).toHaveCount(1);
  await expect(page.locator("span#tag-close")).toHaveCount(1);
  await expect(ownPart(page, "tag-close", "close")).toHaveAttribute("role", "button");
  await expect(ownPart(page, "tag-close", "close")).toHaveAttribute("aria-label", "关闭");
  await expect(ownPart(page, "tag-close", "close")).toHaveAttribute("tabindex", "0");
  await expect(page.locator("a#tag-link")).toHaveCount(1);
  await expect(page.locator("#tag-link")).toHaveAttribute("href", "#tag-basic-demo");
  await expect(page.locator("#tag-disabled")).not.toHaveAttribute("href");
  await expect(page.locator("#tag-disabled")).toHaveAttribute("aria-disabled", "true");
  await expect(ownPart(page, "tag-disabled", "close")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator("#tag-check-controlled")).toHaveAttribute("role", "checkbox");
  await expect(page.locator("#tag-check-controlled")).toHaveAttribute("aria-checked", "false");
  await expect(items(page, "tag-single-controlled")).toHaveCount(3);
  await expectSelection(page, "tag-single-controlled", [true, false, false]);
  await expectSelection(page, "tag-multiple", [true, false, true]);
  await expect(ownPart(page, "tag-root-close", "close")).toHaveAttribute(
    "data-registered-close",
    "true",
  );
  await expect(ownPart(page, "tag-root-close", "close")).toHaveAttribute(
    "aria-label",
    "移除注册内容",
  );
  await expect(page.locator("[style]")).toHaveCount(0);
  await context.close();
});

test("close retains the same hidden DOM while cancellation is synchronous and stops bubbling @smoke", async ({
  page,
}) => {
  const log = await open(page);
  await page.evaluate(() => {
    const proof: { clicks: { id: string; event: Event }[]; bubbled: string[] } = {
      clicks: [],
      bubbled: [],
    };
    (globalThis as unknown as { tagCloseProof: typeof proof }).tagCloseProof = proof;
    const id = (event: Event) =>
      (event.target as Element).closest('[data-antgo-tag-kind="tag"]')?.id;
    document.addEventListener(
      "click",
      (event) => {
        const owner = id(event);
        if (owner === "tag-close" || owner === "tag-cancel")
          proof.clicks.push({ id: owner, event });
      },
      true,
    );
    document.addEventListener("click", (event) => {
      const owner = id(event);
      if (owner) proof.bubbled.push(owner);
    });
  });
  const previous = await page.locator("#tag-close").elementHandle();
  await ownPart(page, "tag-cancel", "close").click();
  await expect(page.locator("#tag-cancel")).toHaveAttribute("data-antgo-tag-hidden", "false");
  await expect(page.locator("#tag-cancel")).toBeVisible();
  await ownPart(page, "tag-close", "close").click();
  await expect(page.locator("#tag-close")).toHaveAttribute("data-antgo-tag-hidden", "true");
  await expect(page.locator("#tag-close")).toHaveCSS("display", "none");
  expect(await previous?.evaluate((node) => node === document.getElementById("tag-close"))).toBe(
    true,
  );
  expect(
    await page.evaluate(() => {
      const proof = (
        globalThis as unknown as {
          tagCloseProof: { clicks: { id: string; event: Event }[]; bubbled: string[] };
        }
      ).tagCloseProof;
      return {
        clicks: proof.clicks.map(({ id, event }) => ({ id, prevented: event.defaultPrevented })),
        bubbled: proof.bubbled,
      };
    }),
  ).toEqual({
    clicks: [
      { id: "tag-cancel", prevented: true },
      { id: "tag-close", prevented: false },
    ],
    bubbled: [],
  });
  healthy(log);
});

for (const key of ["Enter", "Space"])
  test(`close ${key} prevents the key default and repeated keydown does not close`, async ({
    page,
  }) => {
    const log = await open(page);
    const close = ownPart(page, "tag-close", "close");
    const repeated = await close.evaluate((node, key) => {
      const event = new KeyboardEvent("keydown", {
        key: key === "Space" ? " " : key,
        repeat: true,
        bubbles: true,
        cancelable: true,
      });
      node.dispatchEvent(event);
      return event.defaultPrevented;
    }, key);
    expect(repeated).toBe(true);
    await expect(page.locator("#tag-close")).toHaveAttribute("data-antgo-tag-hidden", "false");
    await close.focus();
    await page.keyboard.press(key);
    await expect(page.locator("#tag-close")).toHaveAttribute("data-antgo-tag-hidden", "true");
    healthy(log);
  });

test("model cancellation, link navigation prevention and disabled close preserve their separate behavior", async ({
  page,
}) => {
  const log = await open(page);
  await ownPart(page, "tag-cancel-when", "close").click();
  await expect(page.locator("#tag-cancel-when")).toHaveAttribute("data-antgo-tag-hidden", "false");
  await page.locator("#tag-cancel-toggle").click();
  await ownPart(page, "tag-cancel-when", "close").click();
  await expect(page.locator("#tag-cancel-when")).toHaveAttribute("data-antgo-tag-hidden", "true");
  const initialURL = page.url();
  await ownPart(page, "tag-link", "close").click();
  await expect(page.locator("#tag-link")).toHaveAttribute("data-antgo-tag-hidden", "true");
  expect(page.url()).toBe(initialURL);
  await page.evaluate(() => {
    (globalThis as unknown as { tagDisabledBubble: number }).tagDisabledBubble = 0;
    document.addEventListener("click", (event) => {
      if ((event.target as Element).closest("#tag-disabled"))
        (globalThis as unknown as { tagDisabledBubble: number }).tagDisabledBubble++;
    });
  });
  const close = ownPart(page, "tag-disabled", "close");
  await close.scrollIntoViewIfNeeded();
  const box = await close.boundingBox();
  if (!box) throw Error("disabled close has no physical hit target");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#tag-disabled")).toHaveAttribute("data-antgo-tag-hidden", "false");
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { tagDisabledBubble: number }).tagDisabledBubble,
    ),
  ).toBe(1);
  healthy(log);
});

test("static Checkable remains absolutely controlled and Space alone proposes a new bool", async ({
  page,
}) => {
  const log = await open(page);
  const posted: unknown[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/tag-checkable")
      posted.push(request.postDataJSON().data);
  });
  const root = page.locator("#tag-check-controlled");
  for (let index = 0; index < 2; index++) {
    expect((await change(page, "/actions/tag-checkable", () => root.click())).data).toBe(true);
    await expect(root).toHaveAttribute("aria-checked", "false");
  }
  await root.focus();
  await root.press("Enter");
  const repeated = await root.evaluate((node) => {
    const event = new KeyboardEvent("keydown", {
      key: " ",
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    node.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(repeated).toBe(true);
  expect(posted).toEqual([true, true]);
  expect((await change(page, "/actions/tag-checkable", () => root.press("Space"))).data).toBe(true);
  await expect(page.locator("#tag-events-reply")).toHaveValue("true");
  await expect(root).toHaveAttribute("aria-checked", "false");
  expect(posted).toEqual([true, true, true]);
  healthy(log);
});

test("bound Checkable writes its model and respects an earlier prevented keydown", async ({
  page,
}) => {
  const log = await open(page);
  const root = page.locator("#tag-check-bound");
  await root.click();
  await expect(root).toHaveAttribute("aria-checked", "true");
  await root.evaluate((node) => {
    node.addEventListener("keydown", (event) => event.preventDefault(), {
      capture: true,
      once: true,
    });
  });
  await root.press("Space");
  await expect(root).toHaveAttribute("aria-checked", "true");
  await root.press("Space");
  await expect(root).toHaveAttribute("aria-checked", "false");
  healthy(log);
});

test("controlled single Group proposes the scalar or null without changing its selected item", async ({
  page,
}) => {
  const log = await open(page);
  const group = items(page, "tag-single-controlled");
  expect((await change(page, "/actions/tag-single", () => group.nth(1).click())).data).toBe("beta");
  await expect(page.locator("#tag-events-reply")).toHaveValue('"beta"');
  await expectSelection(page, "tag-single-controlled", [true, false, false]);
  expect((await change(page, "/actions/tag-single", () => group.nth(0).press("Space"))).data).toBe(
    null,
  );
  await expect(page.locator("#tag-events-reply")).toHaveValue("null");
  await expectSelection(page, "tag-single-controlled", [true, false, false]);
  healthy(log);
});

test("bound single Group toggles nil and preserves Space versus Enter activation", async ({
  page,
}) => {
  const log = await open(page);
  const beta = items(page, "tag-single-bound").nth(1);
  await expectSelection(page, "tag-single-bound", [false, false, false]);
  await beta.click();
  await expectSelection(page, "tag-single-bound", [false, true, false]);
  await beta.press("Enter");
  await expectSelection(page, "tag-single-bound", [false, true, false]);
  await beta.press("Space");
  await expectSelection(page, "tag-single-bound", [false, false, false]);
  healthy(log);
});

test("uncontrolled multiple Group preserves unknown values, duplicates and click order in Go payloads", async ({
  page,
}) => {
  const log = await open(page);
  const group = items(page, "tag-multiple");
  expect((await change(page, "/actions/tag-multiple", () => group.nth(1).click())).data).toEqual([
    "unknown",
    "gamma",
    "alpha",
    "alpha",
    "beta",
  ]);
  await expectSelection(page, "tag-multiple", [true, true, true]);
  expect((await change(page, "/actions/tag-multiple", () => group.nth(0).click())).data).toEqual([
    "unknown",
    "gamma",
    "beta",
  ]);
  await expect(page.locator("#tag-events-reply")).toHaveValue('["unknown","gamma","beta"]');
  await expectSelection(page, "tag-multiple", [false, true, true]);
  healthy(log);
});

test("mixed value Group retains distinct numeric and string identities", async ({ page }) => {
  const log = await open(page);
  const group = items(page, "tag-mixed");
  await group.nth(0).click();
  await expectSelection(page, "tag-mixed", [true, false]);
  await group.nth(1).press("Space");
  await expectSelection(page, "tag-mixed", [true, true]);
  await group.nth(0).click();
  await expectSelection(page, "tag-mixed", [false, true]);
  healthy(log);
});

test("Form owns nullable, array and bool Tag controls and resets all three to their initial values", async ({
  page,
}) => {
  const log = await open(page);
  await expectSelection(page, "tag-form-single", [false, false, false]);
  await expectSelection(page, "tag-form-multi", [false, false, false]);
  await expect(page.locator("#tag-form-check")).toHaveAttribute("aria-checked", "false");
  await page.locator("#tag-form-submit").click();
  await expect(page.getByText("请选择一个标签", { exact: true })).toBeVisible();
  await items(page, "tag-form-single").nth(1).click();
  await items(page, "tag-form-multi").nth(2).click();
  await page.locator("#tag-form-check").click();
  await expectSelection(page, "tag-form-single", [false, true, false]);
  await expectSelection(page, "tag-form-multi", [false, false, true]);
  await expect(page.locator("#tag-form-check")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("请选择一个标签", { exact: true })).not.toBeVisible();
  await page.locator("#tag-form-reset").click();
  await expectSelection(page, "tag-form-single", [false, false, false]);
  await expectSelection(page, "tag-form-multi", [false, false, false]);
  await expect(page.locator("#tag-form-check")).toHaveAttribute("aria-checked", "false");
  healthy(log);
});

test("same-key Region preserves Tag visibility, uncontrolled selection and draft while Reset clears them", async ({
  page,
}) => {
  const log = await open(page);
  await ownPart(page, "tag-region-kept", "close").click();
  await items(page, "tag-region-group").nth(1).click();
  await page.locator("#tag-region-input").fill("同 key 草稿");
  await replaceSuccessfully(page, "same");
  await expect(page.locator("#tag-region-kept")).toHaveAttribute("data-antgo-tag-hidden", "true");
  await expectSelection(page, "tag-region-group", [true, true, false]);
  await expect(page.locator("#tag-region-input")).toHaveValue("同 key 草稿");
  await replaceSuccessfully(page, "reset");
  await expect(page.locator("#tag-region-kept")).toHaveAttribute("data-antgo-tag-hidden", "false");
  await expectSelection(page, "tag-region-group", [true, false, false]);
  await expect(page.locator("#tag-region-input")).toHaveValue("区域草稿");
  await ownPart(page, "tag-region-kept", "close").click();
  await replaceSuccessfully(page, "empty");
  await expect(page.locator("#tag-region-kept")).toHaveCount(0);
  await replaceSuccessfully(page, "same");
  await expect(page.locator("#tag-region-kept")).toHaveAttribute("data-antgo-tag-hidden", "false");
  await expectSelection(page, "tag-region-group", [true, false, false]);
  await expect(page.locator("#tag-region-input")).toHaveValue("区域草稿");
  healthy(log);
});

for (const mode of ["bad", "late"])
  test(`server ${mode} Region rejects atomically and a subsequent update retains the old state`, async ({
    page,
  }) => {
    const log = await open(page);
    await ownPart(page, "tag-region-kept", "close").click();
    await items(page, "tag-region-group").nth(1).click();
    await page.locator("#tag-region-input").fill("失败前的草稿");
    const previous = await page.locator("#tag-region-kept").elementHandle();
    const css = await styles(page);
    const before = await revision(page);
    expect((await replace(page, mode)).status()).toBe(500);
    await expect.poll(() => log.consoleErrors.length).toBeGreaterThan(0);
    expect(
      await previous?.evaluate((node) => node === document.getElementById("tag-region-kept")),
    ).toBe(true);
    expect(await revision(page)).toBe(before);
    await expectSelection(page, "tag-region-group", [true, true, false]);
    await expect(page.locator("#tag-region-kept")).toHaveAttribute("data-antgo-tag-hidden", "true");
    await expect(page.locator("#tag-region-input")).toHaveValue("失败前的草稿");
    await expect(page.locator("#tag-region-editor")).toBeFocused();
    expect(await styles(page)).toEqual(css);
    await replaceSuccessfully(page, "same");
    await expectSelection(page, "tag-region-group", [true, true, false]);
    await expect(page.locator("#tag-region-input")).toHaveValue("失败前的草稿");
    expect(log.pageErrors).toEqual([]);
  });

for (const fault of ["listener", "style"] as const)
  test(`Region ${fault} after-original failure restores ownership, CSS order, state and a usable retry`, async ({
    page,
  }) => {
    const log = await open(page);
    const ownedStyle = page.locator('head style[data-antgo-component-style="tag-region-kept"]');
    const close = ownPart(page, "tag-region-kept", "close");
    // Only a non-empty semantic declaration creates a per-instance stylesheet.
    await expect(ownedStyle).toHaveCount(1);
    await expect(close).toHaveCSS("font-size", "12px");
    await close.click();
    await items(page, "tag-region-group").nth(1).click();
    await page.locator("#tag-region-input").fill("回滚后的草稿");
    const previous = await page.locator("#tag-region-kept").elementHandle();
    const css = await styles(page);
    const before = await revision(page);
    await page.evaluate((fault) => {
      const previous = document.getElementById("tag-region-kept");
      if (fault === "listener") {
        const original = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function (type, listener, options) {
          original.call(this, type, listener, options);
          if (
            this instanceof HTMLElement &&
            this.id === "tag-region-kept" &&
            this !== previous &&
            type === "click"
          ) {
            EventTarget.prototype.addEventListener = original;
            throw Error("tag listener after-original fault");
          }
        };
      } else {
        const original = Element.prototype.append;
        Element.prototype.append = function (...nodes: (Node | string)[]) {
          original.apply(this, nodes);
          if (
            nodes.some(
              (node) =>
                node instanceof HTMLStyleElement &&
                node.dataset.antgoComponentStyle === "tag-region-kept",
            )
          ) {
            Element.prototype.append = original;
            throw Error("tag style after-original fault");
          }
        };
      }
    }, fault);
    expect((await replace(page, "same")).status()).toBe(200);
    await expect
      .poll(() =>
        log.consoleErrors.some((message) => message.includes(`tag ${fault} after-original fault`)),
      )
      .toBe(true);
    expect(
      await previous?.evaluate((node) => node === document.getElementById("tag-region-kept")),
    ).toBe(true);
    expect(await revision(page)).toBe(before);
    await expect(page.locator("#tag-region-kept")).toHaveAttribute("data-antgo-tag-hidden", "true");
    await expectSelection(page, "tag-region-group", [true, true, false]);
    await expect(page.locator("#tag-region-input")).toHaveValue("回滚后的草稿");
    await expect(page.locator("#tag-region-editor")).toBeFocused();
    expect(await styles(page)).toEqual(css);
    await replaceSuccessfully(page, "retry");
    await expect(ownedStyle).toHaveCount(1);
    await expect(close).toHaveCSS("font-size", "12px");
    await expectSelection(page, "tag-region-group", [true, true, false]);
    await items(page, "tag-region-group").nth(1).click();
    await expectSelection(page, "tag-region-group", [true, false, false]);
    await expect(page.locator("#tag-region-input")).toHaveValue("回滚后的草稿");
    expect(log.pageErrors).toEqual([]);
  });

test("public destroy and repeated mount release Group registrations and install one active handler", async ({
  page,
}) => {
  const log = await open(page);
  const initialStyles = await styles(page);
  await change(page, "/actions/tag-multiple", () => items(page, "tag-multiple").nth(1).click());
  await expectSelection(page, "tag-multiple", [true, true, true]);
  await runtime(page, "tag-multiple", "destroy");
  for (const id of await items(page, "tag-multiple").evaluateAll((nodes) => nodes.map((n) => n.id)))
    await expect(page.locator(`style[data-antgo-component-style="${id}"]`)).toHaveCount(0);
  await runtime(page, "tag-multiple", "mount");
  await runtime(page, "tag-multiple", "mount");
  await expectSelection(page, "tag-multiple", [true, false, true]);
  expect((await styles(page)).sort((a, b) => a.id.localeCompare(b.id))).toEqual(
    initialStyles.sort((a, b) => a.id.localeCompare(b.id)),
  );
  const posted: unknown[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/tag-multiple")
      posted.push(request.postDataJSON().data);
  });
  await change(page, "/actions/tag-multiple", () => items(page, "tag-multiple").nth(1).click());
  await expectSelection(page, "tag-multiple", [true, true, true]);
  expect(posted).toEqual([["unknown", "gamma", "alpha", "alpha", "beta"]]);
  healthy(log);
});

for (const fault of ["checkable", "count", "codec"] as const)
  test(`invalid ${fault} descriptor rejects public mount before CSS or Group registration and can recover`, async ({
    page,
  }) => {
    const log = await open(page);
    const result = await page.evaluate(async (fault) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const id = fault === "checkable" ? "tag-check-controlled" : "tag-single-bound";
      const root = document.getElementById(id);
      if (!entry || !root) throw Error("missing invalid Tag probe root");
      const module = await import(entry.src);
      await module.destroy(root);
      const original = root.dataset.antgoProps ?? "";
      const descriptor = JSON.parse(original);
      if (fault === "checkable") descriptor.controlled = false;
      else if (fault === "count") descriptor.options.pop();
      else descriptor.item = { kind: "boolean" };
      root.dataset.antgoProps = JSON.stringify(descriptor);
      const styles = () =>
        [...document.querySelectorAll("head style")].map((node) => ({
          id: node.id,
          text: node.textContent,
        }));
      const before = styles();
      let message = "";
      try {
        await module.mount(root);
      } catch (error) {
        message = String(error);
      }
      const after = styles();
      root.dataset.antgoProps = original;
      await module.mount(root);
      await module.mount(root);
      return { message, before, after };
    }, fault);
    const expected = {
      checkable: "tag: invalid checkable state",
      count: "tag: Group item count mismatch",
      codec: "tag: invalid Group item codec",
    };
    expect(result.message).toContain(expected[fault]);
    expect(result.after).toEqual(result.before);
    if (fault === "checkable") {
      expect(
        (
          await change(page, "/actions/tag-checkable", () =>
            page.locator("#tag-check-controlled").click(),
          )
        ).data,
      ).toBe(true);
      await expect(page.locator("#tag-check-controlled")).toHaveAttribute("aria-checked", "false");
    } else {
      await items(page, "tag-single-bound").nth(1).click();
      await expectSelection(page, "tag-single-bound", [false, true, false]);
    }
    healthy(log);
  });

test("theme changes preserve Tag and Group identity and selected state while changing native metrics", async ({
  page,
}) => {
  const log = await open(page);
  const previous = await page.locator("#tag-themed").elementHandle();
  await items(page, "tag-theme-group").nth(1).click();
  for (const [theme, font, line, background] of [
    ["dark", "12px", "20px", "rgb(17, 26, 44)"],
    ["compact", "10px", "18px", "rgb(230, 244, 255)"],
    ["default", "12px", "20px", "rgb(230, 244, 255)"],
  ]) {
    await page.locator(`#tag-theme-${theme}`).click();
    await expect(page.locator("#tag-themed")).toHaveCSS("font-size", font as string);
    await expect(page.locator("#tag-themed")).toHaveCSS("line-height", line as string);
    await expect(page.locator("#tag-themed")).toHaveCSS("background-color", background as string);
    await expectSelection(page, "tag-theme-group", [true, true, false]);
  }
  expect(await previous?.evaluate((node) => node === document.getElementById("tag-themed"))).toBe(
    true,
  );
  healthy(log);
});

test("real touch activates Tag controls and theme buttons without inline styles or page overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const log = await open(page);
  await page.locator("#tag-check-bound").tap();
  await expect(page.locator("#tag-check-bound")).toHaveAttribute("aria-checked", "true");
  await items(page, "tag-mixed").nth(1).tap();
  await expectSelection(page, "tag-mixed", [false, true]);
  await ownPart(page, "tag-close", "close").tap();
  await expect(page.locator("#tag-close")).toHaveAttribute("data-antgo-tag-hidden", "true");
  await page.locator("#tag-theme-dark").tap();
  await expect(page.locator("#tag-themed")).toHaveCSS("background-color", "rgb(17, 26, 44)");
  await page.locator("#tag-theme-compact").tap();
  await expect(page.locator("#tag-themed")).toHaveCSS("font-size", "10px");
  const result = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    inline: document.querySelectorAll("[style]").length,
    styles: [
      ...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]"),
    ].every(
      (node) =>
        node.nonce === document.getElementById("antgo-config")?.nonce && node.sheet !== null,
    ),
  }));
  expect(result).toEqual({ width: 390, scroll: 390, inline: 0, styles: true });
  healthy(log);
  await context.close();
});

// Font serialization and focus outlines depend on the browser. Keep the
// fixture's DOM, attributes, targets and property lists, measuring CSS in
// native React for engines other than the fixture's original Chromium.
async function tagReference(page: Page) {
  const bundle = await build({
    stdin: {
      contents: `
        import {createElement as h} from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {ConfigProvider, Tag, theme} from 'antd';
        const host=document.getElementById("oracle");
        let tree;
        window.renderTag=({input,theme:mode})=>{
          if(tree)tree.unmount();
          tree=createRoot(host);
          const props={...input.props,id:'native-'+input.id};
          if(input.icon)props.icon=h('svg',{'data-native-icon':'true',width:16,height:16,viewBox:'0 0 16 16'},h('path',{d:'M1 1h14v14H1z'}));
          let node;
          if(input.kind==='group')node=h(Tag.CheckableTagGroup,props);
          else if(input.kind==='checkable')node=h(Tag.CheckableTag,props,'Tag');
          else node=h(Tag,props,input.children??'Tag');
          if(input.innerProvider)node=h(ConfigProvider,input.innerProvider,node);
          if(input.provider)node=h(ConfigProvider,input.provider,node);
          const settings={algorithm:theme[mode+'Algorithm'],cssVar:{key:'native-tag'}};
          flushSync(()=>tree.render(h(ConfigProvider,{theme:settings},node)));
        };
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = bundle.outputFiles[0];
  if (!file) throw Error("missing Tag React oracle");
  const oracle = await page.context().newPage();
  await oracle.setViewportSize({ width: 1000, height: 800 });
  await oracle.setContent(
    '<!doctype html><html lang="zh-CN"><div id="oracle" style="width:600px;font-family:&quot;Courier New&quot;;font-size:27px;line-height:2;color:rgb(1,2,3);box-sizing:content-box"></div></html>',
  );
  await oracle.addScriptTag({ content: file.text });
  return oracle;
}
type TagReference = { renderTag: (row: NativeCase | NativeState) => void };
async function nativeTagParts(page: Page, cases: NativeCase[]) {
  const oracle = await tagReference(page);
  try {
    return await oracle.evaluate(
      (rows) =>
        rows.map((row) => {
          (window as unknown as TagReference).renderTag(row);
          const root = document.querySelector("#oracle > *");
          if (!root) throw Error("missing React Tag");
          return row.parts.map((part) => {
            let node: Element | null = root;
            const target = part.target;
            if (target.startsWith("item-")) node = root.children.item(Number(target.slice(5)));
            else if (target === "icon") node = root.querySelector("[data-native-icon]");
            else if (target === "close") node = root.querySelector(".ant-tag-close-icon");
            else if (target === "content") node = root.querySelector(".native-content-slot");
            else if (target !== "root") throw Error(`unexpected Tag target ${target}`);
            if (!node) throw Error(`missing React Tag ${target}`);
            const css = getComputedStyle(node);
            return {
              ...part,
              classTokens: row.input.provider?.variant
                ? [...node.classList].filter((name) => name !== "css-13xtzji")
                : part.classTokens,
              computed: Object.fromEntries(
                Object.keys(part.computed).map((k) => [k, css.getPropertyValue(k)]),
              ),
            };
          });
        }),
      cases,
    );
  } finally {
    await oracle.close();
  }
}

for (const theme of ["default", "dark", "compact"])
  test(`all independent native ${theme} Tag vectors preserve computed styles, classes and ARIA`, async ({
    page,
    browserName,
  }) => {
    test.setTimeout(180_000);
    const log = health(page);
    const data = await fixture();
    const cases = data.cases.filter((row) => row.theme === theme);
    expect(cases).toHaveLength(122);
    // The historical global-variant case predates Tag inheriting ConfigProvider.variant.
    // Use the pinned package for that case in both engines, including its class list.
    const live = cases.filter((row) => browserName === "firefox" || row.input.provider?.variant);
    const parts = await nativeTagParts(page, live);
    const current = new Map(live.map((row, index) => [row, parts[index]]));
    for (const row of cases) {
      await page.setViewportSize(row.viewport);
      await navigate(page, `&audit=${encodeURIComponent(row.id)}`);
      await page.mouse.move(0, 0);
      const actual = await page.locator("#tag-audit-root").evaluate((root, row) => {
        const part = (target: string): Element => {
          if (target === "root") return root;
          if (target.startsWith("item-")) {
            const index = target.slice(5);
            const item = root.querySelector(
              `[data-antgo-tag-item-owner="${root.id}"][data-antgo-tag-item-index="${index}"]`,
            );
            if (item) return item;
          } else {
            const node = root.querySelector(
              `[data-antgo-semantic-part="${target}"][data-antgo-semantic-part-owner="${root.id}"]`,
            );
            if (node) return node;
          }
          throw Error(`missing native Tag part ${target}`);
        };
        return {
          parts: row.parts.map((expected) => {
            const node = part(expected.target);
            const css = getComputedStyle(node);
            return {
              target: expected.target,
              tag: node.tagName.toLowerCase(),
              classTokens: [...node.classList].sort(),
              attributes: Object.fromEntries(
                Object.keys(expected.attributes).map((name) => [name, node.getAttribute(name)]),
              ),
              computed: Object.fromEntries(
                Object.keys(expected.computed).map((name) => [name, css.getPropertyValue(name)]),
              ),
            };
          }),
          childTags: [...root.children].map((node) => node.tagName.toLowerCase()),
          text: root.textContent,
        };
      }, row);
      expect(actual, row.id).toEqual({
        parts: (current.get(row) ?? row.parts).map((part) => {
          if (part.target === "root" || part.target.startsWith("item-"))
            return { ...part, classTokens: [...part.classTokens, "css-13xtzji"].sort() };
          return part;
        }),
        childTags: row.childTags,
        text: row.text,
      });
    }
    expect(log.pageErrors).toEqual([]);
    expect(log.consoleErrors.filter((message) => !allowedAuditDiagnostic(message))).toEqual([]);
  });

async function triggerTagState(page: Page, target: ReturnType<typeof ownPart>, row: NativeState) {
  await page.mouse.move(0, 0);
  if (row.state === "focus") {
    // Tab from the preceding position so Firefox uses keyboard modality even
    // when the preceding case finished with a mouse click.
    const anchor = await target.evaluateHandle((node) => {
      const anchor = document.createElement("button");
      anchor.type = "button";
      node.before(anchor);
      anchor.focus();
      return anchor;
    });
    try {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
    } finally {
      await anchor.evaluate((node) => node.remove());
      await anchor.dispose();
    }
  } else {
    await target.hover({ force: true });
    if (row.state === "active") await page.mouse.down();
  }
  // Read the end of the actual CSS transitions; an initial grey frame can
  // otherwise pass before a wrong hover color finishes transitioning.
  await target.evaluate(async (node) => {
    getComputedStyle(node).getPropertyValue("color");
    const transitions = node
      .getAnimations({ subtree: true })
      .filter((animation) => animation instanceof CSSTransition);
    await Promise.all(transitions.map((animation) => animation.finished));
  });
}
async function nativeTagStates(page: Page, rows: NativeState[]) {
  const oracle = await tagReference(page);
  try {
    const result: Record<string, string>[] = [];
    for (const row of rows) {
      await oracle.evaluate((row) => (window as unknown as TagReference).renderTag(row), row);
      const target = oracle.locator(
        row.part === "close" ? "#oracle .ant-tag-close-icon" : "#oracle > .ant-tag",
      );
      await triggerTagState(oracle, target, row);
      result.push(
        await target.evaluate((node, names) => {
          const css = getComputedStyle(node);
          return Object.fromEntries(names.map((k) => [k, css.getPropertyValue(k)]));
        }, Object.keys(row.computed)),
      );
      expect(await target.evaluate((node) => node.matches(":focus-visible"))).toBe(
        row.focusVisible,
      );
      if (row.state === "active") await oracle.mouse.up();
    }
    return result;
  } finally {
    await oracle.close();
  }
}
test("real hover, pressed pointer and keyboard focus match the 36 independently qualified native states", async ({
  page,
  browserName,
}) => {
  test.setTimeout(90_000);
  const log = health(page);
  const data = await fixture();
  expect(data.stateEvidence.cases).toHaveLength(36);
  const styles =
    browserName === "firefox"
      ? await nativeTagStates(page, data.stateEvidence.cases)
      : data.stateEvidence.cases.map((row) => row.computed);
  for (const [index, row] of data.stateEvidence.cases.entries()) {
    await navigate(page, `&audit=${row.theme}-${row.input.id}`);
    const root = page.locator("#tag-audit-root");
    let target = root;
    if (row.part === "close") target = ownPart(page, "tag-audit-root", "close");
    await triggerTagState(page, target, row);
    await expect
      .poll(
        () =>
          target.evaluate((node, properties) => {
            const css = getComputedStyle(node);
            return Object.fromEntries(properties.map((name) => [name, css.getPropertyValue(name)]));
          }, Object.keys(row.computed)),
        { message: `${row.theme}/${row.input.id}/${row.state}` },
      )
      .toEqual(styles[index]);
    expect(await target.evaluate((node) => node.matches(":focus-visible"))).toBe(row.focusVisible);
    if (row.state === "active") await page.mouse.up();
  }
  healthy(log);
});

test("Showcase Tag animates only removed and newly added labels", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tag?example=tag-demo-animation");
  const sample = page.locator("#tag-demo-animation .demo-stage");
  const tags = sample.locator(".demo-tag-animated");
  await expect(tags).toHaveText(["Tag 1", "Tag 2", "Tag 3"]);
  const motion = await sample.evaluateHandle((root) => {
    const state = { entered: [] as string[], left: "" };
    new MutationObserver(() => {
      const leaving = root.querySelector(".demo-tag-leaving");
      if (leaving?.getAnimations().length) state.left = leaving.textContent ?? "";
    }).observe(root, { childList: true, subtree: true });
    root.addEventListener("animationstart", (event) => {
      if (
        event instanceof AnimationEvent &&
        event.animationName === "demo-tag-entrance" &&
        event.target instanceof Element
      )
        state.entered.push(event.target.textContent ?? "");
    });
    return state;
  });
  await tags.first().locator(".ant-tag-close-icon").click();
  await expect(tags).toHaveText(["Tag 2", "Tag 3"]);
  await expect.poll(() => motion.evaluate((state) => state.left)).toBe("Tag 1");
  await expect(sample.locator(".demo-tag-leaving")).toHaveCount(0);
  const input = sample.locator("input");
  await input.fill("Learn Go");
  await input.press("Enter");
  await expect(tags).toHaveText(["Tag 2", "Tag 3", "Learn Go"]);
  await expect.poll(() => motion.jsonValue()).toEqual({ entered: ["Learn Go"], left: "Tag 1" });
  await healthy();
});
