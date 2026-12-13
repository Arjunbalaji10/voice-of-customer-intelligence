import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {guestSessions} from "../src/lib/demo/sessions.ts";
test("private Task14A fallback reconciles input, source and rejection counts and restores matching evidence",async()=>{
  const previous=process.env.VOC_ANALYSIS_STORE_DIRECTORY;
  const directory=await mkdtemp(path.join(tmpdir(),"voc-task14b-"));
  process.env.VOC_ANALYSIS_STORE_DIRECTORY=directory;
  let id:string|undefined;
  try {
    const saved=await loadAnalysis();assert.ok(saved);
    const imported=saved.bundle.result.import as {counts:Record<string,number>;source_breakdown:Record<string,number>;filter_reasons:Record<string,number>};
    assert.deepEqual(imported.counts,{uploaded:12867,accepted:5757,duplicate:10,rejected:7100});
    assert.equal(Object.values(imported.source_breakdown).reduce((a,b)=>a+b,0),5757);
    assert.equal(Object.values(imported.filter_reasons).reduce((a,b)=>a+b,0),7100);
    id=guestSessions.create();
    await guestSessions.run(id,async()=>saved.bundle,true,true);
    assert.equal(guestSessions.questionState(id).snapshotId,saved.bundle.result.report.discovery.snapshot_id);
    assert.ok(guestSessions.archive(id));
    assert.equal(guestSessions.full(id).report.analysis.records.length,5757);
  }finally{if(id)guestSessions.reset(id);if(previous===undefined)delete process.env.VOC_ANALYSIS_STORE_DIRECTORY;else process.env.VOC_ANALYSIS_STORE_DIRECTORY=previous;await rm(directory,{recursive:true,force:true});}
});
