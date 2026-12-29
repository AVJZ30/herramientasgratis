import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Inject the storage adapter to exercise the actual handler with no production data.
const source=(await readFile(new URL('../netlify/functions/cartas-fin-de-ano.mjs',import.meta.url),'utf8')).replace("import {getStore} from '@netlify/blobs';","const getStore=()=>{throw Error('No live store in tests')};");
const {createHandler}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('public send, private ownership, midnight lock and independent messages',async()=>{
 const db=new Map();let clock=Date.parse('2026-12-29T15:00:00Z');
 const store={get:async k=>db.get(k),setJSON:async(k,v)=>db.set(k,v),list:async({prefix})=>({blobs:[...db.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})};
 const handler=createHandler(()=>store,()=>clock);
 const call=async(action,id='',body,token)=>{const res=await handler(new Request('https://example.test/api?action='+action+'&id='+id,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}));return [res.status,await res.json()]};
 const [created,box]=await call('create','',{name:'Luz',theme:'violeta'});assert.equal(created,201);assert.equal(box.token.length,48);
 assert.equal(JSON.stringify(db.get('box/'+box.id)).includes(box.token),false);
 const sends=await Promise.all([call('send',box.id,{sender:'Ana',message:'Feliz año',color:'gold'}),call('send',box.id,{anonymous:true,message:'Un abrazo',color:'mint',model:'heart'})]);assert.deepEqual(sends.map(x=>x[0]),[201,201]);
 const [_, pub]=await call('public',box.id);assert.equal(pub.count,2);assert.equal(pub.letters,undefined);assert.equal(pub.secretHash,undefined);
 assert.equal((await call('owner',box.id))[0],401);assert.equal((await call('owner',box.id,undefined,'0'.repeat(48)))[0],401);
 const locked=(await call('owner',box.id,undefined,box.token))[1];assert.equal(locked.locked,true);assert.deepEqual(locked.letters,[]);assert.ok(locked.envelopes.some(x=>x.model==='heart'&&x.color==='mint'&&x.model==='heart'));assert.ok(locked.envelopes.every(x=>!('message'in x)&&!('sender'in x)));
 clock=Date.parse('2027-01-01T05:00:00Z');
 const opened=(await call('owner',box.id,undefined,box.token))[1];assert.equal(opened.locked,false);assert.equal(opened.letters.length,2);assert.ok(opened.letters.some(x=>x.sender==='Anónimo'&&x.message==='Un abrazo'&&x.color==='mint'));
 assert.equal((await call('public',box.id))[1].letters,undefined);
 assert.equal((await call('send',box.id,{sender:'',message:'',color:'gold'}))[0],400);
});


test('early opening applies only to the authorized mailbox, after authentication',async()=>{
 const db=new Map();const clock=Date.parse('2026-12-29T15:00:00Z');
 const store={get:async k=>db.get(k),setJSON:async(k,v)=>db.set(k,v),list:async({prefix})=>({blobs:[...db.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})};
 const handler=createHandler(()=>store,()=>clock);
 const call=async(action,id='',body,token)=>{const res=await handler(new Request('https://example.test/api?action='+action+'&id='+id,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}));return [res.status,await res.json()]};
 const [,original]=await call('create','',{name:'Prueba',theme:'noche'});
 const id='e30a499f3444bcb1547ac1e9';db.set('box/'+id,db.get('box/'+original.id));
 await call('send',id,{sender:'Ejemplo',message:'Carta ficticia',color:'gold'});
 const [,pub]=await call('public',id);assert.equal(pub.letters,undefined);assert.equal(pub.previewUnlocked,undefined);
 assert.equal((await call('owner',id))[0],401);assert.equal((await call('owner',id,undefined,'0'.repeat(48)))[0],401);
 const [,owner]=await call('owner',id,undefined,original.token);assert.equal(owner.locked,false);assert.equal(owner.previewUnlocked,true);assert.equal(owner.letters[0].message,'Carta ficticia');
 const [,other]=await call('owner',original.id,undefined,original.token);assert.equal(other.locked,true);assert.deepEqual(other.letters,[]);
});
