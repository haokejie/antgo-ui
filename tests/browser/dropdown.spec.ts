import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Profile = "normal" | "context" | "controlled" | "destroy";
type Entry = { name: string; data: unknown };
type Environment = {
  css: Record<string, string>;
  x: number;
  y: number;
  width: number;
  lang: string;
};
const auditNamespace = "dropdown-audit";
type AuditWindow = Window & {
  dropdownAudit: { errors: unknown[]; csp: string[] };
  dropdownOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    refresh(): void;
    remove(): void;
    model(value: boolean): void;
  };
};
const roots: Record<Profile, string[]> = {
  normal: ["dropdown-normal"],
  destroy: ["dropdown-destroy"],
  context: ["dropdown-context"],
  controlled: ["dropdown-locked", "dropdown-button"],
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
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Dropdown,Button,ConfigProvider,Input}from'antd';
const h=React.createElement,events=[];let refresh,remove,setModel;
const dom=e=>({type:e.type,targetID:e.target.id||'',currentTargetID:e.currentTarget.id||'',keyCode:e.keyCode||0,button:e.button||0,defaultPrevented:e.defaultPrevented});
const info=i=>({key:i.key,keyPath:i.keyPath,item:{id:i.domEvent.currentTarget.id,tagName:i.domEvent.currentTarget.tagName,class:i.domEvent.currentTarget.className.split(/\\s+/).filter(Boolean).sort()},domEvent:dom(i.domEvent),itemData:JSON.parse(JSON.stringify(i.itemData))});
const button=e=>({altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,button:e.button});
const log=(name,data)=>events.push({name,data}),open=(value,info)=>log('open',{open:value,info});
const leaf=(root,key,label)=>({key,label,id:root+'-'+key,'data-audit-key':key,onClick:i=>log('item',info(i))});
function menu(root,changed){const first={...leaf(root,'first',changed?'First revised':'First'),business:'first',zero:0,nullable:null};return{id:root,items:[first,{...leaf(root,'disabled','Disabled'),disabled:true},{type:'divider',key:'divider'},{...leaf(root,'tools','Tools'),children:[leaf(root,'download','Download'),{...leaf(root,'remove','Remove'),danger:true}]}],onClick:i=>log('click',info(i)),onSelect:i=>log('select',{...info(i),selectedKeys:i.selectedKeys}),onDeselect:i=>log('deselect',{...info(i),selectedKeys:i.selectedKeys}),subMenuOpenDelay:0,subMenuCloseDelay:['dropdown-normal-menu','dropdown-context-menu'].includes(root)?undefined:0};}
function props(id,changed){return{menu:menu(id+'-menu',changed),trigger:['click'],onOpenChange:open,arrow:{pointAtCenter:true},placement:'bottomLeft',classNames:{root:'dropdown-popup-'+id,itemContent:'dropdown-local-content'},styles:{root:{border:'1px solid rgb(217, 217, 217)'}}};}
function trigger(id){return h(Button,{id:id+'-trigger',className:'','data-audit-trigger':id,onClick:e=>log('trigger',button(e))},'Open menu');}
function View({profile}){const[changed,change]=React.useState(false),[alive,aliveSet]=React.useState(true),[opened,model]=React.useState(false);refresh=()=>change(true);remove=()=>aliveSet(false);setModel=model;const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:${JSON.stringify(auditNamespace)}},components:{Dropdown:{paddingBlock:7},Menu:{itemHeight:44}}},dropdown:{className:'dropdown-provider',classNames:{itemTitle:'dropdown-provider-title'}},menu:{className:'dropdown-menu-provider'}};let body;
if(profile==='normal'){const p=props('dropdown-normal',false);p.menu.multiple=true;p.menu.selectable=true;body=h(Dropdown,{...p,autoFocus:true,destroyOnHidden:true},trigger('dropdown-normal'));}
else if(profile==='destroy'){const p=props('dropdown-destroy',false);p.transitionName='';p.destroyOnHidden=true;p.menu.selectable=true;p.menu.multiple=false;p.popupRender=origin=>h(ConfigProvider,null,h('div',{id:'dropdown-destroy-menu-region'},origin));body=h(Dropdown,p,trigger('dropdown-destroy'));}
else if(profile==='context'){provider.direction='rtl';const p=props('dropdown-context',changed);p.trigger=['contextMenu'];p.placement='bottomRight';p.popupRender=origin=>h('div',{id:'dropdown-custom-popup',className:'',style:{backgroundColor:'rgb(250, 250, 250)',padding:'6px'}},origin,h(Input,{id:'dropdown-footer-input',defaultValue:'footer draft',style:{width:'130px'}}));body=h('div',{id:'dropdown-audit-region'},alive?h(Dropdown,p,h('div',{id:'dropdown-context-trigger','data-audit-trigger':'dropdown-context',tabIndex:0,className:''},h('span',{id:'dropdown-context-label',className:''},'Right click here'),h(Input,{id:'dropdown-trigger-input',defaultValue:'trigger draft',style:{width:'120px'}}))):'removed');}
else{const p=props('dropdown-button',false);delete p.classNames;delete p.styles;body=[h(Dropdown,{key:'locked',...props('dropdown-locked',false),open:false},trigger('dropdown-locked')),h(Dropdown.Button,{key:'button',...p,id:'dropdown-button-group',className:'dropdown-audit-button',type:'primary',arrow:false,open:opened,onOpenChange:(value,info)=>{open(value,info);model(value);},onClick:e=>log('button',button(e)),buttonsRender:buttons=>[React.cloneElement(buttons[0],{id:'dropdown-button-action'}),React.cloneElement(buttons[1],{id:'dropdown-button-trigger'})]},'Run action')];}
return h(ConfigProvider,provider,...(Array.isArray(body)?body:[body]));}
window.dropdownOracle={events,mount(profile,env){document.documentElement.lang=env.lang;const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);host.style.width=env.width+'px';host.style.position='absolute';host.style.left=env.x+'px';host.style.top=env.y+'px';flushSync(()=>createRoot(host).render(h(View,{profile})));},refresh(){flushSync(refresh);},remove(){flushSync(remove);},model(value){flushSync(()=>setModel(value));}};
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
  throw Error("invalid Dropdown Menu callback value");
}
function normalize(name: string, raw: unknown): unknown {
  if (!["item", "click", "select", "deselect"].includes(name)) return raw;
  const data = raw as Record<string, unknown>,
    dom = data.domEvent as Record<string, unknown>,
    properties = dom.properties as Record<string, unknown>,
    item = data.item as Record<string, string>;
  return {
    ...data,
    item: { ...item, class: item.class.split(/\s+/).filter(Boolean).sort() },
    itemData: computed(data.itemData),
    domEvent: {
      type: dom.type,
      targetID: dom.targetID,
      currentTargetID: dom.currentTargetID,
      keyCode: properties.keyCode ? computed(properties.keyCode) : 0,
      button: properties.button ? computed(properties.button) : 0,
      defaultPrevented: properties.defaultPrevented ? computed(properties.defaultPrevented) : false,
    },
  };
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
    if (request.method() !== "POST" || !url.pathname.startsWith(`/events/dropdown/${profile}/`))
      return;
    const name = url.pathname.split("/").at(-1) ?? "",
      data = request.postDataJSON().data;
    rawEvents.push({ name, data });
    events.push({ name, data: normalize(name, data) });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(`/events/dropdown/${profile}/`)
    )
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as unknown[], csp: [] as string[] };
    (window as unknown as AuditWindow).dropdownAudit = audit;
    const error = (value: unknown): unknown =>
      value instanceof AggregateError
        ? { message: value.message, stack: value.stack, errors: value.errors.map(error) }
        : value instanceof Error
          ? { message: value.message, stack: value.stack }
          : String(value);
    document.addEventListener("antgo:error", (event) =>
      audit.errors.push(error((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/dropdown?audit=dropdown&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, events, rawEvents, statuses };
}
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#dropdown-audit-host").evaluate((node): Environment => {
    const style = getComputedStyle(node),
      rect = node.getBoundingClientRect();
    const names = [
      "width",
      "min-width",
      "max-width",
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "color",
      "direction",
      "display",
      "flex-direction",
      "flex-wrap",
      "align-items",
      "justify-content",
      "align-content",
      "gap",
      "row-gap",
      "column-gap",
      "box-sizing",
      "padding",
      "margin",
      ...[...style].filter((name) => name.startsWith("--")),
    ];
    return {
      css: Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)])),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head></head><body><div id="holder"></div><button id="outside" style="position:fixed;right:16px;bottom:16px;z-index:2000">Outside</button></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).dropdownOracle.mount(profile, env),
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
      page.evaluate(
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
  await expect(
    page.locator(
      ".ant-dropdown:visible[class*='-leave'],.ant-dropdown-menu-submenu-popup:visible[class*='-leave']",
    ),
  ).toHaveCount(0);
}
async function state(page: Page, profile: Profile) {
  return page.evaluate((ids) => {
    const visible = (node: Element) => {
      const rect = node.getBoundingClientRect(),
        css = getComputedStyle(node);
      return (
        rect.width > 0 && rect.height > 0 && css.display !== "none" && css.visibility !== "hidden"
      );
    };
    return ids.map((id) => {
      const trigger = document.getElementById(`${id}-trigger`);
      if (!trigger) throw Error("missing Dropdown trigger");
      const menu = document.getElementById(`${id}-menu`);
      return {
        id,
        classes: [...trigger.classList].sort(),
        open: trigger.classList.contains("ant-dropdown-open"),
        popup: !!menu && visible(menu),
        selected: [...document.querySelectorAll<HTMLElement>("[data-audit-key]")]
          .filter(
            (node) =>
              node.id.startsWith(`${id}-menu-`) &&
              visible(node) &&
              node.classList.contains("ant-dropdown-menu-item-selected"),
          )
          .map((node) => node.dataset.auditKey),
        focused: document.activeElement?.id ?? "",
      };
    });
  }, roots[profile]);
}
type Part = {
  input: boolean;
  classes: string[];
  css: Record<string, string>;
  before: Record<string, string>;
  after: Record<string, string>;
};
async function inspect(page: Page, profile: Profile) {
  return page.evaluate((ids) => {
    const visible = (node: Element) => {
      const rect = node.getBoundingClientRect(),
        css = getComputedStyle(node);
      return (
        rect.width > 0 && rect.height > 0 && css.display !== "none" && css.visibility !== "hidden"
      );
    };
    const dictionaries = new Map<string, Record<string, string>>();
    const css = (node: Element, pseudo?: string) => {
      const computed = getComputedStyle(node, pseudo),
        value = Object.fromEntries(
          [...computed].map((name) => [name, computed.getPropertyValue(name)]),
        ),
        key = JSON.stringify(value),
        previous = dictionaries.get(key);
      if (previous) return previous;
      dictionaries.set(key, value);
      return value;
    };
    const shape = (node: Node): unknown =>
      node instanceof Element
        ? {
            tag: node.tagName,
            namespace: node.namespaceURI,
            attrs: [...node.attributes]
              .map((a) => ({
                name: a.name,
                namespace: a.namespaceURI,
                localName: a.localName,
                value: a.value,
              }))
              .sort((a, b) => a.name.localeCompare(b.name)),
            children: [...node.childNodes].map(shape),
          }
        : { kind: node.nodeType, text: node.nodeValue };
    const part = (node: Element) => {
      const rect = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        input: node.classList.contains("ant-input"),
        classes: [...node.classList].sort(),
        role: node.getAttribute("role"),
        disabled: node.getAttribute("aria-disabled"),
        expanded: node.getAttribute("aria-expanded"),
        title: node.getAttribute("title"),
        tabIndex: node.getAttribute("tabindex"),
        value: node instanceof HTMLInputElement ? node.value : null,
        text:
          node.tagName === "UL" ||
          node.classList.contains("ant-dropdown") ||
          node.id === "dropdown-custom-popup"
            ? null
            : [...node.childNodes]
                .filter(
                  (child) =>
                    !(
                      child instanceof Element &&
                      (child.tagName === "UL" || child.tagName === "TEMPLATE")
                    ),
                )
                .map((child) => child.textContent)
                .join(""),
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
        svg: [...node.querySelectorAll(":scope>svg,:scope>.anticon>svg")].map(shape),
      };
    };
    const triggers = ids.map((id) => {
      const node = document.getElementById(`${id}-trigger`);
      if (!node) throw Error("missing trigger");
      return part(node);
    });
    const frames = [
      ...document.querySelectorAll(".ant-dropdown,.ant-dropdown-menu-submenu-popup"),
    ].filter(visible);
    const popup = frames.map((frame) => ({
      frame: part(frame),
      parts: [
        ...frame.querySelectorAll(
          ".ant-dropdown-arrow,.ant-dropdown-menu,[data-audit-key],.ant-dropdown-menu-submenu-title,.ant-dropdown-menu-title-content,.ant-dropdown-menu-submenu-arrow,#dropdown-custom-popup,.ant-input",
        ),
      ]
        .filter(visible)
        .map((node) => ({
          key: node.getAttribute("data-audit-key"),
          id: node instanceof HTMLInputElement ? node.id : null,
          part: part(node),
        })),
    }));
    const group = document.getElementById("dropdown-button-group");
    return {
      triggers,
      popup,
      group: group
        ? { root: part(group), buttons: [...group.querySelectorAll("button")].map(part) }
        : null,
      triggerInputs: [...document.querySelectorAll("#dropdown-trigger-input")].map(part),
    };
  }, roots[profile]);
}
function comparable(actual: unknown, expected: unknown) {
  if (!actual || !expected || typeof actual !== "object" || typeof expected !== "object") return;
  const a = actual as Partial<Part>,
    b = expected as Partial<Part>;
  if (a.classes?.includes("ant-space-compact") && b.classes?.includes("ant-space-compact")) {
    a.classes = a.classes.filter((name) => name !== auditNamespace);
    b.classes = b.classes.filter((name) => name !== auditNamespace);
  }
  // Sampling interns identical CSS dictionaries; comparison mappings keep each part independent.
  for (const role of ["css", "before", "after"] as const) if (a[role]) a[role] = { ...a[role] };
  if (a.classes?.includes("ant-btn-compact-item") && b.classes?.includes("ant-btn-compact-item")) {
    const local = "--antgo-btn-connect",
      nativeName = "--ant-btn-compact-connect-border-color";
    for (const role of ["css", "before", "after"] as const) {
      const css = a[role],
        native = b[role];
      if (!css || !native) throw Error("missing Compact Button CSS");
      if (Object.hasOwn(css, local) || Object.hasOwn(native, nativeName)) {
        expect(Object.hasOwn(css, local)).toBe(true);
        expect(Object.hasOwn(native, nativeName)).toBe(true);
        expect(Object.hasOwn(css, nativeName)).toBe(false);
        expect(Object.hasOwn(native, local)).toBe(false);
        expect(css[local]).toBe(native[nativeName]);
        css[nativeName] = css[local] as string;
        delete css[local];
      }
    }
  }
  for (const [key, value] of Object.entries(actual))
    if (key !== "css" && key !== "before" && key !== "after")
      comparable(value, (expected as Record<string, unknown>)[key]);
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string, full = false) {
  await stable(page);
  await stable(oracle);
  expect(await state(page, profile), label).toEqual(await state(oracle, profile));
  if (!full) return;
  const actual = await inspect(page, profile),
    expected = await inspect(oracle, profile),
    a = structuredClone(actual),
    b = structuredClone(expected);
  try {
    comparable(a, b);
    expect(a, label).toEqual(b);
  } catch (error) {
    await test.info().attach(`dropdown-${label}`, {
      body: JSON.stringify({ actual, expected }, null, 2),
      contentType: "application/json",
    });
    throw error;
  }
}
async function healthy(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).dropdownOracle.events,
  );
  await expect.poll(() => audit.events).toEqual(expected);
  await expect.poll(() => audit.statuses.length).toBe(audit.events.length);
  expect(audit.statuses.every((status) => status === 200)).toBe(true);
  expect(audit.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).dropdownAudit)).toEqual({
    errors: [],
    csp: [],
  });
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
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
  await test.info().attach("dropdown-callbacks-raw", {
    body: JSON.stringify({ actual: audit.rawEvents, expected }, null, 2),
    contentType: "application/json",
  });
}
const item = (page: Page, root: string, key: string) => page.locator(`#${root}-menu-${key}`);
const title = (page: Page, root: string) =>
  item(page, root, "tools").locator(":scope>.ant-dropdown-menu-submenu-title");
async function clickNestedItem(page: Page, root: string) {
  const download = item(page, root, "download");
  await download.hover();
  await stable(page);
  await expect(title(page, root)).toHaveAttribute("aria-expanded", "true");
  await download.click();
}
async function popupCount(page: Page, count: number) {
  await expect(page.locator(".ant-dropdown:visible")).toHaveCount(count);
}

test.afterEach(async ({ context }, info) => {
  if (info.status === info.expectedStatus) return;
  for (const [index, page] of context.pages().entries())
    if (!page.isClosed())
      await info.attach(`dropdown-runtime-${index}`, {
        body: JSON.stringify(
          await page.evaluate(() => (window as unknown as AuditWindow).dropdownAudit ?? null),
          null,
          2,
        ),
        contentType: "application/json",
      });
});

test("Showcase Dropdown split buttons keep square triggers in each size and state", async ({
  page,
}) => {
  const healthy = await openComponent(page, "/components/dropdown");
  const sizes = (demo: string) =>
    page.locator(`#dropdown-demo-${demo} .ant-dropdown-trigger`).evaluateAll((buttons) =>
      buttons.map((button) => {
        const { width, height } = button.getBoundingClientRect();
        return [width, height];
      }),
    );
  expect(await sizes("dropdown-button")).toEqual(Array(4).fill([32, 32]));
  expect(await sizes("loading")).toEqual([
    [32, 32],
    [24, 24],
    [32, 32],
    [32, 32],
  ]);
  await expect(
    page.locator("#dropdown-demo-dropdown-button .ant-dropdown-trigger").nth(2),
  ).toBeDisabled();
  await healthy();
});

test("Showcase Dropdown menu icons leave space before their labels", async ({ page }) => {
  const healthy = await openComponent(page, "/components/dropdown");
  const menu = page.locator(".ant-dropdown-menu:visible");
  for (const [demo, count] of [
    ["dropdown-button", 4],
    ["basic", 1],
    ["extra", 1],
    ["style-class", 2],
  ] as const) {
    const trigger = page.locator(`#dropdown-demo-${demo} .ant-dropdown-trigger`).first();
    await trigger.click();
    await expect(menu).toBeVisible();
    await stable(page);
    const gaps = await menu.locator(".ant-dropdown-menu-item > .anticon").evaluateAll((icons) =>
      icons.map((icon) => {
        const label = icon.nextElementSibling;
        if (!label) throw Error("missing menu item label");
        return label.getBoundingClientRect().left - icon.getBoundingClientRect().right;
      }),
    );
    expect(gaps, demo).toEqual(Array(count).fill(8));
    await page.mouse.move(1, 1);
    await expect(menu).toBeHidden();
  }
  await healthy();
});

test("Dropdown click, selectable menu, nested arrow and destroy match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "normal"),
    oracle = await native(page, "normal");
  await compare(page, oracle, "normal", "closed trigger");
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-normal-trigger").click();
    await popupCount(side, 1);
  }
  await compare(page, oracle, "normal", "click menu and arrow", true);
  for (const side of [page, oracle]) await item(side, "dropdown-normal", "first").click();
  await compare(page, oracle, "normal", "selectable multiple stays open");
  for (const side of [page, oracle]) await item(side, "dropdown-normal", "first").press("Enter");
  await compare(page, oracle, "normal", "keyboard deselect");
  for (const side of [page, oracle]) {
    await title(side, "dropdown-normal").hover();
    await expect(item(side, "dropdown-normal", "download")).toBeVisible();
  }
  await compare(page, oracle, "normal", "nested Dropdown menu styles", true);
  for (const side of [page, oracle]) await clickNestedItem(side, "dropdown-normal");
  await compare(page, oracle, "normal", "nested selection does not close multiple");
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-normal-trigger").click();
    await stable(side);
    await popupCount(side, 0);
    await expect(side.locator("#dropdown-normal-menu")).toHaveCount(0);
  }
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Dropdown RTL context menu preserves real trigger and popup children across Region", async ({
  page,
}) => {
  const audit = await open(page, "context"),
    oracle = await native(page, "context");
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-trigger-input").fill("trigger retained");
    await side.locator("#dropdown-context-label").click({ button: "right" });
    await popupCount(side, 1);
    await side.locator("#dropdown-footer-input").fill("footer retained");
  }
  await compare(page, oracle, "context", "RTL point popup and real inputs", true);
  const revision = await page.locator("#dropdown-audit-region").getAttribute("data-antgo-revision");
  // Server-driven props must not steal the live popup Input focus.
  await page.locator("#dropdown-refresh").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#dropdown-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).dropdownOracle.refresh());
  for (const side of [page, oracle]) {
    await expect(side.locator("#dropdown-trigger-input")).toHaveValue("trigger retained");
    await expect(side.locator("#dropdown-footer-input")).toHaveValue("footer retained");
    await expect(side.locator("#dropdown-footer-input")).toBeFocused();
    await expect(item(side, "dropdown-context", "first")).toHaveText("First revised");
  }
  await compare(page, oracle, "context", "new menu props with retained inputs", true);
  for (const side of [page, oracle]) {
    await title(side, "dropdown-context").hover();
    await expect(item(side, "dropdown-context", "download")).toBeVisible();
  }
  await compare(page, oracle, "context", "RTL nested placement and menu variables", true);
  for (const side of [page, oracle]) {
    await clickNestedItem(side, "dropdown-context");
    await stable(side);
    await popupCount(side, 0);
  }
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-context-label").click({ button: "right" });
    await popupCount(side, 1);
  }
  for (const side of [page, oracle])
    await side.evaluate(() => {
      const trigger = document.getElementById("dropdown-trigger-input"),
        footer = document.getElementById("dropdown-footer-input");
      if (!trigger || !footer) throw Error("missing live Dropdown child");
      (window as unknown as Window & { dropdownNodeRefs: Element[] }).dropdownNodeRefs = [
        trigger,
        footer,
      ];
    });
  const before = await page.locator("#dropdown-audit-region").getAttribute("data-antgo-revision");
  await page.locator("#dropdown-remove").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#dropdown-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    before ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).dropdownOracle.remove());
  for (const side of [page, oracle]) {
    await expect(side.locator("#dropdown-context-trigger")).toHaveCount(0);
    await expect(side.locator("#dropdown-footer-input")).toHaveCount(0);
    await popupCount(side, 0);
    expect(
      await side.evaluate(() =>
        (window as unknown as Window & { dropdownNodeRefs: Element[] }).dropdownNodeRefs.every(
          (node) => !node.isConnected,
        ),
      ),
    ).toBe(true);
  }
  await expect(page.locator('[data-antgo-dropdown-popup="dropdown-context"]')).toHaveCount(0);
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Dropdown controlled proposals, model changes and compound Button preserve callback order", async ({
  page,
}) => {
  const audit = await open(page, "controlled"),
    oracle = await native(page, "controlled");
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-locked-trigger").click();
    await popupCount(side, 0);
  }
  await compare(page, oracle, "controlled", "controlled false stays closed");
  for (const side of [page, oracle]) await side.locator("#dropdown-button-action").click();
  await compare(page, oracle, "controlled", "primary compound action is not a menu trigger", true);
  await page
    .locator("#dropdown-model-open")
    .evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).dropdownOracle.model(true));
  for (const side of [page, oracle]) await popupCount(side, 1);
  await compare(page, oracle, "controlled", "model opens compound menu", true);
  for (const side of [page, oracle]) {
    await item(side, "dropdown-button", "first").click();
    await stable(side);
    await popupCount(side, 0);
  }
  await compare(page, oracle, "controlled", "menu closes bound model");
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-button-trigger").click();
    await popupCount(side, 1);
  }
  await page
    .locator("#dropdown-model-close")
    .evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).dropdownOracle.model(false));
  for (const side of [page, oracle]) {
    await stable(side);
    await popupCount(side, 0);
  }
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Dropdown with zero submenu close delay closes on title leave", async ({ page }) => {
  const audit = await open(page, "destroy"),
    oracle = await native(page, "destroy");
  for (const side of [page, oracle]) {
    await side.locator("#dropdown-destroy-trigger").click();
    await popupCount(side, 1);
    await title(side, "dropdown-destroy").hover();
    await expect(item(side, "dropdown-destroy", "download")).toBeVisible();
    await item(side, "dropdown-destroy", "first").hover();
    await expect(title(side, "dropdown-destroy")).toHaveAttribute("aria-expanded", "false");
    await stable(side);
    await expect(item(side, "dropdown-destroy", "download")).toBeHidden();
    await popupCount(side, 1);
  }
  await healthy(page, oracle, audit);
  await oracle.close();
});

test("Dropdown immediate menu destroy delivers every callback with its original source", async ({
  page,
}) => {
  const audit = await open(page, "destroy"),
    oracle = await native(page, "destroy");
  type HTTPEntry = {
    name: string;
    envelope: Record<string, unknown>;
    status?: number;
    response?: Record<string, unknown>;
    finished: boolean;
    failure?: string;
  };
  const ledger: HTTPEntry[] = [];
  let observedSource: unknown, observedMenuCallbacks: Entry[] | undefined;
  const matching = (url: string) => new URL(url).pathname.startsWith("/events/dropdown/destroy/");
  page.on("request", (request) => {
    if (request.method() !== "POST" || !matching(request.url())) return;
    ledger.push({
      name: new URL(request.url()).pathname.split("/").at(-1) ?? "",
      envelope: request.postDataJSON(),
      finished: false,
    });
  });
  page.on("requestfinished", (request) => {
    if (request.method() !== "POST" || !matching(request.url())) return;
    const entry = ledger.find((item) => item.envelope.request === request.postDataJSON().request);
    if (!entry) throw Error("missing Dropdown HTTP request ledger");
    entry.finished = true;
  });
  page.on("requestfailed", (request) => {
    if (request.method() !== "POST" || !matching(request.url())) return;
    const entry = ledger.find((item) => item.envelope.request === request.postDataJSON().request);
    if (!entry) throw Error("missing failed Dropdown HTTP request ledger");
    entry.failure = request.failure()?.errorText ?? "missing network failure detail";
  });
  page.on("response", async (response) => {
    const request = response.request();
    if (request.method() !== "POST" || !matching(request.url())) return;
    const entry = ledger.find((item) => item.envelope.request === request.postDataJSON().request);
    if (!entry) throw Error("missing Dropdown HTTP response ledger");
    entry.status = response.status();
    try {
      entry.response = JSON.parse((await response.body()).toString());
    } catch (error) {
      entry.failure = String(error);
    }
  });
  try {
    for (const side of [page, oracle]) {
      await side.locator("#dropdown-destroy-trigger").click();
      await popupCount(side, 1);
    }
    await compare(page, oracle, "destroy", "immediate destroy menu before click", true);
    const source = await page.locator("#dropdown-destroy-menu").evaluate((node) => {
      const region = node.closest<HTMLElement>("[data-antgo-region]");
      if (!region) throw Error("missing Menu source Region");
      return {
        scope: (node as HTMLElement).dataset.antgoTheme,
        region: region.id,
        revision: Number(region.dataset.antgoRevision),
      };
    });
    observedSource = source;
    expect(source).toEqual({
      scope: "dropdown-destroy-inner",
      region: "dropdown-destroy-menu-region",
      revision: 1,
    });
    const expectedBefore = await oracle.evaluate(
      () => (window as unknown as AuditWindow).dropdownOracle.events,
    );
    await expect.poll(() => audit.events).toEqual(expectedBefore);
    const start = audit.events.length;
    for (const side of [page, oracle]) {
      await item(side, "dropdown-destroy", "first").click();
      await expect(side.locator("#dropdown-destroy-menu")).toHaveCount(0);
      await popupCount(side, 0);
    }
    const expected = await oracle.evaluate(
      (start) => (window as unknown as AuditWindow).dropdownOracle.events.slice(start),
      expectedBefore.length,
    );
    observedMenuCallbacks = expected;
    expect(expected.map((entry) => entry.name).sort()).toEqual(["click", "item", "open", "select"]);
    expect(expected.find((entry) => entry.name === "open")?.data).toEqual({
      open: false,
      info: { source: "menu" },
    });
    await expect.poll(() => audit.events.slice(start)).toEqual(expected);
    await compare(page, oracle, "destroy", "menu unmounted without dropping callbacks");
    await healthy(page, oracle, audit);
    await expect.poll(() => ledger.length).toBe(audit.events.length);
    await expect
      .poll(() => ledger.every((entry) => entry.finished && entry.response !== undefined))
      .toBe(true);
    expect(new Set(ledger.map((entry) => entry.envelope.request)).size).toBe(ledger.length);
    for (const entry of ledger) {
      expect(entry.failure).toBeUndefined();
      expect(entry.status).toBe(200);
      expect(entry.response?.outcome).toBe("ok");
      for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
        expect(entry.response?.[key], `${entry.name} response ${key}`).toEqual(entry.envelope[key]);
      if (["item", "click", "select"].includes(entry.name)) {
        expect(entry.envelope.region).toBe(source.region);
        expect(entry.envelope.revision).toBe(source.revision);
        const context = entry.envelope.context as {
          origin: string;
          regions: Record<string, string>;
        };
        expect(context.origin).toBe(source.scope);
        expect(context.regions[source.region]).toBe(source.scope);
      }
    }
    await oracle.close();
  } finally {
    await test.info().attach("dropdown-destroy-http-ledger", {
      body: JSON.stringify(
        { source: observedSource, ledger, expectedMenuCallbacks: observedMenuCallbacks },
        null,
        2,
      ),
      contentType: "application/json",
    });
  }
});

test("Dropdown reopens an interrupted submenu and restores focused footer selection across Region", async ({
  page,
}) => {
  const audit = await open(page, "context");
  const trigger = page.locator("#dropdown-context-label");
  await trigger.click({ button: "right" });
  const menuTitle = title(page, "dropdown-context");
  const nested = item(page, "dropdown-context", "download");
  await menuTitle.hover();
  await expect(nested).toBeVisible();
  await item(page, "dropdown-context", "first").hover();
  await expect(menuTitle).toHaveAttribute("aria-expanded", "false");
  await menuTitle.hover();
  await expect(nested).toBeVisible();
  const footer = page.locator("#dropdown-footer-input");
  await footer.fill("retained selection");
  await footer.evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 8, "backward"));
  const before = await footer.elementHandle();
  await page.locator("#dropdown-refresh").dispatchEvent("click");
  await expect(page.locator("#dropdown-audit-region")).toHaveAttribute("data-antgo-revision", "2");
  await expect(item(page, "dropdown-context", "first")).toHaveText("First revised");
  await expect(footer).toBeFocused();
  await expect(footer).toHaveValue("retained selection");
  expect(
    await footer.evaluate((node) => {
      const input = node as HTMLInputElement;
      return [input.selectionStart, input.selectionEnd, input.selectionDirection];
    }),
  ).toEqual([2, 8, "backward"]);
  expect(await before?.evaluate((n) => n.isConnected)).toBe(false);
  await page.locator("#dropdown-remove").dispatchEvent("click");
  await expect(page.locator("#dropdown-audit-region")).toHaveAttribute("data-antgo-revision", "3");
  await expect(footer).toHaveCount(0);
  await expect(nested).toHaveCount(0);
  await popupCount(page, 0);
  expect(audit.errors).toEqual([]);
  await expect(page.locator("[style]")).toHaveCount(0);
});
