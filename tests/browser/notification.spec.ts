import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { inheritedLineHeights } from "./fixtures/line-height";
import { notificationNativeFactory } from "./fixtures/notification-native";

type Profile = "queue" | "timer" | "content" | "renderer";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  notificationAudit: { errors: string[]; csp: string[] };
  notificationOracle: {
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
    ["@rc-component/notification", "2.1.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: notificationNativeFactory,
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
      ? await run.oracle.evaluate(
          () => (window as unknown as AuditWindow).notificationOracle.events,
        )
      : null);
  await writeFile(
    test.info().outputPath("notification-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) =>
    /^\/(events|actions)\/notification\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing Notification HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback =
        pathname.startsWith(`/events/notification/${profile}/`) &&
        pathname !== "/events/notification/renderer/render";
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/notification/${profile}/`.length) : pathname,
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
    (window as unknown as AuditWindow).notificationAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/notification?audit=notification&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#notification-audit-host")).toBeVisible();
  expect(await page.title()).toContain("Notification");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Notification audit lifecycle");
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
    const host = document.querySelector("#notification-audit-host");
    if (!host) throw Error("missing actual Notification host");
    const rect = host.getBoundingClientRect();
    return {
      bodyCSS,
      lang: document.documentElement.lang,
      documentHeight: document.documentElement.scrollHeight,
      x: rect.x,
      y: rect.y,
      width: rect.width,
    };
  });
  env.bodyCSS["line-height"] = (await inheritedLineHeights(page, "body")).body;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing Notification viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).notificationOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
const notices = (page: Page) =>
  page.locator(".ant-notification-list-content > .ant-notification-notice");
const keyed = (page: Page, key: string) =>
  page.locator(`.ant-notification-notice[data-audit-key="${key}"]`);
async function click(page: Page, oracle: Page, id: string, force = false) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click({ force });
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).notificationOracle.events,
  );
  await oracle.close();
}
async function stable(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-notification-list")]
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
type View = {
  tag?: string;
  kind?: number;
  text?: string | null;
  classes?: string[];
  attrs?: Record<string, string>;
  rect?: { x: number; y: number; width: number; height: number };
  value?: string | number | null;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: View[];
  input?: boolean;
};
async function inspect(page: Page) {
  return page.evaluate((): View[] => {
    const custom = new Set<string>();
    const scan = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule)
          for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
        if ("cssRules" in rule) scan((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) scan(sheet.cssRules);
    // Most notices share the same computed styles. Reuse identical records
    // so Playwright serializes each full declaration list just once per page.
    const records = new Map<string, Record<string, string>>();
    const css = (node: Element, pseudo?: string) => {
      const style = getComputedStyle(node, pseudo),
        names = new Set([...style]);
      for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
      const declarations = Object.fromEntries(
        [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
      );
      const key = JSON.stringify(declarations);
      const shared = records.get(key);
      if (shared) return shared;
      records.set(key, declarations);
      return declarations;
    };
    const view = (node: Node): View[] => {
      if (
        node instanceof HTMLTemplateElement &&
        [...node.attributes].some((a) => a.name.startsWith("data-antgo-"))
      )
        return [];
      if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
      const html = node instanceof HTMLElement ? node : null,
        privateID =
          node.classList.contains("ant-notification-notice") &&
          html?.dataset.antgoNotificationKey !== undefined,
        input =
          node instanceof HTMLInputElement &&
          ["notification-draft-input", "notification-renderer-input"].includes(node.id),
        parent = node.parentElement,
        buttonContent =
          html?.dataset.antgoButtonPart === "content" &&
          html.dataset.antgoPart === "button-content" &&
          parent instanceof HTMLButtonElement &&
          parent.id === "notification-draft-action" &&
          parent.dataset.antgoComponent === "button" &&
          html.dataset.antgoButtonPartOwner === parent.id,
        rect = node.getBoundingClientRect(),
        children: View[] = [];
      for (const child of node.childNodes)
        for (const next of view(child)) {
          const previous = children.at(-1);
          if (next.kind === Node.TEXT_NODE && previous?.kind === Node.TEXT_NODE)
            previous.text = String(previous.text) + String(next.text);
          else children.push(next);
        }
      return [
        {
          tag: node.tagName,
          classes: [...node.classList]
            .filter((name) => !(buttonContent && name === "ant-btn-content"))
            .sort(),
          attrs: Object.fromEntries(
            [...node.attributes]
              .filter(
                (a) =>
                  a.name !== "class" &&
                  a.name !== "style" &&
                  !a.name.startsWith("data-antgo-") &&
                  !(privateID && a.name === "id"),
              )
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((a) => [a.name, a.value]),
          ),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          value:
            node instanceof HTMLInputElement
              ? node.value
              : node instanceof HTMLProgressElement
                ? node.value
                : null,
          input,
          css: css(node),
          before: css(node, "::before"),
          after: css(node, "::after"),
          children,
        },
      ];
    };
    return [...document.querySelectorAll(".ant-notification-list")].map(
      (node) => view(node)[0] as View,
    );
  });
}
async function compare(page: Page, oracle: Page, label: string, wait = true) {
  if (wait) {
    await stable(page);
    await stable(oracle);
  }
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`notification-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual, label).toEqual(expected);
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).notificationOracle.events,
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).notificationAudit)).toEqual({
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
}

test("Notification @smoke six placements, same-key update, global maxCount and destroy", async ({
  page,
}) => {
  const run = await open(page, "queue"),
    oracle = await native(page, "queue");
  try {
    for (const placement of ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"])
      await click(page, oracle, `notification-open-${placement}`);
    await expect(notices(page)).toHaveCount(6);
    await expect(notices(oracle)).toHaveCount(6);
    await compare(page, oracle, "six-placements");
    await click(page, oracle, "notification-update");
    for (const side of [page, oracle]) {
      await expect(keyed(side, "place-topRight")).toContainText("Updated topRight");
      await expect(notices(side)).toHaveCount(6);
    }
    await compare(page, oracle, "same-key");
    await click(page, oracle, "notification-extra");
    for (const side of [page, oracle]) {
      await expect(keyed(side, "place-top")).toHaveCount(0);
      await expect(notices(side)).toHaveCount(6);
    }
    await compare(page, oracle, "max-count");
    await click(page, oracle, "notification-destroy");
    for (const side of [page, oracle])
      await expect(side.locator(".ant-notification-list")).toHaveCount(0);
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Notification stack hover pauses remaining progress and same-key updates retain elapsed time", async ({
  page,
}) => {
  const run = await open(page, "timer"),
    oracle = await native(page, "timer"),
    time = Date.UTC(2026, 10, 12, 6);
  try {
    await page.clock.install({ time: time - 1000 });
    await page.clock.pauseAt(time);
    for (const side of [page, oracle]) await side.mouse.move(5, 5);
    for (const name of ["timer-a", "timer-b", "timer-c"])
      await click(page, oracle, `notification-open-${name}`, true);
    // React commits notices asynchronously. Advance the shared clock only
    // after both lists have installed the three progress controls.
    for (const side of [page, oracle]) {
      await expect(side.locator(".ant-notification-list progress")).toHaveCount(3);
      await expect(
        side.locator(".ant-notification-stack:not(.ant-notification-stack-expanded)"),
      ).toHaveCount(1);
    }
    await page.clock.runFor(80);
    for (const side of [page, oracle])
      await expect(
        side.locator(".ant-notification-stack:not(.ant-notification-stack-expanded)"),
      ).toHaveCount(1);
    const values = (side: Page) =>
      side
        .locator("progress")
        .evaluateAll((nodes) => nodes.map((node) => (node as HTMLProgressElement).value));
    expect(await values(page)).toEqual(await values(oracle));
    for (const side of [page, oracle]) await keyed(side, "timer-c").hover({ force: true });
    // Wait for React to publish the forced hover to every stacked notice
    // before advancing either page's animation clock.
    for (const side of [page, oracle])
      await expect(side.locator(".ant-notification-stack-expanded")).toHaveCount(1);
    await page.clock.runFor(400);
    for (const side of [page, oracle])
      await expect(side.locator(".ant-notification-stack-expanded")).toHaveCount(1);
    const paused = await values(page);
    expect(paused).toEqual(await values(oracle));
    await page.clock.runFor(500);
    expect(await values(page)).toEqual(paused);
    expect(await values(oracle)).toEqual(paused);
    await writeFile(
      test.info().outputPath("notification-hover-paused.json"),
      JSON.stringify(
        { actual: await values(page), expected: await values(oracle), paused },
        null,
        2,
      ),
    );
    for (const side of [page, oracle]) await side.mouse.move(5, 5);
    for (const side of [page, oracle])
      await expect(
        side.locator(".ant-notification-stack:not(.ant-notification-stack-expanded)"),
      ).toHaveCount(1);
    await page.clock.runFor(600);
    await click(page, oracle, "notification-update", true);
    expect(await values(page)).toEqual(await values(oracle));
    await page.clock.runFor(720);
    for (const side of [page, oracle]) await expect(notices(side)).toHaveCount(3);
    await page.clock.runFor(600);
    for (const side of [page, oracle])
      await expect(side.locator(".ant-notification-list")).toHaveCount(0);
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Notification Go Input, action callbacks, local Provider and Holder Region lifecycle", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content");
  try {
    await click(page, oracle, "notification-open-draft");
    for (const side of [page, oracle])
      await expect(side.locator("#notification-draft-input")).toBeVisible();
    await compare(page, oracle, "go-content-provider");
    for (const side of [page, oracle])
      await side.locator("#notification-draft-input").fill("Edited draft 😀");
    await click(page, oracle, "notification-draft-action");
    await click(page, oracle, "notification-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#notification-content-revision")).toHaveText("1");
      await expect(side.locator("#notification-draft-input")).toHaveValue("Edited draft 😀");
    }
    await compare(page, oracle, "region-draft");
    for (const side of [page, oracle])
      await keyed(side, "draft").locator(".ant-notification-notice-close").click();
    for (const side of [page, oracle])
      await expect(side.locator(".ant-notification-list")).toHaveCount(0);
    await click(page, oracle, "notification-open-draft");
    for (const side of [page, oracle])
      await expect(side.locator("#notification-draft-input")).toHaveValue("Draft seed");
    await click(page, oracle, "notification-remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#notification-content-removed")).toBeVisible();
      await expect(side.locator(".ant-notification-list")).toHaveCount(0);
      await expect(side.locator("#notification-draft-input")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

async function watchInitialInput(page: Page, id: string) {
  return page.evaluateHandle((id) => {
    const first: { width: string; transitions: string[] }[] = [];
    const watch = new MutationObserver(() => {
      const input = document.getElementById(id);
      if (!input) return;
      watch.disconnect();
      first.push({
        width: getComputedStyle(input).width,
        transitions: input
          .getAnimations()
          .filter(
            (a): a is CSSTransition =>
              a instanceof CSSTransition && a.transitionProperty === "width",
          )
          .map((a) => a.transitionProperty),
      });
    });
    watch.observe(document.body, { childList: true, subtree: true });
    return first;
  }, id);
}

test("Notification dynamic Go renderer admits new models and themes, retains a same-key draft and destroys owned content", async ({
  page,
}) => {
  const run = await open(page, "renderer"),
    oracle = await native(page, "renderer");
  try {
    const widths = await Promise.all(
      [page, oracle].map((side) => watchInitialInput(side, "notification-renderer-input")),
    );
    await click(page, oracle, "notification-render-first");
    for (const side of [page, oracle]) {
      await expect(side.locator("#notification-renderer-version")).toHaveText("Server first");
      await expect(side.locator("#notification-renderer-input")).toHaveValue("Bound seed");
    }
    for (const samples of widths) {
      expect(await samples.jsonValue()).toEqual([{ width: "160px", transitions: [] }]);
      await samples.dispose();
    }
    await compare(page, oracle, "renderer-first");
    for (const side of [page, oracle])
      await side.locator("#notification-renderer-input").fill("Bound draft 😀");
    await click(page, oracle, "notification-render-second");
    for (const side of [page, oracle]) {
      await expect(side.locator("#notification-renderer-version")).toHaveText("Server second");
      await expect(side.locator("#notification-renderer-input")).toHaveValue("Bound draft 😀");
      await expect(notices(side)).toHaveCount(1);
    }
    await compare(page, oracle, "renderer-same-key");
    await click(page, oracle, "notification-destroy");
    for (const side of [page, oracle]) {
      await expect(side.locator(".ant-notification-list")).toHaveCount(0);
      await expect(side.locator("#notification-renderer-input")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    const rendered = run.ledger.filter((e) => e.path === "/events/notification/renderer/render");
    expect(rendered).toHaveLength(2);
    for (const entry of rendered) {
      const response = JSON.parse(entry.body as string) as {
          operations: {
            type: string;
            data: { prepared: { owner: string; models: { name: string }[]; themes: unknown[] } };
          }[];
          resources: { id: string }[];
        },
        operation = response.operations.find((o) => o.type === "notification.open");
      expect(operation).toBeDefined();
      expect(operation?.data.prepared.owner).toMatch(/^notification-renderer-holder-notice-/);
      expect(operation?.data.prepared.models.map((model) => model.name)).toContain(
        "notification-renderer-value",
      );
      expect(operation?.data.prepared.themes.length).toBeGreaterThan(0);
      expect(response.resources.map((resource) => resource.id)).toContain("input");
    }
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Message and Notification rerender under a new Holder theme with the last successful typed keys", async ({
  page,
}) => {
  const calls: string[] = [],
    errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("response", (response) => {
    if (response.request().method() === "POST")
      calls.push(`${new URL(response.url()).pathname} ${response.status()}`);
  });
  const response = await page.goto(
    "/components/notification?audit=notification&profile=migration&csp=strict",
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const width = await watchInitialInput(page, "message-draft");
  await page.locator("#migration-message").click();
  await expect(page.locator("#message-scope")).toHaveText("first-vars M1");
  expect(await width.jsonValue()).toEqual([{ width: "112px", transitions: [] }]);
  await width.dispose();
  await page.locator("#migration-notice").click();
  await expect(page.locator("#notice-scope")).toHaveText("first-vars N1");
  await page.locator("#migration-update").click();
  await expect(page.locator("#notice-scope")).toHaveText("first-vars N2");
  for (const name of ["message", "notice"])
    await page.locator(`#${name}-draft`).fill(`${name} draft`);
  await page.locator("#migration-move").click();
  await expect(page.locator("#feedback-migration")).toHaveAttribute("data-antgo-revision", "2");
  await expect(page.locator("#message-scope")).toHaveText("second-vars M1");
  await expect(page.locator("#notice-scope")).toHaveText("second-vars N2");
  for (const name of ["message", "notice"]) {
    await expect(page.locator(`#${name}-draft`)).toHaveValue(`${name} draft`);
    await expect(page.locator(`#${name}-draft`)).toHaveAttribute("data-antgo-theme", "second");
  }
  const replay = [...calls].sort();
  expect(replay).toEqual([
    "/actions/notification/migration/move 200",
    ...Array(2).fill("/events/notification/migration/message 200"),
    ...Array(3).fill("/events/notification/migration/notice 200"),
  ]);
  await page.locator("#migration-move").click();
  await expect(page.locator("#feedback-migration")).toHaveAttribute("data-antgo-revision", "3");
  expect(calls.filter((c) => c.startsWith("/events/"))).toHaveLength(5);
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Notification keeps distinct placement exits and reverses an interrupted same-key move", async ({
  page,
}) => {
  const run = await open(page, "queue"),
    oracle = await native(page, "queue");
  try {
    await click(page, oracle, "notification-open-topRight");
    await compare(page, oracle, "before-move");
    for (const side of [page, oracle]) {
      const result = await side.evaluate(async () => {
        const rows = () => [...document.querySelectorAll('[data-audit-key="place-topRight"]')];
        const first = rows()[0];
        const action = (id: string) => {
          const button = document.getElementById(id);
          if (!button) throw Error("missing move action");
          button.click();
        };
        const until = async (test: () => boolean) => {
          for (let i = 0; i < 60; i++) {
            if (test()) return;
            await new Promise(requestAnimationFrame);
          }
          throw Error("missing placement transition");
        };
        action("notification-move");
        await until(
          () =>
            rows().length === 2 &&
            !!first?.classList.contains("ant-notification-fade-leave-active"),
        );
        const targets = rows()
          .map((n) => [
            n.closest(".ant-notification-topRight") ? "topRight" : "bottomLeft",
            n.querySelector(".ant-notification-notice-title")?.textContent,
          ])
          .sort();
        const ids = rows()
          .map((n) => n.id)
          .filter(Boolean);
        action("notification-update");
        await until(() => !!first?.textContent?.includes("Updated topRight"));
        return {
          targets,
          distinct: new Set(ids).size === ids.length,
          retained: first?.isConnected,
        };
      });
      expect(result).toEqual({
        targets: [
          ["bottomLeft", "Moved topRight"],
          ["topRight", "place-topRight"],
        ],
        distinct: true,
        retained: true,
      });
      await expect(notices(side)).toHaveCount(1);
      await expect(side.locator(".ant-notification-bottomLeft")).toHaveCount(0);
    }
    await compare(page, oracle, "after-reverse");
    await click(page, oracle, "notification-destroy");
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Notification moves Renderer content without overlapping live input owners", async ({
  page,
}) => {
  const run = await open(page, "renderer"),
    oracle = await native(page, "renderer");
  try {
    await click(page, oracle, "notification-render-first");
    for (const side of [page, oracle])
      await expect(side.locator("#notification-renderer-version")).toHaveText("Server first");
    await compare(page, oracle, "renderer-before-move");
    const observation = await page.evaluateHandle(() => {
      const observations: { active: boolean; ids: number; mounted: number }[][] = [];
      const observer = new MutationObserver(() => {
        const rows = [...document.querySelectorAll<HTMLElement>(".ant-notification-notice")];
        if (rows.length !== 2) return;
        observations.push(
          rows.map((row) => ({
            active: !row.inert,
            ids: row.querySelectorAll("#notification-renderer-input").length,
            mounted: row.querySelectorAll("[data-antgo-component=input]").length,
          })),
        );
        observer.disconnect();
      });
      observer.observe(document.body, { subtree: true, childList: true });
      return observations;
    });
    await click(page, oracle, "notification-render-move");
    for (const side of [page, oracle]) {
      await expect(
        side.locator(".ant-notification-bottomLeft #notification-renderer-version"),
      ).toHaveText("Server moved");
      await expect(notices(side)).toHaveCount(1);
      await expect(side.locator("#notification-renderer-input")).toBeEditable();
    }
    expect(await observation.jsonValue()).toEqual([
      [
        { active: false, ids: 0, mounted: 0 },
        { active: true, ids: 1, mounted: 1 },
      ],
    ]);
    await observation.dispose();
    await compare(page, oracle, "renderer-after-move");
    await click(page, oracle, "notification-destroy");
    for (const side of [page, oracle])
      await expect(side.locator(".ant-notification-list")).toHaveCount(0);
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Showcase Notification changes its stack and threshold without replacing open notices", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/notification?example=notification-demo-stack",
  );
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const trigger = page.getByRole("button", { name: "Show Notification" });
  for (let i = 0; i < 4; i++) await trigger.click();
  const list = page.locator(".ant-notification-stack");
  await expect(list).toBeVisible();
  await expect(list).not.toHaveClass(/ant-notification-stack-expanded/);
  const notices = page.locator(".ant-notification-notice");
  await expect(notices).toHaveCount(4);
  const first = await notices.first().elementHandle();
  await page.getByRole("slider").press("ArrowRight");
  await expect(list).toHaveClass(/ant-notification-stack-expanded/);
  await page.getByRole("switch").click();
  await expect(list).toHaveCount(0);
  await expect(notices).toHaveCount(4);
  expect(await first?.evaluate((n) => n.isConnected)).toBe(true);
  await page.getByRole("button", { name: "Destroy all" }).click();
  await expect(notices).toHaveCount(0);
  expect(posts).toEqual([]);
  await healthy();
});
