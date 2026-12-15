import { localDemoAllowed, localReply, boundedJSON } from "../../../../../lib/demo/local.ts";
import { guestSessions, sessionId, GuestError } from "../../../../../lib/demo/sessions.ts";

import { loadAnalysis } from "../../../../../lib/demo/persistent-analysis.ts";
export const runtime="nodejs";
export async function POST(request:Request) {
  if(!localDemoAllowed(request))return localReply({error:"Local demo access only."},403);
  try {
    const id=sessionId(request);guestSessions.read(id);
    const body=await boundedJSON(request,1024);
    if(!body||typeof body!=="object"||Object.keys(body).length)return localReply({error:"No dataset parameters are required."},400);
    const stateBefore=guestSessions.read(id);
    if(stateBefore.hasNormalized&&stateBefore.result&&guestSessions.archive(id)&&!request.headers.has('x-voc-restore-baseline'))return localReply({...stateBefore.result,available:true,outdated:false,status:"Session analysis restored"});
    const saved=await loadAnalysis();
    if(!saved)return localReply({available:false,status:"No saved analysis"});
    const outdated=false;
    const state=guestSessions.read(id);
    if(state.status==="processing" && state.result) return localReply({...state.result,available:true,outdated,status:"Analysis running; previous successful result displayed",reused:true});
    const restoredKey=saved.key+":"+saved.bundle.result.report.discovery.snapshot_id;
    let result=guestSessions.cachedPreload(id,restoredKey);
    if(!result){
      result=await guestSessions.run(id,async()=>saved.bundle,true,true,true);
      guestSessions.rememberPreload(id,restoredKey,result.report.revision!);
    }
    return localReply({...result,available:true,outdated,status:outdated?"Outdated · Run Discovery to update":"Previously analyzed results loaded",reused:true});
  }catch(error){return localReply({error:error instanceof GuestError?error.message:"Saved analysis could not be restored. Run Discovery to create a new result."},error instanceof GuestError?error.status:422);}
}
