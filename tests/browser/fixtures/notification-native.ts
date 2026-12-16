// Native fixture uses the locked public API; it does not replace timers or motion.
export const notificationNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {notification,ConfigProvider,Input,Button} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
function RendererBody({version}){
 const[value,setValue]=React.useState('Bound seed');
 return h(ConfigProvider,{theme:{token:{colorPrimary:version==='second'?'#531dab':'#1677ff'},cssVar:{prefix:'ant',key:'notification-renderer-inner-vars'}}},h('strong',{id:'notification-renderer-version'},'Server '+version),h(Input,{id:'notification-renderer-input',key:'notification-renderer-input',value,onChange:e=>setValue(e.target.value),style:{width:'160px'},'aria-label':'Renderer draft'}));
}
function Scene({profile}){
 const[revision,setRevision]=React.useState(0),[alive,setAlive]=React.useState(true);
 const cfg={duration:false,stack:false};
 if(profile==='queue')cfg.maxCount=6;
 if(profile==='timer')Object.assign(cfg,{duration:1.6,showProgress:true,stack:{threshold:2}});
 if(profile==='content')cfg.classNames={listContent:'holder-content',title:'holder-title'};
 const[api,holder]=notification.useNotification(cfg);
 const args=(name,placement)=>({key:name,title:name,description:'Body '+name,placement,props:{'data-audit-key':name},onClose:()=>log('close',{}),onClick:()=>log('click',{}),closable:{onClose:()=>log('closable-close',{})}});
 const button=(id,text,onClick)=>h(Button,{id,key:id,onClick},text);
 let controls=[];
 if(profile==='queue'){
  for(const placement of ['top','topLeft','topRight','bottom','bottomLeft','bottomRight'])controls.push(button('notification-open-'+placement,'Open '+placement,()=>api.open(args('place-'+placement,placement))));
  controls.push(button('notification-move','Move same key',()=>api.open({...args('place-topRight','bottomLeft'),title:'Moved topRight'})),button('notification-update','Update same key',()=>api.open({...args('place-topRight','topRight'),title:'Updated topRight'})),button('notification-extra','Exceed maxCount',()=>api.open(args('extra','bottomRight'))),button('notification-destroy','Destroy all',()=>api.destroy()));
 }else if(profile==='timer'){
  for(const name of ['timer-a','timer-b','timer-c'])controls.push(button('notification-open-'+name,'Open '+name,()=>api.open(args(name,'topRight'))));
  controls.push(button('notification-update','Update same timer',()=>api.open({...args('timer-c','topRight'),title:'Updated timer-c'})));
 }else if(profile==='content'){
  const p={...args('draft','topRight'),type:'success',title:'Draft notice',description:h(Input,{id:'notification-draft-input',key:'notification-draft-input',defaultValue:'Draft seed',style:{width:'160px'},'aria-label':'Notification draft'}),actions:h(Button,{id:'notification-draft-action',onClick:e=>log('action',{altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,button:e.button})},'Record action'),className:'caller-notification',classNames:{root:'local-root',description:'local-description',close:'local-close'},styles:{root:{borderRadius:'10px'},description:{marginTop:'3px'},close:{color:'rgb(150, 60, 70)'}}};
  controls=[button('notification-open-draft','Open Go content',()=>api.open(p)),button('notification-refresh','Refresh Holder Region',()=>setRevision(1)),button('notification-remove','Remove Holder Region',()=>setAlive(false))];
 }else{
  const open=version=>api.open({...args('server',version==='moved'?'bottomLeft':'topRight'),title:'Dynamic Go content',description:h(RendererBody,{version})});
  controls=[button('notification-render-first','Render first',()=>open('first')),button('notification-render-second','Render same key',()=>open('second')),button('notification-render-move','Move renderer',()=>open('moved')),button('notification-destroy','Destroy rendered content',()=>api.destroy())];
 }
 return h('div',{id:'notification-audit-host',style:{display:'flex',flexWrap:'wrap',alignItems:'flex-start',gap:'16px',width:'640px',maxWidth:'100%'}},...controls,profile==='content'?h('div',{id:'notification-content-region'},alive?h(React.Fragment,null,h('span',{id:'notification-content-revision'},String(revision)),holder):h('div',{id:'notification-content-removed'},'Removed')):holder);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'notification-audit'}}};
 if(profile==='content')Object.assign(provider,{direction:'rtl',notification:{className:'provider-notification',style:{letterSpacing:'0.2px'},classNames:{root:'provider-root',title:'provider-title',list:'provider-list'},styles:{title:{color:'rgb(90, 60, 130)'},listContent:{outlineColor:'rgb(30, 60, 90)'}},closeIcon:'Dismiss'},theme:{...provider.theme,components:{Notification:{width:360,colorSuccessBg:'#eff8f2'}}}});
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.notificationOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';const holder=document.getElementById('holder');for(const[n,v]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))holder.style.setProperty(n,v);flushSync(()=>createRoot(holder).render(h(View,{profile})));}};
`;
