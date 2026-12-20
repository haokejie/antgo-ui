import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/skeleton?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
const part = (page: Page, id: string, name: string) =>
  page.locator(
    `#${id} [data-antgo-semantic-part="${name}"][data-antgo-semantic-part-owner="${id}"]`,
  );
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/actions/skeleton-regions") && r.request().method() === "POST",
  );
  await page.locator("#skeleton-region-editor").fill(mode);
  return response;
}
test("Skeleton SSR is meaningful without JavaScript and loaded content has no wrapper", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/skeleton?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Skeleton 骨架屏", exact: true })).toHaveCount(1);
  await expect(part(page, "skeleton-default", "row-2")).toHaveCount(1);
  await expect(page.locator("#skeleton-hidden-child")).toHaveCount(0);
  await expect(page.locator("p#skeleton-loaded-root")).toHaveCount(1);
  await expect(page.locator("#skeleton-null")).toHaveCount(0);
  await expect(page.locator("#skeleton-null-child")).toHaveText("显式 null 透传");
  await expect(page.locator("pre code")).toContainText("skeleton.New");
  await context.close();
});
test("main slot defaults and explicit zero widths and rows preserve native structure @smoke", async ({
  page,
  browserName,
}) => {
  const errors = await open(page);
  const headingSize = browserName === "firefox" ? "16.375px" : "16.38px";
  await expect(part(page, "skeleton-default", "title")).toHaveCSS("font-size", headingSize);
  await expect(part(page, "skeleton-default", "title")).toHaveCSS("font-weight", "700");
  await expect(part(page, "skeleton-default", "title")).toHaveCSS(
    "margin-block-start",
    headingSize,
  );
  await expect(page.locator("#skeleton-default li")).toHaveCount(3);
  await expect(page.locator("#skeleton-avatar li")).toHaveCount(2);
  await expect(part(page, "skeleton-avatar", "avatar")).toHaveCSS("width", "40px");
  await expect(part(page, "skeleton-zero", "title")).toHaveCSS("width", "0px");
  await expect(part(page, "skeleton-zero", "avatar")).toHaveCSS("width", "0px");
  await expect(page.locator("#skeleton-zero li")).toHaveCount(0);
  await expect(page.locator("#skeleton-no-content")).toBeEmpty();
  await expect(part(page, "skeleton-widths", "row-0")).toHaveCSS("width", "100px");
  await expect(part(page, "skeleton-widths", "row-2")).toHaveCSS("width", "0px");
  expect(errors).toEqual([]);
});
test("66 independently captured native vectors match every selected computed property", async ({
  page,
  browserName,
}) => {
  const errors = await open(page);
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/skeleton.json"), "utf8"),
  ) as { cases: { id: string; parts: { tag: string; computed: Record<string, string> }[] }[] };
  await page.locator("#skeleton-audit-details summary").click();
  for (const row of fixture.cases) {
    const expected = row.parts.map((item) => {
      if (browserName !== "firefox" || !row.id.startsWith("theme-") || item.tag !== "H3")
        return item;
      // Headings use the browser's own font and em quantization.
      const size = row.id === "theme-compact" ? "14.0469px" : "16.375px";
      return { ...item, computed: { ...item.computed, fontSize: size, marginBlockEnd: size } };
    });
    const actual = await page.locator(`#skeleton-audit-${row.id}`).evaluate(
      (root, expected) =>
        [root, ...root.querySelectorAll("*")].map((node, i) => {
          const css = getComputedStyle(node);
          const computed: Record<string, string> = {};
          for (const key of Object.keys(expected[i]?.computed ?? {}))
            computed[key] = css[key as keyof CSSStyleDeclaration] as string;
          return { tag: node.tagName, computed };
        }),
      expected,
    );
    expect(actual, row.id).toEqual(expected);
  }
  expect(fixture.cases).toHaveLength(66);
  expect(errors).toEqual([]);
});
test("Provider whole-object defaults affect main only and element size stays independent", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#skeleton-inherited")).toHaveClass(/skeleton-provider-class/);
  await expect(part(page, "skeleton-inherited", "title")).toHaveCSS("height", "20px");
  await expect(part(page, "skeleton-inherited", "avatar")).toHaveCSS("width", "40px");
  await expect(part(page, "skeleton-reset", "title")).toHaveCSS("height", "16px");
  for (const id of ["avatar", "button", "input"]) {
    await expect(page.locator(`#skeleton-independent-${id}`)).not.toHaveClass(
      /skeleton-provider-class/,
    );
    await expect(part(page, `skeleton-independent-${id}`, "content")).toHaveCSS("height", "24px");
  }
  expect(errors).toEqual([]);
});
test("semantic callbacks get merged presence and ordinary styles keep their native targets", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#skeleton-semantics")).toHaveClass(/skeleton-merged-defaults/);
  await expect(page.locator("#skeleton-semantics")).toHaveCSS("outline-offset", "9px");
  await expect(part(page, "skeleton-object-styles", "avatar")).toHaveClass(/avatar-object/);
  await expect(part(page, "skeleton-object-styles", "avatar")).not.toHaveClass(/avatar-semantic/);
  await expect(part(page, "skeleton-object-styles", "avatar")).toHaveCSS("width", "42px");
  await expect(part(page, "skeleton-object-styles", "title")).toHaveCSS("height", "18px");
  await expect(page.locator("#skeleton-element-styles")).toHaveCSS("padding", "5px");
  await expect(part(page, "skeleton-element-styles", "content")).toHaveCSS("width", "30px");
  await expect(part(page, "skeleton-element-styles", "content")).toHaveCSS("height", "20px");
  expect(errors).toEqual([]);
});
test("Node defaults empty, Image has exact decorative SVG and block placeholders stay spans", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(part(page, "skeleton-element-node", "content")).toBeEmpty();
  await expect(part(page, "skeleton-element-node", "content")).toHaveCSS("width", "96px");
  const svg = page.locator("#skeleton-element-image svg");
  await expect(svg).toHaveAttribute("viewBox", "0 0 1098 1024");
  await expect(svg).toHaveAttribute("aria-hidden", "true");
  await expect(svg.locator("title")).toHaveText("Image placeholder");
  await expect(svg.locator("path")).toHaveCSS("fill", "rgb(191, 191, 191)");
  await expect(svg).toHaveCSS("width", "48px");
  await expect(
    page.locator("#skeleton-element-button button,#skeleton-element-input input"),
  ).toHaveCount(0);
  for (const kind of ["button", "input"]) {
    const root = page.locator(`#skeleton-block-${kind}`);
    const content = part(page, `skeleton-block-${kind}`, "content");
    expect((await root.boundingBox())?.width).toBe((await content.boundingBox())?.width);
  }
  expect(errors).toEqual([]);
});
test("nested semantic ownership and transparent Compact context are preserved", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(part(page, "skeleton-nested-outer", "content")).toHaveCSS("width", "220px");
  await expect(part(page, "skeleton-nested-inner", "content")).toHaveCSS("width", "96px");
  await expect(page.locator("#skeleton-transparent")).toHaveCount(0);
  await expect(page.locator("#skeleton-compact-input")).toHaveCSS("height", "24px");
  await expect(page.locator("#skeleton-compact-input")).toHaveAttribute(
    "data-antgo-compact-first",
    "true",
  );
  expect(errors).toEqual([]);
});
test("active descendants share only their component prefix and object aliases lose structural reset", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(part(page, "skeleton-active-same", "content")).toHaveCSS(
    "animation-duration",
    "1.4s",
  );
  await expect(part(page, "skeleton-active-other", "content")).toHaveCSS("animation-name", "none");
  await expect(part(page, "skeleton-alias", "avatar")).toHaveCSS("display", "inline");
  await expect(part(page, "skeleton-alias", "avatar")).toHaveCSS("box-sizing", "content-box");
  await expect(part(page, "skeleton-alias", "title")).toHaveCSS("height", "0px");
  await expect(part(page, "skeleton-alias", "paragraph")).toHaveCSS("padding-inline-start", "40px");
  await expect(part(page, "skeleton-alias-restored-base", "avatar")).toHaveCSS("width", "32px");
  await expect(part(page, "skeleton-alias-restored-base", "avatar")).toHaveCSS(
    "border-radius",
    "0px",
  );
  await expect(part(page, "skeleton-alias-restored-base", "avatar")).toHaveCSS(
    "box-sizing",
    "border-box",
  );
  await expect(part(page, "skeleton-alias-restored-shape", "avatar")).toHaveCSS("width", "40px");
  await expect(part(page, "skeleton-alias-restored-shape", "avatar")).toHaveCSS(
    "border-radius",
    "50%",
  );
  expect(errors).toEqual([]);
});

test("nested active placeholders match Ant Design across CSS variable prefixes", async ({
  page,
  context,
}) => {
  const errors = await open(page);
  const native = await context.newPage();
  try {
    const result = await build({
      stdin: {
        resolveDir: path.resolve(__dirname, "../../tools/web"),
        loader: "jsx",
        contents: `
          import React from "react";
          import { createRoot } from "react-dom/client";
          import { ConfigProvider, Skeleton } from "antd";
          const theme = (key, gradientFromColor, gradientToColor) => ({
            cssVar: { prefix: key, key },
            components: { Skeleton: { gradientFromColor, gradientToColor } },
          });
          createRoot(document.querySelector("main")).render(
            <ConfigProvider theme={theme("skeleton-warm", "#a01020", "#fab089")}>
              <Skeleton.Node active classNames={{ content: "skeleton-scoped-outer" }}>
                <ConfigProvider theme={theme("skeleton-cool", "#104fc4", "#80d1fb")}>
                  <Skeleton.Button classNames={{ content: "skeleton-scoped-inner" }} />
                  <Skeleton.Button active classNames={{ content: "skeleton-scoped-inner-active" }} />
                </ConfigProvider>
              </Skeleton.Node>
            </ConfigProvider>
          );
        `,
      },
      bundle: true,
      write: false,
      define: { "process.env.NODE_ENV": '"production"' },
    });
    await native.setContent("<!doctype html><main></main>");
    await native.addScriptTag({ content: result.outputFiles[0].text });
    expect((await replace(page, "nested")).status()).toBe(200);
    for (const element of ["outer", "inner", "inner-active"]) {
      const id = `skeleton-scoped-${element}`;
      const expected = await native.locator(`.${id}`).evaluate((node) => {
        const { backgroundImage, animationDuration, animationIterationCount } =
          getComputedStyle(node);
        return { backgroundImage, animationDuration, animationIterationCount };
      });
      expect(expected.backgroundImage).not.toBe("none");
      for (const instance of [id, `${id}-region`]) {
        const actual = part(page, instance, "content");
        await expect(actual).toHaveCSS("background-image", expected.backgroundImage);
        await expect(actual).toHaveCSS("animation-duration", expected.animationDuration);
        await expect(actual).toHaveCSS(
          "animation-iteration-count",
          expected.animationIterationCount,
        );
      }
    }
    expect(errors).toEqual([]);
  } finally {
    await native.close();
  }
});

test("host color and line-height inherit while font and box reset follow native", async ({
  page,
}) => {
  const errors = await open(page);
  for (const id of ["skeleton-host-main", "skeleton-host-node"]) {
    await expect(page.locator(`#${id}`)).toHaveCSS("color", "rgb(1, 2, 3)");
    await expect(page.locator(`#${id}`)).toHaveCSS("font-size", "14px");
    await expect(page.locator(`#${id}`)).toHaveCSS("line-height", "28px");
    await expect(page.locator(`#${id}`)).toHaveCSS("direction", "rtl");
  }
  await expect(part(page, "skeleton-host-main", "row-0")).toHaveCSS("box-sizing", "content-box");
  expect(errors).toEqual([]);
});
test("dynamic algorithms and component tokens update real skeleton geometry", async ({ page }) => {
  const errors = await open(page);
  await page.locator("#skeleton-theme-compact").click();
  await expect(part(page, "skeleton-themed", "avatar")).toHaveCSS("width", "35px");
  await page.locator("#skeleton-theme-dark").click();
  await expect(page.locator("#skeleton-theme-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await page.locator("#skeleton-theme-token").click();
  await expect(part(page, "skeleton-themed", "title")).toHaveCSS("height", "22px");
  expect(errors).toEqual([]);
});
test("real Regions switch loaded content and recover registered Provider and local replacement", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#skeleton-live")).toHaveClass(/skeleton-registered-defaults/);
  expect((await replace(page, "ready")).ok()).toBe(true);
  await expect(page.locator("#skeleton-live")).toHaveCount(0);
  await expect(page.locator("#skeleton-draft")).toBeVisible();
  await page.locator("#skeleton-draft").fill("编辑后的草稿");
  expect((await replace(page, "ready ")).ok()).toBe(true);
  await expect(page.locator("#skeleton-live")).toBeVisible();
  expect((await replace(page, "local")).ok()).toBe(true);
  await expect(page.locator("#skeleton-live")).toHaveAttribute(
    "data-antgo-prefix",
    "local-skeleton",
  );
  await expect(part(page, "skeleton-live", "title")).toHaveCSS("height", "22px");
  await expect(page.locator("#skeleton-live")).not.toHaveClass(/skeleton-registered-defaults/);
  expect((await replace(page, "loading")).ok()).toBe(true);
  await expect(page.locator("#skeleton-live")).toHaveClass(/skeleton-registered-defaults/);
  expect(errors).toEqual([]);
});
test("invalid replacement keeps the old rendered content and focus", async ({ page }) => {
  await open(page);
  expect((await replace(page, "ready")).ok()).toBe(true);
  await page.locator("#skeleton-draft").fill("保留草稿");
  await page.locator("#skeleton-region-editor").focus();
  await expect(page.locator("#skeleton-draft")).toHaveAttribute(
    "data-antgo-input-focused",
    "false",
  );
  await expect(page.locator("#skeleton-region-editor")).toBeFocused();
  const old = await page.locator("#skeleton-editor-region").innerHTML();
  const response = await replace(page, "bad");
  expect(response.status()).toBe(500);
  await expect(page.locator("#skeleton-editor-region")).toHaveJSProperty("innerHTML", old);
  await expect(page.locator("#skeleton-draft")).toHaveValue("保留草稿");
  await expect(page.locator("#skeleton-region-editor")).toBeFocused();
});
test("owned animation and semantic styles clean up and reconstruct once on public remount", async ({
  page,
}) => {
  const errors = await open(page);
  const report = await page.evaluate(async () => {
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!url) throw Error("missing runtime entry");
    const runtime = await import(url);
    const root = document.querySelector<HTMLElement>("#skeleton-themed");
    if (!root) throw Error("missing root");
    const id = document.querySelector<HTMLStyleElement>(
      `style[data-antgo-component-style="${root.id}"]`,
    )?.id;
    if (!id) throw Error("missing style");
    await runtime.destroy(root);
    const removed = document.getElementById(id) === null;
    await runtime.mount(root);
    await runtime.mount(root);
    return { removed, count: document.querySelectorAll(`#${id}`).length };
  });
  expect(report).toEqual({ removed: true, count: 1 });
  await expect(part(page, "skeleton-themed", "title")).toHaveCSS("animation-duration", "1.4s");
  expect(errors).toEqual([]);
});
test("ordinary public CSS variables remain effective after token update", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = (document.querySelector("#antgo-config") as HTMLScriptElement).nonce;
    style.id = "skeleton-external-style";
    style.textContent = "#skeleton-themed{--skeleton-brand-skeleton-title-height:27px}";
    document.head.append(style);
  });
  await expect(part(page, "skeleton-themed", "title")).toHaveCSS("height", "27px");
  await page.locator("#skeleton-theme-token").click();
  await expect
    .poll(() => page.locator("#antgo-theme-style-skeleton-dynamic-scope").textContent())
    .toContain("22px");
  await expect(part(page, "skeleton-themed", "title")).toHaveCSS("height", "27px");
  await page.locator("#skeleton-external-style").evaluate((node) => node.remove());
  expect(errors).toEqual([]);
});
test("deprecated colors and modern gradient overrides follow native precedence in browser engine", async ({
  page,
}) => {
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing theme bundle");
  await page.route("**/_skeleton-theme-test.js", (r) =>
    r.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async () => {
    const url = "/_skeleton-theme-test.js";
    const { resolve } = await import(url);
    return [
      { color: "red", colorGradientEnd: "blue" },
      { gradientFromColor: "green", gradientToColor: "yellow" },
      {
        color: "red",
        gradientFromColor: "green",
        colorGradientEnd: "blue",
        gradientToColor: "yellow",
      },
      { color: "red", gradientFromColor: "" },
    ].map((token) => resolve({ components: { Skeleton: { token } } }).components.Skeleton);
  });
  expect(actual[0]).toMatchObject({ gradientFromColor: "red", gradientToColor: "blue" });
  expect(actual[1]).toMatchObject({ gradientFromColor: "green", gradientToColor: "yellow" });
  expect(actual[2]).toMatchObject({ gradientFromColor: "green", gradientToColor: "yellow" });
  expect(actual[3]).toMatchObject({ gradientFromColor: "" });
});
test("touch theme controls and strict CSP keep the page responsive and nonce styles ready", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = await open(page);
  await page.locator("#skeleton-theme-dark").tap();
  await expect(page.locator("#skeleton-theme-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await page.locator("#skeleton-audit-details summary").tap();
  const audit = page.locator(".demo-skeleton-audit-grid");
  const metrics = await audit.evaluate((node) => ({
    client: node.clientWidth,
    scroll: node.scrollWidth,
    stageClient: node.closest(".demo-stage")?.clientWidth,
    stageScroll: node.closest(".demo-stage")?.scrollWidth,
  }));
  expect(metrics.scroll).toBeGreaterThan(metrics.client);
  expect(metrics.stageScroll).toBe(metrics.stageClient);
  await audit.evaluate((node) => {
    node.scrollLeft = node.scrollWidth;
  });
  expect(await audit.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
  await page.locator("#skeleton-audit-details summary").tap();
  const result = await page.evaluate(() => ({
    inline: document.querySelectorAll("[style]").length,
    overflow: document.documentElement.scrollWidth > innerWidth,
    styles: [
      ...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]"),
    ].every(
      (s) =>
        s.nonce === (document.querySelector("#antgo-config") as HTMLScriptElement).nonce &&
        s.sheet !== null,
    ),
  }));
  expect(result).toEqual({ inline: 0, overflow: false, styles: true });
  expect(errors).toEqual([]);
  await context.close();
});

for (const fault of ["count", "huge", "index"] as const) {
  test(`invalid owned paragraph ${fault} is rejected before runtime admission`, async ({
    page,
  }) => {
    await open(page);
    const message = await page.evaluate(async (fault) => {
      const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!url) throw Error("missing runtime entry");
      const runtime = await import(url);
      const root = document.getElementById("skeleton-default");
      if (!root) throw Error("missing skeleton");
      const previous = root.dataset.antgoProps ?? "";
      const config = JSON.parse(previous);
      const row = root.querySelector<HTMLElement>('[data-antgo-semantic-part="row-0"]');
      if (!row) throw Error("missing row");
      await runtime.destroy(root);
      if (fault === "count") config.rows += 1;
      else if (fault === "huge") config.rows = 1e12;
      else row.dataset.antgoSemanticPart = "row-1";
      root.dataset.antgoProps = JSON.stringify(config);
      let message = "";
      try {
        await runtime.mount(root);
      } catch (error) {
        message = String(error);
      }
      root.dataset.antgoProps = previous;
      row.dataset.antgoSemanticPart = "row-0";
      await runtime.mount(root);
      return message;
    }, fault);
    expect(message).toContain(fault === "index" ? "ownership or order" : "row count mismatch");
    await expect(part(page, "skeleton-default", "title")).toHaveCSS("height", "16px");
  });
}

test("active skeleton retains native infinite animation with reduced motion and motion=false", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = await open(page);
  await page.locator("#skeleton-theme-motion").click();
  await expect
    .poll(() =>
      page
        .locator("#skeleton-themed")
        .evaluate((node) =>
          getComputedStyle(node).getPropertyValue("--ant-motion-duration-fast").trim(),
        ),
    )
    .toBe("0s");
  const timings = await part(page, "skeleton-themed", "title").evaluate((node) =>
    node.getAnimations().map((a) => {
      const t = a.effect?.getTiming();
      return { duration: t?.duration, infinite: t?.iterations === Infinity };
    }),
  );
  expect(timings).toEqual([{ duration: 1400, infinite: true }]);
  expect(errors).toEqual([]);
});
