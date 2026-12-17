import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Entry = {
  path: string;
  data: Record<string, unknown>;
  finished: boolean;
  status?: number;
  body?: string;
  failure?: string;
};
type NormalWindow = Window & { listyNormal: { errors: string[]; csp: string[] } };
type Locator = ReturnType<Page["locator"]>;
async function scroll(page: Page, node: Locator, mobile: boolean) {
  await node.scrollIntoViewIfNeeded();
  if (!mobile) {
    await node.hover();
    await page.mouse.wheel(0, 480);
    return;
  }
  const box = await node.boundingBox();
  if (!box) throw Error("missing actual Listy touch holder");
  const cdp = await page.context().newCDPSession(page),
    x = box.x + box.width / 2,
    y = box.y + box.height * 0.8;
  try {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (let i = 1; i <= 6; i++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - (box.height * 0.65 * i) / 6, id: 1 }],
      });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}
for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  const mobile = viewport.width === 390;
  test.describe(`Listy normal ${viewport.width} development`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile, timezoneId: "UTC" });
    test("six Go list demonstrations, true scroll/touch, Ref and virtual Input lifecycle", async ({
      page,
    }) => {
      test.setTimeout(45_000);
      const errors: string[] = [],
        ledger: Entry[] = [],
        screenshots: string[] = [],
        completed: string[] = [],
        entries = new WeakMap<object, Entry>();
      const root = (name: string) => page.locator(`#listy-normal-${name}`),
        holder = (name: string) => root(name).locator(".ant-listy-holder");
      const activate = async (node: Locator) => {
        if (mobile) await node.tap();
        else {
          await node.click();
          await page.mouse.move(10, 10);
        }
      };
      const snapshot = async (name: string) => {
        await page.locator(`#listy-${name}`).scrollIntoViewIfNeeded();
        await expect(page.locator(`#listy-${name} h3`)).toBeInViewport();
        const file = test.info().outputPath(`listy-${name}-${viewport.width}.png`);
        await page.screenshot({ path: file, caret: "initial" });
        screenshots.push(file);
      };
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => recordConsoleError(message, errors));
      page.on("request", (request) => {
        if (request.method() !== "POST") return;
        const entry: Entry = {
          path: new URL(request.url()).pathname,
          data: request.postDataJSON(),
          finished: false,
        };
        entries.set(request, entry);
        ledger.push(entry);
      });
      page.on("response", async (response) => {
        const entry = entries.get(response.request());
        if (!entry) return;
        entry.status = response.status();
        try {
          entry.body = (await response.body()).toString();
        } catch (error) {
          entry.failure = String(error);
        }
      });
      page.on("requestfinished", (request) => {
        const entry = entries.get(request);
        if (entry) entry.finished = true;
      });
      page.on("requestfailed", (request) => {
        const entry = entries.get(request);
        if (entry) entry.failure = request.failure()?.errorText ?? "unknown request failure";
      });
      await page.addInitScript(() => {
        const state = { errors: [] as string[], csp: [] as string[] };
        (window as unknown as NormalWindow).listyNormal = state;
        document.addEventListener("antgo:error", (event) =>
          state.errors.push(String((event as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (event) =>
          state.csp.push(event.violatedDirective),
        );
      });
      let passed = false,
        metrics: unknown,
        build: string | undefined;
      try {
        const response = await page.goto("/components/listy?csp=strict&fixtures=1#listy-basic");
        expect(response?.status()).toBe(200);
        expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
        await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
        build = await page
          .locator("#antgo-config")
          .evaluate((node) => JSON.parse(node.textContent ?? "{}").build as string);
        expect(build).toBeTruthy();
        if (process.env.ANTGO_LISTY_BUILD) expect(build).toBe(process.env.ANTGO_LISTY_BUILD);
        await expect(root("basic").locator(".ant-listy-holder")).toHaveCount(0);
        await expect(root("basic").locator(".ant-listy-item")).toHaveText([
          "Item 00 · source 0",
          "Item 01 · source 1",
          "Item 02 · source 2",
          "Item 03 · source 3",
          "Item 04 · source 4",
        ]);
        completed.push("default ordinary list and original item indexes");
        await snapshot("basic");
        await expect(root("grouped").locator(".ant-listy-group-section")).toHaveCount(3);
        await expect(root("grouped").locator(".ant-listy-group-header")).toHaveText([
          "Group A · 4",
          "Group B · 4",
          "Group C · 4",
        ]);
        await expect(root("grouped").locator(".ant-listy-item").nth(1)).toHaveText(
          "Item 03 · source 3",
        );
        completed.push("non-contiguous group aggregation keeps original indexes");
        const count = await root("virtual").locator(".ant-listy-item").count();
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(200);
        await scroll(page, holder("virtual"), mobile);
        await expect
          .poll(() => holder("virtual").evaluate((node) => node.scrollTop))
          .toBeGreaterThan(0);
        await expect(page.locator("#listy-normal-scroll-result")).toHaveValue("已收到 scroll");
        completed.push("actual wheel/touch virtual scroll and typed Go DOMEvent");
        await scroll(page, holder("sticky"), mobile);
        await expect
          .poll(() => holder("sticky").evaluate((node) => node.scrollTop))
          .toBeGreaterThan(0);
        await expect(root("sticky").locator(".ant-listy-group-header-fixed")).toHaveCount(1);
        await expect(root("sticky").locator(".ant-listy-group-header-fixed")).toHaveCSS(
          "position",
          "absolute",
        );
        completed.push("virtual sticky header physical portal");
        await snapshot("sticky");
        await activate(page.locator("#listy-normal-ref-item"));
        await expect(
          root("ref").getByText("Item 20 · source 20", { exact: true }),
        ).toBeInViewport();
        await activate(page.locator("#listy-normal-ref-group"));
        await expect(root("ref").getByText("Group B · 5", { exact: true })).toBeInViewport();
        await activate(page.locator("#listy-normal-ref-top"));
        await expect.poll(() => root("ref").evaluate((node) => node.scrollTop)).toBe(0);
        completed.push("Ref item, group and explicit zero coordinate");
        const draft = root("content").getByLabel("Draft row-00", { exact: true }),
          bound = root("content").getByLabel("Bound row-00", { exact: true });
        await draft.fill("当前可见 Go 草稿");
        await bound.fill("绑定模型草稿");
        await root("content").locator(".ant-listy-group-header-fixed input").fill("固定标题草稿");
        await activate(page.locator("#listy-normal-refresh"));
        await expect(page.locator("#listy-normal-revision")).toHaveText("内容版本：1");
        await expect(draft).toHaveValue("当前可见 Go 草稿");
        await expect(bound).toHaveValue("绑定模型草稿");
        await expect(root("content").locator(".ant-listy-group-header-fixed input")).toHaveValue(
          "固定标题草稿",
        );
        await activate(page.locator("#listy-normal-content-bottom"));
        await expect(root("content").getByLabel("Draft row-11", { exact: true })).toBeVisible();
        await expect(draft).toHaveCount(0);
        await activate(page.locator("#listy-normal-content-top"));
        await expect(draft).toHaveValue("Seed row-00");
        await expect(bound).toHaveValue("绑定模型草稿");
        await expect(root("content").locator(".ant-listy-group-header-fixed input")).toHaveValue(
          "Header A seed",
        );
        await snapshot("content");
        await activate(page.locator("#listy-normal-remove"));
        await expect(page.locator("#listy-normal-removed")).toHaveText("列表已移除");
        await expect(root("content")).toHaveCount(0);
        completed.push(
          "physical Go Input roles, visible Region drafts, virtual unmount reset, one bound model and removal",
        );
        await expect
          .poll(() => ledger.every((entry) => entry.finished && entry.body !== undefined))
          .toBe(true);
        expect(
          ledger.filter((entry) => entry.path === "/events/listy/normal/scroll").length,
        ).toBeGreaterThan(0);
        for (const entry of ledger) {
          expect(entry.failure, entry.path).toBeUndefined();
          expect(entry.status, entry.path).toBe(200);
          const body = JSON.parse(entry.body as string);
          expect(body.outcome).toBe("ok");
          for (const key of [
            "protocol",
            "build",
            "scope",
            "request",
            "sequence",
            "region",
            "revision",
          ])
            expect(body[key], `${entry.path}:${key}`).toEqual(entry.data[key]);
        }
        expect(errors).toEqual([]);
        metrics = await page.evaluate(() => {
          const config = document.querySelector<HTMLScriptElement>("#antgo-config"),
            ids = new Map<string, number>();
          for (const node of document.querySelectorAll("[id]"))
            ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
          return {
            audit: (window as unknown as NormalWindow).listyNormal,
            inline: document.querySelectorAll("[style]").length,
            nonce:
              !!config?.nonce &&
              [...document.querySelectorAll("style")].every(
                (node) => node.nonce === config.nonce && node.sheet !== null,
              ),
            duplicates: [...ids].filter(([, count]) => count > 1),
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
          };
        });
        expect(metrics).toMatchObject({
          audit: { errors: [], csp: [] },
          inline: 0,
          nonce: true,
          duplicates: [],
        });
        const width = metrics as { width: number; scroll: number };
        expect(width.scroll).toBe(width.width);
        passed = true;
      } finally {
        if (!passed && !page.isClosed())
          await page.screenshot({
            path: test.info().outputPath(`listy-normal-failure-${viewport.width}.png`),
          });
        await writeFile(
          test.info().outputPath("listy-normal.json"),
          JSON.stringify(
            {
              kind: "development-normal-demonstrations",
              scope:
                "Six ordinary Listy examples with real virtual lifecycle and actual touch/wheel",
              browser: "Browser plugin unavailable; repository headless Playwright",
              status: passed ? "passed" : "failed",
              viewport,
              build,
              errors,
              ledger,
              screenshots,
              completed,
              metrics,
            },
            null,
            2,
          ),
        );
      }
    });
  });
}
