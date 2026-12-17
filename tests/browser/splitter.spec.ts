import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Profile = "basic" | "lazy" | "collapse" | "model" | "motion";
type Entry = { name: string; data: unknown };
type Environment = { css: Record<string, string>; x: number; y: number; lang: string };
type AuditWindow = Window & {
  splitterAudit: { errors: string[]; csp: string[] };
  splitterNodes: Record<string, Element | null>;
  splitterOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    reset(): void;
    refresh(): void;
  };
};
const nativeErrors = new WeakMap<Page, string[]>();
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
      contents: `
import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{ConfigProvider,Splitter,Input}from'antd';import zhCN from'antd/locale/zh_CN';
const h=React.createElement,events=[];let reset,refresh;const log=(name,data)=>events.push({name,data:structuredClone(data)});
function View({profile}){const[sizes,setSizes]=React.useState([200,440]),[updated,setUpdated]=React.useState(false);reset=()=>setSizes([180,460]);refresh=()=>setUpdated(true);
const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'splitter-audit'}},splitter:{className:'splitter-provider',style:{letterSpacing:'0.2px'},classNames:{panel:'splitter-provider-panel'},styles:{panel:{backgroundColor:'rgb(248, 249, 250)'}}}};
const p={style:{width:'640px',height:updated?'260px':'240px'},classNames:{root:'splitter-local-root',dragger:{default:'splitter-local-dragger',active:'splitter-local-active'}},styles:{panel:{padding:'12px'},dragger:{default:{backgroundColor:'rgb(230, 232, 235)'},active:{backgroundColor:'rgb(120, 160, 220)'}}},onResizeStart:v=>log('start',v),onResize:v=>{log('resize',v);if(profile==='model')setSizes(v);},onResizeEnd:v=>log('end',v),onCollapse:(collapsed,sizes)=>log('collapse',{collapsed,sizes}),onDraggerDoubleClick:i=>log('double',i)};let panels;
const input=(id,initial)=>h(Input,{id,defaultValue:initial,style:{width:'140px'}});
if(profile==='basic'){provider.direction='rtl';panels=[h(Splitter.Panel,{key:'a',defaultSize:'25%',min:80,max:'50%'},'First'),h(Splitter.Panel,{key:'b',defaultSize:'50%',min:120,max:'65%'},'Second'),h(Splitter.Panel,{key:'c',min:64},'Third')];}
else if(profile==='lazy'){p.orientation='vertical';p.lazy=true;p.style.height='360px';p.draggerIcon=h('span',{id:'splitter-dragger-icon'},'⋯');panels=[h(Splitter.Panel,{key:'a',defaultSize:120,min:80,max:200},'Top'),h(Splitter.Panel,{key:'b',min:120},'Bottom')];}
else if(profile==='collapse'){p.collapsible={motion:true};panels=[h(Splitter.Panel,{key:'a',defaultSize:'40%',collapsible:{end:true,showCollapsibleIcon:true}},input('splitter-kept','kept')),h(Splitter.Panel,{key:'b',collapsible:{start:true,showCollapsibleIcon:true},destroyOnHidden:true},input('splitter-destroyed','destroyed'))];}
else panels=[h(Splitter.Panel,{key:'a',size:sizes[0],min:80},input('splitter-draft','draft')),h(Splitter.Panel,{key:'b',size:sizes[1],min:120},updated?'Updated':'Original')];
return h(ConfigProvider,provider,h(Splitter,p,...panels));}
window.splitterOracle={events,mount(profile,env){document.documentElement.lang=env.lang;const holder=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))holder.style.setProperty(n,v);Object.assign(holder.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:'640px'});flushSync(()=>createRoot(holder).render(h(View,{profile})));},reset(){flushSync(reset);},refresh(){flushSync(refresh);}};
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
  name: string;
  callback: boolean;
  envelope: Record<string, unknown>;
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    ledger: HTTPEntry[] = [];
  const relevant = (url: string) => {
    const p = new URL(url).pathname;
    return (
      p.startsWith(`/events/splitter/${profile}/`) ||
      p === "/actions/splitter/refresh" ||
      p === "/actions/splitter/motion/refresh"
    );
  };
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, errors));
  page.on("request", (r) => {
    if (r.method() !== "POST" || !relevant(r.url())) return;
    ledger.push({
      name: new URL(r.url()).pathname.split("/").at(-1) ?? "",
      callback: new URL(r.url()).pathname.startsWith("/events/"),
      envelope: r.postDataJSON(),
      finished: false,
    });
  });
  const entry = (r: { postDataJSON(): unknown }) => {
    const raw = r.postDataJSON() as { request: string },
      found = ledger.find((e) => e.envelope.request === raw.request);
    if (!found) throw Error("missing Splitter HTTP request");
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
      entry(r).failure = r.failure()?.errorText ?? "missing request failure";
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).splitterAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/splitter?audit=splitter&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, ledger };
}

const root = (page: Page) => page.locator(".ant-splitter");
const dragger = (page: Page, index = 0) =>
  root(page).locator(".ant-splitter-bar-dragger").nth(index);
const panel = (page: Page, index: number) =>
  root(page).locator(":scope > .ant-splitter-panel").nth(index);
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#splitter-audit-host").evaluate((node): Environment => {
    const s = getComputedStyle(node),
      r = node.getBoundingClientRect(),
      names = [
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "letter-spacing",
        "color",
        "direction",
        "box-sizing",
        ...[...s].filter((n) => n.startsWith("--")),
      ];
    return {
      css: Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n)])),
      x: r.x,
      y: r.y,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage(),
    errors: string[] = [];
  nativeErrors.set(oracle, errors);
  oracle.on("pageerror", (e) => errors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, errors));
  await oracle.setContent(
    '<!doctype html><html><head></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).splitterOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function stable(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect
    .poll(() =>
      root(page).evaluate(
        (node) =>
          node.getAnimations({ subtree: true }).filter((a) => {
            const t = a.effect?.getComputedTiming();
            return t && Number.isFinite(t.endTime) && (a.pending || a.playState === "running");
          }).length,
      ),
    )
    .toBe(0);
}
const inputExtras = [
  "--antgo-input-active-border",
  "--antgo-input-affix",
  "--antgo-input-border",
  "--antgo-input-filled-bg",
  "--antgo-input-filled-hover",
  "--antgo-input-filled-text",
  "--antgo-input-hover-border",
  "--antgo-input-shadow",
  "--antgo-input-status-text",
];
async function inspect(page: Page) {
  return root(page).evaluate((root, inputExtras) => {
    const sdk = root instanceof HTMLElement && root.dataset.antgoComponent === "splitter";
    if (sdk && root.id !== "splitter-audit") throw Error("unexpected Splitter owner");
    const inputSources = new Map([
      ["splitter-kept", 0],
      ["splitter-destroyed", 1],
      ["splitter-draft", 0],
    ]);
    const sourceInput = (node: Element) => {
      if (!(node instanceof HTMLInputElement)) return false;
      const panelIndex = inputSources.get(node.id);
      return (
        panelIndex !== undefined &&
        root.querySelectorAll(":scope > .ant-splitter-panel")[panelIndex] === node.parentElement &&
        node.type === "text" &&
        node.classList.contains("ant-input") &&
        node.classList.contains("ant-input-outlined")
      );
    };
    const collapseIcon = (node: Element) => {
      if (!sdk || !(node instanceof HTMLSpanElement)) return false;
      const holder = node.parentElement,
        button = holder?.parentElement,
        bar = button?.parentElement,
        direction = button?.dataset.antgoSplitterCollapse,
        vertical = root.classList.contains("ant-splitter-vertical"),
        svg = node.firstElementChild;
      let name = direction === "start" ? "left" : "right";
      if (vertical) name = direction === "start" ? "up" : "down";
      return (
        (direction === "start" || direction === "end") &&
        button?.dataset.antgoSplitterOwner === root.id &&
        button.getAttribute("role") === "button" &&
        button.getAttribute("aria-label") ===
          (direction === "start" ? "切换起始面板" : "切换结束面板") &&
        bar?.dataset.antgoSplitterOwner === root.id &&
        bar.parentElement === root &&
        /^(0|[1-9][0-9]*)$/.test(bar.dataset.antgoSplitterBar ?? "") &&
        button.dataset.antgoSplitterIndex === bar.dataset.antgoSplitterBar &&
        holder?.classList.contains("ant-splitter-bar-collapse-icon") &&
        holder.classList.contains(`ant-splitter-bar-collapse-${direction}`) &&
        holder.children.length === 1 &&
        node.dataset.antgoIcon === name &&
        node.getAttribute("role") === "img" &&
        node.getAttribute("aria-label") === name &&
        node.classList.contains("anticon") &&
        node.classList.contains(`anticon-${name}`) &&
        node.children.length === 1 &&
        svg instanceof SVGSVGElement &&
        svg.getAttribute("data-icon") === name
      );
    };
    const owned = (node: Element) => {
      if (node === root) return sdk;
      if (!(node instanceof HTMLElement)) return false;
      if (node.dataset.antgoSplitterOwner !== undefined) {
        if (!sdk || node.dataset.antgoSplitterOwner !== root.id)
          throw Error("invalid Splitter part owner");
        return true;
      }
      if (
        node.dataset.antgoComponent === "input" &&
        ["splitter-kept", "splitter-destroyed", "splitter-draft"].includes(node.id)
      ) {
        if (!sourceInput(node)) throw Error("invalid Splitter Input source");
        return true;
      }
      return (
        node.id === "splitter-dragger-icon" &&
        node.tagName === "SPAN" &&
        node.dataset.antgoComponent === "element"
      );
    };
    const css = (node: Element, pseudo?: string) => {
      const s = getComputedStyle(node, pseudo),
        result = Object.fromEntries([...s].map((n) => [n, s.getPropertyValue(n)]));
      if (node instanceof HTMLInputElement && owned(node)) {
        const actual = Object.keys(result)
          .filter((n) => n.startsWith("--antgo-input-"))
          .sort();
        if (actual.length && JSON.stringify(actual) !== JSON.stringify([...inputExtras].sort()))
          throw Error("unexpected Input private CSS variables");
        for (const n of actual) delete result[n];
      }
      return result;
    };
    const shape = (node: Node): unknown => {
      if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
      if (node instanceof HTMLTemplateElement) {
        const panel = node.dataset.antgoSplitterPanelSource,
          icon = node.dataset.antgoSplitterIconSource,
          index = node.dataset.antgoSplitterIndex;
        if (
          !owned(node) ||
          node.parentElement !== root ||
          !(
            (panel !== undefined && /^(0|[1-9][0-9]*)$/.test(panel) && icon === undefined) ||
            ((icon === "start" || icon === "end") &&
              panel === undefined &&
              index !== undefined &&
              /^(0|[1-9][0-9]*)$/.test(index))
          )
        )
          throw Error("unexpected Splitter template");
        return null;
      }
      const isOwned = owned(node),
        classes = [...node.classList].sort();
      if (sourceInput(node)) {
        const index = classes.indexOf("ant-input-css-var");
        if (index >= 0) classes.splice(index, 1);
      }
      const attrs = [...node.attributes]
        .filter((a) => {
          if (a.name === "style" || a.name === "class") return false;
          if (a.name === "id" && node === root && sdk) return false;
          if (a.name === "data-antgo-icon" && collapseIcon(node)) return false;
          if (a.name.startsWith("data-antgo-")) {
            if (!isOwned) throw Error(`unowned SDK attribute ${a.name}`);
            return false;
          }
          return true;
        })
        .map((a) => ({
          name: a.name,
          namespace: a.namespaceURI,
          localName: a.localName,
          value: a.value,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const children: unknown[] = [];
      for (const child of node.childNodes) {
        const next = shape(child);
        if (next === null) continue;
        const previous = children.at(-1) as { kind?: number; text?: string } | undefined,
          text = next as { kind?: number; text?: string };
        if (previous?.kind === 3 && text.kind === 3)
          previous.text = (previous.text ?? "") + (text.text ?? "");
        else children.push(next);
      }
      const r = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        namespace: node.namespaceURI,
        attrs,
        classes,
        value: node instanceof HTMLInputElement ? node.value : null,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
        children,
      };
    };
    return shape(root);
  }, inputExtras);
}
async function compare(page: Page, oracle: Page, label: string) {
  await stable(page);
  await stable(oracle);
  const actual = await inspect(page),
    expected = await inspect(oracle),
    file = test.info().outputPath(`splitter-${label}.json`);
  await writeFile(file, JSON.stringify({ actual, expected }, null, 2));
  expect(actual, label).toEqual(expected);
}
async function healthy(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).splitterOracle.events,
  );
  await expect.poll(() => audit.ledger.filter((e) => e.callback).length).toBe(expected.length);
  await expect.poll(() => audit.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
  expect(
    audit.ledger.filter((e) => e.callback).map((e) => ({ name: e.name, data: e.envelope.data })),
  ).toEqual(expected);
  for (const entry of audit.ledger) {
    expect(entry.failure).toBeUndefined();
    expect(entry.status).toBe(200);
    const response = JSON.parse(entry.body as string);
    expect(response.outcome).toBe("ok");
    for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
      expect(response[key]).toEqual(entry.envelope[key]);
  }
  expect(audit.errors).toEqual([]);
  expect(nativeErrors.get(oracle)).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).splitterAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("head style")].every(
          (s) => s.nonce === config.nonce && s.sheet !== null && s.isConnected,
        )
      );
    }),
  ).toBe(true);
  await writeFile(
    test.info().outputPath("splitter-http-ledger.json"),
    JSON.stringify({ ledger: audit.ledger, expected }, null, 2),
  );
}
async function beginDrag(page: Page, oracle: Page, index: number, dx: number, dy: number) {
  for (const side of [page, oracle]) {
    const box = await dragger(side, index).boundingBox();
    if (!box) throw Error("missing Splitter dragger geometry");
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await side.mouse.move(x, y);
    await side.mouse.down();
    await side.mouse.move(x + dx, y + dy);
  }
}
async function remember(page: Page, ids: string[]) {
  await page.evaluate((ids) => {
    (window as unknown as AuditWindow).splitterNodes = Object.fromEntries(
      ids.map((id) => [id, document.getElementById(id)]),
    );
  }, ids);
}
async function retained(page: Page, id: string) {
  return page.evaluate(
    (id) => (window as unknown as AuditWindow).splitterNodes[id] === document.getElementById(id),
    id,
  );
}

test("Splitter three panels, RTL constraints and resize callbacks match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "basic"),
    oracle = await native(page, "basic");
  await compare(page, oracle, "rtl-initial");
  await beginDrag(page, oracle, 0, 300, 0);
  await compare(page, oracle, "rtl-constrained-active");
  for (const side of [page, oracle]) await side.mouse.up();
  await compare(page, oracle, "rtl-resized");
  await healthy(page, oracle, audit);
  expect(audit.ledger.filter((e) => e.callback).map((e) => e.name)).toEqual([
    "start",
    "resize",
    "end",
  ]);
  await oracle.close();
});
test("Splitter vertical lazy preview commits on release and doubleclick sends index", async ({
  page,
}) => {
  const audit = await open(page, "lazy"),
    oracle = await native(page, "lazy");
  await compare(page, oracle, "lazy-initial");
  const initial = await panel(page, 0).boundingBox();
  await beginDrag(page, oracle, 0, 0, 180);
  await compare(page, oracle, "lazy-preview");
  expect(await panel(page, 0).boundingBox()).toEqual(initial);
  expect(audit.ledger.filter((e) => e.callback && e.name === "resize")).toHaveLength(0);
  for (const side of [page, oracle]) await side.mouse.up();
  await compare(page, oracle, "lazy-committed");
  for (const side of [page, oracle]) await dragger(side).dispatchEvent("dblclick");
  await healthy(page, oracle, audit);
  expect(audit.ledger.filter((e) => e.callback).map((e) => e.name)).toEqual([
    "start",
    "end",
    "double",
  ]);
  expect(audit.ledger.find((e) => e.name === "double")?.envelope.data).toBe(0);
  await oracle.close();
});
test("Splitter collapse Enter and Space preserve kept content and reset destroyed content", async ({
  page,
}) => {
  const audit = await open(page, "collapse"),
    oracle = await native(page, "collapse");
  for (const side of [page, oracle]) {
    await side.locator("#splitter-kept").fill("kept draft");
    await side.locator("#splitter-destroyed").fill("destroyed draft");
    await remember(side, ["splitter-kept", "splitter-destroyed"]);
    await root(side).getByRole("button", { name: "切换起始面板", exact: true }).press("Enter");
  }
  await compare(page, oracle, "collapse-kept");
  for (const side of [page, oracle]) {
    expect(await retained(side, "splitter-kept")).toBe(true);
    await root(side).getByRole("button", { name: "切换结束面板", exact: true }).press("Space");
  }
  await compare(page, oracle, "expanded-kept");
  for (const side of [page, oracle]) {
    await expect(side.locator("#splitter-kept")).toHaveValue("kept draft");
    await root(side).getByRole("button", { name: "切换结束面板", exact: true }).press("Enter");
    await expect(side.locator("#splitter-destroyed")).toHaveCount(0);
  }
  await compare(page, oracle, "collapse-destroyed");
  for (const side of [page, oracle])
    await root(side).getByRole("button", { name: "切换起始面板", exact: true }).press("Space");
  await compare(page, oracle, "expanded-destroyed");
  for (const side of [page, oracle]) {
    await expect(side.locator("#splitter-destroyed")).toHaveValue("destroyed");
    expect(await retained(side, "splitter-destroyed")).toBe(false);
    expect(await retained(side, "splitter-kept")).toBe(true);
  }
  await healthy(page, oracle, audit);
  expect(audit.ledger.filter((e) => e.name === "collapse")).toHaveLength(4);
  await oracle.close();
});
test("Splitter Bind keeps real Go Input drafts through resize, model commands and Region", async ({
  page,
}) => {
  const audit = await open(page, "model"),
    oracle = await native(page, "model");
  for (const side of [page, oracle]) {
    await side.locator("#splitter-draft").fill("local draft");
    await remember(side, ["splitter-draft"]);
  }
  await beginDrag(page, oracle, 0, 60, 0);
  for (const side of [page, oracle]) {
    await side.mouse.up();
    expect(await retained(side, "splitter-draft")).toBe(true);
  }
  await compare(page, oracle, "bound-resized");
  await page.locator("#splitter-reset").click();
  await oracle.evaluate(() => (window as unknown as AuditWindow).splitterOracle.reset());
  await compare(page, oracle, "bound-model-command");
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/actions/splitter/refresh",
  );
  await page.locator("#splitter-refresh").click();
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).splitterOracle.refresh());
  await expect(panel(page, 1)).toHaveText("Updated");
  for (const side of [page, oracle])
    await expect(side.locator("#splitter-draft")).toHaveValue("local draft");
  await compare(page, oracle, "bound-region");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Splitter Region keeps the live flex-basis clock and finishes at the bound sizes", async ({
  page,
}) => {
  const audit = await open(page, "motion");
  await expect(panel(page, 0)).toHaveCSS("flex-basis", "200px");
  await page.evaluate(() => {
    const seen = new WeakSet<Element>();
    const original = document.getElementById("splitter-audit");
    document.addEventListener("transitionrun", (event) => {
      if (
        event.propertyName !== "flex-basis" ||
        !(event.target instanceof HTMLElement) ||
        !original?.contains(event.target) ||
        seen.has(event.target)
      )
        return;
      for (const motion of event.target.getAnimations()) {
        if (!(motion instanceof CSSTransition) || motion.transitionProperty !== "flex-basis")
          continue;
        seen.add(event.target);
        motion.pause();
        motion.currentTime = 75;
      }
    });
  });
  const clock = () =>
    panel(page, 0).evaluate((node) => {
      const motion = node
        .getAnimations()
        .find((item) => item instanceof CSSTransition && item.transitionProperty === "flex-basis");
      return {
        basis: getComputedStyle(node).flexBasis,
        time: motion?.currentTime,
        paused: motion?.playState === "paused",
      };
    });
  await page.locator("#splitter-reset").click();
  await expect.poll(clock).toMatchObject({ time: 75, paused: true });
  const before = await clock();
  await page.locator("#splitter-refresh").click();
  await expect(panel(page, 1)).toHaveText("Updated");
  await expect.poll(clock).toEqual(before);
  await root(page).evaluate((node) => {
    for (const motion of node.getAnimations({ subtree: true }))
      if (motion instanceof CSSTransition && motion.transitionProperty === "flex-basis")
        motion.finish();
  });
  await expect(panel(page, 0)).toHaveCSS("flex-basis", "180px");
  await expect(panel(page, 1)).toHaveCSS("flex-basis", "460px");
  await expect(page.locator('style[data-antgo-component-style$=":layout-start"]')).toHaveCount(0);
  expect(audit.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).splitterAudit)).toEqual({
    errors: [],
    csp: [],
  });
});

test("Splitter reverses drag while ResizeObserver reconciles synchronous container changes", async ({
  page,
}) => {
  const audit = await open(page, "basic"),
    oracle = await native(page, "basic");
  const sides = [page, oracle];
  const samples = [];
  for (const side of sides) {
    await stable(side);
    const box = await dragger(side).boundingBox();
    if (!box) throw Error("missing live Splitter dragger");
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await side.mouse.move(x, y);
    await side.mouse.down();
    const observed = [];
    for (const [width, offset] of [
      [512, 68],
      [700, -104],
      [480, 120],
      [640, -48],
    ] as const) {
      // Apply the resize from the same event dispatch as the drag update, before RO runs.
      await root(side).evaluate((_node, width) => {
        const sheet = document.createElement("style");
        sheet.nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce ?? "";
        document.head.append(sheet);
        window.addEventListener(
          "mousemove",
          () => {
            sheet.textContent = `.ant-splitter { width:${width}px !important }`;
          },
          { once: true, capture: true },
        );
      }, width);
      await side.mouse.move(x + offset, y);
      await expect(root(side)).toHaveCSS("width", `${width}px`);
      await stable(side);
      observed.push(
        await root(side).evaluate((node) =>
          [...node.querySelectorAll(".ant-splitter-panel,[role=separator]")].map((child) => ({
            width: child.getBoundingClientRect().width,
            basis: getComputedStyle(child).flexBasis,
            now: child.getAttribute("aria-valuenow"),
            min: child.getAttribute("aria-valuemin"),
            max: child.getAttribute("aria-valuemax"),
          })),
        ),
      );
    }
    await side.mouse.up();
    samples.push(observed);
  }
  expect(samples[0]).toEqual(samples[1]);
  await compare(page, oracle, "resize-after-reversals");
  await healthy(page, oracle, audit);
  expect(audit.ledger.filter((e) => e.callback).map((e) => e.name)).toEqual([
    "start",
    "resize",
    "resize",
    "resize",
    "resize",
    "end",
  ]);
});

for (const profile of ["basic", "lazy"] as const)
  test(`Splitter trusted touch reversals preserve ${profile} bounds and callback order`, {
    tag: "@chromium-only",
  }, async ({ page }) => {
    // Both implementations consume pageY. Match the non-scrolling React host so
    // a vertical gesture is not partly consumed by the docs page's own scroll.
    if (profile === "lazy") await page.setViewportSize({ width: 1440, height: 2000 });
    const audit = await open(page, profile),
      oracle = await native(page, profile);
    if (profile === "lazy") await oracle.setViewportSize({ width: 1440, height: 2000 });
    for (const side of [page, oracle]) {
      await stable(side);
      const box = await dragger(side).boundingBox();
      if (!box) throw Error("missing touch target");
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const cdp = await side.context().newCDPSession(side);
      try {
        await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y, id: 1 }],
        });
        await expect(dragger(side)).toHaveClass(/ant-splitter-bar-dragger-active/);
        for (const delta of [120, -64, 48]) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [
              {
                x: x + (profile === "basic" ? delta : 0),
                y: y + (profile === "lazy" ? delta : 0),
                id: 1,
              },
            ],
          });
          await stable(side);
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await expect(dragger(side)).not.toHaveClass(/ant-splitter-bar-dragger-active/);
        expect(await side.evaluate(() => scrollY)).toBe(0);
        if (profile === "lazy") await expect(panel(side, 0)).toHaveCSS("flex-basis", "168px");
      } finally {
        await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
        await cdp.detach();
      }
    }
    await compare(page, oracle, `touch-${profile}`);
    await healthy(page, oracle, audit);
    expect(audit.ledger.filter((e) => e.callback).map((e) => e.name)).toEqual(
      profile === "lazy" ? ["start", "end"] : ["start", "resize", "resize", "resize", "end"],
    );
  });

test("Showcase Splitter retains sizes when disabled and resets locally", async ({ page }) => {
  const healthy = await openComponent(page, "/components/splitter");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  for (const demo of ["control", "reset"]) {
    const sample = page.locator(`#splitter-demo-${demo} .demo-stage`);
    const dragger = sample.getByRole("separator").first();
    await dragger.scrollIntoViewIfNeeded();
    const width = () =>
      sample
        .locator(".ant-splitter-panel")
        .first()
        .evaluate((el) => el.getBoundingClientRect().width);
    const before = await width();
    await dragger.hover();
    const rect = await dragger.boundingBox();
    if (!rect) throw Error("missing splitter dragger");
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width / 2 + 60, rect.y + rect.height / 2, { steps: 3 });
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(before + 35);
    if (demo === "control") {
      await sample.getByRole("switch").click();
      await expect(dragger).toHaveAttribute("aria-disabled", "true");
      expect(await width()).toBeGreaterThan(before + 35);
      await sample.getByText("Reset", { exact: true }).click();
      await expect(dragger).toHaveAttribute("aria-disabled", "true");
    } else await dragger.dblclick();
    await expect.poll(width).toBeCloseTo(before, 0);
  }
  expect(requests).toEqual([]);
  await healthy();
});
