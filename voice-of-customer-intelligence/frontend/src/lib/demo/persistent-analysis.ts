import {realOnlyMode, REAL_SNAPSHOT} from "./real-only.ts";
import {validateStudyArtifacts} from "./study-artifacts.ts";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { isDashboard, isReport } from "./report.ts";
import { LOCAL_FILE_BYTES, RESULT_BYTES, EXPANDED_BYTES } from "./capacity.ts";

export type AnalysisBundle = { normalized: Buffer; archive: Buffer; result: {report: import("./report.ts").Report; local_measurements?: {completed_at?: string}; [key:string]:unknown} };
const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");
const location = () => path.resolve(process.env.VOC_ANALYSIS_STORE_DIRECTORY || path.resolve(process.cwd(),realOnlyMode()?"../.cache/task16n-validation":"../.cache/discovery"),"analysis.bin");
let cached: {stamp:string; bundle:AnalysisBundle; key:string} | undefined;
function validate(bundle: AnalysisBundle) {
  if(realOnlyMode() && (bundle.result.report.discovery.snapshot_id!==REAL_SNAPSHOT || bundle.result.report.analysis.record_count!==5757 || bundle.result.report.dataset?.type!=="real")) throw new Error("The pinned real-review baseline is required.");
  const result=Buffer.from(JSON.stringify(bundle.result));
  if(bundle.normalized.length>LOCAL_FILE_BYTES || bundle.archive.length+result.length>RESULT_BYTES) throw new Error("Saved analysis exceeds storage bounds.");
  const full=JSON.parse(gunzipSync(bundle.archive,{maxOutputLength:EXPANDED_BYTES}).toString("utf8"));
  if(!isReport(full.report)||!isDashboard(bundle.result.report)||full.report.analysis.status!=="succeeded" ||
     full.report.discovery.snapshot_id!==bundle.result.report.discovery.snapshot_id ||
     full.report.scope.file_hash!==sha(bundle.normalized)) throw new Error("Saved analysis failed evidence validation.");
  if(!bundle.result.local_measurements?.completed_at || !Number.isFinite(Date.parse(bundle.result.local_measurements.completed_at))) throw new Error("Saved analysis timestamp missing.");
  return result;
}
export async function saveAnalysis(bundle:AnalysisBundle,key:string,signal?:AbortSignal) {
  const result=validate(bundle);
  const parts=[bundle.normalized,bundle.archive,result];
  const header=Buffer.from(JSON.stringify({version:1,key,sizes:parts.map(p=>p.length),hashes:parts.map(sha)})+"\n");
  const file=location();
  await mkdir(path.dirname(file),{recursive:true,mode:0o700});
  const temporary=file+"."+randomBytes(12).toString("hex")+".tmp";
  try {
    const handle=await open(temporary,"wx",0o600);
    try {await handle.writeFile(Buffer.concat([header,...parts]));await handle.sync();} finally {await handle.close();}
    signal?.throwIfAborted();
    await rename(temporary,file);
    cached=undefined;
  }finally{await unlink(temporary).catch(()=>{});}
}
export async function loadAnalysis() {
  await validateStudyArtifacts();
  const file=location();
  const info=await stat(/* turbopackIgnore: true */ file).catch(error=>{if(error.code==="ENOENT")return null;throw error;});
  if(!info){
    if(realOnlyMode())throw new Error("The pinned real-review baseline is unavailable; no fallback is permitted.");
    // Private server-side baseline; never served from public/ or recomputed on load.
    const baseline=path.resolve(process.cwd(),"../artifacts/discovery/task14a-20261211-224239");
    const [normalized,archive,output]=await Promise.all([
      readFile(path.join(baseline,"normalized.csv")),readFile(path.join(baseline,"details.gz")),readFile(path.join(baseline,"output.json"),"utf8")
    ]);
    const bundle:AnalysisBundle={normalized,archive,result:JSON.parse(output)};
    validate(bundle);
    return {key:"task14a-20261211-224239",bundle};
  }
  if(info.size>LOCAL_FILE_BYTES+2*RESULT_BYTES+4096)throw new Error("Saved analysis exceeds storage bounds.");
  const stamp=JSON.stringify([file,info.mtimeMs,info.ctimeMs,info.size]);
  if(cached?.stamp===stamp)return {key:cached.key,bundle:{...cached.bundle,result:structuredClone(cached.bundle.result)}};
  const data=await readFile(/* turbopackIgnore: true */ file);
  const end=data.indexOf(10);if(end<0||end>4096)throw new Error("Saved analysis header invalid.");
  const header=JSON.parse(data.subarray(0,end).toString("utf8"));
  if(header.version!==1||typeof header.key!=="string"||!Array.isArray(header.sizes)||header.sizes.length!==3||!header.sizes.every((n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0))throw new Error("Saved analysis format invalid.");
  let offset=end+1;
  const parts=header.sizes.map((n:number)=>{const part=data.subarray(offset,offset+n);offset+=n;return part;});
  if(offset!==data.length||parts.some((p:Buffer,i:number)=>sha(p)!==header.hashes?.[i]))throw new Error("Saved analysis integrity check failed.");
  const bundle:AnalysisBundle={normalized:parts[0],archive:parts[1],result:JSON.parse(parts[2].toString("utf8"))};
  validate(bundle);
  cached={stamp,key:header.key,bundle};
  return {key:header.key,bundle:{...bundle,result:structuredClone(bundle.result)}};
}
