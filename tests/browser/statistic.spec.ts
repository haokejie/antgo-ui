import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

const base = Date.UTC(2026, 10, 6, 8, 40);
type Profile = "values" | "timers";
const valueIDs = [
  "statistic-values-number",
  "statistic-values-group",
  "statistic-values-loading",
  "statistic-values-custom",
];
type Entry = { kind: string; data: unknown };
type AuditWindow = Window & {
  statisticAudit: { errors: string[]; csp: string[] };
  statisticOracle: {
    events: Entry[];
    mount(profile: Profile, css: Record<string, string>): void;
    stop(): void;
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
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {Statistic,ConfigProvider} from 'antd';
const h=React.createElement,events=[];let root;
const provider={theme:{hashed:false,cssVar:{prefix:'ant',key:'statistic-audit'}},statistic:{classNames:{value:'provider-value'},styles:{title:{color:'rgb(13, 92, 62)'}}}};
function values(){return h('div',{style:{display:'flex',flexDirection:'column',gap:'24px',width:'720px',maxWidth:'100%'}},
h(Statistic,{'data-testid':'statistic-values-number',value:-112893.12345,precision:2,title:0,prefix:0,suffix:0,valueStyle:{color:'red'},styles:{content:{color:'rgb(114, 46, 209)'}}}),
h(Statistic,{'data-testid':'statistic-values-group',value:'0001234.500',title:'Grouped',groupSeparator:'__',decimalSeparator:':',prefix:'¥',suffix:' items'}),
h(Statistic,{'data-testid':'statistic-values-loading',value:128,title:'Loading',loading:true}),
h(Statistic,{'data-testid':'statistic-values-custom',value:42,title:'Custom',formatter:value=>'formatted '+value,valueRender:node=>h('b',{className:'custom-value'},node)}));}
function timers(){return h(React.Fragment,null,...['down','up','undefined','invalid'].map(kind=>h(Statistic.Timer,{key:kind,'data-testid':'statistic-timers-'+kind,type:kind==='up'?'countup':'countdown',value:kind==='down'?${base + 64}:kind==='up'?${base - 90061}:kind==='invalid'?'invalid':undefined,format:'HH:mm:ss:SSS',onChange:value=>events.push({kind:kind+'/change',data:Number.isNaN(value)?{kind:'number',number:'NaN'}:value}),onFinish:()=>events.push({kind:kind+'/finish',data:{}})})));}
globalThis.statisticOracle={events,mount(profile,css){Object.assign(document.getElementById('holder').style,css);root=createRoot(document.getElementById('holder'));flushSync(()=>root.render(h(ConfigProvider,provider,profile==='values'?values():timers())));},stop(){flushSync(()=>root.unmount());}};
`,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => {
    const file = result.outputFiles[0];
    if (!file) throw Error("missing Statistic oracle");
    return file.text;
  });
  return bundle;
}

async function open(page: Page, profile: Profile) {
  const errors: string[] = [],
    entries: Entry[] = [],
    pending = new Set<string>(),
    statuses: number[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  const isEvent = (url: string) => new URL(url).pathname.startsWith("/events/statistic/timers/");
  page.on("request", (request) => {
    if (request.method() === "POST" && isEvent(request.url())) {
      const body = request.postDataJSON();
      entries.push({
        kind: new URL(request.url()).pathname.slice("/events/statistic/timers/".length),
        data: body.data,
      });
      pending.add(body.request);
    }
  });
  // Destroying the warm-up Region cancels its in-flight timer callbacks.
  // Only cancellations during that boundary can leave the pending set.
  let destroying = false;
  page.on("requestfailed", (request) => {
    if (request.method() !== "POST" || !isEvent(request.url())) return;
    const failure = request.failure()?.errorText;
    if (!destroying || (failure !== "net::ERR_ABORTED" && failure !== "NS_BINDING_ABORTED"))
      errors.push(`Unexpected timer callback failure: ${failure}`);
    pending.delete(request.postDataJSON().request);
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && isEvent(request.url()))
      pending.delete(request.postDataJSON().request);
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && isEvent(response.url()))
      statuses.push(response.status());
  });
  await page.addInitScript(() => {
    const audit = { errors: [] as string[], csp: [] as string[] };
    (window as unknown as AuditWindow).statisticAudit = audit;
    document.addEventListener("antgo:error", (event) =>
      audit.errors.push(String((event as CustomEvent).detail)),
    );
    document.addEventListener("securitypolicyviolation", (event) =>
      audit.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    `/components/statistic?audit=statistic&profile=${profile}&csp=strict`,
  );
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return {
    errors,
    entries,
    pending,
    statuses,
    setDestroying: (value: boolean) => {
      destroying = value;
    },
  };
}

async function native(page: Page, profile: Profile) {
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  const css = await page
    .getByTestId(`statistic-${profile}-${profile === "values" ? "number" : "down"}`)
    .evaluate((node) => {
      const style = getComputedStyle(node.parentElement ?? node);
      return Object.fromEntries(
        [
          "font-family",
          "font-size",
          "font-weight",
          "line-height",
          "color",
          "direction",
          "letter-spacing",
        ].map((name) => [name, style.getPropertyValue(name)]),
      );
    });
  await oracle.evaluate(
    ({ profile, css }) => (window as unknown as AuditWindow).statisticOracle.mount(profile, css),
    { profile, css },
  );
  return oracle;
}

async function inspect(page: Page) {
  const roots = page.locator(valueIDs.map((id) => `[data-testid="${id}"]`).join(","));
  await expect(roots).toHaveCount(valueIDs.length);
  return roots.evaluateAll((nodes) =>
    nodes.map((root) => {
      const outline = (node: Element): unknown => {
        const children: unknown[] = [];
        let adjacentText = false;
        for (const child of node.childNodes) {
          if (child instanceof Text) {
            const text = child.textContent ?? "";
            if (adjacentText) children[children.length - 1] = String(children.at(-1)) + text;
            else children.push(text);
            adjacentText = true;
          } else {
            children.push(child instanceof Element ? outline(child) : child.textContent);
            adjacentText = false;
          }
        }
        return {
          tag: node.tagName,
          classes: [...node.classList]
            .filter(
              (name) =>
                !name.endsWith("-css-var") &&
                (name.startsWith("ant-statistic") ||
                  name.startsWith("ant-skeleton") ||
                  name === "provider-value" ||
                  name === "custom-value"),
            )
            .sort(),
          // SSR parsing joins adjacent text; React CSR may split the same characters.
          children,
        };
      };
      const styles = Object.fromEntries(
        [
          ["", ["box-sizing", "font-family", "font-size", "line-height", "color"]],
          ["-header", ["padding-bottom"]],
          ["-title", ["font-size", "color"]],
          ["-content", ["font-family", "font-size", "color"]],
          ["-content-value", ["display", "direction"]],
          ["-content-prefix", ["display", "margin-inline-end"]],
          ["-content-suffix", ["display", "margin-inline-start"]],
        ].map(([suffix, names]) => {
          const node = suffix === "" ? root : root.querySelector(`.ant-statistic${suffix}`);
          return [
            suffix,
            node
              ? Object.fromEntries(
                  (names as string[]).map((name) => [
                    name,
                    getComputedStyle(node).getPropertyValue(name),
                  ]),
                )
              : null,
          ];
        }),
      );
      return { id: (root as HTMLElement).dataset.testid, outline: outline(root), styles };
    }),
  );
}

async function healthy(page: Page, errors: string[]) {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as AuditWindow).statisticAudit)).toEqual({
    errors: [],
    csp: [],
  });
  expect(await page.locator("[style]").count()).toBe(0);
}

test("Statistic @smoke values, zero slots, loading and semantic styles match native", async ({
  page,
}) => {
  const { errors } = await open(page, "values"),
    oracle = await native(page, "values");
  expect(await inspect(page)).toEqual(await inspect(oracle));
  await expect(
    page.getByTestId("statistic-values-number").locator(".ant-statistic-content-value"),
  ).toHaveText("-112,893.12");
  await expect(
    page.getByTestId("statistic-values-loading").locator(".ant-statistic-content"),
  ).toHaveCount(0);
  await expect(page.getByTestId("statistic-values-loading").locator(".ant-skeleton")).toHaveCount(
    1,
  );
  await healthy(page, errors);
});

test("Statistic timer clock, raw differences, finish order and Region cleanup match native", async ({
  page,
}) => {
  const sent = await open(page, "timers");
  sent.setDestroying(true);
  // Start a fresh public lifecycle under a deterministic clock, after assets
  // are ready. Bootstrap/network duration does not become timer input.
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      tree = document.getElementById("statistic-timers-region");
    if (!script || !tree) throw Error("missing Statistic runtime/Region");
    await (await import(script.src)).destroy(tree);
  });
  await expect.poll(() => sent.pending.size).toBe(0);
  sent.setDestroying(false);
  sent.entries.length = 0;
  sent.statuses.length = 0;
  const oracle = await page.context().newPage();
  await oracle.setContent(
    '<!doctype html><html><head></head><body><div id="holder"></div></body></html>',
  );
  await oracle.addScriptTag({ content: await nativeBundle() });
  // Page.clock belongs to the shared context, so install and advance it only once.
  await page.clock.install({ time: base - 1000 });
  await page.clock.pauseAt(base);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      tree = document.getElementById("statistic-timers-region");
    if (!script || !tree) throw Error("missing Statistic runtime/Region");
    await (await import(script.src)).mount(tree);
  });
  await oracle.evaluate(() =>
    (window as unknown as AuditWindow).statisticOracle.mount("timers", {}),
  );
  await page.clock.runFor(80);
  await expect.poll(() => sent.pending.size).toBe(0);
  const nativeEvents = await oracle.evaluate(
    () => (window as unknown as AuditWindow).statisticOracle.events,
  );
  expect(sent.entries).toEqual(nativeEvents);
  expect(sent.statuses).toEqual(sent.entries.map(() => 200));
  expect(sent.entries.filter((event) => event.kind === "down/finish")).toHaveLength(1);
  expect(sent.entries.some((event) => event.kind === "up/finish")).toBe(false);
  const differences = sent.entries
    .filter((event) => event.kind === "down/change")
    .map((event) => event.data as number);
  expect(differences[0]).toBeGreaterThan(0);
  expect(differences.at(-1)).toBeLessThan(0);
  for (const kind of ["down", "up", "undefined", "invalid"]) {
    expect(
      await page
        .getByTestId(`statistic-timers-${kind}`)
        .locator(".ant-statistic-content-value")
        .textContent(),
    ).toBe(
      await oracle
        .getByTestId(`statistic-timers-${kind}`)
        .locator(".ant-statistic-content-value")
        .textContent(),
    );
  }
  // A suspended tab resumes on the current wall clock. Skipping the missed
  // intervals must not replay a day of notifications or finish twice.
  const background = await page.context().newPage();
  await background.bringToFront();
  const previous = sent.entries.length;
  await page.clock.fastForward(86401000);
  await page.bringToFront();
  await background.close();
  await expect.poll(() => sent.pending.size).toBe(0);
  const resumed = await oracle.evaluate(
    () => (window as unknown as AuditWindow).statisticOracle.events,
  );
  expect(sent.entries).toEqual(resumed);
  const updates = sent.entries.slice(previous);
  expect(updates.filter((e) => e.kind === "up/change")).toHaveLength(1);
  expect(updates.find((e) => e.kind === "up/change")?.data).toBeGreaterThan(86400000);
  expect(sent.entries.filter((e) => e.kind === "down/finish")).toHaveLength(1);
  for (const kind of ["up", "down"]) {
    const timer = (side: Page) =>
      side.getByTestId(`statistic-timers-${kind}`).locator(".ant-statistic-content-value");
    expect(await timer(page).textContent()).toBe(await timer(oracle).textContent());
  }
  const response = page.waitForResponse("**/actions/statistic/timers/remove");
  await page.locator("#statistic-timers-remove").dispatchEvent("click");
  expect((await response).status()).toBe(200);
  await expect(page.locator("#statistic-timers-region")).toHaveText("Timers removed");
  await oracle.evaluate(() => (window as unknown as AuditWindow).statisticOracle.stop());
  const count = sent.entries.length;
  await page.clock.runFor(160);
  expect(sent.entries).toHaveLength(count);
  expect(sent.entries).toEqual(
    await oracle.evaluate(() => (window as unknown as AuditWindow).statisticOracle.events),
  );
  await healthy(page, sent.errors);
});
