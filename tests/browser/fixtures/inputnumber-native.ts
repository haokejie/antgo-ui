export const inputNumberNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {renderToString} from 'react-dom/server.browser';
import {flushSync} from 'react-dom';
import {InputNumber,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[],refs={};
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const dom=e=>({type:e.type,targetID:e.target?.id||'',currentTargetID:e.currentTarget?.id||'',relatedTargetID:e.relatedTarget?.id||'',key:e.key,code:e.code,altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,repeat:e.repeat,defaultPrevented:e.defaultPrevented});
const props=id=>({id,key:id,'aria-label':id,ref:node=>{refs[id]=node;},onChange:value=>log(id+'/change',{value}),onInput:text=>log(id+'/input',text),onStep:(value,info)=>log(id+'/step',{value,...info}),onPressEnter:e=>log(id+'/enter',dom(e))});
function View({profile}){
 const [value,setValue]=React.useState(4),[updated,setUpdated]=React.useState(false),[removed,setRemoved]=React.useState(false);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'inputnumber-audit'}}};let body;
 if(profile==='numeric'){
  body=[h(InputNumber,{...props('inputnumber-numeric'),defaultValue:2,min:0,max:5,step:0.5}),h(InputNumber,{...props('inputnumber-controlled'),value:3,min:0,max:10}),h(InputNumber,{id:'inputnumber-null','aria-label':'inputnumber-null',value:null,keyboard:false})];
 }else if(profile==='presentation'){
  provider.direction='rtl';provider.inputNumber={variant:'filled',className:'inputnumber-provider',classNames:{root:'provider-root',prefix:'provider-prefix',suffix:'provider-suffix',input:'provider-input',actions:'provider-actions'},styles:{input:{textAlign:'center'},actions:{color:'rgb(90, 60, 130)'}}};
  body=[h(InputNumber,{...props('inputnumber-precise'),stringMode:true,defaultValue:'1.0000000000000001',step:'0.0000000000000001',prefix:'¥',suffix:'元',style:{width:'260px'},classNames:{input:'local-input',suffix:'local-suffix'},styles:{suffix:{color:'rgb(70, 100, 120)'}}}),h(InputNumber,{...props('inputnumber-spinner'),mode:'spinner',defaultValue:3,min:0,max:9,variant:'outlined',size:'small',prefix:'#',suffix:'件',style:{width:'240px'}}),h(InputNumber,{id:'inputnumber-readonly','aria-label':'inputnumber-readonly',defaultValue:4,readOnly:true})];
 }else{
  const p={...props('inputnumber-model'),value,onChange:next=>{log('inputnumber-model/change',{value:next});setValue(next);},min:0,max:20,style:{width:'260px'},prefix:h(Input,{id:'inputnumber-prefix-draft',key:'prefix-draft','aria-label':'prefix draft',defaultValue:updated?'new server default':'prefix draft',style:{width:'96px'}}),suffix:'kg',size:updated?'large':undefined,placeholder:updated?'Updated amount':undefined};
  body=[h('div',{id:'inputnumber-audit-region',key:'region'},removed?h('div',{id:'inputnumber-removed'},'Removed'):h(InputNumber,p)),h(Button,{id:'inputnumber-set',key:'set',onClick:()=>setValue(9)},'Set 9'),h(Button,{id:'inputnumber-focus',key:'focus',onClick:()=>refs['inputnumber-model'].focus({cursor:'all',preventScroll:true})},'Focus amount'),h(Button,{id:'inputnumber-blur',key:'blur',onClick:()=>refs['inputnumber-model'].blur()},'Blur amount'),h(Button,{id:'inputnumber-refresh',key:'refresh',onClick:()=>setUpdated(true)},'Refresh'),h(Button,{id:'inputnumber-remove',key:'remove',onClick:()=>setRemoved(true)},'Remove')];
 }
 return h(ConfigProvider,provider,...body);
}
function place(env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);for(const[n,v]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(n,v);}
window.inputNumberOracle={events,ssrRanges:{},mount(profile,env){place(env);const doc=new DOMParser().parseFromString(renderToString(h(View,{profile})),'text/html');this.ssrRanges=Object.fromEntries([...doc.querySelectorAll('input[id]')].map(node=>[node.id,{start:node.selectionStart,end:node.selectionEnd,direction:node.selectionDirection}]));flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));}};
`;
