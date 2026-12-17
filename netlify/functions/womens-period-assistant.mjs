const UPSTREAM='https://ijpvdezhakwflydbjchb.supabase.co/functions/v1/herramientas-womens-period-assistant';
const PUBLIC_KEY='sb_publishable_W62apV8zQIQuWwm-IBkk4g_IZduW9Aa';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export default async function handler(request){
 if(request.method!=='POST')return json({error:'Método no permitido.'},405);
 const auth=request.headers.get('authorization')||'';
 if(!/^Bearer [^\s]+$/.test(auth))return json({error:'Accede con una sesión privada.'},401);
 if(Number(request.headers.get('content-length')||0)>32768)return json({error:'Solicitud demasiado extensa.'},413);
 let body;try{body=await request.text()}catch{return json({error:'Solicitud inválida.'},400)}
 if(new TextEncoder().encode(body).length>32768)return json({error:'Solicitud demasiado extensa.'},413);
 try{
   const response=await fetch(UPSTREAM,{method:'POST',headers:{'Content-Type':'application/json','apikey':PUBLIC_KEY,'Authorization':auth},body,signal:AbortSignal.timeout(33000)});
   const result=await response.json().catch(()=>null);
   if(response.ok&&typeof result?.answer==='string'&&result.answer.trim())return json({answer:result.answer});
   return json({error:typeof result?.error==='string'?result.error:response.status===401?'La sesión privada expiró.':response.status===429?'Límite de consultas alcanzado. Intenta más tarde.':'El asistente no pudo responder. Intenta nuevamente.'},response.ok?502:response.status);
 }catch(error){return json({error:error?.name==='TimeoutError'?'El asistente está tardando demasiado. Intenta nuevamente.':'No se pudo conectar con el servicio de IA. Intenta más tarde.'},503)}
}
