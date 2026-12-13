import {test} from "node:test";
import assert from "node:assert/strict";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {loadDescriptive} from "../src/lib/demo/descriptive-server.ts";
test("descriptive data reconciles denominators and rejects stale snapshots",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const report=saved.bundle.result.report;
 const data=await loadDescriptive(report);assert.ok(data);
 assert.equal(data.rating.valid_denominator,5217);assert.equal(data.rating.coverage.missing,540);
 assert.equal(data.monthly.rows.reduce((n,r)=>n+r.records,0)+data.monthly.missing_month_records,5757);
 assert.equal(data.rating_group.reduce((n,r)=>n+r.records,0),5757);
 assert.equal(data.unique_complaint_records,1342);
 const changed=structuredClone(report);changed.discovery.snapshot_id="stale";assert.equal(await loadDescriptive(changed),null);
 assert.ok(!JSON.stringify(data).includes('"original_feedback"'));assert.ok(!JSON.stringify(data).includes('"record_id"'));
});
