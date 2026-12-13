import {readFile} from "node:fs/promises";
import path from "node:path";
import {gunzipSync} from "node:zlib";
import type {AnalysisBundle} from "./persistent-analysis.ts";
export type SourceSummary={source:string;accepted:number;input:number|null;rejected:number|null;duplicates:number|null;start:string|null;end:string|null;urls:string[];permission:string|null;restrictions:string|null;method:string};
export type SourceTransparency={snapshot:string;total:number;sources:SourceSummary[]};
type Inventory={file:string;source:string;prepared_sha256:string;records:number;provenance:string;permission_basis:string;usage_restrictions:string;original_filename:string};
export async function sourceTransparency(bundle:AnalysisBundle):Promise<SourceTransparency|null>{
 try{
 if(!bundle.result.report.discovery.snapshot_id)return null;
 const full=JSON.parse(gunzipSync(bundle.archive).toString("utf8"));
 const inventory:Inventory[] = JSON.parse(await readFile(path.resolve(process.cwd(),"../preloaded/source-inventory.json"),"utf8")).sources;
 const imp=full.import;
 const sources=Object.entries(imp.source_breakdown as Record<string,number>).map(([source,accepted])=>{
 const rows=imp.provenance.filter((r:{source:string})=>r.source===source);
 const manifests=inventory.filter(m=>m.source===source && (rows.some((r:{file:string;sha256:string})=>r.file===m.file&&r.sha256===m.prepared_sha256)||imp.outcomes.some((r:{file:string})=>r.file===m.file)||imp.reconciliation_audit.some((r:{references:{file:string;sha256:string}[]})=>r.references.some(ref=>ref.file===m.file&&ref.sha256===m.prepared_sha256))));
 const files=new Set(manifests.map(m=>m.file));
 const matched=rows.length===accepted && rows.every((r:{file:string;sha256:string})=>manifests.some(m=>m.file===r.file&&m.prepared_sha256===r.sha256));
 const rejected=matched?imp.outcomes.filter((r:{file:string})=>files.has(r.file)).length:null;
 const duplicates=matched?imp.reconciliation_audit.filter((r:{kind:string;references:{file:string}[]})=>r.kind==="exact_duplicate"&&files.has(r.references.at(-1)?.file??"")).length:null;
 if(matched && accepted+(rejected??0)+(duplicates??0)!==manifests.reduce((n,m)=>n+m.records,0))throw new Error("Source reconciliation failed");
 const dates=rows.map((r:{review_date?:{local?:string}})=>r.review_date?.local?.slice(0,10)).filter(Boolean).sort();
 return {source,accepted,input:rejected===null||duplicates===null?null:accepted+rejected+duplicates,rejected,duplicates,start:dates[0]??null,end:dates.at(-1)??null,urls:matched?[...new Set(manifests.map(m=>m.provenance))]:[],permission:matched?manifests[0]?.permission_basis??null:null,restrictions:matched?manifests[0]?.usage_restrictions??null:null,method:matched?"Developer-prepared CSV from supplied "+[...new Set(manifests.map(m=>m.original_filename.endsWith(".xlsx")?"spreadsheet exports":m.original_filename.endsWith(".json")?"scraper-labelled JSON exports":"CSV exports"))].join(" and ")+"; original collection procedure not independently verified.":"Collection method unavailable for this snapshot."};
 });
 if(sources.reduce((n,s)=>n+s.accepted,0)!==bundle.result.report.analysis.record_count || sources.some(s=>s.input===null) || sources.reduce((n,s)=>n+(s.input??0),0)!==imp.counts.uploaded || sources.reduce((n,s)=>n+(s.duplicates??0),0)!==imp.counts.duplicate)return null;
 return {snapshot:bundle.result.report.discovery.snapshot_id,total:bundle.result.report.analysis.record_count,sources};
 }catch{return null;}
}
