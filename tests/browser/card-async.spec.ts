import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

async function open(page: Page) {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/actions/card-async-")) requests.push(`${request.method()} ${path}`);
  });
  const response = await page.goto("/components/card?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const root = page.locator("#card-async");
  await root.scrollIntoViewIfNeeded();
  const tab = (key: string) => root.locator(`#card-async-tabs-tab-${key}`);
  await expect(tab("home")).toHaveAttribute("aria-selected", "true");
  await expect(root.locator("[data-antgo-region]")).toHaveCount(0);
  expect(requests).toEqual([]);
  return { root, tab, errors, requests };
}

async function lifecycle(page: Page, operation: "mount" | "destroy") {
  await page.locator("#card-async").evaluate(async (node, op) => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script) throw Error("missing runtime");
    const runtime = await import(script.src);
    await runtime[op](node);
  }, operation);
}

async function delayFirstDraft(page: Page) {
  let send!: () => void;
  const gate = new Promise<void>((resolve) => {
    send = resolve;
  });
  let received!: () => void;
  const held = new Promise<void>((resolve) => {
    received = resolve;
  });
  let finish!: () => void;
  const settled = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route(
    "**/actions/card-async-reload",
    async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      received();
      await gate;
      try {
        await route.fulfill({ response });
      } catch (error) {
        // A browser may already have cancelled the request for the discarded slot.
        if (!route.request().failure()) throw error;
      } finally {
        finish();
      }
    },
    { times: 1 },
  );

  return {
    held,
    release: async () => {
      send();
      await settled;
    },
  };
}

test("Card discards a delayed draft after switching away and reloading the same tab", async ({
  page,
}) => {
  const { root, tab, requests, errors } = await open(page);
  const delay = await delayFirstDraft(page);
  const slot = root.locator("#card-async-reload-slot");
  const draft = root.getByRole("textbox", { name: "重新加载的草稿" });
  await tab("reload").click();
  await delay.held;
  await expect(slot).toHaveAttribute("aria-busy", "true");
  await tab("home").click();
  await expect(slot).toHaveCount(0);
  await tab("reload").click();
  await expect(draft).toHaveValue("重新加载的草稿");
  await draft.fill("第二次打开");
  await delay.release();
  await tab("reload").click();
  await expect(draft).toHaveValue("第二次打开");
  await expect(slot).not.toHaveAttribute("aria-busy", "true");
  await expect(slot).not.toHaveAttribute("data-antgo-content-load-error");
  await tab("home").click();
  await expect(slot).toHaveCount(0);
  await tab("reload").click();
  await expect(draft).toHaveValue("重新加载的草稿");
  expect(requests).toEqual(Array(3).fill("POST /actions/card-async-reload"));
  expect(errors).toEqual([]);
});

test("Card keeps a loaded panel through More selection, unmount and repeated public mounts", async ({
  page,
}) => {
  const { root, tab, requests, errors } = await open(page);
  await tab("retain").click();
  const draft = root.locator("#card-async-retain-draft");
  await expect(draft).toHaveValue("保留的草稿");
  await draft.fill("跨标签保留");
  const more = root.locator("#card-async-tabs-more");
  const popup = page.locator("#card-async-tabs-more-popup[role=listbox]");
  async function openMore() {
    await more.focus();
    await page.keyboard.press("ArrowDown");
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(popup).toBeVisible();
  }
  await openMore();
  await popup.getByRole("option", { name: "归档 6", exact: true }).click({ scroll: "none" });
  await expect(tab("archive6")).toHaveAttribute("aria-selected", "true");
  await expect(draft).toBeHidden();
  await expect(draft).toHaveCount(1);
  // The previous selection schedules a delayed hover close. Let the popup
  // finish leaving before opening the one we want to restore.
  await expect(popup).toBeHidden();
  await openMore();
  await lifecycle(page, "destroy");
  await expect(popup).toHaveCount(0);
  await lifecycle(page, "mount");
  await lifecycle(page, "mount");
  await expect(popup).toHaveCount(1);
  await expect(popup).toBeVisible();
  await popup.getByRole("option", { name: "保留", exact: true }).click({ scroll: "none" });
  await expect(tab("retain")).toHaveAttribute("aria-selected", "true");
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue("跨标签保留");
  expect(requests).toEqual(["POST /actions/card-async-retain"]);
  expect(errors).toEqual([]);
});

test("Card releases a pending load and animated More portal together on public destroy", async ({
  page,
}) => {
  const { root, tab, requests, errors } = await open(page);
  const delay = await delayFirstDraft(page);
  await tab("reload").click();
  await delay.held;
  const slot = root.locator("#card-async-reload-slot");
  await expect(slot).toHaveAttribute("aria-busy", "true");
  await root.locator("#card-async-tabs-more").focus();
  await page.keyboard.press("ArrowDown");
  const popup = page.locator("#card-async-tabs-more-popup[role=listbox]");
  await expect(popup).toBeVisible();
  await lifecycle(page, "destroy");
  await expect(popup).toHaveCount(0);
  await delay.release();
  await expect(root.locator("#card-async-reload-draft")).toHaveCount(0);
  await lifecycle(page, "mount");
  await lifecycle(page, "mount");
  await expect(popup).toHaveCount(1);
  await expect(popup).toBeVisible();
  await expect(root.locator("#card-async-reload-draft")).toHaveValue("重新加载的草稿");
  await expect(slot).not.toHaveAttribute("aria-busy", "true");
  expect(requests).toEqual(Array(2).fill("POST /actions/card-async-reload"));
  expect(errors).toEqual([]);
});

test("Card can reload a retained slot after a failed Region commit", async ({ page }) => {
  const { root, tab, requests, errors } = await open(page);
  await page.evaluate(() => {
    const replace = Element.prototype.replaceChildren;
    Element.prototype.replaceChildren = function (...nodes) {
      replace.apply(this, nodes);
      if (this.id === "card-async-retain-slot") {
        Element.prototype.replaceChildren = replace;
        throw Error("intentional Card async Region commit failure");
      }
    };
  });
  await tab("retain").click();
  const slot = root.locator("#card-async-retain-slot");
  await expect(slot).toHaveAttribute("data-antgo-content-load-error", "");
  await expect(slot).not.toHaveAttribute("aria-busy", "true");
  await expect(slot).toBeEmpty();
  await expect
    .poll(() => errors.some((e) => e.includes("intentional Card async Region commit failure")))
    .toBe(true);
  await tab("home").click();
  await tab("retain").click();
  await expect(slot.getByRole("textbox")).toHaveValue("保留的草稿");
  await expect(slot).not.toHaveAttribute("data-antgo-content-load-error");
  expect(requests).toEqual(Array(2).fill("POST /actions/card-async-retain"));
  expect(errors.filter((e) => !e.includes("intentional Card async Region commit failure"))).toEqual(
    [],
  );
});

test("Card caches a committed empty panel across tab changes and public remount", async ({
  page,
}) => {
  const { root, tab, requests, errors } = await open(page);
  await page.route("**/actions/card-async-retain", async (route) => {
    const response = await route.fetch();
    const result = await response.json();
    expect(result.fragments).toHaveLength(1);
    result.fragments[0].html = "";
    await route.fulfill({ response, json: result });
  });
  await tab("retain").click();
  const slot = root.locator("#card-async-retain-slot");
  await expect(slot).toHaveAttribute("data-antgo-revision", "2");
  await expect(slot).toBeEmpty();
  await tab("home").click();
  await tab("retain").click();
  await lifecycle(page, "destroy");
  await lifecycle(page, "mount");
  await expect(tab("retain")).toHaveAttribute("aria-selected", "true");
  await expect(slot).toBeEmpty();
  expect(requests).toEqual(["POST /actions/card-async-retain"]);
  expect(errors).toEqual([]);
});

test("Card respects an initially filled panel and retries a failed load on reopening", async ({
  page,
}) => {
  await page.route("**/components/card?csp=strict&fixtures=1", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const pattern = /(<div id="card-async-retain-slot"[^>]*>)<\/div>/;
    expect(html).toMatch(pattern);
    await route.fulfill({ response, body: html.replace(pattern, "$1已载入的草稿</div>") });
  });
  const { root, tab, requests, errors } = await open(page);
  await tab("retain").click();
  await expect(root.locator("#card-async-retain-slot")).toHaveText("已载入的草稿");
  expect(requests).toEqual([]);
  await page.route(
    "**/actions/card-async-reload",
    (route) => route.fulfill({ status: 503, body: "temporary Card draft failure" }),
    { times: 1 },
  );
  await tab("reload").click();
  const slot = root.locator("#card-async-reload-slot");
  await expect(slot).toHaveAttribute("data-antgo-content-load-error", "");
  await expect(slot).not.toHaveAttribute("aria-busy", "true");
  await tab("retain").click();
  await tab("reload").click();
  await expect(slot.getByRole("textbox")).toHaveValue("重新加载的草稿");
  expect(requests).toEqual(Array(2).fill("POST /actions/card-async-reload"));
  expect(
    errors.filter((e) => !/503|temporary Card draft failure|service unavailable/i.test(e)),
  ).toEqual([]);
});
