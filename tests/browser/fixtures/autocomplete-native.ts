export const autocompleteNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {AutoComplete,Input,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const choices=()=>[{value:'Alpha',label:'Alpha label'},{value:'Beta',label:'Beta label'},{value:'Disabled',label:'Disabled label',disabled:true}];
const wrap=(id,child)=>h('div',{'data-audit-ac':id,key:id,style:{width:'320px',maxWidth:'100%'}},child);
function Scene({profile}){
 const[value,setValue]=React.useState(),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const refs=React.useRef({});
 const base=id=>({id,ref:r=>{refs.current[id]=r},options:choices(),placeholder:'Type or choose',virtual:false,style:{width:'320px',maxWidth:'100%'},onChange:(value,option)=>{log(id+'/change',{value:value===undefined?null:value,option:computedValue(option)});if(id==='ac-free')setValue(value)},onSelect:(value,option)=>log(id+'/select',{value:computedValue(value),option:computedValue(option)}),onSearch:search=>log(id+'/search',{search}),onClear:()=>log(id+'/clear',{})});
 let children=[];
 if(profile==='free'){
  children=['ac-free','ac-filtered','ac-controlled','ac-isolated','ac-object','ac-empty','ac-empty-content','ac-provider-clear'].map(id=>{
   const p=base(id);
   if(id==='ac-free')Object.assign(p,{value,allowClear:true});
   if(id==='ac-filtered')p.showSearch={filterOption:(input,option)=>String(option.label).toLowerCase().includes(input.toLowerCase())};
   if(id==='ac-controlled')p.value='held';
   if(id==='ac-isolated')p.defaultValue='Alpha';
   if(id==='ac-object')Object.assign(p,{defaultValue:'Alpha',allowClear:{}});
   if(id==='ac-empty'||id==='ac-empty-content'){p.options=[];p.open=true;if(id==='ac-empty-content')p.notFoundContent='Nothing found';}
   if(id==='ac-provider-clear')return wrap(id,h(ConfigProvider,{autoComplete:{allowClear:{clearIcon:'CLR',label:'Reset entry',tabIndex:-1}}},h(AutoComplete,{...p,defaultValue:'Alpha'})));
   return wrap(id,h(AutoComplete,p));
  });
 }else if(profile==='keyboard'){
  children=['ac-backfill','ac-no-backfill'].map(id=>wrap(id,h(AutoComplete,{...base(id),backfill:id==='ac-backfill'})));
 }else if(profile==='custom'){
  for(const id of ['ac-custom-input','ac-custom-area','ac-custom-owned']){
   const p={...base(id),classNames:{input:'ac-local-input',popup:{root:'ac-local-popup'}},styles:{input:{letterSpacing:'0.4px'}}};
   const change=e=>log(id+'/child-change',{value:e.target.value});
   let child;
   if(id==='ac-custom-area')child=h(Input.TextArea,{id:'own-area',rows:2,placeholder:'Child area',onChange:change});
   else{const c={id:'own-input',prefix:'P',placeholder:'Child input',onChange:change};if(id==='ac-custom-owned'){Object.assign(c,{id:'own-controlled',value:'child-owned',disabled:false});Object.assign(p,{defaultValue:'parent-value',disabled:true});}child=h(Input,c);}
   children.push(wrap(id,h(AutoComplete,p,child)));
   if(id==='ac-custom-input')children.push(h(Button,{id:'ac-custom-focus',key:'focus',onClick:()=>refs.current[id].focus()},'Focus'),h(Button,{id:'ac-custom-blur',key:'blur',onClick:()=>refs.current[id].blur()},'Blur'));
  }
 }else{
  children=[h(Button,{id:'ac-form-refresh',key:'refresh',onClick:()=>setRevision('1')},'Refresh'),h(Button,{id:'ac-form-remove',key:'remove',onClick:()=>setAlive(false)},'Remove'),h('div',{id:'ac-form-region',key:'region'},alive?h(React.Fragment,null,h('span',{id:'ac-form-revision'},revision),h(Form,{name:'ac-form-owner',initialValues:{queries:[{text:''}]},layout:'vertical',onValuesChange:(changedValues,allValues)=>log('values',{changedValues:computedValue(changedValues),allValues:computedValue(allValues)}),onFinish:values=>log('finish',{values})},wrap('ac-form',h(Form.Item,{name:['queries',0,'text'],label:'Query',valuePropName:'value',normalize:value=>value.trim()},h(AutoComplete,base('ac-form')))),h(Button,{id:'ac-form-submit',htmlType:'submit'},'Submit'),h(Button,{id:'ac-form-reset',htmlType:'reset'},'Reset'))):h('div',{id:'ac-form-removed'},'Removed'))];
 }
 return h('div',{id:'autocomplete-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'720px',maxWidth:'100%'}},...children);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'autocomplete-audit'}}};
 if(profile==='free')provider.select={allowClear:true};
 if(profile==='custom'){const classNames={};for(const part of ['root','prefix','input','placeholder','content','clear','popup.root','popup.list','popup.listItem']){const path=part.split('.');if(path.length===1)classNames[part]='ac-provider-'+part;else(classNames[path[0]]??={})[path[1]]='ac-provider-'+part.replace('.','-');}Object.assign(provider,{direction:'rtl',select:{classNames,styles:{root:{letterSpacing:'0.2px'},popup:{listItem:{fontWeight:'500'}}}}});}
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.autocompleteOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
