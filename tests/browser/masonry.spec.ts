import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { masonryNativeFactory } from "./fixtures/masonry-native";

type Profile = "layout" | "responsive" | "renderer" | "motion";
type Entry = { name: string; data: Record<string, unknown>[]; raw?: unknown[] };
type Ledger = {
  path: string;
  envelope: Record<string, unknown> & { data: unknown };
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
type Environment = {
  css: Record<string, string>;
  bodyCSS: Record<string, string>;
  x: number;
  y: number;
  width: number;
  lang: string;
  documentHeight: number;
};
type AuditWindow = Window & {
  masonryAudit: { errors: string[]; csp: string[] };
  masonryOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    place(env: Environment): void;
  };
  masonryDraft: HTMLInputElement;
};
type Run = { errors: string[]; nativeErrors: string[]; ledger: Ledger[]; oracle?: Page };
const runs = new WeakMap<Page, Run>();
let bundle: Promise<string> | undefined;
const rootID = (profile: Profile) => `masonry-${profile}`;
const rootSelector = (profile: Profile) => `.masonry-audit-${profile}.ant-masonry`;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: masonryNativeFactory,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const nativeRaw =
    run.oracle && !run.oracle.isClosed()
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).masonryOracle.events)
      : null;
  await writeFile(
    test.info().outputPath("masonry-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, nativeRaw }, null, 2),
  );
  await run.oracle?.close();
});
async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) =>
    /^\/(events|queries|actions)\/masonry\//.test(new URL(url).pathname);
  const lookup = (request: { postDataJSON(): unknown }) => {
    const envelope = request.postDataJSON() as Record<string, unknown>;
    return run.ledger.find((entry) => entry.envelope.request === envelope.request);
  };
  page.on("pageerror", (error) => run.errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() === "POST" && relevant(request.url()))
      run.ledger.push({
        path: new URL(request.url()).pathname,
        envelope: request.postDataJSON(),
        finished: false,
      });
  });
  page.on("response", async (response) => {
    if (response.request().method() !== "POST" || !relevant(response.url())) return;
    const entry = lookup(response.request());
    if (!entry) throw Error("missing Masonry request");
    entry.status = response.status();
    entry.body = await response.text();
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && relevant(request.url())) {
      const entry = lookup(request);
      if (entry) entry.finished = true;
    }
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && relevant(request.url())) {
      const entry = lookup(request);
      if (entry) entry.failure = request.failure()?.errorText;
    }
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).masonryAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      audit.errors.push(String(detail?.error?.stack ?? detail?.error ?? detail?.message ?? detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(`${event.violatedDirective}:${event.blockedURI}`),
    );
  });
  const response = await page.goto(
    `/components/masonry?audit=masonry&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  const html = await response?.text();
  if (!html) throw Error("Missing Masonry SSR");
  const ssr = await page.evaluate(
    ({ html, id }) => {
      const doc = new DOMParser().parseFromString(html, "text/html"),
        root = doc.getElementById(id),
        bank = root?.nextElementSibling;
      if (
        !(root instanceof HTMLDivElement) ||
        root.dataset.antgoComponent !== "masonry" ||
        !(bank instanceof HTMLTemplateElement) ||
        bank.dataset.antgoMasonrySources !== id
      )
        throw Error("Invalid actual Masonry SSR source");
      return {
        liveRootChildren: root.childNodes.length,
        sources: [...bank.content.children].map((node) => ({
          tag: node.tagName,
          owner: (node as HTMLElement).dataset.antgoMasonryOwner,
          index: (node as HTMLElement).dataset.antgoMasonrySource,
        })),
        rendererDrafts: [...bank.content.querySelectorAll("template")].reduce(
          (count, node) => count + node.content.querySelectorAll("#masonry-renderer-draft").length,
          0,
        ),
      };
    },
    { html, id: rootID(profile) },
  );
  expect(ssr.liveRootChildren).toBe(0);
  expect(ssr.sources).toEqual(
    Array.from({ length: 6 }, (_, index) => ({
      tag: "TEMPLATE",
      owner: rootID(profile),
      index: String(index),
    })),
  );
  if (profile === "renderer") expect(ssr.rendererDrafts).toBe(1);
  await writeFile(test.info().outputPath("masonry-ssr.json"), JSON.stringify(ssr, null, 2));
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function environment(page: Page): Promise<Environment> {
  return page.locator("#masonry-audit-host").evaluate((host) => {
    const inherited = [
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "line-height",
      "letter-spacing",
      "word-spacing",
      "color",
      "direction",
      "text-align",
      "text-transform",
      "text-indent",
      "white-space",
      "visibility",
      "color-scheme",
    ];
    const custom = new Set<string>();
    const visit = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule)
          for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
        if ("cssRules" in rule) visit((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
    const read = (node: Element, names: string[]) => {
      const style = getComputedStyle(node);
      return Object.fromEntries(
        [...new Set([...names, ...custom])]
          .filter((name) => style.getPropertyValue(name) !== "")
          .map((name) => [name, style.getPropertyValue(name)]),
      );
    };
    const rect = host.getBoundingClientRect();
    return {
      css: read(host, [
        ...inherited,
        "position",
        "display",
        "flex-direction",
        "flex-wrap",
        "align-items",
        "justify-content",
        "align-content",
        "gap",
        "row-gap",
        "column-gap",
        "max-width",
      ]),
      bodyCSS: read(document.body, [
        ...inherited,
        "position",
        "margin-top",
        "margin-right",
        "margin-bottom",
        "margin-left",
        "padding-top",
        "padding-right",
        "padding-bottom",
        "padding-left",
      ]),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
      documentHeight: document.documentElement.scrollHeight,
    };
  });
}
async function native(page: Page, profile: Profile, run: Run) {
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("Masonry requires viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (error) => run.nativeErrors.push(error.stack ?? error.message));
  oracle.on("console", (message) => recordConsoleError(message, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  const env = await environment(page);
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).masonryOracle.mount(profile, env),
    { profile, env },
  );
  for (const side of [page, oracle])
    await expect(side.locator(`${rootSelector(profile)} > .ant-masonry-item`)).toHaveCount(6);
  await expect
    .poll(() =>
      oracle.evaluate(() => (window as unknown as AuditWindow).masonryOracle.events.length),
    )
    .toBeGreaterThan(0);
  await expect
    .poll(
      () => run.ledger.filter((entry) => entry.path === `/events/masonry/${profile}/layout`).length,
    )
    .toBeGreaterThan(0);
  return oracle;
}
async function stable(page: Page, profile: Profile) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator(rootSelector(profile))).not.toHaveAttribute("aria-busy", "true");
  await expect
    .poll(() =>
      page
        .locator(rootSelector(profile))
        .evaluate(
          (root) =>
            root
              .getAnimations({ subtree: true })
              .filter(
                (animation) =>
                  Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                  (animation.pending || animation.playState === "running"),
              ).length,
        ),
    )
    .toBe(0);
}
type View = {
  kind?: number;
  text?: string | null;
  tag?: string;
  namespace?: string | null;
  classes?: string[];
  attrs?: { name: string; namespace: string | null; localName: string; value: string }[];
  rect?: {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  input?: { id: string; value: string };
  focused?: boolean;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: View[];
};
async function inspect(page: Page, profile: Profile) {
  return page.evaluate(
    ({ profile, id }): View => {
      const roots = document.querySelectorAll(`.masonry-audit-${profile}.ant-masonry`);
      if (roots.length !== 1) throw Error("Non-unique declared Masonry root");
      const root = roots[0],
        sdk = root instanceof HTMLElement && root.dataset.antgoComponent === "masonry";
      if (!(root instanceof HTMLDivElement)) throw Error("Invalid Masonry root");
      if (sdk) {
        const bank = root.nextElementSibling,
          config = JSON.parse(root.dataset.antgoProps ?? "null");
        if (
          root.id !== id ||
          !(bank instanceof HTMLTemplateElement) ||
          bank.dataset.antgoMasonrySources !== id ||
          config.items.length !== 6
        )
          throw Error("Invalid Masonry ownership");
        for (const [index, node] of [...root.children].entries())
          if (
            !(node instanceof HTMLDivElement) ||
            node.dataset.antgoMasonryOwner !== id ||
            node.dataset.antgoMasonryItem !== String(index) ||
            node.dataset.antgoSemanticPartOwner !== id ||
            node.dataset.antgoSemanticPart !== `item-${index}`
          )
            throw Error("Invalid actual Masonry item source");
      }
      const custom = new Set<string>(),
        dictionaries = new Map<string, Record<string, string>>();
      const visit = (rules: CSSRuleList) => {
        for (const rule of rules) {
          if (rule instanceof CSSStyleRule)
            for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
          if ("cssRules" in rule) visit((rule as CSSGroupingRule).cssRules);
        }
      };
      for (const sheet of document.styleSheets) visit(sheet.cssRules);
      const css = (node: Element, pseudo?: string) => {
        const declaration = getComputedStyle(node, pseudo),
          names = new Set([...declaration]);
        for (const name of custom) if (declaration.getPropertyValue(name) !== "") names.add(name);
        const value = Object.fromEntries(
            [...names].sort().map((name) => [name, declaration.getPropertyValue(name)]),
          ),
          key = JSON.stringify(value),
          prior = dictionaries.get(key);
        if (prior) return prior;
        dictionaries.set(key, value);
        return value;
      };
      const view = (node: Node): View => {
        if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
        const children: View[] = [];
        for (const child of node.childNodes) {
          const next = view(child),
            prior = children.at(-1);
          if (prior?.kind === Node.TEXT_NODE && next.kind === Node.TEXT_NODE)
            prior.text = String(prior.text) + String(next.text);
          else children.push(next);
        }
        const region =
          sdk &&
          profile === "layout" &&
          node instanceof HTMLDivElement &&
          node.id === "masonry-layout-grow-region" &&
          node.dataset.antgoRegion === node.id &&
          node.parentElement === root.children[5] &&
          node.dataset.antgoTheme === root.dataset.antgoTheme &&
          node.dataset.antgoCssVar === root.dataset.antgoCssVar &&
          JSON.parse(root.dataset.antgoProps ?? "null").items[5]?.key.kind === "string" &&
          JSON.parse(root.dataset.antgoProps ?? "null").items[5]?.key.scalar === "grow";
        const r = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          namespace: node.namespaceURI,
          classes: [...node.classList]
            .filter((name) => !region || name !== node.dataset.antgoCssVar)
            .sort(),
          attrs: [...node.attributes]
            .filter(
              (attribute) =>
                attribute.name !== "class" &&
                attribute.name !== "style" &&
                !attribute.name.startsWith("data-antgo-") &&
                !(sdk && node === root && attribute.name === "id"),
            )
            .map((attribute) => ({
              name: attribute.name,
              namespace: attribute.namespaceURI,
              localName: attribute.localName,
              value: attribute.value,
            }))
            .sort((a, b) => `${a.namespace}:${a.name}`.localeCompare(`${b.namespace}:${b.name}`)),
          rect: {
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            left: r.left,
          },
          ...(node instanceof HTMLInputElement
            ? { input: { id: node.id, value: node.value } }
            : {}),
          focused: document.activeElement === node,
          css: css(node),
          before: css(node, "::before"),
          after: css(node, "::after"),
          children,
        };
      };
      return view(root);
    },
    { profile, id: rootID(profile) },
  );
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await stable(page, profile);
  await stable(oracle, profile);
  const [actual, expected] = await Promise.all([inspect(page, profile), inspect(oracle, profile)]);
  await writeFile(
    test.info().outputPath(`masonry-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual, label).toEqual(expected);
}
function layoutEntries(run: Run, profile: Profile) {
  return run.ledger
    .filter((entry) => entry.path === `/events/masonry/${profile}/layout`)
    .map((entry) => {
      if (!Array.isArray(entry.envelope.data)) throw Error("Masonry callback must be array");
      return {
        name: "layout",
        data: entry.envelope.data.map((value) => readComputed(value as ComputedValue)),
      };
    });
}
async function events(page: Page, oracle: Page, profile: Profile, run: Run) {
  const raw = await oracle.evaluate(() => (window as unknown as AuditWindow).masonryOracle.events);
  const expected = raw.map(({ name, data }) => ({ name, data }));
  await expect.poll(() => layoutEntries(run, profile)).toEqual(expected);
  await writeFile(
    test.info().outputPath("masonry-layout-events.json"),
    JSON.stringify({ actual: layoutEntries(run, profile), nativeRaw: raw, expected }, null, 2),
  );
  expect(await page.locator(rootSelector(profile)).count()).toBe(1);
  return expected;
}
async function healthyPage(page: Page, run: Run) {
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  for (const entry of run.ledger) {
    expect(entry.failure).toBeUndefined();
    expect(entry.status).toBe(200);
    const body = JSON.parse(entry.body as string);
    expect(body.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[key]).toEqual(entry.envelope[key]);
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).masonryAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const script = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!script?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (node) => node.nonce === script.nonce && !!node.sheet && node.isConnected,
        )
      );
    }),
  ).toBe(true);
}

async function healthy(page: Page, oracle: Page, run: Run) {
  await healthyPage(page, run);
  expect(
    await oracle.evaluate(() =>
      (window as unknown as AuditWindow).masonryOracle.events.every(
        (event) => event.data.length === 6,
      ),
    ),
  ).toBe(true);
}
async function resize(page: Page, oracle: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await oracle.setViewportSize({ width, height: 900 });
  const env = await environment(page);
  await oracle.evaluate((env) => (window as unknown as AuditWindow).masonryOracle.place(env), env);
}
async function columns(oracle: Page) {
  return oracle.evaluate(() =>
    (window as unknown as AuditWindow).masonryOracle.events.at(-1)?.data.map((item) => item.column),
  );
}
test("Masonry real Children measurements Fresh resize and full layout records match native @smoke", async ({
  page,
}) => {
  const run = await open(page, "layout"),
    oracle = await native(page, "layout", run);
  await compare(page, oracle, "layout", "layout-initial");
  await events(page, oracle, "layout", run);
  for (const side of [page, oracle]) {
    const items = side.locator(`${rootSelector("layout")} > .ant-masonry-item`);
    await expect(items.nth(2)).toHaveText("0");
    await expect(items.nth(3)).toBeEmpty();
    await expect(items.nth(4)).toBeEmpty();
    expect(await items.nth(1).evaluate((node) => node.getBoundingClientRect().height)).toBe(56);
  }
  const height = await page
    .locator(rootSelector("layout"))
    .evaluate((node) => node.getBoundingClientRect().height);
  const originalCallbacks = layoutEntries(run, "layout").length;
  for (const side of [page, oracle]) await side.locator("#masonry-layout-grow").click();
  await expect(page.locator("#masonry-layout-grow")).toHaveText("Grown");
  await expect(oracle.locator("#masonry-layout-grow")).toHaveText("Grown");
  await expect
    .poll(() =>
      page.locator(rootSelector("layout")).evaluate((node) => node.getBoundingClientRect().height),
    )
    .toBe(height + 40);
  await compare(page, oracle, "layout", "layout-grown");
  await events(page, oracle, "layout", run);
  expect(layoutEntries(run, "layout")).toHaveLength(originalCallbacks);
  expect(run.ledger.filter((entry) => entry.path === "/actions/masonry/layout/grow")).toHaveLength(
    1,
  );
  await healthy(page, oracle, run);
});
test("Masonry RTL responsive columns and two gutters use actual viewport geometry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const run = await open(page, "responsive"),
    oracle = await native(page, "responsive", run);
  await compare(page, oracle, "responsive", "responsive-wide");
  await events(page, oracle, "responsive", run);
  expect(new Set(await columns(oracle)).size).toBe(4);
  for (const side of [page, oracle])
    await side.locator("#masonry-screen-xl").dispatchEvent("click");
  await expect.poll(async () => new Set(await columns(oracle)).size).toBe(3);
  await compare(page, oracle, "responsive", "responsive-theme");
  await events(page, oracle, "responsive", run);
  await resize(page, oracle, 390);
  await expect.poll(() => columns(oracle)).toEqual([0, 0, 0, 0, 0, 0]);
  await compare(page, oracle, "responsive", "responsive-narrow");
  await events(page, oracle, "responsive", run);
  await healthy(page, oracle, run);
});
test("Masonry Go measured-column Renderer preserves draft selection and clears its parent Region", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const run = await open(page, "renderer"),
    oracle = await native(page, "renderer", run);
  await compare(page, oracle, "renderer", "renderer-initial");
  await events(page, oracle, "renderer", run);
  const identity = await page.locator("#masonry-renderer-draft").evaluate((node) => ({
    id: node.id,
    component: (node as HTMLElement).dataset.antgoComponent,
    key: (node as HTMLElement).dataset.antgoStateKey,
    instance: (node as HTMLElement).dataset.antgoInstance,
  }));
  expect(identity.key).toBeTruthy();
  const revision = await page
    .locator("#masonry-renderer-render")
    .getAttribute("data-antgo-revision");
  const beforeQueries = run.ledger.filter(
    (entry) => entry.path === "/queries/masonry/renderer",
  ).length;
  for (const side of [page, oracle]) {
    await side.locator("#masonry-renderer-draft").fill("Masonry draft edited");
    await side.locator("#masonry-renderer-draft").evaluate((node) => {
      const input = node as HTMLInputElement;
      (window as unknown as AuditWindow).masonryDraft = input;
      input.focus();
      input.setSelectionRange(1, 7, "backward");
    });
  }
  // Viewport changes keep the real Input focused; the Go HTTP Region must restore that bookmark.
  await resize(page, oracle, 700);
  await expect.poll(async () => new Set(await columns(oracle)).size).toBe(2);
  await expect(page.locator("#masonry-renderer-render")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await expect
    .poll(() => run.ledger.filter((entry) => entry.path === "/queries/masonry/renderer").length)
    .toBe(beforeQueries + 1);
  for (const side of [page, oracle]) {
    const input = side.locator("#masonry-renderer-draft");
    await expect(input).toHaveValue("Masonry draft edited");
    await expect(input).toBeFocused();
    expect(
      await input.evaluate((node) => [
        (node as HTMLInputElement).selectionStart,
        (node as HTMLInputElement).selectionEnd,
        (node as HTMLInputElement).selectionDirection,
      ]),
    ).toEqual([1, 7, "backward"]);
    expect(
      await input.evaluate((node) => node === (window as unknown as AuditWindow).masonryDraft),
    ).toBe(side === oracle);
    const labels = await side
      .locator(`${rootSelector("renderer")} [data-masonry-label]`)
      .allTextContents();
    const currentColumns = await columns(oracle);
    expect(currentColumns).toBeDefined();
    expect(labels).toEqual(
      currentColumns?.map(
        (column, index) =>
          "Record " +
          String(index + 1).padStart(2, "0") +
          " · index " +
          index +
          " · column " +
          column,
      ),
    );
  }
  expect(
    await page.locator("#masonry-renderer-draft").evaluate((node) => ({
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
      instance: (node as HTMLElement).dataset.antgoInstance,
    })),
  ).toEqual(identity);
  await compare(page, oracle, "renderer", "renderer-two-columns");
  await events(page, oracle, "renderer", run);
  const currentColumns = await columns(oracle),
    queries = run.ledger.filter((entry) => entry.path === "/queries/masonry/renderer");
  expect(queries.at(-1)?.envelope.data).toEqual({
    version: "masonry-audit-v1",
    columns: currentColumns,
  });
  const callbacks = layoutEntries(run, "renderer").length,
    queryCount = queries.length;
  for (const side of [page, oracle]) {
    await side.locator("#masonry-renderer-sibling").click();
    await expect(side.locator("#masonry-renderer-revision")).toHaveText("1");
    await expect(side.locator("#masonry-renderer-draft")).toHaveValue("Masonry draft edited");
  }
  await stable(page, "renderer");
  await stable(oracle, "renderer");
  await events(page, oracle, "renderer", run);
  expect(layoutEntries(run, "renderer")).toHaveLength(callbacks);
  expect(run.ledger.filter((entry) => entry.path === "/queries/masonry/renderer")).toHaveLength(
    queryCount,
  );
  for (const side of [page, oracle]) {
    await side.locator("#masonry-renderer-remove").click();
    await expect(side.locator("#masonry-renderer-removed")).toHaveText("Removed");
    await expect(side.locator(rootSelector("renderer"))).toHaveCount(0);
    await expect(side.locator("#masonry-renderer-draft")).toHaveCount(0);
  }
  await expect(page.locator("#masonry-renderer-render")).toHaveCount(0);
  await expect(page.locator('template[data-antgo-masonry-sources="masonry-renderer"]')).toHaveCount(
    0,
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(layoutEntries(run, "renderer")).toHaveLength(callbacks);
  expect(run.ledger.filter((entry) => entry.path === "/queries/masonry/renderer")).toHaveLength(
    queryCount,
  );
  await healthy(page, oracle, run);
});

test("Masonry Region transfers a paused position and retires deleted keys after opacity ends", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const run = await open(page, "motion");
  await stable(page, "motion");
  const root = page.locator("#masonry-motion");
  const moving = root.locator('[data-antgo-masonry-item="3"]');
  const retired = root.locator("[data-antgo-masonry-leave]");
  await page.evaluate(() => {
    let positionCaptured = false;
    document.addEventListener("transitionrun", (event) => {
      const node = event.target;
      if (!(node instanceof HTMLElement) || node.parentElement?.id !== "masonry-motion") return;
      const moving =
        event.propertyName === "top" && node.dataset.antgoMasonryItem === "3" && !positionCaptured;
      const leaving =
        event.propertyName === "opacity" && node.hasAttribute("data-antgo-masonry-leave");
      if (!moving && !leaving) return;
      for (const animation of node.getAnimations()) {
        if (
          !(animation instanceof CSSTransition) ||
          animation.transitionProperty !== event.propertyName
        )
          continue;
        animation.pause();
        animation.currentTime = moving ? 90 : 50;
        if (moving) positionCaptured = true;
      }
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const position = () =>
    moving.evaluate((node) => {
      const animation = node
        .getAnimations()
        .find((entry) => entry instanceof CSSTransition && entry.transitionProperty === "top");
      return {
        time: animation?.currentTime,
        paused: animation?.playState === "paused",
        top: getComputedStyle(node).top,
      };
    });
  await expect.poll(position).toMatchObject({ time: 90, paused: true });
  const previous = await position();
  await page.locator("#masonry-motion-refresh").click();
  await expect(page.locator("#masonry-motion-region")).toHaveAttribute("data-antgo-revision", "2");
  await expect.poll(position).toEqual(previous);
  await moving.evaluate((node) => {
    for (const animation of node.getAnimations()) animation.finish();
  });
  await stable(page, "motion");
  const first = root.locator('[data-antgo-masonry-item="0"]');
  const previousHeight = await first.evaluate((node) => node.getBoundingClientRect().height);
  await page.locator("#masonry-motion-remove").click();
  await expect(page.locator("#masonry-motion-region")).toHaveAttribute("data-antgo-revision", "3");
  await expect(retired).toHaveClass(/ant-masonry-item-fade-leave-active/);
  await expect(retired).toContainText("Record 01");
  await expect(retired).toHaveAttribute("aria-hidden", "true");
  await expect(retired.locator("[id], [data-antgo-component]")).toHaveCount(0);
  await expect(first).toContainText("Record 02");
  await expect(root.locator("[data-antgo-masonry-item]")).toHaveCount(5);
  expect(await retired.evaluate((node) => node.getBoundingClientRect().height)).toBe(
    previousHeight,
  );
  await expect
    .poll(() => retired.evaluate((node) => Number(getComputedStyle(node).opacity)))
    .toBeGreaterThan(0);
  expect(await retired.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeLessThan(1);
  await retired.evaluate((node) => {
    for (const animation of node.getAnimations()) animation.finish();
  });
  await expect(retired).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style*="masonry-motion:motion"]'),
  ).toHaveCount(0);
  await stable(page, "motion");
  await healthyPage(page, run);
});

test("Masonry preserves a leaving key across a second removal and cancels ghosts on a fast reversal", async ({
  page,
}) => {
  const run = await open(page, "motion");
  await stable(page, "motion");
  const root = page.locator("#masonry-motion"),
    region = page.locator("#masonry-motion-region");
  const leaves = root.locator("[data-antgo-masonry-leave]");
  const first = leaves.filter({ hasText: "Record 01" });
  await page.evaluate(() => {
    const paused = new Set<string>();
    document.addEventListener("transitionrun", (event) => {
      const n = event.target;
      if (
        !(n instanceof HTMLElement) ||
        !n.hasAttribute("data-antgo-masonry-leave") ||
        event.propertyName !== "opacity"
      )
        return;
      // Pause each visual item once. A replacement must inherit the clock
      // without help from this handler.
      if (paused.has(n.textContent)) return;
      for (const animation of n.getAnimations()) {
        if (
          !(animation instanceof CSSTransition) ||
          animation.transitionProperty !== "opacity" ||
          animation.playState === "paused"
        )
          continue;
        paused.add(n.textContent);
        animation.pause();
        animation.currentTime = 65;
      }
    });
  });
  async function change(action: string, revision: number) {
    await page.locator(`#masonry-motion-${action}`).click();
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision));
  }
  const opacity = () => first.evaluate((n) => getComputedStyle(n).opacity);
  const phase = () =>
    first.evaluate((n) =>
      n
        .getAnimations()
        .filter((a) => a instanceof CSSTransition && a.transitionProperty === "opacity")
        .map((a) => [a.playState, a.currentTime]),
    );
  await change("remove", 2);
  await expect(first).toHaveClass(/fade-leave-active/);
  await expect.poll(phase).toEqual([["paused", 65]]);
  await expect.poll(async () => Number(await opacity())).toBeLessThan(1);
  const captured = await opacity();
  expect(Number(captured)).toBeGreaterThan(0);
  await change("remove", 3);
  await expect(first).toHaveCount(1);
  await expect.poll(phase).toEqual([["paused", 65]]);
  await expect.poll(opacity).toBe(captured);
  await change("remove-pair", 4);
  await expect(leaves).toHaveCount(2);
  await expect.poll(phase).toEqual([["paused", 65]]);
  await expect.poll(opacity).toBe(captured);
  await expect(leaves.locator("[id],[data-antgo-component]")).toHaveCount(0);
  for (const item of await leaves.all()) {
    await expect(item).toHaveAttribute("aria-hidden", "true");
    await expect(item).toHaveJSProperty("inert", true);
  }
  await change("refresh", 5);
  await expect(leaves).toHaveCount(0);
  await expect(root.locator("[data-antgo-masonry-item]")).toHaveCount(6);
  await expect(
    root.locator("[data-antgo-masonry-item]").filter({ hasText: "Record 01" }),
  ).toHaveCount(1);
  await stable(page, "motion");
  await expect(
    page.locator('style[data-antgo-component-style*="masonry-motion:motion"]'),
  ).toHaveCount(0);
  await healthyPage(page, run);
});

test("Masonry dynamic demo keeps the columns and transitions only changed cards", async ({
  page,
}) => {
  await page.setViewportSize({ width: 979, height: 854 });
  const healthy = await openComponent(page, "/components/masonry");
  const demo = page.locator("#masonry-demo-dynamic");
  const list = demo.locator("#masonry-dynamic");
  const card = (id: number) =>
    list.locator(`[data-antgo-masonry-item]:has(button[data-number="${id}"])`);
  await expect(list.locator("[data-antgo-masonry-item]")).toHaveCount(15);
  await demo.scrollIntoViewIfNeeded();
  await expect(list.locator(".ant-masonry-item-fade")).toHaveCount(0);

  const sample = await demo.evaluateHandle((host) => {
    const events: string[] = [];
    const list = () => {
      const root = host.querySelector("#masonry-dynamic");
      if (!root) throw Error("missing dynamic list");
      return root;
    };
    const read = () => {
      const root = list();
      const box = root.getBoundingClientRect();
      const items = Object.fromEntries(
        [...root.querySelectorAll<HTMLButtonElement>("button[data-number]")].map((button) => {
          const rect = button.getBoundingClientRect();
          return [button.dataset.number, { x: rect.x - box.x, y: rect.y - box.y }];
        }),
      );
      return { height: box.height, items };
    };
    const start = read();
    let minHeight = start.height;
    let leaving: ReturnType<typeof read>["items"][string] | undefined;
    // A clock snapshot can reattach an effect and dispatch transitionrun twice
    // for the same CSSTransition. Count the actual transitions in painted frames.
    const seen = new WeakSet<Animation>();
    const observe = () => {
      const root = list();
      minHeight = Math.min(minHeight, root.getBoundingClientRect().height);
      for (const motion of root.getAnimations({ subtree: true })) {
        if (!(motion instanceof CSSTransition) || seen.has(motion)) continue;
        seen.add(motion);
        const node = (motion.effect as KeyframeEffect).target;
        if (node === root && motion.transitionProperty === "height") events.push("height");
        if (!node?.matches(".ant-masonry-item")) continue;
        const id = node.querySelector<HTMLButtonElement>("button")?.dataset.number;
        events.push(`${id}:${motion.transitionProperty}`);
        if (node.hasAttribute("data-antgo-masonry-leave")) leaving = read().items["9"];
      }
      frame = requestAnimationFrame(observe);
    };
    let frame = requestAnimationFrame(observe);
    return {
      start,
      events,
      read,
      stop() {
        cancelAnimationFrame(frame);
        return { minHeight, leaving };
      },
    };
  });
  await card(9).getByRole("button").click();
  await expect(list.locator("[data-antgo-masonry-item]")).toHaveCount(14);
  await expect(list.locator("[data-antgo-masonry-leave]")).toHaveCount(0);
  await expect.poll(() => sample.evaluate(({ events }) => events)).toContain("12:top");
  await expect
    .poll(() => sample.evaluate(({ read }) => read().items["12"]))
    .toEqual(await sample.evaluate(({ start }) => start.items["9"]));
  const { start, removed } = await sample.evaluate(({ start, read }) => ({
    start,
    removed: read(),
  }));
  const { "9": previous, ...remaining } = start.items;
  expect(removed.items).toEqual({ ...remaining, "12": previous });
  await demo.getByRole("button", { name: "Add Item" }).click();
  await expect(card(16)).toBeVisible();
  await expect.poll(() => sample.evaluate(({ events }) => events)).toContain("16:opacity");
  await expect(list.locator(".ant-masonry-item-fade")).toHaveCount(0);
  const result = await sample.evaluate(({ events, stop }) => ({ events, ...stop() }));
  expect(result.leaving).toEqual(start.items["9"]);
  expect(result.minHeight).toBe(start.height);
  expect(result.events.sort()).toEqual(["12:top", "16:opacity", "9:opacity", "height"]);
  await sample.dispose();
  await healthy();
});
