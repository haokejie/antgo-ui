import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

const op = (op: string, ...args: unknown[]) => ({ op, args });
const current = { op: "value" };
const item = (page: Page, id: string) =>
  page.locator(`[data-antgo-form-item]:has(#expression-${id})`);
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function configure(page: Page, id: string, changes: object) {
  await item(page, id).evaluate(async (item, changes) => {
    const form = item.closest("form");
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!(item instanceof HTMLElement) || !form || !script?.src) throw new Error("missing Form");
    const runtime = await import(script.src);
    runtime.destroy(form);
    item.dataset.antgoFormItem = JSON.stringify({
      ...JSON.parse(item.dataset.antgoFormItem ?? ""),
      ...changes,
    });
    await runtime.mount(form);
  }, changes);
}

test("normalize receives previous value and the entire old store synchronously", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await page.locator("#expression-name").fill("  go  ");
  await expect(page.locator("#expression-name")).toHaveValue("GO");
  await expect(page.locator("#expression-name-mirror")).toHaveValue("GO");
  await page.locator("#expression-locked").check();
  await page.locator("#expression-name").fill("updated");
  await expect(page.locator("#expression-name")).toHaveValue("GO");
  await page.locator("#expression-locked").uncheck();
  await page.locator("#expression-name").fill(" templ ");
  await expect(page.locator("#expression-name-mirror")).toHaveValue("TEMPL");
  await page.locator('#expression-choices input[value="blocked"]').click();
  await expect(page.locator('#expression-choices input[value="blocked"]')).not.toBeChecked();
  await page.locator('#expression-choices input[value="go"]').check();
  await configure(page, "choices", {
    normalize: op(
      "if",
      op(
        "equal",
        { op: "previous" },
        op("get", { op: "values" }, { op: "literal", value: "choices" }),
      ),
      { op: "previous" },
      { op: "array" },
    ),
  });
  await page.locator('#expression-choices input[value="templ"]').click();
  await expect(page.locator('#expression-choices input[value="templ"]')).not.toBeChecked();
  const request = page.waitForRequest("**/actions/expression-finish");
  await page.locator("#expression-amount").fill(" 12 ");
  await page.locator("#expression-submit").click();
  expect((await request).postDataJSON().data.values).toEqual({
    name: "TEMPL",
    locked: false,
    amount: " 12 ",
    choices: [{ value: "go" }],
  });
  expect(errors).toEqual([]);
});

test("synchronous normalize arguments and results agree with the pinned rc-form", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
    import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field,useForm} from '@rc-component/form';
    export function probe(){let form,control;const seen=[];function App(){[form]=useForm();return React.createElement(Form,{form,initialValues:{name:'initial',locked:false,secret:'unregistered'}},React.createElement(Field,{name:'name',normalize:(value,previous,values)=>{seen.push({value,previous,values:{...values}});return values.locked?previous:value.trim().toUpperCase()}},props=>{control=props;return null}))}
      const container=document.createElement('div');document.body.append(container);const root=createRoot(container);flushSync(()=>root.render(React.createElement(App)));const out=[];
      for(const [value,locked] of [[' go ',false],['updated',true],[' templ ',false]]){flushSync(()=>form.setFieldValue('locked',locked));flushSync(()=>control.onChange({target:{value}}));out.push(form.getFieldValue('name'))}root.unmount();container.remove();return {out,seen};}
  `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "normalizeOracle",
    platform: "browser",
  });
  await page.goto("about:blank");
  await page.addScriptTag({ content: bundle.outputFiles[0]?.text ?? "" });
  const result = await page.evaluate(() =>
    (
      globalThis as unknown as {
        normalizeOracle: {
          probe(): { out: string[]; seen: { value: string; previous: string; values: object }[] };
        };
      }
    ).normalizeOracle.probe(),
  );
  expect(result.out).toEqual(["GO", "GO", "TEMPL"]);
  expect(result.seen).toEqual([
    {
      value: " go ",
      previous: "initial",
      values: { name: "initial", locked: false, secret: "unregistered" },
    },
    {
      value: "updated",
      previous: "GO",
      values: { name: "GO", locked: true, secret: "unregistered" },
    },
    {
      value: " templ ",
      previous: "GO",
      values: { name: "GO", locked: false, secret: "unregistered" },
    },
  ]);
});

test("transform changes only each rule's validation value and the HTTP validator sees both snapshots", async ({
  page,
}) => {
  await open(page);
  let request = page.waitForRequest("**/actions/expression-check");
  await page.locator("#expression-amount").fill(" 99 ");
  const data = (await request).postDataJSON().data;
  expect(data).toMatchObject({
    name: ["amount"],
    values: { amount: " 99 " },
    value: { kind: "number", number: "99" },
  });
  await expect(item(page, "amount").getByRole("alert")).toHaveText("Go 校验拒绝额度 99");
  await expect(page.locator("#expression-amount")).toHaveValue(" 99 ");
  request = page.waitForRequest("**/actions/expression-check");
  await page.locator("#expression-amount").fill("bad");
  expect((await request).postDataJSON().data.value).toEqual({ kind: "number", number: "NaN" });
  await expect(item(page, "amount").getByRole("alert")).toHaveText("额度至少为 10");
  await page.locator("#expression-amount").fill(" 12 ");
  await expect(item(page, "amount").getByRole("alert")).toBeHidden();
  await page.locator("#expression-reset").click();
  await expect(page.locator("#expression-amount")).toHaveValue("");
  await expect(item(page, "amount").getByRole("alert")).toBeHidden();
});

test("an undefined normalize result removes an optional field and differs from an empty string", async ({
  page,
}) => {
  await open(page);
  await page.locator("#expression-name").fill("before");
  await configure(page, "name", { normalize: { op: "undefined" } });
  await page.locator("#expression-name").fill("remove");
  await expect(page.locator("#expression-name-mirror")).toHaveValue("");
  await page.locator("#expression-amount").fill("12");
  const request = page.waitForRequest("**/actions/expression-finish");
  await page.locator("#expression-submit").click();
  expect(Object.hasOwn((await request).postDataJSON().data.values, "name")).toBe(false);
});

test("external values skip normalize and transformed warnings do not block original-value submission", async ({
  page,
}) => {
  await open(page);
  await page.locator("#expression-external").click();
  await expect(page.locator("#expression-name")).toHaveValue("  external  ");
  await configure(page, "amount", {
    rules: [
      {
        transform: op("number", current),
        type: "number",
        min: 100,
        warningOnly: true,
        message: "建议额度 100",
      },
    ],
  });
  await page.locator("#expression-amount").fill(" 12 ");
  await expect(item(page, "amount")).toHaveAttribute("data-antgo-status", "warning");
  const request = page.waitForRequest("**/actions/expression-finish");
  await page.locator("#expression-submit").click();
  expect((await request).postDataJSON().data.values).toEqual({
    name: "  external  ",
    amount: " 12 ",
  });
});

test("failed normalize type and calculation leave inputs, checkboxes and Group unchanged", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await open(page);
  await page.locator("#expression-name").fill("valid");
  await configure(page, "name", { normalize: op("number", current) });
  await page.locator("#expression-name").fill("42");
  await expect(page.locator("#expression-name")).toHaveValue("VALID");
  await expect(page.locator("#expression-name-mirror")).toHaveValue("VALID");
  await configure(page, "locked", { normalize: op("trim", current) });
  await page.locator("#expression-locked").click();
  await expect(page.locator("#expression-locked")).not.toBeChecked();
  await configure(page, "choices", { normalize: op("number", current) });
  await page.locator('#expression-choices input[value="go"]').click();
  await expect(page.locator("#expression-choices input:checked")).toHaveCount(0);
  await expect.poll(() => errors.length).toBe(3);
  expect(errors.join(" ")).toContain("expr: expected string");
  expect(errors.join(" ")).toContain("model codec");
});

test("an obsolete transformed HTTP validator is canceled by reset and later edits", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = 0;
  let pending = 0;
  await page.route("**/actions/expression-check", async (route) => {
    pending++;
    try {
      const response = await route.fetch();
      if (route.request().postDataJSON().data.value.number === "99") {
        held++;
        await gate;
      }
      await route.fulfill({ response });
    } finally {
      pending--;
    }
  });
  await page.locator("#expression-amount").fill("99");
  await expect.poll(() => held).toBe(1);
  await page.locator("#expression-reset").click();
  await page.locator("#expression-amount").fill("12");
  await expect(item(page, "amount").getByRole("alert")).toBeHidden();
  release();
  await expect.poll(() => pending).toBe(0);
  await page.unrouteAll({ behavior: "wait" });
  await expect(item(page, "amount").getByRole("alert")).toBeHidden();
});

test("rule transforms match the pinned rc-form for scalar types, null, undefined, arrays and independent rules", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../.."),
      loader: "js",
      contents: `
    import {evaluateRule} from './components/form/rules.ts';
    import {validateRules} from './tools/web/node_modules/@rc-component/form/es/utils/validateUtil.js';
    import {defaultValidateMessages as messages} from './tools/web/node_modules/@rc-component/form/es/utils/messages.js';
    const val={op:'value'};const unary=op=>({op,args:[val]});
    const cases=[
      {value:' 12 ',rules:[{type:'number',min:10,transform:unary('number')}],native:[v=>Number(v)]},
      {value:'bad',rules:[{type:'number',transform:unary('number')}],native:[v=>Number(v)]},
      {value:'12',rules:[{min:10,transform:unary('number')}],native:[v=>Number(v)]},
      {value:'12',rules:[{type:'number',min:10,transform:unary('number')},{type:'string',len:2}],native:[v=>Number(v),null]},
      {value:' keep ',rules:[{len:4,transform:unary('trim')},{len:6}],native:[v=>v.trim(),null]},
      {value:'x',rules:[{required:true,transform:{op:'undefined'}}],native:[()=>undefined]},
      {value:'x',rules:[{type:'string',required:true,transform:{op:'literal',value:null}}],native:[()=>null]},
      {value:'x',rules:[{transform:unary('boolean')}],native:[v=>Boolean(v)]},
      {value:['  a '],rules:[{type:'array',transform:{op:'map',args:[val,{op:'trim',args:[{op:'item'}]}]},defaultField:{min:3}}],native:[v=>v.map(x=>x.trim())]},
      {value:['  a '],rules:[{type:'array',defaultField:{min:3,transform:unary('trim')}}],native:[null],child:v=>v.trim()},
    ];
    export async function probe(){const out=[];for(const test of cases){const original=structuredClone(test.value);const native=test.rules.map((rule,i)=>({...rule,transform:test.native[i]??undefined,defaultField:rule.defaultField?{...rule.defaultField,transform:test.child}:undefined}));
      const upstream=await validateRules(['field'],test.value,native,{validateMessages:{}},false,{label:'Field'}).catch(x=>x);
      const context={name:['field'],label:'Field',messages,variables:{label:'Field'},read:()=>test.value,remote:()=>{throw Error('unexpected remote')}};
      const ours=(await Promise.all(test.rules.map((rule,i)=>evaluateRule(rule,test.value,context,new AbortController().signal,String(i))))).flat();out.push({ours,upstream:upstream.flatMap(x=>x.errors),value:test.value,original});}return out;}
  `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "expressionOracle",
    platform: "browser",
    nodePaths: [path.resolve(__dirname, "../../tools/web/node_modules")],
  });
  await page.goto("about:blank");
  await page.addScriptTag({ content: bundle.outputFiles[0]?.text ?? "" });
  const result = await page.evaluate(async () =>
    (
      globalThis as unknown as {
        expressionOracle: {
          probe(): Promise<
            { ours: string[]; upstream: string[]; value: unknown; original: unknown }[]
          >;
        };
      }
    ).expressionOracle.probe(),
  );
  for (const item of result) {
    expect(item.ours).toEqual(item.upstream);
    expect(item.value).toEqual(item.original);
  }
});

test("expressions preserve sparse callback values, own prototype keys, lazy branches and bounded execution", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../.."),
      loader: "js",
      contents: `
    import {evaluateExpression,validateExpression} from './internal/browser/shared/expression.ts';
    import {computedValue,readComputed} from './internal/browser/shared/computed.ts';
    const val={op:'value'},lit=value=>({op:'literal',value}),call=(op,...args)=>({op,args});
    export function probe(){
      const evaluate=(tree,value)=>{validateExpression(tree,false);return evaluateExpression(tree,{value})};
      const values=Array(4);values[1]=undefined;values[2]=null;values[3]=NaN;
      const roundtrip=readComputed(computedValue(values));
      const own=call('get',{op:'object',object:{fields:JSON.parse('{"__proto__":{"op":"literal","value":"own"}}')}},lit('__proto__'));
      const sum=evaluate(call('reduce',call('map',val,call('multiply',{op:'item'},lit(2))),lit(0),call('add',{op:'accumulator'},{op:'item'})),[2,3]);
      let badScope=false;try{validateExpression({op:'previous'},false)}catch{badScope=true}
      let bounded=false;try{evaluate(call('map',val,{op:'item'}),Array(100001))}catch{bounded=true}
      const negative=readComputed(computedValue(-0));
      const lazy=evaluate(call('if',lit(true),lit('yes'),call('trim',lit(42))),null);
      const invalid=[];for(const value of [{kind:'string',scalar:null},{kind:'number',number:'01'},{kind:'array',array:{length:1,items:{1:{kind:'null'}}}},{kind:'undefined',scalar:null}]){try{readComputed(value);invalid.push(false)}catch{invalid.push(true)}}
      return {sum,own:evaluate(own,null),lazy,badScope,bounded,negative:Object.is(negative,-0),slots:[0 in roundtrip,1 in roundtrip,roundtrip[1]===undefined,roundtrip[2]===null,Number.isNaN(roundtrip[3])],invalid};
    }
  `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "expressionValues",
    platform: "browser",
  });
  await page.goto("about:blank");
  await page.addScriptTag({ content: bundle.outputFiles[0]?.text ?? "" });
  expect(
    await page.evaluate(() =>
      (
        globalThis as unknown as { expressionValues: { probe(): unknown } }
      ).expressionValues.probe(),
    ),
  ).toEqual({
    sum: 10,
    own: "own",
    lazy: "yes",
    badScope: true,
    bounded: true,
    negative: true,
    slots: [false, true, true, true, true],
    invalid: [true, true, true, true],
  });
});
