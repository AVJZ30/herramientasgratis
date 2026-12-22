'use strict';
const $=id=>document.getElementById(id);
const API='/.netlify/functions/qr';
const project='https://ijpvdezhakwflydbjchb.supabase.co';
const publishable='sb_publishable_W62apV8zQIQuWwm-IBkk4g_IZduW9Aa';
const defaults={fg:'#171727',bg:'#ffffff',accent:'#7154dc',style:'square',frame:'plain',label:''};
let sb=null,legacy=null,wpClient=null,sharedToken='',sharedChecked=false,authMode='login',session=null,mode='static',editing=null,frame='plain',svg='',encoded='',timer,revision=0,busy=false,listEpoch=0;
function status(id,message='',kind=''){const el=$(id);el.textContent=message;el.className='status '+kind;}
function dest(raw){let text=raw.trim();if(!text)throw Error('Pega un enlace para generar tu QR.');if(!/^[a-z][a-z\d+.-]*:/i.test(text))text='https://'+text;let u;try{u=new URL(text)}catch{throw Error('Ingresa un enlace válido.')}if(!['https:','http:'].includes(u.protocol)||!u.hostname||u.username||u.password||u.href.length>2048)throw Error('Usa un enlace HTTP o HTTPS válido.');return u.href;}
function short(id){return location.origin+'/q/'+id;}
function isEditable(){return mode==='dynamic'&&$('linkMode').value==='editable';}
function refreshLinkMode(){const editable=isEditable();$('previewMode').textContent=mode==='static'?'ESTÁTICO':editable?'EDITABLE':'DIRECTO';$('linkModeHint').textContent=editable?'El enlace de Herramientas Gratis redirige al destino. Puedes cambiarlo después de imprimir.':'El escáner muestra la URL de destino directamente. Si cambias el destino, debes descargar e imprimir otro QR.';$('copy').textContent=editable?'Copiar enlace editable':'Copiar enlace de destino';}
function escapeXml(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));}
function appearance(){return {fg:$('fg').value,bg:$('bg').value,accent:$('accent').value,style:$('style').value,frame,label:$('label').value};}
function setAppearance(d={}){d={...defaults,...d};for(const x of ['fg','bg','accent','style','label'])$(x).value=d[x];frame=['plain','badge','outline'].includes(d.frame)?d.frame:'plain';updateControls();}
function updateControls(){for(const c of ['fg','bg','accent'])$(c+'Text').textContent=$(c).value;document.querySelectorAll('[data-frame]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.frame===frame)));}
function luminance(hex){const vals=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*vals[0]+.7152*vals[1]+.0722*vals[2];}
function moduleShape(x,y,style){
 if(style==='dots')return '<circle cx="'+(x+.5)+'" cy="'+(y+.5)+'" r=".48"/>';
 if(style==='diamond')return '<path d="M '+(x+.5)+' '+y+' L '+(x+1)+' '+(y+.5)+' '+(x+.5)+' '+(y+1)+' '+x+' '+(y+.5)+' Z"/>';
 const radius=style==='round'?'.23':style==='soft'?'.38':'0';
 return '<rect x="'+x+'" y="'+y+'" width="1" height="1" rx="'+radius+'"/>';
}
function alignmentCenters(n){
 const version=(n-17)/4;if(version===1)return [];
 const count=Math.floor(version/7)+2,step=version===32?26:Math.floor((version*4+count*2+1)/(count*2-2))*2;
 const result=[6];for(let pos=n-7;result.length<count;pos-=step)result.splice(1,0,pos);return result;
}
function buildSVG(value,d){
 if(typeof window.qrcode!=='function')throw Error('El generador aún no está disponible. Recarga la página.');
 const dark=luminance(d.fg),light=luminance(d.bg);
 if(dark>=light||(light+.05)/(dark+.05)<4.5)throw Error('Elige un código oscuro sobre un fondo claro, con más contraste.');
 const qr=window.qrcode(0,'H');try{qr.addData(value);qr.make();}catch{throw Error('El enlace es demasiado extenso para generar un QR. Usa un enlace más corto o un QR dinámico.');}
 const n=qr.getModuleCount(),q=n+8,framed=d.frame!=='plain'||!!d.label;
 const pad=framed?Math.max(7,Math.ceil(q*.16)):0,w=q+pad*2;
 const top=pad;
 const label=d.label.trim()||(d.frame==='badge'?'ESCANEA AQUÍ':'');
 const labelSpace=label?Math.ceil(q*.12):0;
 const bottom=pad;
 const offsetY=top,h=offsetY+q+labelSpace+bottom;
 let decoration='';
 if(framed){
  decoration+='<rect width="'+w+'" height="'+h+'" rx="'+Math.max(3,pad*.75)+'" fill="'+d.accent+'"/>';
  if(d.frame==='badge'||d.frame==='outline'){decoration+='<rect x="1.5" y="1.5" width="'+(w-3)+'" height="'+(h-3)+'" rx="'+pad*.65+'" fill="none" stroke="#ffffff" stroke-opacity=".65" stroke-width=".5"/>';}

  if(label){const textY=offsetY+q+labelSpace*.73;const size=Math.min(3.4,w*.86/(Math.max(label.length,8)*.59));const textColor=luminance(d.accent)>.45?'#15121d':'#fff';decoration+='<text x="'+w/2+'" y="'+textY+'" font-family="Arial,sans-serif" font-size="'+size+'" text-anchor="middle" font-weight="700" fill="'+textColor+'">'+escapeXml(label)+'</text>';}
 }
 const centers=alignmentCenters(n);
 let modules='';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x)){
  const a=x+4,b=y+4;
  const critical=(x<9&&y<9)||(x>=n-9&&y<9)||(x<9&&y>=n-9)||x===6||y===6||(n>=45&&((x>=n-11&&y<6)||(y>=n-11&&x<6)))||centers.some(cx=>centers.some(cy=>Math.abs(x-cx)<=2&&Math.abs(y-cy)<=2));
  modules+=moduleShape(a,b,critical?'square':d.style);
 }
 const px=Math.ceil(1000/w);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w*px+'" height="'+h*px+'" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Código QR"><title>Código QR</title>'+decoration+'<g transform="translate('+pad+' '+offsetY+')"><rect width="'+q+'" height="'+q+'" fill="'+d.bg+'"/><g fill="'+d.fg+'">'+modules+'</g></g></svg>';
}
function invalidate(message='Tu código aparecerá aquí'){svg='';encoded='';$('preview').replaceChildren();const box=document.createElement('div');box.className='placeholder';const mark=document.createElement('span');mark.textContent='▦';const p=document.createElement('p');p.textContent=message;box.append(mark,p);$('preview').append(box);$('encoded').textContent='';$('targetDisplay').hidden=true;document.querySelectorAll('[data-format],#copy').forEach(b=>b.disabled=true);}
function render(){
 refreshLinkMode();
 if(isEditable()&&!editing){invalidate('Guarda el QR para obtener su enlace permanente');return;}
 try{const target=dest($('url').value),value=isEditable()?short(editing.id):target;svg=buildSVG(value,appearance());encoded=value;$('preview').innerHTML=svg;$('encoded').textContent=value;$('targetDisplay').hidden=!isEditable();$('targetDisplay').textContent=isEditable()?'Destino actual: '+editing.destination:'';document.querySelectorAll('[data-format],#copy').forEach(b=>b.disabled=false);status('editorStatus');}
 catch(err){invalidate();if($('url').value.trim())status('editorStatus',err.message,'error');}
}
function queueRender(){updateControls();clearTimeout(timer);timer=setTimeout(render,130);}
function editor(open){$('editor').hidden=!open;}
function showMode(m){
 mode=m;$('staticTab').setAttribute('aria-selected',String(m==='static'));$('dynamicTab').setAttribute('aria-selected',String(m==='dynamic'));$('linkModeRow').hidden=m!=='dynamic';$('linkMode').value='direct';refreshLinkMode();$('dynamicFields').hidden=m!=='dynamic';$('saveRow').hidden=m!=='dynamic';$('generate').hidden=m==='dynamic';$('modeHint').textContent=m==='static'?'El QR estático contiene el enlace directamente. No se guarda en una cuenta.':'Guarda tus códigos y elige si deseas un enlace directo o uno editable.';
 $('auth').hidden=m!=='dynamic'||!!session;$('dashboard').hidden=m!=='dynamic'||!session;editor(m==='static');status('editorStatus');if(m==='static'){editing=null;setAppearance();$('url').value='';invalidate();}else if(session)loadList();else offerShared();
}
function openEditor(record=null){
 editing=record;revision++;$('linkMode').value='direct';refreshLinkMode();$('name').value=record?.name||'';$('url').value=record?.destination||'';$('active').checked=record?.active??true;setAppearance(record?.design);$('save').textContent=record?'Guardar cambios':'Crear QR dinámico';editor(true);render();$('editor').scrollIntoView({behavior:'smooth',block:'start'});
}
async function authApi(action,body,token=''){
 const r=await fetch(API+'?auth='+action,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'same-origin',cache:'no-store'});
 const result=await r.json().catch(()=>null);if(!r.ok)throw Error(result?.error||'No se pudo acceder a tu cuenta.');return result;
}
async function api(method='GET',body,id){
 if(!session)throw Error('Inicia sesión primero.');
 const r=await fetch(API+(id?'?id='+encodeURIComponent(id):''),{method,headers:{...(session.legacy&&legacy?.access_token?{authorization:'Bearer '+legacy.access_token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'same-origin',cache:'no-store'});
 const result=await r.json().catch(()=>null);if(!r.ok)throw Error(result?.error||'No se pudo conectar con el servicio QR.');return result;
}
function button(label,action,cls='secondary'){const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=action;return b;}
async function loadList(){
 const epoch=++listEpoch;$('list').replaceChildren();$('listStatus').textContent='Cargando tus códigos…';
 try{const {items}=await api();if(epoch!==listEpoch||mode!=='dynamic'||!session)return;$('listStatus').textContent=items.length?items.length+' códigos guardados':'Todavía no tienes códigos dinámicos.';
 for(const row of items){const record=document.createElement('article');record.className='record';const detail=document.createElement('div'),name=document.createElement('strong'),target=document.createElement('small'),state=document.createElement('span');name.textContent=row.name;target.textContent=row.destination;state.className='state';state.textContent=row.active?'Activo':'Pausado';detail.append(name,target,state);const actions=document.createElement('div');actions.className='actions';actions.append(button('Editar',()=>openEditor(row)),button('Eliminar',async()=>{if(!confirm('¿Eliminar este QR? Sus copias impresas dejarán de funcionar.'))return;try{await api('DELETE',null,row.id);if(editing?.id===row.id){editing=null;editor(false);}await loadList();}catch(e){$('listStatus').textContent=e.message;}}));record.append(detail,actions);$('list').append(record);}
 }catch(e){if(epoch===listEpoch)$('listStatus').textContent=e.message;}
}
async function save(){
 if(busy)return;
 try{
  if(!$('name').value.trim())throw Error('Escribe un nombre para tu QR.');
  const target=dest($('url').value),design=appearance();buildSVG(isEditable()?(editing?short(editing.id):short('0000000000000000')):target,design);
  const current=editing,epoch=revision;busy=true;$('save').disabled=true;status('editorStatus','Guardando…');
  const result=await api(current?'PATCH':'POST',{name:$('name').value.trim(),destination:target,design,active:$('active').checked},current?.id);
  if(mode==='dynamic'&&session&&revision===epoch){editing=result.item;$('url').value=editing.destination;$('save').textContent='Guardar cambios';render();status('editorStatus',isEditable()?'Guardado. Tu QR editable redirige al destino.':'Guardado. Tu QR contiene directamente el enlace de destino.','ok');}
  if(mode==='dynamic'&&session)await loadList();
 }catch(e){status('editorStatus',e.message,'error');}
 finally{busy=false;$('save').disabled=false;}
}
async function download(format){
 clearTimeout(timer);render();if(!svg)return;
 const data=svg,blob=new Blob([data],{type:'image/svg+xml;charset=utf-8'});let out=blob;
 try{if(format!=='svg'){
  const src=URL.createObjectURL(blob);
  try{const img=new Image();img.src=src;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);out=await new Promise(resolve=>canvas.toBlob(resolve,'image/'+format,.96));if(!out||out.type!=='image/'+format)throw Error('Tu navegador no permite exportar '+format.toUpperCase()+'. Usa PNG o SVG.');}finally{URL.revokeObjectURL(src);}
 }
 const link=document.createElement('a'),url=URL.createObjectURL(out);link.href=url;link.download='codigo-qr'+(editing?'-'+editing.id:'')+'.'+format;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }catch(e){status('editorStatus',e.message,'error');}
}
$('qrForm').addEventListener('submit',e=>{e.preventDefault();mode==='dynamic'?save():render();});
for(const c of ['url','fg','bg','accent','style','label','linkMode'])$(c).addEventListener('input',queueRender);
document.querySelectorAll('[data-frame]').forEach(b=>b.onclick=()=>{frame=b.dataset.frame;queueRender();});
document.querySelectorAll('[data-format]').forEach(b=>b.onclick=()=>download(b.dataset.format));
$('copy').onclick=async()=>{clearTimeout(timer);render();if(!encoded)return;try{await navigator.clipboard.writeText(encoded);status('editorStatus','Enlace copiado.','ok');}catch{status('editorStatus','No se pudo copiar. Selecciona el enlace de la vista previa.','error');}};
$('staticTab').onclick=()=>{if(mode!=='static'){revision++;showMode('static');}};
$('dynamicTab').onclick=$('manage').onclick=()=>{if(mode!=='dynamic'){revision++;showMode('dynamic');}};
$('newCode').onclick=()=>openEditor();$('cancel').onclick=()=>{revision++;editing=null;editor(false);};
$('email').value=window.ToolsAccess?.getEmail()||'';
function setAuthMode(next){
 authMode=next;$('loginMode').setAttribute('aria-pressed',String(next==='login'));$('registerMode').setAttribute('aria-pressed',String(next==='register'));$('confirmRow').hidden=next!=='register';$('confirmPin').required=next==='register';$('pin').autocomplete=next==='register'?'new-password':'current-password';$('pin').maxLength=next==='register'?4:12;$('pin').pattern=next==='register'?'[0-9]{4}':'(?:[0-9]{4}|[0-9]{8,12})';document.querySelector('label[for=pin]').textContent=next==='register'?'Crea un PIN de 4 dígitos':'PIN';$('authSubmit').textContent=next==='register'?'Crear cuenta':'Iniciar sesión';$('pin').value='';$('confirmPin').value='';status('authStatus');
}
$('loginMode').onclick=()=>setAuthMode('login');$('registerMode').onclick=()=>setAuthMode('register');
function applySession(user){
 session=user;if(user)$('sharedOffer').hidden=true;$('account').textContent=user?.email||'';$('configurePin').hidden=!user?.legacy;
 if(mode==='dynamic')showMode('dynamic');
}
$('configurePin').onclick=()=>{
 if(!legacy||!session?.legacy)return;
 $('auth').hidden=false;$('dashboard').hidden=true;editor(false);$('email').value=legacy.user.email||'';$('email').readOnly=true;$('loginMode').hidden=true;$('backLegacy').hidden=false;setAuthMode('register');
};
$('backLegacy').onclick=()=>{$('loginMode').hidden=false;$('email').readOnly=false;$('backLegacy').hidden=true;showMode('dynamic');};
$('authForm').onsubmit=async e=>{
 e.preventDefault();const button=$('authSubmit'),email=$('email').value.trim().toLowerCase(),pin=$('pin').value;
 if(authMode==='register'&&pin!==$('confirmPin').value){status('authStatus','Los PIN no coinciden.','error');return;}
 button.disabled=true;status('authStatus',authMode==='register'?'Creando cuenta…':'Iniciando sesión…');
 try{
  const token=authMode==='register'&&session?.legacy?legacy?.access_token||'':'';
  const result=await authApi(authMode,{email,pin},token);
  window.ToolsAccess?.setEmail(email);$('pin').value='';$('confirmPin').value='';$('loginMode').hidden=false;$('email').readOnly=false;$('backLegacy').hidden=true;
  if(sb&&legacy){await sb.auth.signOut({scope:'local'}).catch(()=>{});legacy=null;}
  applySession(result.user);
 }catch(e){status('authStatus',e.message||'No se pudo iniciar sesión.','error');}finally{button.disabled=false;}
};
$('logout').onclick=async()=>{
 try{await authApi('logout',{});if(sb&&legacy){await sb.auth.signOut({scope:'local'});legacy=null;}}
 catch(e){$('listStatus').textContent=e.message;return;}
 session=null;revision++;editing=null;listEpoch++;$('list').replaceChildren();setAuthMode('login');applySession(null);
};
async function offerShared(){
 if(session||sharedChecked||mode!=='dynamic'||!window.supabase)return;
 sharedChecked=true;
 try{
  const storageKey='sb-ijpvdezhakwflydbjchb-auth-token';if(!localStorage.getItem(storageKey))return;
  wpClient=window.supabase.createClient(project,publishable,{auth:{storageKey,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await wpClient.auth.getSession();if(error||!data.session)return;
  sharedToken=data.session.access_token;
  const result=await authApi('shared-check',null,sharedToken);if(!result.shared||session)return;
  $('sharedMessage').textContent='Hemos detectado tu correo '+result.shared.email+' en '+result.shared.tool+'. ¿Deseas usar el mismo PIN y correo para '+(result.shared.registered?'entrar':'registrarte')+'?';
  $('sharedOffer').hidden=false;
 }catch{/* An invalid or expired source session never grants access. */}
}
$('declineShared').onclick=()=>{$('sharedOffer').hidden=true;sharedToken='';};
$('acceptShared').onclick=async()=>{
 if(!sharedToken||session)return;
 const button=$('acceptShared');button.disabled=true;status('sharedStatus','Preparando tu cuenta…');
 try{
  const {data,error}=await wpClient.auth.getSession();if(error||!data.session)throw Error('La sesión anterior expiró.');
  const result=await authApi('shared-register',{},data.session.access_token);
  window.ToolsAccess?.setEmail(result.user.email);sharedToken='';applySession(result.user);
 }catch(e){status('sharedStatus',e.message||'No se pudo vincular tu cuenta.','error');}finally{button.disabled=false;}
};
async function init(){
 const wantsDynamic=new URLSearchParams(location.search).get('mode')==='dynamic';
 try{
  const current=await authApi('session');if(current.user){applySession(current.user);if(wantsDynamic)showMode('dynamic');return;}
  // Only restore an existing verified session from the previous version. Never send a link.
  if(window.supabase&&localStorage.getItem('herramientas-qr-auth-v1')){
   sb=window.supabase.createClient(project,publishable,{auth:{storageKey:'herramientas-qr-auth-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
   const {data,error}=await sb.auth.getSession();if(!error&&data.session&&!data.session.user?.is_anonymous){legacy=data.session;applySession({id:legacy.user.id,email:legacy.user.email,legacy:true});sb.auth.onAuthStateChange((_event,next)=>{if(next)legacy=next;});}
  }
 }catch(e){status('authStatus',e.message||'No se pudo comprobar la sesión.','error');}
 if(wantsDynamic)showMode('dynamic');
}
init();
