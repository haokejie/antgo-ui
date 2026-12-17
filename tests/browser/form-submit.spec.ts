import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function errors(page: Page) {
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(message.text());
  });
  return failures;
}
const item = (page: Page, id: string) => page.locator(`[data-antgo-form-item]:has(#submit-${id})`);
async function valid(page: Page, code = "available") {
  await page.locator("#submit-name").fill("valid-name-long");
  await page.locator("#submit-code").fill(code);
}
async function result(page: Page, kind: "failed" | "finish", id = "native") {
  const pending = page.waitForResponse(`**/actions/submit-result-${kind}`);
  await page.locator(`#submit-${id}`).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  return response.request().postDataJSON().data;
}
function gate() {
  let release: () => void = () => {
    throw Error("gate not initialized");
  };
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release: () => release() };
}
async function holdCheck(page: Page) {
  const held = gate();
  let requests = 0;
  await page.route("**/actions/submit-result-check", async (route) => {
    requests++;
    await held.wait;
    try {
      await route.continue();
    } catch (error) {
      if (!/closed|disposed|Invalid InterceptionId/i.test(String(error))) throw error;
    }
  });
  return { ...held, count: () => requests };
}

test("failed submit returns first message, errors and accompanying warnings to a typed Go endpoint", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  const failed = await result(page, "failed");
  expect(failed).toEqual({
    message: { kind: "string", scalar: "名称至少8个字符" },
    values: { name: "short", code: "taken", tip: "x", note: "保留备注" },
    errorFields: [
      { name: ["name"], errors: ["名称至少8个字符"], warnings: ["建议至少12个字符"] },
      { name: ["code"], errors: ["代码已存在"], warnings: [] },
    ],
    outOfDate: false,
  });
  await expect(page.locator("#submit-reply")).toHaveText(
    "提交未通过：名称至少8个字符（2 个错误字段，1 条伴随警告）",
  );
  await expect(page.locator("#submit-name")).toBeFocused();
  await expect(item(page, "tip")).toHaveAttribute("data-antgo-status", "warning");
  expect(failures).toEqual([]);
});

test("warning-only fields and manual errors do not block Ref submit or leak unregistered values", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await valid(page);
  await page.locator("#submit-mark").click();
  const finish = await result(page, "finish", "ref");
  expect(finish).toEqual({
    values: { name: "valid-name-long", code: "available", tip: "x", note: "保留备注" },
  });
  await expect(item(page, "note")).toContainText("无规则手工消息");
  await expect(item(page, "tip")).toContainText("提示建议三个字符");
  await expect(page.locator("#submit-reply")).toHaveText("提交通过：valid-name-long");
  expect(failures).toEqual([]);
});

test("in-flight submission reports its own settled errors rather than later manual metadata", async ({
  page,
}) => {
  const failures = errors(page),
    held = await holdCheck(page);
  try {
    await open(page);
    await page.locator("#submit-code").fill("available");
    await page.locator("#submit-native").click();
    await expect.poll(held.count).toBe(1);
    await expect(item(page, "name")).toContainText("名称至少8个字符");
    await page.locator("#submit-mark").click();
    await expect(item(page, "name")).toContainText("后来设置的名称错误");
    const pending = page.waitForResponse("**/actions/submit-result-failed");
    held.release();
    const response = await pending;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON().data.errorFields).toEqual([
      { name: ["name"], errors: ["名称至少8个字符"], warnings: ["建议至少12个字符"] },
    ]);
    expect(response.request().postDataJSON().data.message).toEqual({
      kind: "string",
      scalar: "名称至少8个字符",
    });
    expect(failures).toEqual([]);
  } finally {
    held.release();
  }
});

test("newer Ref submit reports the older attempt as obsolete and completes the new attempt once", async ({
  page,
}) => {
  const failures = errors(page),
    held = await holdCheck(page);
  const callbacks: { kind: string; data: unknown }[] = [];
  page.on("request", (request) => {
    const kind = request.url().match(/submit-result-(failed|finish)$/)?.[1];
    if (kind) callbacks.push({ kind, data: request.postDataJSON().data });
  });
  try {
    await open(page);
    await valid(page);
    await page.locator("#submit-native").click();
    await expect.poll(held.count).toBe(1);
    await page.locator("#submit-ref").click();
    await expect.poll(held.count).toBe(2);
    await expect.poll(() => callbacks.length).toBe(1);
    expect(callbacks[0]).toEqual({
      kind: "failed",
      data: {
        message: { kind: "undefined" },
        values: { name: "valid-name-long", code: "available", tip: "x", note: "保留备注" },
        errorFields: [],
        outOfDate: true,
      },
    });
    // Both callbacks replace the same Region. Let the failed reply commit so
    // the next request captures its current revision before validation resumes.
    await expect(page.locator("#submit-reply")).toHaveText("提交结果已过期，请重新提交");
    await expect(page.locator("#submit-reply")).toHaveAttribute("data-antgo-revision", "2");
    held.release();
    await expect(page.locator("#submit-reply")).toHaveText("提交通过：valid-name-long");
    expect(callbacks.map((result) => result.kind)).toEqual(["failed", "finish"]);
    expect(failures).toEqual([]);
  } finally {
    held.release();
  }
});

test("a later explicit check obsoletes submit without borrowing the new check's metadata", async ({
  page,
}) => {
  const failures = errors(page),
    held = await holdCheck(page);
  try {
    await open(page);
    await valid(page);
    await page.locator("#submit-native").click();
    await expect.poll(held.count).toBe(1);
    const pending = page.waitForResponse("**/actions/submit-result-failed");
    await page.locator("#submit-check").click();
    const response = await pending;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON().data).toMatchObject({
      message: { kind: "undefined" },
      errorFields: [],
      outOfDate: true,
    });
    held.release();
    await expect(item(page, "code")).toHaveAttribute("data-antgo-status", "success");
    expect(failures).toEqual([]);
  } finally {
    held.release();
  }
});

test("a value change obsoletes submit with the latest registered values and undefined message", async ({
  page,
}) => {
  const held = await holdCheck(page);
  try {
    await open(page);
    await valid(page);
    await page.locator("#submit-native").click();
    await expect.poll(held.count).toBe(1);
    const pending = page.waitForResponse("**/actions/submit-result-failed");
    await page.locator("#submit-code").fill("replacement");
    const response = await pending;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON().data).toEqual({
      message: { kind: "undefined" },
      values: { name: "valid-name-long", code: "replacement", tip: "x", note: "保留备注" },
      errorFields: [],
      outOfDate: true,
    });
    held.release();
  } finally {
    held.release();
  }
});

for (const action of ["reset", "destroy"])
  test(`${action} clears pending submission without delivering a stale callback`, async ({
    page,
  }) => {
    const held = await holdCheck(page);
    const callbacks: string[] = [];
    page.on("request", (request) => {
      if (/submit-result-(failed|finish)$/.test(request.url())) callbacks.push(request.url());
    });
    try {
      await open(page);
      await valid(page);
      await page.locator("#submit-native").click();
      await expect.poll(held.count).toBe(1);
      if (action === "reset") await page.locator("#submit-reset").click();
      else
        await page.locator("#submit-form").evaluate(async (root) => {
          const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
          if (!script) throw Error("missing runtime");
          const runtime = await import(script.src);
          runtime.destroy(root);
          await runtime.mount(root);
        });
      held.release();
      // A fresh successful round waits through the same route and proves old work settled.
      await valid(page);
      await result(page, "finish", "ref");
      expect(callbacks).toHaveLength(1);
      expect(callbacks[0]).toContain("submit-result-finish");
    } finally {
      held.release();
    }
  });

test("Go validation transport failure reports an error and never fabricates a business failure", async ({
  page,
}) => {
  const failures: string[] = [],
    callbacks: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(message.text());
  });
  page.on("request", (request) => {
    if (/submit-result-(failed|finish)$/.test(request.url())) callbacks.push(request.url());
  });
  await open(page);
  await valid(page);
  await page.route("**/actions/submit-result-check", (route) =>
    route.fulfill({ status: 503, body: "validator unavailable" }),
  );
  await page.locator("#submit-native").click();
  await expect.poll(() => failures.join(" ")).toContain("503");
  expect(callbacks).toEqual([]);
  await expect(item(page, "code")).not.toHaveAttribute("data-antgo-status", "validating");
  await expect(page.locator("#submit-reply")).toHaveText("尚未提交");
});

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} submission results in default, dark and compact under CSP`, async ({
    browser,
  }) => {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 };
    const context = await browser.newContext({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage(),
      failures = errors(page);
    await mkdir("/tmp/antgo-ui-qa/phase26", { recursive: true });
    try {
      await open(page);
      expect(await page.title()).toContain("Form");
      await expect(page.locator("#submit-panel")).toContainText("Go 异步代码校验");
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#submit-${theme}`).click();
        await expect
          .poll(() =>
            page
              .locator("#submit-panel")
              .evaluate((panel) => getComputedStyle(panel).backgroundColor),
          )
          .toBe(theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
        await result(page, "failed");
        await expect(page.locator("#submit-reply")).toHaveText(
          "提交未通过：名称至少8个字符（2 个错误字段，1 条伴随警告）",
        );
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        const height = await page
          .locator("#submit-panel")
          .evaluate((panel) => panel.getBoundingClientRect().height);
        await page.setViewportSize({ width: viewport.width, height: Math.ceil(height) + 180 });
        await page
          .locator("#submit-panel")
          .evaluate((panel) =>
            window.scrollTo(0, panel.getBoundingClientRect().top + scrollY - 90),
          );
        expect(
          await page
            .locator("#submit-panel")
            .evaluate((panel) => panel.getBoundingClientRect().top),
        ).toBeGreaterThanOrEqual(80);
        await page.locator("#submit-panel").screenshot({
          path: `/tmp/antgo-ui-qa/phase26/${mobile ? "touch" : "desktop"}-${theme}.png`,
          animations: "disabled",
        });
        await page.setViewportSize(viewport);
      }
      expect(failures).toEqual([]);
    } finally {
      await context.close();
    }
  });

test("pinned rc-form confirms failed warnings, first message, attempt snapshots and concurrent submit callbacks", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field} from '@rc-component/form';
 export async function probe(){let form, release, delayed=false;const callbacks=[];const root=createRoot(document.createElement('div'));const settle=()=>new Promise(r=>setTimeout(r,0));
 flushSync(()=>root.render(React.createElement(Form,{ref:f=>form=f,initialValues:{name:'short',code:'taken',tip:'x',note:'note',retained:'kept'},onFinish:values=>callbacks.push({kind:'finish',values}),onFinishFailed:info=>callbacks.push({kind:'failed',...info})},
 React.createElement(Field,{name:'name',rules:[{min:8,message:'name-error'},{min:12,warningOnly:true,message:'name-warning'}]},React.createElement('input')),
 React.createElement(Field,{name:'code',rules:[{validator:async(_,v)=>{if(delayed)await new Promise(r=>release=r);if(v==='taken')throw Error('code-error')}}]},React.createElement('input')),
 React.createElement(Field,{name:'tip',rules:[{min:3,warningOnly:true,message:'tip-warning'}]},React.createElement('input')),React.createElement(Field,{name:'note'},React.createElement('input')))));
 form.submit();await settle();await settle();const initial=callbacks.shift();
 flushSync(()=>form.setFieldsValue({name:'valid-name-long',code:'available'}));form.submit();await settle();await settle();const warningOnly=callbacks.shift();
 flushSync(()=>form.setFieldsValue({name:'short'}));delayed=true;form.submit();await settle();flushSync(()=>form.setFields([{name:'name',errors:['later-error'],warnings:['later-warning']} ]));release();await settle();await settle();const ownErrors=callbacks.shift();
 flushSync(()=>form.setFieldsValue({name:'valid-name-long'}));form.submit();await settle();const releaseOld=release;form.submit();await settle();const releaseNew=release;releaseOld();await settle();await settle();const obsolete=callbacks.shift();releaseNew();await settle();await settle();const latest=callbacks.shift();flushSync(()=>root.unmount());return {initial,warningOnly,ownErrors,obsolete,latest}}
 `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "submitOracle",
    platform: "browser",
  });
  const script = bundle.outputFiles[0];
  if (!script) throw Error("missing oracle");
  await page.goto("about:blank");
  await page.addScriptTag({ content: script.text });
  type OracleResult = {
    kind: "failed" | "finish";
    values: Record<string, unknown>;
    message?: string;
    errorFields?: { name: (string | number)[]; errors: string[]; warnings: string[] }[];
    outOfDate?: boolean;
  };
  const data = await page.evaluate(() =>
    (
      globalThis as unknown as {
        submitOracle: {
          probe: () => Promise<
            Record<"initial" | "warningOnly" | "ownErrors" | "obsolete" | "latest", OracleResult>
          >;
        };
      }
    ).submitOracle.probe(),
  );
  expect(data.initial).toMatchObject({
    kind: "failed",
    message: "name-error",
    errorFields: [
      { name: ["name"], errors: ["name-error"], warnings: ["name-warning"] },
      { name: ["code"], errors: ["code-error"], warnings: [] },
    ],
    outOfDate: false,
  });
  expect(data.initial.values).not.toHaveProperty("retained");
  expect(data.warningOnly.kind).toBe("finish");
  expect(data.ownErrors.errorFields).toEqual([
    { name: ["name"], errors: ["name-error"], warnings: ["name-warning"] },
  ]);
  expect(data.obsolete).toMatchObject({ kind: "failed", errorFields: [], outOfDate: true });
  expect(data.obsolete.message).toBeUndefined();
  expect(data.latest.kind).toBe("finish");
});
