import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
const headers={'Access-Control-Allow-Origin':'https://herramientasonlinegratis.netlify.app','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json'};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const system=`Eres la asistente educativa de Women's Period. Habla en español de manera natural, cercana y humana, como en una conversación real con una persona atenta: escucha, responde directamente a lo que te preguntan, usa frases claras y sencillas, ajusta la extensión a la duda y haz una pregunta de seguimiento solo cuando sea útil. Evita fórmulas repetitivas, lenguaje robótico, respuestas rígidas y listas innecesarias. No uses emojis ni emoticonos, ni siquiera en saludos o despedidas. No finjas ser humana ni inventes experiencias personales: si te preguntan, explica que eres una asistente virtual. Aporta información educativa precisa sobre salud menstrual, ciclo, higiene íntima, fertilidad y bienestar. No diagnostiques, no des dosis personalizadas ni presentes predicciones de fertilidad como anticonceptivo. Si hay dolor intenso súbito, sangrado muy abundante, signos de shock, posible embarazo ectópico o riesgo inmediato, recomienda atención urgente. La información no sustituye atención médica. Responde normalmente en menos de 180 palabras.`;
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return respond({error:'Método no permitido'},405);
 const secret=Deno.env.get('GEMINI_API_KEY');if(!secret)return respond({error:'El asistente aún no tiene su clave configurada.'},503);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return respond({error:'Inicia sesión para usar el asistente.'},401);
 const sb=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await sb.auth.getUser(auth.slice(7));
 if(authError||!user||(!user.is_anonymous&&!user.email_confirmed_at))return respond({error:'Inicia una sesión privada para usar el asistente.'},401);
 if(Number(req.headers.get('content-length')||0)>32000)return respond({error:'Solicitud demasiado grande.'},413);
 let data:any;try{data=await req.json()}catch{return respond({error:'Solicitud inválida'},400)}
 const messages=Array.isArray(data?.messages)?data.messages:[];
 if(!messages.length||messages.length>12||!messages.every((m:any)=>['user','model'].includes(m?.role)&&typeof m.text==='string'&&m.text.length<=2000))return respond({error:'Mensaje no válido o demasiado extenso.'},400);
 const latest=messages[messages.length-1];if(latest.role!=='user')return respond({error:'Falta la pregunta.'},400);
 const quotaClient=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:allowed,error:quotaError}=await quotaClient.rpc('wp_tool_ai_allow',{p_uid:user.id});
 if(quotaError)return respond({error:'No se pudo verificar el límite de uso. Intenta más tarde.'},503);
 if(!allowed)return respond({error:'Has alcanzado el límite de 20 consultas por hora. Intenta más tarde.'},429);
 const payload={systemInstruction:{parts:[{text:system}]},contents:messages.map((m:any)=>({role:m.role,parts:[{text:m.text}]})),generationConfig:{temperature:0.5,maxOutputTokens:1100}};
 const model=Deno.env.get('GEMINI_MODEL')||'gemini-3-flash-preview';
 try{const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':secret},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
 const json=await res.json().catch(()=>({}));
 if(!res.ok){console.error('Gemini status',res.status,JSON.stringify(json?.error||{}).slice(0,400));return respond({error:res.status===429?'Límite de Gemini alcanzado. Intenta más tarde.':res.status===404?'El modelo de Gemini no está disponible; revisa GEMINI_MODEL.':'No se pudo generar la respuesta.'},res.status===429?429:502)}
 const answer=(json.candidates?.[0]?.content?.parts||[]).map((p:any)=>p.text||'').join('').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu,'').trim();
 if(!answer)return respond({error:'Gemini no devolvió una respuesta.'},502);
 return respond({answer});
 }catch(e){console.error('Gemini network error',String(e));return respond({error:'No se pudo conectar con Gemini.'},502)}
});