export const carouselNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Carousel,Input,Button,ConfigProvider} from 'antd';
import zhCN from 'antd/locale/zh_CN';
const h=React.createElement,events=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const card=(index,height,...children)=>h('div',{'data-drag-surface':String(index),style:{height:height+'px',boxSizing:'border-box',background:'#364d79',color:'#fff',padding:'20px',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:'8px',textAlign:'center'}},...children);
const slides=count=>Array.from({length:count},(_,index)=>h('div',{key:String(index)},card(index,140,'Slide '+index)));
const wrap=(id,child)=>h('div',{'data-audit-csl':id,key:id,style:{width:'480px',maxWidth:'100%',minWidth:'0'}},child);
function Scene({profile}){
 const refs=React.useRef({}),[shared,setShared]=React.useState('Shared initial'),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const base=id=>({id,ref:r=>{refs.current[id]=r},arrows:true,speed:120,beforeChange:(current,next)=>log(id+'/before',{current,next}),afterChange:current=>log(id+'/after',{current}),swipeEvent:direction=>log(id+'/swipe',{direction})});
 const controls=id=>h('div',{key:id+'-controls',style:{display:'flex',flexWrap:'wrap',gap:'8px'}},h(Button,{id:id+'-next',onClick:()=>refs.current[id].next()},'Next'),h(Button,{id:id+'-prev',onClick:()=>refs.current[id].prev()},'Prev'),h(Button,{id:id+'-goto',onClick:()=>refs.current[id].goTo(3,true)},'Go 3'));
 let children=[];
 if(profile==='basic')children=[wrap('cr-basic',h(Carousel,base('cr-basic'),...slides(4))),controls('cr-basic')];
 else if(profile==='directions'){
  children=['cr-fade','cr-vertical','cr-rtl'].map(id=>{const p=base(id);let contents=slides(4);if(id==='cr-fade'){Object.assign(p,{rtl:false,infinite:false,adaptiveHeight:true,effect:'fade'});contents=[100,170,140].map((height,index)=>h('div',{key:String(index)},card(index,height,'Slide '+index)));}if(id==='cr-vertical')p.dotPlacement='start';if(id==='cr-rtl')p.initialSlide=1;return wrap(id,h(Carousel,p,...contents));});
 }else if(profile==='autoplay'){
  children=[wrap('cr-time',h(Carousel,{...base('cr-time'),autoplay:{dotDuration:true},autoplaySpeed:10000,pauseOnFocus:true},...slides(4))),h(Button,{id:'cr-time-pause',key:'pause',onClick:()=>refs.current['cr-time'].innerSlider.pause('paused')},'Pause'),h(Button,{id:'cr-time-play',key:'play',onClick:()=>refs.current['cr-time'].autoPlay('play')},'Play'),h(Button,{id:'cr-time-reset',key:'reset',onClick:()=>refs.current['cr-time'].goTo(0,true)},'Reset')];
 }else{
  const contents=Array.from({length:3},(_,index)=>h('div',{key:String(index)},card(index,190,'Slide '+index,h(Input,{key:'draft-'+index,defaultValue:'Draft '+index,'data-draft':String(index),'aria-label':'Draft',style:{width:'160px'},onChange:event=>log('cr-content/draft-'+index,{value:event.target.value})}),h(Input,{key:'shared-'+index,value:shared,'data-shared':String(index),'aria-label':'Shared',style:{width:'160px'},onChange:event=>{log('cr-content/shared-'+index,{value:event.target.value});setShared(event.target.value)}}))));
  const p={...base('cr-content'),draggable:true,className:'caller-inner',rootClassName:'caller-root',style:{letterSpacing:'0.2px'}};
  children=[h(Button,{id:'cr-content-refresh',key:'refresh',onClick:()=>setRevision('1')},'Refresh'),h(Button,{id:'cr-content-remove',key:'remove',onClick:()=>setAlive(false)},'Remove'),h('div',{id:'cr-content-region',key:'region'},alive?h(React.Fragment,null,h('span',{id:'cr-content-revision'},revision),wrap('cr-content',h(Carousel,p,...contents))):h('div',{id:'cr-content-removed'},'Removed'))];
 }
 return h('div',{id:'carousel-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'stretch',gap:'16px',width:'720px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'carousel-audit'}}};if(profile==='directions')provider.direction='rtl';if(profile==='content')provider.carousel={className:'provider-inner',style:{borderRadius:'6px'}};return h(ConfigProvider,provider,h(Scene,{profile}));}
window.carouselOracle={events,mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
