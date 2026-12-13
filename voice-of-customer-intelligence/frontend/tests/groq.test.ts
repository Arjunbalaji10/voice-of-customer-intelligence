import { test } from "node:test";
import assert from "node:assert/strict";
import { createGroqProvider, DEFAULT_GROQ_MODEL } from "../src/lib/server/groq.ts";

const secret="private-unit-test-key";
const env={GROQ_API_KEY:secret};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json"}});
test("unconfigured/invalid configuration and invalid prompts never request the network",async()=>{
  const blocked:typeof fetch=async()=>{throw new Error("Network must not be used");};
  assert.equal((await createGroqProvider({},blocked).complete("OK")).ok,false);
  for(const config of [{GROQ_API_KEY:"bad key"},{...env,GROQ_MODEL:secret}])assert.equal((await createGroqProvider(config,blocked).complete("OK")).ok,false);
  assert.equal((await createGroqProvider(env,blocked).complete("x".repeat(8001))).ok,false);
});
test("official SDK honors configured model, bounds output and returns measured usage",async()=>{
  let requests=0;
  const mock:typeof fetch=async(url,options)=>{
    requests++;
    assert.ok(String(url).startsWith("https://api.groq.com/"));
    assert.equal(new Headers(options?.headers).get("authorization"),`Bearer ${secret}`);
    const body=JSON.parse(String(options?.body));
    assert.equal(body.model,"configured-model");assert.equal(body.max_completion_tokens,256);
    return json({model:body.model,choices:[{message:{content:"OK"}}],usage:{prompt_tokens:4,completion_tokens:1,total_tokens:5}});
  };
  const result=await createGroqProvider({...env,GROQ_MODEL:"configured-model"},mock).complete("Reply OK");
  assert.equal(result.ok,true);if(!result.ok)return;
  assert.equal(result.model,"configured-model");assert.equal(result.usage?.totalTokens,5);
  assert.ok(result.latencyMs>=0);assert.equal(requests,1);
});
test("provider errors are sanitized and never retried",async()=>{
  for(const [status,code] of [[401,"invalid_key"],[403,"invalid_key"],[429,"rate_limited"],[404,"model_unavailable"],[503,"provider_error"]] as const){
    let requests=0;
    const result=await createGroqProvider(env,async()=>{requests++;return json({error:{message:secret}},status);}).complete("OK");
    assert.equal(result.ok,false);if(result.ok)continue;
    assert.equal(result.code,code);assert.equal(requests,1);assert.ok(!JSON.stringify(result).includes(secret));
  }
  const network=await createGroqProvider(env,async()=>{throw new Error(secret);}).complete("OK");
  assert.equal(network.ok,false);if(!network.ok)assert.equal(network.code,"network_error");
  assert.ok(!JSON.stringify(network).includes(secret));
  const retired=await createGroqProvider(env,async()=>json({error:{code:"model_decommissioned",message:secret}},400)).complete("OK");
  assert.equal(retired.ok,false);if(!retired.ok)assert.equal(retired.code,"model_unavailable");
});
test("connectivity check lists models then sends exactly one fixed non-sensitive prompt",async()=>{
  const paths:string[]=[];
  const result=await createGroqProvider(env,async(url,options)=>{
    paths.push(String(url));
    if(String(url).endsWith("/models"))return json({data:[{id:DEFAULT_GROQ_MODEL}]});
    const body=JSON.parse(String(options?.body));
    assert.deepEqual(body.messages,[{role:"user",content:"Reply with exactly OK."}]);
    return json({model:DEFAULT_GROQ_MODEL,choices:[{message:{content:"OK"}}]});
  }).checkConnectivity();
  assert.equal(result.ok,true);assert.equal(paths.length,2);
  const missing=await createGroqProvider(env,async()=>json({data:[]})).checkConnectivity();
  assert.equal(missing.ok,false);if(!missing.ok)assert.equal(missing.code,"model_unavailable");
});
test("cancellation and actual ten-second deadline use mocked transport only",{timeout:15000},async()=>{
  const blocked:typeof fetch=async(_url,options)=>new Promise((_resolve,reject)=>{
    const signal=options?.signal;
    if(signal?.aborted){reject(new DOMException("Aborted","AbortError"));return;}
    signal?.addEventListener("abort",()=>reject(new DOMException("Aborted","AbortError")),{once:true});
  });
  const cancelled=await createGroqProvider(env,blocked).complete("OK",AbortSignal.abort());
  assert.equal(cancelled.ok,false);if(!cancelled.ok)assert.equal(cancelled.code,"cancelled");
  const timed=await createGroqProvider(env,blocked).complete("OK");
  assert.equal(timed.ok,false);if(!timed.ok)assert.equal(timed.code,"timeout");
  assert.ok(timed.latencyMs<13000);
});
