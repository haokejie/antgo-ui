import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = {
  id: string;
  target: string;
  providerTarget?: string;
  offsetTop?: number;
  offsetBottom?: number;
  prefix?: string;
  rootClass?: string;
  outerClass?: string;
  providerClass?: string;
  providerStyle?: Record<string, string>;
  outerStyle?: Record<string, string>;
  mode?: string;
  token?: Record<string, string | number>;
  componentToken?: Record<string, string | number>;
  hashed?: boolean;
  zeroRuntime?: boolean;
  staticStyle?: boolean;
  variablePrefix?: string;
  variableKey?: string;
  direction?: string;
};
const profiles = (
  JSON.parse(
    readFileSync(path.resolve(__dirname, "../../internal/docsite/demos/affix-audit.json"), "utf8"),
  ) as { profiles: Profile[] }
).profiles;
const hostCSS =
  'html:root{font:16px "Times New Roman";color:#000}body{margin:8px}.native-root{margin:13px;padding:9px;line-height:3;color:rgb(1,2,3)}';
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Affix, ConfigProvider, theme } from 'antd';
const h=React.createElement;
let root, ref, targetKind, changes=[];
const css=(value={})=>Object.fromEntries(Object.entries(value).map(([name,v])=>[name.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),v]));
const target=(kind)=>kind==='null'?null:kind==='element'?document.getElementById('affix79-scroll'):window;
globalThis.affix79Oracle={
 render(p){
  root?.unmount(); changes=[]; targetKind=p.target;
  document.documentElement.lang='en';
  const holder=document.createElement('div');document.body.replaceChildren(holder);root=createRoot(holder);ref=React.createRef();
  const algorithms={default:theme.defaultAlgorithm,dark:theme.darkAlgorithm,compact:theme.compactAlgorithm,'dark-compact':[theme.darkAlgorithm,theme.compactAlgorithm]};
  const settings={algorithm:algorithms[p.mode??'default'],token:p.token,components:{Affix:p.componentToken??{}},zeroRuntime:!!p.zeroRuntime,hashed:p.hashed??true,cssVar:{prefix:p.variablePrefix??'ant',key:p.variableKey??'_R_0_'}};
  const providerKind=p.target==='inherit'?'element':p.providerTarget;
  const affixProps={id:'affix79-pin',ref,prefixCls:p.prefix,className:p.outerClass,rootClassName:p.rootClass,style:{position:'relative',width:'320px',margin:'11px',padding:'0px',...css(p.outerStyle)},onChange:value=>changes.push(value)};
  if(p.target!=='inherit')affixProps.target=()=>target(targetKind);
  if(p.offsetTop!==undefined)affixProps.offsetTop=p.offsetTop;
  if(p.offsetBottom!==undefined)affixProps.offsetBottom=p.offsetBottom;
  const content=h(React.Fragment,null,
   h('section',{id:'affix79-child',className:'sample-child',style:{height:'60px',margin:'3px',padding:'5px',background:'#e6f4ff'}},'Affix content'),
   h('section',{id:'affix79-prefix-child',className:(p.prefix??'ant-affix')+'-child',style:{margin:'3px',padding:'5px'}},'Prefix content'));
  const pin=h(Affix,affixProps,content);
  const scroll=h('div',{id:'affix79-scroll',style:{position:'relative',width:'600px',height:'240px',overflow:'auto',border:'3px solid #8c8c8c',marginTop:'70px',boxSizing:'content-box'}},
   h('div',{style:{height:'180px',width:'900px'}}),h('div',{id:'affix79-region'},pin),h('div',{style:{height:'900px',width:'900px'}}));
  const host=h('div',{id:'affix79-host',style:{fontFamily:'monospace',fontSize:'18px',lineHeight:2,color:'rgb(90, 80, 70)',boxSizing:'content-box'}},scroll,h('div',{style:{height:'1400px'}}));
  const drivers=h('div',{style:{position:'fixed',bottom:'8px',right:'8px'}},h('button',{id:'affix79-force',onClick:()=>ref.current.updatePosition()},'Update position'));
  flushSync(()=>root.render(h(ConfigProvider,{theme:settings,direction:p.direction,getTargetContainer:providerKind?()=>target(providerKind):undefined,affix:{className:p.providerClass,style:css(p.providerStyle)}},host,drivers)));
 },
 force(){ref.current.updatePosition()},
 changes(){return [...changes]},
};`,
    },
    bundle: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  }).then((result) => {
    const output = result.outputFiles[0]?.text;
    if (!output) throw Error("missing pinned Affix oracle");
    return output;
  });
  return bundle;
}

// Pause RO for the padding feedback vector and the isolated two-RAF test.
// Initial bottom vectors can also hold real entries until passive cleanup.
type InitialResizeGate = { ready: () => boolean; release: () => void };
type ResizeGateState = {
  affix79ResizePaused: boolean;
  affix79InitialResize?: InitialResizeGate;
};
async function resizeGate(page: Page, paused: boolean, holdInitial = false) {
  await page.addInitScript(
    ({ paused, holdInitial }) => {
      const state = globalThis as unknown as ResizeGateState;
      state.affix79ResizePaused = paused;
      const Observer = globalThis.ResizeObserver;
      const pending: (() => void)[] = [];
      let held = holdInitial,
        generation = 0;
      globalThis.ResizeObserver = class extends Observer {
        private readonly observed = new Map<Element, number>();
        constructor(callback: ResizeObserverCallback) {
          super((entries, observer) => {
            if (state.affix79ResizePaused) return;
            if (!held) {
              callback(entries, observer);
              return;
            }
            const saved = entries.map((entry) => ({
              entry,
              generation: this.observed.get(entry.target),
            }));
            pending.push(() => {
              const active = saved
                .filter(
                  (item) =>
                    item.generation !== undefined &&
                    this.observed.get(item.entry.target) === item.generation,
                )
                .map((item) => item.entry);
              if (active.length) callback(active, observer);
            });
          });
        }
        observe(target: Element, options?: ResizeObserverOptions) {
          super.observe(target, options);
          if (!this.observed.has(target)) this.observed.set(target, ++generation);
        }
        unobserve(target: Element) {
          this.observed.delete(target);
          super.unobserve(target);
        }
        disconnect() {
          this.observed.clear();
          super.disconnect();
        }
      };
      if (!holdInitial) return;

      // Both implementations rebind these listeners in passive cleanup. Buffer
      // only initial RO delivery until that public boundary, preserving entries.
      const events = new Set([
        "resize",
        "scroll",
        "touchstart",
        "touchmove",
        "touchend",
        "pageshow",
        "load",
      ]);
      const bindings = new Map<EventTarget, Map<EventListenerOrEventListenerObject, Set<string>>>();
      const first = new Map<EventTarget, EventListenerOrEventListenerObject>();
      const relevant = (target: EventTarget) =>
        target === window || (target instanceof HTMLElement && target.id === "affix79-scroll");
      const add = EventTarget.prototype.addEventListener,
        remove = EventTarget.prototype.removeEventListener;
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        add.call(this, type, listener, options);
        if (
          !listener ||
          !relevant(this) ||
          !events.has(type) ||
          (typeof options === "boolean" ? options : options?.capture)
        )
          return;
        let group = bindings.get(this);
        if (!group) {
          group = new Map();
          bindings.set(this, group);
        }
        let types = group.get(listener);
        if (!types) {
          types = new Set();
          group.set(listener, types);
        }
        types.add(type);
        if (types.size === events.size && !first.has(this)) first.set(this, listener);
      };
      EventTarget.prototype.removeEventListener = function (type, listener, options) {
        remove.call(this, type, listener, options);
        if (listener && !(typeof options === "boolean" ? options : options?.capture))
          bindings.get(this)?.get(listener)?.delete(type);
      };
      const ready = () => {
        if (!held) return true;
        if (!document.querySelector("#affix79-pin > [aria-hidden=true]")) return false;
        for (const [target, group] of bindings)
          for (const [listener, types] of group)
            if (types.size === events.size && first.has(target) && listener !== first.get(target))
              return true;
        return false;
      };
      state.affix79InitialResize = {
        ready,
        release: () => {
          if (!held) return;
          if (!ready()) throw Error("Affix initial RO requires the new passive listener");
          held = false;
          try {
            for (const deliver of pending.splice(0)) deliver();
          } finally {
            EventTarget.prototype.addEventListener = add;
            EventTarget.prototype.removeEventListener = remove;
            bindings.clear();
            first.clear();
          }
        },
      };
    },
    { paused, holdInitial },
  );
}
async function releaseInitialResize(page: Page) {
  await page.waitForFunction(
    () => (globalThis as unknown as ResizeGateState).affix79InitialResize?.ready(),
    undefined,
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    const gate = (globalThis as unknown as ResizeGateState).affix79InitialResize;
    if (!gate) throw Error("missing Affix initial RO gate");
    gate.release();
  });
}
function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  return errors;
}
async function open(page: Page, profile: Profile, pauseResize = false, holdInitial = false) {
  await resizeGate(page, pauseResize, holdInitial);
  const errors = health(page);
  const changes: boolean[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname !== "/actions/affix-change") return;
    const envelope = request.postDataJSON() as { data: { affixed: boolean } };
    changes.push(envelope.data.affixed);
  });
  const response = await page.goto(`/components/affix?audit=${profile.id}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  expect(await page.title()).toContain("Affix");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#affix79-child")).toHaveText("Affix content");
  return { errors, changes };
}
async function native(page: Page, profile: Profile, pauseResize = false, holdInitial = false) {
  await resizeGate(page, pauseResize, holdInitial);
  await page.goto("about:blank");
  await page.addStyleTag({ content: hostCSS });
  if (profile.staticStyle) {
    const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
    await page.addStyleTag({
      content: readFileSync(require.resolve("antd/dist/antd.css"), "utf8"),
    });
  }
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    (profile) =>
      (
        globalThis as unknown as { affix79Oracle: { render: (profile: Profile) => void } }
      ).affix79Oracle.render(profile),
    profile,
  );
}
async function stable(page: Page) {
  await page.evaluate(async () => {
    const root = document.getElementById("affix79-pin");
    if (!root) throw Error("missing Affix root");
    const samples: string[] = [];
    let same = 0;
    for (let frame = 0; frame < 40; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const current = JSON.stringify(
        [root, ...root.children].map((node) => {
          const rect = node.getBoundingClientRect();
          const css = getComputedStyle(node);
          return [rect.x, rect.y, rect.width, rect.height, css.position, css.top, css.bottom];
        }),
      );
      same = current === samples.at(-1) ? same + 1 : 0;
      samples.push(current);
      if (frame >= 4 && same >= 3) return;
    }
    throw Error(`Affix geometry did not settle within 40 RAFs: ${samples.slice(-4).join(" | ")}`);
  });
}
async function sample(page: Page) {
  return page.evaluate(() => {
    const root = document.getElementById("affix79-pin");
    if (!root?.lastElementChild) throw Error("missing Affix fixture");
    const fixed = root.lastElementChild;
    const styles = (node: Element, pseudo: string | null = null) => {
      const css = getComputedStyle(node, pseudo);
      return Object.fromEntries(
        Array.from(css)
          .filter((name) => !name.startsWith("--"))
          .map((name) => [name, css.getPropertyValue(name)]),
      );
    };
    const snapshot = (node: Element | null) => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return {
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        css: styles(node),
        before: styles(node, "::before"),
        after: styles(node, "::after"),
      };
    };
    return {
      affixed: root.querySelector(":scope > [aria-hidden=true]") !== null,
      root: snapshot(root),
      fixed: snapshot(fixed),
      child: snapshot(document.getElementById("affix79-child")),
      prefixChild: snapshot(document.getElementById("affix79-prefix-child")),
      placeholder: snapshot(root.querySelector(":scope > [aria-hidden=true]")),
    };
  });
}
async function nativeChanges(page: Page) {
  return page.evaluate(() =>
    (
      globalThis as unknown as { affix79Oracle: { changes: () => boolean[] } }
    ).affix79Oracle.changes(),
  );
}
async function compare(page: Page, oracle: Page, changes: boolean[], label: string) {
  await Promise.all([stable(page), stable(oracle)]);
  expect(await sample(page), label).toEqual(await sample(oracle));
  const expected = await nativeChanges(oracle);
  await expect.poll(() => changes, `${label}: callback order`).toEqual(expected);
  await expect(page.locator("#affix79-report")).toHaveValue(String(expected.at(-1) ?? "none"));
  return (await sample(page)).affixed;
}
async function scroll(page: Page, windowTop: number, elementTop: number, left = 0) {
  await page.evaluate(
    ({ windowTop, elementTop, left }) => {
      const target = document.getElementById("affix79-scroll");
      if (!target) throw Error("missing scroll target");
      window.scrollTo(0, windowTop);
      target.scrollTop = elementTop;
      target.scrollLeft = left;
    },
    { windowTop, elementTop, left },
  );
}
async function rule(page: Page, text: string, id = "affix79-test-style") {
  await page.evaluate(
    ({ text, id }) => {
      document.getElementById(id)?.remove();
      if (!text) return;
      const style = document.createElement("style");
      style.id = id;
      style.nonce = document.querySelector<HTMLScriptElement>("#antgo-config")?.nonce ?? "";
      style.textContent = text;
      document.head.append(style);
    },
    { text, id },
  );
}
function profile(id: string) {
  const selected = profiles.find((p) => p.id === id);
  if (!selected) throw Error(`missing independent Affix profile ${id}`);
  return selected;
}

for (const input of profiles) {
  test(`Affix pinned native API, CSS and geometry: ${input.id}`, async ({ page, context }) => {
    if (input.offsetBottom !== undefined && input.target === "window")
      await page.setViewportSize({ width: 1440, height: 300 });
    const paused = input.id === "provider-style";
    const holdInitial = ["bottom", "both", "element-bottom"].includes(input.id);
    const { errors, changes } = await open(page, input, paused, holdInitial);
    const oracle = await context.newPage();
    const viewport = page.viewportSize();
    if (!viewport) throw Error("Affix audit requires an explicit viewport");
    await oracle.setViewportSize(viewport);
    const nativeErrors = health(oracle);
    await native(oracle, input, paused, holdInitial);
    let observedFixed = await compare(page, oracle, changes, "initial");
    if (holdInitial) {
      await Promise.all([releaseInitialResize(page), releaseInitialResize(oracle)]);
      observedFixed =
        (await compare(page, oracle, changes, "initial RO delivery")) || observedFixed;
    }
    for (const stage of [
      { name: "element scroll", windowTop: 0, elementTop: 260, left: 0 },
      { name: "window scroll", windowTop: 420, elementTop: 260, left: 0 },
      { name: "horizontal scroll", windowTop: 420, elementTop: 260, left: 80 },
    ]) {
      await Promise.all([
        scroll(page, stage.windowTop, stage.elementTop, stage.left),
        scroll(oracle, stage.windowTop, stage.elementTop, stage.left),
      ]);
      observedFixed = (await compare(page, oracle, changes, stage.name)) || observedFixed;
    }
    await Promise.all([scroll(page, 0, 0), scroll(oracle, 0, 0)]);
    await compare(page, oracle, changes, "scroll return");
    await Promise.all([
      page.locator("#affix79-force").click(),
      oracle.locator("#affix79-force").click(),
    ]);
    await compare(page, oracle, changes, "forced return");
    expect(observedFixed, "every non-null vector must exercise an actual fixed paint").toBe(
      input.target !== "null",
    );
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    expect(await page.locator("#affix79-pin [style]").count()).toBe(0);
    await oracle.close();
  });
}

test("Affix lazy scroll keeps paint while Ref UpdatePosition performs forced geometry measurement @smoke", async ({
  page,
  context,
}) => {
  const input = profile("element");
  const { errors, changes } = await open(page, input, true);
  const oracle = await context.newPage();
  await native(oracle, input, true);
  await Promise.all([scroll(page, 0, 260), scroll(oracle, 0, 260)]);
  await compare(page, oracle, changes, "fixed before width change");
  const before = (await sample(page)).fixed?.rect.width;
  if (before === undefined) throw Error("missing initial fixed geometry");
  await Promise.all([
    rule(page, "#affix79-pin{width:360px!important}"),
    rule(oracle, "#affix79-pin{width:360px!important}"),
  ]);
  await Promise.all([scroll(page, 0, 260, 80), scroll(oracle, 0, 260, 80)]);
  await compare(page, oracle, changes, "lazy width remains painted");
  expect((await sample(page)).fixed?.rect.width).toBe(before);
  await Promise.all([
    page.locator("#affix79-force").click(),
    oracle.locator("#affix79-force").click(),
  ]);
  await compare(page, oracle, changes, "forced width updated");
  expect((await sample(page)).fixed?.rect.width).toBeGreaterThan(before);
  expect(changes).toEqual([true]);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Affix preserves native fixed state for a missing target and a hidden zero rectangle", async ({
  page,
  context,
}) => {
  const input = profile("element");
  const { errors, changes } = await open(page, input);
  const oracle = await context.newPage();
  await native(oracle, input);
  await compare(page, oracle, changes, "initial unfixed before target changes");
  await Promise.all([scroll(page, 0, 260), scroll(oracle, 0, 260)]);
  await compare(page, oracle, changes, "initial fixed");
  for (const current of [page, oracle])
    await current.locator("#affix79-scroll").evaluate((node) => {
      node.id = "affix79-missing-target";
    });
  await Promise.all([
    page.locator("#affix79-force").click(),
    oracle.locator("#affix79-force").click(),
  ]);
  await compare(page, oracle, changes, "target getter returns null");
  for (const current of [page, oracle])
    await current.locator("#affix79-missing-target").evaluate((node) => {
      node.id = "affix79-scroll";
    });
  await Promise.all([
    rule(page, "#affix79-pin{display:none!important}"),
    rule(oracle, "#affix79-pin{display:none!important}"),
  ]);
  await Promise.all([
    page.locator("#affix79-force").click(),
    oracle.locator("#affix79-force").click(),
  ]);
  await compare(page, oracle, changes, "hidden zero rectangle");
  expect((await sample(page)).affixed).toBe(true);
  expect(changes).toEqual([true]);
  await Promise.all([rule(page, ""), rule(oracle, "")]);
  await compare(page, oracle, changes, "visible same fixed owner");
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Affix public destroy/mount releases geometry and listeners without duplicate registrations", async ({
  page,
}) => {
  const { errors, changes } = await open(page, profile("element"));
  await stable(page);
  await scroll(page, 0, 260);
  await expect(page.locator("#affix79-report")).toHaveValue("true");
  const ownerStyles = () =>
    page.locator('style[data-antgo-component-style="affix79-pin:motion:affix-geometry"]');
  await expect(ownerStyles()).toHaveCount(1);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("affix79-pin");
    if (!script || !root) throw Error("missing Affix/runtime");
    const runtime = await import(script.src);
    await runtime.destroy(root);
  });
  await expect(ownerStyles()).toHaveCount(0);
  await expect(page.locator("#affix79-pin > [aria-hidden=true]")).toHaveCount(0);
  await expect(page.locator("#affix79-pin-fixed")).toHaveAttribute("class", "");
  await scroll(page, 0, 0);
  await stable(page);
  expect(changes).toEqual([true]);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("affix79-pin");
    if (!script || !root) throw Error("missing Affix/runtime");
    const runtime = await import(script.src);
    await runtime.mount(root);
    await runtime.mount(root);
  });
  await stable(page);
  expect(changes).toEqual([true]);
  await expect(ownerStyles()).toHaveCount(1);
  await scroll(page, 0, 260);
  await expect.poll(() => changes).toEqual([true, true]);
  // onChange precedes the new paint and its observer subscription.
  await expect(page.locator("#affix79-pin-fixed")).toHaveCSS("position", "fixed");
  await stable(page);
  expect(changes).toEqual([true, true]);
  await scroll(page, 0, 0);
  await expect(page.locator("#affix79-report")).toHaveValue("false");
  await stable(page);
  expect(changes).toEqual([true, true, false]);
  expect(errors).toEqual([]);
});

async function scrollBeforeFirstMeasure(page: Page) {
  await page.addInitScript(() => {
    const record = {
      rafs: 0,
      measurements: 0,
      trigger: null as null | { rafs: number; measurements: number },
    };
    (globalThis as unknown as { affix79Early: typeof record }).affix79Early = record;
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      frame((time) => {
        record.rafs++;
        callback(time);
      });
    const bounds = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (this.id === "affix79-pin") record.measurements++;
      return bounds.call(this);
    };
    const add = EventTarget.prototype.addEventListener;
    const events = new Set<string>();
    EventTarget.prototype.addEventListener = function (type, callback, options) {
      add.call(this, type, callback, options);
      if (
        !(this instanceof HTMLElement) ||
        this.id !== "affix79-scroll" ||
        !["resize", "scroll", "touchstart", "touchmove", "touchend", "pageshow", "load"].includes(
          type,
        )
      )
        return;
      events.add(type);
      if (events.size === 7 && record.trigger === null) {
        record.trigger = { rafs: record.rafs, measurements: record.measurements };
        this.scrollTop = 260;
      }
    };
  });
}

test("Affix independent first-frame RAFs observe the same native committed state", async ({
  page,
  context,
}) => {
  const input = profile("element");
  await scrollBeforeFirstMeasure(page);
  const { errors, changes } = await open(page, input, true);
  const oracle = await context.newPage();
  await scrollBeforeFirstMeasure(oracle);
  await native(oracle, input, true);
  for (const current of [page, oracle])
    expect(
      await current.evaluate(
        () =>
          (globalThis as unknown as { affix79Early: { trigger: unknown } }).affix79Early.trigger,
      ),
    ).toEqual({ rafs: 0, measurements: 0 });
  await compare(
    page,
    oracle,
    changes,
    "same pre-RAF scroll and two independent initial measurements",
  );
  expect(await nativeChanges(oracle)).toEqual([true, true]);
  expect(changes).toEqual([true, true]);
  expect(errors).toEqual([]);
  await oracle.close();
});
