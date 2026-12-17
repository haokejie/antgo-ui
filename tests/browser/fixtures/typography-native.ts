export const typographyNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Typography,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {domSnapshot} from '../../internal/browser/shared/dom-events';
const h=React.createElement,events=[],copyOrigins=new WeakMap();
// 异步回调时原 SVG 可能已被替换；分发前只记实际声明按钮的身份。
 document.addEventListener('click',event=>{
 const target=event.target,button=target instanceof Element?target.closest('button.ant-typography-copy'):null,root=button?.closest('.ant-typography');
 if(button instanceof HTMLButtonElement&&root instanceof HTMLElement&&['typography-copy-default','typography-copy-html','typography-copy-failure'].includes(root.id))copyOrigins.set(event,{button,root});
},true);
const log=(name,data,raw)=>events.push({name,data:structuredClone(data),...(raw===undefined?{}:{raw:structuredClone(raw)})});
const sentence='A😀中 Text with real browser measurement, punctuation, and UTF-16 🐟 boundaries. ';
const longText=sentence.repeat(7);
const frame=(id,node)=>h('div',{id:id+'-frame',key:id,className:'',style:{boxSizing:'content-box'}},node);
const editCallbacks=id=>({onStart:()=>log(id+'/start',{}),onChange:value=>log(id+'/change',value),onCancel:()=>log(id+'/cancel',{}),onEnd:()=>log(id+'/end',{})});
const copyCallback=id=>event=>{
 const origin=copyOrigins.get(event.nativeEvent),button=origin?.button;
 if(!(button instanceof HTMLButtonElement)||origin.root.id!=='typography-'+id||!origin.root.contains(button))throw Error('Invalid actual copy callback owner');
 const snapshot=domSnapshot(button,event.nativeEvent);snapshot.currentTargetID=event.currentTarget?.id||'';
 log(id+'/copy',{}, {snapshot,callbackCurrentTarget:event.currentTarget?{tag:event.currentTarget.tagName,id:event.currentTarget.id}:null,button:{id:button.id,classes:[...button.classList]},originalTargetConnected:event.nativeEvent.target instanceof Node?event.nativeEvent.target.isConnected:null});
};
function View({profile}){
 const[editing,setEditing]=React.useState(false),[alive,setAlive]=React.useState(true);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'typography-audit'}},typography:{className:'provider-typography',classNames:{root:'provider-root',actions:'provider-actions',action:'provider-action',textarea:'provider-textarea'},styles:{root:{letterSpacing:'0.2px'},actions:{marginInlineStart:'6px'},action:{outlineColor:'rgb(80, 100, 130)'},textarea:{backgroundColor:'rgb(248, 250, 252)'}}}};
 const common=id=>({id,className:'caller-typography',rootClassName:'caller-root',classNames:{root:'local-root',actions:'local-actions',action:'local-action',textarea:'local-textarea'},styles:{root:{fontVariantNumeric:'tabular-nums'},actions:{verticalAlign:'baseline'},action:{color:'rgb(30, 90, 140)'},textarea:{letterSpacing:'0.3px'}}});
 let body;
 if(profile==='presentation'){
  provider.direction='rtl';
  body=[frame('typography-article',h(Typography,{...common('typography-article'),component:'section'},'Article ',0)),frame('typography-title',h(Typography.Title,{...common('typography-title'),level:2},'Native heading')),frame('typography-small-title',h(Typography.Title,{...common('typography-small-title'),level:5,type:'danger'},'Small heading')),frame('typography-decorated',h(Typography.Text,{...common('typography-decorated'),strong:true,underline:true,delete:true,code:true,mark:true,keyboard:true,italic:true},'Decorated ',0)),frame('typography-paragraph',h(Typography.Paragraph,{...common('typography-paragraph'),type:'secondary'},'Alpha ',0,false,' Ω')),frame('typography-disabled-link',h(Typography.Link,{...common('typography-disabled-link'),disabled:true,shimmer:true,href:'#typography-target',onClick:event=>log('disabled-link/click',{},domSnapshot(event.currentTarget,event.nativeEvent))},'Disabled style link')),frame('typography-blank-link',h(Typography.Link,{...common('typography-blank-link'),href:'#typography-target',target:'_blank'},'New context link')),frame('typography-go-content',h(Typography.Paragraph,common('typography-go-content'),h('span',{id:'typography-go-child'},'Go content')))];
  body.push(frame('typography-shimmer',h(Typography.Text,{...common('typography-shimmer'),shimmer:{duration:[1.5,0.75]}},'Processing')));
 }else if(profile==='edit-copy'){
  const uncontrolled=h(Typography.Paragraph,{...common('typography-edit'),editable:{...editCallbacks('edit'),text:'Seed',triggerType:['icon','text'],maxLength:80,autoSize:{minRows:1,maxRows:3},tooltip:'Edit source'},actions:{placement:'start'}},'Display remains');
  const controlled=h(Typography.Paragraph,{...common('typography-controlled'),editable:{...editCallbacks('controlled'),text:'Controlled seed',editing:false}},'Controlled display');
  const bound=h(Typography.Paragraph,{...common('typography-bound'),editable:{text:'Bound seed',editing,onStart:()=>{log('bound/start',{});setEditing(true);},onChange:value=>{log('bound/change',value);setEditing(false);},onCancel:()=>{log('bound/cancel',{});setEditing(false);},onEnd:()=>log('bound/end',{})}},'Bound display');
  const copyDefault=h(Typography.Text,{...common('typography-copy-default'),disabled:true,copyable:{text:'',tooltips:[false,'Copied custom'],onCopy:copyCallback('copy-default')}},'Copy ',0,' text');
  const copyFailure=h(Typography.Text,{...common('typography-copy-failure'),copyable:{text:'Failed write',tooltips:false,onCopy:copyCallback('copy-failure')}},'Failure source');
  const copyHTML=h(Typography.Paragraph,{...common('typography-copy-html'),copyable:{text:'<b>HTML</b>',format:'text/html',tooltips:['Copy HTML','Done'],tabIndex:0,onCopy:copyCallback('copy-html')}},'Explicit copy');
  body=[frame('typography-edit',uncontrolled),frame('typography-controlled',controlled),h('div',{id:'typography-bound-region',key:'bound'},alive?frame('typography-bound',bound):h('div',{id:'typography-bound-removed'},'Removed')),frame('typography-copy-default',copyDefault),frame('typography-copy-html',copyHTML),frame('typography-copy-failure',copyFailure),h(Button,{id:'typography-remove',key:'remove',onClick:()=>setAlive(false)},'Remove editing Region'),h('button',{id:'typography-outside',key:'outside',type:'button'},'Outside')];
 }else{
  body=[frame('typography-css-text',h(Typography.Text,{...common('typography-css-text'),ellipsis:true,style:{width:'180px',display:'inline-block'}},longText)),frame('typography-css-lines',h(Typography.Paragraph,{...common('typography-css-lines'),ellipsis:{rows:2,tooltip:true},style:{width:'240px'}},longText)),frame('typography-js',h(Typography.Paragraph,{...common('typography-js'),ellipsis:{rows:2,suffix:'Tail',expandable:'collapsible',symbol:expanded=>expanded?'Close':'More',tooltip:true,onEllipsis:value=>log('js/ellipsis',value),onExpand:(event,info)=>log('js/expand',{expanded:info.expanded},domSnapshot(event.currentTarget,event.nativeEvent))},actions:{placement:'start'},style:{width:'240px'}},longText))];
 }
 return h(ConfigProvider,provider,...body);
}
function place(env){
 document.documentElement.lang=env.lang;
 for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);
 document.body.style.minHeight=env.documentHeight+'px';
 const host=document.getElementById('holder');
 let spacer=document.getElementById('typography-native-spacer');if(!spacer){spacer=document.createElement('div');spacer.id='typography-native-spacer';host.before(spacer);}
 spacer.style.height='0px';host.style.marginLeft='0px';
 for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);
 host.style.width=env.width+'px';const rect=host.getBoundingClientRect();
 spacer.style.height=(env.y-rect.y)+'px';host.style.marginLeft=(env.x-rect.x)+'px';
}
window.typographyOracle={events,longText,place,mount(profile,environment){place(environment);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));}};
`;
