"use client";
import {useState} from 'react';
import type {HostedAggregate} from '../../lib/demo/hosted-aggregate';
import {aggregateQuestions,answerAggregate,searchAggregates,type AggregateEntry} from '../../lib/demo/aggregate-assistant';

export default function AggregateAssistant({data}:{data:HostedAggregate}){
 const [query,setQuery]=useState('');
 const [question,setQuestion]=useState('');
 const [asked,setAsked]=useState<string|null>(null);
 const hits=searchAggregates(data,query);
 const answer=asked===null?null:answerAggregate(data,asked);
 const dataset=`${data.label} · approved aggregate · real-review-aggregate.json`;
 const renderEntries=(entries:AggregateEntry[])=>entries.map(entry=><article className="opportunity-card" key={entry.metrics.join('|')}><h3>{entry.label}</h3><p>{entry.value}</p><small>Dataset: {dataset}<br/>Metrics: {entry.metrics.join(', ')}</small></article>);
 return <section className="voc-panel aggregate-assistant" aria-label="Aggregate evidence tools">
  <p className="research-note">Published statistics only. These tools do not retrieve individual reviews or use generative AI. For live review-level search and Ask AI, choose Synthetic Dataset or Your authorized CSV.</p>
  <h2>Aggregate Search</h2><p>Keyword search across published counts, sentiments, pain points, issue clusters and recommendation candidates.</p>
  <label htmlFor="aggregate-search">Search published aggregates</label><input id="aggregate-search" type="search" maxLength={120} value={query} onChange={event=>setQuery(event.target.value)}/>
  <div aria-live="polite">{query.trim()&&<><p>{hits.length?`${hits.length} published aggregate matches`:'Required evidence is unavailable: no published aggregate matches these keywords.'}</p>{renderEntries(hits)}</>}</div>
  <h2>Aggregate Q&amp;A</h2><p>Choose a supported question or enter its wording. Answers use only published metric fields; other questions return unavailable.</p>
  <form onSubmit={event=>{event.preventDefault();setAsked(question);}}><label htmlFor="aggregate-question">Question about published metrics</label><input id="aggregate-question" maxLength={300} value={question} onChange={event=>setQuestion(event.target.value)}/><button className="voc-button" type="submit" disabled={!question.trim()}>Answer from aggregates</button></form>
  <div className="aggregate-question-options">{aggregateQuestions.map(value=><button key={value} type="button" className="voc-button voc-secondary" onClick={()=>{setQuestion(value);setAsked(value);}}>{value}</button>)}</div>
  {answer&&<div role="status" aria-live="polite"><h3>Aggregate answer</h3><p>{answer.message}</p><p>Dataset: {answer.dataset}</p>{!answer.supported&&<p>Metric reference: none — no supported metric mapping for this question.</p>}{renderEntries(answer.entries)}</div>}
 </section>;
}
