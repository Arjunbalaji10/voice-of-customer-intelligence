"use client";



import BrowserUpload from "./browser-upload";
import AggregateView from "./hosted-aggregate";
import type {HostedAggregate} from "../../lib/demo/hosted-aggregate";
import "./hosted.css";
import { useRouter } from "next/navigation";

import ProcessingStatus from "./processing-status";

import GoldenEvals from "./golden-evals";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";

import { analyzedCount, dashboardMetrics, type Report } from "@/lib/demo/report";

import { ExecutiveSummary, ReportActions, SemanticSearch } from "./enhancements";

import DiscoveryWorkspace,{GroupedInvestigations,DiscoverySummary} from "./discovery-workspace";

import type {GroupedResearch} from "../../lib/demo/grouped-research";

import type {SavedResearchSession} from "../../lib/demo/research-client";

import type {SupportingSearch} from "./research-assistant";

import Questions from "./research-assistant";

import { ensureGuestSession } from "../../lib/demo/browser-upload";

import { isDashboard } from "../../lib/demo/report";

import { CLIENT_MS } from "../../lib/demo/capacity";

import CustomerResearch from "./customer-research";

import type { RunProgress } from "../../lib/demo/progress";

import "./dashboard.css";

import "./sections.css";

import Executive, { type Coverage } from "./executive";

import Recommendations from "./recommendations";

import type {Descriptive} from "../../lib/demo/descriptive";

import {DataSources,HowItWorks} from "./transparency";

import DescriptiveAnalytics from "./descriptive-analytics";

import type {SourceTransparency} from "../../lib/demo/source-transparency";

import WorkspaceNav,{workspaceSections} from "./workspace-nav";

import LimitationsPanel from "./limitations-panel";

import "./premium.css";

import "./experience.css";

import "./design-system.css";

import "./final-design.css";

import "./interaction-refinement.css";

import "./task16m.css";

import "./task16n.css";

import "./task16o.css";

import "./task16p.css";

import type {ResearchView} from "../../lib/demo/research-view";

import {ResearchRecommendations} from "./research-panels";

import {displayDate} from "../../lib/demo/research-display";



export default function Demo({ hostedAggregate=null, initialReport, initialCompletedAt, coverage, research, descriptive, sources, grouped, evaluation=[] }: { hostedAggregate?:HostedAggregate|null; evaluation?:ResearchView["evaluation"]; grouped?:GroupedResearch|null; sources:SourceTransparency|null; initialReport: Report | null; initialCompletedAt: string; research:ResearchView|null; descriptive:Descriptive|null; coverage: { counts: Record<string,number>; sources: Record<string,number>; reasons: Record<string,number> } | null }) {

  const router=useRouter();
  const [hostedSelection,setHostedSelection]=useState("aggregate");
  const aggregateSelected=!!hostedAggregate&&hostedSelection==="aggregate";

  const [refreshing,startRefresh]=useTransition();

  const liveGuard=useRef(false),reloadGuard=useRef(false);

  const [reloading,setReloading]=useState(false),[processingStarted,setProcessingStarted]=useState(0);

  const [activeSection,setActiveSection] = useState("#overview");

  const [assistantOpened,setAssistantOpened]=useState(false);

  useLayoutEffect(()=>{window.scrollTo({top:0,behavior:"instant"});},[activeSection]);

  if(activeSection==="#ask-ai"&&!assistantOpened)setAssistantOpened(true);

  useEffect(() => {

    const previous=history.scrollRestoration;history.scrollRestoration="manual";let frame=0;

    const update=()=>{const hash=window.location.hash || "#overview";setActiveSection(hash.startsWith("#issue") ? "#discovery" : workspaceSections.some(([destination])=>destination===hash)?hash:"#overview");cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>window.scrollTo({top:0,behavior:"instant"}));};

    update();window.addEventListener("hashchange",update);window.addEventListener("popstate",update);

    return ()=>{window.removeEventListener("hashchange",update);window.removeEventListener("popstate",update);cancelAnimationFrame(frame);history.scrollRestoration=previous;};

  },[]);

  const [snapshotVersion, setSnapshotVersion] = useState(0);

  const [activeCoverage,setActiveCoverage] = useState<Coverage|null>(coverage);

  const [report, setReport] = useState<Report | null>(initialReport);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [loading, setLoading] = useState(false);

  const [progress, setProgress] = useState<RunProgress | null>(null);

  useEffect(() => {

    if (!loading) return;

    let stopped = false;

    let pending = false;

    const timer = setInterval(async () => {

      if (pending) return;

      pending = true;

      try {

        const response = await fetch("/api/demo/progress", {method:"POST", signal:AbortSignal.timeout(2000)});

        const value = await response.json();

        if (!stopped && response.ok) setProgress(value.progress);

      } catch { /* The analysis request reports terminal errors. */ }

      finally { pending = false; }

    }, 750);

    return () => { stopped = true; clearInterval(timer); };

  }, [loading]);

  const [questionBusy, setQuestionBusy] = useState(false);

  const [supportingSearch,setSupportingSearch]=useState<SupportingSearch|null>(null);

  const [lastSuccess, setLastSuccess] = useState(initialCompletedAt);

  const [initializing, setInitializing] = useState(true);

  const [analysisStatus, setAnalysisStatus] = useState(initialReport ? "Validated saved analysis ready" : "Loading saved analysis...");

  const [executionChanged,setExecutionChanged]=useState(false);

  useEffect(() => {

    let active = true;

    void (async () => {

      try {

        const signal=AbortSignal.timeout(CLIENT_MS);

        const session=await ensureGuestSession(fetch,signal);

        if(!session.ok){const failure=await session.json();throw new Error(failure.error || `Session initialization failed (${session.status}). Use the trusted guest launcher with VOC_LOCAL_DEMO=true.`);}

        if(!active)return;

        const response=await fetch("/api/demo/discovery/saved",{method:"POST",signal,headers:{"Content-Type":"application/json"},body:"{}"});

        const value=await response.json();

        if(!response.ok)throw new Error(value.error || "Saved analysis could not be loaded.");

        if(!active)return;

        if(value.available){

          if(!isDashboard(value.report))throw new Error("Saved report failed validation.");

          setReport(value.report);setSnapshotVersion(v=>v+1);

          setActiveCoverage({counts:value.import.counts,sources:value.import.source_breakdown,reasons:value.import.filter_reasons ?? {}});

          setLastSuccess(value.local_measurements.completed_at);

        }

        setExecutionChanged(value.outdated===true);

        setAnalysisStatus(value.outdated?"Saved study available; inspect snapshot details":value.status);

      }catch(error){if(active){setError(error instanceof Error?error.message:"Interactive session unavailable.");setAnalysisStatus("Interactive session unavailable; saved snapshot retained when available");}}

      finally{if(active)setInitializing(false);}

    })();

    return ()=>{active=false;};

  }, []);

  const handleRestored=useCallback((value:SavedResearchSession)=>{

    setReport(value.report);setActiveCoverage({counts:value.import.counts,sources:value.import.source_breakdown,reasons:value.import.filter_reasons??{}});setLastSuccess(value.local_measurements?.completed_at??"");setError("");setExecutionChanged(value.outdated===true);setAnalysisStatus(value.outdated?"Saved study available; inspect snapshot details":"Saved research session restored");

  },[]);

  useEffect(()=>{const restore=(event:Event)=>{if(event instanceof CustomEvent&&isDashboard(event.detail?.report))handleRestored(event.detail);};window.addEventListener("research-session-restored",restore);return()=>window.removeEventListener("research-session-restored",restore);},[handleRestored]);

  function openSupporting(query:string,complaintsOnly:boolean,theme?:string){setSupportingSearch({id:Date.now(),query,complaintsOnly,theme});setActiveSection("#ask-ai");window.location.hash="ask-ai";window.scrollTo(0,0);}

  async function preloaded() {

    const signal=AbortSignal.timeout(CLIENT_MS);

    if (!(await ensureGuestSession(fetch,signal)).ok) throw new Error("The local discovery session is unavailable.");

    const response=await fetch("/api/demo/discovery",{method:"POST",signal,headers:{"Content-Type":"application/json"},body:"{}"});

    const value=await response.json();

    if(!response.ok || !isDashboard(value.report))throw new Error(value.error ?? "Discovery failed validation.");

    return {report:value.report as Report,reused:value.reused===true,completedAt:value.local_measurements?.completed_at,counts:value.import?.counts,coverage:{counts:value.import.counts,sources:value.import.source_breakdown,reasons:value.import.filter_reasons ?? {}}};

  }

  const metrics = report ? dashboardMetrics(report) : null;



  async function load() {

    if(liveGuard.current || loading || initializing || questionBusy || reloading || refreshing)return;

    liveGuard.current=true;setProcessingStarted(Date.now());

    setLoading(true);setProgress(null);setError("");setMessage("");

    try{

      const result=await preloaded();

      setReport(result.report);setSnapshotVersion(v=>v+1);

      setActiveCoverage(result.coverage);

      setLastSuccess(result.completedAt || new Date().toISOString());

      setAnalysisStatus("Analysis ready");

      setExecutionChanged(false);

      setMessage(result.reused ? "Discovery results are up to date." : `Discovery complete: ${analyzedCount(result.report)} feedback records analyzed. ${result.counts?.duplicate ?? 0} duplicates removed; ${result.counts?.rejected ?? 0} records excluded.`);

    }catch(error){setError(error instanceof Error&&(error.name==="TimeoutError"||error.name==="AbortError")?"Discovery reached its time limit. Previous successful analysis retained. Allow local processing to stop before retrying.":error instanceof Error?error.message:"Discovery failed.");setAnalysisStatus("Reanalysis failed; previous successful result retained");}

    finally{liveGuard.current=false;setLoading(false);}

  }

  const snapshot=report?.discovery.snapshot_id;

  const needsSync=!!snapshot&&(grouped?.snapshot!==snapshot||research?.snapshot_id!==snapshot||descriptive?.snapshot_id!==snapshot);

  async function reloadLatest(){

    if(reloadGuard.current||loading||initializing||questionBusy)return;

    reloadGuard.current=true;setReloading(true);setError("");

    try{const signal=AbortSignal.timeout(30000);const session=await ensureGuestSession(fetch,signal);if(!session.ok)throw Error("The local session could not be restored. Retry the latest-analysis reload.");const response=await fetch("/api/demo/discovery/saved",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",signal});const value=await response.json();if(!response.ok||!value.available||!isDashboard(value.report))throw Error(value.error??"No compatible saved analysis is available.");handleRestored(value);setMessage("Latest saved analysis loaded. Compatible views refresh together; missing prepared research remains explicitly unavailable.");startRefresh(()=>router.refresh());}

    catch(e){setError(e instanceof Error?e.message:"Latest analysis could not be loaded. Previous successful results retained.");}

    finally{reloadGuard.current=false;setReloading(false);}

  }

  return <main className="voc-dashboard" data-hosted={!!hostedAggregate} data-section={activeSection.slice(1)} onClick={event=>{if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const anchor=(event.target as HTMLElement).closest("a[href]");const hash=anchor?.getAttribute("href");if(!hash||![...workspaceSections.map(([destination])=>destination),"#issues"].includes(hash))return;event.preventDefault();if(location.hash!==hash)history.pushState(null,"",hash);setActiveSection(hash==="#issues"?"#discovery":hash);window.scrollTo({top:0,behavior:"instant"});}}>

    <WorkspaceNav active={activeSection} onChange={setActiveSection}/>

    <header className="workspace-header"><div><p className="voc-eyebrow">CUSTOMER INTELLIGENCE</p><h1>{({"#overview":"Customer intelligence, in perspective.","#analytics":"Customer Analytics","#research":"Customer Research","#discovery":"AI Discovery Engine","#ask-ai":"Research Assistant","#root-cause":"Root Cause Investigation","#recommendations":"Product Opportunities","#sources":"Data Sources","#how-it-works":"How It Works","#limitations":"Research Quality & Limitations","#golden-evals":"Golden Evals","#reports":"Reports & Exports"} as Record<string,string>)[activeSection]??"Customer Intelligence"}</h1><p>{({"#overview":"Understand the feedback. Inspect the evidence. Decide what to explore next.","#analytics":"Compare patterns, context and missingness across the collected feedback.","#research":"Separate what customers report from what the research can establish.","#discovery":"Optional local processing. Your last successful study stays available while it runs.","#ask-ai":"Find original reviews, then make your own research judgment.","#root-cause":"Move from observed friction to verifiable investigation questions.","#recommendations":"Evidence-led directions for interviews and product experiments.","#sources":"A transparent view of where this study’s evidence comes from.","#how-it-works":"From permitted feedback to inspectable research signals.","#limitations":"Know what is measured, what is inferred and what remains unknown.","#golden-evals":"Inspect the frozen synthetic evaluation reference and its measured limitations.","#reports":"Snapshot-aware downloads for private research and review."} as Record<string,string>)[activeSection]}</p></div><span className="workspace-context">Urban Company study<br/><small>Portfolio Project</small></span></header>

    {hostedAggregate&&<div className="hosted-dataset-picker"><label htmlFor="hosted-dataset">Dataset<select id="hosted-dataset" value={hostedSelection} disabled={loading||initializing||questionBusy} onChange={event=>{const value=event.target.value;setHostedSelection(value);setError("");if(value==="aggregate"){setActiveSection("#overview");window.location.hash="overview";}else{setReport(null);setActiveCoverage(null);if(value==="synthetic")void load();else{setActiveSection("#discovery");window.location.hash="discovery";}}}}><option value="aggregate">Real Urban Company Reviews — approved aggregates</option><option value="synthetic">Synthetic Dataset — live engine</option><option value="upload">Your authorized CSV — live engine</option></select></label><small role="status">{aggregateSelected?`Selected: Real Urban Company Reviews · ${hostedAggregate.analyzed_reviews} analyzed reviews · precomputed aggregates · live search and Ask AI unavailable`:hostedSelection==="synthetic"?"Selected: Synthetic Dataset · fictional reviews · live analysis, search and retrieval Ask AI":"Selected: Your authorized CSV · live analysis, search and retrieval Ask AI after upload"}</small></div>}
    {aggregateSelected&&hostedAggregate&&<AggregateView data={hostedAggregate} section={activeSection}/>}
    {!aggregateSelected&&<>
    {loading&&<ProcessingStatus key={processingStarted} started={processingStarted} progress={progress} hasPrevious={!!report}/>}

    <section className="snapshot-strip" aria-label="Analysis snapshot"><div><span className={`status-dot ${loading?"status-processing":executionChanged||error?"status-warning":""}`} aria-hidden="true"/><p role="status">{loading?"Reanalysis running · previous successful study retained":analysisStatus}</p></div><small>Analyzed <time dateTime={lastSuccess||undefined}>{lastSuccess?new Date(lastSuccess).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"Unknown"}</time></small><details><summary>Snapshot details</summary><p>Saved reports are validated for integrity before display. Research and analytics are shown only when their snapshot matches.</p>{executionChanged&&<p className="warning-note">The execution fingerprint includes prepared input hashes, processing code, directory and UTC date. It differs from this saved run; that does not establish that the source reviews changed. Rerun only when you need a new execution.</p>}<p>Prepared research: {research?.snapshot_id===report?.discovery.snapshot_id?"matches this report":"unavailable for this snapshot"}. Descriptive analytics: {descriptive?.snapshot_id===report?.discovery.snapshot_id?"matches this report":"unavailable for this snapshot"}.</p><code>{report?.discovery.snapshot_id??"Unavailable"}</code></details></section>

    {["#root-cause","#analytics","#research","#recommendations"].includes(activeSection)&&<section className="snapshot-sync" aria-label="Latest analysis synchronization"><div><strong>{grouped?.snapshot!==snapshot?"Newer analysis available; synchronize compatible views":needsSync?"Latest analysis loaded; prepared research requires a matching extraction":"Viewing the current compatible analysis"}</strong><p>Analyzed {displayDate(lastSuccess)}. {needsSync?"Prepared research may require a matching extraction. Older evidence is withheld.":"Counts and evidence share the same snapshot."}</p></div><button type="button" className="voc-button voc-secondary" disabled={loading||initializing||questionBusy||reloading||refreshing} onClick={()=>void reloadLatest()}>{reloading||refreshing?"Loading latest analysis...":"Reload Latest Analysis"}</button></section>}

    {activeSection==="#golden-evals"&&<div className="golden-evals-view"><GoldenEvals/></div>}

    {activeSection==="#sources" && <DataSources data={sources?.snapshot===report?.discovery.snapshot_id?sources:null}/>}

    {activeSection==="#how-it-works" && <HowItWorks/>}

    {activeSection==="#analytics" && <div id="analytics">{descriptive?.snapshot_id===report?.discovery.snapshot_id && descriptive && report ? <DescriptiveAnalytics data={descriptive} report={report} research={research?.snapshot_id===report.discovery.snapshot_id?research:null}/> : <section className="voc-panel"><h2>Analytics unavailable for the active snapshot</h2><p>Older aggregates are withheld. A new matching research extraction is required after reanalysis.</p></section>}</div>}

    <section id="discovery" className="voc-panel" aria-busy={loading}>

      <p className="voc-eyebrow">OPTIONAL LIVE DEMONSTRATION</p><h2>Analyze the prepared feedback locally.</h2><p>The dashboard opens a validated saved study. Running Discovery creates a new snapshot from the prepared data using the existing local pipeline. Runtime varies; allow up to 3 minutes.</p><p className="research-note">Prepared research and descriptive analytics remain tied to their original snapshot. After a new execution they may be unavailable until a matching research package is prepared. Previous metrics will never be substituted.</p>

      <button className="voc-button" disabled={loading || initializing || questionBusy} onClick={()=>{void load();}}>Run AI Discovery</button>

      <p role="status">{loading ? "Analysis running" : analysisStatus}</p>

      <p>Last successful analysis: {displayDate(lastSuccess)}</p>

    </section>

    {hostedAggregate&&hostedSelection==="upload"&&<section className="voc-panel"><h2>Analyze your authorized feedback</h2><p>Choose the actual dataset type and confirm processing authorization. Uploaded reviews stay in your browser session and are not added to public snapshots.</p><BrowserUpload onComplete={value=>{setReport(value);setSnapshotVersion(n=>n+1);setLastSuccess(new Date().toISOString());setAnalysisStatus("Your uploaded analysis is ready");}} onReset={()=>{setReport(null);setActiveCoverage(null);}} onBusyChange={setQuestionBusy} externalBusy={loading} sessionRevision={report?.revision}/></section>}
    <div aria-live="polite" role="status">{loading && <p className="voc-notice"><span className="voc-spinner" /> Processing and validating evidence… Large datasets may take up to three minutes. {report && "The previous report remains visible below."}</p>}{message && <p className="voc-success">{message}</p>}</div>

    {error && <p role="alert" className="voc-error">{error}{report && " The previous report is still displayed."}</p>}

    {loading && progress && <p className="voc-notice" aria-live="polite">{Object.values(progress.stages).filter(stage=>stage?.status === "processing" && stage.stage !== "upload").map(stage=>stage?.stage.replaceAll("_", " ")).join(" · ") || "Preparing feedback"} · {progress.elapsed.toFixed(1)} seconds</p>}

    <div id="ask-ai">{(activeSection==="#ask-ai"||assistantOpened) && !initializing && <Questions key={`questions-${snapshotVersion}`} report={report} disabled={loading || initializing} onBusyChange={setQuestionBusy} onRestored={handleRestored} initialRequest={supportingSearch} active={activeSection==="#ask-ai"} onRequestHandled={()=>setSupportingSearch(null)} />}</div>

    {!report && <section className="voc-empty"><span aria-hidden="true">↗</span><h2>Start with a customer perspective.</h2><p>Run Discovery above to explore sentiment, recurring issues and evidence-backed actions. </p></section>}

    {report && metrics && <>

      <Executive showTrends={activeSection==="#overview"} report={report} coverage={activeCoverage} descriptive={descriptive?.snapshot_id===report.discovery.snapshot_id?descriptive:null} research={research?.snapshot_id===report.discovery.snapshot_id?research:null}/>

      <div id="recommendations" aria-hidden="true"/>

      <div id="research"><CustomerResearch report={report} descriptive={descriptive?.snapshot_id===report.discovery.snapshot_id?descriptive:null} researchView={research?.snapshot_id===report.discovery.snapshot_id?research:null}/></div>

      <div data-view="recommendations">{research && research.snapshot_id===report.discovery.snapshot_id?<ResearchRecommendations research={research} report={report}/>:<section className="voc-panel"><h2>Opportunity research requires a matching extraction</h2><p>The latest saved analysis is loaded. Its current cluster suggestions remain available below; older consolidated opportunity evidence is withheld.</p><details><summary>Inspect current cluster suggestions</summary><ExecutiveSummary report={report}/><Recommendations report={report}/></details></section>}</div>

      <div id="reports" className="voc-section-heading"><h2>Research download center</h2></div>

      {activeSection==="#reports"&&<ReportActions key={`export-${snapshotVersion}`} report={report} />}

      {activeSection==="#discovery" && <div className="voc-section-heading"><h2>Discovery results</h2></div>}

      {activeSection==="#discovery"&&<DiscoverySummary report={report}/>}

      {activeSection==="#discovery" && <SemanticSearch report={report} research={research} onOpen={openSupporting} />}

      <div id="root-cause"><GroupedInvestigations report={report} research={research?.snapshot_id===report.discovery.snapshot_id?research:null} data={grouped&&grouped.snapshot===report.discovery.snapshot_id?grouped:null}/></div>

      <DiscoveryWorkspace report={report} research={research?.snapshot_id===report.discovery.snapshot_id?research:null} data={grouped&&grouped.snapshot===report.discovery.snapshot_id?grouped:null} onSearch={openSupporting}/>

      {activeSection==="#limitations"&&<LimitationsPanel evaluation={evaluation} report={report} research={research?.snapshot_id===report.discovery.snapshot_id?research:null} descriptive={descriptive?.snapshot_id===report.discovery.snapshot_id?descriptive:null} coverage={activeCoverage}/>}

    </>}

    </>}
    <footer className="voc-footer"><strong>Portfolio Project</strong><span>For research and educational purposes. Non-commercial and not monetized.</span></footer>

  </main>;

}
