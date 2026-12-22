'use strict';
const $=id=>document.getElementById(id),sizes=[16,32,48,180,192,512],enc=new TextEncoder();
const filenames={16:'favicon-16x16.png',32:'favicon-32x32.png',48:'favicon-48x48.png',180:'apple-touch-icon.png',192:'android-chrome-192x192.png',512:'android-chrome-512x512.png'};
const snippet='<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" type="image/svg+xml" href="/favicon.svg">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">\n<link rel="manifest" href="/manifest.webmanifest">';
$('snippet').textContent=snippet;
let image=null,revision=0,working=false,frame=0;
const controls=['fit','shape','zoom','padding','offsetX','offsetY','transparent','background'];
function status(message='',kind=''){const e=$('status');e.textContent=message;e.className='status '+kind;}
function setButtons(){document.querySelectorAll('[data-download],#zip').forEach(b=>b.disabled=!image||working);}
function draw(canvas,size=canvas.width){
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,size,size);if(!image)return;
 const inset=size*Number($('padding').value)/100,area=size-2*inset,zoom=Number($('zoom').value)/100;
 const ratio=$('fit').value==='cover'?Math.max(area/image.naturalWidth,area/image.naturalHeight):Math.min(area/image.naturalWidth,area/image.naturalHeight);
 const w=image.naturalWidth*ratio*zoom,h=image.naturalHeight*ratio*zoom;
 const x=(size-w)/2+Number($('offsetX').value)/100*Math.max(area*.35,Math.abs(w-area)/2);
 const y=(size-h)/2+Number($('offsetY').value)/100*Math.max(area*.35,Math.abs(h-area)/2);
 ctx.save();ctx.beginPath();
 if($('shape').value==='circle')ctx.arc(size/2,size/2,size/2,0,2*Math.PI);
 else if($('shape').value==='round'&&typeof ctx.roundRect==='function')ctx.roundRect(0,0,size,size,size*.22);
 else if($('shape').value==='round'){const r=size*.22;ctx.moveTo(r,0);ctx.arcTo(size,0,size,size,r);ctx.arcTo(size,size,0,size,r);ctx.arcTo(0,size,0,0,r);ctx.arcTo(0,0,size,0,r);ctx.closePath();}
 else ctx.rect(0,0,size,size);
 ctx.clip();if(!$('transparent').checked){ctx.fillStyle=$('background').value;ctx.fillRect(0,0,size,size);}
 ctx.beginPath();ctx.rect(inset,inset,area,area);ctx.clip();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,x,y,w,h);ctx.restore();
}
function preview(){
 $('zoomValue').textContent=$('zoom').value+'%';$('paddingValue').textContent=$('padding').value+'%';$('backgroundWrap').hidden=$('transparent').checked;$('backgroundText').textContent=$('background').value;
 $('large').hidden=!image;$('empty').hidden=!!image;$('fileInfo').hidden=!image;
 for(const id of ['large','tabIcon','small16','small32','small48','small96'])draw($(id));
 setButtons();
}
function schedule(){if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;preview()});}
for(const id of controls)$(id).addEventListener('input',schedule);
function reset(){for(const [id,value] of Object.entries({fit:'contain',shape:'square',zoom:100,padding:0,offsetX:0,offsetY:0,background:'#ffffff'}))$(id).value=value;$('transparent').checked=true;preview();}
$('reset').onclick=reset;
async function select(file){
 if(!file)return;
 if(working)return;
 if(file.size>15*1024*1024||!['image/png','image/jpeg','image/webp','image/svg+xml'].includes(file.type)&&!/^.+\.svg$/i.test(file.name)){status('Selecciona PNG, JPG, WebP o SVG de hasta 15 MB.','error');return;}
 const epoch=++revision,url=URL.createObjectURL(file);working=true;setButtons();status('Cargando imagen…');
 try{const next=new Image();next.src=url;await next.decode();if(epoch!==revision)return;if(!next.naturalWidth||!next.naturalHeight||next.naturalWidth*next.naturalHeight>25e6)throw Error('La imagen es demasiado grande. Usa una de hasta 25 megapíxeles.');
 // Check that the selected image can be safely exported before displaying it.
 const test=document.createElement('canvas');test.width=test.height=1;test.getContext('2d').drawImage(next,0,0,1,1);test.toDataURL('image/png');
 image=next;$('fileName').textContent=file.name+' · '+next.naturalWidth+' × '+next.naturalHeight+' px';reset();status('Imagen lista.','ok');
 }catch(e){status(e.message||'No se pudo cargar la imagen.','error');}finally{URL.revokeObjectURL(url);working=false;setButtons();}
}
$('file').onchange=()=>select($('file').files[0]);
const drop=$('dropzone');for(const event of ['dragenter','dragover'])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.add('dragging')});for(const event of ['dragleave','drop'])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.remove('dragging')});drop.addEventListener('drop',e=>select(e.dataTransfer.files[0]));
$('remove').onclick=()=>{if(working)return;revision++;image=null;$('file').value='';$('fileName').textContent='';reset();status();};
function canvasFor(size){const c=document.createElement('canvas');c.width=c.height=size;draw(c,size);return c;}
async function png(size){const c=canvasFor(size),blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw Error('No se pudo exportar PNG.');return new Uint8Array(await blob.arrayBuffer());}
function svg(){const data=canvasFor(512).toDataURL('image/png');return enc.encode('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><image width="512" height="512" href="'+data+'"/></svg>');}
async function ico(){return FaviconCore.ico(await Promise.all([16,32,48].map(async size=>({size,data:await png(size)}))));}
function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function runExport(kind){
 if(working||!image)return;working=true;setButtons();controls.forEach(id=>$(id).disabled=true);$('reset').disabled=true;$('remove').disabled=true;status('Preparando descarga…');
 try{if(kind==='zip'){
  const pngFiles=await Promise.all(sizes.map(async size=>[filenames[size],await png(size)]));const entries=Object.fromEntries(pngFiles);
  entries['favicon.ico']=FaviconCore.ico([16,32,48].map(size=>({size,data:entries[filenames[size]]})));entries['favicon.svg']=svg();
  entries['manifest.webmanifest']=enc.encode(JSON.stringify({name:'Mi sitio web',short_name:'Mi sitio',icons:[{src:'/android-chrome-192x192.png',sizes:'192x192',type:'image/png'},{src:'/android-chrome-512x512.png',sizes:'512x512',type:'image/png'}],theme_color:'#ffffff',background_color:'#ffffff',display:'standalone'},null,2));
  entries['head.html']=enc.encode(snippet+'\n');entries['README.txt']=enc.encode('Extrae los iconos en la raíz de tu web y copia head.html dentro de <head>. Edita el nombre y colores de manifest.webmanifest según tu proyecto. El SVG contiene una imagen PNG, no una vectorización.\n');
  download(FaviconCore.zip(entries),'favicon-pack.zip','application/zip');
 }else if(kind==='ico')download(await ico(),'favicon.ico','image/x-icon');else if(kind==='svg')download(svg(),'favicon.svg','image/svg+xml');else download(await png(Number(kind)),filenames[kind],'image/png');status('Descarga preparada.','ok');
 }catch(e){status(e.message||'No se pudo exportar.','error');}finally{working=false;controls.forEach(id=>$(id).disabled=false);$('reset').disabled=false;$('remove').disabled=false;setButtons();}
}
document.querySelectorAll('[data-download]').forEach(b=>b.onclick=()=>runExport(b.dataset.download));$('zip').onclick=()=>runExport('zip');$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(snippet);status('Etiquetas copiadas.','ok');$('copy').textContent='Copiado';setTimeout(()=>$('copy').textContent='Copiar etiquetas HTML',1800);}catch{status('Selecciona y copia las etiquetas manualmente.','error');}};
preview();
