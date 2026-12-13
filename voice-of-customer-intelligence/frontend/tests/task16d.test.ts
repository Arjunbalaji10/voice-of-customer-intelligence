import assert from 'node:assert/strict';
import test from 'node:test';
import {gzipSync,gunzipSync} from 'node:zlib';
import {loadAnalysis} from '../src/lib/demo/persistent-analysis.ts';
import {sourceTransparency} from '../src/lib/demo/source-transparency.ts';
test('source transparency reconciles active archive and does not expose review text',async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const data=await sourceTransparency(saved.bundle);assert.ok(data);assert.equal(data.snapshot,saved.bundle.result.report.discovery.snapshot_id);const imp=saved.bundle.result.import as {counts:Record<string,number>};assert.equal(data.sources.reduce((n,s)=>n+(s.input??0),0),imp.counts.uploaded);assert.equal(data.sources.reduce((n,s)=>n+(s.duplicates??0),0),imp.counts.duplicate);assert.equal(data.sources.reduce((n,s)=>n+(s.rejected??0),0),imp.counts.rejected);assert.equal(data.sources.reduce((n,s)=>n+s.accepted,0),imp.counts.accepted);assert.ok(!JSON.stringify(data).includes('original_text'));
 const full=JSON.parse(gunzipSync(saved.bundle.archive).toString());full.import.counts.uploaded++;assert.equal(await sourceTransparency({...saved.bundle,archive:gzipSync(JSON.stringify(full))}),null);
});
