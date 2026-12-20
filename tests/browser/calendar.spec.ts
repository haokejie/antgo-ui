import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { calendarNativeFactory } from "./fixtures/calendar-native";
import { inheritedLineHeights } from "./fixtures/line-height";

test.use({ timezoneId: "UTC" });

type Profile = "basic" | "limits" | "content" | "region";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  calendarAudit: { errors: string[]; csp: string[] };
  calendarOracle: {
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
      contents: calendarNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).calendarOracle.events)
      : null);
  await writeFile(
    test.info().outputPath("calendar-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/calendar\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing Calendar HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/calendar/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/calendar/${profile}/`.length) : pathname,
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
    (window as unknown as AuditWindow).calendarAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  await page.clock.install({ time: new Date(Date.UTC(2026, 10, 12, 12)) });
  const response = await page.goto(
    `/components/calendar?audit=calendar&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#calendar-audit-host")).toBeVisible();
  expect(await page.title()).toContain("Calendar");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Calendar audit lifecycle");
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
    const host = document.querySelector("#calendar-audit-host");
    if (!host) throw Error("missing actual Calendar host");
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
    // Match the palette inherited from the documentation shell without copying component tokens.
    const site = host.closest(".docs-site");
    if (site) {
      const shell = getComputedStyle(site);
      for (const name of shell) {
        if (name.startsWith("--") && !name.startsWith("--ant-"))
          css[name] = shell.getPropertyValue(name);
      }
    }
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
  const heights = await inheritedLineHeights(page, "#calendar-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing Calendar viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).calendarOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).calendarOracle.events,
  );
  await oracle.close();
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).calendarOracle.events,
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).calendarAudit)).toEqual({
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
    test.info().outputPath("calendar-business.json"),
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
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo);
        return Object.fromEntries(
          [...style].sort().map((name) => [name, style.getPropertyValue(name)]),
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
              .map((a) => [a.name, a.value]),
          ),
          rect = node.getBoundingClientRect(),
          children: View[] = [];
        if (
          node instanceof HTMLInputElement &&
          node.type === "radio" &&
          node.closest(".ant-picker-calendar-mode-switch")
        ) {
          const group = node.closest(".ant-picker-calendar-mode-switch");
          if (!group || !node.name) throw Error("calendar: missing mode group");
          const radios = [...group.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
          if (
            radios.length !== 2 ||
            radios.some((radio) => radio.name !== node.name) ||
            document.getElementsByName(node.name).length !== radios.length
          )
            throw Error("calendar: mode choices must share a unique radio group");
          // Compare native grouping, independent of each renderer's generated ID.
          if (node.closest('[data-antgo-component="calendar"]') && node.name !== `${id}-mode-name`)
            throw Error("calendar: unstable mode group name");
          attrs.name = `${id}-mode-name`;
        }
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
      const root = document.querySelector(`.ant-picker-calendar.${id}-root`);
      if (!root) throw Error("missing actual Calendar root");
      return { rawHTML: root.outerHTML, view: visit(root) };
    }, id);
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`calendar-${stage}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  return { actual: actual.view, expected: expected.view };
}
const root = (page: Page, id: string) => page.locator(`.ant-picker-calendar.${id}-root`);
const cell = (page: Page, id: string, date: string) =>
  root(page, id).locator(`td.ant-picker-cell[title="${date}"]`);
async function selected(page: Page, oracle: Page, id: string, date: string) {
  for (const side of [page, oracle])
    await expect(cell(side, id, date)).toHaveClass(/ant-picker-cell-selected/);
}
async function choose(page: Page, oracle: Page, id: string, part: "year" | "month", label: string) {
  for (const side of [page, oracle]) {
    await root(side, id).locator(`.ant-picker-calendar-${part}-select`).click();
    await expect(root(side, id).locator(".ant-select-dropdown:visible")).toHaveCount(1);
    await settled(side);
    await side
      .locator(".ant-select-dropdown:visible .ant-select-item-option")
      .filter({
        has: side.locator(".ant-select-item-option-content", { hasText: new RegExp(`^${label}$`) }),
      })
      .click();
  }
}
async function year(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle])
    await root(side, id)
      .locator(".ant-picker-calendar-mode-switch")
      .getByText("年", { exact: true })
      .click();
  for (const side of [page, oracle])
    await expect(root(side, id).locator(".ant-picker-month-panel")).toBeVisible();
}
async function settled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-picker-calendar")]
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

test("Calendar @smoke actual Select/Radio header, same-date select and ordered callbacks", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  try {
    await selected(page, oracle, "cl-basic", "2026-11-12");
    for (const side of [page, oracle]) await cell(side, "cl-basic", "2026-11-12").click();
    for (const side of [page, oracle]) await cell(side, "cl-basic", "2026-11-17").click();
    await selected(page, oracle, "cl-basic", "2026-11-17");
    await choose(page, oracle, "cl-basic", "month", "12月");
    await selected(page, oracle, "cl-basic", "2026-12-17");
    await choose(page, oracle, "cl-basic", "year", "2027年");
    await selected(page, oracle, "cl-basic", "2027-12-17");
    await year(page, oracle, "cl-basic");
    for (const side of [page, oracle]) {
      await expect(root(side, "cl-basic").locator(".ant-picker-calendar-month-select")).toHaveCount(
        0,
      );
      await cell(side, "cl-basic", "2027-05").click();
    }
    await selected(page, oracle, "cl-basic", "2027-05");
    for (const side of [page, oracle]) await settled(side);
    await healthy(page, oracle, run);
    // The Select scrollbar auto-hides after its last scroll. Inspect both
    // retained lists only after their independently started timers expire.
    for (const side of [page, oracle])
      await expect(
        root(side, "cl-basic").locator(".ant-select-dropdown-list-scrollbar-visible"),
      ).toHaveCount(0);
    const view = await presentation(page, oracle, "cl-basic", "basic-final");
    expect(view.actual, "Calendar full year panel and real header presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Calendar validRange, synchronous disabledDate, week column and year panel", async ({
  page,
}) => {
  const run = await open(page, "limits"),
    oracle = await native(page, "limits");
  try {
    for (const side of [page, oracle]) {
      await expect(cell(side, "cl-limits", "2026-11-15")).toHaveClass(/ant-picker-cell-disabled/);
      await cell(side, "cl-limits", "2026-11-15").click();
      await expect(cell(side, "cl-limits", "2026-11-04")).toHaveClass(/ant-picker-cell-disabled/);
      await cell(side, "cl-limits", "2026-11-04").click();
    }
    await selected(page, oracle, "cl-limits", "2026-11-12");
    for (const side of [page, oracle]) {
      await cell(side, "cl-limits", "2026-11-17").click();
      await cell(side, "cl-limits", "2026-11-17")
        .locator("..")
        .locator(".ant-picker-cell-week")
        .click();
    }
    await selected(page, oracle, "cl-limits", "2026-11-16");
    for (const side of [page, oracle]) {
      const control = root(side, "cl-limits").locator(".ant-picker-calendar-month-select");
      await control.click();
      await expect(
        side.locator(".ant-select-dropdown:visible .ant-select-item-option"),
      ).toHaveCount(1);
      await control.getByRole("combobox").press("Escape");
    }
    await year(page, oracle, "cl-limits");
    for (const side of [page, oracle]) {
      await expect(
        root(side, "cl-limits").locator(".ant-picker-month-panel td.ant-picker-cell"),
      ).toHaveCount(12);
      await expect(cell(side, "cl-limits", "2026-10")).toHaveClass(/ant-picker-cell-disabled/);
      await settled(side);
    }
    await healthy(page, oracle, run);
    const view = await presentation(page, oracle, "cl-limits", "limits-final");
    expect(view.actual, "Calendar range, week and shared month panel full presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Calendar continuous Go HTTP cells/header, two Bind models and Provider RTL", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content");
  try {
    for (const side of [page, oracle]) {
      await expect(side.locator("#cl-content-value")).toHaveText("2026-11-12 month");
      await cell(side, "cl-content", "2026-11-12").locator("[data-cal-cell]").fill("Cell edited");
      await root(side, "cl-content").locator("[data-cal-header]").fill("Header edited");
      await settled(side);
    }
    const first = await presentation(page, oracle, "cl-content", "content-first");
    await click(page, oracle, "cl-content-december");
    for (const side of [page, oracle]) {
      await expect(side.locator("#cl-content-value")).toHaveText("2026-12-12 month");
      await expect(cell(side, "cl-content", "2026-12-12").locator("[data-cal-cell]")).toHaveValue(
        "Cell seed",
      );
      await expect(root(side, "cl-content").locator("[data-cal-header]")).toHaveValue(
        "Header edited",
      );
    }
    await click(page, oracle, "cl-content-year");
    for (const side of [page, oracle]) {
      await expect(side.locator("#cl-content-value")).toHaveText("2026-12-12 year");
      await expect(root(side, "cl-content").locator("[data-cal-cell]")).toHaveCount(0);
      await expect(root(side, "cl-content").locator("[data-cal-header]")).toHaveValue(
        "Header edited",
      );
      await settled(side);
    }
    await expect
      .poll(
        () =>
          run.ledger.filter((e) => e.path === "/actions/calendar/content/render" && e.finished)
            .length,
      )
      .toBe(2);
    await healthy(page, oracle, run);
    const last = await presentation(page, oracle, "cl-content", "content-final");
    expect(first.actual, "Calendar real Go cells and custom header full presentation").toEqual(
      first.expected,
    );
    expect(last.actual, "Calendar continuous renderer final month panel full presentation").toEqual(
      last.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Calendar Region preserves date kind, selection and keyed Input; removes header popup", async ({
  page,
}) => {
  const run = await open(page, "region"),
    oracle = await native(page, "region");
  try {
    for (const side of [page, oracle]) {
      await cell(side, "cl-region", "2026-11-17").click();
      await cell(side, "cl-region", "2026-11-12")
        .locator("[data-cal-cell]")
        .fill("Kept through Region");
    }
    await selected(page, oracle, "cl-region", "2026-11-17");
    await click(page, oracle, "cl-region-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#cl-region-revision")).toHaveText("1");
      await expect(cell(side, "cl-region", "2026-11-12").locator("[data-cal-cell]")).toHaveValue(
        "Kept through Region",
      );
      await settled(side);
    }
    await selected(page, oracle, "cl-region", "2026-11-17");
    const view = await presentation(page, oracle, "cl-region", "region-updated");
    for (const side of [page, oracle]) {
      await root(side, "cl-region").locator(".ant-picker-calendar-year-select").click();
      await expect(side.locator(".ant-select-dropdown:visible")).toHaveCount(1);
    }
    await click(page, oracle, "cl-region-remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#cl-region-removed")).toBeVisible();
      await expect(root(side, "cl-region")).toHaveCount(0);
      await expect(side.locator(".ant-select-dropdown")).toHaveCount(0);
      await expect(side.locator("[data-cal-cell]")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(view.actual, "Calendar retained real Input and header full presentation").toEqual(
      view.expected,
    );
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Showcase Calendar custom header navigates by month and year", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/calendar?example=calendar-demo-customize-header",
  );
  const sample = page.locator("#calendar-demo-customize-header .demo-stage");
  const month = (await sample.textContent())?.match(/[A-Z][a-z]+ \d{4}/)?.[0];
  if (!month) throw Error("Missing calendar month");
  const move = (name: string) => sample.getByRole("button", { name, exact: true }).click();
  await move("上个月");
  await expect(sample).not.toContainText(month);
  await move("下个月");
  await expect(sample).toContainText(month);
  await move("Year");
  await expect(sample.locator(".ant-picker-month-panel")).toBeVisible();
  await move("下个月");
  await expect(sample).toContainText(month.replace(/\d{4}/, (year) => String(Number(year) + 1)));
  await healthy();
});

test("Showcase Calendar fills the lunar label in every rendered date cell", async ({ page }) => {
  const healthy = await openComponent(page, "/components/calendar?example=calendar-demo-lunar");
  const dates = page.locator("#calendar-lunar time[datetime]");
  await expect(dates.first()).toHaveText(/^(?:[初十廿]|二十|三十|.+月)/);
  await expect(page.locator("#calendar-lunar time[datetime]:empty")).toHaveCount(0);
  await healthy();
});
