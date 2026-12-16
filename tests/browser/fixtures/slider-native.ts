export const sliderNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Slider,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[],refs={};
const log=(name,data)=>events.push({name,data:structuredClone(data)});
// Go DOMEvent记录同一原生Event的类型，currentTarget保留React代理的实际handle。
const dom=e=>({type:e.nativeEvent.type,targetID:e.target?.id||'',currentTargetID:e.currentTarget?.id||'',relatedTargetID:e.relatedTarget?.id||''});
const props=id=>({id,key:id,ref:node=>{refs[id]=node;},style:{width:'440px'},ariaLabelForHandle:id,onBeforeChange:value=>log(id+'/before',{value}),onChange:value=>log(id+'/change',{value}),onAfterChange:value=>log(id+'/after',{value}),onChangeComplete:value=>log(id+'/complete',{value}),onFocus:e=>log(id+'/focus',dom(e)),onBlur:e=>log(id+'/blur',dom(e))});
const note=(id,initial)=>h(Input,{id,key:id,'aria-label':id,defaultValue:initial,style:{width:'80px'}});
function View({profile}){
 const[value,setValue]=React.useState(25),[updated,setUpdated]=React.useState(false),[removed,setRemoved]=React.useState(false);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'slider-audit'}}};let body;
 if(profile==='interaction'){
  body=[h(Slider,{...props('slider-interaction'),defaultValue:0,step:10}),h(Slider,{...props('slider-controlled'),value:30,step:10,tooltip:{formatter:null}}),h(Slider,{id:'slider-disabled',defaultValue:40,disabled:true,style:{width:'440px'},ariaLabelForHandle:'Disabled value'})];
 }else if(profile==='range'){
  body=[h(Slider,{...props('slider-range'),range:{draggableTrack:true},defaultValue:[20,60],step:10,ariaLabelForHandle:['Range start','Range end'],tooltip:{formatter:null},marks:{0:0,50:note('slider-range-note','range draft'),100:'100'}}),h(Slider,{...props('slider-editable'),range:{editable:true,minCount:1,maxCount:3},defaultValue:[20,60],step:10,tooltip:{formatter:null},dots:true,marks:{0:0,50:'50',100:'100'}})];
 }else{
  provider.direction='rtl';provider.slider={className:'slider-provider',classNames:{root:'provider-root',tracks:'provider-tracks',track:'provider-track',rail:'provider-rail',handle:'provider-handle'},styles:{rail:{backgroundColor:'rgb(220, 210, 240)'},handle:{outlineColor:'rgb(100, 60, 130)'},tracks:{backgroundColor:'rgb(245, 240, 250)'}}};
  const p={...props('slider-model'),value,onChange:next=>{log('slider-model/change',{value:next});setValue(next);},orientation:'vertical',step:5,max:updated?80:undefined,ariaLabelForHandle:'Bound value',tooltip:{formatter:null},style:{height:updated?'200px':'180px',marginInline:'60px'},marks:{0:0,50:note('slider-model-note',updated?'new server default':'draft'),100:'100'}};
  body=[h('div',{id:'slider-audit-region',key:'region'},removed?h('div',{id:'slider-removed'},'Removed'):h(Slider,p)),h(Button,{id:'slider-set',key:'set',onClick:()=>setValue(60)},'Set 60'),h(Button,{id:'slider-focus',key:'focus',onClick:()=>refs['slider-model'].focus()},'Focus handle'),h(Button,{id:'slider-blur',key:'blur',onClick:()=>refs['slider-model'].blur()},'Blur handle'),h(Button,{id:'slider-refresh',key:'refresh',onClick:()=>setUpdated(true)},'Refresh'),h(Button,{id:'slider-remove',key:'remove',onClick:()=>setRemoved(true)},'Remove')];
 }
 return h(ConfigProvider,provider,...body);
}
function place(env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);for(const[n,v]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(n,v);}
window.sliderOracle={events,mount(profile,env){place(env);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));}};
`;
