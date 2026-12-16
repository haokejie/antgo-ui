export const datepickerNativeFactory = `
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
const h=React.createElement,events=[],start=()=>dayjs.utc('2026-11-12T00:00:00.000Z').locale('zh-cn');
const wire=value=>value===undefined?{kind:'undefined'}:value===null?{kind:'null'}:{kind:'date-only',civil:{year:value.year(),month:value.month()+1,day:value.date()}};
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const field=(id,seed,part,change)=>h(Input,{id,key:id,defaultValue:seed,onChange:change?event=>change({value:event.target.value}):undefined,'aria-label':part+' draft','data-dp-draft':part,size:'small',style:{width:'100%',maxWidth:'140px',minWidth:'0',paddingInline:'2px'}});
function Scene({profile}){
 const id='dp-'+profile,[value,setValue]=React.useState(profile==='basic'?null:start),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),ref=React.useRef(null);
 const base=(name)=>({id:name,className:name+'-root',rootClassName:name+'-owner',placeholder:'Select date',style:{width:'280px',maxWidth:'100%'},onChange:(next,dateString)=>{log(name+'/change',{value:wire(next),dateString:computedValue(dateString)});if(profile==='basic'||profile==='content')setValue(next);},onCalendarChange:(next,dateString)=>log(name+'/calendar',{value:wire(next),dateString:computedValue(dateString)}),onPanelChange:(next,mode)=>log(name+'/panel',{value:wire(next),mode}),onPickerValueChange:(next,info)=>log(name+'/picker',{value:wire(next),source:info.source,mode:info.mode}),onOpenChange:open=>log(name+'/open',{open}),onOk:next=>log(name+'/ok',{value:wire(next)}),onClear:()=>log(name+'/clear',{})});
 let children=[];
 if(profile==='basic')children=[h(DatePicker,{...base(id),key:id,ref,value}),h(Button,{id:id+'-focus',key:'focus',onClick:()=>ref.current.focus({preventScroll:true})},'Focus picker'),h(Button,{id:id+'-blur',key:'blur',onClick:()=>ref.current.blur()},'Blur picker')];
 else if(profile==='limits')children=[h(DatePicker,{...base(id),key:id,defaultValue:start(),minDate:dayjs.utc('2026-11-05'),maxDate:dayjs.utc('2026-11-25'),needConfirm:true,format:['YYYY/MM/DD','YYYY-MM-DD'],preserveInvalidOnBlur:true,disabledDate:date=>date.date()===15}),h(DatePicker,{...base(id+'-controlled'),key:'controlled',value:start(),allowClear:false})];
 else if(profile==='content'){
  const cellRender=(current,info)=>info.type==='date'&&current.date()===12?field(id+'-root-cell-'+current.format('YYYY-MM-DD'),'Cell seed','cell',data=>log(id+'/input',data)):info.originNode;
  children=[h(DatePicker,{...base(id),key:id,value,prefix:'Date',classNames:{root:'local-picker',popup:'local-popup',input:'local-input'},styles:{popup:{root:{color:'rgb(30, 60, 90)'}},input:{letterSpacing:'0.2px'}},popupClassName:'chosen-popup',dropdownClassName:'ignored-popup',popupStyle:{color:'rgb(90, 60, 30)',zIndex:1357},cellRender,renderExtraFooter:()=>field(id+'-root-footer','Footer seed','footer',data=>log(id+'/input',data))})];
 }else{
  const control=h(DatePicker,{...base(id),preserveInvalidOnBlur:true,renderExtraFooter:()=>field(id+'-root-footer','Region seed','footer')});
  const body=h('div',{style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Form,{name:'datepicker-audit-form',initialValues:{appointment:null},layout:'vertical',onValuesChange:(changed,all)=>log('values',{changedValues:computedValue(Object.fromEntries(Object.entries(changed).map(([name,date])=>[name,wire(date)]))),allValues:computedValue({appointment:wire(all.appointment)})}),onFinish:values=>log('finish',{values:{appointment:wire(values.appointment)}})},h(Form.Item,{name:'appointment',label:'Appointment',normalize:next=>next&&next.date()===14?next.date(16):next,hasFeedback:true,rules:[{type:'date',required:true,message:'Choose a date'}]},control),h(Button,{id:id+'-submit',type:'primary',htmlType:'submit'},'Submit form')));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:()=>setRevision('1')},'Refresh Region'),h(Button,{id:id+'-remove',key:'remove',onClick:()=>setAlive(false)},'Remove Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'datepicker-audit-region'},alive?body:h('div',{id:id+'-removed'},'Removed')))];
 }
 return h('div',{id:'datepicker-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'640px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){
 const p={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'datepicker-audit'}}};
 if(profile==='content')Object.assign(p,{direction:'rtl',datePicker:{className:'provider-picker',style:{letterSpacing:'0.15px'},classNames:{prefix:'provider-prefix',input:'provider-input',suffix:'provider-suffix',popup:{root:'provider-popup',header:'provider-header',body:'provider-body',content:'provider-content',item:'provider-item',footer:'provider-footer',container:'provider-container'}},styles:{popup:{root:{border:'3px solid rgb(120, 60, 30)'},header:{fontWeight:'500'}}},variant:'filled',suffixIcon:'Suffix',clearIcon:'X',allowClear:{}}});
 return h(ConfigProvider,p,h(Scene,{profile}));
}
window.datepickerOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
