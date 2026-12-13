// Explicit live verification only. Never runs discovery or prints customer text.
import { POST as restore } from "../src/app/api/demo/discovery/saved/route.ts";
import { POST as ask } from "../src/app/api/demo/questions/route.ts";
import { guestSessions } from "../src/lib/demo/sessions.ts";
import path from "node:path";
process.env.VOC_LOCAL_DEMO="true";
process.env.VOC_LOOPBACK_TOKEN="rag-local-check";
process.env.VOC_GROQ_EXTERNAL_ENABLED="true";
process.env.VOC_PYTHON_PATH ||= path.resolve("../.venv/Scripts/python.exe");
let outgoing=0;
const transport=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
  if(!String(url).startsWith("https://api.groq.com/") || ++outgoing>3)throw new Error("Live verification request budget reached");
  return transport(url,options);
};
const id=guestSessions.create();
const request=body=>new Request("http://localhost:3000/api/demo/questions",{method:"POST",headers:{host:"localhost:3000",origin:"http://localhost:3000","x-voc-loopback":"rag-local-check",cookie:`voc_guest=${id}`,"Content-Type":"application/json"},body:JSON.stringify(body)});
try {
  const saved=await (await restore(request({}))).json();
  if(!saved.available)throw new Error("Saved analysis unavailable");
  const questions=process.env.VOC_RAG_CHECK_ONE==="true" ? ["What do customers report about refunds?"] : ["What do customers report about refunds?","What about positive experiences?","What is the capital of France?"];
  for(const [index,question] of questions.entries()){
    const start=performance.now();
    const response=await ask(request({question,revision:saved.report.revision}));
    const result=await response.json();
    console.log(JSON.stringify({live_research:index+1,http_status:response.status,status:result.status,...result.generation,endpointMs:performance.now()-start}));
  }
  console.log(JSON.stringify({external_requests:outgoing}));
}finally{guestSessions.reset(id);}
