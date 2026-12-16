export const calendarNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Calendar,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import 'dayjs/locale/zh-cn';
dayjs.extend(utc);dayjs.locale('zh-cn');
const h=React.createElement,events=[];
const start=()=>dayjs.utc('2026-11-12T00:00:00.000Z').locale('zh-cn');
const december=()=>dayjs.utc('2026-12-12T00:00:00.000Z').locale('zh-cn');
const wire=value=>({kind:'date-only',civil:{year:value.year(),month:value.month()+1,day:value.date()}});
const text=value=>value.format('YYYY-MM-DD');
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const field=(identity,seed,part,change)=>h(Input,{key:identity,defaultValue:seed,['data-cal-'+part]:'true','aria-label':part+' draft',style:{width:'100%',maxWidth:'180px',minWidth:'0',paddingInline:'2px'},onChange:event=>change({value:event.target.value})});
function Scene({profile}){
 const id='cl-'+profile,[value,setValue]=React.useState(start),[mode,setMode]=React.useState('month'),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const controlled=profile==='content'||profile==='region';
 const base={className:id+'-root',defaultValue:start(),fullscreen:false,style:{width:'100%',minWidth:'0'},onChange:next=>{if(controlled)setValue(next);log(id+'/change',{value:wire(next)})},onPanelChange:(next,type)=>{if(controlled)setMode(type);log(id+'/panel',{value:wire(next),mode:type})},onSelect:(next,info)=>log(id+'/select',{value:wire(next),source:info.source})};
 if(controlled){base.value=value;base.mode=mode;}
 let children=[];
 if(profile==='basic')children=[h(Calendar,{...base,key:id})];
 else if(profile==='limits')children=[h(Calendar,{...base,key:id,showWeek:true,validRange:[dayjs.utc('2026-11-05'),dayjs.utc('2026-11-25')],disabledDate:date=>date.date()===15})];
 else if(profile==='content'){
  const cellRender=(current,info)=>info.type==='month'?'Month '+(current.month()+1):current.date()===12?field('cl-content-cell-'+text(current),'Cell seed','cell',data=>log(id+'/input',data)):'Note '+current.date();
  const headerRender=({value,type,onChange,onTypeChange})=>h('div',{id:'cl-content-header',style:{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'8px',padding:'8px',width:'100%',minWidth:'0'}},h('strong',{id:'cl-content-value'},text(value)+' '+type),field('cl-content-header-field','Header seed','header',data=>log(id+'/header-input',data)),h(Button,{id:'cl-content-december',size:'small',onClick:()=>onChange(december())},'December'),h(Button,{id:'cl-content-year',size:'small',onClick:()=>onTypeChange('year')},'Year'));
  children=[h(Calendar,{...base,key:id,fullscreen:true,cellRender,headerRender,classNames:{root:'local-calendar',itemContent:'local-item-content'},styles:{root:{borderRadius:'9px'},itemContent:{color:'rgb(30, 60, 90)'}}})];
 }else{
  const cellRender=(current,info)=>info.type==='date'&&text(current)==='2026-11-12'?field('cl-region-cell','Region seed','cell',data=>log(id+'/input',data)):null;
  children=[h(Button,{id:'cl-region-refresh',key:'refresh',onClick:()=>setRevision('1')},'Refresh'),h(Button,{id:'cl-region-remove',key:'remove',onClick:()=>setAlive(false)},'Remove'),h('div',{key:'frame',style:{width:'100%',minWidth:'0'}},h('div',{id:'cl-region-host'},alive?h(React.Fragment,null,h('span',{id:'cl-region-revision'},revision),h(Calendar,{...base,key:id,cellRender})):h('div',{id:'cl-region-removed'},'Removed')))];
 }
 return h('div',{id:'calendar-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'16px',width:'640px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){
 const props={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'calendar-audit'}}};
 if(profile==='content'){props.direction='rtl';props.calendar={className:'provider-calendar',style:{letterSpacing:'0.2px'},classNames:{body:'provider-body',item:'provider-item'},styles:{header:{outlineColor:'rgb(90, 60, 30)'},itemContent:{fontWeight:'500'}}};}
 return h(ConfigProvider,props,h(Scene,{profile}));
}
window.calendarOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
