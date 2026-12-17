import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { readComputed } from "../../internal/browser/shared/computed";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { inputNumberNativeFactory } from "./fixtures/inputnumber-native";

type Profile = "numeric" | "presentation" | "model";
type Entry = { name: string; data: unknown };
type Range = { start: number | null; end: number | null; direction: string | null };
type Environment = {
  css: Record<string, string>;
  bodyCSS: Record<string, string>;
  x: number;
  y: number;
  width: number;
  lang: string;
};
type AuditWindow = Window & {
  inputNumberAudit: { errors: string[]; csp: string[] };
  inputNumberNodes: Record<string, Element>;
  inputNumberOracle: {
    events: Entry[];
    ssrRanges: Record<string, Range>;
    mount(profile: Profile, environment: Environment): void;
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
const roots: Record<Profile, string[]> = {
  numeric: ["inputnumber-numeric", "inputnumber-controlled", "inputnumber-null"],
  presentation: ["inputnumber-precise", "inputnumber-spinner", "inputnumber-readonly"],
  model: ["inputnumber-model"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/input-number", "1.8.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: inputNumberNativeFactory,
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
  const expected =
    run.oracle && !run.oracle.isClosed()
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).inputNumberOracle.events)
      : null;
  await writeFile(
    test.info().outputPath("inputnumber-http-final.json"),
    JSON.stringify(
      { ledger: run.ledger, expected, errors: run.errors, nativeErrors: run.nativeErrors },
      null,
      2,
    ),
  );
  await run.oracle?.close();
});
async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], ledger: [], nativeErrors: [] };
  runs.set(page, run);
  const relevant = (url: string) =>
    /^\/(events|actions)\/inputnumber\//.test(new URL(url).pathname);
  page.on("pageerror", (error) => run.errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/inputnumber/${profile}/`);
    run.ledger.push({
      path: pathname,
      name: callback ? pathname.slice(`/events/inputnumber/${profile}/`.length) : pathname,
      callback,
      envelope: request.postDataJSON(),
      finished: false,
    });
  });
  const entry = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      found = run.ledger.find((item) => item.envelope.request === raw.request);
    if (!found) throw Error("missing InputNumber HTTP request");
    return found;
  };
  page.on("response", async (response) => {
    if (response.request().method() !== "POST" || !relevant(response.url())) return;
    const item = entry(response.request());
    item.status = response.status();
    try {
      item.body = (await response.body()).toString();
    } catch (error) {
      item.failure = String(error);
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
    (window as unknown as AuditWindow).inputNumberAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      audit.errors.push(String(detail?.error?.stack ?? detail?.stack ?? detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/input-number?audit=inputnumber&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function native(page: Page, profile: Profile, run: Run) {
  const environment = await page
    .locator("#inputnumber-audit-host")
    .evaluate((host): Environment => {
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
        custom = new Set<string>(),
        rules = (list: CSSRuleList) => {
          for (const rule of list) {
            if (rule instanceof CSSStyleRule)
              for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
            if ("cssRules" in rule) rules((rule as CSSGroupingRule).cssRules);
          }
        };
      for (const sheet of document.styleSheets) rules(sheet.cssRules);
      const read = (node: Element, names: string[]) => {
          const style = getComputedStyle(node),
            keys = new Set([...names, ...custom]);
          return Object.fromEntries(
            [...keys]
              .filter((name) => style.getPropertyValue(name) !== "")
              .map((name) => [name, style.getPropertyValue(name)]),
          );
        },
        rect = host.getBoundingClientRect();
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
          "padding-top",
          "padding-right",
          "padding-bottom",
          "padding-left",
        ]),
        x: rect.x,
        y: rect.y,
        width: rect.width,
        lang: document.documentElement.lang,
      };
    });
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("InputNumber viewport is required");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (error) => run.nativeErrors.push(error.stack ?? error.message));
  oracle.on("console", (message) => recordConsoleError(message, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, environment }) =>
      (window as unknown as AuditWindow).inputNumberOracle.mount(profile, environment),
    { profile, environment },
  );
  return oracle;
}
const root = (page: Page, id: string) => page.locator(`#${id}`).locator("xpath=..");
async function stable(page: Page, ids: string[]) {
  await expect
    .poll(() =>
      page.evaluate(
        (ids) =>
          ids
            .flatMap((id) => {
              const input = document.getElementById(id),
                boundary = input?.parentElement;
              if (
                !(input instanceof HTMLInputElement) ||
                !boundary?.classList.contains("ant-input-number")
              )
                throw Error("missing actual InputNumber root");
              return boundary.getAnimations({ subtree: true });
            })
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
        ids,
      ),
    )
    .toBe(0);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}
type View = {
  kind?: number;
  text?: string | null;
  tag?: string;
  namespace?: string | null;
  classes?: string[];
  attrs?: { name: string; namespace: string | null; localName: string; value: string }[];
  rect?: { x: number; y: number; width: number; height: number };
  input?: {
    id: string;
    value: string;
    disabled: boolean;
    readOnly: boolean;
    focused: boolean;
    range: Range;
    scrollLeft: number;
  };
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: View[];
};
async function inspect(page: Page, ids: string[]) {
  return page.evaluate((ids): View[] => {
    const custom = new Set<string>(),
      dictionaries = new Map<string, Record<string, string>>(),
      rules = (list: CSSRuleList) => {
        for (const rule of list) {
          if (rule instanceof CSSStyleRule)
            for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
          if ("cssRules" in rule) rules((rule as CSSGroupingRule).cssRules);
        }
      };
    for (const sheet of document.styleSheets) rules(sheet.cssRules);
    const css = (node: Element, pseudo?: string) => {
      const style = getComputedStyle(node, pseudo),
        names = new Set([...style]);
      for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
      const value = Object.fromEntries(
          [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
        ),
        key = JSON.stringify(value),
        cached = dictionaries.get(key);
      if (cached) return cached;
      dictionaries.set(key, value);
      return value;
    };
    return ids.map((id) => {
      const input = document.getElementById(id),
        boundary = input?.parentElement;
      if (
        !(input instanceof HTMLInputElement) ||
        !(boundary instanceof HTMLDivElement) ||
        !boundary.classList.contains("ant-input-number")
      )
        throw Error("invalid InputNumber boundary");
      const sdk =
        boundary.dataset.antgoComponent === "inputnumber" &&
        boundary.dataset.antgoInputnumberInput === id &&
        boundary.id === `${id}-root`;
      const view = (node: Node): View[] => {
        if (node instanceof HTMLTemplateElement && node.dataset.antgoComponent !== undefined)
          throw Error("unexpected component template inside InputNumber");
        if (
          node instanceof HTMLTemplateElement &&
          [...node.attributes].some((attribute) => attribute.name.startsWith("data-antgo-"))
        )
          return [];
        if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
        const rect = node.getBoundingClientRect(),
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
            classes: [...node.classList].sort(),
            attrs: [...node.attributes]
              .filter(
                (attribute) =>
                  attribute.name !== "class" &&
                  attribute.name !== "style" &&
                  !attribute.name.startsWith("data-antgo-") &&
                  !(sdk && node === boundary && attribute.name === "id"),
              )
              .map((attribute) => ({
                name: attribute.name,
                namespace: attribute.namespaceURI,
                localName: attribute.localName,
                value: attribute.value,
              }))
              .sort((a, b) => a.name.localeCompare(b.name)),
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            ...(node instanceof HTMLInputElement
              ? {
                  input: {
                    id: node.id,
                    value: node.value,
                    disabled: node.disabled,
                    readOnly: node.readOnly,
                    focused: document.activeElement === node,
                    range: {
                      start: node.selectionStart,
                      end: node.selectionEnd,
                      direction: node.selectionDirection,
                    },
                    scrollLeft: node.scrollLeft,
                  },
                }
              : {}),
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
            children,
          },
        ];
      };
      return view(boundary)[0];
    });
  }, ids);
}
function comparable(
  actual: View,
  expected: View,
  ssrRanges: Record<string, Range>,
  pristine: string[],
) {
  if (actual.input && expected.input && pristine.includes(actual.input.id)) {
    expect(actual.input.focused).toBe(false);
    expect(expected.input.focused).toBe(false);
    expect(actual.input.range).toEqual(ssrRanges[actual.input.id]);
    expect(expected.input.range).toEqual({
      start: expected.input.value.length,
      end: expected.input.value.length,
      // Gecko reports "forward" for a pristine collapsed caret. Compare to
      // the browser's own native input, keeping the exact client offsets.
      direction: ssrRanges[actual.input.id].direction,
    });
    expected.input.range = ssrRanges[actual.input.id];
  }
  actual.children?.forEach((child, index) => {
    if (expected.children?.[index])
      comparable(child, expected.children[index], ssrRanges, pristine);
  });
}
async function compare(
  page: Page,
  oracle: Page,
  profile: Profile,
  label: string,
  pristine: string[] = [],
) {
  await stable(page, roots[profile]);
  await stable(oracle, roots[profile]);
  const actual = await inspect(page, roots[profile]),
    expected = await inspect(oracle, roots[profile]),
    a = structuredClone(actual),
    b = structuredClone(expected),
    ssrRanges = await oracle.evaluate(
      () => (window as unknown as AuditWindow).inputNumberOracle.ssrRanges,
    );
  await writeFile(
    test.info().outputPath(`inputnumber-${label}.json`),
    JSON.stringify({ actual, expected, pristine, ssrRanges }, null, 2),
  );
  a.forEach((node, index) => {
    comparable(node, b[index], ssrRanges, pristine);
  });
  expect(a, label).toEqual(b);
}
async function inputState(page: Page, ids: string[]) {
  return page.evaluate(
    (ids) =>
      ids.map((id) => {
        const node = document.getElementById(id);
        if (!(node instanceof HTMLInputElement)) throw Error("missing actual input");
        return {
          id,
          value: node.value,
          disabled: node.disabled,
          readOnly: node.readOnly,
          focused: document.activeElement === node,
          range: {
            start: node.selectionStart,
            end: node.selectionEnd,
            direction: node.selectionDirection,
          },
          ariaNow: node.getAttribute("aria-valuenow"),
          ariaMin: node.getAttribute("aria-valuemin"),
          ariaMax: node.getAttribute("aria-valuemax"),
        };
      }),
    ids,
  );
}
async function sameState(page: Page, oracle: Page, ids: string[], label: string) {
  expect(await inputState(page, ids), label).toEqual(await inputState(oracle, ids));
}
function callback(entry: HTTPEntry): Entry {
  const raw = entry.envelope.data;
  if (entry.name.endsWith("/step")) {
    const data = raw as { value: unknown; offset: unknown; type: string; emitter: string };
    return {
      name: entry.name,
      data: { ...data, value: readComputed(data.value), offset: readComputed(data.offset) },
    };
  }
  if (entry.name.endsWith("/enter")) {
    const event = raw as {
        type: string;
        targetID: string;
        currentTargetID: string;
        relatedTargetID: string;
        properties: Record<string, unknown>;
      },
      data: Record<string, unknown> = {
        type: event.type,
        targetID: event.targetID,
        currentTargetID: event.currentTargetID,
        relatedTargetID: event.relatedTargetID,
      };
    for (const name of [
      "key",
      "code",
      "altKey",
      "ctrlKey",
      "metaKey",
      "shiftKey",
      "repeat",
      "defaultPrevented",
    ])
      data[name] = readComputed(event.properties[name]);
    return { name: entry.name, data };
  }
  return { name: entry.name, data: raw };
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
      () => (window as unknown as AuditWindow).inputNumberOracle.events,
    ),
    internalRoots = await page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll<HTMLElement>('[data-antgo-component="inputnumber"]')].map(
          (node) => {
            const id = node.dataset.antgoInputnumberInput,
              input = id ? document.getElementById(id) : null;
            if (
              !(input instanceof HTMLInputElement) ||
              input.parentElement !== node ||
              node.id !== `${id}-root`
            )
              throw Error("invalid InputNumber event owner");
            return [id, node.id];
          },
        ),
      ),
    );
  const actualCallbacks = () =>
    run.ledger
      .filter((item) => item.callback)
      .map((item) => {
        const result = callback(item);
        if (item.name.endsWith("/enter")) {
          const data = result.data as { targetID: string; currentTargetID: string };
          if (data.currentTargetID === internalRoots[data.targetID]) data.currentTargetID = "";
        }
        return result;
      });
  await expect.poll(actualCallbacks).toEqual(expected);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  await writeFile(
    test.info().outputPath("inputnumber-http.json"),
    JSON.stringify({ ledger: run.ledger, callbacks: actualCallbacks(), expected }, null, 2),
  );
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).inputNumberAudit)).toEqual({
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

test("InputNumber numeric controlled null and typed keyboard callbacks match native @smoke", async ({
  page,
}) => {
  const run = await open(page, "numeric"),
    oracle = await native(page, "numeric", run);
  await compare(page, oracle, "numeric", "numeric-initial", roots.numeric);
  for (const side of [page, oracle]) {
    await side.locator("#inputnumber-numeric").fill("3.25");
    await side.locator("#inputnumber-numeric").press("ArrowUp");
    await side.locator("#inputnumber-numeric").press("Shift+ArrowDown");
    await side.locator("#inputnumber-numeric").press("Enter");
  }
  await sameState(page, oracle, ["inputnumber-numeric"], "typed value and keyboard steps");
  for (const side of [page, oracle]) {
    await side.locator("#inputnumber-numeric").fill("");
    await expect(side.locator("#inputnumber-numeric")).toHaveValue("");
    await side.locator("#inputnumber-numeric").press("ArrowUp");
    await side.locator("#inputnumber-controlled").fill("8");
    await side.locator("#inputnumber-controlled").press("Tab");
    await expect(side.locator("#inputnumber-controlled")).toHaveValue("3");
    await side.locator("#inputnumber-null").focus();
    await side.locator("#inputnumber-null").press("ArrowUp");
    await expect(side.locator("#inputnumber-null")).toHaveValue("");
  }
  await compare(page, oracle, "numeric", "numeric-final");
  expect(
    run.ledger.some(
      (item) =>
        item.name === "inputnumber-numeric/change" &&
        (item.envelope.data as { value: unknown }).value === null,
    ),
  ).toBe(true);
  await healthy(page, oracle, run);
});

test("InputNumber stringMode spinner RTL and five-part Provider semantics match native", async ({
  page,
}) => {
  const run = await open(page, "presentation"),
    oracle = await native(page, "presentation", run);
  await compare(page, oracle, "presentation", "presentation-initial", roots.presentation);
  for (const side of [page, oracle]) {
    await side.locator("#inputnumber-precise").focus();
    await side.locator("#inputnumber-precise").press("ArrowUp");
    await expect(side.locator("#inputnumber-precise")).toHaveValue("1.0000000000000002");
    await root(side, "inputnumber-spinner").locator(".ant-input-number-action-down").click();
    await expect(side.locator("#inputnumber-spinner")).toHaveValue("2");
    await side.locator("#inputnumber-readonly").focus();
    await side.locator("#inputnumber-readonly").evaluate((node) => {
      const input = node as HTMLInputElement;
      input.setSelectionRange(0, input.value.length);
    });
    await side.locator("#inputnumber-readonly").press("ArrowUp");
    await expect(side.locator("#inputnumber-readonly")).toHaveValue("4");
  }
  await compare(page, oracle, "presentation", "presentation-stepped");
  await healthy(page, oracle, run);
});

test("InputNumber Bind Region preserves draft focus and logical identity then cleans up", async ({
  page,
}) => {
  const run = await open(page, "model"),
    oracle = await native(page, "model", run);
  await compare(page, oracle, "model", "model-initial", [
    "inputnumber-model",
    "inputnumber-prefix-draft",
  ]);
  for (const side of [page, oracle]) {
    await side.evaluate(() => {
      (window as unknown as AuditWindow).inputNumberNodes = {
        amount: document.getElementById("inputnumber-model") as Element,
      };
    });
    await side.locator("#inputnumber-model").press("ArrowUp");
    expect(
      await side.evaluate(
        () =>
          document.getElementById("inputnumber-model") ===
          (window as unknown as AuditWindow).inputNumberNodes.amount,
      ),
    ).toBe(true);
    await side.locator("#inputnumber-prefix-draft").fill("edited prefix");
    await side.locator("#inputnumber-model").fill("7.");
    await side
      .locator("#inputnumber-model")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 2, "backward"));
  }
  await sameState(
    page,
    oracle,
    ["inputnumber-model", "inputnumber-prefix-draft"],
    "local model draft",
  );
  const before = await root(page, "inputnumber-model").evaluate((node) => ({
      id: node.id,
      input: (node as HTMLElement).dataset.antgoInputnumberInput,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
    revision = await page.locator("#inputnumber-audit-region").getAttribute("data-antgo-revision");
  // Programmatic business refresh retains the active input and its explicit selection.
  for (const side of [page, oracle])
    await side
      .locator("#inputnumber-refresh")
      .evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#inputnumber-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  for (const side of [page, oracle]) {
    await expect(side.locator("#inputnumber-model")).toBeFocused();
    await expect(side.locator("#inputnumber-model")).toHaveValue("7.");
    await expect(side.locator("#inputnumber-prefix-draft")).toHaveValue("edited prefix");
  }
  expect(
    await page.evaluate(
      () =>
        document.getElementById("inputnumber-model") ===
        (window as unknown as AuditWindow).inputNumberNodes.amount,
    ),
  ).toBe(false);
  expect(
    await oracle.evaluate(
      () =>
        document.getElementById("inputnumber-model") ===
        (window as unknown as AuditWindow).inputNumberNodes.amount,
    ),
  ).toBe(true);
  expect(
    await root(page, "inputnumber-model").evaluate((node) => ({
      id: node.id,
      input: (node as HTMLElement).dataset.antgoInputnumberInput,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
  ).toEqual(before);
  expect(before.id).toBe("inputnumber-model-root");
  expect(before.input).toBe("inputnumber-model");
  expect(before.component).toBe("inputnumber");
  expect(before.key).toBeTruthy();
  await compare(page, oracle, "model", "model-refreshed");
  for (const side of [page, oracle]) {
    await side.locator("#inputnumber-focus").click();
    await expect(side.locator("#inputnumber-model")).toBeFocused();
  }
  await sameState(page, oracle, ["inputnumber-model"], "actual native input Ref selection");
  for (const side of [page, oracle]) {
    await side.locator("#inputnumber-blur").click();
    await expect(side.locator("#inputnumber-model")).not.toBeFocused();
  }
  await sameState(page, oracle, ["inputnumber-model"], "Ref blur");
  for (const side of [page, oracle]) {
    await side.locator("#inputnumber-remove").click();
    await expect(side.locator("#inputnumber-removed")).toHaveText("Removed");
    await expect(side.locator("#inputnumber-model")).toHaveCount(0);
    await expect(side.locator("#inputnumber-prefix-draft")).toHaveCount(0);
    await side.locator("#inputnumber-set").click();
    await expect(side.locator("#inputnumber-model")).toHaveCount(0);
  }
  await healthy(page, oracle, run);
});

test("InputNumber held step keeps its original deadline across a keyed Region refresh", async ({
  page,
}) => {
  const run = await open(page, "model");
  const oracle = await native(page, "model", run);
  const sides = [page, oracle];
  const id = "inputnumber-model";
  const amount = (side: Page) => side.locator("#inputnumber-model");
  for (const side of sides) {
    await root(side, id).hover();
    await root(side, id).locator(".ant-input-number-action-up").hover();
  }
  // Context-wide time is shared by the real page and its React reference.
  await page.clock.install({ time: new Date("2026-12-16T08:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-16T08:00:01Z"));
  for (const side of sides) {
    await side.mouse.down();
    await expect(amount(side)).toHaveValue("5");
  }
  await expect.poll(() => run.ledger.filter((e) => e.callback && e.finished).length).toBe(2);
  await page.clock.runFor(235);
  const before = await amount(page).elementHandle();
  for (const side of sides) await side.locator("#inputnumber-refresh").dispatchEvent("click");
  await expect(page.locator("#inputnumber-audit-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  expect(await before?.evaluate((node) => node.isConnected)).toBe(false);
  for (const [delta, value] of [
    [364, "5"],
    [1, "6"],
    [199, "6"],
    [1, "7"],
  ] as const) {
    await page.clock.runFor(delta);
    for (const side of sides) {
      await expect(amount(side)).toHaveValue(value);
      await expect(amount(side)).toBeFocused();
    }
  }
  for (const side of sides) await side.mouse.up();
  await page.clock.runFor(800);
  for (const side of sides) await expect(amount(side)).toHaveValue("7");
  await healthy(page, oracle, run);
});
