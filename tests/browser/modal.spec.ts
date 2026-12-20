import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { modalNativeFactory } from "./fixtures/modal-native";

type Profile = "basic" | "semantic" | "lifecycle" | "responsive" | "portals";
type Entry = { name: string; data: unknown };
type Environment = {
  css: Record<string, string>;
  bodyCSS: Record<string, string>;
  x: number;
  y: number;
  width: number;
  documentHeight: number;
  flowHeight: number;
  lang: string;
};
type ModalWindow = Window & {
  modalAudit: { errors: string[]; csp: string[] };
  modalNodes: Record<string, Element>;
  modalOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    place(env: Environment): void;
    refresh(): void;
    loaded(): void;
    closeBusy(): void;
  };
};
type HTTPEntry = {
  path: string;
  name: string;
  callback: boolean;
  envelope: { request: string; data: unknown; [key: string]: unknown };
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
type Run = { errors: string[]; ledger: HTTPEntry[]; oracle?: Page; nativeErrors: string[] };
const runs = new WeakMap<Page, Run>();
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/dialog", "1.10.0"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: { resolveDir: path.resolve(__dirname, "../../tools/web"), contents: modalNativeFactory },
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
  const expected = run.oracle
    ? await run.oracle.evaluate(
        () => (window as unknown as ModalWindow).modalOracle?.events ?? null,
      )
    : null;
  await writeFile(
    test.info().outputPath("modal-http-final.json"),
    JSON.stringify(
      { ledger: run.ledger, expected, errors: run.errors, nativeErrors: run.nativeErrors },
      null,
      2,
    ),
  );
});
async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], ledger: [], nativeErrors: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/modal\//.test(new URL(url).pathname);
  page.on("pageerror", (e) => run.errors.push(e.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/modal/${profile}/`);
    run.ledger.push({
      path: pathname,
      name: callback ? pathname.slice(`/events/modal/${profile}/`.length) : pathname,
      callback,
      envelope: request.postDataJSON(),
      finished: false,
    });
  });
  const entry = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      found = run.ledger.find((e) => e.envelope.request === raw.request);
    if (!found) throw Error("missing Modal HTTP request");
    return found;
  };
  page.on("response", async (response) => {
    if (response.request().method() !== "POST" || !relevant(response.url())) return;
    const e = entry(response.request());
    e.status = response.status();
    try {
      e.body = (await response.body()).toString();
    } catch (error) {
      e.failure = String(error);
    }
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && relevant(request.url())) entry(request).finished = true;
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && relevant(request.url()))
      entry(request).failure = request.failure()?.errorText ?? "unknown network failure";
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as ModalWindow).modalAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(`/components/modal?audit=modal&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function environment(page: Page) {
  return page.locator("#modal-audit-host").evaluate((host): Environment => {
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
      ],
      read = (node: Element, names: string[]) => {
        const style = getComputedStyle(node),
          keys = new Set(names);
        for (const name of style) if (name.startsWith("--")) keys.add(name);
        return Object.fromEntries([...keys].map((name) => [name, style.getPropertyValue(name)]));
      },
      r = host.getBoundingClientRect();
    return {
      css: read(host, [
        ...inherited,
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
        "margin-top",
        "margin-right",
        "margin-bottom",
        "margin-left",
      ]),
      x: r.x,
      y: r.y,
      width: r.width,
      documentHeight: document.documentElement.scrollHeight,
      flowHeight: document.body.getBoundingClientRect().height,
      lang: document.documentElement.lang,
    };
  });
}
async function native(page: Page, profile: Profile) {
  const run = runs.get(page);
  if (!run) throw Error("missing Modal audit lifecycle");
  const env = await environment(page),
    oracle = await page.context().newPage();
  const viewport = page.viewportSize();
  if (!viewport) throw Error("missing actual Modal viewport");
  await oracle.setViewportSize(viewport);
  run.oracle = oracle;
  oracle.on("pageerror", (e) => run.nativeErrors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="modal-oracle-flow"></div><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as ModalWindow).modalOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
const portal = (page: Page, id: string) =>
  page.locator(`.ant-modal-root[data-audit-modal="${id}"]`);
const panel = (page: Page, id: string) => portal(page, id).locator('[role="dialog"]');
async function stable(page: Page, selector = ".ant-modal-root[data-audit-modal]") {
  const frames = () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  await frames();
  await expect
    .poll(() =>
      page.evaluate(
        (scope) =>
          Array.from(document.querySelectorAll(scope))
            .flatMap((node) => node.getAnimations({ subtree: true }))
            .filter(
              (a) =>
                Number.isFinite(a.effect?.getComputedTiming().endTime) &&
                (a.pending || a.playState === "running"),
            ).length,
        selector,
      ),
    )
    .toBe(0);
  await frames();
}
async function shown(page: Page, id: string) {
  await expect(panel(page, id)).toBeVisible();
  await stable(page);
}
async function show(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await side.locator(`#${id}-trigger`).click();
    await shown(side, id);
  }
}
async function hidden(page: Page, id: string, destroyed = false) {
  if (destroyed) await expect(portal(page, id)).toHaveCount(0);
  else await expect(panel(page, id)).toBeHidden();
  await stable(page);
}
type View = {
  kind?: number;
  text?: string | null;
  tag?: string;
  namespace?: string | null;
  classes?: string[];
  attrs?: { name: string; namespace: string | null; localName: string; value: string }[];
  rect?: { x: number; y: number; width: number; height: number };
  value?: string | null;
  input?: boolean;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: View[];
};
async function inspect(page: Page, owners: string[]) {
  return page.evaluate((owners): (View | null)[] => {
    const custom = new Set<string>(),
      dictionaries = new Map<string, Record<string, string>>();
    const readRules = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule)
          for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
        if ("cssRules" in rule) readRules((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) readRules(sheet.cssRules);
    const css = (node: Element, pseudo?: string) => {
      const style = getComputedStyle(node, pseudo),
        names = new Set(Array.from(style));
      for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
      const value = Object.fromEntries(
          [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
        ),
        key = JSON.stringify(value),
        shared = dictionaries.get(key);
      if (shared) return shared;
      dictionaries.set(key, value);
      return value;
    };
    return owners.map((id) => {
      const boundary = document.querySelector<HTMLElement>(
        `.ant-modal-root[data-audit-modal="${id}"]`,
      );
      if (!boundary) return null;
      const dialog = boundary.querySelector<HTMLElement>('[role="dialog"]'),
        title = boundary.querySelector<HTMLElement>(".ant-modal-title"),
        source = document.getElementById(id),
        sdk =
          source instanceof HTMLSpanElement &&
          source.hidden &&
          source.dataset.antgoComponent === "modal" &&
          source.dataset.antgoModalSource === id &&
          boundary.dataset.antgoModalPortal === id;
      if (dialog?.getAttribute("aria-modal") !== "true" || dialog.tabIndex !== -1)
        throw Error("invalid actual Modal dialog");
      if (title && (!title.id || dialog.getAttribute("aria-labelledby") !== title.id))
        throw Error("invalid actual Modal title relation");
      const view = (node: Node): View[] => {
        if (
          node instanceof HTMLTemplateElement &&
          [...node.attributes].some((a) => a.name.startsWith("data-antgo-"))
        )
          return [];
        if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
        const html = node instanceof HTMLElement ? node : null,
          ownerButton = node.parentElement instanceof HTMLButtonElement ? node.parentElement : null,
          buttonContent =
            sdk &&
            html?.dataset.antgoPart === "button-content" &&
            html.dataset.antgoButtonPart === "content" &&
            !!ownerButton &&
            ownerButton.dataset.antgoComponent === "button" &&
            html.dataset.antgoButtonPartOwner === ownerButton.id &&
            ownerButton.querySelectorAll(':scope>span[data-antgo-part="button-content"]').length ===
              1,
          input =
            node instanceof HTMLInputElement &&
            node.classList.contains("ant-input") &&
            [
              "modal-basic-input",
              "modal-kept-input",
              "modal-destroyed-input",
              "modal-loaded-input",
              "modal-responsive-input",
            ].includes(node.id),
          internalPanel =
            sdk &&
            node === dialog &&
            html?.dataset.antgoModalPanel === id &&
            node.id === `${id}-panel`,
          skeleton =
            sdk &&
            html?.dataset.antgoComponent === "skeleton" &&
            node.id === `${id}-skeleton` &&
            node.classList.contains("ant-modal-body-skeleton") &&
            node.parentElement?.getAttribute("data-antgo-semantic-part") === "body" &&
            node.parentElement?.getAttribute("data-antgo-semantic-part-owner") === id,
          r = node.getBoundingClientRect(),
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
            namespace: node.namespaceURI,
            classes: [...node.classList]
              .filter((name) => !(buttonContent && name === "ant-btn-content"))
              .sort(),
            attrs: [...node.attributes]
              .filter(
                (a) =>
                  a.name !== "class" &&
                  a.name !== "style" &&
                  !a.name.startsWith("data-antgo-") &&
                  !(a.name === "id" && (internalPanel || skeleton)),
              )
              .map((a) => {
                let value = a.value;
                if (
                  (node === title && a.name === "id") ||
                  (node === dialog && a.name === "aria-labelledby")
                )
                  value = `${id}-title`;
                return { name: a.name, namespace: a.namespaceURI, localName: a.localName, value };
              })
              .sort((a, b) => a.name.localeCompare(b.name)),
            rect: { x: r.x, y: r.y, width: r.width, height: r.height },
            value: node instanceof HTMLInputElement ? node.value : null,
            input,
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
            children,
          },
        ];
      };
      return view(boundary)[0];
    });
  }, owners);
}
function comparable(actual: View, expected: View) {
  for (const node of [actual, expected])
    if (node.input) node.classes = node.classes?.filter((name) => name !== "ant-input-css-var");
  for (const role of ["css", "before", "after"] as const) {
    const a = actual[role],
      b = expected[role];
    if (!a || !b) continue;
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  }
  actual.children?.forEach((child, index) => {
    if (expected.children?.[index]) comparable(child, expected.children[index]);
  });
}
async function compare(page: Page, oracle: Page, owners: string[], label: string) {
  await stable(page);
  await stable(oracle);
  const actual = await inspect(page, owners),
    expected = await inspect(oracle, owners),
    a = structuredClone(actual),
    b = structuredClone(expected);
  await writeFile(
    test.info().outputPath(`modal-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  a.forEach((node, index) => {
    const native = b[index];
    if (node && native) comparable(node, native);
  });
  expect(a, label).toEqual(b);
}
function scalar(raw: unknown): unknown {
  if (raw === undefined) return null;
  const v = raw as { kind: string; scalar?: unknown; number?: string };
  if (v.kind === "number") return Number(v.number);
  if (v.kind === "string" || v.kind === "boolean") return v.scalar;
  if (v.kind === "undefined" || v.kind === "null") return null;
  throw Error("unexpected Modal event property");
}
function callback(entry: HTTPEntry): Entry {
  if (!entry.name.endsWith("/ok") && !entry.name.endsWith("/cancel"))
    return { name: entry.name, data: entry.envelope.data };
  const raw = entry.envelope.data as {
      type: string;
      targetID: string;
      currentTargetID: string;
      properties: Record<string, unknown>;
    },
    data: Record<string, unknown> = {
      type: raw.type,
      targetID: raw.targetID,
      currentTargetID: raw.currentTargetID,
    };
  for (const key of [
    "key",
    "code",
    "button",
    "buttons",
    "altKey",
    "ctrlKey",
    "metaKey",
    "shiftKey",
    "defaultPrevented",
  ])
    data[key] = scalar(raw.properties[key]);
  return { name: entry.name, data };
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
    () => (window as unknown as ModalWindow).modalOracle.events,
  );
  await expect.poll(() => run.ledger.filter((e) => e.callback).map(callback)).toEqual(expected);
  await expect.poll(() => run.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
  await writeFile(
    test.info().outputPath("modal-http.json"),
    JSON.stringify({ ledger: run.ledger, expected }, null, 2),
  );
  for (const e of run.ledger) {
    expect(e.failure).toBeUndefined();
    expect(e.status).toBe(200);
    const body = JSON.parse(e.body as string);
    expect(body.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[key]).toEqual(e.envelope[key]);
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as ModalWindow).modalAudit)).toEqual({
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
async function remember(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((node) => {
    const w = window as unknown as ModalWindow;
    w.modalNodes ??= {};
    w.modalNodes[node.id] = node;
    return {
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    };
  });
}
async function sameNode(page: Page, id: string, same: boolean) {
  await expect(page.locator(`#${id}`)).toHaveCount(1);
  expect(
    await page
      .locator(`#${id}`)
      .evaluate((node) => (window as unknown as ModalWindow).modalNodes[node.id] === node),
  ).toBe(same);
}
async function maskClick(page: Page, id: string) {
  const point = await portal(page, id)
    .locator(".ant-modal-wrap")
    .evaluate((wrapper) => {
      for (const [x, y] of [
        [12, 12],
        [innerWidth - 12, 12],
        [12, innerHeight - 12],
      ])
        if (document.elementFromPoint(x, y) === wrapper) return { x, y };
      throw Error("no actual Modal wrapper point");
    });
  await page.mouse.click(point.x, point.y);
}

test("Modal @smoke controlled close, real Button order, Escape, mask and immediate destroy", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const run = await open(page, "basic"),
    oracle = await native(page, "basic");
  await show(page, oracle, "modal-basic");
  await compare(page, oracle, ["modal-basic"], "basic-open");
  for (const side of [page, oracle]) {
    await side.locator("#modal-basic-ok").click();
    await hidden(side, "modal-basic", true);
    await expect(side.locator("#modal-basic-trigger")).toBeFocused();
  }
  await show(page, oracle, "modal-basic");
  for (const side of [page, oracle]) {
    await side.locator("#modal-basic-cancel").click();
    await hidden(side, "modal-basic", true);
  }
  await show(page, oracle, "modal-basic");
  for (const side of [page, oracle]) {
    await side.locator("#modal-basic-input").focus();
    await side.locator("#modal-basic-input").press("Escape");
    await hidden(side, "modal-basic", true);
  }
  await show(page, oracle, "modal-basic");
  for (const side of [page, oracle]) {
    await maskClick(side, "modal-basic");
    await hidden(side, "modal-basic", true);
  }
  await show(page, oracle, "modal-immediate");
  for (const side of [page, oracle]) {
    await side.locator("#modal-immediate-cancel").click();
    await hidden(side, "modal-immediate", true);
  }
  await expect(page.locator('#modal-immediate[data-antgo-component="modal"]')).toHaveCount(1);
  await expect
    .poll(
      () =>
        run.ledger.filter(
          (e) =>
            e.name === "immediateUser" && e.finished && e.status === 200 && e.body !== undefined,
        ).length,
    )
    .toBe(1);
  await show(page, oracle, "modal-busy");
  for (const side of [page, oracle]) {
    await expect(side.locator("#modal-busy-ok")).toHaveClass(/ant-btn-loading/);
    await side.locator("#modal-busy-cancel").click();
    await expect(panel(side, "modal-busy")).toBeVisible();
  }
  // A business model update may close a busy Modal; its own Cancel handler stays blocked.
  await page.locator("#modal-busy-close").dispatchEvent("click");
  await oracle.evaluate(() => (window as unknown as ModalWindow).modalOracle.closeBusy());
  for (const side of [page, oracle]) await hidden(side, "modal-busy");
  await healthy(page, oracle, run);
  expect(run.ledger.filter((e) => e.name === "modal-busy/cancel")).toHaveLength(0);
  expect(run.ledger.filter((e) => e.name === "modal-busy/cancel-user")).toHaveLength(1);
});
test("Modal native DOM, nine semantic parts, Provider RTL and real footer Buttons", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const run = await open(page, "semantic"),
    oracle = await native(page, "semantic");
  await show(page, oracle, "modal-semantic");
  await compare(page, oracle, ["modal-semantic"], "semantic-open");
  for (const side of [page, oracle]) {
    await side.locator("#modal-semantic-ok").click();
    await hidden(side, "modal-semantic");
    await expect(side.locator("#modal-semantic-trigger")).toBeFocused();
  }
  // antd 6.7.4 invokes both OnOk and the custom button handler. OnOk
  // closes the controlled dialog in this fixture. Check its second opening.
  await show(page, oracle, "modal-semantic");
  for (const side of [page, oracle]) {
    await expect(panel(side, "modal-semantic")).toBeVisible();
    await expect(side.locator("#modal-semantic-frame")).toHaveCount(1);
    await expect(side.locator("#modal-semantic-note")).toHaveText("Review");
  }
  await expect(oracle.locator("#modal-semantic-ok .ant-wave")).toHaveCount(0);
  await compare(page, oracle, ["modal-semantic"], "semantic-reopen");
  for (const side of [page, oracle]) {
    await side.locator("#modal-semantic-cancel").click();
    await hidden(side, "modal-semantic");
  }
  await healthy(page, oracle, run);
  expect(run.ledger.filter((e) => e.name === "modal-semantic/ok")).toHaveLength(1);
  expect(run.ledger.filter((e) => e.name === "modal-semantic/ok-user")).toHaveLength(1);
});
test("Modal ForceRender, destroy, loading and Region keep the child draft and focus", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const run = await open(page, "lifecycle"),
    oracle = await native(page, "lifecycle");
  for (const side of [page, oracle]) {
    await expect(side.locator("#modal-kept-input")).toHaveCount(1);
    await expect(side.locator("#modal-kept-input")).toBeHidden();
    await expect(side.locator("#modal-hidden-input")).toHaveCount(0);
  }
  await show(page, oracle, "modal-kept");
  let identity: Awaited<ReturnType<typeof remember>> | undefined;
  for (const side of [page, oracle]) {
    await side.locator("#modal-kept-input").fill("edited kept draft");
    await side
      .locator("#modal-kept-input")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 7));
    const value = await remember(side, "modal-kept-input");
    if (side === page) identity = value;
  }
  // Programmatic refresh deliberately retains child focus/selection as the Region baseline.
  await page.locator("#modal-refresh").dispatchEvent("click");
  await oracle.evaluate(() => (window as unknown as ModalWindow).modalOracle.refresh());
  await expect(portal(page, "modal-kept").locator(".ant-modal-title")).toHaveText(
    "Updated kept draft",
  );
  await sameNode(page, "modal-kept-input", false);
  await sameNode(oracle, "modal-kept-input", true);
  expect(
    await page.locator("#modal-kept-input").evaluate((node) => ({
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
  ).toEqual(identity);
  for (const side of [page, oracle]) {
    await expect(side.locator("#modal-kept-input")).toHaveValue("edited kept draft");
    await expect(side.locator("#modal-kept-input")).toBeFocused();
    expect(
      await side
        .locator("#modal-kept-input")
        .evaluate((node) => [
          (node as HTMLInputElement).selectionStart,
          (node as HTMLInputElement).selectionEnd,
        ]),
    ).toEqual([2, 7]);
    await remember(side, "modal-kept-input");
  }
  await compare(page, oracle, ["modal-kept"], "region-kept");
  for (const side of [page, oracle]) {
    await side.locator("#modal-kept-cancel").click();
    await hidden(side, "modal-kept");
  }
  await show(page, oracle, "modal-kept");
  for (const side of [page, oracle]) {
    await sameNode(side, "modal-kept-input", true);
    await expect(side.locator("#modal-kept-input")).toHaveValue("edited kept draft");
    await side.locator("#modal-kept-cancel").click();
    await hidden(side, "modal-kept");
  }
  await show(page, oracle, "modal-destroyed");
  for (const side of [page, oracle]) {
    await side.locator("#modal-destroyed-input").fill("discard me");
    await remember(side, "modal-destroyed-input");
    await side.locator("#modal-destroyed-cancel").click();
    await hidden(side, "modal-destroyed", true);
    await expect(side.locator("#modal-destroyed-input")).toHaveCount(0);
  }
  await show(page, oracle, "modal-destroyed");
  for (const side of [page, oracle]) {
    await sameNode(side, "modal-destroyed-input", false);
    await expect(side.locator("#modal-destroyed-input")).toHaveValue("destroy draft");
    await side.locator("#modal-destroyed-cancel").click();
    await hidden(side, "modal-destroyed", true);
  }
  await show(page, oracle, "modal-loading");
  for (const side of [page, oracle]) {
    await expect(portal(side, "modal-loading").locator(".ant-skeleton-paragraph>li")).toHaveCount(
      4,
    );
    await expect(portal(side, "modal-loading").locator(".ant-modal-footer")).toHaveCount(0);
  }
  // The real Go response changes Loading while the Modal remains open.
  await page.locator("#modal-loaded").dispatchEvent("click");
  await oracle.evaluate(() => (window as unknown as ModalWindow).modalOracle.loaded());
  for (const side of [page, oracle]) {
    await expect(side.locator("#modal-loaded-input")).toBeVisible();
    await expect(portal(side, "modal-loading").locator(".ant-skeleton")).toHaveCount(0);
  }
  await compare(page, oracle, ["modal-loading"], "loading-complete");
  for (const side of [page, oracle]) {
    await side.locator("#modal-loading-cancel").click();
    await hidden(side, "modal-loading");
  }
  await healthy(page, oracle, run);
});
test("Modal responsive 1440 and 390 widths, mask policy, keyboard and strict CSP", {
  tag: "@chromium-only",
}, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const run = await open(page, "responsive"),
    oracle = await native(page, "responsive");
  await show(page, oracle, "modal-responsive");
  for (const side of [page, oracle]) {
    expect(
      await panel(side, "modal-responsive").evaluate((node) => node.getBoundingClientRect().width),
    ).toBe(620);
    await expect(
      portal(side, "modal-responsive").locator(".ant-modal-close,.ant-modal-footer"),
    ).toHaveCount(0);
  }
  await compare(page, oracle, ["modal-responsive"], "responsive-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await oracle.setViewportSize({ width: 390, height: 844 });
  await oracle.evaluate(
    (env) => (window as unknown as ModalWindow).modalOracle.place(env),
    await environment(page),
  );
  for (const side of [page, oracle]) {
    expect(
      await panel(side, "modal-responsive").evaluate((node) => node.getBoundingClientRect().width),
    ).toBe(358);
    await maskClick(side, "modal-responsive");
    await expect(panel(side, "modal-responsive")).toBeVisible();
    await side.locator("#modal-responsive-input").fill("narrow draft");
  }
  await compare(page, oracle, ["modal-responsive"], "responsive-mobile");
  for (const side of [page, oracle]) {
    expect(await side.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(await side.evaluate(() => visualViewport?.scale)).toBe(1);
    await side.locator("#modal-responsive-input").press("Escape");
    await hidden(side, "modal-responsive");
  }
  await healthy(page, oracle, run);
});

test("Modal and Drawer hidden drafts and the active Tour step survive portal recreation", async ({
  page,
}) => {
  const run = await open(page, "portals");
  const panels = ["modal", "drawer"] as const;
  for (const kind of panels) {
    const field = page.locator(`#lazy-${kind}-draft`);
    await expect(field).toHaveCount(0);
    await page.locator(`#lazy-${kind}-trigger`).click();
    await field.fill(`${kind} edited`);
    await page.locator(`.ant-${kind}-close`).click();
    await expect(field).toBeHidden();
    await expect(field).toHaveCount(1);
  }
  await page.locator("#lazy-tour-trigger").click();
  await page.locator(".ant-tour-next-btn").click();
  const focused = page.locator("#lazy-tour-draft");
  await focused.fill("Tour edited");
  await focused.evaluate((node: HTMLInputElement) => node.setSelectionRange(1, 4));
  await page.locator("#portal-refresh").dispatchEvent("click");
  await expect(page.locator("#lazy-panels")).toHaveAttribute("data-antgo-revision", "2");
  await expect(focused).toBeFocused();
  await expect(focused).toHaveValue("Tour edited");
  expect(
    await focused.evaluate((n: HTMLInputElement) => [n.selectionStart, n.selectionEnd]),
  ).toEqual([1, 4]);
  await page.keyboard.press("Escape");
  await expect(focused).toHaveCount(0);
  for (const kind of panels) {
    const field = page.locator(`#lazy-${kind}-draft`);
    await expect(field).toHaveValue(`${kind} edited`);
    await page.locator(`#lazy-${kind}-trigger`).click();
    await expect(field).toBeVisible();
    await expect(field).toHaveValue(`${kind} edited`);
    await page.locator(`.ant-${kind}-close`).click();
    await expect(field).toBeHidden();
  }
  expect(run.errors).toEqual([]);
  expect(run.ledger.map((r) => r.status)).toEqual([200]);
  expect(await page.evaluate(() => (window as unknown as ModalWindow).modalAudit)).toEqual({
    errors: [],
    csp: [],
  });
});

test("Showcase Modal keeps the same dialog during async confirmation and plays leave", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const healthy = await openComponent(page, "/components/modal?example=modal-demo-async");
  await page.locator(".demo-stage .ant-btn").first().click();
  const dialog = page.locator(".ant-modal");
  await expect(dialog).toBeVisible();
  const motion = await dialog.evaluateHandle((node) => {
    const result = { node, leaving: false };
    node.addEventListener("animationstart", (event) => {
      if (
        event instanceof AnimationEvent &&
        event.target === node &&
        event.animationName.endsWith("ZoomOut")
      )
        result.leaving = true;
    });
    return result;
  });
  await dialog.locator(".ant-modal-footer .ant-btn-primary").click();
  await expect(dialog.locator(".ant-btn-loading")).toBeVisible();
  expect(await motion.evaluate(({ node }) => node.isConnected)).toBe(true);
  await expect(dialog).toBeHidden();
  expect(await motion.evaluate(({ leaving }) => leaving)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase Modal uses the semantic header as its drag handle", async ({ page }) => {
  const healthy = await openComponent(page, "/components/modal?example=modal-demo-modal-render");
  await page.getByRole("button", { name: "Open Draggable Modal" }).click();
  const header = page.locator(".demo-modal-drag-handle");
  await expect(header).toHaveCSS("cursor", "move");
  const dialog = page.locator(".demo-modal-movable");
  await stable(page, "[data-antgo-modal-portal]");
  const box = await header.boundingBox();
  if (!box) throw Error("missing drag handle");
  const start = await dialog.evaluate((node) => node.getBoundingClientRect().x);
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 48, y + 16, { steps: 3 });
  await page.mouse.up();
  await expect(dialog).toHaveAttribute("data-left", "48");
  expect(await dialog.evaluate((node) => node.getBoundingClientRect().x)).toBeCloseTo(start + 48);
  await page.keyboard.press("Escape");
  await expect(header).toBeHidden();
  await healthy();
});
