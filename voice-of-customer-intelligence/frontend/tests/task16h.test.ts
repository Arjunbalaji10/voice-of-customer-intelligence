import {test} from "node:test";
import assert from "node:assert/strict";
import {researchRequest,researchError} from "../src/lib/demo/research-client.ts";

test("a stalled retrieval terminates at its deadline without retries",async()=>{
 let searches=0;
 const fetcher:typeof fetch=async(url,init)=>{
  if(String(url).endsWith("/session"))return Response.json({hasNormalized:true});
  searches++;
  return new Promise((_resolve,reject)=>{const signal=init!.signal!;if(signal.aborted)reject(signal.reason);else signal.addEventListener("abort",()=>reject(signal.reason),{once:true});});
 };
 // Keep node alive while testing AbortSignal.timeout's unreferenced timer.
 const keepAlive=setInterval(()=>{},1000);
 try{await assert.rejects(researchRequest({query:"refund"},{fetcher,timeoutMs:25}),e=>researchError(e).includes("Loading has stopped"));assert.equal(searches,1);}finally{clearInterval(keepAlive);}
});

test("explicit cancellation stops a pending research request without replay",async()=>{
 const controller=new AbortController();let searches=0;
 const fetcher:typeof fetch=async(url,init)=>{
  if(String(url).endsWith("/session"))return Response.json({hasNormalized:true});
  searches++;controller.abort();throw init!.signal!.reason;
 };
 await assert.rejects(researchRequest({query:"refund"},{fetcher,signal:controller.signal}),{name:"AbortError"});assert.equal(searches,1);
});
