import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile =
  | "basic"
  | "controlled"
  | "keyboard"
  | "vertical"
  | "semantic"
  | "tooltip"
  | "thumb"
  | "numeric"
  | "auto-name"
  | "region-cr"
  | "region-ff";
type Environment = {
  x: number;
  y: number;
  width: number;
  lang: string;
  css: Record<string, string>;
};
type AuditWindow = Window & {
  segmentedOracle: {
    events: unknown[];
    mount(profile: Profile, environment: Environment): void;
    host(environment: Environment): void;
    refresh(): void;
    theme(): void;
  };
  segmentedAudit: { errors: string[]; violations: string[] };
};
type Business = { values: unknown[]; pending: Set<string>; statuses: number[]; failures: string[] };
const prefix = (profile: Profile) => `segmented-${profile}`;
const rootID = (profile: Profile) =>
  profile === "auto-name" ? `${prefix(profile)}-a` : prefix(profile);
const title = "Segmented Region new props, theme and rejected resources preserve the current model";

const factory = `
const h=React.createElement,events=[];let setVersion,setTheme;
const icon=()=>h('b',{'data-segmented-icon':'true'},'I');
function View({profile}){
 const [version,updateVersion]=React.useState('initial'),[themed,updateTheme]=React.useState(false),[model,setModel]=React.useState('a');setVersion=updateVersion;setTheme=updateTheme;
 const id='segmented-'+profile,provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'segmented-audit'},...(themed?{token:{colorPrimary:'#722ed1',controlHeight:40}}:{})}};
 const p={id,name:id+'-group',options:['Daily','Weekly','Monthly'],'aria-label':'Reporting period','data-segmented-version':version,onChange:value=>{events.push(value);if(profile.startsWith('region-'))setModel(value);}};
 switch(profile){
 case 'controlled':p.value='Daily';break;
 case 'keyboard':provider.direction='rtl';Object.assign(p,{orientation:'horizontal',vertical:true,options:[{value:'a',label:'Alpha'},{value:'b',label:'Disabled',disabled:true},{value:'c',label:'Charlie'}]});break;
 case 'vertical':provider.componentSize='small';Object.assign(p,{orientation:'vertical',vertical:false,shape:'round',size:'large',block:true,style:{width:'320px',maxWidth:'100%'},options:[{value:'a',label:0,icon:icon()},{value:'b',label:'Weekly',icon:0},{value:'c',label:'Monthly',disabled:true}]});break;
 case 'semantic':provider.componentSize='large';provider.componentDisabled=true;provider.segmented={className:'provider-root',styles:{root:{backgroundColor:'rgb(255, 240, 240)'},label:{color:'rgb(114, 46, 209)'}}};Object.assign(p,{className:'caller-root',rootClassName:'outer-root',classNames:({props})=>({root:'raw-size-'+(props.size??'unset'),label:'resolved-label',item:'local-item',icon:'local-icon'}),styles:{root:{outlineOffset:'3px'},item:{paddingInline:'4px'},label:{fontWeight:'600',letterSpacing:'1px'}},style:{backgroundColor:'rgb(240, 255, 240)'},options:[{value:'a',label:'Alpha',icon:icon(),className:'option-a'},{value:'b',label:'Beta'}]});break;
 case 'tooltip':p.options=[{value:'a',label:'Daily',title:null,tooltip:'Daily details'},{value:'b',label:0,icon:icon(),title:'Explicit title',tooltip:{title:'Configured details',placement:'bottom',arrow:false}}];break;
 case 'thumb':p.options=[{value:'a',label:'Short'},{value:'b',label:'A much longer segment'},{value:'c',label:'Last'}];break;
 case 'numeric':delete p['aria-label'];delete p['data-segmented-version'];p.options=[{value:0,label:'Zero'},{value:1.25,label:'Fraction'},{value:2,label:'Two'}];break;
 default:if(profile.startsWith('region-')){p.value=model;p.options=[{value:'a',label:'Alpha'},{value:'b',label:'Beta'},{value:'c',label:'Charlie'}];if(version!=='initial'){p.options=[{value:'b',label:'Beta updated'},{value:'a',label:'Alpha updated'}];p.orientation='vertical';}}else if(profile!=='basic'&&profile!=='auto-name')throw Error('unknown Segmented profile');
 }
 let child=h(Segmented,p);
 if(profile==='auto-name')child=h(React.Fragment,null,h(Segmented,{id:id+'-a',options:['A','B']}),h(Segmented,{id:id+'-b',options:['A','B']}),h(Segmented,{id:id+'-null',name:null,options:['A','B']}));
 return h(ConfigProvider,provider,child,profile.startsWith('region-')?h(Input,{id:id+'-mirror',value:model,readOnly:true,style:{width:'92px'}}):null);
}
let root;
function host(environment){const holder=document.getElementById('holder');document.documentElement.lang=environment.lang;Object.assign(holder.style,environment.css,{position:'absolute',left:environment.x+'px',top:environment.y+'px',width:environment.width+'px'});}
globalThis.segmentedOracle={events,host,mount(profile,environment){host(environment);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(View,{profile})));},refresh(){flushSync(()=>setVersion('refresh'));},theme(){flushSync(()=>setTheme(true));}};
`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/segmented", "1.4.0"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {ConfigProvider,Segmented,Input} from 'antd';${factory}`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const output = result.outputFiles[0];
    if (!output) throw Error("missing locked Segmented bundle");
    return output.text;
  });
  return bundle;
}
function business(page: Page, profile: Profile): Business {
  const result: Business = { values: [], pending: new Set(), statuses: [], failures: [] },
    pathname = `/events/segmented/${profile}/change`;
  page.on("request", (request) => {
    if (request.method() !== "POST" || new URL(request.url()).pathname !== pathname) return;
    const body = request.postDataJSON();
    result.values.push(body.data);
    result.pending.add(body.request);
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === pathname)
      result.statuses.push(response.status());
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === pathname)
      result.pending.delete(request.postDataJSON().request);
  });
  page.on("requestfailed", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === pathname) {
      result.pending.delete(request.postDataJSON().request);
      result.failures.push(request.failure()?.errorText ?? "request failed");
    }
  });
  return result;
}
async function open(page: Page, profile: Profile) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], violations: [] as string[] };
    (window as unknown as AuditWindow).segmentedAudit = audit;
    document.addEventListener("antgo:error", (event) => {
      const error = (event as CustomEvent<unknown>).detail;
      audit.errors.push(error instanceof Error ? error.message : String(error));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.violations.push(event.violatedDirective),
    );
  });
  const sent = business(page, profile),
    response = await page.goto(
      `/components/segmented?audit=segmented&profile=${profile}&csp=strict`,
    );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator(`#${rootID(profile)}`)).toBeVisible();
  return { errors, sent };
}
async function environment(page: Page, profile: Profile): Promise<Environment> {
  return page.locator(`#${rootID(profile)}`).evaluate((root) => {
    if (!root.parentElement) throw Error("missing actual Segmented host");
    const style = getComputedStyle(root.parentElement),
      names = new Set([
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "color",
        "direction",
        "letter-spacing",
        "text-align",
      ]),
      rect = root.getBoundingClientRect();
    for (const name of style) if (name.startsWith("--")) names.add(name);
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      lang: document.documentElement.lang,
      css: Object.fromEntries([...names].map((name) => [name, style.getPropertyValue(name)])),
    };
  });
}
async function native(page: Page, profile: Profile) {
  const oracle = await page.context().newPage();
  await oracle.setContent(
    `<!doctype html><html><head><meta charset="utf-8"></head><body><button id="segmented-${profile}-before" style="position:fixed;bottom:16px;right:16px;z-index:10" type="button">before</button><div id="holder"></div><button id="segmented-${profile}-after" style="position:fixed;bottom:16px;left:16px;z-index:10" type="button">after</button></body></html>`,
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, environment }) =>
      (window as unknown as AuditWindow).segmentedOracle.mount(profile, environment),
    { profile, environment: await environment(page, profile) },
  );
  return oracle;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    );
  });
  await expect(page.locator(".ant-segmented-thumb")).toHaveCount(0);
}
async function state(page: Page, profile: Profile) {
  return page.locator(`#${rootID(profile)}`).evaluate((root) => {
    const classes = (node: Element) =>
      [...node.classList]
        .filter((name) => !name.startsWith("css-") && !name.endsWith("-css-var"))
        .sort();
    return {
      role: root.getAttribute("role"),
      label: root.getAttribute("aria-label"),
      orientation: root.getAttribute("aria-orientation"),
      tabindex: root.getAttribute("tabindex"),
      classes: classes(root),
      focused:
        document.activeElement === root
          ? "root"
          : [...root.querySelectorAll("input")].indexOf(document.activeElement as HTMLInputElement),
      items: [...root.querySelectorAll<HTMLLabelElement>(".ant-segmented-item")].map((label) => {
        const input = label.querySelector<HTMLInputElement>("input"),
          content = label.querySelector(".ant-segmented-item-label");
        if (!input || !content) throw Error("missing actual Segmented radio/label");
        return {
          classes: classes(label),
          name: input.getAttribute("name"),
          checked: input.checked,
          disabled: input.disabled,
          type: input.type,
          value: input.value,
          valueAttribute: input.getAttribute("value"),
          title: content.getAttribute("title"),
          text: content.textContent,
          labelClasses: classes(content),
          icons: [...content.querySelectorAll(".ant-segmented-item-icon")].map((icon) => ({
            classes: classes(icon),
            text: icon.textContent,
            tags: [...icon.children].map((child) => child.tagName),
          })),
        };
      }),
      thumbs: root.querySelectorAll(".ant-segmented-thumb").length,
    };
  });
}
async function styles(page: Page, profile: Profile, thumbOnly = false) {
  return page.locator(`#${rootID(profile)}`).evaluate((root, thumbOnly) => {
    const custom = new Set<string>();
    function rules(list: CSSRuleList) {
      for (const rule of list) {
        if ("style" in rule)
          for (const name of (rule as CSSStyleRule).style)
            if (name.startsWith("--")) custom.add(name);
        if ("cssRules" in rule) rules((rule as CSSGroupingRule).cssRules);
      }
    }
    for (const sheet of document.styleSheets) rules(sheet.cssRules);
    const shared = new Map<string, Record<string, string>>();
    function css(node: Element, pseudo?: string) {
      const style = getComputedStyle(node, pseudo),
        keys = new Set([...style]);
      for (const key of custom) if (style.getPropertyValue(key) !== "") keys.add(key);
      const value = Object.fromEntries(
          [...keys].sort().map((key) => [key, style.getPropertyValue(key)]),
        ),
        serialized = JSON.stringify(value),
        previous = shared.get(serialized);
      if (previous) return previous;
      shared.set(serialized, value);
      return value;
    }
    const origin = root.getBoundingClientRect(),
      nodes = thumbOnly
        ? [...root.querySelectorAll(".ant-segmented-thumb")]
        : [
            root,
            ...root.querySelectorAll(
              ".ant-segmented-group, .ant-segmented-item, .ant-segmented-item-input, .ant-segmented-item-label, .ant-segmented-item-label *",
            ),
          ];
    return nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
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
      };
    });
  }, thumbOnly);
}
async function compare(
  page: Page,
  oracle: Page,
  profile: Profile,
  sent: Business,
  fullCSS = false,
) {
  await oracle.evaluate(
    (environment) => (window as unknown as AuditWindow).segmentedOracle.host(environment),
    await environment(page, profile),
  );
  await Promise.all([settle(page), settle(oracle)]);
  await expect.poll(() => sent.pending.size).toBe(0);
  const actual = await state(page, profile),
    expected = await state(oracle, profile),
    expectedEvents = await oracle.evaluate(
      () => (window as unknown as AuditWindow).segmentedOracle.events,
    );
  const [actualCSS, expectedCSS] = fullCSS
    ? await Promise.all([styles(page, profile), styles(oracle, profile)])
    : [null, null];
  if (
    !isDeepStrictEqual(actual, expected) ||
    !isDeepStrictEqual(actualCSS, expectedCSS) ||
    !isDeepStrictEqual(sent.values, expectedEvents)
  ) {
    const file = test
      .info()
      .outputPath(`segmented-${profile}-${test.info().attachments.length}.json`);
    await writeFile(
      file,
      JSON.stringify(
        { actual, expected, actualCSS, expectedCSS, events: sent.values, expectedEvents },
        null,
        2,
      ),
    );
    await test.info().attach("Segmented locked native difference", {
      path: file,
      contentType: "application/json",
    });
  }
  expect(actual).toEqual(expected);
  expect(sent.values).toEqual(expectedEvents);
  expect(sent.statuses).toEqual(sent.values.map(() => 200));
  expect(sent.failures).toEqual([]);
  if (fullCSS) expect(actualCSS).toEqual(expectedCSS);
}
async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  const health = await page.evaluate(() => ({
    ...(window as unknown as AuditWindow).segmentedAudit,
    inline: document.querySelectorAll("[style]").length,
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    scale: visualViewport?.scale,
    styles: [...document.querySelectorAll<HTMLStyleElement>("head style")].map((style) => ({
      nonce: Boolean(style.nonce),
      sheet: Boolean(style.sheet),
      connected: style.isConnected,
    })),
  }));
  expect(health.errors).toEqual([]);
  expect(health.violations).toEqual([]);
  expect(health.inline).toBe(0);
  expect(health.width).toBe(health.viewport);
  expect(health.scale).toBe(1);
  expect(health.styles.length).toBeGreaterThan(0);
  for (const style of health.styles)
    expect(style).toEqual({ nonce: true, sheet: true, connected: true });
}
const choices = (page: Page, profile: Profile) =>
  page.locator(`#${rootID(profile)} .ant-segmented-item`);

test("Segmented @smoke default selection, actual radio input and scalar callback", async ({
  page,
}) => {
  const profile = "basic",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  await compare(page, oracle, profile, sent, true);
  for (const side of [page, oracle]) await choices(side, profile).nth(2).click();
  await compare(page, oracle, profile, sent);
  expect(sent.values).toEqual(["Monthly"]);
  await healthy(page, errors);
});

test("Segmented controlled click emits scalar while checked value remains caller-owned", async ({
  page,
}) => {
  const profile = "controlled",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  for (const side of [page, oracle]) await choices(side, profile).nth(2).click();
  await compare(page, oracle, profile, sent);
  await expect(choices(page, profile).nth(0).locator("input")).toBeChecked();
  expect(sent.values).toEqual(["Monthly"]);
  await healthy(page, errors);
});

test("Segmented trusted Tab/arrows use native focus and skip disabled items in RTL", async ({
  page,
}) => {
  const profile = "keyboard",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  for (const side of [page, oracle]) {
    await side.locator(`#${prefix(profile)}-before`).click();
    await side.keyboard.press("Tab");
    await side.keyboard.press("Tab");
  }
  await compare(page, oracle, profile, sent);
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) {
    for (const side of [page, oracle]) await side.keyboard.press(key);
    await compare(page, oracle, profile, sent);
  }
  await expect(page.locator(`#${prefix(profile)}`)).toHaveAttribute(
    "aria-orientation",
    "horizontal",
  );
  await healthy(page, errors);
});

for (const profile of ["vertical", "semantic"] as const)
  test(`Segmented ${profile} provider, icon/title and full stable CSS`, async ({ page }) => {
    const { errors, sent } = await open(page, profile),
      oracle = await native(page, profile);
    await compare(page, oracle, profile, sent, true);
    await expect(page.locator(`#${prefix(profile)}-renders`)).toHaveText("1");
    if (profile === "semantic") {
      await expect(page.locator(`#${prefix(profile)}`)).toHaveClass(/raw-size-unset/);
      await expect(choices(page, profile).first().locator("input")).toBeEnabled();
    }
    await healthy(page, errors);
  });

test("Segmented numeric zero and fraction preserve actual callback types", async ({ page }) => {
  const profile = "numeric",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  for (const index of [1, 0]) {
    for (const side of [page, oracle]) await choices(side, profile).nth(index).click();
    await compare(page, oracle, profile, sent);
  }
  expect(sent.values).toEqual([1.25, 0]);
  await healthy(page, errors);
});

test("Segmented auto names isolate radio groups and explicit null removes name", async ({
  page,
}) => {
  const { errors } = await open(page, "auto-name"),
    oracle = await native(page, "auto-name");
  for (const side of [page, oracle]) {
    const groups = await side
      .locator('[id^="segmented-auto-name-"][role="radiogroup"]')
      .evaluateAll((roots) =>
        roots.map((root) =>
          [...root.querySelectorAll("input")].map((input) => input.getAttribute("name")),
        ),
      );
    expect(groups).toHaveLength(3);
    expect(typeof groups[0]?.[0]).toBe("string");
    expect(groups[0]?.[0]).not.toBe("");
    expect(groups[0]?.[0]).toBe(groups[0]?.[1]);
    expect(groups[1]?.[0]).toBe(groups[1]?.[1]);
    expect(groups[0]?.[0]).not.toBe(groups[1]?.[0]);
    expect(groups[2]).toEqual([null, null]);
  }
  await healthy(page, errors);
});

test("Segmented Tooltip wraps the real option label and consumes string/object inputs", async ({
  page,
}) => {
  const profile = "tooltip",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  for (const [index, text] of [
    [0, "Daily details"],
    [1, "Configured details"],
  ] as const) {
    for (const side of [page, oracle]) {
      await choices(side, profile).nth(index).hover();
      await expect(side.getByRole("tooltip")).toHaveText(text);
      await settle(side);
    }
    const sample = async (side: Page) =>
      side.getByRole("tooltip").evaluate((node) => ({
        text: node.textContent,
        color: getComputedStyle(node).color,
        background: getComputedStyle(node).backgroundColor,
        padding: getComputedStyle(node).padding,
        radius: getComputedStyle(node).borderRadius,
        fontSize: getComputedStyle(node).fontSize,
      }));
    expect(await sample(page)).toEqual(await sample(oracle));
    for (const side of [page, oracle]) {
      await side.locator(`#${prefix(profile)}-after`).hover();
      await expect(side.getByRole("tooltip")).toHaveCount(0);
    }
  }
  await compare(page, oracle, profile, sent);
  await healthy(page, errors);
});

async function pauseThumb(page: Page, profile: Profile) {
  await page.waitForFunction((id) => {
    const thumb = document.querySelector(`#${id} .ant-segmented-thumb`);
    return thumb?.getAnimations().some((animation) => animation instanceof CSSTransition);
  }, prefix(profile));
  return page.evaluate(async (id) => {
    const thumb = document.querySelector(`#${id} .ant-segmented-thumb`);
    if (!thumb) throw Error("missing actual moving thumb");
    const animations = thumb
      .getAnimations()
      .filter((animation): animation is CSSTransition => animation instanceof CSSTransition);
    if (!animations.length) throw Error("missing real thumb CSS transitions");
    for (const animation of animations) animation.pause();
    await Promise.all(animations.map((animation) => animation.ready));
    for (const animation of animations) {
      const duration = animation.effect?.getTiming().duration;
      if (typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0)
        throw Error("invalid real thumb duration");
      animation.currentTime = duration / 2;
    }
    (window as unknown as { segmentedThumb: CSSTransition[] }).segmentedThumb = animations;
    return animations
      .map((animation) => {
        const effect = animation.effect;
        if (!(effect instanceof KeyframeEffect)) throw Error("missing real thumb keyframe effect");
        return {
          property: animation.transitionProperty,
          currentTime: animation.currentTime,
          pending: animation.pending,
          playState: animation.playState,
          timing: animation.effect?.getTiming(),
          computed: animation.effect?.getComputedTiming(),
          frames: effect.getKeyframes(),
        };
      })
      .sort((a, b) => a.property.localeCompare(b.property));
  }, prefix(profile));
}
test("Segmented real thumb transition preserves native clock, geometry and final selection", async ({
  page,
}, info) => {
  const profile = "thumb",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile);
  await compare(page, oracle, profile, sent);
  const paused = [pauseThumb(page, profile), pauseThumb(oracle, profile)];
  for (const side of [page, oracle]) await choices(side, profile).nth(1).click();
  const clocks = await Promise.all(paused),
    css = await Promise.all([styles(page, profile, true), styles(oracle, profile, true)]);
  await writeFile(info.outputPath("real-thumb.json"), JSON.stringify({ clocks, css }, null, 2));
  expect(clocks[0]).toEqual(clocks[1]);
  expect(css[0]).toEqual(css[1]);
  for (const side of [page, oracle])
    await side.evaluate(async () => {
      const animations = (window as unknown as { segmentedThumb: CSSTransition[] }).segmentedThumb;
      for (const animation of animations) animation.play();
      await Promise.all(animations.map((animation) => animation.finished));
    });
  for (const side of [page, oracle])
    await expect(side.locator(`#${prefix(profile)} .ant-segmented-thumb`)).toHaveCount(0);
  await compare(page, oracle, profile, sent);
  await healthy(page, errors);
});

async function checkpoint(page: Page, profile: Profile) {
  return page.evaluate((id) => {
    const region = document.getElementById(`${id}-region`);
    if (!region) throw Error("missing actual Region");
    const active = document.activeElement;
    return {
      html: region.innerHTML,
      revision: region.getAttribute("data-antgo-revision"),
      focused: active?.outerHTML,
      model: (document.getElementById(`${id}-mirror`) as HTMLInputElement | null)?.value,
      styles: [...document.querySelectorAll("head style,head link[rel=stylesheet]")].map(
        (node) => ({
          html: node.outerHTML,
          rules:
            node instanceof HTMLStyleElement
              ? [...(node.sheet?.cssRules ?? [])].map((rule) => rule.cssText)
              : null,
        }),
      ),
    };
  }, prefix(profile));
}
test(title, async ({ page }, info) => {
  const profile: Profile = info.project.name.includes("firefox") ? "region-ff" : "region-cr",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile),
    id = prefix(profile);
  for (const side of [page, oracle]) await choices(side, profile).nth(2).click();
  await compare(page, oracle, profile, sent);
  await expect(page.locator(`#${id}-mirror`)).toHaveValue("c");
  const refresh = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/segmented/${profile}/refresh`,
  );
  // This Region operation intentionally preserves the actual radio focus owner.
  await page.locator(`#${id}-refresh`).dispatchEvent("click");
  expect((await refresh).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).segmentedOracle.refresh());
  await expect(page.locator(`#${id}-region`)).toHaveAttribute("data-antgo-revision", "2");
  await compare(page, oracle, profile, sent);
  await expect(page.locator(`#${id} input:checked`)).toHaveCount(0);
  await expect(page.locator(`#${id}-mirror`)).toHaveValue("c");
  for (const side of [page, oracle]) await choices(side, profile).nth(0).click();
  await compare(page, oracle, profile, sent);
  await page.evaluate((id) => {
    (window as unknown as { segmentedIdentity: HTMLElement | null }).segmentedIdentity =
      document.getElementById(id);
  }, id);
  // This local public command changes the existing scope without returning a Region.
  await page.locator(`#${id}-theme`).dispatchEvent("click");
  await oracle.evaluate(() => (window as unknown as AuditWindow).segmentedOracle.theme());
  const nativeHeight = await oracle
    .locator(`#${id} .ant-segmented-item-label`)
    .first()
    .evaluate((node) => getComputedStyle(node).minHeight);
  await expect(page.locator(`#${id} .ant-segmented-item-label`).first()).toHaveCSS(
    "min-height",
    nativeHeight,
  );
  await compare(page, oracle, profile, sent, true);
  expect(
    await page.evaluate(
      (id) =>
        (window as unknown as { segmentedIdentity: HTMLElement | null }).segmentedIdentity ===
        document.getElementById(id),
      id,
    ),
  ).toBe(true);
  await healthy(page, errors);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  const before = await checkpoint(page, profile),
    rejected: { url: string; status: number; body: string }[] = [];
  expect(
    await page.evaluate(
      () => JSON.parse(document.getElementById("antgo-config")?.textContent ?? "null").resources,
    ),
  ).not.toContain("alert");
  await page.route(/\/_antgo\/.*(?:alert|chunk-).*\.(?:js|css)$/, async (route) => {
    rejected.push({ url: route.request().url(), status: 503, body: "segmented-asset-rejected" });
    await route.fulfill({
      status: 503,
      contentType: "text/plain",
      body: "segmented-asset-rejected",
    });
  });
  const failure = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/actions/segmented/${profile}/fail`,
  );
  await page.locator(`#${id}-fail`).dispatchEvent("click");
  const response = await failure,
    body = await response.json();
  expect(response.status()).toBe(200);
  expect(body.fragments).toHaveLength(1);
  expect(body.resources.some((resource: { id: string }) => resource.id === "alert")).toBe(true);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as AuditWindow).segmentedAudit.errors))
    .toEqual(["antgo: resource request failed (503)"]);
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  expect(rejected.length).toBeGreaterThan(0);
  await writeFile(
    info.outputPath("segmented-resource-rollback.json"),
    JSON.stringify({ body, rejected, errors }, null, 2),
  );
  expect(await checkpoint(page, profile)).toEqual(before);
  expect(
    errors.filter(
      (error) =>
        !error.includes("antgo: resource request failed (503)") &&
        !error.includes("503 (Service Unavailable)"),
    ),
  ).toEqual([]);
});

test("Segmented paused thumb retains native transitions across a Region and redirects from the live position", async ({
  page,
}, info) => {
  const profile: Profile = info.project.name.includes("firefox") ? "region-ff" : "region-cr",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile),
    id = prefix(profile),
    sides = [page, oracle];
  const thumb = (side: Page) => side.locator(`#${id} .ant-segmented-thumb`);
  const pauseAfter = async (side: Page, index: number) => {
    await choices(side, profile).nth(index).click();
    return pauseThumb(side, profile);
  };
  const first = await Promise.all(sides.map((side) => pauseAfter(side, 1)));
  expect(first[0]).toEqual(first[1]);
  const response = page.waitForResponse(`**/actions/segmented/${profile}/initial`);
  await page.locator(`#${id}-initial`).dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await expect(page.locator(`#${id}-region`)).toHaveAttribute("data-antgo-revision", "2");
  const sample = async (side: Page) =>
    thumb(side).evaluate((node) => ({
      classes: [...node.classList].sort(),
      effects: node
        .getAnimations()
        .map((animation) => ({
          property: animation instanceof CSSTransition ? animation.transitionProperty : null,
          state: animation.playState,
          time: animation.currentTime,
        }))
        .sort((a, b) => String(a.property).localeCompare(String(b.property))),
    }));
  expect(await sample(page)).toEqual(await sample(oracle));
  expect(await styles(page, profile, true)).toEqual(await styles(oracle, profile, true));
  const redirected = await Promise.all(sides.map((side) => pauseAfter(side, 2)));
  expect(redirected[0]).toEqual(redirected[1]);
  expect(await sample(page)).toEqual(await sample(oracle));
  expect(await styles(page, profile, true)).toEqual(await styles(oracle, profile, true));
  for (const side of sides) {
    await thumb(side).evaluate((node) => {
      for (const animation of node.getAnimations()) animation.play();
    });
    await expect(thumb(side)).toHaveCount(0);
  }
  await expect(page.locator(`#${id}-mirror`)).toHaveValue("c");
  await compare(page, oracle, profile, sent);
  await healthy(page, errors);
});

test("Segmented changes orientation during a paused Region slide and finishes the native reversal", async ({
  page,
}, info) => {
  const profile: Profile = info.project.name.includes("firefox") ? "region-ff" : "region-cr",
    { errors, sent } = await open(page, profile),
    oracle = await native(page, profile),
    id = prefix(profile),
    sides = [page, oracle];
  const paused = await Promise.all(
    sides.map(async (side) => {
      await choices(side, profile).nth(1).click();
      const sample = await pauseThumb(side, profile);
      await side.locator(`#${id}-before`).focus();
      await side.locator(`#${id} .ant-segmented-thumb`).evaluate((node) => {
        const ends: number[] = [];
        (window as unknown as { thumbEnds: number[] }).thumbEnds = ends;
        node.ownerDocument.addEventListener(
          "transitionend",
          (e) => {
            if (
              e.propertyName === "transform" &&
              e.target instanceof HTMLElement &&
              e.target.classList.contains("ant-segmented-thumb")
            )
              ends.push(e.elapsedTime);
          },
          true,
        );
      });
      return sample;
    }),
  );
  expect(paused[0]).toEqual(paused[1]);
  const response = page.waitForResponse(`**/actions/segmented/${profile}/refresh`);
  await page.locator(`#${id}-refresh`).dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await oracle.evaluate(() => (window as unknown as AuditWindow).segmentedOracle.refresh());
  await expect(page.locator(`#${id}-region`)).toHaveAttribute("data-antgo-revision", "2");
  const ends = await Promise.all(
    sides.map(async (side) => {
      await expect(side.locator(`#${id} .ant-segmented-thumb`)).toHaveCount(0);
      await expect(side.locator(`#${id} .ant-segmented-item-selected`)).toHaveText("Beta updated");
      return side.evaluate(() => (window as unknown as { thumbEnds: number[] }).thumbEnds);
    }),
  );
  expect(ends[0]).toHaveLength(1);
  expect(ends[0]).toEqual(ends[1]);
  await compare(page, oracle, profile, sent);
  await healthy(page, errors);
});
