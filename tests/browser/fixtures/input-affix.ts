import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page } from "../../../tools/web/testing";

// The 6.6.7 captures predate renderable zero affixes and disabled allowClear.
// Keep their original inputs and measure the affected branches with locked antd.
type Fields = {
  prefix?: unknown;
  suffix?: unknown;
  allowClear?: boolean | { disabled?: boolean; clearIcon?: unknown };
};
export type AffixCase = {
  input?: Fields;
  provider?: { input?: Fields };
  textarea?: Fields;
};
export function changedAffix(row: AffixCase) {
  const props = row.input ?? row.textarea;
  const clear = props?.allowClear;
  const provider = row.provider?.input?.allowClear;
  const icon = typeof clear === "object" ? clear?.clearIcon : undefined;
  return (
    props?.prefix === 0 ||
    props?.suffix === 0 ||
    (typeof provider === "object" && provider?.disabled && clear === true) ||
    (typeof clear === "object" &&
      clear !== null &&
      (clear.disabled === true || icon === null || icon === false || icon === "" || icon === 0))
  );
}

let bundle: Promise<string> | undefined;
async function nativeBundle() {
  const dir = path.resolve(__dirname, "../../../tools/web");
  const require = createRequire(path.join(dir, "package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  bundle ??= build({
    stdin: {
      resolveDir: dir,
      contents: `
        import {createElement as h} from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {renderToString} from 'react-dom/server.browser';
        import {ConfigProvider,Input} from 'antd';
        import {CloseCircleFilled} from '@ant-design/icons';
        const root=createRoot(document.getElementById('mount'));
        window.renderAffix=({row,kind})=>{
          const area=kind==='textarea', count=kind==='count';
          const props={id:'native-input',defaultValue:area?'TextArea73':count?'A😀B':'native draft',...row.input,...row.textarea};
          const provider=row.provider||{};
          const icon=provider.input?.allowClear?.clearIcon;
          if(icon?.$node==='span')provider.input.allowClear.clearIcon=h('span',null,icon.text);
          // AntGo uses the standard SVG for empty icons instead of rc-input's text glyph.
          if([null,false,''].includes(props.allowClear?.clearIcon))props.allowClear.clearIcon=h(CloseCircleFilled);
          if(props.count?.show?.$show==='constant'){
            const result=props.count.show.result;
            props.count.show=()=>result;
          }
          const key=area?'native-textarea73':'native-input-'+kind;
          if(area){
            const calls=window.textareaCalls=[];
            props.onChange=e=>calls.push({kind:"change",targetValue:e.target.value});
            props.onClear=()=>calls.push({kind:"clear"});
            props.onResize=({width,height})=>calls.push({kind:"resize",size:{width,height}});
          }
          const view=()=>{
          const host=h('div',{id:'native-host',style:area?{width:600}:{width:600,fontFamily:'Courier',fontSize:27,lineHeight:2,color:'rgb(1,2,3)'}},
            h('div',{id:'native-input-holder'},h(area?Input.TextArea:Input,props)));
          return h(ConfigProvider,{...provider,theme:{hashed:false,cssVar:{key}}},host);
          };
          window.patchTextArea=patch=>{Object.assign(props,patch.textarea);flushSync(()=>root.render(view()));};
          const tree=view();
          const html=renderToString(tree);
          flushSync(()=>root.render(tree));
          return html;
        };
      `,
    },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}

type Vector = { row: AffixCase; kind: "semantics" | "count" | "textarea" };
export async function affixPage(page: Page, vector: Vector) {
  const browser = page.context().browser();
  if (!browser) throw Error("Input reference requires a browser");
  const oracle = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    javaScriptEnabled: true,
  });
  try {
    await oracle.setContent(
      '<!doctype html><html lang="en"><body><div id="mount"></div></body></html>',
    );
    await oracle.addScriptTag({ content: await nativeBundle() });
    const html = await oracle.evaluate(
      (arg) => (window as unknown as { renderAffix(v: Vector): string }).renderAffix(arg),
      vector,
    );
    await oracle.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    return { oracle, html };
  } catch (error) {
    await oracle.close();
    throw error;
  }
}

export async function affixHTML(page: Page, vector: Vector) {
  const { oracle, html } = await affixPage(page, vector);
  await oracle.close();
  return html;
}

export async function affixPresentation(page: Page, row: AffixCase, kind: "semantics" | "count") {
  const { oracle, html } = await affixPage(page, { row, kind });
  try {
    const settledCSR = await oracle.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>("#native-input");
      const host = document.getElementById("native-host");
      if (!input || !host) throw Error("Missing native input reference");
      const root = input.closest(".ant-input-affix-wrapper") ?? input;
      const css = (node: Element, pseudo?: string) => {
        const style = getComputedStyle(node, pseudo);
        return Object.fromEntries(
          [...style, "overflow", "border-radius"].map((key) => [key, style.getPropertyValue(key)]),
        );
      };
      const attributes = (node: Element) =>
        Object.fromEntries([...node.attributes].map((a) => [a.name, a.value]));
      const part = (target: string, node: Element, index = 0) => ({
        target,
        index,
        tag: node.tagName,
        attributes: attributes(node),
        text: node.textContent ?? "",
        computed: css(node),
        before: css(node, "::before"),
        after: css(node, "::after"),
        rect: node.getBoundingClientRect().toJSON() as Record<string, number>,
      });
      const parts = [part("root", root), part("input", input)];
      for (const [target, suffix] of Object.entries({
        prefix: "prefix",
        suffix: "suffix",
        clear: "clear-icon",
        count: "show-count-suffix",
      }))
        root.querySelectorAll(`.ant-input-${suffix}`).forEach((node, i) => {
          parts.push(part(target, node, i));
        });
      const children = (el: Element) =>
        [...el.childNodes].map((n) => ({
          nodeType: n.nodeType,
          tag: n instanceof Element ? n.tagName : null,
          text: n.nodeType === Node.TEXT_NODE ? n.textContent : null,
        }));
      return {
        rootIsInput: root === input,
        rootHTML: root.outerHTML,
        parts,
        input: {
          value: input.value,
          selectionStart: input.selectionStart,
          selectionEnd: input.selectionEnd,
          selectionDirection: input.selectionDirection,
          focused: document.activeElement === input,
          focusVisible: input.matches(":focus-visible"),
          UTF16CodeUnits: Array.from({ length: input.value.length }, (_, i) =>
            input.value.charCodeAt(i),
          ),
          maxLength: input.maxLength,
        },
        clear: [...root.querySelectorAll<HTMLButtonElement>(".ant-input-clear-icon")].map(
          (node) => ({
            text: node.textContent,
            tabIndex: node.tabIndex,
            tabIndexAttribute: node.getAttribute("tabindex"),
            disabled: node.disabled,
            visibility: getComputedStyle(node).visibility,
            display: getComputedStyle(node).display,
          }),
        ),
        svg: [...root.querySelectorAll("svg,svg *")].map((node) => ({
          tag: node.tagName,
          attributes: attributes(node),
        })),
        directChildren: children(root),
        suffixChildren: [...root.querySelectorAll(".ant-input-suffix")].map(children),
        host: {
          rect: host.getBoundingClientRect().toJSON() as Record<string, number>,
          computed: css(host),
        },
        observations: { calls: [] },
      };
    });
    return { settledCSR, productionSSR: { html } };
  } finally {
    await oracle.close();
  }
}
