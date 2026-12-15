(()=>{'use strict';
const endpoint='/.netlify/functions/analytics';
const key='avj-tools-visitor-v1';
let visitor;
try { visitor=localStorage.getItem(key); if(!/^[a-f0-9-]{36}$/i.test(visitor||'')){visitor=crypto.randomUUID();localStorage.setItem(key,visitor)} }catch(error){visitor=crypto.randomUUID()}
const tool=document.documentElement.dataset.tool||null;
const send=(name)=>{const body=JSON.stringify({id:visitor,...(name?{tool:name}:{})});try{if(navigator.sendBeacon){navigator.sendBeacon(endpoint,new Blob([body],{type:'application/json'}));return}}catch(error){}fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{})};
send(tool);let last=Date.now();
const pulse=()=>{if(document.visibilityState==='visible'&&Date.now()-last>45000){last=Date.now();send(null)}};
setInterval(pulse,60000);document.addEventListener('visibilitychange',pulse);
document.querySelectorAll('a[data-usage-tool]').forEach(link=>link.addEventListener('click',()=>send(link.dataset.usageTool)));
const nodes=document.querySelectorAll('[data-usage-count]'),active=document.querySelector('[data-active-users]');
async function refresh(){if(!nodes.length&&!active)return;try{const result=await fetch(endpoint,{cache:'no-store'});if(!result.ok)throw new Error('error');const data=await result.json();for(const node of nodes){const count=data.toolUsers?.[node.dataset.usageCount];node.textContent=Number.isInteger(count)?new Intl.NumberFormat('es-EC').format(count):'—'}if(active)active.textContent=Number.isInteger(data.active)?new Intl.NumberFormat('es-EC').format(data.active):'—'}catch(error){nodes.forEach(node=>node.textContent='—');if(active)active.textContent='—'}}
refresh();setInterval(()=>{if(document.visibilityState==='visible')refresh()},60000);
})();