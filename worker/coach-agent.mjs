// Agent-Loop des Co-Trainers: ruft die Responses-API mit den Lesewerkzeugen,
// führt höchstens drei Werkzeugrunden aus, hält Deadline (60 s) und Kostengrenze
// ein und liest die Antwort als JSON oder reinen Text.
import {parseCoachAnswer} from '../shared/coach.mjs';
import {usageCost,maxCostMicroUsd} from './limits.mjs';

export const COACH_MAX_TOOL_ROUNDS=3;
export const COACH_DEADLINE_MS=60000;
export const COACH_MAX_OUTPUT_TOKENS=8000;
export const COACH_RESERVE_MICROUSD=100000;

const MAX_REQUEST_BYTES=100000;
const MIN_REMAINING_MS=1000;
const EXHAUSTED_NOTE='Werkzeugrunden erschöpft. Antworte jetzt mit dem, was du hast, ohne weitere Werkzeuge.';
const TOO_LARGE_REPLY='Die Anfrage war zu umfangreich für eine Antwort. Bitte die Frage kürzen.';
const EMPTY_REPLY='Dazu habe ich gerade keine Antwort.';
const BROKEN_REPLY='Die Antwort war unvollständig und wurde nicht übernommen. Bitte frage noch einmal, zum Beispiel mit einem kürzeren Plan.';
const TOOL_FAILED='Daten konnten nicht geladen werden.';

/** @param {any} value */
function isPlainObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value)}

/** @param {any} usage @param {any} next */
function sumUsage(usage,next){
 if(!usage)return next;
 return {
  cost_microusd:usage.cost_microusd+next.cost_microusd,
  input_tokens:usage.input_tokens+next.input_tokens,
  output_tokens:usage.output_tokens+next.output_tokens,
 };
}

// Modellargumente als Objekt; kaputtes oder fehlendes JSON ergibt {}.
/** @param {any} raw */
function toolArguments(raw){
 if(typeof raw!=='string'||!raw.trim())return {};
 try{
  const parsed=JSON.parse(raw);
  return isPlainObject(parsed)?parsed:{};
 }catch{return {}}
}

/**
 * @param {any} options
 * @returns {Promise<any>}
 */
export async function runCoachAgent(options){
 const {env,modelRule,instructions,messages,tools,runTool,now=()=>Date.now(),fetchImpl}=options;
 const callFetch=fetchImpl||((url,init)=>globalThis.fetch(url,init));
 const encoder=new TextEncoder();
 let input=[...messages];
 const deadline=now()+COACH_DEADLINE_MS;
 let usage=null;
 let toolRounds=0;
 let finalOnly=false;

 for(;;){
  if(deadline-now()<=MIN_REMAINING_MS)return {ok:true,timedOut:true,usage};
  const payload={
   model:env.AI_MODEL,
   service_tier:'default',
   store:false,
   max_output_tokens:COACH_MAX_OUTPUT_TOKENS,
   ...(modelRule?.reasoningEffort?{reasoning:{effort:modelRule.reasoningEffort}}:{}),
   instructions,
   input,
   ...(finalOnly?{}:{tools,tool_choice:'auto'}),
  };
  const bytes=encoder.encode(JSON.stringify(payload)).length;
  if(bytes>MAX_REQUEST_BYTES)return {ok:false,failure:'too_large',usage};
  if(usage&&usage.cost_microusd+maxCostMicroUsd(env.AI_MODEL,bytes,COACH_MAX_OUTPUT_TOKENS)>COACH_RESERVE_MICROUSD){
   return {ok:true,reply:TOO_LARGE_REPLY,proposal:null,followUps:[],usage};
  }
  let response;
  try{
   response=await callFetch('https://api.openai.com/v1/responses',{
    method:'POST',
    headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.OPENAI_API_KEY}`},
    body:JSON.stringify(payload),
    signal:AbortSignal.timeout(Math.max(1,deadline-now())),
   });
  }catch(error){
   if(error?.name==='TimeoutError'||error?.name==='AbortError')return {ok:true,timedOut:true,usage};
   return {ok:false,failure:'upstream',usage};
  }
  if(!response.ok)return {ok:false,failure:'upstream',usage};
  let data;
  try{data=await response.json()}catch{return {ok:false,failure:'upstream',usage}}
  const callUsage=usageCost(data?.usage,env.AI_MODEL);
  if(callUsage)usage=sumUsage(usage,callUsage);
  if(data?.status!=='completed')return {ok:false,failure:'incomplete',usage};
  const output=Array.isArray(data.output)?data.output:[];
  const calls=output.filter(item=>item?.type==='function_call');
  if(calls.length&&toolRounds<COACH_MAX_TOOL_ROUNDS){
   toolRounds++;
   input=[...input,...output];
   for(const call of calls){
    let result;
    try{result=await runTool(call.name,toolArguments(call.arguments));}
    catch{result={error:TOOL_FAILED}}
    if(!isPlainObject(result))result={error:TOOL_FAILED};
    let serialized;
    try{serialized=JSON.stringify(result)}catch{serialized=undefined}
    if(typeof serialized!=='string')serialized=JSON.stringify({error:TOOL_FAILED});
    input.push({type:'function_call_output',call_id:call.call_id,output:serialized});
   }
   // Nach der dritten Runde geht nur noch die Antwort ohne Werkzeuge hinaus.
   if(toolRounds===COACH_MAX_TOOL_ROUNDS){
    finalOnly=true;
    input=[...input,{role:'user',content:EXHAUSTED_NOTE}];
   }
   continue;
  }
  // Keine Werkzeuge im Ergebnis oder Runden erschöpft: Text lesen und beenden.
  const text=output
   .filter(item=>item?.type==='message')
   .flatMap(item=>Array.isArray(item.content)?item.content:[])
   .filter(part=>part?.type==='output_text')
   .map(part=>typeof part.text==='string'?part.text:'')
   .join('');
  const parsed=parseCoachAnswer(text);
  if(parsed.broken)return {ok:true,reply:BROKEN_REPLY,proposal:null,followUps:[],usage};
  if(!parsed.reply)return {ok:true,reply:EMPTY_REPLY,proposal:null,followUps:[],usage};
  return {ok:true,reply:parsed.reply,proposal:parsed.proposal,followUps:parsed.followUps??[],usage};
 }
}
