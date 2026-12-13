import type {HostedAggregate} from './hosted-aggregate.ts';

export type AggregateEntry={label:string;value:string;metrics:string[];group:string};
const names:Record<string,string>={quality:'Service quality and rework',conduct:'Professional conduct',scheduling:'Appointment reliability',pricing:'Price clarity',booking:'Booking experience',refund:'Refund recovery',support:'Support access and resolution'};
export const aggregateQuestions=[
 'How many reviews were analyzed?',
 'What are the complaint count and share?',
 'What is the sentiment distribution?',
 'What are the published issue clusters?',
 'What are the published pain points?',
 'What are the published recommendation candidates?',
];
export function aggregateEntries(data:HostedAggregate):AggregateEntry[]{
 return [
  {group:'reviews',label:'Analyzed reviews',value:`${data.analyzed_reviews} analyzed from ${data.source_records} source rows.`,metrics:['analyzed_reviews','source_records']},
  {group:'complaints',label:'Classified complaint count and share',value:`${data.complaint_count} complaints; ${(data.complaint_rate*100).toFixed(2)}% of ${data.analyzed_reviews} analyzed reviews.`,metrics:['complaint_count','complaint_rate','analyzed_reviews']},
  ...Object.entries(data.sentiment_counts).map(([key,count])=>({group:'sentiment',label:`${key} sentiment`,value:`${count} reviews out of ${data.analyzed_reviews}.`,metrics:[`sentiment_counts.${key}`,'analyzed_reviews']})),
  ...Object.entries(data.pain_point_counts).map(([key,count])=>({group:'pain',label:`Pain point: ${names[key]??key}`,value:`${count} stored evidence spans. Counts can overlap and are not unique customers.`,metrics:[`pain_point_counts.${key}`]})),
  {group:'clusters',label:'Published issue clusters',value:`${data.clusters.length} clusters; ${data.recurring_clusters} recurring; ${data.emerging_clusters} emerging candidates.`,metrics:['clusters.length','recurring_clusters','emerging_clusters']},
  ...data.clusters.map((cluster,index)=>({group:'clusters',label:`Issue cluster ${index+1}: ${names[cluster.topic]??cluster.topic}`,value:`${cluster.frequency} related records; ${cluster.complaint_count} classified complaints. Cluster counts are not a distinct-customer total.`,metrics:[`clusters[${index}].topic`,`clusters[${index}].frequency`,`clusters[${index}].complaint_count`]})),
  {group:'recommendations',label:'Published recommendation candidates',value:`${data.clusters.filter(c=>c.recommendation).length} cluster-associated candidates. Templates can repeat; human validation is required.`,metrics:['clusters[*].recommendation (non-null count)']},
  ...data.clusters.flatMap((cluster,index)=>cluster.recommendation?[{group:'recommendations',label:`Recommendation for issue cluster ${index+1}: ${names[cluster.topic]??cluster.topic}`,value:`${cluster.recommendation.action} ${cluster.recommendation.evidence_count} supporting references; underlying reviews unavailable. Human validation is required.`,metrics:[`clusters[${index}].recommendation.action`,`clusters[${index}].recommendation.evidence_count`]}]:[]),
 ];
}
const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function searchAggregates(data:HostedAggregate,query:string):AggregateEntry[]{
 const terms=normalize(query.slice(0,120)).split(' ').filter(Boolean);
 if(!terms.length)return [];
 return aggregateEntries(data).filter(entry=>{const text=normalize(`${entry.label} ${entry.value} ${entry.metrics.join(' ')}`);return terms.every(term=>text.includes(term));});
}
export function answerAggregate(data:HostedAggregate,question:string){
 const groups=['reviews','complaints','sentiment','clusters','pain','recommendations'];
 const aliases:Record<string,string>={
  'analyzed review count':'reviews','how many reviews':'reviews','review count':'reviews',
  'complaint count':'complaints','complaint share':'complaints','how many complaints':'complaints','what is the complaint share':'complaints',
  'sentiment distribution':'sentiment','issue clusters':'clusters','pain points':'pain','recommendation candidates':'recommendations',
 };
 const key=normalize(question);const index=aggregateQuestions.findIndex(q=>normalize(q)===key);
 let group=index>=0?groups[index]:aliases[key];
 let sentiment:string|undefined;
 for(const name of Object.keys(data.sentiment_counts))if(key===`how many ${name} reviews`){group='sentiment';sentiment=name;}
 const entries=group?aggregateEntries(data).filter(entry=>entry.group===group&&(!sentiment||entry.metrics.includes(`sentiment_counts.${sentiment}`))):[];
 return {supported:entries.length>0,dataset:`${data.label} · approved aggregate · real-review-aggregate.json`,entries,message:entries.length?'Answer from published aggregate metrics only.':'Required evidence is unavailable in the approved aggregate for this question. Choose a supported question below. Review text, cross-tabulations, causal explanations and private-corpus results are unavailable.'};
}
