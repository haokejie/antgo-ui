import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "modern" | "legacy" | "menu";
type Entry = { name: string; data: unknown };
type Environment = {
  css: Record<string, string>;
  x: number;
  y: number;
  width: number;
  lang: string;
};
type AuditWindow = Window & {
  breadcrumbAudit: { errors: string[]; csp: string[]; input?: HTMLElement | null };
  breadcrumbOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    refresh(): void;
  };
};
const roots: Record<Profile, string[]> = {
  modern: ["breadcrumb-modern"],
  legacy: ["breadcrumb-legacy", "breadcrumb-routes"],
  menu: ["breadcrumb-menu"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/menu", "1.6.3"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Breadcrumb,ConfigProvider,Input}from'antd';const h=React.createElement,events=[];let update;
const mouse=e=>({type:e.type,targetID:e.target.id||'',currentTargetID:e.currentTarget.id||'',button:e.button,defaultPrevented:e.defaultPrevented});
const link=e=>{e.preventDefault();events.push({name:'link',data:{type:e.type,target:e.target.getAttribute('data-audit-link')||'',current:e.currentTarget.getAttribute('data-audit-link')||'',button:e.button,defaultPrevented:e.defaultPrevented}});};
const menu=name=>info=>events.push({name,data:{key:info.key,keyPath:info.keyPath,domEvent:mouse(info.domEvent)}});
const open=(open,info)=>events.push({name:'open',data:{open,info}});
const item=(title,path,key)=>({key,title,path,'data-audit-link':key,onClick:link});
function View({profile}){const[updated,setUpdated]=React.useState(false);update=()=>setUpdated(true);const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'breadcrumb-audit'}},breadcrumb:{className:'breadcrumb-provider',classNames:{item:'provider-item'},styles:{separator:{marginInline:'10px'}},separator:'/'}};let body;
if(profile==='modern')body=h(Breadcrumb,{id:'breadcrumb-modern',prefixCls:'local-crumb',className:'caller-root',rootClassName:'root-extra','aria-label':'Audit trail','data-audit-root':'modern',params:{id:'Ada',zero:0,tab:'details'},separator:'|',classNames:{root:'local-root',item:'local-item',separator:'local-separator'},styles:{root:{color:'rgb(35, 45, 55)'},item:{fontWeight:500},separator:{color:'rgb(125, 55, 95)'}},items:[item('Home','/home','home'),item('User :id / :zero','/:id','user'),{key:'explicit',type:'separator',separator:'•'},{key:'array',title:['Array ',0],path:':tab',className:'record-link','data-audit-link':'array',onClick:link},{key:'end',title:'Finish',href:'','data-audit-link':'end',onClick:link}]});
else if(profile==='legacy')body=[h(Breadcrumb,{key:'legacy',id:'breadcrumb-legacy',separator:'›'},h(React.Fragment,null,h(Breadcrumb.Item,{href:'#/legacy','data-audit-link':'legacy',onClick:link},'Legacy'),h(Breadcrumb.Separator,null,'+'),h(Breadcrumb.Item,null,0),h(Breadcrumb.Item,null,h('strong',{id:'breadcrumb-current',className:''},'Current')))),h(Breadcrumb,{key:'routes',id:'breadcrumb-routes',params:{id:'Ada'},routes:[{path:'/root',breadcrumbName:'Root','data-audit-link':'route-root',onClick:link},{path:':id',breadcrumbName:'Old :id',title:'Modern title',children:[{key:'nested',path:'/nested',breadcrumbName:'Nested'}],dropdownProps:{trigger:['click'],transitionName:''}}]})];
else if(profile==='menu')body=h('div',{id:'breadcrumb-audit-region'},h(Breadcrumb,{id:'breadcrumb-menu',items:[item('Home','/home','menu-home'),{key:'orders',title:updated?'Revised orders':'Orders',path:'orders','data-audit-link':'orders',menu:{id:'breadcrumb-options',onClick:menu('menu'),items:[{key:'download',label:'Download',title:'Ignored title',path:'/download',id:'breadcrumb-download','data-audit-menu':'download',onClick:menu('item')},{key:'disabled',disabled:true,title:'Disabled',id:'breadcrumb-disabled','data-audit-menu':'disabled'},{key:'zero',label:0,title:'Ignored zero',id:'breadcrumb-zero','data-audit-menu':'zero',onClick:menu('item')}]},dropdownProps:{trigger:['click'],transitionName:'',onOpenChange:open}},{key:'draft',title:h(Input,{id:'breadcrumb-draft',defaultValue:'draft',style:{width:'140px'}})}]}));else throw Error('invalid profile');
return h(ConfigProvider,provider,...(Array.isArray(body)?body:[body]));}
window.breadcrumbOracle={events,mount(profile,env){document.documentElement.lang=env.lang;const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);host.style.position='absolute';host.style.left=env.x+'px';host.style.top=env.y+'px';host.style.width=env.width+'px';flushSync(()=>createRoot(host).render(h(View,{profile})));},refresh(){flushSync(update);}};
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

function scalar(raw: unknown): unknown {
  const value = raw as { kind: string; scalar?: unknown; number?: string };
  if (value.kind === "boolean" || value.kind === "string") return value.scalar;
  if (value.kind === "number") return Number(value.number);
  throw Error("unexpected event property");
}
function normalize(name: string, raw: unknown, links: Record<string, string>): unknown {
  if (name === "open") return raw;
  const value = raw as Record<string, unknown>,
    dom = (name === "link" ? value : value.domEvent) as Record<string, unknown>,
    properties = dom.properties as Record<string, unknown>;
  const event = {
    type: dom.type,
    targetID: dom.targetID,
    currentTargetID: dom.currentTargetID,
    button: scalar(properties.button),
    defaultPrevented: scalar(properties.defaultPrevented),
  };
  if (name === "link")
    return {
      type: event.type,
      target: links[String(event.targetID)] ?? "",
      current: links[String(event.currentTargetID)] ?? "",
      button: event.button,
      defaultPrevented: event.defaultPrevented,
    };
  return { key: value.key, keyPath: value.keyPath, domEvent: event };
}
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    events: Entry[] = [],
    statuses: number[] = [];
  let links: Record<string, string> = {};
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (
      request.method() !== "POST" ||
      !new URL(request.url()).pathname.startsWith(`/events/breadcrumb/${profile}/`)
    )
      return;
    const name = new URL(request.url()).pathname.split("/").at(-1) ?? "";
    events.push({ name, data: normalize(name, request.postDataJSON().data, links) });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(`/events/breadcrumb/${profile}/`)
    )
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).breadcrumbAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/breadcrumb?audit=breadcrumb&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  links = await page
    .locator("[data-audit-link]")
    .evaluateAll((nodes) =>
      Object.fromEntries(
        nodes.map((node) => [node.id, node.getAttribute("data-audit-link") ?? ""]),
      ),
    );
  return { errors, events, statuses };
}
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#breadcrumb-audit-host").evaluate((host): Environment => {
    const style = getComputedStyle(host),
      rect = host.getBoundingClientRect(),
      names = new Set([
        "width",
        "max-width",
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "letter-spacing",
        "color",
        "direction",
        "display",
        "flex-direction",
        "align-items",
        "gap",
        "padding",
        "margin",
        "box-sizing",
        ...[...style].filter((name) => name.startsWith("--")),
      ]);
    return {
      css: Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).breadcrumbOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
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
async function inspect(page: Page, profile: Profile) {
  return page.evaluate(
    ({ ids, inputExtras }) => {
      const dictionaries = new Map<string, Record<string, string>>();
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo),
          value = Object.fromEntries(
            [...style].map((name) => [name, style.getPropertyValue(name)]),
          ),
          key = JSON.stringify(value);
        const prior = dictionaries.get(key);
        if (prior) return prior;
        dictionaries.set(key, value);
        return value;
      };
      const omitted = (node: Element) =>
        node.tagName === "TEMPLATE" ||
        node.hasAttribute("data-antgo-menu-bank") ||
        getComputedStyle(node).display === "none";
      type MenuMetadata = {
        roots: number[];
        items: {
          key: string;
          itemData: { kind: string; object?: { fields: Record<string, unknown> } };
        }[];
      };
      const metadata = new WeakMap<Element, MenuMetadata>();
      const ownedMenu = (node: Element | null): node is HTMLElement =>
        node instanceof HTMLElement &&
        node.tagName === "UL" &&
        node.dataset.antgoComponent === "menu" &&
        node.dataset.antgoMenuOwner === node.id;
      const menuMetadata = (root: HTMLElement) => {
        let config = metadata.get(root);
        if (!config) {
          config = JSON.parse(root.dataset.antgoProps ?? "") as MenuMetadata;
          metadata.set(root, config);
        }
        return config;
      };
      const generatedMenuID = (node: Element) => {
        if (ownedMenu(node))
          return node.dataset.antgoStateKey === "" && /^antgo-[a-f0-9]{32}-menu-\d+$/.test(node.id);
        const root = node.parentElement;
        if (!ownedMenu(root) || !(node instanceof HTMLElement)) return false;
        const index = Number(node.dataset.antgoMenuIndex),
          config = menuMetadata(root);
        if (!Number.isInteger(index) || !config.roots.includes(index)) return false;
        const item = config.items[index];
        if (item?.itemData.kind !== "object" || !item.itemData.object) return false;
        return (
          node.id === `${root.id}-item-${index}` &&
          !Object.hasOwn(item.itemData.object.fields, "id")
        );
      };
      const shape = (node: Node): unknown => {
        if (node instanceof Comment) {
          const match = /^menu:(\d+)$/.exec(node.data),
            root = node.parentElement;
          let row = node.previousSibling;
          if (
            match &&
            ownedMenu(root) &&
            row instanceof HTMLTemplateElement &&
            row.dataset.antgoComponent === "tooltip" &&
            row.id === `${root.id}-tooltip-${match[1]}`
          ) {
            const candidate = row.previousSibling;
            if (
              candidate instanceof HTMLElement &&
              candidate.dataset.antgoTooltipTrigger === row.id
            )
              row = candidate;
          }
          if (
            match &&
            ownedMenu(root) &&
            row instanceof HTMLElement &&
            row.parentElement === root &&
            row.dataset.antgoMenuIndex === match[1]
          ) {
            const index = Number(match[1]),
              config = menuMetadata(root);
            if (
              config.roots.includes(index) &&
              config.items[index]?.key === row.dataset.antgoMenuKey
            )
              return null;
          }
        }
        if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
        if (omitted(node)) return null;
        const rect = node.getBoundingClientRect(),
          classes = [...node.classList].sort();
        if (node instanceof HTMLInputElement) {
          const index = classes.indexOf("ant-input-css-var");
          if (index >= 0) classes.splice(index, 1);
        }
        const styles = [css(node), css(node, "::before"), css(node, "::after")];
        if (node instanceof HTMLInputElement)
          for (const style of styles) {
            const actual = Object.keys(style)
              .filter((name) => name.startsWith("--antgo-input-"))
              .sort();
            if (actual.length && JSON.stringify(actual) !== JSON.stringify([...inputExtras].sort()))
              throw Error("unexpected Input private variables");
            for (const name of actual) delete style[name];
          }
        const attrs = [...node.attributes]
          .filter(
            (attr) =>
              !attr.name.startsWith("data-antgo-") &&
              !["style", "class", "data-menu-id"].includes(attr.name) &&
              !(attr.name === "id" && generatedMenuID(node)) &&
              !(
                attr.name === "id" &&
                (node.classList.contains("ant-breadcrumb-link") ||
                  node.classList.contains("local-crumb-link") ||
                  node.classList.contains("ant-dropdown-trigger") ||
                  node.classList.contains("ant-dropdown"))
              ),
          )
          .map((attr) => ({
            name: attr.name,
            namespace: attr.namespaceURI,
            localName: attr.localName,
            value: attr.value,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        const children = [...node.childNodes].map(shape).filter((value) => value !== null);
        const merged: unknown[] = [];
        for (const child of children) {
          const previous = merged.at(-1) as { kind?: number; text?: string } | undefined,
            current = child as { kind?: number; text?: string };
          if (previous?.kind === 3 && current.kind === 3)
            previous.text = (previous.text ?? "") + (current.text ?? "");
          else merged.push(child);
        }
        return {
          tag: node.tagName,
          namespace: node.namespaceURI,
          attrs,
          classes,
          value: node instanceof HTMLInputElement ? node.value : null,
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          css: styles[0],
          before: styles[1],
          after: styles[2],
          children: merged,
        };
      };
      return {
        roots: ids.map((id) => {
          const node = document.getElementById(id);
          if (!node) throw Error("missing Breadcrumb");
          return shape(node);
        }),
        popups: [...document.querySelectorAll(".ant-dropdown")]
          .filter((node) => !omitted(node))
          .map(shape),
      };
    },
    { ids: roots[profile], inputExtras },
  );
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  for (const side of [page, oracle]) {
    await side.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await expect
      .poll(() =>
        side.evaluate(
          () =>
            document.getAnimations().filter((animation) => {
              const timing = animation.effect?.getComputedTiming();
              return (
                timing &&
                Number.isFinite(timing.endTime) &&
                (animation.pending || animation.playState === "running")
              );
            }).length,
        ),
      )
      .toBe(0);
  }
  const actual = await inspect(page, profile),
    expected = await inspect(oracle, profile);
  try {
    expect(actual, label).toEqual(expected);
  } catch (error) {
    await test.info().attach(`breadcrumb-${label}`, {
      body: JSON.stringify({ actual, expected }, null, 2),
      contentType: "application/json",
    });
    throw error;
  }
}
async function healthy(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  await expect
    .poll(() => audit.events)
    .toEqual(
      await oracle.evaluate(() => (window as unknown as AuditWindow).breadcrumbOracle.events),
    );
  await expect.poll(() => audit.statuses.length).toBe(audit.events.length);
  expect(audit.statuses.every((status) => status === 200)).toBe(true);
  expect(audit.errors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const { input: _, ...audit } = (window as unknown as AuditWindow).breadcrumbAudit;
      return audit;
    }),
  ).toEqual({ errors: [], csp: [] });
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const config = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!config?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("head style")].every(
          (style) => style.nonce === config.nonce && style.sheet !== null,
        )
      );
    }),
  ).toBe(true);
}

test("Breadcrumb modern params, semantics and global separator prefix match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "modern"),
    oracle = await native(page, "modern");
  await compare(page, oracle, "modern", "modern initial");
  await expect(page.locator("#breadcrumb-modern li[aria-hidden=true]").first()).toHaveClass(
    /ant-breadcrumb-separator/,
  );
  for (const side of [page, oracle]) {
    await expect(side.locator('[data-audit-link="user"]')).toHaveAttribute("href", "#/home/Ada");
    await side.locator('[data-audit-link="home"]').hover();
  }
  await compare(page, oracle, "modern", "link hover");
  for (const side of [page, oracle]) await side.locator('[data-audit-link="user"]').click();
  await compare(page, oracle, "modern", "link click");
  await healthy(page, oracle, audit);
  await oracle.close();
});
test("Breadcrumb legacy declarations and Routes dropdown preserve native links and structure", async ({
  page,
}) => {
  const audit = await open(page, "legacy"),
    oracle = await native(page, "legacy");
  await compare(page, oracle, "legacy", "legacy and routes");
  for (const side of [page, oracle]) {
    await side.locator('[data-audit-link="legacy"]').click();
    await side.locator("#breadcrumb-routes .ant-breadcrumb-overlay-link").click();
    await expect(side.locator(".ant-dropdown:visible")).toHaveCount(1);
  }
  await compare(page, oracle, "legacy", "routes menu");
  for (const side of [page, oracle]) {
    await expect(side.locator(".ant-dropdown:visible a")).toHaveAttribute(
      "href",
      "#/root/Ada/nested",
    );
    await side.locator(".ant-dropdown:visible a").click();
    await expect(side.locator(".ant-dropdown:visible")).toHaveCount(0);
    expect(await side.evaluate(() => location.hash)).toBe("#/root/Ada/nested");
  }
  await healthy(page, oracle, audit);
  await oracle.close();
});
test("Breadcrumb real Dropdown events and Go input survive menu use and keyed Region refresh", async ({
  page,
}) => {
  const audit = await open(page, "menu"),
    oracle = await native(page, "menu");
  await compare(page, oracle, "menu", "menu closed");
  for (const side of [page, oracle]) {
    await side.locator("#breadcrumb-draft").fill("typed draft");
    await side.evaluate(() => {
      const target = window as unknown as AuditWindow;
      target.breadcrumbAudit ??= { errors: [], csp: [] };
      target.breadcrumbAudit.input = document.getElementById("breadcrumb-draft");
    });
    await side.locator("#breadcrumb-menu .ant-breadcrumb-overlay-link .anticon-down").click();
    await expect(side.locator(".ant-dropdown:visible")).toHaveCount(1);
  }
  await compare(page, oracle, "menu", "real menu");
  for (const side of [page, oracle]) {
    await expect(side.locator("#breadcrumb-download a")).toHaveAttribute(
      "href",
      "#/home/orders/download",
    );
    await expect(side.locator("#breadcrumb-zero")).toHaveText("0");
    await side.locator("#breadcrumb-download a").click();
    await expect(side.locator(".ant-dropdown:visible")).toHaveCount(0);
    expect(
      await side.evaluate(
        () =>
          document.getElementById("breadcrumb-draft") ===
          (window as unknown as AuditWindow).breadcrumbAudit.input,
      ),
    ).toBe(true);
    await expect(side.locator("#breadcrumb-draft")).toHaveValue("typed draft");
  }
  await page.locator("#breadcrumb-refresh").click();
  await expect(page.locator("#breadcrumb-audit-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).breadcrumbOracle.refresh());
  await expect(page.locator("#breadcrumb-draft")).toHaveValue("typed draft");
  await compare(page, oracle, "menu", "keyed refresh");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Breadcrumb custom prefix and live theme preserve the touch menu and draft", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => recordConsoleError(m, errors));
    await page.goto("/components/breadcrumb?audit=breadcrumb&profile=themed&csp=strict");
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const crumb = page.locator("#breadcrumb-menu");
    const toggle = crumb.locator(".local-breadcrumb-overlay-link .anticon-down");
    await expect(crumb).toHaveClass(/local-breadcrumb/);
    const draft = page.locator("#breadcrumb-draft");
    await draft.fill("移动端草稿");
    const original = await draft.elementHandle();
    await toggle.tap();
    const popup = page.locator(".local-dropdown:visible");
    await expect(popup).toHaveCount(1);
    const menu = await popup.elementHandle();
    await page.locator("#breadcrumb-theme").dispatchEvent("click");
    await expect(crumb.locator('[data-audit-link="menu-home"]')).toHaveCSS(
      "color",
      "rgb(179, 127, 235)",
    );
    await expect(crumb.locator(".local-breadcrumb-separator").first()).toHaveCSS(
      "color",
      "rgb(149, 222, 100)",
    );
    expect(await menu?.evaluate((node) => node.isConnected)).toBe(true);
    await expect(page.locator("#breadcrumb-disabled")).toHaveAttribute("aria-disabled", "true");
    await page.locator("#breadcrumb-download a").tap();
    await expect(page).toHaveURL(/#\/home\/orders\/download$/);
    await expect(popup).toHaveCount(0);
    expect(
      await original?.evaluate((node) => node === document.getElementById("breadcrumb-draft")),
    ).toBe(true);
    await expect(draft).toHaveValue("移动端草稿");
    await expect(page.locator("[style]")).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
