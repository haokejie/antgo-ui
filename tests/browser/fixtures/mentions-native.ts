export const mentionsNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Mentions,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[],focusEvents=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
for(const name of ['focus','blur'])document.addEventListener(name,event=>{const node=event.target;if(node instanceof HTMLTextAreaElement&&node.id.startsWith('mn-'))focusEvents.push({type:name,id:node.id,start:node.selectionStart,end:node.selectionEnd})},true);
const choices=()=>[{value:'alice',label:'Alice label'},{value:'alfred',label:'Disabled label',disabled:true},{value:'allen',label:'Allen label'},{value:'bob',label:'Bob label'}];
const wrap=(id,child)=>h('div',{'data-audit-mn':id,key:id,style:{width:'360px',maxWidth:'100%'}},child);
function Scene({profile}){
 const[value,setValue]=React.useState('Hello '),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const base=id=>({id,options:choices(),placeholder:'Type @ to mention',rows:2,popupClassName:'popup-'+id,style:{width:'360px',maxWidth:'100%'},onChange:value=>{log(id+'/change',{value});if(id==='mn-basic')setValue(value)},onSearch:(text,prefix)=>log(id+'/search',{text,prefix}),onSelect:(option,prefix)=>log(id+'/select',{option:computedValue(option),prefix}),onClear:()=>log(id+'/clear',{})});
 let children=[];
 if(profile==='basic')children=[wrap('mn-basic',h(Mentions,{...base('mn-basic'),value,allowClear:true}))];
 else if(profile==='caret')children=[wrap('mn-caret',h(Mentions,{...base('mn-caret'),defaultValue:'头😀\\n@al 后文',placement:'top',rows:3})),wrap('mn-multi',h(Mentions,{...base('mn-multi'),prefix:['@@','#'],split:'::'}))];
 else if(profile==='states'){
  children=['mn-loading','mn-clear','mn-clear-disabled','mn-readonly','mn-rich'].map(id=>{
   const p=base(id);
   if(id==='mn-loading')p.loading=true;
   if(id==='mn-clear')Object.assign(p,{defaultValue:'@alice ',autoSize:{minRows:2,maxRows:3}});
   if(id==='mn-clear-disabled')Object.assign(p,{defaultValue:'@alice ',allowClear:{disabled:true}});
   if(id==='mn-readonly')Object.assign(p,{defaultValue:'@alice readonly',readOnly:true});
   if(id==='mn-rich'){p.options=[{value:'alice',label:h('strong',{'data-rich-mention':'alice'},'Alice Go label')}];delete p.onSelect;}
   return wrap(id,h(Mentions,p));
  });
 }else{
  children=[h(Button,{id:'mn-form-refresh',key:'refresh',onClick:()=>setRevision('1')},'Refresh'),h(Button,{id:'mn-form-remove',key:'remove',onClick:()=>setAlive(false)},'Remove'),h('div',{id:'mn-form-region',key:'region'},alive?h(React.Fragment,null,h('span',{id:'mn-form-revision'},revision),h(Form,{name:'mn-form-owner',initialValues:{entries:[{message:''}]},layout:'vertical',onValuesChange:(changedValues,allValues)=>log('values',{changedValues:computedValue(changedValues),allValues:computedValue(allValues)}),onFinish:values=>log('finish',{values})},wrap('mn-form',h(Form.Item,{name:['entries',0,'message'],label:'Message',normalize:value=>value.trim(),hasFeedback:true,validateStatus:'warning'},h(Mentions,base('mn-form')))),h(Button,{id:'mn-form-submit',htmlType:'submit'},'Submit'),h(Button,{id:'mn-form-reset',htmlType:'reset'},'Reset'))):h('div',{id:'mn-form-removed'},'Removed'))];
 }
 return h('div',{id:'mentions-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'720px',maxWidth:'100%'}},...children);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'mentions-audit'}}};
 if(profile==='caret')provider.direction='rtl';
 if(profile==='states')provider.mentions={allowClear:true,variant:'filled',classNames:{root:'mn-provider-root',textarea:'mn-provider-textarea',popup:'mn-provider-popup',suffix:'mn-provider-suffix'},styles:{root:{letterSpacing:'0.2px'},popup:{minWidth:'180px'}}};
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.mentionsOracle={events,focusEvents,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
