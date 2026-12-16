export const tableNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Table,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[],pending=[];
const records=[{key:'a',name:'Alice',age:32,team:'platform',active:true,note:'Alpha seed'},{key:'b',name:'Bob',age:24,team:'product',active:false,note:'Beta seed'},{key:'c',name:'Carol',age:36,team:'platform',active:true,note:'Gamma seed'},{key:'d',name:'David',age:28,team:'product',active:true,note:'Delta seed'},{key:'e',name:'Eve',age:22,team:'platform',active:true,note:'Epsilon seed'},{key:'f',name:'Frank',age:42,team:'product',active:true,note:'Zeta seed'}];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const sorterInfo=value=>Array.isArray(value)?value.map(sorterInfo):Object.fromEntries(Object.entries(value).filter(([name])=>name!=='column'));
const columns=()=>[{key:'name',dataIndex:'name',title:'Name'},{key:'age',dataIndex:'age',title:'Age'},{key:'team',dataIndex:'team',title:'Team'}];
const dataColumns=()=>{const result=columns();result[1].sorter=(a,b)=>a.age-b.age;result[2].filters=[{text:'Platform',value:'platform'},{text:'Product',value:'product'}];result[2].onFilter=(value,record)=>record.team===value;return result;};
const scrollRecords=()=>Array.from({length:12},(_,index)=>({key:'s'+String(index+1).padStart(2,'0'),name:'Member '+(index+1),age:20+index,team:index%2?'product':'platform',active:true,note:'Scrollable detail '+(index+1)}));
const scrollColumns=()=>[{key:'name',dataIndex:'name',title:'Name',width:100,fixed:'start'},{key:'age',dataIndex:'age',title:'Age',width:100},{key:'team',dataIndex:'team',title:'Team',width:180},{key:'note',dataIndex:'note',title:'Details',width:540},{key:'key',dataIndex:'key',title:'Key',width:80,fixed:'end'}];
const treeRecords=()=>[{key:'a',name:'Platform',age:40,team:'platform',active:true,note:'Platform parent',children:[{key:'a1',name:'Platform API',age:14,team:'platform',active:true,note:'API child'},{key:'a2',name:'Platform UI',age:18,team:'platform',active:true,note:'UI child',children:[{key:'a21',name:'UI components',age:7,team:'platform',active:true,note:'Components grandchild'}]}]},{key:'f',name:'Product',age:42,team:'product',active:true,note:'Product parent'},{key:'g',name:'Research',age:36,team:'platform',active:true,note:'Research parent',children:[{key:'g1',name:'Research tools',age:12,team:'platform',active:true,note:'Tools child'}]}];
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function Scene({profile}){
 const id='tb-'+profile,[current,setCurrent]=React.useState(1),[pageSize,setPageSize]=React.useState(2),[selected,setSelected]=React.useState(['a']),[expanded,setExpanded]=React.useState(['a']),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const base=name=>({className:name+'-root',rootClassName:name+'-owner',rowKey:'key',dataSource:records,columns:columns(),style:{width:'640px',maxWidth:'100%'},onChange:(pagination,filters,sorter,extra)=>log(name+'/change',{pagination:computedValue(pagination),filters:Object.fromEntries(Object.entries(filters).map(([key,value])=>[key,computedValue(value)])),sorter:computedValue(sorterInfo(sorter)),extra:{currentDataSource:computedValue(extra.currentDataSource),action:extra.action}})});
 let children=[];
 if(profile==='basic'){
  const c=columns();children=[h(Table,{...base(id),key:id,dataSource:records.slice(0,3),pagination:false,bordered:true,columns:[c[0],{key:'details',title:'Details',children:c.slice(1)}],classNames:{body:{cell:'local-cell'}},styles:{header:{cell:{color:'rgb(30, 60, 90)'}}}}),h(Table,{...base(id+'-empty'),key:'empty',dataSource:[],pagination:false,size:'small'})];
 }else if(profile==='data'){
  const c=dataColumns();c.push({key:'active',dataIndex:'active',title:'Active',filters:[{text:'Enabled',value:true},{text:'Disabled',value:false}],onFilter:(value,record)=>record.active===value});
  const controlled=dataColumns();controlled[1].sortOrder='ascend';
  children=[h(Table,{...base(id),key:id,columns:c,pagination:{current,pageSize,total:6,showSizeChanger:false,onChange:(next,size)=>{log(id+'/page',{current:next,pageSize:size});setCurrent(next);setPageSize(size);}}}),h(Table,{...base(id+'-controlled'),key:'controlled',columns:controlled,pagination:false})];
 }else if(profile==='selection'){
  children=[h(Table,{...base(id),key:id,pagination:{defaultPageSize:2,showSizeChanger:false},rowSelection:{selectedRowKeys:selected,preserveSelectedRowKeys:true,getCheckboxProps:record=>({disabled:!record.active}),onChange:(keys,rows,info)=>{setSelected(keys);log(id+'/select',{selectedRowKeys:keys,selectedRows:computedValue(rows),info:{type:info.type}});}}})];
 }else if(profile==='scroll'){
  children=[h(Table,{...base(id),key:id,dataSource:scrollRecords(),columns:scrollColumns(),pagination:false,scroll:{x:1000,y:220}})];
 }else if(profile==='expand'){
  const body=h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Table,{...base(id),dataSource:records.slice(0,3),pagination:false,expandable:{expandedRowKeys:expanded,expandRowByClick:true,rowExpandable:record=>record.active,onExpand:(expanded,record)=>log(id+'/expand',{expanded,record:computedValue(record)}),onExpandedRowsChange:keys=>{setExpanded(keys);log(id+'/expanded',{expandedRowKeys:keys});},expandedRowRender:record=>h(Input,{id:id+'-detail-'+record.key,key:id+'-detail-'+record.key,defaultValue:record.note,'aria-label':'Expanded '+record.key,'data-table-detail':record.key,size:'small',onChange:event=>log(id+'/detail',{value:event.target.value}),style:{width:'220px',maxWidth:'100%',minWidth:'0'}})}}));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'table-expand-audit-region'},body))];
 }else if(profile==='tree'){
  children=[h(Table,{...base(id),key:id,dataSource:treeRecords(),pagination:{defaultPageSize:2,showSizeChanger:false},expandable:{defaultExpandedRowKeys:['a'],onExpand:(expanded,record)=>log(id+'/expand',{expanded,record:computedValue(record)}),onExpandedRowsChange:keys=>log(id+'/expanded',{expandedRowKeys:keys})}})];
 }else{
  const c=columns().slice(0,2);c.push({key:'note',dataIndex:'note',title:'Go note',render:(value,record)=>h(Input,{id:id+'-note-'+record.key,key:id+'-note-'+record.key,defaultValue:value,onChange:event=>log(id+'/input',{value:event.target.value}),'aria-label':'Note '+record.key,'data-table-note':record.key,size:'small',style:{width:'120px',maxWidth:'100%',minWidth:'0'}})});
  const body=h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',width:'100%',maxWidth:'100%',minWidth:'0'}},h('span',{id:id+'-revision'},revision),h(Table,{...base(id),columns:c,pagination:{defaultPageSize:2,showSizeChanger:false},title:rows=>'Visible: '+rows.map(row=>row.key).join(', '),footer:()=>h(Input,{id:id+'-footer-note',key:id+'-footer-note',defaultValue:'Footer seed','aria-label':'Table footer draft',size:'small',style:{width:'180px',maxWidth:'100%',minWidth:'0'}})}));
  children=[h(Button,{id:id+'-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:id+'-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%',minWidth:'0'}},h('div',{id:'table-audit-region'},alive?body:h('span',{id:id+'-removed'},'Removed')))];
 }
 children.unshift(h(Button,{id:id+'-outside',key:'outside'},'Outside table'));
 return h('div',{id:'table-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'16px',width:'800px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){const props={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'table-audit'}}};if(profile==='basic')props.table={className:'provider-table',style:{letterSpacing:'0.15px'},classNames:{header:'provider-header',body:{cell:'provider-cell'},pagination:'provider-pagination'}};return h(ConfigProvider,props,h(Scene,{profile}));}
window.tableOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing Table external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
