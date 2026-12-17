export const colorpickerNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ColorPicker,Input,Button,Form,ConfigProvider} from 'antd';
import {AggregationColor} from 'antd/es/color-picker/color';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
import {encodeColor,snapshotColor} from '../../internal/colorengine/native_gen.mjs';
const h=React.createElement,events=[],pending=[];
const wire=color=>encodeColor(snapshotColor(color));
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const gradient=[{color:'#1677ff',percent:0},{color:'#ff4d4f',percent:100}];
const presets=()=>[{key:'brand',label:'Brand',colors:['#1677ff','#ff4d4f','#52c41a'],defaultOpen:true},{key:'gradient',label:'Gradient',colors:[gradient],defaultOpen:false}];
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function Scene({profile}){
 const id='cp-'+profile,[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const base=name=>({id:name,className:name+'-root',rootClassName:name+'-owner',defaultValue:'#1677ff',showText:true,allowClear:true,onChange:(color,css)=>log(name+'/change',{value:wire(color),css}),onChangeComplete:color=>log(name+'/complete',{value:wire(color)}),onOpenChange:open=>log(name+'/open',{open}),onFormatChange:format=>log(name+'/format',{format:computedValue(format)}),onClear:()=>log(name+'/clear',{})});
 let children=[];
 if(profile==='basic'){
  const controlled=base(id+'-controlled');delete controlled.defaultValue;
  children=[h(ColorPicker,{...base(id),key:id,classNames:()=>({root:'local-root',popup:{container:'local-container'}}),styles:()=>({description:{color:'rgb(90, 60, 30)'},popupOverlayInner:{width:330},popup:{container:{width:360}}})}),h(ColorPicker,{...controlled,key:'controlled',value:'#1677ff'}),h(ColorPicker,{id:id+'-disabled',key:'disabled',defaultValue:'#1677ff',showText:true,disabled:true})];
 }else if(profile==='channels'){
  children=[h(ColorPicker,{...base(id),key:id,defaultValue:'rgba(22,119,255,0.6)',defaultFormat:'rgb'})];
 }else if(profile==='gradient'){
  children=[h(ColorPicker,{...base(id),key:id,defaultValue:gradient,mode:['single','gradient'],presets:presets()})];
 }else{
  const props=base(id);delete props.defaultValue;
  props.showText=color=>'Go: '+color.toHexString();props.presets=presets().slice(0,1);
  props.panelRender=origin=>h('div',{style:{display:'flex',flexDirection:'column',gap:'12px',maxWidth:'100%',minWidth:'0'}},origin,h(Input,{id:id+'-panel-note',key:id+'-panel-note',defaultValue:'Panel seed','aria-label':'Color panel draft',size:'small',style:{width:'100%',maxWidth:'100%',minWidth:'0'}}));
  const body=h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Form,{name:'colorpicker-audit-form',initialValues:{accent:new AggregationColor('#1677ff')},layout:'vertical',style:{width:'100%',maxWidth:'100%',minWidth:'0'},onValuesChange:(changed,all)=>log('values',{changedValues:computedValue(Object.fromEntries(Object.entries(changed).map(([name,color])=>[name,snapshotColor(color)]))),allValues:computedValue({accent:snapshotColor(all.accent)})}),onFinish:values=>log('finish',{values:{accent:wire(values.accent)}})},h(Form.Item,{name:'accent',label:'Accent color',preserve:false,rules:[{required:true,message:'Choose a color'}]},h(ColorPicker,props)),h(Button,{id:id+'-submit',type:'primary',htmlType:'submit'},'Submit color')));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:id+'-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'colorpicker-audit-region'},alive?body:h('span',{id:id+'-removed'},'Removed')))];
 }
 children.unshift(h(Button,{id:id+'-outside',key:'outside'},'Outside color picker'));
 return h('div',{id:'colorpicker-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'800px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){const props={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'colorpicker-audit'}}};if(profile==='basic')props.colorPicker={className:'provider-color',style:{letterSpacing:'0.15px'},classNames:{root:'provider-root',body:'provider-body',content:'provider-content',description:'provider-description',popup:{root:'provider-popup',container:'provider-container'}},styles:{description:{color:'rgb(30, 60, 90)'},popupOverlayInner:{padding:10,width:326},popup:{container:{width:340}}},arrow:false};return h(ConfigProvider,props,h(Scene,{profile}));}
window.colorpickerOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing ColorPicker HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
