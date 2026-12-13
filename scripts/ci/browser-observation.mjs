// Shared CI observation and transport contracts. Never turn an exception into a PASS.
import {performance} from "node:perf_hooks";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const errorText=error=>String(error?.message??error).slice(0,4096);
export class CIObservationError extends Error {
 constructor(kind,label,evidence,cause){
  super((kind==="renderer-failure"?"Renderer failure verifying ":"Timeout verifying ")+label,{cause});
  this.name="CIObservationError";this.kind=kind;this.evidence=evidence;
 }
}
export function observationErrorKind(error){
 if(error?.kind==="transport")return "transport";
 if(error?.kind==="test-expression")return "test-expression";
 if(error?.kind==="renderer-failure")return "renderer-failure";
 // Page contexts can disappear during a real navigation. This is not an
 // application assertion and may be observed again before the deadline.
 return /Execution context was destroyed|Cannot find context with specified id|Cannot find default execution context/i.test(errorText(error))?"navigation-context":"observation-exception";
}
export async function observeUntil(read,label,{attempts=130,interval=140,deadlineMs=Infinity,pause=sleep,now=()=>performance.now(),onFailure=()=>{}}={}){
 if(!Number.isInteger(attempts)||attempts<1)throw new TypeError("Invalid observation budget");
 const started=now();let falseSamples=0,exceptions=0,lastError=null,lastKind=null,lastValue=null,observed=0;
 for(let i=0;i<attempts&&(i===0||now()-started<deadlineMs);i++){
  observed=i+1;
  try{
   lastValue=await read();
   if(lastValue)return lastValue;
   falseSamples++;
  }catch(error){
   exceptions++;lastError=error;lastKind=observationErrorKind(error);
   // Never continue after a broken transport or malformed expression.
   if(["transport","test-expression","renderer-failure"].includes(lastKind)){
    const evidence={label,attempts:i+1,falseSamples,exceptions,elapsedMs:Math.round(now()-started),lastError:errorText(error)};
    onFailure({...evidence,kind:lastKind});
    throw new CIObservationError(lastKind,label,evidence,error);
   }
  }
  if(i+1<attempts&&now()-started<deadlineMs)await pause(Math.min(interval,deadlineMs-(now()-started)));
 }
 const kind=exceptions>0&&falseSamples===0&&lastKind!=="navigation-context"?"test-observation-error":"condition-timeout";
 const evidence={label,attempts:observed,falseSamples,exceptions,elapsedMs:Math.round(now()-started),lastError:lastError?errorText(lastError):null,lastKind,lastValue:lastValue===undefined?null:lastValue};
 onFailure({...evidence,kind});
 throw new CIObservationError(kind,label,evidence,lastError);
}
// CDP commands have bounded lifetimes and all outstanding commands reject
// on transport failure. A closed browser cannot leave CI waiting indefinitely.
export function createCommandTransport(socket,{timeoutMs=120000}={}){
 let seq=0,closed=false;const pending=new Map();
 const finish=(id,error,value)=>{
  const item=pending.get(id);if(!item)return;
  pending.delete(id);clearTimeout(item.timer);error?item.reject(error):item.resolve(value);
 };
 const transportError=message=>Object.assign(new Error(message),{kind:"transport"});
 const failAll=reason=>{closed=true;for(const id of pending.keys())finish(id,transportError(reason));};
 socket.addEventListener("message",event=>{
  let response;try{response=JSON.parse(event.data);}catch{failAll("Malformed CDP message");return;}
  if(!response.id)return;
  finish(response.id,response.error?new Error(JSON.stringify(response.error)):null,response.result);
 });
 socket.addEventListener("close",()=>failAll("CDP connection closed"));
 socket.addEventListener("error",()=>failAll("CDP connection failed"));
 const command=(method,params={})=>new Promise((resolve,reject)=>{
  if(closed){reject(transportError("CDP connection unavailable"));return;}
  const id=++seq;
  const timer=setTimeout(()=>finish(id,transportError("CDP command timed out: "+method)),timeoutMs);
  pending.set(id,{resolve,reject,timer});
  try{socket.send(JSON.stringify({id,method,params}));}catch(error){finish(id,transportError(errorText(error)));}
 });
 return {command,close:()=>failAll("CDP transport disposed")};
}
export function pageEvaluationError(details){
 const error=new Error("Page script exception: "+JSON.stringify(details));
 // A syntax error in the injected predicate cannot resolve with more frames.
 if(details?.exception?.className==="SyntaxError")error.kind="test-expression";
 return error;
}

/** Distinguish device/compile startup from an outstanding real GPU fence.
 * Only measured submission progress earns the second budget. No synthetic
 * readiness, retry, optical fallback, or acceptance of an incomplete frame.
 */
export async function observeGPUReadiness(read,label,{attempts=130,completionAttempts=600,interval=140,pause,now,onFailure=()=>{}}={}){
 const options={interval,...(pause?{pause}:{}),...(now?{now}:{}),onFailure};
 const sample=async()=>{
  const state=await read();
  if(!state)return null;
  if(["failed","unavailable","fallback","error"].includes(state.status)||state.status==="ready"&&state.presentation&&state.presentation!==state.expected){
   throw Object.assign(Error("GPU terminal state: "+JSON.stringify(state)),{kind:"renderer-failure"});
  }
  return state;
 };
 const ready=s=>s?.status==="ready"&&s.presentation===s.expected;
 const submitted=s=>s?.status==="initializing"&&s.submitted===true&&s.frameCount>=1&&s.errorCount===0;
 const first=await observeUntil(async()=>{const s=await sample();return ready(s)||submitted(s)?s:false;},label,{...options,attempts});
 if(ready(first))return first;
 // Preserve the same renderer and actual first-frame fence. A software
 // renderer may require a separate bounded interval after submission.
 return observeUntil(async()=>{const s=await sample();return ready(s)?s:false;},label+" first-frame completion",{...options,attempts:completionAttempts});
}

/** Capture bounded network and script failure evidence; never print response
 * bodies, request headers, cookies, or query strings. */
export function browserDiagnostics(socket){
 const requests=new Map(),failures=[],exceptions=[];
 const trimURL=value=>{try{const url=new URL(value);return url.origin+url.pathname;}catch{return "";}}
 const push=(array,item)=>{array.push(item);if(array.length>30)array.shift();};
 socket.addEventListener("message",event=>{
  let m;try{m=JSON.parse(event.data);}catch{return;}
  const p=m.params||{};
  if(m.method==="Network.requestWillBeSent"){
   requests.set(p.requestId,{url:trimURL(p.request?.url),type:p.type});
   if(requests.size>4096)requests.delete(requests.keys().next().value);
  }else if(m.method==="Network.responseReceived"&&p.response?.status>=400){
   push(failures,{...requests.get(p.requestId),url:trimURL(p.response.url),status:p.response.status,type:p.type});
  }else if(m.method==="Network.loadingFailed"&&!p.canceled){
   push(failures,{...requests.get(p.requestId),error:String(p.errorText||"").slice(0,120),type:p.type});
  }else if(m.method==="Runtime.exceptionThrown"){
   const e=p.exceptionDetails||{};push(exceptions,{url:trimURL(e.url),line:e.lineNumber,column:e.columnNumber,type:e.exception?.className||e.text});
  }
 });
 return {snapshot:()=>({failures:[...failures],exceptions:[...exceptions]}),reset:()=>{requests.clear();failures.length=0;exceptions.length=0;}};
}
