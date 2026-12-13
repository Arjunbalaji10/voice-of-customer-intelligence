import type { Report } from "../../lib/demo/report";
export default function Recommendations({report}:{report:Report}) {
  const groups=new Map<string,Report["discovery"]["clusters"]>();
  for(const c of report.discovery.clusters) if(c.recommendation)groups.set(c.recommendation.action,[...(groups.get(c.recommendation.action) ?? []),c]);
  return <>{[...groups].map(([action,clusters])=><article className="voc-panel" key={action}><h3>{action}</h3><p>Proposed action · human review required</p>{clusters.map(c=><div key={c.cluster_id}><p><a href={`#issue-${c.cluster_id}`}>{c.label}</a> · {c.complaint_count} complaints · {c.cluster_id}</p><p>Evidence references: {c.recommendation!.evidence_record_ids.join(", ")}</p></div>)}</article>)}</>;
}
