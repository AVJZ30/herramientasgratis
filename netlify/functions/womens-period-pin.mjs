const UPSTREAM='https://ijpvdezhakwflydbjchb.supabase.co/functions/v1/herramientas-wp-pin-auth';
const PUBLIC_KEY='sb_publishable_W62apV8zQIQuWwm-IBkk4g_IZduW9Aa';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default async function handler(request){
 if(request.method!=='POST')return json({error:'Método no permitido.'},405);
 if(Number(request.headers.get('content-length')||0)>12000)return json({error:'Solicitud demasiado extensa.'},413);
 try{
 const body=await request.text();if(new TextEncoder().encode(body).length>12000)return json({error:'Solicitud demasiado extensa.'},413);
 const headers={'Content-Type':'application/json',apikey:PUBLIC_KEY};const auth=request.headers.get('authorization');if(auth&&/^Bearer [^\s]+$/.test(auth))headers.Authorization=auth;
 const response=await fetch(UPSTREAM,{method:'POST',headers,body,signal:AbortSignal.timeout(28000)});
 const result=await response.json().catch(()=>null);
 return json(result||{error:'No se pudo conectar con tu cuenta.'},result?response.status:502);
 }catch{return json({error:'No se pudo conectar con tu cuenta. Intenta nuevamente.'},503)}
}
