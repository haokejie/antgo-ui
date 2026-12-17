import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Profile = {
  id: string;
  scope?: string;
  active?: boolean;
  delay?: number;
  icon?: boolean;
  custom?: boolean;
  providerCustom?: boolean;
  owned?: boolean;
  content?: string;
  placement?: string;
  prefix?: string;
  rtl?: boolean;
  anchor?: boolean;
  disabled?: boolean;
  theme?: string;
  motion?: boolean;
  token?: Record<string, string | number | boolean>;
  buttonToken?: Record<string, string | number | boolean>;
  styles?: Record<string, Record<string, string>>;
};
const profiles = (
  JSON.parse(
    readFileSync(
      path.resolve(__dirname, "../../internal/docsite/demos/button-loading.json"),
      "utf8",
    ),
  ) as { profiles: Profile[] }
).profiles;
const hostCSS =
  'html:root{font:16px "Times New Roman";color:#000}body{margin:0}#loading81-region{font:inherit;color:inherit;padding:32px}#loading81-drivers{padding:32px;display:flex;flex-wrap:wrap;gap:8px}';
function profile(id: string): Profile {
  const value = profiles.find((p) => p.id === id);
  if (!value) throw Error(`missing Button loading profile ${id}`);
  return value;
}
const prefix = (p: Profile) => p.prefix || "ant-btn";
const iconSelector = (p: Profile) => `#loading81-button > .${prefix(p)}-icon`;
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  expect(require("react/package.json").version).toBe("19.2.5");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Button, ConfigProvider, theme } from 'antd';
const h=React.createElement;
let root;
const algorithms={dark:theme.darkAlgorithm,compact:theme.compactAlgorithm,'dark-compact':[theme.darkAlgorithm,theme.compactAlgorithm]};
const css=(value={})=>Object.fromEntries(Object.keys(value).sort().map(name=>[name.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),value[name]]));
globalThis.buttonLoading81=(p)=>{
 root??=createRoot(document.getElementById('native-holder'));
 const icon=text=>p.owned?h('span',{id:'loading81-icon-'+text,style:{color:'rgb(20, 80, 140)'}},text):text;
 const loading=p.active?(p.custom||p.delay?{delay:p.delay??0,...(p.custom?{icon:icon('C')}:{})}:true):false;
 const settings={token:{...p.token,...(p.motion===undefined?{}:{motion:p.motion})},components:{Button:p.buttonToken??{}},...(p.theme?{algorithm:algorithms[p.theme]}:{})};
 const props={key:'stable-button',id:'loading81-button',loading,icon:p.icon?icon('I'):undefined,iconPlacement:p.placement??'start',prefixCls:p.prefix,disabled:!!p.disabled,styles:Object.fromEntries(Object.entries(p.styles??{}).map(([part,value])=>[part,css(value)])),...(p.anchor?{href:'#loading81-destination'}:{})};
 const button=h(Button,props,p.content??'Loading');
 flushSync(()=>root.render(h(ConfigProvider,{theme:settings,direction:p.rtl?'rtl':'ltr',button:p.providerCustom?{loadingIcon:'P'}:{}},h('div',{id:'loading81-region'},button))));
};`,
    },
    bundle: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  }).then((result) => {
    const code = result.outputFiles[0]?.text;
    if (!code) throw Error("missing fixed Button loading oracle");
    return code;
  });
  return bundle;
}
function health(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  return errors;
}
// Freeze only the independent infinite rotation for strict presentation sampling.
// Finite loading/root transitions remain real CSS transitions until explicitly sought.
async function observe(page: Page) {
  await page.evaluate(() => {
    const state = globalThis as unknown as {
      loading81Trace: string[];
      loading81SpinTime: number;
      loading81CSP: string[];
    };
    state.loading81Trace = [];
    state.loading81SpinTime = 0;
    state.loading81CSP = [];
    document.addEventListener("securitypolicyviolation", (event) =>
      state.loading81CSP.push(event.effectiveDirective),
    );
    const recordClass = (node: Element) => {
      const cls = node.getAttribute("class") ?? "";
      if (cls.includes("loading-icon-motion")) state.loading81Trace.push(cls);
    };
    const pauseSpin = () => {
      const root = document.getElementById("loading81-button");
      if (!root || state.loading81SpinTime < 0) return;
      for (const animation of root.getAnimations({ subtree: true })) {
        if (animation.effect?.getTiming().iterations === Infinity) {
          animation.pause();
          animation.currentTime = state.loading81SpinTime;
        }
      }
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes" && record.attributeName === "class") {
          if (record.oldValue?.includes("loading-icon-motion"))
            state.loading81Trace.push(record.oldValue);
          if (record.target instanceof Element) recordClass(record.target);
        }
        for (const added of record.addedNodes) {
          if (!(added instanceof Element)) continue;
          recordClass(added);
          for (const child of added.querySelectorAll('[class*="loading-icon-motion"]'))
            recordClass(child);
        }
      }
      pauseSpin();
    });
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ["class", "style"],
    });
    pauseSpin();
  });
}
async function frames(page: Page, count = 4) {
  await page.evaluate(async (count) => {
    for (let i = 0; i < count; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }, count);
}
async function native(page: Page, p: Profile, initial = false) {
  if (initial) {
    await page.goto("about:blank");
    await page.setContent(
      '<!doctype html><html lang="en"><head></head><body><div id="native-holder"></div></body></html>',
    );
    await page.addStyleTag({ content: hostCSS });
    await observe(page);
    await page.addScriptTag({ content: await nativeBundle() });
  }
  await page.evaluate(
    (p) => (globalThis as unknown as { buttonLoading81: (p: Profile) => void }).buttonLoading81(p),
    p,
  );
}
async function open(page: Page, p: Profile) {
  const errors = health(page);
  const response = await page.goto(`/components/button?loading-audit=${p.id}&csp=strict`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#loading81-button")).toBeVisible();
  await observe(page);
  return errors;
}
async function advance(page: Page, id: string) {
  const revision = Number(
    await page.locator("#loading81-region").getAttribute("data-antgo-revision"),
  );
  const pending = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.includes("button-loading") &&
      new URL(response.url()).pathname.endsWith(`/${id}`),
  );
  await page.locator(`#loading81-to-${id}`).click();
  expect((await pending).status()).toBe(200);
  await expect(page.locator("#loading81-region")).toHaveAttribute(
    "data-antgo-revision",
    String(revision + 1),
  );
}
async function business(page: Page, p: Profile, active: boolean) {
  await expect
    .poll(() =>
      page
        .locator("#loading81-button")
        .evaluate((node, name) => node.classList.contains(`${name}-loading`), prefix(p)),
    )
    .toBe(active);
}
// Terminal presentation can start another real CSS transition when motion overrides
// are removed (for example, a semantic icon width/opacity return). Drain each
// finite generation, and prove two consecutive frames contain no finite work.
async function finishFinite(page: Page) {
  await page.evaluate(async () => {
    const root = document.getElementById("loading81-button");
    if (!root) throw Error("missing Button");
    const finite = () =>
      root
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation.effect && Number.isFinite(animation.effect.getComputedTiming().endTime),
        );
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    for (let generation = 0; generation < 12; generation++) {
      for (const animation of finite()) animation.finish();
      await frame();
      const first = finite().length;
      await frame();
      if (!first && !finite().length) return;
    }
    throw Error(
      `finite Button animations did not settle after 12 generations: ${JSON.stringify(
        finite().map((animation) => ({
          playState: animation.playState,
          currentTime: animation.currentTime,
          timing: animation.effect?.getTiming(),
        })),
      )}`,
    );
  });
}
// Only equal-progress interpolation tests opt in. Preserve each real animation's
// creation time while preventing a short reversal from ending during Go HTTP.
// Natural end, delay timers and independent spinner tests keep running normally.
async function controlFinite(page: Page, beforeNavigation = false) {
  const watch = () => {
    const seen = new WeakSet<Animation>();
    const pauseNew = () => {
      const root = document.getElementById("loading81-button");
      for (const animation of root?.getAnimations({ subtree: true }) ?? []) {
        if (
          animation.effect &&
          Number.isFinite(animation.effect.getComputedTiming().endTime) &&
          !seen.has(animation)
        ) {
          seen.add(animation);
          animation.pause();
        }
      }
    };
    new MutationObserver(pauseNew).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    document.addEventListener("transitionrun", pauseNew, true);
    pauseNew();
  };
  if (beforeNavigation) await page.addInitScript(watch);
  else await page.evaluate(watch);
}
async function snapshot(page: Page, p: Profile) {
  return page.evaluate((p) => {
    const root = document.getElementById("loading81-button");
    if (!root) throw Error("missing Button presentation");
    const name = p.prefix || "ant-btn";
    const icon = root.querySelector(`:scope > .${CSS.escape(name)}-icon`);
    const content =
      p.content === "" ? null : root.querySelector(`:scope > span:not(.${CSS.escape(name)}-icon)`);
    const css = (node: Element, pseudo: string | null = null) => {
      const computed = getComputedStyle(node, pseudo);
      return Object.fromEntries(
        Array.from(computed)
          .filter((key) => !key.startsWith("--"))
          .map((key) => [key, computed.getPropertyValue(key)]),
      );
    };
    const part = (node: Element | null) => {
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return {
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        css: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
      };
    };
    return {
      tag: root.tagName,
      loading: root.classList.contains(`${name}-loading`),
      phase: icon?.className.match(/(?:appear|enter|leave)-(?:prepare|start|active)/)?.[0] ?? null,
      disabled:
        root instanceof HTMLButtonElement
          ? root.disabled
          : root.getAttribute("aria-disabled") === "true",
      root: part(root),
      icon: part(icon),
      content: part(content),
      spinner: part(icon?.querySelector(".anticon-loading") ?? null),
      svg: part(icon?.querySelector("svg") ?? null),
      owned: part(root.querySelector('[id^="loading81-icon-"]')),
    };
  }, p);
}
async function compare(page: Page, oracle: Page, p: Profile) {
  expect(await snapshot(page, p)).toEqual(await snapshot(oracle, p));
  await expect(page.locator("[style]")).toHaveCount(0);
  expect(
    await page.evaluate(() => (globalThis as unknown as { loading81CSP: string[] }).loading81CSP),
  ).toEqual([]);
}
async function stablePair(page: Page, oracle: Page, p: Profile) {
  await business(page, p, !!p.active);
  await business(oracle, p, !!p.active);
  await frames(page);
  await frames(oracle);
  await finishFinite(page);
  await finishFinite(oracle);
  await compare(page, oracle, p);
}
async function phase(page: Page, p: Profile, value: string) {
  await expect(page.locator(iconSelector(p))).toHaveClass(
    new RegExp(`(?:^| )${prefix(p)}-loading-icon-motion-${value}(?: |$)`),
  );
}
async function emit(page: Page, p: Profile, type: "transitionend" | "animationend", child = false) {
  await page.locator(iconSelector(p)).evaluate(
    (node, { type, child }) => {
      const target = child ? node.querySelector("svg") : node;
      if (!target) throw Error("missing loading event target");
      target.dispatchEvent(
        type === "transitionend"
          ? new TransitionEvent(type, { bubbles: true, propertyName: "unrelated-first-property" })
          : new AnimationEvent(type, { bubbles: true, animationName: "not-an-animation-name" }),
      );
    },
    { type, child },
  );
}
async function seek(page: Page, time: number) {
  await page.evaluate(async (time) => {
    const root = document.getElementById("loading81-button");
    if (!root) throw Error("missing Button motion");
    const animations = root
      .getAnimations({ subtree: true })
      .filter(
        (animation) => animation.effect && Number.isFinite(animation.effect.getTiming().iterations),
      );
    for (const animation of animations) animation.pause();
    await Promise.all(animations.map((animation) => animation.ready));
    for (const animation of animations) animation.currentTime = time;
  }, time);
}

// CSS transitions retain private reversal-adjusted start values. Matching only
// a current opacity or a copied shortened duration cannot prove restoration.
async function transitionState(page: Page, p: Profile) {
  return page.evaluate((p) => {
    const root = document.getElementById("loading81-button");
    if (!root) throw Error("missing transition root");
    const icon = root.querySelector(`:scope > .${CSS.escape(p.prefix || "ant-btn")}-icon`);
    const metadata = new Set(["offset", "computedOffset", "easing", "composite"]);
    return root
      .getAnimations({ subtree: true })
      .flatMap((animation) => {
        if (
          !(animation.effect instanceof KeyframeEffect) ||
          !Number.isFinite(animation.effect.getTiming().iterations)
        )
          return [];
        const target = animation.effect.target;
        if (target !== root && target !== icon) return [];
        const keyframes = animation.effect.getKeyframes();
        const properties = [
          ...new Set(
            keyframes.flatMap((frame) => Object.keys(frame).filter((name) => !metadata.has(name))),
          ),
        ].sort();
        return [
          {
            target: target === root ? "root" : "icon",
            properties,
            keyframes,
            timing: animation.effect.getTiming(),
            currentTime: animation.currentTime,
            playbackRate: animation.playbackRate,
            playState: animation.playState,
          },
        ];
      })
      .sort((a, b) =>
        `${a.target}:${a.properties.join(",")}`.localeCompare(
          `${b.target}:${b.properties.join(",")}`,
        ),
      );
  }, p);
}
async function seekFraction(page: Page, p: Profile, fraction: number) {
  if (!(fraction > 0 && fraction < 1))
    throw Error("transition progress must stay inside the active interval");
  await page.evaluate(
    async ({ p, fraction }) => {
      const root = document.getElementById("loading81-button");
      if (!root) throw Error("missing fractional transition root");
      const icon = root.querySelector(`:scope > .${CSS.escape(p.prefix || "ant-btn")}-icon`);
      const animations = root
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation.effect instanceof KeyframeEffect &&
            Number.isFinite(animation.effect.getTiming().iterations) &&
            (animation.effect.target === root || animation.effect.target === icon),
        );
      if (!animations.length) throw Error("missing real finite Button transitions");
      for (const animation of animations) animation.pause();
      await Promise.all(animations.map((animation) => animation.ready));
      for (const animation of animations) {
        const duration = animation.effect?.getTiming().duration;
        if (typeof duration !== "number" || !(duration > 0))
          throw Error("expected a finite positive transition duration");
        animation.currentTime = duration * fraction;
      }
    },
    { p, fraction },
  );
}
async function compareTransitions(page: Page, oracle: Page, p: Profile, fraction: number) {
  await seekFraction(page, p, fraction);
  await seekFraction(oracle, p, fraction);
  expect(await transitionState(page, p)).toEqual(await transitionState(oracle, p));
  await compare(page, oracle, p);
}

for (const p of profiles) {
  test(`Button loading first mount preserves native presentation and delay: ${p.id}`, async ({
    page,
    context,
  }) => {
    const errors = await open(page, p);
    const oracle = await context.newPage();
    const nativeErrors = health(oracle);
    await native(oracle, p, true);
    await stablePair(page, oracle, p);
    if (!p.delay && (await page.locator(iconSelector(p)).count())) {
      await expect(page.locator(iconSelector(p))).not.toHaveClass(
        /loading-icon-motion-(?:appear|enter)/,
      );
    }
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}

for (const family of [
  "",
  "regular-",
  "custom-",
  "both-",
  "end-",
  "rtl-",
  "rtl-end-",
  "icon-only-",
  "chinese-",
  "anchor-",
  "disabled-",
  "prefix-",
  "dark-",
  "compact-",
  "dark-compact-",
  "motion-false-",
  "semantic-",
  "token-",
  "provider-custom-",
  "provider-local-",
]) {
  test(`Button same-root native loading branches and real HTTP replacement: ${family || "default"}`, async ({
    page,
    context,
  }) => {
    const off = profile(`${family}off`),
      on = profile(`${family}on`);
    const errors = await open(page, off);
    const oracle = await context.newPage();
    await native(oracle, off, true);
    await stablePair(page, oracle, off);
    await native(oracle, on);
    await advance(page, on.id);
    await stablePair(page, oracle, on);
    await native(oracle, off);
    await advance(page, off.id);
    await stablePair(page, oracle, off);
    expect(errors).toEqual([]);
    await oracle.close();
  });
}

test("Button root opacity, rect and icon motion match at equal real transition progress", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on"),
    errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await seek(page, 50);
  await seek(oracle, 50);
  const expected = await snapshot(oracle, on);
  expect(Number(expected.root?.css.opacity)).toBeLessThan(1);
  expect(Number(expected.root?.css.opacity)).toBeGreaterThan(0.65);
  await compare(page, oracle, on);
  await advance(page, on.id);
  await phase(page, on, "enter-active");
  await seek(page, 100);
  await seek(oracle, 100);
  await compare(page, oracle, on);
  await native(oracle, off);
  await advance(page, off.id);
  await Promise.all([phase(page, off, "leave-active"), phase(oracle, off, "leave-active")]);
  await seek(page, 25);
  await seek(oracle, 25);
  await compare(page, oracle, off);
  await finishFinite(page);
  await finishFinite(oracle);
  await compare(page, oracle, off);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button ordinary loading completes by natural wrapper events while leave business state is false", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on"),
    errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await frames(oracle);
  const enterTrace = (target: Page) =>
    target.evaluate(() => (globalThis as unknown as { loading81Trace: string[] }).loading81Trace);
  expect(await enterTrace(page)).toEqual([]);
  expect(await enterTrace(oracle)).toEqual([]);
  await native(oracle, on);
  await advance(page, on.id);
  // The other page's real HTTP commit may outlast a finite enter. Observe the
  // exact class recorded by the preinstalled MutationObserver, without pausing it.
  for (const [side, target] of [
    ["go", page],
    ["native", oracle],
  ] as const) {
    await expect
      .poll(async () =>
        (await enterTrace(target)).some((classes) =>
          classes.split(/\s+/).includes(`${prefix(on)}-loading-icon-motion-enter-active`),
        ),
      )
      .toBe(true);
    await test.info().attach(`natural-enter-${side}.json`, {
      body: JSON.stringify(await enterTrace(target), null, 2),
      contentType: "application/json",
    });
  }
  await expect(page.locator(iconSelector(on))).not.toHaveClass(/loading-icon-motion/);
  await expect(oracle.locator(iconSelector(on))).not.toHaveClass(/loading-icon-motion/);
  type LeaveSample = {
    kind: "present" | "end" | "removed";
    loading: boolean;
    count: number;
    classes: string;
    at: number;
    event?: string;
    trusted?: boolean;
    elapsedTime?: number;
  };
  type LeaveObservation = {
    samples: LeaveSample[];
    stop: () => void;
  };
  const watchLeave = async (target: Page) => {
    await target.evaluate(
      ({ selector, name }) => {
        const samples: LeaveSample[] = [];
        const sample = (kind: LeaveSample["kind"]): LeaveSample => {
          const root = document.getElementById("loading81-button");
          if (!root) throw Error("missing Button during natural leave observation");
          const icons = document.querySelectorAll(selector);
          return {
            kind,
            loading: root.classList.contains(`${name}-loading`),
            count: icons.length,
            classes: icons[0]?.getAttribute("class") ?? "",
            at: performance.now(),
          };
        };
        const record = () => {
          const current = sample("present");
          if (current.loading) return;
          if (
            !samples.length &&
            current.count === 1 &&
            current.classes.includes("loading-icon-motion-leave")
          ) {
            samples.push(current);
          } else if (samples.length && current.count === 0 && samples.at(-1)?.kind !== "removed") {
            samples.push({ ...current, kind: "removed" });
          }
        };
        const ended = (event: Event) => {
          const icon = document.querySelector(selector);
          if (event.target !== icon || samples.some((entry) => entry.kind === "end")) return;
          if (!(event instanceof TransitionEvent || event instanceof AnimationEvent))
            throw Error("missing natural wrapper end event fields");
          record();
          const current = sample("end");
          if (!current.loading && samples.length) {
            samples.push({
              ...current,
              event: event.type,
              trusted: event.isTrusted,
              elapsedTime: event.elapsedTime,
            });
          }
        };
        const observer = new MutationObserver(record);
        observer.observe(document, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["class"],
        });
        // Capture before React/the runtime consumes the wrapper's own real end event.
        document.addEventListener("transitionend", ended, true);
        document.addEventListener("animationend", ended, true);
        (
          globalThis as unknown as { loading81NaturalLeave: LeaveObservation }
        ).loading81NaturalLeave = {
          samples,
          stop: () => {
            observer.disconnect();
            document.removeEventListener("transitionend", ended, true);
            document.removeEventListener("animationend", ended, true);
          },
        };
      },
      { selector: iconSelector(off), name: prefix(off) },
    );
  };
  // Each page records its own natural lifetime before either close starts. A
  // native leave may finish while the other page awaits its real HTTP response.
  await Promise.all([watchLeave(page), watchLeave(oracle)]);
  await native(oracle, off);
  await advance(page, off.id);
  await business(page, off, false);
  await business(oracle, off, false);
  for (const [side, target] of [
    ["go", page],
    ["native", oracle],
  ] as const) {
    await expect
      .poll(() =>
        target.evaluate(
          () =>
            (
              globalThis as unknown as { loading81NaturalLeave: LeaveObservation }
            ).loading81NaturalLeave.samples.at(-1)?.kind,
        ),
      )
      .toBe("removed");
    const samples = await target.evaluate(() => {
      const observation = (globalThis as unknown as { loading81NaturalLeave: LeaveObservation })
        .loading81NaturalLeave;
      observation.stop();
      return observation.samples;
    });
    await test.info().attach(`natural-leave-${side}.json`, {
      body: JSON.stringify(samples, null, 2),
      contentType: "application/json",
    });
    expect(samples.map((entry) => entry.kind)).toEqual(["present", "end", "removed"]);
    expect(samples.map((entry) => entry.loading)).toEqual([false, false, false]);
    expect(samples.map((entry) => entry.count)).toEqual([1, 1, 0]);
    expect(samples[1]?.event).toMatch(/^(transitionend|animationend)$/);
    expect(samples[1]?.trusted).toBe(true);
    expect(samples[1]?.elapsedTime).toBeGreaterThan(0);
  }
  await expect(page.locator(iconSelector(off))).toHaveCount(0);
  await expect(oracle.locator(iconSelector(off))).toHaveCount(0);
  await compare(page, oracle, off);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button pending delay cancels and a new delay preserves an already visible true state", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on"),
    delayed = profile("delay-long"),
    errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await frames(oracle);
  await native(oracle, delayed);
  await advance(page, delayed.id);
  await business(page, off, false);
  await business(oracle, off, false);
  await native(oracle, off);
  await advance(page, off.id);
  await frames(page, 80);
  await frames(oracle, 2);
  await compare(page, oracle, off);
  await native(oracle, on);
  await advance(page, on.id);
  await stablePair(page, oracle, on);
  await native(oracle, delayed);
  await advance(page, delayed.id);
  await business(page, delayed, true);
  await business(oracle, delayed, true);
  await finishFinite(page);
  await finishFinite(oracle);
  await compare(page, oracle, delayed);
  await native(oracle, off);
  await advance(page, off.id);
  await stablePair(page, oracle, off);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button own active first end accepts any property or animation name and ignores child events without a deadline", async ({
  page,
  context,
}) => {
  const off = profile("no-transition-off"),
    on = profile("no-transition-on"),
    errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await frames(page, 45);
  await frames(oracle, 2);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await emit(page, on, "transitionend", true);
  await emit(oracle, on, "transitionend", true);
  await frames(page, 2);
  await frames(oracle, 2);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await emit(page, on, "transitionend");
  await emit(oracle, on, "transitionend");
  await frames(page, 2);
  await frames(oracle, 2);
  await compare(page, oracle, on);
  await native(oracle, off);
  await advance(page, off.id);
  await Promise.all([phase(page, off, "leave-active"), phase(oracle, off, "leave-active")]);
  await frames(page, 45);
  await frames(oracle, 2);
  await emit(page, off, "animationend", true);
  await emit(oracle, off, "animationend", true);
  await frames(page, 2);
  await frames(oracle, 2);
  await Promise.all([phase(page, off, "leave-active"), phase(oracle, off, "leave-active")]);
  await compare(page, oracle, off);
  await emit(page, off, "animationend");
  await emit(oracle, off, "animationend");
  await frames(page, 2);
  await frames(oracle, 2);
  await compare(page, oracle, off);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button reverse interrupts an active enter and then continues with the same finite source", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on"),
    errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await seek(page, 60);
  await seek(oracle, 60);
  await compare(page, oracle, on);
  await native(oracle, off);
  await advance(page, off.id);
  await Promise.all([phase(page, off, "leave-active"), phase(oracle, off, "leave-active")]);
  await seek(page, 10);
  await seek(oracle, 10);
  await compare(page, oracle, off);
  await native(oracle, on);
  await advance(page, on.id);
  await stablePair(page, oracle, on);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button public destroy cancels a delayed loading and repeated mount has one owner", async ({
  page,
}) => {
  const delayed = profile("delay-long"),
    errors = await open(page, delayed);
  await page.evaluate(async () => {
    const root = document.getElementById("loading81-button"),
      script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!root || !script) throw Error("missing loading root/runtime");
    const runtime = (await import(script.src)) as {
      destroy: (root: ParentNode) => void;
      mount: (root: ParentNode) => Promise<void>;
    };
    runtime.destroy(root);
    (globalThis as unknown as { button81Runtime: typeof runtime }).button81Runtime = runtime;
  });
  await frames(page, 80);
  await expect(page.locator(iconSelector(delayed))).toHaveCount(0);
  await page.evaluate(async () => {
    const root = document.getElementById("loading81-button");
    if (!root) throw Error("missing preserved Button DOM");
    const runtime = (
      globalThis as unknown as { button81Runtime: { mount: (root: ParentNode) => Promise<void> } }
    ).button81Runtime;
    await runtime.mount(root);
    await runtime.mount(root);
  });
  await business(page, delayed, true);
  await expect(page.locator(iconSelector(delayed))).toHaveCount(1);
  await expect(page.locator('[data-antgo-part~="button-loading-icon"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("Button refreshing the same pending declaration does not restart its native deadline", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    delayed = profile("delay-long");
  const errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await frames(oracle);
  // Both pages share this context clock. HTTP and browser scheduling must
  // not count against the remaining delay while refreshing the Region.
  const epoch = new Date("2026-10-28T00:00:00Z");
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000));
  const checkBoth = async (active: boolean) => {
    for (const side of [page, oracle]) await business(side, delayed, active);
  };
  expect(delayed.delay).toBe(1200);
  await native(oracle, delayed);
  await advance(page, delayed.id);
  await checkBoth(false);
  await page.clock.runFor(700);
  await native(oracle, delayed);
  await advance(page, delayed.id);
  await checkBoth(false);
  await page.clock.runFor(499);
  await checkBoth(false);
  await page.clock.runFor(1);
  await checkBoth(true);
  await page.clock.resume();
  await stablePair(page, oracle, delayed);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button real HTTP failed mount restores the active root and loading transitions before retry", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on"),
    regular = profile("regular-on");
  const errors = await open(page, off),
    oracle = await context.newPage();
  await native(oracle, off, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await seek(page, 50);
  await seek(oracle, 50);
  await compare(page, oracle, on);
  const revision = await page.locator("#loading81-region").getAttribute("data-antgo-revision");
  const owned = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]")]
        .filter((node) => node.dataset.antgoComponentStyle?.startsWith("loading81-button"))
        .map((node) => ({
          id: node.id,
          owner: node.dataset.antgoComponentStyle,
          nonce: node.nonce,
          ready: node.sheet !== null,
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    );
  const beforeOwners = await owned();
  await page.evaluate(() => {
    const state = globalThis as unknown as {
      loading81Old: HTMLElement | null;
      loading81Injected: number;
    };
    state.loading81Old = document.getElementById("loading81-button");
    state.loading81Injected = 0;
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLElement &&
        this.id === "loading81-button" &&
        args[0] === "antgo:button-refresh" &&
        state.loading81Injected === 0
      ) {
        state.loading81Injected++;
        EventTarget.prototype.addEventListener = original;
        throw Error("loading81 injected new Button mount failure");
      }
      return original.apply(this, args);
    };
  });
  const response = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.includes("button-loading") &&
      new URL(response.url()).pathname.endsWith(`/${regular.id}`),
  );
  await page.locator(`#loading81-to-${regular.id}`).click();
  expect((await response).status()).toBe(200);
  await expect
    .poll(() => errors.join(" "))
    .toContain("loading81 injected new Button mount failure");
  await expect(page.locator("#loading81-region")).toHaveAttribute(
    "data-antgo-revision",
    revision ?? "",
  );
  expect(
    await page.evaluate(() => {
      const state = globalThis as unknown as {
        loading81Old: HTMLElement;
        loading81Injected: number;
      };
      return {
        sameRoot: document.getElementById("loading81-button") === state.loading81Old,
        injected: state.loading81Injected,
      };
    }),
  ).toEqual({ sameRoot: true, injected: 1 });
  await phase(page, on, "enter-active");
  await seek(page, 50);
  await seek(oracle, 50);
  await compare(page, oracle, on);
  expect(await owned()).toEqual(beforeOwners);
  await native(oracle, regular);
  await advance(page, regular.id);
  await stablePair(page, oracle, regular);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("loading81 injected new Button mount failure");
  await oracle.close();
});

test("Button stable MotionProvider retains in-flight native CSS when motion token changes", async ({
  page,
  context,
}) => {
  const disabledMotion = profile("motion-false-off"),
    off = profile("off"),
    on = profile("on"),
    activeDisabledMotion = profile("motion-false-on");
  const errors = await open(page, disabledMotion),
    oracle = await context.newPage();
  await native(oracle, disabledMotion, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await oracle.evaluate(() => {
    (globalThis as unknown as { loading81SameNative: Element | null }).loading81SameNative =
      document.getElementById("loading81-button");
  });
  await native(oracle, off);
  await advance(page, off.id);
  await stablePair(page, oracle, off);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await seek(page, 50);
  await seek(oracle, 50);
  await native(oracle, activeDisabledMotion);
  await advance(page, activeDisabledMotion.id);
  expect(
    await oracle.evaluate(
      () =>
        document.getElementById("loading81-button") ===
        (globalThis as unknown as { loading81SameNative: Element }).loading81SameNative,
    ),
  ).toBe(true);
  await Promise.all([
    phase(page, activeDisabledMotion, "enter-active"),
    phase(oracle, activeDisabledMotion, "enter-active"),
  ]);
  await seek(page, 100);
  await seek(oracle, 100);
  await compare(page, oracle, activeDisabledMotion);
  await finishFinite(page);
  await finishFinite(oracle);
  await compare(page, oracle, activeDisabledMotion);
  await native(oracle, on);
  await advance(page, on.id);
  await stablePair(page, oracle, on);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button motion false does not invent an end for a same-instance active transition with no events", async ({
  page,
  context,
}) => {
  const prime = profile("motion-false-off"),
    off = profile("off"),
    on = profile("no-transition-on"),
    noMotion = profile("motion-false-on"),
    noEventsOff = profile("no-transition-off");
  const errors = await open(page, prime),
    oracle = await context.newPage();
  await native(oracle, prime, true);
  await frames(oracle);
  await native(oracle, off);
  await advance(page, off.id);
  await stablePair(page, oracle, off);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await native(oracle, noMotion);
  await advance(page, noMotion.id);
  await frames(page, 45);
  await frames(oracle, 2);
  await Promise.all([
    phase(page, noMotion, "enter-active"),
    phase(oracle, noMotion, "enter-active"),
  ]);
  await compare(page, oracle, noMotion);
  await native(oracle, on);
  await advance(page, on.id);
  await frames(page, 45);
  await frames(oracle, 2);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await compare(page, oracle, on);
  await native(oracle, noEventsOff);
  await advance(page, noEventsOff.id);
  await Promise.all([
    phase(page, noEventsOff, "leave-active"),
    phase(oracle, noEventsOff, "leave-active"),
  ]);
  await emit(page, noEventsOff, "transitionend");
  await emit(oracle, noEventsOff, "transitionend");
  await Promise.all([finishFinite(page), finishFinite(oracle)]);
  await compare(page, oracle, noEventsOff);
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button reduced motion preserves native child transition and independent spinner rotation", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const off = profile("off"),
    on = profile("on"),
    errors = await open(page, off),
    oracle = await context.newPage();
  await oracle.emulateMedia({ reducedMotion: "reduce" });
  await native(oracle, off, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await seek(page, 50);
  await seek(oracle, 50);
  await compare(page, oracle, on);
  await finishFinite(page);
  await finishFinite(oracle);
  await compare(page, oracle, on);
  await expect(page.locator("#loading81-button")).toHaveCSS("transition-property", "none");
  await expect(page.locator(iconSelector(on))).toHaveCSS("transition-duration", "0.3s, 0.3s, 0.3s");
  for (const target of [page, oracle]) {
    const before = await target.evaluate(() => {
      (globalThis as unknown as { loading81SpinTime: number }).loading81SpinTime = -1;
      const root = document.getElementById("loading81-button");
      if (!root) throw Error("missing rotation root");
      const animations = root
        .getAnimations({ subtree: true })
        .filter((animation) => animation.effect?.getTiming().iterations === Infinity);
      if (animations.length !== 1)
        throw Error(`expected one independent spinner animation, got${animations.length}`);
      const animation = animations[0];
      if (
        !animation ||
        !(animation.effect instanceof KeyframeEffect) ||
        !(animation.effect.target instanceof Element)
      )
        throw Error("missing spinner effect");
      animation.play();
      return getComputedStyle(animation.effect.target).transform;
    });
    await frames(target, 8);
    const after = await target.evaluate(() => {
      const animation = document
        .getElementById("loading81-button")
        ?.getAnimations({ subtree: true })
        .find((animation) => animation.effect?.getTiming().iterations === Infinity);
      if (
        !(animation?.effect instanceof KeyframeEffect) ||
        !(animation.effect.target instanceof Element)
      )
        throw Error("missing running spinner");
      return getComputedStyle(animation.effect.target).transform;
    });
    expect(after).not.toBe(before);
  }
  expect(errors).toEqual([]);
  await oracle.close();
});

test("Button and anchor host replacement remounts the loading child as appear without replaying old root opacity", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on"),
    anchor = profile("anchor-on");
  const errors = await open(page, off),
    oracle = await context.newPage();
  const nativeErrors = health(oracle);
  await native(oracle, off, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await compareTransitions(page, oracle, on, 0.4);
  for (const next of [anchor, on]) {
    await native(oracle, next);
    await advance(page, next.id);
    await business(page, next, true);
    await business(oracle, next, true);
    await Promise.all([phase(page, next, "appear-active"), phase(oracle, next, "appear-active")]);
    expect(await page.locator("#loading81-button").evaluate((node) => node.tagName)).toBe(
      next.anchor ? "A" : "BUTTON",
    );
    const nativeTransitions = await transitionState(oracle, next);
    expect(nativeTransitions.some((animation) => animation.target === "root")).toBe(false);
    expect(
      (await transitionState(page, next)).some((animation) => animation.target === "root"),
    ).toBe(false);
    await compareTransitions(page, oracle, next, 0.45);
    expect((await snapshot(oracle, next)).root?.css.opacity).toBe("0.65");
    await finishFinite(page);
    await finishFinite(oracle);
    await compare(page, oracle, next);
  }
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  await oracle.close();
});

test("Button repeated reversals after Region refresh preserve native root and wrapper reversal-adjusted state", async ({
  page,
  context,
}) => {
  const off = profile("off"),
    on = profile("on");
  const errors = await open(page, off),
    oracle = await context.newPage();
  const nativeErrors = health(oracle);
  await native(oracle, off, true);
  await Promise.all([controlFinite(page), controlFinite(oracle)]);
  await frames(oracle);
  await native(oracle, on);
  await advance(page, on.id);
  await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
  await compareTransitions(page, oracle, on, 0.6);
  for (let round = 0; round < 2; round++) {
    await native(oracle, off);
    await advance(page, off.id);
    await Promise.all([phase(page, off, "leave-active"), phase(oracle, off, "leave-active")]);
    await compareTransitions(page, oracle, off, 0.4);
    const shortened = (await transitionState(oracle, off)).find(
      (animation) => animation.target === "root" && animation.properties.includes("opacity"),
    );
    if (!shortened || typeof shortened.timing.duration !== "number")
      throw Error(`missing shortened native root transition in round${round}`);
    expect(shortened.timing.duration).toBeGreaterThan(0);
    expect(shortened.timing.duration).toBeLessThan(200);
    const beforeRefresh = await transitionState(oracle, off);
    // Native keeps the exact same Button instance. Go's real HTTP replacement
    // must preserve more than getKeyframes()+the already-shortened duration.
    await native(oracle, off);
    await advance(page, off.id);
    await Promise.all([phase(page, off, "leave-active"), phase(oracle, off, "leave-active")]);
    await compareTransitions(page, oracle, off, 0.4);
    expect(await transitionState(oracle, off)).toEqual(beforeRefresh);
    await native(oracle, on);
    await advance(page, on.id);
    await Promise.all([phase(page, on, "enter-active"), phase(oracle, on, "enter-active")]);
    await compareTransitions(page, oracle, on, 0.55);
  }
  await finishFinite(page);
  await finishFinite(oracle);
  await compare(page, oracle, on);
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  await oracle.close();
});

for (const mode of ["initial-delay", "update-on", "update-delay"]) {
  test(`Button semantic return starts a second real transition generation: ${mode}`, async ({
    page,
    context,
  }) => {
    const off = profile("semantic-off"),
      on = profile(mode === "update-on" ? "semantic-on" : "semantic-delay");
    // The first delay starts during hydration. The root opacity transition
    // can already have finished by the time the second page is created.
    if (mode === "initial-delay") await controlFinite(page, true);
    const errors = await open(page, mode === "initial-delay" ? on : off),
      oracle = await context.newPage();
    const nativeErrors = health(oracle);
    if (mode !== "initial-delay") await controlFinite(page);
    await native(oracle, mode === "initial-delay" ? on : off, true);
    await controlFinite(oracle);
    if (mode !== "initial-delay") {
      await Promise.all([frames(page), frames(oracle)]);
      await native(oracle, on);
      await advance(page, on.id);
    }
    await Promise.all([
      business(page, on, true),
      business(oracle, on, true),
      phase(page, on, "enter-active"),
      phase(oracle, on, "enter-active"),
    ]);
    await compareTransitions(page, oracle, on, 0.5);
    for (const target of [page, oracle]) {
      await target.evaluate(() => {
        const root = document.getElementById("loading81-button");
        const state = globalThis as unknown as { loading81SemanticIcon: Element | null };
        state.loading81SemanticIcon = root?.querySelector(":scope > .ant-btn-icon") ?? null;
        if (!root || !state.loading81SemanticIcon) throw Error("missing semantic motion icon");
        // Complete only the current generation: the assertions below require the
        // newly created semantic return and must not let terminal drain hide it.
        for (const animation of root.getAnimations({ subtree: true })) {
          if (animation.effect && Number.isFinite(animation.effect.getComputedTiming().endTime))
            animation.finish();
        }
      });
    }
    await Promise.all([frames(page), frames(oracle)]);
    const returnWidths: string[] = [];
    for (const target of [page, oracle]) {
      expect(
        await target.evaluate(() => {
          const state = globalThis as unknown as { loading81SemanticIcon: Element | null };
          return (
            state.loading81SemanticIcon !== null &&
            state.loading81SemanticIcon ===
              document.querySelector("#loading81-button > .ant-btn-icon")
          );
        }),
      ).toBe(true);
      const transitions = (await transitionState(target, on)).filter(
        (animation) => animation.target === "icon",
      );
      const opacity = transitions.find((animation) => animation.properties.includes("opacity")),
        width = transitions.find((animation) => animation.properties.includes("width"));
      if (!opacity || !width) throw Error("missing real second-generation semantic return");
      expect(opacity.timing.duration).toBe(300);
      expect(width.timing.duration).toBe(300);
      expect(opacity.keyframes[0]?.opacity).toBe("1");
      expect(opacity.keyframes.at(-1)?.opacity).toBe("0.4");
      expect(width.keyframes[0]?.width).toBe("14px");
      const endWidth = width.keyframes.at(-1)?.width;
      if (typeof endWidth !== "string") throw Error("missing semantic return width target");
      expect(endWidth).not.toBe("14px");
      returnWidths.push(endWidth);
    }
    await compareTransitions(page, oracle, on, 0.5);
    // Compare the animation target with the native declaration, rather than
    // layout's computed width (Firefox quantizes that value to its app units).
    const nativeDeclaredWidth = await oracle
      .locator(iconSelector(on))
      .evaluate((node) => (node as HTMLElement).style.width);
    expect(nativeDeclaredWidth).not.toBe("");
    expect(returnWidths).toEqual([nativeDeclaredWidth, nativeDeclaredWidth]);
    await Promise.all([finishFinite(page), finishFinite(oracle)]);
    await compare(page, oracle, on);
    const terminal = await snapshot(oracle, on);
    expect(terminal.icon?.css.opacity).toBe("0.4");
    expect(errors).toEqual([]);
    expect(nativeErrors).toEqual([]);
    await oracle.close();
  });
}

test("Button preserves nested Checkbox box models in its content and icon slots", async ({
  page,
}) => {
  const errors = health(page);
  await page.goto("/components/checkbox?csp=strict&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const result = await page.evaluate(() => {
    const checkbox = document
      .getElementById("group-skip")
      ?.closest('[data-antgo-component="checkbox"]');
    const button = document.getElementById("groups-default");
    const content = button?.querySelector('[data-antgo-part="button-content"]');
    if (!checkbox || !button || !content) throw Error("missing real composition controls");
    const view = () =>
      [checkbox, ...checkbox.querySelectorAll("[data-antgo-part]")].map((node) => {
        const style = getComputedStyle(node);
        return {
          part: node.getAttribute("data-antgo-part") ?? "root",
          box: style.boxSizing,
          before: getComputedStyle(node, "::before").boxSizing,
          after: getComputedStyle(node, "::after").boxSizing,
          width: style.width,
          height: style.height,
        };
      });
    const before = view();
    content.append(checkbox);
    const inContent = view();
    const icon = document.createElement("span");
    icon.className = "ant-btn-icon";
    button.prepend(icon);
    icon.append(checkbox);
    return { before, inContent, inIcon: view(), contentBox: getComputedStyle(content).boxSizing };
  });
  expect(result.before.find((part) => part.part === "checkbox-box")?.box).toBe("border-box");
  expect(result.inContent).toEqual(result.before);
  expect(result.inIcon).toEqual(result.before);
  expect(result.contentBox).toBe("content-box");
  expect(errors).toEqual([]);
});

test("Button delayed local mount failure restores the original root opacity curve", async ({
  page,
}) => {
  const p = profile("delay-long");
  const errors = await open(page, p);
  await page.evaluate(async () => {
    const root = document.getElementById("loading81-button");
    if (!root) throw Error("missing delayed Button");
    const style = document.createElement("style");
    style.nonce = document.getElementById("antgo-config")?.nonce ?? "";
    const rule =
      "#loading81-button{transition:opacity 10000ms linear!important;opacity:1!important}#loading81-button.ant-btn-loading{opacity:.7!important}";
    style.textContent = rule;
    document.head.append(style);
    getComputedStyle(root).opacity;
    style.textContent = rule.replace("opacity:1!important", "opacity:.8!important");
    getComputedStyle(root).opacity;
    const animation = root
      .getAnimations()
      .find(
        (candidate) =>
          candidate instanceof CSSTransition && candidate.transitionProperty === "opacity",
      );
    if (!animation) throw Error("missing pre-existing root transition");
    animation.pause();
    await animation.ready;
    animation.currentTime = 5000;
  });
  const before = await transitionState(page, p);
  expect(before).toHaveLength(1);
  expect(before[0]?.keyframes.map((frame) => frame.opacity)).toEqual(["1", "0.8"]);
  await page.evaluate(() => {
    const original = Element.prototype.querySelectorAll;
    Element.prototype.querySelectorAll = function (this: Element, selectors: string) {
      const root = document.getElementById("loading81-button");
      if (
        this instanceof HTMLElement &&
        this.dataset.antgoBtnIconKind === "default" &&
        selectors === "[data-antgo-component]" &&
        root?.classList.contains("ant-btn-loading")
      ) {
        Element.prototype.querySelectorAll = original;
        throw Error("loading81 injected delayed local mount failure");
      }
      return original.call(this, selectors);
    } as typeof Element.prototype.querySelectorAll;
  });
  await expect
    .poll(() => errors.join(" "))
    .toContain("loading81 injected delayed local mount failure");
  await business(page, p, false);
  await expect(page.locator(iconSelector(p))).toHaveCount(0);
  expect(await transitionState(page, p)).toEqual(before);
  expect(errors).toHaveLength(1);
});

test("Button preserved loading reads motion only after its new Region theme scope is admitted", async ({
  page,
  context,
}) => {
  const initial = profile("motion-false-off"),
    off = profile("off"),
    on = profile("on"),
    moved = profile("new-scope-motion-false-delay");
  const errors = await open(page, initial),
    oracle = await context.newPage();
  const nativeErrors = health(oracle);
  await native(oracle, initial, true);
  await frames(oracle);
  await oracle.evaluate(() => {
    (globalThis as unknown as { loading81ScopeNative: Element | null }).loading81ScopeNative =
      document.getElementById("loading81-button");
  });
  await native(oracle, off);
  await advance(page, off.id);
  await stablePair(page, oracle, off);
  await native(oracle, on);
  await advance(page, on.id);
  await stablePair(page, oracle, on);
  const stateKey = await page.locator("#loading81-button").getAttribute("data-antgo-state-key");
  expect(stateKey).toBeTruthy();
  await native(oracle, moved);
  await advance(page, moved.id);
  // A fresh instance would restart the positive delay with hidden loading.
  // Read immediately after revision commit, rather than polling until it shows.
  expect(
    await page.locator("#loading81-button").getAttribute("data-antgo-btn-loading-visible"),
  ).toBe("true");
  await expect(page.locator("#loading81-button")).toHaveAttribute(
    "data-antgo-theme",
    "loading81-new-scope",
  );
  expect(await page.locator("#loading81-button").getAttribute("data-antgo-state-key")).toBe(
    stateKey,
  );
  await stablePair(page, oracle, moved);
  await native(oracle, initial);
  await advance(page, initial.id);
  // The newly admitted scope's false motion policy removes the glyph directly.
  expect(await page.locator(iconSelector(initial)).count()).toBe(0);
  await stablePair(page, oracle, initial);
  expect(
    await oracle.evaluate(
      () =>
        document.getElementById("loading81-button") ===
        (globalThis as unknown as { loading81ScopeNative: Element }).loading81ScopeNative,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  expect(nativeErrors).toEqual([]);
  await oracle.close();
});
