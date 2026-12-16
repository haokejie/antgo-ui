import { isDeepStrictEqual } from "node:util";
import { logicalSubmission } from "../../components/form/projection";
import { type JSONValue, parseCodec } from "../../internal/browser/generated/protocol";
import { expect, type Page, test } from "../../tools/web/testing";
import { cascaderNativeFactory } from "./fixtures/cascader-native";
import { alignAuditViewport, createComponentAudit } from "./fixtures/component-audit";

const { open, native, healthy, presentation, closeOracle } = createComponentAudit({
  nativeFactory: cascaderNativeFactory,
  query: "cascader",
  httpName: "cascader",
  artifactName: "cascader",
  route: "/components/cascader",
  host: "#cascader-audit-host",
  root: ".__ID__-root",
  roots: "#cascader-audit-host .ant-cascader,#cascader-audit-host .ant-cascader-panel",
  popups: ".ant-cascader-dropdown",
  auditWindow: "cascaderAudit",
  oracleWindow: "cascaderOracle",
  title: "Cascader",
});

const root = (page: Page, id: string) => page.locator(`.${id}-root`);
const popup = (page: Page) => page.locator(".ant-cascader-dropdown:visible");
const row = (page: Page, text: string) =>
  popup(page)
    .locator(".ant-cascader-menu-item")
    .filter({ hasText: new RegExp(`^${text}$`) });

async function settle(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll(".ant-select,.ant-select-dropdown")].reduce(
          (total, node) =>
            total +
            node.getAnimations({ subtree: true }).filter((animation) => {
              const timing = animation.effect?.getComputedTiming();
              return (
                timing &&
                Number.isFinite(timing.endTime) &&
                (animation.pending || animation.playState === "running")
              );
            }).length,
          0,
        ),
      ),
    )
    .toBe(0);
}

async function exact(page: Page, oracle: Page, id: string, stage: string) {
  await alignAuditViewport(page, oracle, "#cascader-audit-host");
  for (const [name, side] of [
    ["go", page],
    ["native", oracle],
  ] as const) {
    await settle(side);
    await side.screenshot({
      caret: "initial",
      path: test.info().outputPath(`${stage}-${name}.png`),
    });
  }
  return presentation(page, oracle, id, stage);
}

function precision(result: { actual: unknown; expected: unknown }, stage: string) {
  expect(
    isDeepStrictEqual(result.actual, result.expected),
    `Exact Cascader presentation differs; see cascader-${stage}.json`,
  ).toBe(true);
}

async function choose(page: Page, id: string, parent: string, child: string) {
  await root(page, id).click();
  await expect(popup(page)).toHaveCount(1);
  // rc-trigger's prepare frame is measurable. The next frame scales the
  // popup to zero, so a pointer press during prepare can miss its release.
  await expect(popup(page)).not.toHaveClass(
    /-(?:enter|appear|leave)-(?:prepare|start|active)(?:\s|$)/,
  );
  await expect(row(page, id === "ca-controlled" ? "Beta" : "Alpha")).toHaveClass(
    /-menu-item-active/,
  );
  await row(page, parent).click();
  await expect(row(page, parent)).toHaveClass(/-menu-item-active/);
  await row(page, child).click();
  await expect(popup(page)).toHaveCount(0);
}

test("Cascader @smoke single paths, keyboard, clear, controlled values and hover expansion", async ({
  page,
}) => {
  const run = await open(page, "single"),
    oracle = await native(page, "single");
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, "ca-single")).toHaveClass(/ca-provider-root/);
      await expect(root(side, "ca-single")).toHaveClass(/ca-local-root/);
      await expect(root(side, "ca-single")).toHaveCSS("letter-spacing", "0.2px");
      await expect(root(side, "ca-single").locator(".ant-select-content")).toHaveText(
        "Projects / Alpha",
      );
      await root(side, "ca-single").click();
      await expect(popup(side)).toHaveCount(1);
      await expect(popup(side)).toHaveClass(/ca-provider-popup/);
      await expect(popup(side)).toHaveClass(/ca-local-popup/);
      await expect(row(side, "Alpha")).toHaveClass(/ca-local-option/);
      await expect(row(side, "Alpha")).toHaveCSS("font-weight", "500");
      await expect(row(side, "Alpha")).toHaveClass(/ca-provider-option/);
      await expect(popup(side)).not.toHaveClass(/-(enter|appear)-active/);
      await side.locator("#ca-single").press("ArrowDown");
      await expect(row(side, "Beta")).toHaveClass(/-menu-item-active/);
      await side.locator("#ca-single").press("Enter");
      await expect(popup(side)).toHaveCount(0);
      await expect(root(side, "ca-single").locator(".ant-select-content")).toHaveText(
        "Projects / Beta",
      );
      await root(side, "ca-single").hover();
      await root(side, "ca-single").locator(".ant-select-clear").click();
      await expect(root(side, "ca-single").locator(".ant-select-placeholder")).toBeVisible();
      await expect(popup(side)).toHaveCount(0);
      await choose(side, "ca-controlled", "Other", "Gamma");
      await expect(root(side, "ca-controlled").locator(".ant-select-content")).toHaveText(
        "Projects / Beta",
      );
      await root(side, "ca-hover").click();
      await expect(popup(side)).toHaveCount(1);
      await row(side, "Projects").hover();
      await row(side, "Beta").click();
      await expect(root(side, "ca-hover").locator(".ant-select-content")).toHaveText(
        "Projects / Beta",
      );
      await side.locator("#ca-outside").click();
      await side.mouse.move(10, 10);
    }
    await healthy(page, oracle, run);
    precision(await exact(page, oracle, "ca-single", "single-final"), "single-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Cascader multiple conduction, half checked parents, SHOW_CHILD and physical tag removal", async ({
  page,
}) => {
  const run = await open(page, "multiple"),
    oracle = await native(page, "multiple");
  try {
    for (const side of [page, oracle]) {
      await root(side, "ca-multiple").click();
      await expect(popup(side)).toHaveCount(1);
      await expect(row(side, "Projects").locator(".ant-cascader-checkbox")).toHaveClass(
        /ant-cascader-checkbox-indeterminate/,
      );
      await row(side, "Projects").click();
      await row(side, "Beta").locator(".ant-cascader-checkbox").click();
      await expect(row(side, "Projects").locator(".ant-cascader-checkbox")).toHaveClass(
        /ant-cascader-checkbox-checked/,
      );
      await expect(row(side, "Disabled")).toHaveClass(/ant-cascader-menu-item-disabled/);
      await expect(row(side, "Checkbox disabled").locator(".ant-cascader-checkbox")).toHaveClass(
        /ant-cascader-checkbox-disabled/,
      );
      await side.locator("#ca-outside").click();
      await expect(
        root(side, "ca-multiple").locator(".ant-select-selection-item-content"),
      ).toHaveText("Projects");
      await root(side, "ca-multiple").locator(".ant-select-selection-item-remove").click();
      await expect(root(side, "ca-multiple").locator(".ant-select-selection-item")).toHaveCount(0);
      await expect(root(side, "ca-child").locator(".ant-select-selection-item-content")).toHaveText(
        ["Alpha", "Beta"],
      );
      await root(side, "ca-child").locator(".ant-select-selection-item-remove").last().click();
      await expect(root(side, "ca-child").locator(".ant-select-selection-item-content")).toHaveText(
        "Alpha",
      );
      await side.locator("#ca-outside").click();
      await side.mouse.move(10, 10);
    }
    await healthy(page, oracle, run);
    precision(await exact(page, oracle, "ca-multiple", "multiple-final"), "multiple-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Cascader search paths, RTL and standalone single/multiple Panels", async ({ page }) => {
  const run = await open(page, "search-panel"),
    oracle = await native(page, "search-panel");
  try {
    for (const side of [page, oracle]) {
      await expect(root(side, "ca-search")).toHaveClass(/ant-select-rtl/);
      await side.locator("#ca-search").fill("Beta");
      await expect(popup(side).locator(".ant-cascader-menu-item")).toHaveCount(1);
      await expect(popup(side).locator(".ant-cascader-menu-item-keyword")).toHaveText("Beta");
      await popup(side).locator(".ant-cascader-menu-item").click();
      await expect(root(side, "ca-search").locator(".ant-select-content")).toHaveText(
        "Projects / Beta",
      );
      await expect(root(side, "ca-panel").locator("input")).toHaveCount(0);
      await expect(root(side, "ca-panel-multiple").locator("input")).toHaveCount(0);
      await root(side, "ca-panel").getByText("Other", { exact: true }).click();
      await root(side, "ca-panel").getByText("Gamma", { exact: true }).click();
      await expect(
        root(side, "ca-panel").locator(".ant-cascader-menu-item-active").last(),
      ).toHaveText("Gamma");
      await root(side, "ca-panel-multiple").getByText("Projects", { exact: true }).click();
      await root(side, "ca-panel-multiple")
        .locator(".ant-cascader-menu-item")
        .filter({ hasText: /^Beta$/ })
        .locator(".ant-cascader-checkbox")
        .click();
      await side.locator("#ca-outside").click();
      await side.mouse.move(10, 10);
    }
    await healthy(page, oracle, run);
    precision(await exact(page, oracle, "ca-search", "search-panel-final"), "search-panel-final");
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Cascader Bind, Form, Ref, real Go Input and Region retention/destruction", async ({
  page,
}) => {
  const run = await open(page, "content-region"),
    oracle = await native(page, "content-region");
  const formCodec = parseCodec(
    await page.locator("#ca-form-owner").evaluate((node) => {
      const raw = node.getAttribute("data-antgo-props");
      if (raw === null) throw Error("missing actual Cascader Form configuration");
      return JSON.parse(raw).codec;
    }),
  );
  try {
    for (const side of [page, oracle]) {
      await side.getByLabel("Cascader Go draft", { exact: true }).fill("Retained Go draft");
      await side.locator("#ca-set").click();
      await expect(root(side, "ca-bound").locator(".ant-select-content")).toHaveText(
        "Other / Gamma",
      );
      await side.locator("#ca-focus").click();
      await expect(side.locator("#ca-bound")).toBeFocused();
      await side.locator("#ca-blur").click();
      await expect(side.locator("#ca-bound")).not.toBeFocused();
      await choose(side, "ca-form", "Other", "Gamma");
      await side.locator("#ca-submit").click();
    }
    await oracle.locator("#ca-refresh").click();
    const refreshed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/cascader/content-region/refresh",
    );
    await page.locator("#ca-refresh").click();
    expect((await refreshed).status()).toBe(200);
    await expect(page.locator("#ca-revision")).toHaveText("1");
    await oracle.evaluate(() =>
      (
        window as unknown as {
          cascaderOracle: { release(action: string): void };
        }
      ).cascaderOracle.release("refresh"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("#ca-revision")).toHaveText("1");
      await expect(side.getByLabel("Cascader Go draft", { exact: true })).toHaveValue(
        "Retained Go draft",
      );
      await expect(
        root(side, "ca-content").getByText("Beta revised", { exact: true }),
      ).toBeVisible();
      await expect(root(side, "ca-form").locator(".ant-select-content")).toHaveText(
        "Other / Gamma",
      );
      await side.locator("#ca-reset").click();
      await expect(root(side, "ca-form").locator(".ant-select-content")).toHaveText(
        "Projects / Alpha",
      );
      await side.locator("#ca-outside").click();
      await side.mouse.move(10, 10);
    }
    const view = await exact(page, oracle, "ca-bound", "content-before-remove");
    await oracle.locator("#ca-remove").click();
    const removed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/actions/cascader/content-region/remove",
    );
    await page.locator("#ca-remove").click();
    expect((await removed).status()).toBe(200);
    await oracle.evaluate(() =>
      (
        window as unknown as {
          cascaderOracle: { release(action: string): void };
        }
      ).cascaderOracle.release("remove"),
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("#ca-removed")).toHaveText("Removed");
      await expect(side.getByLabel("Cascader Go draft", { exact: true })).toHaveCount(0);
      await expect(popup(side)).toHaveCount(0);
    }
    await healthy(page, oracle, run, (entry) => {
      if (entry.name !== "finish") return entry;
      if (!entry.data || typeof entry.data !== "object" || !("values" in entry.data))
        throw Error("missing actual Cascader Form submission values");
      return {
        ...entry,
        data: {
          ...entry.data,
          values: logicalSubmission(formCodec, entry.data.values as JSONValue),
        },
      };
    });
    precision(view, "content-before-remove");
  } finally {
    await closeOracle(oracle, run);
  }
});
