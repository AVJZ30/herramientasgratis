import {getStore} from '@netlify/blobs';
import {bridge} from '../lib/midnight-db.mjs';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
const OPEN=Date.parse('2027-01-01T05:00:00Z');
// Owner-authorized early opening of this specific mailbox; all other mailboxes keep the midnight lock.
const EARLY_OWNER_BOX='e30a499f3444bcb1547ac1e9';
const THEMES=['noche','aurora','champagne','violeta','fuego','hielo'], COLORS=['gold','rose','blue','green','ivory','violet','coral','mint'];
const MODELS=['classic','heart','scroll','postcard','star'];
const ID=/^[a-f0-9]{24}$/, TOKEN=/^[a-f0-9]{48}$/;
const hash=v=>createHash('sha256').update(v).digest('hex');
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const fail=(error,status=400)=>json({error},status);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function createHandler(storeFactory,now=Date.now){
 return async(request,context)=>{
  try{
   const url=new URL(request.url), id=url.searchParams.get('id')||'', action=url.searchParams.get('action')||'public';
   const store=storeFactory();
   if(request.method==='GET'){
    if(!ID.test(id))return fail('Buzón no encontrado.',404);
    const box=await store.get('box/'+id,{type:'json'});if(!box)return fail('Buzón no encontrado.',404);
    const {blobs}=await store.list({prefix:'letter/'+id+'/'});
    const info={id,name:box.name,theme:box.theme,openAt:OPEN,serverTime:now(),count:blobs.length};
    if(action==='public')return json(info);
    if(action!=='owner')return fail('Acción desconocida.',404);
    const token=(request.headers.get('authorization')||'').replace(/^Bearer /,'');
    if(!TOKEN.test(token)||!same(hash(token),box.secretHash))return fail('Código privado incorrecto.',401);
    const previewUnlocked=id===EARLY_OWNER_BOX&&now()<OPEN;
    if(now()<OPEN&&!previewUnlocked){
      // The storage key contains only the public decorative model and color; never the message or sender.
      const envelopes=blobs.map(({key})=>{const part=key.split('/').at(-1),[id,model,color]=part.split('-');return {id,model:MODELS.includes(model)?model:'classic',color:COLORS.includes(color)?color:'gold'}});
      return json({...info,locked:true,letters:[],envelopes});
    }
    const letters=(await Promise.all(blobs.map(b=>store.get(b.key,{type:'json'})))).filter(Boolean).sort((a,b)=>a.created-b.created);
    return json({...info,locked:false,letters,previewUnlocked});
   }
   if(request.method!=='POST')return fail('Método no permitido.',405);
   if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return fail('Origen no permitido.',403);
   const raw=await request.text();if(raw.length>12000)return fail('Mensaje demasiado largo.',413);
   let body;try{body=JSON.parse(raw)}catch{return fail('Solicitud inválida.')}
   if(!body||typeof body!=='object')return fail('Solicitud inválida.');
   if(action==='create'){
    const name=clean(body.name,50),theme=body.theme;
    if(!name||!THEMES.includes(theme))return fail('Escribe tu nombre y elige un estilo.');
    const newId=randomBytes(12).toString('hex'),token=randomBytes(24).toString('hex');
    await store.setJSON('box/'+newId,{name,theme,secretHash:hash(token),created:now()});
    return json({id:newId,token,openAt:OPEN},201);
   }
   if(action==='send'){
    if(!ID.test(id))return fail('Buzón no encontrado.',404);
    const box=await store.get('box/'+id,{type:'json'});if(!box)return fail('Buzón no encontrado.',404);
    const message=clean(body.message,2000),sender=body.anonymous===true?'Anónimo':clean(body.sender,50),color=body.color,model=body.model===undefined?'classic':body.model;
    if(!sender||!message||!COLORS.includes(color)||!MODELS.includes(model))return fail('Completa el nombre, la carta y el color.');
    // One blob per envelope prevents concurrent senders from overwriting one another.
    const {blobs}=await store.list({prefix:'letter/'+id+'/'});
    if(blobs.length>=200)return fail('Este buzón está lleno.',409);
    const letterId=randomBytes(12).toString('hex');
    await store.setJSON('letter/'+id+'/'+letterId+'-'+model+'-'+color,{id:letterId,sender,message,color,model,created:now()});
    return json({ok:true},201);
   }
   return fail('Acción desconocida.',404);
  }catch(e){console.error('Cartas de fin de año:',e?.name);return fail('No pudimos conectar. Inténtalo nuevamente.',503);}
 };
}
export default createHandler(()=>bridge(getStore({name:'cartas-fin-de-ano-v1',consistency:'strong'})));

