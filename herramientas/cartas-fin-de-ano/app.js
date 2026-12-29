'use strict';
const $=id=>document.getElementById(id), BASE='/.netlify/functions/cartas-fin-de-ano', STORE='medianoche-2027-owner', ID=/^[a-f0-9]{24}$/, TOKEN=/^[a-f0-9]{48}$/;
let boxId='',token='',isOwner=false,openAt=Date.parse('2027-01-01T05:00:00Z'),offset=0,currentLetter=null,lastLocked=true;
const status=m=>$('status').textContent=m;
function readSaved(){try{return JSON.parse(localStorage.getItem(STORE))}catch{return null}}
function save(){try{localStorage.setItem(STORE,JSON.stringify({id:boxId,token}))}catch{}}
function show(section){for(const x of ['home','owner','visitor'])$(x).hidden=x!==section;status('')}
async function api(action,{id=boxId,body,auth=false}={}){
 const u=new URL(BASE,location.origin);u.searchParams.set('action',action);if(id)u.searchParams.set('id',id);
 const r=await fetch(u,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
 const d=await r.json();if(!r.ok)throw Error(d.error||'No pudimos conectar.');return d;
}
function link(){return location.origin+location.pathname+'?b='+boxId}
function privateCode(){return boxId+'.'+token}
function selected(name){return document.querySelector('input[name="'+name+'"]:checked').value}
function countdown(){let sec=Math.max(0,Math.floor((openAt-Date.now()-offset)/1000));const n=[Math.floor(sec/86400),Math.floor(sec/3600)%24,Math.floor(sec/60)%60,sec%60];['dd','hh','mm','ss'].forEach((k,i)=>$(k).textContent=String(n[i]).padStart(2,'0'));if(sec===0){$('date').textContent='¡Feliz 2027! Tus cartas ya se pueden abrir.';if(isOwner&&lastLocked){lastLocked=false;loadOwner().catch(e=>status(e.message))}}}
function envelope(color='gold'){const e=document.createElement('div');e.className='envelope '+(['gold','rose','blue','green','ivory'].includes(color)?color:'gold');e.append(document.createElement('i'));const b=document.createElement('b');b.textContent='✦';e.append(b);return e}
function updateScene(d){openAt=d.openAt;offset=d.serverTime-Date.now();document.body.dataset.theme=d.theme;$('headline').textContent='El buzón de '+d.name;$('lead').textContent='Palabras para despedir 2026 y comenzar un nuevo año.';$('pile').replaceChildren(...Array.from({length:Math.min(d.count,7)},(_,i)=>envelope(['gold','rose','blue','green','ivory'][i%5])));countdown()}
function renderLetters(d){$('letters').replaceChildren();$('countTitle').textContent=d.count+' '+(d.count===1?'carta':'cartas');$('lockText').textContent=d.locked?'Tus sobres están sellados hasta el 1 de enero. Solo tú podrás leerlos.':d.count?'Toca un sobre para leerlo.':'Todavía no has recibido cartas. Comparte tu enlace.';if(d.locked){for(let i=0;i<Math.min(d.count,12);i++){$('letters').append(envelope(['gold','rose','blue','green','ivory'][i%5]))}return}for(const letter of d.letters){const b=document.createElement('button');b.className='letter-tile';b.append(envelope(letter.color));const s=document.createElement('span');s.textContent=letter.sender;b.append(s);b.onclick=()=>{currentLetter=letter;$('letterSender').textContent='De '+letter.sender;$('letterBody').textContent=letter.message;$('letterDialog').showModal()};$('letters').append(b)}}
async function loadOwner(){const d=await api('owner',{auth:true});isOwner=true;lastLocked=d.locked;save();show('owner');$('ownerTitle').textContent='Hola, '+d.name;$('shareUrl').value=link();$('secret').value=privateCode();renderLetters(d);updateScene(d)}
async function loadPublic(){const d=await api('public');show('visitor');$('visitorTitle').textContent='Escribe a '+d.name;$('publicCount').textContent=d.count+' '+(d.count===1?'carta recibida':'cartas recibidas')+' · El contenido es privado.';updateScene(d)}
async function busy(form,fn){const b=form.querySelector('button[type=submit]');b.disabled=true;status('');try{await fn()}catch(e){status(e.message||'Error de conexión.')}finally{b.disabled=false}}
$('create').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{const d=await api('create',{id:'',body:{name:$('name').value,theme:selected('theme')}});boxId=d.id;token=d.token;await loadOwner();$('secretBox').open=true;status('¡Buzón creado! Guarda tu código privado y comparte el enlace.')})};
$('recoverBtn').onclick=()=>{$('recover').hidden=!$('recover').hidden};
$('recover').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{const [id,key,...extra]=$('privateCode').value.trim().split('.');if(!ID.test(id||'')||!TOKEN.test(key||'')||extra.length)throw Error('Código privado inválido.');boxId=id;token=key;await loadOwner()})};
document.querySelectorAll('input[name=theme]').forEach(x=>x.onchange=()=>document.body.dataset.theme=x.value);
$('anon').onchange=()=>{$('sender').disabled=$('anon').checked;$('sender').required=!$('anon').checked};
$('message').oninput=()=>$('chars').textContent=$('message').value.length+' / 2000';
$('send').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{await api('send',{body:{sender:$('sender').value,anonymous:$('anon').checked,message:$('message').value,color:selected('color')}});$('send').hidden=true;$('sent').hidden=false;$('sent').querySelector('p').textContent=Date.now()+offset>=openAt?'El destinatario ya puede leerla.':'El destinatario podrá leerla cuando llegue la medianoche.';await loadPublic();$('send').reset();$('anon').onchange();$('message').oninput()})};
$('another').onclick=()=>{$('sent').hidden=true;$('send').hidden=false};
async function copy(value){try{await navigator.clipboard.writeText(value);status('Copiado.')}catch{status('No se pudo copiar automáticamente. Selecciona el texto para copiarlo.')}}
$('copyLink').onclick=()=>copy(link());$('copySecret').onclick=()=>copy(privateCode());
$('shareLink').onclick=async()=>{if(navigator.share){try{await navigator.share({title:'Mi buzón de fin de año',text:'Déjame una carta para empezar 2027 ✨',url:link()})}catch(e){if(e.name!=='AbortError')await copy(link())}}else await copy(link())};
$('refresh').onclick=()=>loadOwner().catch(e=>status(e.message));
$('logout').onclick=()=>{try{localStorage.removeItem(STORE)}catch{}location.href=location.pathname};
$('closeLetter').onclick=()=>$('letterDialog').close();
$('saveLetter').onclick=()=>{if(!currentLetter)return;const u=URL.createObjectURL(new Blob(['Carta de '+currentLetter.sender+'\n\n'+currentLetter.message],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='carta-2027.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
(async()=>{const id=new URLSearchParams(location.search).get('b');const saved=readSaved();try{if(id){boxId=id;if(!ID.test(id))throw Error('Enlace de buzón inválido.');await loadPublic()}else if(saved&&ID.test(saved.id)&&TOKEN.test(saved.token)){boxId=saved.id;token=saved.token;await loadOwner()}}catch(e){show('home');status(e.message)}countdown();setInterval(countdown,1000);setInterval(()=>{if(isOwner&&!document.hidden)loadOwner().catch(()=>{})},30000)})();
