import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { inheritedLineHeights } from "./fixtures/line-height";
import { transferNativeFactory } from "./fixtures/transfer-native";

type Profile = "basic" | "search-pagination" | "content" | "form";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  transferAudit: { errors: string[]; csp: string[] };
  transferOracle: {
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
    ["antd", "6.6.7"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: transferNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).transferOracle.events)
      : null);
  await writeFile(
    test.info().outputPath("transfer-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/transfer\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing Transfer HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/transfer/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/transfer/${profile}/`.length) : pathname,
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
    (window as unknown as AuditWindow).transferAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/transfer?audit=transfer&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#transfer-audit-host")).toBeVisible();
  expect(await page.title()).toContain("Transfer");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Transfer audit lifecycle");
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
    const host = document.querySelector("#transfer-audit-host");
    if (!host) throw Error("missing actual Transfer host");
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
  const heights = await inheritedLineHeights(page, "#transfer-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing Transfer viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).transferOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).transferOracle.events,
  );
  await oracle.close();
}
async function stable(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll(".ant-transfer")]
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
  checked?: boolean | null;
  defaultChecked?: boolean | null;
  indeterminate?: boolean | null;
  disabled?: boolean | null;
};
async function inspect(page: Page, ids: string[]) {
  return page.evaluate((ids): View[] => {
    const custom = new Set<string>();
    const scan = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule)
          for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
        if ("cssRules" in rule) scan((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) scan(sheet.cssRules);
    // Preserve every computed property while transferring identical style
    // objects only once per page snapshot.
    const styles = new Map<string, Record<string, string>>();
    const css = (node: Element, pseudo?: string) => {
      const style = getComputedStyle(node, pseudo),
        names = new Set([...style]);
      for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
      const values = Object.fromEntries(
        [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
      );
      const key = JSON.stringify(values);
      const existing = styles.get(key);
      if (existing) return existing;
      styles.set(key, values);
      return values;
    };
    const publicIDs = new Set([
      ...ids,
      "transfer-content-source-row-a",
      "transfer-content-source-row-b",
      "transfer-content-source-row-c",
      "transfer-content-target-row-a",
      "transfer-content-target-row-b",
      "transfer-content-target-row-c",
      "transfer-content-footer-source",
      "transfer-content-footer-target",
      "transfer-content-move-right",
      "transfer-content-move-left",
    ]);
    const view = (node: Node, owner: string): View[] => {
      if (
        node instanceof HTMLTemplateElement &&
        [...node.attributes].some((a) => a.name.startsWith("data-antgo-"))
      )
        return [];
      if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
      const html = node instanceof HTMLElement ? node : null,
        parent = node.parentElement,
        boundary = document.querySelector(`[data-audit-transfer="${owner}"]`),
        sdk = !!boundary?.hasAttribute("data-antgo-transfer-style"),
        privateID =
          sdk &&
          ((node === boundary && node.id === owner) ||
            (node.id.startsWith(`${owner}-`) && !publicIDs.has(node.id))),
        input =
          (node instanceof HTMLInputElement && node.type === "text") ||
          node.classList.contains("ant-input-affix-wrapper"),
        buttonContent =
          sdk &&
          html?.dataset.antgoButtonPart === "content" &&
          html.dataset.antgoPart === "button-content" &&
          parent instanceof HTMLButtonElement &&
          parent.dataset.antgoComponent === "button" &&
          html.dataset.antgoButtonPartOwner === parent.id,
        rect = node.getBoundingClientRect(),
        children: View[] = [];
      for (const child of node.childNodes)
        for (const next of view(child, owner)) {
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
                  !(privateID && a.name === "id") &&
                  !(
                    sdk &&
                    a.name === "for" &&
                    a.value.startsWith(`${owner}-`) &&
                    !publicIDs.has(a.value)
                  ),
              )
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((a) => [a.name, a.value]),
          ),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          value: node instanceof HTMLInputElement ? node.value : null,
          checked:
            node instanceof HTMLInputElement && node.type === "checkbox" ? node.checked : null,
          defaultChecked:
            node instanceof HTMLInputElement && node.type === "checkbox"
              ? node.defaultChecked
              : null,
          indeterminate:
            node instanceof HTMLInputElement && node.type === "checkbox"
              ? node.indeterminate
              : null,
          disabled:
            node instanceof HTMLInputElement || node instanceof HTMLButtonElement
              ? node.disabled
              : null,
          input,
          css: css(node),
          before: css(node, "::before"),
          after: css(node, "::after"),
          children,
        },
      ];
    };
    return ids.map((id) => {
      const node = document.querySelector(`[data-audit-transfer="${id}"]`);
      if (!node) throw Error(`missing actual Transfer ${id}`);
      return view(node, id)[0] as View;
    });
  }, ids);
}
function comparable(actual: View, expected: View) {
  if (actual.classes?.includes("ant-input-clear-icon") && actual.tag === "BUTTON") {
    expect(actual.attrs?.["aria-label"]).toBe("清除");
    if (actual.attrs) delete actual.attrs["aria-label"];
  }
  for (const node of [actual, expected])
    if (node.input) node.classes = node.classes?.filter((name) => name !== "ant-input-css-var");
  for (const role of ["css", "before", "after"] as const) {
    const a = actual[role],
      b = expected[role];
    if (!a || !b) continue;
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  }
  actual.children?.forEach((child, i) => {
    if (expected.children?.[i]) comparable(child, expected.children[i]);
  });
}
async function compare(page: Page, oracle: Page, ids: string[], label: string, wait = true) {
  if (wait) await Promise.all([stable(page), stable(oracle)]);
  const [actual, expected] = await Promise.all([inspect(page, ids), inspect(oracle, ids)]);
  await writeFile(
    test.info().outputPath(`transfer-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  if (ids.includes("transfer-form-control")) {
    const root = page.locator('[data-audit-transfer="transfer-form-control"]');
    const owner = await root.getAttribute("data-antgo-field-item");
    const attrs = actual[ids.indexOf("transfer-form-control")]?.attrs;
    if (!owner || !attrs) throw Error("missing Transfer Form.Item ownership");
    await expect(page.locator(`#${owner}-label`)).toHaveText("Assigned records");
    await expect(page.locator(`#${owner}-errors`)).toHaveCount(1);
    expect(attrs["aria-labelledby"]).toBe(`${owner}-label`);
    expect(attrs["aria-describedby"]).toBe(`${owner}-errors`);
    delete attrs["aria-labelledby"];
    delete attrs["aria-describedby"];
  }
  actual.forEach((node, i) => {
    if (expected[i]) comparable(node, expected[i]);
  });
  expect(actual, label).toEqual(expected);
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).transferOracle.events,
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).transferAudit)).toEqual({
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

const control = (page: Page, id: string) => page.locator(`[data-audit-transfer="${id}"]`);
const section = (page: Page, id: string, side: number) =>
  control(page, id).locator(":scope > .ant-transfer-section").nth(side);
const rows = (page: Page, id: string, side: number) =>
  section(page, id, side).locator(".ant-transfer-list-content > .ant-transfer-list-content-item");
const titled = (page: Page, id: string, side: number, title: string) =>
  section(page, id, side).locator(`.ant-transfer-list-content-item[title="${title}"]`);
const action = (page: Page, id: string, side: number) =>
  control(page, id).locator(":scope > .ant-transfer-actions > button").nth(side);
const titles = (page: Page, id: string, side: number) =>
  rows(page, id, side).evaluateAll((nodes) => nodes.map((node) => node.getAttribute("title")));
async function choose(
  page: Page,
  oracle: Page,
  id: string,
  side: number,
  title: string,
  shift = false,
) {
  for (const target of [page, oracle])
    await titled(target, id, side, title)
      .locator(".ant-transfer-list-content-item-text")
      .click({ modifiers: shift ? ["Shift"] : [] });
}
async function move(page: Page, oracle: Page, id: string, side: number) {
  for (const target of [page, oracle]) await action(target, id, side).click();
}
async function menu(page: Page, oracle: Page, id: string, side: number, text: string) {
  for (const target of [page, oracle]) {
    await section(target, id, side)
      .locator(".ant-transfer-list-header > .ant-dropdown-trigger")
      .hover();
    // Pointer retries during dropdown motion can scroll an already visible item
    // to the top of only one document and invalidate the final geometry comparison.
    await target.getByRole("menuitem", { name: text, exact: true }).click({ scroll: "none" });
  }
}

test("Transfer @smoke bound selection, Shift range, disabled records and controlled proposals", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic"),
    id = "transfer-basic-bound";
  try {
    await compare(page, oracle, [id, "transfer-basic-controlled"], "basic-initial");
    for (const side of [page, oracle]) await expect(action(side, id, 0)).toBeDisabled();
    await choose(page, oracle, id, 0, "Alpha");
    await choose(page, oracle, id, 0, "Foxtrot", true);
    for (const side of [page, oracle]) {
      await expect(
        section(side, id, 0).locator(".ant-transfer-list-content input[type=checkbox]:checked"),
      ).toHaveCount(4);
      await expect(titled(side, id, 0, "Charlie").locator("input")).toBeDisabled();
      await expect(action(side, id, 0)).toBeEnabled();
    }
    await move(page, oracle, id, 0);
    for (const side of [page, oracle]) {
      expect(await titles(side, id, 0)).toEqual(["Charlie"]);
      expect(await titles(side, id, 1)).toEqual(["Alpha", "Beta", "Delta", "Foxtrot", "Echo"]);
    }
    await choose(page, oracle, id, 1, "Beta");
    await move(page, oracle, id, 1);
    for (const side of [page, oracle])
      expect(await titles(side, id, 0)).toEqual(["Beta", "Charlie"]);
    await move(page, oracle, "transfer-basic-controlled", 0);
    for (const side of [page, oracle]) {
      expect(await titles(side, "transfer-basic-controlled", 1)).toEqual(["Echo"]);
      await expect(
        titled(side, "transfer-basic-controlled", 0, "Alpha").locator("input"),
      ).toBeChecked();
    }
    await compare(page, oracle, [id, "transfer-basic-controlled"], "basic-final");
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Transfer search, filtered Pagination total, header menus and OneWay remove", async ({
  page,
}) => {
  const run = await open(page, "search-pagination"),
    oracle = await native(page, "search-pagination"),
    id = "transfer-search";
  try {
    await compare(page, oracle, [id], "search-initial");
    for (const side of [page, oracle]) {
      await section(side, id, 0).locator(".ant-pagination-next").click();
      expect(await titles(side, id, 0)).toEqual(["Charlie", "Delta"]);
      await section(side, id, 0).locator('input[placeholder="Search records"]').fill("Al");
      await expect(rows(side, id, 0)).toHaveCount(1);
      await expect(section(side, id, 0).locator(".ant-pagination-simple-pager input")).toHaveValue(
        "1",
      );
      await expect(section(side, id, 0).locator(".ant-pagination-simple-pager")).toContainText(
        /\/\s*1/,
      );
    }
    await menu(page, oracle, id, 0, "Select current");
    await move(page, oracle, id, 0);
    for (const side of [page, oracle]) {
      await section(side, id, 0).locator('input[placeholder="Search records"]').fill("");
      await section(side, id, 1).locator(".ant-pagination-next").click();
      expect(await titles(side, id, 1)).toEqual(["Foxtrot"]);
    }
    await menu(page, oracle, id, 1, "Remove current");
    for (const side of [page, oracle]) {
      await expect(section(side, id, 1).locator(".ant-pagination-simple-pager input")).toHaveValue(
        "1",
      );
      await titled(side, id, 1, "Alpha").locator(".ant-transfer-list-content-item-remove").click();
      expect(await titles(side, id, 1)).toEqual(["Echo"]);
    }
    await compare(page, oracle, [id], "search-final");
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Transfer Go content, 29 Provider semantic paths, RTL custom actions and Region lifecycle", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content"),
    id = "transfer-content";
  try {
    await compare(page, oracle, [id], "content-initial");
    for (const side of [page, oracle]) {
      await side.locator("#transfer-content-source-row-a").fill("Edited label 😀");
      await side.locator("#transfer-content-footer-source").fill("Edited footer 😀");
    }
    await click(page, oracle, "transfer-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#transfer-content-revision")).toHaveText("1");
      await expect(side.locator("#transfer-content-source-row-a")).toHaveValue("Edited label 😀");
      await expect(side.locator("#transfer-content-footer-source")).toHaveValue("Edited footer 😀");
    }
    await compare(page, oracle, [id], "content-region");
    for (const side of [page, oracle])
      await titled(side, id, 0, "Alpha").locator(".ant-checkbox-input").check();
    await click(page, oracle, "transfer-content-move-right");
    for (const side of [page, oracle]) {
      await expect(section(side, id, 1).locator("#transfer-content-target-row-a")).toHaveValue(
        "Draft Alpha",
      );
      await expect(side.locator("#transfer-content-footer-source")).toHaveValue("Edited footer 😀");
    }
    await compare(page, oracle, [id], "content-moved");
    await click(page, oracle, "transfer-remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#transfer-content-removed")).toBeVisible();
      await expect(control(side, id)).toHaveCount(0);
      await expect(side.locator("#transfer-content-target-row-a")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Transfer Form targetKeys field, status, submit values and reset", async ({ page }) => {
  const run = await open(page, "form"),
    oracle = await native(page, "form"),
    id = "transfer-form-control";
  try {
    await compare(page, oracle, [id], "form-initial");
    for (const side of [page, oracle])
      await expect(control(side, id)).toHaveClass(/ant-transfer-status-warning/);
    await choose(page, oracle, id, 0, "Alpha");
    await move(page, oracle, id, 0);
    await click(page, oracle, "transfer-form-submit");
    await expect
      .poll(() =>
        run.ledger.filter((entry) => entry.name === "finish").map((entry) => entry.envelope.data),
      )
      .toEqual([{ values: { targets: [{ value: "a" }, { value: "e" }] } }]);
    const nativeEvents = await oracle.evaluate(
      () => (window as unknown as AuditWindow).transferOracle.events,
    );
    expect(nativeEvents.filter((entry) => entry.name === "finish")).toEqual([
      { name: "finish", data: { values: { targets: ["a", "e"] } } },
    ]);
    // Form Submit arrays use the documented slot projection; the typed Go endpoint checks Values.
    run.expectedWire = nativeEvents.map((entry) =>
      entry.name === "finish"
        ? { name: "finish", data: { values: { targets: [{ value: "a" }, { value: "e" }] } } }
        : entry,
    );
    await click(page, oracle, "transfer-form-reset");
    for (const side of [page, oracle]) expect(await titles(side, id, 1)).toEqual(["Echo"]);
    await compare(page, oracle, [id], "form-reset");
    await healthy(page, oracle, run);
  } finally {
    await closeOracle(oracle, run);
  }
});
