import {ensureGuestSession} from "./browser-upload.ts";
import {isDashboard,type Report} from "./report.ts";
import {CLIENT_MS} from "./capacity.ts";
export type SavedResearchSession={outdated?:boolean;status?:string;report:Report;import:{counts:Record<string,number>;source_breakdown:Record<string,number>;filter_reasons?:Record<string,number>};local_measurements?:{completed_at?:string}};
export type Review={id:string;text:string;rating:string|null;rating_scale:(string|null)[]|null;date:string|null;date_precision:string;services:string[];themes:string[];sentiment:string;sources:string[];urls:string[];datasets:string[];dataset_type:string;dataset_types:string[];score:number|null;contrasting?:boolean};
export type ResearchResult={reviews:Review[];matched:number;eligible:number;duplicates_removed:number;snapshot_id?:string;aggregate?:{key:string;question:string;status:string;supporting_records:number;denominator:number;source_coverage:{source:string;matched:number;denominator:number}[];service_categories:Record<string,number>;summary:string;limitations:string[]};method:string};
export class ResearchRequestError extends Error{status:number;constructor(message:string,status:number){super(message);this.status=status;}}
export function validResearchResult(value:unknown):value is ResearchResult{
 if(!value||typeof value!=="object")return false;const v=value as ResearchResult;
 return Array.isArray(v.reviews)&&v.reviews.length<=20&&[v.matched,v.eligible,v.duplicates_removed].every(n=>Number.isSafeInteger(n)&&n>=0)&&v.reviews.every(r=>typeof r.id==="string"&&typeof r.text==="string"&&Array.isArray(r.sources)&&Array.isArray(r.urls)&&r.urls.every(url=>typeof url==="string"&&/^https?:\/\//.test(url))&&Array.isArray(r.services)&&Array.isArray(r.themes)&&Array.isArray(r.datasets)&&Array.isArray(r.dataset_types)&&(r.score===null||Number.isFinite(r.score)));
}
export async function researchRequest(body:Record<string,unknown>|FormData,{fetcher=fetch,onRestored,signal:callerSignal,timeoutMs}:{fetcher?:typeof fetch;onRestored?:(value:SavedResearchSession)=>void;signal?:AbortSignal;timeoutMs?:number}={}):Promise<unknown>{
 const deadline=AbortSignal.timeout(timeoutMs??(body instanceof FormData?CLIENT_MS:30000));
 const signal=callerSignal?AbortSignal.any([callerSignal,deadline]):deadline;
 const session=await ensureGuestSession(fetcher,signal);
 if(!session.ok)throw new ResearchRequestError(session.status===403?"Open this workspace through the trusted npm start launcher on localhost:3000. Access checks have not been bypassed.":session.status===429?"Local session capacity is full. Close unused demo sessions or restart the trusted launcher, then retry.":"The local research session could not be restored. Retry session initialization.",session.status);
 const state=await session.json();
 const isForm=body instanceof FormData;
 const needsPreloaded=!isForm&&(body.scope==="preloaded"||body.scope==="both");
 if(!state.hasNormalized&&needsPreloaded){
  const restored=await fetcher("/api/demo/discovery/saved",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",signal});const saved=await restored.json();
  if(!restored.ok||!saved.available||!isDashboard(saved.report))throw new ResearchRequestError(saved.error??"The preloaded study is unavailable. Reload the saved research before searching.",restored.status);
  onRestored?.(saved);
  if(!onRestored&&typeof window!=="undefined"&&fetcher===fetch)window.dispatchEvent(new CustomEvent("research-session-restored",{detail:saved}));
 }
 const response=await fetcher("/api/demo/research",{method:"POST",...(isForm?{}:{headers:{"Content-Type":"application/json"}}),body:isForm?body:JSON.stringify(body),signal});
 const value=await response.json();
 if(!response.ok)throw new ResearchRequestError(response.status===401?"Your research session expired during the request. Retry once to restore preloaded access; temporary uploads must be selected again.":response.status===429?"Another local operation is running. Wait for it to finish, then retry; this search is no longer loading.":response.status===409&&(!isForm&&(body.scope==="uploaded"||body.scope==="both"))?"This session has no retained upload. Re-upload the CSV or select the preloaded knowledge base; expired uploads cannot be recovered.":value.error??"Local research could not complete. Check the selected dataset and retry.",response.status);
 return value;
}
export function researchError(error:unknown){return error instanceof Error?(error.name==="TimeoutError"||error.name==="AbortError"?"The local operation reached its time limit. Loading has stopped. Allow active processing to finish, then retry.":error.message):"Local research failed. Loading has stopped; retry the search.";}
