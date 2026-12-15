import {realOnlyMode} from "../../lib/demo/real-only";
import {studyPresentation} from "../../lib/demo/study-presentation";
import type {AnalysisBundle} from "../../lib/demo/persistent-analysis";
import {guestSessions,sessionId} from "../../lib/demo/sessions";
import { headers } from "next/headers";
import { loadAnalysis } from "../../lib/demo/persistent-analysis";
import {sourceTransparency} from "../../lib/demo/source-transparency";
import Dashboard from "./dashboard";
import {loadResearchView,loadHistoricalEvaluation} from "../../lib/demo/research-view";
import {loadDescriptive} from "../../lib/demo/descriptive-server";
import {groupedResearch} from "../../lib/demo/grouped-research";

export const dynamic = "force-dynamic";
export default async function Page() {
  const host=(await headers()).get("host");
  if(host!==new URL(process.env.VOC_APP_ORIGIN||"http://127.0.0.1:3000").host && host!=="localhost:3000") return <main>Local demonstration only.</main>;
  let data:AnalysisBundle['result']|undefined;
  let bundle:AnalysisBundle|undefined;
  let currentId:string|undefined;
  const requestHeaders=await headers();
  try{
    const id=sessionId(new Request(process.env.VOC_APP_ORIGIN||'http://127.0.0.1:3000',{headers:{cookie:requestHeaders.get('cookie')||''}}));
    const state=guestSessions.read(id);
    if(state.result){data=state.result;currentId=id;}
  }catch{/* Initial visitors use the pinned baseline. */}
  if(!data){const saved=await loadAnalysis();data=saved?.bundle.result;bundle=saved?.bundle;}
  const prepared=data?await studyPresentation(data.report.discovery.snapshot_id!):null;
  if(!prepared&&currentId&&data){
    const archive=guestSessions.archive(currentId),normalized=guestSessions.normalized(currentId);
    if(archive&&normalized)bundle={archive,normalized,result:data};
  }
  const imported=data?.import as {counts:Record<string,number>;source_breakdown:Record<string,number>;filter_reasons:Record<string,number>} | undefined;
  return <Dashboard realOnly={realOnlyMode()} evaluation={prepared?.evaluation??await loadHistoricalEvaluation()} grouped={prepared?.grouped??(bundle?groupedResearch(bundle):null)} sources={prepared?.sources??(bundle?await sourceTransparency(bundle):null)} initialReport={data?.report ?? null} initialCompletedAt={data?.local_measurements?.completed_at ?? ""}
    descriptive={prepared?.descriptive??(data?await loadDescriptive(data.report):null)}
    research={prepared?.research??(data?await loadResearchView(data.report):null)} coverage={imported ? {counts:imported.counts,sources:imported.source_breakdown,reasons:imported.filter_reasons} : null} />;
}
