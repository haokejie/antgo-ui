import { mkdir } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
function errors(page: Page) {
  const out: string[] = [];
  page.on("pageerror", (e) => out.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") out.push(m.text());
  });
  return out;
}
async function remount(page: Page, id: string) {
  await page.locator(`#${id}`).evaluate(async (root) => {
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script?.src) throw Error("runtime missing");
    const runtime = await import(script.src);
    runtime.destroy(root);
    await runtime.mount(root);
  });
}
async function probe(page: Page, contents: string) {
  const bundle = await build({
    stdin: { resolveDir: path.resolve(__dirname, "../../tools/web"), loader: "js", contents },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "queryProbe",
    platform: "browser",
  });
  await page.goto("about:blank");
  await page.addScriptTag({ content: bundle.outputFiles[0]?.text ?? "" });
  return page.evaluate(() =>
    (globalThis as unknown as { queryProbe: { probe: () => unknown } }).queryProbe.probe(),
  );
}

test("all query families match pinned rc-form names, filter, list and metadata semantics", async ({
  page,
}) => {
  const result = await probe(
    page,
    `
 import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field,List} from '@rc-component/form';
 import {readQuery} from '../../internal/browser/shared/form-query';import {readComputed as decode} from '../../internal/browser/shared/computed';
 export function probe(){let form;const root=createRoot(document.createElement('div'));const values={name:'Ada',retained:'kept',profile:{city:'HK',hidden:'secret'},rows:[{name:'one'},{name:'two'}],empty:[]};
 flushSync(()=>root.render(React.createElement(Form,{ref:f=>form=f,initialValues:values},
 React.createElement(Field,{name:'name'},React.createElement('input')),React.createElement(Field,{name:['profile','city']},React.createElement('input')),
 React.createElement(List,{name:'rows'},rows=>rows.map(row=>React.createElement(Field,{key:row.key,name:[row.name,'name']},React.createElement('input')))),React.createElement(List,{name:'empty'},()=>null))));
 const changes=[{name:['name'],errors:['error'],warnings:['warning'],touched:true,validating:true},{name:['profile','city'],touched:true}];flushSync(()=>form.setFields(changes));
 const meta=form.getFieldsError().map(f=>({...f,key:JSON.stringify(f.name),rules:[],dependencies:[],pending:false,validated:false,validationFailed:false,list:f.name.length===1&&['rows','empty'].includes(f.name[0]),touched:form.isFieldTouched(f.name),validating:form.isFieldValidating(f.name)}));
 const string={kind:'string'},object=properties=>({kind:'object',properties}),codec=object({name:string,retained:string,profile:object({city:string,hidden:string}),rows:{kind:'array',items:object({name:string})},empty:{kind:'array',items:string}});
 const ctx={codec,values,fields:meta};const out=[];const query=(kind,options={})=>({form:'x',model:'x',query:{kind,all:false,allTouched:false,...options},result:{kind:'value'}});
 const check=(name,kind,options,want)=>{const read=query(kind,options);const got=decode(readQuery(read,ctx));out.push({name,got,want})};
 const names=[['unknown'],['profile'],['rows',1,'name'],['name'],[0],[9007199254740991]];
 for(const selected of [undefined,[],names,[['name'],['name','x']]]){
 const options=selected===undefined?{}:{names:{paths:selected}};
 check('values '+JSON.stringify(selected),'values',options,form.getFieldsValue(selected));
 check('errors '+JSON.stringify(selected),'fields-errors',options,form.getFieldsError(selected));
 for(const allTouched of [false,true])check('touched '+JSON.stringify(selected)+allTouched,'fields-touched',{...options,allTouched},selected===undefined?form.isFieldsTouched(allTouched):form.isFieldsTouched(selected,allTouched));
 check('validating '+JSON.stringify(selected),'fields-validating',options,form.isFieldsValidating(selected));
 }
 check('all','values',{all:true},form.getFieldsValue(true));
 check('filter','values',{filter:{op:'get',args:[{op:'value'},{op:'literal',value:'touched'}]}},form.getFieldsValue({filter:meta=>meta?.touched}));
 check('error filter','values',{filter:{op:'length',args:[{op:'get',args:[{op:'value'},{op:'literal',value:'errors'}]}]}},form.getFieldsValue({filter:meta=>meta?.errors.length}));
 for(const name of [['name'],['unknown'],['profile'],['rows',1,'name']]){
 check('value '+name,'value',{name},form.getFieldValue(name));check('errors '+name,'errors',{name},form.getFieldError(name));check('warnings '+name,'warnings',{name},form.getFieldWarning(name));check('touched '+name,'touched',{name},form.isFieldTouched(name));check('validating '+name,'validating',{name},form.isFieldValidating(name));
 }
 flushSync(()=>root.unmount());return out;
 }`,
  );
  for (const entry of result as { name: string; got: unknown; want: unknown }[])
    expect(entry.got, entry.name).toEqual(entry.want);
});

test("lossless queries keep missing properties, sparse holes, null and own prototype keys", async ({
  page,
}) => {
  const result = await probe(
    page,
    `
 import {readQuery} from '../../internal/browser/shared/form-query';import {readComputed} from '../../internal/browser/shared/computed';
 export function probe(){const codec={kind:'object',properties:JSON.parse('{"slots":{"kind":"array","format":"sparse","items":{"kind":"string","nullable":true}},"__proto__":{"kind":"string","nullable":true}}')};const values=JSON.parse('{"slots":{"length":4,"entries":{"1":null,"3":"end"}},"__proto__":"own"}');const ctx={codec,values,fields:[]};const read=(kind,options)=>readComputed(readQuery({query:{kind,all:false,allTouched:false,...options},result:{kind:'value'}},ctx));
 const all=read('values',{all:true});const selected=read('values',{names:{paths:[['slots',3],['absent'],['__proto__']]}});const exact=read('value',{name:['slots']});
 return {length:all.slots.length,holes:[0,1,2,3].map(i=>Object.hasOwn(all.slots,i)),null:all.slots[1],own:all.__proto__,prototype:Object.getPrototypeOf(all)===Object.prototype,selectedLength:selected.slots.length,selectedHoles:[0,1,2,3].map(i=>Object.hasOwn(selected.slots,i)),missingOwn:Object.hasOwn(selected,'absent'),missing:selected.absent===undefined,exact:[...exact]};}`,
  );
  expect(result).toEqual({
    length: 4,
    holes: [false, true, false, true],
    null: null,
    own: "own",
    prototype: true,
    selectedLength: 4,
    selectedHoles: [false, false, false, true],
    missingOwn: true,
    missing: true,
    exact: [undefined, null, undefined, "end"],
  });
});

test("forward watch tracks local values, selectors, preserve and typed Go changes without initial requests", async ({
  page,
}) => {
  const failures = errors(page);
  const changes: unknown[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/query-watch")) changes.push(r.postDataJSON().data);
  });
  await open(page);
  await expect(page.locator("#query-name-watch")).toHaveText("Ada");
  expect(changes).toEqual([]);
  await expect(page.locator("#query-retained")).toHaveText("未定义");
  await expect(page.locator("#query-preserve")).toHaveText('"kept"');
  await expect(page.locator("#query-selected")).toHaveText("3");
  await page.locator("#query-city").fill("上海");
  await expect(page.locator("#query-values")).toHaveText(
    '{"name":"Ada","profile":{"city":"上海"}}',
  );
  expect(changes).toEqual([]);
  await page.locator("#query-name").fill("Grace");
  await expect(page.locator("#query-name-watch")).toHaveText("Grace");
  await expect(page.locator("#query-selected")).toHaveText("5");
  await expect(page.locator("#query-reply")).toHaveValue('"Grace"');
  expect(changes).toEqual([{ kind: "string", scalar: "Grace" }]);
  await page.locator("#query-external").click();
  await expect(page.locator("#query-preserve")).toHaveText('"updated"');
  await expect(page.locator("#query-retained")).toHaveText("未定义");
  expect(changes).toHaveLength(1);
  expect(failures).toEqual([]);
});

test("metadata watch and captures compose in order with state commands and reset", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await page.locator("#query-compose").click();
  await expect(page.locator("#query-captured")).not.toBeChecked();
  await page.locator("#query-capture").click();
  await expect(page.locator("#query-captured")).toBeChecked();
  await page.locator("#query-metadata").click();
  await expect(page.locator("#query-validating")).toHaveText("true");
  await expect(page.locator("#query-errors")).toContainText("手工错误");
  await expect(page.locator("#query-filtered")).toHaveText('{"name":"Ada"}');
  const instance = JSON.parse((await page.locator("#query-instance").textContent()) ?? "");
  expect(instance).toMatchObject({ id: "query-name", component: "input" });
  expect(
    await page
      .locator("#query-name")
      .evaluate((input) => input.closest("[data-antgo-component=input]")?.id),
  ).toBe(instance.root);
  await page.locator("#query-reset").click();
  await expect(page.locator("#query-validating")).toHaveText("false");
  await expect(page.locator("#query-errors")).not.toContainText("手工错误");
  await page.locator("#query-capture").click();
  await expect(page.locator("#query-captured")).not.toBeChecked();
  expect(failures).toEqual([]);
});

test("query preview consumes earlier values and metadata and becomes input to later model patches", async ({
  page,
}) => {
  await open(page);
  await page.locator("#query-compose").evaluate((button) => {
    if (!(button instanceof HTMLElement)) throw Error("button missing");
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    const capture = props.onClick.commands[1];
    props.onClick.commands = [
      {
        type: "model.patch",
        target: "form-query-form",
        data: { path: ["name"], value: "preview", merge: false },
      },
      {
        type: "form.fields",
        target: "query-form",
        data: {
          fields: [{ name: ["name"], errors: { messages: ["preview error"] }, touched: false }],
        },
      },
      {
        ...capture,
        data: {
          ...capture.data,
          read: {
            ...capture.data.read,
            query: { kind: "touched", name: ["name"], all: false, allTouched: false },
          },
        },
      },
      { type: "model.toggle", target: "query-touched", data: null },
    ];
    button.dataset.antgoProps = JSON.stringify(props);
  });
  await remount(page, "query-compose");
  await page.locator("#query-compose").click();
  await expect(page.locator("#query-name")).toHaveValue("preview");
  await expect(page.locator("#query-captured")).toBeChecked();
  await expect(page.locator("#query-errors")).toContainText("preview error");
});

for (const fail of [false, true])
  test(`watch survives ${fail ? "failed" : "successful"} Region replacement without duplicate notifications`, async ({
    page,
  }) => {
    const failures = errors(page);
    let calls = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/actions/query-watch")) calls++;
    });
    await open(page);
    await page.locator("#query-name").fill("Grace");
    await expect(page.locator("#query-reply")).toHaveValue('"Grace"');
    expect(calls).toBe(1);
    if (fail)
      await page.evaluate(() => {
        const original = EventTarget.prototype.addEventListener;
        let injected = false;
        EventTarget.prototype.addEventListener = function (
          ...args: Parameters<EventTarget["addEventListener"]>
        ) {
          if (
            !injected &&
            this instanceof HTMLInputElement &&
            this.id === "query-name" &&
            args[0] === "input"
          ) {
            injected = true;
            throw Error("query rollback injection");
          }
          return original.apply(this, args);
        };
      });
    const previous = await page.locator("#query-name").elementHandle();
    await page.locator("#query-region").click();
    if (fail) await expect.poll(() => failures.join(" ")).toContain("query rollback injection");
    else await expect.poll(() => previous?.evaluate((element) => element.isConnected)).toBe(false);
    await expect(page.locator("#query-name")).toHaveValue("Grace");
    await expect(page.locator("#query-name-watch")).toHaveText("Grace");
    await page.locator("#query-name").fill("Hopper");
    await expect(page.locator("#query-reply")).toHaveValue('"Hopper"');
    expect(calls).toBe(2);
    if (!fail) expect(failures).toEqual([]);
  });

test("prevalidation rejects invalid capture without partial writes or watch requests", async ({
  page,
}) => {
  const failures = errors(page);
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/query-watch")) calls++;
  });
  await open(page);
  await page.locator("#query-compose").evaluate((button) => {
    if (!(button instanceof HTMLElement)) throw Error("button missing");
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    props.onClick.commands.unshift({
      type: "model.patch",
      target: "form-query-form",
      data: { path: ["name"], value: "must roll back", merge: false },
    });
    props.onClick.commands[2].data.read.model = "wrong";
    button.dataset.antgoProps = JSON.stringify(props);
  });
  await remount(page, "query-compose");
  await page.locator("#query-compose").click();
  await expect.poll(() => failures.join(" ")).toContain("query target mismatch");
  await expect(page.locator("#query-name")).toHaveValue("Ada");
  await expect(page.locator("#query-name-watch")).toHaveText("Ada");
  await expect(page.locator("#query-captured")).not.toBeChecked();
  expect(calls).toBe(0);
});

test("explicit destroy and mount update registrations and release watch observers", async ({
  page,
}) => {
  await open(page);
  await page.locator("#query-name").evaluate(async (input) => {
    const root = input.closest<HTMLElement>("[data-antgo-component=input]");
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!root || !script?.src) throw Error("runtime missing");
    const runtime = await import(script.src);
    runtime.destroy(root);
  });
  await expect(page.locator("#query-name-watch")).toHaveText("未定义");
  await expect(page.locator("#query-values")).not.toContainText("Ada");
  await page.locator("#query-name").evaluate(async (input) => {
    const root = input.closest<HTMLElement>("[data-antgo-component=input]");
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!root || !script?.src) throw Error("runtime missing");
    const runtime = await import(script.src);
    await runtime.mount(root);
  });
  await expect(page.locator("#query-name-watch")).toHaveText("Ada");
});

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} query controls and projections in three themes`, async ({
    browser,
  }) => {
    await mkdir("/tmp/antgo-ui-qa/phase23", { recursive: true });
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const failures = errors(page);
    try {
      await open(page);
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#query-${theme}`).click();
        await expect
          .poll(() =>
            page
              .locator("#query-panel")
              .evaluate((panel) => getComputedStyle(panel).backgroundColor),
          )
          .toBe(theme === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
        await page.locator("#query-name").fill("Ada Lovelace");
        await expect(page.locator("#query-reply")).toHaveValue('"Ada Lovelace"');
        await page.locator("#query-city").fill("上海");
        await page.locator("#query-metadata").click();
        await expect(page.locator("#query-filtered")).toContainText("Ada");
        await expect(page.locator("#query-validating")).toHaveText("true");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        await page.locator("#form-queries").screenshot({
          animations: "disabled",
          path: `/tmp/antgo-ui-qa/phase23/${mobile ? "touch" : "desktop"}-${theme}.png`,
        });
      }
      expect(failures).toEqual([]);
    } finally {
      await context.close();
    }
  });

test("native useWatch oracle matches registered selection, preserve and selectors", async ({
  page,
}) => {
  const result = await probe(
    page,
    `
 import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import Form,{Field,useWatch} from '@rc-component/form';
 export async function probe(){let form;const root=createRoot(document.createElement('div'));const out=[];
 function Watches(){const name=useWatch('name',form),hidden=useWatch('retained',form),preserved=useWatch('retained',{form,preserve:true}),length=useWatch(v=>v.name?.length??0,form);React.useEffect(()=>{out.push({name,hidden,preserved,length})},[name,hidden,preserved,length]);return null}
 function App(){[form]=Form.useForm();return React.createElement(Form,{form,initialValues:{name:'Ada',retained:'kept'}},React.createElement(Watches),React.createElement(Field,{name:'name'},React.createElement('input')))}
 flushSync(()=>root.render(React.createElement(App)));await new Promise(r=>setTimeout(r,20));const initial=out.at(-1);flushSync(()=>form.setFieldsValue({name:'Grace',retained:'updated'}));await new Promise(r=>setTimeout(r,20));const changed=out.at(-1);flushSync(()=>root.unmount());return {initial,changed}}
 `,
  );
  expect(result).toEqual({
    initial: { name: "Ada", hidden: undefined, preserved: "kept", length: 3 },
    changed: { name: "Grace", hidden: undefined, preserved: "updated", length: 5 },
  });
});

test("Region response capture uses the preserved registration metadata before remount", async ({
  page,
}) => {
  const failures = errors(page);
  await open(page);
  await page.locator("#query-metadata").click();
  const read = await page
    .locator("#query-capture")
    .evaluate(
      (button) => JSON.parse(button.getAttribute("data-antgo-props") ?? "").onClick.commands[0],
    );
  await page.route("**/actions/query-region", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.operations.push(read, { type: "model.toggle", target: "query-touched", data: null });
    await route.fulfill({ response, json: body });
  });
  const previous = await page.locator("#query-name").elementHandle();
  await page.locator("#query-region").click();
  await expect.poll(() => previous?.evaluate((element) => element.isConnected)).toBe(false);
  await expect(page.locator("#query-captured")).not.toBeChecked();
  await expect(page.locator("#query-errors")).toContainText("手工错误");
  await page.locator("#query-capture").click();
  await expect(page.locator("#query-captured")).toBeChecked();
  expect(failures).toEqual([]);
});

test("commit failure restores captured output, values and metadata before watchers notify", async ({
  page,
}) => {
  const failures = errors(page);
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/actions/query-watch")) calls++;
  });
  await open(page);
  await page.locator("#query-compose").evaluate((button) => {
    if (!(button instanceof HTMLElement)) throw Error("button missing");
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    props.onClick.commands.splice(0, 0, {
      type: "model.patch",
      target: "form-query-form",
      data: { path: ["name"], value: "rolled back", merge: false },
    });
    props.onClick.commands.splice(3, 1, {
      type: "form.focus",
      target: "query-form",
      data: ["name"],
    });
    button.dataset.antgoProps = JSON.stringify(props);
    const input = document.getElementById("query-name");
    if (!input) throw Error("missing input");
    input.focus = () => {
      throw Error("capture commit failure");
    };
  });
  await remount(page, "query-compose");
  await page.locator("#query-compose").click();
  await expect.poll(() => failures.join(" ")).toContain("capture commit failure");
  await expect(page.locator("#query-name")).toHaveValue("Ada");
  await expect(page.locator("#query-captured")).not.toBeChecked();
  await expect(page.locator("#query-name-watch")).toHaveText("Ada");
  expect(calls).toBe(0);
});

test("queries read retained store but no registrations after explicit Form destruction", async ({
  page,
}) => {
  await open(page);
  await page.locator("#query-metadata").click();
  const binding = await page
    .locator("#query-capture")
    .evaluate((button) => JSON.parse(button.getAttribute("data-antgo-props") ?? "").onClick);
  await page.locator("#query-region").evaluate((button, binding) => {
    if (!(button instanceof HTMLElement)) throw Error("missing button");
    const props = JSON.parse(button.dataset.antgoProps ?? "");
    props.onClick = binding;
    button.dataset.antgoProps = JSON.stringify(props);
  }, binding);
  await remount(page, "query-region");
  await page.locator("#query-form").evaluate(async (form) => {
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script?.src) throw Error("missing runtime");
    const runtime = await import(script.src);
    runtime.destroy(form);
  });
  await page.locator("#query-region").click();
  await expect(page.locator("#query-captured")).not.toBeChecked();
  await page.locator("#query-form").evaluate(async (form) => {
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!script?.src) throw Error("missing runtime");
    const runtime = await import(script.src);
    await runtime.mount(form);
  });
  await expect(page.locator("#query-name")).toHaveValue("Ada");
  await expect(page.locator("#query-name-watch")).toHaveText("Ada");
});
