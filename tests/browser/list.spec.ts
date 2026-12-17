import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { listNativeFactory } from "./fixtures/list-native";

type Profile = "content" | "grid" | "renderer" | "zero" | "breakpoints";
type Entry = { name: string; data: { current: number; pageSize: number } };
type Ledger = {
  path: string;
  envelope: Record<string, unknown> & { data: Record<string, unknown> };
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
type SpinSaved = {
  animation: Animation;
  at: number;
  currentTime: number;
  playState: AnimationPlayState;
  playbackRate: number;
};
type AuditWindow = Window & {
  listAudit: { errors: string[]; csp: string[] };
  listOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    place(env: Environment): void;
  };
  listSpinSaved: SpinSaved[];
  listDraft: HTMLInputElement;
};
type Run = { errors: string[]; nativeErrors: string[]; ledger: Ledger[]; oracle?: Page };
const runs = new WeakMap<Page, Run>();
const owners: Record<Profile, string[]> = {
  content: ["list-horizontal", "list-vertical"],
  grid: ["list-grid", "list-empty", "list-loading"],
  renderer: ["list-render"],
  zero: ["list-zero"],
  breakpoints: ["list-screen-steps", "list-screen-timeline", "list-screen-grid"],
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
    stdin: { resolveDir: path.resolve(__dirname, "../../tools/web"), contents: listNativeFactory },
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).listOracle.events)
      : null;
  await writeFile(
    test.info().outputPath("list-http-final.json"),
    JSON.stringify({ ...run, oracle: undefined, nativeRaw }, null, 2),
  );
  await run.oracle?.close();
});
async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], nativeErrors: [], ledger: [] };
  runs.set(page, run);
  const relevant = (url: string) =>
    /^\/(events|queries|actions)\/list\//.test(new URL(url).pathname);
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
    if (!entry) throw Error("missing List HTTP request");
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
    (window as unknown as AuditWindow).listAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const value = (event as CustomEvent).detail;
      audit.errors.push(String(value?.error?.stack ?? value?.error ?? value?.message ?? value));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(`${event.violatedDirective}:${event.blockedURI}`),
    );
  });
  const response = await page.goto(`/components/list?audit=list&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function environment(page: Page): Promise<Environment> {
  return page.locator("#list-audit-host").evaluate((host) => {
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
  if (!viewport) throw Error("List requires a real viewport");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (error) => run.nativeErrors.push(error.stack ?? error.message));
  oracle.on("console", (message) => recordConsoleError(message, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  const env = await environment(page);
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).listOracle.mount(profile, env),
    { profile, env },
  );
  for (const side of [page, oracle])
    for (const id of owners[profile])
      await expect(side.locator(`#${id}.ant-list[data-testid="${id}"]`)).toHaveCount(1);
  return oracle;
}
async function stable(page: Page, ids: string[]) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  for (const id of ids)
    await expect(page.locator(`#${id}`)).not.toHaveAttribute("aria-busy", "true");
  await expect
    .poll(() =>
      page.evaluate(
        (ids) =>
          ids
            .flatMap((id) => {
              const node = document.getElementById(id);
              if (!node) throw Error("missing actual List root");
              return node.getAnimations({ subtree: true });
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
}
async function sampleSpin(page: Page) {
  return page.evaluate(async () => {
    const list = document.getElementById("list-loading");
    const state = window as unknown as AuditWindow;
    state.listSpinSaved = [];
    if (!list) return [];
    const spin = list.querySelector<HTMLElement>(":scope > .ant-spin");
    if (!spin || spin.closest(".ant-list") !== list) throw Error("missing actual List Spin");
    const animations = spin
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.effect?.getTiming().iterations === Infinity,
      );
    const result = [];
    for (const animation of animations) {
      const time = animation.currentTime,
        at = document.timeline.currentTime;
      if (
        !(animation instanceof CSSAnimation) ||
        typeof time !== "number" ||
        typeof at !== "number" ||
        (animation.playState !== "running" && animation.playState !== "paused")
      )
        throw Error("invalid actual Spin animation clock");
      state.listSpinSaved.push({
        animation,
        currentTime: time,
        at,
        playState: animation.playState,
        playbackRate: animation.playbackRate,
      });
      animation.pause();
      await animation.ready;
      animation.currentTime = 125;
      if (animation.currentTime !== 125) throw Error("Spin animation rejected sample time");
      const timing = animation.effect?.getTiming();
      result.push({
        name: animation.animationName,
        duration: timing?.duration,
        delay: timing?.delay,
        iterations: timing?.iterations === Infinity ? "Infinity" : timing?.iterations,
        sample: animation.currentTime,
        original: time,
      });
    }
    return result;
  });
}
async function restoreSpin(page: Page) {
  await page.evaluate(async () => {
    const state = window as unknown as AuditWindow;
    for (const saved of state.listSpinSaved ?? []) {
      const { animation } = saved;
      animation.playbackRate = saved.playbackRate;
      if (saved.playState === "running") animation.play();
      else animation.pause();
      await animation.ready;
      const now = document.timeline.currentTime;
      if (typeof now !== "number") throw Error("missing actual document animation time");
      animation.currentTime =
        saved.currentTime +
        (saved.playState === "running" ? (now - saved.at) * saved.playbackRate : 0);
    }
    state.listSpinSaved = [];
  });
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
    return ids.map((id) => {
      const root = document.getElementById(id);
      if (
        !(root instanceof HTMLDivElement) ||
        root.dataset.testid !== id ||
        !root.classList.contains("ant-list")
      )
        throw Error("invalid actual List boundary");
      const sdk = root.dataset.antgoComponent === "list";
      const config = sdk ? JSON.parse(root.dataset.antgoProps ?? "null") : null;
      const paginators: string[] = config?.paginators ?? [];
      const source = (owner: string) => {
        const node = document.getElementById(owner),
          list = document.getElementById(`${owner}-root`);
        if (
          !(node instanceof HTMLTemplateElement) ||
          node.dataset.antgoComponent !== "pagination" ||
          node.dataset.antgoPaginationSource !== owner ||
          !(list instanceof HTMLUListElement) ||
          list.dataset.antgoPaginationRoot !== owner ||
          list.parentElement !== node.parentElement ||
          !root.contains(list)
        )
          throw Error("invalid actual List Pagination source");
        return { node, list };
      };
      const ownedSpin = (node: Element) =>
        node instanceof HTMLDivElement &&
        node.dataset.antgoComponent === "spin" &&
        node.id === `${id}-spin` &&
        node.parentElement === root &&
        node.classList.contains("ant-spin");
      const gridID = (node: Element) => {
        if (!sdk || !config.grid || id !== "list-grid") return false;
        if (
          node instanceof HTMLDivElement &&
          node.id === `${id}-grid` &&
          node.dataset.antgoComponent === "grid" &&
          node.dataset.antgoGridKind === "row" &&
          node.dataset.antgoGridRow === node.id &&
          node.classList.contains("ant-row") &&
          node.closest(".ant-list") === root
        )
          return true;
        const col =
          node instanceof HTMLElement && node.dataset.antgoGridKind === "col"
            ? node
            : node.parentElement;
        const item = col?.firstElementChild,
          column = col?.parentElement;
        return (
          col instanceof HTMLDivElement &&
          col.dataset.antgoComponent === "grid" &&
          col.dataset.antgoGridKind === "col" &&
          col.dataset.antgoGridColumn === col.id &&
          column instanceof HTMLDivElement &&
          column.dataset.antgoListOwner === id &&
          column.dataset.antgoListColumn !== undefined &&
          column.parentElement?.id === `${id}-grid` &&
          col.children.length === 1 &&
          item instanceof HTMLDivElement &&
          item.classList.contains("ant-list-item") &&
          item.dataset.antgoComponent === "element" &&
          item.id === `${col.id}-item` &&
          ["row-0", "row-1", "row-2", "row-3"].some(
            (key) => item.dataset.testid === `list-grid-item-${key}`,
          ) &&
          (node === col || node === item)
        );
      };
      const view = (node: Node): View[] => {
        if (
          node instanceof HTMLTemplateElement &&
          paginators.includes(node.id) &&
          source(node.id).node === node
        )
          return [];
        if (
          node instanceof HTMLTemplateElement &&
          node.parentElement &&
          ownedSpin(node.parentElement) &&
          node.dataset.antgoSpinSource === node.parentElement.id
        )
          return [];
        if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
        const children: View[] = [];
        for (const child of node.childNodes)
          for (const next of view(child)) {
            const previous = children.at(-1);
            if (previous?.kind === Node.TEXT_NODE && next.kind === Node.TEXT_NODE)
              previous.text = String(previous.text) + String(next.text);
            else children.push(next);
          }
        const privateID =
          sdk &&
          (ownedSpin(node) ||
            gridID(node) ||
            paginators.some((owner) => source(owner).list === node));
        const rect = node.getBoundingClientRect();
        return [
          {
            tag: node.tagName,
            namespace: node.namespaceURI,
            classes: [...node.classList]
              .filter((name) => {
                if (!sdk || name !== "antgo-list-container") return true;
                const spin = node.parentElement?.parentElement;
                const ul =
                  node instanceof HTMLUListElement &&
                  node.dataset.antgoListContainer === id &&
                  node.classList.contains("ant-list-container") &&
                  node.parentElement?.classList.contains("ant-spin-container") &&
                  spin &&
                  ownedSpin(spin);
                const row =
                  node instanceof HTMLDivElement &&
                  node.id === `${id}-grid` &&
                  node.dataset.antgoGridKind === "row" &&
                  node.classList.contains("ant-list-container") &&
                  gridID(node);
                if (!ul && !row)
                  throw Error("List private container class is not on its actual UL/Row");
                return false;
              })
              .sort(),
            attrs: [...node.attributes]
              .filter(
                (attribute) =>
                  attribute.name !== "class" &&
                  attribute.name !== "style" &&
                  !attribute.name.startsWith("data-antgo-") &&
                  !(privateID && attribute.name === "id"),
              )
              .map((attribute) => ({
                name: attribute.name,
                namespace: attribute.namespaceURI,
                localName: attribute.localName,
                value: attribute.value,
              }))
              .sort((a, b) => `${a.namespace}:${a.name}`.localeCompare(`${b.namespace}:${b.name}`)),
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
      return view(root)[0] as View;
    });
  }, ids);
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await stable(page, owners[profile]);
  await stable(oracle, owners[profile]);
  const clocks = { actual: await sampleSpin(page), expected: await sampleSpin(oracle) };
  try {
    expect(clocks.actual.map(({ original: _, ...clock }) => clock)).toEqual(
      clocks.expected.map(({ original: _, ...clock }) => clock),
    );
    const [actual, expected] = await Promise.all([
      inspect(page, owners[profile]),
      inspect(oracle, owners[profile]),
    ]);
    await writeFile(
      test.info().outputPath(`list-${label}.json`),
      JSON.stringify({ actual, expected, clocks }, null, 2),
    );
    expect(actual, label).toEqual(expected);
  } finally {
    await restoreSpin(page);
    await restoreSpin(oracle);
  }
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const nativeRaw = await oracle.evaluate(
    () => (window as unknown as AuditWindow).listOracle.events,
  );
  await expect
    .poll(() =>
      run.ledger
        .filter((entry) => entry.path === "/events/list/renderer/change")
        .map((entry) => ({ name: "change", data: entry.envelope.data })),
    )
    .toEqual(nativeRaw);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  await writeFile(
    test.info().outputPath("list-http.json"),
    JSON.stringify({ ledger: run.ledger, nativeRaw }, null, 2),
  );
  for (const entry of run.ledger) {
    expect(entry.failure).toBeUndefined();
    expect(entry.status).toBe(200);
    const body = JSON.parse(entry.body as string);
    expect(body.outcome).toBe("ok");
    for (const name of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(body[name]).toEqual(entry.envelope[name]);
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).listAudit)).toEqual({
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

test("List Item Meta zero false actions extra and vertical Provider match native @smoke", async ({
  page,
}) => {
  const run = await open(page, "content"),
    oracle = await native(page, "content", run);
  await compare(page, oracle, "content", "content-initial");
  for (const side of [page, oracle]) {
    await expect(side.locator("#list-horizontal .ant-list-header")).toHaveText("0");
    await expect(side.locator("#list-vertical-row-1 .ant-list-item-extra")).toHaveCount(0);
    await side.locator("#list-horizontal-row-0-link").click();
    expect(new URL(side.url()).hash).toBe("#list-row-0");
  }
  await healthy(page, oracle, run);
});

test("List real Grid breakpoint columns empty and live Spin match native", async ({ page }) => {
  const run = await open(page, "grid"),
    oracle = await native(page, "grid", run);
  const columns = (side: Page) => side.locator("#list-grid .ant-row > div");
  await expect(columns(page)).toHaveCount(4);
  await expect(columns(oracle)).toHaveCount(4);
  await compare(page, oracle, "grid", "grid-wide");
  await page.setViewportSize({ width: 390, height: 900 });
  await oracle.setViewportSize({ width: 390, height: 900 });
  const env = await environment(page);
  await oracle.evaluate((env) => (window as unknown as AuditWindow).listOracle.place(env), env);
  await expect
    .poll(() =>
      columns(oracle).evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).style.width),
      ),
    )
    .toEqual(["100%", "100%", "100%", "100%"]);
  await expect
    .poll(async () => {
      const sample = (side: Page) =>
        columns(side).evaluateAll((nodes) =>
          nodes.map((node) => ({
            x: node.getBoundingClientRect().x,
            width: getComputedStyle(node).width,
          })),
        );
      const [actual, expected] = await Promise.all([sample(page), sample(oracle)]);
      return JSON.stringify(actual) === JSON.stringify(expected);
    })
    .toBe(true);
  for (const side of [page, oracle]) {
    await expect(side.locator("#list-empty .ant-list-empty-text")).toHaveText("No records");
    await expect(side.locator("#list-loading > .ant-spin")).toHaveAttribute("aria-busy", "true");
    expect(await side.locator("#list-grid .ant-list-item").allTextContents()).toEqual([
      "Record 01",
      "Record 02",
      "Record 03",
      "Record 04",
    ]);
  }
  await compare(page, oracle, "grid", "grid-narrow");
  await healthy(page, oracle, run);
});

test("List Bind Pagination Go Query local indexes preserve header state and clean its Region", async ({
  page,
}) => {
  const run = await open(page, "renderer"),
    oracle = await native(page, "renderer", run);
  await compare(page, oracle, "renderer", "renderer-initial");
  const pager = (side: Page) => side.locator("#list-render > .ant-list-pagination").nth(0);
  for (const side of [page, oracle]) {
    await expect(side.locator("#list-render > .ant-list-pagination")).toHaveCount(2);
    await side.locator("#list-render-draft").evaluate((node) => {
      (window as unknown as AuditWindow).listDraft = node as HTMLInputElement;
    });
    await side.locator("#list-render-draft").fill("List draft edited");
    await pager(side).locator(".ant-pagination-item-2").click();
    await expect(side.locator("#list-render-item-row-3")).toHaveText("Record 04 · index 0");
    await expect(side.locator("#list-render-draft")).toHaveValue("List draft edited");
    expect(
      await side
        .locator("#list-render-draft")
        .evaluate((node) => node === (window as unknown as AuditWindow).listDraft),
    ).toBe(side === oracle);
    await side.locator("#list-render-set").click();
    await expect(side.locator("#list-render-item-row-0")).toHaveText("Record 01 · index 0");
    await expect(side.locator("#list-render-draft")).toHaveValue("List draft edited");
    for (const position of [0, 1])
      await expect(
        side
          .locator("#list-render > .ant-list-pagination")
          .nth(position)
          .locator(".ant-pagination-item-active"),
      ).toHaveText("1");
  }
  const identity = await page.locator("#list-render-draft").evaluate((node) => ({
    id: node.id,
    component: (node as HTMLElement).dataset.antgoComponent,
    key: (node as HTMLElement).dataset.antgoStateKey,
  }));
  const revision = await page.locator("#list-render-render").getAttribute("data-antgo-revision");
  for (const side of [page, oracle]) {
    await side.locator("#list-render-draft").focus();
    await side
      .locator("#list-render-draft")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 5, "backward"));
    // Keep the real header Input focused so its range belongs to the HTTP Region bookmark.
    await pager(side)
      .locator(".ant-pagination-item-3 > a")
      .evaluate((node) => (node as HTMLElement).click());
    await expect(side.locator("#list-render-item-row-6")).toHaveText("Record 07 · index 0");
    await expect(side.locator("#list-render-item-row-7")).toHaveText("Record 08 · index 1");
    await expect(side.locator("#list-render-draft")).toBeFocused();
    await expect(side.locator("#list-render-draft")).toHaveValue("List draft edited");
    expect(
      await side
        .locator("#list-render-draft")
        .evaluate((node) => [
          (node as HTMLInputElement).selectionStart,
          (node as HTMLInputElement).selectionEnd,
          (node as HTMLInputElement).selectionDirection,
        ]),
    ).toEqual([1, 5, "backward"]);
    await side.mouse.move(100, 100);
  }
  await expect(page.locator("#list-render-render")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  expect(
    await page.locator("#list-render-draft").evaluate((node) => ({
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
  ).toEqual(identity);
  expect(identity.key).toBeTruthy();
  await compare(page, oracle, "renderer", "renderer-third-page");
  const queries = run.ledger.filter((entry) => entry.path === "/queries/list/renderer");
  expect(queries.map((entry) => entry.envelope.data)).toEqual([
    { version: "list-audit-v1", current: 2, pageSize: 3 },
    { version: "list-audit-v1", current: 1, pageSize: 3 },
    { version: "list-audit-v1", current: 3, pageSize: 3 },
  ]);
  for (const side of [page, oracle]) {
    await side.locator("#list-render-remove").click();
    await expect(side.locator("#list-render-removed")).toHaveText("Removed");
    await expect(side.locator("#list-render")).toHaveCount(0);
    await expect(side.locator("#list-render-draft")).toHaveCount(0);
  }
  await healthy(page, oracle, run);
});

test("List zero total and page size keep native row and simple pager output after mount", async ({
  page,
}) => {
  const run = await open(page, "zero"),
    oracle = await native(page, "zero", run);
  for (const side of [page, oracle]) {
    const list = side.locator("#list-zero"),
      pager = list.locator(".ant-pagination-simple-pager"),
      input = pager.locator("input");
    await expect(list.locator(".ant-list-item")).toHaveText(["first", "second"]);
    await expect(pager).toHaveAttribute("title", "NaN/-Infinity");
    await expect(input).toHaveValue("NaN");
    await expect(list.locator(".ant-pagination-prev,.ant-pagination-next")).toHaveCount(2);
    await expect(list.locator(".ant-pagination-disabled")).toHaveCount(2);
    await input.fill("3");
    await input.press("Enter");
    await input.blur();
    await expect(input).toHaveValue("-Infinity");
    await expect(pager).toHaveAttribute("title", "NaN/-Infinity");
    await expect(list.locator(".ant-list-item")).toHaveText(["first", "second"]);
    await stable(side, owners.zero);
  }
  expect(run.ledger).toEqual([]);
  await healthy(page, oracle, run);
});

test("List, Pagination, Steps and Timeline follow updated breakpoints through Region refresh", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const run = await open(page, "breakpoints");
  const verify = async (sm: boolean) => {
    for (const id of ["steps", "timeline"]) {
      await expect(page.locator(`#list-screen-${id}`)).toHaveClass(
        sm ? /ant-steps-horizontal/ : /ant-steps-vertical/,
      );
    }
    const pager = page.locator("#list-screen-pagination-root");
    if (sm) await expect(pager).not.toHaveClass(/ant-pagination-mini/);
    else await expect(pager).toHaveClass(/ant-pagination-mini/);
    const first = page.locator("#list-screen-grid .ant-row > div").first();
    await expect(first).toHaveCSS("max-width", sm ? "50%" : "100%");
  };
  await verify(false);
  await page.locator("#list-screen-theme").click();
  await expect(page.locator("#list-screen-grid")).toHaveClass(/list-new-breakpoints/);
  await verify(true);
  await page.locator("#list-screen-refresh").click();
  await expect(page.locator("#list-breakpoints-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  await verify(true);
  await page.evaluate(async () => {
    const url = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    const region = document.getElementById("list-breakpoints-region");
    if (!url || !region) throw Error("missing breakpoint audit");
    const runtime = await import(url);
    runtime.destroy(region);
    await runtime.mount(region);
  });
  await verify(true);
  await page.setViewportSize({ width: 490, height: 900 });
  await verify(false);
  expect(run.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).listAudit)).toEqual({
    errors: [],
    csp: [],
  });
});
