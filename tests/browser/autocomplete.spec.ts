import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { autocompleteNativeFactory } from "./fixtures/autocomplete-native";
import { alignAuditViewport } from "./fixtures/component-audit";
import { fieldPresentation } from "./fixtures/field-presentation";
import { inheritedLineHeights } from "./fixtures/line-height";
import { waitForTransitions } from "./fixtures/settled-transitions";

type Profile = "free" | "keyboard" | "custom" | "form-region";
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  autocompleteAudit: { errors: string[]; csp: string[] };
  autocompleteOracle: {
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
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: autocompleteNativeFactory,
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
          () => (window as unknown as AuditWindow).autocompleteOracle.events,
        )
      : null);
  await writeFile(
    test.info().outputPath("autocomplete-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) =>
    /^\/(events|actions)\/autocomplete\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing AutoComplete HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/autocomplete/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/autocomplete/${profile}/`.length) : pathname,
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
    (window as unknown as AuditWindow).autocompleteAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/autocomplete?audit=autocomplete&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#autocomplete-audit-host")).toBeVisible();
  expect(await page.title()).toContain("AutoComplete");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing AutoComplete audit lifecycle");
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
    const host = document.querySelector("#autocomplete-audit-host");
    if (!host) throw Error("missing actual AutoComplete host");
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
  const heights = await inheritedLineHeights(page, "#autocomplete-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing AutoComplete viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).autocompleteOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).autocompleteOracle.events,
  );
  await oracle.close();
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).autocompleteOracle.events,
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).autocompleteAudit)).toEqual({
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
    test.info().outputPath("autocomplete-business.json"),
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

const host = (page: Page, id: string) => page.locator(`[data-audit-ac="${id}"]`);
const control = (page: Page, id: string) => host(page, id).locator(".ant-select");
const input = (page: Page, id: string) => control(page, id).locator("input,textarea");
async function popup(page: Page, id: string) {
  const list = await input(page, id).getAttribute("aria-controls");
  if (!list) throw Error(`missing actual popup ownership for ${id}`);
  return page.locator(".ant-select-dropdown").filter({ has: page.locator(`[id="${list}"]`) });
}
async function fill(page: Page, oracle: Page, id: string, value: string) {
  for (const side of [page, oracle]) await input(side, id).fill(value);
}
async function choose(page: Page, oracle: Page, id: string, label: string) {
  for (const side of [page, oracle])
    await (await popup(side, id))
      .locator(".ant-select-item-option-content")
      .filter({ hasText: label })
      .click();
}
async function businessEvents(oracle: Page) {
  return oracle.evaluate(() => (window as unknown as AuditWindow).autocompleteOracle.events);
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
                !(a.name === "id" && node.classList.contains("ant-select")),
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
        const root = document.querySelector(`[data-audit-ac="${id}"] .ant-select`);
        if (!root) throw Error(`missing actual AutoComplete root ${id}`);
        return { id, view: visit(root) };
      });
    }, ids);
  await alignAuditViewport(page, oracle, "#autocomplete-audit-host");
  const selectors = ids.map((id) => `[data-audit-ac="${id}"]`);
  await Promise.all([waitForTransitions(page, selectors), waitForTransitions(oracle, selectors)]);
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`autocomplete-${stage}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  if (stage === "form-reset") await fieldPresentation(page, actual[0].view, "#ac-form", "Query");
  if (stage === "custom-final") {
    for (const entry of actual) {
      if (entry.id === "ac-custom-area") continue;
      const wrapper = entry.view[0]?.children
        ?.find((child) => child.classes?.includes("ant-select-content"))
        ?.children?.find((child) => child.classes?.includes("ant-input-affix-wrapper"));
      if (!wrapper?.attrs) throw Error("missing custom AutoComplete wrapper");
      const id = `${entry.id}-root-custom-input-root`;
      expect(wrapper.attrs.id).toBe(id);
      await expect(page.locator(`#${id}`)).toHaveCount(1);
      delete wrapper.attrs.id;
    }
  }
  return { actual, expected };
}

test("AutoComplete @smoke free values, default filtering, clear isolation and empty open", async ({
  page,
}) => {
  const run = await open(page, "free"),
    oracle = await native(page, "free");
  try {
    for (const side of [page, oracle]) {
      await expect(control(side, "ac-isolated").locator(".ant-select-clear")).toHaveCount(0);
      await expect(control(side, "ac-object").locator(".ant-select-clear")).toHaveCount(1);
      const providerClear = control(side, "ac-provider-clear").getByRole("button", {
        name: "Reset entry",
      });
      await expect(providerClear).toHaveText("CLR");
      await expect(providerClear).toHaveAttribute("tabindex", "-1");
      await expect(input(side, "ac-empty")).toHaveAttribute("aria-expanded", "false");
      await expect(input(side, "ac-empty-content")).toHaveAttribute("aria-expanded", "true");
      await expect(
        (await popup(side, "ac-empty-content")).locator(".ant-select-item-empty"),
      ).toHaveText("Nothing found");
    }
    for (const side of [page, oracle]) {
      await control(side, "ac-provider-clear")
        .getByRole("button", { name: "Reset entry" })
        .press("Enter");
      await expect(input(side, "ac-provider-clear")).toHaveValue("");
    }
    await fill(page, oracle, "ac-free", "outside");
    for (const side of [page, oracle]) {
      await expect(input(side, "ac-free")).toHaveValue("outside");
      await expect((await popup(side, "ac-free")).locator(".ant-select-item-option")).toHaveCount(
        3,
      );
      await expect(
        (await popup(side, "ac-free")).locator(".ant-select-item-option-active"),
      ).toHaveCount(0);
    }
    await choose(page, oracle, "ac-free", "Beta label");
    for (const side of [page, oracle]) {
      await expect(input(side, "ac-free")).toHaveValue("Beta");
      await control(side, "ac-free").locator(".ant-select-clear").click();
      await expect(input(side, "ac-free")).toHaveValue("");
    }
    await fill(page, oracle, "ac-filtered", "bEtA");
    for (const side of [page, oracle])
      await expect(
        (await popup(side, "ac-filtered")).locator(".ant-select-item-option-content"),
      ).toHaveText(["Beta label"]);
    await fill(page, oracle, "ac-controlled", "proposal");
    await healthy(page, oracle, run);
    const view = await presentation(
      page,
      oracle,
      ["ac-free", "ac-filtered", "ac-isolated", "ac-object", "ac-controlled"],
      "free-final",
    );
    expect(view.actual, "free full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("AutoComplete keyboard backfill and IME callback ordering", async ({ page }) => {
  const run = await open(page, "keyboard"),
    oracle = await native(page, "keyboard");
  try {
    for (const id of ["ac-backfill", "ac-no-backfill"]) {
      await fill(page, oracle, id, "seed");
      for (const side of [page, oracle]) {
        await input(side, id).press("ArrowDown");
        await expect(input(side, id)).toHaveValue(id === "ac-backfill" ? "Alpha" : "seed");
        await input(side, id).press("Enter");
        await expect(input(side, id)).toHaveValue("Alpha");
      }
    }
    for (const side of [page, oracle]) {
      await input(side, "ac-backfill").fill("pointer");
      await (await popup(side, "ac-backfill"))
        .locator(".ant-select-item-option-content")
        .filter({ hasText: "Beta label" })
        .hover();
      await expect(input(side, "ac-backfill")).toHaveValue("pointer");
      await input(side, "ac-backfill").press("Escape");
      await input(side, "ac-no-backfill").focus();
    }
    const before = (await businessEvents(oracle)).filter(
      (e) => e.name === "ac-no-backfill/search",
    ).length;
    for (const side of [page, oracle])
      await input(side, "ac-no-backfill").evaluate((node) => {
        if (!(node instanceof HTMLInputElement)) throw Error("missing native IME input");
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (!setter) throw Error("missing native value setter");
        node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
        setter.call(node, "中文");
        node.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: "中文",
            isComposing: true,
            inputType: "insertCompositionText",
          }),
        );
        node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "中文" }));
      });
    for (const side of [page, oracle])
      await expect(input(side, "ac-no-backfill")).toHaveValue("中文");
    const after = (await businessEvents(oracle)).filter((e) => e.name === "ac-no-backfill/search");
    expect(after.slice(before)).toEqual([
      { name: "ac-no-backfill/search", data: { search: "中文" } },
    ]);
    await healthy(page, oracle, run);
    const view = await presentation(
      page,
      oracle,
      ["ac-backfill", "ac-no-backfill"],
      "keyboard-final",
    );
    expect(view.actual, "keyboard full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("AutoComplete real custom Input and TextArea, child-first callbacks, Ref and Provider", async ({
  page,
}) => {
  const run = await open(page, "custom"),
    oracle = await native(page, "custom");
  try {
    for (const side of [page, oracle]) {
      for (const [id, nativeID] of [
        ["ac-custom-input", "own-input"],
        ["ac-custom-area", "own-area"],
        ["ac-custom-owned", "own-controlled"],
      ]) {
        await expect(input(side, id)).toHaveCount(1);
        await expect(input(side, id)).toHaveAttribute("id", nativeID);
      }
      await expect(input(side, "ac-custom-owned")).toHaveValue("child-owned");
      await expect(input(side, "ac-custom-owned")).toBeEnabled();
    }
    await fill(page, oracle, "ac-custom-input", "custom");
    await choose(page, oracle, "ac-custom-input", "Beta label");
    await fill(page, oracle, "ac-custom-area", "multiline\n草稿");
    await click(page, oracle, "ac-custom-focus");
    for (const side of [page, oracle]) await expect(side.locator("#own-input")).toBeFocused();
    await click(page, oracle, "ac-custom-blur");
    for (const side of [page, oracle]) await expect(side.locator("#own-input")).not.toBeFocused();
    const events = await businessEvents(oracle);
    expect(events.slice(0, 3).map((e) => e.name)).toEqual([
      "ac-custom-input/child-change",
      "ac-custom-input/change",
      "ac-custom-input/search",
    ]);
    await healthy(page, oracle, run);
    const view = await presentation(
      page,
      oracle,
      ["ac-custom-input", "ac-custom-area", "ac-custom-owned"],
      "custom-final",
    );
    expect(view.actual, "custom full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("AutoComplete Form normalize, typed array projection, notifications and Region lifecycle", async ({
  page,
}) => {
  const run = await open(page, "form-region"),
    oracle = await native(page, "form-region");
  try {
    await fill(page, oracle, "ac-form", "  Alpha  ");
    for (const side of [page, oracle]) await expect(input(side, "ac-form")).toHaveValue("Alpha");
    await click(page, oracle, "ac-form-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#ac-form-revision")).toHaveText("1");
      await expect(input(side, "ac-form")).toHaveValue("Alpha");
    }
    await click(page, oracle, "ac-form-submit");
    await expect
      .poll(() => run.ledger.filter((e) => e.name === "finish").map((e) => e.envelope.data))
      .toEqual([{ values: { queries: [{ value: { text: "Alpha" } }] } }]);
    const events = await businessEvents(oracle);
    expect(events.filter((e) => e.name === "finish")).toEqual([
      { name: "finish", data: { values: { queries: [{ text: "Alpha" }] } } },
    ]);
    run.expectedWire = events.map((entry) =>
      entry.name === "finish"
        ? { name: "finish", data: { values: { queries: [{ value: { text: "Alpha" } }] } } }
        : entry,
    );
    await click(page, oracle, "ac-form-reset");
    for (const side of [page, oracle]) await expect(input(side, "ac-form")).toHaveValue("");
    const view = await presentation(page, oracle, ["ac-form"], "form-reset");
    await click(page, oracle, "ac-form-remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#ac-form-removed")).toBeVisible();
      await expect(host(side, "ac-form")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(view.actual, "Form full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Showcase AutoComplete computes email suggestions locally and clears them for a full address", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/autocomplete?example=autocomplete-demo-options",
  );
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const stage = page.locator(".demo-stage");
  const input = stage.getByRole("combobox");
  await input.fill("sample");
  const option = page
    .locator(".ant-select-dropdown:visible .ant-select-item-option")
    .getByText("sample@gmail.com", { exact: true });
  await expect(option).toBeVisible();
  await option.click();
  await expect(input).toHaveValue("sample@gmail.com");
  await input.fill("foo");
  await expect(
    page
      .locator(".ant-select-dropdown:visible .ant-select-item-option")
      .getByText("foo@163.com", { exact: true }),
  ).toBeVisible();
  await input.fill("foo@");
  await expect(page.locator(".ant-select-dropdown:visible")).toHaveCount(0);
  expect(posts).toEqual([]);
  await healthy();
});
