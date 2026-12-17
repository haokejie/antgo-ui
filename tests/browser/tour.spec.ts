import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { inheritedLineHeights } from "./fixtures/line-height";
import { tourNativeFactory } from "./fixtures/tour-native";

type Profile = "basic" | "geometry" | "content" | "region" | "shared";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  tourAudit: { errors: string[]; csp: string[] };
  tourOracle: {
    events: Entry[];
    mount(
      profile: Profile,
      env: {
        bodyCSS: Record<string, string>;
        lang: string;
        documentHeight: number;
        x: number;
        y: number;
        width: number;
      },
    ): void;
  };
};
type HTTPEntry = {
  path: string;
  callback: boolean;
  name: string;
  envelope: { request: string; data: unknown; [key: string]: unknown };
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
type Run = {
  errors: string[];
  nativeErrors: string[];
  ledger: HTTPEntry[];
  oracle?: Page;
  expected?: Entry[];
};
const runs = new WeakMap<Page, Run>();
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
    ["@rc-component/tour", "2.4.1"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: tourNativeFactory,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((r) => r.outputFiles[0].text);
  return bundle;
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const expected =
    run.expected ??
    (run.oracle && !run.oracle.isClosed()
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).tourOracle.events)
      : null);
  await writeFile(
    test.info().outputPath("tour-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/tour\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing Tour HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/tour/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/tour/${profile}/`.length) : pathname,
      envelope: request.postDataJSON(),
      finished: false,
    });
  });
  page.on("response", async (response) => {
    if (response.request().method() !== "POST" || !relevant(response.url())) return;
    const e = find(response.request());
    e.status = response.status();
    try {
      e.body = (await response.body()).toString();
    } catch (error) {
      e.failure = String(error);
    }
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && relevant(request.url())) find(request).finished = true;
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && relevant(request.url()))
      find(request).failure = request.failure()?.errorText ?? "unknown network failure";
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).tourAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(`/components/tour?audit=tour&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#tour-audit-host")).toBeVisible();
  expect(await page.title()).toContain("Tour");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Tour audit lifecycle");
  const env = await page.evaluate(() => {
    const style = getComputedStyle(document.body),
      names = [
        "font-family",
        "font-size",
        "font-weight",
        "font-style",
        "line-height",
        "letter-spacing",
        "color",
        "direction",
        "text-align",
        "margin-top",
        "margin-right",
        "margin-bottom",
        "margin-left",
      ];
    const bodyCSS = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
    const host = document.querySelector("#tour-audit-host");
    if (!host) throw Error("missing actual Tour host");
    const rect = host.getBoundingClientRect();
    const inherited = getComputedStyle(host);
    const css = Object.fromEntries(
      [
        "font-family",
        "font-size",
        "font-weight",
        "font-style",
        "line-height",
        "letter-spacing",
        "color",
        "direction",
        "text-align",
      ].map((name) => [name, inherited.getPropertyValue(name)]),
    );
    return {
      bodyCSS,
      css,
      lang: document.documentElement.lang,
      documentHeight: document.documentElement.scrollHeight,
      x: rect.x,
      y: rect.y,
      width: rect.width,
    };
  });
  const heights = await inheritedLineHeights(page, "#tour-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing Tour viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).tourOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(() => (window as unknown as AuditWindow).tourOracle.events);
  await oracle.close();
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).tourOracle.events,
  );
  await expect
    .poll(() =>
      run.ledger.filter((e) => e.callback).map((e) => ({ name: e.name, data: e.envelope.data })),
    )
    .toEqual(expected);
  await expect.poll(() => run.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
  for (const e of run.ledger) {
    expect(e.failure).toBeUndefined();
    expect(e.status).toBe(200);
    const body = JSON.parse(e.body as string);
    expect(body.outcome).toBe("ok");
    for (const name of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[name]).toEqual(e.envelope[name]);
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).tourAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (style) => style.nonce === config.nonce && style.sheet !== null && style.isConnected,
        )
      );
    }),
  ).toBe(true);
  await writeFile(
    test.info().outputPath("tour-business.json"),
    JSON.stringify(
      {
        kind: "business-and-transport",
        passed: true,
        precisionAccepted: false,
        expected,
        ledger: run.ledger,
      },
      null,
      2,
    ),
  );
}

// Preserve all public DOM/CSS/geometry. Automatic content and SVG-mask IDs are
// instance bookkeeping; their exact original HTML remains in each evidence file.
async function presentation(page: Page, oracle: Page, id: string, stage: string) {
  const inspect = (side: Page) =>
    side.evaluate((id) => {
      type View = {
        kind: number;
        text?: string | null;
        tag?: string;
        attrs?: Record<string, string>;
        classes?: string[];
        rect?: { x: number; y: number; width: number; height: number };
        css?: Record<string, string>;
        before?: Record<string, string>;
        after?: Record<string, string>;
        value?: string;
        disabled?: boolean;
        readOnly?: boolean;
        children?: View[];
      };
      const maskId = document.querySelector(`.ant-tour-mask.${id}-root mask`)?.id;
      const escaped = maskId?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const maskURL = escaped
        ? new RegExp(`url\\((?:"[^"]*#${escaped}"|'[^']*#${escaped}'|#${escaped})\\)`, "g")
        : undefined;
      const canonical = (value: string) =>
        maskURL ? value.replace(maskURL, 'url("#tour-mask")') : value;
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo);
        return Object.fromEntries(
          [...style].sort().map((name) => [name, canonical(style.getPropertyValue(name))]),
        );
      };
      const visit = (node: Node): View[] => {
        if (node instanceof HTMLTemplateElement) return [];
        if (!(node instanceof Element))
          return node.nodeType === Node.TEXT_NODE
            ? [{ kind: node.nodeType, text: node.textContent }]
            : [];
        const attrs = Object.fromEntries(
          [...node.attributes]
            .filter(
              (a) =>
                !a.name.startsWith("data-antgo-") &&
                a.name !== "style" &&
                a.name !== "class" &&
                a.name !== "id",
            )
            .map((a) => [a.name, canonical(a.value)]),
        );
        const rect = node.getBoundingClientRect(),
          children: View[] = [];
        for (const child of [...node.childNodes].flatMap(visit)) {
          const last = children.at(-1);
          if (child.kind === Node.TEXT_NODE && last?.kind === Node.TEXT_NODE)
            last.text = (last.text ?? "") + (child.text ?? "");
          else children.push(child);
        }
        const view: View = {
          kind: node.nodeType,
          tag: node.tagName,
          attrs,
          classes: [...node.classList],
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          css: css(node),
          before: css(node, "::before"),
          after: css(node, "::after"),
          children,
        };
        if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)
          Object.assign(view, {
            value: node.value,
            disabled: node.disabled,
            readOnly: node.readOnly,
          });
        return [view];
      };
      return ["mask", "target-placeholder", "popup"].map((part) => {
        const selector = part === "popup" ? `.ant-tour.${id}-root` : `.ant-tour-${part}.${id}-root`,
          node = document.querySelector(selector);
        if (!node) throw Error(`missing actual Tour ${part}`);
        return { part, rawHTML: node.outerHTML, view: visit(node) };
      });
    }, id);
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`tour-${stage}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  return {
    actual: actual.map(({ rawHTML, ...view }) => view),
    expected: expected.map(({ rawHTML, ...view }) => view),
  };
}

const popup = (page: Page, id: string) => page.locator(`.ant-tour.${id}-root`);
const mask = (page: Page, id: string) => page.locator(`.ant-tour-mask.${id}-root`);
async function title(page: Page, oracle: Page, id: string, text: string) {
  for (const side of [page, oracle])
    await expect(popup(side, id).locator(".ant-tour-title")).toHaveText(text);
}
async function next(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await popup(side, id).locator(".ant-tour-next-btn").click();
}
async function gone(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle])
    for (const selector of [
      `.ant-tour.${id}-root`,
      `.ant-tour-mask.${id}-root`,
      `.ant-tour-target-placeholder.${id}-root`,
    ])
      await expect(side.locator(selector)).toHaveCount(0);
}
async function settled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-tour,.ant-tour-mask")]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (a) =>
                Number.isFinite(a.effect?.getComputedTiming().endTime) &&
                (a.pending || a.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
}

test("Tour @smoke actual steps, keyboard/editable exclusion, finish and reopen callbacks", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  try {
    await click(page, oracle, "tr-basic-open");
    await title(page, oracle, "tr-basic", "First");
    for (const side of [page, oracle]) await side.keyboard.press("ArrowRight");
    await title(page, oracle, "tr-basic", "Second");
    for (const side of [page, oracle])
      await popup(side, "tr-basic").locator(".ant-tour-prev-btn").click();
    await title(page, oracle, "tr-basic", "First");
    for (const side of [page, oracle]) {
      await side.locator("#tr-basic-edit").focus();
      await side.locator("#tr-basic-edit").press("ArrowRight");
    }
    await title(page, oracle, "tr-basic", "First");
    for (const side of [page, oracle]) {
      await side.locator("#tr-basic-open").focus();
      await side.locator("#tr-basic-open").press("ArrowRight");
    }
    await title(page, oracle, "tr-basic", "Second");
    await next(page, oracle, "tr-basic");
    await title(page, oracle, "tr-basic", "Center");
    await next(page, oracle, "tr-basic");
    await gone(page, oracle, "tr-basic");
    await click(page, oracle, "tr-basic-open");
    await title(page, oracle, "tr-basic", "First");
    for (const side of [page, oracle]) await settled(side);
    const view = await presentation(page, oracle, "tr-basic", "basic-reopened");
    for (const side of [page, oracle]) await side.keyboard.press("Escape");
    await gone(page, oracle, "tr-basic");
    await healthy(page, oracle, run);
    expect(view.actual, "Tour actual popup/mask/placeholder full presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Tour keeps the SVG cutout mounted while moving between targets like React", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  try {
    await click(page, oracle, "tr-basic-open");
    await title(page, oracle, "tr-basic", "First");
    for (const side of [oracle, page]) {
      const cut = mask(side, "tr-basic").locator("mask > rect").nth(1);
      const original = await cut.elementHandle();
      if (!original) throw Error("missing first cutout");
      const coordinates = () =>
        cut.evaluate((node) => [node.getAttribute("x"), node.getAttribute("y")]);
      const initial = await coordinates();
      await side.keyboard.press("ArrowRight");
      await expect.poll(coordinates).not.toEqual(initial);
      expect(await cut.evaluate((node, first) => node === first, original)).toBe(true);
      await expect(cut).toHaveClass(/placeholder-animated/);
      const moved = await coordinates();
      await side.evaluate(() => window.dispatchEvent(new Event("resize")));
      await side.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
      expect(await coordinates()).toEqual(moved);
      expect(await cut.evaluate((node, first) => node === first, original)).toBe(true);
      await side.keyboard.press("ArrowRight");
      await expect(mask(side, "tr-basic").locator("mask > rect")).toHaveCount(1);
      await side.keyboard.press("Escape");
    }
    await gone(page, oracle, "tr-basic");
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Tour actual target rect, asymmetric gap, zero radius, SVG hole and center", async ({
  page,
}) => {
  const run = await open(page, "geometry"),
    oracle = await native(page, "geometry");
  try {
    await click(page, oracle, "tr-geometry-open");
    await title(page, oracle, "tr-geometry", "First");
    for (const side of [page, oracle]) {
      // useTarget reads DOMRect.width directly. Gecko's automation bounding
      // box reconstructs it from the rounded far and near edges.
      const target = await side.locator("#tr-geometry-first").evaluate((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      });
      const hole = mask(side, "tr-geometry").locator("mask > rect").nth(1);
      for (const [name, value] of Object.entries({
        x: target.x - 8,
        y: target.y - 4,
        width: target.width + 16,
        height: target.height + 8,
        rx: 0,
      }))
        await expect(hole).toHaveAttribute(name, String(value));
      await side.locator("#tr-geometry-first").click();
      await expect(side.locator("#tr-geometry-value")).toHaveValue("Clicked");
    }
    await next(page, oracle, "tr-geometry");
    await title(page, oracle, "tr-geometry", "Second");
    await next(page, oracle, "tr-geometry");
    await title(page, oracle, "tr-geometry", "Center");
    for (const side of [page, oracle]) {
      await expect(popup(side, "tr-geometry").locator(".ant-tour-arrow")).toHaveCount(0);
      await expect(mask(side, "tr-geometry").locator("mask > rect")).toHaveCount(1);
      await settled(side);
    }
    const view = await presentation(page, oracle, "tr-geometry", "geometry-center");
    for (const side of [page, oracle])
      await popup(side, "tr-geometry").locator(".ant-tour-close").click();
    await gone(page, oracle, "tr-geometry");
    await healthy(page, oracle, run);
    expect(view.actual, "Tour SVG mask, center and complete styles").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Tour real Go Input, two Bind models, Provider RTL and step semantic replacement", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content");
  try {
    await click(page, oracle, "tr-content-open");
    await title(page, oracle, "tr-content", "Content title");
    for (const side of [page, oracle]) {
      await expect(mask(side, "tr-content")).toHaveCSS("opacity", "0.8");
      await expect(mask(side, "tr-content")).toHaveCSS("outline-width", "2px");
      await expect(popup(side, "tr-content")).toHaveCSS("opacity", "1");
      const draft = popup(side, "tr-content").locator("[data-tour-draft]");
      await expect(draft).toHaveCount(1);
      await draft.fill("Edited draft");
      await draft.press("ArrowRight");
      await expect(popup(side, "tr-content").locator("[data-tour-cover]")).toHaveText("Go cover");
      await expect(popup(side, "tr-content").locator(".ant-tour-close")).toHaveText("Close");
      await settled(side);
    }
    await title(page, oracle, "tr-content", "Content title");
    const first = await presentation(page, oracle, "tr-content", "content-first");
    await click(page, oracle, "tr-content-set-current");
    await title(page, oracle, "tr-content", "Second");
    for (const side of [page, oracle]) {
      await expect(popup(side, "tr-content").locator(".ant-tour-title")).toHaveClass(
        "ant-tour-title step-title",
      );
      await expect(popup(side, "tr-content").locator("[data-tour-draft]")).toHaveCount(0);
      await settled(side);
    }
    const second = await presentation(page, oracle, "tr-content", "content-second");
    for (const side of [page, oracle])
      await popup(side, "tr-content").locator(".ant-tour-prev-btn").click();
    await title(page, oracle, "tr-content", "Content title");
    for (const side of [page, oracle]) {
      await expect(popup(side, "tr-content").locator("[data-tour-draft]")).toHaveValue(
        "Draft seed",
      );
      await popup(side, "tr-content").locator(".ant-tour-close").click();
    }
    await gone(page, oracle, "tr-content");
    await healthy(page, oracle, run);
    expect(first.actual, "Tour owned Go Input and local Provider full presentation").toEqual(
      first.expected,
    );
    expect(second.actual, "Tour step semantics replace the merged map").toEqual(second.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Tour Region retargets actual replacement, preserves keyed draft and releases portals", async ({
  page,
}) => {
  const run = await open(page, "region"),
    oracle = await native(page, "region");
  try {
    const original = new Map<Page, string>();
    for (const side of [page, oracle])
      original.set(side, await side.evaluate(() => getComputedStyle(document.body).overflow));
    await click(page, oracle, "tr-region-open");
    await title(page, oracle, "tr-region", "Region");
    for (const side of [page, oracle])
      await popup(side, "tr-region").locator("[data-tour-draft]").fill("Kept through Region");
    await click(page, oracle, "tr-region-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#tr-region-revision")).toHaveText("1");
      await expect(side.locator("#tr-region-first")).toHaveCount(0);
      await expect(side.locator("#tr-region-replacement")).toBeVisible();
      await expect(popup(side, "tr-region").locator("[data-tour-draft]")).toHaveValue(
        "Kept through Region",
      );
      await settled(side);
    }
    const view = await presentation(page, oracle, "tr-region", "region-updated");
    await click(page, oracle, "tr-region-remove");
    await gone(page, oracle, "tr-region");
    for (const side of [page, oracle]) {
      await expect(side.locator("#tr-region-removed")).toBeVisible();
      await expect(side.locator("[data-tour-draft]")).toHaveCount(0);
      await expect
        .poll(() => side.evaluate(() => getComputedStyle(document.body).overflow))
        .toBe(original.get(side));
    }
    await healthy(page, oracle, run);
    expect(view.actual, "Tour retargeted panel, mask and placeholder full presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Tour reuses the same nested subtree only while adjacent panels declare it", async ({
  page,
}) => {
  const id = "tr-shared",
    run = await open(page, "shared"),
    oracle = await native(page, "shared");
  try {
    await click(page, oracle, `${id}-open`);
    await title(page, oracle, id, "First");
    for (const side of [page, oracle]) {
      const field = side.locator("#tr-shared-draft");
      await field.fill("Keep");
      const original = await field.evaluateHandle((n) => [n.parentElement, n]);
      await field.evaluate((n) => (n as HTMLInputElement).setSelectionRange(1, 3));
      for (const name of ["Second", "First", "Second"]) {
        const btn = name === "Second" ? ".ant-tour-next-btn" : ".ant-tour-prev-btn";
        await popup(side, id).locator(btn).dispatchEvent("click");
        await expect(popup(side, id).locator(".ant-tour-title")).toHaveText(name);
        expect(
          await field.evaluate((n, old) => old[0] === n.parentElement && old[1] === n, original),
        ).toBe(true);
        await expect(field).toBeFocused();
        await expect(field).toHaveValue("Keep");
        expect(
          await field.evaluate((n: HTMLInputElement) => [n.selectionStart, n.selectionEnd]),
        ).toEqual([1, 3]);
      }
      await field.fill("Updated");
      // The following panel intentionally unmounts the field. Verify both
      // callbacks while their owner is still alive.
      if (side === page)
        await expect
          .poll(
            () =>
              run.ledger.filter(
                (e) => e.name === "tr-shared/input" && e.finished && e.status === 200,
              ).length,
          )
          .toBe(2);
      await popup(side, id).locator(".ant-tour-next-btn").click();
      await expect(field).toHaveCount(0);
      await popup(side, id).locator(".ant-tour-prev-btn").click();
      await expect(field).toHaveValue("Seed");
      expect(await field.evaluate((n, old) => old[1] === n, original)).toBe(false);
      await original.dispose();
      await side.keyboard.press("Escape");
    }
    await gone(page, oracle, id);
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Showcase Tour binds gap sliders and mask geometry locally", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tour?example=tour-demo-gap");
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.url());
  });
  const controls = page.locator("#tour-gap-target");
  await controls.getByRole("slider", { name: "Radius" }).press("ArrowRight");
  await controls.getByRole("slider", { name: "Offset", exact: true }).press("ArrowRight");
  for (const name of ["Horizontal offset", "Vertical offset"])
    await expect(controls.getByRole("slider", { name })).toHaveAttribute("aria-valuenow", "3");
  await controls.getByRole("button", { name: "Begin Tour" }).click();
  const hole = page.locator('[data-antgo-tour-mask] mask rect[fill="black"]');
  await expect(hole).toHaveAttribute("rx", "9");
  const bounds = await controls.boundingBox();
  if (!bounds) throw Error("missing tour gap target");
  expect(Number(await hole.getAttribute("width"))).toBeCloseTo(bounds.width + 6);
  expect(requests).toEqual([]);
  await healthy();
});
