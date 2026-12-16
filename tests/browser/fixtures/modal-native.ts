export const modalNativeFactory = `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Modal,ConfigProvider,Input,Button}from'antd';import zhCN from'antd/locale/zh_CN';
const h=React.createElement,events=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const dom=e=>({type:e.type,targetID:e.target?.id||'',currentTargetID:e.currentTarget?.id||'',key:e.key??null,code:e.code??null,button:e.button??null,buttons:e.buttons??null,altKey:e.altKey??null,ctrlKey:e.ctrlKey??null,metaKey:e.metaKey??null,shiftKey:e.shiftKey??null,defaultPrevented:e.defaultPrevented});
const click=e=>({altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,button:e.button});
const input=(id,initial)=>h(Input,{id,key:id,defaultValue:initial,'aria-label':id,style:{width:'160px'}});
let update,loaded,closeBusy;
function View({profile}){
 const[opens,setOpens]=React.useState({}),[updated,setUpdated]=React.useState(false),[hasLoaded,setLoaded]=React.useState(false);
 const set=(id,value)=>setOpens(old=>({...old,[id]:value}));update=()=>setUpdated(true);loaded=()=>setLoaded(true);closeBusy=()=>set('modal-busy',false);
 const trigger=id=>h(Button,{id:id+'-trigger',key:id+'-trigger',onClick:()=>set(id,true)},'Open '+id);
 const props=id=>({key:id,rootClassName:id+'-owner','data-audit-modal':id,title:id,open:opens[id]??false,onOk:e=>{log(id+'/ok',dom(e));set(id,false);},onCancel:e=>{log(id+'/cancel',dom(e));set(id,false);},afterOpenChange:v=>log(id+'/after',v),afterClose:()=>log(id+'/closed',{}),closable:{onClose:()=>log(id+'/closable-close',{}),afterClose:()=>log(id+'/closable-after',{})},okButtonProps:{id:id+'-ok'},cancelButtonProps:{id:id+'-cancel',onClick:e=>log(id+'/cancel-user',click(e))}});
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'modal-audit'}}};let body;
 if(profile==='basic'){
  const p=props('modal-basic'),q=props('modal-busy');p.destroyOnHidden=true;p.transitionName='';p.maskTransitionName='';q.confirmLoading=true;q.transitionName='';q.maskTransitionName='';
  const immediate={key:'modal-immediate',title:'modal-immediate',rootClassName:'modal-immediate-owner','data-audit-modal':'modal-immediate',open:opens['modal-immediate']??false,onCancel:()=>set('modal-immediate',false),destroyOnHidden:true,transitionName:'',maskTransitionName:'',cancelButtonProps:{id:'modal-immediate-cancel',onClick:e=>log('immediateUser',click(e))}};
  body=[trigger('modal-immediate'),h(Modal,immediate,'Synchronous local close retains the user callback.'),trigger('modal-basic'),trigger('modal-busy'),h(Button,{id:'modal-busy-close',key:'busy-close',onClick:closeBusy},'Close busy externally'),h(Modal,p,input('modal-basic-input','basic draft')),h(Modal,q,'The caller controls confirmLoading.')];
 }else if(profile==='semantic'){
  const p=props('modal-semantic');p.okButtonProps.onClick=e=>log('modal-semantic/ok-user',click(e));p.centered=true;p.width=460;p.style={letterSpacing:'0.3px'};p.mask={blur:true};
  p.classNames=Object.fromEntries(['root','header','body','footer','container','title','wrapper','mask','close'].map(part=>[part,'modal-local-'+part]));
  p.styles={header:{paddingBottom:'6px'},title:{color:'rgb(90, 60, 130)'},body:{padding:'14px'},footer:{marginTop:'18px'},close:{color:'rgb(150, 60, 70)'}};
  p.modalRender=node=>h('div',{id:'modal-semantic-frame',className:'modal-frame'},node);
  p.footer=(origin,{CancelBtn,OkBtn})=>h(React.Fragment,null,h(CancelBtn),h('span',{id:'modal-semantic-note',className:'',style:{marginInline:'12px'}},'Review'),h(OkBtn));
  provider.direction='rtl';provider.modal={className:'modal-provider',style:{letterSpacing:'0.1px'},classNames:{body:'modal-provider-body'},styles:{body:{padding:'18px'}}};body=[trigger('modal-semantic'),h(Modal,p,'Provider and local semantics')];
 }else if(profile==='lifecycle'){
  const p=props('modal-kept'),q=props('modal-destroyed'),r=props('modal-loading');p.forceRender=true;q.destroyOnHidden=true;r.forceRender=true;r.loading=!hasLoaded;p.title=updated?'Updated kept draft':'modal-kept';
  p.footer=origin=>h(React.Fragment,null,origin,h(Button,{id:'modal-refresh',onClick:()=>setUpdated(true)},'Refresh'));
  body=[trigger('modal-kept'),trigger('modal-destroyed'),trigger('modal-loading'),h(Button,{id:'modal-loaded',key:'loaded',onClick:()=>setLoaded(true)},'Loaded'),h('div',{id:'modal-kept-region',key:'kept-region'},h(Modal,p,input('modal-kept-input','kept draft'))),h(Modal,q,input('modal-destroyed-input','destroy draft')),h('div',{id:'modal-loading-region',key:'loading-region'},h(Modal,r,input(hasLoaded?'modal-loaded-input':'modal-hidden-input',hasLoaded?'loaded draft':'must not render')))];
 }else{
  const p=props('modal-responsive');p.width={xs:'calc(100vw - 32px)',sm:460,lg:620};p.centered=true;p.footer=null;p.closable=false;p.mask={closable:false};body=[trigger('modal-responsive'),h(Modal,p,input('modal-responsive-input','responsive draft'))];
 }
 return h(ConfigProvider,provider,...body);
}
function place(env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';document.getElementById('modal-oracle-flow').style.height=env.flowHeight+'px';const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);for(const[n,v]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(n,v);}
window.modalOracle={events,place,mount(profile,env){place(env);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));},refresh(){flushSync(()=>update());},loaded(){flushSync(()=>loaded());},closeBusy(){flushSync(()=>closeBusy());}};
`;
