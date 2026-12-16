import { createHash } from "node:crypto";

// Map only generated content-owner identities; notice behavior uses native API.
const ownerIDs: Record<string, string> = {};
for (const [profile, keys] of Object.entries({
  basic: [
    "basic-info",
    "basic-success",
    "basic-warning",
    "basic-error",
    "basic-loading",
    "basic-plain",
  ],
  queue: ["queue-a", "queue-b", "queue-c", "queue-d"],
  timer: ["timed", "no-pause", "persistent"],
  content: ["draft", "server"],
}))
  for (const key of keys)
    ownerIDs[`${profile}:${key}`] = `message-${profile}-holder-message-notice-${createHash("sha256")
      .update(JSON.stringify(["string", key]))
      .digest("hex")
      .slice(0, 24)}`;

export const messageNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {message,ConfigProvider,Input,Button} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
import {domSnapshot} from '../../internal/browser/shared/dom-events.ts';
const h=React.createElement,events=[],pending=[],ownerIDs=${JSON.stringify(ownerIDs)},clicks=new WeakMap();
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function DraftBody({profile,keyName,label,initial,version,bound}){
 const[value,setValue]=React.useState(initial),owner=ownerIDs[profile+':'+keyName];
 if(!owner)throw Error('missing declared Message owner identity');
 const props={id:owner+'-input',key:owner+'-input','aria-label':label,style:{width:'240px',maxWidth:'100%'},onChange:event=>{if(bound)setValue(event.target.value);log('input',{value:event.target.value});}};
 if(bound)props.value=value;else props.defaultValue=initial;
 return h('div',{style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'12px',width:'100%',minWidth:'0'}},h('span',{id:owner+'-version','data-message-version':version},version),h(Input,props));
}
function Scene({profile}){
 const[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),cfg={duration:false,stack:false};
 if(profile==='basic')cfg.classNames={listContent:'holder-content',title:'holder-title'};
 if(profile==='queue')Object.assign(cfg,{maxCount:3,stack:{threshold:2}});
 if(profile==='timer')Object.assign(cfg,{duration:1.6,top:88});
 if(profile==='content')Object.assign(cfg,{prefixCls:'sample-message',top:12,getContainer:()=>document.getElementById('message-audit-container'),classNames:{listContent:'holder-content',title:'holder-title'},styles:{root:{borderRadius:'10px'}}});
 const[api,holder]=message.useMessage(cfg);
 const args=(name,text,type)=>({key:name,content:text,...(type?{type}:{}),props:{id:ownerIDs[profile+':'+name],'data-audit-key':name},onClose:()=>log('close',{key:computedValue(name),type:type||''}),onClick:event=>{
  const snapshot=clicks.get(event.nativeEvent);if(!snapshot)throw Error('missing native Message row click snapshot');
  snapshot.properties.timeStamp={kind:'number',number:'0'};
  log('click',{key:computedValue(name),type:type||'',event:snapshot});
 }});
 const button=(id,text,onClick)=>h(Button,{id,key:id,onClick},text);let controls=[];
 if(profile==='basic'){
  for(const type of ['info','success','warning','error','loading','plain']){const p=args('basic-'+type,'Message '+type,type==='plain'?undefined:type);Object.assign(p,{classNames:{root:'local-root',title:'local-title'},styles:{root:{borderRadius:'10px'},title:{fontWeight:'500'}}});controls.push(button('message-open-'+type,'Open '+type,()=>api.open(p)));}
  controls.push(button('message-destroy','Destroy all',()=>api.destroy()),holder);
 }else if(profile==='queue'){
  for(const name of ['queue-a','queue-b','queue-c','queue-d'])controls.push(button('message-open-'+name,'Open '+name,()=>api.open(args(name,'Message '+name,'info'))));
  controls.push(button('message-open-four','Open four',()=>{for(const name of ['queue-a','queue-b','queue-c','queue-d'])api.open(args(name,'Message '+name,'info'));}),button('message-update','Update same key',()=>api.success(args('queue-c','Updated queue-c','success'))),button('message-destroy-one','Destroy queue-b',()=>api.destroy('queue-b')),button('message-destroy','Destroy all',()=>api.destroy()),holder);
 }else if(profile==='timer'){
  controls=[button('message-open-timed','Open timed',()=>api.open(args('timed','Timed message','info'))),button('message-update','Update timer',()=>api.open(args('timed','Updated timed','success'))),button('message-open-no-pause','Open no pause',()=>api.open({...args('no-pause','No pause message','warning'),pauseOnHover:false})),button('message-open-persistent','Open persistent',()=>api.open({...args('persistent','Persistent message','info'),duration:null})),button('message-destroy','Destroy all',()=>api.destroy()),holder];
 }else{
  const draft={...args('draft','', 'info'),content:h(DraftBody,{profile,keyName:'draft',label:'Message draft',initial:'Draft seed',version:'Draft notice',bound:false})};
  const render=async version=>{await boundary('render-'+version);api.open({...args('server','',version==='first'?'loading':'success'),content:h(DraftBody,{profile,keyName:'server',label:'Renderer draft',initial:'Bound seed',version:'Server '+version,bound:true})});};
  controls=[button('message-open-draft','Open Go draft',()=>api.open(draft)),button('message-repeat-draft','Update same Go source',()=>api.open(draft)),button('message-refresh','Refresh Holder Region',async()=>{await boundary('refresh');setRevision('1');}),button('message-render-first','Render first',()=>render('first')),button('message-render-second','Render second',()=>render('second')),button('message-destroy','Destroy all',()=>api.destroy()),button('message-remove','Remove Holder Region',async()=>{await boundary('remove');setAlive(false);}),h('div',{id:'message-content-region',key:'region'},alive?h(React.Fragment,null,h('span',{id:'message-content-revision'},revision),holder):h('span',{id:'message-content-removed'},'Removed')),h('div',{id:'message-audit-container',key:'container',style:{position:'relative',transform:'translateZ(0)',overflow:'hidden',width:'640px',maxWidth:'100%',height:'320px',border:'1px solid #eeeeee'}})];
 }
 controls.unshift(button('message-outside','Outside message',()=>{}));
 return h('div',{id:'message-audit-host',style:{display:'flex',flexWrap:'wrap',alignItems:'flex-start',gap:'16px',width:'720px',maxWidth:'100%'}},...controls);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'message-audit'}}};
 if(profile==='basic')provider.message={className:'message-provider',style:{letterSpacing:'0.2px'},classNames:{list:'provider-list',listContent:'provider-content',root:'provider-root',wrapper:'provider-wrapper',icon:'provider-icon',title:'provider-title'},styles:{title:{color:'rgb(60, 80, 100)'}}};
 if(profile==='content')Object.assign(provider,{direction:'rtl',message:{className:'provider-message',style:{letterSpacing:'0.2px'},classNames:{list:'provider-list',root:'provider-root',wrapper:'provider-wrapper',icon:'provider-icon',title:'provider-title'},styles:{root:{border:'1px solid #91caff'},title:{color:'rgb(90, 60, 130)'}}},theme:{...provider.theme,components:{Message:{contentBg:'#eef6ff',contentPadding:'10px 14px'}}}});
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.messageOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing Message external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';const holder=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))holder.style.setProperty(n,v);for(const[n,v]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))holder.style.setProperty(n,v);document.addEventListener('click',event=>{const row=event.target instanceof Element?event.target.closest('.ant-message-notice,.sample-message-notice'):null;if(row)row.addEventListener('click',actual=>clicks.set(actual,domSnapshot(row,actual)),{once:true});},true);flushSync(()=>createRoot(holder).render(h(View,{profile})));}};
`;
