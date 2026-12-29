// Server-only bridge to AVJ WEB. Never place the API key in client code.
const ENDPOINT='https://yxurpqmsvqovtbkjxsjx.supabase.co/rest/v1/avj_midnight_records';
const PREFIXES=['box/','letter/'];
// Public project key identifies the API; the private Netlify token grants only
// SELECT/INSERT on the midnight table through its dedicated RLS policies.
const PUBLIC_KEY="sb_publishable_vmZdZPIW2N2vt8VNz5B3Gw__ThzbuD7";
export function database(key=process.env.MIDNIGHT_SUPABASE_KEY,fetcher=fetch,scoped=process.env.MIDNIGHT_DB_TOKEN){
 if(!key&&!scoped)return null;
 const apiKey=scoped?PUBLIC_KEY:key;
 const headers={apikey:apiKey,...(scoped?{'x-midnight-key':scoped}:apiKey.startsWith('eyJ')?{Authorization:'Bearer '+apiKey}:{})};
 async function request(params,options={}){
  const url=new URL(ENDPOINT);for(const [k,v] of Object.entries(params||{}))url.searchParams.set(k,v);
  const res=await fetcher(url,{...options,headers:{...headers,...options.headers},signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Midnight database HTTP '+res.status);
  return options.method==='POST'?null:await res.json();
 }
 return {
  async get(key){const rows=await request({key:'eq.'+key,select:'payload',limit:'1'});return rows[0]?.payload??null},
  async list(prefix){
   const keys=[];const size=500;
   for(let offset=0;;offset+=size){const rows=await request({key:'like.'+prefix+'*',select:'key',order:'key.asc',limit:String(size),offset:String(offset)});keys.push(...rows.map(x=>x.key));if(rows.length<size)break}
   return keys;
  },
  async insert(records){if(records.length)await request({on_conflict:'key'},{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(records)})}
 };
}
export function bridge(legacy,db=database()){
 if(!db)return legacy;
 return {
  async get(key,opts){try{const value=await db.get(key);if(value!==null)return value}catch(e){console.warn('Midnight database read unavailable')}return legacy.get(key,opts)},
  async list(opts){const backup=await legacy.list(opts);try{const keys=await db.list(opts.prefix);return {...backup,blobs:[...new Set([...backup.blobs.map(b=>b.key),...keys])].map(key=>({key}))}}catch(e){console.warn('Midnight database list unavailable');return backup}},
  async setJSON(key,payload){
   // Keep the current durable store as a rollback copy. The scheduled importer
   // retries any missing records if Supabase is temporarily unavailable.
   await legacy.setJSON(key,payload);
   try{await db.insert([{key,payload}])}catch(e){console.warn('Midnight database mirror pending')}
  }
 };
}
export async function reconcile(legacy,db,limit=50){
 if(!db)return {configured:false};
 let copied=0,remaining=0;
 for(const prefix of PREFIXES){
  const [{blobs},known]=await Promise.all([legacy.list({prefix}),db.list(prefix)]);
  const existing=new Set(known),missing=blobs.filter(b=>!existing.has(b.key));remaining+=missing.length;
  const batch=missing.slice(0,Math.max(0,limit-copied));
  if(!batch.length)continue;
  const records=(await Promise.all(batch.map(async({key})=>({key,payload:await legacy.get(key,{type:'json'})})))).filter(x=>x.payload&&typeof x.payload==='object');
  await db.insert(records);copied+=records.length;
 }
 return {configured:true,copied,remaining:Math.max(0,remaining-copied)};
}
