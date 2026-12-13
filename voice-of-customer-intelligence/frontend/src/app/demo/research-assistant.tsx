"use client";

import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";

import {initialOptions,configurationErrors,validateSelection,MAX_ROWS} from "../../lib/demo/browser-upload";

import {RankedBars} from "./charts";

import {analyzedCount,type Report} from "../../lib/demo/report";

import {researchQuestions,existingResearchQuestion} from "../../lib/demo/research-questions";

import {researchRequest,researchError,ResearchRequestError,validResearchResult,type ResearchResult,type SavedResearchSession} from "../../lib/demo/research-client";

import {number,percent,sourceNames} from "../../lib/demo/visualization";

import ReviewGrid from "./review-grid";
import OutlineIcon from "./outline-icon";
import {useId} from "react";

type Uploaded={count:number;source:string;dataset_type:string;version:string};

export type SupportingSearch={id:number;query:string;complaintsOnly:boolean;theme?:string};

export default function ResearchAssistant({report,disabled,onBusyChange,onRestored,initialRequest,onRequestHandled,active=true}:{report?:Report|null;disabled:boolean;onBusyChange:(busy:boolean)=>void;onRestored?:(value:SavedResearchSession)=>void;initialRequest?:SupportingSearch|null;onRequestHandled?:()=>void;active?:boolean}){

 const [query,setQuery]=useState(""),[scope,setScope]=useState("preloaded"),[mode,setMode]=useState("hybrid"),[limit,setLimit]=useState(5),[filters,setFilters]=useState<Record<string,string>>({}),[complaintsOnly,setComplaintsOnly]=useState(false);

 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[result,setResult]=useState<ResearchResult|null>(null),[uploaded,setUploaded]=useState<Uploaded|null>(null);

 const [file,setFile]=useState<File|null>(null),[type,setType]=useState(""),[authorized,setAuthorized]=useState(false),[source,setSource]=useState(""),[low,setLow]=useState(""),[high,setHigh]=useState(""),[dateFormat,setDateFormat]=useState("");

 const inFlight=useRef(false),handled=useRef<number|null>(null),operation=useRef<AbortController|null>(null),uploadPanel=useRef<HTMLDetailsElement|null>(null);

 const [uploadOpen,setUploadOpen]=useState(false),[advancedOpen,setAdvancedOpen]=useState(false),[resultQuery,setResultQuery]=useState("");

 useEffect(()=>()=>operation.current?.abort(),[]);

 useEffect(()=>{onBusyChange(busy);return()=>onBusyChange(false);},[busy,onBusyChange]);

 useEffect(()=>{let active=true;void researchRequest({action:"datasets"},{onRestored}).then(value=>{if(active)setUploaded((value as {uploaded:Uploaded|null}).uploaded);}).catch(e=>{if(active)setError(researchError(e));});return()=>{active=false;};},[onRestored]);

 const [libraryOpen,setLibraryOpen]=useState(false);const libraryId=useId();

 const findings=useRef<HTMLElement|null>(null),reveal=useRef(false),currentSnapshot=useRef(report?.discovery.snapshot_id);

 useEffect(()=>{currentSnapshot.current=report?.discovery.snapshot_id;},[report?.discovery.snapshot_id]);

 useLayoutEffect(()=>{if(!result||!active||!reveal.current)return;reveal.current=false;findings.current?.focus({preventScroll:true});findings.current?.scrollIntoView({block:"start",behavior:"instant"});},[result,active]);



 const run=useCallback(async(input:string,request?:SupportingSearch)=>{

  if(inFlight.current||disabled||!input.trim())return;

  if(!request&&!existingResearchQuestion(input)&&scope!=="preloaded"&&!uploaded){setAdvancedOpen(true);setUploadOpen(true);setError("Upload a compatible research CSV before searching this scope.");return;}

  const controller=new AbortController();operation.current=controller;inFlight.current=true;setBusy(true);setError("");setNotice(result?"Previous successful findings remain visible while this search runs.":"");

  const prepared=existingResearchQuestion(input);const selectedScope=request||prepared?"preloaded":scope;

  const appliedFilters=prepared?{}:request?.theme?{theme:request.theme}:request?{}:filters;

  const onlyComplaints=prepared?false:request?request.complaintsOnly:complaintsOnly;

  const actualQuestion=prepared?.question??input.trim();setQuery(actualQuestion);

  if(prepared){document.getElementById("research-question")?.scrollIntoView({block:"center"});setScope("preloaded");setFilters({});setComplaintsOnly(false);setNotice("Using the original saved research calculation in the preloaded study. Aggregate counts describe the full cohort; selected review examples are separate.");}

  if(request){setScope("preloaded");setFilters(appliedFilters);setComplaintsOnly(onlyComplaints);setNotice("Supporting-review search opened from Discovery. Complaint-only selection and any topic filter are visible in Search settings.");}

  try{

   const value=await researchRequest({query:actualQuestion,scope:selectedScope,mode,limit,filters:appliedFilters,complaints_only:onlyComplaints,...(prepared?{research_key:prepared.key}:{})},{onRestored,signal:controller.signal});

   controller.signal.throwIfAborted();

   if(operation.current!==controller)return;

   if(!validResearchResult(value))throw new Error("The local response did not contain valid stored reviews. Loading has stopped; retry.");

   if(value.snapshot_id&&currentSnapshot.current&&value.snapshot_id!==currentSnapshot.current)throw new Error("The saved research snapshot changed. Reload the workspace to align dashboard and review evidence.");

   const hasFindings=value.reviews.length>0||(value.aggregate?.supporting_records??0)>0;

   setLibraryOpen(!hasFindings);reveal.current=hasFindings;if(!hasFindings)setNotice("No matching stored reviews or supported findings. Saved questions remain available; adjust the query or filters and retry.");

   setResult(value);setResultQuery(actualQuestion);

  }catch(e){setLibraryOpen(true);setError(controller.signal.aborted?"Search cancelled. Previous successful findings retained; you can search again.":researchError(e));if(e instanceof ResearchRequestError&&e.status===409&&selectedScope!=="preloaded"){setUploaded(null);setScope("preloaded");setNotice("The temporary upload is unavailable in this session. Re-upload it to search uploaded or combined scope.");}}

  finally{if(operation.current===controller){inFlight.current=false;setBusy(false);}}

 },[disabled,scope,uploaded,result,filters,complaintsOnly,mode,limit,onRestored,setUploadOpen,setLibraryOpen]);

 useEffect(()=>{if(initialRequest&&!disabled&&!inFlight.current&&handled.current!==initialRequest.id){handled.current=initialRequest.id;void run(initialRequest.query,initialRequest);onRequestHandled?.();}},[initialRequest,disabled,run,onRequestHandled,busy]);

 function changeScope(value:string){setScope(value);setResult(null);setError("");setNotice("");if(value!=="preloaded"&&!uploaded){setAdvancedOpen(true);setUploadOpen(true);setNotice(value==="both"?"Combined research needs your uploaded CSV alongside the Urban Company knowledge base. Prepare it below to continue.":"Choose and prepare your research CSV below to activate this scope.");requestAnimationFrame(()=>uploadPanel.current?.scrollIntoView({block:"nearest"}));}}

 function chooseFile(f:File|null){setFile(f);if(f){try{validateSelection([f]);setSource(initialOptions(f).source);setError("");}catch(e){setFile(null);setError(researchError(e));}}}

 async function upload(){if(!file||!type||!authorized||inFlight.current||disabled)return;const controller=new AbortController();operation.current=controller;inFlight.current=true;setBusy(true);setError("");try{

  const options={...initialOptions(file),source,authorized,encoding:"utf-8-sig",...(low||high?{rating_scale:[low,high] as [string,string]}:{}),...(dateFormat?{date_format:dateFormat}:{})};const errors=Object.values(configurationErrors(options));if(errors.length)throw new Error(errors.join(" "));

  const body=new FormData();body.append("files",file);body.append("options",JSON.stringify({...options,dataset:{type}}));const value=await researchRequest(body,{onRestored,signal:controller.signal}) as {counts:{accepted:number;duplicate:number;rejected:number};source:string;dataset_type:string;version:string};

  setUploaded({count:value.counts.accepted,source:value.source,dataset_type:value.dataset_type,version:value.version});setNotice(`Research CSV ready: ${value.counts.accepted} accepted, ${value.counts.duplicate} duplicates, ${value.counts.rejected} rejected. Urban Company research unchanged.`);setResult(null);if(scope==="preloaded")setScope("uploaded");

 }catch(e){setError(controller.signal.aborted?"Preparation cancelled. Previously prepared dataset retained.":researchError(e));}finally{inFlight.current=false;setBusy(false);}}

 const options:Record<string,string[]>={source:[...new Set(["google_play","kaggle","reddit","youtube","quora",...(uploaded?[uploaded.source]:[])])],service:["AC","beauty","cleaning","plumbing","electrical","carpentry","appliance repair","pest control","painting","massage","Unknown"],theme:["scheduling","quality","pricing","refund","support","conduct","booking","unknown"],sentiment:["positive","negative","mixed","neutral","unknown"]};

 const aggregate=result?.aggregate;

 return <div className="research-search-workspace"><div className="search-primary"><section className="voc-panel research-search-panel" aria-busy={busy}><p className="voc-eyebrow">ORIGINAL REVIEWS · LOCAL RETRIEVAL ONLY</p><h2>Search original customer reviews</h2><p>Search what customers wrote. Inspect the evidence before drawing a conclusion.</p><form onSubmit={e=>{e.preventDefault();void run(query);}}><fieldset disabled={busy||disabled}><div className="dataset-cards" role="group" aria-label="Research scope">{[{id:"preloaded",name:"Urban Company knowledge base",detail:`${report?number(analyzedCount(report)):"Unavailable"} stored records`,status:report?"Available":"Saved study required"},{id:"uploaded",name:"Your research dataset",detail:uploaded?`${uploaded.source} - ${number(uploaded.count)} accepted records - ${uploaded.dataset_type}`:"No CSV prepared",status:uploaded?"Validated - ready":"Select to upload"},{id:"both",name:"Combined research",detail:`Urban Company: ${report?number(analyzedCount(report)):"unavailable"} - Yours: ${uploaded?number(uploaded.count):"missing"}`,status:uploaded&&report?"Both datasets ready":"Upload required"}].map(item=><button type="button" key={item.id} aria-pressed={scope===item.id} onClick={()=>changeScope(item.id)}><div className="source-option-heading"><OutlineIcon name={item.id==="preloaded"?"#sources":item.id==="uploaded"?"upload":"combined"}/><strong>{item.name}</strong>{item.id==="preloaded"&&<small className="recommended">Recommended</small>}{scope===item.id&&<OutlineIcon name="check" className="source-selected"/>}</div><span className="source-record-count">{item.detail}</span>{item.id==="preloaded"&&<span className="source-support">Start researching immediately without uploading a dataset.</span>}<small>{scope===item.id?"Selected · ":""}{item.status}</small></button>)}</div>{scope!=="preloaded"&&!uploaded&&<p role="status" className="warning-note">This scope is selected and needs a research CSV. Prepare your dataset below before searching.</p>}<label htmlFor="research-question">Customer research question</label><div className="primary-search-row"><div className="search-input"><OutlineIcon name="#root-cause"/><input id="research-question" required maxLength={500} value={query} onChange={e=>setQuery(e.target.value)} placeholder="What happened when the professional did not arrive?"/></div><button className="voc-button" disabled={!query.trim()||(scope!=="preloaded"&&!uploaded)}>Search customer reviews</button></div><p className="metric-note">Press Enter to search. Results are stored reviews, never generated answers. Source rights and identities remain unverified.</p><section className="research-library" aria-label="Saved research questions"><div className="question-library-heading"><h3>Saved research questions <span>8 questions</span></h3><button type="button" className="question-library-toggle" aria-expanded={libraryOpen} aria-controls={libraryId} onClick={()=>setLibraryOpen(!libraryOpen)}>{libraryOpen?"Show less":"View all 8 questions"}<OutlineIcon name={libraryOpen?"up":"down"}/></button></div><p className="metric-note">Original calculations and evidence from the preloaded study. Selecting a question clears retrieval filters.</p><div className="saved-question-grid" id={libraryId}>{(libraryOpen?researchQuestions:researchQuestions.slice(0,4)).map(q=><button className="research-question" type="button" aria-label={q.question} key={q.key} aria-pressed={query===q.question} disabled={busy||disabled} onClick={()=>void run(q.question)}>{q.question}</button>)}</div><p className="metric-note">Separate from the synthetic Golden Set. City, household and acquisition-channel attributes are not inferred.</p></section></fieldset></form>

  <p className="active-research-settings">Source: {scope==="preloaded"?"Urban Company knowledge base":scope==="both"?"Combined research":"Your research dataset"} · {mode} · up to {limit} results{complaintsOnly?" · Complaints only":""}{Object.entries(filters).filter(([,v])=>v).map(([k,v])=>` · ${k}: ${v}`).join("")}</p><details className="advanced-research" open={advancedOpen} onToggle={e=>setAdvancedOpen(e.currentTarget.open)}><summary>Advanced Research Settings</summary><fieldset disabled={busy||disabled}><details><summary>Search settings</summary><div className="voc-filters"><label>Retrieval mode<select value={mode} onChange={e=>setMode(e.target.value)}><option value="hybrid">Local semantic and keyword</option><option value="keyword">Exact keyword / phrase</option></select></label><label>Results<select value={limit} onChange={e=>setLimit(Number(e.target.value))}>{[5,10,20].map(n=><option key={n}>{n}</option>)}</select></label></div><label className="voc-checkbox"><input type="checkbox" checked={complaintsOnly} onChange={e=>setComplaintsOnly(e.target.checked)}/> Complaints only (existing model-classified complaint records)</label><p className="metric-note">Ranking is not a probability or confidence. No similarity threshold has been changed. Saved research questions use their original selected examples rather than semantic ranking.</p></details><details><summary>Filter reviews before retrieval</summary><div className="voc-filters">{Object.keys(options).map(key=><label key={key}>{key}<select aria-label={`Filter ${key}`} value={filters[key]??""} onChange={e=>setFilters({...filters,[key]:e.target.value})}><option value="">Any</option>{options[key].map(value=><option key={value}>{value}</option>)}</select></label>)}<label>Rating<input aria-label="Filter rating" value={filters.rating??""} onChange={e=>setFilters({...filters,rating:e.target.value})} placeholder="Value, missing, or blank"/></label>{["start","end"].map(key=><label key={key}>{key==="start"?"From date":"To date"}<input type="date" value={filters[key]??""} onChange={e=>setFilters({...filters,[key]:e.target.value})}/></label>)}</div><p className="metric-note">Filters use stored values. Coarser-than-day and missing dates are excluded from date ranges. Original question calculations use the full preloaded cohort and clear retrieval filters explicitly.</p><button type="button" onClick={()=>setFilters({})}>Clear filters</button></details></fieldset><details ref={uploadPanel} open={uploadOpen} onToggle={e=>setUploadOpen(e.currentTarget.open)}><summary>Upload a separate research CSV</summary><p>Required: a text column (text, feedback, review or original_text). Optional: rating_value, rating_scale_min, rating_scale_max, source_created_at and source_url. UTF-8 .csv, one file up to 5 MiB and {number(MAX_ROWS)} rows. The temporary research slot is separate from Urban Company; expiry/restart removes uploads. Existing redaction and rights checks apply.</p><fieldset disabled={busy||disabled}><label>Dataset type<select aria-label="Research upload type" value={type} onChange={e=>setType(e.target.value)}><option value="">Choose type</option><option value="real">User-provided customer reviews</option><option value="synthetic">Synthetic Data</option></select></label><div className="csv-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy&&!disabled)chooseFile(e.dataTransfer.files[0]??null);}}><label>CSV file - choose or drop here<input type="file" aria-label="Research CSV file" accept=".csv" onChange={e=>chooseFile(e.target.files?.[0]??null)}/></label>{file&&<p>{file.name} - {number(file.size)} bytes selected</p>}</div><label>Source platform label<input value={source} onChange={e=>setSource(e.target.value)}/></label><details><summary>Optional rating scale and date format</summary><label>Rating minimum<input aria-label="Research rating minimum" value={low} onChange={e=>setLow(e.target.value)}/></label><label>Rating maximum<input aria-label="Research rating maximum" value={high} onChange={e=>setHigh(e.target.value)}/></label><label>Date format<input value={dateFormat} onChange={e=>setDateFormat(e.target.value)} placeholder="%Y-%m-%d"/></label></details><label><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/> I confirm authorization to upload and analyze this dataset.</label><button type="button" className="voc-button" disabled={!file||!type||!authorized} onClick={()=>void upload()}>Prepare research dataset</button>{uploaded&&<button type="button" onClick={async()=>{if(inFlight.current)return;const controller=new AbortController();operation.current=controller;inFlight.current=true;setBusy(true);try{await researchRequest({action:"clear-upload"},{onRestored,signal:controller.signal});setUploaded(null);setFile(null);changeScope("preloaded");setNotice("Uploaded research removed. Urban Company study preserved.");}catch(e){setError(researchError(e));}finally{inFlight.current=false;setBusy(false);}}}>Clear uploaded research only</button>}</fieldset></details></details>{uploaded&&<p className="metric-note">Retained upload: {uploaded.source} · {uploaded.count} reviews · {uploaded.dataset_type}. Scope switching reuses it.</p>}

  {busy&&<p role="status" className="search-loading">Searching or validating locally. Searches stop after 30 seconds; CSV preparation allows up to 190 seconds. Previous successful findings stay visible. <button type="button" onClick={()=>operation.current?.abort()}>Cancel operation</button></p>}{notice&&<p role="status" className="research-note">{notice}</p>}{error&&<div className="voc-error" role="alert"><p>{error}</p><button type="button" disabled={busy||!query.trim()} onClick={()=>void run(query)}>Retry search</button><button type="button" onClick={()=>window.location.reload()}>Reload saved research</button></div>}</section>

  {result&&<section ref={findings} tabIndex={-1} className="research-findings voc-panel" aria-label="Research findings"><button type="button" className="new-search" onClick={()=>{setLibraryOpen(true);const input=document.getElementById("research-question");input?.focus({preventScroll:true});input?.scrollIntoView({block:"center",behavior:"instant"});}}>New search</button>

  {aggregate&&<section className="voc-panel prepared-question-result"><p className="voc-eyebrow">EXISTING FULL-COHORT CALCULATION · SEPARATE FROM RETRIEVAL</p><h2>{aggregate.question}</h2><div className="research-big-numbers"><strong>{number(aggregate.supporting_records)}</strong><span>{percent(aggregate.supporting_records,aggregate.denominator)} of {number(aggregate.denominator)} analyzed reviews</span></div><p>{aggregate.summary}</p>{aggregate.status==="insufficient_evidence"&&<p className="warning-note">Insufficient evidence for this question. Missing segment attributes are not inferred.</p>}<RankedBars rows={Object.entries(aggregate.service_categories).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([label,value])=>({label,value}))} denominator={aggregate.supporting_records}/><p className="metric-note">Leading phrase-coded service mentions in this saved cohort; categories overlap.</p><details><summary>Source and service coverage of this saved cohort</summary><dl className="coverage-grid">{aggregate.source_coverage.map(s=><div key={s.source}><dt>{sourceNames[s.source]??s.source}</dt><dd>{s.matched} / {s.denominator}</dd></div>)}</dl><p>Source denominators are each platform’s analyzed records, not unique customers.</p><RankedBars rows={aggregate.source_coverage.map(s=>({label:sourceNames[s.source]??s.source,value:s.matched}))} denominator={aggregate.supporting_records}/><p>{Object.entries(aggregate.service_categories).map(([s,n])=>`${s}: ${n}`).join(" · ")||"Service breakdown unavailable"}</p><p>Service mentions overlap; do not add them as distinct customers.</p></details><p className="metric-note">Explicit phrase coding, not verified motivations or customer predictions. Reported return behaviour is not measured retention/churn. {aggregate.limitations[0]}</p><details><summary>All research limitations</summary>{aggregate.limitations.map(line=><p key={line}>{line}</p>)}</details></section>}

  {result&&<div className="research-result-heading"><h2>Original review results</h2><p>{resultQuery}</p><p role="status">{result.reviews.length} shown · {result.matched} {aggregate?"selected example records":"distinct matching reviews"} · {result.eligible} eligible records · {result.duplicates_removed} repeated texts removed</p><p className="metric-note">{result.method}. Result counts are not total problem frequency.</p></div>}{result?.reviews.length===0&&<section className="voc-panel"><h3>No matching stored reviews</h3><p>Try a shorter incident description or clear filters. For the original expectations/unmet-needs calculations, use the saved question library. Unsupported segment questions remain insufficient.</p></section>}{result&&<ReviewGrid reviews={result.reviews}/>}</section>}</div>

</div>;

}

