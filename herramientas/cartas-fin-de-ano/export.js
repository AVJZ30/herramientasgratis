'use strict';
/* Local, dependency-free souvenir exports. PDF pages are raster illustrations so all
   Unicode, emoji and Spanish accents are preserved exactly as the browser renders them. */
(()=>{
 const W=1240,H=1754,M=112,LINE=51,TOP=300,MAX=Math.floor((H-TOP-180)/LINE);
 const enc=new TextEncoder(), bytes=s=>enc.encode(s);
 const colors={gold:'#bd8b3f',rose:'#ac5978',blue:'#4179ac',green:'#4a9270',ivory:'#9c8060',violet:'#8455bc',coral:'#d67251',mint:'#39917f'};
 function canvas(w=W,h=H){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 function graphemes(text){return typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(text)].map(x=>x.segment):Array.from(text)}
 function wrap(ctx,text,width){
  const lines=[];
  for(const paragraph of String(text).replace(/\r\n?/g,'\n').split('\n')){
   if(!paragraph){lines.push('');continue}
   let line='',lastSpace=-1;
   for(const ch of graphemes(paragraph)){
    if(line&&ctx.measureText(line+ch).width>width){
     if(lastSpace>0){lines.push(line.slice(0,lastSpace));line=line.slice(lastSpace+1)+ch}
     else{lines.push(line);line=ch}
     lastSpace=line.lastIndexOf(' ');
    }else{line+=ch;if(ch===' ')lastSpace=line.length-1}
   }lines.push(line)
  }
  return lines.length?lines:['']
 }
 function layout(letter){const c=canvas(1,1),ctx=c.getContext('2d');ctx.font='37px Georgia, "Noto Color Emoji", serif';const lines=wrap(ctx,letter.message,W-M*2-40);c.width=1;return lines}
 function star(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4-Math.PI/2,rad=i%2?r*.22:r;ctx.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad)}ctx.closePath();ctx.fill()}
 function modelMark(ctx,model,x,y,r,color){
  ctx.save();ctx.translate(x,y);ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineWidth=3;
  if(model==='heart'){ctx.beginPath();ctx.moveTo(0,r*.92);ctx.bezierCurveTo(-r*1.8,-r*.22,-r*.82,-r*1.35,0,-r*.48);ctx.bezierCurveTo(r*.82,-r*1.35,r*1.8,-r*.22,0,r*.92);ctx.fill()}
  else if(model==='star'){ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,d=i%2?r*.46:r;ctx.lineTo(Math.cos(a)*d,Math.sin(a)*d)}ctx.closePath();ctx.fill()}
  else if(model==='scroll'){ctx.fillRect(-r*.83,-r*.75,r*1.66,r*1.5);ctx.beginPath();ctx.ellipse(0,-r*.75,r,.22*r,0,0,Math.PI*2);ctx.ellipse(0,r*.75,r,.22*r,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff7e8';ctx.fillRect(-r*.13,-r*.75,r*.26,r*1.5)}
  else if(model==='postcard'){ctx.strokeRect(-r,-r*.65,2*r,1.3*r);ctx.fillRect(r*.3,-r*.46,r*.45,r*.45);ctx.beginPath();ctx.moveTo(0,-r*.48);ctx.lineTo(0,r*.48);ctx.stroke()}
  else star(ctx,0,0,r,color);
  ctx.restore()
 }
 function draw(letter,recipient,lines,page,pages,height=H){
  const scale=Math.min(1,16000/height);const c=canvas(Math.round(W*scale),Math.round(height*scale)),ctx=c.getContext('2d'),accent=colors[letter.color]||colors.gold;ctx.scale(scale,scale);
  const bg=ctx.createLinearGradient(0,0,W,height);bg.addColorStop(0,'#fffbef');bg.addColorStop(1,'#f2e4cb');ctx.fillStyle=bg;ctx.fillRect(0,0,W,height);
  ctx.strokeStyle=accent;ctx.lineWidth=3;ctx.strokeRect(48,48,W-96,height-96);ctx.strokeStyle='#d4ba91';ctx.lineWidth=1;ctx.strokeRect(61,61,W-122,height-122);
  for(const [x,y] of [[82,82],[W-82,82],[82,height-82],[W-82,height-82]])star(ctx,x,y,15,accent);
  ctx.textAlign='center';ctx.fillStyle=accent;ctx.font='bold 22px system-ui,sans-serif';ctx.fillText('CARTAS DE MEDIANOCHE · 2027',W/2,113);
  modelMark(ctx,letter.model,W/2,158,24,accent);
  const title='De '+letter.sender;let size=52;while(size>25){ctx.font=size+'px Georgia, serif';if(ctx.measureText(title).width<W-M*2)break;size-=2}
  ctx.fillStyle='#352c3a';ctx.fillText(title,W/2,228);
  ctx.font='24px system-ui,sans-serif';ctx.fillStyle='#776a62';let who='Para '+recipient;while(ctx.measureText(who).width>W-M*2&&who.length>1)who=who.slice(0,-2)+'…';ctx.fillText(who,W/2,267);
  ctx.textAlign='left';ctx.font='37px Georgia, "Noto Color Emoji", serif';ctx.fillStyle='#342f36';
  lines.forEach((line,i)=>ctx.fillText(line,M+20,TOP+35+i*LINE));
  ctx.textAlign='center';ctx.font='24px Georgia, serif';ctx.fillStyle=accent;ctx.fillText('✦  Las palabras quedan.  ✦',W/2,height-112);
  ctx.font='16px system-ui,sans-serif';ctx.fillStyle='#8a7a67';ctx.fillText(pages>1?'Página '+page+' de '+pages:'Un recuerdo para el nuevo año',W/2,height-82);
  return c
 }
 async function imageBlob(canvas,type='image/png',quality){const b=await new Promise(r=>canvas.toBlob(r,type,quality));canvas.width=1;canvas.height=1;if(!b)throw Error('No se pudo generar la imagen.');return b}
 async function png(letter,recipient){const lines=layout(letter);return imageBlob(draw(letter,recipient,lines,1,1,Math.max(H,TOP+lines.length*LINE+220)))}
 async function pdf(letters,recipient){
  const chunks=[bytes('%PDF-1.4\n% Midnight 2027\n')],offsets=[0];let pos=chunks[0].length,obj=0;
  const append=x=>{const b=typeof x==='string'?bytes(x):x;chunks.push(b);pos+=b.length};
  const add=(id,parts)=>{offsets[id]=pos;append(id+' 0 obj\n');parts.forEach(append);append('\nendobj\n')};
  const pages=[];
  for(const letter of letters){
   const lines=layout(letter),num=Math.ceil(lines.length/MAX);
   for(let i=0;i<num;i++){const c=draw(letter,recipient,lines.slice(i*MAX,(i+1)*MAX),i+1,num);const image=new Uint8Array(await(await imageBlob(c,'image/jpeg',.86)).arrayBuffer());pages.push(image);await new Promise(r=>setTimeout(r,0))}
  }
  if(!pages.length)throw Error('No tienes cartas para descargar.');
  add(1,['<< /Type /Catalog /Pages 2 0 R >>']);const ids=pages.map((_,i)=>3+i*3);
  add(2,['<< /Type /Pages /Count '+ids.length+' /Kids [ '+ids.map(id=>id+' 0 R').join(' ')+' ] >>']);
  for(let i=0;i<pages.length;i++){const base=ids[i],im=pages[i],ops=bytes('q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n');add(base,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(base+1)+' 0 R >> >> /Contents '+(base+2)+' 0 R >>']);add(base+1,['<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.length+' >>\nstream\n',im,'\nendstream']);add(base+2,['<< /Length '+ops.length+' >>\nstream\n',ops,'endstream'])}
  obj=2+pages.length*3;const start=pos;append('xref\n0 '+(obj+1)+'\n0000000000 65535 f \n');for(let i=1;i<=obj;i++)append(String(offsets[i]).padStart(10,'0')+' 00000 n \n');append('trailer\n<< /Size '+(obj+1)+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'})
 }
 // Compose a single keepsake image. Large collections use one SVG image with
 // embedded full-resolution cards rather than shrinking messages into unreadable pixels.
 async function allImage(letters,recipient){
  const pages=[];for(const letter of letters){const lines=layout(letter),num=Math.ceil(lines.length/MAX);for(let i=0;i<num;i++)pages.push({letter,lines:lines.slice(i*MAX,(i+1)*MAX),page:i+1,pages:num})}
  if(!pages.length)throw Error('No tienes cartas para descargar.');
  const cols=Math.min(7,Math.max(1,Math.round(Math.sqrt(pages.length*H/W)))),rows=Math.ceil(pages.length/cols),gap=32;
  const width=cols*W+(cols+1)*gap,height=rows*H+(rows+1)*gap;
  const scale=Math.min(1,4096/width,4096/height,Math.sqrt(12000000/(width*height)));
  const position=i=>[gap+(i%cols)*(W+gap),gap+Math.floor(i/cols)*(H+gap)];
  if(scale>=.56){
   const c=canvas(Math.floor(width*scale),Math.floor(height*scale)),ctx=c.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle='#252035';ctx.fillRect(0,0,width,height);
   for(let i=0;i<pages.length;i++){const p=pages[i],card=draw(p.letter,recipient,p.lines,p.page,p.pages),[x,y]=position(i);ctx.drawImage(card,x,y,W,H);card.width=1;card.height=1;await new Promise(r=>setTimeout(r,0))}
   return imageBlob(c)
  }
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#252035"/>`];
  for(let i=0;i<pages.length;i++){const p=pages[i],card=draw(p.letter,recipient,p.lines,p.page,p.pages),[x,y]=position(i),url=card.toDataURL('image/jpeg',.90);card.width=1;card.height=1;parts.push(`<image x="${x}" y="${y}" width="${W}" height="${H}" href="${url}"/>`);await new Promise(r=>setTimeout(r,0))}
  parts.push('</svg>');return new Blob(parts,{type:'image/svg+xml'})
 }
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 window.MidnightExport={png,pdf,allImage,download};
})();
