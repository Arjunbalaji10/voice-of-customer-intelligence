import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,readdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const output=path.resolve('../artifacts/research/task16e');
await mkdir(path.join(output,'runtime'),{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function fingerprints(directory){
 const result={};
 for(const item of await readdir(directory,{withFileTypes:true})){
  const file=path.join(directory,item.name);
  if(item.isDirectory())Object.assign(result,await fingerprints(file));
  else result[path.relative(path.resolve('..'),file)]=hash(await readFile(file));
 }
 return result;
}
const protectedPaths=['../artifacts/research/task14c-20261212','../artifacts/research/task16a-current','../artifacts/research/task16b','../artifacts/evaluation','../fixtures/evaluation'];
const before=Object.assign({},...await Promise.all(protectedPaths.map(fingerprints)));
const originalStore=path.resolve('../.cache/discovery/analysis.bin');
before['.cache/discovery/analysis.bin']=hash(await readFile(originalStore));
await copyFile(originalStore,path.join(output,'runtime/analysis.bin'));
const result={started_at:new Date().toISOString(),journeys:[],timings:{},navigation:[],pageErrors:[],consoleErrors:[],externalRequests:[],progress:[]};
const check=(name,condition,details)=>{result.journeys.push({name,passed:!!condition,...(details===undefined?{}:{details})});assert.ok(condition,name);};
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
let browser;
const start=performance.now();
const server=spawn(process.execPath,['scripts/guest-server.mjs','--production'],{cwd:process.cwd(),windowsHide:true,env:{...process.env,VOC_LOCAL_DEMO:'true',VOC_PYTHON_PATH:path.resolve('../.venv/Scripts/python.exe'),VOC_ANALYSIS_STORE_DIRECTORY:path.join(output,'runtime'),GROQ_API_KEY:''},stdio:['ignore','pipe','pipe']});
let launcherFailed=false;
server.on('error',()=>{launcherFailed=true;});
server.stderr.on('data',chunk=>{if(String(chunk).includes('EADDRINUSE'))launcherFailed=true;});
const base='http://127.0.0.1:3000';
try{
 for(let attempt=0;attempt<120;attempt++){
  if(launcherFailed)throw Error('Trusted launcher failed; port may already be occupied.');
  try{if((await fetch(base+'/demo',{signal:AbortSignal.timeout(2000)})).ok)break;}catch{}
  if(attempt===119)throw Error('Startup deadline exceeded');
  await new Promise(resolve=>setTimeout(resolve,500));
 }
 result.timings.launch_to_first_dashboard_http_seconds=(performance.now()-start)/1000;
 check('Fresh trusted production launcher',!launcherFailed);
 browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await context.newPage();
 page.on('pageerror',e=>result.pageErrors.push(e.message));
 let injected=false;
 page.on('console',m=>{if(m.type()==='error')result.consoleErrors.push({text:m.text(),expected_injection:injected});});
 page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))result.externalRequests.push(r.url());});
 const init=performance.now();
 await page.goto(base+'/demo',{waitUntil:'networkidle',timeout:120000});
 await page.getByRole('heading',{name:'Seven consolidated customer problems',exact:true}).waitFor();
 await page.waitForFunction(()=>!document.querySelector('#discovery button').disabled);
 result.timings.browser_initialization_seconds=(performance.now()-init)/1000;
 const snapshot=()=>page.locator('[aria-label="Analysis snapshot"] code').textContent();
 const originalSnapshot=await snapshot();result.original_snapshot=originalSnapshot;
 check('Precomputed dashboard and seven research problems load automatically',!!originalSnapshot&&await page.getByRole('heading',{name:'Customer sentiment distribution',exact:true}).isVisible());
 const labels=['Dashboard','Customer Analytics','Customer Research','AI Discovery Engine','Research Assistant','Root Cause Investigation','Product Opportunities','Data Sources','How It Works','Research Quality and Limitations','Reports and Exports','AI Performance Evaluation'];
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:1000});
  for(const label of labels){
   await page.getByRole('link',{name:label,exact:true}).click();
   await page.waitForFunction(expected=>document.querySelector('nav a[aria-current="page"]')?.textContent===expected,label,{timeout:30000});
   const active=await page.locator('nav a[aria-current="page"]').textContent();
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
   result.navigation.push({width,label,active,overflow});
   check(`${width}px navigation: ${label}`,active===label&&!overflow);
  }
  await page.getByRole('link',{name:'Dashboard',exact:true}).click();
 }
 await page.setViewportSize({width:1440,height:1000});
 await page.getByRole('link',{name:'Customer Analytics',exact:true}).click();
 const analytics=await page.locator('#analytics').innerText();
 check('Ratings and missingness remain explicit',analytics.includes('1.54 / 5')&&analytics.includes('5,217')&&analytics.includes('540'));
 await page.getByRole('link',{name:'Data Sources',exact:true}).click();
 check('Source contribution and restrictions visible',await page.getByRole('heading',{name:'Contribution to analyzed feedback'}).isVisible()&&(await page.locator('#sources').innerText()).includes('5,757'));
 await page.locator('#sources summary').first().click();
 const link=page.locator('#sources a[href^="https://play.google.com"]');
 check('Source collection reference is a stored app listing',await link.count()===1&&(await link.getAttribute('href')).includes('id=com.urbanclap.urbanclap'));
 await page.getByRole('link',{name:'How It Works',exact:true}).click();
 check('Workflow has seven steps and accessible architecture description',await page.locator('.workflow li').count()===7&&await page.getByRole('img',{name:/Browser connects to guarded local Next.js/}).count()===1);
 check('Example is labelled illustrative and human validation explicit',(await page.locator('#how-it-works').innerText()).includes('invented for explanation')&&(await page.locator('#how-it-works').innerText()).includes('recommendations require human validation'));
 await page.getByRole('link',{name:'Product Opportunities',exact:true}).click();
 check('Seven opportunities are qualified experiments',await page.getByText('Recommended experiment',{exact:true}).count()===7&&await page.getByText('Validation status: analyst-inferred opportunity; customer interviews and a controlled prototype test required.',{exact:true}).count()===7);
 await page.getByRole('link',{name:'Research Assistant',exact:true}).click();
 async function search(query){
  await page.locator('#research-question').fill(query);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/demo/research')&&r.request().postData()?.includes('"query"'));
  const t=performance.now();await page.getByRole('button',{name:'Search customer reviews',exact:true}).click();
  const r=await response;const data=await r.json();assert.ok(r.ok(),data.error);
  await page.waitForFunction(()=>!document.querySelector('#ask-ai [aria-busy="true"]'));
  result.timings.retrieval_seconds??=[];result.timings.retrieval_seconds.push({scope:await page.getByLabel('Research scope').inputValue(),query,seconds:(performance.now()-t)/1000,shown:data.reviews.length,eligible:data.eligible});return data;
 }
 const preloaded=await search('professional failed to turn up');
 check('Retrieval-only preloaded research',preloaded.reviews.length>0&&await page.getByRole('button',{name:/Generate AI/}).count()===0);
 check('Saved original links use guarded reference display',preloaded.reviews.some(r=>r.urls.length)&&await page.getByRole('link',{name:'Open saved source reference',exact:true}).count()>0);
 await page.locator('summary').filter({hasText:'Upload a separate research CSV'}).click();
 await page.getByLabel('Research upload type').selectOption('synthetic');
 const csv='text,rating_value,rating_scale_min,rating_scale_max,source_created_at,source_url\nMy cleaning appointment was cancelled. Acceptance16e appointment marker.,1,1,5,2025-01-03T10:00:00Z,https://example.com/review/1\nMy cleaning appointment was cancelled. Acceptance16e appointment marker.,1,1,5,2025-01-03T10:00:00Z,\nThe refund was denied. Acceptance16e refund marker.,,,,,\nExcellent cleaning service. Acceptance16e happy marker.,5,1,5,2025-03-01T10:00:00Z,\n';
 await page.getByLabel('Research CSV file').setInputFiles({name:'acceptance16e.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await page.getByRole('checkbox').check();
 const uploadResponse=page.waitForResponse(r=>r.url().endsWith('/api/demo/research')&&r.request().headers()['content-type']?.includes('multipart'));
 const ut=performance.now();await page.getByRole('button',{name:'Prepare research dataset',exact:true}).click();const ur=await uploadResponse;const uploaded=await ur.json();result.timings.research_upload_seconds=(performance.now()-ut)/1000;assert.ok(ur.ok(),uploaded.error);
 await page.waitForFunction(()=>!document.querySelector('#ask-ai [aria-busy="true"]'));
 check('Separate CSV accepted with deduplication',uploaded.counts.accepted===3&&uploaded.counts.duplicate===1);
 await page.getByLabel('Research scope').selectOption('uploaded');const own=await search('Acceptance16e');
 check('Uploaded scope preserves synthetic labels and missing fields',own.reviews.length===3&&own.reviews.every(r=>r.dataset_types.includes('synthetic'))&&own.reviews.some(r=>r.rating===null&&r.date===null&&r.urls.length===0));
 await page.locator('summary').filter({hasText:'Filter reviews before retrieval'}).click();await page.getByLabel('Filter rating').fill('5');const filtered=await search('Acceptance16e');check('Rating filter',filtered.reviews.length===1&&filtered.reviews[0].rating==='5');
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByLabel('From date',{exact:true}).fill('2025-01-01');await page.getByLabel('To date',{exact:true}).fill('2025-01-31');const dated=await search('Acceptance16e');check('Date filter excludes missing metadata',dated.reviews.length===1&&dated.reviews[0].date.startsWith('2025-01-03'));
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByLabel('Research scope').selectOption('both');const both=await search('Acceptance16e');check('Combined scope reconciles without replacing primary',both.eligible===5760&&both.reviews.length===3);
 await page.getByLabel('Research scope').selectOption('preloaded');check('Preloaded scope excludes separate upload',(await search('Acceptance16e')).reviews.length===0);
 check('Unrelated question abstains',(await search('intergalactic quantum rocket launch')).reviews.length===0);
 await page.reload({waitUntil:'networkidle'});await page.getByLabel('Research scope').selectOption('uploaded');check('Research upload survives refresh',(await search('Acceptance16e')).reviews.length===3);
 check('Primary snapshot preserved after separate upload',await snapshot()===originalSnapshot);
 await page.getByRole('link',{name:'Reports and Exports',exact:true}).click();
 const download=async(name,file)=>{const pending=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();const d=await pending;await d.saveAs(path.join(output,file));return readFile(path.join(output,file),'utf8');};
 const report=JSON.parse(await download('Download JSON','private-report.json'));
 check('Full downloadable report matches primary snapshot',report.discovery.snapshot_id===originalSnapshot&&report.analysis.records.length===5757);
 const issueCSV=await download('Download issue CSV','private-issues.csv');check('Issue CSV includes every cluster',issueCSV.includes('Evidence record IDs')&&report.discovery.clusters.every(c=>issueCSV.includes(c.label.replaceAll('"','""'))));
 const anonymous=await browser.newContext();
 const anon=await anonymous.request.post(base+'/api/demo/research',{headers:{Origin:base},data:{action:'datasets'}});check('Anonymous research denied',anon.status()===401);
 const privateURL=await anonymous.request.get(base+'/artifacts/research/task16e/private-report.json');check('Private archive is not a static download',privateURL.status()===404);await anonymous.close();
 await page.getByRole('link',{name:'AI Discovery Engine',exact:true}).click();
 injected=true;
 await page.route('**/api/demo/discovery',route=>route.fulfill({status:422,contentType:'application/json',body:'{"error":"Acceptance-injected failure"}'}));
 await page.getByRole('button',{name:'Run AI Discovery',exact:true}).click();await page.getByRole('alert').filter({hasText:'Acceptance-injected failure'}).waitFor();check('Failure retains previous successful snapshot',await snapshot()===originalSnapshot);
 await page.unroute('**/api/demo/discovery');injected=false;
 page.on('response',async r=>{if(r.url().endsWith('/api/demo/progress')){try{const p=(await r.json()).progress;if(p)result.progress.push({elapsed:p.elapsed,status:p.status,stages:p.stages});}catch{}}});
 const reanalysisResponse=page.waitForResponse(r=>r.url().endsWith('/api/demo/discovery'),{timeout:210000});
 const rt=performance.now();await page.getByRole('button',{name:'Run AI Discovery',exact:true}).click();
 check('Live execution disables conflicting action',await page.getByRole('button',{name:'Run AI Discovery',exact:true}).isDisabled());
 await page.getByRole('link',{name:'Dashboard',exact:true}).click();check('Previous successful dashboard visible while processing',await page.getByRole('heading',{name:'Seven consolidated customer problems',exact:true}).isVisible()&&await snapshot()===originalSnapshot);
 console.log('Live reanalysis started; previous dashboard retained.');
 const rr=await reanalysisResponse;const reanalyzed=await rr.json();result.timings.reanalysis_seconds=(performance.now()-rt)/1000;result.reanalysis_status=rr.status();assert.ok(rr.ok(),reanalyzed.error);
 await page.waitForFunction(()=>!document.querySelector('#discovery button').disabled);
 result.new_snapshot=reanalyzed.report.discovery.snapshot_id;
 check('Successful reanalysis commits matching snapshot',await snapshot()===result.new_snapshot&&reanalyzed.import.counts.accepted===reanalyzed.report.analysis.record_count);
 check('Live progress received actual stages',result.progress.length>0&&result.progress.some(p=>Object.keys(p.stages).length>1));
 check('Mismatched consolidated research withheld',!await page.getByRole('heading',{name:'Seven consolidated customer problems',exact:true}).count()||originalSnapshot===result.new_snapshot);
 await page.getByRole('link',{name:'Customer Analytics',exact:true}).click();result.post_reanalysis_analytics=await page.locator('#analytics').innerText();
 await page.getByRole('link',{name:'Data Sources',exact:true}).click();result.post_reanalysis_sources_before_reload=await page.locator('#sources').innerText();
 await page.reload({waitUntil:'networkidle'});check('Source aggregates reload against new active snapshot',await page.getByRole('heading',{name:'Contribution to analyzed feedback'}).isVisible()&&await snapshot()===result.new_snapshot);
 await page.getByRole('link',{name:'Reports and Exports',exact:true}).click();const newReport=JSON.parse(await download('Download JSON','private-reanalyzed-report.json'));check('Export follows successful reanalysis snapshot',newReport.discovery.snapshot_id===result.new_snapshot&&newReport.analysis.records.length===reanalyzed.report.analysis.record_count);
 await page.screenshot({path:path.join(output,'final-desktop.png'),fullPage:false});
 check('No uncaught browser errors',result.pageErrors.length===0);check('No unexpected console errors',result.consoleErrors.every(e=>e.expected_injection));check('No external browser requests',result.externalRequests.length===0);
 await context.close();
}catch(error){result.failure=error.stack;console.log('Acceptance failure: '+error.message);}
finally{
 if(browser)await browser.close();server.kill();
 const after=Object.assign({},...await Promise.all(protectedPaths.map(fingerprints)));after['.cache/discovery/analysis.bin']=hash(await readFile(originalStore));
 result.protected_file_count=Object.keys(before).length;result.protected_changes=Object.keys(before).filter(file=>before[file]!==after[file]);
 result.finished_at=new Date().toISOString();await writeFile(path.join(output,'protected-hashes.json'),JSON.stringify({before,after},null,2));await writeFile(path.join(output,'acceptance-results.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({journeys:result.journeys,timings:result.timings,failure:result.failure,protected_changes:result.protected_changes,pageErrors:result.pageErrors,consoleErrors:result.consoleErrors,externalRequests:result.externalRequests}));
 if(result.failure||result.protected_changes.length)process.exitCode=1;
}
