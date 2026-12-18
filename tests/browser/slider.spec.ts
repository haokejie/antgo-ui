import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent, watchDOMWrites } from "./component-interaction";
import { sliderNativeFactory } from "./fixtures/slider-native";

type Profile = "interaction" | "range" | "model";
type Entry = { name: string; data: unknown };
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
  sliderAudit: {
    errors: string[];
    csp: string[];
    handles: Record<string, { owner: string; index: number }>;
  };
  sliderNodes: Record<string, Element>;
  sliderOracle: {
    events: Entry[];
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
  interaction: ["slider-interaction", "slider-controlled", "slider-disabled"],
  range: ["slider-range", "slider-editable"],
  model: ["slider-model"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/slider", "1.2.2"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: sliderNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).sliderOracle.events)
      : null;
  await writeFile(
    test.info().outputPath("slider-http-final.json"),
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
  const relevant = (url: string) => /^\/(events|actions)\/slider\//.test(new URL(url).pathname);
  page.on("pageerror", (error) => run.errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/slider/${profile}/`);
    run.ledger.push({
      path: pathname,
      name: callback ? pathname.slice(`/events/slider/${profile}/`.length) : pathname,
      callback,
      envelope: request.postDataJSON(),
      finished: false,
    });
  });
  const entry = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      found = run.ledger.find((item) => item.envelope.request === raw.request);
    if (!found) throw Error("missing Slider HTTP request");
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
    const audit = {
      errors: [] as string[],
      csp: [] as string[],
      handles: {} as Record<string, { owner: string; index: number }>,
    };
    (window as unknown as AuditWindow).sliderAudit = audit;
    document.addEventListener("focusin", (event) => {
      const node = event.target;
      if (!(node instanceof HTMLDivElement) || node.dataset.antgoSliderHandle === undefined) return;
      const owner = node.closest<HTMLElement>('[data-antgo-component="slider"]'),
        index = Number(node.dataset.antgoSliderHandle);
      const source = node.nextElementSibling;
      if (
        !owner ||
        !Number.isInteger(index) ||
        index < 0 ||
        node.dataset.antgoSliderOwner !== owner.id
      )
        throw Error("invalid actual Slider handle identity");
      const config = JSON.parse(owner.dataset.antgoProps ?? "null");
      if (config.range === true && config.tooltipActiveHandle === true) {
        const bank = owner.nextElementSibling;
        if (
          !(bank instanceof HTMLTemplateElement) ||
          bank.dataset.antgoSliderTooltips !== owner.id ||
          node.id !== `${owner.id}-handle-${index}`
        )
          throw Error("invalid Slider active-helper handle identity");
        audit.handles[node.id] = { owner: owner.id, index };
        return;
      }
      if (
        !(source instanceof HTMLTemplateElement) ||
        source.dataset.antgoComponent !== "tooltip" ||
        source.dataset.antgoTooltipSource !== source.id ||
        node.dataset.antgoTooltipTrigger !== source.id
      )
        throw Error("invalid actual Slider handle identity");
      const tooltip = JSON.parse(source.dataset.antgoProps ?? "null");
      if (tooltip.triggerId !== node.id)
        throw Error("Slider handle differs from its declared Tooltip trigger");
      audit.handles[node.id] = { owner: owner.id, index };
    });
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      audit.errors.push(String(detail?.error?.stack ?? detail?.stack ?? detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(`/components/slider?audit=slider&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function native(page: Page, profile: Profile, run: Run) {
  const environment = await page.locator("#slider-audit-host").evaluate((host): Environment => {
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
      documentHeight: document.documentElement.scrollHeight,
    };
  });
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const viewport = page.viewportSize();
  if (!viewport) throw Error("Slider viewport is required");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (error) => run.nativeErrors.push(error.stack ?? error.message));
  oracle.on("console", (message) => recordConsoleError(message, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, environment }) =>
      (window as unknown as AuditWindow).sliderOracle.mount(profile, environment),
    { profile, environment },
  );
  return oracle;
}

const handles = (page: Page, id: string) =>
  page.locator(`#${id} .ant-slider-handle[role="slider"]`);
async function stable(page: Page, ids: string[]) {
  await expect
    .poll(() =>
      page.evaluate(
        (ids) =>
          ids
            .flatMap((id) => {
              const root = document.getElementById(id);
              if (!(root instanceof HTMLDivElement) || !root.classList.contains("ant-slider"))
                throw Error("missing actual Slider root");
              return root.getAnimations({ subtree: true });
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
  input?: { id: string; value: string };
  focused?: boolean;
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
      const boundary = document.getElementById(id);
      if (!(boundary instanceof HTMLDivElement) || !boundary.classList.contains("ant-slider"))
        throw Error("invalid Slider boundary");
      const sdk = boundary.dataset.antgoComponent === "slider",
        privateHandles = new Set<Element>(),
        sources = new Set<Element>(),
        config = sdk ? JSON.parse(boundary.dataset.antgoProps ?? "null") : null;
      if (sdk)
        for (const handle of boundary.querySelectorAll<HTMLElement>("[data-antgo-slider-handle]")) {
          const source = handle.nextElementSibling,
            index = Number(handle.dataset.antgoSliderHandle);
          if (
            !Number.isInteger(index) ||
            index < 0 ||
            handle.dataset.antgoSliderOwner !== id ||
            handle.getAttribute("role") !== "slider"
          )
            throw Error("invalid actual Slider handle");
          if (config.range === true && config.tooltipActiveHandle === true) {
            const bank = boundary.nextElementSibling;
            if (
              !(bank instanceof HTMLTemplateElement) ||
              bank.dataset.antgoSliderTooltips !== id ||
              handle.id !== `${id}-handle-${index}`
            )
              throw Error("invalid Slider active-helper handle relationship");
            privateHandles.add(handle);
            continue;
          }
          if (
            !(source instanceof HTMLTemplateElement) ||
            source.dataset.antgoComponent !== "tooltip" ||
            source.dataset.antgoTooltipSource !== source.id ||
            handle.dataset.antgoTooltipTrigger !== source.id ||
            JSON.parse(source.dataset.antgoProps ?? "null").triggerId !== handle.id
          )
            throw Error("invalid Slider Tooltip source relationship");
          privateHandles.add(handle);
          sources.add(source);
        }
      const helper = sdk
        ? boundary.querySelector<HTMLElement>(`[data-antgo-slider-helper="${CSS.escape(id)}"]`)
        : null;
      if (helper) {
        const source = helper.nextElementSibling;
        if (
          config.range !== true ||
          config.tooltipActiveHandle !== true ||
          helper.dataset.antgoSliderOwner !== id ||
          helper.getAttribute("aria-hidden") !== "true" ||
          helper.hasAttribute("role") ||
          helper.hasAttribute("tabindex") ||
          !(source instanceof HTMLTemplateElement) ||
          source.dataset.antgoComponent !== "tooltip" ||
          source.dataset.antgoTooltipSource !== source.id ||
          helper.dataset.antgoTooltipTrigger !== source.id ||
          JSON.parse(source.dataset.antgoProps ?? "null").triggerId !== helper.id
        )
          throw Error("invalid actual Slider helper Tooltip relationship");
        privateHandles.add(helper);
        sources.add(source);
      }
      const view = (node: Node): View[] => {
        if (sources.has(node as Element)) return [];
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
                  !(privateHandles.has(node) && attribute.name === "id"),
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
              ? { input: { id: node.id, value: node.value } }
              : {}),
            focused: document.activeElement === node,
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
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await stable(page, roots[profile]);
  await stable(oracle, roots[profile]);
  const actual = await inspect(page, roots[profile]),
    expected = await inspect(oracle, roots[profile]);
  await writeFile(
    test.info().outputPath(`slider-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual, label).toEqual(expected);
}
async function state(page: Page, id: string) {
  return handles(page, id).evaluateAll((nodes) =>
    nodes.map((node) => ({
      classes: [...node.classList].sort(),
      value: node.getAttribute("aria-valuenow"),
      min: node.getAttribute("aria-valuemin"),
      max: node.getAttribute("aria-valuemax"),
      disabled: node.getAttribute("aria-disabled"),
      tabIndex: node.getAttribute("tabindex"),
      focused: document.activeElement === node,
    })),
  );
}
async function point(page: Page, id: string, fraction: number) {
  return page.locator(`#${id}`).evaluate((node, fraction) => {
    const rect = node.getBoundingClientRect();
    return { x: rect.x + rect.width * fraction, y: rect.y + rect.height / 2 };
  }, fraction);
}
async function railClick(page: Page, id: string, fraction: number) {
  const position = await point(page, id, fraction);
  await page.mouse.click(position.x, position.y);
}
async function popup(page: Page, text: string) {
  const visible = page.locator(".ant-tooltip:visible");
  await expect(visible).toHaveCount(1);
  await expect(visible.locator('[role="tooltip"]')).toHaveText(text);
  await expect
    .poll(() =>
      visible.evaluate(
        (node) =>
          node
            .getAnimations({ subtree: true })
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
      ),
    )
    .toBe(0);
  return visible;
}
async function comparePopup(page: Page, oracle: Page, text: string) {
  const actualPopup = await popup(page, text),
    expectedPopup = await popup(oracle, text),
    capture = async (locator: ReturnType<Page["locator"]>) =>
      locator.evaluate((boundary) => {
        const css = (node: Element, pseudo?: string) => {
            const style = getComputedStyle(node, pseudo);
            return Object.fromEntries(
              [...style].sort().map((name) => [name, style.getPropertyValue(name)]),
            );
          },
          parts = [boundary, ...boundary.querySelectorAll("*")];
        return parts.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName,
            classes: [...node.classList].sort(),
            text: node.textContent,
            role: node.getAttribute("role"),
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
          };
        });
      }),
    actual = await capture(actualPopup),
    expected = await capture(expectedPopup);
  await writeFile(
    test.info().outputPath(`slider-popup-${text}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual).toEqual(expected);
}
function callback(
  entry: HTTPEntry,
  privateHandles: Record<string, { owner: string; index: number }>,
): Entry {
  const raw = entry.envelope.data;
  if (!entry.name.endsWith("/focus") && !entry.name.endsWith("/blur"))
    return { name: entry.name, data: raw };
  const event = raw as {
      type: string;
      targetID: string;
      currentTargetID: string;
      relatedTargetID: string;
    },
    identity = (id: string) => (Object.hasOwn(privateHandles, id) ? "" : id);
  return {
    name: entry.name,
    data: {
      type: event.type,
      targetID: identity(event.targetID),
      currentTargetID: identity(event.currentTargetID),
      relatedTargetID: identity(event.relatedTargetID),
    },
  };
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const expected = await oracle.evaluate(
      () => (window as unknown as AuditWindow).sliderOracle.events,
    ),
    audit = await page.evaluate(() => (window as unknown as AuditWindow).sliderAudit),
    actualCallbacks = () =>
      run.ledger.filter((item) => item.callback).map((item) => callback(item, audit.handles));
  await expect.poll(actualCallbacks).toEqual(expected);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  await writeFile(
    test.info().outputPath("slider-http.json"),
    JSON.stringify(
      { ledger: run.ledger, callbacks: actualCallbacks(), expected, privateHandles: audit.handles },
      null,
      2,
    ),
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
  expect(audit.errors).toEqual([]);
  expect(audit.csp).toEqual([]);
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

test("Slider mouse drag works on a desktop without a TouchEvent constructor", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, "TouchEvent"));
  const run = await open(page, "interaction");
  expect(await page.evaluate(() => typeof TouchEvent)).toBe("undefined");
  const handle = handles(page, "slider-interaction");
  const start = await handle.boundingBox();
  if (!start) throw Error("missing slider handle");
  const target = await point(page, "slider-interaction", 0.7);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y);
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-valuenow", "70");
  await page.mouse.move(start.x, start.y);
  await expect(handle).toHaveAttribute("aria-valuenow", "70");
  expect(run.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).sliderAudit.errors)).toEqual(
    [],
  );
});

test("Slider real pointer keyboard disabled controlled and zero Tooltip match native @smoke", async ({
  page,
}) => {
  const run = await open(page, "interaction"),
    oracle = await native(page, "interaction", run);
  await compare(page, oracle, "interaction", "interaction-initial");
  for (const side of [page, oracle]) await handles(side, "slider-interaction").focus();
  await comparePopup(page, oracle, "0");
  for (const side of [page, oracle]) await handles(side, "slider-interaction").press("ArrowRight");
  for (const side of [page, oracle])
    await expect(handles(side, "slider-interaction")).toHaveAttribute("aria-valuenow", "10");
  await comparePopup(page, oracle, "10");
  for (const side of [page, oracle]) {
    const start = await handles(side, "slider-interaction").boundingBox(),
      target = await point(side, "slider-interaction", 0.7);
    if (!start) throw Error("missing real handle geometry");
    await side.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await side.mouse.down();
    await side.mouse.move(target.x, target.y);
    await expect(handles(side, "slider-interaction")).toHaveAttribute("aria-valuenow", "70");
    await side.mouse.up();
    await handles(side, "slider-controlled").focus();
    await handles(side, "slider-controlled").press("ArrowRight");
    await expect(handles(side, "slider-controlled")).toHaveAttribute("aria-valuenow", "30");
    await railClick(side, "slider-disabled", 0.7);
    await expect(handles(side, "slider-disabled")).toHaveAttribute("aria-valuenow", "40");
    await side.mouse.move(100, 100);
    await side.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(0);
  }
  await compare(page, oracle, "interaction", "interaction-final");
  await healthy(page, oracle, run);
});

test("Slider draggable range editable handles and single Go mark content match native", async ({
  page,
}) => {
  const run = await open(page, "range"),
    oracle = await native(page, "range", run);
  await compare(page, oracle, "range", "range-initial");
  for (const side of [page, oracle]) {
    await expect(side.locator("#slider-range-note")).toHaveCount(1);
    await side.evaluate(() => {
      (window as unknown as AuditWindow).sliderNodes = {
        note: document.getElementById("slider-range-note") as Element,
      };
    });
    const track = await side.locator("#slider-range .ant-slider-track").boundingBox(),
      target = await point(side, "slider-range", 0.5);
    if (!track) throw Error("missing draggable track geometry");
    await side.mouse.move(track.x + track.width / 2, track.y + track.height / 2);
    await side.mouse.down();
    await side.mouse.move(target.x, target.y);
    await expect(handles(side, "slider-range").nth(0)).toHaveAttribute("aria-valuenow", "30");
    await expect(handles(side, "slider-range").nth(1)).toHaveAttribute("aria-valuenow", "70");
    await side.mouse.up();
    expect(
      await side.evaluate(
        () =>
          document.getElementById("slider-range-note") ===
          (window as unknown as AuditWindow).sliderNodes.note,
      ),
    ).toBe(true);
    await railClick(side, "slider-editable", 0.8);
    await expect(handles(side, "slider-editable")).toHaveCount(3);
    await expect(handles(side, "slider-editable").nth(2)).toHaveAttribute("aria-valuenow", "80");
    await handles(side, "slider-editable").nth(2).press("Delete");
    await expect(handles(side, "slider-editable")).toHaveCount(2);
    await handles(side, "slider-editable").nth(0).focus();
    await side.mouse.move(100, 100);
  }
  expect(await state(page, "slider-range")).toEqual(await state(oracle, "slider-range"));
  await compare(page, oracle, "range", "range-final");
  await healthy(page, oracle, run);
});

test("Slider vertical RTL Provider Bind Region preserves value mark draft focus and Ref", async ({
  page,
}) => {
  const run = await open(page, "model"),
    oracle = await native(page, "model", run);
  await compare(page, oracle, "model", "model-initial");
  for (const side of [page, oracle]) {
    await side.evaluate(() => {
      (window as unknown as AuditWindow).sliderNodes = {
        root: document.getElementById("slider-model") as Element,
        note: document.getElementById("slider-model-note") as Element,
      };
    });
    await handles(side, "slider-model").press("ArrowUp");
    await expect(handles(side, "slider-model")).toHaveAttribute("aria-valuenow", "30");
    expect(
      await side.evaluate(
        () =>
          document.getElementById("slider-model") ===
          (window as unknown as AuditWindow).sliderNodes.root,
      ),
    ).toBe(true);
    await side.locator("#slider-model-note").fill("edited draft");
    await side
      .locator("#slider-model-note")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 4, "backward"));
    await expect(side.locator("#slider-model-note")).toBeFocused();
  }
  const before = await page.locator("#slider-model").evaluate((node) => ({
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
    revision = await page.locator("#slider-audit-region").getAttribute("data-antgo-revision");
  // The Region refresh preserves the focused Input's draft and selection; Ref later targets the handle.
  for (const side of [page, oracle])
    await side.locator("#slider-refresh").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#slider-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  for (const side of [page, oracle]) {
    await expect(side.locator("#slider-model-note")).toBeFocused();
    await expect(side.locator("#slider-model-note")).toHaveValue("edited draft");
    await expect(handles(side, "slider-model")).toHaveAttribute("aria-valuenow", "30");
  }
  expect(
    await page.locator("#slider-model").evaluate((node) => ({
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
  ).toEqual(before);
  expect(before.component).toBe("slider");
  expect(before.key).toBeTruthy();
  expect(
    await page.evaluate(
      () =>
        document.getElementById("slider-model") ===
        (window as unknown as AuditWindow).sliderNodes.root,
    ),
  ).toBe(false);
  expect(
    await oracle.evaluate(
      () =>
        document.getElementById("slider-model") ===
        (window as unknown as AuditWindow).sliderNodes.root,
    ),
  ).toBe(true);
  const selection = (side: Page) =>
    side.locator("#slider-model-note").evaluate((node) => {
      const input = node as HTMLInputElement;
      return {
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      };
    });
  expect(await selection(page)).toEqual(await selection(oracle));
  expect(await selection(page)).toEqual({ start: 1, end: 4, direction: "backward" });
  await compare(page, oracle, "model", "model-refreshed");
  for (const side of [page, oracle]) {
    await side.locator("#slider-focus").click();
    await expect(handles(side, "slider-model")).toBeFocused();
    await side.locator("#slider-blur").click();
    await expect(handles(side, "slider-model")).not.toBeFocused();
    await side.locator("#slider-remove").click();
    await expect(side.locator("#slider-removed")).toHaveText("Removed");
    await expect(side.locator("#slider-model")).toHaveCount(0);
    await expect(side.locator("#slider-model-note")).toHaveCount(0);
    await side.locator("#slider-set").click();
    await expect(side.locator("#slider-model")).toHaveCount(0);
  }
  await healthy(page, oracle, run);
});

test("Showcase Slider displays each change and the committed value locally", async ({ page }) => {
  const healthy = await openComponent(page, "/components/slider?example=slider-demo-event");
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const stage = page.locator(".demo-stage");
  const field = stage.getByRole("slider").first();
  await field.press("ArrowRight");
  await expect(stage).toContainText("onChange: 31");
  await expect(stage).toContainText("onChangeComplete: 31");
  await stage.getByRole("slider").nth(1).press("ArrowRight");
  await expect(stage).toContainText("onChangeComplete: [30 50]");
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase Slider changes individual disabled handles without resetting the range", async ({
  page,
}) => {
  const healthy = await openComponent(
    page,
    "/components/slider?example=slider-demo-disabled-handle",
  );
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const sliders = page.locator("#slider-handles-field").getByRole("slider");
  const checks = page.locator(".demo-stage").getByRole("checkbox");
  const first = sliders.first();
  await first.press("ArrowRight");
  await expect(first).toHaveAttribute("aria-valuenow", "21");
  await checks.first().check();
  await expect(first).toHaveAttribute("aria-disabled", "true");
  await expect(sliders.nth(1)).toHaveAttribute("aria-disabled", "false");
  await checks.first().uncheck();
  await expect(first).toHaveAttribute("aria-disabled", "false");
  await expect(first).toHaveAttribute("aria-valuenow", "21");
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase Slider updates its bound input without repainting another example", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/slider");
  const demo = page.locator("#slider-demo-input-number .demo-stage");
  const handle = demo.getByRole("slider").first();
  await handle.focus();
  const writes = await watchDOMWrites(page.locator("#slider-demo-basic .demo-stage"));
  await handle.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuenow", "2");
  await expect(demo.locator(".ant-input-number-input").first()).toHaveValue("2");
  expect(await writes()).toBe(0);
  await healthy();
});
