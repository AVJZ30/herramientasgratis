'use strict';
const $=id=>document.getElementById(id);
const API='/.netlify/functions/qr';
const project='https://ijpvdezhakwflydbjchb.supabase.co';
const publishable='sb_publishable_W62apV8zQIQuWwm-IBkk4g_IZduW9Aa';
const defaults={fg:'#171727',bg:'#ffffff',accent:'#7154dc',style:'square',frame:'plain',label:'',logo:'',silhouette:'square',mask:''};
let sb=null,session=null,mode='static',editing=null,frame='plain',logo='',mask='',svg='',encoded='',timer,revision=0,busy=false,listEpoch=0,loadingLogo=false;
function status(id,message='',kind=''){const el=$(id);el.textContent=message;el.className='status '+kind;}
function dest(raw){let text=raw.trim();if(!text)throw Error('Pega un enlace para generar tu QR.');if(!/^[a-z][a-z\d+.-]*:/i.test(text))text='https://'+text;let u;try{u=new URL(text)}catch{throw Error('Ingresa un enlace válido.')}if(!['https:','http:'].includes(u.protocol)||!u.hostname||u.username||u.password||u.href.length>2048)throw Error('Usa un enlace HTTP o HTTPS válido.');return u.href;}
function short(id){return location.origin+'/q/'+id;}
function escapeXml(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));}
function appearance(){return {fg:$('fg').value,bg:$('bg').value,accent:$('accent').value,style:$('style').value,frame,label:$('label').value,logo,silhouette:$('silhouette').value,mask};}
function setAppearance(d={}){d={...defaults,...d};for(const x of ['fg','bg','accent','style','label','silhouette'])$(x).value=d[x];frame=['plain','badge','outline'].includes(d.frame)?d.frame:'plain';logo=d.logo||'';mask=/^[01]{2304}$/.test(d.mask)?d.mask:'';$('maskFile').value='';$('logo').value='';$('removeLogo').hidden=!logo;updateControls();}
function updateControls(){const art=$('silhouette').value!=='square';$('frameOptions').hidden=art;$('accentWrap').hidden=art;$('frameDetails').hidden=art;$('maskUpload').hidden=$('silhouette').value!=='custom';$('maskState').textContent=mask?'Silueta cargada.':'';for(const c of ['fg','bg','accent'])$(c+'Text').textContent=$(c).value;document.querySelectorAll('[data-frame]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.frame===frame)));}
function luminance(hex){const vals=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*vals[0]+.7152*vals[1]+.0722*vals[2];}
const MASK_SIZE=48;
function presetMask(kind){
 return Array.from({length:MASK_SIZE*MASK_SIZE},(_,i)=>{
  const x=(i%MASK_SIZE+.5)/MASK_SIZE,y=(Math.floor(i/MASK_SIZE)+.5)/MASK_SIZE;
  let inside=false;
  if(kind==='circle')inside=(x-.5)**2+(y-.5)**2<.235;
  else if(kind==='heart'){const X=(x-.5)*2.45,Y=(.50-y)*2.35;inside=(X*X+Y*Y-1)**3-X*X*Y**3<=0;}
  else if(kind==='burger'){
   const dx=Math.abs(x-.5);
   const bun=y>=.07&&y<.40&&((dx/.46)**2+((y-.40)/.33)**2<=1);
   const center=y>=.37&&y<=.72&&dx<.47;
   const bottom=y>.70&&y<.94&&((dx/.46)**2+((y-.70)/.24)**2<=1);
   inside=bun||center||bottom;
  }
  return inside?'1':'0';
 }).join('');
}
function fitMask(bits){
 const n=MASK_SIZE,dp=new Uint8Array(n*n);let best={side:0,left:0,top:0},distance=Infinity;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x;if(bits[i]!=='1')continue;
  dp[i]=1+(x&&y?Math.min(dp[i-1],dp[i-n],dp[i-n-1]):0);
  const side=dp[i],left=x+1-side,top=y+1-side,dist=(left+side/2-n/2)**2+(top+side/2-n/2)**2;
  if(side>best.side||(side===best.side&&dist<distance)){best={side,left,top};distance=dist;}
 }
 return best;
}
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
function artisticLayout(q,d,modules){
 const bits=d.silhouette==='custom'?d.mask:presetMask(d.silhouette);
 if(!/^[01]{2304}$/.test(bits))throw Error('Carga una imagen para generar su silueta.');
 const fit=fitMask(bits);
 if(fit.side<12)throw Error('Esta silueta tiene zonas demasiado delgadas para un QR legible. Usa una imagen más ancha o compacta.');
 const size=Math.ceil(q*MASK_SIZE/fit.side);
 if(size>230)throw Error('El enlace es demasiado largo para esta silueta. Usa un QR dinámico o un enlace más corto.');
 const left=Math.round(fit.left*size/MASK_SIZE),top=Math.round(fit.top*size/MASK_SIZE);
 const margin=2,w=size+margin*2;let ornament='';
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(x>=left-1&&x<left+q+1&&y>=top-1&&y<top+q+1)continue;
  const mx=Math.min(MASK_SIZE-1,Math.floor((x+.5)*MASK_SIZE/size)),my=Math.min(MASK_SIZE-1,Math.floor((y+.5)*MASK_SIZE/size));
  if(bits[my*MASK_SIZE+mx]!=='1')continue;
  const hash=(Math.imul(x+171,73856093)^Math.imul(y+313,19349663))>>>0;
  const density=d.silhouette==='burger'&&(Math.abs((y+.5)/size-.38)<.018||Math.abs((y+.5)/size-.72)<.018)?12:76;
  if(hash%100<density)ornament+=moduleShape(x+margin,y+margin,d.style==='square'?'dots':d.style);
 }
 const px=Math.ceil(1200/w);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w*px+'" height="'+w*px+'" viewBox="0 0 '+w+' '+w+'" role="img" aria-label="Código QR con silueta"><title>Código QR artístico</title><rect width="'+w+'" height="'+w+'" fill="'+d.bg+'"/><g fill="'+d.fg+'">'+ornament+'</g><g transform="translate('+(left+margin)+' '+(top+margin)+')"><rect width="'+q+'" height="'+q+'" fill="'+d.bg+'"/><g fill="'+d.fg+'">'+modules+'</g></g></svg>';
}
function buildSVG(value,d){
 if(typeof window.qrcode!=='function')throw Error('El generador aún no está disponible. Recarga la página.');
 const dark=luminance(d.fg),light=luminance(d.bg);
 if(dark>=light||(light+.05)/(dark+.05)<4.5)throw Error('Elige un código oscuro sobre un fondo claro, con más contraste.');
 const qr=window.qrcode(0,'H');try{qr.addData(value);qr.make();}catch{throw Error('El enlace es demasiado extenso para generar un QR. Usa un enlace más corto o un QR dinámico.');}
 const n=qr.getModuleCount(),q=n+8,framed=d.frame!=='plain'||!!d.logo||!!d.label;
 const pad=framed?Math.max(7,Math.ceil(q*.16)):0,w=q+pad*2;
 const top=pad;
 const logoSpace=d.logo?Math.ceil(q*.22):0;
 const label=d.label.trim()||(d.frame==='badge'?'ESCANEA AQUÍ':'');
 const labelSpace=label?Math.ceil(q*.12):0;
 const bottom=pad;
 const offsetY=top+logoSpace,h=offsetY+q+labelSpace+bottom;
 let decoration='';
 if(framed){
  decoration+='<rect width="'+w+'" height="'+h+'" rx="'+Math.max(3,pad*.75)+'" fill="'+d.accent+'"/>';
  if(d.frame==='badge'||d.frame==='outline'){decoration+='<rect x="1.5" y="1.5" width="'+(w-3)+'" height="'+(h-3)+'" rx="'+pad*.65+'" fill="none" stroke="#ffffff" stroke-opacity=".65" stroke-width=".5"/>';}
  if(d.logo){const size=logoSpace*.82;decoration+='<rect x="'+(w-size)/2+'" y="'+(top+logoSpace*.04)+'" width="'+size+'" height="'+size+'" rx="1" fill="#fff"/><image href="'+escapeXml(d.logo)+'" x="'+(w-size)/2+'" y="'+(top+logoSpace*.04)+'" width="'+size+'" height="'+size+'" preserveAspectRatio="xMidYMid meet"/>';}
  if(label){const textY=offsetY+q+labelSpace*.73;const size=Math.min(3.4,w*.86/(Math.max(label.length,8)*.59));const textColor=luminance(d.accent)>.45?'#15121d':'#fff';decoration+='<text x="'+w/2+'" y="'+textY+'" font-family="Arial,sans-serif" font-size="'+size+'" text-anchor="middle" font-weight="700" fill="'+textColor+'">'+escapeXml(label)+'</text>';}
 }
 const centers=alignmentCenters(n);
 let modules='';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x)){
  const a=x+4,b=y+4;
  const critical=(x<9&&y<9)||(x>=n-9&&y<9)||(x<9&&y>=n-9)||x===6||y===6||(n>=45&&((x>=n-11&&y<6)||(y>=n-11&&x<6)))||centers.some(cx=>centers.some(cy=>Math.abs(x-cx)<=2&&Math.abs(y-cy)<=2));
  modules+=moduleShape(a,b,critical?'square':d.style);
 }
 if(d.silhouette&&d.silhouette!=='square')return artisticLayout(q,d,modules);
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
$('silhouette').onchange=()=>{if($('silhouette').value!=='square'&&$('style').value==='square')$('style').value='dots';queueRender();};
$('maskFile').onchange=async()=>{
 const file=$('maskFile').files[0];if(!file)return;
 if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){status('editorStatus','Usa PNG, JPG o WebP de hasta 8 MB.','error');return;}
 const epoch=revision;loadingLogo=true;const u=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=u;await img.decode();if(revision!==epoch)return;
  const canvas=document.createElement('canvas');canvas.width=MASK_SIZE;canvas.height=MASK_SIZE;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});const k=Math.min(MASK_SIZE/img.width,MASK_SIZE/img.height),w=img.width*k,h=img.height*k;ctx.drawImage(img,(MASK_SIZE-w)/2,(MASK_SIZE-h)/2,w,h);
  const data=ctx.getImageData(0,0,MASK_SIZE,MASK_SIZE).data;let bits='';
  for(let i=0;i<data.length;i+=4){const a=data[i+3],r=data[i],g=data[i+1],b=data[i+2];bits+=a>110&&Math.min(r,g,b)<235?'1':'0';}
  if(fitMask(bits).side<12)throw Error('No hay espacio suficiente dentro de esta silueta. Prueba una imagen compacta con fondo transparente o blanco.');
  mask=bits;queueRender();status('editorStatus','Silueta lista.','ok');
 }catch(e){status('editorStatus',e.message,'error');}finally{loadingLogo=false;URL.revokeObjectURL(u);}
};
$('logo').onchange=async()=>{const file=$('logo').files[0];if(!file)return;if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){status('editorStatus','Usa una imagen PNG, JPG o WebP de hasta 8 MB.','error');return;}const epoch=revision;loadingLogo=true;const u=URL.createObjectURL(file);try{const img=new Image();img.src=u;await img.decode();if(revision!==epoch)return;const side=144,canvas=document.createElement('canvas');canvas.width=side;canvas.height=side;const k=Math.min(side/img.width,side/img.height);canvas.getContext('2d').drawImage(img,(side-img.width*k)/2,(side-img.height*k)/2,img.width*k,img.height*k);logo=canvas.toDataURL('image/png');if(logo.length>125000){logo='';throw Error('El logo es demasiado complejo. Prueba una imagen más simple.');}$('removeLogo').hidden=false;queueRender();}catch(e){status('editorStatus',e.message,'error');}finally{loadingLogo=false;URL.revokeObjectURL(u);}};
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
