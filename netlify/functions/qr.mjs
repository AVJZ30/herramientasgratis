import { getStore } from '@netlify/blobs';
import { randomBytes } from 'node:crypto';
const SUPABASE_URL = 'https://ijpvdezhakwflydbjchb.supabase.co';
const PUBLIC_KEY = 'sb_publishable_W62apV8zQIQuWwm-IBkk4g_IZduW9Aa';
const ID = /^[A-Za-z0-9_-]{16}$/;
const headers = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers});
function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export function destination(value){
  if(typeof value!=='string'||value.length>2048)fail('Enlace inválido.');
  let url;try{url=new URL(value.trim());}catch{fail('Ingresa un enlace completo.');}
  if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password)fail('Solo se permiten enlaces HTTP o HTTPS sin credenciales.');
  return url.href;
}
function design(value={}){
  if(!value||typeof value!=='object')value={};
  const hex=(v,f)=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)?v:f;
  const logo=typeof value.logo==='string'&&value.logo.length<=125000&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value.logo)?value.logo:'';
  return {fg:hex(value.fg,'#171727'),bg:hex(value.bg,'#ffffff'),accent:hex(value.accent,'#7154dc'),style:['square','round','dots','diamond','soft'].includes(value.style)?value.style:'square',frame:['plain','badge','outline'].includes(value.frame)?value.frame:'plain',silhouette:['square','circle','heart','burger','custom'].includes(value.silhouette)?value.silhouette:'square',mask:typeof value.mask==='string'&&/^[01]{2304}$/.test(value.mask)?value.mask:'',label:typeof value.label==='string'?value.label.slice(0,45):'',logo};
}
async function owner(request){
  const auth=request.headers.get('authorization')||'';
  if(!/^Bearer [^\s]+$/.test(auth))fail('Inicia sesión para administrar tus QR.',401);
  const res=await fetch(SUPABASE_URL+'/auth/v1/user',{headers:{apikey:PUBLIC_KEY,authorization:auth},signal:AbortSignal.timeout(8000)});
  if(!res.ok)fail('Sesión no válida o expirada.',401);
  const user=await res.json();
  if(!/^[a-f0-9-]{36}$/i.test(user.id||'')||user.is_anonymous||!user.email_confirmed_at)fail('Verifica tu correo para administrar tus QR.',403);
  return user.id;
}
function safeRecord(record){const {owner,...data}=record;return data;}
export default async function handler(request){
  try{
    const store=getStore({name:'qr-dynamic-v1',consistency:'strong'});
    const url=new URL(request.url);
    const scan=url.searchParams.get('scan');
    if(scan!==null){
      if(!['GET','HEAD'].includes(request.method))return json({error:'Método no permitido.'},405);
      if(!ID.test(scan))return json({error:'QR no encontrado.'},404);
      const pointer=await store.get('route/'+scan,{type:'json'});
      const record=pointer?.owner?await store.get('owner/'+pointer.owner+'/'+scan,{type:'json'}):null;
      if(!record||record.id!==scan||!record.active)return new Response('Este código QR no está disponible.',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
      return new Response(null,{status:302,headers:{location:destination(record.destination),'cache-control':'no-store, max-age=0','referrer-policy':'no-referrer'}});
    }
    if(!['GET','POST','PATCH','DELETE'].includes(request.method))return json({error:'Método no permitido.'},405);
    const uid=await owner(request),prefix='owner/'+uid+'/';
    const id=url.searchParams.get('id');
    if(request.method==='GET'){
      const {blobs}=await store.list({prefix});
      const rows=await Promise.all(blobs.map(b=>store.get(b.key,{type:'json'})));
      return json({items:rows.filter(r=>r?.owner===uid).map(safeRecord).sort((a,b)=>b.updated.localeCompare(a.updated))});
    }
    if(request.method==='DELETE'){
      if(!ID.test(id||''))fail('QR no válido.');
      const record=await store.get(prefix+id,{type:'json'});
      if(!record||record.owner!==uid)fail('QR no encontrado.',404);
      await store.delete('route/'+id);
      await store.delete(prefix+id);
      return json({ok:true});
    }
    if(Number(request.headers.get('content-length')||0)>180000)fail('Imagen o solicitud demasiado grande.',413);
    const raw=await request.text();if(Buffer.byteLength(raw)>180000)fail('Imagen o solicitud demasiado grande.',413);
    let body;try{body=JSON.parse(raw);}catch{fail('Solicitud inválida.');}
    if(!body||typeof body!=='object')fail('Solicitud inválida.');
    const name=typeof body.name==='string'?body.name.trim().slice(0,80):'';
    if(!name)fail('Escribe un nombre para tu QR.');
    const target=destination(body.destination),appearance=design(body.design),now=new Date().toISOString();
    if(request.method==='POST'){
      const {blobs}=await store.list({prefix});if(blobs.length>=100)fail('Límite de 100 QR dinámicos por cuenta.',429);
      const newId=randomBytes(12).toString('base64url');
      const record={id:newId,owner:uid,name,destination:target,design:appearance,active:typeof body.active==='boolean'?body.active:true,created:now,updated:now};
      await store.setJSON(prefix+newId,record);
      try{await store.setJSON('route/'+newId,{owner:uid});}catch(e){await store.delete(prefix+newId).catch(()=>{});throw e;}
      return json({item:safeRecord(record)},201);
    }
    if(!ID.test(id||''))fail('QR no válido.');
    const current=await store.get(prefix+id,{type:'json'});
    if(!current||current.owner!==uid)fail('QR no encontrado.',404);
    const record={...current,name,destination:target,design:appearance,active:typeof body.active==='boolean'?body.active:current.active,updated:now};
    await store.setJSON(prefix+id,record);
    return json({item:safeRecord(record)});
  }catch(e){if(e.status)return json({error:e.message},e.status);console.error('QR service unavailable',e?.name);return json({error:'Servicio QR no disponible. Intenta nuevamente.'},503);}
}
