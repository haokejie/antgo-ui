import { expect, type Page, test } from "../../tools/web/testing";

const field = (page: Page, id = "async-name") => page.locator(`[data-antgo-form-item]:has(#${id})`);
async function open(page: Page, csp = false) {
  await page.goto(`/components/form?fixtures=1${csp ? "&csp=1" : ""}`);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function gate() {
  let release: (() => void) | undefined;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    wait,
    open: () => {
      if (!release) throw new Error("gate not initialized");
      release();
    },
  };
}
async function hold(page: Page, value: string) {
  const barrier = gate();
  let held = false;
  let pending = 0;
  await page.route("**/actions/form-check", async (route) => {
    pending++;
    try {
      const response = await route.fetch();
      if (route.request().postDataJSON().data.values.name === value) {
        held = true;
        await barrier.wait;
      }
      await route.fulfill({ response });
    } finally {
      pending--;
    }
  });
  return {
    open: barrier.open,
    held: () => held,
    settle: async () => {
      barrier.open();
      await expect.poll(() => pending).toBe(0);
      await page.unrouteAll({ behavior: "wait" });
    },
  };
}

test("typed Go validation returns field errors, rechecks dependencies and gates submission", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page, true);
  const response = page.waitForResponse("**/actions/form-check");
  await page.locator("#async-name").fill("taken");
  const result = await (await response).json();
  expect(result.validation.errors).toEqual(["该名称已被使用"]);
  expect(result.operations).toEqual([]);
  expect(result.fragments).toEqual([]);
  expect(result.resources).toEqual([]);
  await expect(field(page).getByRole("alert")).toHaveText("该名称已被使用");
  await page.locator("#async-name").fill("go");
  await page.locator("#async-email").fill("go@example.com");
  await expect(field(page).getByRole("alert")).toHaveText("名称不能与邮箱前缀相同");
  await page.locator("#async-email").fill("other@example.com");
  await expect(field(page).getByRole("alert")).toBeHidden();
  await expect(field(page)).not.toHaveAttribute("data-antgo-status", "validating");
  const finish = page.waitForRequest("**/actions/form-finish");
  await page.locator("#async-submit").click();
  expect((await finish).postDataJSON().data.values).toEqual({
    name: "go",
    email: "other@example.com",
  });
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("表单已提交");
  expect(errors).toEqual([]);
});

test("a Region model command rechecks restored fields when only their dependencies changed", async ({
  page,
}) => {
  await open(page);
  await page.locator("#async-name").fill("alpha");
  await page.locator("#async-email").fill("other@example.com");
  await expect(field(page).getByRole("alert")).toBeHidden();
  await page.route("**/actions/form-async-region", async (route) => {
    const response = await route.fetch(),
      data = await response.json();
    data.operations = [
      {
        type: "model.patch",
        target: "form-async-form",
        data: { path: ["email"], value: "alpha@example.com", merge: false },
      },
    ];
    await route.fulfill({ response, json: data });
  });
  await page.locator("#async-region-version").fill("dependency-command");
  await expect(page.locator("#async-email")).toHaveValue("alpha@example.com");
  await expect(page.locator("#async-name")).toHaveValue("alpha");
  await expect(field(page).getByRole("alert")).toHaveText("名称不能与邮箱前缀相同");
});

test("obsolete field validation is cancelled and cannot overwrite a newer result", async ({
  page,
}) => {
  const deferred = await hold(page, "taken");
  const failed: string[] = [];
  page.on("requestfailed", (request) => {
    if (request.url().endsWith("/actions/form-check"))
      failed.push(request.failure()?.errorText ?? "");
  });
  try {
    await open(page);
    await page.locator("#async-name").fill("taken");
    await expect.poll(deferred.held).toBe(true);
    await expect(field(page)).toHaveAttribute("data-antgo-status", "validating");
    await page.locator("#async-name").fill("available");
    await expect(field(page)).not.toHaveAttribute("data-antgo-status", "validating");
    await expect.poll(() => failed.length).toBeGreaterThan(0);
    await deferred.settle();
    await expect(field(page).getByRole("alert")).toBeHidden();
    await expect(page.locator("#async-name")).toHaveValue("available");
  } finally {
    deferred.open();
  }
});

test("unrelated model edits retain a pending field result and send only this Form snapshot", async ({
  page,
}) => {
  const deferred = await hold(page, "taken");
  try {
    await open(page);
    const request = page.waitForRequest("**/actions/form-check");
    await page.locator("#async-name").fill("taken");
    const data = (await request).postDataJSON();
    expect(data.data).toEqual({
      values: { name: "taken" },
      name: ["name"],
      value: { kind: "string", scalar: "taken" },
    });
    expect(data).not.toHaveProperty("models");
    await expect.poll(deferred.held).toBe(true);
    await page.locator("#async-nickname").fill("unrelated note");
    await deferred.settle();
    await expect(field(page).getByRole("alert")).toHaveText("该名称已被使用");
  } finally {
    deferred.open();
  }
});

test("submit waits for validation and a value change makes that submission out of date", async ({
  page,
}) => {
  const deferred = await hold(page, "available");
  let finishes = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/form-finish")) finishes++;
  });
  try {
    await open(page);
    await page.locator("#async-name").fill("available");
    await expect.poll(deferred.held).toBe(true);
    await page.locator("#async-submit").click();
    expect(finishes).toBe(0);
    const failed = page.waitForRequest("**/actions/form-failed");
    await page.locator("#async-name").fill("replacement");
    expect((await failed).postDataJSON().data.outOfDate).toBe(true);
    await deferred.settle();
    expect(finishes).toBe(0);
    const finish = page.waitForRequest("**/actions/form-finish");
    await page.locator("#async-submit").click();
    expect((await finish).postDataJSON().data.values.name).toBe("replacement");
  } finally {
    deferred.open();
  }
});

for (const reset of ["async-reset", "async-reset-ref"]) {
  test(`${reset} cancels pending validation and clears metadata`, async ({ page }) => {
    const deferred = await hold(page, "taken");
    try {
      await open(page);
      await page.locator("#async-name").fill("taken");
      await expect.poll(deferred.held).toBe(true);
      await page.locator(`#${reset}`).click();
      await expect(page.locator("#async-name")).toHaveValue("");
      await deferred.settle();
      await expect(field(page)).not.toHaveAttribute("data-antgo-status", "validating");
      await expect(field(page).getByRole("alert")).toBeHidden();
      await page.locator("#async-name").fill("available");
      await expect(field(page)).not.toHaveAttribute("data-antgo-status", "validating");
    } finally {
      deferred.open();
    }
  });
}

test("Region replacement resumes preserved validation and obsolete results cannot replace a newer edit", async ({
  page,
}) => {
  const deferred = await hold(page, "taken");
  let requests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/form-check")) requests++;
  });
  try {
    await open(page);
    await page.locator("#async-name").fill("taken");
    await expect.poll(deferred.held).toBe(true);
    await page.locator("#async-region-version").fill("next");
    await expect(page.locator("#async-form-editor")).toContainText("异步表单版本：next");
    await expect(page.locator("#async-name")).toHaveValue("taken");
    await expect.poll(() => requests).toBe(2);
    await page.locator("#async-name").fill("available");
    await expect(field(page)).not.toHaveAttribute("data-antgo-status", "validating");
    await deferred.settle();
    await expect(field(page).getByRole("alert")).toBeHidden();
    await expect(page.locator("#async-name")).toHaveValue("available");
  } finally {
    deferred.open();
  }
});

for (const fault of ["server", "identity", "commands"]) {
  test(`invalid ${fault} validation response reports a transport error without completing submission`, async ({
    page,
  }) => {
    const errors: string[] = [];
    let finishes = 0;
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("request", (r) => {
      if (r.url().endsWith("/actions/form-finish")) finishes++;
    });
    await page.route("**/actions/form-check", async (route) => {
      if (fault === "server") {
        await route.fulfill({ status: 503, body: "unavailable" });
        return;
      }
      const response = await route.fetch();
      const result = await response.json();
      if (fault === "identity") result.request = "wrong-request";
      else
        result.operations = [
          { type: "model.set", target: "form-async-form", data: { name: "must not apply" } },
        ];
      await route.fulfill({ response, json: result });
    });
    await open(page);
    await page.locator("#async-name").fill("available");
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    await page.locator("#async-submit").click();
    await expect.poll(() => errors.length).toBeGreaterThan(1);
    await expect(field(page)).not.toHaveAttribute("data-antgo-status", "validating");
    await expect(page.locator("#async-name")).toHaveValue("available");
    await expect(field(page).getByRole("alert")).toBeHidden();
    expect(finishes).toBe(0);
  });
}

test("nested Item errors stay owned and reset remounts every child boundary once", async ({
  page,
}) => {
  await open(page);
  await page.locator("#lifecycle-submit").click();
  await expect(page.locator("#lifecycle-form").getByRole("alert")).toHaveText([
    "内层邮箱必填",
    "外层名称必填",
  ]);
  await page.locator("#lifecycle-name").fill("outer");
  await page.locator("#lifecycle-email").fill("inner@example.com");
  const old = await Promise.all(
    ["lifecycle-name", "lifecycle-email", "lifecycle-field-action"].map((id) =>
      page.locator(`#${id}`).elementHandle(),
    ),
  );
  for (let i = 0; i < 3; i++) await page.locator("#lifecycle-reset").click();
  for (const element of old)
    expect(await element?.evaluate((node) => node.isConnected)).toBe(false);
  await expect(page.locator("#lifecycle-name")).toHaveValue("");
  await expect(page.locator("#lifecycle-email")).toHaveValue("");
  await expect(page.locator("#lifecycle-form").getByRole("alert")).toHaveCount(0);
  await page.locator("#lifecycle-field-action").click();
  await expect(page.locator('[data-antgo-message-key][role="alert"]')).toHaveText("字段按钮事件");
  await page.locator("#lifecycle-name").fill("working");
  await page.locator("#lifecycle-submit").click();
  await expect(field(page, "lifecycle-email").getByRole("alert")).toHaveText("内层邮箱必填");
});
