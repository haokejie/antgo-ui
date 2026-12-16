import { createHash } from "node:crypto";
import { expect, type Page } from "../../../tools/web/testing";

// The same aborted HTTP transfer has different transport identifiers in Gecko and Blink.
export function uploadAbortCode(page: Page) {
  const name = page.context().browser()?.browserType().name();
  if (name === "firefox") return "NS_BINDING_ABORTED";
  if (name === "chromium") return "net::ERR_ABORTED";
  throw Error(`Unknown Upload transport: ${name}`);
}
export type UploadPayload = { name: string; mimeType: string; buffer: Buffer };
export const uploadPayload = (name: string, text = `AntGo 上传 ${name}\n\0真实字节 😀`) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(text),
});
export type MultipartEntry = {
  url: string;
  method: string;
  contentType: string;
  bodyBytes: number | null;
  finished: boolean;
  failure?: string;
  status?: number;
  response?: {
    ok: boolean;
    files: { field: string; name: string; size: number; sha256: string; type: string }[];
    fields: Record<string, string[]>;
    demoHeader: string;
  };
};
export function watchMultipart(page: Page) {
  const entries: MultipartEntry[] = [],
    requests = new Map<unknown, MultipartEntry>();
  page.on("request", (request) => {
    if (!new URL(request.url()).pathname.startsWith("/upload/") || request.method() === "OPTIONS")
      return;
    const entry = {
      url: request.url(),
      method: request.method(),
      contentType: request.headers()["content-type"] ?? "",
      bodyBytes: request.postDataBuffer()?.length ?? null,
      finished: false,
    };
    entries.push(entry);
    requests.set(request, entry);
  });
  page.on("response", async (response) => {
    const entry = requests.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    entry.response = await response.json();
  });
  page.on("requestfinished", (request) => {
    const entry = requests.get(request);
    if (entry) entry.finished = true;
  });
  page.on("requestfailed", (request) => {
    const entry = requests.get(request);
    if (entry) entry.failure = request.failure()?.errorText ?? "unknown upload failure";
  });
  return entries;
}
export function uploadRoot(page: Page, id: string) {
  return page.locator(`.ant-upload-wrapper#${id},.ant-upload-wrapper:has(#${id})`);
}
export async function uploadDone(page: Page, id: string, names: string[]) {
  const root = uploadRoot(page, id);
  await expect(root.locator(".ant-upload-list-item-name")).toHaveText(names);
  await expect(root.locator(".ant-upload-list-item-uploading")).toHaveCount(0);
  await expect(root.locator(".ant-upload-list-item-error")).toHaveCount(0);
}
export async function chooseUpload(page: Page, id: string, files: UploadPayload[], touch = false) {
  const selected = page.waitForEvent("filechooser");
  const button = page.locator(`#${id}-choose`);
  if (touch) await button.tap();
  else await button.click();
  await (await selected).setFiles(files);
}
export async function dropUpload(page: Page, id: string, files: UploadPayload[]) {
  const transfer = await page.evaluateHandle(
    (items) => {
      const data = new DataTransfer();
      for (const file of items)
        data.items.add(new File([new Uint8Array(file.bytes)], file.name, { type: file.mimeType }));
      return data;
    },
    files.map((file) => ({ name: file.name, mimeType: file.mimeType, bytes: [...file.buffer] })),
  );
  try {
    const target = page.locator(`#${id}`).locator("..");
    await target.dispatchEvent("dragenter", { dataTransfer: transfer });
    await target.dispatchEvent("dragover", { dataTransfer: transfer });
    await target.dispatchEvent("drop", { dataTransfer: transfer });
  } finally {
    await transfer.dispose();
  }
}
export async function assertMultipart(
  entries: MultipartEntry[],
  files: UploadPayload[],
  profile: string,
) {
  const complete = () => entries.filter((entry) => !new URL(entry.url).searchParams.has("hold"));
  await expect
    .poll(() =>
      complete()
        .filter((entry) => entry.finished && entry.response)
        .map((entry) => entry.response?.files[0]?.name)
        .sort(),
    )
    .toEqual(files.map((file) => file.name).sort());
  for (const entry of complete()) {
    expect(entry.method).toBe("POST");
    expect(entry.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(entry.failure).toBeUndefined();
    expect(entry.status).toBe(200);
    expect(entry.response?.ok).toBe(true);
    const file = entry.response?.files[0],
      payload = files.find((payload) => payload.name === file?.name);
    if (!payload) throw Error("unexpected server-side uploaded file");
    // Multipart bytes can be absent from the browser request observation. The
    // real HTTP handler reads the file; its size and digest are the byte gate.
    expect(entry.response?.files).toHaveLength(1);
    expect(file).toEqual({
      field: "attachment",
      name: payload.name,
      size: payload.buffer.length,
      sha256: createHash("sha256").update(payload.buffer).digest("hex"),
      type: payload.mimeType,
    });
    expect(entry.response?.fields).toEqual({ purpose: [profile] });
    expect(entry.response?.demoHeader).toBe(profile);
  }
}

// Only the HTTP address is supplied by the harness. Selection, filtering,
// maxCount, removal and requests use the locked native Upload implementation.
export const uploadNativeFactory = `
import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{Upload,Button,Input,ConfigProvider}from'antd';import zhCN from'antd/locale/zh_CN';
const h=React.createElement,events=[],pending=[];let origin='';
const column=(...children)=>h('div',{style:{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'12px',width:'100%',minWidth:'0'}},...children);
const button=(id,text,onClick)=>h(Button,{id,key:id,onClick},text);
const props=(id,profile)=>({id,name:'attachment',action:()=>origin+'/upload/'+profile,headers:{'X-Upload-Demo':profile},data:{purpose:profile},listType:'text'});
const picker=(id,profile,text,extra={})=>h(Upload,{...props(id,profile),...extra},button(id+'-choose',text));
const policy=file=>{if(file.name==='ignore.ignore.txt')return Upload.LIST_IGNORE;if(file.name==='keep.keep.txt')return false;return true;};
const keep=file=>file.name!=='locked.txt';
const locked=()=>[{uid:'locked',name:'locked.txt',status:'done'}];
const boundary=action=>new Promise(resolve=>pending.push({action,resolve}));
function Content(){const[alive,setAlive]=React.useState(true),[revision,setRevision]=React.useState('0');const refresh=async()=>{await boundary('refresh');setRevision('1');},remove=async()=>{await boundary('remove');setAlive(false);};return column(h('div',{id:'upload-audit-content-region'},alive?column(h('span',{id:'upload-audit-content-revision'},revision),h(Upload,{...props('upload-audit-content','content')},column(button('upload-audit-content-choose','上传并保留备注'),h(Input,{id:'upload-audit-content-draft',defaultValue:'Go 上传备注','aria-label':'Upload Go draft',onClick:e=>e.stopPropagation(),style:{width:'240px',maxWidth:'100%'}}))),picker('upload-audit-content-pending','content','选择等待卸载的文件',{action:()=>origin+'/upload/content?hold=1'})):h('span',{id:'upload-audit-content-removed'},'上传区域已卸载')),button('upload-audit-content-refresh','刷新同身份区域',refresh),button('upload-audit-content-remove','卸载并取消请求',remove));}
function Scene({profile}){let body;if(profile==='basic')body=column(picker('upload-audit-basic',profile,'选择文本文件',{accept:'.txt'}),h(Upload.Dragger,{...props('upload-audit-drag',profile),multiple:true,height:150},h('p',{className:'ant-upload-text'},'点击或拖入文本文件'),h('p',{className:'ant-upload-hint'},'每个文件通过独立 multipart 请求上传。')));else if(profile==='limits')body=column(picker('upload-audit-many',profile,'最多保留两个文件',{multiple:true,maxCount:2}),picker('upload-audit-replace',profile,'选择新文件替换旧文件',{maxCount:1}));else if(profile==='decisions')body=column(picker('upload-audit-policy',profile,'选择接受、保留或忽略的文件',{multiple:true,accept:'.txt',beforeUpload:policy,defaultFileList:locked(),onRemove:keep}));else body=h(Content);return h(ConfigProvider,{locale:zhCN,theme:{hashed:false,cssVar:{prefix:'ant',key:'upload-audit'}}},h('div',{id:'upload-audit-host',style:{alignSelf:'flex-start',display:'flex',flexDirection:'column',gap:'16px',width:'720px',maxWidth:'100%'}},body));}
window.uploadOracle={events,setOrigin(value){origin=value;},release(action){const index=pending.findIndex(item=>item.action===action);if(index<0)throw Error('missing external Upload HTTP boundary '+action);pending.splice(index,1)[0].resolve();},mount(profile,env){document.documentElement.lang=env.lang;for(const[n,v]of Object.entries(env.bodyCSS))document.body.style.setProperty(n,v);document.body.style.minHeight=env.documentHeight+'px';const host=document.getElementById('holder');for(const[n,v]of Object.entries(env.css))host.style.setProperty(n,v);Object.assign(host.style,{position:'absolute',left:env.x+'px',top:env.y+'px',width:env.width+'px'});flushSync(()=>createRoot(host).render(h(Scene,{profile})));}};
`;
