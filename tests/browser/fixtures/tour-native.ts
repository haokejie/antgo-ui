export const tourNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Tour,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const panelStyle={width:'320px',maxWidth:'calc(100vw - 32px)'};
const step=(title,target,extra={})=>({title,target:target?()=>document.getElementById(target):undefined,description:'Description '+title,style:panelStyle,...extra});
const columnStyle={display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'100%',minWidth:'0'};
function Scene({profile}){
 const id='tr-'+profile;
 const [opened,setOpened]=React.useState(false),[current,setCurrent]=React.useState(0),[targetValue,setTargetValue]=React.useState('Not clicked'),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const controlled=profile==='content';
 const base={className:id+'-root',open:opened,onChange:next=>{if(controlled)setCurrent(next);log(id+'/change',{current:next})},onClose:next=>{setOpened(false);log(id+'/close',{current:next})},onFinish:()=>log(id+'/finish',{})};
 if(controlled)base.current=current;
 const begin=h(Button,{id:id+'-open',key:'open',onClick:()=>setOpened(true)},'Open');
 const target=(suffix,label)=>h(Button,{id:id+'-'+suffix,key:suffix,onClick:profile==='geometry'?()=>setTargetValue('Clicked'):undefined},label);
 let body,view;
 if(profile==='basic'){
  body=[begin,target('first','Target A'),target('second','Target B'),h(Input,{id:'tr-basic-edit',key:'edit','aria-label':'Editable control',defaultValue:'Editable',style:{width:'180px'}})];
  view=h(Tour,{...base,steps:[step('First','tr-basic-first'),step('Second','tr-basic-second'),step('Center',null)]});
 }else if(profile==='geometry'){
  body=[begin,target('first','Target A'),h('div',{key:'gap',style:{height:'70px'}},'Gap'),target('second','Target B'),h(Input,{id:'tr-geometry-value',key:'value','aria-label':'Target activation',readOnly:true,value:targetValue,style:{width:'180px'}})];
  view=h(Tour,{...base,gap:{offset:[8,4],radius:0},mask:{color:'rgba(20,30,40,0.45)'},arrow:{pointAtCenter:true},placement:'bottomLeft',steps:[step('First','tr-geometry-first'),step('Second','tr-geometry-second',{placement:'rightTop'}),step('Center',null)]});
 }else if(profile==='shared'){
  const description=h('section',{id:id+'-section'},h(Input,{id:id+'-draft',defaultValue:'Seed','aria-label':'Shared draft',onChange:event=>log(id+'/input',{value:event.target.value})}));
  body=[begin,target('first','Target A'),target('second','Target B')];
  view=h(Tour,{...base,mask:false,steps:[step('First',id+'-first',{description}),step('Second',id+'-second',{description}),step('Last',null)]});
 }else if(profile==='content'){
  const cover=h('div',{'data-tour-cover':'true',style:{height:'56px',background:'#e6f4ff',display:'flex',alignItems:'center',justifyContent:'center'}},'Go cover');
  const description=h(Input,{key:'tour-content-draft',defaultValue:'Draft seed','data-tour-draft':'true','aria-label':'Tour draft',style:{width:'180px'},onChange:event=>log(id+'/input',{value:event.target.value})});
  body=[begin,h(Button,{id:id+'-set-current',key:'current',onClick:()=>setCurrent(1)},'Set current 1'),target('first','Target A')];
  view=h(Tour,{...base,mask:false,type:'primary',style:{opacity:'0.8'},closeIcon:'Close',classNames:{root:'local-root',title:'local-title',description:'local-description'},styles:{root:{letterSpacing:'0.3px'},section:{border:'2px solid rgb(60, 90, 120)'},title:{color:'rgb(240, 245, 250)'},mask:{opacity:'0.7'}},steps:[step(h('strong',null,'Content title'),'tr-content-first',{cover,description}),step('Second','tr-content-first',{type:'default',classNames:{title:'step-title'},styles:{description:{letterSpacing:'0.4px'}}})]});
 }else{
  const activeTarget=revision==='0'?'tr-region-first':'tr-region-replacement';
  body=[begin,h(Button,{id:'tr-region-refresh',key:'refresh',onClick:()=>setRevision('1')},'Refresh'),h(Button,{id:'tr-region-remove',key:'remove',onClick:()=>setAlive(false)},'Remove')];
  const region=alive?h(React.Fragment,null,h('span',{id:'tr-region-revision'},revision),h(Button,{id:activeTarget,key:activeTarget},revision==='0'?'Target A':'Replacement target'),h(Tour,{...base,mask:false,steps:[step('Region',activeTarget,{description:h(Input,{key:'tour-region-draft',defaultValue:'Region seed','data-tour-draft':'true','aria-label':'Region draft',style:{width:'180px'},onChange:event=>log(id+'/input',{value:event.target.value})})})]})):h('div',{id:'tr-region-removed'},'Removed');
  body.push(h('div',{id:'tr-region-scope',key:'region'},alive?h('div',{id:'tr-region-content',style:columnStyle},region):region));
 }
 return h('div',{id:'tour-audit-host',style:{...columnStyle,width:'480px',maxWidth:'100%'}},...body,view);
}
function View({profile}){
 const props={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'tour-audit'}}};
 if(profile==='content'){props.direction='rtl';props.tour={className:'provider-tour',style:{outlineColor:'rgb(30, 60, 90)',outlineWidth:'2px'},closeIcon:'Dismiss',classNames:{root:'provider-root',section:'provider-section',title:'provider-title'},styles:{section:{borderRadius:'10px'},mask:{outlineStyle:'solid',outlineWidth:'1px'}}};}
 return h(ConfigProvider,props,h(Scene,{profile}));
}
window.tourOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
