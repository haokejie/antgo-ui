import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";
import { typographyNativeFactory } from "./fixtures/typography-native";

type Profile = "presentation" | "edit-copy" | "ellipsis";
type Snapshot = {
  type: string;
  targetID: string;
  currentTargetID: string;
  relatedTargetID: string;
  properties: Record<string, ComputedValue>;
};
type Entry = {
  name: string;
  data: unknown;
  raw?: Snapshot | { snapshot: Snapshot; callbackCurrentTarget: unknown; button: unknown };
};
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
type Fault = {
  saved: { target: object; name: string; descriptor: PropertyDescriptor | undefined }[];
  calls: { name: string; text?: string }[];
};
type AuditWindow = Window & {
  typographyAudit: { errors: string[]; csp: string[]; editorEvents: unknown[] };
  typographyOracle: {
    events: Entry[];
    longText: string;
    place(env: Environment): void;
    mount(profile: Profile, env: Environment): void;
  };
  typographyClipboardFault: Fault;
};
type Run = {
  errors: string[];
  nativeErrors: string[];
  ledger: Ledger[];
  privateIDs: Set<string>;
  oracle?: Page;
};
const runs = new WeakMap<Page, Run>();
const ids: Record<Profile, string[]> = {
  presentation: [
    "typography-article",
    "typography-title",
    "typography-small-title",
    "typography-decorated",
    "typography-paragraph",
    "typography-disabled-link",
    "typography-blank-link",
    "typography-go-content",
    "typography-shimmer",
  ],
  "edit-copy": [
    "typography-edit",
    "typography-controlled",
    "typography-bound",
    "typography-copy-default",
    "typography-copy-html",
    "typography-copy-failure",
  ],
  ellipsis: ["typography-css-text", "typography-css-lines", "typography-js"],
};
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
      contents: typographyNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).typographyOracle.events)
      : null;
  const editorEvents = await page
    .evaluate(() => (window as unknown as AuditWindow).typographyAudit?.editorEvents)
    .catch(() => null);
  const nativeEditorEvents =
    run.oracle && !run.oracle.isClosed()
      ? await run.oracle.evaluate(
          () => (window as unknown as AuditWindow).typographyAudit?.editorEvents,
        )
      : null;
  await writeFile(
    test.info().outputPath("typography-http-final.json"),
    JSON.stringify(
      {
        ...run,
        privateIDs: [...run.privateIDs],
        oracle: undefined,
        nativeRaw,
        editorEvents,
        nativeEditorEvents,
      },
      null,
      2,
    ),
  );
  await run.oracle?.close();
});
function listen(page: Page) {
  return page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[], editorEvents: [] as unknown[] };
    (window as unknown as AuditWindow).typographyAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      audit.errors.push(String(detail?.error?.stack ?? detail?.error ?? detail?.message ?? detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(`${event.violatedDirective}:${event.blockedURI}`),
    );
    for (const type of [
      "compositionstart",
      "compositionupdate",
      "compositionend",
      "beforeinput",
      "input",
      "keydown",
      "keyup",
      "focus",
      "blur",
    ])
      document.addEventListener(
        type,
        (event) => {
          const target = event.target;
          if (
            !(target instanceof HTMLTextAreaElement) ||
            !target.closest("#typography-audit-host,#holder")
          )
            return;
          const key = event as KeyboardEvent,
            input = event as InputEvent,
            composition = event as CompositionEvent;
          audit.editorEvents.push({
            type,
            eventType: event.constructor.name,
            isTrusted: event.isTrusted,
            value: target.value,
            key: key.key,
            keyCode: key.keyCode,
            isComposing: input.isComposing,
            data: composition.data,
            inputType: input.inputType,
          });
        },
        true,
      );
  });
}
async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [], privateIDs: new Set() };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/typography\//.test(new URL(url).pathname);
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
    if (!entry) throw Error("Missing Typography request");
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
  await listen(page);
  const response = await page.goto(
    `/components/typography?audit=typography&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function environment(page: Page): Promise<Environment> {
  return page.locator("#typography-audit-host").evaluate((host) => {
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
  if (!viewport) throw Error("Typography requires viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (error) => run.nativeErrors.push(error.stack ?? error.message));
  oracle.on("console", (message) => recordConsoleError(message, run.nativeErrors));
  await listen(oracle);
  const url = new URL("/typography-native-oracle", page.url()).href;
  await oracle.route(url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
    }),
  );
  await oracle.goto(url);
  expect(await oracle.evaluate(() => isSecureContext)).toBe(true);
  await oracle.addScriptTag({ content: await nativeBundle() });
  const env = await environment(page);
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).typographyOracle.mount(profile, env),
    { profile, env },
  );
  for (const side of [page, oracle])
    for (const id of ids[profile]) await expect(side.locator(`#${id}-frame`)).toHaveCount(1);
  return oracle;
}
async function stable(page: Page, frames: string[]) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect
    .poll(() =>
      page.evaluate(
        (frames) =>
          frames
            .flatMap((id) => {
              const frame = document.getElementById(`${id}-frame`);
              if (!frame) throw Error("Missing actual Typography frame");
              return frame.getAnimations({ subtree: true });
            })
            .filter(
              (animation) =>
                Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
                (animation.pending || animation.playState === "running"),
            ).length,
        frames,
      ),
    )
    .toBe(0);
  await expect
    .poll(() =>
      page.evaluate(
        (frames) =>
          frames
            .flatMap((id) => [...document.querySelectorAll(`#${id}-frame span[aria-hidden]`)])
            .filter((node) => getComputedStyle(node).position === "fixed").length,
        frames,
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
  input?: {
    id: string;
    editor: boolean;
    value: string;
    start: number | null;
    end: number | null;
    direction: string | null;
  };
  focused?: boolean;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: View[];
};
async function inspect(page: Page, frames: string[], popupOwner?: string) {
  return page.evaluate(
    ({ frames, popupOwner }): { tree: View[]; privateIDs: string[]; raw: unknown[] } => {
      const skipped = new Set<Node>(),
        aliases = new Map<string, string>(),
        editors = new Set<Element>(),
        raw: unknown[] = [],
        sources = new Set<string>();
      const nodes: HTMLElement[] = frames.map((id) => {
        const frame = document.getElementById(`${id}-frame`);
        if (!(frame instanceof HTMLDivElement)) throw Error("Missing declared business frame");
        const source = document.getElementById(`${id}-source`);
        if (source) {
          if (
            !(source instanceof HTMLTemplateElement) ||
            !frame.contains(source) ||
            source.dataset.antgoComponent !== "typography" ||
            source.dataset.antgoTypographySourceOwner !== source.id
          )
            throw Error("Invalid actual Typography controller");
          const config = JSON.parse(source.dataset.antgoProps ?? "null");
          if (config.rootId !== id) throw Error("Typography source root mismatch");
          skipped.add(source);
          const live = frame.querySelectorAll<HTMLElement>(
            `[data-antgo-typography-root][data-antgo-typography-owner="${source.id}"]`,
          );
          if (live.length !== 1) throw Error("Non-unique actual Typography root");
          if (live[0].classList.contains("ant-typography-edit-content")) {
            if (live[0].hasAttribute("id"))
              throw Error("Editable must not retain normal public id");
            const area = live[0].querySelector("textarea.ant-input");
            if (
              !(area instanceof HTMLTextAreaElement) ||
              area.id !== config.edit?.inputId ||
              area.dataset.antgoComponent !== "input" ||
              area.dataset.antgoSemanticOwner !== area.id
            )
              throw Error("Invalid actual Typography TextArea source");
            aliases.set(area.id, "");
            editors.add(area);
          } else if (live[0].id !== id) throw Error("Wrong declared normal root id");
          for (const action of live[0].querySelectorAll<HTMLElement>(
            "[data-antgo-typography-action]",
          )) {
            const kind = action.dataset.antgoTypographyAction;
            if (
              !(action instanceof HTMLButtonElement) ||
              !["edit", "copy", "expand", "collapse"].includes(kind ?? "") ||
              action.dataset.antgoTypographyOwner !== source.id
            )
              throw Error("Invalid actual action owner");
            if (action.id) {
              if (action.id !== `${source.id}-${kind}`) throw Error("Unrecognized action id");
              aliases.set(action.id, "");
            }
          }
          for (const kind of ["edit", "copy", "ellipsis"]) {
            const tooltip = document.getElementById(`${source.id}-${kind}-tooltip`);
            if (!tooltip) continue;
            const trigger = tooltip.previousElementSibling;
            if (
              !(tooltip instanceof HTMLTemplateElement) ||
              tooltip.dataset.antgoComponent !== "tooltip" ||
              tooltip.dataset.antgoTooltipSource !== tooltip.id ||
              !frame.contains(tooltip) ||
              !(trigger instanceof HTMLElement) ||
              trigger.dataset.antgoTooltipTrigger !== tooltip.id
            )
              throw Error("Invalid actual Typography Tooltip source");
            if (kind === "ellipsis") {
              if (trigger !== live[0]) throw Error("Wrong ellipsis Tooltip root");
            } else if (
              trigger.dataset.antgoTypographyOwner !== source.id ||
              trigger.dataset.antgoTypographyAction !== kind
            )
              throw Error("Wrong action Tooltip root");
            skipped.add(tooltip);
            sources.add(tooltip.id);
          }
        } else {
          const live = frame.querySelector(".ant-typography-edit-content");
          const area = live?.querySelector("textarea.ant-input");
          if (area instanceof HTMLTextAreaElement) editors.add(area);
        }
        return frame;
      });
      if (popupOwner) {
        const popups = [
          ...document.querySelectorAll<HTMLElement>(".ant-tooltip:not(.ant-tooltip-hidden)"),
        ].filter((node) => getComputedStyle(node).display !== "none");
        if (popups.length !== 1) throw Error("Expected one actual visible Tooltip");
        const popup = popups[0],
          content = popup.querySelector('.ant-tooltip-container[role="tooltip"]');
        if (!(content instanceof HTMLDivElement) || !content.id)
          throw Error("Missing real Tooltip content identity");
        if (popup.dataset.antgoTooltipPopup) {
          if (
            popup.dataset.antgoTooltipPopup !== popupOwner ||
            !sources.has(popupOwner) ||
            popup.id !== `${popupOwner}-popup` ||
            content.id !== `${popupOwner}-content`
          )
            throw Error("Invalid actual Typography Tooltip portal");
          aliases.set(popup.id, "");
        }
        const triggers = [...document.querySelectorAll("[aria-describedby]")].filter((node) =>
          (node.getAttribute("aria-describedby") ?? "").split(/\s+/).includes(content.id),
        );
        if (triggers.length !== 1 || !nodes.some((frame) => frame.contains(triggers[0])))
          throw Error("Tooltip description is not owned by declared trigger");
        aliases.set(content.id, "$tooltip-content");
        nodes.push(popup);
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
        const r = node.getBoundingClientRect();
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
                  !(attribute.name === "id" && aliases.get(attribute.value) === ""),
              )
              .map((attribute) => ({
                name: attribute.name,
                namespace: attribute.namespaceURI,
                localName: attribute.localName,
                value:
                  attribute.name === "id"
                    ? (aliases.get(attribute.value) ?? attribute.value)
                    : attribute.name === "aria-describedby"
                      ? attribute.value
                          .split(/\s+/)
                          .map((id) => aliases.get(id) ?? id)
                          .join(" ")
                      : attribute.value,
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
            ...(node instanceof HTMLTextAreaElement
              ? {
                  input: {
                    id: aliases.get(node.id) ?? node.id,
                    editor: editors.has(node),
                    value: node.value,
                    start: node.selectionStart,
                    end: node.selectionEnd,
                    direction: node.selectionDirection,
                  },
                }
              : {}),
            focused: document.activeElement === node,
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
            children,
          },
        ];
      };
      return {
        tree: nodes.flatMap(view),
        privateIDs: [...aliases].filter(([, value]) => value === "").map(([id]) => id),
        raw,
      };
    },
    { frames, popupOwner },
  );
}
async function compare(
  page: Page,
  oracle: Page,
  frames: string[],
  label: string,
  run: Run,
  popupOwner?: string,
) {
  await stable(page, frames);
  await stable(oracle, frames);
  const [actual, expected] = await Promise.all([
    inspect(page, frames, popupOwner),
    inspect(oracle, frames, popupOwner),
  ]);
  for (const id of actual.privateIDs) run.privateIDs.add(id);
  await writeFile(
    test.info().outputPath(`typography-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual.tree, label).toEqual(expected.tree);
}
async function remember(page: Page, run: Run, frames: string[]) {
  const probe = await inspect(page, frames);
  for (const id of probe.privateIDs) run.privateIDs.add(id);
}
function coreDOM(value: Snapshot, privateIDs: Set<string>, encoded: boolean) {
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
  ])
    if (Object.hasOwn(value.properties, name))
      properties[name] = encoded ? readComputed(value.properties[name]) : value.properties[name];
  return {
    type: value.type,
    targetID: privateIDs.has(value.targetID) ? "" : value.targetID,
    currentTargetID: privateIDs.has(value.currentTargetID) ? "" : value.currentTargetID,
    relatedTargetID: privateIDs.has(value.relatedTargetID) ? "" : value.relatedTargetID,
    properties,
  };
}
function actualEvents(run: Run) {
  return run.ledger
    .filter((entry) => entry.path.startsWith("/events/typography/"))
    .map((entry) => {
      const name = entry.path.slice("/events/typography/".length),
        data = entry.envelope.data;
      if (name === "disabled-link/click" || name.endsWith("/copy"))
        return { name, data: {}, raw: coreDOM(data as Snapshot, run.privateIDs, true) };
      if (name === "js/expand") {
        const expand = data as { expanded: boolean; event: Snapshot };
        return {
          name,
          data: { expanded: expand.expanded },
          raw: coreDOM(expand.event, run.privateIDs, true),
        };
      }
      return { name, data };
    });
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const nativeRaw = await oracle.evaluate(
    () => (window as unknown as AuditWindow).typographyOracle.events,
  );
  const expected = nativeRaw.map((entry) => {
    if (entry.raw) {
      const raw = "snapshot" in entry.raw ? entry.raw.snapshot : entry.raw;
      return { name: entry.name, data: entry.data, raw: coreDOM(raw, new Set(), true) };
    }
    return { name: entry.name, data: entry.data };
  });
  await expect.poll(() => actualEvents(run)).toEqual(expected);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  await writeFile(
    test.info().outputPath("typography-events.json"),
    JSON.stringify({ actual: actualEvents(run), nativeRaw, expected, ledger: run.ledger }, null, 2),
  );
  for (const entry of run.ledger) {
    expect(entry.failure).toBeUndefined();
    expect(entry.status).toBe(200);
    const body = JSON.parse(entry.body as string);
    expect(body.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[key]).toEqual(entry.envelope[key]);
    if (entry.path.startsWith("/events/typography/")) {
      const owner = entry.path.slice("/events/typography/".length).split("/")[0];
      expect(entry.envelope.instance).toBe(`typography-${owner}-source`);
      expect(entry.envelope.region).toBe(owner === "bound" ? "typography-bound-region" : "");
    }
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  const audit = await page.evaluate(() => (window as unknown as AuditWindow).typographyAudit);
  expect(audit.errors).toEqual([]);
  expect(audit.csp).toEqual([]);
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
const frame = (page: Page, id: string) => page.locator(`#${id}-frame`);
const edit = (page: Page, id: string) => frame(page, id).locator("button.ant-typography-edit");
const editor = (page: Page, id: string) =>
  frame(page, id).locator(".ant-typography-edit-content textarea.ant-input");
async function tooltip(
  page: Page,
  oracle: Page,
  id: string,
  kind: "edit" | "ellipsis",
  run: Run,
  label: string,
) {
  for (const side of [page, oracle]) {
    const target = kind === "edit" ? edit(side, id) : side.locator(`#${id}`);
    await target.hover();
    const popup = side.locator(".ant-tooltip:not(.ant-tooltip-hidden)");
    await expect(popup).toHaveCount(1);
    await expect(popup).toBeInViewport();
    await expect(popup).toHaveCSS("opacity", "1");
    await expect(popup).toHaveCSS("transform", "none");
    await expect(popup).not.toHaveClass(/ant-zoom-big-fast-(?:enter|appear)/);
    await expect
      .poll(() =>
        side
          .locator(".ant-tooltip:not(.ant-tooltip-hidden)")
          .evaluate(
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
  }
  await compare(page, oracle, [id], label, run, `${id}-source-${kind}-tooltip`);
  for (const side of [page, oracle]) {
    await side.mouse.move(1, 1);
    await expect(side.locator(".ant-tooltip:not(.ant-tooltip-hidden)")).toHaveCount(0);
  }
}
async function forceCopyFailure(page: Page) {
  return page.evaluate(() => {
    const saved: Fault["saved"] = [],
      calls: Fault["calls"] = [];
    const replace = (target: object, name: string, value: unknown) => {
      saved.push({ target, name, descriptor: Object.getOwnPropertyDescriptor(target, name) });
      Object.defineProperty(target, name, { configurable: true, writable: true, value });
    };
    (window as unknown as AuditWindow).typographyClipboardFault = { saved, calls };
    if (!navigator.clipboard) throw Error("Real Clipboard API required");
    replace(navigator.clipboard, "writeText", (text: string) => {
      calls.push({ name: "writeText", text });
      return Promise.reject(new DOMException("Typography clipboard fault", "NotAllowedError"));
    });
    replace(navigator.clipboard, "write", () => {
      calls.push({ name: "write" });
      return Promise.reject(new DOMException("Typography clipboard fault", "NotAllowedError"));
    });
    const command = document.execCommand;
    replace(document, "execCommand", function (this: Document, name: string, ...args: unknown[]) {
      if (name === "copy") {
        calls.push({ name: "execCommand" });
        return false;
      }
      return Reflect.apply(command, this, [name, ...args]);
    });
  });
}
async function restoreCopy(page: Page) {
  return page.evaluate(() => {
    const state = (window as unknown as AuditWindow).typographyClipboardFault;
    if (!state) throw Error("Clipboard descriptor snapshot missing");
    for (const item of [...state.saved].reverse()) {
      if (item.descriptor) Object.defineProperty(item.target, item.name, item.descriptor);
      else Reflect.deleteProperty(item.target, item.name);
    }
    const restored = state.saved.every(({ target, name, descriptor }) => {
      const actual = Object.getOwnPropertyDescriptor(target, name);
      if (!descriptor) return actual === undefined;
      if (!actual) return false;
      return (
        Reflect.ownKeys(descriptor).length === Reflect.ownKeys(actual).length &&
        Reflect.ownKeys(descriptor).every(
          (key) => Reflect.get(actual, key) === Reflect.get(descriptor, key),
        )
      );
    });
    return { restored, calls: state.calls };
  });
}

test("Typography native title text paragraph link decorations and semantic styles match @smoke", async ({
  page,
}) => {
  const run = await open(page, "presentation"),
    oracle = await native(page, "presentation", run);
  for (const side of [page, oracle]) {
    const shimmer = side.locator("#typography-shimmer");
    await expect(shimmer).toHaveAttribute("aria-busy", "true");
    await expect(shimmer).toHaveCSS("animation-duration", "2.25s");
    await shimmer.evaluate(async (node) => {
      const animations = node.getAnimations();
      if (animations.length !== 1) throw Error("missing Typography shimmer animation");
      const [animation] = animations;
      await animation.ready;
      animation.pause();
      animation.currentTime = 450;
      await animation.ready;
    });
    const disabled = side.locator("#typography-disabled-link");
    await expect(disabled).toHaveAttribute("aria-busy", "false");
    await expect(disabled).toHaveAttribute("aria-disabled", "true");
    await expect(disabled).not.toHaveClass(/ant-typography-shimmer/);
  }
  await compare(page, oracle, ids.presentation, "presentation", run);
  for (const side of [page, oracle]) {
    await expect(side.locator("#typography-title")).toHaveJSProperty("tagName", "H2");
    await expect(side.locator("#typography-small-title")).toHaveJSProperty("tagName", "H5");
    await expect(
      side.locator("#typography-decorated > i > kbd > mark > code > del > u > strong"),
    ).toHaveText("Decorated 0");
    await expect(side.locator("#typography-blank-link")).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    await expect(side.locator("#typography-disabled-link")).toHaveAttribute(
      "href",
      "#typography-target",
    );
    await expect(side.locator("#typography-go-child")).toHaveCount(1);
  }
  await healthy(page, oracle, run);
});
test("Typography real TextArea keys IME cancel blur controlled Bind and actual copy failures match native", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const run = await open(page, "edit-copy"),
    oracle = await native(page, "edit-copy", run);
  await compare(page, oracle, ids["edit-copy"], "operations-initial", run);
  await tooltip(page, oracle, "typography-edit", "edit", run, "edit-tooltip");
  for (const side of [page, oracle]) {
    await edit(side, "typography-edit").click();
    await expect(editor(side, "typography-edit")).toHaveValue("Seed");
    await expect(editor(side, "typography-edit")).toBeFocused();
    expect(
      await editor(side, "typography-edit").evaluate((node) => [
        (node as HTMLTextAreaElement).selectionStart,
        (node as HTMLTextAreaElement).selectionEnd,
      ]),
    ).toEqual([4, 4]);
  }
  await compare(page, oracle, ["typography-edit"], "editing", run);
  await expect
    .poll(() => actualEvents(run).filter(({ name }) => name === "edit/start"))
    .toHaveLength(1);
  await remember(page, run, ["typography-edit"]);
  for (const side of [page, oracle]) {
    await side.bringToFront();
    const cdp = await context.newCDPSession(side);
    try {
      await cdp.send("Input.imeSetComposition", {
        text: "中文",
        selectionStart: 2,
        selectionEnd: 2,
      });
      await expect(editor(side, "typography-edit")).toHaveValue("Seed中文");
      await side.keyboard.press("Enter");
      await expect(editor(side, "typography-edit")).toHaveCount(1);
    } finally {
      await cdp.detach();
    }
    // 候选输入与 Enter gate 后用真实 blur 结束；此处不声称验证 IME commit/compositionend。
    await side.locator("#typography-outside").focus();
    await expect(editor(side, "typography-edit")).toHaveCount(0);
    await expect(side.locator("#typography-edit")).toContainText("Display remains");
    await edit(side, "typography-edit").click();
    await expect(editor(side, "typography-edit")).toHaveValue("Seed");
    await editor(side, "typography-edit").fill("  Changed\nText  ");
    await expect(editor(side, "typography-edit")).toHaveValue("  ChangedText  ");
    await side.keyboard.press("Control+Enter");
    await expect(editor(side, "typography-edit")).toHaveCount(1);
    await side.keyboard.press("Enter");
    await expect(editor(side, "typography-edit")).toHaveCount(0);
    await expect(side.locator("#typography-edit")).toContainText("Display remains");
    await expect(edit(side, "typography-edit")).toBeFocused();
    await edit(side, "typography-edit").click();
    await expect(editor(side, "typography-edit")).toHaveValue("Seed");
    await editor(side, "typography-edit").fill("Discard");
    await side.keyboard.press("Escape");
    await expect(editor(side, "typography-edit")).toHaveCount(0);
    await expect(edit(side, "typography-edit")).toBeFocused();
    await edit(side, "typography-edit").click();
    await editor(side, "typography-edit").fill("  Blur save  ");
    await side.locator("#typography-outside").focus();
    await expect(editor(side, "typography-edit")).toHaveCount(0);
    await expect(side.locator("#typography-edit")).toContainText("Display remains");
    await edit(side, "typography-controlled").click();
    await expect(editor(side, "typography-controlled")).toHaveCount(0);
  }
  for (const side of [page, oracle]) {
    const events = await side.evaluate(
      () =>
        (window as unknown as AuditWindow).typographyAudit.editorEvents as {
          type: string;
          isTrusted: boolean;
          key?: string;
          isComposing?: boolean;
        }[],
    );
    expect(events.some((event) => event.type === "compositionstart" && event.isTrusted)).toBe(true);
    expect(events.some((event) => event.type === "compositionupdate" && event.isTrusted)).toBe(
      true,
    );
    expect(
      events.some(
        (event) =>
          event.type === "keydown" && event.key === "Enter" && event.isComposing && event.isTrusted,
      ),
    ).toBe(true);
  }
  const copied: unknown[] = [];
  for (const side of [page, oracle]) {
    await side.bringToFront();
    const copy = frame(side, "typography-copy-default").locator("button.ant-typography-copy");
    await copy.click();
    await expect(copy).toHaveClass(/ant-typography-copy-success/);
    await expect(copy).toHaveAttribute("aria-label", "Copied custom");
    const text = await side.evaluate(() => navigator.clipboard.readText());
    expect(text).toBe("Copy 0 text");
    await frame(side, "typography-copy-html").locator("button.ant-typography-copy").click();
    await expect(
      frame(side, "typography-copy-html").locator("button.ant-typography-copy"),
    ).toHaveClass(/ant-typography-copy-success/);
    const payload = await side.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return Promise.all(
        items.map(async (item) =>
          Object.fromEntries(
            await Promise.all(
              item.types.map(async (type) => [type, await (await item.getType(type)).text()]),
            ),
          ),
        ),
      );
    });
    copied.push(payload);
    expect(
      payload.some(
        (item) =>
          item["text/plain"] === "<b>HTML</b>" && item["text/html"]?.includes("<b>HTML</b>"),
      ),
    ).toBe(true);
  }
  expect(copied[0]).toEqual(copied[1]);
  await remember(page, run, [
    "typography-copy-default",
    "typography-copy-html",
    "typography-copy-failure",
  ]);
  const faults = [];
  for (const side of [page, oracle]) {
    await side.bringToFront();
    try {
      await forceCopyFailure(side);
      await frame(side, "typography-copy-failure").locator("button.ant-typography-copy").click();
      await expect(
        frame(side, "typography-copy-failure").locator("button.ant-typography-copy"),
      ).toHaveClass(/ant-typography-copy-success/);
    } finally {
      faults.push(await restoreCopy(side));
    }
    await side.mouse.move(1, 1);
    await expect(side.locator(".ant-tooltip:not(.ant-tooltip-hidden)")).toHaveCount(0);
  }
  expect(faults).toEqual([
    {
      restored: true,
      calls: [{ name: "writeText", text: "Failed write" }, { name: "execCommand" }],
    },
    {
      restored: true,
      calls: [{ name: "writeText", text: "Failed write" }, { name: "execCommand" }],
    },
  ]);
  await writeFile(
    test.info().outputPath("typography-clipboard.json"),
    JSON.stringify({ copied, faults }, null, 2),
  );
  await compare(
    page,
    oracle,
    ["typography-copy-default", "typography-copy-html", "typography-copy-failure"],
    "copied",
    run,
  );
  for (const side of [page, oracle]) {
    await edit(side, "typography-bound").click();
    await expect(editor(side, "typography-bound")).toHaveValue("Bound seed");
    await editor(side, "typography-bound").fill("Live editing draft");
    await expect(editor(side, "typography-bound")).toBeFocused();
  }
  await compare(page, oracle, ["typography-bound"], "bound-editing", run);
  // 业务 Region 更新保留真实编辑器焦点，验证挂载中的输入被移除。
  for (const side of [page, oracle]) {
    await side
      .locator("#typography-remove")
      .evaluate((node) => (node as HTMLButtonElement).click());
    await expect(side.locator("#typography-bound-removed")).toHaveText("Removed");
    await expect(frame(side, "typography-bound")).toHaveCount(0);
  }
  await expect(page.locator("#typography-bound-source")).toHaveCount(0);
  await expect(page.locator("#typography-bound-source-input")).toHaveCount(0);
  await healthy(page, oracle, run);
});
test("Typography CSS and scalar UTF16 measured ellipsis expand collapse and derived tooltip match native", async ({
  page,
}) => {
  const run = await open(page, "ellipsis"),
    oracle = await native(page, "ellipsis", run);
  for (const side of [page, oracle])
    await expect(side.locator("#typography-js button.ant-typography-expand")).toHaveCount(1);
  await compare(page, oracle, ids.ellipsis, "ellipsis-collapsed", run);
  await tooltip(page, oracle, "typography-css-lines", "ellipsis", run, "css-ellipsis-tooltip");
  const long = await oracle.evaluate(
    () => (window as unknown as AuditWindow).typographyOracle.longText,
  );
  for (const side of [page, oracle]) {
    await expect(side.locator("#typography-js")).toHaveAttribute("aria-label", long);
    await side.locator("#typography-js button.ant-typography-expand").click();
    await expect(side.locator("#typography-js button.ant-typography-collapse")).toHaveText("Close");
    await expect(side.locator("#typography-js")).toContainText(`${long}Tail`);
  }
  await compare(page, oracle, ["typography-js"], "ellipsis-expanded", run);
  for (const side of [page, oracle]) {
    await side.locator("#typography-js button.ant-typography-collapse").click();
    await expect(side.locator("#typography-js button.ant-typography-expand")).toHaveText("More");
  }
  await compare(page, oracle, ["typography-js"], "ellipsis-recollapsed", run);
  await healthy(page, oracle, run);
});

test("Typography @chromium-only keeps an active native composition through resize and commits only once", async ({
  page,
}) => {
  const run = await open(page, "edit-copy"),
    oracle = await native(page, "edit-copy", run);
  async function compose(side: Page) {
    await side.bringToFront();
    await edit(side, "typography-edit").click();
    const area = editor(side, "typography-edit");
    await expect(area).toBeFocused();
    const original = await area.elementHandle();
    const session = await side.context().newCDPSession(side);
    try {
      await session.send("Input.imeSetComposition", {
        text: "中文",
        selectionStart: 2,
        selectionEnd: 2,
      });
      await expect(area).toHaveValue("Seed中文");
      await side.setViewportSize({ width: 390, height: 844 });
      await expect(area).toBeFocused();
      expect(await area.evaluate((node, old) => node === old, original)).toBe(true);
      await session.send("Input.insertText", { text: "中文" });
      await expect(area).toHaveValue("Seed中文");
      const events = await side.evaluate(
        () =>
          (window as unknown as AuditWindow).typographyAudit.editorEvents as {
            type: string;
            isTrusted: boolean;
            data?: string;
            isComposing?: boolean;
          }[],
      );
      for (const type of ["compositionstart", "compositionupdate"])
        expect(events.some((e) => e.type === type && e.isTrusted)).toBe(true);
      expect(events.filter((e) => e.type === "compositionend" && e.data === "中文")).toHaveLength(
        1,
      );
      expect(events.some((e) => e.type === "input" && e.isTrusted && e.isComposing)).toBe(true);
      await area.press("Enter");
      await expect(area).toHaveCount(0);
      await expect(edit(side, "typography-edit")).toBeFocused();
      await side.setViewportSize({ width: 1440, height: 1000 });
      await expect(side.locator("#typography-edit")).toContainText("Display remains");
      return events.filter((e) => e.type.startsWith("composition"));
    } finally {
      await session.detach();
    }
  }
  // Chromium's IME bridge can issue an untrusted compositionend. Compare the
  // same browser's complete event, including its trust flag and committed text.
  expect(await compose(page)).toEqual(await compose(oracle));
  await healthy(page, oracle, run);
  expect(actualEvents(run).filter((e) => e.name === "edit/change")).toEqual([
    { name: "edit/change", data: "Seed中文" },
  ]);
});

test("Showcase Typography remeasures ellipsis rows locally", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/typography?example=typography-demo-ellipsis-controlled",
  );
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.url());
  });
  const sample = page.locator(".demo-stage");
  const paragraph = sample.locator(".ant-typography-ellipsis").first();
  await expect(paragraph).toContainText("...");
  const first = await paragraph.elementHandle();
  const height = () => paragraph.evaluate((n) => n.getBoundingClientRect().height);
  const initial = await height();
  await sample.getByRole("slider").press("ArrowRight");
  await expect.poll(height).toBeGreaterThan(initial);
  expect(await first.evaluate((n) => n.isConnected)).toBe(true);
  expect(requests).toEqual([]);
  await healthy();
});
