import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Host = {
  width: number;
  lang: string;
  css: Record<string, string>;
  origin: { x: number; y: number };
};
type Profile = {
  kind: "ordered" | "reset" | "portal" | "gap";
  id: string;
  prefix?: string;
  cell?: string;
  span?: number;
  text?: string;
  input?: boolean;
  outer?: "first" | "last";
  colId?: string;
  gapString?: boolean;
};
type NativeWindow = Window & { gridOrdered82: (profile: Profile, host: Host) => void };
const orderedText = "清除单侧间距与 flex-grow，保留其它计算声明";
const environmentCSS =
  ".demo-grid-reset-probe{width:40px;padding:10px;border:2px solid}.demo-grid-reset-probe::before,.demo-grid-reset-probe::after{content:'';display:block;width:10px;padding:2px;border:1px solid}";
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("react/package.json").version).toBe("19.2.5");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {createPortal,flushSync} from 'react-dom';import {Row,Col,Button,Input,Checkbox,ConfigProvider} from 'antd';
const h=React.createElement,nodes=new Map();let root,portal;
const camel=style=>Object.fromEntries(Object.entries(style).map(([k,v])=>[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),v]));
const settings={componentSize:'middle',theme:{hashed:false,cssVar:{prefix:'ant',key:'grid-ordered82'}}};
globalThis.gridOrdered82=(p,env)=>{document.documentElement.lang=env.lang;if(!root){const holder=document.createElement('div');document.body.replaceChildren(holder);root=createRoot(holder);}const style={...camel(env.css),width:env.width+'px'};Object.assign(style,{position:'absolute',left:env.origin.x+'px',top:env.origin.y+'px'});let node;
if(p.kind==='ordered'){const inner=h(Row,{id:p.id,gutter:{xs:8,md:24},wrap:false,style:{marginInlineStart:''}},h(Col,{id:p.colId??p.id+'-col',flex:2,style:{paddingInlineStart:'',flexGrow:''}},p.input?h(Input,{defaultValue:p.text??'保留草稿'}):p.text??${JSON.stringify(orderedText)}));node=h('div',{id:'native-env',style},p.outer?h(Row,{gutter:p.outer==='first'?{xs:8,md:40}:12,wrap:p.outer==='first'?false:undefined},h('div',{style:{display:'contents'}},inner)):inner)}
if(p.kind==='gap'){node=h('div',{id:'native-env',style},h(Row,{id:p.id,gutter:[0,12],style:p.gapString?{rowGap:'12px',gap:'3px'}:{gap:'3px'}},h(Col,{id:'grid-gap-a',span:24},'A'),h(Col,{id:'grid-gap-b',span:24},'B')))}
if(p.kind==='reset'){const prefix=p.prefix,items=[h('div',{key:'plain',id:p.id+'-plain',className:'plain demo-grid-reset-probe'},'普通内容'),h('div',{key:'prefix',id:p.id+'-prefixed',className:prefix+'-child demo-grid-reset-probe'},'前缀内容'),h('div',{key:'space',id:p.id+'-prefixed-space',className:'other '+prefix+'-child demo-grid-reset-probe'},'第二个 class')];if(prefix!=='probe-col')items.push(h(Button,{key:'button',id:p.id+'-button'},'Button'),h(Input,{key:'input',id:p.id+'-input',defaultValue:'Input'}),h(Checkbox,{key:'checkbox',id:p.id+'-checkbox'},'Checkbox'));node=h('div',{id:'native-env',style},h(prefix==='probe-col'?Col:Row,{id:p.id,prefixCls:prefix},items))}
if(p.kind==='portal'){portal??=document.createElement('div');const content=createPortal(h('div',{id:'native-env',style},h(Col,{id:p.id,span:p.span??12},h(Input,{defaultValue:'portal draft'}))),portal),source=p.cell==='a'?h(Row,{key:'source',gutter:16},content):content;node=h(React.Fragment,null,source,h(Row,{key:'physical',gutter:40},h('div',{ref:el=>{if(el&&!el.contains(portal))el.append(portal)}})))}
flushSync(()=>root.render(h(ConfigProvider,settings,node)));const live=document.getElementById(p.id);if(!live||(nodes.has(p.id)&&nodes.get(p.id)!==live))throw Error('native Grid root identity changed');nodes.set(p.id,live)};`,
    },
    bundle: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing pinned Grid oracle bundle");
    return code;
  });
  return bundle;
}
function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  return errors;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}
async function open(page: Page, resetAudit = false) {
  const errors = health(page);
  const response = await page.goto(
    `/components/grid?csp=strict&fixtures=1${resetAudit ? "&audit=reset" : ""}`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle(/Grid/);
  await expect(page.getByRole("heading", { name: "Grid 栅格", exact: true })).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await settle(page);
  return errors;
}
async function host(page: Page, id: string): Promise<Host> {
  return page.locator(`#${id}`).evaluate((node) => {
    // Region is transparent to layout. Capture the real host environment,
    // never a zero-sized display:contents box or an expected component value.
    let parent = node.parentElement;
    while (parent && getComputedStyle(parent).display === "contents") parent = parent.parentElement;
    if (!parent) throw Error("missing Grid host");
    const css = getComputedStyle(parent);
    const names = [
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "font-stretch",
      "font-variant",
      "line-height",
      "text-align",
      "text-indent",
      "text-transform",
      "text-rendering",
      "letter-spacing",
      "word-spacing",
      "white-space",
      "list-style-type",
      "list-style-position",
      "list-style-image",
      "user-select",
      "visibility",
      "writing-mode",
      "color",
      "direction",
      "box-sizing",
      "display",
      "gap",
      "padding-top",
      "padding-right",
      "padding-bottom",
      "padding-left",
      "border-top-width",
      "border-right-width",
      "border-bottom-width",
      "border-left-width",
      "border-style",
      "align-items",
      "justify-content",
      "min-width",
    ];
    // Firefox derives fractional widths from float32 edges. Use the same
    // physical origin in both documents to keep exact geometry comparisons.
    const { x, y, width } = parent.getBoundingClientRect();
    return {
      width,
      origin: { x, y },
      lang: document.documentElement.lang,
      css: Object.fromEntries(names.map((name) => [name, css.getPropertyValue(name)])),
    };
  });
}
const nativeHealth = new WeakMap<Page, string[]>();
async function native(page: Page, profile: Profile, environment: Host) {
  let errors = nativeHealth.get(page);
  if (!errors) {
    errors = health(page);
    nativeHealth.set(page, errors);
    await page.setContent(
      `<!doctype html><html lang="${environment.lang}"><head><style>body{margin:0}${environmentCSS}</style></head><body></body></html>`,
    );
    await page.addScriptTag({ content: await nativeBundle() });
  }
  await page.evaluate(
    ({ profile, environment }) =>
      (window as unknown as NativeWindow).gridOrdered82(profile, environment),
    { profile, environment },
  );
  await settle(page);
  return errors;
}
async function popupSettled(page: Page, col: string) {
  await expect
    .poll(() =>
      page
        .locator(`#${col}`)
        .evaluate((node) =>
          node.closest("[data-antgo-tooltip-motion]")?.getAttribute("data-antgo-tooltip-motion"),
        ),
    )
    .toBe("");
  await settle(page);
}
async function nativeSSR(page: Page, id: string, environment: Host) {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  const { createElement: h } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs");
  const { Row, Col, ConfigProvider } = require("antd");
  const cache = createCache();
  const style = Object.fromEntries(
    Object.entries(environment.css).map(([name, value]) => [
      name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase()),
      value,
    ]),
  );
  const markup = renderToStaticMarkup(
    h(
      StyleProvider,
      { cache },
      h(
        ConfigProvider,
        {
          componentSize: "middle",
          theme: { hashed: false, cssVar: { prefix: "ant", key: "grid-ordered82" } },
        },
        h(
          "div",
          { style: { ...style, width: `${environment.width}px` } },
          h(
            Row,
            { id, gutter: { xs: 8, md: 24 }, wrap: false, style: { marginInlineStart: "" } },
            h(
              Col,
              { id: `${id}-col`, flex: 2, style: { paddingInlineStart: "", flexGrow: "" } },
              orderedText,
            ),
          ),
        ),
      ),
    ),
  );
  await page.setContent(
    `<!doctype html><html lang="${environment.lang}"><head><style>body{margin:0}${environmentCSS}</style>${extractStyle(cache)}</head><body>${markup}</body></html>`,
  );
}
async function view(page: Page, rootId: string, ids: string[]) {
  return page.evaluate(
    ({ rootId, ids }) => {
      const root = document.getElementById(rootId);
      if (!root) throw Error("missing Grid snapshot root");
      const origin = root.getBoundingClientRect();
      const css = (node: Element, pseudo: string | null = null) => {
        const style = getComputedStyle(node, pseudo);
        return Object.fromEntries(
          Array.from(style)
            .filter((name) => !name.startsWith("--"))
            .map((name) => [name, style.getPropertyValue(name)]),
        );
      };
      return Object.fromEntries(
        ids.map((id) => {
          let node: Element | null = document.getElementById(id);
          if (id.endsWith("-checkbox")) node = node?.closest("label") ?? null;
          if (!node) throw Error(`missing Grid snapshot part ${id}`);
          const rect = node.getBoundingClientRect();
          return [
            id,
            {
              tag: node.tagName,
              rect: {
                x: rect.x - origin.x,
                y: rect.y - origin.y,
                width: rect.width,
                height: rect.height,
              },
              css: css(node),
              before: css(node, "::before"),
              after: css(node, "::after"),
            },
          ];
        }),
      );
    },
    { rootId, ids },
  );
}
async function controlBoxes(page: Page, root: string) {
  return page.evaluate((id) => {
    const root = document.getElementById(id),
      input = document.getElementById(`${id}-checkbox`),
      label = input?.closest("label");
    if (!root || !input || !label) throw Error("missing nested Checkbox boxes");
    const nodes = [label, ...label.querySelectorAll("*")];
    const origin = root.getBoundingClientRect();
    return nodes.map((node) => {
      const css = getComputedStyle(node),
        rect = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        box: css.boxSizing,
        before: getComputedStyle(node, "::before").boxSizing,
        after: getComputedStyle(node, "::after").boxSizing,
        rect: {
          x: rect.x - origin.x,
          y: rect.y - origin.y,
          width: rect.width,
          height: rect.height,
        },
      };
    });
  }, root);
}
async function compare(page: Page, oracle: Page, root: string, ids: string[]) {
  await settle(page);
  await settle(oracle);
  expect(await view(page, root, ids)).toEqual(await view(oracle, root, ids));
}
async function sheets(page: Page, id: string) {
  return page.evaluate(
    (id) =>
      [...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]")]
        .filter(
          (n) =>
            n.dataset.antgoComponentStyle === id ||
            n.dataset.antgoComponentStyle?.startsWith(`${id}:`),
        )
        .map((n) => ({
          id: n.id,
          owner: n.dataset.antgoComponentStyle,
          text: n.textContent,
          nonce: n.nonce,
          ready: !!n.sheet,
          rules: [...(n.sheet?.cssRules ?? [])].map((r) => r.cssText),
        })),
    id,
  );
}
async function ownership(page: Page, ids: string[]) {
  for (const id of ids) {
    const owned = await sheets(page, id);
    expect(owned).toHaveLength(2);
    expect(owned.map((n) => n.owner)).toEqual([id, `${id}:layout`]);
    expect(owned[1]?.id).toBe(`${owned[0]?.id}-layout`);
    expect(owned.every((n) => n.ready && n.nonce.length > 0)).toBe(true);
  }
  await expect(page.locator('[data-antgo-component="grid"][style]')).toHaveCount(0);
}
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/actions/grid-regions",
  );
  await page.locator("#grid-region-editor").fill(mode);
  expect((await response).status()).toBe(200);
  await settle(page);
}
test("Grid SSR retains raw shorthand declarations before ready-time longhand removal", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 900 },
  });
  const page = await context.newPage(),
    oracle = await context.newPage();
  const response = await page.goto("/components/grid?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Grid 栅格", exact: true })).toHaveCount(1);
  await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
  await nativeSSR(oracle, "grid-ordered-static", await host(page, "grid-ordered-static"));
  expect(
    await view(page, "grid-ordered-static", ["grid-ordered-static", "grid-ordered-static-col"]),
  ).toEqual(
    await view(oracle, "grid-ordered-static", ["grid-ordered-static", "grid-ordered-static-col"]),
  );
  await expect(page.locator("#grid-ordered-static-col")).toHaveCSS("flex-grow", "2");
  await context.close();
});
for (const width of [390, 900]) {
  test(`Grid clears only ordinary longhands after its computed shorthand at ${width}px`, {
    tag: width === 390 ? "@smoke" : [],
  }, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await open(page),
      oracle = await context.newPage();
    await oracle.setViewportSize({ width, height: 900 });
    const nativeErrors = await native(
      oracle,
      { kind: "ordered", id: "grid-ordered-static" },
      await host(page, "grid-ordered-static"),
    );
    await compare(page, oracle, "grid-ordered-static", [
      "grid-ordered-static",
      "grid-ordered-static-col",
    ]);
    await expect(page.locator("#grid-ordered-static")).toHaveCSS("margin-inline-start", "0px");
    await expect(page.locator("#grid-ordered-static-col")).toHaveCSS("padding-inline-start", "0px");
    await expect(page.locator("#grid-ordered-static-col")).toHaveCSS(
      "padding-inline-end",
      width === 390 ? "4px" : "12px",
    );
    await ownership(page, ["grid-ordered-static", "grid-ordered-static-col"]);
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}
for (const [id, prefix] of [
  ["grid-reset-default", "ant-row"],
  ["grid-reset-custom", "probe-row"],
  ["grid-reset-col", "probe-col"],
] as const) {
  test(`Grid reset preserves plain content and resets only its actual prefix: ${prefix}`, {
    tag: prefix === "ant-row" ? "@smoke" : [],
  }, async ({ page, context }) => {
    const errors = await open(page, true),
      oracle = await context.newPage();
    const environment = await host(page, id);
    // Match the physical origin as well as the host width. Firefox exposes
    // float32 rects: subtracting different large origins can otherwise produce
    // a difference even for identical integer-sized boxes. Keep exact rects.
    environment.origin = await page.locator(`#${id}`).evaluate((node) => {
      const { x, y } = node.getBoundingClientRect();
      return { x, y };
    });
    const nativeErrors = await native(oracle, { kind: "reset", id, prefix }, environment);
    expect(
      await oracle.locator(`#${id}`).evaluate((node) => {
        const { x, y } = node.getBoundingClientRect();
        return { x, y };
      }),
    ).toEqual(environment.origin);
    const ids = [id, `${id}-plain`, `${id}-prefixed`, `${id}-prefixed-space`];
    if (prefix !== "probe-col") ids.push(`${id}-button`, `${id}-input`);
    await compare(page, oracle, id, ids);
    if (prefix !== "probe-col") {
      // Checkbox's pre-existing wrapper ::before reset is a separate partial
      // contract. This Grid regression compares its actual boxes and the reset
      // property on both pseudos; it does not claim complete Checkbox CSS parity.
      expect(await controlBoxes(page, id)).toEqual(await controlBoxes(oracle, id));
      await page.locator(`#${id}-checkbox`).check();
      await oracle.locator(`#${id}-checkbox`).check();
      await expect(page.locator(`#${id}-checkbox`)).toBeChecked();
      await expect(oracle.locator(`#${id}-checkbox`)).toBeChecked();
      await page.locator(`#${id}-input`).fill("nested input");
      await expect(page.locator(`#${id}-input`)).toHaveValue("nested input");
    }
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}
async function rejectPhysicalRow(page: Page, errors: string[], cell: string) {
  const col = `grid-portal-col-${cell}`,
    region = `grid-portal-region-${cell}`;
  const before = await view(page, col, [col]),
    styles = await sheets(page, col);
  const revision = await page.locator(`#${region}`).getAttribute("data-antgo-revision");
  const physical = await page
    .locator("#grid-portal-row-b")
    .evaluate((node) => JSON.parse((node as HTMLElement).dataset.antgoProps ?? ""));
  expect(physical.row.owner).toBe("grid-portal-row-b");
  const keys = [
    "ssr",
    "none",
    "xs",
    ...["sm", "md", "lg", "xl", "xxl", "xxxl"].flatMap((point) => [point, `${point}-xs`]),
  ];
  expect(physical.semantics.map((state: { key: string }) => state.key)).toEqual(keys);
  await page.route(
    `**/actions/grid-portal-${cell}`,
    async (route) => {
      const response = await route.fetch(),
        reply = await response.json();
      expect(response.status()).toBe(200);
      expect(reply.fragments).toHaveLength(1);
      expect(reply.fragments[0].region).toBe(region);
      reply.fragments[0].html = await page.evaluate(
        ({ html, col, physical, keys, cell }) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          const node = template.content.querySelector<HTMLElement>(`#${col}`);
          if (!node) throw Error("missing forged Grid Col");
          const props = JSON.parse(node.dataset.antgoProps ?? "");
          if (cell === "none") {
            if (
              props.row !== undefined ||
              props.semantics.length !== 1 ||
              props.semantics[0].key !== "static"
            )
              throw Error("expected original no-Row portal declaration");
            const original = props.semantics[0];
            // Keep every original style/class declaration. Add all legal Row state
            // keys so rejection cannot come from the static-vs-responsive shape.
            props.semantics = keys.map((key) => ({ ...structuredClone(original), key }));
          } else if (props.row.owner !== "grid-portal-row-a")
            throw Error("expected original logical Row A");
          props.row = structuredClone(physical.row);
          node.dataset.antgoSemanticState = props.row.point;
          node.dataset.antgoProps = JSON.stringify(props);
          return template.innerHTML;
        },
        { html: reply.fragments[0].html, col, physical, keys, cell },
      );
      await route.fulfill({ response, json: reply });
    },
    { times: 1 },
  );
  await page.evaluate(
    ({ col, region }) => {
      const old = document.getElementById(col),
        replace = Element.prototype.replaceChildren;
      const state = { old, replace, connected: false };
      (globalThis as unknown as Record<string, unknown>).gridOrdered82PortalFault = state;
      Element.prototype.replaceChildren = function (...nodes: (Node | string)[]) {
        replace.apply(this, nodes);
        const inserted = document.getElementById(col);
        if (this.id === region && inserted && inserted !== old && inserted.isConnected)
          state.connected = true;
      };
    },
    { col, region },
  );
  try {
    const response = page.waitForResponse(`**/actions/grid-portal-${cell}`);
    await page.locator(`#grid-portal-editor-${cell}`).fill("forged physical owner");
    expect((await response).status()).toBe(200);
    await expect.poll(() => errors.join("\n")).toContain("grid: parent Row missing");
    expect(
      await page.evaluate(
        ({ col }) => {
          const state = (globalThis as unknown as Record<string, unknown>)
            .gridOrdered82PortalFault as { old: Element | null; connected: boolean };
          return { connected: state.connected, old: document.getElementById(col) === state.old };
        },
        { col },
      ),
    ).toEqual({ connected: true, old: true });
  } finally {
    await page.evaluate(() => {
      const state = (globalThis as unknown as Record<string, unknown>).gridOrdered82PortalFault as {
        replace: typeof Element.prototype.replaceChildren;
      };
      Element.prototype.replaceChildren = state.replace;
    });
  }
  await expect(page.locator(`#${region}`)).toHaveAttribute("data-antgo-revision", revision ?? "");
  await expect(page.locator(`#grid-portal-draft-${cell}`)).toHaveValue("logical draft");
  expect(await view(page, col, [col])).toEqual(before);
  expect(await sheets(page, col)).toEqual(styles);
  expect(errors).toHaveLength(1);
}
for (const cell of ["a", "none"]) {
  test(`Grid portal keeps the logical Row instead of its physical popup host: ${cell}`, {
    tag: cell === "a" ? "@smoke" : [],
  }, async ({ page, context }) => {
    const errors = await open(page);
    // The actual mounted descriptor supplies the public trigger ID. Do not
    // assume the renderer's button has the Popover marker's ID.
    const descriptor = JSON.parse(
      (await page.locator(`#grid-portal-${cell}`).getAttribute("data-antgo-props")) ?? "",
    );
    expect(typeof descriptor.triggerId).toBe("string");
    const trigger = page.locator(`[id="${descriptor.triggerId}"]`);
    await expect(trigger).toHaveJSProperty("tagName", "BUTTON");
    await trigger.click();
    const col = `grid-portal-col-${cell}`;
    await expect(page.locator(`#${col}`)).toBeVisible();
    await popupSettled(page, col);
    const oracle = await context.newPage();
    const nativeErrors = await native(
      oracle,
      { kind: "portal", id: col, cell },
      await host(page, col),
    );
    await compare(page, oracle, col, [col]);
    expect(
      await page
        .locator(`#${col}`)
        .evaluate((node) => node.closest('[data-antgo-grid-kind="row"]')?.id),
    ).toBe("grid-portal-row-b");
    await page.locator(`#grid-portal-draft-${cell}`).fill("logical draft");
    const initialRevision = Number(
      await page.locator(`#grid-portal-region-${cell}`).getAttribute("data-antgo-revision"),
    );
    expect(initialRevision).toBeGreaterThan(0);
    const response = page.waitForResponse(
      (r) => new URL(r.url()).pathname === `/actions/grid-portal-${cell}`,
    );
    await page.locator(`#grid-portal-editor-${cell}`).fill("changed");
    const received = await response;
    expect(received.status()).toBe(200);
    const layout = received.request().postDataJSON().context.layouts[`grid-portal-region-${cell}`];
    expect(layout.grid?.owner).toBe(cell === "a" ? "grid-portal-row-a" : undefined);
    await expect(page.locator(`#grid-portal-region-${cell}`)).toHaveAttribute(
      "data-antgo-revision",
      String(initialRevision + 1),
    );
    await native(oracle, { kind: "portal", id: col, cell, span: 6 }, await host(page, col));
    await compare(page, oracle, col, [col]);
    await expect(page.locator(`#grid-portal-draft-${cell}`)).toHaveValue("logical draft");
    expect(errors).toEqual([]);
    await rejectPhysicalRow(page, errors, cell);
    await compare(page, oracle, col, [col]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}
test("Grid ordered styles survive two real HTTP targets and viewport changes", async ({
  page,
  context,
}) => {
  // The initial write of a shorthand and an empty longhand differs from a
  // later resize. Mount both trees at the same width before resizing either.
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await open(page);
  await page.locator("#grid-draft-first").fill("retained first");
  await page.locator("#grid-draft-last").fill("retained last");
  await replace(page, "ordered");
  const oracles = new Map<string, Page>(
    await Promise.all(
      ["first", "last"].map(async (cell) => [cell, await context.newPage()] as const),
    ),
  );
  for (const width of [1440, 390, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const cell of ["first", "last"]) {
      const oracle = oracles.get(cell);
      if (!oracle) throw Error("missing cell-specific native Grid root");
      await oracle.setViewportSize({ width, height: 900 });
      const row = `grid-ordered-${cell}`,
        col = `grid-live-${cell}`;
      await native(
        oracle,
        {
          kind: "ordered",
          id: row,
          colId: col,
          input: true,
          text: `retained ${cell}`,
          outer: cell as "first" | "last",
        },
        await host(page, cell === "first" ? "grid-live-row" : "grid-other-row"),
      );
      await compare(page, oracle, row, [row, col]);
      await ownership(page, [row, col]);
      await expect(page.locator(`#grid-draft-${cell}`)).toHaveValue(`retained ${cell}`);
    }
    if (width === 900) {
      // A different driver value returns unchanged IDs/keys/props. Preserve the
      // same React roots: fresh 900px mounts have a different style history.
      await replace(page, "ordered-again");
      for (const cell of ["first", "last"]) {
        const oracle = oracles.get(cell);
        if (!oracle) throw Error("missing retained native Grid root");
        const row = `grid-ordered-${cell}`,
          col = `grid-live-${cell}`;
        await native(
          oracle,
          {
            kind: "ordered",
            id: row,
            colId: col,
            input: true,
            text: `retained ${cell}`,
            outer: cell as "first" | "last",
          },
          await host(page, cell === "first" ? "grid-live-row" : "grid-other-row"),
        );
        await compare(page, oracle, row, [row, col]);
        await ownership(page, [row, col]);
        await expect(page.locator(`#grid-draft-${cell}`)).toHaveValue(`retained ${cell}`);
      }
    }
  }
  expect(errors).toEqual([]);
  await Promise.all([...oracles.values()].map((oracle) => oracle.close()));
});
for (const owner of ["grid-live-last", "grid-live-last:layout"]) {
  test(`Grid failed ordered mount restores both targets and layout ownership: ${owner}`, async ({
    page,
  }) => {
    const errors = await open(page);
    await page.locator("#grid-draft-first").fill("rollback draft");
    const before = await view(page, "grid-live-row", ["grid-live-row", "grid-live-first"]);
    const beforeSheets = await Promise.all(
      ["grid-live-first", "grid-live-last"].map((id) => sheets(page, id)),
    );
    await page.locator("#grid-live-first").evaluate((node) => {
      (globalThis as unknown as Record<string, unknown>).gridOrdered82Old = node;
    });
    await page.evaluate((owner) => {
      const original = Element.prototype.append;
      (globalThis as unknown as Record<string, unknown>).gridOrdered82Append = original;
      let fired = false;
      Element.prototype.append = function (...nodes: (Node | string)[]) {
        original.apply(this, nodes);
        if (
          !fired &&
          nodes.some(
            (n) => n instanceof HTMLStyleElement && n.dataset.antgoComponentStyle === owner,
          )
        ) {
          fired = true;
          throw Error("Grid ordered owned-sheet fault");
        }
      };
    }, owner);
    try {
      await replace(page, "ordered");
      await expect.poll(() => errors.join("\n")).toContain("Grid ordered owned-sheet fault");
    } finally {
      await page.evaluate(() => {
        Element.prototype.append = (globalThis as unknown as Record<string, unknown>)
          .gridOrdered82Append as typeof Element.prototype.append;
      });
    }
    expect(await view(page, "grid-live-row", ["grid-live-row", "grid-live-first"])).toEqual(before);
    expect(
      await page
        .locator("#grid-live-first")
        .evaluate(
          (node) => node === (globalThis as unknown as Record<string, unknown>).gridOrdered82Old,
        ),
    ).toBe(true);
    await expect(page.locator("#grid-draft-first")).toHaveValue("rollback draft");
    await expect(page.locator("#grid-ordered-first")).toHaveCount(0);
    expect(
      await Promise.all(["grid-live-first", "grid-live-last"].map((id) => sheets(page, id))),
    ).toEqual(beforeSheets);
    await replace(page, "span");
    await replace(page, "ordered");
    await ownership(page, [
      "grid-ordered-first",
      "grid-live-first",
      "grid-ordered-last",
      "grid-live-last",
    ]);
    expect(errors).toHaveLength(1);
  });
}

test("Grid validates an invalid ordered plan before any live style or media setup", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#grid-draft-first").fill("prevalidation draft");
  const before = await view(page, "grid-live-row", ["grid-live-row", "grid-live-first"]);
  const revisions = await page
    .locator('[id="grid-region-first"], [id="grid-region-last"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-antgo-revision")));
  await page.route("**/actions/grid-regions", async (route) => {
    const response = await route.fetch(),
      reply = await response.json();
    expect(reply.fragments).toHaveLength(2);
    reply.fragments[1].html = await page.evaluate((html: string) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      const col = template.content.querySelector<HTMLElement>("#grid-live-last");
      if (!col) throw Error("missing second Grid validation target");
      const props = JSON.parse(col.dataset.antgoProps ?? "");
      const style = props.semantics[0].styles[0];
      if (!style.order?.length) throw Error("missing declared Grid order");
      style.order.push(style.order[0]);
      col.dataset.antgoProps = JSON.stringify(props);
      return template.innerHTML;
    }, reply.fragments[1].html);
    await route.fulfill({ response, json: reply });
  });
  await page.evaluate(() => {
    const state = {
      writes: [] as string[],
      media: [] as string[],
      append: Element.prototype.append,
      matchMedia: window.matchMedia,
    };
    (globalThis as unknown as Record<string, unknown>).gridOrdered82Validation = state;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      for (const node of nodes)
        if (
          node instanceof HTMLStyleElement &&
          node.dataset.antgoComponentStyle?.startsWith("grid-")
        )
          state.writes.push(node.dataset.antgoComponentStyle);
      return state.append.apply(this, nodes);
    };
    window.matchMedia = (query) => {
      state.media.push(query);
      return state.matchMedia.call(window, query);
    };
  });
  try {
    await replace(page, "ordered");
    await expect.poll(() => errors.join("\n")).toContain("semantic: invalid declaration order");
    expect(
      await page.evaluate(() => {
        const state = (globalThis as unknown as Record<string, unknown>)
          .gridOrdered82Validation as { writes: string[]; media: string[] };
        return { writes: state.writes, media: state.media };
      }),
    ).toEqual({ writes: [], media: [] });
  } finally {
    await page.evaluate(() => {
      const state = (globalThis as unknown as Record<string, unknown>).gridOrdered82Validation as {
        append: typeof Element.prototype.append;
        matchMedia: typeof window.matchMedia;
      };
      Element.prototype.append = state.append;
      window.matchMedia = state.matchMedia;
    });
  }
  expect(await view(page, "grid-live-row", ["grid-live-row", "grid-live-first"])).toEqual(before);
  expect(
    await page
      .locator('[id="grid-region-first"], [id="grid-region-last"]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-antgo-revision"))),
  ).toEqual(revisions);
  await expect(page.locator("#grid-draft-first")).toHaveValue("prevalidation draft");
  await expect(page.locator("#grid-ordered-first")).toHaveCount(0);
  expect(errors).toHaveLength(1);
});

test("Grid restores the retained React style frontier after a same-key HTTP mount failure", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const errors = await open(page);
  await replace(page, "ordered");
  const oracles = new Map<string, Page>();
  for (const cell of ["first", "last"]) {
    const oracle = await context.newPage();
    await oracle.setViewportSize({ width: 390, height: 900 });
    oracles.set(cell, oracle);
    await page.locator(`#grid-draft-${cell}`).fill(`frontier ${cell}`);
    await native(
      oracle,
      {
        kind: "ordered",
        id: `grid-ordered-${cell}`,
        colId: `grid-live-${cell}`,
        input: true,
        text: `frontier ${cell}`,
        outer: cell as "first" | "last",
      },
      await host(page, cell === "first" ? "grid-live-row" : "grid-other-row"),
    );
  }
  await page.setViewportSize({ width: 900, height: 900 });
  for (const cell of ["first", "last"]) {
    const oracle = oracles.get(cell);
    if (!oracle) throw Error("missing native frontier root");
    await oracle.setViewportSize({ width: 900, height: 900 });
    await native(
      oracle,
      {
        kind: "ordered",
        id: `grid-ordered-${cell}`,
        colId: `grid-live-${cell}`,
        input: true,
        text: `frontier ${cell}`,
        outer: cell as "first" | "last",
      },
      await host(page, cell === "first" ? "grid-live-row" : "grid-other-row"),
    );
    await compare(page, oracle, `grid-ordered-${cell}`, [
      `grid-ordered-${cell}`,
      `grid-live-${cell}`,
    ]);
  }
  const ids = ["grid-ordered-first", "grid-live-first", "grid-ordered-last", "grid-live-last"];
  const before = await Promise.all(ids.map((id) => sheets(page, id)));
  const revisions = await page
    .locator("#grid-region-first,#grid-region-last")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-antgo-revision")));
  await page.evaluate((ids) => {
    const state = {
      old: ids.map((id) => document.getElementById(id)),
      append: Element.prototype.append,
      fired: false,
    };
    (globalThis as unknown as Record<string, unknown>).gridOrdered82Frontier = state;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      state.append.apply(this, nodes);
      if (
        !state.fired &&
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle === "grid-live-last:layout",
        )
      ) {
        state.fired = true;
        throw Error("Grid retained frontier layout fault");
      }
    };
  }, ids);
  try {
    await replace(page, "ordered-again");
    await expect.poll(() => errors.join("\n")).toContain("Grid retained frontier layout fault");
  } finally {
    await page.evaluate(() => {
      Element.prototype.append = (
        (globalThis as unknown as Record<string, unknown>).gridOrdered82Frontier as {
          append: typeof Element.prototype.append;
        }
      ).append;
    });
  }
  expect(
    await page.evaluate((ids) => {
      const state = (globalThis as unknown as Record<string, unknown>).gridOrdered82Frontier as {
        old: (Element | null)[];
        fired: boolean;
      };
      return {
        fired: state.fired,
        retained: ids.map((id, index) => document.getElementById(id) === state.old[index]),
      };
    }, ids),
  ).toEqual({ fired: true, retained: [true, true, true, true] });
  expect(await Promise.all(ids.map((id) => sheets(page, id)))).toEqual(before);
  expect(
    await page
      .locator("#grid-region-first,#grid-region-last")
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-antgo-revision"))),
  ).toEqual(revisions);
  for (const cell of ["first", "last"]) {
    const oracle = oracles.get(cell);
    if (!oracle) throw Error("missing restored frontier root");
    await compare(page, oracle, `grid-ordered-${cell}`, [
      `grid-ordered-${cell}`,
      `grid-live-${cell}`,
    ]);
    await expect(page.locator(`#grid-draft-${cell}`)).toHaveValue(`frontier ${cell}`);
  }
  await replace(page, "ordered");
  await page.setViewportSize({ width: 390, height: 900 });
  for (const cell of ["first", "last"]) {
    const oracle = oracles.get(cell);
    if (!oracle) throw Error("missing continued frontier root");
    await oracle.setViewportSize({ width: 390, height: 900 });
    await native(
      oracle,
      {
        kind: "ordered",
        id: `grid-ordered-${cell}`,
        colId: `grid-live-${cell}`,
        input: true,
        text: `frontier ${cell}`,
        outer: cell as "first" | "last",
      },
      await host(page, cell === "first" ? "grid-live-row" : "grid-other-row"),
    );
    await compare(page, oracle, `grid-ordered-${cell}`, [
      `grid-ordered-${cell}`,
      `grid-live-${cell}`,
    ]);
    await ownership(page, [`grid-ordered-${cell}`, `grid-live-${cell}`]);
    await oracle.close();
  }
  expect(errors).toHaveLength(1);
});

test("Grid retains native number-to-string style writes through same-key HTTP refreshes", async ({
  page,
  context,
}) => {
  const errors = await open(page),
    oracle = await context.newPage();
  const ids = ["grid-gap-row", "grid-gap-a", "grid-gap-b"];
  const key = await page.locator("#grid-gap-row").getAttribute("data-antgo-state-key");
  expect(key).toBeTruthy();
  const nativeErrors = await native(
    oracle,
    { kind: "gap", id: "grid-gap-row" },
    await host(page, "grid-gap-row"),
  );
  await compare(page, oracle, "grid-gap-row", ids);
  await expect(page.locator("#grid-gap-row")).toHaveCSS("row-gap", "3px");
  for (const mode of ["string", "number"]) {
    const revision = Number(
      await page.locator("#grid-gap-region").getAttribute("data-antgo-revision"),
    );
    expect(revision).toBeGreaterThan(0);
    const response = page.waitForResponse("**/actions/grid-gap");
    await page.locator("#grid-gap-editor").fill(mode);
    expect((await response).status()).toBe(200);
    await expect(page.locator("#grid-gap-region")).toHaveAttribute(
      "data-antgo-revision",
      String(revision + 1),
    );
    await expect(page.locator("#grid-gap-row")).toHaveAttribute("data-antgo-state-key", key ?? "");
    await native(
      oracle,
      { kind: "gap", id: "grid-gap-row", gapString: mode === "string" },
      await host(page, "grid-gap-row"),
    );
    await compare(page, oracle, "grid-gap-row", ids);
    await expect(page.locator("#grid-gap-row")).toHaveCSS("row-gap", "12px");
    await expect(page.locator("#grid-gap-row")).toHaveCSS("column-gap", "3px");
    const numbers = await page
      .locator("#grid-gap-row")
      .evaluate(
        (node) =>
          JSON.parse((node as HTMLElement).dataset.antgoProps ?? "").semantics[0].styles[0]
            .numberProperties ?? [],
      );
    expect(numbers.includes("row-gap")).toBe(mode === "number");
    await ownership(page, ["grid-gap-row"]);
  }
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  await oracle.close();
});

for (const fault of ["duplicate", "missing", "empty"] as const) {
  test(`Grid numeric style metadata rejects ${fault} sources before any live setup`, async ({
    page,
  }) => {
    const errors = await open(page),
      ids = ["grid-gap-row", "grid-gap-a", "grid-gap-b"];
    const before = await view(page, "grid-gap-row", ids),
      styles = await Promise.all(ids.map((id) => sheets(page, id)));
    const revision = await page.locator("#grid-gap-region").getAttribute("data-antgo-revision");
    await page.route("**/actions/grid-gap", async (route) => {
      const response = await route.fetch(),
        reply = await response.json();
      expect(response.status()).toBe(200);
      expect(reply.fragments).toHaveLength(1);
      expect(reply.fragments[0].region).toBe("grid-gap-region");
      reply.fragments[0].html = await page.evaluate(
        ({ html, fault }) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          const row = template.content.querySelector<HTMLElement>("#grid-gap-row");
          if (!row) throw Error("missing numeric Grid target");
          const props = JSON.parse(row.dataset.antgoProps ?? ""),
            style = props.semantics[0].styles[0];
          if (style.properties["row-gap"] !== "12px")
            throw Error("expected legitimate string row-gap declaration");
          if (fault === "duplicate") style.numberProperties = ["row-gap", "row-gap"];
          else if (fault === "missing") style.numberProperties = ["--missing-grid-source"];
          else {
            style.properties["row-gap"] = "";
            style.numberProperties = ["row-gap"];
          }
          row.dataset.antgoProps = JSON.stringify(props);
          return template.innerHTML;
        },
        { html: reply.fragments[0].html, fault },
      );
      await route.fulfill({ response, json: reply });
    });
    await page.evaluate(() => {
      const state = {
        row: document.getElementById("grid-gap-row"),
        writes: [] as string[],
        media: [] as string[],
        append: Element.prototype.append,
        matchMedia: window.matchMedia,
      };
      (globalThis as unknown as Record<string, unknown>).gridOrdered82Numeric = state;
      Element.prototype.append = function (...nodes: (Node | string)[]) {
        for (const node of nodes)
          if (
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle?.startsWith("grid-gap")
          )
            state.writes.push(node.dataset.antgoComponentStyle);
        return state.append.apply(this, nodes);
      };
      window.matchMedia = (query) => {
        state.media.push(query);
        return state.matchMedia.call(window, query);
      };
    });
    try {
      const response = page.waitForResponse("**/actions/grid-gap");
      await page.locator("#grid-gap-editor").fill("string");
      expect((await response).status()).toBe(200);
      await expect
        .poll(() => errors.join("\n"))
        .toContain("semantic: invalid numeric style source");
      expect(
        await page.evaluate(() => {
          const state = (globalThis as unknown as Record<string, unknown>).gridOrdered82Numeric as {
            row: Element | null;
            writes: string[];
            media: string[];
          };
          return {
            same: state.row === document.getElementById("grid-gap-row"),
            writes: state.writes,
            media: state.media,
          };
        }),
      ).toEqual({ same: true, writes: [], media: [] });
    } finally {
      await page.evaluate(() => {
        const state = (globalThis as unknown as Record<string, unknown>).gridOrdered82Numeric as {
          append: typeof Element.prototype.append;
          matchMedia: typeof window.matchMedia;
        };
        Element.prototype.append = state.append;
        window.matchMedia = state.matchMedia;
      });
    }
    expect(await view(page, "grid-gap-row", ids)).toEqual(before);
    expect(await Promise.all(ids.map((id) => sheets(page, id)))).toEqual(styles);
    await expect(page.locator("#grid-gap-region")).toHaveAttribute(
      "data-antgo-revision",
      revision ?? "",
    );
    expect(errors).toHaveLength(1);
  });
}
