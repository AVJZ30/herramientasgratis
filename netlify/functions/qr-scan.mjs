import { getStore } from '@netlify/blobs';

// The printed QR always uses this public route. It never calls the administrator.
export const config = { path: '/q/:id' };
const ID=/^[A-Za-z0-9_-]{16}$/;
const headers={'cache-control':'no-store, max-age=0','content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const unavailable=(message,status)=>new Response(message,{status,headers});
export default async function handler(request,context){
 if(!['GET','HEAD'].includes(request.method))return unavailable('Método no permitido.',405);
 const path=new URL(request.url).pathname;
 const id=context?.params?.id||path.match(/^\/q\/([A-Za-z0-9_-]{16})\/?$/)?.[1];
 if(!ID.test(id||''))return unavailable('Código QR no encontrado.',404);
 try{
  const store=getStore({name:'qr-dynamic-v1',consistency:'strong'});
  const pointer=await store.get('route/'+id,{type:'json'});
  if(!pointer?.owner)return unavailable('Código QR no encontrado.',404);
  const record=await store.get('owner/'+pointer.owner+'/'+id,{type:'json'});
  if(!record||record.id!==id||record.owner!==pointer.owner||!record.active)return unavailable('Este código QR no está disponible.',404);
  let target;try{target=new URL(record.destination);}catch{return unavailable('El destino del código QR no es válido.',404);}
  if(!['http:','https:'].includes(target.protocol)||!target.hostname||target.username||target.password)return unavailable('El destino del código QR no es válido.',404);
  return new Response(null,{status:302,headers:{'location':target.href,'cache-control':'no-store, max-age=0','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
 }catch(error){console.error('Public QR redirect unavailable',error?.name);return unavailable('No se pudo abrir el destino. Intenta nuevamente.',503);}
}
