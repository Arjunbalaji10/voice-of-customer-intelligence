import {readFile} from "node:fs/promises";
import path from "node:path";
import type {Descriptive} from "./descriptive.ts";
import type {Report} from "./report.ts";
export async function loadDescriptive(report:Report):Promise<Descriptive|null>{try{
  const data=JSON.parse(await readFile(/* turbopackIgnore: true */ path.resolve(process.cwd(),"../artifacts/research/task16b/descriptive_analytics.json"),"utf8")) as Descriptive;
  if(data.snapshot_id!==report.discovery.snapshot_id||data.analyzed_records!==report.analysis.record_count||data.validation.passed!==true)return null;
  if(Object.values(data.rating.coverage).reduce((a,b)=>a+b,0)!==data.analyzed_records||Object.values(data.rating.distribution).reduce((a,b)=>a+b,0)!==data.rating.valid_denominator)return null;
  if(data.monthly.rows.reduce((a,b)=>a+b.records,0)+data.monthly.missing_month_records!==data.analyzed_records)return null;
  return data;
}catch{return null;}}
