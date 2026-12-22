import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const rows=new Map();
const versions=new Map();
const store={get:async k=>rows.get(k)||null,getWithMetadata:async k=>rows.has(k)?{data:structuredClone(rows.get(k)),etag:String(versions.get(k))}:null,setJSON:async(k,v,o={})=>{if(o.onlyIfNew&&rows.has(k)||o.onlyIfMatch&&String(versions.get(k))!==o.onlyIfMatch)return {modified:false};rows.set(k,structuredClone(v));versions.set(k,(versions.get(k)||0)+1);return {modified:true};},delete:async k=>rows.delete(k),list:async({prefix})=>({blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})};
globalThis.__testStore=store;
globalThis.fetch=async(url,options)=>{
 const token=options.headers.authorization;
 if(url.endsWith('/herramientas-wp-pin-auth')){
  const body=JSON.parse(options.body);
  if(body.action==='status')return new Response(JSON.stringify({enrolled:token==='Bearer wp'}),{status:200});
  if(body.action==='login'&&body.email==='shared@example.com'&&body.pin==='7639')return new Response(JSON.stringify({session:{access_token:'wp'}}),{status:200});
  return new Response(JSON.stringify({error:'Incorrecto'}),{status:401});
 }
 const ids={'Bearer one':'11111111-1111-1111-1111-111111111111','Bearer two':'22222222-2222-2222-2222-222222222222','Bearer wp':'33333333-3333-3333-3333-333333333333'};
 return new Response(JSON.stringify({id:ids[token],email_confirmed_at:'2026-01-01',...(token==='Bearer wp'?{user_metadata:{contact_email:'shared@example.com'},is_anonymous:true}:{})}),{status:ids[token]?200:401});
};
const file=await readFile(new URL('../netlify/functions/qr.mjs',import.meta.url),'utf8');
const {default:handler,destination}=await import('data:text/javascript;base64,'+Buffer.from(file.replace("import { getStore } from '@netlify/blobs';","const getStore=()=>globalThis.__testStore;")).toString('base64'));
const req=(method='GET',token='',body,query='')=>handler(new Request('https://example.com/.netlify/functions/qr'+query,{method,headers:token?{authorization:'Bearer '+token}:{},...(body?{body:JSON.stringify(body)}:{})}));
test('static destination rejects unsafe schemes and credentials',()=>{assert.equal(destination('https://example.com'),'https://example.com/');for(const x of ['javascript:alert(1)','data:text/html,test','https://a:b@example.com','file:///etc/passwd'])assert.throws(()=>destination(x));});
test('dynamic id remains constant, owner isolation, pause and delete',async()=>{
 assert.equal((await req()).status,401);
 const created=await req('POST','one',{name:'Menu',destination:'https://example.com/a',design:{frame:'plain',style:'diamond'}});
 assert.equal(created.status,201);const {item}=await created.json();const {id}=item;
 assert.match(id,/^[A-Za-z0-9_-]{16}$/);assert.equal(item.design.style,'diamond');assert.equal(item.owner,undefined);
 const scan=()=>req('GET','',null,'?scan='+id);
 let response=await scan();assert.equal(response.status,302);assert.equal(response.headers.get('location'),'https://example.com/a');
 assert.deepEqual((await (await req('GET','two')).json()).items,[]);
 assert.equal((await req('PATCH','two',{name:'Bad',destination:'https://example.org'},'?id='+id)).status,404);
 assert.equal((await req('DELETE','two',null,'?id='+id)).status,404);
 response=await req('PATCH','one',{name:'Menu 2',destination:'https://example.com/b',active:true},'?id='+id);
 assert.equal((await response.json()).item.id,id);
 response=await scan();assert.equal(response.headers.get('location'),'https://example.com/b');assert.match(response.headers.get('cache-control'),/no-store/);
 await req('PATCH','one',{name:'Menu 2',destination:'https://example.com/b',active:false},'?id='+id);assert.equal((await scan()).status,404);
 await req('PATCH','one',{name:'Menu 2',destination:'https://example.com/b',active:true},'?id='+id);assert.equal((await scan()).status,302);
 assert.equal((await req('DELETE','one',null,'?id='+id)).status,200);assert.equal((await scan()).status,404);
});

test('email and PIN registration and login without email verification',async()=>{
 const request=(action,body,cookie='')=>handler(new Request('https://example.com/.netlify/functions/qr?auth='+action,{method:body?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{ip:'192.0.2.42'});
 const credentials={email:'tester@example.com',pin:'8062'};
 let r=await request('register',credentials);assert.equal(r.status,200);const {user}=await r.json();const cookie=r.headers.get('set-cookie').split(';')[0];assert.match(cookie,/^__Host-qr_session=[a-f0-9]{64}$/);assert.match(r.headers.get('set-cookie'),/HttpOnly/);
 assert.equal((await request('session',null,cookie)).status,200);assert.equal((await (await request('session',null,cookie)).json()).user.id,user.id);
 assert.equal((await request('login',{...credentials,pin:'8052'})).status,401);assert.equal((await request('register',credentials)).status,409);
 const qr=await handler(new Request('https://example.com/.netlify/functions/qr',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({name:'PIN QR',destination:'https://example.com/qr'})}));assert.equal(qr.status,201);
 r=await request('logout',{},cookie);assert.equal(r.status,200);assert.equal((await (await request('session',null,cookie)).json()).user,null);
 r=await request('login',credentials);assert.equal(r.status,200);const next=r.headers.get('set-cookie').split(';')[0];
 const list=await handler(new Request('https://example.com/.netlify/functions/qr',{headers:{cookie:next}}));assert.equal(list.status,200);assert.equal((await list.json()).items.length,1);
});

test('reuse active Women Period identity, link without PIN copy, then login with same PIN',async()=>{
 const request=(action,body,token='')=>handler(new Request('https://example.com/.netlify/functions/qr?auth='+action,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{ip:'192.0.2.44'});
 assert.equal((await (await request('shared-check',null)).json()).shared,null);
 assert.equal((await request('shared-register',{},'one')).status,401);
 let r=await request('shared-check',null,'wp');assert.equal((await r.json()).shared.email,'shared@example.com');
 r=await request('shared-register',{},'wp');assert.equal(r.status,200);const linked=(await r.json()).user;
 assert.notEqual(linked.id,'33333333-3333-3333-3333-333333333333');
 const stored=[...rows.values()].find(x=>x.provider==='womens-period');assert.equal(stored.hash,undefined);assert.equal(stored.providerUid,'33333333-3333-3333-3333-333333333333');
 assert.equal((await request('login',{email:'shared@example.com',pin:'7638'})).status,401);
 r=await request('login',{email:'shared@example.com',pin:'7639'});assert.equal(r.status,200);assert.equal((await r.json()).user.id,linked.id);
 r=await request('shared-register',{},'wp');assert.equal((await r.json()).user.id,linked.id);
 assert.equal((await request('register',{email:'bad@example.com',pin:'12345678'})).status,400);
});

test('printed public route never requires a login and redirects to the current destination',async()=>{
 const source=await readFile(new URL('../netlify/functions/qr-scan.mjs',import.meta.url),'utf8');
 const {default:scan,config}=await import('data:text/javascript;base64,'+Buffer.from(source.replace("import { getStore } from '@netlify/blobs';","const getStore=()=>globalThis.__testStore;")).toString('base64'));
 assert.equal(config.path,'/q/:id');
 const created=await req('POST','one',{name:'QR impreso',destination:'https://example.com/menu'});
 assert.equal(created.status,201);const {item:{id}}=await created.json();
 const url='https://herramientasonlinegratis.netlify.app/q/'+id;
 let result=await scan(new Request(url),{params:{id}});
 assert.equal(result.status,302);assert.equal(result.headers.get('location'),'https://example.com/menu');
 await req('PATCH','one',{name:'QR impreso',destination:'https://example.org/nuevo',active:true},'?id='+id);
 result=await scan(new Request(url));assert.equal(result.status,302);assert.equal(result.headers.get('location'),'https://example.org/nuevo');
 assert.match(result.headers.get('cache-control'),/no-store/);
 result=await scan(new Request(url,{method:'HEAD'}),{params:{id}});assert.equal(result.status,302);
 await req('PATCH','one',{name:'QR impreso',destination:'https://example.org/nuevo',active:false},'?id='+id);
 assert.equal((await scan(new Request(url))).status,404);
 assert.equal((await scan(new Request('https://example.com/q/invalid'))).status,404);
});
