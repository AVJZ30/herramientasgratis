(()=>{'use strict';
const endpoint='/.netlify/functions/analytics';
const key='avj-tools-visitor-v1';
let visitor;
try { visitor=localStorage.getItem(key); if(!/^[a-f0-9-]{36}$/i.test(visitor||'')){visitor=crypto.randomUUID();localStorage.setItem(key,visitor)} }catch(error){visitor=crypto.randomUUID()}
const tool=document.documentElement.dataset.tool||null;
const nodes=document.querySelectorAll('[data-usage-count]'),active=document.querySelector('[data-active-users]');
const groups=[...nodes].map(n=>n.closest('.usage-stats')).concat(active?[active.closest('.active-users')]:[]).filter(Boolean);
for(const group of groups)group.style.visibility='hidden';
const fmt=new Intl.NumberFormat('es-EC');
const send=async(name,leave=false)=>{const body=JSON.stringify({id:visitor,...(name?{tool:name}:{}),...(leave?{leave:true}:{})});return fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true})};
let busy=false,lastTotals=0,lastPulse=0,registered=false;
async function tick(){if(busy||document.visibilityState!=='visible')return;busy=true;try{
const now=Date.now();
if(!registered||now-lastPulse>=2000){const r=await send(registered?null:tool);if(!r.ok)throw Error('presence');registered=true;lastPulse=Date.now()}
if(!nodes.length&&!active)return;
const totals=nodes.length>0&&now-lastTotals>=2000;
const r=await fetch(endpoint+(totals?'':'?scope=active'),{cache:'no-store'});if(!r.ok)throw Error('stats');const data=await r.json();
if(totals){for(const n of nodes){const count=data.toolUsers?.[n.dataset.usageCount];if(Number.isInteger(count)){n.textContent=fmt.format(count);n.closest('.usage-stats').style.visibility='visible'}}lastTotals=now}
if(active&&Number.isInteger(data.active)){active.textContent=fmt.format(data.active);active.closest('.active-users').style.visibility='visible'}
}catch(e){/* retain last verified values */}finally{busy=false}}
document.querySelectorAll('a[data-usage-tool]').forEach(link=>link.addEventListener('click',()=>{send(link.dataset.usageTool).catch(()=>{})}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){lastPulse=0;lastTotals=0;tick()}});
tick();setInterval(tick,1000);
})();