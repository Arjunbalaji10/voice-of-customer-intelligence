import {test} from "node:test";
import assert from "node:assert/strict";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {loadResearchView} from "../src/lib/demo/research-view.ts";
test("research presentation binds to the exact snapshot and excludes original review payloads",async()=>{
  const saved=await loadAnalysis();assert.ok(saved);
  const research=await loadResearchView(saved.bundle.result.report);assert.ok(research);
  assert.equal(research.problems.length,7);
  assert.equal(research.problems.find(p=>p.problem_id==="scheduling")?.supporting_record_count,523);
  assert.equal(research.evaluation.find(p=>p.label==="Sentiment accuracy")?.value,.28);
  assert.ok(!JSON.stringify(research).includes('"original_feedback"'));
  assert.ok(!JSON.stringify(research).includes('"research_evidence"'));
  const changed=structuredClone(saved.bundle.result.report);changed.discovery.snapshot_id="different-snapshot";
  assert.equal(await loadResearchView(changed),null);
  const wrongCount=structuredClone(saved.bundle.result.report);wrongCount.analysis.record_count=1;
  assert.equal(await loadResearchView(wrongCount),null);
});
