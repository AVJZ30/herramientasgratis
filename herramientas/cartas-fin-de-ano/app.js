'use strict';
const $=id=>document.getElementById(id), BASE='/.netlify/functions/cartas-fin-de-ano', STORE='medianoche-2027-owner', ID=/^[a-f0-9]{24}$/, TOKEN=/^[a-f0-9]{48}$/;
let boxId='',token='',isOwner=false,openAt=Date.parse('2027-01-01T05:00:00Z'),offset=0,currentLetter=null,lastLocked=true,ownerData=null,page=0,renderKey='',sceneCount=-1,loadingOwner=false,loadingPublic=false,deliveryId=0,sending=false,lastPoll=0;
const models=['classic','heart','scroll','postcard','star'];
const palette=['gold','rose','blue','green','ivory','violet','coral','mint'];
const colorValues={gold:'#eac27c',rose:'#dfa4b8',blue:'#a7c6e5',green:'#a6d7bb',ivory:'#f4e7d0',violet:'#c6a7f2',coral:'#ffac91',mint:'#a9efdc'};
const slots=[[16,23,-17,20],[83,20,15,-20],[13,60,12,12],[87,58,-12,-15],[33,84,-9,18],[67,83,12,-18]];
const PAGE_SIZE=slots.length;
const status=m=>$('status').textContent=m;
function readSaved(){try{return JSON.parse(localStorage.getItem(STORE))}catch{return null}}
function save(){try{localStorage.setItem(STORE,JSON.stringify({id:boxId,token}))}catch{}}
function show(section){const changed=document.body.dataset.view!==section;document.body.dataset.view=section;for(const x of ['home','owner','visitor'])$(x).hidden=x!==section;if(changed)status('');if(section!=='owner'){$('letters').replaceChildren();$('sceneNav').hidden=true;renderKey=''}if(section==='home')$('publicTotal').hidden=true}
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
 if(remaining<=0){$('date').textContent='¡Feliz 2027! Tus cartas ya se pueden abrir.';if(isOwner&&lastLocked&&!loadingOwner)loadOwner().catch(e=>status(e.message))}
}
function envelope(color='gold',model='classic'){const e=document.createElement('div');const safe=palette.includes(color)?color:'gold';const shape=models.includes(model)?model:'classic';e.className='envelope '+safe+' model-'+shape;e.style.setProperty('--env',colorValues[safe]);e.append(document.createElement('i'));const b=document.createElement('b');b.textContent='✦';e.append(b);return e}
function arrival(color,model,reveal=false){
 const serial=++deliveryId,stage=$('stage'),layer=$('arrival'),notice=$('deliveryNotice');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reveal&&stage.getBoundingClientRect().top<0&&innerWidth<=780)stage.scrollIntoView({behavior:reduced?'instant':'smooth',block:'center'});
 layer.replaceChildren();stage.classList.add('delivering');notice.hidden=true;
 const start=()=>{
  if(serial!==deliveryId)return;
  // Freeze the animated box and measure its actual projected slot in the viewport.
  const scene=stage.getBoundingClientRect(),slot=$('mailSlot').getBoundingClientRect();
  const x=slot.left+slot.width/2-scene.left,y=slot.top+slot.height/2-scene.top;
  const e=envelope(color,model);e.classList.add('delivering-letter');layer.append(e);
  e.style.left=x+'px';e.style.top=y+'px';e.style.setProperty('--from-x',Math.max(42,scene.width*.22)+'px');e.style.setProperty('--from-y',-Math.min(115,scene.height*.31)+'px');
  let finished=false;const finish=()=>{if(serial!==deliveryId||finished)return;finished=true;layer.replaceChildren();stage.classList.remove('delivering');stage.classList.add('delivered');notice.textContent=reveal?'¡Tu carta entró en el buzón!':'Llegó una nueva carta';notice.hidden=false;setTimeout(()=>{if(serial===deliveryId){stage.classList.remove('delivered');notice.hidden=true}},2300)};
  if(reduced)finish();else{e.addEventListener('animationend',finish,{once:true});setTimeout(finish,1700)}
 };
 if(reveal&&!reduced&&innerWidth<=780)setTimeout(start,350);else requestAnimationFrame(start);
}
function updateScene(d){
 openAt=d.openAt;offset=d.serverTime-Date.now();document.body.dataset.theme=d.theme;
 $('headline').textContent='El buzón de '+d.name;$('lead').textContent='Palabras para despedir 2026 y comenzar un nuevo año.';
 if(sceneCount!==d.count){$('totalNumber').textContent=String(d.count);$('totalLabel').textContent=d.count===1?'carta recibida':'cartas recibidas';$('publicTotal').hidden=false;$('publicTotal').classList.remove('count-change');void $('publicTotal').offsetWidth;$('publicTotal').classList.add('count-change');$('pile').replaceChildren(...Array.from({length:Math.min(d.count,7)},(_,i)=>envelope(palette[i%palette.length])));sceneCount=d.count}
 countdown()
}
function openLetter(letter){
 currentLetter=letter;$('letterSender').textContent='De '+letter.sender;$('letterBody').textContent=letter.message;
 const stage=$('letterDialog').querySelector('.opening-stage'),env=stage.querySelector('.opening-envelope');
 env.style.setProperty('--env',colorValues[letter.color]||colorValues.gold);env.dataset.model=models.includes(letter.model)?letter.model:'classic';stage.classList.remove('animate');$('letterDialog').showModal();void stage.offsetWidth;stage.classList.add('animate')
}
function renderLetters(d){
 ownerData=d;
 const count=d.locked?d.count:d.letters.length,total=Math.max(1,Math.ceil(count/PAGE_SIZE));
 page=Math.min(page,total-1);
 $('countTitle').textContent=d.count+' '+(d.count===1?'carta':'cartas');
 $('lockText').textContent=d.locked?'Cada sobre está sellado hasta el 1 de enero.':d.count?'Toca cualquiera de los sobres flotantes para abrirlo.':'Todavía no has recibido cartas. Comparte tu enlace.';
 $('archiveActions').hidden=d.locked||!d.letters.length;$('sceneNav').hidden=count<=PAGE_SIZE;
 $('previousLetters').disabled=page===0;$('nextLetters').disabled=page>=total-1;
 $('letterPage').textContent=(page+1)+' / '+total+' · '+d.count+' cartas';
 const key=boxId+':'+d.locked+':'+page+':'+count+':'+(d.locked?(d.envelopes||[]).map(l=>l.id).join(','):d.letters.map(l=>l.id).join(','));
 if(key===renderKey)return;renderKey=key;
 const first=page*PAGE_SIZE,visible=d.locked?(Array.isArray(d.envelopes)?d.envelopes.slice(first,first+PAGE_SIZE):Array.from({length:Math.min(PAGE_SIZE,Math.max(0,count-first))},(_,i)=>({color:palette[(first+i)%palette.length]}))):d.letters.slice(first,first+PAGE_SIZE);
 const existing=new Map([...$('letters').children].map(n=>[n.dataset.key,n]));
 const next=[];
 visible.forEach((letter,i)=>{
  const key=d.locked?'locked-'+(letter.id||first+i):letter.id;let node=existing.get(key);
  if(!node){node=document.createElement(d.locked?'div':'button');node.className='received';node.dataset.key=key;
   if(!d.locked){node.type='button';node.setAttribute('aria-label','Abrir carta de '+letter.sender);node.onclick=()=>openLetter(letter)}
   else node.setAttribute('aria-label','Sobre sellado '+(first+i+1));
   node.append(envelope(letter.color,letter.model));const label=document.createElement('span');label.className='env-label';label.textContent=d.locked?'Sellado':letter.sender;node.append(label)
  }
  const [x,y,angle,tilt]=slots[i];
  for(const [k,v] of Object.entries({x:x+'%',y:y+'%',angle:angle+'deg',tilt:tilt+'deg',delay:(i*.08)+'s',floatDelay:(-i*.73)+'s'}))node.style.setProperty('--'+k,v);
  next.push(node)
 });
 // Keep already visible envelopes mounted; only newly arrived ones animate.
 for(const node of [...$('letters').children])if(!next.includes(node))node.remove();
 for(const node of next)if(!node.parentNode)$('letters').append(node);
}
async function loadOwner(){
 if(loadingOwner)return;loadingOwner=true;
 try{const d=await api('owner',{auth:true});const newArrival=isOwner&&sceneCount!==-1&&d.count>sceneCount;
  if(newArrival&&page===Math.max(0,Math.ceil(sceneCount/PAGE_SIZE)-1))page=Math.max(0,Math.ceil(d.count/PAGE_SIZE)-1);
  isOwner=true;lastLocked=d.locked;save();show('owner');$('ownerTitle').textContent='Hola, '+d.name;$('shareUrl').value=link();$('secret').value=privateCode();renderLetters(d);updateScene(d);if(newArrival){const received=(d.locked?d.envelopes:d.letters)||[];const latest=received.at(-1);arrival(latest?.color||palette[(d.count-1)%palette.length],latest?.model)}
 }finally{loadingOwner=false}
}
async function loadPublic({animate=false}={}){if(loadingPublic)return;loadingPublic=true;try{const d=await api('public');const arrived=animate&&sceneCount>=0&&d.count>sceneCount;show('visitor');$('visitorTitle').textContent='Escribe a '+d.name;$('publicCount').textContent='Solo el destinatario podrá leer las cartas.';updateScene(d);if(arrived)arrival(palette[(d.count-1)%palette.length],'classic')}finally{loadingPublic=false}}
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
$('anon').onchange=()=>{$('sender').disabled=$('anon').checked;$('sender').required=!$('anon').checked};
$('message').oninput=()=>$('chars').textContent=$('message').value.length+' / 2000';
$('send').onsubmit=e=>{e.preventDefault();busy(e.currentTarget,async()=>{const color=selected('color'),model=selected('model');sending=true;try{await api('send',{body:{sender:$('sender').value,anonymous:$('anon').checked,message:$('message').value,color,model}});arrival(color,model,true);$('send').hidden=true;$('sent').hidden=false;$('sent').querySelector('p').textContent=Date.now()+offset>=openAt?'El destinatario ya puede leerla.':'El destinatario podrá leerla cuando llegue la medianoche.';await loadPublic();$('send').reset();$('anon').onchange();$('message').oninput()}finally{sending=false}})};
$('another').onclick=()=>{$('sent').hidden=true;$('send').hidden=false};
async function copy(value){try{await navigator.clipboard.writeText(value);status('Copiado.')}catch{status('No se pudo copiar automáticamente. Selecciona el texto para copiarlo.')}}
$('copyLink').onclick=()=>copy(link());$('copySecret').onclick=()=>copy(privateCode());
$('shareLink').onclick=async()=>{if(navigator.share){try{await navigator.share({title:'Mi buzón de fin de año',text:'Déjame una carta para empezar 2027 ✨',url:link()})}catch(e){if(e.name!=='AbortError')await copy(link())}}else await copy(link())};
$('refresh').onclick=()=>loadOwner().catch(e=>status(e.message));
$('logout').onclick=()=>{if(!confirm('¿Cerrar sesión en este dispositivo? Tus cartas no se borrarán. Necesitarás el código privado para volver.'))return;try{localStorage.removeItem(STORE)}catch{}location.href=location.pathname};
$('closeLetter').onclick=()=>$('letterDialog').close();
let exporting=false;
async function downloadExport(button,fn,name){if(exporting)return;exporting=true;const previous=button.textContent;button.disabled=true;button.textContent='Preparando…';try{const b=await fn();MidnightExport.download(b,name);status('Archivo preparado.')}catch(e){status(e.message||'No pudimos crear el archivo.');if($('letterDialog').open)alert(e.message||'No pudimos crear el archivo.')}finally{button.textContent=previous;button.disabled=false;exporting=false}}
const recipient=()=>ownerData?.name||'Ti';
$('saveLetterPdf').onclick=()=>{if(currentLetter)downloadExport($('saveLetterPdf'),()=>MidnightExport.pdf([currentLetter],recipient()),'carta-2027.pdf')};
$('saveLetterImage').onclick=()=>{if(currentLetter)downloadExport($('saveLetterImage'),()=>MidnightExport.png(currentLetter,recipient()),'carta-2027.png')};
$('downloadAllPdf').onclick=()=>{if(ownerData&&!ownerData.locked)downloadExport($('downloadAllPdf'),()=>MidnightExport.pdf(ownerData.letters,recipient()),'mis-cartas-2027.pdf')};
$('downloadAllImages').onclick=()=>{if(ownerData&&!ownerData.locked)downloadExport($('downloadAllImages'),()=>MidnightExport.zipImages(ownerData.letters,recipient()),'mis-cartas-2027.zip')};
$('copyDonation').onclick=async()=>{const b=$('copyDonation');try{await navigator.clipboard.writeText('Banco Guayaquil\nPlua Jimenez Luis Ricardo\nCuenta de ahorros: 0055390856\nCI: 0958894834');b.textContent='Datos copiados';setTimeout(()=>b.textContent='Copiar datos bancarios',2000)}catch{b.textContent='Selecciona y copia los datos'}};
document.querySelectorAll('input[name=model]').forEach(input=>input.addEventListener('change',()=>{const preview=document.querySelector('.e1');for(const model of models)preview.classList.remove('model-'+model);preview.classList.add('model-'+selected('model'))}));
document.querySelectorAll('input[name=color]').forEach(input=>input.addEventListener('change',()=>{const preview=document.querySelector('.e1');preview.style.setProperty('--env',colorValues[selected('color')]);}));
(async()=>{const id=new URLSearchParams(location.search).get('b');const saved=readSaved();try{if(id){boxId=id;if(!ID.test(id))throw Error('Enlace de buzón inválido.');await loadPublic()}else if(saved&&ID.test(saved.id)&&TOKEN.test(saved.token)){boxId=saved.id;token=saved.token;status('Recuperando tu buzón…');await loadOwner()}else show('home')}catch(e){show('home');if(!id&&saved&&ID.test(saved.id||'')&&TOKEN.test(saved.token||'')){$('privateCode').value=saved.id+'.'+saved.token;status('No se pudo recuperar el buzón ahora. Tu código sigue guardado; pulsa Entrar a mi buzón para volver a intentar.')}else status(e.message)}countdown();setInterval(countdown,1000);setInterval(()=>{if(document.hidden||sending)return;const now=Date.now();if(now-lastPoll<(isOwner&&!lastLocked?30000:12000))return;lastPoll=now;if(isOwner)loadOwner().catch(()=>{});else if(document.body.dataset.view==='visitor')loadPublic({animate:true}).catch(()=>{})},12000)})();

