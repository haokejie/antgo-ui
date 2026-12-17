import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "values" | "region";
type AuditWindow = Window & {
  borderErrors: { runtime: string[]; csp: string[] };
  borderOracle: {
    mount(profile: Profile, css: Record<string, string>): void;
    change(version: "update" | "recolor" | "retarget" | "remove" | "prefix"): void;
  };
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{BorderBeam,Card,Input,ConfigProvider}from'antd';
const h=React.createElement;let root,setVersion;
const provider={borderBeam:{className:'beam-provider',style:{opacity:0.6,padding:'2px'}},theme:{hashed:false,cssVar:{prefix:'ant',key:'border-audit'},components:{BorderBeam:{lineWidth:3,colorPrimary:'#722ed1',colorPrimaryHover:'#9254de'}}}};
const host=(name,tag,border)=>h(tag,{id:'border-host-'+name,style:{...(name==='static'?{}:{position:'relative'}),width:'260px',height:'100px',borderStyle:'solid',borderWidth:border,borderColor:'#ddd',borderRadius:'12px',marginBottom:'20px'}},name);
function View({profile}){const[version,change]=React.useState('initial');setVersion=change;let body;
if(profile==='values'){body=['default','custom','zero','static','items','none'].map(name=>{const p={key:name};
 if(name==='custom')Object.assign(p,{count:3.9,duration:9,color:[{color:'#1677ff',percent:0},{color:'#36cfc9',percent:55},{color:'#95de64',percent:100}],lineWidth:'0.25rem',size:'5em',outset:'calc(2px + 1px)',className:'beam-local',style:{opacity:0.8,paddingLeft:'7px'}});
 if(name==='zero')Object.assign(p,{count:0,duration:-1,color:'#36cfc9',lineWidth:0,size:24,outset:0});
 if(name==='items')Object.assign(p,{color:'#ff4d4f',lineWidth:2,size:32,items:[{},{color:[{color:'#1677ff',percent:0},{color:'#95de64',percent:80}],lineWidth:'0.25rem',size:72,outset:'0.5em'},{color:[],lineWidth:0,outset:0}]});
 if(name==='none')p.items=[];
 return h(BorderBeam,p,host(name,'section','1px 2px 3px 4px'));
});body.push(h(BorderBeam,{key:'card'},h(Card,{id:'border-host-card',title:'Real Card',style:{width:'260px'}},h(Input,{id:'border-draft',defaultValue:'Go content'}))),h(BorderBeam,{key:'text'},'plain text'),h(BorderBeam,{key:'multi'},[host('multi-a','div','1px'),host('multi-b','div','1px')]),h(BorderBeam,{key:'svg'},h('svg',{id:'border-host-svg',width:20,height:20})));}
else if(profile==='region'){const p={};let tag='section',width='2px';if(version==='update'){p.count=2;p.duration=9;width='4px';}if(version==='recolor'){p.items=[{color:'#1677ff'},{color:'#95de64',outset:1}];p.duration=9;width='4px';}if(version==='prefix'){p.prefixCls='accent-beam';p.count=2;p.duration=3;}if(version==='retarget'){p.count=3;tag='article';width='6px';}body=version==='remove'?'removed':h(BorderBeam,p,host('region',tag,width));}
else throw Error('unknown BorderBeam profile');return h(ConfigProvider,provider,body);}
window.borderOracle={mount(profile,css){Object.assign(document.getElementById('holder').style,css);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},change(version){flushSync(()=>setVersion(version));}};
`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}

async function open(page: Page, profile: Profile) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.addInitScript(() => {
    const audit = { runtime: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).borderErrors = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.runtime.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/border-beam?audit=borderbeam&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const oracle = await page.context().newPage();
  await oracle.setContent('<!doctype html><html><body><div id="holder"></div></body></html>');
  await oracle.addScriptTag({ content: await nativeBundle() });
  const css = await page.locator(`#borderbeam-${profile}-demo .demo-stage`).evaluate((node) => {
    const style = getComputedStyle(node);
    return Object.fromEntries(
      ["font-family", "font-size", "font-weight", "line-height", "color", "direction"].map(
        (name) => [name, style.getPropertyValue(name)],
      ),
    );
  });
  await oracle.evaluate(
    ({ profile, css }) => (window as unknown as AuditWindow).borderOracle.mount(profile, css),
    { profile, css },
  );
  return { oracle, errors };
}

async function seek(page: Page) {
  await page.evaluate(async () => {
    for (const node of document.querySelectorAll(".ant-border-beam, .accent-beam"))
      for (const animation of node.getAnimations({ subtree: true })) {
        await animation.ready;
        animation.pause();
        animation.currentTime = 1456;
        await animation.ready;
      }
  });
}
async function effects(page: Page) {
  return page.locator(".ant-border-beam, .accent-beam").evaluateAll((nodes) =>
    nodes.map((node) => {
      const style = getComputedStyle(node),
        before = getComputedStyle(node, "::before");
      const properties = (source: CSSStyleDeclaration, names: string[]) =>
        Object.fromEntries(names.map((name) => [name, source.getPropertyValue(name)]));
      return {
        host: node.parentElement?.id,
        hidden: node.getAttribute("aria-hidden"),
        classes: [...node.classList]
          .filter(
            (name) =>
              name === "ant-border-beam" || name === "accent-beam" || name.startsWith("beam-"),
          )
          .sort(),
        root: properties(style, [
          "display",
          "position",
          "top",
          "right",
          "bottom",
          "left",
          "border-radius",
          "z-index",
          "overflow",
          "pointer-events",
          "padding-top",
          "padding-right",
          "padding-bottom",
          "padding-left",
          "opacity",
          "mask-composite",
          "--ant-line-width",
        ]),
        before: properties(before, [
          "display",
          "width",
          "height",
          "aspect-ratio",
          "opacity",
          "background-image",
          "offset-anchor",
          "offset-distance",
          "offset-path",
          "offset-rotate",
          "animation-name",
          "animation-duration",
          "animation-delay",
          "animation-timing-function",
          "animation-iteration-count",
          "will-change",
        ]),
      };
    }),
  );
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).borderErrors)).toEqual({
    runtime: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}

test("BorderBeam @smoke matches native hosts, Provider styles, gradient, geometry and reduced motion", async ({
  page,
}) => {
  const { oracle, errors } = await open(page, "values");
  for (const side of [page, oracle]) {
    await expect(side.locator("#border-host-custom > .ant-border-beam")).toHaveCount(3);
    await expect(side.locator("#border-host-items > .ant-border-beam")).toHaveCount(3);
    await expect(side.locator("#border-host-none > .ant-border-beam")).toHaveCount(0);
    await expect(side.locator("#border-host-card > .ant-border-beam")).toHaveCount(1);
    await expect(side.locator("#border-host-multi-a > .ant-border-beam")).toHaveCount(0);
    await expect(side.locator("#border-host-multi-b > .ant-border-beam")).toHaveCount(0);
    await expect(side.locator("#border-host-svg .ant-border-beam")).toHaveCount(0);
    await expect(side.locator("#border-host-static")).toHaveCSS("position", "static");
    await side.locator("#border-draft").fill("real child");
    await seek(side);
  }
  expect(await effects(page)).toEqual(await effects(oracle));
  await expect(page.locator("#border-draft")).toHaveValue("real child");
  for (const side of [page, oracle]) await side.emulateMedia({ reducedMotion: "reduce" });
  expect(await effects(page)).toEqual(await effects(oracle));
  await expect(page.locator("#border-host-default .ant-border-beam")).toHaveCSS("display", "block");
  expect(
    await page
      .locator("#border-host-default .ant-border-beam")
      .evaluate((node) => getComputedStyle(node, "::before").display),
  ).toBe("none");
  await healthy(page, errors);
});

test("BorderBeam Region preserves initial borders and recreates a changed host without orphan effects", async ({
  page,
}) => {
  const { oracle, errors } = await open(page, "region");
  for (const side of [page, oracle]) {
    await expect(side.locator("#border-host-region > .ant-border-beam")).toHaveCount(1);
    await seek(side);
  }
  expect(await effects(page)).toEqual(await effects(oracle));
  let revision = 1;
  for (const version of ["update", "recolor", "retarget"] as const) {
    const response = page.waitForResponse(`**/actions/borderbeam/${version}`);
    await page.locator(`#border-${version}`).dispatchEvent("click");
    expect((await response).status()).toBe(200);
    await expect(page.locator("#border-beam-region")).toHaveAttribute(
      "data-antgo-revision",
      String(++revision),
    );
    await oracle.evaluate(
      (version) => (window as unknown as AuditWindow).borderOracle.change(version),
      version,
    );
    for (const side of [page, oracle]) {
      await expect(side.locator("#border-host-region > .ant-border-beam")).toHaveCount(
        version === "retarget" ? 3 : 2,
      );
      const first = side.locator("#border-host-region > .ant-border-beam").first();
      const clock = await first.evaluate((node) => {
        const animation = node
          .getAnimations({ subtree: true })
          .find((entry) => entry instanceof CSSAnimation);
        if (!animation) throw Error("missing native beam animation");
        return { state: animation.playState, time: animation.currentTime };
      });
      if (version === "recolor") expect(clock).toEqual({ state: "paused", time: 1456 });
      else expect(clock.state).toBe("running");
      await seek(side);
    }
    expect(await effects(page)).toEqual(await effects(oracle));
  }
  const response = page.waitForResponse("**/actions/borderbeam/remove");
  await page.locator("#border-remove").dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).borderOracle.change("remove"));
  for (const side of [page, oracle]) await expect(side.locator(".ant-border-beam")).toHaveCount(0);
  await expect(page.locator('[data-antgo-component-style^="border-region-beam"]')).toHaveCount(0);
  await healthy(page, errors);
});

test.describe("BorderBeam prefix change", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("a failed effect attachment restores the same host and its animation, then a tap applies a new prefix", async ({
    page,
  }) => {
    const { oracle, errors } = await open(page, "region");
    try {
      const host = page.locator("#border-host-region");
      const existing = await host.elementHandle();
      if (!existing) throw Error("missing initial host");
      await seek(page);
      const before = await effects(page);
      await page.evaluate(() => {
        const append = Element.prototype.append;
        Element.prototype.append = function (...items) {
          append.apply(this, items);
          if (
            this.id === "border-host-region" &&
            items.some((n) => n instanceof HTMLElement && n.classList.contains("accent-beam"))
          ) {
            Element.prototype.append = append;
            throw Error("BorderBeam attachment fault");
          }
        };
      });
      const action = page.locator("#border-prefix");
      await action.tap();
      await expect
        .poll(() => page.evaluate(() => (window as unknown as AuditWindow).borderErrors.runtime))
        .toContainEqual(expect.stringContaining("BorderBeam attachment fault"));
      await expect(page.locator("#border-beam-region")).toHaveAttribute("data-antgo-revision", "1");
      expect(
        await existing.evaluate(
          (e) => e.isConnected && e === document.getElementById("border-host-region"),
        ),
      ).toBe(true);
      await expect(host.locator(".accent-beam")).toHaveCount(0);
      expect(await effects(page)).toEqual(before);
      expect(
        await host
          .locator(".ant-border-beam")
          .evaluate((e) =>
            e.getAnimations({ subtree: true }).map((a) => [a.playState, a.currentTime]),
          ),
      ).toEqual([["paused", 1456]]);
      await action.tap();
      await expect(page.locator("#border-beam-region")).toHaveAttribute("data-antgo-revision", "2");
      await oracle.evaluate(() => (window as unknown as AuditWindow).borderOracle.change("prefix"));
      for (const side of [page, oracle]) {
        await expect(side.locator("#border-host-region > .accent-beam")).toHaveCount(2);
        await expect(side.locator(".ant-border-beam")).toHaveCount(0);
        await seek(side);
      }
      expect(await effects(page)).toEqual(await effects(oracle));
      const log = await page.evaluate(() => (window as unknown as AuditWindow).borderErrors);
      expect(log.csp).toEqual([]);
      expect(log.runtime).toEqual([expect.stringContaining("BorderBeam attachment fault")]);
      expect(errors.filter((e) => !e.includes("BorderBeam attachment fault"))).toEqual([]);
    } finally {
      await oracle.close();
    }
  });
});
