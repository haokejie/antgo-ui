export const datepickerRangeNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {DatePicker,Input,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import 'dayjs/locale/zh-cn';
import {computedValue} from '../../internal/browser/shared/computed.ts';
dayjs.extend(utc);dayjs.locale('zh-cn');
const h=React.createElement,events=[],pending=[],logicalSubmits=[];
const day=n=>dayjs.utc('2026-11-'+String(n).padStart(2,'0')).locale('zh-cn');
const wire=value=>value===undefined?{kind:'undefined'}:value===null?{kind:'null'}:{kind:'date-only',civil:{year:value.year(),month:value.month()+1,day:value.date()}};
const pair=value=>value===null?null:value.map(wire);
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function CellDraft({value,origin}){const identity=React.useId();return h('div',{'data-range-cell':value.format('YYYY-MM-DD')},origin,h(Input,{id:'range-cell-'+identity,key:identity,defaultValue:'Cell seed','aria-label':'range cell draft',size:'small',style:{width:'100%',maxWidth:'48px',minWidth:'0',paddingInline:'2px'}}));}
function Scene({profile}){
 const id='dpr-'+profile,[value,setValue]=React.useState(null),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),ref=React.useRef(null);
 const base=name=>({id:{start:name+'-start',end:name+'-end'},className:name+'-root',rootClassName:name+'-owner',placeholder:['Start date','End date'],style:{width:'360px',maxWidth:'100%'},styles:{popup:{container:{maxWidth:'calc(100vw - 80px)',overflowX:'auto'}}},onChange:(next,dateString)=>{log(name+'/change',{value:pair(next),dateString:computedValue(dateString)});if(name===id&&profile==='selection')setValue(next);},onCalendarChange:(next,dateString,info)=>log(name+'/calendar',{value:pair(next),dateString:computedValue(dateString),range:info.range}),onPanelChange:(next,mode)=>log(name+'/panel',{value:pair(next),mode}),onPickerValueChange:(next,info)=>log(name+'/picker',{value:pair(next),source:info.source,range:info.range,mode:info.mode}),onOpenChange:open=>log(name+'/open',{open}),onOk:next=>log(name+'/ok',{value:pair(next)}),onClear:()=>log(name+'/clear',{})});
 let children=[];
 if(profile==='selection')children=[h(Button,{id:id+'-focus-start',key:'focus0',onClick:()=>ref.current.focus({index:0,preventScroll:true})},'Focus start'),h(Button,{id:id+'-focus-end',key:'focus1',onClick:()=>ref.current.focus({index:1,preventScroll:true})},'Focus end'),h(Button,{id:id+'-blur',key:'blur',onClick:()=>ref.current.blur()},'Blur range'),h(DatePicker.RangePicker,{...base(id),key:id,ref,value,format:['YYYY-MM-DD','YYYY/MM/DD']}),h(DatePicker.RangePicker,{...base(id+'-confirmed'),key:'confirmed',defaultValue:[day(12),day(17)],needConfirm:true})];
 else if(profile==='constraints')children=[h(DatePicker.RangePicker,{...base(id),key:id,defaultValue:[day(12),null],allowEmpty:[false,true],disabled:[true,false]}),h(DatePicker.RangePicker,{...base(id+'-limited'),key:'limited',minDate:day(5),maxDate:day(25),disabledDate:(current,info)=>!!info.from&&Math.abs(current.date()-info.from.date())>6})];
 else {
  const cellRender=(current,info)=>info.type==='date'&&current.date()===30?h(CellDraft,{value:current,origin:info.originNode}):info.originNode;
  const footer=()=>h(Input,{id:id+'-root-range-footer',key:id+'-root-range-footer',defaultValue:'Footer seed','aria-label':'range footer draft',size:'small',style:{width:'100%',maxWidth:'140px',minWidth:'0'}});
  const body=h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Form,{name:'datepicker-range-audit-form',initialValues:{period:[day(12),day(17)]},layout:'vertical',onValuesChange:(changed,all)=>log('values',{changedValues:computedValue({period:pair(changed.period)}),allValues:computedValue({period:pair(all.period)})}),onFinish:values=>{logicalSubmits.push(pair(values.period));log('finish',{values:{period:values.period.map(date=>({value:wire(date)}))}});}},h(Form.Item,{name:'period',label:'Date range',rules:[{type:'array',required:true,len:2,defaultField:{type:'date',required:true},message:'Choose a complete range'}]},h(DatePicker.RangePicker,{...base(id),cellRender,renderExtraFooter:footer})),h(Button,{id:id+'-submit',type:'primary',htmlType:'submit'},'Submit range')));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:id+'-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'region',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'datepicker-range-audit-region'},alive?body:h('div',{id:id+'-removed'},'Removed')))];
 }
 children.unshift(h(Button,{id:id+'-outside',key:'outside'},'Outside range'));
 return h('div',{id:'datepicker-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'640px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){const props={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'datepicker-range-audit'}}};if(profile==='constraints')Object.assign(props,{datePicker:{style:{letterSpacing:'5px'},classNames:{popup:'range-date-popup'},suffixIcon:'D',allowClear:{clearIcon:'C'}},rangePicker:{className:'range-provider',style:{letterSpacing:'0.35px'},variant:'underlined',separator:'to'}});return h(ConfigProvider,props,h(Scene,{profile}));}
window.datepickerOracle={events,logicalSubmits,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
