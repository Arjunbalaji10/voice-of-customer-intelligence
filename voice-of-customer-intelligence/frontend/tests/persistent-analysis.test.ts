import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, copyFile, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { loadAnalysis, saveAnalysis } from "../src/lib/demo/persistent-analysis.ts";
import { POST as restore } from "../src/app/api/demo/discovery/saved/route.ts";
import { POST as questions } from "../src/app/api/demo/questions/route.ts";
import { POST as search } from "../src/app/api/demo/query/route.ts";
import { POST as data } from "../src/app/api/demo/data/route.ts";
import { completeReport } from "../src/lib/demo/session-data.ts";
import { guestSessions } from "../src/lib/demo/sessions.ts";

process.env.VOC_LOCAL_DEMO="true";process.env.VOC_LOOPBACK_TOKEN="persistence-test";
const request=(id:string,body:object={})=>new Request("http://localhost:3000/api/demo/discovery/saved",{method:"POST",headers:{host:"localhost:3000",origin:"http://localhost:3000","x-voc-loopback":"persistence-test",cookie:`voc_guest=${id}`,"Content-Type":"application/json"},body:JSON.stringify(body)});

test("real saved analysis survives process restart and restores without Python",{timeout:60000},async()=>{
  const script=`
    import {POST} from './src/app/api/demo/discovery/saved/route.ts';
    import {guestSessions} from './src/lib/demo/sessions.ts';
    const id=guestSessions.create();
    const request=()=>new Request('http://localhost:3000/api/demo/discovery/saved',{method:'POST',headers:{host:'localhost:3000',origin:'http://localhost:3000','x-voc-loopback':'persistence-test',cookie:'voc_guest='+id,'Content-Type':'application/json'},body:'{}'});
    const start=performance.now();const cold=await POST(request());const first=await cold.json();const coldMs=performance.now()-start;
    if(cold.status!==200||!first.available||typeof first.outdated!=='boolean')throw new Error('Saved analysis not ready');
    const warmStart=performance.now();const warm=await POST(request());const second=await warm.json();
    if(second.report.revision!==first.report.revision||second.outdated!==first.outdated)throw new Error('Unexpected restore commit');
    console.log(JSON.stringify({cold_ms:coldMs,warm_ms:performance.now()-warmStart,records:first.report.analysis.record_count}));
  `;
  const results=[];
  for(let restart=0;restart<2;restart++)results.push(JSON.parse(execFileSync(process.execPath,["--experimental-strip-types","--input-type=module"],{input:script,encoding:"utf8",windowsHide:true,timeout:30000,env:{...process.env,VOC_PYTHON_PATH:"missing-python-discovery-must-not-start"}})));
  assert.equal(results[0].records,results[1].records);
  console.log(JSON.stringify({saved_dashboard_process_restart_measurements:results}));
});

test("restored real evidence supports Ask AI, semantic search and full export",{timeout:60000},async()=>{
  process.env.VOC_PYTHON_PATH=path.resolve("../.venv/Scripts/python.exe");
  const id=guestSessions.create();
  try {
    const response=await restore(request(id));const value=await response.json();
    assert.equal(response.status,200,JSON.stringify(value));
    const revision=value.report.revision;
    const answer=await questions(request(id,{question:"How many reviews are negative?",revision}));
    assert.equal(answer.status,200,await answer.clone().text());
    assert.equal((await answer.json()).metrics.analyzed_reviews,value.report.analysis.record_count);
    const hits=await search(request(id,{query:"late repair",complaints_only:true,revision}));
    assert.equal(hits.status,200);assert.ok((await hits.json()).hits.length);
    const full=await completeReport(value.report,async(_url,options)=>data(request(id,JSON.parse(String(options?.body)))));
    assert.equal(full.analysis.records.length,value.report.analysis.record_count);
    assert.equal(full.customer_research?.questions.length,8);
    console.log(JSON.stringify({restored_ask_search_exports_verified:true,exported_records:full.analysis.records.length}));
  }finally{guestSessions.reset(id);}
});

test("atomic persistence preserves success on invalid/aborted writes; stale data stays visible",{timeout:60000},async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"voc-persist-test-"));
  const original=process.env.VOC_ANALYSIS_STORE_DIRECTORY;
  const file=path.join(directory,"analysis.bin");
  await copyFile(path.resolve(original || "../.cache/discovery","analysis.bin"),file);
  process.env.VOC_ANALYSIS_STORE_DIRECTORY=directory;
  const id=guestSessions.create();
  try{
    const saved=(await loadAnalysis())!;const before=await readFile(file);
    await assert.rejects(()=>saveAnalysis({...saved.bundle,normalized:Buffer.from("invalid")},saved.key));
    await assert.rejects(()=>saveAnalysis(saved.bundle,saved.key,AbortSignal.abort()));
    assert.deepEqual(await readFile(file),before);
    await saveAnalysis(saved.bundle,"outdated-model-or-configuration-key");
    const response=await restore(request(id));const value=await response.json();
    assert.equal(response.status,200);assert.equal(value.outdated,true);assert.equal(value.available,true);
    assert.equal(value.report.analysis.record_count,saved.bundle.result.report.analysis.record_count);
    await writeFile(file,"broken");
    await assert.rejects(()=>loadAnalysis());
  }finally{guestSessions.reset(id);if(original)process.env.VOC_ANALYSIS_STORE_DIRECTORY=original;else delete process.env.VOC_ANALYSIS_STORE_DIRECTORY;await rm(directory,{recursive:true,force:true});}
});
