import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
export type HostedAggregate={label:string;source_title:string;source_url:string;license:string;source_records:number;analyzed_reviews:number;complaint_count:number;complaint_rate:number;sentiment_counts:Record<string,number>;classifications:Record<string,number>;pain_point_counts:Record<string,number>;service_mentions:Record<string,number>;clusters:{key:string;topic:string;frequency:number;complaint_count:number;recurring:boolean;trend_status:string;emerging_candidate:boolean;recommendation:{action:string;evidence_count:number}|null}[];recurring_clusters:number;emerging_clusters:number;date_range:{start:string;end:string;basis:string};limitations:string[]};
export async function loadHostedAggregate():Promise<HostedAggregate>{
 const root=path.resolve(process.cwd(),'../../static-demo');
 const policy=JSON.parse(await readFile(path.join(root,'authorization/real-review-publication.json'),'utf8'));
 const bytes=await readFile(path.join(root,'data/real-review-aggregate.json'));
 if(policy.decision!=='approved_public_aggregates_only'||policy.publication_scope.raw_review_text!==false||createHash('sha256').update(bytes).digest('hex')!==policy.approved_artifacts['data/real-review-aggregate.json'])throw new Error('Approved aggregate validation failed');
 const data=JSON.parse(bytes.toString('utf8'));
 if(data.dataset_type!=='real'||Object.values(data.sentiment_counts).reduce<number>((sum,n)=>sum+Number(n),0)!==data.analyzed_reviews)throw new Error('Aggregate count validation failed');
 return data;
}
