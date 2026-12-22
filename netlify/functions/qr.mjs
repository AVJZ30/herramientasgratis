import { getStore } from '@netlify/blobs';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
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
  return {fg:hex(value.fg,'#171727'),bg:hex(value.bg,'#ffffff'),accent:hex(value.accent,'#7154dc'),style:['square','round','dots','diamond','soft'].includes(value.style)?value.style:'square',frame:['plain','badge','outline'].includes(value.frame)?value.frame:'plain',label:typeof value.label==='string'?value.label.slice(0,45):''};
}
const COOKIE='__Host-qr_session', SESSION_SECONDS=30*24*3600;
const digest=value=>createHash('sha256').update(value).digest('hex');
const derive=promisify(scrypt);
const authStore=()=>getStore({name:'qr-auth-v1',consistency:'strong'});
const cookieValue=req=>{const value=(req.headers.get('cookie')||'').split(';').map(p=>p.trim()).find(p=>p.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';return /^[a-f0-9]{64}$/.test(value)?value:'';};
const cookieHeader=(token='',seconds=SESSION_SECONDS)=>COOKIE+'='+token+'; Path=/; Max-Age='+seconds+'; Secure; HttpOnly; SameSite=Strict';
function authJson(data,status=200,cookie=''){return new Response(JSON.stringify(data),{status,headers:{...headers,...(cookie?{'set-cookie':cookie}:{})}});}
function sameOrigin(request){const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)fail('Origen no permitido.',403);}
async function activeSession(request,store=authStore()){
 const token=cookieValue(request);if(!token)return null;
 const key='session/'+digest(token),session=await store.get(key,{type:'json'});
 if(!session||session.expires<=Date.now())return null;
 return session;
}
async function oldUser(request){
 const auth=request.headers.get('authorization')||'';
 if(!/^Bearer [^\s]+$/.test(auth))return null;
 const res=await fetch(SUPABASE_URL+'/auth/v1/user',{headers:{apikey:PUBLIC_KEY,authorization:auth},signal:AbortSignal.timeout(8000)});
 if(!res.ok)return null;
 const user=await res.json();if(!/^[a-f0-9-]{36}$/i.test(user.id||'')||user.is_anonymous||!user.email_confirmed_at)return null;
 return user;
}
const WP_PIN=SUPABASE_URL+'/functions/v1/herramientas-wp-pin-auth';
const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
async function supabaseUser(token){
 if(!token||!/^Bearer [^\s]+$/.test(token))return null;
 const res=await fetch(SUPABASE_URL+'/auth/v1/user',{headers:{apikey:PUBLIC_KEY,authorization:token},signal:AbortSignal.timeout(8000)});
 if(!res.ok)return null;
 const user=await res.json();return /^[a-f0-9-]{36}$/i.test(user.id||'')?user:null;
}
async function wpRequest(action,body={},token=''){
 const res=await fetch(WP_PIN,{method:'POST',headers:{'content-type':'application/json',apikey:PUBLIC_KEY,...(token?{authorization:token}:{})},body:JSON.stringify({action,...body}),signal:AbortSignal.timeout(20000)});
 const data=await res.json().catch(()=>null);
 if(!res.ok||!data)return null;
 return data;
}
async function detectShared(request){
 const token=request.headers.get('authorization')||'';
 const user=await supabaseUser(token);if(!user)return null;
 const status=await wpRequest('status',{},token);if(!status?.enrolled)return null;
 const email=String(status.email||user.user_metadata?.contact_email||user.email||'').trim().toLowerCase();
 if(!validEmail(email))return null;
 return {id:user.id,email};
}
async function sharedLogin(account,pin){
 const result=await wpRequest('login',{email:account.email,pin});
 const token=result?.session?.access_token;
 if(!token)return false;
 const user=await supabaseUser('Bearer '+token);
 return user?.id===account.providerUid;
}
async function rate(store,key,limit,windowMs){
 const id='rate/'+digest(key),bucket=Math.floor(Date.now()/windowMs);
 for(let i=0;i<6;i++){
  const prev=await store.getWithMetadata(id,{type:'json'});
  const count=prev?.data?.bucket===bucket?prev.data.count:0;
  if(count>=limit)fail('Demasiados intentos. Intenta más tarde.',429);
  const changed=await store.setJSON(id,{bucket,count:count+1},prev?{onlyIfMatch:prev.etag}:{onlyIfNew:true});
  if(changed.modified)return;
 }
 fail('Intenta nuevamente en unos segundos.',429);
}
async function verifyPin(pin,salt){return Buffer.from(await derive(pin,Buffer.from(salt,'hex'),32,{N:32768,r:8,p:1,maxmem:64*1024*1024}));}
async function issueSession(store,account,request){
 const old=cookieValue(request);if(old)await store.delete('session/'+digest(old));
 const token=randomBytes(32).toString('hex');
 const entry={id:account.id,email:account.email,expires:Date.now()+SESSION_SECONDS*1000};
 await store.setJSON('session/'+digest(token),entry);
 return authJson({user:{id:entry.id,email:entry.email}},200,cookieHeader(token));
}
async function authHandler(request,action,context){
 const store=authStore();sameOrigin(request);
 const ip=context?.ip||request.headers.get('x-nf-client-connection-ip')||'unknown';
 if(action==='shared-check'||action==='shared-register'){
  if(request.method!==(action==='shared-check'?'GET':'POST'))fail('Método no permitido.',405);
  await rate(store,'shared:'+ip,25,15*60*1000);
  const shared=await detectShared(request);if(!shared){if(action==='shared-check')return authJson({shared:null});fail('No hay una sesión de otra herramienta con PIN activo.',401);}
  const key='account/'+digest(shared.email),existing=await store.get(key,{type:'json'});
  if(action==='shared-check')return authJson({shared:existing&&!(existing.provider==='womens-period'&&existing.providerUid===shared.id)?null:{email:shared.email,tool:"Women's Period",registered:!!existing}});
  if(existing){if(existing.provider!=='womens-period'||existing.providerUid!==shared.id)fail('Ese correo ya tiene una cuenta independiente en QR Studio. Inicia con su PIN.',409);return issueSession(store,existing,request);}
  const account={id:randomUUID(),email:shared.email,provider:'womens-period',providerUid:shared.id,created:new Date().toISOString()};
  const written=await store.setJSON(key,account,{onlyIfNew:true});if(!written.modified)fail('La cuenta ya existe. Vuelve a intentarlo.',409);
  return issueSession(store,account,request);
 }
 if(action==='session'){
  if(request.method!=='GET')fail('Método no permitido.',405);
  const current=await activeSession(request,store);return authJson({user:current?{id:current.id,email:current.email}:null});
 }
 if(request.method!=='POST')fail('Método no permitido.',405);
 if(action==='logout'){
  const token=cookieValue(request);if(token)await store.delete('session/'+digest(token));
  return authJson({ok:true},200,cookieHeader('',0));
 }
 if(!['login','register'].includes(action))fail('Operación no válida.',404);
 await rate(store,'ip:'+ip,60,15*60*1000);
 if(Number(request.headers.get('content-length')||0)>2048)fail('Solicitud demasiado grande.',413);
 const raw=await request.text();if(Buffer.byteLength(raw)>2048)fail('Solicitud demasiado grande.',413);
 let body;try{body=JSON.parse(raw);}catch{fail('Solicitud inválida.');}
 const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'',pin=typeof body?.pin==='string'?body.pin:'';
 if(!validEmail(email))fail('Ingresa un correo válido.');
 if(action==='register'&&!/^\d{4}$/.test(pin))fail('El PIN debe tener 4 dígitos.');
 if(action==='login'&&!/^(?:\d{4}|\d{8,12})$/.test(pin))fail('Ingresa un PIN válido.');
 await rate(store,'email:'+email,5,30*60*1000);
 await rate(store,'daily:'+email,20,24*60*60*1000);
 const key='account/'+digest(email);
 let account=await store.get(key,{type:'json'});
 if(action==='register'){
  await rate(store,'register:'+ip,15,60*60*1000);
  if(account)fail('Ya existe una cuenta con ese correo. Selecciona Iniciar sesión.',409);
  if(/^(\d)\1{3}$/.test(pin)||['1234','4321','0123','1212','2580','0000'].includes(pin))fail('Elige un PIN menos predecible.');
  const legacy=await oldUser(request);
  if(legacy&&String(legacy.email||'').toLowerCase()!==email)fail('Usa el correo de tu sesión anterior para conservar tus QR.');
  const salt=randomBytes(16).toString('hex'),hash=(await verifyPin(pin,salt)).toString('hex');
  account={id:legacy?.id||randomUUID(),email,salt,hash,created:new Date().toISOString()};
  const written=await store.setJSON(key,account,{onlyIfNew:true});
  if(!written.modified)fail('Ya existe una cuenta con ese correo. Inicia sesión.',409);
 }else if(account?.provider==='womens-period'){
  if(!await sharedLogin(account,pin))fail('Correo o PIN incorrecto.',401);
 }else{
  const candidate=await verifyPin(pin,account?.salt||'00000000000000000000000000000000');
  const expected=Buffer.from(account?.hash||'00'.repeat(32),'hex');
  if(!account||expected.length!==candidate.length||!timingSafeEqual(expected,candidate))fail('Correo o PIN incorrecto.',401);
 }
 return issueSession(store,account,request);
}
async function owner(request){
 const session=await activeSession(request);if(session)return session.id;
 const user=await oldUser(request);if(user)return user.id;
 fail('Inicia sesión para administrar tus QR.',401);
}
function safeRecord(record){const {owner,...data}=record;return data;}
export default async function handler(request,context){
  try{
    const store=getStore({name:'qr-dynamic-v1',consistency:'strong'});
    const url=new URL(request.url);
    const action=url.searchParams.get('auth');if(action!==null)return await authHandler(request,action,context);
    const scan=url.searchParams.get('scan')||context?.params?.id||url.pathname.match(/^\/q\/([A-Za-z0-9_-]{16})\/?$/)?.[1]||null;
    if(scan!==null){
      if(!['GET','HEAD'].includes(request.method))return json({error:'Método no permitido.'},405);
      if(!ID.test(scan))return json({error:'QR no encontrado.'},404);
      const pointer=await store.get('route/'+scan,{type:'json'});
      const record=pointer?.owner?await store.get('owner/'+pointer.owner+'/'+scan,{type:'json'}):null;
      if(!record||record.id!==scan||!record.active)return new Response('Este código QR no está disponible.',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
      return new Response(null,{status:302,headers:{location:destination(record.destination),'cache-control':'no-store, max-age=0','referrer-policy':'no-referrer'}});
    }
    if(!['GET','POST','PATCH','DELETE'].includes(request.method))return json({error:'Método no permitido.'},405);
    sameOrigin(request);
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
