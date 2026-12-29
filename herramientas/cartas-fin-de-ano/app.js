'use strict';
const $=id=>document.getElementById(id), BASE='/.netlify/functions/cartas-fin-de-ano', STORE='medianoche-2027-owner', ID=/^[a-f0-9]{24}$/, TOKEN=/^[a-f0-9]{48}$/;
let boxId='',token='',isOwner=false,openAt=Date.parse('2027-01-01T05:00:00Z'),offset=0,currentLetter=null,lastLocked=true,ownerData=null,page=0,renderKey='',sceneCount=-1,loadingOwner=false,loadingPublic=false,deliveryId=0,sending=false,lastPoll=0,polling=false,recipientName='';
const models=['classic','heart','scroll','postcard','star'];
const palette=['gold','rose','blue','green','ivory','violet','coral','mint'];
const colorValues={gold:'#eac27c',rose:'#dfa4b8',blue:'#a7c6e5',green:'#a6d7bb',ivory:'#f4e7d0',violet:'#c6a7f2',coral:'#ffac91',mint:'#a9efdc'};
const status=m=>$('status').textContent=m;
function readSaved(){try{return JSON.parse(localStorage.getItem(STORE))}catch{return null}}
function save(){try{localStorage.setItem(STORE,JSON.stringify({id:boxId,token}))}catch{}}
function show(section){const changed=document.body.dataset.view!==section;document.body.dataset.view=section;for(const x of ['home','owner','visitor'])$(x).hidden=x!==section;if(changed)status('');if(section!=='owner'){$('letters').replaceChildren();$('sceneNav').hidden=true;renderKey='';delete document.body.dataset.unlocked}if(section==='home')$('publicTotal').hidden=true}
async function api(action,{id=boxId,body,auth=false}={}){
 const u=new URL(BASE,location.origin);u.searchParams.set('action',action);if(id)u.searchParams.set('id',id);
 const r=await fetch(u,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
 const d=await r.json();if(!r.ok)throw Error(d.error||'No pudimos conectar.');return d;
}
function link(){return location.origin+location.pathname+'?b='+boxId}
function privateCode(){return boxId+'.'+token}
function selected(name){return document.querySelector('input[name="'+name+'"]:checked').value}
function countdown(){
 const remaining=openAt-Date.now()-offset,sec=Math.max(0,Math.ceil(remaining/1000));
 const n=[Math.floor(sec/86400),Math.floor(sec/3600)%24,Math.floor(sec/60)%60,sec%60];
 ['dd','hh','mm','ss'].forEach((k,i)=>$(k).textContent=String(n[i]).padStart(2,'0'));
 if(isOwner&&ownerData?.previewUnlocked&&remaining>0){$('date').textContent='Apertura anticipada habilitada para tu buzón. Ya puedes leer y descargar tus cartas.';return}
 if(remaining<=0){$('date').textContent='¡Feliz 2027! Tus cartas ya se pueden abrir.';if(isOwner&&lastLocked&&!loadingOwner)loadOwner().catch(e=>status(e.message))}
}
function envelope(color='gold',model='classic'){const e=document.createElement('div');const safe=palette.includes(color)?color:'gold';const shape=models.includes(model)?model:'classic';e.className='envelope '+safe+' model-'+shape;e.style.setProperty('--env',colorValues[safe]);e.append(document.createElement('i'));const b=document.createElement('b');b.textContent=({heart:'♥',star:'★',postcard:'✧'})[shape]||'✦';e.append(b);return e}
async function scrollToStage(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,stage=$('stage');
 const r=stage.getBoundingClientRect(),viewport=window.innerHeight;
 const target=Math.max(0,Math.min(document.documentElement.scrollHeight-viewport,window.scrollY+r.top-Math.max(22,(viewport-r.height)/3)));
 window.scrollTo({top:target,behavior:reduced?'instant':'smooth'});
 if(!reduced)await new Promise(resolve=>{const start=performance.now();function frame(t){if(Math.abs(window.scrollY-target)<3||t-start>850)resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)});
}
function arrival(color,model,reveal=false){
 const serial=++deliveryId,stage=$('stage'),layer=$('arrival'),notice=$('deliveryNotice');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 layer.replaceChildren();stage.classList.remove('delivered');stage.classList.add('delivering');notice.hidden=true;
 return new Promise(resolve=>{
  const start=()=>{
   if(serial!==deliveryId){resolve();return}
   const scene=stage.getBoundingClientRect(),slot=$('mailSlot').getBoundingClientRect();
   const x=slot.left+slot.width/2-scene.left,y=slot.top+slot.height/2-scene.top;
   const e=envelope(color,model);e.classList.add('delivering-letter');layer.append(e);
   e.style.left=x+'px';e.style.top=y+'px';e.style.setProperty('--from-x',Math.max(37,scene.width*.19)+'px');e.style.setProperty('--from-y',-Math.min(113,scene.height*.3)+'px');
   let finished=false;
   const finish=()=>{if(finished)return;finished=true;if(serial!==deliveryId){resolve();return}
    layer.replaceChildren();stage.classList.remove('delivering');stage.classList.add('delivered');
    if(!reveal){notice.textContent='Llegó una nueva carta';notice.hidden=false}
    setTimeout(()=>{if(serial===deliveryId){stage.classList.remove('delivered');notice.hidden=true}},1800);resolve()
   };
   if(reduced)finish();else{e.addEventListener('animationend',finish,{once:true});setTimeout(finish,1700)}
  };
  if(reveal)scrollToStage().catch(()=>{}).then(()=>requestAnimationFrame(start));else requestAnimationFrame(start)
 });
}
function updateScene(d){
 openAt=d.openAt;offset=d.serverTime-Date.now();recipientName=d.name;document.body.dataset.theme=d.theme;
 $('headline').textContent='El buzón de '+d.name;$('lead').textContent='Palabras para despedir 2026 y comenzar un nuevo año.';
 if(sceneCount!==d.count){$('totalNumber').textContent=String(d.count);$('totalLabel').textContent=d.count===1?'carta recibida':'cartas recibidas';$('publicTotal').hidden=false;$('publicTotal').classList.remove('count-change');void $('publicTotal').offsetWidth;$('publicTotal').classList.add('count-change');renderInside(d);sceneCount=d.count}
 countdown()
}
function renderInside(d){
 const stack=$('insideMail'),count=Math.min(d.count,9);
 while(stack.children.length>count)stack.lastElementChild.remove();
 while(stack.children.length<count){const i=stack.children.length,paper=document.createElement('i');paper.style.setProperty('--paper',colorValues[d.envelopes?.[i]?.color||palette[i%palette.length]]);paper.style.setProperty('--level',i);stack.append(paper)}
}
function openLetter(letter){
 currentLetter=letter;$('letterSender').textContent='De '+letter.sender;$('letterBody').textContent=letter.message;
 const stage=$('letterDialog').querySelector('.opening-stage'),env=stage.querySelector('.opening-envelope'),paper=stage.querySelector('.paper-letter');
 const model=models.includes(letter.model)?letter.model:'classic',color=colorValues[letter.color]||colorValues.gold;
 env.style.setProperty('--env',color);env.dataset.model=model;env.querySelector('.opening-seal').textContent=({heart:'♥',star:'★',postcard:'✧'})[model]||'✦';
 paper.dataset.model=model;paper.style.setProperty('--letter-accent',color);
 updateReadingNav();stage.classList.remove('animate');if(!$('letterDialog').open)$('letterDialog').showModal();paper.scrollTop=0;$('letterDialog').scrollTop=0;void stage.offsetWidth;stage.classList.add('animate')
}
function updateReadingNav(){
 const letters=ownerData?.letters||[],i=letters.findIndex(l=>l.id===currentLetter?.id);
 $('readingPosition').textContent=i>=0?'Carta '+(i+1)+' de '+letters.length:'';
 $('readPrevious').hidden=i<=0;$('readNext').textContent=i>=0&&i<letters.length-1?'Seguir viendo cartas →':'Volver al buzón';
}
function moveReading(delta){const letters=ownerData?.letters||[],index=letters.findIndex(l=>l.id===currentLetter?.id),target=index+delta;
 if(index<0||target<0||target>=letters.length){if(delta>0)$('letterDialog').close();return}
 page=target;renderLetters(ownerData);openLetter(letters[target])
}
function renderLetters(d){
 ownerData=d;document.body.dataset.unlocked=String(!d.locked);if($('letterDialog').open){if(d.locked)$('letterDialog').close();else updateReadingNav()}
 const count=d.letters.length,total=Math.max(1,count);page=Math.min(page,total-1);
 $('countTitle').textContent=d.count+' '+(d.count===1?'carta':'cartas');
 $('lockText').textContent=d.locked?'Las cartas están guardadas dentro del buzón hasta el 1 de enero.':d.count?'Abre el sobre que aparece dentro de la caja. Usa las flechas para ver los demás.':'Todavía no has recibido cartas. Comparte tu enlace.';
 $('archiveActions').hidden=d.locked||!count;$('sceneNav').hidden=d.locked||count<=1;
 $('previousLetters').disabled=page===0;$('nextLetters').disabled=page>=total-1;
 $('letterPage').textContent='Carta '+(page+1)+' de '+count;
 const letter=d.locked?null:d.letters[page],key=boxId+':'+d.locked+':'+(letter?.id||'none');
 if(key===renderKey)return;renderKey=key;$('letters').replaceChildren();
 if(!letter)return;
 const node=document.createElement('button');node.type='button';node.className='received inside-received';node.setAttribute('aria-label','Abrir carta de '+letter.sender);node.onclick=()=>openLetter(letter);
 node.append(envelope(letter.color,letter.model));const label=document.createElement('span');label.className='env-label';label.textContent=letter.sender;node.append(label);$('letters').append(node)
}
async function pollMailbox(force=false){
 if(document.hidden||sending||polling||loadingOwner||loadingPublic)return;
 const view=document.body.dataset.view;if(view!=='owner'&&view!=='visitor')return;
 const now=Date.now();if(!force&&now-lastPoll<(view==='owner'?5000:10000))return;
 lastPoll=now;polling=true;
 try{
  if(view==='owner'){
   // Check the lightweight public counter first; fetch private letters only if needed.
   const d=await api('public');
   if(d.count!==sceneCount||lastLocked&&d.serverTime>=d.openAt)await loadOwner();
  }else await loadPublic({animate:true});
 }catch{}finally{polling=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollMailbox(true)});
window.addEventListener('online',()=>pollMailbox(true));
async function loadOwner(){
 if(loadingOwner)return;loadingOwner=true;
 try{const d=await api('owner',{auth:true});const newArrival=isOwner&&sceneCount!==-1&&d.count>sceneCount;
  if(newArrival&&!d.locked&&!$('letterDialog').open&&page===Math.max(0,sceneCount-1))page=Math.max(0,d.count-1);
  isOwner=true;lastLocked=d.locked;save();show('owner');$('ownerTitle').textContent='Hola, '+d.name;$('shareUrl').value=link();$('secret').value=privateCode();renderLetters(d);if(newArrival){const received=(d.locked?d.envelopes:d.letters)||[];const latest=received.at(-1);await arrival(latest?.color||palette[(d.count-1)%palette.length],latest?.model)}updateScene(d)
 }finally{loadingOwner=false}
}
async function loadPublic({animate=false}={}){if(loadingPublic)return;loadingPublic=true;try{const d=await api('public');const arrived=animate&&!sending&&!document.hidden&&sceneCount>=0&&d.count>sceneCount;show('visitor');$('visitorTitle').textContent='Escribe a '+d.name;$('publicCount').textContent='Solo el destinatario podrá leer las cartas.';if(arrived)await arrival(palette[(d.count-1)%palette.length],'classic');updateScene(d)}finally{loadingPublic=false}}
$('previousLetters').onclick=()=>{if(page>0&&ownerData){page--;renderLetters(ownerData)}};
$('nextLetters').onclick=()=>{if(ownerData){page++;renderLetters(ownerData)}};
const stage=$('stage');
stage.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||stage.classList.contains('delivering'))return;const r=stage.getBoundingClientRect();stage.style.setProperty('--rx',((e.clientY-r.top)/r.height-.5)*-12+'deg');stage.style.setProperty('--ry',((e.clientX-r.left)/r.width-.5)*14+'deg')});
stage.addEventListener('pointerleave',()=>{if(stage.classList.contains('delivering'))return;stage.style.setProperty('--rx','0deg');stage.style.setProperty('--ry','0deg')});
for(let i=0;i<32;i++){const s=document.createElement('i');s.className='star';s.style.setProperty('--x',((i*73+17)%100)+'%');s.style.setProperty('--y',((i*47+9)%100)+'%');s.style.setProperty('--s',(1+i%3)+'px');s.style.setProperty('--c',['#ffe5af','#e6bbff','#b4ecff','#f4acca'][i%4]);s.style.setProperty('--d',(2+i%5)+'s');s.style.setProperty('--delay',(-i*.31)+'s');$('stars').append(s)}
async function busy(form,fn){const b=form.querySelector('button[type=submit]');b.disabled=true;status('');try{await fn()}catch(e){status(e.message||'Error de conexión.')}finally{b.disabled=false}}
$('create').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{const d=await api('create',{id:'',body:{name:$('name').value,theme:selected('theme')}});boxId=d.id;token=d.token;save();await loadOwner();$('secretBox').open=true;status('¡Buzón creado! Guarda tu código privado y comparte el enlace.')})};

$('recover').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{const [id,key,...extra]=$('privateCode').value.trim().split('.');if(!ID.test(id||'')||!TOKEN.test(key||'')||extra.length)throw Error('Código privado inválido.');boxId=id;token=key;await loadOwner()})};
document.querySelectorAll('input[name=theme]').forEach(x=>x.onchange=()=>document.body.dataset.theme=x.value);
$('message').oninput=()=>$('chars').textContent=$('message').value.length+' / 2000';
$('send').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{
 const color=selected('color'),model=selected('model');sending=true;
 try{
  await api('send',{body:{sender:$('sender').value,anonymous:false,message:$('message').value,color,model}});
  // The message is already stored. Keep the visitor at the box until the animation is done.
  document.body.classList.add('delivery-flow');$('send').hidden=true;$('sent').hidden=true;
  await arrival(color,model,true);
  // Confirm even if the subsequent count refresh temporarily fails.
  $('sentTitle').textContent='¡Has enviado tu carta a '+recipientName+'!';
  $('sentText').textContent=Date.now()+offset>=openAt?'Ya podrá leerla en su buzón.':'Tu carta quedó guardada y podrá abrirla al llegar la medianoche.';
  $('sent').hidden=false;$('sentTitle').focus({preventScroll:true});
  if($('sent').getBoundingClientRect().bottom>innerHeight)$('sent').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'nearest'});
  for(let i=0;i<10&&loadingPublic;i++)await new Promise(r=>setTimeout(r,100));await loadPublic().catch(()=>{});$('send').reset();$('message').oninput();
 }finally{sending=false}
})};
$('another').onclick=()=>{document.body.classList.remove('delivery-flow');$('sent').hidden=true;$('send').hidden=false;$('panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})};
async function copy(value){try{await navigator.clipboard.writeText(value);status('Copiado.')}catch{status('No se pudo copiar automáticamente. Selecciona el texto para copiarlo.')}}
$('copyLink').onclick=()=>copy(link());$('copySecret').onclick=()=>copy(privateCode());
$('shareLink').onclick=async()=>{if(navigator.share){try{await navigator.share({title:'Mi buzón de fin de año',text:'Déjame una carta para empezar 2027 ✨',url:link()})}catch(e){if(e.name!=='AbortError')await copy(link())}}else await copy(link())};
$('logout').onclick=()=>{if(!confirm('¿Cerrar sesión en este dispositivo? Tus cartas no se borrarán. Necesitarás el código privado para volver.'))return;try{localStorage.removeItem(STORE)}catch{}location.href=location.pathname};
$('closeLetter').onclick=()=>$('letterDialog').close();$('readPrevious').onclick=()=>moveReading(-1);$('readNext').onclick=()=>moveReading(1);
let exporting=false;
async function downloadExport(button,fn,name){if(exporting)return;exporting=true;const previous=button.textContent;button.disabled=true;button.textContent='Preparando…';try{const b=await fn();MidnightExport.download(b,name);status('Archivo preparado.')}catch(e){status(e.message||'No pudimos crear el archivo.');if($('letterDialog').open)alert(e.message||'No pudimos crear el archivo.')}finally{button.textContent=previous;button.disabled=false;exporting=false}}
const recipient=()=>ownerData?.name||'Ti';
$('downloadAllPdf').onclick=()=>{if(ownerData&&!ownerData.locked)downloadExport($('downloadAllPdf'),()=>MidnightExport.pdf(ownerData.letters,recipient()),'mis-cartas-2027.pdf')};
$('copyDonation').onclick=async()=>{const b=$('copyDonation');try{await navigator.clipboard.writeText('Banco Guayaquil\nPlua Jimenez Luis Ricardo\nCuenta de ahorros: 0055390856\nCI: 0958894834');b.textContent='Datos copiados';setTimeout(()=>b.textContent='Copiar datos bancarios',2000)}catch{b.textContent='Selecciona y copia los datos'}};

document.querySelectorAll('input[name=color]').forEach(input=>input.addEventListener('change',()=>{document.querySelectorAll('.model-option>.envelope').forEach(preview=>preview.style.setProperty('--env',colorValues[selected('color')]))}));
(async()=>{const id=new URLSearchParams(location.search).get('b');const saved=readSaved();if(!id&&saved&&ID.test(saved.id||'')&&TOKEN.test(saved.token||''))$('bootMessage').textContent='Recuperando tu buzón…';try{if(id){boxId=id;if(!ID.test(id))throw Error('Enlace de buzón inválido.');await loadPublic()}else if(saved&&ID.test(saved.id)&&TOKEN.test(saved.token)){boxId=saved.id;token=saved.token;status('Recuperando tu buzón…');await loadOwner()}else show('home')}catch(e){show('home');if(!id&&saved&&ID.test(saved.id||'')&&TOKEN.test(saved.token||'')){$('privateCode').value=saved.id+'.'+saved.token;status('No se pudo recuperar el buzón ahora. Tu código sigue guardado; pulsa Entrar a mi buzón para volver a intentar.')}else status(e.message)}finally{countdown();delete document.body.dataset.booting}setInterval(countdown,1000);setInterval(pollMailbox,5000)})();

