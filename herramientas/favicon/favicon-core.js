(()=>{'use strict';
const bytes=v=>v instanceof Uint8Array?v:new Uint8Array(v);
const concat=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length}return out};
function ico(entries){
 if(!entries.length||entries.some(e=>!Number.isInteger(e.size)||e.size<1||e.size>256))throw Error('Tamaño ICO inválido.');
 const h=new Uint8Array(6+16*entries.length),v=new DataView(h.buffer);v.setUint16(2,1,true);v.setUint16(4,entries.length,true);let offset=h.length;const data=[];
 entries.forEach((e,i)=>{const p=bytes(e.data),at=6+i*16;h[at]=h[at+1]=e.size===256?0:e.size;v.setUint16(at+4,1,true);v.setUint16(at+6,32,true);v.setUint32(at+8,p.length,true);v.setUint32(at+12,offset,true);offset+=p.length;data.push(p)});return concat([h,...data]);
}
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(data){let c=0xffffffff;for(const b of data)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(entries){
 const local=[],central=[];let offset=0,centralSize=0;
 for(const [name,value] of Object.entries(entries)){
  const n=new TextEncoder().encode(name),d=bytes(value),crc=crc32(d);
  const h=new Uint8Array(30+n.length),a=new DataView(h.buffer);a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x800,true);a.setUint16(12,0x21,true);a.setUint32(14,crc,true);a.setUint32(18,d.length,true);a.setUint32(22,d.length,true);a.setUint16(26,n.length,true);h.set(n,30);
  const c=new Uint8Array(46+n.length),b=new DataView(c.buffer);b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);b.setUint16(6,20,true);b.setUint16(8,0x800,true);b.setUint16(14,0x21,true);b.setUint32(16,crc,true);b.setUint32(20,d.length,true);b.setUint32(24,d.length,true);b.setUint16(28,n.length,true);b.setUint32(42,offset,true);c.set(n,46);local.push(h,d);central.push(c);offset+=h.length+d.length;centralSize+=c.length;
 }
 const e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);return concat([...local,...central,e]);
}
globalThis.FaviconCore={ico,zip,crc32};
})();
