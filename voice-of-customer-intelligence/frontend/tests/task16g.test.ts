import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import path from "node:path";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {groupedResearch} from "../src/lib/demo/grouped-research.ts";
import {researchQuestions,existingResearchQuestion} from "../src/lib/demo/research-questions.ts";
import {researchRequest,validResearchResult} from "../src/lib/demo/research-client.ts";
import {POST} from "../src/app/api/demo/research/route.ts";
import {guestSessions} from "../src/lib/demo/sessions.ts";
test("the complete original eight-question inventory is preserved, separate from the Golden Set",async()=>{
 const old=await readFile("src/app/demo/questions.tsx","utf8");assert.equal(researchQuestions.length,8);for(const q of researchQuestions)assert.ok(old.includes(q.question));assert.equal(existingResearchQuestion("Unmet customer needs")?.key,"needs");assert.equal(existingResearchQuestion("refund delay")?.key,undefined);
});
test("session recovery is bounded, restores only the public-to-this-local-session preloaded study and preserves errors",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const calls:string[]=[];let restored=0,sessionCalls=0;
 const fake:typeof fetch=async(input)=>{const url=String(input);calls.push(url);if(url.endsWith("/session")){sessionCalls++;return sessionCalls===1?Response.json({error:"Expired"},{status:401}):Response.json({hasNormalized:false});}if(url.endsWith("/saved"))return Response.json({available:true,...saved.bundle.result});return Response.json({reviews:[],matched:0,eligible:5757,duplicates_removed:0,method:"local"});};
 assert.ok(validResearchResult(await researchRequest({query:"refund",scope:"preloaded"},{fetcher:fake,onRestored:()=>{restored++;}})));assert.equal(sessionCalls,2);assert.equal(restored,1);assert.equal(calls.filter(c=>c.endsWith("/research")).length,1);
 let searches=0;const busy:typeof fetch=async(input)=>String(input).endsWith("/session")?Response.json({hasNormalized:true}):(searches++,Response.json({error:"Busy"},{status:429}));await assert.rejects(researchRequest({query:"refund"},{fetcher:busy}),/Wait for it to finish/);assert.equal(searches,1);
 assert.ok(!validResearchResult({reviews:[{text:"invented"}],matched:1,eligible:1,duplicates_removed:0}));
});
test("grouping uses exact cluster topics, distinct IDs, and investigation-specific sources",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const grouped=groupedResearch(saved.bundle);assert.ok(grouped);assert.equal(grouped.groups.length,7);
 const full=JSON.parse(gunzipSync(saved.bundle.archive).toString());const records=new Map<string,{complaints:{topic_ids:string[];aspects:unknown[]}}>(full.report.analysis.records.map((r:{record_id:string})=>[r.record_id,r]));
 for(const group of grouped.groups){const clusters=full.report.discovery.clusters.filter((c:{topic_id:string})=>c.topic_id===group.topic);const members=new Set<string>(clusters.flatMap((c:{record_ids:string[]})=>c.record_ids));assert.equal(group.related_records,members.size);const complaints=[...members].filter(id=>records.get(id)!.complaints.aspects.length&&records.get(id)!.complaints.topic_ids.includes(group.topic));assert.equal(group.complaint_records,complaints.length);assert.ok(group.evidence_ids.every(id=>complaints.includes(id)));for(const source of group.sources)assert.ok(source.count<=group.affected_records);}
 const conduct=grouped.groups.find(g=>g.topic==="conduct")!;assert.equal(conduct.affected_records,308);assert.equal(conduct.sources.find(s=>s.source==="google_play")?.count,289);assert.notEqual(289/308,5072/5757);
 const changed={...saved.bundle,result:{...saved.bundle.result,report:{...saved.bundle.result.report,discovery:{...saved.bundle.result.report.discovery,snapshot_id:"different"}}}};assert.equal(groupedResearch(changed),null);
});
test("all original question recipes return saved cohorts and full original examples without generation",async()=>{
 process.env.VOC_LOCAL_DEMO="true";process.env.VOC_LOOPBACK_TOKEN="task16g";process.env.VOC_PYTHON_PATH=path.resolve("../.venv/Scripts/python.exe");
 const id=guestSessions.create();const saved=await loadAnalysis();assert.ok(saved);const full=JSON.parse(gunzipSync(saved.bundle.archive).toString());
 const request=(body:object)=>new Request("http://localhost:3000/api/demo/research",{method:"POST",headers:{host:"localhost:3000",origin:"http://localhost:3000","x-voc-loopback":"task16g",cookie:`voc_guest=${id}`,"Content-Type":"application/json"},body:JSON.stringify(body)});
 try{await guestSessions.run(id,async()=>saved.bundle,true,true);for(const q of researchQuestions){const response=await POST(request({query:q.question,research_key:q.key,scope:"preloaded",mode:"hybrid",limit:5,filters:{}}));assert.equal(response.status,200,await response.clone().text());const value=await response.json();const existing=full.report.customer_research.questions.find((item:{key:string})=>item.key===q.key);assert.equal(value.aggregate.supporting_records,existing.supporting_records);assert.equal(value.aggregate.denominator,5757);assert.ok(validResearchResult(value));for(const r of value.reviews){assert.equal(r.score,null);assert.equal(r.text,full.report.analysis.records.find((record:{record_id:string})=>record.record_id===r.id).original_feedback);}}
 const ordinary={query:"refund",scope:"preloaded",mode:"hybrid",limit:5,filters:{}};assert.equal((await POST(request({...ordinary,complaints_only:"true"}))).status,400);assert.equal((await POST(request({...ordinary,research_key:"made-up"}))).status,400);assert.equal((await POST(request({...ordinary,evidence_ids:Array(9).fill("x")}))).status,400);
 const evidence=groupedResearch(saved.bundle)!.groups[0].evidence_ids;const response=await POST(request({...ordinary,evidence_ids:evidence}));assert.equal(response.status,200);assert.ok((await response.json()).reviews.length>0);
 }finally{guestSessions.reset(id);}
});
async function readFrozen(file:string){
 for(let attempt=0;;attempt++){try{return await readFile(file);}catch(error){if((error as NodeJS.ErrnoException).code!=="EPERM"||attempt>=3)throw error;await new Promise(resolve=>setTimeout(resolve,50));}}
}
test("Golden Set scored-file hashes, size and frozen status still match their original manifest",async()=>{
 const root="../fixtures/evaluation/golden_set/",manifest=JSON.parse((await readFrozen(root+"manifest.json")).toString("utf8"));assert.equal(manifest.record_count,50);assert.equal(manifest.freeze_status,"frozen");assert.equal(manifest.review_method,"single_human_ai_assisted");for(const [file,hash] of Object.entries(manifest.hashes))assert.equal(createHash("sha256").update(await readFrozen(root+file)).digest("hex"),hash);const labels=JSON.parse((await readFrozen(root+"labels.json")).toString("utf8"));assert.equal(Object.keys(labels).length,50);assert.equal(JSON.parse((await readFrozen(root+"queries.json")).toString("utf8")).length,24);
});
