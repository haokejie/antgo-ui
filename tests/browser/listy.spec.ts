import { isDeepStrictEqual } from "node:util";
import { expect, type Page, test } from "../../tools/web/testing";
import { createComponentAudit } from "./fixtures/component-audit";
import { listyNativeFactory } from "./fixtures/listy-native";

test.use({ timezoneId: "UTC" });
const { open, native, healthy, presentation, closeOracle } = createComponentAudit({
  nativeFactory: listyNativeFactory,
  query: "listy",
  httpName: "listy",
  artifactName: "listy",
  route: "/components/listy",
  host: "#listy-audit-host",
  root: ".ant-listy.__ID__-root",
  roots: "#listy-audit-host .ant-listy",
  popups: ":not(*)",
  auditWindow: "listyAudit",
  oracleWindow: "listyOracle",
  title: "Listy",
});
const root = (page: Page, id: string) => page.locator(`.ant-listy.${id}-root`);
const holder = (page: Page, id: string) => root(page, id).locator(".ant-listy-holder");
async function exact(page: Page, oracle: Page, id: string, stage: string) {
  // Hiding carets injects inline styles on every input, including the site search.
  for (const [name, side] of [
    ["go", page],
    ["native", oracle],
  ] as const)
    await side.screenshot({
      path: test.info().outputPath(`${stage}-${name}.png`),
      caret: "initial",
    });
  return presentation(page, oracle, id, stage);
}
function precision(actual: unknown, expected: unknown, stage: string) {
  expect(
    isDeepStrictEqual(actual, expected),
    `Exact Listy presentation differs; see listy-${stage}.json`,
  ).toBe(true);
}
async function refClick(page: Page, oracle: Page, id: string, button: string) {
  for (const side of [page, oracle]) {
    await side.locator(`#${id}-${button}`).click();
    await side.mouse.move(10, 10);
  }
}

test("Listy @smoke default raw list, original item indexes, Provider and empty data", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic"),
    id = "ly-basic";
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, id)).toHaveClass(/provider-root/);
      await expect(root(side, id).locator(".ant-listy-holder")).toHaveCount(0);
      await expect(root(side, id).locator(".ant-listy-item")).toHaveCount(4);
      await expect(root(side, id).locator(".ant-listy-item").first()).toHaveClass(/provider-item/);
      await expect(root(side, id).locator(".ant-listy-item").first()).toHaveClass(/local-item/);
      await expect(root(side, id).locator(".ant-listy-item").first()).toHaveCSS(
        "color",
        "rgb(90, 60, 30)",
      );
      await expect(root(side, id).locator(".ant-listy-item")).toHaveText([
        "Item 00 · source 0",
        "Item 01 · source 1",
        "Item 02 · source 2",
        "Item 03 · source 3",
      ]);
      await expect(root(side, `${id}-empty`).locator(".ant-listy-item,.ant-empty")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    const view = await exact(page, oracle, id, "basic-final");
    precision(view.actual, view.expected, "basic-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Listy non-contiguous groups, raw sticky headers and Ref item/group/zero positions", async ({
  page,
}) => {
  const run = await open(page, "groups"),
    oracle = await native(page, "groups"),
    id = "ly-groups";
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, id).locator(".ant-listy-group-section")).toHaveCount(3);
      await expect(root(side, id).locator(".ant-listy-group-header")).toHaveText([
        "Group A · 8",
        "Group B · 8",
        "Group C · 8",
      ]);
      await expect(root(side, id).locator(".ant-listy-item").nth(1)).toHaveText(
        "Item 03 · source 3",
      );
      await expect(root(side, id).locator(".ant-listy-group-header").first()).toHaveCSS(
        "position",
        "sticky",
      );
    }
    await refClick(page, oracle, id, "group");
    for (const side of [page, oracle]) {
      await expect.poll(() => root(side, id).evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      await expect(root(side, id).getByText("Group B · 8", { exact: true })).toBeInViewport();
    }
    await expect
      .poll(
        async () =>
          (await root(page, id).evaluate((node) => node.scrollTop)) ===
          (await root(oracle, id).evaluate((node) => node.scrollTop)),
      )
      .toBe(true);
    await refClick(page, oracle, id, "item");
    for (const side of [page, oracle])
      await expect(
        root(side, id).getByText("Item 09 · source 9", { exact: true }),
      ).toBeInViewport();
    await expect
      .poll(
        async () =>
          (await root(page, id).evaluate((node) => node.scrollTop)) ===
          (await root(oracle, id).evaluate((node) => node.scrollTop)),
      )
      .toBe(true);
    await refClick(page, oracle, id, "top");
    for (const side of [page, oracle])
      await expect.poll(() => root(side, id).evaluate((node) => node.scrollTop)).toBe(0);
    await healthy(page, oracle, run);
    const view = await exact(page, oracle, id, "groups-final");
    precision(view.actual, view.expected, "groups-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Listy virtual viewport, physical wheel, fixed group portal and Ref targets", async ({
  page,
}) => {
  const run = await open(page, "virtual"),
    oracle = await native(page, "virtual"),
    id = "ly-virtual";
  try {
    for (const side of [page, oracle]) {
      await expect(holder(side, id)).toHaveCount(1);
      const count = await root(side, id).locator(".ant-listy-item").count();
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(200);
      await holder(side, id).hover();
      await side.mouse.wheel(0, 480);
      await expect
        .poll(() => holder(side, id).evaluate((node) => node.scrollTop))
        .toBeGreaterThan(0);
      await expect(root(side, id).locator(".ant-listy-group-header-fixed")).toHaveCount(1);
    }
    await refClick(page, oracle, id, "item");
    for (const side of [page, oracle])
      await expect(
        root(side, id).getByText("Item 150 · source 150", { exact: true }),
      ).toBeInViewport();
    await refClick(page, oracle, id, "group");
    for (const side of [page, oracle])
      await expect(root(side, id).locator(".ant-listy-group-header-fixed")).toHaveText(
        "Group B · 5",
      );
    await refClick(page, oracle, id, "top");
    for (const side of [page, oracle]) {
      await expect.poll(() => holder(side, id).evaluate((node) => node.scrollTop)).toBe(0);
      await expect(root(side, id).getByText("Item 00 · source 0", { exact: true })).toBeVisible();
    }
    await healthy(page, oracle, run);
    const view = await exact(page, oracle, id, "virtual-final");
    precision(view.actual, view.expected, "virtual-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Listy physical Go Input roles, Region retention, virtual unmount and model preservation", async ({
  page,
}) => {
  const run = await open(page, "content-region"),
    oracle = await native(page, "content-region"),
    id = "ly-content-region";
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, id).getByLabel("Draft row-00", { exact: true })).toHaveValue(
        "Seed row-00",
      );
      await root(side, id).getByLabel("Draft row-00", { exact: true }).fill("Current Go draft");
      await root(side, id).getByLabel("Bound row-00", { exact: true }).fill("Bound model draft");
      await root(side, id)
        .locator(".ant-listy-group-header-fixed input")
        .fill("Sticky header draft");
    }
    await oracle.locator(`#${id}-refresh`).click();
    const refreshed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/listy/content-region/refresh",
    );
    await page.locator(`#${id}-refresh`).click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator(`#${id}-revision`)).toHaveText("1");
    await oracle.evaluate(() =>
      (window as unknown as { listyOracle: { release(action: string): void } }).listyOracle.release(
        "refresh",
      ),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-revision`)).toHaveText("1");
      await expect(root(side, id).getByLabel("Draft row-00", { exact: true })).toHaveValue(
        "Current Go draft",
      );
      await expect(root(side, id).getByLabel("Bound row-00", { exact: true })).toHaveValue(
        "Bound model draft",
      );
      await expect(root(side, id).locator(".ant-listy-group-header-fixed input")).toHaveValue(
        "Sticky header draft",
      );
    }
    await refClick(page, oracle, id, "bottom");
    for (const side of [page, oracle]) {
      await expect(root(side, id).getByLabel("Draft row-11", { exact: true })).toBeVisible();
      await expect(root(side, id).getByLabel("Draft row-00", { exact: true })).toHaveCount(0);
    }
    await refClick(page, oracle, id, "top");
    for (const side of [page, oracle]) {
      await expect(root(side, id).getByLabel("Draft row-00", { exact: true })).toHaveValue(
        "Seed row-00",
      );
      await expect(root(side, id).getByLabel("Bound row-00", { exact: true })).toHaveValue(
        "Bound model draft",
      );
      await expect(root(side, id).locator(".ant-listy-group-header-fixed input")).toHaveValue(
        "Header A seed",
      );
      const ids = await root(side, id)
        .locator("input[id]")
        .evaluateAll((nodes) => nodes.map((node) => node.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
    const view = await exact(page, oracle, id, "content-before-remove");
    await oracle.locator(`#${id}-remove`).click();
    const removed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/listy/content-region/remove",
    );
    await page.locator(`#${id}-remove`).click();
    expect((await removed).status()).toBe(200);
    await expect(page.locator(`#${id}-removed`)).toHaveText("Removed");
    await oracle.evaluate(() =>
      (window as unknown as { listyOracle: { release(action: string): void } }).listyOracle.release(
        "remove",
      ),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toHaveText("Removed");
      await expect(root(side, id)).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    precision(view.actual, view.expected, "content-before-remove");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Listy rejects a malformed Region while preserving the virtual input, then refreshes and scrolls", async ({
  page,
}) => {
  const id = "ly-content-region";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const events: string[] = [];
    Object.assign(window, { listyFaults: events });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      events.push(detail instanceof Error ? detail.message : String(detail));
    });
    document.addEventListener("securitypolicyviolation", (e) => events.push(e.violatedDirective));
  });
  const route = "**/actions/listy/content-region/refresh";
  await page.goto("/components/listy?audit=listy&profile=content-region&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const draft = root(page, id).getByLabel("Draft row-00", { exact: true });
  await draft.fill("Preserved draft");
  const original = await draft.elementHandle();
  await page.route(
    route,
    async (route) => {
      const response = await route.fetch(),
        result = await response.json();
      const fragment = result.fragments[0];
      fragment.html = await page.evaluate((html: string) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        const owner = template.content.querySelector<HTMLElement>('[data-antgo-component="listy"]');
        if (!owner) throw Error("missing Listy response owner");
        owner.dataset.antgoPrefix = "";
        return template.innerHTML;
      }, fragment.html);
      await route.fulfill({ response, json: result });
    },
    { times: 1 },
  );
  const trigger = page.locator(`#${id}-refresh`);
  await trigger.click();
  const faults = () => page.evaluate(() => Reflect.get(window, "listyFaults") as string[]);
  await expect.poll(faults).toHaveLength(1);
  expect((await faults())[0]).toContain("missing or invalid component prefix");
  await expect(page.locator("#listy-audit-region")).toHaveAttribute("data-antgo-revision", "1");
  expect(await draft.evaluate((node, original) => node === original, original)).toBe(true);
  await expect(draft).toHaveValue("Preserved draft");
  await trigger.click();
  await expect(page.locator("#listy-audit-region")).toHaveAttribute("data-antgo-revision", "2");
  await expect(draft).toHaveValue("Preserved draft");
  await page.locator(`#${id}-bottom`).click();
  await expect(draft).toHaveCount(0);
  await page.locator(`#${id}-top`).click();
  await expect(draft).toBeVisible();
  expect(await faults()).toHaveLength(1);
  expect(errors).toEqual([]);
});
