import { localDemoAllowed, localReply, boundedJSON } from "../../../../../lib/demo/local.ts";
import { guestSessions, sessionId, GuestError } from "../../../../../lib/demo/sessions.ts";
import { discoveryInputs } from "../../../../../lib/demo/discovery-inputs.ts";
import { loadAnalysis } from "../../../../../lib/demo/persistent-analysis.ts";
export const runtime="nodejs";
export async function POST(request:Request) {
  if(!localDemoAllowed(request))return localReply({error:"Local demo access only."},403);
  try {
    const id=sessionId(request);guestSessions.read(id);
    const body=await boundedJSON(request,1024);
    if(!body||typeof body!=="object"||Object.keys(body).length)return localReply({error:"No dataset parameters are required."},400);
    if(process.env.VOC_HOSTED_APP==="true"){
      const state=guestSessions.read(id);
      if(state.hasNormalized&&state.result&&guestSessions.archive(id))return localReply({...state.result,available:true,outdated:false,status:"Your session analysis is ready"});
      return localReply({available:false,status:"Real-review aggregates are available. Run synthetic Discovery or upload your authorized CSV for live evidence analysis."});
    }
    const saved=await loadAnalysis();
    if(!saved)return localReply({available:false,status:"No saved analysis. Run Discovery or upload synthetic CSV data to begin."});
    const current=await discoveryInputs().catch(()=>null);
    const outdated=!current||current.key!==saved.key;
    const state=guestSessions.read(id);
    if(state.status==="processing" && state.result) return localReply({...state.result,available:true,outdated,status:"Analysis running; previous successful result displayed",reused:true});
    const restoredKey=saved.key+":"+saved.bundle.result.report.discovery.snapshot_id;
    let result=guestSessions.cachedPreload(id,restoredKey);
    if(!result){
      result=await guestSessions.run(id,async()=>saved.bundle,true,true);
      guestSessions.rememberPreload(id,restoredKey,result.report.revision!);
    }
    return localReply({...result,available:true,outdated,status:outdated?"Outdated · Run Discovery to update":"Saved analysis ready",reused:true});
  }catch(error){return localReply({error:error instanceof GuestError?error.message:"Saved analysis could not be restored. Run Discovery to create a new result."},error instanceof GuestError?error.status:422);}
}
