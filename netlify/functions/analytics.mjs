import { getStore } from "@netlify/blobs";

const TOOLS = ["bingo", "compress", "pdf", "notas-ug", "womens-period", "qr", "favicon", "cartas-fin-de-ano"];
const response = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: {"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
});
const validId = (value) => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
const listKeys = async (store, prefix) => {
  const { blobs } = await store.list({ prefix });
  return blobs.map((entry) => entry.key);
};
export default async function handler(request) {
  if (request.method !== "GET" && request.method !== "POST") return response({error:"Método no permitido"},405);
  try {
    const store = getStore({name:"herramientas-analytics", consistency:"strong"});
    if (request.method === "POST") {
      if ((Number(request.headers.get("content-length")) || 0) > 2048) return response({error:"Solicitud demasiado grande"},413);
      const body = await request.json();
      if (!validId(body.id)) return response({error:"ID inválido"},400);
      const now = Date.now();
      await store.set("presence/" + body.id, String(now));
      if (body.tool !== undefined) {
        if (!TOOLS.includes(body.tool)) return response({error:"Herramienta inválida"},400);
        await store.set("used/" + body.tool + "/" + body.id, String(now), { onlyIfNew: true });
      }
      return response({ok:true});
    }
    const activeOnly = new URL(request.url).searchParams.get("scope") === "active";
    const presence = await listKeys(store,"presence/");
    // Evitar afirmar cifras parciales si el número de visitantes supera el límite de lectura.
    let active = null;
    if (presence.length <= 2000) {
      let count=0;
      for (let i=0; i<presence.length; i+=40) {
        const values=await Promise.all(presence.slice(i,i+40).map(key=>store.get(key)));
        count+=values.filter(value=>value && Number(value)>=Date.now()-10000).length;
      }
      active=count;
    }
    if (activeOnly) return response({active});
    const totals = await Promise.all(TOOLS.map(tool=>listKeys(store,"used/"+tool+"/")));
    return response({toolUsers:Object.fromEntries(TOOLS.map((tool,i)=>[tool,totals[i].length])),active,windowSeconds:10});
  } catch (error) {
    console.error("Analytics unavailable",error);
    return response({error:"Estadísticas no disponibles temporalmente"},503);
  }
}
