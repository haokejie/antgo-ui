import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

const item = (page: Page, id: string) => page.locator(`[data-antgo-form-item]:has(#${id})`);
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}

test("Form triggers inherit, rule subsets filter, and an empty set preserves submit errors until revalidation", async ({
  page,
}) => {
  await open(page);
  await page.locator("#timing-inherited").fill("x");
  await page.locator("#timing-inherited").fill("");
  await expect(item(page, "timing-inherited").getByRole("alert")).toBeHidden();
  await page.locator("#timing-filtered").focus();
  await expect(item(page, "timing-inherited").getByRole("alert")).toHaveText("继承字段必填");
  await page.locator("#timing-filtered").fill("UPPER");
  await expect(item(page, "timing-filtered").getByRole("alert")).toHaveText("输入时仅允许小写");
  await page.locator("#timing-quiet").focus();
  await expect(item(page, "timing-filtered").getByRole("alert")).toBeHidden();
  await page.locator("#timing-filtered").fill("");
  await page.locator("#timing-quiet").focus();
  await expect(item(page, "timing-filtered").getByRole("alert")).toHaveText("失焦必填");
  await page.locator("#timing-quiet").fill("x");
  await page.locator("#timing-quiet").fill("");
  await expect(item(page, "timing-quiet").getByRole("alert")).toBeHidden();
  await page.locator("#timing-submit").click();
  await expect(item(page, "timing-quiet").getByRole("alert")).toHaveText("只在提交时校验");
  await page.locator("#timing-quiet").fill("valid");
  await expect(item(page, "timing-quiet").getByRole("alert")).toHaveText("只在提交时校验");
  await page.locator("#timing-submit").click();
  await expect(item(page, "timing-quiet").getByRole("alert")).toBeHidden();
});

test("debounce sends only the latest field, reset cancels the timer and submit skips waiting", async ({
  page,
}) => {
  await open(page);
  const start = new Date("2026-10-30T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  const values: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/form-timing-slow")) {
      const data = request.postDataJSON().data;
      if (data.name[0] === "debounced") values.push(data.values.debounced);
    }
  });
  await page.locator("#timing-debounced").fill("old");
  await page.clock.runFor(100);
  await page.locator("#timing-debounced").fill("latest");
  await page.clock.runFor(199);
  expect(values).toEqual([]);
  await page.clock.runFor(1);
  await expect.poll(() => values).toEqual(["latest"]);
  await page.locator("#timing-debounced").fill("cancelled");
  await page.locator("#timing-reset").click();
  await page.clock.runFor(250);
  expect(values).toEqual(["latest"]);
  await page.locator("#timing-debounced").fill("submit-now");
  await page.locator("#timing-submit").click();
  await expect.poll(() => values).toEqual(["latest", "submit-now"]);
  await page.clock.runFor(250);
  expect(values).toEqual(["latest", "submit-now"]);
});

test("parallel first failure follows completion order including warningOnly, while serial stops at its first warning", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  const pending = new Set<Promise<void>>();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/actions/form-timing-slow", async (route) => {
    const wait = (async () => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    })();
    pending.add(wait);
    try {
      await wait;
    } finally {
      pending.delete(wait);
    }
  });
  await page.locator("#timing-parallel").fill("invalid");
  await expect(item(page, "timing-parallel").getByRole("alert")).toHaveText("快规则错误");
  await page.locator("#timing-warning").fill("invalid");
  await expect(item(page, "timing-warning").getByRole("alert")).toHaveText("快规则错误");
  await expect(item(page, "timing-warning")).toHaveAttribute("data-antgo-status", "warning");
  await expect(page.locator("#timing-warning")).not.toHaveAttribute("aria-invalid");
  await page.locator("#timing-serial").fill("A");
  await expect(item(page, "timing-serial").getByRole("alert")).toHaveText("第一条警告");
  release();
  await Promise.all([...pending]);
  await expect(item(page, "timing-parallel").getByRole("alert")).toHaveText("快规则错误");
  expect(errors).toEqual([]);
});

test("pinned rc-form confirms parallel warning selection and serial warning short circuit", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import {validateRules} from '@rc-component/form/es/utils/validateUtil.js';
 export async function probe(){
  const serial=await validateRules(['value'],'A',[{min:5,warningOnly:true,message:'first warning'},{pattern:'^[a-z]+$',warningOnly:true,message:'second warning'}],{},true).catch(result=>result);
  let release;const pending=new Promise(resolve=>{release=resolve});
  const parallel=await validateRules(['value'],'invalid',[{validator:()=>pending.then(()=>Promise.reject('slow error'))},{validator:()=>Promise.reject('fast warning'),warningOnly:true}],{},'parallel').catch(result=>result);
  release();return {serial:serial.map(item=>({messages:item.errors,warning:!!item.rule.warningOnly})),parallel:parallel.map(item=>({messages:item.errors,warning:!!item.rule.warningOnly}))};
 }
 `,
    },
    bundle: true,
    format: "esm",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("timing oracle bundle missing");
  await page.route("**/_timing-oracle.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const url = "/_timing-oracle.js";
    const module = await import(url);
    return module.probe();
  });
  expect(result).toEqual({
    serial: [{ messages: ["first warning"], warning: true }],
    parallel: [{ messages: ["fast warning"], warning: true }],
  });
});
