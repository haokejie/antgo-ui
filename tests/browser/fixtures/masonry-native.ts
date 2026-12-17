export const masonryNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Masonry,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[],renders=[];
function baseItems(profile){
 const heights=profile==='layout'?[88,56,42,42,72,64]:[100,72,116,64,90,60];
 return heights.map((height,index)=>{
  const item={key:'item-'+index,data:{label:'Record '+String(index+1).padStart(2,'0'),height,kind:profile==='renderer'&&index===1?'input':'plain',payload:{order:index}}};
  if(profile==='layout'){
   item.key=[0,'pinned','zero','false','null','grow'][index];
   item.data.label=['Zero key','Pinned','Zero child','False child','Null child','Fresh height'][index];
   if(index===1){item.column=2;item.height=999;}
   if(index===5)item.data.kind='grow';
  }
  return item;
 });
}
function Tile({info,profile}){
 const[grown,setGrown]=React.useState(false),id='masonry-'+profile+'-item-'+info.data.payload.order+'-content';
 const children=[h('span',{key:'label',id:id+'-label','data-masonry-label':''},info.data.label+(profile==='renderer'?' · index '+info.index+' · column '+info.column:''))];
 if(info.data.kind==='input')children.push(h(Input,{id:'masonry-renderer-draft',key:'input',defaultValue:'Go draft','aria-label':'Masonry draft',style:{width:'130px'}}));
 if(info.data.kind==='grow')children.push(h('button',{key:'grow',id:'masonry-layout-grow',className:'',type:'button',onClick:()=>setGrown(true)},grown?'Grown':'Grow'));
 const body=h('div',{id,className:'',style:{height:(info.data.height+(grown?40:0))+'px',boxSizing:'border-box',padding:'8px',border:'1px solid rgb(190, 200, 210)',background:'rgb(245, 248, 250)'}},...children);
 return info.data.kind==='grow'?h('div',{id:'masonry-layout-grow-region'},body):body;
}
function childrenItems(profile){
 return baseItems(profile).map((item,index)=>{
  if(profile==='layout'&&index===2)return{...item,children:0};
  if(profile==='layout'&&index===3)return{...item,children:false};
  if(profile==='layout'&&index===4)return{...item,children:null};
  return{...item,children:h(Tile,{info:{...item,index,column:0},profile})};
 });
}
function recordLayout(profile,items){
 const raw=[],data=items.map(item=>{
  const next={...item};
  if(React.isValidElement(item.children)){
   const child=item.children;
   if(child.type!==Tile||child.props.profile!==profile||child.props.info.key!==item.key)throw Error('Unexpected Masonry business Children role');
   raw.push({...item,children:{reactElement:true,symbol:Symbol.keyFor(child.$$typeof),type:child.type.name,key:child.key,ownKeys:Object.keys(child),props:structuredClone(child.props)}});
   next.children={kind:'element',owner:'masonry-'+profile,key:item.key,part:'children'};
  }else raw.push(structuredClone(item));
  return next;
 });
 events.push({name:'layout',data:structuredClone(data),raw});
}
function View({profile}){
 const[alive,setAlive]=React.useState(true),[revision,setRevision]=React.useState(0);
 const items=React.useMemo(()=>profile==='renderer'?baseItems(profile):childrenItems(profile),[profile]);
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'masonry-audit'}},masonry:{classNames:{root:'provider-masonry',item:'provider-masonry-item'},styles:{root:{letterSpacing:'0.2px'},item:{color:'rgb(45, 60, 75)'}}}};
 if(profile==='responsive'){provider.direction='rtl';if(revision)provider.theme.token={screenXL:1500};}
 const props={className:'masonry-audit-'+profile,rootClassName:'caller-masonry-root',classNames:{item:'local-masonry-item'},styles:{item:{fontWeight:400}},style:{width:'600px',maxWidth:'100%'},fresh:true,columns:profile==='responsive'?{xs:1,sm:2,md:3,xl:4}:profile==='renderer'?{xs:1,sm:2,md:3}:3,gutter:profile==='responsive'?[{xs:8,md:16},{xs:10,md:20}]:[12,16],items,onLayoutChange:items=>recordLayout(profile,items)};
 if(profile==='renderer')props.itemRender=info=>{renders.push({key:info.key,index:info.index,column:info.column});return h(Tile,{key:info.key,info,profile});};
 const root=alive?h(Masonry,props):h('div',{id:'masonry-renderer-removed'},'Removed');
 if(profile==='responsive')return h(ConfigProvider,provider,root,h(Button,{id:'masonry-screen-xl',type:'primary',onClick:()=>setRevision(1)},'XL 1500px'));
 if(profile!=='renderer')return h(ConfigProvider,provider,root);
 return h(ConfigProvider,provider,h('div',{id:'masonry-renderer-parent'},alive?h('div',{id:'masonry-renderer-render',style:{display:'contents'}},root):root),h(Button,{id:'masonry-renderer-sibling',onClick:()=>setRevision(1)},'Update sibling'),h('div',{id:'masonry-renderer-sibling-region'},h('div',{id:'masonry-renderer-revision'},String(revision))),h(Button,{id:'masonry-renderer-remove',onClick:()=>setAlive(false)},'Remove'));
}
function place(env){
 document.documentElement.lang=env.lang;
 for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);
 document.body.style.minHeight=env.documentHeight+'px';
 const host=document.getElementById('holder');
 let spacer=document.getElementById('masonry-native-spacer');if(!spacer){spacer=document.createElement('div');spacer.id='masonry-native-spacer';host.before(spacer);}
 spacer.style.height='0px';host.style.marginLeft='0px';
 for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);
 host.style.width=env.width+'px';const rect=host.getBoundingClientRect();
 spacer.style.height=(env.y-rect.y)+'px';host.style.marginLeft=(env.x-rect.x)+'px';
}
window.masonryOracle={events,renders,place,mount(profile,environment){place(environment);flushSync(()=>createRoot(document.getElementById('holder')).render(h(View,{profile})));}};
`;
