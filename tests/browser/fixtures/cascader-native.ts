export const cascaderNativeFactory = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Cascader,Input,Button,ConfigProvider,Form} from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {computedValue} from '../../internal/browser/shared/computed.ts';
const h=React.createElement,events=[],pending=[];
const log=(name,data)=>events.push({name,data:structuredClone(data)});
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
const choices=()=>[
 {value:'root',label:'Projects',children:[{value:'a',label:'Alpha'},{value:'b',label:'Beta'},{value:'disabled',label:'Disabled',disabled:true},{value:'locked',label:'Checkbox disabled',disableCheckbox:true}]},
 {value:'other',label:'Other',children:[{value:'c',label:'Gamma'}]}
];
const callbacks=id=>({
 onChange:(value,selectedOptions)=>log(id+'/change',{value:computedValue(value),selectedOptions:computedValue(selectedOptions)}),
 onSearch:search=>log(id+'/search',{search}),
 onOpenChange:open=>log(id+'/open',{open}),
 onClear:()=>log(id+'/clear',{})
});
function Scene({profile}){
 const refs=React.useRef({}),[bound,setBound]=React.useState(['root','a']),[revision,setRevision]=React.useState('0'),[alive,setAlive]=React.useState(true);
 const base=id=>({id,key:id,ref:r=>{refs.current[id]=r},className:id+'-root',options:choices(),placeholder:'Choose a path',style:{width:'320px',maxWidth:'100%'},...callbacks(id)});
 const panel=id=>({key:id,className:id+'-root',options:choices(),style:{maxWidth:'100%'},onChange:callbacks(id).onChange});
 let children=[];
 if(profile==='single'){
  children=[
   h(Cascader,{...base('ca-single'),defaultValue:['root','a'],classNames:{root:'ca-local-root',popup:{root:'ca-local-popup',listItem:'ca-local-option'}},styles:{root:{letterSpacing:'0.2px'},popup:{listItem:{fontWeight:'500'}}}}),
   h(Cascader,{...base('ca-controlled'),value:['root','b']}),
   h(Cascader,{...base('ca-hover'),changeOnSelect:true,expandTrigger:'hover',allowClear:false})
  ];
 }else if(profile==='multiple'){
  children=[
   h(Cascader,{...base('ca-multiple'),multiple:true,defaultValue:[['root','a']]}),
   h(Cascader,{...base('ca-child'),multiple:true,showCheckedStrategy:Cascader.SHOW_CHILD,defaultValue:[['root','a'],['root','b']]})
  ];
 }else if(profile==='search-panel'){
  children=[
   h(Cascader,{...base('ca-search'),showSearch:{limit:false,matchInputWidth:false,autoClearSearchValue:false}}),
   h(Cascader.Panel,{...panel('ca-panel'),defaultValue:['root','a']}),
   h(Cascader.Panel,{...panel('ca-panel-multiple'),multiple:true,defaultValue:[['root','a']]})
  ];
 }else{
  const draft={value:'draft',label:'Draft'},options=[{value:'root',label:'Workspace',children:[{value:'a',label:'Alpha'},draft,{value:'b',label:revision==='0'?'Beta':'Beta revised'}]},{value:'other',label:'Other',children:[{value:'c',label:'Gamma'}]}];
  const content=h(React.Fragment,null,
   h('span',{id:'ca-revision'},revision),
   h(Cascader,{...base('ca-bound'),value:bound,onChange:(value,selectedOptions)=>{callbacks('ca-bound').onChange(value,selectedOptions);setBound(value);}}),
   h(Cascader.Panel,{...panel('ca-content'),options,defaultValue:['root','a'],optionRender:option=>option.value==='draft'?h(Input,{key:'draft',defaultValue:'Go draft','aria-label':'Cascader Go draft',onChange:event=>log('input',{value:event.target.value}),style:{width:'112px',maxWidth:'100%'}}):option.label}),
   h(Form,{name:'ca-form-owner',layout:'vertical',initialValues:{path:['root','a']},onValuesChange:(changedValues,allValues)=>log('values',{changedValues:computedValue(changedValues),allValues:computedValue(allValues)}),onFinish:values=>log('finish',{values})},
    h(Form.Item,{name:'path',label:'Project path'},h(Cascader,base('ca-form'))),
    h(Button,{id:'ca-submit',htmlType:'submit'},'Submit'),
    h(Button,{id:'ca-reset',htmlType:'reset'},'Reset'))
  );
  children=[
   h(Button,{id:'ca-set',key:'set',onClick:()=>setBound(['other','c'])},'Set Gamma'),
   h(Button,{id:'ca-focus',key:'focus',onClick:()=>refs.current['ca-bound'].focus()},'Focus'),
   h(Button,{id:'ca-blur',key:'blur',onClick:()=>refs.current['ca-bound'].blur()},'Blur'),
   h(Button,{id:'ca-refresh',key:'refresh',onClick:async()=>{await boundary('refresh');setRevision('1');}},'Refresh Region'),
   h(Button,{id:'ca-remove',key:'remove',onClick:async()=>{await boundary('remove');setAlive(false);}},'Remove Region'),
   h('div',{id:'ca-content-region',key:'region',style:{width:'100%',maxWidth:'100%'}},alive?content:h('span',{id:'ca-removed'},'Removed'))
  ];
 }
 children.unshift(h(Button,{id:'ca-outside',key:'outside'},'Outside cascader'));
 return h('div',{id:'cascader-audit-host',style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'24px',width:'720px',maxWidth:'100%',minWidth:'0'}},...children);
}
function View({profile}){
 const provider={locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'cascader-audit'}}};
 if(profile==='single')provider.cascader={classNames:{root:'ca-provider-root',popup:{root:'ca-provider-popup',list:'ca-provider-list',listItem:'ca-provider-option'}},styles:{root:{letterSpacing:'0.1px'},popup:{listItem:{color:'rgb(60, 80, 100)'}}}};
 if(profile==='search-panel')provider.direction='rtl';
 return h(ConfigProvider,provider,h(Scene,{profile}));
}
window.cascaderOracle={events,release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing Cascader external HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[name,value]of Object.entries(env.bodyCSS))document.body.style.setProperty(name,value);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[name,value]of Object.entries(env.css))host.style.setProperty(name,value);for(const[name,value]of Object.entries({position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'}))host.style.setProperty(name,value);flushSync(()=>createRoot(host).render(h(View,{profile})));}};
`;
