'use strict';
const $=id=>document.getElementById(id);
const API='/.netlify/functions/qr';
const project='https://ijpvdezhakwflydbjchb.supabase.co';
const publishable='sb_publishable_W62apV8zQIQuWwm-IBkk4g_IZduW9Aa';
const defaults={fg:'#171727',bg:'#ffffff',accent:'#7154dc',style:'square',frame:'plain',label:'',logo:''};
let sb=null,session=null,mode='static',editing=null,frame='plain',logo='',svg='',encoded='',timer,revision=0,busy=false,listEpoch=0,loadingLogo=false;
function status(id,message='',kind=''){const el=$(id);el.textContent=message;el.className='status '+kind;}
function dest(raw){let text=raw.trim();if(!text)throw Error('Pega un enlace para generar tu QR.');if(!/^[a-z][a-z\d+.-]*:/i.test(text))text='https://'+text;let u;try{u=new URL(text)}catch{throw Error('Ingresa un enlace válido.')}if(!['https:','http:'].includes(u.protocol)||!u.hostname||u.username||u.password||u.href.length>2048)throw Error('Usa un enlace HTTP o HTTPS válido.');return u.href;}
function short(id){return location.origin+'/q/'+id;}
function escapeXml(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));}
function appearance(){return {fg:$('fg').value,bg:$('bg').value,accent:$('accent').value,style:$('style').value,frame,label:$('label').value,logo};}
function setAppearance(d={}){d={...defaults,...d};for(const x of ['fg','bg','accent','style','label'])$(x).value=d[x];frame=d.frame;logo=d.logo||'';$('logo').value='';$('removeLogo').hidden=!logo;updateControls();}
function updateControls(){for(const c of ['fg','bg','accent'])$(c+'Text').textContent=$(c).value;document.querySelectorAll('[data-frame]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.frame===frame)));}
function luminance(hex){const vals=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*vals[0]+.7152*vals[1]+.0722*vals[2];}
function buildSVG(value,d){
 if(typeof window.qrcode!=='function')throw Error('El generador aún no está disponible. Recarga la página.');
 const dark=luminance(d.fg),light=luminance(d.bg);
 if(dark>=light||(light+.05)/(dark+.05)<4.5)throw Error('Elige un código oscuro sobre un fondo claro, con más contraste.');
 const qr=window.qrcode(0,'H');try{qr.addData(value);qr.make();}catch{throw Error('El enlace es demasiado extenso para generar un QR. Usa un enlace más corto o un QR dinámico.');}
 const n=qr.getModuleCount(),q=n+8,framed=d.frame!=='plain'||!!d.logo||!!d.label;
 const pad=framed?Math.max(7,Math.ceil(q*.16)):0,w=q+pad*2;
 const top=d.frame==='burger'?Math.ceil(q*.32):d.frame==='coffee'?Math.ceil(q*.18):pad;
 const logoSpace=d.logo?Math.ceil(q*.22):0;
 const label=d.label.trim()||((d.frame==='badge'||d.frame==='brand')?'ESCANEA AQUÍ':'');
 const labelSpace=label?Math.ceil(q*.12):0;
 const bottom=d.frame==='burger'?Math.ceil(q*.26):d.frame==='coffee'?Math.ceil(q*.2):pad;
 const offsetY=top+logoSpace,h=offsetY+q+labelSpace+bottom;
 let decoration='';
 if(framed){
  decoration+='<rect width="'+w+'" height="'+h+'" rx="'+Math.max(3,pad*.75)+'" fill="'+d.accent+'"/>';
  if(d.frame==='burger'){
   decoration+='<path d="M 1 '+(top*.82)+' Q '+w*.09+' 0 '+w*.5+' 0 Q '+w*.91+' 0 '+(w-1)+' '+top*.82+' Z" fill="#e8a340"/>';
   for(let x=0;x<7;x++){const cx=w*(.23+x*.09),cy=top*(.28+(x%2)*.16);decoration+='<ellipse cx="'+cx+'" cy="'+cy+'" rx="1.1" ry=".3" fill="#fff0bb" transform="rotate(-20 '+cx+' '+cy+')"/>';}
   decoration+='<rect x="0" y="'+(top*.82)+'" width="'+w+'" height="'+(top*.16)+'" rx="1.5" fill="#58963b"/><rect x="0" y="'+(h-bottom*.82)+'" width="'+w+'" height="'+bottom*.24+'" rx="2" fill="#82432c"/><rect x="0" y="'+(h-bottom*.58)+'" width="'+w+'" height="'+bottom*.58+'" rx="'+bottom*.25+'" fill="#e8a340"/>';
  }else if(d.frame==='coffee'){
   decoration+='<rect x="0" y="0" width="'+w+'" height="'+top*.6+'" rx="2" fill="#30251f"/><rect x="'+w*.18+'" y="'+top*.12+'" width="'+w*.64+'" height="'+top*.18+'" rx="1" fill="#cda477"/>';
   decoration+='<path d="M '+pad*.35+' '+(h-bottom*.6)+' H '+(w-pad*.35)+' L '+(w-pad)+' '+h+' H '+pad+' Z" fill="#30251f"/>';
  }else if(d.frame==='badge'){decoration+='<rect x="1.5" y="1.5" width="'+(w-3)+'" height="'+(h-3)+'" rx="'+pad*.65+'" fill="none" stroke="#ffffff" stroke-opacity=".65" stroke-width=".5"/>';}
  if(d.logo){const size=logoSpace*.82;decoration+='<rect x="'+(w-size)/2+'" y="'+(top+logoSpace*.04)+'" width="'+size+'" height="'+size+'" rx="1" fill="#fff"/><image href="'+escapeXml(d.logo)+'" x="'+(w-size)/2+'" y="'+(top+logoSpace*.04)+'" width="'+size+'" height="'+size+'" preserveAspectRatio="xMidYMid meet"/>';}
  if(label){const textY=offsetY+q+labelSpace*.73;const size=Math.min(3.4,w*.86/(Math.max(label.length,8)*.59));const textColor=luminance(d.accent)>.45?'#15121d':'#fff';decoration+='<text x="'+w/2+'" y="'+textY+'" font-family="Arial,sans-serif" font-size="'+size+'" text-anchor="middle" font-weight="700" fill="'+textColor+'">'+escapeXml(label)+'</text>';}
 }
 let modules='';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x)){
  const a=x+4,b=y+4,critical=(x<9&&y<9)||(x>=n-9&&y<9)||(x<9&&y>=n-9)||x===6||y===6;
  if(d.style==='dots'&&!critical){modules+='<circle cx="'+(a+.5)+'" cy="'+(b+.5)+'" r=".48"/>';}
  else if(d.style==='round'&&!critical){modules+='<rect x="'+a+'" y="'+b+'" width="1" height="1" rx=".23"/>';}
  else{modules+='<rect x="'+a+'" y="'+b+'" width="1" height="1"/>';}
 }
 const px=Math.ceil(1000/w);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w*px+'" height="'+h*px+'" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Código QR"><title>Código QR</title>'+decoration+'<g transform="translate('+pad+' '+offsetY+')"><rect width="'+q+'" height="'+q+'" fill="'+d.bg+'"/><g fill="'+d.fg+'">'+modules+'</g></g></svg>';
}
function invalidate(message='Tu código aparecerá aquí'){svg='';encoded='';$('preview').replaceChildren();const box=document.createElement('div');box.className='placeholder';const mark=document.createElement('span');mark.textContent='▦';const p=document.createElement('p');p.textContent=message;box.append(mark,p);$('preview').append(box);$('encoded').textContent='';document.querySelectorAll('[data-format],#copy').forEach(b=>b.disabled=true);}
function render(){
 if(mode==='dynamic'&&!editing){invalidate('Guarda el QR para obtener su enlace permanente');return;}
 try{const value=mode==='dynamic'?short(editing.id):dest($('url').value);svg=buildSVG(value,appearance());encoded=value;$('preview').innerHTML=svg;$('encoded').textContent=value;document.querySelectorAll('[data-format],#copy').forEach(b=>b.disabled=false);status('editorStatus');}
 catch(err){invalidate();if($('url').value.trim())status('editorStatus',err.message,'error');}
}
function queueRender(){updateControls();clearTimeout(timer);timer=setTimeout(render,130);}
function editor(open){$('editor').hidden=!open;}
function showMode(m){
 mode=m;$('staticTab').setAttribute('aria-selected',String(m==='static'));$('dynamicTab').setAttribute('aria-selected',String(m==='dynamic'));$('previewMode').textContent=m==='static'?'ESTÁTICO':'DINÁMICO';$('dynamicFields').hidden=m!=='dynamic';$('saveRow').hidden=m!=='dynamic';$('generate').hidden=m==='dynamic';$('modeHint').textContent=m==='static'?'El QR estático contiene el enlace directamente. No se guarda en una cuenta.':'El QR conserva su enlace permanente. Podrás cambiar el destino después de imprimirlo.';
 $('auth').hidden=m!=='dynamic'||!!session;$('dashboard').hidden=m!=='dynamic'||!session;editor(m==='static');status('editorStatus');if(m==='static'){editing=null;setAppearance();$('url').value='';invalidate();}else if(session)loadList();
}
function openEditor(record=null){
 editing=record;revision++;$('name').value=record?.name||'';$('url').value=record?.destination||'';$('active').checked=record?.active??true;setAppearance(record?.design);$('save').textContent=record?'Guardar cambios':'Crear QR dinámico';editor(true);render();$('editor').scrollIntoView({behavior:'smooth',block:'start'});
}
async function api(method='GET',body,id){
 if(!sb||!session)throw Error('Inicia sesión primero.');
 const {data,error}=await sb.auth.getSession();if(error||!data.session)throw Error('Tu sesión expiró.');
 const r=await fetch(API+(id?'?id='+encodeURIComponent(id):''),{method,headers:{authorization:'Bearer '+data.session.access_token,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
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
 if(busy||loadingLogo)return;
 try{
  if(!$('name').value.trim())throw Error('Escribe un nombre para tu QR.');
  const target=dest($('url').value),design=appearance();buildSVG(editing?short(editing.id):short('0000000000000000'),design);
  const current=editing,epoch=revision;busy=true;$('save').disabled=true;status('editorStatus','Guardando…');
  const result=await api(current?'PATCH':'POST',{name:$('name').value.trim(),destination:target,design,active:$('active').checked},current?.id);
  if(mode==='dynamic'&&session&&revision===epoch){editing=result.item;$('url').value=editing.destination;$('save').textContent='Guardar cambios';render();status('editorStatus','Guardado. Tu enlace permanente es '+short(editing.id),'ok');}
  if(mode==='dynamic'&&session)await loadList();
 }catch(e){status('editorStatus',e.message,'error');}
 finally{busy=false;$('save').disabled=false;}
}
async function download(format){
 if(!svg)return;
 const data=svg,blob=new Blob([data],{type:'image/svg+xml;charset=utf-8'});let out=blob;
 try{if(format!=='svg'){
  const src=URL.createObjectURL(blob);
  try{const img=new Image();img.src=src;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);out=await new Promise(resolve=>canvas.toBlob(resolve,'image/'+format,.96));if(!out||out.type!=='image/'+format)throw Error('Tu navegador no permite exportar '+format.toUpperCase()+'. Usa PNG o SVG.');}finally{URL.revokeObjectURL(src);}
 }
 const link=document.createElement('a'),url=URL.createObjectURL(out);link.href=url;link.download='codigo-qr'+(editing?'-'+editing.id:'')+'.'+format;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }catch(e){status('editorStatus',e.message,'error');}
}
$('qrForm').addEventListener('submit',e=>{e.preventDefault();mode==='dynamic'?save():render();});
for(const c of ['url','fg','bg','accent','style','label'])$(c).addEventListener('input',queueRender);
document.querySelectorAll('[data-frame]').forEach(b=>b.onclick=()=>{frame=b.dataset.frame;queueRender();});
$('logo').onchange=async()=>{const file=$('logo').files[0];if(!file)return;if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){status('editorStatus','Usa una imagen PNG, JPG o WebP de hasta 8 MB.','error');return;}const epoch=revision;loadingLogo=true;const u=URL.createObjectURL(file);try{const img=new Image();img.src=u;await img.decode();if(revision!==epoch)return;const side=144,canvas=document.createElement('canvas');canvas.width=side;canvas.height=side;const k=Math.min(side/img.width,side/img.height);canvas.getContext('2d').drawImage(img,(side-img.width*k)/2,(side-img.height*k)/2,img.width*k,img.height*k);logo=canvas.toDataURL('image/png');if(logo.length>125000){logo='';throw Error('El logo es demasiado complejo. Prueba una imagen más simple.');}$('removeLogo').hidden=false;if(frame==='plain')frame='brand';queueRender();}catch(e){status('editorStatus',e.message,'error');}finally{loadingLogo=false;URL.revokeObjectURL(u);}};
$('removeLogo').onclick=()=>{logo='';$('logo').value='';$('removeLogo').hidden=true;queueRender();};
document.querySelectorAll('[data-format]').forEach(b=>b.onclick=()=>download(b.dataset.format));
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(encoded);status('editorStatus','Enlace copiado.','ok');}catch{status('editorStatus','No se pudo copiar. Selecciona el enlace de la vista previa.','error');}};
$('staticTab').onclick=()=>{if(mode!=='static'){revision++;showMode('static');}};
$('dynamicTab').onclick=$('manage').onclick=()=>{if(mode!=='dynamic'){revision++;showMode('dynamic');}};
$('newCode').onclick=()=>openEditor();$('cancel').onclick=()=>{revision++;editing=null;editor(false);};
$('email').value=window.ToolsAccess?.getEmail()||'';
$('authForm').onsubmit=async e=>{e.preventDefault();if(!sb){status('authStatus','El acceso no está disponible. Recarga la página.','error');return;}const button=e.submitter;button.disabled=true;status('authStatus','Enviando enlace…');try{const email=$('email').value.trim().toLowerCase();const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+'/herramientas/qr/?mode=dynamic',shouldCreateUser:true}});if(error)throw error;window.ToolsAccess?.setEmail(email);status('authStatus','Revisa tu correo y abre el enlace para continuar.','ok');}catch(e){status('authStatus',e.message||'No se pudo enviar el enlace.','error');}finally{button.disabled=false;}};
$('logout').onclick=async()=>{if(!sb)return;const {error}=await sb.auth.signOut({scope:'local'});if(error){$('listStatus').textContent=error.message;return;}session=null;revision++;editing=null;listEpoch++;$('list').replaceChildren();showMode('dynamic');};
async function checkSession(next){
 if(!next||next.user?.is_anonymous){session=null;if(mode==='dynamic')showMode('dynamic');return;}
 session=next;$('account').textContent=next.user.email||'Cuenta privada';if(mode==='dynamic'){if(!$('editor').hidden&&editing)return;showMode('dynamic');}
}
async function init(){
 if(new URLSearchParams(location.search).get('mode')==='dynamic'||location.hash.includes('access_token'))showMode('dynamic');
 if(!window.supabase){status('authStatus','No se pudo cargar el inicio de sesión.','error');return;}
 try{sb=window.supabase.createClient(project,publishable,{auth:{storageKey:'herramientas-qr-auth-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 const {data,error}=await sb.auth.getSession();if(error)throw error;await checkSession(data.session);
 sb.auth.onAuthStateChange((_event,next)=>{if(next?.user?.id===session?.user?.id&&session){session=next;return;}setTimeout(()=>checkSession(next),0);});
 }catch(e){status('authStatus',e.message||'No se pudo abrir la sesión.','error');}
}
init();
