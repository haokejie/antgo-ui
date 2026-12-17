import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { fieldPresentation } from "./fixtures/field-presentation";
import { inheritedLineHeights } from "./fixtures/line-height";
import { mentionsNativeFactory } from "./fixtures/mentions-native";
import { waitForTransitions } from "./fixtures/settled-transitions";

type Profile = "basic" | "caret" | "states" | "form-region";
type Entry = { name: string; data: unknown };
type FocusEventRecord = { type: string; id: string; start: number; end: number };
type AuditWindow = Window & {
  mentionsAudit: { errors: string[]; csp: string[]; focusEvents: FocusEventRecord[] };
  mentionsOracle: {
    events: Entry[];
    focusEvents: FocusEventRecord[];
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
    ["@rc-component/mentions", "1.14.1"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: mentionsNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).mentionsOracle.events)
      : null);
  await writeFile(
    test.info().outputPath("mentions-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, expected }, null, 2),
  );
});

async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/mentions\//.test(new URL(url).pathname);
  const find = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      entry = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!entry) throw Error("missing Mentions HTTP entry");
    return entry;
  };
  page.on("pageerror", (error) => run.errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/mentions/${profile}/`);
    run.ledger.push({
      path: pathname,
      callback,
      name: callback ? pathname.slice(`/events/mentions/${profile}/`.length) : pathname,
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
    const audit = {
      errors: [] as string[],
      csp: [] as string[],
      focusEvents: [] as FocusEventRecord[],
    };
    for (const type of ["focus", "blur"])
      document.addEventListener(
        type,
        (event) => {
          const node = event.target;
          if (node instanceof HTMLTextAreaElement && node.id.startsWith("mn-"))
            audit.focusEvents.push({
              type,
              id: node.id,
              start: node.selectionStart,
              end: node.selectionEnd,
            });
        },
        true,
      );
    (window as unknown as AuditWindow).mentionsAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/mentions?audit=mentions&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#mentions-audit-host")).toBeVisible();
  expect(await page.title()).toContain("Mentions");
  return run;
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Mentions audit lifecycle");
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
    const host = document.querySelector("#mentions-audit-host");
    if (!host) throw Error("missing actual Mentions host");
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
  const heights = await inheritedLineHeights(page, "#mentions-audit-host");
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing Mentions viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).mentionsOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function click(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) await side.locator(`#${id}`).click();
}
async function closeOracle(oracle: Page, run: Run) {
  run.expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).mentionsOracle.events,
  );
  await oracle.close();
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).mentionsOracle.events,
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
  expect(
    await page.evaluate(() => {
      const { errors, csp } = (window as unknown as AuditWindow).mentionsAudit;
      return { errors, csp };
    }),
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
    test.info().outputPath("mentions-business.json"),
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
      // The SDK owns explicit Menu and source IDs. rc-menu generates a React
      // namespace. Check ownership and uniqueness before comparing every key.
      const menuKeys = new Map<Element, string>();
      const menuOwners = new Set<Element>();
      for (const id of ids) {
        const root = document.querySelector(`[data-audit-mn="${id}"] .ant-mentions`);
        if (!root) throw Error(`missing Mentions ${id}`);
        const sdk = root.hasAttribute("data-antgo-component");
        for (const menu of document.querySelectorAll<HTMLElement>(
          `.ant-mentions-dropdown.popup-${id} > [role=menu]`,
        )) {
          const bank = menu.nextElementSibling;
          const owner = `${id}-root-menu`;
          if (
            bank?.getAttribute("aria-hidden") !== "true" ||
            getComputedStyle(bank).display !== "none"
          )
            throw Error("missing inert Menu source bank");
          if (sdk) {
            if (
              root.id !== `${id}-root` ||
              menu.id !== owner ||
              bank.id !== `${owner}-sources` ||
              menu.dataset.antgoMenuOwner !== owner ||
              bank.getAttribute("data-antgo-menu-bank") !== owner ||
              document.getElementById(owner) !== menu ||
              document.getElementById(bank.id) !== bank
            )
              throw Error("invalid Mentions Menu ownership");
            menuOwners.add(menu);
            menuOwners.add(bank);
          }
          let namespace = sdk ? `${owner}-` : "";
          const keys = new Set<string>();
          for (const item of menu.querySelectorAll<HTMLElement>(":scope > [role=menuitem]")) {
            const raw = item.dataset.menuId;
            if (!raw) throw Error("missing Mentions candidate ID");
            if (!namespace) namespace = raw.match(/^rc-menu-uuid-_r_[0-9a-z]+_-/)?.[0] ?? "";
            if (!namespace || !raw.startsWith(namespace)) throw Error("invalid Menu namespace");
            const key = raw.slice(namespace.length);
            if (!key || keys.has(key) || (sdk && key !== item.dataset.antgoMenuKey))
              throw Error("invalid Mentions candidate key");
            keys.add(key);
            menuKeys.set(item, key);
          }
        }
      }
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
                !(
                  a.name === "id" &&
                  (node.classList.contains("ant-mentions") || menuOwners.has(node))
                ),
            )
            .map((a) => [a.name, a.value]),
        );
        const key = menuKeys.get(node);
        if (key !== undefined) attrs["data-menu-id"] = key;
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
        const root = document.querySelector(`[data-audit-mn="${id}"] .ant-mentions`);
        if (!root) throw Error(`missing actual Mentions root ${id}`);
        return {
          id,
          view: visit(root),
          popup: [...document.querySelectorAll(`.ant-mentions-dropdown.popup-${id}`)]
            .filter(
              (node) =>
                node.getClientRects().length && getComputedStyle(node).visibility !== "hidden",
            )
            .flatMap(visit),
        };
      });
    }, ids);
  const selectors = ids.map((id) => `[data-audit-mn="${id}"],.ant-mentions-dropdown.popup-${id}`);
  await Promise.all([waitForTransitions(page, selectors), waitForTransitions(oracle, selectors)]);
  if (stage === "form-reset")
    for (const side of [page, oracle])
      await expect
        .poll(() =>
          side
            .locator(".ant-form-item-feedback-icon")
            .evaluateAll(
              (nodes) =>
                nodes
                  .flatMap((node) => node.getAnimations())
                  .filter((a) => a.pending || a.playState === "running").length,
            ),
        )
        .toBe(0);
  const actual = await inspect(page),
    expected = await inspect(oracle);
  await writeFile(
    test.info().outputPath(`mentions-${stage}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  if (stage === "form-reset")
    await fieldPresentation(page, actual[0].view, "#mn-form", "Message", "warning");
  if (stage === "states-rich-popup") {
    const rich = actual.find((item) => item.id === "mn-rich")?.popup[0]?.children?.[0]
      ?.children?.[0]?.children?.[0];
    if (!rich?.attrs) throw Error("missing finite Go mention label");
    expect(rich.tag).toBe("STRONG");
    expect(rich.attrs["data-rich-mention"]).toBe("alice");
    expect(rich.attrs.id).toMatch(/^antgo-[0-9a-f]{32}-element-\d+$/);
    await expect(page.locator(`#${rich.attrs.id}`)).toHaveCount(1);
    delete rich.attrs.id;
  }
  return { actual, expected };
}

const host = (page: Page, id: string) => page.locator(`[data-audit-mn="${id}"]`);
const input = (page: Page, id: string) => host(page, id).locator("textarea");
const popup = (page: Page, id: string) =>
  page.locator(`.ant-mentions-dropdown.popup-${id}:visible`);
const items = (page: Page, id: string) =>
  popup(page, id).locator(".ant-mentions-dropdown-menu-item");
async function type(page: Page, oracle: Page, id: string, text: string) {
  for (const side of [page, oracle]) await input(side, id).pressSequentially(text);
}
async function values(page: Page, oracle: Page, id: string) {
  await expect(input(page, id)).toHaveValue(await input(oracle, id).inputValue());
}
async function nativeEvents(oracle: Page) {
  return oracle.evaluate(() => (window as unknown as AuditWindow).mentionsOracle.events);
}

test("Mentions @smoke keyup search, disabled-skip insertion, caret effect and clear", async ({
  page,
}) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  try {
    for (const side of [page, oracle]) {
      await expect(input(side, "mn-basic")).toHaveValue("Hello ");
      await input(side, "mn-basic").focus();
      await input(side, "mn-basic").evaluate((node) => {
        if (!(node instanceof HTMLTextAreaElement)) throw Error("missing actual Mentions textarea");
        node.setSelectionRange(node.value.length, node.value.length);
      });
      await expect(popup(side, "mn-basic")).toHaveCount(0);
    }
    await type(page, oracle, "mn-basic", "@al");
    for (const side of [page, oracle]) {
      await expect(items(side, "mn-basic")).toHaveCount(3);
      await expect(
        popup(side, "mn-basic").locator(".ant-mentions-dropdown-menu-item-active"),
      ).toHaveText("Alice label");
    }
    const view = await presentation(page, oracle, ["mn-basic"], "basic-measuring");
    for (const side of [page, oracle]) {
      await input(side, "mn-basic").press("ArrowDown");
      await expect(
        popup(side, "mn-basic").locator(".ant-mentions-dropdown-menu-item-active"),
      ).toHaveText("Allen label");
      await input(side, "mn-basic").press("Enter");
      await expect(input(side, "mn-basic")).toHaveValue("Hello @allen ");
      await expect(input(side, "mn-basic")).toBeFocused();
    }
    const focus = await page.evaluate(
        () => (window as unknown as AuditWindow).mentionsAudit.focusEvents,
      ),
      nativeFocus = await oracle.evaluate(
        () => (window as unknown as AuditWindow).mentionsOracle.focusEvents,
      );
    await writeFile(
      test.info().outputPath("mentions-focus.json"),
      JSON.stringify({ actual: focus, expected: nativeFocus }, null, 2),
    );
    expect(focus).toEqual(nativeFocus);
    expect(nativeFocus.map((e) => e.type)).toEqual(["focus", "blur", "focus"]);
    for (const side of [page, oracle]) {
      expect(
        await input(side, "mn-basic").evaluate(
          (node) => (node as HTMLTextAreaElement).selectionStart,
        ),
      ).toBe(13);
      await host(side, "mn-basic").locator(".ant-mentions-clear-icon").click();
      await expect(input(side, "mn-basic")).toHaveValue("");
    }
    await healthy(page, oracle, run);
    expect(view.actual, "basic root/caret/popup full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Mentions anchors the popup to a scrolled multiline draft", async ({ page }) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  const prefix = "带有表情的段落 😀\n".repeat(10);
  try {
    for (const side of [page, oracle]) {
      const editor = input(side, "mn-basic");
      await editor.fill(prefix);
      await editor.press("End");
      // Anchor both editors at the bottom before the first measuring key.
      // Native caret auto-scroll can otherwise continue after that key.
      await editor.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      await editor.pressSequentially("@al");
      await expect(items(side, "mn-basic")).toHaveCount(3);
      const offset = await editor.evaluate((node) => node.scrollTop);
      expect(offset).toBeGreaterThan(0);
      await expect
        .poll(() =>
          host(side, "mn-basic")
            .locator(".ant-mentions-measure")
            .evaluate((node) => node.scrollTop),
        )
        .toBe(offset);
    }
    const view = await presentation(page, oracle, ["mn-basic"], "scrolled-popup");
    for (const side of [page, oracle]) {
      await input(side, "mn-basic").press("Enter");
      await expect(input(side, "mn-basic")).toHaveValue(`${prefix} @alice `);
    }
    await healthy(page, oracle, run);
    expect(view.actual, "scrolled mirror, caret and popup").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Mentions UTF16 middle caret, top RTL, multi-prefix split and IME keyup frontier", async ({
  page,
}) => {
  const run = await open(page, "caret"),
    oracle = await native(page, "caret");
  try {
    for (const side of [page, oracle]) {
      await input(side, "mn-caret").focus();
      await input(side, "mn-caret").evaluate((node) =>
        (node as HTMLTextAreaElement).setSelectionRange(7, 7),
      );
    }
    await type(page, oracle, "mn-caret", "i");
    for (const side of [page, oracle])
      await expect(items(side, "mn-caret")).toHaveText(["Alice label"]);
    const view = await presentation(page, oracle, ["mn-caret"], "caret-top-rtl");
    for (const side of [page, oracle]) {
      await input(side, "mn-caret").press("Enter");
      await expect(input(side, "mn-caret")).toHaveValue("头😀\n @alice 后文");
      expect(
        await input(side, "mn-caret").evaluate(
          (node) => (node as HTMLTextAreaElement).selectionStart,
        ),
      ).toBe(12);
    }
    await type(page, oracle, "mn-multi", "@@a");
    for (const side of [page, oracle]) await input(side, "mn-multi").press("Enter");
    await values(page, oracle, "mn-multi");
    const before = (await nativeEvents(oracle)).filter((e) => e.name === "mn-caret/search").length;
    for (const side of [page, oracle]) {
      await input(side, "mn-caret").fill("@al");
      await input(side, "mn-caret").evaluate((node) => {
        if (!(node instanceof HTMLTextAreaElement)) throw Error("missing native mentions textarea");
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        if (!setter) throw Error("missing textarea setter");
        node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
        setter.call(node, "@al中");
        node.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: "中",
            isComposing: true,
            inputType: "insertCompositionText",
          }),
        );
        node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "中" }));
      });
    }
    expect((await nativeEvents(oracle)).filter((e) => e.name === "mn-caret/search")).toHaveLength(
      before,
    );
    for (const side of [page, oracle])
      await input(side, "mn-caret").dispatchEvent("keyup", {
        key: "Process",
        code: "Process",
        keyCode: 229,
        which: 229,
      });
    expect(
      (await nativeEvents(oracle)).filter((e) => e.name === "mn-caret/search").slice(before),
    ).toEqual([{ name: "mn-caret/search", data: { text: "al中", prefix: "@" } }]);
    await values(page, oracle, "mn-caret");
    await healthy(page, oracle, run);
    expect(view.actual, "caret mirror and top RTL popup full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Mentions loading, Provider clear union, readonly, autosize and finite Go label", async ({
  page,
}) => {
  const run = await open(page, "states"),
    oracle = await native(page, "states");
  try {
    await type(page, oracle, "mn-loading", "@x");
    for (const side of [page, oracle]) {
      await expect(items(side, "mn-loading")).toHaveCount(1);
      await expect(items(side, "mn-loading")).toHaveClass(
        /ant-mentions-dropdown-menu-item-disabled/,
      );
      await expect(popup(side, "mn-loading").locator(".ant-spin")).toBeVisible();
      await input(side, "mn-loading").press("Enter");
      await expect(input(side, "mn-loading")).toHaveValue("@x");
      const clear = host(side, "mn-clear-disabled").locator(".ant-mentions-clear-icon");
      await expect(clear).toHaveCount(0);
      await expect(host(side, "mn-clear-disabled").locator(".ant-mentions-suffix")).toHaveCount(0);
      await input(side, "mn-readonly").pressSequentially("x");
      await expect(input(side, "mn-readonly")).toHaveValue("@alice readonly");
      await input(side, "mn-clear").fill("one\ntwo\nthree\nfour");
    }
    await type(page, oracle, "mn-rich", "@a");
    for (const side of [page, oracle]) {
      await expect(popup(side, "mn-rich").locator('[data-rich-mention="alice"]')).toHaveText(
        "Alice Go label",
      );
    }
    const view = await presentation(
      page,
      oracle,
      ["mn-loading", "mn-clear", "mn-clear-disabled", "mn-readonly", "mn-rich"],
      "states-rich-popup",
    );
    for (const side of [page, oracle]) {
      await popup(side, "mn-rich").locator('[data-rich-mention="alice"]').click();
      await expect(input(side, "mn-rich")).toHaveValue("@alice ");
      await host(side, "mn-clear").locator(".ant-mentions-clear-icon").click();
      await expect(input(side, "mn-clear")).toHaveValue("");
    }
    await healthy(page, oracle, run);
    expect(view.actual, "Mentions state/Go content full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Mentions Form normalize, typed slot submission, GetMentions and Region lifecycle", async ({
  page,
}) => {
  const run = await open(page, "form-region"),
    oracle = await native(page, "form-region");
  try {
    for (const side of [page, oracle]) {
      await input(side, "mn-form").fill("  @alice  ");
      await expect(input(side, "mn-form")).toHaveValue("@alice");
    }
    await click(page, oracle, "mn-form-refresh");
    for (const side of [page, oracle]) {
      await expect(side.locator("#mn-form-revision")).toHaveText("1");
      await expect(input(side, "mn-form")).toHaveValue("@alice");
    }
    await click(page, oracle, "mn-form-submit");
    await expect
      .poll(() => run.ledger.filter((e) => e.name === "finish").map((e) => e.envelope.data))
      .toEqual([{ values: { entries: [{ value: { message: "@alice" } }] } }]);
    const events = await nativeEvents(oracle);
    expect(events.filter((e) => e.name === "finish")).toEqual([
      { name: "finish", data: { values: { entries: [{ message: "@alice" }] } } },
    ]);
    run.expectedWire = events.map((entry) =>
      entry.name === "finish"
        ? { name: "finish", data: { values: { entries: [{ value: { message: "@alice" } }] } } }
        : entry,
    );
    await click(page, oracle, "mn-form-reset");
    for (const side of [page, oracle]) await expect(input(side, "mn-form")).toHaveValue("");
    const view = await presentation(page, oracle, ["mn-form"], "form-reset");
    await click(page, oracle, "mn-form-remove");
    for (const side of [page, oracle]) {
      await expect(side.locator("#mn-form-removed")).toBeVisible();
      await expect(host(side, "mn-form")).toHaveCount(0);
    }
    await healthy(page, oracle, run);
    expect(view.actual, "Form Mentions full presentation").toEqual(view.expected);
  } finally {
    await closeOracle(oracle, run);
  }
});

test("Showcase Mentions filters by the prefix before the caret without making a request", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/mentions?example=mentions-demo-prefix");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  const editor = page.locator("#mentions-prefix-field");
  const menu = page.locator(".ant-mentions-dropdown:visible");
  await editor.pressSequentially("@zo");
  await expect(menu).toContainText("zombieJ");
  await editor.press("Enter");
  await editor.pressSequentially("#");
  await expect(menu).toContainText("1.0");
  await expect(menu).not.toContainText("zombieJ");
  await editor.press("2");
  await editor.press("Enter");
  await expect(editor).toHaveValue("@zombieJ #2.0 ");
  expect(requests).toEqual([]);
  await healthy();
});
