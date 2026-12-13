import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {loadHostedAggregate} from '../src/lib/demo/hosted-aggregate.ts';

test('approved real aggregate loads exact published results and fails closed for missing or altered artifacts',async()=>{
 const cwd=process.cwd();
 const aggregate=await loadHostedAggregate();
 assert.equal(aggregate.analyzed_reviews,218);
 assert.equal(aggregate.source_records,220);
 assert.equal(aggregate.complaint_count,95);
 assert.equal(aggregate.clusters.length,19);
 assert.deepEqual(aggregate.sentiment_counts,{negative:94,mixed:62,unknown:32,positive:26,neutral:4});
 assert.ok(Object.keys(aggregate.classifications).length);
 assert.ok(Object.keys(aggregate.pain_point_counts).length);
 assert.ok(aggregate.clusters.some(cluster=>cluster.recommendation));
 const root=await mkdtemp(path.join(tmpdir(),'voc-aggregate-'));
 try{
  const source=path.resolve(cwd,'../../static-demo');
  await mkdir(path.join(root,'app/frontend'),{recursive:true});
  await mkdir(path.join(root,'static-demo/authorization'),{recursive:true});
  await mkdir(path.join(root,'static-demo/data'),{recursive:true});
  await writeFile(path.join(root,'static-demo/authorization/real-review-publication.json'),await readFile(path.join(source,'authorization/real-review-publication.json')));
  process.chdir(path.join(root,'app/frontend'));
  await assert.rejects(loadHostedAggregate(),/ENOENT/);
  await writeFile(path.join(root,'static-demo/data/real-review-aggregate.json'),JSON.stringify({...aggregate,analyzed_reviews:240}));
  await assert.rejects(loadHostedAggregate(),/Approved aggregate validation failed/);
 }finally{process.chdir(cwd);await rm(root,{recursive:true,force:true});}
});
