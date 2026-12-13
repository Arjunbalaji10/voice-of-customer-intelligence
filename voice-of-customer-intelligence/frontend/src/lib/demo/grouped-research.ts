import {gunzipSync} from "node:zlib";
import type {AnalysisBundle} from "./persistent-analysis.ts";
import {EXPANDED_BYTES} from "./capacity.ts";
export type ResearchGroup={topic:string;cluster_ids:string[];related_records:number;complaint_records:number;investigation_ids:string[];affected_records:number;with_factor_evidence:number;sources:{source:string;count:number}[];evidence_ids:string[]};
export type GroupedResearch={snapshot:string;denominator:number;groups:ResearchGroup[]};
type RecordRow={record_id:string;complaints:{aspects:unknown[];topic_ids:string[]}};
type ClusterRow={cluster_id:string;topic_id:string;record_ids:string[];frequency:number;complaint_count:number;representative_feedback:{record_id:string}[]};
export function groupedResearch(bundle:AnalysisBundle):GroupedResearch|null{
 try{
  const full=JSON.parse(gunzipSync(bundle.archive,{maxOutputLength:EXPANDED_BYTES}).toString("utf8"));
  if(full.report.discovery.snapshot_id!==bundle.result.report.discovery.snapshot_id)return null;
  const records=new Map<string,RecordRow>((full.report.analysis.records as RecordRow[]).map(r=>[r.record_id,r]));
  const clusters=full.report.discovery.clusters as ClusterRow[];
  const issues=full.report.discovery.root_cause?.issues as {issue_id:string;affected_feedback_count:number;factors:{supporting_record_ids:string[]}[]}[]|undefined;
  const provenance=new Map<string,Set<string>>();
  for(const p of full.import.provenance){if(!records.has(p.engine_record_id))throw Error("Provenance mismatch");const source=provenance.get(p.engine_record_id)??new Set<string>();source.add(p.source);provenance.set(p.engine_record_id,source);}
  const groups=[...new Set(clusters.map(c=>c.topic_id))].map(topic=>{
   const selected=clusters.filter(c=>c.topic_id===topic),members=new Set<string>(),complaints=new Set<string>();
   const cohort=(c:ClusterRow)=>c.record_ids.filter(id=>{const r=records.get(id);if(!r)throw Error("Missing record");return r.complaints.aspects.length>0&&r.complaints.topic_ids.includes(topic);});
   for(const c of selected){if(new Set(c.record_ids).size!==c.frequency||cohort(c).length!==c.complaint_count)throw Error("Cluster count mismatch");for(const id of c.record_ids)members.add(id);for(const id of cohort(c))complaints.add(id);}
   const investigations=(issues??[]).filter(i=>selected.some(c=>c.cluster_id===i.issue_id));
   const affected=new Set<string>(),factor=new Set<string>();
   for(const issue of investigations){const c=selected.find(c=>c.cluster_id===issue.issue_id)!;const ids=cohort(c);if(ids.length!==issue.affected_feedback_count)throw Error("Investigation mismatch");for(const id of ids)affected.add(id);for(const f of issue.factors)for(const id of f.supporting_record_ids){if(!ids.includes(id))throw Error("Factor cohort mismatch");factor.add(id);}}
   const sourceCounts=new Map<string,number>();for(const id of affected)for(const source of provenance.get(id)??["Unknown"])sourceCounts.set(source,(sourceCounts.get(source)??0)+1);
   const examples=[...new Set(selected.flatMap(c=>c.representative_feedback.map(e=>e.record_id)))].filter(id=>affected.has(id));
   const evidence=[...new Set([...examples,...affected])].slice(0,8);
   return {topic,cluster_ids:selected.map(c=>c.cluster_id),related_records:members.size,complaint_records:complaints.size,investigation_ids:investigations.map(i=>i.issue_id),affected_records:affected.size,with_factor_evidence:factor.size,sources:[...sourceCounts].map(([source,count])=>({source,count})).sort((a,b)=>b.count-a.count),evidence_ids:evidence};
  });
  return {snapshot:full.report.discovery.snapshot_id,denominator:records.size,groups};
 }catch{return null;}
}
