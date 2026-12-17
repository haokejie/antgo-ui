import { createHash } from "node:crypto";

const inputOwners: Record<string, string> = {};
for (const [profile, names] of Object.entries({
  http: ["method-http-reject"],
  content: ["method-draft", "method-server"],
}))
  for (const name of names)
    inputOwners[name] = `modal-method-${profile}-holder-modal-method-${createHash("sha256")
      .update(JSON.stringify(["string", name]))
      .digest("hex")
      .slice(0, 24)}`;

export const modalMethodNativeFactory = `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Modal,ConfigProvider,Input,Button}from'antd';import zhCN from'antd/locale/zh_CN';
import{computedValue}from'../../internal/browser/shared/computed.ts';import{domSnapshot}from'../../internal/browser/shared/dom-events.ts';
const h=React.createElement,events=[],pending=[],snapshots=new Map(),inputOwners=${JSON.stringify(inputOwners)};
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise((resolve,reject)=>pending.push({action,resolve,reject}));
const column=(...children)=>h('div',{style:{display:'flex',flexDirection:'column',gap:'12px',width:'100%',minWidth:'0'}},...children);
const button=(id,text,onClick)=>h(Button,{id,key:id,onClick},text);
function Draft({name,label,initial,version,bound,children}){const[value,setValue]=React.useState(initial),owner=inputOwners[name];if(!owner)throw Error('missing declared method Input identity');const p={id:owner+'-draft',key:owner+'-draft','aria-label':label,style:{width:'240px',maxWidth:'100%'}};if(bound)Object.assign(p,{value,onChange:e=>setValue(e.target.value)});else p.defaultValue=initial;return column(h('span',{'data-modal-method-version':version},version),h(Input,p),...children);}
function Scene({profile}){
 const[api,holder]=Modal.useModal(),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),instances=React.useRef(new Map()).current;
 const action=(name,kind)=>()=>{const event=snapshots.get(name+'-'+(kind==='reject'?'ok':kind));if(!event)throw Error('missing actual method Button click');const snapshot=structuredClone(event);snapshot.properties.timeStamp={kind:'number',number:'0'};log(kind,{key:computedValue(name),event:snapshot});return boundary(kind+':'+name);};
 const props=(name,title,content,type)=>({key:name,title,content,type,okCancel:type==='confirm','data-modal-method':name,okButtonProps:{id:name+'-ok',...(profile==='basic'?{onClick:e=>log('button-click',{button:e.button,altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey})}:{})},cancelButtonProps:{id:name+'-cancel'},onOk:action(name,'ok'),onCancel:action(name,'cancel'),afterClose:()=>{instances.delete(name);log('after-close',{key:computedValue(name)});}});
 const open=p=>{const old=instances.get(p.key);if(old){old.update(p);return old;}const instance=api[p.type](p);instance.then(()=>{});instances.set(p.key,instance);return instance;};
 const destroy=name=>{if(name)instances.get(name)?.destroy();else for(const instance of instances.values())instance.destroy();};
 let controls=[button('modal-method-outside','Outside dialog',()=>{})];
 if(profile==='basic'){
  for(const type of ['info','success','error','warning','confirm'])controls.push(button('modal-method-open-'+type,'Open '+type,()=>open(props('method-basic-'+type,'Method '+type,'Native method content',type))));
 }else if(profile==='lifecycle'){
  const a=props('method-alpha','Alpha',column('First dialog',button('modal-method-destroy-all','Destroy all',()=>destroy())),'info');
  const updated=props('method-beta','Updated beta',column('Updated second dialog',button('modal-method-destroy-one','Destroy beta',()=>destroy('method-beta'))),'success');updated.okButtonProps.id='method-beta-updated-ok';updated.cancelButtonProps.id='method-beta-updated-cancel';
  const b=props('method-beta','Beta',column('Second dialog',button('modal-method-update','Update beta',()=>instances.get('method-beta').update(updated))),'confirm');
  controls.push(button('modal-method-open-many','Open two',()=>{open(a);open(b);}));
 }else if(profile==='http'){
  const good=props('method-http-ok','Submit changes','Real HTTP success closes this dialog.','confirm');
  const bad=props('method-http-reject','Continue after rejection',h(Draft,{name:'method-http-reject',label:'HTTP method draft',initial:'HTTP draft seed',version:'Editable request',bound:false,children:[]}),'confirm');bad.onOk=action(bad.key,'reject');
  controls.push(button('modal-method-open-ok','Open successful request',()=>open(good)),button('modal-method-open-reject','Open rejected request',()=>open(bad)));
 }else{
  const decorate=p=>({...p,prefixCls:'sample-modal',width:440,centered:true,classNames:{body:'method-local-body'},styles:{body:{color:'#0958d9'}}});
  const remove=async()=>{await boundary('remove');setAlive(false);};
  const draft=decorate(props('method-draft','Go draft','', 'confirm'));
  draft.content=h(Draft,{name:'method-draft',label:'Method Go draft',initial:'Draft seed',version:'Finite Go content',bound:false,children:[button('modal-method-repeat','Repeat same source',()=>open(draft)),button('modal-method-refresh','Refresh Region',async()=>{await boundary('refresh');setRevision('1');}),button('modal-method-remove','Remove Holder',remove)]});
  const render=async version=>{await boundary('render-'+version);open(decorate(props('method-server','Server '+version,h(Draft,{name:'method-server',label:'Method Renderer draft',initial:'Bound seed',version:'Server '+version,bound:true,children:[button('modal-method-render-second','Render second',()=>render('second')),button('modal-method-remove','Remove Holder',remove)]}),'confirm')));};
  controls.push(button('modal-method-open-draft','Open Go draft',()=>open(draft)),button('modal-method-render-first','Render first',()=>render('first')),h('div',{id:'modal-method-content-region',key:'region'},alive?column(h('span',{id:'modal-method-content-revision'},revision),holder):h('span',{id:'modal-method-content-removed'},'Removed')));
 }
 if(profile!=='content')controls.push(holder);
 return h('div',{id:'modal-method-audit-host',style:{display:'flex',flexWrap:'wrap',gap:'16px',width:'720px',maxWidth:'100%'}},...controls);
}
function View({profile}){const p={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'modal-method-audit'}}};if(profile==='content')Object.assign(p,{direction:'rtl',modal:{className:'method-provider',classNames:{body:'method-provider-body',title:'method-provider-title'},styles:{body:{letterSpacing:'0.2px'}}},theme:{...p.theme,components:{Modal:{contentBg:'#f3f8ff',titleColor:'#0958d9'}}}});return h(ConfigProvider,p,h(Scene,{profile}));}
window.modalMethodOracle={events,release(action,reject=false){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing method external HTTP boundary '+action);const item=pending.splice(index,1)[0];if(reject)item.reject(Error('modal method audit: rejected'));else item.resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';
// An absolutely positioned demo host contributes no normal-flow height.
// Place portals after the same document content as the live examples.
const content=document.createElement('div');content.style.height=env.flowEnd+'px';document.body.append(content);
const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);Object.assign(host.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});document.addEventListener('click',event=>{const node=event.target instanceof Element?event.target.closest('button'):null;if(node&&/^(method-.*)-(ok|cancel)$/.test(node.id))node.addEventListener('click',actual=>snapshots.set(node.id,domSnapshot(node,actual)),{once:true});},true);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
