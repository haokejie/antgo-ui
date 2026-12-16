export const treeselectNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {TreeSelect,Input,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[],pending=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
const node=(value,title)=>({value,title,business:value,meta:{zero:0,nullable:null,flags:[false,'']}});
const data=()=>[{...node('root','Projects'),children:[node('a','Alpha'),node('b','Beta'),{...node('disabled','Disabled'),disabled:true},{...node('locked','Checkbox disabled'),disableCheckbox:true}]},{...node('other','Other'),children:[node('c','Gamma')]}];
// Read the original deprecated getters and preserve the finite React TreeNode
// descriptor. Every original business property is retained recursively.
function record(value){
 if(React.isValidElement(value)){
  if(value.type!==TreeSelect.TreeNode)throw Error('unregistered TreeSelect callback content');
  return {__treeselectNode:true,type:'tree-node',key:value.key===null?null:String(value.key),props:record(value.props)};
 }
 if(Array.isArray(value))return value.map(record);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([key,descriptor])=>key!=='props'||descriptor.enumerable).map(([key,descriptor])=>[key,record(descriptor.get?value[key]:descriptor.value)]));
 if(typeof value==='function'||typeof value==='symbol')throw Error('unsupported original TreeSelect callback field');
 return value;
}
const wire=value=>computedValue(record(value));
const callbacks=id=>({
 onChange:(value,labelList,extra)=>log(id+'/change',{value:wire(value),labelList:wire(labelList),extra:wire(extra)}),
 onSelect:(value,option)=>log(id+'/select',{value:wire(value),option:wire(option)}),
 onDeselect:(value,option)=>log(id+'/deselect',{value:wire(value),option:wire(option)}),
 onSearch:search=>log(id+'/search',{search}),onOpenChange:open=>log(id+'/open',{open}),onClear:()=>log(id+'/clear',{}),
 onTreeExpand:keys=>log(id+'/expand',{keys:wire(keys)}),onTreeLoad:keys=>log(id+'/loaded',{keys:wire(keys)})
});
function Scene({profile}){
 const refs=React.useRef({}),[bound,setBound]=React.useState('a'),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true),[loaded,setLoaded]=React.useState(false);
 const base=id=>({id,key:id,ref:ref=>{refs.current[id]=ref},className:id+'-root',treeData:data(),treeDefaultExpandedKeys:['root'],virtual:false,allowClear:true,placeholder:'Choose a node',style:{width:'320px',maxWidth:'100%'},...callbacks(id)});
 let children=[];
 if(profile==='single'){
  children=[h(TreeSelect,{...base('ts-single'),defaultValue:'a',classNames:{root:'ts-local-root',popup:{root:'ts-local-popup',itemTitle:'ts-local-title'}},styles:{root:{letterSpacing:'0.2px'},popup:{itemTitle:{fontWeight:'500'}}}}),h(TreeSelect,{...base('ts-controlled'),value:'b'}),h(TreeSelect,{...base('ts-labeled'),labelInValue:true,defaultValue:{value:'a',label:'Cached Alpha'}})];
 }else if(profile==='checked-search'){
  const simple=[{...node('root','Projects'),id:1,pId:0},{...node('a','Alpha'),id:2,pId:1},{...node('b','Beta'),id:3,pId:1},{...node('c','Gamma'),id:4,pId:0}];
  children=[h(TreeSelect,{...base('ts-check'),treeCheckable:true,showCheckedStrategy:TreeSelect.SHOW_PARENT,defaultValue:['a']}),h(TreeSelect,{...base('ts-strict'),treeCheckable:true,treeCheckStrictly:true,defaultValue:[{value:'a',label:'Alpha'}]}),h(TreeSelect,{...base('ts-simple'),treeData:simple,treeDataSimpleMode:{rootPId:0},showSearch:{treeNodeFilterProp:'title'}})];
 }else if(profile==='virtual-load'){
  const rows=Array.from({length:120},(_,index)=>node('row-'+String(index).padStart(3,'0'),'Resource '+String(index).padStart(3,'0')));
  const lazy={...node('lazy','Load branch'),isLeaf:false};if(loaded)lazy.children=[node('loaded','Loaded child')];
  children=[h(Button,{id:'ts-scroll',key:'scroll',onClick:()=>refs.current['ts-virtual'].scrollTo({key:'row-079',align:'top'})},'Resource 079'),h(TreeSelect,{...base('ts-virtual'),treeData:rows,treeDefaultExpandedKeys:undefined,virtual:true,listHeight:168}),h('div',{id:'ts-lazy-region',key:'lazy'},h(TreeSelect,{...base('ts-lazy'),treeData:[lazy],treeDefaultExpandedKeys:undefined,loadData:async node=>{log('ts-lazy/load',{node:wire(node)});await boundary('load');setLoaded(true);}}))];
 }else{
  const raw={...node('root','Workspace'),children:[node('a','Alpha'),node('draft','Draft'),node('b','Beta')]};
  const titleRender=node=>node.value==='draft'?h(Input,{key:'draft',defaultValue:'Go draft','aria-label':'TreeSelect Go draft',onChange:event=>log('input',{value:event.target.value}),style:{width:'112px',maxWidth:'100%'}}):node.title;
  const content=h(React.Fragment,null,h('span',{id:'ts-revision'},revision),h(TreeSelect,{...base('ts-bound'),value:bound,onChange:(value,labels,extra)=>{callbacks('ts-bound').onChange(value,labels,extra);setBound(value);}}),h(TreeSelect,{...base('ts-content'),treeData:[raw],defaultValue:'a',treeTitleRender:titleRender}),h(Form,{name:'ts-form-owner',layout:'vertical',initialValues:{choices:[{value:'a'}]},onValuesChange:(changedValues,allValues)=>log('values',{changedValues:computedValue(changedValues),allValues:computedValue(allValues)}),onFinish:values=>log('finish',{values})},h(Form.Item,{name:['choices',0,'value'],label:'Project'},h(TreeSelect,base('ts-form'))),h(Button,{id:'ts-submit',htmlType:'submit'},'Submit'),h(Button,{id:'ts-reset',htmlType:'reset'},'Reset')));
  children=[h(Button,{id:'ts-set',key:'set',onClick:()=>setBound('c')},'Set Gamma'),h(Button,{id:'ts-focus',key:'focus',onClick:()=>refs.current['ts-bound'].focus()},'Focus'),h(Button,{id:'ts-blur',key:'blur',onClick:()=>refs.current['ts-bound'].blur()},'Blur'),h(Button,{id:'ts-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),h(Button,{id:'ts-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),h('div',{key:'frame',style:{width:'100%',maxWidth:'100%'}},h('div',{id:'ts-content-region'},alive?content:h('span',{id:'ts-removed'},'Removed')))];
 }
 children.unshift(h(Button,{id:'ts-outside',key:'outside'},'Outside tree select'));
 return h('div',{id:'treeselect-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'24px',width:'720px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'treeselect-audit'}}};
 if(profile==='single')provider.treeSelect={classNames:{root:'ts-provider-root',popup:{root:'ts-provider-popup',item:'ts-provider-item',itemTitle:'ts-provider-title',itemSwitcher:'ts-provider-switcher'}},styles:{root:{letterSpacing:'0.1px'},popup:{itemTitle:{color:'rgb(60, 80, 100)'}}}};
 if(profile==='checked-search')provider.direction='rtl';
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.treeselectOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing TreeSelect external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
