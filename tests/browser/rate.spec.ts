import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = "pointer" | "keyboard" | "model";
type Environment = { css: Record<string, string>; lang: string };
type Entry = { name: string; data: unknown };
type AuditWindow = Window & {
  rateAudit: { runtime: string[]; csp: string[] };
  rateOracle: {
    mount(profile: Profile, env: Environment): void;
    events: Entry[];
    setValue(): void;
    disable(): void;
    refresh(): void;
    focus(id: string): void;
    blur(id: string): void;
  };
};
const roots: Record<Profile, string[]> = {
  pointer: ["rate-pointer", "rate-controlled", "rate-empty", "rate-null"],
  keyboard: ["rate-rtl", "rate-disabled", "rate-nokey", "rate-large"],
  model: ["rate-model", "rate-character"],
};
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/rate", "1.0.2"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    expect(require(`${name}/package.json`).version).toBe(version);
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      contents: `
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Rate,ConfigProvider,Input} from 'antd';const h=React.createElement;let setValue,setDisabled,setUpdated;const refs={};
const api={events:[],mount(profile,env){document.documentElement.lang=env.lang;for(const [name,value] of Object.entries(env.css))document.getElementById('holder').style.setProperty(name,value);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));},setValue(){flushSync(()=>setValue(1.5));},disable(){flushSync(()=>setDisabled(true));},refresh(){flushSync(()=>setUpdated(true));},focus(id){flushSync(()=>refs[id].focus());},blur(id){flushSync(()=>refs[id].blur());}};
const log=(name,data)=>api.events.push({name,data});const computed=value=>value===undefined?{kind:'undefined'}:{kind:'number',number:String(value)};
function props(id){return {key:id,id,ref:node=>{if(node)refs[id]=node;},onChange:value=>log('change',value),onHoverChange:value=>log('hover',computed(value)),onFocus:()=>log('focus',{}),onBlur:()=>log('blur',{}),onKeyDown:e=>log('key',e.keyCode),onMouseEnter:()=>log('enter',null),onMouseLeave:()=>log('leave',null)};}
function Character(){return h(Input,{defaultValue:'draft',style:{width:'36px'},ref:node=>{if(node?.input)node.input.id='rate-character-'+(node.input.parentElement.classList.contains('ant-rate-star-first')?'first':'second');}});}
function View({profile}){const [value,updateValue]=React.useState(3.5),[disabled,updateDisabled]=React.useState(false),[updated,update]=React.useState(false);setValue=updateValue;setDisabled=updateDisabled;setUpdated=update;const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'rate-audit'}},rate:{className:'rate-provider'}};let body;
if(profile==='pointer')body=[h(Rate,{...props('rate-pointer'),defaultValue:2.5,allowHalf:true,tooltips:['one','two','three','four','five']}),h(Rate,{id:'rate-controlled',value:2,allowClear:false,onChange:value=>log('change',value)}),h(Rate,{id:'rate-empty',count:0}),h(Rate,{id:'rate-null',count:3,value:null,allowHalf:true})];
else if(profile==='keyboard'){provider.direction='rtl';provider.componentDisabled=true;body=[h(Rate,{...props('rate-rtl'),disabled:false,allowHalf:true}),h(Rate,{...props('rate-disabled'),defaultValue:2}),h(Rate,{...props('rate-nokey'),disabled:false,defaultValue:1.5,count:3,keyboard:false,character:'A',allowHalf:true,size:'small'}),h(Rate,{id:'rate-large',disabled:false,size:'large',defaultValue:3.8,allowHalf:true})];}
else if(profile==='model')body=[h(Rate,{...props('rate-model'),value,disabled,allowHalf:true,autoFocus:true,count:updated?4:5,size:updated?'large':undefined,onChange:next=>{log('change',next);updateValue(next);}}),h(Rate,{id:'rate-character',count:1,defaultValue:.5,allowHalf:true,character:h(Character)})];else throw Error('invalid profile');return h(ConfigProvider,provider,...body);}window.rateOracle=api;`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}
async function open(page: Page, profile: Profile | "form") {
  const errors: string[] = [],
    events: Entry[] = [],
    statuses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() !== "POST" || !url.pathname.startsWith(`/events/rate/${profile}/`)) return;
    const name = url.pathname.split("/").at(-1),
      raw = request.postDataJSON().data;
    const data =
      name === "key"
        ? Number(raw.properties.keyCode.number)
        : name === "enter" || name === "leave"
          ? null
          : raw;
    events.push({ name: name ?? "", data });
  });
  page.on("response", (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.startsWith(`/events/rate/${profile}/`)
    )
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { runtime: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).rateAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.runtime.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(`/components/rate?audit=rate&profile=${profile}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, events, statuses };
}
async function native(page: Page, profile: Profile) {
  const env = await page.locator(`#${roots[profile][0]}`).evaluate((root) => {
    const parent = root.parentElement;
    if (!parent) throw Error("missing Rate host");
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
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  await oracle.evaluate(
    ({ profile, env }) => (window as unknown as AuditWindow).rateOracle.mount(profile, env),
    { profile, env },
  );
  return oracle;
}
async function settled(page: Page, profile: Profile) {
  await expect
    .poll(() =>
      page.evaluate(
        (ids) =>
          ids.reduce(
            (sum, id) =>
              sum +
              (document
                .getElementById(id)
                ?.getAnimations({ subtree: true })
                .filter((animation) => animation.playState !== "finished").length ?? 0),
            0,
          ),
        roots[profile],
      ),
    )
    .toBe(0);
}
async function inspect(page: Page, profile: Profile) {
  return page.evaluate(
    (ids) =>
      ids.map((id) => {
        const root = document.getElementById(id);
        if (!root) throw Error("missing Rate root");
        const css = (node: Element) => {
          const style = getComputedStyle(node);
          return Object.fromEntries([...style].map((name) => [name, style.getPropertyValue(name)]));
        };
        const classes = (node: Element) => [...node.classList].sort();
        const svg = (node: Node | null): unknown => {
          if (node === null) return null;
          if (!(node instanceof Element)) return { kind: node.nodeType, value: node.nodeValue };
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
              .sort((left, right) => left.name.localeCompare(right.name)),
            children: [...node.childNodes].map(svg),
          };
        };
        const nodes = [...root.children].filter((node) => node.tagName === "LI");
        return {
          id,
          classes: classes(root),
          tabIndex: root.getAttribute("tabindex"),
          css: css(root),
          stars: nodes.map((node) => {
            const radio = node.querySelector(':scope > [role="radio"]');
            if (!radio) throw Error("missing radio");
            return {
              classes: classes(node),
              css: css(node),
              checked: radio.getAttribute("aria-checked"),
              position: radio.getAttribute("aria-posinset"),
              count: radio.getAttribute("aria-setsize"),
              tabIndex: radio.getAttribute("tabindex"),
              radioCSS: css(radio),
              halves: [...radio.children].map((half) => ({
                classes: classes(half),
                text: half.textContent,
                css: css(half),
                svg: svg(half.querySelector("svg")),
              })),
            };
          }),
        };
      }),
    roots[profile],
  );
}
async function compare(page: Page, oracle: Page, profile: Profile, label: string) {
  await settled(page, profile);
  await settled(oracle, profile);
  expect(await inspect(page, profile), label).toEqual(await inspect(oracle, profile));
}
async function point(page: Page, id: string, index: number, ratio: number) {
  return page
    .locator(`#${id} > li`)
    .nth(index)
    .evaluate((star, ratio) => {
      const rect = star.getBoundingClientRect();
      return { x: rect.left + star.clientWidth * ratio, y: rect.top + rect.height / 2 };
    }, ratio);
}
async function move(page: Page, id: string, index: number, ratio: number) {
  const p = await point(page, id, index, ratio);
  await page.mouse.move(p.x, p.y);
}
async function click(page: Page, id: string, index: number, ratio: number) {
  const p = await point(page, id, index, ratio);
  await page.mouse.click(p.x, p.y);
}
async function eventMatch(page: Page, oracle: Page, audit: Awaited<ReturnType<typeof open>>) {
  const expected = await oracle.evaluate(
    () => (window as unknown as AuditWindow).rateOracle.events,
  );
  await expect.poll(() => audit.events).toEqual(expected);
  await expect.poll(() => audit.statuses.length).toBe(audit.events.length);
  expect(audit.statuses.every((status) => status === 200)).toBe(true);
  expect(audit.errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).rateAudit)).toEqual({
    runtime: [],
    csp: [],
  });
}

test("Rate half pointer, clear suppression, controlled values and Tooltip match native @smoke", async ({
  page,
}) => {
  const audit = await open(page, "pointer"),
    oracle = await native(page, "pointer");
  await compare(page, oracle, "pointer", "initial including null and count zero");
  for (const side of [page, oracle]) await move(side, "rate-pointer", 2, 0.25);
  await compare(page, oracle, "pointer", "half hover");
  for (const side of [page, oracle]) await click(side, "rate-pointer", 2, 0.25);
  await compare(page, oracle, "pointer", "same selected half clears");
  for (const side of [page, oracle]) {
    await move(side, "rate-pointer", 2, 0.3);
  }
  await compare(page, oracle, "pointer", "same half remains visually cleared");
  for (const side of [page, oracle]) await move(side, "rate-pointer", 3, 0.75);
  await compare(page, oracle, "pointer", "different half clears suppression");
  await expect(page.locator("[data-antgo-tooltip-popup]:visible")).toHaveCount(1);
  await expect(oracle.locator(".ant-tooltip:visible")).toHaveCount(1);
  await expect(page.locator("[data-antgo-tooltip-popup]:visible")).toContainText("four");
  await expect(oracle.locator(".ant-tooltip:visible")).toContainText("four");
  for (const side of [page, oracle]) {
    await side.mouse.move(700, 500);
    await click(side, "rate-controlled", 1, 0.75);
  }
  await compare(page, oracle, "pointer", "controlled allowClear false retains prop");
  await eventMatch(page, oracle, audit);
  await oracle.close();
});
test("Rate RTL keys, Enter full star, disabled Ref and keyboard false match native", async ({
  page,
}) => {
  const audit = await open(page, "keyboard"),
    oracle = await native(page, "keyboard");
  await compare(page, oracle, "keyboard", "initial sizes and inherited disabled");
  for (const side of [page, oracle]) {
    await side.locator("#rate-rtl").focus();
    await side.keyboard.press("ArrowLeft");
    await side.keyboard.press("ArrowLeft");
    await side.keyboard.press("ArrowRight");
    await side.keyboard.press("ArrowUp");
  }
  await compare(page, oracle, "keyboard", "RTL only left and right adjust");
  for (const side of [page, oracle]) {
    await side.locator('#rate-rtl [role="radio"]').nth(3).focus();
    await side.keyboard.press("Enter");
  }
  await compare(page, oracle, "keyboard", "Enter has no pointer half");
  for (const side of [page, oracle]) {
    await side.locator("#rate-nokey").focus();
    await side.keyboard.press("ArrowLeft");
  }
  await compare(page, oracle, "keyboard", "keyboard false still emits KeyDown");
  await page
    .locator("#rate-disabled-focus")
    .evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.focus("rate-disabled"));
  expect(
    await page.locator("#rate-disabled").evaluate((root) => document.activeElement === root),
  ).toBe(false);
  expect(
    await oracle.locator("#rate-disabled").evaluate((root) => document.activeElement === root),
  ).toBe(false);
  for (const side of [page, oracle]) await side.locator("#rate-disabled").focus();
  await page.locator("#rate-disabled-blur").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.blur("rate-disabled"));
  expect(
    await page.locator("#rate-disabled").evaluate((root) => document.activeElement === root),
  ).toBe(true);
  expect(
    await oracle.locator("#rate-disabled").evaluate((root) => document.activeElement === root),
  ).toBe(true);
  await eventMatch(page, oracle, audit);
  await oracle.close();
});
test("Rate model, Ref, static Go half contents and Region preserve actual draft owners", async ({
  page,
}) => {
  const audit = await open(page, "model"),
    oracle = await native(page, "model");
  await expect(page.locator("#rate-model")).toBeFocused();
  await expect(oracle.locator("#rate-model")).toBeFocused();
  await compare(page, oracle, "model", "bound initial autoFocus");
  for (const side of [page, oracle]) await side.locator("#rate-model").press("ArrowLeft");
  await compare(page, oracle, "model", "bound half change");
  for (const side of [page, oracle])
    await side.locator("#rate-character-second").fill("local draft");
  for (const side of [page, oracle])
    await expect(side.locator("#rate-character-second")).toBeFocused();
  await page.locator("#rate-model-value").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.setValue());
  const revision = await page.locator("#rate-audit-region").getAttribute("data-antgo-revision");
  await page.locator("#rate-model-region").evaluate((node) => (node as HTMLButtonElement).click());
  await expect(page.locator("#rate-audit-region")).not.toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.refresh());
  for (const side of [page, oracle])
    await expect(side.locator("#rate-character-second")).toHaveValue("local draft");
  for (const side of [page, oracle])
    await expect(side.locator("#rate-character-second")).toBeFocused();
  await compare(page, oracle, "model", "new size and count with live bound value");
  await page.locator("#rate-model-focus").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.focus("rate-model"));
  await expect(page.locator("#rate-model")).toBeFocused();
  await expect(oracle.locator("#rate-model")).toBeFocused();
  await page.locator("#rate-model-blur").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.blur("rate-model"));
  await page.locator("#rate-model-disable").evaluate((node) => (node as HTMLButtonElement).click());
  await oracle.evaluate(() => (window as unknown as AuditWindow).rateOracle.disable());
  await compare(page, oracle, "model", "DisabledWhen follows model without remount");
  await eventMatch(page, oracle, audit);
  await oracle.close();
});

test("Rate Go renderer tracks half-star hover, clears stale requests and retains the selected value", async ({
  page,
}) => {
  const errors: string[] = [];
  const responses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("response", (response) => {
    if (response.url().endsWith("/queries/rate/character")) responses.push(response.status());
  });
  await page.goto("/components/rate?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const root = page.locator("#rate-live");
  const scores = root.locator("[data-score]");
  const radios = root.getByRole("radio");
  await expect(scores).toHaveCount(10);
  await expect(scores.first()).toHaveAttribute("data-score", "2");
  expect(responses).toEqual([]);
  await radios.nth(3).hover({ position: { x: 1, y: 5 } });
  await expect(scores.first()).toHaveAttribute("data-score", "3.5");
  await expect(radios.nth(3)).toHaveAttribute("aria-checked", "true");
  await expect(radios.nth(4)).toHaveAttribute("aria-checked", "false");
  await radios.nth(3).click({ position: { x: 1, y: 5 } });
  await page.mouse.move(1, 1);
  await expect(root).not.toHaveAttribute("aria-busy", "true");
  await expect(scores.first()).toHaveAttribute("data-score", "3.5");
  await root.focus();
  await expect(scores.first()).toHaveAttribute("data-focused", "true");
  await root.press("ArrowRight");
  await expect(scores.first()).toHaveAttribute("data-score", "4");
  await expect(root).toBeFocused();
  await expect(root).not.toHaveAttribute("aria-busy", "true");
  expect(responses.length).toBeGreaterThan(1);
  expect(responses.every((status) => status === 200)).toBe(true);
  expect(errors).toEqual([]);
});

test("Rate retains the pressed star until release and resumes rendering after a drag outside", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/queries/rate/character")) requests.push(request.url());
  });
  await page.goto("/components/rate?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const rating = page.locator("#rate-live");
  const fourth = rating.getByRole("radio").nth(3);
  const score = rating.locator("[data-score]").first();
  await fourth.hover({ position: { x: 5, y: 8 } });
  await expect(score).toHaveAttribute("data-score", "3.5");
  await expect(rating).not.toHaveAttribute("aria-busy", "true");
  const before = requests.length;
  const star = await fourth.elementHandle();
  await page.mouse.down();
  try {
    await expect(fourth).toBeFocused();
    await expect(rating).not.toHaveAttribute("aria-busy", "true");
    expect(await fourth.evaluate((node, old) => node === old, star)).toBe(true);
    expect(requests).toHaveLength(before);
  } finally {
    await page.mouse.up();
  }
  await page.mouse.move(1, 1);
  await expect(score).toHaveAttribute("data-focused", "true");
  await expect(score).toHaveAttribute("data-score", "3.5");

  await rating
    .getByRole("radio")
    .nth(1)
    .hover({ position: { x: 5, y: 8 } });
  await expect(score).toHaveAttribute("data-score", "1.5");
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(score).toHaveAttribute("data-score", "3.5");
  await expect(rating).not.toHaveAttribute("aria-busy", "true");
});

test("returning to the displayed Rate value discards a delayed character response", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const sent = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route("**/queries/rate/character", async (route) => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({ response });
  });
  await page.goto("/components/rate?csp=strict&fixtures=1");
  const rating = page.locator("#rate-live");
  const first = rating.locator("[data-score]").first();
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const old = await rating.elementHandle();
  if (!old) throw Error("missing rating");
  try {
    await rating
      .getByRole("radio")
      .nth(3)
      .hover({ position: { x: 1, y: 5 } });
    await sent;
    await expect(rating).toHaveAttribute("aria-busy", "true");
    await page.mouse.move(1, 1);
    await expect(rating).not.toHaveAttribute("aria-busy", "true");
  } finally {
    release();
  }
  await expect(first).toHaveAttribute("data-score", "2");
  await expect(page.locator("#rate-live-render")).toHaveAttribute("data-antgo-revision", "1");
  expect(await rating.evaluate((node, initial) => node === initial, old)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe("Rate inside a named Form.Item", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("a character response preserves the field, keyboard focus and draft across parent refresh and reset", async ({
    page,
  }) => {
    const audit = await open(page, "form");
    const rating = page.locator("#review-score"),
      glyph = rating.locator("[data-rating]").first();
    const label = await rating.getAttribute("aria-labelledby");
    expect(label).toBeTruthy();
    const bound = async (score: string) => {
      await expect(glyph).toHaveAttribute("data-rating", score);
      await expect(rating).not.toHaveAttribute("aria-busy", "true");
      await expect(rating).toHaveAttribute("aria-labelledby", label as string);
      await expect(rating).toHaveAttribute("aria-required", "true");
      await expect(rating).toHaveAttribute("data-antgo-form", "rating-edit");
      expect(await rating.evaluate((n) => JSON.parse(n.dataset.antgoProps ?? "").binding)).toEqual({
        model: "form-rating-edit",
        path: ["score"],
      });
    };
    await bound("2.5");
    await page.locator("#review-note").fill("keep me");
    await page.locator("#review-set").tap();
    await bound("4.5");
    await rating.focus();
    await expect(rating.locator(".ant-rate-star-focused")).toHaveCount(1);
    await page.keyboard.press("ArrowLeft");
    await bound("4");
    await expect(rating).toBeFocused();
    await page.locator("#review-refresh").tap();
    await expect(page.locator("#review-section")).toHaveAttribute("data-antgo-revision", "2");
    await bound("4");
    await expect(page.locator("#review-note")).toHaveValue("keep me");
    const bank = page.locator("#review-score-render");
    const before = Number(await bank.getAttribute("data-antgo-revision"));
    await page.locator("#review-reset").tap();
    await bound("2.5");
    expect(Number(await bank.getAttribute("data-antgo-revision"))).toBeGreaterThan(before);
    await expect(page.locator("#review-note")).toHaveValue("");
    expect(audit.errors).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as AuditWindow).rateAudit)).toEqual({
      runtime: [],
      csp: [],
    });
  });
  test("a failed reset restores the previous query owner and a later field update can render", async ({
    page,
  }) => {
    const log = await open(page, "form");
    const bank = page.locator("#review-score-render");
    const first = await bank.elementHandle();
    const rating = page.locator("#review-score"),
      glyph = rating.locator("[data-rating]").first();
    const action = page.locator("#review-set");
    await action.tap();
    await expect(glyph).toHaveAttribute("data-rating", "4.5");
    const revision = await bank.getAttribute("data-antgo-revision");
    await page.evaluate(() => {
      const original = EventTarget.prototype.addEventListener;
      const before = document.getElementById("review-score");
      EventTarget.prototype.addEventListener = function (type, callback, options) {
        original.call(this, type, callback, options);
        if (
          this instanceof HTMLElement &&
          this.id === "review-score" &&
          this !== before &&
          type === "focusin"
        ) {
          EventTarget.prototype.addEventListener = original;
          throw Error("failed rating remount");
        }
      };
    });
    await page.locator("#review-reset").tap();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as AuditWindow).rateAudit.runtime))
      .toContainEqual(expect.stringContaining("failed rating remount"));
    expect(
      await first?.evaluate(
        (n) => n.isConnected && n === document.getElementById("review-score-render"),
      ),
    ).toBe(true);
    expect(await bank.getAttribute("data-antgo-revision")).toBe(revision);
    await expect(glyph).toHaveAttribute("data-rating", "4.5");
    await rating.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(glyph).toHaveAttribute("data-rating", "4");
    await page.locator("#review-reset").tap();
    await expect(glyph).toHaveAttribute("data-rating", "2.5");
    expect(log.errors.filter((s) => !s.includes("failed rating remount"))).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as AuditWindow).rateAudit)).toEqual({
      runtime: [expect.stringContaining("failed rating remount")],
      csp: [],
    });
  });
});
