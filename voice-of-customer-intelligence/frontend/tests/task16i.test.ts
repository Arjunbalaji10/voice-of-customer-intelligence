import {test} from "node:test";
import assert from "node:assert/strict";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {loadHistoricalEvaluation,loadResearchView} from "../src/lib/demo/research-view.ts";

test("missing current research never hides independent frozen evaluation weaknesses",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);
 const different={...saved.bundle.result.report,discovery:{...saved.bundle.result.report.discovery,snapshot_id:"a-new-analysis-without-prepared-research"}};
 assert.equal(await loadResearchView(different),null);
 const historical=await loadHistoricalEvaluation();
 assert.equal(historical.find(m=>m.label==="Sentiment accuracy")?.value,.28);
 assert.ok((historical.find(m=>m.label==="Complaint macro F1")?.value??1)<.51);
 assert.ok((historical.find(m=>m.label==="Strict Precision@5")?.value??1)<.24);
 assert.equal(historical.length,7);
});
