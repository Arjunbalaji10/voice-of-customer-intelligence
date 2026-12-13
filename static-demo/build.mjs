import {build} from 'esbuild';
import {readFile,writeFile,mkdir,copyFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const repo=path.resolve(root,'..');
const app=path.join(repo,'voice-of-customer-intelligence');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifestBytes=await readFile(path.join(repo,'PUBLICATION_MANIFEST.txt'));
if(hash(manifestBytes)!=='d46bbbbb6fbab546ca0aab777b3cdc58a463ac178d5bc2fadc089c4b172c9915')throw new Error('Release manifest changed');
const approved=new Map(manifestBytes.toString('utf8').split(/\r?\n/).flatMap(line=>{const match=/^([a-f0-9]{64})  \d+  (.+)$/.exec(line);return match?[[match[2],match[1]]]:[];}));
async function approvedBytes(relative){const bytes=await readFile(path.join(repo,relative));if(hash(bytes)!==approved.get(relative))throw new Error('Approved source hash mismatch: '+relative);return bytes;}
const snapshot=await approvedBytes('voice-of-customer-intelligence/fixtures/reports/synthetic_dashboard.json');
const evaluation=await approvedBytes('voice-of-customer-intelligence/artifacts/evaluation/20261208T185836Z-bd0438959835.json');
const markdown=await approvedBytes('voice-of-customer-intelligence/artifacts/evaluation/20261208T185836Z-bd0438959835.md');
const report=JSON.parse(snapshot),benchmark=JSON.parse(evaluation);
if(report.scope.source_id!=='synthetic-uc-demo'||!report.analysis.records.every(record=>record.model_input.startsWith('[SYNTHETIC]'))||benchmark.dataset.dataset_type!=='synthetic')throw new Error('Synthetic source validation failed');
const policyBytes=await readFile(path.join(root,'authorization/real-review-publication.json'));
const policy=JSON.parse(policyBytes);
if(policy.decision!=='approved_public_aggregates_only'||policy.publication_scope.raw_review_text!==false||policy.publication_scope.personal_identifiers!==false)throw new Error('Aggregate publication approval missing');
for(const [relative,digest] of Object.entries(policy.approved_artifacts)){
 const file=path.resolve(root,relative);
 if(!file.startsWith(root+path.sep)||hash(await readFile(file))!==digest)throw new Error('Approved aggregate artifact changed: '+relative);
}
const realBytes=await readFile(path.join(root,'data/real-review-aggregate.json'));
const real=JSON.parse(realBytes);
if(real.dataset_type!=='real'||real.source_sha256!==policy.source.local_sha256||Object.values(real.sentiment_counts).reduce((sum,n)=>sum+n,0)!==real.analyzed_reviews||real.complaint_count>real.analyzed_reviews)throw new Error('Real aggregate reconciliation failed');
const forbiddenKeys=new Set(['quote','model_input','record_id','record_ids','embedding','representative_feedback','original_text','review_title','review_comment','external_record_id','author','provenance']);
function aggregateOnly(value){if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){if(forbiddenKeys.has(key))throw new Error('Review-level field in public aggregate: '+key);aggregateOnly(item);}}
aggregateOnly(real);
const out=path.join(root,'dist');
if(path.dirname(out)!==root||path.basename(out)!=='dist')throw new Error('Unsafe output path');
await rm(out,{recursive:true,force:true});
await mkdir(path.join(out,'fonts'),{recursive:true});
await mkdir(path.join(out,'downloads'),{recursive:true});
const result=await build({absWorkingDir:root,entryPoints:['src/main.tsx'],outdir:'dist/assets',bundle:true,minify:true,jsx:'automatic',target:['es2022'],platform:'browser',format:'esm',metafile:true,nodePaths:[path.join(root,'node_modules')],external:['/fonts/*'],define:{'process.env.NODE_ENV':'"production"'},logLevel:'info'});
const forbidden=Object.keys(result.metafile.inputs).filter(name=>/node:|lib\/server|lib\/supabase|scripts\/guest-server|demo\/sessions\.ts/.test(name));
if(forbidden.length)throw new Error('Unexpected backend input: '+forbidden.join(', '));
for(const name of ['inter-variable.ttf','ibm-plex-sans-variable.ttf','INTER-OFL.txt','IBM-PLEX-OFL.txt'])await copyFile(path.join(app,'frontend/public/fonts',name),path.join(out,'fonts',name));
await copyFile(path.join(app,'frontend/public/uc-monogram.svg'),path.join(out,'uc-monogram.svg'));
await writeFile(path.join(out,'downloads/synthetic-snapshot.json'),snapshot);
await writeFile(path.join(out,'downloads/synthetic-evaluation.json'),evaluation);
await writeFile(path.join(out,'downloads/synthetic-evaluation.md'),markdown);
await writeFile(path.join(out,'downloads/real-review-aggregate.json'),realBytes);
await writeFile(path.join(out,'downloads/publication-review.json'),policyBytes);
const html=await readFile(path.join(root,'index.html'),'utf8');
await writeFile(path.join(out,'index.html'),html);
await writeFile(path.join(out,'evaluation.html'),html);
console.log('Static-only build: '+real.analyzed_reviews+' real-review aggregates (default), '+report.analysis.records.length+' synthetic records (secondary); no runtime API or environment configuration.');
