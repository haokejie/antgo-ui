export const transferNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Transfer,Input,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const records=()=>[{key:'a',title:'Alpha'},{key:'b',title:'Beta'},{key:'c',title:'Charlie',disabled:true},{key:'d',title:'Delta'},{key:'e',title:'Echo'},{key:'f',title:'Foxtrot'}];
const draft=(id,value)=>h(Input,{id,key:id,defaultValue:value,style:{width:'100px'},'aria-label':id});
const parts=['root','section','header','title','body','list','item','itemIcon','itemContent','footer','actions','source.section','source.header','source.title','source.body','source.list','source.item','source.itemIcon','source.itemContent','source.footer','target.section','target.header','target.title','target.body','target.list','target.item','target.itemIcon','target.itemContent','target.footer'];
const semantics=()=>{const out={};for(const part of parts){const path=part.split('.');if(path.length===1)out[part]='provider-'+part;else(out[path[0]]??={})[path[1]]='provider-'+part.replace('.','-');}return out;};
function Scene({profile}){
 const[targets,setTargets]=React.useState(profile==='content'?['c']:profile==='search-pagination'?['e','f']:['e']),[selected,setSelected]=React.useState([]),[revision,setRevision]=React.useState(0),[alive,setAlive]=React.useState(true);
 const base=(id,set)=>({'data-audit-transfer':id,dataSource:records(),titles:['Source','Target'],render:item=>item.title,onChange:(targetKeys,direction,moveKeys)=>{log(id+'/change',{targetKeys,direction,moveKeys});set?.(targetKeys);},onSelectChange:(sourceSelectedKeys,targetSelectedKeys)=>log(id+'/select',{sourceSelectedKeys,targetSelectedKeys}),onSearch:(direction,value)=>log(id+'/search',{direction,value})});
 let children=[];
 if(profile==='basic'){
  const bound=base('transfer-basic-bound',setTargets);bound.targetKeys=targets;bound.selectedKeys=selected;bound.onSelectChange=(sourceSelectedKeys,targetSelectedKeys)=>{log('transfer-basic-bound/select',{sourceSelectedKeys,targetSelectedKeys});setSelected([...sourceSelectedKeys,...targetSelectedKeys]);};
  children=[h(Transfer,{...bound,key:'bound'}),h(Transfer,{...base('transfer-basic-controlled'),key:'controlled',targetKeys:['e'],selectedKeys:['a']})];
 }else if(profile==='search-pagination'){
  children=[h(Transfer,{...base('transfer-search',setTargets),targetKeys:targets,showSearch:true,oneWay:true,pagination:{pageSize:2},locale:{searchPlaceholder:'Search records',selectCurrent:'Select current',selectAll:'Select all',deselectAll:'Deselect all',selectInvert:'Invert current',removeCurrent:'Remove current',removeAll:'Remove all',remove:'Remove'}})];
 }else if(profile==='content'){
  const p={...base('transfer-content',setTargets),targetKeys:targets,showSearch:true,dataSource:records().slice(0,3).map(({disabled,...item})=>item),className:'caller-transfer',rootClassName:'caller-root',classNames:{root:'local-root',source:{title:'local-source-title'},target:{itemContent:'local-target-content'}},styles:{section:{borderRadius:'6px'},target:{header:{backgroundColor:'rgb(247, 242, 251)'}}},render:item=>({label:draft('transfer-content-'+(targets.includes(item.key)?'target':'source')+'-row-'+item.key,'Draft '+item.title),value:item.title}),footer:(_props,{direction})=>direction==='right'?draft('transfer-content-footer-source','Source draft'):draft('transfer-content-footer-target','Target draft'),actions:['right','left'].map(direction=>h(Button,{id:'transfer-content-move-'+direction,key:direction,type:'primary',size:'small',onClick:e=>log('transfer-content/action',{altKey:e.altKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,button:e.button})},'Move '+direction))};
  children=[h(Button,{id:'transfer-refresh',key:'refresh',onClick:()=>setRevision(1)},'Refresh Region'),h(Button,{id:'transfer-remove',key:'remove',onClick:()=>setAlive(false)},'Remove Region'),h('div',{id:'transfer-content-region',key:'region'},alive?h(React.Fragment,null,h('span',{id:'transfer-content-revision'},String(revision)),h(Transfer,p)):h('div',{id:'transfer-content-removed'},'Removed'))];
 }else{
  children=[h(Form,{name:'transfer-audit-form',initialValues:{targets:['e']},layout:'vertical',onValuesChange:(changedValues,allValues)=>log('values',{changedValues:computedValue(changedValues),allValues:computedValue(allValues)}),onFinish:values=>log('finish',{values})},h(Form.Item,{name:'targets',label:'Assigned records',valuePropName:'targetKeys',hasFeedback:true,validateStatus:'warning'},h(Transfer,base('transfer-form-control'))),h(Button,{id:'transfer-form-submit',type:'primary',htmlType:'submit'},'Submit form'),h(Button,{id:'transfer-form-reset',htmlType:'reset'},'Reset form'))];
 }
 return h('div',{id:'transfer-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'24px',width:'720px',maxWidth:'100%'}},...children);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'transfer-audit'}}};
 if(profile==='content')Object.assign(provider,{direction:'rtl',transfer:{className:'provider-transfer',style:{letterSpacing:'0.2px'},classNames:semantics(),styles:{header:{backgroundColor:'rgb(245, 248, 252)'},source:{itemContent:{outlineColor:'rgb(30, 60, 90)'}},target:{footer:{padding:'7px'}}}}});
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.transferOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
