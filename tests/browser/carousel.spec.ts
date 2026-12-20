import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { carouselNativeFactory } from "./fixtures/carousel-native";
import { inheritedLineHeights } from "./fixtures/line-height";
import { waitForTransitions } from "./fixtures/settled-transitions";

type Profile = "basic" | "directions" | "autoplay" | "content" | "lazy";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  carouselAudit: { errors: string[]; csp: string[] };
  carouselOracle: {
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
  expectedWire?: Entry[];
};
const runs = new WeakMap<Page, Run>();
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
    ["@ant-design/react-slick", "2.0.0"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: carouselNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).carouselOracle.events)
      : null);
  await writeFile(
    test.info().outputPath("carousel-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/carousel\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing Carousel HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/carousel/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/carousel/${profile}/`.length) : pathname,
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
    (window as unknown as AuditWindow).carouselAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/carousel?audit=carousel&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#carousel-audit-host")).toBeVisible();
  expect(await page.title()).toContain("Carousel");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Carousel audit lifecycle");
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
    const host = document.querySelector("#carousel-audit-host");
    if (!host) throw Error("missing actual Carousel host");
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
        ...[...inherited].filter((name) => name.startsWith("--")),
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
  const heights = await inheritedLineHeights(page, "#carousel-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing Carousel viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).carouselOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).carouselOracle.events,
  );
  await oracle.close();
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).carouselOracle.events,
  );
  await expect
    .poll(() =>
      run.ledger.filter((e) => e.callback).map((e) => ({ name: e.name, data: e.envelope.data })),
    )
    .toEqual(run.expectedWire ?? expected);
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).carouselAudit)).toEqual({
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
    test.info().outputPath("carousel-business.json"),
    JSON.stringify(
      {
        kind: "business-and-transport",
        passed: true,
        precisionAccepted: false,
        expected,
        expectedWire: run.expectedWire,
        ledger: run.ledger,
      },
      null,
      2,
    ),
  );
}
// Preserve public attributes, all computed styles, pseudo styles and exact geometry.
// Only SDK bookkeeping, templates and the nonce-vs-inline transport are projected.
async function presentation(page: Page, oracle: Page, ids: string[], stage: string) {
  const inspect = (side: Page) =>
    side.evaluate((ids) => {
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo);
        return Object.fromEntries(
          [...style].sort().map((name) => [name, style.getPropertyValue(name)]),
        );
      };
      type NodeView = {
        kind: number;
        text?: string | null;
        tag?: string;
        attrs?: Record<string, string>;
        classes?: string[];
        rect?: { x: number; y: number; width: number; height: number };
        value?: string;
        disabled?: boolean;
        readOnly?: boolean;
        css?: Record<string, string>;
        before?: Record<string, string>;
        after?: Record<string, string>;
        children?: NodeView[];
      };
      const visit = (node: Node): NodeView[] => {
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
                !(a.name === "id" && !ids.includes(a.value)),
            )
            .map((a) => [a.name, a.value]),
        );
        const rect = node.getBoundingClientRect();
        const children: NodeView[] = [];
        for (const child of [...node.childNodes].flatMap(visit)) {
          const last = children.at(-1);
          if (child.kind === Node.TEXT_NODE && last?.kind === Node.TEXT_NODE)
            last.text = (last.text ?? "") + (child.text ?? "");
          else children.push(child);
        }
        const view: NodeView = {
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
      return ids.map((id) => {
        const root = document.querySelector(`[data-audit-csl="${id}"] .ant-carousel`);
        if (!root) throw Error(`missing actual Carousel root ${id}`);
        return { id, rawHTML: root.outerHTML, view: visit(root) };
      });
    }, ids);
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`carousel-${stage}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  return {
    actual: actual.map(({ rawHTML, ...view }) => view),
    expected: expected.map(({ rawHTML, ...view }) => view),
  };
}

const host = (page: Page, id: string) => page.locator(`[data-audit-csl="${id}"]`);
const root = (page: Page, id: string) => host(page, id).locator(`.ant-carousel#${id}`);
const current = async (page: Page, id: string) =>
  root(page, id)
    .locator(".slick-slide.slick-current:not(.slick-cloned)")
    .getAttribute("data-index");
const slide = (page: Page, id: string, index: number) =>
  root(page, id).locator(`.slick-slide[data-index="${index}"]`);
async function index(page: Page, oracle: Page, id: string, expected: string) {
  for (const side of [page, oracle]) await expect.poll(() => current(side, id)).toBe(expected);
}
async function settled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-carousel")]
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
async function next(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await root(side, id).locator(".slick-next").click();
  for (const side of [page, oracle]) await settled(side);
}
async function matching(page: Page, oracle: Page, id: string) {
  await expect.poll(() => current(page, id)).toBe(await current(oracle, id));
}

async function pauseCarouselClock(page: Page) {
  const epoch = new Date("2030-01-01T00:00:00Z");
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000));
}
async function observeListSize(page: Page, oracle: Page | undefined, id: string) {
  const sides = oracle ? [page, oracle] : [page];
  // One Clock belongs to this BrowserContext; the native page shares it.
  // ResizeObserver runs on real layout frames even while the clock is
  // paused. Start both initial 50 ms debounces before advancing timers.
  for (const side of sides)
    await root(side, id)
      .locator(".slick-list")
      .evaluate(
        (node) =>
          new Promise<void>((resolve) => {
            const observer = new ResizeObserver(() => {
              observer.disconnect();
              resolve();
            });
            observer.observe(node);
          }),
      );
  return sides;
}
async function settleInitialSlide(page: Page, oracle: Page | undefined, id: string) {
  const sides = await observeListSize(page, oracle, id);
  await page.clock.runFor(0);
  // React schedules the completion timer in its setState callback.
  for (const side of sides)
    await expect(root(side, id).locator(".slick-track")).toHaveCSS("transition-duration", "0.12s");
  await page.clock.runFor(200);
}

test("Carousel @smoke actual arrows, dots, Ref queue and keyboard callbacks", async ({ page }) => {
  await pauseCarouselClock(page);
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  try {
    await settleInitialSlide(page, oracle, "cr-basic");
    await index(page, oracle, "cr-basic", "0");
    await next(page, oracle, "cr-basic");
    await index(page, oracle, "cr-basic", "1");
    await page.clock.runFor(130);
    await expect
      .poll(() => run.ledger.filter((e) => e.callback).at(-1)?.name)
      .toBe("cr-basic/after");
    await expect
      .poll(() =>
        oracle.evaluate(
          () => (window as unknown as AuditWindow).carouselOracle.events.at(-1)?.name,
        ),
      )
      .toBe("cr-basic/after");
    for (const side of [page, oracle])
      await root(side, "cr-basic").locator(".slick-dots button").nth(2).click();
    await index(page, oracle, "cr-basic", "2");
    await click(page, oracle, "cr-basic-goto");
    await page.clock.runFor(0);
    await index(page, oracle, "cr-basic", "3");
    await page.clock.runFor(130);
    await click(page, oracle, "cr-basic-prev");
    await page.clock.runFor(0);
    await index(page, oracle, "cr-basic", "2");
    for (const side of [page, oracle]) {
      const slide = root(side, "cr-basic").locator(".slick-current:not(.slick-cloned)");
      await slide.focus();
      await slide.press("ArrowRight");
    }
    await index(page, oracle, "cr-basic", "3");
    await page.clock.runFor(130);
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    const view = await presentation(page, oracle, ["cr-basic"], "basic-final");
    expect(view.actual, "Carousel root/track/slide/dots full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Carousel finite fade/adaptive height, vertical dots and horizontal RTL", async ({ page }) => {
  await pauseCarouselClock(page);
  const run = await open(page, "directions"),
    oracle = await native(page, "directions");
  try {
    await settleInitialSlide(page, oracle, "cr-vertical");
    // The 50 ms adaptive-height resize can cancel the 120 ms slide callback.
    // Deliver both ResizeObservers before advancing the shared clock.
    const advance = async (id: string) => {
      await next(page, oracle, id);
      await observeListSize(page, oracle, id);
      await page.clock.runFor(200);
    };
    for (const side of [page, oracle]) {
      await expect(root(side, "cr-fade").locator(".slick-prev")).toHaveClass(/slick-disabled/);
      await expect(root(side, "cr-vertical")).toHaveClass(/ant-carousel-vertical/);
      await expect(root(side, "cr-vertical")).not.toHaveClass(/ant-carousel-rtl/);
      await expect(root(side, "cr-rtl")).toHaveClass(/ant-carousel-rtl/);
    }
    await advance("cr-fade");
    await index(page, oracle, "cr-fade", "1");
    for (const side of [page, oracle])
      await expect
        .poll(() =>
          root(side, "cr-fade")
            .locator(".slick-list")
            .evaluate((node) => node.getBoundingClientRect().height),
        )
        .toBe(170);
    await advance("cr-fade");
    await index(page, oracle, "cr-fade", "2");
    for (const side of [page, oracle])
      await expect(root(side, "cr-fade").locator(".slick-next")).toHaveClass(/slick-disabled/);
    await advance("cr-vertical");
    await index(page, oracle, "cr-vertical", "1");
    await advance("cr-rtl");
    await matching(page, oracle, "cr-rtl");
    await healthy(page, oracle, run);
    const view = await presentation(
      page,
      oracle,
      ["cr-fade", "cr-vertical", "cr-rtl"],
      "directions-final",
    );
    expect(view.actual, "Carousel fade/vertical/RTL full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Carousel autoplay interval, hover pause, Ref pause/resume and dot duration", async ({
  page,
}) => {
  await pauseCarouselClock(page);
  const run = await open(page, "autoplay"),
    oracle = await native(page, "autoplay");
  try {
    await settleInitialSlide(page, oracle, "cr-time");
    await click(page, oracle, "cr-time-pause");
    await page.clock.runFor(0);
    await click(page, oracle, "cr-time-reset");
    await page.clock.runFor(200);
    await index(page, oracle, "cr-time", "0");
    for (const side of [page, oracle])
      expect(
        await root(side, "cr-time").evaluate((node) =>
          getComputedStyle(node).getPropertyValue("--dot-duration"),
        ),
      ).toBe("10000ms");
    await click(page, oracle, "cr-time-play");
    await page.clock.runFor(0);
    await page.clock.runFor(10049);
    await index(page, oracle, "cr-time", "0");
    await page.clock.runFor(1);
    await index(page, oracle, "cr-time", "1");
    await page.clock.runFor(130);
    // Hover over the visible list. Scrolling the entire virtual track into
    // view changes the clipped list's native scrollLeft in Chromium.
    for (const side of [page, oracle]) await root(side, "cr-time").locator(".slick-list").hover();
    await page.clock.fastForward(20100);
    await index(page, oracle, "cr-time", "1");
    for (const side of [page, oracle]) await side.mouse.move(0, 0);
    await page.clock.runFor(10050);
    await index(page, oracle, "cr-time", "2");
    await page.clock.runFor(130);
    await click(page, oracle, "cr-time-pause");
    await page.clock.runFor(0);
    await page.clock.fastForward(20100);
    await index(page, oracle, "cr-time", "2");
    await healthy(page, oracle, run);
    // The 10 s dot animation keeps running independently of the JS clock.
    for (const side of [page, oracle]) await waitForTransitions(side, [".ant-carousel"]);
    // CSS progress runs on document.timeline, outside the JS clock. Compare
    // the two native animations at the same phase, retaining their durations.
    for (const side of [page, oracle])
      await root(side, "cr-time").evaluate((root) => {
        const progress = root
          .getAnimations({ subtree: true })
          .filter((a) => a instanceof CSSAnimation && a.effect?.getTiming().duration === 10000);
        if (progress.length !== 1) throw Error("missing active autoplay progress");
        for (const animation of progress) {
          animation.pause();
          animation.currentTime = 5000;
        }
      });
    const view = await presentation(page, oracle, ["cr-time"], "autoplay-paused");
    expect(view.actual, "Carousel paused progress full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

async function drag(page: Page, id: string) {
  const list = root(page, id).locator(".slick-list"),
    box = await list.boundingBox();
  if (!box) throw Error("missing actual Slick list box");
  await page.mouse.move(box.x + box.width * 0.75, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + 20, { steps: 8 });
  await page.mouse.up();
}
async function touch(page: Page, id: string) {
  const box = await root(page, id).locator(".slick-list").boundingBox();
  if (!box) throw Error("missing actual Slick touch surface");
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const x = box.x + box.width * 0.75,
      y = box.y + 20;
    // React delegates passive touchmove listeners. Request cancellable
    // native touch events from Blink throughout this horizontal gesture.
    await root(page, id)
      .locator(".slick-list")
      .evaluate((node) => {
        const controller = new AbortController();
        node.addEventListener(
          "touchmove",
          (event) => {
            if (event.cancelable) event.preventDefault();
          },
          { passive: false, signal: controller.signal },
        );
        node.addEventListener("touchend", () => controller.abort(), { once: true });
      });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (let step = 1; step <= 6; step++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x - (box.width * 0.55 * step) / 6, y, id: 1 }],
      });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await cdp.detach();
  }
}

test("Carousel real physical Input roles, shared Bind, Region retention, drag/touch and cleanup", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content");
  try {
    for (const side of [page, oracle]) {
      await slide(side, "cr-content", 0).locator('[data-draft="0"]').fill("Edited draft");
      await expect(slide(side, "cr-content", 3).locator('[data-draft="0"]')).toHaveValue("Draft 0");
      await slide(side, "cr-content", 0).locator('[data-shared="0"]').fill("Shared edit");
      for (const field of await root(side, "cr-content").locator("[data-shared]").all())
        await expect(field).toHaveValue("Shared edit");
    }
    await click(page, oracle, "cr-content-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#cr-content-revision")).toHaveText("1");
      await expect(slide(side, "cr-content", 0).locator('[data-draft="0"]')).toHaveValue(
        "Edited draft",
      );
      await expect(slide(side, "cr-content", 0).locator('[data-shared="0"]')).toHaveValue(
        "Shared edit",
      );
    }
    await next(page, oracle, "cr-content");
    await index(page, oracle, "cr-content", "1");
    for (const side of [page, oracle]) await drag(side, "cr-content");
    await index(page, oracle, "cr-content", "2");
    for (const side of [page, oracle]) await touch(side, "cr-content");
    await index(page, oracle, "cr-content", "0");
    for (const side of [page, oracle]) await settled(side);
    const view = await presentation(page, oracle, ["cr-content"], "content-final");
    await click(page, oracle, "cr-content-remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#cr-content-removed")).toBeVisible();
      await expect(root(side, "cr-content")).toHaveCount(0);
      await expect(side.locator("[data-draft],[data-shared]")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(view.actual, "Carousel real Go Input/Provider full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Carousel reports new lazy slides once and distinguishes gesture start from completed swipe", async ({
  page,
}) => {
  await pauseCarouselClock(page);
  const run = await open(page, "lazy"),
    id = "cr-lazy";
  await settleInitialSlide(page, undefined, id);
  const loads = () =>
    run.ledger.filter((e) => e.name === "cr-lazy/load").map((e) => e.envelope.data);
  await expect.poll(loads).toEqual([[0]]);
  await expect.poll(() => current(page, id)).toBe("0");
  await root(page, id).locator(".slick-next").click();
  await expect.poll(() => current(page, id)).toBe("1");
  await expect.poll(loads).toEqual([[0], [1]]);
  await page.clock.runFor(130);
  await expect
    .poll(() =>
      run.ledger.some(
        (entry) =>
          entry.name === "cr-lazy/after" &&
          (entry.envelope.data as { current: number }).current === 1,
      ),
    )
    .toBe(true);
  const surface = root(page, id).locator(".slick-list");
  await surface.scrollIntoViewIfNeeded();
  await drag(page, id);
  await page.clock.runFor(130);
  await expect.poll(() => current(page, id)).toBe("2");
  await expect.poll(loads).toEqual([[0], [1], [2]]);
  const swipe = () =>
    run.ledger
      .filter((e) => e.name === "cr-lazy/swipe" || e.name === "cr-lazy/swipe-end")
      .map((e) => ({ name: e.name, data: e.envelope.data }));
  await expect.poll(swipe).toEqual([
    { name: "cr-lazy/swipe", data: { direction: "left" } },
    { name: "cr-lazy/swipe-end", data: { direction: "left" } },
  ]);
  await expect
    .poll(() =>
      run.ledger.some(
        (entry) =>
          entry.name === "cr-lazy/after" &&
          (entry.envelope.data as { current: number }).current === 2,
      ),
    )
    .toBe(true);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.status === 200))
    .toBe(true);
  expect(run.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).carouselAudit)).toEqual({
    errors: [],
    csp: [],
  });
});

test("Showcase Carousel rotates the track while retaining the current slide", async ({ page }) => {
  const healthy = await openComponent(page, "/components/carousel?example=carousel-demo-placement");
  const sample = page.locator("#carousel-demo-placement .demo-stage");
  const current = sample.locator(".slick-current");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  const track = await sample.locator(".slick-track").elementHandle();
  const axis = () =>
    sample.locator(".slick-track").evaluate((node) => {
      const { e, f } = new DOMMatrixReadOnly(getComputedStyle(node).transform);
      return [e < 0, f < 0];
    });
  await sample.locator(".slick-dots li").nth(2).click();
  await expect(current).toHaveText("3");
  await waitForTransitions(page, [".slick-track"]);
  await sample.getByText("Start", { exact: true }).click();
  await expect.poll(axis).toEqual([false, true]);
  await expect(sample.locator(".slick-dots-start")).toBeVisible();
  await expect(current).toHaveText("3");
  await sample.getByText("Bottom", { exact: true }).click();
  await expect.poll(axis).toEqual([true, false]);
  await expect(sample.locator(".slick-dots-bottom")).toBeVisible();
  expect(await track.evaluate((element) => element.isConnected)).toBe(true);
  expect(requests).toEqual([]);
  await expect(current).toHaveText("3");
  await healthy();
});
