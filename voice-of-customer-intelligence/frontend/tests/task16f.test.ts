import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {calendarMonths,lineSegments,percent} from "../src/lib/demo/visualization.ts";
import type {Comparison} from "../src/lib/demo/descriptive.ts";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {researchFiles,researchExportCatalog,readResearchExport} from "../src/lib/demo/research-exports.ts";
import {POST} from "../src/app/api/demo/data/route.ts";
import {guestSessions} from "../src/lib/demo/sessions.ts";
const row=(label:string,records=3):Comparison=>({label,records,complaints:1,complaint_share_pct:records?100/records:null,sentiments:{negative:records},average_rating:null,valid_rating_denominator:0});

test("calendar ranges preserve absent months and line gaps without inventing zero records",()=>{
 const rows=[row("2025-03",4),row("2025-01"),row("2026-03",5)];
 const all=calendarMonths(rows,"all");assert.equal(all.length,15);assert.equal(all[0].label,"2025-01");assert.equal(all[1].row,null);assert.equal(all[2].row?.records,4);
 const recent=calendarMonths(rows,"12");assert.equal(recent.length,12);assert.equal(recent[0].label,"2025-04");assert.equal(recent.at(-1)?.label,"2026-03");
 assert.equal(calendarMonths(rows,"24").length,15);
 const custom=calendarMonths(rows,"custom","2025-01","2025-03");assert.deepEqual(lineSegments(custom,r=>r.records,i=>i,n=>n),["M0,3","M2,4"]);
 assert.equal(calendarMonths(rows,"custom","2025-05","2025-01").length,0);assert.equal(calendarMonths([],"all").length,0);
 assert.equal(calendarMonths([row("2025-01",0)],"all")[0].row?.records,0);assert.equal(percent(0,0),"Unavailable");
});

test("prepared research downloads require exact snapshot lineage and preserve original file bytes",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const report=saved.bundle.result.report;
 const catalog=await researchExportCatalog(report);assert.equal(catalog.length,8);assert.ok(catalog.every(item=>item.available&&item.bytes&&item.snapshot===report.discovery.snapshot_id));
 for(const file of researchFiles){const result=await readResearchExport(report,file.id);assert.ok(result);const original=await readFile(`../artifacts/research/task16a-current/${file.file}`);assert.equal(createHash("sha256").update(result.bytes).digest("hex"),createHash("sha256").update(original).digest("hex"));}
 const changed=structuredClone(report);changed.discovery.snapshot_id="unmatched";assert.ok((await researchExportCatalog(changed)).every(item=>!item.available&&item.bytes===null));assert.equal(await readResearchExport(changed,"summary"),null);
 const mismatch=structuredClone(report);mismatch.analysis.record_count=1;assert.equal(await readResearchExport(mismatch,"summary"),null);
 assert.equal(await readResearchExport(report,"../../private"),null);
 const presentation=await readResearchExport(report,"presentation");assert.ok(presentation);assert.ok(!presentation.bytes.includes(Buffer.from('"original_feedback"')));assert.ok(!presentation.bytes.includes(Buffer.from('"record_id"')));
});

test("report catalog and downloads retain session, Origin, revision and filename restrictions",async()=>{
 process.env.VOC_LOCAL_DEMO="true";process.env.VOC_LOOPBACK_TOKEN="design-test";
 const id=guestSessions.create(),other=guestSessions.create();
 const req=(session:string,body:object,origin="http://localhost:3000")=>new Request("http://localhost:3000/api/demo/data",{method:"POST",headers:{host:"localhost:3000",origin,"x-voc-loopback":"design-test",cookie:`voc_guest=${session}`,"Content-Type":"application/json"},body:JSON.stringify(body)});
 try{
  const saved=await loadAnalysis();assert.ok(saved);await guestSessions.run(id,async()=>saved.bundle,true,true);const revision=guestSessions.questionState(id).revision;
  const before=guestSessions.read(id);const response=await POST(req(id,{action:"research-catalog",revision}));assert.equal(response.status,200);assert.equal((await response.json()).catalog.filter((r:{available:boolean})=>r.available).length,8);
  const download=await POST(req(id,{action:"research-export",revision,artifact:"summary"}));assert.equal(download.status,200);assert.equal(download.headers.get("Cache-Control"),"no-store");assert.match(download.headers.get("Content-Disposition")??"",/executive_research_summary.md/);assert.equal(download.headers.get("X-Content-Type-Options"),"nosniff");assert.ok((await download.text()).length>0);
  assert.equal((await POST(req("invalid",{action:"research-catalog",revision}))).status,401);
  assert.equal((await POST(req(other,{action:"research-export",revision,artifact:"summary"}))).status,409);
  assert.equal((await POST(req(id,{action:"research-export",revision,artifact:"summary"},"https://evil.test"))).status,403);
  assert.equal((await POST(req(id,{action:"research-export",revision:"old",artifact:"summary"}))).status,409);
  assert.equal((await POST(req(id,{action:"research-export",revision,artifact:"../research_evidence.csv"}))).status,409);
  assert.deepEqual(guestSessions.read(id),before);
 }finally{guestSessions.reset(id);guestSessions.reset(other);}
});
