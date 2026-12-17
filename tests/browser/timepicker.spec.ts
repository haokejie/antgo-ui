import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { scrollDelay } from "../../internal/pickertime/native_gen.mjs";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { alignAuditViewport } from "./fixtures/component-audit";
import { settlePickerPresentation, waitForPickerPopup } from "./fixtures/datepicker-audit";
import { fieldPresentation, removeOpenPicker } from "./fixtures/field-presentation";
import { inheritedLineHeights } from "./fixtures/line-height";
import { timepickerNativeFactory } from "./fixtures/timepicker-native";

test.use({ timezoneId: "UTC", hasTouch: true });

type Profile = "basic" | "columns" | "content" | "form-region" | "zone";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  timepickerAudit: { errors: string[]; csp: string[] };
  timepickerOracle: {
    events: Entry[];
    release(action: "refresh" | "remove"): void;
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
    ["dayjs", "1.11.23"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  expect(
    require(path.resolve(path.dirname(require.resolve("@rc-component/picker")), "../package.json"))
      .version,
  ).toBe("1.17.0");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: timepickerNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).timepickerOracle.events)
      : null);
  await writeFile(
    test.info().outputPath("timepicker-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/timepicker\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing TimePicker HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/timepicker/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/timepicker/${profile}/`.length) : pathname,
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
    (window as unknown as AuditWindow).timepickerAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  await page.clock.setFixedTime(new Date(Date.UTC(2026, 10, 12, 12, 34, 56)));
  const response = await page.goto(
    `/components/time-picker?audit=timepicker&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#timepicker-audit-host")).toBeVisible();
  expect(await page.title()).toContain("TimePicker");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing TimePicker audit lifecycle");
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
    const host = document.querySelector("#timepicker-audit-host");
    if (!host) throw Error("missing actual TimePicker host");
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
  const heights = await inheritedLineHeights(page, "#timepicker-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing TimePicker viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).timepickerOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}

async function layoutReference(page: Page, profile: Profile) {
  const oracle = await native(page, profile);
  // A scaled scroll container in Gecko can retain a fractional origin long
  // after the transform finishes. Measure React's final layout at unit scale.
  // The tested popup always runs its full motion. The wheel regression below
  // also uses the unmodified, animated React popup.
  if (page.context().browser()?.browserType().name() === "firefox")
    await oracle.addStyleTag({
      content: ".ant-picker-dropdown.ant-slide-up{transform:none!important}",
    });
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).timepickerOracle.events,
  );
  await oracle.close();
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).timepickerOracle.events,
  );
  await expect
    .poll(() =>
      run.ledger.filter((e) => e.callback).map((e) => ({ name: e.name, data: e.envelope.data })),
    )
    .toEqual(expected);
  await assertTransport(page, run, expected);
}

async function assertTransport(page: Page, run: Run, expected: Entry[]) {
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).timepickerAudit)).toEqual({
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
    test.info().outputPath("timepicker-business.json"),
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

// Compare the full public tree and styles. Generated component IDs and the
// nonce/inline transport are bookkeeping; original HTML is retained as evidence.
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
      // Playwright preserves object references. Share byte-identical style
      // maps within this capture so repeated cells cross the wire once.
      const styles = new Map<string, Record<string, string>>();
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo);
        const values = Object.fromEntries(
          [...style].sort().map((name) => [name, style.getPropertyValue(name)]),
        );
        const key = JSON.stringify(values);
        const existing = styles.get(key);
        if (existing) return existing;
        styles.set(key, values);
        return values;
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
              .map((a) => [a.name, a.value]),
          ),
          rect = node.getBoundingClientRect(),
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
      const root = document.querySelector(`.ant-picker.${id}-root`);
      if (!root) throw Error("missing actual TimePicker root");
      const roots = [...document.querySelectorAll("#timepicker-audit-host .ant-picker")],
        popups = [...document.querySelectorAll(".ant-picker-dropdown")];
      return {
        rawHTML: [...roots, ...popups].map((node) => node.outerHTML),
        view: [...roots, ...popups].flatMap(visit),
      };
    }, id);
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`timepicker-${stage}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  if (id === "tp-form-region")
    await fieldPresentation(page, actual.view, "#tp-form-region", "Meeting time", "success");
  return { actual: actual.view, expected: expected.view };
}

const root = (page: Page, id: string) => page.locator(`.ant-picker.${id}-root`);
const nativeInput = (page: Page, id: string) => root(page, id).locator("input").first();
const popup = (page: Page, id: string) => page.locator(`.ant-picker-dropdown.${id}-owner:visible`);
const cell = (page: Page, id: string, date: string) =>
  popup(page, id).locator(`td.ant-picker-cell[title="${date}"]`);

async function openPicker(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await nativeInput(side, id).click();
    await expect(popup(side, id)).toBeVisible();
  }
  await waitForPickerPopup(page, oracle, id);
}

async function valueIs(page: Page, oracle: Page, id: string, text: string) {
  for (const side of [page, oracle]) await expect(nativeInput(side, id)).toHaveValue(text);
}

async function choose(page: Page, oracle: Page, id: string, date: string) {
  for (const side of [page, oracle]) await cell(side, id, date).click();
}

async function settled(side: Page) {
  await expect
    .poll(() =>
      side.evaluate(
        () =>
          [...document.querySelectorAll(".ant-picker, .ant-picker-dropdown")]
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
}

async function ime(side: Page, id: string, text: string) {
  await nativeInput(side, id).focus();
  if (side.context().browser()?.browserType().name() === "firefox") {
    // CDP composition is Chromium-only. Exercise the composition boundary
    // around Firefox's own text insertion and verify the resulting selection.
    const input = nativeInput(side, id);
    await input.evaluate((node) =>
      node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })),
    );
    await side.keyboard.insertText(text);
    await input.evaluate(
      (node, data) =>
        node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data })),
      text,
    );
    await expect(input).toHaveValue(text);
    return;
  }
  const cdp = await side.context().newCDPSession(side);
  try {
    await cdp.send("Input.imeSetComposition", {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
    await cdp.send("Input.insertText", { text });
  } finally {
    await cdp.detach();
  }
  await expect(nativeInput(side, id)).toHaveValue(text);
}

const column = (side: Page, id: string, type: string) =>
  popup(side, id).locator(`ul.ant-picker-time-panel-column[data-type="${type}"]`);
const unit = (side: Page, id: string, type: string, value: string | number) =>
  column(side, id, type).locator(`li.ant-picker-time-panel-cell[data-value="${value}"]`);

async function pickUnit(
  page: Page,
  oracle: Page,
  id: string,
  type: string,
  value: string | number,
) {
  for (const side of [page, oracle]) {
    // A scroll from the previous wheel or touch gesture may still be in
    // flight. Check the actual hit target before clicking a moving column.
    const target = unit(side, id, type, value);
    await target.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        target.evaluate((node) => {
          const box = node.getBoundingClientRect();
          return node.contains(
            document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
          );
        }),
      )
      .toBe(true);
    await unit(side, id, type, value).click();
    await nativeInput(side, id).hover();
    await expect(unit(side, id, type, value)).toHaveClass(/ant-picker-time-panel-cell-selected/);
    await scrollAligned(side, id, type, value);
  }
}

async function confirm(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await popup(side, id).locator("button.ant-picker-ok").click();
    await expect(popup(side, id)).toHaveCount(0);
  }
}

async function scrollAligned(side: Page, id: string, type: string, value: string | number) {
  await expect
    .poll(() =>
      column(side, id, type).evaluate((node, value) => {
        const first = node.querySelector<HTMLElement>("li"),
          target = node.querySelector<HTMLElement>(`li[data-value="${value}"]`);
        if (!first || !target) throw Error("missing actual time option");
        return node.scrollTop === target.offsetTop - first.offsetTop;
      }, String(value)),
    )
    .toBe(true);
}

// This is a physical downward drag. Its frame spacing describes the gesture,
// while the selected-value assertion observes the source scroll debounce.
async function touchScrollToStart(side: Page, id: string, type: string) {
  const rect = await column(side, id, type).boundingBox();
  if (!rect) throw Error("missing visible touch column");
  const cdp = await side.context().newCDPSession(side),
    x = rect.x + rect.width / 2,
    y = rect.y + 28;
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let frame = 1; frame <= 6; frame++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + frame * 24 }],
      });
      await side.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

async function external(page: Page, oracle: Page, action: "refresh" | "remove") {
  // Both surfaces retain their old tree until the same HTTP response boundary.
  // Native's external action intentionally has asynchronous server semantics.
  if (action === "refresh") await oracle.locator(`#tp-form-region-${action}`).click();
  const response = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/actions/timepicker/form-region/${action}`,
  );
  if (action === "remove") await removeOpenPicker(page, oracle, "tp-form-region");
  else await page.locator(`#tp-form-region-${action}`).click();
  const received = await response;
  expect(received.status()).toBe(200);
  await received.body();
  if (action === "refresh") await expect(page.locator("#tp-form-region-revision")).toHaveText("1");
  else await expect(page.locator("#tp-form-region-removed")).toBeVisible();
  await oracle.evaluate(
    (action) => (window as unknown as AuditWindow).timepickerOracle.release(action),
    action,
  );
}

test("TimePicker @smoke empty clock, input formats, composition, Now, clear and Ref", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await layoutReference(page, "basic"),
    id = "tp-basic";
  try {
    await valueIs(page, oracle, id, "");
    await click(page, oracle, `${id}-focus`);
    for (const side of [page, oracle]) await expect(nativeInput(side, id)).toBeFocused();
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await expect(
        popup(side, id).locator(".ant-picker-time-panel .ant-picker-header"),
      ).toHaveCount(0);
      await expect(popup(side, id).locator("button.ant-picker-ok")).toBeVisible();
      await nativeInput(side, id).fill("14:20");
      await expect(unit(side, id, "hour", 14)).toHaveClass(/ant-picker-time-panel-cell-selected/);
      await nativeInput(side, id).press("Enter");
    }
    await valueIs(page, oracle, id, "14:20:00");
    for (const side of [page, oracle]) {
      await root(side, id).hover();
      await root(side, id).locator(".ant-picker-clear").click();
    }
    await valueIs(page, oracle, id, "");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await ime(side, id, "15:25:35");
      await expect(unit(side, id, "hour", 15)).toHaveClass(/ant-picker-time-panel-cell-selected/);
      await nativeInput(side, id).press("Enter");
    }
    await valueIs(page, oracle, id, "15:25:35");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle])
      await popup(side, id).locator("button.ant-picker-now").click();
    await valueIs(page, oracle, id, "12:34:56");
    await click(page, oracle, `${id}-blur`);
    for (const side of [page, oracle]) await expect(nativeInput(side, id)).not.toBeFocused();
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) await settled(side);
    await alignAuditViewport(page, oracle, "#timepicker-audit-host");
    await healthy(page, oracle, run);
    const view = await presentation(page, oracle, id, "basic-final");
    expect(view.actual, "TimePicker complete input and three native time columns").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TimePicker wheel selection survives closing a retained panel and its delayed scroll events", async ({
  page,
}) => {
  const run = await open(page, "columns"),
    oracle = await native(page, "columns"),
    id = "tp-columns";
  try {
    await alignAuditViewport(page, oracle, "#timepicker-audit-host");
    await openPicker(page, oracle, id);
    await scrollAligned(page, id, "minute", 30);
    for (const side of [page, oracle]) {
      const minutes = column(side, id, "minute");
      // Compare the actual leading unit even when React reports a fractional scrollTop.
      await expect
        .poll(() =>
          minutes.evaluate((node) => {
            const rect = node.getBoundingClientRect();
            return document
              .elementFromPoint(rect.left + rect.width / 2, rect.top + 1)
              ?.closest("li")?.dataset.value;
          }),
        )
        .toBe("30");
      await minutes.hover();
      await side.mouse.wheel(0, 28);
      await expect(unit(side, id, "minute", 45)).toHaveClass(/ant-picker-time-panel-cell-selected/);
      await nativeInput(side, id).hover();
    }
    await scrollAligned(page, id, "minute", 45);
    await confirm(page, oracle, id);
    for (const side of [page, oracle]) await settled(side);
    const confirmed = await nativeInput(oracle, id).inputValue();
    expect(confirmed).toContain(":45:");
    await valueIs(page, oracle, id, confirmed);
    // Closing a retained popup can reset the columns to their first row.
    const hidden = page.locator(`.ant-picker-dropdown.${id}-owner ul[data-type="minute"]`);
    await expect(hidden).toHaveCount(1);
    await expect(hidden).toBeHidden();
    await hidden.dispatchEvent("scroll");
    await page.waitForTimeout(scrollDelay + 50);
    await valueIs(page, oracle, id, confirmed);
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TimePicker discards a pending scroll when the same panel immediately reopens", async ({
  page,
}) => {
  const run = await open(page, "columns"),
    id = "tp-columns",
    input = nativeInput(page, id);
  await input.click();
  await page.mouse.move(10, 10);
  await expect(popup(page, id)).toBeVisible();
  await expect(popup(page, id)).not.toHaveClass(/-slide-up-(appear|enter)/);
  await scrollAligned(page, id, "minute", 30);
  const confirmed = await input.inputValue();
  expect(confirmed).toContain(":30:");
  const closed = await input.evaluate(async (field) => {
    const panel = document.querySelector(".ant-picker-dropdown.tp-columns-owner"),
      column = panel?.querySelector<HTMLElement>('ul[data-type="minute"]'),
      first = column?.querySelector<HTMLElement>("li"),
      target = column?.querySelector<HTMLElement>('li[data-value="45"]');
    if (!panel || !column || !first || !target || !(field instanceof HTMLInputElement))
      throw Error("missing live time panel");
    column.scrollTop = target.offsetTop - first.offsetTop;
    column.dispatchEvent(new Event("scroll"));
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    // Open during leave, before the previous column's scroll delay expires.
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const leaving = panel.classList.contains("ant-slide-up-leave");
    field.click();
    return leaving;
  });
  expect(closed).toBe(true);
  await page.waitForTimeout(scrollDelay + 50);
  await scrollAligned(page, id, "minute", 30);
  await expect(input).toHaveValue(confirmed);
  await expect(unit(page, id, "minute", 30)).toHaveClass(/ant-picker-time-panel-cell-selected/);
  const expected = [true, false, true].map((open) => ({ name: "tp-columns/open", data: { open } }));
  await expect
    .poll(() => run.ledger.map((e) => ({ name: e.name, data: e.envelope.data })))
    .toEqual(expected);
  await assertTransport(page, run, expected);
});

test("TimePicker 12h, disabled steps, wheel/touch selection and DatePicker showTime", async ({
  page,
  browserName,
}) => {
  const run = await open(page, "columns"),
    oracle = await layoutReference(page, "columns"),
    id = "tp-columns";
  try {
    await alignAuditViewport(page, oracle, "#timepicker-audit-host");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await expect(popup(side, id).locator("ul.ant-picker-time-panel-column")).toHaveCount(5);
      await expect(unit(side, id, "meridiem", "am")).toHaveClass(
        /ant-picker-time-panel-cell-disabled/,
      );
      await expect(unit(side, id, "minute", 15)).toHaveCount(0);
      await expect(unit(side, id, "millisecond", 100)).toHaveCount(0);
      await expect(unit(side, id, "millisecond", 300)).toHaveCount(0);
    }
    for (const side of [page, oracle]) {
      await scrollAligned(side, id, "hour", 14);
      await scrollAligned(side, id, "millisecond", 200);
    }
    await pickUnit(page, oracle, id, "millisecond", 700);
    for (const side of [page, oracle]) {
      await scrollAligned(side, id, "minute", 30);
      await column(side, id, "minute").hover();
      await side.mouse.wheel(0, 28);
      await nativeInput(side, id).hover();
      await expect(unit(side, id, "minute", 45)).toHaveClass(/ant-picker-time-panel-cell-selected/);
      await scrollAligned(side, id, "minute", 45);
      await scrollAligned(side, id, "second", 40);
      if (browserName === "firefox") {
        await column(side, id, "second").hover();
        await side.mouse.wheel(0, -150);
      } else await touchScrollToStart(side, id, "second");
      await nativeInput(side, id).hover();
      await expect(unit(side, id, "second", 0)).toHaveClass(/ant-picker-time-panel-cell-selected/);
      await scrollAligned(side, id, "second", 0);
    }
    await pickUnit(page, oracle, id, "hour", 16);
    for (const side of [page, oracle]) await expect(unit(side, id, "minute", 15)).toBeVisible();
    // Restoring the previously disabled minute inserts a row above the
    // current option. Wait for both scroll positions before the next click.
    for (const side of [page, oracle]) await scrollAligned(side, id, "minute", 45);
    await pickUnit(page, oracle, id, "minute", 15);
    await confirm(page, oracle, id);
    for (const side of [page, oracle])
      await expect(nativeInput(side, id)).toHaveValue(/04:15:00\.700/);
    await openPicker(page, oracle, "tp-datetime");
    await choose(page, oracle, "tp-datetime", "2026-11-17");
    await pickUnit(page, oracle, "tp-datetime", "minute", 45);
    await confirm(page, oracle, "tp-datetime");
    await valueIs(page, oracle, "tp-datetime", "2026-11-17 14:45:40");
    await openPicker(page, oracle, "tp-datetime");
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    await settlePickerPresentation(page, oracle);
    for (const side of [page, oracle]) {
      await scrollAligned(side, "tp-datetime", "hour", 14);
      await scrollAligned(side, "tp-datetime", "minute", 45);
      await scrollAligned(side, "tp-datetime", "second", 40);
    }
    const view = await presentation(page, oracle, id, "columns-datetime-final");
    expect(view.actual, "TimePicker full stepped columns and DatePicker datetime panel").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TimePicker continuous Go unit/footer, independent Provider and shared popup", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await layoutReference(page, "content"),
    id = "tp-content";
  try {
    await alignAuditViewport(page, oracle, "#timepicker-audit-host");
    await openPicker(page, oracle, id);
    const rendererPath = "/actions/timepicker/content/render",
      initialRenders = run.ledger.filter((entry) => entry.path === rendererPath).length;
    for (const side of [page, oracle]) {
      await expect(root(side, id)).toHaveClass(/ant-picker-filled/);
      await expect(root(side, id)).not.toHaveClass(/ant-picker-underlined/);
      await expect(root(side, id)).toHaveClass(/ant-picker-rtl/);
      await expect(popup(side, id)).toHaveCSS("border-top-width", "0px");
      await expect(popup(side, id)).toHaveCSS("color", "rgb(90, 60, 30)");
      await expect(popup(side, id)).toHaveCSS("z-index", "1357");
      await popup(side, id).locator('[data-tp-draft="footer"]').fill("Footer edited");
      await unit(side, id, "hour", 14).locator('[data-tp-draft="cell"]').fill("Cell edited");
    }
    await pickUnit(page, oracle, id, "minute", 45);
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) => entry.path === rendererPath && entry.finished && entry.body !== undefined,
          ).length,
      )
      .toBe(initialRenders + 1);
    const refresh = run.ledger.filter((entry) => entry.path === rendererPath)[initialRenders],
      current = {
        kind: "local-datetime",
        civil: {
          year: 2026,
          month: 11,
          day: 12,
          hour: 14,
          minute: 45,
          second: 40,
          millisecond: 200,
        },
      };
    expect(refresh.status).toBe(200);
    expect(refresh.envelope.data).toEqual({
      version: "timepicker-audit@1",
      value: current,
      pickerValue: current,
      mode: "time",
      now: {
        kind: "local-datetime",
        civil: { year: 2026, month: 11, day: 12, hour: 12, minute: 34, second: 56, millisecond: 0 },
      },
    });
    for (const side of [page, oracle]) {
      await expect(popup(side, id).locator('[data-tp-draft="footer"]')).toHaveValue(
        "Footer edited",
      );
      await expect(unit(side, id, "hour", 14).locator('[data-tp-draft="cell"]')).toHaveValue(
        "Cell edited",
      );
    }
    await confirm(page, oracle, id);
    await valueIs(page, oracle, id, "14:45");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    await settlePickerPresentation(page, oracle);
    const view = await presentation(page, oracle, id, "content-final");
    expect(view.actual, "TimePicker full Go unit content, footer and nine semantic paths").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("TimePicker Form normalization, typed datetime, asynchronous Region and portal cleanup", async ({
  page,
}) => {
  const run = await open(page, "form-region"),
    oracle = await layoutReference(page, "form-region"),
    id = "tp-form-region";
  try {
    await alignAuditViewport(page, oracle, "#timepicker-audit-host");
    await valueIs(page, oracle, id, "");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await nativeInput(side, id).fill("08:15:00");
      // Closing the panel can interrupt the native time columns' RAF scroll.
      // Check the entered time before Form normalizes 08:15 to 09:15.
      await scrollAligned(side, id, "hour", 8);
      await scrollAligned(side, id, "minute", 15);
      await scrollAligned(side, id, "second", 0);
      await nativeInput(side, id).press("Enter");
    }
    await valueIs(page, oracle, id, "09:15:00");
    await click(page, oracle, `${id}-submit`);
    // Enter already invokes the native form's default submission; the button
    // performs a second submission of the same normalized datetime.
    await expect
      .poll(() =>
        oracle.evaluate(
          () =>
            (window as unknown as AuditWindow).timepickerOracle.events.filter(
              (entry) => entry.name === "finish",
            ).length,
        ),
      )
      .toBe(2);
    await expect
      .poll(
        () =>
          run.ledger.filter(
            (entry) => entry.name === "finish" && entry.finished && entry.status === 200,
          ).length,
      )
      .toBe(2);
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await scrollAligned(side, id, "hour", 9);
      await scrollAligned(side, id, "minute", 15);
      await scrollAligned(side, id, "second", 0);
      await nativeInput(side, id).fill("09:");
    }
    await external(page, oracle, "refresh");
    for (const side of [page, oracle])
      await expect(side.locator(`#${id}-revision`)).toHaveText("1");
    for (const side of [page, oracle]) await expect(popup(side, id)).toHaveCount(0);
    await valueIs(page, oracle, id, "09:");
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) {
      await settled(side);
      await nativeInput(side, id).fill("09:15:00");
      await scrollAligned(side, id, "minute", 15);
      await scrollAligned(side, id, "second", 0);
      await nativeInput(side, id).press("Enter");
      await expect(popup(side, id)).toHaveCount(0);
    }
    await openPicker(page, oracle, id);
    for (const side of [page, oracle]) await settled(side);
    await settlePickerPresentation(page, oracle);
    for (const side of [page, oracle]) {
      await scrollAligned(side, id, "hour", 9);
      await scrollAligned(side, id, "minute", 15);
      await scrollAligned(side, id, "second", 0);
    }
    const view = await presentation(page, oracle, id, "form-region-before-remove");
    await external(page, oracle, "remove");
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-removed`)).toBeVisible();
      await expect(root(side, id)).toHaveCount(0);
      await expect(side.locator(".ant-picker-dropdown")).toHaveCount(0);
      await expect(side.locator('[data-tp-draft="footer"]')).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(view.actual, "TimePicker full Form presentation before real removal").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("named zone controls retain the later repeated hour and adjust offsets across a date change", async ({
  page,
}) => {
  const run = await open(page, "zone");
  const zone = "America/New_York";
  const fold = {
    kind: "zoned-instant",
    zone,
    offsetSeconds: -18000,
    epochMs: Date.UTC(2024, 10, 3, 6, 31),
    civil: { year: 2024, month: 11, day: 3, hour: 1, minute: 31, second: 0, millisecond: 0 },
  };
  const spring = {
    kind: "zoned-instant",
    zone,
    offsetSeconds: -14400,
    epochMs: Date.UTC(2024, 2, 10, 13, 30),
    civil: { year: 2024, month: 3, day: 10, hour: 9, minute: 30, second: 0, millisecond: 0 },
  };
  // rc-picker's fillTime clears the date panel clock without showTime.
  const midnight = {
    ...spring,
    epochMs: Date.UTC(2024, 2, 11, 4, 0),
    civil: { ...spring.civil, day: 11, hour: 0, minute: 0 },
  };
  const time = nativeInput(page, "tp-zone");
  await expect(time).toHaveValue("01:30");
  await time.click();
  await expect(popup(page, "tp-zone")).toContainText("Named zone");
  await time.fill("01:31");
  const changes = () =>
    run.ledger.filter(({ name }) => name === "tp-zone/calendar" || name === "tp-zone/select");
  await expect
    .poll(() => changes().map(({ name }) => name))
    .toEqual(["tp-zone/calendar", "tp-zone/select"]);
  expect(changes()[0]?.envelope.data).toMatchObject({ value: fold });
  expect(changes()[1]?.envelope.data).toEqual({ value: fold });
  await time.press("Enter");
  await expect(time).toHaveValue("01:31");
  await expect(popup(page, "tp-zone")).toBeHidden();
  const input = page.locator("#dp-zone");
  await expect(input).toHaveValue("2024-03-09");
  await input.click();
  await page.locator('.ant-picker-dropdown:visible td[title="2024-03-11"]').click();
  await expect(input).toHaveValue("2024-03-11");
  await expect
    .poll(() => run.ledger.find((e) => e.name === "date/change")?.envelope.data)
    .toMatchObject({ value: midnight });
  await page.locator('#cal-zone td[title="2024-03-10"]').click();
  await expect
    .poll(() => run.ledger.find((e) => e.name === "calendar/select")?.envelope.data)
    .toEqual({ value: spring, source: "date" });
  await assertTransport(page, run, [
    { name: "tp-zone/select", data: { value: fold } },
    { name: "date/change", data: { value: midnight } },
    { name: "calendar/select", data: { value: spring, source: "date" } },
  ]);
});
