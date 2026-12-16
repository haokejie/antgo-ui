export const listyNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Listy,Input,Button,ConfigProvider} from 'antd';
const h=React.createElement,events=[],pending=[];
const rows=count=>Array.from({length:count},(_,index)=>({key:'row-'+String(index).padStart(2,'0'),label:'Item '+String(index).padStart(2,'0'),group:String.fromCharCode(65+Math.floor(index/5))}));
const text=(row,index)=>row.label+' · source '+index;
const group=()=>({key:row=>row.group,title:(key,items)=>'Group '+key+' · '+items.length});
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function HeaderInput({group}){const id=React.useId();return h(Input,{id,key:group,defaultValue:'Header '+group+' seed','aria-label':'Group draft '+group,size:'small',style:{width:'100%',maxWidth:'100%',minWidth:'0'}});}
function Scene({profile}){
 const id='ly-'+profile,ref=React.useRef(null),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),[bound,setBound]=React.useState('Bound seed');
 const base=name=>({ref,className:name+'-root',rootClassName:name+'-owner',items:rows(12),rowKey:'key',itemRender:text,style:{width:'640px',maxWidth:'100%'}});
 let children=[];
 if(profile==='basic'){
  children=[h(Listy,{...base(id),key:id,items:rows(4),classNames:{item:'local-item'},styles:{item:{color:'rgb(90, 60, 30)'}}}),h(Listy,{...base(id+'-empty'),ref:undefined,key:'empty',rootClassName:undefined,items:[]})];
 }else if(profile==='groups'){
  const items=rows(24).map((row,index)=>({...row,group:String.fromCharCode(65+index%3)}));
  children=[h(Button,{id:id+'-group',key:'group',onClick:()=>ref.current.scrollTo({groupKey:'B',align:'top'})},'Group B'),h(Button,{id:id+'-item',key:'item',onClick:()=>ref.current.scrollTo({key:'row-09',align:'top'})},'Item 09'),h(Button,{id:id+'-top',key:'top',onClick:()=>ref.current.scrollTo(0)},'Top'),h(Listy,{...base(id),key:id,items,height:180,sticky:true,group:group()})];
 }else if(profile==='virtual'){
  children=[h(Button,{id:id+'-item',key:'item',onClick:()=>ref.current.scrollTo({key:'row-150',align:'top',offset:0})},'Item 150'),h(Button,{id:id+'-group',key:'group',onClick:()=>ref.current.scrollTo({groupKey:'B',align:'top'})},'Group B'),h(Button,{id:id+'-top',key:'top',onClick:()=>ref.current.scrollTo({top:0})},'Top'),h(Listy,{...base(id),key:id,items:rows(200),height:240,virtual:true,sticky:true,group:group()})];
 }else{
  const itemRender=row=>{const children=[h(Input,{key:'draft',defaultValue:'Seed '+row.key,onChange:event=>log('input',{value:event.target.value}),'aria-label':'Draft '+row.key,'data-listy-row':row.key,size:'small',style:{width:'100%',maxWidth:'100%',minWidth:'0'}})];if(row.key==='row-00')children.push(h(Input,{key:'bound',value:bound,onChange:event=>setBound(event.target.value),'aria-label':'Bound row-00',size:'small',style:{width:'100%',maxWidth:'100%',minWidth:'0'}}));return h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',width:'100%',maxWidth:'100%',minWidth:'0'}},...children);};
  const body=h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Listy,{...base(id),height:240,virtual:true,sticky:true,group:{key:row=>row.group,title:key=>h(HeaderInput,{key,group:key})},itemRender}));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:id+'-bottom',key:'bottom',onClick:()=>ref.current.scrollTo({key:'row-11',align:'bottom'})},'Last item'),h(Button,{id:id+'-top',key:'top',onClick:()=>ref.current.scrollTo(0)},'First item'),h(Button,{id:id+'-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'listy-audit-region'},alive?body:h('span',{id:id+'-removed'},'Removed')))];
 }
 children.unshift(h(Button,{id:id+'-outside',key:'outside'},'Outside list'));
 return h('div',{id:'listy-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'800px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){const props={theme:{hashed:false,cssVar:{prefix:'ant',key:'listy-audit'}}};if(profile==='basic')props.listy={className:'provider-listy',style:{letterSpacing:'0.15px'},classNames:{root:'provider-root',item:'provider-item',groupHeader:'provider-group'},styles:{item:{color:'rgb(30, 60, 90)'}}};return h(ConfigProvider,props,h(Scene,{profile}));}
window.listyOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing Listy external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
