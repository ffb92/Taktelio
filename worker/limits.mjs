import {cloudContext,cloudQuery} from './storage.mjs';
export const LIMIT_MESSAGES={quota:'Das monatliche KI-Kontingent deines Vereins ist aufgebraucht.',budget:'Das KI-Budget der Pilotphase ist ausgeschöpft. Gespeicherte Inhalte bleiben verfügbar.',rate:'Bitte kurz warten. Maximal drei KI-Starts pro Minute sind möglich.',running:'Für dich läuft bereits eine Generierung. Bitte warte kurz.',disabled:'KI ist für diesen Verein derzeit deaktiviert.',unavailable:'Die KI-Budgetprüfung ist gerade nicht verfügbar. Es wurde keine neue KI-Anfrage gestartet.',conflict:'Diese Anfragekennung gehört zu einer anderen Anfrage.',already_finished:'Diese Anfrage wurde bereits beendet. Bei einem unklaren Ausgang wird sie nicht erneut ausgeführt.',forbidden:'Kein Zugriff auf diesen Verein.',invalid:'Ungültige KI-Anfrage.'};
export async function limitGate(request,env,action,id=null,fingerprint=null,details={}){
 if(!env.AI_LIMIT_SECRET)throw Error(LIMIT_MESSAGES.unavailable);
 const ctx=await cloudContext(request);
 return cloudQuery(ctx,'rpc/ai_gate','POST',{action,wid:ctx.workspaceId,rid:id,fingerprint,gate_secret:env.AI_LIMIT_SECRET,details});
}
// Freigegebene Modelle mit Kostenregel. Preise in Zehntel-Mikro-USD pro Token
// (entspricht USD pro Million Tokens mal 10), damit die Abrechnung ganzzahlig bleibt.
// Cached input wird vorsichtig zum vollen Input-Preis gebucht.
// gpt-4.1-mini steht nur als Rückfallweg bis zur OpenAI-Abschaltung am 14.01.2027 drin.
export const AI_MODELS={
 'gpt-6-luna':{inputTenthsMicroUsd:1,outputTenthsMicroUsd:5,reasoningEffort:'low'},
 'gpt-4.1-mini':{inputTenthsMicroUsd:4,outputTenthsMicroUsd:16,reasoningEffort:null},
};
export function aiModelRule(model){return Object.hasOwn(AI_MODELS,model)?AI_MODELS[model]:null}
// Obere Kostengrenze für die Retry-Prüfung; UTF-8-Bytes gelten vorsichtig als Token-Obergrenze.
export function maxCostMicroUsd(model,inputTokens,outputTokens){
 const rule=aiModelRule(model);
 return rule?Math.ceil((inputTokens*rule.inputTenthsMicroUsd+outputTokens*rule.outputTenthsMicroUsd)/10):Infinity;
}
export function usageCost(usage,model){
 const rule=aiModelRule(model);
 if(!rule||!Number.isSafeInteger(usage?.input_tokens)||!Number.isSafeInteger(usage?.output_tokens)||usage.input_tokens<0||usage.output_tokens<0)return null;
 return {cost_microusd:Math.ceil((usage.input_tokens*rule.inputTenthsMicroUsd+usage.output_tokens*rule.outputTenthsMicroUsd)/10),input_tokens:usage.input_tokens,output_tokens:usage.output_tokens};
}
export async function requestFingerprint(body){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))))).map(n=>n.toString(16).padStart(2,'0')).join('');}
export async function aiStatus(request,env){
 if(!env.OPENAI_API_KEY||!env.AI_MODEL)return {ready:false,message:'KI-Zugang noch nicht eingerichtet.'};
 if(!aiModelRule(env.AI_MODEL))return {ready:false,message:'Für dieses Modell ist noch keine Kostenregel freigegeben.'};
 try{const quota=await limitGate(request,env,'status');if(quota.code!=='ok')return {ready:false,message:LIMIT_MESSAGES[quota.code]||LIMIT_MESSAGES.unavailable};
 const reset=new Date(quota.reset_at).toLocaleDateString('de-DE',{timeZone:'UTC'});
 return {ready:quota.available,quota,message:`${quota.used} von ${quota.limit} KI-Generierungen verwendet${quota.reserved?' · '+quota.reserved+' in Bearbeitung':''}. Neues Kontingent ab ${reset}.`+(quota.reason?' '+LIMIT_MESSAGES[quota.reason]:'')};
 }catch{return {ready:false,message:LIMIT_MESSAGES.unavailable};}
}
