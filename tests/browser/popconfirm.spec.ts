import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { AnimationTimeState } from "../../internal/browser/shared/animation-clock";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "basic" | "model" | "async";
type Entry = { name: string; data: unknown };
type Environment = {
  css: Record<string, string>;
  x: number;
  y: number;
  width: number;
  lang: string;
};
type AuditWindow = Window & {
  popconfirmSamplingClock: {
    captureAnimationTime(animation: Animation): AnimationTimeState;
    restoreAnimationTime(animation: Animation, saved: AnimationTimeState): void;
  };
  popconfirmRestoreLoading?: () => unknown[];
  popconfirmAudit: { errors: string[]; csp: string[] };
  popconfirmOracle: {
    events: Entry[];
    mount(profile: Profile, env: Environment): void;
    enable(): void;
    refresh(): void;
    hold(): void;
    finish(success: boolean): void;
  };
};
const nativeErrors = new WeakMap<Page, { errors: string[]; console: string[] }>();
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.6.7"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Popconfirm,ConfigProvider,Input,Button}from'antd';
const h=React.createElement,events=[];let enable,refresh,resolve,reject;const log=(name,data)=>events.push({name,data});
const dom=e=>({type:e.type,targetID:e.target.id||'',currentTargetID:e.currentTarget.id||'',button:e.button,defaultPrevented:e.defaultPrevented});
const button=e=>({altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,button:e.button});
const open=value=>log('open',value),after=value=>log('after',value),cancel=e=>log('cancel',dom(e));
function props(id){return{id:id+'-content',title:'Remove this item?',description:'This action cannot be undone.',okText:'Confirm',cancelText:'Cancel',placement:'bottomLeft',onOpenChange:open,afterOpenChange:after,onConfirm:e=>{log('confirm',dom(e));return Promise.resolve();},onCancel:cancel,onPopupClick:e=>log('popup',dom(e)),okButtonProps:{id:id+'-ok'},cancelButtonProps:{id:id+'-cancel'}};}
const trigger=(id,text)=>h('button',{id:id+'-trigger',type:'button',className:'popconfirm-audit-trigger','data-audit-trigger':id,style:{font:'inherit',padding:'6px 12px',border:'1px solid rgb(217, 217, 217)',background:'rgb(255, 255, 255)'}},text);
function View({profile}){const[enabled,setEnabled]=React.useState(false),[updated,setUpdated]=React.useState(false),[opened,setOpened]=React.useState(false);enable=()=>setEnabled(true);refresh=()=>{setEnabled(true);setUpdated(true);};const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'popconfirm-audit'}},popconfirm:{className:'popconfirm-provider',classNames:{root:'provider-root',title:'provider-title',icon:'provider-icon'},styles:{container:{padding:'14px'},content:{color:'rgb(75, 65, 95)'}}}};let body;
if(profile==='basic'){provider.direction='rtl';const p=props('popconfirm-basic');p.classNames={root:'local-root',container:'local-container',arrow:'local-arrow',title:'local-title',content:'local-content',icon:'local-icon'};p.styles={root:{border:'1px solid rgb(217, 217, 217)'},container:{padding:'18px'},arrow:{opacity:0.75},title:{fontWeight:500},content:{lineHeight:'24px'},icon:{color:'rgb(200, 45, 65)'}};body=h(Popconfirm,p,trigger('popconfirm-basic','Basic trigger'));}
else if(profile==='model'){const p=props('popconfirm-bound');p.open=opened;p.disabled=!enabled;p.onOpenChange=value=>{open(value);setOpened(value);};p.title=()=>updated?'Revised confirmation':'Bound confirmation';p.description=h(Input,{id:'popconfirm-draft',defaultValue:'draft',style:{width:'140px'}});body=[h(Popconfirm,{key:'locked',...props('popconfirm-locked'),open:false},trigger('popconfirm-locked','Locked trigger')),h('div',{key:'region',id:'popconfirm-audit-region'},h(Popconfirm,p,trigger('popconfirm-bound','Bound trigger')))];}
else{const action=e=>{log('confirm',dom(e));return new Promise((yes,no)=>{resolve=yes;reject=no;});};const p=props('popconfirm-async');p.onConfirm=action;const q=props('popconfirm-quiet');q.onConfirm=action;q.okButtonProps.loading=false;const r=props('popconfirm-overrides');r.okButtonProps={id:'popconfirm-overrides-ok',type:'dashed',size:'large',danger:true,'data-action':'ok',onClick:e=>log('override-ok',button(e))};r.cancelButtonProps={id:'popconfirm-overrides-cancel',type:'text',danger:true,'data-action':'cancel',onClick:e=>log('override-cancel',button(e))};body=[h(Popconfirm,{key:'normal',...p},trigger('popconfirm-async','Async trigger')),h(Popconfirm,{key:'quiet',...q},trigger('popconfirm-quiet','No loading override')),h(Popconfirm,{key:'overrides',...r},trigger('popconfirm-overrides','Button overrides'))];}
return h(ConfigProvider,provider,...(Array.isArray(body)?body:[body]),h(Button,{id:'popconfirm-outside'},'Outside'));}
window.popconfirmOracle={events,mount(profile,env){document.documentElement.lang=env.lang;const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);host.style.width=env.width+'px';host.style.position='absolute';host.style.left=env.x+'px';host.style.top=env.y+'px';flushSync(()=>createRoot(host).render(h(View,{profile})));},enable(){flushSync(enable);},refresh(){flushSync(refresh);},hold(){resolve=undefined;reject=undefined;},finish(success){if(typeof resolve!=='function'||typeof reject!=='function')throw Error('no native pending promise');if(success)resolve();else reject(Error('popconfirm audit rejection'));}};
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
  const v = raw as { kind: string; scalar?: unknown; number?: string };
  if (v.kind === "number") return Number(v.number);
  if (v.kind === "boolean" || v.kind === "string") return v.scalar;
  throw Error("invalid Popconfirm event scalar");
}
function normalize(name: string, raw: unknown, ownedPopupID?: string): unknown {
  if (name !== "confirm" && name !== "cancel" && name !== "popup") return raw;
  const e = raw as Record<string, unknown>,
    p = e.properties as Record<string, unknown>;
  let currentTargetID = e.currentTargetID;
  if (name === "popup" && ownedPopupID !== undefined && currentTargetID === ownedPopupID)
    currentTargetID = "";
  return {
    type: e.type,
    targetID: e.targetID,
    currentTargetID,
    button: scalar(p.button),
    defaultPrevented: scalar(p.defaultPrevented),
  };
}
type HTTPEntry = {
  name: string;
  envelope: Record<string, unknown>;
  status?: number;
  body?: string;
  finished: boolean;
  failure?: string;
};
async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    consoleErrors: string[] = [],
    events: Entry[] = [],
    ledger: HTTPEntry[] = [];
  const match = (url: string) => new URL(url).pathname.startsWith(`/events/popconfirm/${profile}/`);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => recordConsoleError(m, consoleErrors));
  page.on("request", (r) => {
    if (r.method() !== "POST" || !match(r.url())) return;
    const envelope = r.postDataJSON(),
      name = new URL(r.url()).pathname.split("/").at(-1) ?? "";
    events.push({ name, data: normalize(name, envelope.data) });
    ledger.push({ name, envelope, finished: false });
  });
  const entry = (request: { postDataJSON(): unknown }) => {
    const e = request.postDataJSON() as { request: string },
      found = ledger.find((value) => value.envelope.request === e.request);
    if (!found) throw Error("missing Popconfirm HTTP ledger");
    return found;
  };
  page.on("response", async (r) => {
    if (r.request().method() !== "POST" || !match(r.url())) return;
    const e = entry(r.request());
    e.status = r.status();
    try {
      e.body = (await r.body()).toString();
    } catch (error) {
      e.failure = String(error);
    }
  });
  page.on("requestfinished", (r) => {
    if (r.method() === "POST" && match(r.url())) entry(r).finished = true;
  });
  page.on("requestfailed", (r) => {
    if (r.method() === "POST" && match(r.url()))
      entry(r).failure = r.failure()?.errorText ?? "missing request failure";
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).popconfirmAudit = audit;
    document.addEventListener("antgo:error", (e) =>
      audit.errors.push(String((e as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (e) =>
      audit.csp.push(e.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/popconfirm?audit=popconfirm&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, consoleErrors, events, ledger };
}
async function native(page: Page, profile: Profile) {
  const env = await page.locator("#popconfirm-audit-host").evaluate((node): Environment => {
    const s = getComputedStyle(node),
      r = node.getBoundingClientRect(),
      names = [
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
        ...[...s].filter((n) => n.startsWith("--")),
      ];
    return {
      css: Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n)])),
      x: r.x,
      y: r.y,
      width: r.width,
      lang: document.documentElement.lang,
    };
  });
  const oracle = await page.context().newPage(),
    errors: string[] = [],
    consoleErrors: string[] = [];
  oracle.on("pageerror", (e) => errors.push(e.message));
  oracle.on("console", (m) => recordConsoleError(m, consoleErrors));
  nativeErrors.set(oracle, { errors, console: consoleErrors });
  await oracle.setContent(
    '<!doctype html><html><head></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).popconfirmOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
const popup = (page: Page) => page.locator(".ant-popover.ant-popconfirm:visible");
async function stable(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.getAnimations().filter((a) => {
            const t = a.effect?.getComputedTiming();
            return t && Number.isFinite(t.endTime) && (a.pending || a.playState === "running");
          }).length,
      ),
    )
    .toBe(0);
  await expect(page.locator(".ant-popover:visible[class*='-leave']")).toHaveCount(0);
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
async function inspect(page: Page, full: boolean, nativeReference = false) {
  return page.evaluate(
    ({ full, inputExtras, nativeReference }) => {
      const css = (node: Element, pseudo?: string) => {
        const s = getComputedStyle(node, pseudo);
        return Object.fromEntries([...s].map((n) => [n, s.getPropertyValue(n)]));
      };
      const endedWaves: unknown[] = [];
      const nativeLoadingResidue: unknown[] = [];
      // React can retain the fully collapsed wrapper when a cached popup
      // hides before transitionend. Record the native-only subtree separately.
      const endedLoading = (node: Element) => {
        if (!nativeReference || !(node instanceof HTMLSpanElement)) return false;
        const button = node.parentElement;
        if (
          !(button instanceof HTMLButtonElement) ||
          button.id !== "popconfirm-async-ok" ||
          button.classList.contains("ant-btn-loading") ||
          button.closest('.ant-popover-container[role="tooltip"]')?.id !==
            "popconfirm-async-content" ||
          [...node.classList].sort().join() !==
            "ant-btn-icon,ant-btn-loading-icon,ant-btn-loading-icon-motion,ant-btn-loading-icon-motion-leave,ant-btn-loading-icon-motion-leave-active" ||
          node.getAttributeNames().some((name) => name !== "class" && name !== "style") ||
          node.childNodes.length !== 1 ||
          node.textContent ||
          node.getAnimations().length
        )
          return false;
        const glyph = node.firstElementChild;
        if (
          !glyph?.matches(
            'span.anticon.anticon-loading.anticon-spin[role="img"][aria-label="loading"]',
          ) ||
          glyph.childNodes.length !== 1 ||
          glyph.firstElementChild?.childNodes.length !== 1 ||
          !glyph.querySelector(':scope > svg[data-icon="loading"][aria-hidden="true"] > path')
        )
          return false;
        const rect = node.getBoundingClientRect(),
          style = getComputedStyle(node);
        return (
          rect.width === 0 && rect.height === 0 && style.width === "0px" && style.opacity === "0"
        );
      };
      const endedWave = (node: Element) => {
        if (!nativeReference || !(node instanceof HTMLDivElement)) return false;
        const button = node.parentElement;
        if (!(button instanceof HTMLButtonElement) || !button.classList.contains("ant-btn"))
          return false;
        const owner = ["basic", "bound", "async", "quiet", "overrides"]
          .map((name) => `popconfirm-${name}`)
          .find((id) => button.id === `${id}-ok` || button.id === `${id}-cancel`);
        if (
          !owner ||
          !button.parentElement?.classList.contains("ant-popconfirm-buttons") ||
          button.closest('.ant-popover-container[role="tooltip"]')?.id !== `${owner}-content` ||
          node.getAttributeNames().join() !== "style" ||
          [...node.style].sort().join() !== "left,position,top" ||
          node.style.position !== "absolute" ||
          node.style.left !== "0px" ||
          node.style.top !== "0px" ||
          node.childNodes.length !== 1
        )
          return false;
        const wave = node.firstChild;
        if (
          !(wave instanceof HTMLDivElement) ||
          wave.getAttributeNames().sort().join() !== "class,style" ||
          [...wave.classList].sort().join() !==
            "ant-wave,wave-motion,wave-motion-appear,wave-motion-appear-active" ||
          [...wave.style].sort().join() !==
            "--ant-wave-color,border-bottom-left-radius,border-bottom-right-radius,border-top-left-radius,border-top-right-radius,height,left,top,width" ||
          wave.childNodes.length !== 0 ||
          node.getAnimations({ subtree: true }).length !== 0
        )
          return false;
        const rect = node.getBoundingClientRect(),
          style = getComputedStyle(wave);
        return (
          rect.width === 0 &&
          rect.height === 0 &&
          style.opacity === "0" &&
          style.pointerEvents === "none"
        );
      };
      const shape = (node: Node, mapNative = true, sampleFull = full): unknown => {
        if (!(node instanceof Element)) return { kind: node.nodeType, text: node.nodeValue };
        if (node.tagName === "TEMPLATE") return null;
        if (mapNative && endedLoading(node)) {
          nativeLoadingResidue.push({ html: node.outerHTML, snapshot: shape(node, false, true) });
          return null;
        }
        if (mapNative && endedWave(node)) {
          endedWaves.push({
            buttonID: node.parentElement?.id,
            contentID: node.closest('.ant-popover-container[role="tooltip"]')?.id,
            html: node.outerHTML,
            snapshot: shape(node, false, true),
            animations: node.getAnimations({ subtree: true }).map((animation) => ({
              playState: animation.playState,
              pending: animation.pending,
              currentTime: animation.currentTime,
              startTime: animation.startTime,
              timing: animation.effect?.getComputedTiming(),
              keyframes:
                animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : null,
            })),
          });
          return null;
        }
        const c = [...node.classList].sort(),
          input = node instanceof HTMLInputElement;
        if (input) {
          const i = c.indexOf("ant-input-css-var");
          if (i >= 0) c.splice(i, 1);
        }
        const button = node.parentElement;
        if (
          node instanceof HTMLSpanElement &&
          node.dataset.antgoPart === "button-content" &&
          node.dataset.antgoButtonPart === "content" &&
          button instanceof HTMLButtonElement &&
          button.dataset.antgoComponent === "button" &&
          button.id !== "" &&
          node.dataset.antgoButtonPartOwner === button.id &&
          button.querySelectorAll(':scope > span[data-antgo-part="button-content"]').length === 1
        ) {
          const i = c.indexOf("ant-btn-content");
          if (i >= 0) c.splice(i, 1);
        }
        const attrs = [...node.attributes]
          .filter(
            (a) =>
              !a.name.startsWith("data-antgo-") &&
              a.name !== "style" &&
              a.name !== "class" &&
              !(a.name === "id" && node.classList.contains("ant-popover")),
          )
          .map((a) => ({
            name: a.name,
            namespace: a.namespaceURI,
            localName: a.localName,
            value: a.value,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        const children: unknown[] = [];
        for (const child of node.childNodes) {
          const value = shape(child, mapNative, sampleFull);
          if (value === null) continue;
          const old = children.at(-1) as { kind?: number; text?: string } | undefined,
            next = value as { kind?: number; text?: string };
          if (old?.kind === 3 && next.kind === 3) old.text = (old.text ?? "") + (next.text ?? "");
          else children.push(value);
        }
        const r = node.getBoundingClientRect(),
          styles = sampleFull
            ? [css(node), css(node, "::before"), css(node, "::after")]
            : undefined;
        if (styles && input)
          for (const style of styles) {
            const actual = Object.keys(style)
              .filter((n) => n.startsWith("--antgo-input-"))
              .sort();
            if (actual.length && JSON.stringify(actual) !== JSON.stringify([...inputExtras].sort()))
              throw Error("unexpected Input private CSS variables");
            for (const name of actual) delete style[name];
          }
        return {
          tag: node.tagName,
          namespace: node.namespaceURI,
          attrs,
          classes: c,
          value: input ? node.value : null,
          rect: { x: r.x, y: r.y, width: r.width, height: r.height },
          css: styles?.[0],
          before: styles?.[1],
          after: styles?.[2],
          children,
        };
      };
      const frames = [...document.querySelectorAll(".ant-popover.ant-popconfirm")].filter((n) => {
        const s = getComputedStyle(n),
          r = n.getBoundingClientRect();
        return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
      });
      return { frames: frames.map((node) => shape(node)), endedWaves, nativeLoadingResidue };
    },
    { full, inputExtras, nativeReference },
  );
}
let loadingClockBundle: Promise<string> | undefined;
const loadingClockPages = new WeakSet<Page>();
async function sampleLoading(page: Page) {
  if (!loadingClockPages.has(page)) {
    loadingClockBundle ??= build({
      stdin: {
        resolveDir: path.resolve(__dirname, "../.."),
        contents:
          'import {captureAnimationTime,restoreAnimationTime} from "./internal/browser/shared/animation-clock.ts";globalThis.popconfirmSamplingClock={captureAnimationTime,restoreAnimationTime};',
        loader: "ts",
      },
      bundle: true,
      format: "iife",
      write: false,
    }).then((result) => result.outputFiles[0].text);
    await page.evaluate(
      (code) => {
        const config = document.querySelector<HTMLScriptElement>("#antgo-config");
        if (config && !config.nonce) throw Error("missing Popconfirm sampling nonce");
        const script = document.createElement("script");
        if (config) script.nonce = config.nonce;
        script.textContent = code;
        document.head.append(script);
        try {
          const api = (window as unknown as AuditWindow).popconfirmSamplingClock;
          if (
            typeof api?.captureAnimationTime !== "function" ||
            typeof api.restoreAnimationTime !== "function"
          )
            throw Error("missing Popconfirm sampling clock module");
        } finally {
          script.remove();
        }
      },
      await loadingClockBundle,
    );
    loadingClockPages.add(page);
  }
  return page.evaluate(async () => {
    const state = window as unknown as AuditWindow;
    if (state.popconfirmRestoreLoading) throw Error("Popconfirm loading sample already active");
    const api = state.popconfirmSamplingClock;
    const view = (animation: CSSAnimation) => ({
      name: animation.animationName,
      duration: animation.effect?.getTiming().duration,
      iterations:
        animation.effect?.getTiming().iterations === Infinity
          ? "Infinity"
          : animation.effect?.getTiming().iterations,
      currentTime: animation.currentTime,
      startTime: animation.startTime,
      timelineTime: animation.timeline?.currentTime,
      playbackRate: animation.playbackRate,
      playState: animation.playState,
      pending: animation.pending,
    });
    const saved: {
      buttonID: string;
      animation: CSSAnimation;
      clock: AnimationTimeState;
      before: ReturnType<typeof view>;
    }[] = [];
    const restore = () => {
      const result: unknown[] = [],
        errors: unknown[] = [];
      for (const row of saved) {
        try {
          api.restoreAnimationTime(row.animation, row.clock);
          result.push({ buttonID: row.buttonID, after: view(row.animation) });
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length)
        throw new AggregateError(errors, "Popconfirm loading clock restoration failed");
      return result;
    };
    state.popconfirmRestoreLoading = restore;
    try {
      for (const name of ["basic", "bound", "async", "quiet", "overrides"]) {
        const owner = `popconfirm-${name}`;
        for (const action of ["ok", "cancel"]) {
          const button = document.getElementById(`${owner}-${action}`);
          if (!(button instanceof HTMLButtonElement) || !button.classList.contains("ant-btn"))
            continue;
          if (
            !button.parentElement?.classList.contains("ant-popconfirm-buttons") ||
            button.closest('.ant-popover-container[role="tooltip"]')?.id !== `${owner}-content`
          )
            continue;
          const popup = button.closest(".ant-popover.ant-popconfirm");
          if (!popup) throw Error("missing Popconfirm loading owner");
          const style = getComputedStyle(popup),
            rect = popup.getBoundingClientRect();
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            !rect.width ||
            !rect.height
          )
            continue;
          for (const wrapper of button.querySelectorAll(
            ":scope > span.ant-btn-icon.ant-btn-loading-icon",
          )) {
            for (const icon of wrapper.querySelectorAll(
              ":scope > span.anticon.anticon-loading.anticon-spin",
            )) {
              if (icon.querySelectorAll(':scope > svg[data-icon="loading"]').length !== 1)
                throw Error("invalid LoadingOutlined SVG identity");
              const animations = icon
                .getAnimations()
                .filter(
                  (animation): animation is CSSAnimation =>
                    animation instanceof CSSAnimation &&
                    animation.animationName === "loadingCircle" &&
                    animation.effect instanceof KeyframeEffect &&
                    animation.effect.target === icon,
                );
              if (animations.length !== 1) throw Error("missing owned loadingCircle animation");
              const animation = animations[0],
                timing = animation.effect?.getTiming();
              if (timing?.duration !== 1000 || timing.iterations !== Infinity)
                throw Error("unexpected loadingCircle timing");
              saved.push({
                buttonID: button.id,
                animation,
                clock: api.captureAnimationTime(animation),
                before: view(animation),
              });
            }
          }
        }
      }
      for (const row of saved) row.animation.pause();
      await Promise.all(saved.map((row) => row.animation.ready));
      for (const row of saved) {
        row.animation.currentTime = 125;
        if (row.animation.currentTime !== 125)
          throw Error("loadingCircle sample time was not accepted");
      }
      return saved.map((row) => ({
        buttonID: row.buttonID,
        original: row.before,
        clock: row.clock,
        sampled: view(row.animation),
      }));
    } catch (error) {
      delete state.popconfirmRestoreLoading;
      try {
        restore();
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], "Popconfirm loading sample failed");
      }
      throw error;
    }
  });
}
async function restoreLoading(page: Page) {
  return page.evaluate(() => {
    const state = window as unknown as AuditWindow,
      restore = state.popconfirmRestoreLoading;
    if (!restore) throw Error("missing Popconfirm loading clock restore");
    delete state.popconfirmRestoreLoading;
    return restore();
  });
}

async function compare(page: Page, oracle: Page, label: string, full = true) {
  await stable(page);
  await stable(oracle);
  const sampled: { side: string; page: Page; values: Awaited<ReturnType<typeof sampleLoading>> }[] =
    [];
  const restored: { side: string; values: unknown[] }[] = [],
    errors: unknown[] = [];
  const file = test.info().outputPath(`popconfirm-${label.replace(/[^a-z0-9-]+/gi, "-")}.json`);
  try {
    for (const [side, target] of [
      ["actual", page],
      ["expected", oracle],
    ] as const)
      sampled.push({ side, page: target, values: await sampleLoading(target) });
    const actual = await inspect(page, full),
      expected = await inspect(oracle, full, true);
    await writeFile(
      file,
      JSON.stringify(
        {
          actual: actual.frames,
          expected: expected.frames,
          endedWaves: { actual: actual.endedWaves, expected: expected.endedWaves },
          nativeLoadingResidue: expected.nativeLoadingResidue,
        },
        null,
        2,
      ),
    );
    try {
      expect(actual.frames, label).toEqual(expected.frames);
    } catch (error) {
      await test
        .info()
        .attach(`popconfirm-${label}`, { path: file, contentType: "application/json" });
      throw error;
    }
  } catch (error) {
    errors.push(error);
  } finally {
    for (const row of sampled) {
      try {
        restored.push({ side: row.side, values: await restoreLoading(row.page) });
      } catch (error) {
        errors.push(error);
      }
    }
    await writeFile(
      `${file}.loading-clocks.json`,
      JSON.stringify(
        { sampled: sampled.map(({ side, values }) => ({ side, values })), restored },
        null,
        2,
      ),
    );
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1)
    throw new AggregateError(errors, "Popconfirm comparison and loading clock restoration failed");
}
async function show(page: Page, oracle: Page, id: string) {
  for (const side of [page, oracle]) {
    await side.locator(`#${id}-trigger`).click();
    await expect(popup(side)).toHaveCount(1);
  }
}
async function hidden(page: Page, oracle: Page) {
  for (const side of [page, oracle]) {
    await stable(side);
    await expect(popup(side)).toHaveCount(0);
  }
}
async function clickBlankOutside(page: Page) {
  const point = await page.evaluate(() => {
    const width = Math.min(innerWidth, document.documentElement.clientWidth),
      height = innerHeight;
    const candidates = [
      [width - 16, height - 16],
      [width - 16, height / 2],
      [width / 2, height - 16],
      [16, height - 16],
      [width - 16, 16],
    ];
    const interactive =
      'a,button,input,select,textarea,label,summary,iframe,video,audio,[href],[tabindex],[contenteditable]:not([contenteditable="false"]),[role="button"],[role="link"],[role="checkbox"],[role="radio"],[role="switch"],[role="combobox"],[role="listbox"],[role="option"],[role="menuitem"],[role="menu"],[role="tooltip"],.ant-popover,.ant-tooltip';
    for (const [x, y] of candidates) {
      const target = document.elementFromPoint(x, y);
      if (!target || target.closest(interactive)) continue;
      const inPopup = [...document.querySelectorAll(".ant-popover.ant-popconfirm")].some((node) => {
        const style = getComputedStyle(node),
          rect = node.getBoundingClientRect();
        return (
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          rect.width > 0 &&
          rect.height > 0 &&
          x >= rect.left &&
          x < rect.right &&
          y >= rect.top &&
          y < rect.bottom
        );
      });
      if (!inPopup) return { x, y, target: { tag: target.tagName, id: target.id } };
    }
    throw Error("no noninteractive blank point outside Popconfirm");
  });
  await page.mouse.click(point.x, point.y);
}
async function healthy(
  page: Page,
  oracle: Page,
  audit: Awaited<ReturnType<typeof open>>,
  rejected = false,
) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).popconfirmOracle.events,
  );
  const popupIDs = new Map<unknown, string>(
    await page.evaluate(() => {
      const ids: [string, string][] = [];
      for (const node of document.querySelectorAll<HTMLElement>("[data-antgo-popconfirm-popup]")) {
        const owner = node.dataset.antgoPopconfirmPopup;
        if (!owner) continue;
        const source = document.getElementById(owner);
        if (
          source instanceof HTMLTemplateElement &&
          source.dataset.antgoComponent === "popover" &&
          source.dataset.antgoTooltipSource === owner &&
          node.dataset.antgoTooltipPopup === owner &&
          node.id === `${owner}-popup` &&
          document.getElementById(node.id) === node
        )
          ids.push([owner, node.id]);
      }
      return ids;
    }),
  );
  await expect
    .poll(() =>
      audit.ledger.map((e) => ({
        name: e.name,
        data: normalize(e.name, e.envelope.data, popupIDs.get(e.envelope.instance)),
      })),
    )
    .toEqual(expected);
  await expect.poll(() => audit.ledger.every((e) => e.finished && e.body !== undefined)).toBe(true);
  expect(audit.ledger.every((e) => e.failure === undefined)).toBe(true);
  expect(audit.errors).toEqual([]);
  const browser = await page.evaluate(() => (window as unknown as AuditWindow).popconfirmAudit);
  expect(browser.csp).toEqual([]);
  const native = nativeErrors.get(oracle);
  if (!native) throw Error("missing Native error ledger");
  if (rejected) {
    expect(browser.errors).toHaveLength(1);
    expect(browser.errors[0]).toContain(
      "antgo: event request failed (500): event: handler failed: popconfirm audit rejection",
    );
    expect(native.errors).toEqual(["popconfirm audit rejection"]);
    for (const e of audit.consoleErrors)
      expect(e.includes("popconfirm audit rejection") || e.includes("status of 500")).toBe(true);
    for (const e of native.console) expect(e).toContain("popconfirm audit rejection");
    expect(audit.ledger.filter((e) => e.status === 500)).toHaveLength(1);
  } else {
    expect(browser.errors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
    expect(native.errors).toEqual([]);
    expect(native.console).toEqual([]);
  }
  for (const e of audit.ledger) {
    if (e.status === 500) {
      expect(rejected).toBe(true);
      expect(e.body).toBe("event: handler failed: popconfirm audit rejection\n");
    } else {
      expect(e.status).toBe(200);
      const response = JSON.parse(e.body as string);
      expect(response.outcome).toBe("ok");
      for (const key of ["protocol", "build", "scope", "request", "sequence", "region", "revision"])
        expect(response[key]).toEqual(e.envelope[key]);
    }
  }
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(
    await page.evaluate(() => {
      const c = document.querySelector<HTMLScriptElement>("#antgo-config");
      return (
        !!c?.nonce &&
        [...document.querySelectorAll<HTMLStyleElement>("head style")].every(
          (s) => s.nonce === c.nonce && s.sheet !== null && s.isConnected,
        )
      );
    }),
  ).toBe(true);
  await writeFile(
    test.info().outputPath("popconfirm-http-ledger.json"),
    JSON.stringify(
      { ledger: audit.ledger, expected, errors: browser.errors, nativeErrors: native.errors },
      null,
      2,
    ),
  );
}
async function control(page: Page, mode?: string) {
  const response = mode
    ? await page.request.post(`/audit/popconfirm/control?mode=${mode}`)
    : await page.request.get("/audit/popconfirm/control");
  expect(response.status()).toBe(200);
  return response.json() as Promise<{
    calls: number;
    active: number;
    finished: number;
    canceled: number;
  }>;
}

test("Popconfirm RTL Provider six parts, confirmation and cancel match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "basic"),
    oracle = await native(page, "basic");
  await show(page, oracle, "popconfirm-basic");
  await compare(page, oracle, "RTL six semantic parts");
  for (const side of [page, oracle]) await side.locator("#popconfirm-basic-cancel").click();
  await hidden(page, oracle);
  await show(page, oracle, "popconfirm-basic");
  for (const side of [page, oracle]) await side.locator("#popconfirm-basic-ok").click();
  await hidden(page, oracle);
  await healthy(page, oracle, audit);
  expect(audit.events.filter((e) => e.name === "popup")).toHaveLength(2);
  expect(audit.events.filter((e) => e.name === "confirm")).toHaveLength(1);
  expect(audit.events.filter((e) => e.name === "cancel")).toHaveLength(1);
  await oracle.close();
});
test("Popconfirm controlled, disabled and Bind keep real Go content through Region", async ({
  page,
}) => {
  const audit = await open(page, "model"),
    oracle = await native(page, "model");
  for (const side of [page, oracle]) {
    await side.locator("#popconfirm-locked-trigger").click();
    await expect(popup(side)).toHaveCount(0);
    await side.locator("#popconfirm-bound-trigger").click();
    await expect(popup(side)).toHaveCount(0);
  }
  await page.locator("#popconfirm-enable").click();
  await expect(page.locator("#popconfirm-audit-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).popconfirmOracle.enable());
  await show(page, oracle, "popconfirm-bound");
  for (const side of [page, oracle]) await side.locator("#popconfirm-draft").fill("retained draft");
  await compare(page, oracle, "bound open and real Go Input");
  // Programmatic server update preserves the live Input focus and selection.
  await page.locator("#popconfirm-refresh").evaluate((n) => (n as HTMLButtonElement).click());
  await expect(page.locator("#popconfirm-audit-region")).toHaveAttribute(
    "data-antgo-revision",
    "3",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).popconfirmOracle.refresh());
  for (const side of [page, oracle]) {
    await expect(side.locator("#popconfirm-draft")).toHaveValue("retained draft");
    await expect(side.locator("#popconfirm-draft")).toBeFocused();
    await expect(popup(side).locator(".ant-popconfirm-title")).toHaveText("Revised confirmation");
  }
  await compare(page, oracle, "Region props and retained Input");
  for (const side of [page, oracle]) await side.locator("#popconfirm-bound-cancel").click();
  await hidden(page, oracle);
  await healthy(page, oracle, audit);
  await oracle.close();
});
test("Popconfirm actual HTTP promises handle success, rejection, reentry and Button overrides", async ({
  page,
}) => {
  const audit = await open(page, "async"),
    oracle = await native(page, "async");
  let calls = 0;
  const begin = async (id: string, loading: boolean) => {
    await control(page, "hold");
    await oracle.evaluate(() => (window as unknown as AuditWindow).popconfirmOracle.hold());
    await show(page, oracle, id);
    await expect(page.locator(`#${id}-ok > .ant-btn-loading-icon`)).toHaveCount(0);
    await compare(page, oracle, `${id} before confirmation`);
    for (const side of [page, oracle]) await side.locator(`#${id}-ok`).click();
    calls++;
    await expect.poll(async () => (await control(page)).active).toBe(1);
    for (const side of [page, oracle]) {
      await expect(side.locator(`#${id}-ok`)).toHaveClass(
        loading ? /ant-btn-loading/ : /^(?!.*ant-btn-loading)/,
      );
      // A second locator click can scroll the document while the loading icon
      // changes size. Hit the visible button and verify the click reached it.
      const target = await side.locator(`#${id}-ok`).evaluateHandle((node) => {
        const box = node.getBoundingClientRect();
        const x = box.left + box.width / 2,
          y = box.top + box.height / 2;
        if (!node.contains(document.elementFromPoint(x, y))) throw Error("covered confirm button");
        const point = { x, y, scrollY, hit: false };
        document.addEventListener(
          "click",
          (event) => {
            point.hit = event.isTrusted && event.composedPath().includes(node);
          },
          { capture: true, once: true },
        );
        return point;
      });
      const point = await target.jsonValue();
      await side.mouse.click(point.x, point.y);
      expect(await target.evaluate((p) => p.hit)).toBe(true);
      expect(await side.evaluate(() => scrollY)).toBe(point.scrollY);
      await target.dispose();
      await expect(popup(side)).toHaveCount(1);
    }
    await expect.poll(async () => (await control(page)).calls).toBe(calls);
    expect(
      (
        await oracle.evaluate(() => (window as unknown as AuditWindow).popconfirmOracle.events)
      ).filter((e) => e.name === "confirm"),
    ).toHaveLength(calls);
  };
  const finish = async (success: boolean) => {
    await control(page, success ? "success" : "failure");
    await oracle.evaluate(
      (success) => (window as unknown as AuditWindow).popconfirmOracle.finish(success),
      success,
    );
    await expect.poll(async () => (await control(page)).active).toBe(0);
  };
  await begin("popconfirm-async", true);
  await finish(true);
  await hidden(page, oracle);
  await begin("popconfirm-async", true);
  await finish(false);
  for (const side of [page, oracle]) {
    await expect(popup(side)).toHaveCount(1);
    await expect(side.locator("#popconfirm-async-ok")).not.toHaveClass(/ant-btn-loading/);
  }
  await expect(page.locator("#popconfirm-async-ok > .ant-btn-loading-icon")).toHaveCount(0);
  await compare(page, oracle, "rejected promise stays open");
  await control(page, "hold");
  await oracle.evaluate(() => (window as unknown as AuditWindow).popconfirmOracle.hold());
  for (const side of [page, oracle]) await side.locator("#popconfirm-async-ok").click();
  calls++;
  await expect.poll(async () => (await control(page)).active).toBe(1);
  await finish(true);
  await hidden(page, oracle);
  await begin("popconfirm-quiet", false);
  await finish(true);
  await hidden(page, oracle);
  await show(page, oracle, "popconfirm-overrides");
  await compare(page, oracle, "Button props and explicit handlers");
  for (const side of [page, oracle]) {
    await side.locator("#popconfirm-overrides-ok").click();
    await expect(popup(side)).toHaveCount(1);
    await side.locator("#popconfirm-overrides-cancel").click();
    await expect(popup(side)).toHaveCount(1);
    await clickBlankOutside(side);
  }
  await hidden(page, oracle);
  expect(await control(page)).toEqual({ calls: 4, active: 0, finished: 4, canceled: 0 });
  await healthy(page, oracle, audit, true);
  expect(audit.events.filter((e) => e.name === "confirm")).toHaveLength(4);
  expect(audit.events.filter((e) => e.name === "override-ok")).toHaveLength(1);
  expect(audit.events.filter((e) => e.name === "override-cancel")).toHaveLength(1);
  expect(audit.events.filter((e) => e.name === "cancel")).toHaveLength(0);
  await oracle.close();
});

for (const duration of ["0s", "2s"]) {
  test(`Popconfirm removes the transient icon after a ${duration} exit is interrupted by hiding`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, errors));
    await page.goto("/components/popconfirm?csp=strict");
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const trigger = page.locator("#popconfirm-normal-async-trigger"),
      ok = page.locator("#popconfirm-normal-async-ok"),
      icon = ok.locator(":scope > .ant-btn-loading-icon"),
      draft = page.locator("#popconfirm-normal-input");
    await trigger.click();
    await draft.fill("keep draft");
    await page.evaluate((duration) => {
      const style = document.createElement("style");
      const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
      if (!nonce) throw Error("missing CSP nonce");
      style.nonce = nonce;
      style.textContent = `#popconfirm-normal-async-ok > .ant-btn-loading-icon-motion-leave { transition-duration: ${duration} !important }`;
      document.head.append(style);
      document.addEventListener(
        "transitionrun",
        (event) => {
          if (
            event.propertyName === "opacity" &&
            event.target instanceof Element &&
            event.target.matches(
              "#popconfirm-normal-async-ok > .ant-btn-loading-icon-motion-leave-active",
            )
          )
            document.documentElement.dataset.exitStarted = "true";
        },
        true,
      );
    }, duration);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/events/popconfirm/demo-confirm", async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    try {
      await ok.click();
      await expect(icon).toBeVisible();
      await expect(icon).not.toHaveClass(/loading-icon-motion/);
      await expect(icon).toHaveCSS("opacity", "1");
    } finally {
      release();
    }
    await expect(ok).toBeHidden();
    if (duration === "2s")
      await expect(page.locator("html")).toHaveAttribute("data-exit-started", "true");
    await expect(icon).toHaveCount(0);
    await trigger.click();
    await expect(ok).toBeVisible();
    await expect(ok).toBeEnabled();
    await expect(icon).toHaveCount(0);
    await expect(draft).toHaveValue("keep draft");
    expect(errors).toEqual([]);
  });
}
