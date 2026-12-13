import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { localDemoAllowed, localReply, boundedJSON } from "../../../../lib/demo/local.ts";
import { guestSessions, sessionId, GuestError, EXPANDED_BYTES } from "../../../../lib/demo/sessions.ts";
import { executeGuest, withGuestDirectory } from "../../../../lib/demo/resources.ts";
import { isReport, isDashboard } from "../../../../lib/demo/report.ts";
import { discoveryInputs } from "../../../../lib/demo/discovery-inputs.ts";
import { saveAnalysis } from "../../../../lib/demo/persistent-analysis.ts";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." },403);
  try {
    const id = sessionId(request);
    guestSessions.read(id);
    const body = await boundedJSON(request, 1024);
    if (!body || typeof body !== "object" || Object.keys(body).length) return localReply({ error:"No dataset parameters are required." },400);
    const {root,key}=await discoveryInputs();
    const result=await guestSessions.run(id,signal=>withGuestDirectory(async work=>{
      const run=guestSessions.progress(id);
      if(run) guestSessions.event(id,run.runId,{stage:"upload",status:"completed",processed:null,total:null});
      const locked=await discoveryInputs();
      if(locked.key!==key) throw new GuestError("Source files changed. Run Discovery again.",409);
      await executeGuest(process.env.VOC_PYTHON_PATH || "python",["-m","engine.ingestion.local_discovery",root,work],
        path.resolve(process.cwd(),".."),path.join(work,"output.json"),guestSessions.limits.timeout,signal,
        event=>{const run=guestSessions.progress(id);if(run)guestSessions.event(id,run.runId,event);});
      const value=JSON.parse(await readFile(path.join(work,"output.json"),"utf8"));
      if(value.error) throw new GuestError(value.error,422);
      const archive=await readFile(path.join(work,"details.gz"));
      const full=JSON.parse(gunzipSync(archive,{maxOutputLength:EXPANDED_BYTES}).toString("utf8"));
      if(!isDashboard(value.report)||!isReport(full.report))throw new GuestError("Discovery evidence failed validation.",422);
      if((await discoveryInputs()).key!==key)throw new GuestError("Sources changed during analysis. Run Discovery again.",409);
      if(run) guestSessions.event(id,run.runId,{stage:"validation",status:"completed",processed:null,total:null});
      const bundle={normalized:await readFile(path.join(work,"normalized.csv")),archive,result:value};
      if(process.env.VOC_HOSTED_APP!=="true")await saveAnalysis(bundle,key,signal);
      return bundle;
    }),true,true);
    const value=result as {report:{revision:string;discovery:{snapshot_id:string}}};
    guestSessions.rememberPreload(id,key+":"+value.report.discovery.snapshot_id,value.report.revision);
    return localReply(result);
  }catch(error){
    return localReply({error:error instanceof GuestError?error.message:"Discovery could not complete. The previous successful result is retained."},error instanceof GuestError?error.status:422);
  }
}
