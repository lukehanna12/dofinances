import test from "node:test";
import assert from "node:assert/strict";
import {observeUntil,createCommandTransport,pageEvaluationError,observeGPUReadiness} from "../scripts/ci/browser-observation.mjs";
import {classifyFailure,shouldRetry,runTasks} from "../scripts/ci/runner.mjs";

test("observation records transient failures, waits for a real predicate, never guesses readiness",async()=>{
 let count=0,pauses=0;
 const result=await observeUntil(async()=>{
  if(++count===1)throw Error("Execution context was destroyed");
  return count===3?{frame:42}:false;
 },"new frame",{attempts:4,pause:async()=>{pauses++;}});
 assert.deepEqual(result,{frame:42});assert.equal(pauses,2);assert.equal(count,3);
});
test("exhausted observations retain cause, counts and actual budget",async()=>{
 const evidence=[];let now=0;
 await assert.rejects(observeUntil(async()=>{throw Error("Cannot read properties of null");},"mount",{
  attempts:3,interval:10,pause:async ms=>{now+=ms;},now:()=>now,onFailure:e=>evidence.push(e)
 }),error=>error.kind==="test-observation-error"&&error.cause.message.includes("null"));
 assert.deepEqual(evidence.map(e=>[e.kind,e.attempts,e.exceptions,e.falseSamples,e.elapsedMs]),[["test-observation-error",3,3,0,20]]);
 await assert.rejects(observeUntil(()=>false,"actual invariant",{attempts:2,pause:async()=>{}}),e=>e.kind==="condition-timeout");
});
test("malformed expressions and broken transports fail immediately, not as application timeouts",async()=>{
 for(const error of [pageEvaluationError({exception:{className:"SyntaxError"}}),Object.assign(Error("lost"),{kind:"transport"})]){
  let calls=0;
  await assert.rejects(observeUntil(()=>{calls++;throw error;},"ready",{attempts:20,pause:async()=>{}}),e=>e.kind===error.kind);
  assert.equal(calls,1);
 }
});
class FakeSocket extends EventTarget{
 sent=[];
 send(message){this.sent.push(JSON.parse(message));}
 reply(i,result){this.dispatchEvent(new MessageEvent("message",{data:JSON.stringify({id:this.sent[i].id,result})}));}
}
test("CDP resolves out of order by id, rejects all outstanding commands on disconnect",async()=>{
 const socket=new FakeSocket(),client=createCommandTransport(socket,{timeoutMs:1000});
 const a=client.command("A"),b=client.command("B");socket.reply(1,{b:2});socket.reply(0,{a:1});
 assert.deepEqual(await Promise.all([a,b]),[{a:1},{b:2}]);
 const c=client.command("C"),d=client.command("D");
 const checks=Promise.all([assert.rejects(c,e=>e.kind==="transport"),assert.rejects(d,e=>e.kind==="transport")]);
 socket.dispatchEvent(new Event("close"));await checks;
 await assert.rejects(client.command("E"),e=>e.kind==="transport");
});
test("CDP request deadline is fail-closed",async()=>{
 const client=createCommandTransport(new FakeSocket(),{timeoutMs:5});
 await assert.rejects(client.command("Never"),e=>e.kind==="transport"&&e.message.includes("Never"));
 client.close();
});
test("functional failures cannot be masked by ambiguous startup signatures or default retry policy",()=>{
 const startup="AssertionError [ERR_ASSERTION]: Chrome DevTools unavailable";
 const mixed=startup+"\nAssertionError [ERR_ASSERTION]: wrong geometry";
 assert.equal(classifyFailure({status:1,stderr:mixed}),"assertion-failure");
 assert.equal(shouldRetry({retry:"chrome-startup"},{status:1,stderr:mixed}),false);
 assert.equal(shouldRetry({},{status:1,stderr:startup}),false);
 assert.equal(shouldRetry({retry:"gpu-startup"},{status:1,stderr:'CI_OBSERVATION {"kind":"test-observation-error","label":"Detail artwork GPU /themes"}'}),false);
 assert.equal(shouldRetry({retry:"gpu-startup"},{status:1,stderr:'CI_OBSERVATION {"kind":"condition-timeout","label":"Detail artwork GPU /themes"}'}),true);
 assert.equal(classifyFailure({status:1,stderr:'CI_OBSERVATION {"kind":"transport","label":"Ready"}'}),"browser-transport");
});
test("every attempt has a receipt and recovered infrastructure is visible",async()=>{
 let n=0;
 const [receipt]=await runTasks([{id:"probe",attempts:2,retry:"chrome-startup"}],{
  run:async()=>++n===1?{status:1,stderr:"AssertionError [ERR_ASSERTION]: Chrome DevTools unavailable"}:{status:0},
  sleep:async()=>{},log:()=>{},warn:()=>{},error:()=>{}
 });
 assert.equal(receipt.status,0);
 assert.deepEqual(receipt.history.map(a=>[a.attempt,a.status,a.kind]),[[1,1,"chrome-startup"],[2,0,"pass"]]);
});

test("GPU startup earns a second bounded budget only after a real frame submission",async()=>{
 const initializing={status:"initializing",expected:"offscreen-ci",frameCount:1,submitted:true,errorCount:0};
 const ready={...initializing,status:"ready",presentation:"offscreen-ci"};
 let count=0;
 const actual=await observeGPUReadiness(()=>++count<5?initializing:ready,"GPU",{attempts:2,completionAttempts:5,pause:async()=>{}});
 assert.deepEqual(actual,ready);assert.equal(count,5);
 count=0;
 await assert.rejects(observeGPUReadiness(()=>{count++;return {...initializing,submitted:false};},"GPU",{attempts:2,completionAttempts:5,pause:async()=>{}}),e=>e.kind==="condition-timeout");
 assert.equal(count,2);
 await assert.rejects(observeGPUReadiness(()=>initializing,"GPU",{attempts:2,completionAttempts:2,pause:async()=>{}}),e=>e.kind==="condition-timeout"&&e.message.includes("first-frame completion"));
});
test("terminal GPU states and wrong presentation fail immediately, without retry",async()=>{
 for(const state of [{status:"unavailable"},{status:"ready",presentation:"fallback",expected:"offscreen-ci"}]){
  let calls=0;
  await assert.rejects(observeGPUReadiness(()=>{calls++;return state;},"GPU",{attempts:20,pause:async()=>{}}),e=>e.kind==="renderer-failure");
  assert.equal(calls,1);
 }
 assert.equal(shouldRetry({retry:"gpu-startup"},{status:1,stderr:'CI_OBSERVATION {"kind":"renderer-failure","label":"Detail artwork GPU /themes"}'}),false);
});
