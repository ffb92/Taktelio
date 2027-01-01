// Zahlungsstaende zu mehreren Beitraegen laden, in Bloecken zu 100 IDs, damit
// die PostgREST-URL auch bei vielen Beitraegen nicht zu lang wird.
import {cloudQuery} from './storage.mjs';

const CHUNK=100;

export async function chargesByFee(ctx,feeIds,{status='',select}){
 const ids=[...new Set((feeIds||[]).filter(Boolean))];
 if(!ids.length)return [];
 const parts=await Promise.all(
  Array.from({length:Math.ceil(ids.length/CHUNK)},(_,index)=>ids.slice(index*CHUNK,(index+1)*CHUNK))
   .map(chunk=>cloudQuery(ctx,'team_fee_charges?fee_id=in.('+chunk.join(',')+')'+(status?'&status=eq.'+status:'')+'&select='+select))
 );
 return parts.flat();
}
