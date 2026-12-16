export const imageNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Image,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {domSnapshot} from '../../internal/browser/shared/dom-events';
const h=React.createElement,events=[],base='/fixtures/image-audit/';
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const dom=(name,event)=>{
 const snapshot=domSnapshot(event.currentTarget,event.nativeEvent);
 snapshot.currentTargetID=event.currentTarget.id||'';
 log(name,snapshot);
};
const input=(id,value)=>h('input',{id,type:'text',defaultValue:value,'aria-label':id});
const frame=(id,node)=>h('div',{id:id+'-frame',key:id,className:'',style:{boxSizing:'content-box'}},node);
const callbacks=name=>({onOpenChange:open=>log(name+'/open',open),afterOpenChange:open=>log(name+'/after',open),onTransform:info=>log(name+'/transform',info),classNames:{root:'local-popup',body:'local-body',actions:'local-actions'},styles:{body:{outlineColor:'rgb(30, 60, 90)'},actions:{borderRadius:'8px'}}});
function View({profile}){
 const[opened,setOpened]=React.useState(false),[version,setVersion]=React.useState(0),[alive,setAlive]=React.useState(true);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'image-audit'}},image:{className:'provider-image',classNames:{root:'provider-root',image:'provider-img',cover:'provider-cover'},styles:{root:{letterSpacing:'0.2px'},image:{outlineColor:'rgb(80, 100, 130)'},cover:{fontWeight:600}},fallback:base+'red160x90.svg'}};
 let children;
 if(profile==='presentation'){
  children=[frame('image-basic',h(Image,{id:'image-basic',src:base+'blue120x80.svg',width:120,height:80,alt:'Blue tile',className:'caller-image',rootClassName:'caller-root',preview:false,style:{objectFit:'cover',borderRadius:'4px'},wrapperStyle:{outlineColor:'rgb(30, 60, 90)'},classNames:{root:'local-root',image:'local-img'}})),frame('image-loading',h(Image,{id:'image-loading',src:base+'slow120x80.svg',width:120,height:80,alt:'Slow tile',preview:false,onLoad:event=>dom('loading/load',event),placeholder:input('image-placeholder-input','Placeholder draft')})),frame('image-fallback',h(Image,{id:'image-fallback',src:base+'missing.svg',fallback:base+'green80x120.svg',width:80,height:120,alt:'Fallback tile',preview:false,onError:event=>dom('fallback/error',event)})),frame('image-progress',h(Image,{id:'image-progress',width:120,height:80,className:'caller-image',rootClassName:'caller-root',placeholder:{progress:{percent:35}},classNames:{root:'ignored-local-root',placeholder:{progress:{root:'ignored-progress',content:'ignored-content',rail:'ignored-rail',indicator:'ignored-indicator'}}},styles:{root:{outlineColor:'rgb(30, 60, 90)'},placeholder:{progress:{root:{borderRadius:'6px'},rail:{height:'7px'},indicator:{fontWeight:600}}}}}))];
 }else if(profile==='preview'){
  const preview={...callbacks('preview'),src:base+'green80x120.svg',cover:{placement:'bottom',coverNode:h('strong',{id:'image-preview-cover'},'Open preview')},actionsRender:origin=>h('div',{id:'image-preview-actions-wrapper'},origin,input('image-action-note','Action draft'))};
  children=[frame('image-preview',h(Image,{id:'image-preview',src:base+'blue120x80.svg',width:120,height:80,alt:'Preview source',preview,onClick:event=>dom('preview/click',event),onKeyDown:event=>dom('preview/key',event)})),frame('image-controlled',h(Image,{id:'image-controlled',src:base+'red160x90.svg',width:160,height:90,alt:'Controlled source',preview:{...callbacks('controlled'),open:false}}))];
 }else{
  provider.direction='rtl';
  // Go BindCurrent is the internal index source; a fixed controlled current would refuse thumbnail changes.
  const preview={...callbacks('group'),open:opened,onOpenChange:(open,info)=>{log('group/open',{open,current:info.current});setOpened(open);},onChange:(next,previous)=>log('group/change',{current:next,previous}),actionsRender:origin=>h('div',{id:'image-group-actions-wrapper'},origin,input('image-group-note','Group draft'),h(Button,{id:'image-group-refresh',onClick:()=>setVersion(1)},'Refresh group'),h(Button,{id:'image-group-remove',onClick:()=>setAlive(false)},'Remove group'))};
  children=[h('div',{id:'image-group-region',key:'region'},alive?h(React.Fragment,null,h('span',{id:'image-group-revision'},String(version)),h(Image.PreviewGroup,{preview},h(Image,{id:'image-group-blue',src:base+'blue120x80.svg',width:120,height:80,alt:'Blue group'}),h(Image,{id:'image-group-green',src:base+'green80x120.svg',width:80,height:120,alt:'Green group'}),h(Image,{id:'image-group-disabled',src:base+'red160x90.svg',width:160,height:90,alt:'No preview',preview:false}))):h('div',{id:'image-group-removed'},'Removed'))];
 }
 return h(ConfigProvider,provider,...children);
}
function place(env){
 document.documentElement.lang=env.lang;
 for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);
 document.body.style.minHeight=env.documentHeight+'px';
 const host=document.getElementById('holder');
 let spacer=document.getElementById('image-native-spacer');if(!spacer){spacer=document.createElement('div');spacer.id='image-native-spacer';host.before(spacer);}
 spacer.style.height='0px';host.style.marginLeft='0px';
 for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);
 host.style.width=env.width+'px';const rect=host.getBoundingClientRect();
 spacer.style.height=(env.y-rect.y)+'px';host.style.marginLeft=(env.x-rect.x)+'px';
}
window.imageOracle={events,place,mount(profile,env){
 // The Region, revision and removal marker use the host's box model.
 if(profile==='group'){
  const style=document.createElement('style');
  const wrappers=['#image-group-region','#image-group-revision','#image-group-removed'];
  style.textContent=wrappers.flatMap(selector=>['','::before','::after'].map(pseudo=>selector+pseudo)).join(',')+'{box-sizing:border-box}';
  document.head.append(style);
 }
 place(env);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));
}};
`;
