import {readFile,stat,realpath} from "node:fs/promises";
import path from "node:path";
import type {Report} from "./report.ts";
export const researchFiles=[
 {id:"summary",file:"executive_research_summary.md",name:"Executive research summary",group:"Executive research",purpose:"A concise account of the saved study and its limitations.",privacy:"Aggregate · review before presenting",format:"Markdown"},
 {id:"intelligence",file:"customer_intelligence_report.json",name:"Customer intelligence report",group:"Executive research",purpose:"Complete extracted research, supporting records and lineage.",privacy:"Private evidence · do not redistribute",format:"JSON"},
 {id:"presentation",file:"presentation_data.json",name:"Aggregate presentation data",group:"Executive research",purpose:"Prepared aggregate findings without review-level text or IDs.",privacy:"Aggregate · review before presenting",format:"JSON"},
 {id:"problems",file:"customer_pain_points.csv",name:"Customer pain points",group:"Customer research",purpose:"Customer problem definitions with supporting evidence references.",privacy:"Private evidence · do not redistribute",format:"CSV"},
 {id:"needs",file:"customer_needs.csv",name:"Customer needs",group:"Customer research",purpose:"Research-coded expectations and unmet needs with traceability.",privacy:"Private evidence · do not redistribute",format:"CSV"},
 {id:"features",file:"feature_requests.csv",name:"Feature requests",group:"Customer research",purpose:"A purposive, non-exhaustive sample of reviewed requests.",privacy:"Private evidence · do not redistribute",format:"CSV"},
 {id:"opportunities",file:"product_opportunities.csv",name:"Product opportunities",group:"Product strategy",purpose:"Analyst-inferred opportunities and proposed validation metrics.",privacy:"Private evidence · do not redistribute",format:"CSV"},
 {id:"evidence",file:"research_evidence.csv",name:"Authorized research evidence",group:"Authorized private evidence",purpose:"Saved review references and private research evidence.",privacy:"Private evidence · do not redistribute",format:"CSV"},
] as const;
export type ResearchExport={id:string;name:string;group:string;purpose:string;privacy:string;format:string;bytes:number|null;available:boolean;snapshot:string};
async function matchingDirectory(report:Report){
 if(!report.discovery.snapshot_id)return null;
 for(const folder of ["task16a-current","task14c-20261212"]){
  const directory=path.resolve(/* turbopackIgnore: true */ process.cwd(),"../artifacts/research",folder);
  try{const file=path.join(/* turbopackIgnore: true */ directory,"customer_intelligence_report.json");if(await realpath(/* turbopackIgnore: true */ file)!==file||(await stat(/* turbopackIgnore: true */ file)).size>8*1024*1024)continue;
   const data=JSON.parse(await readFile(/* turbopackIgnore: true */ file,"utf8"));
   if(data.lineage?.snapshot_id===report.discovery.snapshot_id&&data.counts?.accepted===(report.analysis.record_count??report.analysis.records.length)&&data.validation?.passed===true)return directory;
  }catch{/* Unavailable research is never substituted with a different snapshot. */}
 }
 return null;
}
export async function researchExportCatalog(report:Report):Promise<ResearchExport[]>{
 const directory=await matchingDirectory(report);
 return Promise.all(researchFiles.map(async item=>{const file=directory?path.join(/* turbopackIgnore: true */ directory,item.file):null;const safe=file&&(await realpath(/* turbopackIgnore: true */ file).catch(()=>null))===file;const info=safe?await stat(/* turbopackIgnore: true */ file).catch(()=>null):null;const available=!!info&&info.isFile()&&info.size<=8*1024*1024;return {id:item.id,name:item.name,group:item.group,purpose:item.purpose,privacy:item.privacy,format:item.format,bytes:available?info.size:null,available,snapshot:report.discovery.snapshot_id??"Unavailable"};}));
}
export async function readResearchExport(report:Report,id:string){
 const item=researchFiles.find(item=>item.id===id);if(!item)return null;
 const directory=await matchingDirectory(report);if(!directory)return null;
 const file=path.join(/* turbopackIgnore: true */ directory,item.file);if((await realpath(/* turbopackIgnore: true */ file).catch(()=>null))!==file)return null;const info=await stat(/* turbopackIgnore: true */ file).catch(()=>null);if(!info?.isFile()||info.size>8*1024*1024)return null;
 const bytes=await readFile(/* turbopackIgnore: true */ file);if(bytes.length>8*1024*1024)return null;
 return {bytes,filename:item.file,contentType:item.format==="JSON"?"application/json":item.format==="CSV"?"text/csv;charset=utf-8":"text/markdown;charset=utf-8"};
}
