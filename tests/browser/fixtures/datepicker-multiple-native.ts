export const datepickerMultipleNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {DatePicker,Input,Button,ConfigProvider,Form} from 'antd';
import {CloseOutlined} from '@ant-design/icons';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import 'dayjs/locale/zh-cn';
import {computedValue} from '../../internal/browser/shared/computed.ts';
dayjs.extend(utc);dayjs.locale('zh-cn');
const h=React.createElement,events=[],pending=[],logicalSubmits=[];
const day=n=>dayjs.utc('2026-11-'+String(n).padStart(2,'0')).locale('zh-cn');
const wire=value=>({kind:'date-only',civil:{year:value.year(),month:value.month()+1,day:value.date()}});
const wires=values=>values===null?null:values.map(wire);
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function Scene({profile}){
 const id='dpm-'+profile,[value,setValue]=React.useState(null),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const base=name=>({id:name,className:name+'-root',rootClassName:name+'-owner',multiple:true,placeholder:'Select dates',defaultPickerValue:day(12),style:{width:'280px',maxWidth:'100%'},onChange:(next,dateString)=>{log(name+'/change',{value:wires(next),dateString:computedValue(dateString)});if(name===id&&profile==='selection')setValue(next);},onCalendarChange:(next,dateString)=>log(name+'/calendar',{value:wires(next),dateString:computedValue(dateString)}),onPanelChange:(next,mode)=>log(name+'/panel',{value:wire(next),mode}),onPickerValueChange:(next,info)=>log(name+'/picker',{value:wire(next),source:info.source,mode:info.mode}),onOpenChange:open=>log(name+'/open',{open}),onOk:next=>log(name+'/ok',{value:wires(next)}),onClear:()=>log(name+'/clear',{})});
 let children=[];
 if(profile==='selection')children=[h(DatePicker,{...base(id),key:id,value}),h(DatePicker,{...base(id+'-confirmed'),key:'confirmed',defaultValue:[day(18),day(12)],order:false,needConfirm:true}),h(DatePicker,{...base(id+'-controlled'),key:'controlled',value:[day(12)]})];
 else if(profile==='overflow')children=[h(DatePicker,{...base(id),key:id,defaultValue:[5,12,18,21].map(day),maxTagCount:2}),h(DatePicker,{...base(id+'-responsive'),key:'responsive',defaultValue:[5,12,18,21].map(day),maxTagCount:'responsive',size:'small'}),h(DatePicker,{...base(id+'-disabled'),key:'disabled',defaultValue:[5,12,18,21].map(day),maxTagCount:2,disabled:true,size:'large'})];
 else {
  const tagRender=info=>h('span',{'data-dpm-tag':info.label,style:{display:'inline-flex',alignItems:'center',gap:'2px'}},h('span',{className:'ant-picker-selection-item',title:info.label},h('span',{className:'ant-picker-selection-item-content'},info.label),info.closable&&h('span',{className:'ant-picker-selection-item-remove',onMouseDown:event=>event.preventDefault(),onClick:info.onClose},h(CloseOutlined))),h('small',null,'Go'));
  const footer=()=>h(Input,{id:id+'-root-footer-note',key:id+'-root-footer-note',defaultValue:'Footer seed','aria-label':'multiple footer draft',size:'small',style:{width:'100%',maxWidth:'140px',minWidth:'0'}});
  const body=h('div',{style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Form,{name:'datepicker-multiple-audit-form',initialValues:{dates:[day(12),day(18)]},layout:'vertical',onValuesChange:(changed,all)=>log('values',{changedValues:computedValue({dates:wires(changed.dates)}),allValues:computedValue({dates:wires(all.dates)})}),onFinish:values=>{logicalSubmits.push(wires(values.dates));log('finish',{values:{dates:values.dates.map(date=>({value:wire(date)}))}});}},h(Form.Item,{name:'dates',label:'Dates',preserve:false,rules:[{type:'array',required:true,min:1,defaultField:{type:'date'},message:'Choose dates'}]},h(DatePicker,{...base(id),tagRender,renderExtraFooter:footer})),h(Button,{id:id+'-submit',type:'primary',htmlType:'submit'},'Submit dates')));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:id+'-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'region',id:'datepicker-multiple-audit-region',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},alive?body:h('div',{id:id+'-removed'},'Removed'))];
 }
 children.unshift(h(Button,{id:id+'-outside',key:'outside'},'Outside picker'));
 return h('div',{id:'datepicker-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'640px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){return h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'datepicker-multiple-audit'}}},h(Scene,{profile}));}
window.datepickerOracle={events,logicalSubmits,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
