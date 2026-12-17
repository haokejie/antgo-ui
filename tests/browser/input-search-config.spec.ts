import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type Part = {
  target: string;
  attributes: Record<string, string>;
  rect: { width: number; height: number };
  computed: { cssObject: string };
};
type Snapshot = { input: { value: string; disabled: boolean }; parts: Part[] };
const oracle = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/input-search-config-clone.json"), "utf8"),
) as {
  cssObjects: Record<string, Record<string, string>>;
  rows: {
    id: string;
    input: { customButton?: unknown };
    referenceOnly: string | null;
    settledCSR: Snapshot;
  }[];
  dynamics: {
    id: string;
    input: { actions: { op: string; value?: unknown }[] };
    steps: { index: number; snapshot: Snapshot }[];
  }[];
};
const staticRows = oracle.rows.filter((row) => !row.referenceOnly && !row.input.customButton);
if (staticRows.length !== 27) throw Error("sealed Search config scope changed");
async function open(page: Page, id: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const response = await page.goto(`/components/input?csp=strict&search-config-audit=${id}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function nodeFor(page: Page, part: string) {
  const selectors: Record<string, string> = {
    root: "#native-input-search",
    input: "#native-input",
    prefix: '[data-antgo-part="input-prefix"]',
    suffix: '[data-antgo-part="input-suffix"]',
    clear: '[data-antgo-part="input-clear-icon"]',
    count: '[data-antgo-part="input-count"]',
    button: "#native-input-search-button",
    "button-icon": '#native-input-search-button [data-antgo-part~="button-icon"]',
    "button-content": '#native-input-search-button [data-antgo-part="button-content"]',
  };
  if (part === "input-root")
    return page.locator(
      (await page.locator("#native-input-root").count()) ? "#native-input-root" : "#native-input",
    );
  const selector = selectors[part];
  if (!selector) throw Error(`unknown native part ${part}`);
  return page.locator(selector);
}
async function compare(page: Page, snapshot: Snapshot) {
  await expect(page.locator("#native-input")).toHaveValue(snapshot.input.value);
  if (snapshot.input.disabled) await expect(page.locator("#native-input")).toBeDisabled();
  else await expect(page.locator("#native-input")).toBeEnabled();
  for (const part of snapshot.parts) {
    const node = await nodeFor(page, part.target);
    const css = oracle.cssObjects[part.computed.cssObject];
    if (!css) throw Error("sealed CSS missing");
    for (const property of [
      "color",
      "background-color",
      "border-top-color",
      "font-weight",
      "opacity",
      "font-size",
      "box-sizing",
      "pointer-events",
      "list-style-type",
    ]) {
      const expected = css[property];
      if (expected !== undefined) await expect(node).toHaveCSS(property, expected);
    }
    await expect
      .poll(async () => (await node.boundingBox())?.width, { message: part.target })
      .toBeCloseTo(part.rect.width, 1);
    await expect
      .poll(async () => (await node.boundingBox())?.height, { message: part.target })
      .toBeCloseTo(part.rect.height, 1);
    for (const cls of (part.attributes.class ?? "")
      .split(/\s+/)
      .filter((value) => /^(ctx-|local-|fn-|button-provider)/.test(value))) {
      expect(
        await node.evaluate((node, cls) => node.classList.contains(cls), cls),
        `${part.target}:${cls}`,
      ).toBe(true);
    }
  }
}
for (const row of staticRows)
  test(`Search independent defaults and nested semantics: ${row.id}`, {
    tag: "@chromium-fixture",
  }, async ({ page }) => {
    const errors = await open(page, row.id);
    await compare(page, row.settledCSR);
    expect(errors).toEqual([]);
  });

for (const id of [
  "provider-replacement",
  "semantic-disabled-switch",
  "semantic-enter-button-switch",
  "form-variant-switch",
]) {
  test(`Search config transitions preserve canonical input state: ${id}`, {
    tag: "@chromium-fixture",
  }, async ({ page }) => {
    const sequence = oracle.dynamics.find((row) => row.id === id);
    if (!sequence) throw Error("native sequence missing");
    const errors = await open(page, id);
    const localIdentity = id === "semantic-disabled-switch" || id === "form-variant-switch";
    if (localIdentity)
      await page.evaluate(() => {
        (globalThis as unknown as { search70Native: Element | null }).search70Native =
          document.getElementById("native-input");
      });
    for (const step of sequence.steps) {
      const action = sequence.input.actions[step.index];
      if (!action) throw Error("native action missing");
      if (action.op === "focus") await page.locator("#native-input").focus();
      else if (action.op === "fill") await page.locator("#native-input").fill(String(action.value));
      else if (action.op === "patch") {
        await page
          .locator(`#search70-action-${step.index}`)
          .evaluate((node) => (node as HTMLElement).click());
      } else if (action.op === "click-button")
        await page.locator("#native-input-search-button").click();
      else if (action.op === "enter") await page.locator("#native-input").press("Enter");
      else throw Error(`unmapped action ${action.op}`);
      await compare(page, step.snapshot);
      if (localIdentity)
        expect(
          await page
            .locator("#native-input")
            .evaluate(
              (node) =>
                node ===
                (globalThis as unknown as { search70Native: Element | null }).search70Native,
            ),
        ).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}

test("Search source-only selector namespace preserves style declaration literals", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/components/input?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const root = page.locator("#search70-demo-search");
  expect(
    (
      await root.evaluate((node) => getComputedStyle(node).getPropertyValue("--marker-literal"))
    ).trim(),
  ).toBe('"data-antgo-semantic-owner"');
  await page.locator("#search70-filled").click();
  await expect(root).toHaveAttribute("data-antgo-search-state", "false:filled");
  await expect(page.locator("#search70-demo-search-button")).toHaveClass(/fn-search-button-filled/);
  await expect(page.locator("#search70-loading-owner-search-button")).toHaveClass(
    /ant-btn-loading/,
  );
  await expect(
    page.locator('#search70-loading-owner-search-button [data-antgo-part~="button-loading-icon"]'),
  ).toHaveClass(/ant-btn-loading-icon/);
  await page.locator("#search70-toggle-disabled").check();
  await expect(root).toHaveAttribute("data-antgo-search-state", "true:filled");
  await expect(page.locator("#search70-demo")).toBeDisabled();
  await page.locator("#search70-toggle-disabled").uncheck();
  await page.locator("#search70-outlined").click();
  await expect(page.locator("#search70-demo-search-button")).not.toHaveClass(
    /ant-input-search-btn-filled/,
  );
  await expect(page.locator("#search70-loading-owner-search-button")).toHaveClass(
    /ant-btn-loading/,
  );
  await expect(
    page.locator('#search70-loading-owner-search-button [data-antgo-part~="button-loading-icon"]'),
  ).toHaveClass(/ant-btn-loading-icon/);
  expect(errors).toEqual([]);
});

test("Search nested shallow replacement keeps independent Button defaults and clears empty CSS", async ({
  page,
}) => {
  const errors = await open(page, "button-provider-clear");
  const button = page.locator("#native-input-search-button");
  await expect(button).toHaveCSS("color", "rgb(11, 22, 33)");
  await expect(button).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(button).toHaveCSS("border-top-color", "rgb(217, 217, 217)");
  expect(errors).toEqual([]);
});

test("Button private semantic parts do not inherit ancestor Divider content declarations", async ({
  page,
}) => {
  const errors = await open(page, "button-nested-divider");
  await expect(page.locator('#search70-divider [data-antgo-semantic-part="content"]')).toHaveCSS(
    "padding",
    "8px",
  );
  const content = page.locator('#search70-nested-button [data-antgo-part="button-content"]');
  await expect(content).toHaveCSS("padding", "0px");
  await expect(content).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(errors).toEqual([]);
});

test("Search rejects a truncated finite state declaration before public remount", async ({
  page,
}) => {
  const errors = await open(page, "semantic-function-explicit-enabled");
  const result = await page.evaluate(async () => {
    const input = document.getElementById("native-input");
    const root = input?.closest<HTMLElement>('[data-antgo-component="input"]');
    const search = document.getElementById("native-input-search");
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!root || !search || !entry) throw Error("missing Search fixture");
    const runtime = await import(entry);
    await runtime.destroy(root);
    search.dataset.antgoSearchState = "false";
    try {
      await runtime.mount(root);
      return "accepted";
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(result).toContain("finite semantics");
  expect(errors).toEqual([]);
});
