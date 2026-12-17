import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
const choice = (page: Page, value: string) =>
  page.locator(`#array-choices input[value="${value}"]`);
const field = (page: Page, id = "array-choices") =>
  page.locator(`[data-antgo-form-item]:has(#${id})`);

test("array parent errors skip defaultField and Go validators receive distinct full numeric element paths", async ({
  page,
}) => {
  await open(page);
  const names: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/actions/array-rule-check"))
      names.push(request.postDataJSON().data.name);
  });
  await choice(page, "go-a").check();
  await expect(field(page).getByRole("alert")).toHaveText("至少选择两项");
  expect(names).toEqual([]);
  await choice(page, "bad").check();
  await expect(field(page).getByRole("alert")).toHaveText('拒绝 ["choices",1]');
  expect(names).toEqual([
    ["choices", 0],
    ["choices", 1],
  ]);
  await choice(page, "bad").uncheck();
  await choice(page, "go-b").check();
  await expect(field(page).getByRole("alert")).toBeHidden();
  await page.locator("#array-rules-submit").click();
  await expect
    .poll(
      async () =>
        JSON.parse((await page.locator("#array-rules-reply").inputValue()) || "null")?.choices,
    )
    .toEqual(["go-a", "go-b"]);
  await page.locator("#array-rules-reset").click();
  await expect(page.locator("#array-choices input:checked")).toHaveCount(0);
  await expect(field(page).getByRole("alert")).toBeHidden();
  await page.locator("#array-rules-set").click();
  await expect(page.locator("#array-choices input:checked")).toHaveCount(2);
});

test("concurrent element validators do not cancel siblings and unrelated edits retain the pending field result", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = 0;
  await page.route("**/actions/array-rule-check", async (route) => {
    const response = await route.fetch();
    held++;
    await gate;
    await route.fulfill({ response });
  });
  await choice(page, "go-a").check();
  await choice(page, "bad").check();
  await expect.poll(() => held).toBe(2);
  await page.locator("#array-confirm").fill("unrelated");
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(field(page).getByRole("alert")).toHaveText('拒绝 ["choices",1]');
});

test("a focused Group root participates in Item blur validation", async ({ page }) => {
  await open(page);
  await page.locator("#array-rules-form").evaluate(async (form) => {
    const item = form.querySelector<HTMLElement>("[data-antgo-form-item]:has(#array-choices)");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!item?.dataset.antgoFormItem || !script?.src) throw new Error("Item or runtime missing");
    const config = JSON.parse(item.dataset.antgoFormItem);
    config.triggers.events = ["blur"];
    item.dataset.antgoFormItem = JSON.stringify(config);
    const runtime = await import(script.src);
    runtime.destroy(form);
    await runtime.mount(form);
  });
  await choice(page, "go-a").evaluate((input) => {
    if (!(input instanceof HTMLInputElement)) throw new Error("choice input missing");
    input.click();
  });
  await expect(field(page).getByRole("alert")).toBeHidden();
  await page.locator("#array-choices").focus();
  await page.locator("#array-choices").evaluate((group) => group.blur());
  await expect(field(page).getByRole("alert")).toHaveText("至少选择两项");
});

test("reset cancels all element validators and literal paths and warningOnly keep their semantics", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = 0;
  await page.route("**/actions/array-rule-check", async (route) => {
    const response = await route.fetch();
    held++;
    await gate;
    await route.fulfill({ response });
  });
  await choice(page, "go-a").check();
  await choice(page, "bad").check();
  await expect.poll(() => held).toBe(2);
  await page.locator("#array-rules-reset").click();
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(field(page).getByRole("alert")).toBeHidden();
  await page.locator('#array-literal input[value="bad"]').check();
  await expect(field(page, "array-literal").getByRole("alert")).toHaveText(
    "元素 literal.key.0 / 字面路径选择",
  );
  await page.locator('#array-literal input[value="bad"]').uncheck();
  await choice(page, "go-a").check();
  await choice(page, "go-b").check();
  await page.locator('#array-warning input[value="bad"]').check();
  await expect(field(page, "array-warning")).toHaveAttribute("data-antgo-status", "warning");
  await page.locator("#array-rules-submit").click();
  await expect(page.locator("#array-rules-reply")).not.toHaveValue("");
});

test("a failed Group mount restores array values, messages and working controls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => recordConsoleError(message, errors));
  await open(page);
  await choice(page, "go-a").check();
  await choice(page, "bad").check();
  await expect(field(page)).toContainText('拒绝 ["choices",1]');
  await page.evaluate(() => {
    const original = HTMLElement.prototype.addEventListener;
    let injected = false;
    HTMLElement.prototype.addEventListener = function (
      ...args: Parameters<HTMLElement["addEventListener"]>
    ) {
      if (this.id === "array-choices" && args[0] === "change" && !injected) {
        injected = true;
        throw new Error("injected Group mount failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#array-rules-update").fill("replace");
  await expect.poll(() => errors.join(" ")).toContain("injected Group mount failure");
  await expect(choice(page, "bad")).toBeChecked();
  await expect(field(page)).toContainText('拒绝 ["choices",1]');
  await choice(page, "bad").uncheck();
  await choice(page, "go-b").check();
  await expect(field(page).getByRole("alert")).toBeHidden();
});

test("nested array rules and messages match fixed rc-form and sparse holes keep absence", async ({
  page,
}) => {
  const cases = [
    {
      name: ["profile"],
      value: { name: "A" },
      rule: { type: "object", fields: { name: { min: 3 }, extra: { required: true } } },
    },
    {
      name: ["address"],
      value: null,
      rule: { type: "object", fields: { street: { required: true } } },
    },
    {
      name: ["rows"],
      value: [{ code: "x" }],
      rule: {
        type: "array",
        fields: {
          "0": {
            type: "object",
            fields: { code: { min: 2, message: "Invalid \u0024{name} / \u0024{label}" } },
          },
        },
      },
    },
    {
      name: ["names"],
      value: ["z"],
      rule: { type: "array", min: 2, fields: { "0": { min: 4 } }, defaultField: { min: 6 } },
    },
    {
      name: ["names"],
      value: ["yes", "z"],
      rule: { type: "array", fields: { "0": { min: 2 } }, defaultField: { min: 3 } },
    },
    {
      name: ["profile"],
      value: { emails: ["x", "ok"] },
      rule: {
        type: "object",
        fields: {
          emails: { type: "array", fields: { "1": { min: 1 } }, defaultField: { min: 4 } },
        },
      },
    },
    {
      name: ["person"],
      value: { age: 123 },
      rule: { type: "object", fields: { age: { required: true } } },
    },
    {
      name: ["person"],
      value: { tags: "abc" },
      rule: {
        type: "object",
        fields: { tags: { type: "array", defaultField: { type: "string", min: 3 } } },
      },
    },
    {
      name: ["person"],
      value: { tags: { code: "a" } },
      rule: {
        type: "object",
        fields: { tags: { type: "array", defaultField: { type: "string", min: 3 } } },
      },
    },
    {
      name: ["account"],
      value: { codes: ["x"] },
      rule: {
        type: "object",
        fields: {
          codes: {
            type: "array",
            defaultField: { min: 3, message: "too short" },
            fields: { "2": { required: true, message: "third missing" } },
          },
        },
      },
    },
    { name: ["names"], value: [], rule: { type: "array", fields: { "2": { required: true } } } },
    {
      name: ["person"],
      value: { "literal.key": "no" },
      rule: { type: "object", fields: { "literal.key": { min: 3 } } },
    },
    {
      name: ["names"],
      value: ["", "ok"],
      rule: { type: "array", defaultField: { required: true } },
    },
    {
      name: ["names"],
      value: ["a", "ok"],
      rule: { type: "array", min: 3, defaultField: { min: 2 } },
    },
    {
      name: ["matrix"],
      value: [["a"], ["bbb"]],
      rule: { type: "array", defaultField: { type: "array", defaultField: { min: 3 } } },
    },
    {
      name: ["names"],
      value: null,
      rule: { type: "array", required: true, defaultField: { required: true } },
    },
    { name: ["names"], value: [], rule: { type: "array", defaultField: { required: true } } },
    {
      name: ["literal.key"],
      value: ["bad"],
      rule: { type: "array", defaultField: { pattern: "^ok", message: `\${name} / \${label}` } },
    },
    {
      name: ["values"],
      value: [false, true],
      rule: {
        type: "array",
        defaultField: { type: "enum", enum: [true], message: `only true \${name}` },
      },
    },
    {
      name: ["percent"],
      value: ["a"],
      rule: { type: "array", defaultField: { min: 3 } },
      messages: { string: { min: "%s minimum %d %%" } },
    },
  ];
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../.."),
      loader: "js",
      contents: `
    import {evaluateRule} from './components/form/rules.ts';import {validateRules} from './tools/web/node_modules/@rc-component/form/es/utils/validateUtil.js';import {defaultValidateMessages} from './tools/web/node_modules/@rc-component/form/es/utils/messages.js';
    export async function probe(){const cases=${JSON.stringify(cases)};const context=(name,messages=defaultValidateMessages)=>({name,label:'Label',messages,variables:{label:'Label'},read:()=>undefined,remote:()=>{throw new Error('unexpected remote')}});
    const out=[];for(const item of cases){const upstream=await validateRules(item.name,item.value,[item.rule],{validateMessages:item.messages ?? {}},false,{label:'Label'}).catch(value=>value);const ours=await evaluateRule(item.rule,item.value,context(item.name,item.messages ?? defaultValidateMessages),new AbortController().signal,'0');out.push({ours,upstream:upstream.flatMap(item=>item.errors)});}
    for (const type of ["array", "object"]) {
      const [first,second]=type==="array"?["0","1"]:["a","b"];
      const value=type==="array"?["late","x"]:{a:"late",b:"x"};
      const rule=validator=>({type,fields:{
        [first]:{validator},
        [second]:{type:"string",min:3,message:"local"}
      }});
      const delay=()=>new Promise(resolve=>setTimeout(resolve,0));
      const remote=async()=>{await delay();return ["delayed"]};
      const validator=async()=>{await delay();throw Error("delayed")};
      const upstream=await validateRules(["record"],value,[rule(validator)],{validateMessages:defaultValidateMessages},false,{label:'Label'}).catch(value=>value);
      const ours=await evaluateRule(rule({name:"remote"}),value,{...context(["record"]),remote},new AbortController().signal,"0");
      out.push({ours,upstream:upstream.flatMap(item=>item.errors)});
    }
    const sparse=Array(3);sparse[1]='a';const sparseResult=await evaluateRule({type:'array',defaultField:{required:true,min:3}},sparse,context(['slots']),new AbortController().signal,'0');const prototype=await evaluateRule({required:true},'',context(['__proto__'],{required:'%s required'}),new AbortController().signal,'0');return {out,sparseResult,prototype};}`,
    },
    nodePaths: [path.resolve(__dirname, "../../tools/web/node_modules")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "arrayOracle",
    platform: "browser",
  });
  await page.goto("about:blank");
  const script = bundle.outputFiles[0];
  if (!script) throw new Error("missing oracle");
  await page.addScriptTag({ content: script.text });
  const result = await page.evaluate(async () =>
    (
      globalThis as unknown as {
        arrayOracle: {
          probe(): Promise<{
            out: { ours: string[]; upstream: string[] }[];
            sparseResult: string[];
            prototype: string[];
          }>;
        };
      }
    ).arrayOracle.probe(),
  );
  for (const item of result.out) expect(item.ours).toEqual(item.upstream);
  expect(result.sparseResult).toEqual(["'slots.1' must be at least 3 characters"]);
  expect(result.prototype).toEqual(["__proto__ required"]);
});

test("explicit array positions gate element validators and keep numeric HTTP paths", async ({
  page,
}) => {
  await open(page);
  const calls: unknown[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/array-rule-check")) calls.push(r.postDataJSON().data.name);
  });
  const group = page.locator("#array-indexed");
  const bad = group.locator('input[value="bad"]');
  const good = group.locator('input[value="go-a"]');
  const alert = field(page, "array-indexed").getByRole("alert");
  await bad.check();
  await expect(alert).toHaveText("首项需为 Go 语言");
  expect(calls).toEqual([]);
  await good.check();
  await expect(alert).toHaveText('拒绝 ["indexed",1]');
  expect(calls).toEqual([
    ["indexed", 0],
    ["indexed", 1],
  ]);
  await bad.uncheck();
  await expect(alert).toBeHidden();
  await expect.poll(() => calls.length).toBe(3);
  expect(calls.at(-1)).toEqual(["indexed", 0]);
  await page.locator("#array-rules-reset").click();
  await expect(group.locator("input:checked")).toHaveCount(0);
  await expect(alert).toBeHidden();
});
