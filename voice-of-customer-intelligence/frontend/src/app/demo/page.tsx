import {hostedMode,allowedDemoHost} from "../../lib/demo/hosted";
import {loadHostedAggregate} from "../../lib/demo/hosted-aggregate";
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
  if(!allowedDemoHost(host)) return <main>Local demonstration only.</main>;
  const saved=hostedMode()?null:await loadAnalysis().catch(()=>null);
  const aggregate=hostedMode()?await loadHostedAggregate():null;
  const data=saved?.bundle.result;
  const imported=data?.import as {counts:Record<string,number>;source_breakdown:Record<string,number>;filter_reasons:Record<string,number>} | undefined;
  return <Dashboard hostedAggregate={aggregate} evaluation={await loadHistoricalEvaluation()} grouped={saved?groupedResearch(saved.bundle):null} sources={saved ? await sourceTransparency(saved.bundle) : null} initialReport={data?.report ?? null} initialCompletedAt={data?.local_measurements?.completed_at ?? ""}
    descriptive={data ? await loadDescriptive(data.report) : null}
    research={data ? await loadResearchView(data.report) : null} coverage={imported ? {counts:imported.counts,sources:imported.source_breakdown,reasons:imported.filter_reasons} : null} />;
}
