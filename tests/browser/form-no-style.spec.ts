import { expect, type Page, test } from "../../tools/web/testing";

const parent = (page: Page) => page.locator("#contact-item");
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator('html[data-antgo-ready="true"]')).toHaveCount(1);
}

test("NoStyle fields participate directly in layout and aggregate errors at the styled Item", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  for (const id of ["no-style-name", "no-style-email"]) {
    await expect(
      parent(page).locator(
        `[data-antgo-part="form-control-input"] > .ant-form-item-control-input-content > #${id}`,
      ),
    ).toHaveCount(1);
    await expect(page.locator(`#${id}`)).toHaveAttribute("aria-describedby", "contact-item-errors");
  }
  await expect(parent(page).locator('[data-antgo-part="form-label"] label')).toHaveAttribute(
    "data-antgo-required",
    "true",
  );
  await page.locator("#no-style-submit").click();
  await expect(parent(page).getByRole("alert")).toHaveText("请输入姓名请输入邮箱");
  await expect(page.locator("#no-style-name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#no-style-email")).toHaveAttribute("aria-invalid", "true");
  await page.locator("#no-style-name").fill("  张三丰  ");
  await expect(page.locator("#no-style-name")).toHaveValue("张三丰");
  await expect(parent(page).getByRole("alert")).toHaveText("请输入邮箱");
  await expect(page.locator("#no-style-name")).not.toHaveAttribute("aria-invalid");
  await page.locator("#no-style-email").fill("invalid");
  await expect(parent(page).getByRole("alert")).toHaveText("邮箱格式不正确");
  await page.locator("#no-style-email").fill("valid@example.com");
  await expect(parent(page).getByRole("alert")).toBeHidden();
  expect(errors).toEqual([]);
});

test("standalone NoStyle hides error layout while retaining field validation and accessibility", async ({
  page,
}) => {
  await open(page);
  await expect(page.locator("#no-style-standalone")).not.toHaveAttribute("aria-describedby");
  await page.locator("#no-style-standalone").fill("a");
  await expect(page.locator("#no-style-standalone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#no-style-standalone")).toHaveAttribute(
    "data-antgo-field-status",
    "error",
  );
  expect(
    await page
      .locator("#no-style-standalone")
      .evaluate((node) => node.previousElementSibling?.tagName),
  ).toBe("TEMPLATE");
  expect(
    await page.locator("#no-style-form").locator('[data-antgo-part="form-errors"]').count(),
  ).toBe(3);
  await page.locator("#no-style-standalone").fill("valid note");
  await expect(page.locator("#no-style-standalone")).not.toHaveAttribute("aria-invalid");
});

test("NoStyle reset remounts wrapperless and grouped content without duplicate ownership", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install();
  await open(page);
  await page.locator("#no-style-name").fill("name");
  await page.locator("#no-style-email").fill("valid@example.com");
  await page.locator("#no-style-standalone").fill("note");
  const old = await Promise.all(
    ["no-style-name", "no-style-email", "no-style-standalone", "no-style-child-action"].map((id) =>
      page.locator(`#${id}`).elementHandle(),
    ),
  );
  for (let i = 0; i < 3; i++) await page.locator("#no-style-reset").click();
  for (const node of old) expect(await node?.evaluate((node) => node.isConnected)).toBe(false);
  await expect(page.locator("#no-style-name")).toHaveValue("");
  await expect(page.locator("#no-style-email")).toHaveValue("");
  await expect(page.locator("#no-style-standalone")).toHaveValue("");
  // Firefox can take longer to acknowledge the click than the message stays open.
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000));
  await page.locator("#no-style-child-action").click();
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("组合字段按钮");
  await page.clock.resume();
  await page.locator("#no-style-submit").click();
  await expect(parent(page).getByRole("alert")).toHaveText("请输入姓名请输入邮箱");
  expect(errors).toEqual([]);
});

test("Hidden takes precedence over NoStyle while the hidden field stays registered", async ({
  page,
}) => {
  await open(page);
  const hidden = page.locator("[data-antgo-form-item]:has(#no-style-hidden)");
  await expect(hidden).toHaveAttribute("data-antgo-part", "form-item");
  await expect(hidden).toBeHidden();
  const config = await hidden.getAttribute("data-antgo-form-item");
  expect(JSON.parse(config ?? "").noStyle).toBe(false);
  await page.locator("#no-style-reset").click();
  await expect(page.locator("#no-style-hidden")).not.toBeChecked();
});

test("Help replaces auto messages, empty help hides them and Extra stays separate", async ({
  page,
}) => {
  await open(page);
  await expect(page.locator("#fixed-help").getByRole("alert")).toHaveText("固定说明");
  await expect(page.locator('#fixed-help [data-antgo-part="form-extra"]')).toHaveText("额外文本");
  await page.locator("#help-submit").click();
  await expect(page.locator("#help-name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#fixed-help").getByRole("alert")).toHaveText("固定说明");
  await expect(page.locator("#help-empty")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator('#empty-help [data-antgo-part="form-errors"]')).toBeHidden();
  await expect(page.locator('#fixed-help [data-antgo-part="form-extra"]')).toHaveText("额外文本");
});

test("HideHelp suppresses NoStyle error propagation while retaining its own validation", async ({
  page,
}) => {
  await open(page);
  await page.locator("#help-submit").click();
  await expect(page.locator("#help-muted")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#help-muted")).not.toHaveAttribute("aria-describedby");
  await expect(page.locator('#muted-parent [data-antgo-part="form-errors"]')).toBeHidden();
  await expect(page.locator("#muted-parent")).not.toHaveAttribute("data-antgo-status", "error");
  await expect(page.locator("#help-hidden")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator('#hidden-help [data-antgo-part="form-errors"]')).toBeHidden();
});

test("an invalid NoStyle boundary fails before mounting through a layout fallback", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/components/form?fixtures=1", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({
      response,
      body: html.replace(
        /data-antgo-form-item-end="[^"]+"/,
        'data-antgo-form-item-end="missing-boundary"',
      ),
    });
  });
  await page.goto("/components/form?fixtures=1");
  await expect.poll(() => errors.join(" ")).toContain("NoStyle end marker");
  await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
});

test("crossing NoStyle ranges cannot mount or reach a partial reset", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/components/form?fixtures=1", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const pattern = /data-antgo-form-item-end="([^"]+)"/g;
    const ends = [...html.matchAll(pattern)].map((match) => match[1]);
    expect(ends.length).toBeGreaterThan(1);
    let index = 0;
    const body = html.replace(pattern, (match) => {
      if (index >= 2) return match;
      const value = ends[1 - index];
      index++;
      return `data-antgo-form-item-end="${value}"`;
    });
    await route.fulfill({ response, body });
  });
  await page.goto("/components/form?fixtures=1");
  await expect.poll(() => errors.join(" ")).toContain("crossing NoStyle boundaries");
  await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
});
