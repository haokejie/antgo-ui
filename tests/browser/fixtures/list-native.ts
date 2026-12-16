export const listNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {List,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[];
const records=count=>Array.from({length:count},(_,index)=>({key:'row-'+index,label:'Record '+String(index+1).padStart(2,'0')}));
const log=(name,data)=>events.push({name,data:structuredClone(data)});
function item(layout,record,index){
 const id='list-'+layout+'-'+record.key,props={id,'data-testid':id,actions:[h('a',{id:id+'-link',href:'#list-'+record.key,key:'details'},'Details'),0,false],extra:'Extra',classNames:{actions:'local-actions'},styles:{actions:{letterSpacing:'0.1px'}}};
 if(layout==='vertical'){props.extra=0;props.styles.extra={width:'64px'};}
 if(index===1){if(layout==='vertical')props.extra=false;return h(List.Item,props,h(List.Item.Meta,{id:id+'-meta',avatar:0,title:0,description:false}));}
 if(index===2)return h(List.Item,props,'scalar ',h('span',{id:id+'-body'},'body'));
 return h(List.Item,props,h(List.Item.Meta,{id:id+'-meta',avatar:'L',title:record.label,description:'Description'}));
}
function View({profile}){
 const[current,setCurrent]=React.useState(1),[size,setSize]=React.useState(3),[alive,setAlive]=React.useState(true);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'list-audit'}}},style={width:'520px',maxWidth:'100%'};let body;
 if(profile==='content'){
  provider.direction='rtl';provider.list={className:'provider-list',style:{letterSpacing:'0.2px'},item:{classNames:{actions:'provider-actions',extra:'provider-extra'},styles:{actions:{color:'rgb(90, 60, 130)'},extra:{color:'rgb(70, 100, 120)'}}}};
  body=['horizontal','vertical'].map(layout=>h(List,{id:'list-'+layout,key:layout,'data-testid':'list-'+layout,className:'local-list',dataSource:records(3),rowKey:'key',itemLayout:layout,size:'small',bordered:true,header:0,footer:0,extra:0,style,renderItem:(record,index)=>item(layout,record,index)}));
 }else if(profile==='grid'){
  body=[h(List,{id:'list-grid',key:'grid','data-testid':'list-grid',dataSource:records(4),rowKey:'key',grid:{column:3,xs:1,sm:2,md:3,lg:4,gutter:[16,20]},style,renderItem:record=>h(List.Item,{'data-testid':'list-grid-item-'+record.key,style:{padding:'8px',border:'1px solid rgb(217, 217, 217)'},colStyle:{minWidth:'0'}},record.label)}),h(List,{id:'list-empty',key:'empty','data-testid':'list-empty',bordered:true,locale:{emptyText:'No records'},style}),h(List,{id:'list-loading',key:'loading','data-testid':'list-loading',loading:true,style})];
 }else if(profile==='zero'){
  body=[h(List,{id:'list-zero','data-testid':'list-zero',dataSource:['first','second'],pagination:{total:0,current:2,pageSize:0,simple:true,showSizeChanger:false,onChange:(current,pageSize)=>log('change',{current,pageSize})},renderItem:value=>h(List.Item,{},value)})];
 }else{
  const header=h(Input,{id:'list-render-draft',key:'list-render-draft',defaultValue:'Go draft','aria-label':'List header draft',style:{width:'130px'}});
  const props={id:'list-render','data-testid':'list-render',bordered:true,style,header,dataSource:records(8),rowKey:'key',pagination:{position:'both',current,pageSize:size,showSizeChanger:false,'data-testid':'list-render-pagination',onChange:(page,pageSize)=>{log('change',{current:page,pageSize});setCurrent(page);setSize(pageSize);}},renderItem:(record,index)=>{const id='list-render-item-'+record.key;return h(List.Item,{id,'data-testid':id,'data-render-index':String(index)},record.label+' · index '+index);}};
  body=[h('div',{id:'list-render-parent',key:'parent'},alive?h('div',{id:'list-render-render',style:{display:'contents'}},h(List,props)):h('div',{id:'list-render-removed'},'Removed')),h(Button,{id:'list-render-set',key:'set',onClick:()=>setCurrent(1)},'Set page 1'),h(Button,{id:'list-render-remove',key:'remove',onClick:()=>setAlive(false)},'Remove')];
 }
 return h(ConfigProvider,provider,...body);
}
function place(env){
 document.documentElement.lang=env.lang;
 for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);
 document.body.style.minHeight=env.documentHeight+'px';
 const host=document.getElementById('holder');
 let spacer=document.getElementById('list-native-spacer');if(!spacer){spacer=document.createElement('div');spacer.id='list-native-spacer';host.before(spacer);}
 spacer.style.height='0px';host.style.marginLeft='0px';
 for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);
 host.style.width=env.width+'px';const rect=host.getBoundingClientRect();
 spacer.style.height=(env.y-rect.y)+'px';host.style.marginLeft=(env.x-rect.x)+'px';
}
window.listOracle={events,place,mount(profile,environment){place(environment);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));}};
`;
