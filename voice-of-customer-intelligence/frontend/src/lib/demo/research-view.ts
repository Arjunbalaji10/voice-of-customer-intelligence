import {parseEvaluation} from "./evaluation.ts";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Report } from "./report.ts";
export type ResearchView = {
  snapshot_id:string; counts:Record<string,number>;
  problems:{problem_id:string;problem_statement:string;supporting_record_count:number;corpus_share_pct:number;denominator:number;service_categories:Record<string,number>;journey_stage:string;example_evidence_ids:string[];potential_product_opportunity:string;proposed_success_metric:string}[];
  service_wise_problems:{service_category:string;service_denominator:number;problem_id:string;supporting_record_count:number;share_of_service_records_pct:number}[];
  features:{explicit_request:string;record_id:string;service_categories:string[]}[];
  evidence_coverage:{private_evidence_records:number;without_saved_source_links:number};
  limitations:string[];
  evaluation:{label:string;value:number|null}[];
};
export async function loadResearchView(report:Report):Promise<ResearchView|null>{
  try{
    const candidates=await Promise.all(["task16a-current","task14c-20261212"].map(async directory=>{
      const file=path.resolve(process.cwd(),`../artifacts/research/${directory}/customer_intelligence_report.json`);
      return readFile(/* turbopackIgnore: true */ file,"utf8").then(JSON.parse).catch(()=>null);
    }));
    const data=candidates.find(data=>data?.lineage.snapshot_id===report.discovery.snapshot_id);
    if(!data)return null;
    if(data.lineage.snapshot_id!==report.discovery.snapshot_id || data.counts.accepted!==report.analysis.record_count || !data.validation.passed)return null;
    const problems=data.major_customer_problems as ResearchView["problems"];
    const evaluation=await loadHistoricalEvaluation();
    if(problems.length!==7 || problems.some(p=>!Number.isSafeInteger(p.supporting_record_count)||p.denominator!==data.counts.accepted))return null;
    return {evaluation,snapshot_id:data.lineage.snapshot_id,counts:data.counts,problems:problems.map(p=>({problem_id:p.problem_id,problem_statement:p.problem_statement,supporting_record_count:p.supporting_record_count,corpus_share_pct:p.corpus_share_pct,denominator:p.denominator,service_categories:p.service_categories,journey_stage:p.journey_stage,example_evidence_ids:p.example_evidence_ids,potential_product_opportunity:p.potential_product_opportunity,proposed_success_metric:p.proposed_success_metric})),service_wise_problems:data.service_wise_problems,features:data.feature_requests.map((f:ResearchView["features"][number])=>({explicit_request:f.explicit_request,record_id:f.record_id,service_categories:f.service_categories})),evidence_coverage:data.evidence_coverage,limitations:data.limitations};
  }catch{return null;}
}
export const problemNames:Record<string,string>={scheduling:"Appointment reliability",conduct:"Professional conduct",quality:"Service quality and rework",pricing:"Price clarity",booking:"Booking experience",support:"Support access and resolution",refund:"Refund recovery"};
export function displayLabel(label:string){return label.split(":")[0].replaceAll("_"," ");}
export function displayDate(value:string|null|undefined){if(!value)return "Unknown";const d=new Date(value);return Number.isNaN(d.valueOf())?"Unknown":d.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});}

export async function loadHistoricalEvaluation():Promise<ResearchView["evaluation"]>{try{
    const baseline=parseEvaluation(await readFile(path.resolve(process.cwd(),"../artifacts/evaluation/20261208T185836Z-bd0438959835.json"),"utf8"));
    const m=baseline.metrics;
    return [{label:"Sentiment accuracy",value:m.sentiment.accuracy.value},{label:"Complaint macro F1",value:m.complaints.macro.f1.value},{label:"Strict Precision@5",value:m.retrieval.all.precision.value},{label:"Frozen retrieval ceiling",value:m.retrieval.all.attainable_ceiling.value},{label:"Contributing factor precision",value:m.factors.precision.value},{label:"Contributing factor recall",value:m.factors.recall.value},{label:"Mechanical evidence integrity",value:m.evidence_integrity.value}];
}catch{return [];}}
