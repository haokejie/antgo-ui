import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "basic" | "model" | "keyboard" | "renderer";
type Entry = { name: string; data: { current: number; pageSize: number } };
type Environment = {
  css: Record<string, string>;
  bodyCSS: Record<string, string>;
  x: number;
  y: number;
  width: number;
  lang: string;
};
type OracleWindow = Window & {
  paginationAudit: { errors: string[]; csp: string[] };
  paginationNodes: Record<string, Element | null>;
  paginationOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    refresh(): void;
    remove(): void;
  };
};
const ids: Record<Profile, string[]> = {
  basic: ["pagination-basic", "pagination-locked"],
  model: ["pagination-model"],
  keyboard: ["pagination-quick", "pagination-simple"],
  renderer: ["pagination-renderer"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/pagination", "1.7.0"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(
      JSON.parse(
        readFileSync(
          name === "@rc-component/pagination"
            ? path.resolve(path.dirname(require.resolve(name)), "../package.json")
            : require.resolve(`${name}/package.json`),
          "utf8",
        ),
      ).version,
    ).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Pagination,ConfigProvider,Input,Button}from'antd';import zhCN from'antd/locale/zh_CN';
const h=React.createElement,events=[];let refresh,remove;
const log=(name,current,pageSize,info)=>events.push({name,data:{current,pageSize,...info}}),change=(...args)=>log('change',...args),size=(...args)=>log('size',...args);
function View({profile}){const[current,setCurrent]=React.useState(2),[pageSize,setSize]=React.useState(10),[updated,setUpdated]=React.useState(false),[renderCurrent,setRenderCurrent]=React.useState(1),[alive,setAlive]=React.useState(true);refresh=()=>setUpdated(true);remove=()=>setAlive(false);let body;
if(profile==='basic')body=[h(Pagination,{key:'default','data-testid':'pagination-basic',total:240,defaultCurrent:6,showSizeChanger:false,onChange:change,classNames:{root:'local-root',item:'local-item'},styles:{root:{letterSpacing:'0.2px'},item:{borderRadius:'6px'}}}),h(Pagination,{key:'locked','data-testid':'pagination-locked',total:90,current:4,showSizeChanger:false,size:'small',onChange:change})];
else if(profile==='model')body=[h('div',{id:'pagination-model-region',key:'region'},h(Pagination,{'data-testid':'pagination-model',key:'pager',current,pageSize,total:updated?65:245,showSizeChanger:{id:'pagination-model-size'},pageSizeOptions:updated?[50,20,10]:[10,20,50],onShowSizeChange:size,onChange:(c,s,info)=>{change(c,s,info);setCurrent(c);setSize(s);},'data-version':updated?'refresh':'initial'}),h(Input,{id:'pagination-model-draft',key:'draft',defaultValue:'draft',style:{width:'140px'}})),h(Button,{id:'pagination-model-refresh',key:'refresh',onClick:()=>setUpdated(true)},'Refresh')];
else if(profile==='keyboard')body=[h(Pagination,{key:'quick','data-testid':'pagination-quick',total:150,defaultCurrent:3,showSizeChanger:false,showQuickJumper:{goButton:'Go'},onChange:change}),h(Pagination,{key:'simple','data-testid':'pagination-simple',total:150,defaultCurrent:2,showSizeChanger:false,simple:true,onChange:change})];
else body=[h('div',{id:'pagination-renderer-region',key:'region'},alive?h('div',{id:'pagination-renderer-render',style:{display:'contents'}},h(Pagination,{'data-testid':'pagination-renderer',total:95,current:renderCurrent,showSizeChanger:false,onChange:(c,s,info)=>{change(c,s,info);setRenderCurrent(c);},itemRender:(p,type,original)=>type==='page'?h('a',{rel:'nofollow'},h('span',{className:'render-page'},String(p))):original,showTotal:(total,range)=>h(React.Fragment,null,h('span',{className:'render-range'},range[0]+'-'+range[1]+' / '+total),h(Input,{id:'pagination-renderer-input',key:'renderer-draft',defaultValue:'Go draft',style:{width:'90px'}}))})):'removed'),h(Button,{key:'remove',id:'pagination-renderer-remove',onClick:()=>setAlive(false)},'Remove')];
return h(ConfigProvider,{locale:zhCN,direction:profile==='keyboard'?'rtl':'ltr',theme:{hashed:false,cssVar:{prefix:'ant',key:'pagination-audit'}}},...body);}
window.paginationOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);for(const[n,v]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(n,v);flushSync(()=>createRoot(host).render(h(View,{profile})));},refresh(){flushSync(()=>refresh());},remove(){flushSync(()=>remove());}};
`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}
type HTTPEntry = {
  path: string;
  envelope: { request: string; data: unknown; [key: string]: unknown };
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
const runs = new WeakMap<
  Page,
  { errors: string[]; ledger: HTTPEntry[]; oracle?: Page; nativeErrors?: string[] }
>();
test.afterEach(async ({ page }) => {
  const run = runs.get(page);
  if (!run) return;
  const nativeEvents = run.oracle
    ? await run.oracle.evaluate(
        () => (window as unknown as OracleWindow).paginationOracle?.events ?? null,
      )
    : null;
  await writeFile(
    test.info().outputPath("http-final.json"),
    JSON.stringify(
      { ledger: run.ledger, errors: run.errors, nativeErrors: run.nativeErrors, nativeEvents },
      null,
      2,
    ),
  );
});
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    ledger: HTTPEntry[] = [];
  runs.set(page, { errors, ledger });
  const relevant = (url: string) =>
    /^\/(events|actions|queries)\/pagination\//.test(new URL(url).pathname);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  page.on("request", (r) => {
    if (r.method() === "POST" && relevant(r.url()))
      ledger.push({ path: new URL(r.url()).pathname, envelope: r.postDataJSON(), finished: false });
  });
  const entry = (r: { postDataJSON(): unknown }) => {
    const raw = r.postDataJSON() as { request: string },
      found = ledger.find((v) => v.envelope.request === raw.request);
    if (!found) throw Error("missing Pagination HTTP request");
    return found;
  };
  page.on("response", async (r) => {
    if (r.request().method() !== "POST" || !relevant(r.url())) return;
    const e = entry(r.request());
    e.status = r.status();
    try {
      e.body = (await r.body()).toString();
    } catch (error) {
      e.failure = String(error);
    }
  });
  page.on("requestfinished", (r) => {
    if (r.method() === "POST" && relevant(r.url())) entry(r).finished = true;
  });
  page.on("requestfailed", (r) => {
    if (r.method() === "POST" && relevant(r.url()))
      entry(r).failure = r.failure()?.errorText ?? "unknown failure";
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as OracleWindow).paginationAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/pagination?audit=pagination&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, ledger };
}
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#pagination-audit-host").evaluate((node): Environment => {
    const inherited = [
        "font-family",
        "font-size",
        "font-weight",
        "font-style",
        "line-height",
        "color",
        "direction",
        "letter-spacing",
        "text-align",
        "text-transform",
        "text-indent",
        "word-spacing",
        "white-space",
        "visibility",
        "color-scheme",
      ],
      read = (target: Element, names: string[]) => {
        const style = getComputedStyle(target),
          keys = new Set(names);
        for (const name of style) if (name.startsWith("--")) keys.add(name);
        return Object.fromEntries([...keys].map((name) => [name, style.getPropertyValue(name)]));
      },
      r = node.getBoundingClientRect();
    return {
      css: read(node, [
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
      bodyCSS: read(document.body, inherited),
      x: r.x,
      y: r.y,
      width: r.width,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage(),
    errors: string[] = [];
  const run = runs.get(page);
  if (!run) throw Error("missing Pagination audit lifecycle");
  run.oracle = oracle;
  run.nativeErrors = errors;
  oracle.on("pageerror", (e) => errors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, errors));
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as OracleWindow).paginationOracle.mount(profile, env),
    { profile, env },
  );
  return { page: oracle, errors };
}
async function stable(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (a) =>
                Number.isFinite(a.effect?.getComputedTiming().endTime) &&
                (a.pending || a.playState === "running"),
            ).length,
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
  rect?: { x: number; y: number; width: number; height: number };
  value?: string | null;
  input?: boolean;
  sdkID?: string;
  css?: Record<string, string>;
  before?: Record<string, string>;
  after?: Record<string, string>;
  children?: View[];
};
async function inspect(page: Page, profile: Profile) {
  let namespace = "page";
  if (profile === "model") namespace = "pagination-model-region";
  else if (profile === "renderer") namespace = "pagination-renderer-render";
  const elementIDPrefix = `antgo-${createHash("sha256").update(namespace).digest("hex").slice(0, 32)}-element-`;
  return page.evaluate(
    ({ owners, namespace, elementIDPrefix }): View[] => {
      const custom = new Set<string>();
      const rules = (list: CSSRuleList) => {
        for (const rule of list) {
          if (rule instanceof CSSStyleRule)
            for (const name of rule.style) if (name.startsWith("--")) custom.add(name);
          if ("cssRules" in rule) rules((rule as CSSGroupingRule).cssRules);
        }
      };
      for (const sheet of document.styleSheets) rules(sheet.cssRules);
      const dictionaries = new Map<string, Record<string, string>>();
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo),
          names = new Set(Array.from(style));
        for (const name of custom) if (style.getPropertyValue(name) !== "") names.add(name);
        const result = Object.fromEntries(
            [...names].sort().map((name) => [name, style.getPropertyValue(name)]),
          ),
          key = JSON.stringify(result),
          shared = dictionaries.get(key);
        if (shared) return shared;
        dictionaries.set(key, result);
        return result;
      };
      const view = (node: Node, owner: string): View[] => {
        if (
          node instanceof HTMLTemplateElement &&
          node.attributes.length &&
          [...node.attributes].some((a) => a.name.startsWith("data-antgo-"))
        )
          return [];
        if (node.nodeType === Node.COMMENT_NODE) {
          if (node.nodeValue === "select-option-list" && owner === "pagination-model") {
            const popup = node.parentElement,
              select = document.getElementById(`${owner}-size-root`),
              input = document.getElementById(`${owner}-size`),
              options = document.getElementById(`${owner}-options`),
              list = popup?.querySelector<HTMLElement>(":scope>div[data-antgo-select-list]");
            if (
              popup instanceof HTMLDivElement &&
              select instanceof HTMLElement &&
              select.dataset.antgoComponent === "selectbox" &&
              input instanceof HTMLInputElement &&
              select.contains(input) &&
              options instanceof HTMLLIElement &&
              options.dataset.antgoPaginationOptions === owner &&
              select.parentElement === options &&
              popup.parentElement === options &&
              popup.dataset.antgoSelectPopup === select.id &&
              popup.dataset.antgoTheme === select.dataset.antgoTheme &&
              popup.classList.contains(`${select.dataset.antgoPrefix}-dropdown`) &&
              list?.classList.contains(`${select.dataset.antgoPrefix}-dropdown-list`) &&
              popup.querySelectorAll("[data-antgo-select-list]").length === 1 &&
              list.nextSibling === node &&
              node.nextSibling === null &&
              [...popup.childNodes].filter(
                (child) =>
                  child.nodeType === Node.COMMENT_NODE && child.nodeValue === "select-option-list",
              ).length === 1
            ) {
              const config = JSON.parse(select.dataset.antgoProps ?? "null");
              if (config?.popupContainer === options.id && !config.renderer?.popup) return [];
            }
          }
          if (!/^antgo[: -]/.test(node.nodeValue ?? ""))
            throw Error(`unexpected business comment: ${node.nodeValue}`);
          return [];
        }
        if (!(node instanceof Element)) return [{ kind: node.nodeType, text: node.nodeValue }];
        // The SDK's Select outlet is a declared display:contents transport, not a native element.
        if (node instanceof HTMLSpanElement && node.dataset.antgoPaginationSelectOutlet === owner) {
          if (getComputedStyle(node).display !== "contents")
            throw Error("invalid Pagination Select outlet");
          return [...node.childNodes].flatMap((child) => view(child, owner));
        }
        const children: View[] = [];
        for (const child of node.childNodes)
          for (const next of view(child, owner)) {
            const previous = children.at(-1);
            if (next.kind === Node.TEXT_NODE && previous?.kind === Node.TEXT_NODE)
              previous.text = String(previous.text) + String(next.text);
            else children.push(next);
          }
        const input =
            node instanceof HTMLInputElement &&
            ["pagination-model-draft", "pagination-renderer-input"].includes(node.id) &&
            node.classList.contains("ant-input"),
          select = node.classList.contains("ant-select") && node.querySelector(`#${owner}-size`),
          sdkSelect =
            select &&
            node instanceof HTMLElement &&
            node.dataset.antgoComponent === "selectbox" &&
            node.id === `${owner}-size-root`,
          options =
            node.classList.contains("ant-pagination-options") &&
            node.parentElement?.getAttribute("data-testid") === owner,
          rect = node.getBoundingClientRect();
        const source = document.getElementById(owner),
          boundary = node.closest<HTMLElement>(`ul[data-antgo-pagination-root="${owner}"]`),
          row = node.parentElement,
          pageRow = (n: Element | null) =>
            n instanceof HTMLElement &&
            n.tagName === "LI" &&
            n.dataset.antgoPaginationOwner === owner &&
            n.dataset.antgoPaginationKind === "page" &&
            n.dataset.antgoPaginationSlot === `page:${n.dataset.antgoPaginationPage}`;
        let sdkID: string | undefined;
        if (
          source instanceof HTMLTemplateElement &&
          source.dataset.antgoComponent === "pagination" &&
          source.dataset.antgoPaginationSource === owner &&
          boundary?.id === `${owner}-root` &&
          (boundary.closest<HTMLElement>("[data-antgo-region]")?.id ?? "page") === namespace &&
          node instanceof HTMLElement &&
          node.dataset.antgoComponent === "element" &&
          node.dataset.antgoStateKey === "" &&
          node.id.startsWith(elementIDPrefix) &&
          /^[1-9]\d*$/.test(node.id.slice(elementIDPrefix.length))
        ) {
          const config = JSON.parse(node.dataset.antgoProps ?? "null"),
            pager = JSON.parse(source.dataset.antgoProps ?? "null");
          const defaultPage =
            !pager.customRender &&
            node.tagName === "A" &&
            node.getAttribute("rel") === "nofollow" &&
            node.classList.length === 0 &&
            pageRow(row) &&
            row?.children.length === 1;
          const renderedPage =
            owner === "pagination-renderer" &&
            pager.customRender &&
            node.tagName === "SPAN" &&
            node.classList.length === 1 &&
            node.classList.contains("render-page") &&
            row?.tagName === "A" &&
            row.getAttribute("rel") === "nofollow" &&
            row.children.length === 1 &&
            pageRow(row.parentElement);
          const renderedRange =
            owner === "pagination-renderer" &&
            pager.hasTotal &&
            node.tagName === "SPAN" &&
            node.classList.length === 1 &&
            node.classList.contains("render-range") &&
            row?.dataset.antgoPaginationTotal === owner &&
            row.parentElement === boundary;
          if (config?.tag === node.localName && (defaultPage || renderedPage || renderedRange))
            sdkID = node.id;
        }
        if (
          sdkSelect &&
          (node.hasAttribute("lang") ||
            node.closest("[lang]")?.getAttribute("lang") !== document.documentElement.lang ||
            node.getAttribute("dir") !==
              (getComputedStyle(node).direction === "rtl" ? "rtl" : null))
        )
          throw Error("invalid SDK Select root locale metadata");
        return [
          {
            tag: node.tagName,
            namespace: node.namespaceURI,
            classes: [...node.classList].sort(),
            attrs: [...node.attributes]
              .filter(
                (a) =>
                  a.name !== "class" &&
                  a.name !== "style" &&
                  !a.name.startsWith("data-antgo-") &&
                  !(sdkSelect && ["dir", "lang"].includes(a.name)) &&
                  !(
                    a.name === "id" &&
                    ((node.getAttribute("data-testid") === owner && a.value === `${owner}-root`) ||
                      (options && a.value === `${owner}-options`) ||
                      (select && a.value === `${owner}-size-root`))
                  ),
              )
              .map((a) => ({
                name: a.name,
                namespace: a.namespaceURI,
                localName: a.localName,
                value: a.value,
              }))
              .sort((a, b) => a.name.localeCompare(b.name)),
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            value: node instanceof HTMLInputElement ? node.value : null,
            input,
            sdkID,
            css: css(node),
            before: css(node, "::before"),
            after: css(node, "::after"),
            children,
          },
        ];
      };
      return owners.map((id) => {
        const root = document.querySelector(`[data-testid="${id}"]`);
        if (!root) throw Error(`missing Pagination ${id}`);
        return view(root, id)[0];
      });
    },
    { owners: ids[profile], namespace, elementIDPrefix },
  );
}
function comparable(actual: View, expected: View) {
  if (actual.sdkID !== undefined) {
    expect(expected.sdkID).toBeUndefined();
    expect(expected.attrs?.find((attr) => attr.name === "id")).toBeUndefined();
    actual.attrs = actual.attrs?.filter(
      (attr) => !(attr.name === "id" && attr.value === actual.sdkID),
    );
  }
  delete actual.sdkID;
  delete expected.sdkID;
  for (const node of [actual, expected])
    if (node.input) node.classes = node.classes?.filter((name) => name !== "ant-input-css-var");
  for (const role of ["css", "before", "after"] as const) {
    const a = actual[role],
      b = expected[role];
    if (!a || !b) continue;
    // Input no longer emits private --antgo-input-* variables. Every
    // declaration, including each pseudo element, must match the native one.
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  }
  actual.children?.forEach((child, i) => {
    if (expected.children?.[i]) comparable(child, expected.children[i]);
  });
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await stable(page);
  await stable(oracle);
  const actual = await inspect(page, profile),
    expected = await inspect(oracle, profile),
    a = structuredClone(actual),
    b = structuredClone(expected);
  await writeFile(
    test.info().outputPath(`${label}.json`),
    JSON.stringify({ actual, expected }, null, 2),
  );
  a.forEach((node, i) => {
    if (b[i]) comparable(node, b[i]);
  });
  expect(a, label).toEqual(b);
}
async function healthy(
  page: Page,
  oracle: Awaited<ReturnType<typeof native>>,
  audit: Awaited<ReturnType<typeof open>>,
  profile: Profile,
) {
  const expected = await oracle.page.evaluate(
      () => (window as unknown as OracleWindow).paginationOracle.events,
    ),
    callbacks = () =>
      audit.ledger
        .filter((e) => e.path.startsWith(`/events/pagination/${profile}/`))
        .map((e) => ({ name: e.path.split("/").at(-1), data: e.envelope.data }));
  await expect.poll(callbacks).toEqual(expected);
  await expect.poll(() => audit.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
  await writeFile(
    test.info().outputPath("http.json"),
    JSON.stringify({ ledger: audit.ledger, expected }, null, 2),
  );
  for (const entry of audit.ledger) {
    expect(entry.status).toBe(200);
    expect(entry.failure).toBeUndefined();
    const response = JSON.parse(entry.body as string);
    expect(response.request).toBe(entry.envelope.request);
    expect(response.outcome).toBe("ok");
  }
  expect(audit.errors).toEqual([]);
  expect(oracle.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as OracleWindow).paginationAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.getElementById("antgo-config");
      if (!(config instanceof HTMLScriptElement) || !config.nonce)
        throw Error("missing page nonce");
      return [...document.querySelectorAll("style")].every(
        (node) => node.nonce === config.nonce && node.sheet !== null,
      );
    }),
  ).toBe(true);
}
const root = (page: Page, id: string) => page.getByTestId(id);
async function remember(page: Page, id: string) {
  return page.locator(`#${id}`).evaluate((node) => {
    const w = window as unknown as OracleWindow;
    w.paginationNodes ??= {};
    w.paginationNodes[node.id] = node;
    return {
      identity: {
        id: node.id,
        component: (node as HTMLElement).dataset.antgoComponent,
        key: (node as HTMLElement).dataset.antgoStateKey,
      },
      value: (node as HTMLInputElement).value,
    };
  });
}
async function sameNode(page: Page, id: string, same = true) {
  expect(
    await page
      .locator(`#${id}`)
      .evaluate((node) => (window as unknown as OracleWindow).paginationNodes[node.id] === node),
  ).toBe(same);
  await expect(page.locator(`#${id}`)).toHaveCount(1);
}

test("Pagination @smoke default, jump pages, controlled values and semantics", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const audit = await open(page, "basic"),
    oracle = await native(page, "basic");
  await compare(page, oracle.page, "basic", "basic-initial");
  for (const side of [page, oracle.page]) {
    await root(side, "pagination-basic").locator(".ant-pagination-next").click();
    await expect(root(side, "pagination-basic").locator(".ant-pagination-item-active")).toHaveText(
      "7",
    );
    await root(side, "pagination-basic").locator(".ant-pagination-jump-next").click();
    await expect(root(side, "pagination-basic").locator(".ant-pagination-item-active")).toHaveText(
      "12",
    );
    await root(side, "pagination-locked").locator(".ant-pagination-item-5").click();
    await expect(root(side, "pagination-locked").locator(".ant-pagination-item-active")).toHaveText(
      "4",
    );
  }
  await compare(page, oracle.page, "basic", "basic-chosen");
  await healthy(page, oracle, audit, "basic");
});
test("Pagination dual Bind, actual Select size changer and Region props preserve draft", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const audit = await open(page, "model"),
    oracle = await native(page, "model");
  await compare(page, oracle.page, "model", "model-initial");
  for (const side of [page, oracle.page]) {
    await side.locator("#pagination-model-draft").fill("edited draft");
    await remember(side, "pagination-model-draft");
    const select = root(side, "pagination-model").locator(".ant-select");
    await select.locator('input[role="combobox"]').focus();
    await select.locator('input[role="combobox"]').press("ArrowDown");
    await expect(select.locator('input[role="combobox"]')).toHaveAttribute("aria-expanded", "true");
    // The trigger's ResizeObserver freezes placement during the enter motion.
    // Compare a selection from two fully opened dropdowns.
    const dropdown = side.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await expect(dropdown).toHaveCSS("transform", "none");
    await expect(dropdown).not.toHaveClass(/-(?:appear|enter|leave)(?:-|\s|$)/);
    await side
      .locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option")
      .filter({ hasText: "20 条/页" })
      .click();
    await expect(select.locator('input[role="combobox"]')).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // The label change can resize the trigger before or after rc-trigger's
    // leave commit. Reopen on the new value and verify its stable alignment
    // before the Region captures the closed popup.
    const combo = select.locator('input[role="combobox"]');
    await expect(dropdown).toHaveCount(0);
    await combo.press("ArrowDown");
    await expect(combo).toHaveAttribute("aria-expanded", "true");
    await expect(dropdown).toHaveCSS("transform", "none");
    await expect(dropdown).not.toHaveClass(/-(?:appear|enter|leave)(?:-|\s|$)/);
    const width = await select.evaluate((node) => node.getBoundingClientRect().width);
    await expect(dropdown).toHaveCSS("--arrow-x", `${width / 2}px`);
    await combo.press("Escape");
    await expect(combo).toHaveAttribute("aria-expanded", "false");
    await expect(dropdown).toHaveCount(0);
    await root(side, "pagination-model").locator(".ant-pagination-item-3").click();
    await sameNode(side, "pagination-model-draft");
    await side.locator("#pagination-model-draft").focus();
    await side
      .locator("#pagination-model-draft")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 6));
  }
  // Programmatic refresh keeps the child's focus/selection as the transaction baseline.
  await page.locator("#pagination-model-refresh").dispatchEvent("click");
  await oracle.page.evaluate(() => (window as unknown as OracleWindow).paginationOracle.refresh());
  await expect(root(page, "pagination-model")).toHaveAttribute("data-version", "refresh");
  for (const side of [page, oracle.page]) {
    await expect(side.locator("#pagination-model-draft")).toHaveValue("edited draft");
    await expect(side.locator("#pagination-model-draft")).toBeFocused();
    expect(
      await side
        .locator("#pagination-model-draft")
        .evaluate((n) => [
          (n as HTMLInputElement).selectionStart,
          (n as HTMLInputElement).selectionEnd,
        ]),
    ).toEqual([2, 6]);
    await expect(root(side, "pagination-model").locator(".ant-pagination-item-active")).toHaveText(
      "3",
    );
  }
  // The native Select retains the previous hidden list until reopened.
  // Compare the live options and return both controls to the closed state.
  for (const side of [page, oracle.page]) {
    const combo = root(side, "pagination-model").getByRole("combobox");
    await combo.press("ArrowDown");
    const panel = side.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden)");
    await expect(panel.locator(".ant-select-item-option-content")).toHaveText([
      "50 条/页",
      "20 条/页",
      "10 条/页",
    ]);
    await expect(panel.locator(".ant-select-item-option-selected")).toHaveText("20 条/页");
    await combo.press("Escape");
    await expect(panel).toHaveCount(0);
  }
  await compare(page, oracle.page, "model", "model-refreshed");
  await healthy(page, oracle, audit, "model");
});
test("Pagination RTL quick and simple inputs use real Enter and arrow keys", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const audit = await open(page, "keyboard"),
    oracle = await native(page, "keyboard");
  await compare(page, oracle.page, "keyboard", "keyboard-initial");
  for (const side of [page, oracle.page]) {
    const quick = root(side, "pagination-quick").locator(
        ".ant-pagination-options-quick-jumper input",
      ),
      simple = root(side, "pagination-simple").locator(".ant-pagination-simple-pager input");
    await quick.fill("8");
    await quick.press("Enter");
    await expect(quick).toHaveValue("");
    await expect(root(side, "pagination-quick").locator(".ant-pagination-item-active")).toHaveText(
      "8",
    );
    await simple.fill("5");
    await simple.press("Enter");
    await simple.press("ArrowUp");
    await expect(simple).toHaveValue("4");
    await expect(simple).toBeFocused();
  }
  await compare(page, oracle.page, "keyboard", "keyboard-entered");
  await healthy(page, oracle, audit, "keyboard");
});
test("Pagination Go Query renderer preserves logical child state and cleans its Region", {
  tag: "@chromium-only",
}, async ({ page }) => {
  const audit = await open(page, "renderer"),
    oracle = await native(page, "renderer");
  await compare(page, oracle.page, "renderer", "renderer-initial");
  const before = await remember(page, "pagination-renderer-input");
  expect(before.identity).toMatchObject({ id: "pagination-renderer-input", component: "input" });
  expect(before.identity.key).toBeTruthy();
  for (const side of [page, oracle.page]) {
    await side.locator("#pagination-renderer-input").fill("edited Go");
    await side
      .locator("#pagination-renderer-input")
      .evaluate((n) => (n as HTMLInputElement).setSelectionRange(1, 5));
    if (side === oracle.page) await remember(side, "pagination-renderer-input");
    // A programmatic page command preserves the focused child as the Query baseline.
    await root(side, "pagination-renderer")
      .locator(".ant-pagination-item-2 > a")
      .dispatchEvent("click");
  }
  await expect(root(page, "pagination-renderer").locator(".render-range")).toHaveText("11-20 / 95");
  await expect
    .poll(
      () =>
        audit.ledger.filter((e) => e.path === "/queries/pagination/renderer" && e.finished).length,
    )
    .toBe(1);
  // A Go Query replaces its ordinary Region; logical identity and child state survive.
  await sameNode(page, "pagination-renderer-input", false);
  await sameNode(oracle.page, "pagination-renderer-input");
  expect(
    await page.locator("#pagination-renderer-input").evaluate((node) => ({
      id: node.id,
      component: (node as HTMLElement).dataset.antgoComponent,
      key: (node as HTMLElement).dataset.antgoStateKey,
    })),
  ).toEqual(before.identity);
  for (const side of [page, oracle.page]) {
    await expect(side.locator("#pagination-renderer-input")).toHaveValue("edited Go");
    await expect(side.locator("#pagination-renderer-input")).toBeFocused();
    expect(
      await side
        .locator("#pagination-renderer-input")
        .evaluate((n) => [
          (n as HTMLInputElement).selectionStart,
          (n as HTMLInputElement).selectionEnd,
        ]),
    ).toEqual([1, 5]);
  }
  await compare(page, oracle.page, "renderer", "renderer-query");
  await page.locator("#pagination-renderer-remove").click();
  await oracle.page.locator("#pagination-renderer-remove").click();
  for (const side of [page, oracle.page]) {
    await expect(root(side, "pagination-renderer")).toHaveCount(0);
    await expect(side.locator("#pagination-renderer-input")).toHaveCount(0);
    await expect(side.locator("#pagination-renderer-region")).toHaveText("removed");
  }
  await healthy(page, oracle, audit, "renderer");
});

test("Pagination returning to the rendered page rejects a delayed query and accepts the next change", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const fetch = window.fetch;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const gate = { pending: false, aborted: false, received: 0, release };
    Object.assign(window, { pageGate: gate });
    window.fetch = async function (...args) {
      const response = await fetch.apply(this, args);
      if (
        new URL(response.url).pathname === "/queries/pagination/renderer" &&
        ++gate.received === 1
      ) {
        const signal = args[1]?.signal;
        if (!signal) throw Error("renderer request lacks cancellation signal");
        gate.pending = true;
        await barrier;
        gate.aborted = signal.aborted;
        gate.pending = false;
      }
      return response;
    };
  });
  const audit = await open(page, "renderer");
  const pager = root(page, "pagination-renderer");
  const editor = page.locator("#pagination-renderer-input");
  await editor.fill("saved draft");
  await pager.locator(".ant-pagination-item-2 > a").dispatchEvent("click");
  type GateWindow = Window & {
    pageGate: { pending: boolean; aborted: boolean; received: number; release: () => void };
  };
  await expect
    .poll(() => page.evaluate(() => (window as unknown as GateWindow).pageGate.pending))
    .toBe(true);
  await pager.locator(".ant-pagination-item-1 > a").dispatchEvent("click");
  await page.evaluate(() => (window as unknown as GateWindow).pageGate.release());
  await expect
    .poll(() => page.evaluate(() => (window as unknown as GateWindow).pageGate.aborted))
    .toBe(true);
  await expect(pager).not.toHaveAttribute("aria-busy", "true");
  await expect(pager.locator(".render-range")).toHaveText("1-10 / 95");
  await pager.locator(".ant-pagination-item-3 > a").dispatchEvent("click");
  await expect(pager.locator(".render-range")).toHaveText("21-30 / 95");
  await expect(editor).toHaveValue("saved draft");
  await expect(editor).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as GateWindow).pageGate.received)).toBe(2);
  expect(audit.errors).toEqual([]);
});

test("Pagination preserves the focused page when a keyboard query replaces its Region", async ({
  page,
}) => {
  const audit = await open(page, "renderer");
  const pager = root(page, "pagination-renderer");
  const second = pager.locator(".ant-pagination-item-2 > a");
  await second.focus();
  await second.press("Enter");
  await expect(pager.locator(".render-range")).toHaveText("11-20 / 95");
  await expect(second).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(pager.locator(".ant-pagination-item-3 > a")).toBeFocused();
  expect(audit.errors).toEqual([]);
});
