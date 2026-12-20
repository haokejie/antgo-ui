import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { readComputed } from "../../internal/browser/shared/computed";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent, watchDOMWrites } from "./component-interaction";
import { treeNativeFactory } from "./fixtures/tree-native";

type Profile = "interaction" | "check" | "model" | "virtual";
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
  treeAudit: {
    errors: string[];
    csp: string[];
  };
  treeNodes: Record<string, Element>;
  treeOracle: {
    events: Entry[];
    finish(success: boolean): void;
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
type Run = {
  errors: string[];
  ledger: HTTPEntry[];
  oracle?: Page;
  nativeErrors: string[];
  owners: string[];
};
const runs = new WeakMap<Page, Run>();
const roots: Record<Profile, string[]> = {
  interaction: ["tree-interaction", "tree-controlled"],
  check: ["tree-conduct", "tree-strict"],
  model: ["tree-model"],
  virtual: ["tree-virtual"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/tree", "1.5.3"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: treeNativeFactory,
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
      ? await run.oracle.evaluate(() => (window as unknown as AuditWindow).treeOracle.events)
      : null;
  await writeFile(
    test.info().outputPath("tree-http-final.json"),
    JSON.stringify(
      { ledger: run.ledger, expected, errors: run.errors, nativeErrors: run.nativeErrors },
      null,
      2,
    ),
  );
  await run.oracle?.close();
});
async function open(page: Page, profile: Profile) {
  const run: Run = { errors: [], ledger: [], nativeErrors: [], owners: [] };
  runs.set(page, run);
  const relevant = (url: string) => /^\/(events|actions)\/tree\//.test(new URL(url).pathname);
  page.on("pageerror", (error) => run.errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, run.errors));
  page.on("request", (request) => {
    if (request.method() !== "POST" || !relevant(request.url())) return;
    const pathname = new URL(request.url()).pathname,
      callback = pathname.startsWith(`/events/tree/${profile}/`);
    run.ledger.push({
      path: pathname,
      name: callback ? pathname.slice(`/events/tree/${profile}/`.length) : pathname,
      callback,
      envelope: request.postDataJSON(),
      finished: false,
    });
  });
  const entry = (request: { postDataJSON(): unknown }) => {
    const raw = request.postDataJSON() as { request: string },
      found = run.ledger.find((item) => item.envelope.request === raw.request);
    if (!found) throw Error("missing Tree HTTP request");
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
    (window as unknown as AuditWindow).treeAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const detail = (event as CustomEvent).detail;
      audit.errors.push(String(detail?.error?.stack ?? detail?.stack ?? detail));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(`/components/tree?audit=tree&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return run;
}
async function native(page: Page, profile: Profile, run: Run) {
  const environment = await page.locator("#tree-audit-host").evaluate((host): Environment => {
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
        "position",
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
        "position",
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
  if (!viewport) throw Error("Tree viewport is required");
  await oracle.setViewportSize(viewport);
  oracle.on("pageerror", (error) => run.nativeErrors.push(error.stack ?? error.message));
  oracle.on("console", (message) => recordConsoleError(message, run.nativeErrors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, environment }) =>
      (window as unknown as AuditWindow).treeOracle.mount(profile, environment),
    { profile, environment },
  );
  for (const side of [page, oracle])
    await side.evaluate((ids) => {
      for (const id of ids) {
        const role = document.querySelector(`[role="tree"][data-audit-tree="${id}"]`);
        if (
          !(role instanceof HTMLDivElement) ||
          role.getAttribute("role") !== "tree" ||
          !role.closest(".ant-tree")
        )
          throw Error("missing declared actual Tree event owner");
      }
    }, roots[profile]);
  expect(
    await oracle
      .locator("#holder")
      .evaluate(
        (holder, ids) =>
          ids.every((id) =>
            holder.contains(document.querySelector(`[role="tree"][data-audit-tree="${id}"]`)),
          ),
        roots[profile],
      ),
  ).toBe(true);
  run.owners = [...roots[profile]];
  return oracle;
}

const roleTree = (page: Page, id: string) => page.locator(`[role="tree"][data-audit-tree="${id}"]`);
const row = (page: Page, id: string, key: string) =>
  roleTree(page, id).locator(`[role="treeitem"][data-audit-key="${key}"]`);
const title = (page: Page, id: string, key: string) =>
  row(page, id, key).locator(".ant-tree-node-content-wrapper");
async function stable(page: Page, ids: string[]) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  for (const id of ids)
    await expect(roleTree(page, id).locator('[class*="ant-motion-collapse-"]')).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        (ids) =>
          ids
            .flatMap((id) => {
              const root = document
                .querySelector(`[role="tree"][data-audit-tree="${id}"]`)
                ?.closest(".ant-tree");
              if (!root) throw Error("missing actual Tree root");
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
      const list = document.querySelector(`[role="tree"][data-audit-tree="${id}"]`),
        boundary = list?.closest<HTMLElement>(".ant-tree");
      if (!(list instanceof HTMLDivElement) || list.getAttribute("role") !== "tree" || !boundary)
        throw Error("invalid actual Tree boundary");
      const sdk =
          boundary.dataset.antgoComponent === "tree" &&
          boundary.id === `${id}-root` &&
          list.id === id &&
          list.parentElement === boundary &&
          (list as HTMLElement).dataset.antgoTreeOwner === boundary.id &&
          boundary.dataset.antgoTreeList === id,
        rowIDs = new Map<string, string>(),
        keys = new Set(["root", "a", "b", "c", "note", "other", "disabled", "checkbox-disabled"]);
      for (const node of list.querySelectorAll<HTMLElement>('[role="treeitem"][data-audit-key]')) {
        const key = node.dataset.auditKey;
        if (
          !key ||
          !keys.has(key) ||
          node.closest('[role="tree"]') !== list ||
          !node.id ||
          rowIDs.has(node.id)
        )
          throw Error("invalid declared Tree row identity");
        rowIDs.set(node.id, `${id}:node:${key}`);
      }
      const view = (node: Node): View[] => {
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
                  // rc-tree forwards only data/aria props; its native list has no caller id.
                  !(sdk && (node === boundary || node === list) && attribute.name === "id"),
              )
              .map((attribute) => {
                let value = attribute.value;
                if (attribute.name === "id" && rowIDs.has(value))
                  value = rowIDs.get(value) as string;
                if (node === list && attribute.name === "aria-activedescendant") {
                  if (!rowIDs.has(value))
                    throw Error("Tree active descendant is not a declared actual row");
                  value = rowIDs.get(value) as string;
                }
                if (
                  node.getAttribute("role") === "checkbox" &&
                  attribute.name === "aria-labelledby"
                ) {
                  const row = node.closest('[role="treeitem"]');
                  if (
                    row &&
                    row.closest('[role="tree"]') === list &&
                    row.id === value &&
                    rowIDs.has(value)
                  )
                    value = rowIDs.get(value) as string;
                }
                return {
                  name: attribute.name,
                  namespace: attribute.namespaceURI,
                  localName: attribute.localName,
                  value,
                };
              })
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
    test.info().outputPath(`tree-${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  expect(actual, label).toEqual(expected);
}
async function state(page: Page, id: string) {
  return roleTree(page, id).evaluate((list) => {
    const active = list.getAttribute("aria-activedescendant"),
      node = active ? document.getElementById(active) : null;
    if (node && !list.contains(node)) throw Error("Tree active descendant escaped its owner");
    return {
      active: node?.getAttribute("data-audit-key") ?? null,
      focused: document.activeElement === list,
      rows: [...list.querySelectorAll<HTMLElement>('[role="treeitem"][data-audit-key]')].map(
        (row) => ({
          key: row.dataset.auditKey,
          expanded: row.getAttribute("aria-expanded"),
          selected: row.getAttribute("aria-selected"),
          checked: row.getAttribute("aria-checked"),
          classes: [...row.classList].sort(),
        }),
      ),
    };
  });
}
async function realClick(page: Page, locator: ReturnType<Page["locator"]>) {
  const rect = await locator.boundingBox();
  if (!rect) throw Error("missing actual pointer target");
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}
function scalar(raw: unknown): unknown {
  return raw === undefined ? null : (readComputed(raw) ?? null);
}
function domEvent(raw: Record<string, unknown>) {
  const properties = raw.properties as Record<string, unknown>,
    out: Record<string, unknown> = {
      type: raw.type,
      targetID: raw.targetID,
      currentTargetID: raw.currentTargetID,
      relatedTargetID: raw.relatedTargetID,
    };
  for (const name of [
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
    out[name] = scalar(properties[name]);
  return out;
}
function dataNode(raw: Record<string, unknown>) {
  return { ...raw, data: readComputed(raw.data) };
}
function callback(entry: HTTPEntry): Entry {
  const raw = entry.envelope.data as Record<string, unknown>;
  if (entry.name.endsWith("/key")) return { name: entry.name, data: domEvent(raw) };
  if (entry.name.endsWith("/click"))
    return {
      name: entry.name,
      data: {
        ...raw,
        event: domEvent(raw.event as Record<string, unknown>),
        node: dataNode(raw.node as Record<string, unknown>),
      },
    };
  const info = raw.info as Record<string, unknown>,
    out: Record<string, unknown> = {
      ...info,
      node: dataNode(info.node as Record<string, unknown>),
    };
  if (Object.hasOwn(info, "nativeEvent"))
    out.nativeEvent = domEvent(info.nativeEvent as Record<string, unknown>);
  for (const name of ["selectedNodes", "checkedNodes"])
    if (Object.hasOwn(info, name))
      out[name] = (info[name] as Record<string, unknown>[]).map(dataNode);
  if (Object.hasOwn(info, "checkedNodesPositions"))
    out.checkedNodesPositions = (
      info.checkedNodesPositions as { node: Record<string, unknown>; pos: string }[]
    ).map((position) => ({ node: dataNode(position.node), pos: position.pos }));
  return {
    name: entry.name,
    data: {
      ...raw,
      ...(entry.name.endsWith("/check") ? { value: readComputed(raw.value) } : {}),
      info: out,
    },
  };
}
async function healthy(page: Page, oracle: Page, run: Run) {
  const rawExpected = await oracle.evaluate(
      () => (window as unknown as AuditWindow).treeOracle.events,
    ),
    expected = structuredClone(rawExpected);
  for (const item of expected) {
    if (item.name.endsWith("/key")) {
      const id = item.name.slice(0, item.name.lastIndexOf("/")),
        data = item.data as { type: string; targetID: string; currentTargetID: string };
      expect(run.owners).toContain(id);
      expect(data.type).toBe("keydown");
      expect(data.targetID).toBe("");
      expect(data.currentTargetID).toBe("");
      expect(
        await roleTree(page, id).evaluate((list, id) => {
          const root = list.parentElement;
          return (
            list.id === id &&
            root?.id === `${id}-root` &&
            root.dataset.antgoComponent === "tree" &&
            root.dataset.antgoTreeList === id &&
            (list as HTMLElement).dataset.antgoTreeOwner === root.id
          );
        }, id),
      ).toBe(true);
      expect(await roleTree(oracle, id).getAttribute("id")).toBeNull();
      // Both real key targets are the declared tree DIV; only the SDK publishes its Ref ID.
      data.targetID = id;
      data.currentTargetID = id;
      continue;
    }
    if (
      !item.name.endsWith("/select") &&
      !item.name.endsWith("/expand") &&
      !item.name.endsWith("/check")
    )
      continue;
    const data = item.data as { info: { nativeEvent?: Record<string, unknown> } },
      native = data.info.nativeEvent;
    if (native) {
      expect(native.currentTargetID).toBe("holder");
      const id = item.name.slice(0, item.name.lastIndexOf("/"));
      expect(run.owners).toContain(id);
      const count = await roleTree(page, id).count();
      expect(count).toBeLessThanOrEqual(1);
      expect(await roleTree(oracle, id).count()).toBe(count);
      // Native delegates at its React holder; Go delegates at this actual role=tree.
      native.currentTargetID = id;
    }
  }
  await expect
    .poll(() => run.ledger.filter((entry) => entry.callback).map(callback))
    .toEqual(expected);
  await expect
    .poll(() => run.ledger.every((entry) => entry.finished && entry.body !== undefined))
    .toBe(true);
  await writeFile(
    test.info().outputPath("tree-http.json"),
    JSON.stringify({ ledger: run.ledger, nativeRaw: rawExpected, expected }, null, 2),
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
  expect(await page.evaluate(() => (window as unknown as AuditWindow).treeAudit)).toEqual({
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

test("Tree RTL real expand selection layered keyboard and disabled nodes match native @smoke", async ({
  page,
}) => {
  const run = await open(page, "interaction"),
    oracle = await native(page, "interaction", run);
  await compare(page, oracle, "interaction", "interaction-initial");
  for (const side of [page, oracle]) {
    await row(side, "tree-interaction", "root").locator(".ant-tree-switcher").click();
    await expect(row(side, "tree-interaction", "a")).toBeVisible();
    await stable(side, roots.interaction);
    await title(side, "tree-interaction", "a").click();
    await expect(row(side, "tree-interaction", "a")).toHaveAttribute("aria-selected", "true");
    await realClick(side, title(side, "tree-interaction", "disabled"));
    await expect(row(side, "tree-interaction", "a")).toHaveAttribute("aria-selected", "true");
    await roleTree(side, "tree-interaction").focus();
    for (const key of [
      "Home",
      "ArrowRight",
      "ArrowDown",
      "Space",
      "ArrowLeft",
      "ArrowLeft",
      "ArrowRight",
    ]) {
      await roleTree(side, "tree-interaction").press(key);
      await stable(side, ["tree-interaction"]);
    }
    await title(side, "tree-controlled", "b").click();
    await expect(row(side, "tree-controlled", "a")).toHaveAttribute("aria-selected", "true");
    await expect(row(side, "tree-controlled", "b")).toHaveAttribute("aria-selected", "false");
    await side.mouse.move(100, 100);
  }
  expect(await state(page, "tree-interaction")).toEqual(await state(oracle, "tree-interaction"));
  await compare(page, oracle, "interaction", "interaction-final");
  await healthy(page, oracle, run);
});

test("Tree checked half checked strict shape and disabled checkbox match native", async ({
  page,
}) => {
  const run = await open(page, "check"),
    oracle = await native(page, "check", run);
  await compare(page, oracle, "check", "check-initial");
  for (const side of [page, oracle]) {
    await expect(row(side, "tree-conduct", "root")).toHaveAttribute("aria-checked", "mixed");
    await row(side, "tree-conduct", "b").locator(".ant-tree-checkbox").click();
    await expect(row(side, "tree-conduct", "root")).toHaveAttribute("aria-checked", "true");
    await row(side, "tree-conduct", "a").locator(".ant-tree-checkbox").click();
    await expect(row(side, "tree-conduct", "root")).toHaveAttribute("aria-checked", "mixed");
    await realClick(
      side,
      row(side, "tree-conduct", "checkbox-disabled").locator(".ant-tree-checkbox"),
    );
    await row(side, "tree-strict", "root").locator(".ant-tree-checkbox").click();
    await expect(row(side, "tree-strict", "a")).toHaveAttribute("aria-checked", "true");
    await expect(row(side, "tree-strict", "b")).toHaveAttribute("aria-checked", "false");
    await roleTree(side, "tree-conduct").focus();
    for (const key of ["Home", "ArrowDown", "Space"])
      await roleTree(side, "tree-conduct").press(key);
    await side.mouse.move(100, 100);
  }
  expect(await state(page, "tree-conduct")).toEqual(await state(oracle, "tree-conduct"));
  await compare(page, oracle, "check", "check-final");
  await healthy(page, oracle, run);
});

test("Tree Provider bound keys Region title draft focus and Ref retain real owners", async ({
  page,
}) => {
  const run = await open(page, "model"),
    oracle = await native(page, "model", run);
  await compare(page, oracle, "model", "model-initial");
  for (const side of [page, oracle]) {
    await side.evaluate(() => {
      (window as unknown as AuditWindow).treeNodes = {
        role: document.querySelector('[role="tree"][data-audit-tree="tree-model"]') as Element,
        title: document.getElementById("tree-title-input") as Element,
      };
    });
    await title(side, "tree-model", "b").click();
    await expect(row(side, "tree-model", "b")).toHaveAttribute("aria-selected", "true");
    expect(
      await side.evaluate(
        () =>
          document.querySelector('[role="tree"][data-audit-tree="tree-model"]') ===
          (window as unknown as AuditWindow).treeNodes.role,
      ),
    ).toBe(true);
    await expect(side.locator("#tree-title-input")).toHaveCount(1);
    await side.locator("#tree-title-input").fill("edited title");
    await side
      .locator("#tree-title-input")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 5, "backward"));
  }
  const before = await roleTree(page, "tree-model").evaluate((node) => {
      const root = node.closest<HTMLElement>('[data-antgo-component="tree"]');
      if (!root) throw Error("missing Tree controller owner");
      return {
        role: node.id,
        component: root.dataset.antgoComponent,
        key: root.dataset.antgoStateKey,
      };
    }),
    revision = await page.locator("#tree-audit-region").getAttribute("data-antgo-revision");
  // Business refresh keeps the title Input focused so its selection is part of the Region bookmark.
  for (const side of [page, oracle])
    await side.locator("#tree-refresh").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#tree-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  for (const side of [page, oracle]) {
    await expect(side.locator("#tree-title-input")).toBeFocused();
    await expect(side.locator("#tree-title-input")).toHaveValue("edited title");
    await expect(row(side, "tree-model", "b")).toHaveAttribute("aria-selected", "true");
  }
  expect(
    await roleTree(page, "tree-model").evaluate((node) => {
      const root = node.closest<HTMLElement>('[data-antgo-component="tree"]');
      if (!root) throw Error("missing refreshed Tree owner");
      return {
        role: node.id,
        component: root.dataset.antgoComponent,
        key: root.dataset.antgoStateKey,
      };
    }),
  ).toEqual(before);
  expect(before.key).toBeTruthy();
  expect(
    await page.evaluate(
      () =>
        document.querySelector('[role="tree"][data-audit-tree="tree-model"]') ===
        (window as unknown as AuditWindow).treeNodes.role,
    ),
  ).toBe(false);
  expect(
    await oracle.evaluate(
      () =>
        document.querySelector('[role="tree"][data-audit-tree="tree-model"]') ===
        (window as unknown as AuditWindow).treeNodes.role,
    ),
  ).toBe(true);
  const selection = (side: Page) =>
    side.locator("#tree-title-input").evaluate((node) => {
      const input = node as HTMLInputElement;
      return {
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      };
    });
  expect(await selection(page)).toEqual({ start: 1, end: 5, direction: "backward" });
  expect(await selection(page)).toEqual(await selection(oracle));
  await compare(page, oracle, "model", "model-refreshed");
  for (const side of [page, oracle]) {
    await side.locator("#tree-focus").click();
    await expect(roleTree(side, "tree-model")).toBeFocused();
    await side.locator("#tree-blur").click();
    await expect(roleTree(side, "tree-model")).not.toBeFocused();
    await side.locator("#tree-remove").click();
    await expect(side.locator("#tree-removed")).toHaveText("Removed");
    await expect(roleTree(side, "tree-model")).toHaveCount(0);
    await expect(side.locator("#tree-title-input")).toHaveCount(0);
    await side.locator("#tree-set").click();
    await expect(roleTree(side, "tree-model")).toHaveCount(0);
  }
  await healthy(page, oracle, run);
});

const virtualTree = "tree-virtual";
const branch = (page: Page, key: string) => row(page, virtualTree, key);
const expandBranch = (page: Page, key: string) =>
  branch(page, key).locator(".ant-tree-switcher").click();

function virtualCallback(entry: HTTPEntry): Entry {
  const name = entry.name;
  if (name.endsWith("/scroll"))
    return { name, data: { type: (entry.envelope.data as { type: string }).type } };
  const data = entry.envelope.data as {
    node: { key: string };
    key: string;
    keys: string[];
    event: { type: string };
    info: { event: string; node: { key: string }; expanded: boolean };
    dragNode: { key: string };
    dragNodesKeys: string[];
    dropPosition: number;
    dropToGap: boolean;
  };
  if (name.endsWith("/expand"))
    return {
      name,
      data: { keys: data.keys, expanded: data.info.expanded, node: data.info.node.key },
    };
  if (name.endsWith("/load")) return { name, data: { node: data.key } };
  if (name.endsWith("/loaded"))
    return { name, data: { node: data.info.node.key, event: data.info.event, keys: data.keys } };
  const drag = { event: data.event.type, node: data.node.key };
  if (name.endsWith("/drop"))
    return {
      name,
      data: {
        ...drag,
        dragNode: data.dragNode.key,
        dragNodesKeys: data.dragNodesKeys,
        dropPosition: data.dropPosition,
        dropToGap: data.dropToGap,
      },
    };
  if (name.endsWith("/drag-start") || name.endsWith("/drag-end")) return { name, data: drag };
  throw Error(`Unexpected Tree callback ${name}`);
}

async function compareVirtual(page: Page, oracle: Page, run: Run, failedRequest?: string) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).treeOracle.events,
  );
  await expect.poll(() => run.ledger.map(virtualCallback)).toEqual(expected);
  await expect
    .poll(() => run.ledger.every((item) => item.finished && item.body !== undefined))
    .toBe(true);
  for (const item of run.ledger) {
    expect(item.failure).toBeUndefined();
    expect(item.status).toBe(200);
    const body = JSON.parse(item.body as string);
    expect(body.outcome).toBe(item.envelope.request === failedRequest ? "error" : "ok");
    if (item.envelope.request === failedRequest) expect(body.error).toBe("Rejected tree load");
    for (const key of ["request", "sequence", "scope", "region", "revision", "protocol", "build"])
      expect(body[key]).toEqual(item.envelope[key]);
  }
  expect(run.errors).toEqual([]);
  expect(run.nativeErrors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).treeAudit)).toEqual({
    errors: [],
    csp: [],
  });
  await expect(page.locator("[style]")).toHaveCount(0);
}

test("Tree virtual rows accept consecutive real drops after wheel scrolling and expansion", async ({
  page,
}) => {
  const run = await open(page, "virtual"),
    oracle = await native(page, "virtual", run);
  const observed: string[][] = [];
  for (const side of [page, oracle]) {
    const root = roleTree(side, virtualTree);
    const items = root.locator('[role="treeitem"][data-audit-key]');
    await root.scrollIntoViewIfNeeded();
    await branch(side, "row-00").hover();
    await side.mouse.wheel(0, 650);
    await expect(branch(side, "row-00")).toHaveCount(0);
    const visible = await items.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-audit-key") as string),
    );
    expect(visible.length).toBeGreaterThan(4);
    expect(visible.length).toBeLessThan(16);
    observed.push(visible);
    await side.mouse.wheel(0, -850);
    await expect(branch(side, "group")).toBeVisible();
    await expandBranch(side, "group");
    await expect(branch(side, "nested")).toBeVisible();
    await stable(side, [virtualTree]);
    for (const [from, to] of [
      ["row-00", "row-02"],
      ["row-02", "row-01"],
    ]) {
      await title(side, virtualTree, from).dragTo(title(side, virtualTree, to));
      await expect(root.locator(".dragging,.ant-tree-drop-indicator")).toHaveCount(0);
    }
  }
  expect(observed[0]).toEqual(observed[1]);
  await compareVirtual(page, oracle, run);
  expect(run.ledger.filter((item) => item.name.endsWith("/scroll"))).toHaveLength(2);
  expect(run.ledger.filter((item) => item.name.endsWith("/drop"))).toHaveLength(2);
});

test("Tree virtual loading collapses a failed branch, retries once and survives animated toggles", async ({
  page,
}) => {
  const run = await open(page, "virtual"),
    oracle = await native(page, "virtual", run);
  const loadURL = "**/events/tree/virtual/tree-virtual/load";
  let failedRequest: string | undefined;
  for (const success of [false, true]) {
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      loadURL,
      async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        expect(body.outcome).toBe("ok");
        await wait;
        if (!success) {
          failedRequest = body.request;
          Object.assign(body, {
            outcome: "error",
            error: "Rejected tree load",
            operations: [],
            fragments: [],
            resources: [],
          });
        }
        await route.fulfill({ response, json: body });
      },
      { times: 1 },
    );
    try {
      for (const side of [page, oracle]) {
        await expandBranch(side, "lazy");
        await expect(branch(side, "lazy")).toHaveClass(/-treenode-loading/);
        const transition = roleTree(side, virtualTree).locator(".ant-tree-treenode-motion");
        await expect(transition).toHaveCount(1);
        await expect(transition.locator('[role="treeitem"]')).toHaveCount(0);
        const group = branch(side, "group");
        await group.locator(".ant-tree-switcher").dispatchEvent("click");
        await expect(transition).toHaveCount(0);
        await expect(group).toHaveAttribute("aria-expanded", String(success));
        await expandBranch(side, "group");
        await expect(group).toHaveAttribute("aria-expanded", String(!success));
      }
    } finally {
      release();
    }
    await oracle.evaluate(
      (ok) => (window as unknown as AuditWindow).treeOracle.finish(ok),
      success,
    );
    for (const side of [page, oracle]) {
      await expect(branch(side, "lazy")).not.toHaveClass(/-treenode-loading/);
      await expect(branch(side, "lazy")).toHaveAttribute("aria-expanded", String(success));
      await stable(side, [virtualTree]);
      await expect(roleTree(side, virtualTree).locator(".ant-tree-treenode-motion")).toHaveCount(0);
      await expect(branch(side, "loaded")).toHaveCount(success ? 1 : 0);
      await expect(branch(side, "nested")).toHaveCount(success ? 0 : 1);
    }
    await expect(page.locator("#tree-virtual-region")).toHaveAttribute(
      "data-antgo-revision",
      success ? "2" : "1",
    );
  }
  expect(failedRequest).toBeTruthy();
  for (const side of [page, oracle]) {
    await expandBranch(side, "lazy");
    await stable(side, [virtualTree]);
    await expect(branch(side, "loaded")).toHaveCount(0);
    await expandBranch(side, "lazy");
    await expect(branch(side, "loaded")).toBeVisible();
    await stable(side, [virtualTree]);
  }
  await compareVirtual(page, oracle, run, failedRequest);
  expect(run.ledger.filter((item) => item.name.endsWith("/load"))).toHaveLength(2);
  expect(run.ledger.filter((item) => item.name.endsWith("/loaded"))).toHaveLength(1);
});

test("ordinary Tree stays idle past the virtual scrollbar deadline", async ({ page }) => {
  await page.clock.install();
  const healthy = await openComponent(page, "/components/tree?example=tree-demo-basic");
  const sample = page.locator("#tree-demo-basic .demo-stage");
  await expect(sample.locator(".ant-tree").first()).toBeVisible();
  await expect(sample.locator("[data-antgo-tree-scrollbar]")).toHaveCount(0);
  const writes = await watchDOMWrites(sample);
  await page.clock.fastForward(3100);
  expect(await writes()).toBe(0);
  await healthy();
});

test("Showcase Tree expands matching branches as the search changes", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tree?example=tree-demo-search");
  const sample = page.locator("#tree-demo-search .demo-stage");
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const search = sample.getByPlaceholder("Search");
  for (const term of ["0-1-0-2", "0-0-1-1"]) {
    await search.fill(term);
    await expect(sample.locator("mark").filter({ hasText: term })).toBeVisible();
  }
  await search.clear();
  await expect(sample.locator(".ant-tree-title")).toHaveText(["0-0", "0-1", "0-2"]);
  expect(posts).toEqual([]);
  await healthy();
});

test("Showcase Tree scrolls to a leaf under collapsed ancestors", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tree?example=tree-demo-scroll-to");
  const sample = page.locator("#tree-demo-scroll-to .demo-stage");
  const target = sample.getByText("0-1-1-1-1", { exact: true });
  await expect(target).toBeHidden();
  await sample.getByRole("button", { name: "scrollTo: 0-1-1-1-1" }).click();
  await expect(target).toBeInViewport();
  await healthy();
});

test("Showcase Tree toggles icons and connector lines in place", async ({ page }) => {
  const healthy = await openComponent(page, "/components/tree?example=tree-demo-line");
  const stage = page.locator(".demo-stage");
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  const tree = stage.locator("[data-antgo-component=tree]");
  const root = await tree.elementHandle();
  await expect(tree).toHaveClass(/ant-tree-show-line/);
  await stage.getByRole("switch").first().click();
  await expect(tree).not.toHaveClass(/ant-tree-show-line/);
  await stage.getByRole("switch").last().click();
  await expect(
    tree.locator(".ant-tree-iconEle").first().locator('svg[data-icon="carry-out"]'),
  ).toHaveCount(1);
  await stage.getByRole("switch").first().click();
  await stage.getByText("Custom icon").click();
  await expect(tree.locator('svg[data-icon="check"]').first()).toBeVisible();
  await stage.getByText("False").click();
  await expect(tree.locator(".ant-tree-switcher-leaf-line").first()).toBeVisible();
  await stage.getByText("True").click();
  await expect(tree.locator(".ant-tree-switcher-line-icon").first()).toBeVisible();
  expect(await root?.evaluate((n) => n.isConnected)).toBe(true);
  expect(posts).toEqual([]);
  await healthy();
});
