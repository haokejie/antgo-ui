import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { imageNativeFactory } from "./fixtures/image-native";
import { inheritedLineHeights } from "./fixtures/line-height";

type Profile = "presentation" | "preview" | "group";
type DOMSnapshot = {
  type: string;
  targetID: string;
  currentTargetID: string;
  relatedTargetID: string;
  properties: Record<string, ComputedValue>;
};
type Entry = { name: string; data: unknown };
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
  imageAudit: { errors: string[]; csp: string[] };
  imageOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    place(env: Environment): void;
  };
  imageSamples: {
    animation: Animation;
    time: number;
    state: AnimationPlayState;
    rate: number;
    sampled: number;
  }[];
  imageSavedNode?: HTMLInputElement;
};
type Run = {
  profile: Profile;
  errors: string[];
  nativeErrors: string[];
  ledger: Ledger[];
  expectedNetwork: unknown[];
  oracle?: Page;
};
const runs = new WeakMap<Page, Run>();
const frames: Record<Profile, string[]> = {
  presentation: [
    "image-basic-frame",
    "image-loading-frame",
    "image-fallback-frame",
    "image-progress-frame",
  ],
  preview: ["image-preview-frame", "image-controlled-frame"],
  group: ["image-group-region"],
};
const owners: Record<Profile, string[]> = {
  presentation: ["image-basic", "image-loading", "image-fallback", "image-progress"],
  preview: ["image-preview", "image-controlled"],
  group: ["image-group", "image-group-blue", "image-group-green", "image-group-disabled"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/image", "1.10.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: { resolveDir: path.resolve(__dirname, "../../tools/web"), contents: imageNativeFactory },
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).imageOracle.events)
      : null;
  const audit = page.isClosed()
    ? null
    : await page.evaluate(() => (window as unknown as AuditWindow).imageAudit);
  const nativeAudit =
    run.oracle && !run.oracle.isClosed()
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).imageAudit)
      : null;
  await writeFile(
    test.info().outputPath("image-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, nativeRaw, audit, nativeAudit }, null, 2),
  );
  await run.oracle?.close();
});
function listen(page: Page, errors: string[], run: Run) {
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => {
    const location = message.location();
    if (
      message.type() === "error" &&
      new URL(location.url || page.url()).pathname === "/fixtures/image-audit/missing.svg" &&
      message.text() ===
        "Failed to load resource: the server responded with a status of 404 (Not Found)"
    ) {
      run.expectedNetwork.push({
        side: page === run.oracle ? "native" : "go",
        text: message.text(),
        location,
      });
      return;
    }
    recordConsoleError(message, errors);
  });
  return page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).imageAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      audit.errors.push(String(detail?.error?.stack ?? detail?.error ?? detail?.message ?? detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(`${event.violatedDirective}:${event.blockedURI}`),
    );
  });
}
async function open(page: Page, profile: Profile, pending = false) {
  const run: Run = { profile, errors: [], nativeErrors: [], ledger: [], expectedNetwork: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/image\//.test(new URL(url).pathname);
  const lookup = (request: { postDataJSON(): unknown }) => {
    const envelope = request.postDataJSON() as Record<string, unknown>;
    return run.ledger.find((entry) => entry.envelope.request === envelope.request);
  };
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
    if (!entry) throw Error("Missing Image HTTP request");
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
  await listen(page, run.errors, run);
  const held = pending ? await holdImage(page) : undefined;
  const missing = pending ? await holdImage(page, "missing.svg") : undefined;
  const response = await page.goto(`/components/image?audit=image&profile=${profile}&csp=strict`, {
    waitUntil: "domcontentloaded",
  });
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { run, held, missing };
}
async function holdImage(page: Page, name = "slow120x80.svg") {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let received = 0;
  await page.route(`**/fixtures/image-audit/${name}`, async (route) => {
    received++;
    await gate;
    await route.continue();
  });
  return { release, received: () => received };
}
async function environment(page: Page): Promise<Environment> {
  return page.locator("#image-audit-host").evaluate((host) => {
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
    const bodyCSS = read(document.body, [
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
    ]);
    const r = host.getBoundingClientRect();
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
      bodyCSS,
      x: r.x,
      y: r.y,
      width: r.width,
      lang: document.documentElement.lang,
      documentHeight: document.documentElement.scrollHeight,
    };
  });
}
async function native(page: Page, profile: Profile, run: Run, pending = false) {
  const oracle = await page.context().newPage();
  run.oracle = oracle;
  const size = page.viewportSize();
  if (!size) throw Error("Image audit requires viewport");
  await oracle.setViewportSize(size);
  await listen(oracle, run.nativeErrors, run);
  const held = pending ? await holdImage(oracle) : undefined;
  const missing = pending ? await holdImage(oracle, "missing.svg") : undefined;
  const url = new URL("/image-native-oracle", page.url()).href;
  await oracle.route(url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
    }),
  );
  await oracle.goto(url);
  await oracle.addScriptTag({ content: await nativeBundle() });
  const env = await environment(page);
  env.bodyCSS["line-height"] = (await inheritedLineHeights(page, "#image-audit-host")).body;
  await writeFile(test.info().outputPath("image-environment.json"), JSON.stringify(env, null, 2));
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).imageOracle.mount(profile, env),
    { profile, env },
  );
  return { oracle, held, missing };
}
async function stable(page: Page, profile: Profile, popup = false) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect
    .poll(() =>
      page.evaluate(
        ({ ids, popup }) => {
          const roots = ids.map((id) => document.getElementById(id));
          if (roots.some((node) => !node)) throw Error("Missing declared Image frame");
          if (popup)
            roots.push(
              ...document.querySelectorAll<HTMLElement>(".ant-image-preview[role=dialog]"),
            );
          return roots
            .flatMap((node) => node?.getAnimations({ subtree: true }) ?? [])
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length;
        },
        { ids: frames[profile], popup },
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
  rect?: Record<string, number>;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  focused?: boolean;
  image?: { currentSrc: string; complete: boolean; naturalWidth: number; naturalHeight: number };
  input?: { value: string; start: number | null; end: number | null; direction: string | null };
  children?: View[];
};
async function inspect(page: Page, profile: Profile, popupOwner?: string) {
  return page.evaluate(
    ({ ids, owners, popupOwner }) => {
      const skipped = new Set<Node>(),
        aliases = new Map<string, string>(),
        raw: unknown[] = [],
        privateTransport: unknown[] = [];
      const declared = new Set(owners);
      const nodes = ids.map((id) => {
        const node = document.getElementById(id);
        if (!(node instanceof HTMLElement)) throw Error("Missing declared Image frame");
        return node;
      });
      for (const node of document.querySelectorAll<HTMLTemplateElement>(
        "template[data-antgo-image-bank],template[data-antgo-image-source]",
      )) {
        const owner = node.dataset.antgoImageBank ?? node.dataset.antgoImageSource;
        if (!owner || !declared.has(owner)) continue;
        const source = document.getElementById(owner);
        if (
          !(source instanceof HTMLElement) ||
          source.dataset.antgoComponent !== "image" ||
          (node.dataset.antgoImageBank !== undefined && node.previousElementSibling !== source) ||
          (node.dataset.antgoImageSource !== undefined && source !== node)
        )
          throw Error("Invalid actual Image inert bank");
        skipped.add(node);
      }
      for (const owner of owners) {
        const root = document.getElementById(owner);
        if (
          root?.dataset.antgoComponent === "image" &&
          root.dataset.antgoImageProgress === "true"
        ) {
          const config = JSON.parse(root.dataset.antgoProps ?? "null");
          if (config.kind !== "progress" || !root.closest(`#${owner}-frame`))
            throw Error("Invalid actual Image Progress owner");
          aliases.set(owner, "");
        }
      }
      if (popupOwner) {
        const popups = [
          ...document.querySelectorAll<HTMLElement>(".ant-image-preview[role=dialog]"),
        ];
        if (popups.length !== 1) throw Error("Expected one actual Image preview");
        const popup = popups[0];
        if (popup.dataset.antgoImagePreview !== undefined) {
          const source = document.getElementById(popupOwner);
          if (
            !declared.has(popupOwner) ||
            !source ||
            source.dataset.antgoComponent !== "image" ||
            popup.dataset.antgoImagePreview !== popupOwner ||
            popup.id !== `${popupOwner}-preview`
          )
            throw Error("Invalid actual Image preview owner");
          aliases.set(popup.id, "");
        }
        nodes.push(popup);
      }
      for (const id of ["image-group-refresh", "image-group-remove"]) {
        const button = document.getElementById(id);
        if (!(button instanceof HTMLButtonElement) || button.dataset.antgoComponent !== "button")
          continue;
        const owner = button.closest<HTMLElement>("[data-antgo-image-preview]");
        const config = JSON.parse(button.dataset.antgoProps ?? "null");
        if (
          popupOwner !== "image-group" ||
          owner?.dataset.antgoImagePreview !== popupOwner ||
          config.onClick?.path !== `/actions/image/${id.endsWith("refresh") ? "refresh" : "remove"}`
        )
          throw Error("Invalid actual action Button owner");
        const sources = button.querySelectorAll<HTMLTemplateElement>(
          ':scope>template[data-antgo-button-icon-source="default"]',
        );
        if (
          sources.length !== 1 ||
          sources[0].getAttributeNames().join() !== "data-antgo-button-icon-source"
        )
          throw Error("Invalid actual Button default inert source");
        privateTransport.push({ owner: id, outerHTML: sources[0].outerHTML });
        skipped.add(sources[0]);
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
        const style = getComputedStyle(node, pseudo),
          names = new Set([...style]);
        for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
        const value = Object.fromEntries(
            [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
          ),
          key = JSON.stringify(value),
          prior = dictionaries.get(key);
        if (prior) return prior;
        dictionaries.set(key, value);
        return value;
      };
      const view = (node: Node): View[] => {
        if (skipped.has(node)) return [];
        if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
        raw.push({
          tag: node.tagName,
          attrs: [...node.attributes].map((attribute) => ({
            name: attribute.name,
            namespace: attribute.namespaceURI,
            localName: attribute.localName,
            value: attribute.value,
          })),
        });
        const children: View[] = [];
        for (const child of node.childNodes)
          for (const next of view(child)) {
            const prior = children.at(-1);
            if (prior?.kind === Node.TEXT_NODE && next.kind === Node.TEXT_NODE)
              prior.text = String(prior.text) + String(next.text);
            else children.push(next);
          }
        let classes = [...node.classList];
        if (
          node instanceof HTMLDivElement &&
          node.id === "image-group-region" &&
          node.dataset.antgoRegion === node.id
        ) {
          if (
            node.dataset.antgoCssVar !== "image-audit" ||
            node.parentElement?.id !== "image-audit-host"
          )
            throw Error("Unexpected declared Region namespace");
          classes = classes.filter((name) => name !== "image-audit");
        }
        if (node instanceof HTMLSpanElement && node.dataset.antgoPart === "button-content") {
          const button = node.parentElement;
          if (
            button instanceof HTMLButtonElement &&
            ["image-group-refresh", "image-group-remove"].includes(button.id) &&
            button.dataset.antgoComponent === "button" &&
            node.dataset.antgoButtonPart === "content" &&
            node.dataset.antgoButtonPartOwner === button.id &&
            button.querySelectorAll(':scope>span[data-antgo-part="button-content"]').length === 1
          )
            classes = classes.filter((name) => name !== "ant-btn-content");
        }
        const r = node.getBoundingClientRect();
        return [
          {
            tag: node.tagName,
            namespace: node.namespaceURI,
            classes: classes.sort(),
            attrs: [...node.attributes]
              .filter(
                (attribute) =>
                  attribute.name !== "class" &&
                  attribute.name !== "style" &&
                  !attribute.name.startsWith("data-antgo-") &&
                  !(attribute.name === "id" && aliases.get(attribute.value) === ""),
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
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
            focused: document.activeElement === node,
            ...(node instanceof HTMLImageElement
              ? {
                  image: {
                    currentSrc: node.currentSrc,
                    complete: node.complete,
                    naturalWidth: node.naturalWidth,
                    naturalHeight: node.naturalHeight,
                  },
                }
              : {}),
            ...(node instanceof HTMLInputElement
              ? {
                  input: {
                    value: node.value,
                    start: node.selectionStart,
                    end: node.selectionEnd,
                    direction: node.selectionDirection,
                  },
                }
              : {}),
            children,
          },
        ];
      };
      return { tree: nodes.flatMap(view), raw, aliases: [...aliases], privateTransport };
    },
    { ids: frames[profile], owners: owners[profile], popupOwner },
  );
}
async function sampleProgress(page: Page) {
  return page.evaluate(async () => {
    const root = document.querySelector("#image-progress-frame>.ant-image-progress-wrapper");
    if (!(root instanceof HTMLDivElement)) throw Error("Missing actual Image Progress");
    const saved: AuditWindow["imageSamples"] = [];
    for (const animation of root.getAnimations({ subtree: true })) {
      const timing = animation.effect?.getComputedTiming();
      if (timing?.iterations !== Infinity) continue;
      if (
        !(animation instanceof CSSAnimation) ||
        !(animation.effect instanceof KeyframeEffect) ||
        !(animation.effect.target instanceof Element) ||
        !root.contains(animation.effect.target) ||
        typeof animation.currentTime !== "number" ||
        !Number.isFinite(animation.currentTime)
      )
        throw Error("Invalid actual infinite Progress animation");
      saved.push({
        animation,
        time: animation.currentTime,
        state: animation.playState,
        rate: animation.playbackRate,
        sampled: performance.now(),
      });
      animation.pause();
    }
    (window as unknown as AuditWindow).imageSamples = saved;
    await Promise.all(saved.map((item) => item.animation.ready));
    return saved.map(({ animation }) => {
      animation.currentTime = 125;
      const effect = animation.effect as KeyframeEffect;
      return {
        name: (animation as CSSAnimation).animationName,
        classes: [...(effect.target as Element).classList].sort(),
        pseudo: effect.pseudoElement,
        time: animation.currentTime,
        state: animation.playState,
        pending: animation.pending,
        rate: animation.playbackRate,
        timing: JSON.parse(
          JSON.stringify(effect.getTiming(), (_, value) =>
            value === Infinity ? "Infinity" : value,
          ),
        ),
        computed: JSON.parse(
          JSON.stringify(effect.getComputedTiming(), (_, value) =>
            value === Infinity ? "Infinity" : value,
          ),
        ),
        keyframes: effect.getKeyframes(),
      };
    });
  });
}
async function restoreProgress(page: Page) {
  await page.evaluate(() => {
    for (const saved of (window as unknown as AuditWindow).imageSamples ?? []) {
      saved.animation.currentTime =
        saved.time +
        (saved.state === "running" ? (performance.now() - saved.sampled) * saved.rate : 0);
      if (saved.state === "running") saved.animation.play();
      else if (saved.state === "paused") saved.animation.pause();
      else if (saved.state === "finished") saved.animation.finish();
    }
    (window as unknown as AuditWindow).imageSamples = [];
  });
}
async function compare(page: Page, oracle: Page, run: Run, label: string, popupOwner?: string) {
  for (const side of [page, oracle]) await stable(side, run.profile, popupOwner !== undefined);
  let clocks: unknown[] | undefined;
  try {
    if (run.profile === "presentation") {
      clocks = await Promise.all([sampleProgress(page), sampleProgress(oracle)]);
      expect(clocks[0]).toEqual(clocks[1]);
      expect(clocks[0]).not.toEqual([]);
    }
    const [actual, expected] = await Promise.all([
      inspect(page, run.profile, popupOwner),
      inspect(oracle, run.profile, popupOwner),
    ]);
    await writeFile(
      test.info().outputPath(`image-${label}.json`),
      JSON.stringify({ actual, expected, clocks }, null, 2),
    );
    expect(actual.tree, label).toEqual(expected.tree);
  } finally {
    if (run.profile === "presentation")
      for (const side of [page, oracle]) await restoreProgress(side);
  }
}
function coreDOM(value: DOMSnapshot) {
  const properties: Record<string, unknown> = {};
  for (const name of [
    "altKey",
    "ctrlKey",
    "metaKey",
    "shiftKey",
    "button",
    "buttons",
    "detail",
    "bubbles",
    "cancelable",
    "defaultPrevented",
    "isTrusted",
    "key",
    "code",
    "keyCode",
    "which",
    "repeat",
  ])
    if (Object.hasOwn(value.properties, name))
      properties[name] = readComputed(value.properties[name]);
  return {
    type: value.type,
    targetID: value.targetID,
    currentTargetID: value.currentTargetID,
    relatedTargetID: value.relatedTargetID,
    properties,
  };
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const normalize = (entry: Entry) =>
    /\/(click|key|load|error)$/.test(entry.name)
      ? { name: entry.name, data: coreDOM(entry.data as DOMSnapshot) }
      : entry;
  const nativeRaw = await oracle.evaluate(
    () => (window as unknown as AuditWindow).imageOracle.events,
  );
  const expected = nativeRaw.map(normalize);
  await expect
    .poll(() =>
      run.ledger
        .filter((entry) => entry.path.startsWith("/events/image/"))
        .map((entry) =>
          normalize({ name: entry.path.slice("/events/image/".length), data: entry.envelope.data }),
        ),
    )
    .toEqual(expected);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  await writeFile(
    test.info().outputPath("image-events.json"),
    JSON.stringify(
      { ledger: run.ledger, expected, nativeRaw, expectedNetwork: run.expectedNetwork },
      null,
      2,
    ),
  );
  for (const entry of run.ledger) {
    expect(entry.failure).toBeUndefined();
    expect(entry.status).toBe(200);
    const response = JSON.parse(entry.body as string);
    expect(response.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(response[key]).toEqual(entry.envelope[key]);
    if (entry.path.startsWith("/events/image/")) {
      const category = entry.path.slice("/events/image/".length).split("/")[0];
      expect(entry.envelope.instance).toBe(
        category === "preview" ? "image-preview" : `image-${category}`,
      );
      expect(entry.envelope.region).toBe(category === "group" ? "image-group-region" : "");
    }
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).imageAudit)).toEqual({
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
          (node) => node.nonce === config.nonce && !!node.sheet && node.isConnected,
        )
      );
    }),
  ).toBe(true);
}
const popup = (page: Page) => page.locator(".ant-image-preview[role=dialog]");
async function loaded(page: Page, selector: string) {
  await expect
    .poll(() =>
      page
        .locator(selector)
        .evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0),
    )
    .toBe(true);
}
async function shown(page: Page, profile: Profile) {
  await expect(popup(page)).toHaveCount(1);
  await expect(popup(page)).toBeVisible();
  await loaded(page, ".ant-image-preview-img");
  await stable(page, profile, true);
}

test("Image presentation @smoke real pending load fallback and Progress native CSS", async ({
  page,
}) => {
  const { run, held, missing } = await open(page, "presentation", true);
  const {
    oracle,
    held: nativeHeld,
    missing: nativeMissing,
  } = await native(page, "presentation", run, true);
  try {
    await expect.poll(() => missing?.received()).toBeGreaterThan(0);
    await expect.poll(() => nativeMissing?.received()).toBeGreaterThan(0);
    missing?.release();
    nativeMissing?.release();
    for (const side of [page, oracle]) {
      await expect(side.locator("#image-placeholder-input")).toHaveCount(1);
      await side.locator("#image-placeholder-input").fill("Pending draft");
      await loaded(side, "#image-fallback img");
      expect(await side.locator("#image-fallback img").getAttribute("src")).toBe(
        "/fixtures/image-audit/green80x120.svg",
      );
      await side
        .locator("#image-placeholder-input")
        .evaluate((node: HTMLInputElement) => node.blur());
    }
    expect(held?.received()).toBeGreaterThan(0);
    expect(nativeHeld?.received()).toBeGreaterThan(0);
    await compare(page, oracle, run, "pending");
    held?.release();
    nativeHeld?.release();
    for (const side of [page, oracle]) {
      await loaded(side, "#image-loading img");
      await expect(side.locator("#image-placeholder-input")).toHaveCount(0);
      expect(await side.locator("#image-progress-frame img").count()).toBe(0);
      await expect(side.locator("#image-progress-frame [role=progressbar]")).toHaveAttribute(
        "aria-valuenow",
        "35",
      );
    }
    await compare(page, oracle, run, "loaded");
    await healthy(page, oracle, run);
    expect(
      run.ledger.filter((entry) => entry.path === "/events/image/fallback/error"),
    ).toHaveLength(1);
  } finally {
    held?.release();
    nativeHeld?.release();
    missing?.release();
    nativeMissing?.release();
  }
});

test("Image preview real source actions transform keyboard and controlled proposals", async ({
  page,
}) => {
  const { run } = await open(page, "preview");
  const { oracle } = await native(page, "preview", run);
  const bodyBefore = await Promise.all(
    [page, oracle].map((side) =>
      side.evaluate(() => ({
        overflow: getComputedStyle(document.body).overflow,
        paddingRight: getComputedStyle(document.body).paddingRight,
      })),
    ),
  );
  for (const side of [page, oracle]) {
    await loaded(side, "#image-preview img");
    await side.locator("#image-controlled").click();
    expect(await popup(side).count()).toBe(0);
    await side.locator("#image-preview").click();
    await shown(side, "preview");
    expect(await side.locator(".ant-image-preview-img").getAttribute("src")).toBe(
      "/fixtures/image-audit/green80x120.svg",
    );
    await side.locator("#image-action-note").fill("Local Go draft");
    await side.locator("#image-action-note").evaluate((node: HTMLInputElement) => {
      (window as unknown as AuditWindow).imageSavedNode = node;
    });
  }
  await compare(page, oracle, run, "opened", "image-preview");
  for (const action of ["zoomIn", "rotateRight", "flipX"]) {
    for (const side of [page, oracle]) {
      await popup(side).locator(`button.ant-image-preview-actions-action-${action}`).click();
      await stable(side, "preview", true);
    }
  }
  for (const side of [page, oracle]) {
    expect(
      await side
        .locator("#image-action-note")
        .evaluate((node) => node === (window as unknown as AuditWindow).imageSavedNode),
    ).toBe(true);
    await expect(side.locator("#image-action-note")).toHaveValue("Local Go draft");
  }
  await compare(page, oracle, run, "transformed", "image-preview");
  for (const side of [page, oracle]) {
    await side.keyboard.press("Escape");
    await expect(popup(side)).toHaveCount(0);
    await side.locator("#image-preview").focus();
    await side.keyboard.press("Enter");
    await shown(side, "preview");
    await side.keyboard.press("Escape");
    await expect(popup(side)).toHaveCount(0);
    await expect(side.locator("#image-preview")).toBeFocused();
    await side.keyboard.press("Tab");
    await expect(side.locator("#image-controlled")).toBeFocused();
    await side.keyboard.press("Shift+Tab");
    await expect(side.locator("#image-preview")).toBeFocused();
  }
  const bodyAfter = await Promise.all(
    [page, oracle].map((side) =>
      side.evaluate(() => ({
        overflow: getComputedStyle(document.body).overflow,
        paddingRight: getComputedStyle(document.body).paddingRight,
      })),
    ),
  );
  expect(bodyAfter).toEqual(bodyBefore);
  await compare(page, oracle, run, "closed");
  await healthy(page, oracle, run);
});

test("Image RTL group bound current real Region restore and portal cleanup", async ({ page }) => {
  const { run } = await open(page, "group");
  const { oracle } = await native(page, "group", run);
  for (const side of [page, oracle]) {
    await loaded(side, "#image-group-green img");
    await side.locator("#image-group-disabled").click();
    expect(await popup(side).count()).toBe(0);
    await side.locator("#image-group-green").click();
    await shown(side, "group");
    await expect(popup(side).locator(".ant-image-preview-progress")).toHaveText("2 / 2");
  }
  // Compare a real operated caret; untouched SSR and React defaultValue carets differ.
  for (const side of [page, oracle]) {
    await side.locator("#image-group-note").focus();
    await side.keyboard.press("ControlOrMeta+a");
    await side.keyboard.press("ArrowLeft");
    await expect(side.locator("#image-group-note")).toHaveJSProperty("selectionStart", 0);
    await side.keyboard.press("Tab");
    await expect(side.locator("#image-group-refresh")).toBeFocused();
  }
  await compare(page, oracle, run, "group-open", "image-group");
  for (const side of [page, oracle]) {
    const photo = popup(side).locator("img");
    await side.keyboard.press("ArrowLeft");
    await expect(popup(side).locator(".ant-image-preview-progress")).toHaveText("1 / 2");
    // The source disables transitions during each image switch and restores them in an effect.
    await expect(photo).toHaveCSS("transition-duration", "0.3s");
    await side.keyboard.press("ArrowRight");
    await expect(popup(side).locator(".ant-image-preview-progress")).toHaveText("2 / 2");
    await expect(photo).toHaveCSS("transition-duration", "0.3s");
    const input = side.locator("#image-group-note");
    await input.fill("Region draft");
    await input.evaluate((node: HTMLInputElement) => {
      node.setSelectionRange(2, 7, "backward");
      (window as unknown as AuditWindow).imageSavedNode = node;
    });
    await side.locator("#image-group-refresh").click();
    await expect(side.locator("#image-group-revision")).toHaveText("1");
    await expect(input).toHaveValue("Region draft");
  }
  expect(
    await page
      .locator("#image-group-note")
      .evaluate((node) => node === (window as unknown as AuditWindow).imageSavedNode),
  ).toBe(false);
  expect(
    await oracle
      .locator("#image-group-note")
      .evaluate((node) => node === (window as unknown as AuditWindow).imageSavedNode),
  ).toBe(true);
  await compare(page, oracle, run, "group-refreshed", "image-group");
  for (const side of [page, oracle]) {
    await side.locator("#image-group-remove").click();
    await expect(side.locator("#image-group-removed")).toHaveCount(1);
    await expect(popup(side)).toHaveCount(0);
    await expect(side.locator("#image-group-note")).toHaveCount(0);
  }
  await compare(page, oracle, run, "group-removed");
  await healthy(page, oracle, run);
  expect(run.ledger.filter((entry) => entry.path === "/actions/image/refresh")).toHaveLength(1);
  expect(run.ledger.filter((entry) => entry.path === "/actions/image/remove")).toHaveLength(1);
});

test("Image bound group updates current-dependent semantics across immediate navigation", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/image?audit=image&profile=current");
  const dialog = popup(page),
    photo = dialog.locator("img"),
    footer = dialog.locator(".ant-image-preview-footer");
  await page.locator("#image-gallery-start").click();
  await expect(dialog).toHaveClass(/gallery-0/);
  await expect(footer).toHaveCSS("color", "rgb(22, 119, 255)");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveClass(/gallery-2/);
  await expect(footer).toHaveCSS("color", "rgb(245, 34, 45)");
  await expect(photo).toHaveAttribute("src", /red160x90.svg$/);
  await page.keyboard.press("ArrowLeft");
  await expect(dialog).toHaveClass(/gallery-1/);
  await expect(footer).toHaveCSS("color", "rgb(82, 196, 26)");
  await expect(photo).toHaveAttribute("src", /green80x120.svg$/);
  await expect(photo).toHaveCSS("transition-duration", "0.3s");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await health();
});

test("Image @chromium-only pinch uses two native touch points and resets on a group change", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const health = await openComponent(page, "/components/image?audit=image&profile=current");
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await page.locator("#image-gallery-start").click();
    const dialog = popup(page),
      photo = dialog.locator("img");
    await loaded(page, ".ant-image-preview-img");
    await expect
      .poll(() =>
        dialog.evaluate(
          (n) =>
            n
              .getAnimations({ subtree: true })
              .filter(
                (a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity,
              ).length,
        ),
      )
      .toBe(0);
    const prevented = await photo.evaluate((node) =>
      [false, true].map((cancelable) => {
        const event = new TouchEvent("touchmove", { bubbles: true, cancelable });
        let calls = 0;
        const prevent = event.preventDefault.bind(event);
        event.preventDefault = () => {
          calls++;
          prevent();
        };
        node.dispatchEvent(event);
        return { calls, prevented: event.defaultPrevented };
      }),
    );
    expect(prevented).toEqual([
      { calls: 0, prevented: false },
      { calls: 1, prevented: true },
    ]);
    await photo.evaluate((n) => {
      const points: { type: string; count: number; trusted: boolean }[] = [];
      Reflect.set(window, "imageTouchLog", points);
      for (const type of ["touchstart", "touchmove", "touchend"]) {
        n.addEventListener(type, (event) =>
          points.push({
            type,
            count: (event as TouchEvent).touches.length,
            trusted: event.isTrusted,
          }),
        );
      }
    });
    const box = await photo.boundingBox();
    if (!box) throw Error("missing image bounds");
    const center = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const points = (radius: number) => [
      { id: 1, x: center - radius, y },
      { id: 2, x: center + radius, y },
    ];
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(12) });
    for (const radius of [16, 22, 30])
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: points(radius),
      });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const touches = await page.evaluate(
      () =>
        Reflect.get(window, "imageTouchLog") as { type: string; count: number; trusted: boolean }[],
    );
    expect(touches).toContainEqual({ type: "touchstart", count: 2, trusted: true });
    expect(touches).toContainEqual({ type: "touchmove", count: 2, trusted: true });
    const scale = () => photo.evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).a);
    await expect.poll(scale).toBeGreaterThan(1);
    await page.keyboard.press("ArrowRight");
    await expect(dialog).toHaveClass(/gallery-1/);
    await expect.poll(scale).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await health();
  } finally {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await session.detach();
  }
});

test("Showcase Image uses the current local zoom step when opening preview", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/image?example=image-demo-controlled-preview",
  );
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const stage = page.locator(".demo-stage");
  const field = stage.getByRole("spinbutton", { name: "scaleStep" });
  const source = await stage.locator("img").elementHandle();
  await field.fill("0.8");
  await field.press("Enter");
  await stage.getByRole("button", { name: "show image preview" }).click();
  const preview = popup(page);
  await loaded(page, ".ant-image-preview-img");
  await preview.locator("button.ant-image-preview-actions-action-zoomIn").click();
  await expect
    .poll(() =>
      preview
        .locator(".ant-image-preview-img")
        .evaluate((n) => new DOMMatrixReadOnly(getComputedStyle(n).transform).a),
    )
    .toBeCloseTo(1.8, 2);
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  expect(await source.evaluate((n) => n.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase Image generation advances the placeholder without POSTs", async ({ page }) => {
  const healthy = await openComponent(page, "/components/image?example=image-demo-placeholder");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const stage = page.locator(".demo-stage");
  const generate = stage.getByRole("button", { name: "Generate" });
  await generate.click();
  await expect(generate).toBeDisabled();
  await expect(stage.getByText(/Generating [2468]0%/).filter({ visible: true })).toHaveCount(1);
  await expect(stage.locator('img[src="/static/docs/samples/landscape.svg"]')).toBeVisible();
  await expect(generate).toBeEnabled();
  expect(posts).toEqual([]);
  await healthy();
});
