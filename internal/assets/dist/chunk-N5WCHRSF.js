import{a as E}from"./chunk-3CWYZS4V.js";import{b as f,c as A,d as x}from"./chunk-H5GPUV2M.js";import"./chunk-V6ONWJIB.js";import"./chunk-KWIL6GZY.js";import{a as z,c as M}from"./chunk-A73MCUX6.js";import"./chunk-RTTFQFEY.js";import{c as C,e as $}from"./chunk-XM2XJ2EW.js";import{k as S}from"./chunk-WNQO3XOG.js";import"./chunk-2ZWUMS27.js";import"./chunk-EFK2FI5Q.js";import"./chunk-7NNBHM3I.js";import"./chunk-IKIVF7OO.js";import"./chunk-Q47K6636.js";import"./chunk-IZUUJIN3.js";import"./chunk-B2PUSWCP.js";import{D as k,F as y}from"./chunk-I6ASUC5K.js";import"./chunk-HQCHCZME.js";import{b,lb as H}from"./chunk-KL7RZOFX.js";var K={component:`__HASH__[data-antgo-component="switcher"] {
  --switch-height: var(--ant-switch-track-height);
  --switch-min-width: var(--ant-switch-track-min-width);
  --switch-handle: var(--ant-switch-handle-size);
  --switch-inner-min: var(--ant-switch-inner-min-margin);
  --switch-inner-max: var(--ant-switch-inner-max-margin);
  box-sizing: border-box;
  position: relative;
  display: inline-block;
  min-width: var(--switch-min-width);
  height: var(--switch-height);
  padding: 0;
  border: 0;
  border-radius: 100px;
  margin: 0;
  color: var(--ant-color-text);
  font-family: var(--ant-font-family);
  font-size: var(--ant-font-size);
  line-height: var(--switch-height);
  list-style: none;
  vertical-align: middle;
  background: var(--ant-color-text-quaternary);
  cursor: pointer;
  user-select: none;
  transition: all var(--ant-motion-duration-mid);
  -webkit-tap-highlight-color: transparent;
}
__HASH__[data-antgo-component="switcher"]:where([data-antgo-small="true"]) {
  --switch-height: var(--ant-switch-track-height-sm);
  --switch-min-width: var(--ant-switch-track-min-width-sm);
  --switch-handle: var(--ant-switch-handle-size-sm);
  --switch-inner-min: var(--ant-switch-inner-min-margin-sm);
  --switch-inner-max: var(--ant-switch-inner-max-margin-sm);
}
__HASH__[data-antgo-component="switcher"]:where(:hover:not(:disabled)) { background: var(--ant-color-text-tertiary); }
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]) { background: var(--ant-color-primary); }
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]:hover:not(:disabled)) { background: var(--ant-color-primary-hover); }
__HASH__[data-antgo-component="switcher"]:where(:focus-visible) {
  outline: var(--ant-line-width-focus) solid var(--ant-color-primary-border);
  outline-offset: var(--ant-line-width);
  transition: outline-offset 0s, outline 0s;
}
__HASH__[data-antgo-component="switcher"]:where(:disabled) { cursor: not-allowed; opacity: var(--ant-opacity-loading); }
__HASH__[data-antgo-component="switcher"]:where(:disabled) * { cursor: not-allowed; box-shadow: none; }
__HASH__[data-antgo-component="switcher"] > [data-antgo-semantic-part="indicator"] {
  position: absolute;
  top: var(--ant-switch-track-padding);
  inset-inline-start: var(--ant-switch-track-padding);
  width: var(--switch-handle);
  height: var(--switch-handle);
  transition: all var(--ant-motion-duration-mid) ease-in-out;
}
__HASH__[data-antgo-component="switcher"] > [data-antgo-semantic-part="indicator"]::before {
  position: absolute;
  inset: 0;
  border-radius: calc(var(--ant-switch-handle-size) / 2);
  background-color: var(--ant-switch-handle-bg);
  box-shadow: var(--ant-switch-handle-shadow);
  transition: all var(--ant-motion-duration-mid) ease-in-out;
  content: "";
}
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]) > [data-antgo-semantic-part="indicator"] {
  inset-inline-start: calc(100% - var(--switch-handle) - var(--ant-switch-track-padding));
}
__HASH__[data-antgo-component="switcher"]:where(:active:not(:disabled)) > [data-antgo-semantic-part="indicator"]::before { inset-inline-end: -30%; inset-inline-start: 0; }
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]:active:not(:disabled)) > [data-antgo-semantic-part="indicator"]::before { inset-inline-start: -30%; inset-inline-end: 0; }
__HASH__[data-antgo-component="switcher"] > [data-antgo-part="switch-inner"] {
  display: block;
  overflow: hidden;
  height: 100%;
  border-radius: 100px;
  padding-inline-start: var(--switch-inner-max);
  padding-inline-end: var(--switch-inner-min);
  transition: padding-inline-start var(--ant-motion-duration-mid) ease-in-out, padding-inline-end var(--ant-motion-duration-mid) ease-in-out;
}
__HASH__[data-antgo-component="switcher"] [data-antgo-semantic-part="content"] {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--switch-height);
  color: var(--ant-color-text-light-solid);
  font-size: var(--ant-font-size-sm);
  pointer-events: none;
  transition: margin-inline-start var(--ant-motion-duration-mid) ease-in-out, margin-inline-end var(--ant-motion-duration-mid) ease-in-out;
}
__HASH__[data-antgo-component="switcher"] [data-antgo-part="switch-checked"] {
  margin-inline-start: calc(-100% + var(--switch-handle) + 2 * var(--ant-switch-track-padding) - 2 * var(--switch-inner-max));
  margin-inline-end: calc(100% - var(--switch-handle) - 2 * var(--ant-switch-track-padding) + 2 * var(--switch-inner-max));
}
__HASH__[data-antgo-component="switcher"] [data-antgo-part="switch-unchecked"] { margin-top: calc(-1 * var(--switch-height)); margin-inline: 0; }
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]) > [data-antgo-part="switch-inner"] { padding-inline-start: var(--switch-inner-min); padding-inline-end: var(--switch-inner-max); }
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]) [data-antgo-part="switch-checked"] { margin-inline: 0; }
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]) [data-antgo-part="switch-unchecked"] {
  margin-inline-start: calc(100% - var(--switch-handle) - 2 * var(--ant-switch-track-padding) + 2 * var(--switch-inner-max));
  margin-inline-end: calc(-100% + var(--switch-handle) + 2 * var(--ant-switch-track-padding) - 2 * var(--switch-inner-max));
}
__HASH__[data-antgo-component="switcher"]:where(:active:not(:disabled)[aria-checked="false"]) [data-antgo-part="switch-unchecked"] { margin-inline-start: calc(2 * var(--ant-switch-track-padding)); margin-inline-end: calc(-2 * var(--ant-switch-track-padding)); }
__HASH__[data-antgo-component="switcher"]:where(:active:not(:disabled)[aria-checked="true"]) [data-antgo-part="switch-checked"] { margin-inline-start: calc(-2 * var(--ant-switch-track-padding)); margin-inline-end: calc(2 * var(--ant-switch-track-padding)); }

__HASH__[data-antgo-component="switcher"]:where([data-antgo-small="true"]:active:not(:disabled)[aria-checked="false"]) [data-antgo-part="switch-unchecked"] { margin-inline-start: calc(var(--ant-margin-xxs) / 2); margin-inline-end: calc(var(--ant-margin-xxs) / -2); }
__HASH__[data-antgo-component="switcher"]:where([data-antgo-small="true"]:active:not(:disabled)[aria-checked="true"]) [data-antgo-part="switch-checked"] { margin-inline-start: calc(var(--ant-margin-xxs) / -2); margin-inline-end: calc(var(--ant-margin-xxs) / 2); }
__HASH__[data-antgo-component="switcher"] [data-antgo-part="switch-loading"] {
  position: relative;
  top: calc((var(--switch-handle) - var(--ant-font-size)) / 2);
  display: inline-flex;
  align-items: center;
  line-height: 0;
  color: rgb(0 0 0 / var(--ant-opacity-loading));
  vertical-align: top;
}
__HASH__[data-antgo-component="switcher"]:where([aria-checked="true"]) [data-antgo-part="switch-loading"] { color: var(--ant-color-primary); }
__HASH__[data-antgo-component="switcher"]:where([data-antgo-small="true"]) [data-antgo-part="switch-loading"] { font-size: calc(var(--ant-font-size-icon) * 0.75); top: calc((var(--switch-handle) - var(--ant-font-size-icon) * 0.75) / 2); }
@media (prefers-reduced-motion: reduce) {
 __HASH__[data-antgo-component="switcher"],
 __HASH__[data-antgo-component="switcher"] [data-antgo-semantic-part],
 __HASH__[data-antgo-component="switcher"] [data-antgo-semantic-part]::before,
 __HASH__[data-antgo-component="switcher"] [data-antgo-part="switch-inner"] { transition: none; }
}`};function L(r,e){let s=S(r),c=H(JSON.parse(r.dataset.antgoProps??""));if(c.loading&&!c.disabled)throw Error("switcher: loading must disable the control");if(!(r instanceof HTMLButtonElement)||r.type!=="button"||r.getAttribute("role")!=="switch"||r.dataset.antgoSemanticOwner!==r.id)throw Error("switcher: invalid root");let n=r.querySelector(':scope > [data-antgo-semantic-part="indicator"]'),o=r.querySelectorAll(':scope > [data-antgo-part="switch-inner"] > [data-antgo-semantic-part="content"]');if(!n||o.length!==2)throw Error("switcher: invalid semantic parts");if(c.binding&&typeof e.models.read(c.binding,"boolean")!="boolean")throw Error("switcher: boolean model required");c.disabledWhen&&e.models.condition(c.disabledWhen),C(c.events);let a=k(r.id,c.semantics,["root","content","indicator"]),w=["false-false","false-true","true-false","true-true"];if(c.semantics.length!==4||w.some((p,_)=>c.semantics[_]?.key!==p))throw Error("switcher: invalid semantic states");return{root:r,prefix:s,config:c,indicator:n,labels:o,css:a}}var J=(r,e)=>{L(r,e)},R=(r,e)=>M(r,e,(s,c)=>{let{root:n,prefix:o,config:a,indicator:w,labels:p,css:_}=L(r,e);c({component:"switcher",rules:K.component}),s.cleanup(y(n,_)),e.events.devWarning(n,a.warnings);let g=[o,n.dataset.antgoBaseClass??""];n.classList.contains(`${o}-small`)&&g.push(`${o}-small`),n.dir==="rtl"&&g.push(`${o}-rtl`),a.loading&&g.push(`${o}-loading`);let d=a.checked,m=()=>{a.binding&&(d=e.models.read(a.binding,"boolean"));let t=a.disabled||a.disabledWhen!==void 0&&e.models.condition(a.disabledWhen);n.disabled=t,n.setAttribute("aria-checked",String(d));let i=`${d}-${t}`,l=a.semantics.find(h=>h.key===i);if(!l)throw Error("switcher: missing semantic state");n.dataset.antgoSemanticState=i,n.dataset.antgoCssVarUser=[...g,n.dataset.antgoStructuralHash??"",d?`${o}-checked`:"",t?`${o}-disabled`:"",l.classNames.root??""].join(" "),n.className=[...g,n.dataset.antgoStructuralHash??"",e.themes.graph.require(n.dataset.antgoTheme??"").namespace.key,d?`${o}-checked`:"",t?`${o}-disabled`:"",l.classNames.root??""].filter(Boolean).join(" "),w.className=`${o}-handle ${l.classNames.indicator??""}`.trim(),p.forEach((h,N)=>{h.className=`${o}-inner-${N===0?"checked":"unchecked"} ${l.classNames.content??""}`.trim()})};m(),s.cleanup(e.models.subscribe(m,[a.binding,a.disabledWhen]));let u=(t,i)=>{if(n.disabled||t===d)return!1;let l=!1;try{if(a.binding){let h=x(n,e,a.binding,t);l=h.changed,e.models.write(a.binding,h.value)}else a.controlled||(d=t)}catch(h){return m(),e.report(h),!1}return m(),f(n,"change",l),a.onChange&&e.events.emit(n,"switch.change",a.onChange,v(t,i)),A(n),!0},v=(t,i)=>({checked:t,event:{type:i.type,key:i instanceof KeyboardEvent?i.key:"",button:i instanceof MouseEvent?i.button:0,altKey:i.altKey,ctrlKey:i.ctrlKey,metaKey:i.metaKey,shiftKey:i.shiftKey,targetID:i.target instanceof Element?i.target.closest("[id]")?.id??"":""}});return n.addEventListener("click",t=>{let i=!d;u(i,t)&&a.onClick&&e.events.emit(n,"switch.click",a.onClick,v(i,t))},{signal:s.signal}),n.addEventListener("keydown",t=>{t.keyCode===37?u(!1,t):t.keyCode===39&&u(!0,t)},{signal:s.signal}),n.addEventListener("blur",()=>f(n,"blur"),{signal:s.signal}),s.cleanup(E(n,"Switch",e,s.signal,()=>n.disabled)),$(n,a.events,e,s.signal),{autoFocus:a.autoFocus?n:void 0,update:m,snapshot:()=>({checked:d}),restore:t=>{if(!b(t)||typeof t.checked!="boolean")throw Error("switcher: invalid snapshot");a.controlled||(d=t.checked,m())}}}),U=z;export{R as mount,U as project,J as validate};
