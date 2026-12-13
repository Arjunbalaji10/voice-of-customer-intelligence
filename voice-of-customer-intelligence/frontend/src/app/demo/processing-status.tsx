"use client";
import {useEffect,useState} from "react";
import {stageLabels,type RunProgress} from "../../lib/demo/progress";
export default function ProcessingStatus({started,progress,hasPrevious}:{started:number;progress:RunProgress|null;hasPrevious:boolean}){
 const [now,setNow]=useState(started);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(timer);},[]);
 const stage=Object.values(progress?.stages??{}).find(s=>s?.status==="processing");
 return <section className="processing-status" role="status" aria-label="Discovery processing"><div className="processing-line"><span className="voc-spinner" aria-hidden="true"/><strong>{stage?stageLabels[stage.stage][1]:"Waiting for verified local processing status"}</strong><span className="elapsed">{Math.max(0,(now-started)/1000).toFixed(1)}s elapsed</span></div><div className="indeterminate-track" aria-hidden="true"><span/></div><p>Urban Company prepared feedback · {hasPrevious?"Previous successful snapshot remains available.":"No previous successful snapshot."} Keep this workspace open; local processing allows up to three minutes. No completion estimate is inferred.</p></section>;
}
