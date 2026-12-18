import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../../tools/web/testing";
import { fieldPresentation } from "./field-presentation";
import { inheritedLineHeights } from "./line-height";

type Profile = string;
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  [name: string]: {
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
type RuntimeWindow = Window & { [name: string]: { errors: string[]; csp: string[] } };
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
  comparison?: { actual: Entry[]; expected: Entry[] };
};
export type ComponentAuditOptions = {
  nativeFactory: string;
  sameOrigin?: boolean;
  query: string;
  httpName: string;
  artifactName: string;
  route: string;
  host: string;
  root: string;
  roots: string;
  popups: string;
  auditWindow: string;
  oracleWindow: string;
  title: string;
};

export function createComponentAudit(options: ComponentAuditOptions) {
  const { query, httpName, artifactName } = options;
  const oracleName = options.oracleWindow,
    auditName = options.auditWindow;
  const runs = new WeakMap<Page, Run>();
  let bundle: Promise<string> | undefined;
  function nativeBundle() {
    const require = createRequire(path.resolve(__dirname, "../../../tools/web/package.json"));
    for (const [name, version] of [
      ["antd", "6.7.4"],
      ["react", "19.2.5"],
      ["react-dom", "19.2.5"],
      ["dayjs", "1.11.23"],
    ])
      expect(require(`${name}/package.json`).version).toBe(version);
    expect(
      require(
        path.resolve(path.dirname(require.resolve("@rc-component/picker")), "../package.json"),
      ).version,
    ).toBe("1.17.0");
    bundle ??= build({
      stdin: {
        resolveDir: path.resolve(__dirname, "../../../tools/web"),
        contents: options.nativeFactory,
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
            (name) => (window as unknown as AuditWindow)[name].events,
            oracleName,
          )
        : null);
    await writeFile(
      test.info().outputPath(`${artifactName}-http-final.json`),
      JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
    );
  });

  async function open(page: Page, profile: Profile) {
    const run: Run = { errors: [], nativeErrors: [], ledger: [] };
    runs.set(page, run);
    const relevant = (url: string) =>
      new RegExp(`^/(events|actions)/${httpName}/`).test(new URL(url).pathname);
    const find = (request: { postDataJSON(): unknown }) => {
      const raw = request.postDataJSON() as { request: string },
        entry = run.ledger.find((e) => e.envelope.request === raw.request);
      if (!entry) throw Error("missing DatePicker HTTP entry");
      return entry;
    };
    page.on("pageerror", (error) => run.errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, run.errors));
    page.on("request", (request) => {
      if (request.method() !== "POST" || !relevant(request.url())) return;
      const pathname = new URL(request.url()).pathname,
        callback = pathname.startsWith(`/events/${httpName}/${profile}/`);
      run.ledger.push({
        path: pathname,
        callback,
        name: callback ? pathname.slice(`/events/${httpName}/${profile}/`.length) : pathname,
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
    await page.addInitScript(
      ({ auditName }) => {
        const audit = { errors: [] as string[], csp: [] as string[] };
        (window as unknown as RuntimeWindow)[auditName] = audit;
        document.addEventListener("antgo:error", (e) =>
          audit.errors.push(String((e as CustomEvent).detail)),
        );
        document.addEventListener("securitypolicyviolation", (e) =>
          audit.csp.push(e.violatedDirective),
        );
      },
      { auditName },
    );
    await page.clock.install({ time: new Date(Date.UTC(2026, 10, 12, 12)) });
    await page.clock.resume();
    const response = await page.goto(
      `${options.route}?audit=${query}&profile=${profile}&csp=strict`,
    );
    expect(response?.status()).toBe(200);
    expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await expect(page.locator(options.host)).toBeVisible();
    expect(await page.title()).toContain(options.title);
    return run;
  }
  async function native(page: Page, profile: Profile) {
    const run = runs.get(page);
    if (!run) throw Error("missing DatePicker audit lifecycle");
    const env = await page.evaluate((hostSelector) => {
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
      const host = document.querySelector(hostSelector);
      if (!host) throw Error("missing actual DatePicker host");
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
      // The reference host inherits the same documentation palette. Read
      // only the page shell, never the component's own CSS variables.
      const site = host.closest(".docsite");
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
        flowEnd: document.body.getBoundingClientRect().bottom + scrollY,
        x: rect.x,
        y: rect.y,
        width: rect.width,
      };
    }, options.host);
    const heights = await inheritedLineHeights(page, options.host);
    env.bodyCSS["line-height"] = heights.body;
    env.css["line-height"] = heights.host;
    const oracle = await page.context().newPage();
    run.oracle = oracle;
    const viewport = page.viewportSize();
    if (!viewport) throw Error("missing DatePicker viewport");
    await oracle.setViewportSize(viewport);
    oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
    oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
    const html =
      '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>';
    if (options.sameOrigin) {
      // Keep binary transfers and cancellation on the original network stack.
      // Only the independent React host document is supplied by the fixture.
      const location = new URL("/fixtures/native-component-host", page.url()).href;
      await oracle.route(
        location,
        (route) => route.fulfill({ contentType: "text/html", body: html }),
        { times: 1 },
      );
      await oracle.goto(location);
    } else {
      await oracle.setContent(html);
    }
    await oracle.addScriptTag({ content: await nativeBundle() });
    await oracle.evaluate(
      ({ profile, env, oracleName }) =>
        (window as unknown as AuditWindow)[oracleName].mount(profile, env),
      { profile, env, oracleName },
    );
    return oracle;
  }
  async function click(page: Page, oracle: Page, id: string) {
    for (const side of [page, oracle]) await side.locator(`#${id}`).click();
  }
  async function closeOracle(oracle: Page, run: Run) {
    run.expected = await oracle.evaluate(
      (name) => (window as unknown as AuditWindow)[name].events,
      oracleName,
    );
    await oracle.close();
  }
  async function healthy(
    page: Page,
    oracle: Page,
    run: Run,
    projectCallback?: (entry: Entry) => Entry,
  ) {
    const expected = await oracle.evaluate(
      (name) => (window as unknown as AuditWindow)[name].events,
      oracleName,
    );
    await expect
      .poll(() => {
        const actual = run.ledger
          .filter((e) => e.callback)
          .map((e) => ({ name: e.name, data: e.envelope.data }))
          .map((entry) => (projectCallback ? projectCallback(entry) : entry));
        // Keep the raw transport ledger alongside the logical callback comparison.
        run.comparison = { actual, expected };
        return actual;
      })
      .toEqual(expected);
    await expect.poll(() => run.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
    for (const e of run.ledger) {
      expect(e.failure).toBeUndefined();
      expect(e.status).toBe(200);
      const body = JSON.parse(e.body as string);
      expect(body.outcome).toBe("ok");
      for (const name of [
        "protocol",
        "build",
        "scope",
        "request",
        "sequence",
        "region",
        "revision",
      ])
        expect(body[name]).toEqual(e.envelope[name]);
    }
    expect(run.errors).toEqual([]);
    expect(run.nativeErrors).toEqual([]);
    expect(
      await page.evaluate((name) => (window as unknown as RuntimeWindow)[name], auditName),
    ).toEqual({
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
      test.info().outputPath(`${artifactName}-business.json`),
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
      side.evaluate(
        ({ id, rootSelector, rootsSelector, popupsSelector }) => {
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
            if (node.matches('[data-modal-method] [role="dialog"]') && attrs["aria-labelledby"]) {
              const label = attrs["aria-labelledby"];
              const targets = document.querySelectorAll(`#${CSS.escape(label)}`);
              const target = targets[0];
              if (
                targets.length !== 1 ||
                !target ||
                !node.contains(target) ||
                ![...target.classList].some((token) => token.endsWith("-modal-title"))
              )
                throw Error("modal: dialog must name its own unique title");
              attrs["aria-labelledby"] = JSON.stringify([target.className, target.textContent]);
            }
            if (
              node.matches(".ant-table-filter-dropdown [role=menuitem]") &&
              attrs["data-menu-id"]
            ) {
              const menu = node.closest<HTMLElement>("[role=menu]");
              const key = attrs["data-menu-id"].replace(/^rc-menu-uuid-_r_[0-9a-z]+_-/, "");
              if (menu?.dataset.antgoMenuOwner) {
                const expected = node.getAttribute("data-antgo-menu-key");
                if (!expected || attrs["data-menu-id"] !== `${menu.id}-${expected}`)
                  throw Error("table: filter menu identity lost");
                attrs["data-menu-id"] = expected;
              } else {
                if (!key || key === attrs["data-menu-id"])
                  throw Error("table: unrecognized React menu key");
                attrs["data-menu-id"] = key;
              }
            }
            if (node.matches(".ant-table-filter-dropdown input[data-table-filter-choice]")) {
              const key = node
                .closest("[data-antgo-menu-key]")
                ?.getAttribute("data-antgo-menu-key");
              if (!key || key !== attrs["data-table-filter-choice"])
                throw Error("table: filter item is not bound to its own control");
              delete attrs["data-table-filter-choice"];
            }
            if (node.matches('[role="treeitem"] > [role="checkbox"]')) {
              const owner = node.parentElement;
              const tree = owner?.closest('[role="tree"]');
              if (
                !owner?.id ||
                !tree ||
                attrs["aria-labelledby"] !== owner.id ||
                document.querySelectorAll(`#${CSS.escape(owner.id)}`).length !== 1
              )
                throw Error("tree: checkbox must reference its own unique row");
              const rows = [...tree.querySelectorAll('[role="treeitem"]')];
              attrs["aria-labelledby"] = JSON.stringify([rows.indexOf(owner), owner.textContent]);
            }
            // Compare the referenced tree item, including its position. Go and
            // React allocate different IDs for the same logical descendant.
            if (attrs["aria-activedescendant"] && node.getAttribute("role") === "tree") {
              const target = document.getElementById(attrs["aria-activedescendant"]);
              const items = [...node.querySelectorAll('[role="treeitem"]')];
              if (
                !target ||
                !items.includes(target) ||
                document.querySelectorAll(`#${CSS.escape(target.id)}`).length !== 1
              )
                throw Error("tree: active descendant must reference one owned item");
              attrs["aria-activedescendant"] = JSON.stringify([
                items.indexOf(target),
                target.textContent,
              ]);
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
          const root = document.querySelector(rootSelector.replaceAll("__ID__", id));
          if (!root) throw Error("missing actual DatePicker root");
          const roots = [...document.querySelectorAll(rootsSelector)],
            popups = [...document.querySelectorAll(popupsSelector)];
          return {
            rawHTML: [...roots, ...popups].map((node) => node.outerHTML),
            view: [...roots, ...popups].flatMap(visit),
          };
        },
        {
          id,
          rootSelector: options.root,
          rootsSelector: options.roots,
          popupsSelector: options.popups,
        },
      );
    const actual = await inspect(page),
      expected = await inspect(oracle);
    await writeFile(
      test.info().outputPath(`${artifactName}-${stage}.json`),
      JSON.stringify({ actual, expected }, null, 2),
    );
    if (id === "dp-form-region")
      await fieldPresentation(page, actual.view, "#dp-form-region", "Appointment", "success");
    if (id === "ts-bound") {
      const field = actual.view.filter((node) => node.classes?.includes("ts-form-root"));
      expect(field).toHaveLength(1);
      await fieldPresentation(page, field, "#ts-form", "Project");
    }
    if (id === "ca-bound") {
      const field = actual.view.filter((node) => node.classes?.includes("ca-form-root"));
      expect(field).toHaveLength(1);
      await fieldPresentation(page, field, "#ca-form", "Project path");
    }
    if (id === "dpr-content-region")
      await fieldPresentation(
        page,
        actual.view,
        "#dpr-content-region-start,#dpr-content-region-end",
        "Date range",
      );
    return { actual: actual.view, expected: expected.view };
  }

  return { open, native, click, closeOracle, healthy, presentation };
}

// Give both panels the same room below their triggers. Playwright may
// otherwise scroll only one document while clicking the last row.
export async function alignAuditViewport(page: Page, oracle: Page, selector: string) {
  const top = await page
    .locator(selector)
    .evaluate((node) => Math.max(0, Math.floor(node.getBoundingClientRect().top + scrollY - 96)));
  for (const side of [page, oracle]) {
    await side.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
    await expect.poll(() => side.evaluate(() => scrollY)).toBe(top);
  }
  const origin = (side: Page) =>
    side.locator(selector).evaluate((node) => {
      const { x, y, width } = node.getBoundingClientRect();
      return { x, y, width };
    });
  expect(await origin(page)).toEqual(await origin(oracle));
}
