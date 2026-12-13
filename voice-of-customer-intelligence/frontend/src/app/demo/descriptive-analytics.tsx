"use client";
import type {Descriptive} from "../../lib/demo/descriptive";
import type {Report} from "../../lib/demo/report";
import type {ResearchView} from "../../lib/demo/research-view";
import {ComparisonPanel,MonthlyTrends,RatingOverview,SentimentStack,RankedBars} from "./charts";
import {number} from "../../lib/demo/visualization";
import {ResearchSignals} from "./research-panels";

export default function DescriptiveAnalytics({data,compact=false,report,research}:{data:Descriptive;compact?:boolean;report?:Report;research?:ResearchView|null}){
 if(compact)return <RatingOverview data={data}/>;
 return <div className="analytics-workspace"><div className="chart-pair"><RatingOverview data={data}/><section className="voc-panel"><p className="voc-eyebrow">MODEL-CODED FEEDBACK</p><h2>Customer sentiment distribution</h2>{report?<SentimentStack counts={report.analysis.sentiment_counts} total={data.analyzed_records}/>:<p>See the snapshot sentiment distribution on Dashboard.</p>}<p className="metric-note">Denominator: {number(data.analyzed_records)} analyzed reviews. Unknown is not neutral. Frozen synthetic sentiment accuracy: {research?.evaluation.find(e=>e.label==="Sentiment accuracy")?.value!==undefined?`${((research.evaluation.find(e=>e.label==="Sentiment accuracy")?.value??0)*100).toFixed(0)}%`:"see evaluation"}; not measured accuracy on this corpus.</p></section></div>
 <section className="voc-panel"><div className="panel-title"><div><p className="voc-eyebrow">COMPLAINT FREQUENCY</p><h2>Customer problem categories</h2></div><div className="stat-inline"><strong>{number(data.unique_complaint_records)}</strong><span>unique classified complaint records</span></div></div><p className="chart-caption">Unique records within each named complaint theme / {number(data.analyzed_records)} analyzed reviews. Themes overlap; do not add them as customers.</p><RankedBars rows={data.theme.map(r=>({label:r.label.replaceAll("_"," "),value:r.records}))} denominator={data.analyzed_records} scale="largest"/></section>
 <MonthlyTrends data={data}/>
 <ComparisonPanel title="Theme distribution and sentiment by theme" rows={data.theme} note="Named complaint themes overlap. Sentiment is the model-coded mix within each theme, not verified customer satisfaction."/>
 <ComparisonPanel title="Service category comparison" rows={data.service} note="Service mentions overlap; Unknown means no supported phrase match. Each complaint percentage uses that service cohort as its denominator."/>
 <div className="comparison-grid"><ComparisonPanel title="Source platform comparison" rows={data.source} note="Compare composition, not source quality. Platform audiences self-select; provenance can contain multiple memberships."/><ComparisonPanel title="Rating-group comparison" rows={data.rating_group} note="Recorded rating cohorts. Missing or unusable ratings remain a separate group; ratings and text sentiment can disagree."/></div>
 {report&&<ResearchSignals report={report}/>}
 </div>;
}
