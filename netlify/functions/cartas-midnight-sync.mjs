import {getStore} from '@netlify/blobs';
import {database,reconcile} from '../lib/midnight-db.mjs';
export const config={schedule:'*/15 * * * *'};
export default async function(){
 const db=database();if(!db)return;
 try{
  const result=await reconcile(getStore({name:'cartas-fin-de-ano-v1',consistency:'strong'}),db);
  console.log('Midnight database migration',JSON.stringify(result));
 }catch(e){console.error('Midnight database migration will retry',e?.name)}
}
