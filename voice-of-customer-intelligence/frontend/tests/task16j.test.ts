import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import path from "node:path";
import {createResearchPackage,researchZip} from "../src/lib/demo/research-package.ts";
import {loadAnalysis} from "../src/lib/demo/persistent-analysis.ts";
import {guestSessions} from "../src/lib/demo/sessions.ts";
import {POST} from "../src/app/api/demo/data/route.ts";

function unzip(bytes:Buffer){const result=spawnSync(path.resolve("../.venv/Scripts/python.exe"),["-c","import sys,io,zipfile,json; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; print(json.dumps({n:z.read(n).decode('utf-8') for n in z.namelist()}))"],{input:bytes,maxBuffer:2*1024*1024});assert.equal(result.status,0,result.stderr.toString());return JSON.parse(result.stdout.toString()) as Record<string,string>;}
test("aggregate ZIP opens in Python, reconciles hashes and excludes all original record identifiers",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const archive=await createResearchPackage(saved.bundle.result.report,saved.bundle.result.local_measurements?.completed_at),files=unzip(archive.bytes),manifest=JSON.parse(files['manifest.json']);
 assert.equal(Object.keys(files).length,9);assert.equal(manifest.included.length,7);assert.equal(manifest.unavailable.length,0);assert.equal(manifest.snapshot_id,saved.bundle.result.report.discovery.snapshot_id);assert.ok(Number.isFinite(Date.parse(manifest.generated_at)));
 for(const entry of manifest.included)assert.equal(createHash("sha256").update(files[entry.filename]).digest("hex"),entry.sha256);
 for(const filename of ['executive_research_summary.md','presentation_data.json'])assert.equal(files[filename],await readFile('../artifacts/research/task16a-current/'+filename,'utf8'));
 const full=JSON.parse(gunzipSync(saved.bundle.archive).toString()),text=Object.values(files).join('\n');for(const record of full.report.analysis.records)assert.ok(!text.includes(record.record_id));
 assert.ok(!text.includes('original_feedback'));assert.ok(!text.includes('model_input'));assert.ok(!files['research_evidence.csv']);assert.ok(!files['analysis.json']);assert.ok(files['README.md'].includes('Non-commercial'));
 const aggregate=JSON.parse(files['customer_intelligence_report.aggregate.json']);assert.equal(aggregate.counts.accepted,5757);assert.equal(aggregate.major_problems.find((p:{problem_id:string})=>p.problem_id==='scheduling').supporting_record_count,523);
});
test("missing prepared snapshot produces an honest metadata-only partial ZIP",async()=>{
 const saved=await loadAnalysis();assert.ok(saved);const report=structuredClone(saved.bundle.result.report);report.discovery.snapshot_id='new-snapshot-without-prepared-research';const archive=await createResearchPackage(report),files=unzip(archive.bytes),manifest=JSON.parse(files['manifest.json']);assert.deepEqual(Object.keys(files).sort(),['README.md','manifest.json']);assert.equal(manifest.unavailable.length,7);assert.equal(manifest.status,'partial');assert.equal(manifest.snapshot_id,report.discovery.snapshot_id);assert.equal(manifest.included.length,0);
 assert.throws(()=>researchZip([{name:'../private.csv',bytes:Buffer.from('secret')}]),/limits/);
});
test("package endpoint keeps origin, session, revision and active-operation guards",async()=>{
 process.env.VOC_LOCAL_DEMO='true';process.env.VOC_LOOPBACK_TOKEN='task16j';const id=guestSessions.create(),other=guestSessions.create();
 const request=(session:string,revision:unknown,origin='http://localhost:3000')=>new Request('http://localhost:3000/api/demo/data',{method:'POST',headers:{host:'localhost:3000',origin,'x-voc-loopback':'task16j',cookie:`voc_guest=${session}`,'Content-Type':'application/json'},body:JSON.stringify({action:'research-package',revision})});
 try{const saved=await loadAnalysis();assert.ok(saved);await guestSessions.run(id,async()=>saved.bundle,true,true);const revision=guestSessions.questionState(id).revision;
  assert.equal((await POST(request('invalid',revision))).status,401);assert.equal((await POST(request(other,revision))).status,409);assert.equal((await POST(request(id,'old'))).status,409);assert.equal((await POST(request(id,revision,'https://evil.test'))).status,403);
  const response=await POST(request(id,revision));assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/zip');assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');assert.equal(Object.keys(unzip(Buffer.from(await response.arrayBuffer()))).length,9);
  let release!:()=>void;const running=guestSessions.run(id,async()=>{await new Promise<void>(r=>{release=r;});return {normalized:Buffer.alloc(0),result:{}};},false);assert.equal((await POST(request(id,revision))).status,429);release();await running;
 }finally{guestSessions.reset(id);guestSessions.reset(other);}
});
