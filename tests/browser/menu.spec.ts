import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Profile = "inline" | "horizontal" | "popup" | "collapsed";
type Environment = { css: Record<string, string>; lang: string; x: number; y: number };
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  menuAudit: { errors: string[]; csp: string[] };
  menuOracle: {
    mount(profile: Profile, env: Environment): void;
    environment(env: Environment): void;
    events: Entry[];
    refresh(): void;
    setValue(): void;
    focus(): void;
    destroy(): void;
    collapse(value: boolean): void;
    refreshSibling(): void;
  };
};
const rootIDs: Record<Profile, string[]> = {
  inline: ["menu-inline", "menu-controlled"],
  horizontal: ["menu-horizontal"],
  popup: ["menu-hover", "menu-click"],
  collapsed: ["menu-collapsed-controlled", "menu-collapsed-default"],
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
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Menu,Input,Layout,ConfigProvider} from 'antd';
const h=React.createElement,refs={},log=(name,data)=>api.events.push({name,data});let select,open,update,remove,collapse,refreshSibling;
const event=e=>({type:e.type,targetID:e.target.id||'',currentTargetID:e.currentTarget.id||'',keyCode:e.keyCode||0,button:e.button||0,defaultPrevented:e.defaultPrevented});
const info=i=>({key:i.key,keyPath:i.keyPath,item:{id:i.domEvent.currentTarget.id,tagName:i.domEvent.currentTarget.tagName,class:i.domEvent.currentTarget.className.split(/\\s+/).filter(Boolean).sort()},domEvent:event(i.domEvent),itemData:JSON.parse(JSON.stringify(i.itemData))});
const callbacks={onClick:i=>log('click',info(i)),onSelect:i=>log('select',{...info(i),selectedKeys:i.selectedKeys}),onDeselect:i=>log('deselect',{...info(i),selectedKeys:i.selectedKeys}),onOpenChange:keys=>log('open',keys),onKeyDown:e=>log('key',event(e))};
const leaf=(key,label)=>({key,label}),item=i=>log('item',info(i)),parent=i=>log('parent',info(i)),title=i=>log('title',{key:i.key,domEvent:event(i.domEvent)});
const itemAttrs=(root,items)=>items.map(item=>{const nested=item.children===undefined?{}:{children:itemAttrs(root,item.children)};if(item.type==='group'||item.type==='divider')return{...item,...nested};return{...item,id:root+'-'+item.key,'data-audit-key':item.key,...nested};});
function Draft({id}){return h(Input,{id,defaultValue:'draft',style:{width:'100px'}});}
function inlineItems(changed){return[{key:'alpha',label:'Alpha',onClick:item},{key:'projects',label:'Projects',onClick:parent,onTitleClick:title,children:[{key:'beta',label:changed?'Beta revised':'Beta',business:'beta',zero:0,nullable:null,onClick:item},{key:'disabled',label:'Disabled',disabled:true,onClick:item},{key:'group',type:'group',label:'Group',children:[{key:'gamma',label:'Gamma',danger:true,extra:'G',onClick:item}]}]},{key:'divider',type:'divider',dashed:true},{key:'draft',label:h(Draft,{id:'menu-inline-input'})}];}
function View({profile}){const[selected,setSelected]=React.useState(['alpha']),[opened,setOpened]=React.useState(['projects']),[changed,setChanged]=React.useState(false),[alive,setAlive]=React.useState(true),[collapsed,setCollapsed]=React.useState(false),[sibling,setSibling]=React.useState(false);refreshSibling=()=>setSibling(true);select=setSelected;open=setOpened;update=setChanged;remove=setAlive;collapse=setCollapsed;const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'menu-audit'}},menu:{className:'menu-provider'}};let body;
if(profile==='inline')body=[h(Menu,{key:'inline',id:'menu-inline',ref:n=>refs.inline=n,...callbacks,mode:'inline',multiple:true,selectedKeys:selected,openKeys:opened,onSelect:i=>{callbacks.onSelect(i);setSelected(i.selectedKeys);},onDeselect:i=>{callbacks.onDeselect(i);setSelected(i.selectedKeys);},onOpenChange:keys=>{callbacks.onOpenChange(keys);setOpened(keys);},inlineIndent:changed?16:24,items:itemAttrs('menu-inline',inlineItems(changed)),style:{width:'280px'},classNames:{itemContent:'menu-local-content'}}),h(Menu,{key:'controlled',id:'menu-controlled',...callbacks,mode:'inline',selectedKeys:['alpha'],items:itemAttrs('menu-controlled',[leaf('alpha','Alpha'),leaf('beta','Beta')]),style:{width:'280px'}})];
else if(profile==='horizontal'){const items=[['alpha','Navigation one'],['beta','Navigation two'],['gamma','Navigation three'],['delta','Navigation four'],['epsilon','Navigation five'],['draft',h(Draft,{id:'menu-horizontal-input'})]].map(([key,label])=>({key,label,onClick:item}));body=h('div',{id:'menu-horizontal-host',style:{width:'min(72vw, 1000px)'}},h(Menu,{id:'menu-horizontal',...callbacks,mode:'horizontal',items:itemAttrs('menu-horizontal',items),style:{width:'100%'}}));}
else if(profile==='collapsed'){const tooltipChange=value=>log('tooltip',value);body=[h(Layout,{id:'menu-collapsed-layout',style:{width:'320px'}},h(Layout.Sider,{id:'menu-collapsed-sider',collapsed,width:240,collapsedWidth:80,theme:'light',trigger:null},h(Menu,{id:'menu-collapsed-controlled',...callbacks,mode:'inline',inlineCollapsed:false,style:{width:'100%'},items:itemAttrs('menu-collapsed-controlled',[leaf('controlled','Controlled title')]),tooltip:{open:true,onOpenChange:tooltipChange}}),h(Menu,{id:'menu-collapsed-default',...callbacks,mode:'inline',inlineCollapsed:false,style:{width:'100%'},items:itemAttrs('menu-collapsed-default',[leaf('ordinary','Default title')]),tooltip:{onOpenChange:tooltipChange}}))),h('div',{key:'sibling',id:'menu-collapsed-sibling'},h('p',{key:String(sibling),id:'menu-sibling-text'},sibling?'Sibling updated':'Sibling initial'))];}
else{provider.direction='rtl';body=alive?['hover','click'].map(trigger=>h(Menu,{key:trigger,id:'menu-'+trigger,...callbacks,mode:'vertical',triggerSubMenuAction:trigger,theme:trigger==='click'?'dark':'light',style:{width:'240px'},items:itemAttrs('menu-'+trigger,[leaf('home','Home'),{key:'tools',label:'Tools',onClick:parent,onTitleClick:title,children:[{key:'download',label:'Download',onClick:item},{key:'remove',label:'Remove',danger:true,onClick:item}]}])})):null;}
if(profile==='inline'||profile==='popup')body=h('div',{id:'menu-'+profile+'-region'},...(Array.isArray(body)?body:[body]));
return h(ConfigProvider,provider,...(Array.isArray(body)?body:[body]));}
const rootIDs=['menu-inline','menu-controlled','menu-horizontal','menu-hover','menu-click','menu-collapsed-controlled','menu-collapsed-default'];
const mark=(list,rootID)=>{for(const node of list.querySelectorAll('[data-menu-id]')){const raw=node.getAttribute('data-menu-id'),key=raw.split('-').at(-1),li=node.closest('li');if(li&&!li.classList.contains('ant-menu-overflow-item-rest')){if(!li.id)li.id=rootID+'-'+key;if(!li.hasAttribute('data-audit-key'))li.dataset.auditKey=key;}}};
const ids=()=>{for(const id of rootIDs){const root=document.getElementById(id);if(root)mark(root,id);}for(const popup of document.querySelectorAll('.ant-menu-submenu-popup .ant-menu[id]')){const trigger=[...document.querySelectorAll('[aria-controls]')].find(node=>node.getAttribute('aria-controls')===popup.id),root=trigger?.closest('ul.ant-menu[id]');if(root&&rootIDs.includes(root.id))mark(popup,root.id);}};
const api={events:[],environment(env){const holder=document.getElementById('holder');holder.style.cssText='';for(const[name,value]of Object.entries(env.css))holder.style.setProperty(name,value);holder.style.position='absolute';holder.style.left=env.x+'px';holder.style.top=env.y+'px';document.documentElement.lang=env.lang;},mount(profile,env){api.environment(env);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));ids();},refresh(){flushSync(()=>update(true));ids();},setValue(){flushSync(()=>select(['gamma']));},focus(){refs.inline.focus();},destroy(){flushSync(()=>remove(false));},collapse(value){flushSync(()=>collapse(value));ids();},refreshSibling(){flushSync(()=>refreshSibling());ids();},sync:ids};
window.menuOracle=api;new MutationObserver(ids).observe(document.body,{childList:true,subtree:true});`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}

function computed(raw: unknown): unknown {
  const value = raw as {
    kind: string;
    scalar?: unknown;
    number?: string;
    array?: { length: number; items: Record<string, unknown> };
    object?: { fields: Record<string, unknown> };
  };
  if (value.kind === "undefined") return undefined;
  if (value.kind === "null") return null;
  if (value.kind === "number") return Number(value.number);
  if (value.kind === "string" || value.kind === "boolean") return value.scalar;
  if (value.kind === "array" && value.array)
    return Array.from({ length: value.array.length }, (_, i) =>
      computed(value.array?.items[String(i)]),
    );
  if (value.kind === "object" && value.object)
    return Object.fromEntries(
      Object.entries(value.object.fields).map(([key, item]) => [key, computed(item)]),
    );
  throw Error("invalid computed Menu callback value");
}
function eventData(raw: Record<string, unknown>) {
  const properties = raw.properties as Record<string, unknown>;
  return {
    type: raw.type,
    targetID: raw.targetID,
    currentTargetID: raw.currentTargetID,
    keyCode: properties.keyCode ? computed(properties.keyCode) : 0,
    button: properties.button ? computed(properties.button) : 0,
    defaultPrevented: properties.defaultPrevented ? computed(properties.defaultPrevented) : false,
  };
}
function normalize(name: string, raw: unknown): unknown {
  if (name === "open" || name === "tooltip") return raw;
  if (name === "key") return eventData(raw as Record<string, unknown>);
  const data = raw as Record<string, unknown>;
  const result = { ...data, domEvent: eventData(data.domEvent as Record<string, unknown>) };
  if (data.item) {
    const item = data.item as Record<string, string>;
    Object.assign(result, {
      item: { ...item, class: item.class.split(/\s+/).filter(Boolean).sort() },
      itemData: computed(data.itemData),
    });
  }
  return result;
}
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    events: Entry[] = [],
    rawEvents: Entry[] = [],
    statuses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() !== "POST" || !url.pathname.startsWith(`/events/menu/${profile}/`)) return;
    const name = url.pathname.split("/").at(-1) ?? "",
      data = request.postDataJSON().data;
    rawEvents.push({ name, data });
    events.push({ name, data: normalize(name, data) });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(`/events/menu/${profile}/`)
    )
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).menuAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(`/components/menu?audit=menu&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, events, rawEvents, statuses };
}
async function environment(page: Page) {
  return page.locator("#menu-audit-host").evaluate((host) => {
    const style = getComputedStyle(host),
      rect = host.getBoundingClientRect();
    const names = new Set([
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "color",
      "direction",
      "letter-spacing",
      "text-align",
      "display",
      "flex-direction",
      "flex-wrap",
      "align-items",
      "justify-content",
      "gap",
      "row-gap",
      "column-gap",
      "width",
      "max-width",
    ]);
    for (const name of style) if (name.startsWith("--")) names.add(name);
    return {
      lang: document.documentElement.lang,
      x: rect.x,
      y: rect.y,
      css: Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}
async function native(page: Page, profile: Profile) {
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).menuOracle.mount(profile, env),
    { profile, env: await environment(page) },
  );
  return oracle;
}
function item(page: Page, root: string, key: string) {
  return page.locator(`#${root} [data-audit-key="${key}"]`).filter({ visible: true });
}
function title(page: Page, root: string, key: string) {
  return item(page, root, key).locator(":scope > .ant-menu-submenu-title");
}
async function stable(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.getAnimations()].filter((animation) => {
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
  await expect(page.locator(".ant-menu-submenu-popup:visible[class*='-leave']")).toHaveCount(0);
}
async function state(page: Page, profile: Profile) {
  return page.evaluate(
    (ids) =>
      ids.map((id) => {
        const root = document.getElementById(id);
        if (!root) throw Error("missing Menu root");
        const rows = [...document.querySelectorAll<HTMLElement>("[data-audit-key]")].filter(
          (node) =>
            node.id.startsWith(`${id}-`) &&
            node.getBoundingClientRect().width > 0 &&
            getComputedStyle(node).visibility !== "hidden",
        );
        return {
          id,
          classes: [...root.classList].sort(),
          selected: rows
            .filter((node) => node.classList.contains("ant-menu-item-selected"))
            .map((node) => node.dataset.auditKey),
          open: rows
            .filter((node) => node.classList.contains("ant-menu-submenu-open"))
            .map((node) => node.dataset.auditKey),
          focused:
            document.activeElement?.closest("[data-audit-key]")?.getAttribute("data-audit-key") ??
            null,
        };
      }),
    rootIDs[profile],
  );
}
async function inspect(page: Page, profile: Profile) {
  return page.evaluate((ids) => {
    const visible = (node: Element) => {
      const rect = node.getBoundingClientRect();
      const css = getComputedStyle(node);
      return (
        rect.width > 0 && rect.height > 0 && css.visibility !== "hidden" && css.display !== "none"
      );
    };
    const css = (node: Element, pseudo?: string) => {
      const style = getComputedStyle(node, pseudo);
      return Object.fromEntries([...style].map((name) => [name, style.getPropertyValue(name)]));
    };
    const shape = (node: Node): unknown => {
      if (!(node instanceof Element)) return { type: node.nodeType, text: node.nodeValue };
      return {
        tag: node.tagName,
        namespace: node.namespaceURI,
        attributes: [...node.attributes]
          .map((attribute) => ({
            name: attribute.name,
            namespace: attribute.namespaceURI,
            localName: attribute.localName,
            value: attribute.value,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        children: [...node.childNodes].map(shape),
      };
    };
    // Hidden overflow copies are not display positions; each visible row keeps its own text and full CSS.
    const part = (node: Element) => {
      const rect = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        classes: [...node.classList].sort(),
        role: node.getAttribute("role"),
        disabled: node.getAttribute("aria-disabled"),
        expanded: node.getAttribute("aria-expanded"),
        title: node.getAttribute("title"),
        text:
          node.tagName === "UL"
            ? null
            : [...node.childNodes]
                .filter((child) => !(child instanceof Element && child.tagName === "UL"))
                .map((child) => child.textContent)
                .join(""),
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
        svgs: [...node.querySelectorAll(":scope > svg, :scope > .anticon > svg")].map(shape),
      };
    };
    return ids.map((id) => {
      const root = document.getElementById(id);
      if (!root) throw Error("missing Menu root");
      const lists = [...document.querySelectorAll(".ant-menu-submenu-popup .ant-menu")].filter(
        (node) =>
          visible(node) &&
          [...node.querySelectorAll("[data-audit-key]")].some((row) => row.id.startsWith(`${id}-`)),
      );
      const roots = [root, ...lists];
      return {
        id,
        root: part(root),
        lists: lists.map(part),
        rows: roots.flatMap((list) =>
          [...list.querySelectorAll("li")]
            .filter(
              (node) => visible(node) && !node.classList.contains("ant-menu-overflow-item-rest"),
            )
            .map((node) => ({
              key: node.getAttribute("data-audit-key"),
              row: part(node),
              parts: [
                ...node.querySelectorAll(
                  ":scope > .ant-menu-submenu-title, :scope > .ant-menu-title-content, :scope > .ant-menu-item-group-title, :scope > .ant-menu-item-group-list, :scope > .ant-menu-item-icon, :scope > .ant-menu-submenu-title > .ant-menu-title-content, :scope > .ant-menu-submenu-title > .ant-menu-submenu-arrow",
                ),
              ].map(part),
            })),
        ),
      };
    });
  }, rootIDs[profile]);
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string, full = false) {
  await stable(page);
  await stable(oracle);
  expect(await state(page, profile), label).toEqual(await state(oracle, profile));
  if (full) expect(await inspect(page, profile), label).toEqual(await inspect(oracle, profile));
}
async function healthy(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).menuOracle.events,
  );
  await expect.poll(() => audit.events).toEqual(expected);
  await expect.poll(() => audit.statuses.length).toBe(audit.events.length);
  expect(audit.statuses.every((status) => status === 200)).toBe(true);
  expect(audit.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).menuAudit)).toEqual({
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
          (style) => style.nonce === config.nonce && style.sheet !== null && style.isConnected,
        )
      );
    }),
  ).toBe(true);
  await test.info().attach("menu-callbacks-raw", {
    body: JSON.stringify({ actual: audit.rawEvents, expected }, null, 2),
    contentType: "application/json",
  });
}

test("Menu inline model, key paths, keyboard and Region preserve a real child @smoke", async ({
  page,
}) => {
  const audit = await open(page, "inline"),
    oracle = await native(page, "inline");
  await compare(
    page,
    oracle,
    "inline",
    "initial inline, group, divider and controlled selection",
    true,
  );
  for (const side of [page, oracle]) await item(side, "menu-inline", "beta").click();
  await compare(page, oracle, "inline", "multiple select child");
  for (const side of [page, oracle]) await item(side, "menu-inline", "beta").press("Enter");
  await compare(page, oracle, "inline", "Enter deselect child");
  for (const side of [page, oracle]) {
    const point = await item(side, "menu-inline", "disabled").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    await side.mouse.click(point.x, point.y);
  }
  for (const side of [page, oracle]) await title(side, "menu-inline", "projects").click();
  await compare(page, oracle, "inline", "bound openKeys close");
  for (const side of [page, oracle]) await title(side, "menu-inline", "projects").press("Enter");
  for (const side of [page, oracle]) {
    await item(side, "menu-inline", "alpha").focus();
    await side.keyboard.press("ArrowDown");
  }
  await compare(page, oracle, "inline", "keyboard skips disabled and follows menu order");
  for (const side of [page, oracle]) await item(side, "menu-controlled", "beta").click();
  await compare(page, oracle, "inline", "controlled selection remains alpha");
  for (const side of [page, oracle])
    await side.locator("#menu-inline-input").fill("retained draft");
  // Programmatic action preserves the child focus while exercising a real server response.
  await page.locator("#menu-inline-value").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.setValue());
  const revision = await page.locator("#menu-inline-region").getAttribute("data-antgo-revision");
  await page
    .locator("#menu-inline-refresh")
    .evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#menu-inline-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.refresh());
  for (const side of [page, oracle]) {
    await expect(side.locator("#menu-inline-input")).toHaveValue("retained draft");
    await expect(side.locator("#menu-inline-input")).toBeFocused();
  }
  await compare(
    page,
    oracle,
    "inline",
    "Region new label and indent retain model and Go draft",
    true,
  );
  await page.locator("#menu-inline-focus").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.focus());
  await compare(page, oracle, "inline", "Ref focuses the active or first enabled item");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Menu horizontal overflow moves the single Go child and restores it after resize", async ({
  page,
}) => {
  const audit = await open(page, "horizontal"),
    oracle = await native(page, "horizontal");
  await compare(page, oracle, "horizontal", "wide horizontal", true);
  await page.locator("#menu-horizontal-input").fill("single Go draft");
  const goInput = await page.locator("#menu-horizontal-input").elementHandle();
  expect(goInput).not.toBeNull();
  for (const side of [page, oracle]) await side.setViewportSize({ width: 680, height: 1000 });
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).menuOracle.environment(env),
    await environment(page),
  );
  const goMore = page.locator(
    '#menu-horizontal > [data-antgo-menu-overflow="true"] > .ant-menu-submenu-title',
  );
  const nativeMore = oracle.locator(
    "#menu-horizontal > .ant-menu-overflow-item-rest > .ant-menu-submenu-title",
  );
  for (const node of [goMore, nativeMore]) await node.hover();
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(1);
  await compare(page, oracle, "horizontal", "overflow visible rows and popup", true);
  await expect(page.locator("#menu-horizontal-input")).toHaveCount(1);
  expect(
    await page
      .locator("#menu-horizontal-input")
      .evaluate((node, original) => node === original, goInput),
  ).toBe(true);
  await expect(page.locator("#menu-horizontal-input")).toHaveValue("single Go draft");
  // rc-menu renders a second overflow copy. The Go adapter moves the same live input.
  expect(await oracle.locator("#menu-horizontal-input").count()).toBeGreaterThan(1);
  await expect(
    oracle.locator(".ant-menu-submenu-popup:visible #menu-horizontal-input"),
  ).toHaveValue("draft");
  for (const side of [page, oracle]) await side.mouse.move(0, 0);
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(0);
  for (const side of [page, oracle]) await side.setViewportSize({ width: 1440, height: 1000 });
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).menuOracle.environment(env),
    await environment(page),
  );
  await compare(page, oracle, "horizontal", "wide rows restored", true);
  expect(
    await page
      .locator("#menu-horizontal-input")
      .evaluate((node, original) => node === original, goInput),
  ).toBe(true);
  await expect(page.locator("#menu-horizontal-input")).toHaveValue("single Go draft");
  await goInput?.dispose();
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Menu vertical RTL hover and click popups close and release their owners", async ({
  page,
}) => {
  const audit = await open(page, "popup"),
    oracle = await native(page, "popup");
  await compare(page, oracle, "popup", "initial light and dark RTL", true);
  for (const side of [page, oracle]) await title(side, "menu-hover", "tools").hover();
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(1);
  await compare(page, oracle, "popup", "hover popup RTL layout", true);
  for (const side of [page, oracle]) await side.mouse.move(0, 0);
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(0);
  for (const side of [page, oracle]) await title(side, "menu-click", "tools").click();
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(1);
  await compare(page, oracle, "popup", "click dark popup RTL layout", true);
  for (const side of [page, oracle])
    await side.locator(".ant-menu-submenu-popup:visible [data-audit-key='download']").click();
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(0);
  await compare(page, oracle, "popup", "selection closes click popup");
  for (const side of [page, oracle]) {
    await title(side, "menu-click", "tools").focus();
    await side.keyboard.press("ArrowLeft");
  }
  for (const side of [page, oracle])
    await expect(side.locator(".ant-menu-submenu-popup:visible")).toHaveCount(1);
  // Keep the page alive so the Region removal exercises Menu.destroy and portal cleanup.
  const revision = await page.locator("#menu-popup-region").getAttribute("data-antgo-revision");
  await page.locator("#menu-popup-destroy").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#menu-popup-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.destroy());
  for (const side of [page, oracle]) {
    await expect(side.locator("#menu-hover,#menu-click")).toHaveCount(0);
    await expect(side.locator(".ant-menu-submenu-popup")).toHaveCount(0);
  }
  await expect(
    page.locator(
      '[data-antgo-menu-owner="menu-hover"],[data-antgo-menu-owner="menu-click"],[data-antgo-menu-popup="menu-click"],[data-antgo-menu-popup="menu-hover"]',
    ),
  ).toHaveCount(0);
  await healthy(page, oracle, audit);
  await oracle.close();
});

async function tooltipView(page: Page) {
  return page.locator(".ant-tooltip:visible").evaluateAll((popups) => {
    const css = (node: Element, pseudo?: string) => {
      const style = getComputedStyle(node, pseudo);
      return Object.fromEntries([...style].map((name) => [name, style.getPropertyValue(name)]));
    };
    const part = (node: Element) => {
      const rect = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        classes: [...node.classList].sort(),
        role: node.getAttribute("role"),
        text: node.textContent,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
      };
    };
    return popups
      .map((popup) => ({
        root: part(popup),
        children: [
          ...popup.querySelectorAll(
            ".ant-tooltip-arrow,.ant-tooltip-content,.ant-tooltip-container",
          ),
        ].map(part),
      }))
      .sort((a, b) => (a.root.text ?? "").localeCompare(b.root.text ?? ""));
  });
}

test("Menu Sider collapse gates controlled and default title Tooltips without open callbacks", async ({
  page,
}) => {
  const audit = await open(page, "collapsed"),
    oracle = await native(page, "collapsed");
  await compare(
    page,
    oracle,
    "collapsed",
    "expanded Sider and explicit false InlineCollapsed",
    true,
  );
  for (const side of [page, oracle]) {
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(0);
    await item(side, "menu-collapsed-default", "ordinary").hover();
    await expect(item(side, "menu-collapsed-default", "ordinary")).toHaveClass(
      /ant-menu-item-active/,
    );
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(0);
    await side.mouse.move(0, 0);
  }
  const beforeCollapse = await oracle.evaluate(() =>
    (window as unknown as AuditWindow).menuOracle.events.slice(),
  );
  await page.locator("#menu-sider-collapse").click();
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.collapse(true));
  for (const side of [page, oracle]) {
    await expect(side.locator("#menu-collapsed-sider")).toHaveClass(/ant-layout-sider-collapsed/);
    await expect(side.locator("#menu-collapsed-controlled")).not.toHaveClass(
      /ant-menu-inline-collapsed/,
    );
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(1);
    await expect(side.locator(".ant-tooltip:visible .ant-tooltip-container")).toHaveText(
      "Controlled title",
    );
  }
  await stable(page);
  await stable(oracle);
  expect(await tooltipView(page)).toEqual(await tooltipView(oracle));
  expect(audit.events).toEqual(beforeCollapse);
  expect(await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.events)).toEqual(
    beforeCollapse,
  );
  for (const side of [page, oracle]) {
    await item(side, "menu-collapsed-default", "ordinary").hover();
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(2);
    await expect(
      side
        .locator(".ant-tooltip:visible .ant-tooltip-container")
        .filter({ hasText: "Default title" }),
    ).toHaveText("Default title");
  }
  await stable(page);
  await stable(oracle);
  expect(await tooltipView(page)).toEqual(await tooltipView(oracle));
  const beforeSibling = await oracle.evaluate(() =>
    (window as unknown as AuditWindow).menuOracle.events.slice(),
  );
  await expect.poll(() => audit.events).toEqual(beforeSibling);
  const siblingRevision = await page
    .locator("#menu-collapsed-sibling")
    .getAttribute("data-antgo-revision");
  // Keyboard activation sends a real request without moving the hover pointer off the title.
  await page.locator("#menu-refresh-sibling").focus();
  const siblingResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/actions/menu/collapsed/sibling",
  );
  await page.keyboard.press("Enter");
  expect((await siblingResponse).status()).toBe(200);
  await expect(page.locator("#menu-collapsed-sibling")).not.toHaveAttribute(
    "data-antgo-revision",
    siblingRevision ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.refreshSibling());
  for (const side of [page, oracle]) {
    await expect(side.locator("#menu-sibling-text")).toHaveText("Sibling updated");
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(2);
  }
  await stable(page);
  await stable(oracle);
  expect(await tooltipView(page)).toEqual(await tooltipView(oracle));
  expect(audit.events).toEqual(beforeSibling);
  expect(await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.events)).toEqual(
    beforeSibling,
  );
  for (const side of [page, oracle]) {
    await side.mouse.move(0, 0);
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(1);
  }
  const beforeExpand = await oracle.evaluate(() =>
    (window as unknown as AuditWindow).menuOracle.events.slice(),
  );
  await expect.poll(() => audit.events).toEqual(beforeExpand);
  // Isolate the Sider state update from a real outside mousedown close notification.
  await page.locator("#menu-sider-expand").focus();
  await page.keyboard.press("Enter");
  await oracle.evaluate(() => (window as unknown as AuditWindow).menuOracle.collapse(false));
  for (const side of [page, oracle]) {
    await expect(side.locator("#menu-collapsed-sider")).not.toHaveClass(
      /ant-layout-sider-collapsed/,
    );
    await expect(side.locator(".ant-tooltip:visible")).toHaveCount(0);
  }
  await compare(
    page,
    oracle,
    "collapsed",
    "expanded again with natural Tooltip leave complete",
    true,
  );
  expect(audit.events).toEqual(beforeExpand);
  expect(audit.events.filter((entry) => entry.name === "open")).toEqual([]);
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Menu renders the full description and selects a custom popup item", async ({ page }) => {
  const healthy = await openComponent(
    page,
    "/components/menu?example=menu-demo-custom-popup-render",
  );
  const products = page.locator(
    '#menu-demo-custom-popup-render li[data-antgo-menu-key="products"]',
  );
  const popup = page.locator("[data-antgo-menu-popup]:visible");
  await products.hover();
  const description = popup.getByText("Quick start guide and learn the basics.", { exact: true });
  await expect(description).toBeVisible();
  await stable(page);
  expect(
    await description.evaluate((node) => {
      const row = node.closest('[role="menuitem"]');
      if (!row) throw Error("missing menu item");
      return node.getBoundingClientRect().bottom <= row.getBoundingClientRect().bottom;
    }),
  ).toBe(true);
  await description.click();
  await expect(popup).toHaveCount(0);
  await expect(products).toHaveClass(/ant-menu-submenu-selected/);
  await healthy();
});

test("Menu closes only the popup branches left by the pointer", async ({ page }) => {
  const healthy = await openComponent(page, "/components/menu?example=menu-demo-vertical");
  const menu = page.locator("#menu-demo-vertical .ant-menu-root");
  const popups = page.locator("[data-antgo-menu-popup]:visible");
  const parent = menu.getByText("Navigation Two", { exact: true });
  const nested = popups.getByText("Submenu", { exact: true });
  const leaf = popups.getByText("Option 7", { exact: true });
  // Let the zoom finish before hover can scroll a moving target under the sticky header.
  const settled = page.locator('[data-antgo-menu-popup]:visible:not([class*="-zoom-big-"])');
  const enterNested = async () => {
    await nested.hover();
    await expect(settled).toHaveCount(2);
    await leaf.hover();
  };

  await parent.hover();
  await expect(settled).toHaveCount(1);
  await enterNested();
  await popups.getByText("Option 5", { exact: true }).hover();
  await expect(leaf).toBeHidden();
  await expect(popups).toHaveCount(1);
  await enterNested();
  await page.mouse.move(5, 5);
  await expect(popups).toHaveCount(0);
  await menu.getByText("Navigation One", { exact: true }).hover();
  await expect(popups).toContainText("Option 1");
  await expect(popups).toHaveCount(1);
  await healthy();
});

test("A hidden Menu sharing open keys cannot close the visible popup on press", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/menu?example=menu-demo-tooltip");
  const demo = page.locator("#menu-demo-tooltip");
  const menu = demo.locator(".ant-menu-root:visible");
  const title = menu.locator('[aria-controls$="-sub1-popup"]');
  const toggle = demo.getByRole("button", { name: "Toggle menu" });
  const option = page
    .locator("[data-antgo-menu-popup]:visible")
    .getByText("Option 5", { exact: true });
  await toggle.click();
  await expect(menu).toHaveCSS("width", "80px");
  await title.hover();
  await expect(option).toBeVisible();
  await demo.getByRole("switch").click();
  await expect(option).toBeHidden();
  await title.hover();
  await option.hover();
  await page.mouse.down();
  await expect(title).toHaveAttribute("aria-expanded", "true");
  await page.mouse.up();
  await expect(option).toBeHidden();
  await toggle.click();
  await expect(menu.locator(".ant-menu-item-selected")).toHaveText("Option 5");
  await healthy();
});

test.describe("Menu touch overflow and nested portals", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("Menu toggles a hover submenu on repeated taps without reopening on mouse events", async ({
    page,
  }) => {
    await page.clock.install();
    const healthy = await openComponent(page, "/components/menu?example=menu-demo-vertical");
    const menu = page.locator("#menu-demo-vertical");
    const title = menu.getByText("Navigation Two", { exact: true });
    const popup = page.locator("[data-antgo-menu-popup]:visible");
    await menu.getByText("Navigation One", { exact: true }).hover();
    await title.tap();
    await page.clock.runFor(300);
    await expect(popup).toHaveCount(1);
    await expect(popup).toContainText("Option 5");
    await title.tap();
    await expect(popup).toHaveCount(0);
    await title.tap();
    await expect(popup).toContainText("Option 5");
    await page.touchscreen.tap(4, 110);
    await expect(popup).toHaveCount(0);
    await healthy();
  });

  test("Menu keeps nested popups inside a narrow viewport after flipping", async ({ page }) => {
    const healthy = await openComponent(
      page,
      "/components/menu?example=menu-demo-inline-collapsed",
    );
    const demo = page.locator("#menu-demo-inline-collapsed");
    const popup = page.locator("[data-antgo-menu-popup]:visible");
    await demo.getByRole("button", { name: "Toggle menu" }).tap();
    await expect(demo.locator(".ant-menu-root")).toHaveCSS("width", "80px");
    await demo.locator('[aria-controls$="-sub2-popup"]').tap();
    await popup.getByText("Submenu", { exact: true }).tap();
    const leaf = popup.getByText("Option 11", { exact: true });
    await expect(leaf).toBeVisible();
    await expect(popup).toHaveCount(2);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const panel of await popup.all()) await expect(panel).toBeInViewport({ ratio: 1 });
    }
    await leaf.tap();
    await expect(popup).toHaveCount(0);
    await expect(demo.locator(".ant-menu-submenu-selected")).toContainText("Navigation Two");
    await healthy();
  });

  test("Menu leaves the trigger tappable when neither side can fit the popup", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    const healthy = await openComponent(page, "/components/menu?example=menu-demo-vertical");
    const title = page.locator("#menu-demo-vertical").getByText("Navigation One", { exact: true });
    const popup = page.locator("[data-antgo-menu-popup]:visible");
    await title.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await title.tap();
    await expect(popup).toBeInViewport({ ratio: 1 });
    await stable(page);
    const anchor = await title.boundingBox();
    const panel = await popup.boundingBox();
    if (!anchor || !panel) throw Error("missing Menu popup or trigger");
    expect(panel.y >= anchor.y + anchor.height || panel.y + panel.height <= anchor.y).toBe(true);
    await title.tap();
    await expect(popup).toHaveCount(0);
    await healthy();
  });

  test("Menu transfers a live submenu on resize and cleans both portal levels through remount", async ({
    page,
  }) => {
    const health = await openComponent(page, "/components/menu?audit=menu&profile=touch");
    const root = page.locator("#menu-touch"),
      more = root.locator(':scope > [data-antgo-menu-overflow="true"] > .ant-menu-submenu-title'),
      controls = page.locator('[data-antgo-menu-popup="menu-touch"]'),
      tools = page.locator("#menu-touch-tools > .ant-menu-submenu-title"),
      nested = page.locator("#menu-touch-nested > .ant-menu-submenu-title"),
      leaf = page.locator("#menu-touch-leaf");
    await expect(more).toBeVisible();
    await more.tap();
    await expect(tools).toBeVisible();
    const original = await tools.elementHandle();
    await tools.tap();
    await expect(nested).toBeVisible();
    await nested.tap();
    await expect(leaf).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 1000 });
    // rc-overflow keeps the measurement row mounted. Its parent owns the
    // zero-height, non-interactive state after every item fits again.
    const overflowRow = root.locator(':scope > [data-antgo-menu-overflow="true"]');
    await expect(overflowRow).toHaveCSS("opacity", "0");
    await expect(overflowRow).toHaveCSS("height", "0px");
    await expect(overflowRow).toHaveCSS("pointer-events", "none");
    await expect(more).toHaveAttribute("aria-disabled", "true");
    await expect(root.locator("#menu-touch-tools")).toHaveCount(1);
    expect(await tools.evaluate((n, old) => n === old, original)).toBe(true);
    await page.keyboard.press("Escape");
    await page.mouse.click(4, 4);
    await expect(leaf).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(overflowRow).toHaveCSS("opacity", "1");
    await more.tap();
    await tools.tap();
    await nested.tap();
    await expect(leaf).toBeVisible();
    await root.evaluate(async (node) => {
      const script = document.querySelector<HTMLScriptElement>(
        'script[type="module"][src*="/runtime-"]',
      );
      if (!script) throw Error("missing public runtime");
      const runtime = await import(script.src);
      await runtime.destroy(node);
      if (document.querySelector('[data-antgo-menu-popup="menu-touch"]'))
        throw Error("orphaned Menu popup");
      await runtime.mount(node);
      await runtime.mount(node);
    });
    await expect(more).not.toHaveAttribute("aria-disabled");
    await expect(leaf).toBeHidden();
    await more.tap();
    await tools.tap();
    await nested.tap();
    await expect(leaf).toHaveCount(1);
    await leaf.tap();
    await expect(controls.filter({ visible: true })).toHaveCount(0);
    await expect(root).toHaveCount(1);
    await health();
  });
});

test("Menu Escape closes the focused submenu locally and the root closes all open branches", async ({
  page,
}) => {
  const audit = await open(page, "popup"),
    oracle = await native(page, "popup");
  for (const side of [page, oracle]) {
    await side.evaluate(() => {
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") document.documentElement.dataset.menuEscape = "bubbled";
      });
    });
    const trigger = title(side, "menu-click", "tools");
    const popup = side.locator(".ant-menu-submenu-popup:visible");
    await trigger.click();
    const child = popup.locator("[data-audit-key='download']");
    await expect(child).toBeVisible();
    await child.press("Escape");
    await expect(popup).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(side.locator("html")).not.toHaveAttribute("data-menu-escape");
    await trigger.click();
    await expect(child).toBeVisible();
    await side.locator("#menu-click").press("Escape");
    await expect(popup).toHaveCount(0);
    await expect(side.locator("html")).toHaveAttribute("data-menu-escape", "bubbled");
  }
  await compare(page, oracle, "popup", "Escape callback sequences");
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Menu disabled entries cannot activate through a dispatched Enter", async ({ page }) => {
  const audit = await open(page, "inline"),
    oracle = await native(page, "inline");
  for (const side of [page, oracle]) {
    const disabled = item(side, "menu-inline", "disabled");
    await expect(disabled).toHaveAttribute("aria-disabled", "true");
    await disabled.evaluate((node) => {
      const event = new KeyboardEvent("keydown", {
        key: "Enter",
        keyCode: 13,
        bubbles: true,
        cancelable: true,
      });
      if (event.which !== 13) throw Error("Enter did not supply a legacy key code");
      node.dispatchEvent(event);
    });
  }
  await compare(page, oracle, "inline", "disabled Enter ignored");
  await healthy(page, oracle, audit);
  expect(audit.events.map((event) => event.name)).toEqual(["key"]);
  await oracle.close();
});

test("Showcase Menu only shows the default popup of the visible branch", async ({ page }) => {
  const healthy = await openComponent(page, "/components/menu?example=menu-demo-switch-mode");
  const demo = page.locator("#menu-demo-switch-mode"),
    popup = page.locator("[data-antgo-menu-popup]:visible");
  // Popup visibility is scheduled on the frame after mount.
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
  await expect(popup).toHaveCount(0);

  // Keyboard changes preserve the open keys without an outside mousedown.
  await demo.getByRole("radio", { name: "inline" }).press("ArrowRight");
  await expect(popup).toHaveCount(1);
  await expect(popup).toHaveClass(/ant-menu-light/);
  await demo.getByRole("radio", { name: "light" }).press("ArrowRight");
  await expect(popup).toHaveCount(1);
  await expect(popup).toHaveClass(/ant-menu-dark/);
  const trigger = demo.locator(".ant-menu-root:visible .ant-menu-submenu-title").first();
  const bounds = await trigger.boundingBox();
  const panel = await popup.boundingBox();
  if (!bounds || !panel) throw Error("missing Menu popup or trigger");
  expect(Math.abs(panel.x - bounds.x - bounds.width)).toBeLessThan(1);
  expect(Math.abs(panel.y - bounds.y)).toBeLessThan(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(popup).toBeInViewport({ ratio: 1 });
  await demo.getByRole("radio", { name: "vertical" }).press("ArrowLeft");
  await expect(popup).toHaveCount(0);
  await healthy();
});

test("Menu aligns the popup before its opening animation starts", async ({ page }) => {
  const healthy = await openComponent(page, "/components/menu?example=menu-demo-horizontal");
  const trigger = page.locator("#menu-demo-horizontal .ant-menu-submenu-title").first();
  const start = await trigger.evaluateHandle((title) => {
    const offsets: number[] = [];
    document.addEventListener("animationstart", ({ target }) => {
      if (!(target instanceof HTMLElement) || !target.matches("[data-antgo-menu-popup]")) return;
      const anchor = title.getBoundingClientRect();
      const popup = target.getBoundingClientRect();
      offsets.push(Math.abs(popup.left - anchor.left), Math.abs(popup.top - anchor.bottom));
    });
    return offsets;
  });
  await trigger.hover();
  await expect(page.locator("[data-antgo-menu-popup]:visible")).toContainText("Option 1");
  await expect.poll(() => start.evaluate((offsets) => offsets.length)).toBe(2);
  expect(await start.evaluate((offsets) => Math.max(...offsets))).toBeLessThan(1);
  await healthy();
});

test("Showcase Menu keeps selection and open submenus when toggling tooltips", async ({ page }) => {
  await page.clock.install();
  const healthy = await openComponent(page, "/components/menu?example=menu-demo-tooltip");
  const demo = page.locator("#menu-demo-tooltip");
  const menu = demo.locator(".ant-menu-root:visible");
  const toggle = demo.getByRole("switch");
  const collapse = demo.getByRole("button", { name: "Toggle menu" });
  const selected = menu.locator(".ant-menu-item-selected");
  const opened = menu.locator(".ant-menu-submenu-title[aria-expanded=true]");

  await menu.getByText("Navigation Two").click();
  await menu.getByText("Option 9", { exact: true }).click();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(selected).toHaveText("Option 9");
  await expect(opened).toHaveText(["Navigation One", "Navigation Two"]);

  await menu.getByText("Navigation One").click();
  await menu.getByText("Option 10", { exact: true }).click();
  await toggle.click();
  await expect(selected).toHaveText("Option 10");
  await expect(opened).toHaveText(["Navigation Two"]);

  await collapse.click();
  await expect(menu).toHaveCSS("width", "80px");
  await expect(menu.locator(".ant-menu-sub:visible")).toHaveCount(0);
  const item = menu.locator(":scope > .ant-menu-item").first();
  const tip = page.locator(".ant-tooltip:visible");
  await item.hover();
  await expect(tip).toHaveText("Option 1");
  await toggle.click();
  await expect(tip).toHaveCount(0);
  await expect(menu.locator(".ant-menu-sub:visible")).toHaveCount(0);
  await item.hover();
  await page.clock.runFor(300);
  await expect(tip).toHaveCount(0);
  await collapse.click();
  await expect(menu).toHaveCSS("width", "256px");
  await expect(selected).toHaveText("Option 10");
  await expect(opened).toHaveText(["Navigation Two"]);
  await healthy();
});

test("Showcase Menu collapses in place and retains the selected item", async ({ page }) => {
  const healthy = await openComponent(page, "/components/menu?example=menu-demo-inline-collapsed");
  const menu = page.locator("#menu-collapsed-items");
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  const option = menu.getByText("Option 5", { exact: true });
  await expect(option).toBeVisible();
  await menu.getByText("Option 2", { exact: true }).click();
  await expect(menu.locator(".ant-menu-item-selected")).toContainText("Option 2");
  const motion = await menu.evaluateHandle((node) => {
    const state = { widths: 0 };
    node.addEventListener("transitionrun", (event) => {
      if (
        event instanceof TransitionEvent &&
        event.target === node &&
        event.propertyName === "width"
      )
        state.widths++;
    });
    return state;
  });
  await toggle.click();
  await expect(menu).toHaveCSS("width", "80px");
  await expect.poll(() => motion.evaluate((state) => state.widths)).toBe(1);
  await expect(option).toBeHidden();
  await expect(menu.getByRole("menuitem")).toHaveCount(5);
  await menu.locator('[aria-controls$="-sub1-popup"]').hover();
  const popup = page.locator('[data-antgo-menu-popup="menu-collapsed-items"]:visible');
  await expect(popup.getByText("Option 5", { exact: true })).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveCount(5);
  await toggle.click();
  await expect(menu).toHaveCSS("width", "256px");
  await expect(popup).toHaveCount(0);
  await expect(option).toBeVisible();
  await expect.poll(() => motion.evaluate((state) => state.widths)).toBe(2);
  await expect(menu.locator(".ant-menu-item-selected")).toContainText("Option 2");
  await healthy();
});
