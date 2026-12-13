// Node-only import also prevents this module from entering a browser bundle.
import { performance } from "node:perf_hooks";
import Groq from "groq-sdk";

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
export const GROQ_TIMEOUT_MS = 10000;
const messages = {
  unconfigured:"Groq is not configured. Local Ask AI remains available.",
  configuration_invalid:"Groq configuration is invalid.",
  invalid_key:"Groq credentials were rejected.",
  rate_limited:"Groq is rate limited. Try again later.",
  model_unavailable:"The configured Groq model is unavailable.",
  timeout:"Groq did not respond within the time limit.",
  cancelled:"Groq request was cancelled.",
  network_error:"Groq could not be reached.",
  provider_error:"Groq is temporarily unavailable.",
  invalid_response:"Groq returned no usable response.",
  invalid_prompt:"Supply a prompt between 1 and 8000 characters.",
} as const;
type Code = keyof typeof messages;

/** Isolated provider foundation. No customer evidence is loaded or sent here. */
export function createGroqProvider(env:Record<string,string|undefined> = process.env, transport:typeof fetch = fetch) {
  async function request(prompt:string, signal?:AbortSignal, checkModel=false, structured?:{system:string;schema:Record<string,unknown>}) {
    if(typeof window!=="undefined") throw new Error("Groq is server-side only.");
    const start=performance.now();
    const fail=(code:Code)=>({ok:false as const,code,message:messages[code],latencyMs:performance.now()-start});
    const apiKey=env.GROQ_API_KEY?.trim();
    if(!apiKey)return fail("unconfigured");
    const model=env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    if(apiKey.length>256 || /\s/.test(apiKey) || model===apiKey || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/.test(model))return fail("configuration_invalid");
    if(typeof prompt!=="string" || !prompt.trim() || prompt.length>(structured ? 12000 : 8000) || (structured?.system.length || 0)>4000)return fail("invalid_prompt");
    const deadline=AbortSignal.timeout(GROQ_TIMEOUT_MS);
    const bounded=signal ? AbortSignal.any([signal,deadline]) : deadline;
    try{
      const client=new Groq({apiKey,baseURL:"https://api.groq.com",timeout:GROQ_TIMEOUT_MS,maxRetries:0,fetch:transport,logLevel:"off"});
      if(checkModel){
        const available=await client.models.list({signal:bounded});
        if(!available.data.some(item=>item.id===model))return fail("model_unavailable");
      }
      const completionStart=performance.now();
      const response=await client.chat.completions.create({model,messages:[...(structured ? [{role:"system" as const,content:structured.system}] : []),{role:"user",content:prompt}],
        ...(structured ? {response_format:{type:"json_schema" as const,json_schema:{name:"customer_research",strict:true,schema:structured.schema}}} : {}),
        max_completion_tokens:structured ? 1536 : 256,temperature:0,...(model.startsWith("openai/gpt-oss-") ? {reasoning_effort:"low" as const} : {})},{signal:bounded});
      const text=response.choices[0]?.message.content;
      if(!text?.trim())return fail("invalid_response");
      return {ok:true as const,text,model:response.model,latencyMs:performance.now()-completionStart,
        usage:response.usage ? {inputTokens:response.usage.prompt_tokens,outputTokens:response.usage.completion_tokens,totalTokens:response.usage.total_tokens} : null};
    }catch(error){
      // Never return/log provider error bodies, headers, request options or credentials.
      if(signal?.aborted)return fail("cancelled");
      if(deadline.aborted || error instanceof Groq.APIConnectionTimeoutError)return fail("timeout");
      if(error instanceof Groq.APIError){
        const detail=error.error as {code?:unknown;error?:{code?:unknown}} | undefined;
        const code=detail?.code || detail?.error?.code;
        if(error.status===401 || error.status===403)return fail("invalid_key");
        if(error.status===429)return fail("rate_limited");
        if(error.status===404 || code==="model_not_found" || code==="model_decommissioned")return fail("model_unavailable");
      }
      return fail(error instanceof Groq.APIConnectionError ? "network_error" : "provider_error");
    }
  }
  return {structured:(system:string,payload:string,schema:Record<string,unknown>,signal?:AbortSignal)=>request(payload,signal,false,{system,schema}),
    complete:(prompt:string,signal?:AbortSignal)=>request(prompt,signal),
    checkConnectivity:()=>request("Reply with exactly OK.",undefined,true)};
}
