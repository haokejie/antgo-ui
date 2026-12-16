export const treeNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Tree,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[],sources=new WeakMap();
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const dom=e=>{const native=e.nativeEvent||e;return{type:native.type,targetID:e.target?.id||'',currentTargetID:e.currentTarget?.id||'',relatedTargetID:e.relatedTarget?.id||'',key:native.key??null,code:native.code??null,button:native.button??null,buttons:native.buttons??null,altKey:native.altKey??null,ctrlKey:native.ctrlKey??null,metaKey:native.metaKey??null,shiftKey:native.shiftKey??null,defaultPrevented:native.defaultPrevented};};
const record=value=>{if(React.isValidElement(value)){const source=sources.get(value);if(!source)throw Error('unregistered Tree Go content source');return{kind:'element',source};}if(Array.isArray(value))return value.map(record);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,record(item)]));return value;};
const node=(key,title)=>({key,title,disabled:false,disableCheckbox:false,'data-audit-key':key,business:key,zero:0,nullable:null});
const actualTree=id=>{const nodes=document.querySelectorAll('[role="tree"][data-audit-tree="'+id+'"]');if(nodes.length!==1||!(nodes[0] instanceof HTMLDivElement))throw Error('missing actual Tree focus target');return nodes[0];};
const nodes=()=>[{...node('root','Projects'),children:[node('a','Alpha'),node('b','Beta'),{...node('disabled','Disabled'),disabled:true},{...node('checkbox-disabled','Checkbox disabled'),disableCheckbox:true}]},node('other','Other')];
function callbacks(id,data){
 const records=new Map();const visit=list=>list.forEach(item=>{records.set(item.key,item);if(item.children)visit(item.children);});visit(data);
 const dataNode=n=>({key:n.key,data:record(records.get(n.key))});
 const info=n=>({...Object.fromEntries(['key','pos'].map(key=>[key,n[key]])),...Object.fromEntries(['expanded','selected','checked','loaded','loading','halfChecked','dragOver','dragOverGapTop','dragOverGapBottom','active'].map(key=>[key,Boolean(n[key])])),data:record(records.get(n.key))});
 const eventInfo=i=>({...('nativeEvent'in i&&i.nativeEvent?{nativeEvent:dom(i.nativeEvent)}:{}),node:info(i.node)});
 return{onExpand:(keys,i)=>log(id+'/expand',{keys,info:{...eventInfo(i),expanded:i.expanded}}),onSelect:(keys,i)=>log(id+'/select',{keys,info:{...eventInfo(i),event:i.event,selected:i.selected,selectedNodes:i.selectedNodes.map(dataNode)}}),onCheck:(value,i)=>log(id+'/check',{value,info:{...eventInfo(i),event:i.event,checked:i.checked,checkedNodes:i.checkedNodes.map(dataNode),...('checkedNodesPositions'in i?{checkedNodesPositions:i.checkedNodesPositions.map(p=>({node:dataNode(p.node),pos:p.pos}))}:{}),...('halfCheckedKeys'in i?{halfCheckedKeys:i.halfCheckedKeys}:{})}}),onClick:(e,n)=>log(id+'/click',{event:dom(e),node:info(n)}),onKeyDown:e=>log(id+'/key',dom(e))};
}
function View({profile}){
 const[selected,setSelected]=React.useState(['a']),[expanded,setExpanded]=React.useState(['root']),[updated,setUpdated]=React.useState(false),[removed,setRemoved]=React.useState(false);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'tree-audit'}}},props=(id,data)=>({id,key:id,'data-audit-tree':id,virtual:false,style:{width:'320px'},treeData:data,...callbacks(id,data)});let body;
 if(profile==='interaction'){
  provider.direction='rtl';const a=nodes(),b=nodes();body=[h(Tree,{...props('tree-interaction',a),showLine:{showLeafIcon:true}}),h(Tree,{...props('tree-controlled',b),defaultExpandedKeys:['root'],selectedKeys:['a']})];
 }else if(profile==='virtual'){
  const leaf=(k,t)=>({...node(k,t),isLeaf:true}),id='tree-virtual',data=[{...node('group','Group'),children:[leaf('nested','Nested row')]},{...node('lazy','Load branch'),isLeaf:false,...(updated?{children:[leaf('loaded','Loaded row')]}:{})},...Array.from({length:60},(_,i)=>{const n=String(i).padStart(2,'0');return leaf('row-'+n,'Row '+n);})];
  const drag=(name,i)=>log(id+'/'+name,{node:i.node.key,event:i.event.type});
  body=[h(Tree,{...props(id,data),height:196,virtual:true,draggable:true,onScroll:e=>log(id+'/scroll',{type:e.type}),onExpand:(keys,i)=>log(id+'/expand',{keys,expanded:i.expanded,node:i.node.key}),onDragStart:i=>drag('drag-start',i),onDragEnd:i=>drag('drag-end',i),
    onDrop:i=>log(id+'/drop',{node:i.node.key,event:i.event.type,dragNode:i.dragNode.key,dragNodesKeys:i.dragNodesKeys,dropPosition:i.dropPosition,dropToGap:i.dropToGap}),
    loadData:n=>{log(id+'/load',{node:n.key});return new Promise((resolve,reject)=>{window.treeOracle.finish=success=>{delete window.treeOracle.finish;if(success){setUpdated(true);resolve()}else reject(Error('Rejected tree load'))}})},
    onLoad:(keys,i)=>log(id+'/loaded',{node:i.node.key,event:i.event,keys})})];
 }else if(profile==='check'){
  const a=nodes(),b=nodes();body=[h(Tree,{...props('tree-conduct',a),checkable:true,defaultExpandAll:true,defaultCheckedKeys:['a']}),h(Tree,{...props('tree-strict',b),checkable:true,checkStrictly:true,defaultExpandAll:true,defaultCheckedKeys:['a']})];
 }else{
  provider.direction='rtl';provider.tree={className:'tree-provider',classNames:{root:'provider-root',item:'provider-item',itemIcon:'provider-icon',itemTitle:'provider-title',itemSwitcher:'provider-switcher'},styles:{itemTitle:{color:'rgb(90, 60, 130)'},item:{minHeight:'28px'}}};
  const title=h(Input,{id:'tree-title-input',key:'title-input','aria-label':'tree title draft',defaultValue:updated?'new server default':'title draft',style:{width:'112px'}});sources.set(title,'node-2-title');
  const b=node('b',updated?'Beta revised':'Beta'),c=node('c','Gamma'),data=[{...node('root','Workspace'),children:[node('a','Alpha'),{...node('note',''),title},...(updated?[c,b]:[b,c])]}],p=props('tree-model',data);
  p.expandedKeys=expanded;p.selectedKeys=selected;p.onExpand=(keys,i)=>{callbacks('tree-model',data).onExpand(keys,i);setExpanded(keys);};p.onSelect=(keys,i)=>{callbacks('tree-model',data).onSelect(keys,i);setSelected(keys);};p.showLine={showLeafIcon:true};p.style={width:updated?'360px':'320px'};
  // The Go common Ref focuses the actual native DIV; rc-tree exposes scrollTo, not focus/blur methods.
  body=[h('div',{id:'tree-audit-region',key:'region'},removed?h('div',{id:'tree-removed'},'Removed'):h(Tree,p)),h(Button,{id:'tree-set',key:'set',onClick:()=>setSelected(['c'])},'Select Gamma'),h(Button,{id:'tree-focus',key:'focus',onClick:()=>actualTree('tree-model').focus()},'Focus tree'),h(Button,{id:'tree-blur',key:'blur',onClick:()=>actualTree('tree-model').blur()},'Blur tree'),h(Button,{id:'tree-refresh',key:'refresh',onClick:()=>setUpdated(true)},'Refresh'),h(Button,{id:'tree-remove',key:'remove',onClick:()=>setRemoved(true)},'Remove')];
 }
 return h(ConfigProvider,provider,...body);
}
function place(env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);host.style.width=env.width+'px';const initial=host.getBoundingClientRect(),spacer=document.createElement('div');spacer.style.height=(env.y-initial.y)+'px';host.before(spacer);host.style.marginLeft=(env.x-initial.x)+'px';}
window.treeOracle={events,mount(profile,env){place(env);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));}};
`;
