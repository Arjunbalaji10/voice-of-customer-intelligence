// Manual opt-in check: one model listing and one short, non-sensitive completion.
import { createGroqProvider } from "../src/lib/server/groq.ts";
const result=await createGroqProvider().checkConnectivity();
if(result.ok) {
  const {model,latencyMs,usage}=result;
  console.log(JSON.stringify({connected:true,model,latencyMs,usage}));
} else console.log(JSON.stringify({connected:false,code:result.code,message:result.message,latencyMs:result.latencyMs}));
process.exitCode=result.ok ? 0 : 1;
