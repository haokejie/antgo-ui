import path from "node:path";
import { build, type Page } from "../../tools/web/testing";

type Family = "avatar" | "card-tabs" | "card" | "progress" | "badge";
type Vector = { family: Family; input: unknown; html?: string };
let source: Promise<string> | undefined;

// Chromium snapshots cannot predict Gecko's font aliases, subpixel layout or
// transform coordinates. Use the locked antd styles with the upstream fixture's
// own markup, and mount Avatar and tabbed Cards for letter sizing, tab measurement and portals.
async function bundle() {
  const result = await build({
    stdin: {
      contents: `
        import {createElement as h,Fragment} from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {Avatar,Badge,Card,Progress,ConfigProvider,theme} from 'antd';

        const host=document.getElementById('host');
        const seed=document.getElementById('seed');
        let tree;
        function avatarContent(v){
          if(Array.isArray(v))return v.map(avatarContent);
          if(v?.$undefined)return undefined;
          if(!v?.node)return v;
          switch(v.node){
            case 'fragment':return h(Fragment,null,avatarContent(v.children));
            case 'empty-component':return h(()=>null);
            case 'input':return h('input',{defaultValue:v.value});
            case 'span':return h('span',null,v.text);
            case 'svg':return h('svg',{width:16,height:16,viewBox:'0 0 16 16','data-native-svg':'avatar'},h('path',{d:'M2 8h12',stroke:'currentColor'}));
            case 'avatar':case 'group':return avatar(v.node,v);
            default:throw Error('unknown Avatar fixture node '+v.node);
          }
        }
        function avatar(kind,input){
          const props={...input.props};
          for(const key of ['icon','src'])if(key in props)props[key]=avatarContent(props[key]);
          const popover=props.max?.popover;
          if(popover&&'content' in popover){
            props.max={...props.max,popover:{...popover,content:avatarContent(popover.content)}};
          }
          if(input.errorReturn)props.onError=()=>({false:false,true:true,null:null})[input.errorReturn];
          return h(kind==='group'?Avatar.Group:Avatar,props,avatarContent(input.children));
        }
        function tabValue(v,layer='card'){
          if(Array.isArray(v))return v.map(item=>tabValue(item,layer));
          if(!v||typeof v!=='object')return v;
          if(v.$undefined)return undefined;
          if(v.node==='input')return h('input',{id:v.id,'aria-label':v.id,defaultValue:v.value});
          if(v.node==='button')return h('button',{type:'button',id:v.id},v.text);
          if(v.node==='span')return h('span',null,v.text);
          if(v.node)throw Error('unknown Card tab fixture node '+v.node);
          return Object.fromEntries(Object.entries(v).map(([key,value])=>{
            if(value?.$callback==='state'){
              return [key,({props})=>{
                const small=props.size==='small';
                if(key==='classNames'){
                  const extra=layer==='card'?{header:'card-header'}:{item:'tabs-item'};
                  return {root:layer+(small?'-small':'-other'),...extra};
                }
                if(key!=='styles')throw Error('unknown Card tab callback '+key);
                const extra=layer==='card'?{header:{paddingLeft:small?9:17}}:{item:{fontWeight:small?700:400}};
                return {root:{backgroundColor:small?'rgb(21,31,41)':'rgb(221,231,241)'},...extra};
              }];
            }
            return [key,tabValue(value,key==='tabProps'?'tabs':layer)];
          }));
        }
        function directStyles(family,input){
          const props=input.props??{};
          if(family==='badge'){
            if(input.kind==='ribbon')return h(Badge.Ribbon,{prefixCls:props.prefixCls,text:'badge'},h('span'));
            return h(Badge,{prefixCls:props.prefixCls,count:2,scrollNumberPrefixCls:props.scrollNumberPrefixCls},h('span'));
          }
          if(family==='card'){
            if(input.kind==='grid')return h(Card.Grid, {prefixCls:props.prefixCls});
            if(input.kind==='meta')return h(Card.Meta, {prefixCls:props.prefixCls});
            return h(Card,{prefixCls:props.prefixCls,loading:props.loading});
          }
          return h(Progress,{prefixCls:props.prefixCls,type:props.type,percent:50});
        }
        window.displayReference=({family,input,html})=>{
          if(tree)tree.unmount();
          host.replaceChildren();
          const fixedKeys={badge:'native-badge','card-tabs':'native-card-tabs'};
          const key=fixedKeys[family]??'native-'+family+'-scope';
          const config=family==='badge'?input.theme:input.themeConfig;
          const components=Object.fromEntries(Object.entries(config?.components??{}).map(
            ([name,settings])=>[name,settings.token??settings],
          ));
          const algorithm=family==='badge'?input.theme?.algorithm?.[0]:input.theme;
          const resolveAlgorithm=name=>theme[(name??'default')+'Algorithm'];
          const settings={...config,components,algorithm:Array.isArray(algorithm)?algorithm.map(resolveAlgorithm):resolveAlgorithm(algorithm),cssVar:{key},hashed:false};
          let native,attach;
          if(family==='avatar'){
            host.style.cssText='position:relative;width:600px;height:480px;font-family:Courier;font-size:27px;line-height:2;color:rgb(1,2,3)';
            native=h('div',{id:'native-avatar-anchor',style:{position:'absolute',left:280,top:200}},avatar(input.kind,input));
          }else if(family==='progress'&&input.localProvider){
            // Nested themes receive a fresh native css-var key at render time.
            const style={width:input.host?.width??600,fontFamily:'Courier',fontSize:27,lineHeight:2,color:'rgb(1,2,3)'};
            native=h('div',{id:'native-progress-host',style},
              h(ConfigProvider,input.localProvider,h(Progress,{id:'native-progress-root',...input.props})));
          }else if(family==='card-tabs'){
            const style={width:input.host?.width??600,fontFamily:'Courier',fontSize:27,lineHeight:2,color:'rgb(1,2,3)'};
            native=h('div',{id:'native-card-tabs-host',style},
              h(Card,{id:'native-card-root',...tabValue(input.props)},tabValue(input.body)));
          }else{
            native=directStyles(family,input);
            if(family==='card'){
              host.style.cssText='';
              attach=()=>{host.innerHTML=html};
            }else{
              const box=document.createElement('div');
              box.id=family==='badge'?'native-host':'native-progress-host';
              box.style.cssText='width:'+(input.host?.width??600)+'px;font-family:'+(family==='badge'?'"Courier New"':'Courier')+';font-size:27px;line-height:2;color:rgb(1,2,3)';
              box.innerHTML=html;
              attach=()=>host.appendChild(box);
            }
          }
          if(family==='avatar'&&input.localProvider)native=h(ConfigProvider,input.localProvider,native);
          const provider={prefixCls:input.antPrefix,direction:input.direction,...input.provider,theme:settings};
          tree=createRoot(attach?seed:host);
          flushSync(()=>tree.render(h(ConfigProvider,provider,native)));
          attach?.();
        };
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = result.outputFiles[0];
  if (!file) throw Error("missing reference bundle");
  return file.text;
}
const oracles = new WeakMap<Page, Page>();
export async function displayReference(page: Page, vector: Vector) {
  let oracle = oracles.get(page);
  if (!oracle) {
    oracle = await page.context().newPage();
    await oracle.setContent(
      '<!doctype html><html lang="zh-CN"><body><div id="host"></div><div id="seed" hidden></div></body></html>',
    );
    source ??= bundle();
    await oracle.addScriptTag({ content: await source });
    oracles.set(page, oracle);
  }
  const viewport = page.viewportSize();
  const previous = oracle.viewportSize();
  if (viewport && (viewport.width !== previous?.width || viewport.height !== previous.height)) {
    await oracle.setViewportSize(viewport);
  }
  await oracle.evaluate(
    (vector) =>
      (window as unknown as { displayReference: (v: Vector) => void }).displayReference(vector),
    vector,
  );
  await oracle.waitForFunction(() => [...document.images].every((image) => image.complete));
  await oracle.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await oracle.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some((a) => a instanceof CSSTransition && a.playState === "running"),
  );
  return oracle;
}

// Keep the pinned behavior, color and transition assertions. Only fields
// whose computed representation depends on the browser use live measurements.
export function engineCSS(pinned: Record<string, string>, measured: Record<string, string>) {
  const result = { ...pinned };
  for (const name of [
    "font-family",
    "font-size",
    "line-height",
    "width",
    "height",
    "transform",
    "transform-origin",
    "margin-top",
    "inset-inline-start",
    "inset-inline-end",
  ]) {
    if (!Object.hasOwn(pinned, name)) continue;
    const value = measured[name];
    if (value === undefined) throw Error(`missing React CSS field ${name}`);
    result[name] = value;
  }
  return result;
}
