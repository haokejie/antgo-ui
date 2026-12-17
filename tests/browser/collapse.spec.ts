import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "layout" | "interaction" | "region";
type Environment = { css: Record<string, string>; lang: string };
type AuditWindow = Window & {
  collapseAudit: { runtime: string[]; csp: string[] };
  collapseOracle: {
    mount(profile: Profile, env: Environment): void;
    host(env: Environment): void;
    modelB(): void;
    refresh(): void;
    changes: string[][];
    extra: number;
  };
};
const ids: Record<Profile, string[]> = {
  layout: ["basic", "modes", "accordion", "legacy"].map((name) => `collapse-layout-${name}`),
  interaction: ["collapse-interaction"],
  region: ["collapse-region"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/collapse", "1.3.0"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Collapse,ConfigProvider,Input} from 'antd';const h=React.createElement;let root,setKeys,setUpdated;
const api={changes:[],extra:0,host(env){document.documentElement.lang=env.lang;Object.assign(document.getElementById('holder').style,env.css);},mount(profile,env){api.host(env);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},modelB(){flushSync(()=>setKeys(['b']));},refresh(){flushSync(()=>setUpdated(true));}};
function props(id){return {key:id,ref:node=>{if(node)node.id=id;}};}function input(id){return h(Input,{id,defaultValue:'draft'});}
function View({profile}){const [keys,updateKeys]=React.useState(['a']),[updated,update]=React.useState(false);setKeys=updateKeys;setUpdated=update;
const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'collapse-audit'}},collapse:{className:'collapse-provider',classNames:{title:'collapse-provider-title'},styles:{body:{color:'rgb(13,92,62)'}}}};let body;
if(profile==='layout'){provider.direction='rtl';provider.componentDisabled=true;body=[
h(Collapse,{...props('collapse-layout-basic'),defaultActiveKey:[1,'unknown',1],items:[{key:1,label:0,children:'First',extra:0},{key:'b',label:false,children:'Forced',forceRender:true}]}),
h(Collapse,{...props('collapse-layout-modes'),size:'small',expandIconPlacement:'end',ghost:true,items:[{key:'a',label:'Header',children:'A',collapsible:'header'},{key:'b',label:'Icon',children:'B',collapsible:'icon'},{key:'c',label:'Disabled',children:'C',collapsible:'disabled'},{key:'d',label:'No arrow',children:'D',showArrow:false,collapsible:'icon'}]}),
h(Collapse,{...props('collapse-layout-accordion'),accordion:true,defaultActiveKey:['unknown','a'],bordered:false,items:[{key:'a',label:'A',children:'A body'},{key:'b',label:'B',children:'B body'}]}),
h(Collapse,{...props('collapse-layout-legacy'),defaultActiveKey:'old',expandIcon:info=>h('b',{className:'custom-expand'},info.isActive?'-':'+')},h(Collapse.Panel,{key:'old',header:'Legacy',showArrow:false},'Old body'),h(Collapse.Panel,{key:'next',header:'Next'},'Next body')),
h(Collapse,{...props('collapse-layout-prefixed'),prefixCls:'shop-fold',items:[{key:'row',label:'Expand',children:'Body'}]})];}
else if(profile==='interaction')body=h(Collapse,{...props('collapse-interaction'),defaultActiveKey:'a',onChange:keys=>api.changes.push(keys),items:[{key:'a',label:'Keep',children:input('collapse-keep-input'),extra:h('button',{id:'collapse-extra',className:'',onClick:e=>{e.stopPropagation();api.extra++;}},'Extra')},{key:'b',label:'Destroy',children:input('collapse-destroy-input'),destroyOnHidden:true},{key:'c',label:'Force',children:input('collapse-force-input'),forceRender:true,destroyOnHidden:true}]});
else if(profile==='region')body=h(Collapse,{...props('collapse-region'),accordion:true,activeKey:keys,onChange:next=>{api.changes.push(next);updateKeys(next);},items:[{key:'a',label:updated?'Updated A':'A',children:input('collapse-model-input')},{key:'b',label:'B',children:'Bound body'}]});else throw Error('invalid profile');return h(ConfigProvider,provider,...(Array.isArray(body)?body:[body]));}window.collapseOracle=api;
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
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    changes: unknown[] = [],
    statuses: number[] = [];
  const endpoint = `/events/collapse/${profile}/change`;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === endpoint)
      changes.push(request.postDataJSON().data);
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === endpoint)
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { runtime: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).collapseAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.runtime.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/collapse?audit=collapse&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, changes, statuses };
}
async function environment(page: Page, id: string): Promise<Environment> {
  return page.locator(`#${id}`).evaluate((root) => {
    const parent = root.parentElement;
    if (!parent) throw Error("missing Collapse host");
    const css = getComputedStyle(parent),
      names = new Set([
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
        "gap",
        "width",
        "max-width",
      ]);
    for (const name of css) if (name.startsWith("--")) names.add(name);
    return {
      lang: document.documentElement.lang,
      css: Object.fromEntries([...names].map((name) => [name, css.getPropertyValue(name)])),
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
    ({ profile, env }) => (window as unknown as AuditWindow).collapseOracle.mount(profile, env),
    { profile, env: await environment(page, ids[profile][0]) },
  );
  return oracle;
}
async function stable(page: Page, id: string) {
  await expect
    .poll(() =>
      page
        .locator(`#${id}`)
        .evaluate((root) => root.querySelectorAll('[class*="motion-collapse-"]').length),
    )
    .toBe(0);
  await expect
    .poll(() =>
      page
        .locator(`#${id}`)
        .evaluate(
          (root) =>
            root
              .getAnimations({ subtree: true })
              .filter(
                (animation) =>
                  animation.effect?.getComputedTiming().iterations !== Infinity &&
                  (animation.playState === "running" || animation.pending),
              ).length,
        ),
    )
    .toBe(0);
}
async function inspect(page: Page, roots: string[]) {
  return page.evaluate(
    (roots) =>
      roots.map((id) => {
        const root = document.getElementById(id);
        if (!root) throw Error("missing Collapse");
        const css = (node: Element) => {
          const style = getComputedStyle(node);
          return Object.fromEntries([...style].map((name) => [name, style.getPropertyValue(name)]));
        };
        // React and Go generate different panel IDs. Compare the actual target
        // within the item, so broken, duplicate or stale links still fail.
        const panelIds = new Map<string, string>();
        for (const [index, item] of [...root.children].entries()) {
          const panel = item.querySelector(":scope > .ant-collapse-panel");
          if (!panel) continue;
          if (!panel.id || document.getElementById(panel.id) !== panel || panelIds.has(panel.id))
            throw Error("invalid panel ID");
          panelIds.set(panel.id, `panel-${index}`);
        }
        const attrs = (node: Element) =>
          Object.fromEntries(
            [...node.attributes]
              .filter((attr) => !attr.name.startsWith("data-antgo-") && attr.name !== "style")
              .map((attr) => [
                attr.name,
                attr.name === "class"
                  ? attr.value.split(/\s+/).filter(Boolean).sort().join(" ")
                  : (panelIds.get(attr.value) ?? attr.value),
              ])
              .sort(([a], [b]) => a.localeCompare(b)),
          );
        return {
          id,
          root: css(root),
          attrs: attrs(root),
          items: [...root.children]
            .filter((item) => item.classList.contains("ant-collapse-item"))
            .map((item) => {
              const header = item.querySelector(":scope > .ant-collapse-header"),
                panel = item.querySelector(":scope > .ant-collapse-panel");
              if (!header) throw Error("missing native header");
              const visibleChildren = (node: Element): unknown => ({
                tag: node.tagName,
                attrs: attrs(node),
                text: [...node.childNodes]
                  .filter((child) => child.nodeType === Node.TEXT_NODE)
                  .map((child) => child.nodeValue),
                children: [...node.children]
                  .filter((child) => !(child instanceof HTMLTemplateElement))
                  .map(visibleChildren),
              });
              return {
                attrs: attrs(item),
                css: css(item),
                header: visibleChildren(header),
                headerCSS: css(header),
                parts: [
                  ...header.querySelectorAll(
                    ".ant-collapse-title,.ant-collapse-expand-icon,.ant-collapse-arrow,.ant-collapse-arrow svg,.ant-collapse-extra",
                  ),
                ].map((node) => ({ css: css(node), attrs: attrs(node) })),
                panel: panel
                  ? {
                      attrs: attrs(panel),
                      css: css(panel),
                      body: css(panel.querySelector(":scope > .ant-collapse-body") as Element),
                    }
                  : null,
              };
            }),
        };
      }),
    roots,
  );
}
async function compare(page: Page, oracle: Page, roots: string[]) {
  for (const id of roots) {
    await stable(page, id);
    await stable(oracle, id);
  }
  await oracle.evaluate(
    (env) => (window as unknown as AuditWindow).collapseOracle.host(env),
    await environment(page, roots[0]),
  );
  expect(await inspect(page, roots)).toEqual(await inspect(oracle, roots));
}
function header(page: Page, id: string, index: number) {
  return page
    .locator(`#${id} > .ant-collapse-item`)
    .nth(index)
    .locator(":scope > .ant-collapse-header");
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).collapseAudit)).toEqual({
    runtime: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}

test("Collapse @smoke layout, accordion keys, aria and native trigger areas", async ({ page }) => {
  const sent = await open(page, "layout"),
    oracle = await native(page, "layout");
  await compare(page, oracle, ids.layout);
  for (const side of [page, oracle]) {
    const prefixed = side.locator("#collapse-layout-prefixed");
    for (const part of ["item", "header", "expand-icon", "title"]) {
      await expect(prefixed.locator(`.shop-fold-${part}`)).toHaveCSS("box-sizing", "border-box");
    }
    const modes = side.locator("#collapse-layout-modes");
    // Firefox clips the top-left corner. Hit the header padding, outside its title and icon.
    const blank = header(side, "collapse-layout-modes", 0);
    const position = await blank.evaluate((node) => ({ x: 2, y: node.clientHeight / 2 }));
    await blank.click({ position });
    await expect(modes.locator(".ant-collapse-item-active")).toHaveCount(0);
    await header(side, "collapse-layout-modes", 0).locator(".ant-collapse-title").click();
    await stable(side, "collapse-layout-modes");
    await header(side, "collapse-layout-modes", 1).locator(".ant-collapse-title").click();
    await expect(modes.locator(".ant-collapse-item-active")).toHaveCount(1);
    await header(side, "collapse-layout-modes", 1).locator(".ant-collapse-expand-icon").focus();
    await side.keyboard.press("Space");
    await expect(modes.locator(".ant-collapse-item-active")).toHaveCount(2);
    await side.keyboard.press("Enter");
    await expect(modes.locator(".ant-collapse-item-active")).toHaveCount(1);
    await side.keyboard.press("Space");
    await stable(side, "collapse-layout-modes");
    await header(side, "collapse-layout-modes", 2).dispatchEvent("click");
    await expect(modes.locator(".ant-collapse-item-active")).toHaveCount(2);
    await header(side, "collapse-layout-accordion", 0).click();
    await stable(side, "collapse-layout-accordion");
    await header(side, "collapse-layout-accordion", 1).click();
    await stable(side, "collapse-layout-accordion");
    await expect(side.locator("#collapse-layout-accordion .ant-collapse-item-active")).toHaveCount(
      1,
    );
  }
  await compare(page, oracle, ids.layout);
  await healthy(page, sent.errors);
});

test("Collapse natural height end, native deadline and actual Go child lifecycle", async ({
  page,
}) => {
  const sent = await open(page, "interaction"),
    oracle = await native(page, "interaction");
  await compare(page, oracle, ids.interaction);
  for (const side of [page, oracle]) {
    await side.locator("#collapse-keep-input").fill("kept draft");
    await side.locator("#collapse-extra").click();
    await expect(header(side, "collapse-interaction", 0)).toHaveAttribute("aria-expanded", "true");
    await header(side, "collapse-interaction", 0).click();
    await stable(side, "collapse-interaction");
    await header(side, "collapse-interaction", 0).click();
    await stable(side, "collapse-interaction");
    await expect(side.locator("#collapse-keep-input")).toHaveValue("kept draft");
    await header(side, "collapse-interaction", 2).click();
    await stable(side, "collapse-interaction");
    await side.locator("#collapse-force-input").fill("forced draft");
    await header(side, "collapse-interaction", 2).click();
    await stable(side, "collapse-interaction");
    await expect(side.locator("#collapse-force-input")).toHaveValue("forced draft");
    await header(side, "collapse-interaction", 1).click();
    await stable(side, "collapse-interaction");
    await side.locator("#collapse-destroy-input").fill("discard draft");
  }
  await compare(page, oracle, ids.interaction);
  const base = Date.UTC(2026, 10, 6);
  await page.clock.install({ time: base });
  await page.clock.pauseAt(base + 1000);
  const sides = [page, oracle];
  const panels = sides.map((side) =>
    side
      .locator("#collapse-interaction > .ant-collapse-item")
      .nth(1)
      .locator(":scope > .ant-collapse-panel"),
  );
  for (const panel of panels)
    await panel.evaluate((node) =>
      node.addEventListener("transitionend", (event) => event.stopImmediatePropagation(), {
        capture: true,
      }),
    );
  for (const side of sides) await header(side, "collapse-interaction", 1).dispatchEvent("click");
  let active = false;
  for (let step = 0; step < 128 && !active; step++) {
    await page.clock.runFor(1);
    active = (
      await Promise.all(
        panels.map((panel) =>
          panel.evaluate((node) => node.classList.contains("ant-motion-collapse-leave-active")),
        ),
      )
    ).every(Boolean);
  }
  expect(active).toBe(true);
  await page.clock.runFor(499);
  for (const panel of panels) await expect(panel).toHaveCount(1);
  await page.clock.runFor(1);
  for (const panel of panels) await expect(panel).toHaveCount(0);
  for (const side of sides) await header(side, "collapse-interaction", 1).dispatchEvent("click");
  await page.clock.runFor(600);
  for (const side of sides)
    await expect(side.locator("#collapse-destroy-input")).toHaveValue("draft");
  await expect.poll(() => sent.statuses.length).toBe(sent.changes.length);
  expect(sent.statuses).toEqual(sent.changes.map(() => 200));
  expect(sent.changes).toEqual(
    await oracle.evaluate(() => (window as unknown as AuditWindow).collapseOracle.changes),
  );
  await healthy(page, sent.errors);
});

test("Collapse bound keys and Region new props preserve retained Go child drafts", async ({
  page,
}) => {
  const sent = await open(page, "region"),
    oracle = await native(page, "region");
  await compare(page, oracle, ids.region);
  for (const side of [page, oracle])
    await side.locator("#collapse-model-input").fill("saved draft");
  await page.locator("#collapse-model-b").click();
  await oracle.evaluate(() => (window as unknown as AuditWindow).collapseOracle.modelB());
  await compare(page, oracle, ids.region);
  const response = page.waitForResponse("**/actions/collapse/refresh");
  await page.locator("#collapse-region-refresh").click();
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).collapseOracle.refresh());
  await expect(page.locator("#collapse-audit-region")).toHaveAttribute("data-antgo-revision", "2");
  await compare(page, oracle, ids.region);
  for (const side of [page, oracle]) {
    await header(side, "collapse-region", 0).click();
    await stable(side, "collapse-region");
    await expect(side.locator("#collapse-model-input")).toHaveValue("saved draft");
  }
  await compare(page, oracle, ids.region);
  await expect.poll(() => sent.statuses.length).toBe(1);
  expect(sent.changes).toEqual([["a"]]);
  expect(sent.changes).toEqual(
    await oracle.evaluate(() => (window as unknown as AuditWindow).collapseOracle.changes),
  );
  await healthy(page, sent.errors);
});

test("Collapse reverses a paused height transition without losing the kept input", async ({
  page,
}) => {
  const sent = await open(page, "interaction"),
    oracle = await native(page, "interaction"),
    sides = [page, oracle];
  const panel = (side: Page) =>
    side
      .locator("#collapse-interaction > .ant-collapse-item")
      .first()
      .locator(":scope > .ant-collapse-panel");
  const sample = (side: Page) =>
    panel(side).evaluate((node) => ({
      height: getComputedStyle(node).height,
      opacity: getComputedStyle(node).opacity,
      effects: node
        .getAnimations()
        .map((a) => {
          if (!(a instanceof CSSTransition) || !(a.effect instanceof KeyframeEffect))
            throw Error("missing height transition");
          return {
            property: a.transitionProperty,
            state: a.playState,
            time: a.currentTime,
            frames: a.effect.getKeyframes(),
            timing: a.effect.getTiming(),
          };
        })
        .sort((a, b) => a.property.localeCompare(b.property)),
    }));
  const hold = (side: Page, time: number) =>
    panel(side).evaluate((node, time) => {
      function stop(event: Event) {
        if (
          !(event instanceof TransitionEvent) ||
          event.target !== node ||
          event.propertyName !== "height"
        )
          return;
        node.removeEventListener("transitionrun", stop);
        for (const animation of node.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
      }
      node.addEventListener("transitionrun", stop);
    }, time);
  for (const side of sides) await side.locator("#collapse-keep-input").fill("Retained");
  // Control the 500 ms deadline separately from the browser's CSS timeline.
  const base = Date.UTC(2026, 10, 6);
  await page.clock.install({ time: base });
  await page.clock.pauseAt(base + 1000);
  for (const time of [75, 15]) {
    for (const side of sides) {
      await hold(side, time);
      await header(side, "collapse-interaction", 0).dispatchEvent("click");
    }
    // Commit the starting geometry before advancing the virtual frame queue.
    await page.clock.runFor(16);
    for (const side of sides)
      await panel(side).evaluate((node) => node.getBoundingClientRect().height);
    await page.clock.runFor(96);
    for (const side of sides)
      await expect
        .poll(async () =>
          (await sample(side)).effects
            .filter((a) => a.state === "paused" && a.time === time)
            .map((a) => a.property),
        )
        .toEqual(["height", "opacity"]);
    const held = await sample(oracle);
    expect(await sample(page)).toEqual(held);
    if (time === 75) {
      // Playwright's clock controls the deadline, while native CSS uses the document
      // timeline. Keep both panels paused through the original transition interval
      // so Firefox also starts the reversal at the held frame.
      await Promise.all(
        sides.map(async (side) => {
          await panel(side).evaluate(async (node) => {
            const effects = node.getAnimations();
            await Promise.all(effects.map((effect) => effect.ready));
            const duration = Math.max(
              ...effects.map((effect) => Number(effect.effect?.getComputedTiming().endTime)),
            );
            const interval = new Animation(
              new KeyframeEffect(null, [], duration),
              document.timeline,
            );
            interval.play();
            await interval.finished;
          });
          expect(await sample(side)).toEqual(held);
        }),
      );
    }
  }
  await page.clock.resume();
  await Promise.all(
    sides.map(async (side) => {
      await expect(header(side, "collapse-interaction", 0)).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      const ended = await panel(side).evaluate(async (node) => {
        const transitions = node.getAnimations();
        for (const a of transitions) a.play();
        await Promise.all(transitions.map((a) => a.finished));
        return transitions.map((a) => a.playState);
      });
      expect(ended).toEqual(["finished", "finished"]);
      await stable(side, "collapse-interaction");
      await expect(side.locator("#collapse-keep-input")).toHaveValue("Retained");
    }),
  );
  await compare(page, oracle, ids.interaction);
  await expect.poll(() => sent.statuses).toEqual([200, 200]);
  expect(sent.changes).toEqual([[], ["a"]]);
  expect(sent.changes).toEqual(
    await oracle.evaluate(() => (window as unknown as AuditWindow).collapseOracle.changes),
  );
  await healthy(page, sent.errors);
});
