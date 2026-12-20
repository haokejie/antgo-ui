import fs from "node:fs";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

// Flow: Card documentation -> managed Tabs action -> actual selection, content,
// notification and preserved child state through the shared runtime.
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  const response = await page.goto("/components/card?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle("Card 卡片 · AntGo UI");
  await expect(page.locator("h1")).toHaveText("Card 卡片");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#card-tabs-example")).toContainText("TabList: []card.TabItem");
  await expect(page.locator("#card-tabs-api")).toContainText("OnTabChange");
  return errors;
}

function tab(page: Page, card: string, key: string) {
  return page.locator(`#${card}-tabs [role="tab"][id$="-tab-${key}"]`);
}

test("Card Tabs shares real panes and preserves local drafts", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#card-tabs-basic")).toHaveClass(/ant-card-contain-tabs/);
  await expect(page.locator("#card-tabs-basic-tabs")).toHaveClass(/ant-card-head-tabs/);
  await expect(page.locator("#card-tabs-basic-tabs")).toHaveClass(/ant-tabs-large/);
  const input = page.locator("#card-tabs-basic-draft");
  await input.fill("card local draft");
  const original = await input.elementHandle();
  await tab(page, "card-tabs-basic", "b").click();
  await expect(tab(page, "card-tabs-basic", "b")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#card-tabs-basic-tabs-panel-b")).toHaveText("标签页中的详细内容");
  await expect(page.locator("#card-tabs-basic > .ant-card-body")).toHaveText(
    "切换导航不替换这段卡片正文。",
  );
  await tab(page, "card-tabs-basic", "a").click();
  await expect(input).toHaveValue("card local draft");
  expect(
    await original?.evaluate((n) => n === document.getElementById("card-tabs-basic-draft")),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("Card tab selection calls TabProps.OnChange and forwards the actual key to Card.OnTabChange", async ({
  page,
}) => {
  const errors = await open(page);
  const requests: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/actions/card-tab-change") requests.push(r.postData() ?? "");
  });
  await page.locator("#card-tabs-select-b").click();
  await expect(tab(page, "card-tabs-controlled", "b")).toHaveAttribute("aria-selected", "true");
  expect(requests).toHaveLength(0);
  await expect(page.locator("#card-tabs-change")).toHaveValue("尚未切换");
  const response = page.waitForResponse((r) => r.url().endsWith("/actions/card-tab-change"));
  await tab(page, "card-tabs-controlled", "a").click();
  expect((await response).status()).toBe(200);
  await expect(page.locator("#card-tabs-last")).toHaveValue("a");
  await expect(page.locator("#card-tabs-clicked")).toHaveValue("已点击");
  await expect(page.locator("#card-tabs-change")).toHaveValue("标签已切换");
  await expect(tab(page, "card-tabs-controlled", "a")).toHaveAttribute("aria-selected", "true");
  expect(requests).toHaveLength(1);
  const body = requests[0];
  if (!body) throw Error("missing actual Card TabChange request");
  expect(JSON.parse(body).data).toEqual({ key: "a" });
  expect(errors).toEqual([]);
});

test("Card loading retains legacy and modern labels with working navigation", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#card-tabs-loading-tabs")).toHaveClass(/ant-tabs-small/);
  await expect(tab(page, "card-tabs-loading", "a")).toHaveText("旧标签");
  await expect(tab(page, "card-tabs-loading", "b")).toHaveText("新标签");
  await expect(page.locator("#card-tabs-loading > .ant-card-body .ant-skeleton")).toBeVisible();
  await tab(page, "card-tabs-loading", "b").click();
  await expect(tab(page, "card-tabs-loading", "b")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#card-tabs-loading-tabs-panel-b")).toHaveText("已切换");
  expect(errors).toEqual([]);
});

test("Card overflow uses the shared More portal under a dynamic theme", async ({ page }) => {
  const errors = await open(page);
  await page.locator("#card-tabs-dark").click();
  await expect(page.locator("#card-tabs-overflow")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  const more = page.locator("#card-tabs-overflow-tabs-more");
  await expect(more).toBeVisible();
  await more.focus();
  await expect(more).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const menu = page.locator("#card-tabs-overflow-tabs-more-popup[role=listbox]");
  await expect(menu).toBeVisible();
  const choice = menu.getByRole("option").first();
  const text = await choice.textContent();
  if (!text) throw Error("missing overflow option text");
  const name = text.trim();
  await choice.click();
  await expect(
    page.locator("#card-tabs-overflow-tabs").getByRole("tab", { name, exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.locator("#card-tabs-token").click();
  await expect(page.locator("#card-tabs-overflow-tabs .ant-tabs-ink-bar")).toHaveCSS(
    "background-color",
    "rgb(114, 46, 209)",
  );
  await expect(page.locator("#card-tabs-overflow > .ant-card-body")).toHaveCSS(
    "padding-top",
    "32px",
  );
  expect(errors).toEqual([]);
});

async function region(page: Page, mode: string, status = 200) {
  const target = page.locator("#card-tabs-region-target");
  const rev = Number(await target.getAttribute("data-antgo-revision"));
  const response = page.waitForResponse((r) => r.url().endsWith("/actions/card-tabs-region"));
  await page.locator("#card-tabs-region-mode").fill(mode);
  expect((await response).status()).toBe(status);
  await expect(target).toHaveAttribute(
    "data-antgo-revision",
    String(rev + (status === 200 ? 1 : 0)),
  );
}

type ControlledEvent = { type: "click" | "change"; key: string; event?: string };
type ControlledAction =
  | { type: "click"; key: string }
  | { type: "update"; patch: { props?: { activeKey: string }; unsetProps?: string[] } };
const controlledNative = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/tabs-controlled-state.json"), "utf8"),
) as {
  count: number;
  cases: {
    id: string;
    input: { props: { activeKey: string; defaultActiveKey?: string } };
    actions: ControlledAction[];
    steps: { selectedKeys: string[]; events: ControlledEvent[] }[];
  }[];
};
// State and event observations are compared directly; labels/layout remain covered
// by the separate complete Card/Tabs native structural fixture.
if (controlledNative.count !== 5 || controlledNative.cases.length !== 5)
  throw Error("native controlled-state coverage changed");
for (const c of controlledNative.cases)
  test(`Card Tabs native controlled lifetime ${c.id}`, async ({ page }) => {
    const errors = await open(page),
      events: ControlledEvent[] = [],
      responses: number[] = [];
    page.on("request", (r) => {
      const pathname = new URL(r.url()).pathname;
      if (pathname !== "/actions/card-tab-click" && pathname !== "/actions/card-tab-change") return;
      const data = r.postDataJSON().data;
      if (pathname === "/actions/card-tab-click")
        events.push({ type: "click", key: data.key, event: data.event.type });
      else events.push({ type: "change", key: data.key });
    });
    page.on("response", (r) => {
      if (
        ["/actions/card-tab-click", "/actions/card-tab-change"].includes(new URL(r.url()).pathname)
      )
        responses.push(r.status());
    });
    const modes: Record<string, string> = {
      "b/a": "initial-b-default-a",
      "a/b": "initial-a-default-b",
      "b/first": "initial-b-first",
      "a/a": "initial-a-default-a",
    };
    const mode = modes[`${c.input.props.activeKey}/${c.input.props.defaultActiveKey ?? "first"}`];
    if (!mode) throw Error("unsupported native controlled input");
    await region(page, mode);
    const observe = async (index: number) => {
      const expected = c.steps[index];
      if (!expected) throw Error("missing native controlled step");
      await expect
        .poll(() =>
          page
            .locator('#card-tabs-region-tabs [role="tab"][aria-selected="true"]')
            .evaluateAll((nodes) =>
              nodes.map((n) => n.parentElement?.getAttribute("data-node-key")),
            ),
        )
        .toEqual(expected.selectedKeys);
      await expect.poll(() => events).toEqual(expected.events);
      await expect.poll(() => responses.length).toBe(expected.events.length);
      expect(responses.every((status) => status === 200)).toBe(true);
    };
    await observe(0);
    for (const [i, action] of c.actions.entries()) {
      if (action.type === "click") await tab(page, "card-tabs-region", action.key).click();
      else if (action.patch.unsetProps?.includes("activeKey")) await region(page, "initial");
      else {
        const value = action.patch.props?.activeKey;
        if (value === "b") await region(page, "controlled");
        else if (value === "c") await region(page, "controlled-c");
        else throw Error("unsupported native controlled update");
      }
      await observe(i + 1);
    }
    expect(errors).toEqual([]);
  });

test("Card Tabs Region preserves the nested owner and applies controlled or reset replacements", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#card-tabs-region-draft").fill("nested draft");
  await page.locator("#card-tabs-region-body").fill("body draft");
  await tab(page, "card-tabs-region", "b").click();
  await region(page, "small");
  await expect(page.locator("#card-tabs-region")).toHaveClass(/ant-card-small/);
  await expect(tab(page, "card-tabs-region", "b")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#card-tabs-region-body")).toHaveValue("body draft");
  await tab(page, "card-tabs-region", "a").click();
  await expect(page.locator("#card-tabs-region-draft")).toHaveValue("nested draft");
  await region(page, "loading");
  await expect(page.locator("#card-tabs-region-body")).toHaveCount(0);
  await expect(page.locator("#card-tabs-region-draft")).toHaveValue("nested draft");
  await region(page, "controlled");
  await expect(tab(page, "card-tabs-region", "b")).toHaveAttribute("aria-selected", "true");
  await tab(page, "card-tabs-region", "a").click();
  await expect(tab(page, "card-tabs-region", "b")).toHaveAttribute("aria-selected", "true");
  await region(page, "initial");
  await expect(tab(page, "card-tabs-region", "a")).toHaveAttribute("aria-selected", "true");
  await tab(page, "card-tabs-region", "b").click();
  await region(page, "missing-controlled");
  await expect(
    page.locator('#card-tabs-region-tabs [role="tab"][aria-selected="true"]'),
  ).toHaveCount(0);
  await region(page, "remove-b");
  await expect(tab(page, "card-tabs-region", "c")).toHaveAttribute("aria-selected", "true");
  await region(page, "controlled");
  await region(page, "missing-controlled");
  await tab(page, "card-tabs-region", "a").click();
  await expect(
    page.locator('#card-tabs-region-tabs [role="tab"][aria-selected="true"]'),
  ).toHaveCount(0);
  await region(page, "remove-b");
  await expect(tab(page, "card-tabs-region", "a")).toHaveAttribute("aria-selected", "true");
  await region(page, "reset");
  await expect(tab(page, "card-tabs-region", "a")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#card-tabs-region-draft")).toHaveValue("切换后保留草稿");
  await page.locator("#card-tabs-region-draft").fill("unchanged after error");
  await region(page, "bad", 500);
  await expect(page.locator("#card-tabs-region-draft")).toHaveValue("unchanged after error");
  await region(page, "empty");
  await expect(page.locator("#card-tabs-region")).toHaveCount(0);
  await region(page, "initial");
  await expect(tab(page, "card-tabs-region", "a")).toHaveAttribute("aria-selected", "true");
  expect(errors.filter((e) => !e.includes("500"))).toEqual([]);
});

test("Card controlled proposal rolls back after a pane write failure and supports a legal retry", async ({
  page,
}) => {
  const errors = await open(page);
  const callbacks: string[] = [];
  page.on("request", (r) => {
    const pathname = new URL(r.url()).pathname;
    if (["/actions/card-tab-click", "/actions/card-tab-change"].includes(pathname))
      callbacks.push(pathname);
  });
  await region(page, "controlled");
  await expect(tab(page, "card-tabs-region", "b")).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => {
    const original = Element.prototype.setAttribute;
    let armed = true;
    const fault = function (this: Element, name: string, value: string) {
      original.call(this, name, value);
      if (armed && this.id === "card-tabs-region-tabs-panel-b" && name === "aria-hidden") {
        armed = false;
        throw Error("intentional Card Tabs proposal pane write failure");
      }
    };
    Element.prototype.setAttribute = fault;
    (
      globalThis as typeof globalThis & { __cardTabsProposalFault?: () => void }
    ).__cardTabsProposalFault = () => {
      Element.prototype.setAttribute = original;
    };
  });
  await tab(page, "card-tabs-region", "a").click();
  await expect
    .poll(() => errors.some((e) => e.includes("intentional Card Tabs proposal pane write failure")))
    .toBe(true);
  await page.evaluate(() => {
    const state = globalThis as typeof globalThis & { __cardTabsProposalFault?: () => void };
    if (!state.__cardTabsProposalFault) throw Error("missing proposal fault cleanup");
    state.__cardTabsProposalFault();
    delete state.__cardTabsProposalFault;
  });
  await expect(tab(page, "card-tabs-region", "b")).toHaveAttribute("aria-selected", "true");
  expect(callbacks).toEqual([]);
  await expect(page.locator("#card-tabs-last")).toHaveValue("尚未切换");
  await region(page, "initial");
  await expect(tab(page, "card-tabs-region", "b")).toHaveAttribute("aria-selected", "true");
  await region(page, "controlled");
  await tab(page, "card-tabs-region", "a").click();
  await expect(page.locator("#card-tabs-last")).toHaveValue("a");
  expect(callbacks).toEqual(["/actions/card-tab-click", "/actions/card-tab-change"]);
  await region(page, "initial");
  await expect(tab(page, "card-tabs-region", "a")).toHaveAttribute("aria-selected", "true");
  expect(errors.every((e) => e.includes("intentional Card Tabs proposal pane write failure"))).toBe(
    true,
  );
});

test("Card public destroy and double mount preserve the nested Tabs node and input range", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#card-tabs-basic-draft").fill("public nested draft");
  const actual = await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("card-tabs-basic");
    const tabs = document.getElementById("card-tabs-basic-tabs");
    const input = document.getElementById("card-tabs-basic-draft");
    if (!script || !(root instanceof HTMLElement) || !tabs || !(input instanceof HTMLInputElement))
      throw Error("nested public owner missing");
    const runtime = await import(script.src);
    input.focus();
    input.setSelectionRange(2, 7);
    await runtime.destroy(root);
    await runtime.mount(root);
    const once = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML);
    await runtime.mount(root);
    return {
      once,
      twice: [...document.head.querySelectorAll("style")].map((n) => n.outerHTML),
      sameTabs: tabs === document.getElementById("card-tabs-basic-tabs"),
      sameInput: input === document.getElementById("card-tabs-basic-draft"),
      value: input.value,
      range: [input.selectionStart, input.selectionEnd],
    };
  });
  expect(actual.sameTabs).toBe(true);
  expect(actual.sameInput).toBe(true);
  expect(actual.value).toBe("public nested draft");
  expect(actual.range).toEqual([2, 7]);
  expect(actual.twice).toEqual(actual.once);
  await tab(page, "card-tabs-basic", "b").click();
  await tab(page, "card-tabs-basic", "a").click();
  await expect(page.locator("#card-tabs-basic-draft")).toHaveValue("public nested draft");
  expect(errors).toEqual([]);
});

test("Card Tabs supports the same actual controls in a simulated touch viewport", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const errors = await open(page);
    await tab(page, "card-tabs-basic", "b").tap();
    await expect(tab(page, "card-tabs-basic", "b")).toHaveAttribute("aria-selected", "true");
    await page.locator("#card-tabs-dark").tap();
    await expect(page.locator("#card-tabs-overflow")).toHaveCSS(
      "background-color",
      "rgb(20, 20, 20)",
    );
    const more = page.locator("#card-tabs-overflow-tabs-more");
    await expect(more).toBeVisible();
    await more.tap();
    await expect(more).toBeFocused();
    await page.keyboard.press("ArrowDown");
    const menu = page.locator("#card-tabs-overflow-tabs-more-popup[role=listbox]");
    await expect(menu).toBeVisible();
    const geometry = await page.locator("#card-tabs-overflow").evaluate((card) => {
      const demo = card.closest(".demo-card");
      const title = card.querySelector(".ant-card-head-title");
      const body = card.querySelector(".ant-card-body");
      if (!(demo instanceof HTMLElement) || !title || !body) {
        throw Error("missing Card demo geometry");
      }
      const bounds = demo.getBoundingClientRect();
      return {
        scrollLeft: demo.scrollLeft,
        cropped: [card, title, body].some((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left < bounds.left || rect.right > bounds.right;
        }),
      };
    });
    expect(geometry).toEqual({ scrollLeft: 0, cropped: false });
    const popup = await menu.boundingBox();
    if (!popup) throw Error("missing More popup geometry");
    expect(popup.x).toBeGreaterThanOrEqual(0);
    expect(popup.x + popup.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
