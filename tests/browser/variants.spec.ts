import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

const dynamic = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/variants-dynamic.json"), "utf8"),
) as {
  stateCount: number;
  cases: {
    id: string;
    states: unknown[];
    snapshots: {
      hooks: { card: { variant: string }; input: { variant: string } };
      card: { background: string };
      input: {
        sameNode: boolean;
        value: string;
        focused: boolean;
        selectionStart: number;
        selectionEnd: number;
        selectionDirection: string;
      };
    }[];
  }[];
};
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const response = await page.goto("/configuration/variants?csp=strict");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("h1")).toHaveText("Variant 外观与继承");
  return errors;
}
for (const [sequence, id, button] of [
  ["global-four-preserves-input", "variant-global", "variant-global-"],
  ["form-four-preserves-input", "variant-form-preview", "variant-form-"],
] as const)
  test(`${sequence}: native draft/focus/range with local public actions`, async ({ page }) => {
    const errors = await open(page);
    const c = dynamic.cases.find((c) => c.id === sequence);
    if (!c || dynamic.stateCount !== 26) throw Error("missing native sequence");
    await page.locator(`#${button}outlined`).evaluate((n) => (n as HTMLElement).click());
    await page.locator(`#${id}-input`).fill("user draft survives variant");
    await page.locator(`#${id}-input`).evaluate((input) => {
      const n = input as HTMLInputElement;
      n.setSelectionRange(2, 9, "backward");
      (globalThis as unknown as { variantNode: Element }).variantNode = n;
    });
    for (const snapshot of c.snapshots) {
      await page
        .locator(`#${button}${snapshot.hooks.input.variant}`)
        .evaluate((n) => (n as HTMLElement).click());
      await expect(page.locator(`#${id}-input-root`)).toHaveAttribute(
        "data-antgo-input-variant",
        snapshot.hooks.input.variant,
      );
      await expect(page.locator(`#${id}-card`)).toHaveClass(
        new RegExp(`go-variant-${snapshot.hooks.card.variant}`),
      );
      const actual = await page.locator(`#${id}-input`).evaluate((input) => {
        const n = input as HTMLInputElement;
        return {
          sameNode: (globalThis as unknown as { variantNode: Element }).variantNode === n,
          value: n.value,
          focused: document.activeElement === n,
          selectionStart: n.selectionStart,
          selectionEnd: n.selectionEnd,
          selectionDirection: n.selectionDirection,
        };
      });
      expect(actual).toEqual({
        sameNode: snapshot.input.sameNode,
        value: snapshot.input.value,
        focused: snapshot.input.focused,
        selectionStart: snapshot.input.selectionStart,
        selectionEnd: snapshot.input.selectionEnd,
        selectionDirection: snapshot.input.selectionDirection,
      });
      await expect(page.locator(`#${id}-card > [data-antgo-semantic-part=body]`)).toHaveClass(
        /ant-card-body/,
      );
    }
    expect(errors).toEqual([]);
    await expect(page.locator("[style]")).toHaveCount(0);
  });
test("clearing raw Form resumes the current global value and HTTP Region captures current raw owner", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#variant-global-underlined").click();
  await page.locator("#variant-form-borderless").click();
  await expect(page.locator("#variant-global-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "underlined",
  );
  await expect(page.locator("#variant-form-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "borderless",
  );
  await page.locator("#variant-form-clear").click();
  await expect(page.locator("#variant-form-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "underlined",
  );
  const request = page.waitForRequest((r) => r.url().endsWith("/actions/variant-region"));
  const response = page.waitForResponse((r) => r.url().endsWith("/actions/variant-region"));
  await page.locator("#variant-region-refresh").fill("refresh current undefined");
  const req = await request;
  expect((await response).status()).toBe(200);
  await expect(page.locator("#variant-region")).toHaveAttribute("data-antgo-revision", "2");
  const frame = req.postDataJSON().context.layouts["variant-region"];
  expect(frame.formVariant).toEqual({ owner: "variant-form", variant: "" });
  await expect(page.locator("#variant-region-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "underlined",
  );
  await expect(page.locator("#variant-region-preview-card")).toHaveClass(/go-variant-underlined/);
  expect(errors).toEqual([]);
});
test("Unique origin outside Form stays borderless through local Form changes and real HTTP replacement", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#variant-unique-change").click();
  const request = page.waitForRequest((r) => r.url().endsWith("/actions/variant-region"));
  const response = page.waitForResponse((r) => r.url().endsWith("/actions/variant-region"));
  await page.locator("#variant-unique-refresh").fill("replace origin");
  const req = await request;
  const reply = await response;
  expect(reply.status()).toBe(200);
  const payload = await reply.json();
  await expect(page.locator("#variant-unique-region")).toHaveAttribute("data-antgo-revision", "2");
  const frame = req.postDataJSON().context.layouts["variant-unique-region"];
  expect(frame.formVariant).toEqual({ owner: "variant-unique-form", variant: "underlined" });
  expect(frame.tooltipProvider.formVariant).toBeUndefined();
  await page.locator("#variant-unique-button").click();
  await expect(page.locator('[role="tooltip"] [data-antgo-component="input"]')).toBeVisible();
  await expect(page.locator('[role="tooltip"] [data-antgo-component="input"]')).toHaveAttribute(
    "data-antgo-input-variant",
    "borderless",
  );
  await expect(page.locator('[role="tooltip"] [data-antgo-card-kind="card"]')).toHaveClass(
    /go-variant-borderless/,
  );
  const theme = await page
    .locator('[role="tooltip"] [data-antgo-component="input"]')
    .getAttribute("data-antgo-theme");
  const fragment = payload.fragments.find(
    (f: { region: string }) => f.region === "variant-unique-region",
  );
  const scope = fragment.themes.find(
    (s: { definition: { id: string } }) => s.definition.id === theme,
  );
  expect(scope?.definition.owner).toBe("variant-unique-region");
  expect(scope?.definition.parent).toBe(frame.tooltipProvider.theme);
  await expect(page.locator('[role="tooltip"] [data-antgo-component="input"]')).toHaveCSS(
    "font-size",
    "13px",
  );
  await expect(page.locator('[role="tooltip"]')).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(page.locator('[role="tooltip"] [data-antgo-component="input"]')).toHaveCSS(
    "color",
    "rgba(0, 0, 0, 0.88)",
  );

  expect(errors).toEqual([]);
});
test("failed local Config variant paint restores semantic classes and unchanged native draft", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#variant-global-input").fill("draft before fault");
  const before = await page.locator("#variant-global-card").evaluate((n) => n.outerHTML);
  await page.evaluate(() => {
    const body = document.querySelector("#variant-global-card > [data-antgo-semantic-part=body]");
    if (!body) throw Error("body missing");
    const original = DOMTokenList.prototype.add;
    let armed = true;
    DOMTokenList.prototype.add = function (...values: string[]) {
      original.apply(this, values);
      if (armed && this === body.classList && values.includes("variant-body-filled")) {
        armed = false;
        DOMTokenList.prototype.add = original;
        throw Error("variant after-original fault");
      }
    };
  });
  await page.locator("#variant-global-filled").evaluate((n) => (n as HTMLElement).click());
  await expect.poll(() => errors.join(" ")).toContain("variant after-original fault");
  await expect(page.locator("#variant-global-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "outlined",
  );
  expect(await page.locator("#variant-global-card").evaluate((n) => n.outerHTML)).toBe(before);
  await expect(page.locator("#variant-global-input")).toHaveValue("draft before fault");
  await page.locator("#variant-global-underlined").click();
  await expect(page.locator("#variant-global-card")).toHaveClass(/go-variant-underlined/);
  await expect(page.locator("#variant-global-card > [data-antgo-semantic-part=body]")).toHaveClass(
    /ant-card-body/,
  );
});
test("destroy/mount after local Form variant accepts updated Region capsules", async ({ page }) => {
  const errors = await open(page);
  await page.locator("#variant-form-underlined").click();
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    const root = document.getElementById("variant-inheritance");
    if (!src || !root) throw Error("runtime or section missing");
    const runtime = await import(src);
    await runtime.destroy(root);
    await runtime.mount(root);
    await runtime.mount(root);
  });
  await expect(page.locator("#variant-form-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "underlined",
  );
  await page.locator("#variant-form-borderless").click();
  await expect(page.locator("#variant-region-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "borderless",
  );
  expect(errors).toEqual([]);
});

test("variant descriptors reject foreign owners, inconsistent sources and invalid finite states before mount", async ({
  page,
}) => {
  const errors = await open(page);
  const results = await page.evaluate(async () => {
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!url) throw Error("runtime missing");
    const runtime = await import(url);
    const result = [];
    for (const id of ["variant-global-card", "variant-global-input-root"]) {
      const root = document.getElementById(id);
      if (!root) throw Error("component missing");
      const original = root.dataset.antgoProps;
      if (!original) throw Error("descriptor missing");
      await runtime.destroy(root);
      const styleState = () =>
        [...document.head.querySelectorAll("style")].map((n) => [n.id, n.nonce, n.textContent]);
      const before = JSON.stringify(styleState());
      const kinds =
        root.dataset.antgoComponent === "card"
          ? [
              "missing-source",
              "foreign-owner",
              "explicit-four",
              "inconsistent-constant",
              "semantic-order",
              "semantic-current",
            ]
          : ["missing-source", "foreign-owner", "invalid-enum", "inconsistent-constant"];
      for (const kind of kinds) {
        const c = JSON.parse(original);
        if (kind === "missing-source") delete c.variantSource;
        if (kind === "foreign-owner") c.variantSource.formOwner = "other-form";
        if (kind === "explicit-four") c.variantSource.explicit = "filled";
        if (kind === "invalid-enum") c.variantSource.explicit = "bogus";
        if (kind === "inconsistent-constant") c.variantSource.borderless = true;
        if (kind === "semantic-order") c.semantics.reverse();
        if (kind === "semantic-current") c.variant = "underlined";
        root.dataset.antgoProps = JSON.stringify(c);
        let rejected = false;
        try {
          await runtime.mount(root);
        } catch {
          rejected = true;
        }
        result.push({
          id,
          kind,
          rejected,
          stylesUnchanged: JSON.stringify(styleState()) === before,
        });
        root.dataset.antgoProps = original;
      }
      await runtime.mount(root);
    }
    return result;
  });
  expect(results).toHaveLength(10);
  for (const row of results) {
    expect(row.rejected, JSON.stringify(row)).toBe(true);
    expect(row.stylesUnchanged, JSON.stringify(row)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("visible clear button follows Input in keyboard order and clears through the existing value owner", async ({
  page,
}) => {
  const errors = await open(page);
  const input = page.locator("#variant-global-input");
  await input.fill("keyboard draft");
  await input.press("Tab");
  const clear = page.locator(
    '#variant-global-input-root > [data-antgo-part="input-suffix"] > [data-antgo-part="input-clear-icon"]',
  );
  await expect(clear).toBeFocused();
  await clear.press("Enter");
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(clear).toBeHidden();
  expect(errors).toEqual([]);
});

test("a consumed Unique timer reports a prepared-ID failure once and can recover on the next user request", async ({
  page,
}) => {
  const errors = await open(page);
  const collision = await page.evaluate(() => {
    const source = document.getElementById("variant-unique-trigger");
    if (!(source instanceof HTMLTemplateElement)) throw Error("source missing");
    const prepared = source.content.querySelector<HTMLElement>('[data-antgo-component="flex"]');
    if (!prepared?.id) throw Error("prepared auto Flex missing");
    const clash = document.createElement("div");
    clash.id = prepared.id;
    clash.dataset.variantCollision = "true";
    document.body.append(clash);
    return prepared.id;
  });
  await page.locator("#variant-unique-button").click();
  await expect
    .poll(() => errors.join(" "))
    .toContain(`prepared ID conflicts with document: ${collision}`);
  const counts = await page.evaluate(async () => {
    const rows = [];
    for (let i = 0; i < 12; i++) {
      await new Promise(requestAnimationFrame);
      rows.push(document.querySelectorAll("[data-antgo-tooltip-popup]").length);
    }
    return rows;
  });
  expect(counts.every((n) => n === 0)).toBe(true);
  expect(errors.filter((e) => e.includes("prepared ID conflicts with document"))).toHaveLength(1);
  await page.locator('[data-variant-collision="true"]').evaluate((n) => n.remove());
  await page.locator("#variant-unique-button").click();
  await expect(page.locator("#variant-unique-trigger-trigger")).not.toHaveClass(/ant-tooltip-open/);
  await page.locator("#variant-unique-button").click();
  await expect(page.locator('[role="tooltip"] [data-antgo-component="input"]')).toBeVisible();
  expect(errors.filter((e) => e.includes("prepared ID conflicts with document"))).toHaveLength(1);
});

test("failed local Form variant restores its raw declaration, Region capsules and native fields", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#variant-form-preview-input").fill("form draft before fault");
  const snapshot = () =>
    page.locator("#variant-form").evaluate((n) => {
      const input = n.querySelector<HTMLInputElement>("#variant-form-preview-input");
      if (!input) throw Error("missing edited Input");
      const witness = globalThis as unknown as { variantFormInput?: HTMLInputElement };
      witness.variantFormInput ??= input;
      const clone = n.cloneNode(true) as HTMLElement;
      // A real click owns its wave outside the failed configuration transaction.
      // HTML class and internal class-owner fields are token sets, not ordered text.
      for (const wave of clone.querySelectorAll("[data-antgo-wave]")) wave.remove();
      for (const node of [clone, ...clone.querySelectorAll<HTMLElement>("*")]) {
        for (const attr of ["class", "data-antgo-css-var-user"]) {
          const value = node.getAttribute(attr);
          if (value !== null)
            node.setAttribute(
              attr,
              [...new Set(value.split(/\s+/).filter(Boolean))].sort().join(" "),
            );
        }
      }
      return {
        html: clone.outerHTML,
        sameNode: witness.variantFormInput === input,
        value: input.value,
        focused: document.activeElement === input,
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      };
    });
  const before = await snapshot();
  await page.evaluate(() => {
    const root = document.getElementById("variant-form-preview-input-root");
    if (!root) throw Error("Input root missing");
    const original = DOMTokenList.prototype.toggle;
    let armed = true;
    DOMTokenList.prototype.toggle = function (...args: Parameters<DOMTokenList["toggle"]>) {
      const [token, force] = args;
      const value = original.apply(this, args);
      if (armed && this === root.classList && token === "ant-input-underlined" && force) {
        armed = false;
        DOMTokenList.prototype.toggle = original;
        throw Error("form variant after-original fault");
      }
      return value;
    };
  });
  await page.locator("#variant-form-underlined").evaluate((n) => (n as HTMLElement).click());
  await expect.poll(() => errors.join(" ")).toContain("form variant after-original fault");
  await expect(page.locator("#variant-form-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "filled",
  );
  expect(await snapshot()).toEqual(before);
  await expect(page.locator("#variant-form-preview-input")).toHaveValue("form draft before fault");
  await page.locator("#variant-form-borderless").click();
  await expect(page.locator("#variant-region-preview-input-root")).toHaveAttribute(
    "data-antgo-input-variant",
    "borderless",
  );
});

test("native theme sequence keeps the local variant and the same focused Input draft", async ({
  page,
}) => {
  const errors = await open(page);
  const sequence = dynamic.cases.find((c) => c.id === "theme-update-keeps-current-variant");
  if (!sequence) throw Error("native theme sequence missing");
  await page.locator("#variant-global-filled").evaluate((n) => (n as HTMLElement).click());
  await page.locator("#variant-global-input").fill("user draft survives variant");
  await page.locator("#variant-global-input").evaluate((n) => {
    const input = n as HTMLInputElement;
    input.setSelectionRange(2, 9, "backward");
    (globalThis as unknown as { variantThemeInput: Element }).variantThemeInput = input;
  });
  for (const [index, theme] of ["default", "dark", "compact"].entries()) {
    const expected = sequence.snapshots[index];
    if (!expected) throw Error("native snapshot missing");
    await page
      .locator(`#variant-global-${expected.hooks.input.variant}`)
      .evaluate((n) => (n as HTMLElement).click());
    await page.locator(`#variant-theme-${theme}`).evaluate((n) => (n as HTMLElement).click());
    await expect(page.locator("#variant-global-input-root")).toHaveAttribute(
      "data-antgo-input-variant",
      expected.hooks.input.variant,
    );
    await expect(page.locator("#variant-global-card")).toHaveClass(
      new RegExp(`go-variant-${expected.hooks.card.variant}`),
    );
    await expect(page.locator("#variant-global-card")).toHaveCSS(
      "background-color",
      expected.card.background,
    );
    const state = await page.locator("#variant-global-input").evaluate((n) => {
      const input = n as HTMLInputElement;
      return {
        sameNode:
          (globalThis as unknown as { variantThemeInput: Element }).variantThemeInput === input,
        value: input.value,
        focused: document.activeElement === input,
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      };
    });
    expect(state).toEqual({
      sameNode: expected.input.sameNode,
      value: expected.input.value,
      focused: expected.input.focused,
      start: expected.input.selectionStart,
      end: expected.input.selectionEnd,
      direction: expected.input.selectionDirection,
    });
  }
  expect(errors).toEqual([]);
});

test("Variant docs root dark surface keeps headings readable", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const errors = await open(page);
  await expect(page.locator(".docs-site")).toHaveClass(/docs-dark/);
  await expect(page.locator(".docs-variants")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await expect(page.locator("h1")).toHaveCSS("color", "rgba(255, 255, 255, 0.85)");
  const headings = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(headings).toHaveCount(3);
  for (const heading of await headings.all()) {
    await expect(heading).toHaveCSS("color", "rgba(255, 255, 255, 0.85)");
  }
  await expect(page.locator("h1")).toBeInViewport();
  expect(errors).toEqual([]);
});

test.describe("Variant docs actual mobile layout", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  test("390px preserves the document width and real tap paths through the shared popup", async ({
    page,
  }) => {
    const errors = await open(page);
    const geometry = () =>
      page.evaluate(() => ({
        client: document.documentElement.clientWidth,
        scroll: document.scrollingElement?.scrollWidth,
        inner: innerWidth,
        visual: visualViewport?.width,
      }));
    const before = await geometry();
    expect(before.client).toBe(390);
    expect(before.scroll).toBe(390);
    expect(before.inner).toBe(390);
    expect(Math.abs((before.visual ?? 0) - 390)).toBeLessThan(0.1);
    for (const variant of ["outlined", "borderless", "filled", "underlined"]) {
      await page.locator(`#variant-global-${variant}`).tap();
      await expect(page.locator("#variant-global-input-root")).toHaveAttribute(
        "data-antgo-input-variant",
        variant,
      );
    }
    await page.locator("#variant-global-input").fill("触摸草稿");
    await page
      .locator(
        '#variant-global-input-root > [data-antgo-part="input-suffix"] > [data-antgo-part="input-clear-icon"]',
      )
      .tap();
    await expect(page.locator("#variant-global-input")).toHaveValue("");
    await expect(page.locator("#variant-global-input")).toBeFocused();
    await page.locator("#variant-unique-change").tap();
    await page.locator("#variant-unique-button").tap();
    const popupInput = page.locator('[role="tooltip"] [data-antgo-component="input"]');
    await expect(popupInput).toBeVisible();
    await expect(popupInput).toHaveAttribute("data-antgo-input-variant", "borderless");
    await expect(page.locator('[role="tooltip"]')).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    await expect(popupInput).toHaveCSS("color", "rgba(0, 0, 0, 0.88)");

    await page.locator("#variant-unique-button").tap();
    await expect(popupInput).toBeHidden();
    await page.locator(".docs-variants .docs-table-scroll").scrollIntoViewIfNeeded();
    const after = await geometry();
    expect(after).toEqual(before);
    const table = await page.locator(".docs-variants .docs-api").boundingBox();
    expect(table).not.toBeNull();
    expect(table?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((table?.x ?? 0) + (table?.width ?? 0)).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });
});
