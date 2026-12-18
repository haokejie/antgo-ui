import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

const properties = [
  "color",
  "background-color",
  "border-top-color",
  "border-right-color",
  "border-top-width",
  "border-top-style",
  "border-top-left-radius",
  "padding-top",
  "padding-left",
  "padding-right",
  "font-weight",
  "font-style",
  "font-size",
  "font-family",
  "height",
  "gap",
  "opacity",
  "outline-offset",
];
let bundle: Promise<string> | undefined;
function nativeBundle() {
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  bundle ??= build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
import React from 'react';
import { ReloadOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Button, ConfigProvider, Input, theme } from 'antd';
let root;
const h = React.createElement;
const defaults = { color: 'purple', variant: 'filled', shape: 'round', autoInsertSpace: false, loadingIcon: h(ReloadOutlined) };
const provider = ({props:p}) => ({root: 'provider78-'+[p.color,p.variant,p.shape,p.size ?? 'middle',!!p.disabled,!!p.loading].join('-'),icon:'provider78-icon',content:'provider78-content'});
const styles = ({props:p}) => ({root:{borderColor:'red',padding:'12px',fontWeight:p.disabled?'600':'500'},icon:{opacity:'0.7'},content:{letterSpacing:'0.2px'}});
const clear = {root:{borderTopColor:'',paddingLeft:''}};
globalThis.buttonProviderOracle = (disabled=false, mode='default', searchVariant) => {
 root?.unmount();
 document.documentElement.lang='zh-CN';
 const holder=document.createElement('div'); document.body.replaceChildren(holder); root=createRoot(holder);
 const cases = [
 ['default',{}],['color-only',{color:'danger'}],['variant-only',{variant:'outlined'}],['solid',{variant:'solid'}],
 ['primary',{type:'primary'}],['explicit-default',{type:'default'}],['danger',{danger:true}],
 ['pair',{color:'danger',variant:'outlined'}],['ghost',{ghost:true,color:'danger',variant:'solid'}],
 ['square',{shape:'square'}],['space',{autoInsertSpace:true}],['loading',{loading:true}],['loading-local',{loading:{icon:'LOCAL'}}],
 ];
 const items=cases.map(([id,p])=>h(Button,{...p,key:id,id:'btn78-'+id},'保存'));
 items.push(h(ConfigProvider,{key:'reset',button:{}},h(Button,{id:'btn78-reset'},'保存')));
 items.push(h(ConfigProvider,{key:'clear',button:{styles:{root:{background:'red'},icon:{border:'2px solid red'},content:{font:'italic 700 20px serif'}}}},h(Button,{id:'btn78-clear-parts',icon:h(InfoCircleOutlined),styles:{root:{backgroundColor:''},icon:{borderLeftColor:''},content:{fontWeight:''}}},'Clear')));
 const algorithms={default:theme.defaultAlgorithm,dark:theme.darkAlgorithm,compact:theme.compactAlgorithm,'dark-compact':[theme.darkAlgorithm,theme.compactAlgorithm],custom:theme.defaultAlgorithm,rtl:theme.defaultAlgorithm};
 const settings={algorithm:algorithms[mode],...(mode==='custom'?{token:{colorPrimary:'#8752b8',controlHeight:36}}:{})};
 const live=h(ConfigProvider,{variant:searchVariant,button:{...defaults,classNames:provider,styles}},[
 h(Input.Search,{key:'false-search',id:'btn78-false-search'}),
 h(ConfigProvider,{key:'solid-search',button:{variant:'solid',classNames:provider,styles:({props:p})=>({root:{fontWeight:p.disabled?'600':'500'},icon:{opacity:'0.7'},content:{letterSpacing:'0.2px'}})}},h(Input.Search,{id:'btn78-solid-search'})),
 h(Button,{key:'live',id:'btn78-live',disabled,style:{},classNames:({props:p})=>({root:'local78-'+!!p.disabled}),styles:({props:p})=>({...clear,root:{...clear.root,outlineOffset:'2px'}})},'实时状态'),
 h(Input.Search,{key:'search',id:'btn78-search',disabled,enterButton:true,styles:{button:{root:{borderTopColor:'',paddingLeft:''}}}}),
 h(Input.Search,{key:'clone',id:'btn78-clone-search',enterButton:h(Button,{id:'btn78-clone',styles:clear},'克隆')}),
 h(Button,{key:'theme',id:'btn78-theme-'+mode+'-button'},'保存'),
 h(Button,{key:'theme-disabled',id:'btn78-theme-'+mode+'-disabled',disabled:true},'禁用'),
 ]);
 flushSync(()=>root.render(h(ConfigProvider,{theme:settings,direction:mode==='rtl'?'rtl':undefined},[h(ConfigProvider,{key:'defaults',button:defaults},items),h(React.Fragment,{key:'live'},live)])));
};`,
    },
    bundle: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  }).then((result) => {
    const output = result.outputFiles[0]?.text;
    if (!output) throw Error("missing pinned Button defaults oracle");
    return output;
  });
  return bundle;
}
async function native(page: Page, disabled = false, mode = "default", searchVariant?: string) {
  await page.goto("about:blank");
  await page.addScriptTag({ content: await nativeBundle() });
  await page.evaluate(
    ({ disabled, mode, searchVariant }) =>
      (
        globalThis as unknown as {
          buttonProviderOracle: (d: boolean, m: string, v?: string) => void;
        }
      ).buttonProviderOracle(disabled, mode, searchVariant),
    { disabled, mode, searchVariant },
  );
}
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  const response = await page.goto("/components/button?audit=provider&csp=strict");
  expect(response?.status()).toBe(200);
  expect(await page.title()).toContain("Button");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(
    page.getByRole("heading", { name: "Provider 默认值与局部覆盖", exact: true }),
  ).toBeVisible();
  return errors;
}
async function css(page: Page, selector: string) {
  return page.locator(selector).evaluate((node, properties) => {
    for (const animation of node.getAnimations())
      if (animation instanceof CSSTransition) animation.finish();
    const computed = getComputedStyle(node);
    return Object.fromEntries(properties.map((name) => [name, computed.getPropertyValue(name)]));
  }, properties);
}
async function compare(page: Page, oracle: Page, selector: string, nativeSelector = selector) {
  expect(await css(page, selector), selector).toEqual(await css(oracle, nativeSelector));
}

test("Button Provider complete defaults follow fixed native priority and content rules @smoke", async ({
  page,
  context,
}) => {
  const errors = await open(page);
  const oracle = await context.newPage();
  await native(oracle);
  for (const id of [
    "default",
    "color-only",
    "variant-only",
    "solid",
    "primary",
    "explicit-default",
    "danger",
    "pair",
    "ghost",
    "square",
    "space",
    "loading",
    "loading-local",
    "reset",
  ])
    await compare(page, oracle, `#btn78-${id}`);
  await expect(page.locator("#btn78-default [data-antgo-btn-spaced]")).toHaveAttribute(
    "data-antgo-btn-spaced",
    "false",
  );
  await expect(page.locator("#btn78-space [data-antgo-btn-spaced]")).toHaveAttribute(
    "data-antgo-btn-spaced",
    "true",
  );
  await expect(
    page.locator("#btn78-loading [data-antgo-part~='button-loading-icon'] svg[data-icon='reload']"),
  ).toHaveCount(1);
  await expect(
    page.locator("#btn78-loading-local [data-antgo-part~='button-loading-icon']"),
  ).toHaveText("LOCAL");
  await compare(page, oracle, "#btn78-clear-parts");
  await compare(
    page,
    oracle,
    "#btn78-clear-parts [data-antgo-button-part='icon']",
    "#btn78-clear-parts .ant-btn-icon",
  );
  await compare(
    page,
    oracle,
    "#btn78-clear-parts [data-antgo-button-part='content']",
    "#btn78-clear-parts > span:not(.ant-btn-icon)",
  );
  expect(errors).toEqual([]);
});

test("Button registered callbacks and CSSOM clears match native before and after model updates", async ({
  page,
  context,
}) => {
  const errors = await open(page);
  const oracle = await context.newPage();
  await native(oracle);
  for (const selector of ["#btn78-live", "#btn78-search-search-button", "#btn78-clone"])
    await compare(
      page,
      oracle,
      selector,
      selector === "#btn78-search-search-button" ? "#btn78-search + button" : selector,
    );
  await expect(page.locator("#btn78-live")).toHaveClass(
    /provider78-purple-filled-round-middle-false-false/,
  );
  await page.locator("#btn78-toggle").click();
  await native(oracle, true);
  await expect(page.locator("#btn78-live")).toBeDisabled();
  await expect(page.locator("#btn78-live")).toHaveClass(
    /provider78-purple-filled-round-middle-true-false/,
  );
  for (const selector of ["#btn78-live", "#btn78-search-search-button"])
    await compare(
      page,
      oracle,
      selector,
      selector === "#btn78-search-search-button" ? "#btn78-search + button" : selector,
    );
  await page.locator("#btn78-toggle").click();
  await expect(page.locator("#btn78-live")).toBeEnabled();
  await expect(page.locator("#btn78-live")).not.toHaveClass(/local78-true/);
  expect(errors).toEqual([]);
});

test("Search standard Button resolves Provider callback through live variant changes", async ({
  page,
}) => {
  const errors = await open(page);
  const button = page.locator("#btn78-search-search-button");
  await expect(button).toHaveClass(/provider78-primary-solid-round-middle-false-false/);
  await page.locator("#btn78-variant-filled").click();
  await expect(button).toHaveClass(/provider78-primary-text-round-middle-false-false/);
  await expect(button).not.toHaveClass(/provider78-primary-solid/);
  await page.locator("#btn78-toggle").click();
  await expect(button).toHaveClass(/provider78-primary-text-round-middle-true-false/);
  await page.locator("#btn78-variant-reset").click();
  await expect(button).toHaveClass(/provider78-primary-solid-round-middle-true-false/);
  expect(errors).toEqual([]);
});

test("Button callback selects delayed loading and survives real HTTP Region restore", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.locator("#btn78-delayed")).toHaveClass(
    /provider78-purple-filled-round-middle-false-true/,
  );
  await expect(page.locator("#btn78-region")).toHaveClass(
    /provider78-purple-filled-round-middle-false-true/,
  );
  const response = page.waitForResponse((r) =>
    r.url().endsWith("/actions/button-provider-refresh"),
  );
  await page.locator("#btn78-refresh").click();
  expect((await response).status()).toBe(200);
  await expect(page.locator("#btn78-region")).toHaveClass(
    /provider78-purple-filled-round-middle-false-true/,
  );
  await expect(
    page.locator("#btn78-region [data-antgo-part~='button-loading-icon'] svg[data-icon='reload']"),
  ).toHaveCount(1);
  expect(await page.locator('style[data-antgo-component-style="btn78-region"]').count()).toBe(1);
  expect(errors).toEqual([]);
});

for (const mode of ["dark", "compact", "dark-compact", "custom", "rtl"]) {
  test(`Button Provider defaults and callback theme isolation: ${mode}`, async ({
    page,
    context,
  }) => {
    const errors = await open(page);
    const oracle = await context.newPage();
    await native(oracle, false, mode);
    for (const suffix of ["button", "disabled"])
      await compare(page, oracle, `#btn78-theme-${mode}-${suffix}`);
    expect(errors).toEqual([]);
  });
}

test("Search false EnterButton inherits Provider appearance and restores it after local variants", async ({
  page,
  context,
}) => {
  const errors = await open(page);
  const oracle = await context.newPage();
  await native(oracle);
  const button = page.locator("#btn78-false-search-search-button");
  await expect(button).toHaveClass(/provider78-purple-filled-round-middle-false-false/);
  await compare(page, oracle, "#btn78-false-search-search-button", "#btn78-false-search + button");
  await compare(page, oracle, "#btn78-solid-search-search-button", "#btn78-solid-search + button");
  await page.locator("#btn78-variant-filled").click();
  await native(oracle, false, "default", "filled");
  await expect(button).toHaveClass(/provider78-default-text-round-middle-false-false/);
  await expect(button).not.toHaveClass(/ant-btn-color-purple/);
  await compare(page, oracle, "#btn78-false-search-search-button", "#btn78-false-search + button");
  await page.locator("#btn78-variant-reset").click();
  await native(oracle);
  await expect(button).toHaveClass(/provider78-purple-filled-round-middle-false-false/);
  await expect(button).not.toHaveClass(/ant-btn-variant-text/);
  await compare(page, oracle, "#btn78-false-search-search-button", "#btn78-false-search + button");
  expect(errors).toEqual([]);
});
