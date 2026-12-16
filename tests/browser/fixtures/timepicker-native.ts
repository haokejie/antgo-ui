export const timepickerNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {TimePicker,DatePicker,Input,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import 'dayjs/locale/zh-cn';
import {computedValue} from '../../internal/browser/shared/computed.ts';
dayjs.extend(utc);dayjs.locale('zh-cn');
const h=React.createElement,events=[],pending=[];
const now=()=>dayjs.utc('2026-11-12T12:34:56.000Z').locale('zh-cn'),selected=()=>dayjs.utc('2026-11-12T14:30:40.200Z').locale('zh-cn');
const wire=date=>date===undefined?{kind:'undefined'}:date===null?{kind:'null'}:{kind:'local-datetime',civil:{year:date.year(),month:date.month()+1,day:date.date(),hour:date.hour(),minute:date.minute(),second:date.second(),millisecond:date.millisecond()}};
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
const field=(id,seed,part,change)=>h(Input,{id,key:id,defaultValue:seed,onChange:change?event=>change({value:event.target.value}):undefined,'aria-label':part+' draft','data-tp-draft':part,size:'small',style:{width:'100%',maxWidth:'140px',minWidth:'0',paddingInline:'2px'}});
function Scene({profile}){
 const id='tp-'+profile,[value,setValue]=React.useState(profile==='basic'?null:selected),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),ref=React.useRef(null);
 const base=name=>({id:name,className:name+'-root',rootClassName:name+'-owner',placeholder:'Select time',defaultOpenValue:now(),style:{width:'280px',maxWidth:'100%'},onChange:(next,dateString)=>{log(name+'/change',{value:wire(next),dateString:computedValue(dateString)});if(profile==='basic'||profile==='content')setValue(next);},onCalendarChange:(next,dateString)=>log(name+'/calendar',{value:wire(next),dateString:computedValue(dateString)}),onPanelChange:(next,mode)=>log(name+'/panel',{value:wire(next),mode}),onPickerValueChange:(next,info)=>log(name+'/picker',{value:wire(next),source:info.source,mode:info.mode}),onOpenChange:open=>log(name+'/open',{open}),onOk:next=>log(name+'/ok',{value:wire(next)}),onClear:()=>log(name+'/clear',{})});
 let children=[];
 if(profile==='basic')children=[h(TimePicker,{...base(id),key:id,ref,value,format:['HH:mm:ss','HH:mm']}),h(Button,{id:id+'-focus',key:'focus',onClick:()=>ref.current.focus({preventScroll:true})},'Focus picker'),h(Button,{id:id+'-blur',key:'blur',onClick:()=>ref.current.blur()},'Blur picker')];
 else if(profile==='columns'){
  const disabledTime=()=>({disabledHours:()=>[0,2,4,6,8,10],disabledMinutes:hour=>hour===14?[15]:[],disabledSeconds:(hour,minute)=>minute===30?[20]:[],disabledMilliseconds:(hour,minute,second)=>second===40?[100,300]:[]});
  const name='tp-datetime',datetime={id:name,key:name,className:name+'-root',rootClassName:name+'-owner',defaultValue:selected(),format:'YYYY-MM-DD HH:mm:ss',showTime:{minuteStep:15,defaultOpenValue:now()},placeholder:'Select date and time',style:{width:'320px',maxWidth:'100%'},onChange:(next,dateString)=>log(name+'/change',{value:wire(next),dateString:computedValue(dateString)}),onCalendarChange:(next,dateString)=>log(name+'/calendar',{value:wire(next),dateString:computedValue(dateString)}),onOpenChange:open=>log(name+'/open',{open}),onOk:next=>log(name+'/ok',{value:wire(next)})};
  children=[h(TimePicker,{...base(id),key:id,defaultValue:selected(),format:'hh:mm:ss.SSS A',use12Hours:true,showMillisecond:true,hourStep:2,minuteStep:15,secondStep:10,millisecondStep:100,hideDisabledOptions:true,changeOnScroll:true,disabledTime}),h(DatePicker,datetime)];
 }else if(profile==='content'){
  const cellRender=(unit,info)=>info.subType==='hour'&&unit===14?field(id+'-root-cell-hour-14','Cell seed','cell',data=>log(id+'/input',data)):info.originNode;
  children=[h(TimePicker,{...base(id),key:id,value,format:'HH:mm',prefix:'Time',classNames:{root:'local-picker',popup:'local-popup',input:'local-input'},styles:{popup:{root:{color:'rgb(30, 60, 90)'}}},popupStyle:{color:'rgb(90, 60, 30)',zIndex:1357},cellRender,renderExtraFooter:()=>field(id+'-root-footer','Footer seed','footer',data=>log(id+'/input',data))})];
 }else{
  const control=h(TimePicker,{...base(id),format:'HH:mm:ss',needConfirm:false,preserveInvalidOnBlur:true,renderExtraFooter:()=>field(id+'-root-footer','Region seed','footer')});
  const body=h('div',{style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Form,{name:'timepicker-audit-form',initialValues:{meeting:null},layout:'vertical',onValuesChange:(changed,all)=>log('values',{changedValues:computedValue(Object.fromEntries(Object.entries(changed).map(([name,date])=>[name,wire(date)]))),allValues:computedValue({meeting:wire(all.meeting)})}),onFinish:values=>log('finish',{values:{meeting:wire(values.meeting)}})},h(Form.Item,{name:'meeting',label:'Meeting time',normalize:next=>next&&next.hour()===8?next.hour(9):next,hasFeedback:true,rules:[{type:'date',required:true,message:'Choose a time'}]},control),h(Button,{id:id+'-submit',type:'primary',htmlType:'submit'},'Submit form')));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:id+'-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'timepicker-audit-region'},alive?body:h('div',{id:id+'-removed'},'Removed')))];
 }
 return h('div',{id:'timepicker-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'640px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){
 const p={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'timepicker-audit'}}};
 if(profile==='content')Object.assign(p,{direction:'rtl',datePicker:{variant:'underlined'},timePicker:{className:'provider-picker',variant:'filled',clearIcon:'X',allowClear:{},style:{letterSpacing:'0.15px'},classNames:{root:'provider-root',prefix:'provider-prefix',input:'provider-input',suffix:'provider-suffix',popup:{root:'provider-popup',content:'provider-content',item:'provider-item',footer:'provider-footer',container:'provider-container'}},styles:{popup:{root:{border:'3px solid rgb(120, 60, 30)'},footer:{fontWeight:'500'}}}}});
 return h(ConfigProvider,p,h(Scene,{profile}));
}
window.timepickerOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
