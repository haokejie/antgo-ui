import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

const node = (page: Page, id: string) => page.locator(`#${id}`);
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    recordConsoleError(m, errors);
  });
  const r = await page.goto("/components/avatar?csp=strict&fixtures=1");
  expect(r?.status()).toBe(200);
  expect(r?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
// Firefox can commit fill() via IME. The portal ignores Escape for 200 ms
// after compositionend, including keystrokes sent to a different control.
async function fillBeforeEscape(page: Page, id: string, value: string) {
  const input = node(page, id);
  const ime = await input.evaluateHandle((element) => {
    const ime = { end: 0 };
    element.addEventListener(
      "compositionend",
      () => {
        ime.end = Date.now();
      },
      { once: true },
    );
    return ime;
  });
  try {
    await input.fill(value);
    await page.waitForFunction((ime) => Date.now() - ime.end >= 200, ime);
  } finally {
    await ime.dispose();
  }
}
async function region(page: Page, mode: string, status = 200) {
  const owner = node(page, "avatar-region-target"),
    rev = Number(await owner.getAttribute("data-antgo-revision"));
  const r = page.waitForResponse("**/actions/avatar-region");
  await fillBeforeEscape(page, "avatar-region-editor", mode);
  expect((await r).status()).toBe(status);
  await expect(owner).toHaveAttribute(
    "data-antgo-revision",
    String(rev + (status === 200 ? 1 : 0)),
  );
}
const scale = (page: Page) =>
  node(page, "avatar-region-kept")
    .locator(":scope > [data-antgo-avatar-letter]")
    .evaluate((n) => getComputedStyle(n).transform);
test("Avatar native fallback, controlled source/text and explicit return-false policy @smoke", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(node(page, "avatar-image-fallback")).toHaveAttribute(
    "data-antgo-avatar-mode",
    "letter",
  );
  await expect(node(page, "avatar-image-icon-fallback")).toHaveAttribute(
    "data-antgo-avatar-mode",
    "icon",
  );
  await node(page, "avatar-text-editor").fill("Long member name");
  await expect(node(page, "avatar-bound-text")).toHaveText("Long member name");
  await expect
    .poll(() =>
      node(page, "avatar-bound-text")
        .locator("span")
        .evaluate((n) => getComputedStyle(n).transform),
    )
    .not.toBe("matrix(1, 0, 0, 1, 0, 0)");
  await node(page, "avatar-toggle-preserve").click();
  await node(page, "avatar-src-editor").fill("data:image/png;base64,AA==");
  await expect(node(page, "avatar-bound-image").locator("img")).toHaveJSProperty("complete", true);
  await expect(node(page, "avatar-bound-image")).toHaveAttribute("data-antgo-avatar-mode", "image");
  await node(page, "avatar-src-editor").fill("");
  await node(page, "avatar-toggle-preserve").click();
  await node(page, "avatar-src-editor").fill("data:image/png;base64,AQ==");
  await expect(node(page, "avatar-bound-image")).toHaveAttribute(
    "data-antgo-avatar-mode",
    "letter",
  );
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("Avatar Group uses one native overflow span and destroys/retains managed content", async ({
  page,
}) => {
  const errors = await open(page);
  const trigger = node(page, "avatar-overflow-trigger");
  await expect(trigger).toHaveAttribute("data-antgo-component", "avatar");
  expect(await trigger.evaluate((n) => n.tagName)).toBe("SPAN");
  await trigger.click();
  await expect(node(page, "avatar-overflow-content")).toBeVisible();
  await expect(
    node(page, "avatar-overflow-content").locator('[data-antgo-component="avatar"]'),
  ).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(node(page, "avatar-overflow-content")).toHaveCount(0);
  for (const kind of ["destroy", "retain"]) {
    await node(page, `avatar-${kind}-popover-trigger`).click();
    const input = node(page, `avatar-${kind}-input`);
    await fillBeforeEscape(page, `avatar-${kind}-input`, "草稿已更改");
    await page.keyboard.press("Escape");
    await expect(node(page, `avatar-${kind}-popover-content`)).toBeHidden();
    await node(page, `avatar-${kind}-popover-trigger`).click();
    await expect(input).toHaveValue(kind === "retain" ? "草稿已更改" : "初始草稿");
    await page.keyboard.press("Escape");
  }
  expect(errors).toEqual([]);
});
test("Avatar Region preserves native scale dependencies and nested Group context", async ({
  page,
}) => {
  const errors = await open(page);
  await expect.poll(() => scale(page)).not.toBe("matrix(1, 0, 0, 1, 0, 0)");
  const old = await scale(page);
  await region(page, "large");
  expect(await scale(page)).toBe(old);
  await page.setViewportSize({ width: 1390, height: 1000 });
  expect(await scale(page)).toBe(old);
  await region(page, "gap");
  expect(await scale(page)).not.toBe(old);
  const gap = await scale(page);
  await region(page, "oversized-gap");
  expect(await scale(page)).toBe(gap);
  await region(page, "short");
  await expect(node(page, "avatar-region-kept")).toHaveText("AB");
  await expect(node(page, "avatar-context-child")).toHaveCSS("width", "40px");
  await expect(node(page, "avatar-context-child")).toHaveClass(/ant-avatar-square/);
  await region(page, "same");
  await region(page, "null-src");
  expect(await scale(page)).toBe("matrix(1, 0, 0, 1, 0, 0)");
  await region(page, "empty");
  await expect(node(page, "avatar-region-kept")).toHaveCount(0);
  await region(page, "same");
  await expect(node(page, "avatar-region-kept")).toBeVisible();
  expect(errors).toEqual([]);
});
for (const mode of ["bad", "late"] as const)
  test(`Avatar ${mode} Region failure keeps exact DOM/style ownership`, async ({ page }) => {
    const errors = await open(page);
    const before = await node(page, "avatar-region-target").innerHTML(),
      styles = await page.locator("head style").evaluateAll((ns) => ns.map((n) => n.outerHTML));
    await region(page, mode, 500);
    expect(await node(page, "avatar-region-target").innerHTML()).toBe(before);
    expect(
      await page.locator("head style").evaluateAll((ns) => ns.map((n) => n.outerHTML)),
    ).toEqual(styles);
    await region(page, "large");
    await expect(node(page, "avatar-region-kept")).toHaveCSS("width", "64px");
    expect(errors.filter((e) => !e.includes("500"))).toEqual([]);
  });
test("Avatar late fallback mount failure restores old image and suppresses error notification until retry", async ({
  page,
}) => {
  const errors = await open(page);
  const css = await page.locator("head style").evaluateAll((ns) => ns.map((n) => n.outerHTML));
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      original.apply(this, args);
      if (
        this instanceof HTMLInputElement &&
        this.id === "avatar-transaction-child" &&
        args[0] === "input"
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("avatar fallback listener after-original fault");
      }
    };
  });
  await node(page, "avatar-transaction-break").click();
  await expect
    .poll(() => errors.some((e) => e.includes("avatar fallback listener after-original fault")))
    .toBe(true);
  await expect(node(page, "avatar-transaction")).toHaveAttribute("data-antgo-avatar-mode", "image");
  await expect(node(page, "avatar-transaction-child")).toHaveCount(0);
  await expect(node(page, "avatar-image-notice")).toHaveValue("等待图片错误");
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  await expect(page.locator('head style[id*="-wave-"]')).toHaveCount(0);
  expect(await page.locator("head style").evaluateAll((ns) => ns.map((n) => n.outerHTML))).toEqual(
    css,
  );
  await node(page, "avatar-transaction")
    .locator("img")
    .evaluate((n) => n.dispatchEvent(new Event("error")));
  await expect(node(page, "avatar-transaction-child")).toBeVisible();
  await expect(node(page, "avatar-image-notice")).toHaveValue("已收到图片错误");
  await node(page, "avatar-transaction-child").fill("恢复后可编辑");
  await expect(node(page, "avatar-transaction-child")).toHaveValue("恢复后可编辑");
  expect(errors.every((e) => e.includes("avatar fallback listener after-original fault"))).toBe(
    true,
  );
});
test("Avatar preserves zero sizes and updates responsive selection when theme breakpoints change", async ({
  page,
}) => {
  const errors = await open(page);
  await node(page, "avatar-theme-token").click();
  await expect(
    node(page, "avatar-themed-group").locator('[data-antgo-component="avatar"]').first(),
  ).toHaveCSS("width", "48px");
  await node(page, "avatar-theme-compact").click();
  await expect(
    node(page, "avatar-themed-group").locator('[data-antgo-component="avatar"]').first(),
  ).toHaveCSS("width", "28px");
  await node(page, "avatar-theme-dark").click();
  await node(page, "avatar-theme-default").click();
  await expect(
    node(page, "avatar-themed-group").locator('[data-antgo-component="avatar"]').first(),
  ).toHaveCSS("width", "32px");
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(node(page, "avatar-responsive")).toHaveCSS("width", "24px");
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(node(page, "avatar-responsive")).toHaveCSS("width", "64px");
  await expect(node(page, "avatar-responsive-zero")).toHaveCSS("width", "32px");
  const responsive = node(page, "avatar-theme-responsive");
  await expect(responsive).toHaveCSS("width", "64px");
  await node(page, "avatar-theme-breakpoint").click();
  await expect(responsive).toHaveCSS("width", "40px");
  await expect(node(page, "avatar-responsive")).toHaveCSS("width", "64px");
  await node(page, "avatar-theme-default").click();
  await expect(responsive).toHaveCSS("width", "64px");
  expect(errors).toEqual([]);
});

for (const source of ["nullable", "null", "missing", "number"] as const)
  for (const field of ["srcBinding", "srcSetBinding", "textBinding"] as const)
    test(`Avatar ${field} rejects ${source} before style publication`, async ({ page }) => {
      const rootDir = path.resolve(__dirname, "../..");
      const bundle = await build({
        stdin: {
          contents: `export {validate} from ${JSON.stringify(path.join(rootDir, "components/avatar/client.ts"))};export {Models} from ${JSON.stringify(path.join(rootDir, "internal/browser/runtime/models.ts"))};`,
          resolveDir: rootDir,
          loader: "ts",
        },
        bundle: true,
        format: "esm",
        write: false,
        target: "es2022",
      });
      const code = bundle.outputFiles?.[0]?.text;
      if (!code) throw Error("missing Avatar admission probe");
      await page.route("**/_avatar-admission.js", (r) =>
        r.fulfill({ body: code, contentType: "text/javascript" }),
      );
      const errors = await open(page);
      const result = await page.evaluate(
        async ({ source, field }) => {
          const url = "/_avatar-admission.js";
          const { validate, Models } = (await import(url)) as {
            validate: (root: HTMLElement, context: { models: unknown }) => void;
            Models: typeof import("../../internal/browser/runtime/models").Models;
          };
          const root = document.getElementById("avatar-bound-image");
          if (!(root instanceof HTMLElement)) throw Error("missing Avatar probe root");
          const original = root.dataset.antgoProps;
          if (!original) throw Error("missing descriptor");
          const c = JSON.parse(original);
          delete c.srcBinding;
          delete c.srcSetBinding;
          delete c.textBinding;
          c[field] = { model: "probe", path: source === "missing" ? ["label"] : [] };
          root.dataset.antgoProps = JSON.stringify(c);
          const before = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML);
          const cases = {
            nullable: { codec: { kind: "string", nullable: true }, initial: "text" },
            null: { codec: { kind: "string", nullable: true }, initial: null },
            missing: {
              codec: { kind: "object", properties: { label: { kind: "string" } } },
              initial: {},
            },
            number: { codec: { kind: "number" }, initial: 1 },
          } as const;
          let error = "";
          try {
            validate(root, { models: new Models([{ name: "probe", ...cases[source] }]) });
          } catch (e) {
            error = String(e);
          } finally {
            root.dataset.antgoProps = original;
          }
          return {
            error,
            unchanged:
              JSON.stringify(before) ===
              JSON.stringify([...document.head.querySelectorAll("style")].map((n) => n.outerHTML)),
          };
        },
        { source, field },
      );
      expect(result.error).toContain("avatar: slot binding needs a present non-null string");
      expect(result.unchanged).toBe(true);
      expect(errors).toEqual([]);
    });

test("Avatar native root click and Group caller class survive Popover open/close", async ({
  page,
}) => {
  const errors = await open(page);
  await node(page, "avatar-basic").click();
  await expect(node(page, "avatar-click-notice")).toHaveValue("已点击头像");
  const trigger = node(page, "avatar-caller-popover-trigger");
  await expect(trigger).toHaveClass(/ant-popover-open/);
  await expect(node(page, "avatar-caller-popover-content")).toHaveCount(0);
  await trigger.click();
  await expect(node(page, "avatar-caller-popover-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(node(page, "avatar-caller-popover-content")).toHaveCount(0);
  await expect(trigger).toHaveClass(/ant-popover-open/);
  expect(errors).toEqual([]);
});

test("Avatar same-ID family changes Group to Avatar and back without restoring incompatible state", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(node(page, "avatar-region-group")).toHaveAttribute(
    "data-antgo-avatar-kind",
    "group",
  );
  await region(page, "kind-avatar");
  await expect(node(page, "avatar-region-group")).toHaveAttribute(
    "data-antgo-avatar-kind",
    "avatar",
  );
  expect(await node(page, "avatar-region-group").evaluate((n) => n.tagName)).toBe("SPAN");
  await expect(node(page, "avatar-region-group")).toHaveText("Portrait");
  await expect(node(page, "avatar-region-kept")).toHaveCount(0);
  await region(page, "same");
  await expect(node(page, "avatar-region-group")).toHaveAttribute(
    "data-antgo-avatar-kind",
    "group",
  );
  expect(await node(page, "avatar-region-group").evaluate((n) => n.tagName)).toBe("DIV");
  await expect(node(page, "avatar-region-kept")).toBeVisible();
  await expect(node(page, "avatar-context-child")).toHaveClass(/ant-avatar-square/);
  await region(page, "kind-avatar");
  await expect(node(page, "avatar-region-group")).toHaveText("Portrait");
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Avatar immutable image/icon class does not overwrite a computed Popover open class", async ({
  page,
}) => {
  const errors = await open(page);
  await region(page, "open-class");
  const trigger = node(page, "avatar-state-class-trigger");
  await expect(node(page, "avatar-state-class-content")).toBeVisible();
  await expect(trigger).toHaveClass(/ant-avatar-image/);
  await page.keyboard.press("Escape");
  await expect(node(page, "avatar-state-class-content")).toHaveCount(0);
  await page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some((a) => a.effect?.getTiming().iterations !== Infinity && a.playState === "running"),
  );
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await expect(trigger).not.toHaveClass(/ant-avatar-image/);
  await node(page, "avatar-toggle-preserve").click();
  await expect(trigger).not.toHaveClass(/ant-avatar-image/);
  await trigger.click();
  await expect(node(page, "avatar-state-class-content")).toBeVisible();
  await fillBeforeEscape(page, "avatar-text-editor", "model change");
  await expect(trigger).toHaveClass(/ant-avatar-image/);
  await page.keyboard.press("Escape");
  await expect(node(page, "avatar-state-class-content")).toHaveCount(0);
  await expect(trigger).not.toHaveClass(/ant-avatar-image/);
  expect(errors).toEqual([]);
});

test("Showcase Avatar adjusts the overflow count in the browser", async ({ page }) => {
  const healthy = await openComponent(page, "/components/avatar?example=avatar-demo-max-count");
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.url());
  });
  const sample = page.locator(".demo-stage");
  const last = sample.locator(".ant-avatar-group .ant-avatar:visible").last();
  await expect(last).toHaveText("+2");
  await sample.getByRole("switch").click();
  await expect(last).toHaveText("+1");
  await sample.getByRole("spinbutton").press("ArrowUp");
  await expect(last).toHaveText("+2");
  expect(requests).toEqual([]);
  await healthy();
});
