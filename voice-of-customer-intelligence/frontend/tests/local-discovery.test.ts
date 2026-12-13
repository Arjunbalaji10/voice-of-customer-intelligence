import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { POST } from "../src/app/api/demo/discovery/route.ts";
import { POST as restore } from "../src/app/api/demo/discovery/saved/route.ts";
import { POST as questions } from "../src/app/api/demo/questions/route.ts";
import { POST as search } from "../src/app/api/demo/query/route.ts";
import { GuestSessions, guestSessions, INPUT_BYTES } from "../src/lib/demo/sessions.ts";
import { LOCAL_FILE_BYTES } from "../src/lib/demo/capacity.ts";
import { isDashboard, isReport } from "../src/lib/demo/report.ts";

process.env.VOC_LOCAL_DEMO = "true";
process.env.VOC_LOOPBACK_TOKEN = "local-preload-test";
process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
const request = (id: string, body: object = {}) => new Request("http://localhost:3000/api/demo/discovery", {method:"POST",
  headers:{host:"localhost:3000",origin:"http://localhost:3000","x-voc-loopback":"local-preload-test",cookie:`voc_guest=${id}`,"Content-Type":"application/json"},body:JSON.stringify(body)});

test("fixed local discovery: cold/cache, changed inputs, recovery, evidence, questions and search", {timeout:240000}, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "voc-local-fixture-"));
  const id=guestSessions.create();
  process.env.VOC_PRELOADED_DIRECTORY=directory;
  process.env.VOC_ANALYSIS_STORE_DIRECTORY=directory;
  try {
    assert.equal((await POST(request(id))).status,409);
    assert.equal((await POST(request(id,{file:"elsewhere"}))).status,400);
    execFileSync(process.env.VOC_PYTHON_PATH!,["-m","scripts.benchmark_preloaded",directory,"--records",process.env.VOC_PRELOAD_BENCHMARK === "true" ? "13000" : "100"],{cwd:path.resolve(".."),windowsHide:true});
    const started=performance.now();
    const cold=await POST(request(id)); const value=await cold.json();
    assert.equal(cold.status,200,JSON.stringify(value));
    const coldSeconds=(performance.now()-started)/1000;
    assert.ok(isDashboard(value.report));
    assert.equal(value.report.customer_research.questions.length,8);
    assert.ok(isReport(guestSessions.full(id).report));
    const cachedStart=performance.now();
    const cached=await (await restore(request(id))).json();
    const cachedSeconds=(performance.now()-cachedStart)/1000;
    assert.equal(cached.reused,true);
    assert.equal(cached.report.revision,value.report.revision);
    const revision=value.report.revision;
    const answer=await questions(request(id,{question:"How many reviews are negative?",revision}));
    assert.equal(answer.status,200,await answer.clone().text());
    assert.equal((await search(request(id,{query:"late AC repair",complaints_only:true,revision}))).status,200);
    const archive=guestSessions.archive(id)!;
    console.log(JSON.stringify({local_preloaded_benchmark:{cold_seconds:coldSeconds,cached_seconds:cachedSeconds,
      counts:value.import.counts,...value.local_measurements,dashboard_bytes:Buffer.byteLength(JSON.stringify(value)),archive_bytes:archive.length,
      expanded_bytes:Buffer.byteLength(JSON.stringify(guestSessions.full(id)))}}));
    await writeFile(path.join(directory,"invalid.csv"),"wrong,header\ninvalid,row\n");
    const failed=await POST(request(id));
    assert.equal(failed.status,422);
    assert.equal(guestSessions.questionState(id).revision,revision);
    assert.deepEqual(guestSessions.archive(id),archive);
    await rm(path.join(directory,"invalid.csv"));
    assert.equal((await (await restore(request(id))).json()).reused,true);
    // A content change invalidates the cache and commits a new successful revision.
    if(process.env.VOC_PRELOAD_BENCHMARK !== "true") {
      const file=path.join(directory,"google_play.csv");
      await writeFile(file,(await readFile(file,"utf8")).replace("arrived late","arrived very late"));
      const changed=await POST(request(id));
      const changedValue=await changed.json();
      assert.equal(changed.status,200,JSON.stringify(changedValue));
      assert.notEqual(changedValue.report.revision,revision);
      assert.notEqual(changedValue.reused,true);
    }
  } finally {
    guestSessions.reset(id); delete process.env.VOC_PRELOADED_DIRECTORY; delete process.env.VOC_ANALYSIS_STORE_DIRECTORY;
    await rm(directory,{recursive:true,force:true});
  }
});

test("portfolio page exposes only the preloaded discovery action",async()=>{
  const page=await readFile("src/app/demo/dashboard.tsx","utf8");
  assert.ok(page.includes("Run AI Discovery"));
  for(const control of ["BrowserUpload","Refresh Analysis","Choose File","Combined Analysis","VOC_APPROVED_DATASETS","DatasetNotice"]) assert.ok(!page.includes(control),control);
  const route=await readFile("src/app/api/demo/discovery/route.ts","utf8");
  assert.ok(!route.includes("dataset-authorization"));
  assert.ok(!route.includes("VOC_APPROVED_DATASETS"));
});

test("local canonical storage has a separate bounded budget; upload defaults stay unchanged",async()=>{
  const sessions=new GuestSessions();
  const id=sessions.create();
  try {
    const work=async()=>({normalized:Buffer.alloc(INPUT_BYTES+1),result:{}});
    await assert.rejects(()=>sessions.run(id,work),/resource limit/);
    await sessions.run(id,work,true,true);
    assert.equal(sessions.normalized(id)!.length,INPUT_BYTES+1);
    await assert.rejects(()=>sessions.run(id,async()=>({normalized:Buffer.alloc(LOCAL_FILE_BYTES+1),result:{}}),true,true),/resource limit/);
    assert.equal(sessions.normalized(id)!.length,INPUT_BYTES+1);
  }finally{sessions.reset(id);}
});
