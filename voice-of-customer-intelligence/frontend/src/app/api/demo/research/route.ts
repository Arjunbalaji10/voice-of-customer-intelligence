import { realOnlyMode } from "../../../../lib/demo/real-only.ts";
import {validateStudyArtifacts} from "../../../../lib/demo/study-artifacts.ts";
import {readFile,writeFile,stat} from "node:fs/promises";
import path from "node:path";
import {localDemoAllowed,localReply,boundedJSON} from "../../../../lib/demo/local.ts";
import {guestSessions,sessionId,GuestError,INPUT_BYTES} from "../../../../lib/demo/sessions.ts";
import {boundedUpload,executeGuest,withGuestDirectory} from "../../../../lib/demo/resources.ts";

import {resolveDatasetAuthorization} from "../../../../lib/demo/dataset-authorization.ts";
import {createHash} from "node:crypto";
import {researchQuestions} from "../../../../lib/demo/research-questions.ts";
export const runtime="nodejs";
export async function POST(request:Request){
 if(!localDemoAllowed(request))return localReply({error:"Local demo access only."},403);
 try{
  const id=sessionId(request);guestSessions.read(id);
  if(request.headers.get("content-type")?.startsWith("multipart/form-data")){
    const result=await guestSessions.run(id,signal=>withGuestDirectory(async directory=>{
      const form=await boundedUpload(request,INPUT_BYTES+65536,signal),files=form.getAll("files");
      if(files.length!==1||!(files[0] instanceof File)||!files[0].name.toLowerCase().endsWith(".csv")||!files[0].size||files[0].size>INPUT_BYTES)throw new GuestError("Choose one nonempty CSV up to 5 MiB.");
      const config=JSON.parse(String(form.get("options")??"{}"));
      if(config.authorized!==true||!["real","synthetic"].includes(config.dataset?.type))throw new GuestError("Choose a dataset type and confirm processing authorization.",403);
      if(realOnlyMode()&&config.dataset.type!=="real")throw new GuestError("Production accepts authorized real-review CSVs only.",403,"REAL_DATA_REQUIRED");
      const data=Buffer.from(await files[0].arrayBuffer());const declaration=resolveDatasetAuthorization(createHash("sha256").update(data).digest("hex"),config.dataset.type,"research");
      const allowed=["source","authorized","encoding","mapping","rating_scale","date_format","timezone_offset"];
      const options=Object.fromEntries(allowed.filter(k=>config[k]!==undefined).map(k=>[k,config[k]]));
      await writeFile(path.join(directory,"input.csv"),data);await writeFile(path.join(directory,"config.json"),JSON.stringify({...options,dataset:declaration,preserve_partial_dates:true,language_guard:true}));
      await writeFile(path.join(directory,"input.json"),JSON.stringify({action:"upload"}));
      await executeGuest(process.env.VOC_PYTHON_PATH||"python",["-m","engine.discovery.research_assistant",directory],path.resolve(process.cwd(),".."),path.join(directory,"output.json"),guestSessions.limits.timeout,signal);
      if((await stat(path.join(directory,"output.json"))).size>INPUT_BYTES)throw new GuestError("Research result exceeds storage limit.",413);
      const value=JSON.parse(await readFile(path.join(directory,"output.json"),"utf8"));
      if(!Array.isArray(value.rows)||!value.rows.length)throw new GuestError("No compatible reviews found.",422);
      return {normalized:Buffer.alloc(0),result:value};
    }),false);
    guestSessions.setResearch(id,JSON.stringify(result));
    return localReply({uploaded:true,counts:result.counts,version:result.version,dataset_type:result.dataset_type,source:result.source});
  }
  const input=await boundedJSON(request,4096) as Record<string,unknown>;
  if(input.action==="datasets"){
    const data=JSON.parse(guestSessions.research(id)??"null");return localReply({uploaded:data?{count:data.rows.length,version:data.version,dataset_type:data.dataset_type,source:data.source}:null});
  }
  if(input.action==="clear-upload"){guestSessions.setResearch(id,undefined);return localReply({cleared:true});}
  if(Object.keys(input).some(k=>!["query","scope","mode","limit","filters","complaints_only","research_key","evidence_ids"].includes(k))||typeof input.query!=="string"||!input.query.trim()||input.query.length>500||!["preloaded","uploaded","both"].includes(String(input.scope))||!["hybrid","keyword"].includes(String(input.mode))||!Number.isSafeInteger(input.limit)||Number(input.limit)<1||Number(input.limit)>20)throw new GuestError("Supply a question, scope, mode and 1–20 results.");
  if(input.complaints_only!==undefined&&typeof input.complaints_only!=="boolean")throw new GuestError("Choose a boolean complaint scope.");
  if(input.research_key!==undefined&&(input.scope!=="preloaded"||!researchQuestions.some(q=>q.key===input.research_key&&q.question===input.query)))throw new GuestError("Choose an existing saved research question in preloaded scope.");
  if(input.evidence_ids!==undefined&&(input.scope!=="preloaded"||!Array.isArray(input.evidence_ids)||input.evidence_ids.length>8||!input.evidence_ids.every(id=>typeof id==="string"&&id.length<=128)))throw new GuestError("Inspect up to eight saved evidence identifiers.");
  const filters=input.filters as Record<string,unknown>;
  if(!filters||typeof filters!=="object"||Array.isArray(filters)||Object.entries(filters).some(([k,v])=>!["source","service","theme","sentiment","rating","start","end"].includes(k)||typeof v!=="string"||v.length>200))throw new GuestError("Invalid research filters.");
  if((input.research_key!==undefined||input.evidence_ids!==undefined)&&(Object.values(filters).some(Boolean)||input.complaints_only===true))throw new GuestError("Saved cohort inspection uses its original selected evidence; clear retrieval filters first.");
  for(const key of ["start","end"])if(filters[key]){const value=String(filters[key]);const date=new Date(value);if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==value)throw new GuestError("Use valid calendar dates for date filters.");}
  if(filters.start&&filters.end&&String(filters.start)>String(filters.end))throw new GuestError("Start date must precede end date.");
  const result=await guestSessions.run(id,signal=>withGuestDirectory(async directory=>{
    let snapshot:string|undefined;
    let prepared=false;
    if(input.scope!=="uploaded"){
      const state=guestSessions.read(id);
      if(!state.result)throw new GuestError("Preloaded research unavailable.",409);
      snapshot=state.result.report.discovery.snapshot_id;
      if(snapshot==='6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0'){
        await validateStudyArtifacts();
        const bytes=await readFile(path.resolve(process.cwd(),'../.cache/task16n-validation/retrieval.json'));
        await writeFile(path.join(directory,'prepared-preloaded.json'),bytes);
        prepared=true;
      }else{
        const archive=guestSessions.archive(id),normalized=guestSessions.normalized(id);
        if(!archive||!normalized)throw new GuestError('Session evidence unavailable.',409);
        await writeFile(path.join(directory,'details.gz'),archive);
        await writeFile(path.join(directory,'normalized.csv'),normalized);
      }
    }
    if(input.scope!=="preloaded"){
      const uploaded=guestSessions.research(id);if(!uploaded)throw new GuestError("Upload a research CSV before selecting this scope.",409);
      const stored=JSON.parse(uploaded);resolveDatasetAuthorization(stored.version,stored.dataset_type,"research");
      await writeFile(path.join(directory,"uploaded.json"),uploaded);
    }
    await writeFile(path.join(directory,"input.json"),JSON.stringify(input));
    await executeGuest(process.env.VOC_PYTHON_PATH||"python",(prepared?[path.resolve(process.cwd(),"scripts/saved-research-query.py"),directory]:["-m","engine.discovery.research_assistant",directory]),path.resolve(process.cwd(),".."),path.join(directory,"output.json"),guestSessions.limits.timeout,signal);
    if((await stat(path.join(directory,"output.json"))).size>1024*1024)throw new GuestError("Research results exceed response limit.",413);
    const value=JSON.parse(await readFile(path.join(directory,"output.json"),"utf8"));if(!Array.isArray(value.reviews)||value.reviews.length>Number(input.limit))throw new GuestError("Invalid research response.",422);
    return {normalized:Buffer.alloc(0),result:{...value,snapshot_id:snapshot}};
  }),false);return localReply(result);
 }catch(e){return localReply({error:e instanceof GuestError?e.message:e instanceof RangeError?"Request exceeds size limit.":"Research request failed. Check CSV fields, ratings and dates; previous data retained."},e instanceof GuestError?e.status:e instanceof RangeError?413:422);}
}
