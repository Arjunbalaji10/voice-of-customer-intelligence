import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const results={viewports:[],errors:[],consoleErrors:[],externalRequests:[]};
await mkdir('../artifacts/research/task16c',{recursive:true});
try{for(const width of [1440,390]){
 const context=await browser.newContext({viewport:{width,height:1000}}),page=await context.newPage();
 page.on('pageerror',e=>results.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')results.consoleErrors.push(m.text());});page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:3000'))results.externalRequests.push(r.url());});
 await page.goto('http://127.0.0.1:3000/demo',{waitUntil:'networkidle',timeout:120000});
 const snapshot=await page.locator('[aria-label="Analysis snapshot"] code').textContent();
 await page.getByRole('link',{name:'Ask AI',exact:true}).click();await page.getByRole('heading',{name:'Customer Research Assistant',exact:true}).waitFor();
 const item={width,snapshot};results.viewports.push(item);
 async function search(query){await page.locator('#research-question').fill(query);const response=page.waitForResponse(r=>r.url().endsWith('/api/demo/research')&&r.request().postData()?.includes('"query"'));const t=performance.now();await page.getByRole('button',{name:'Search customer reviews',exact:true}).click();const r=await response;const value=await r.json();if(!r.ok())throw new Error(JSON.stringify(value));await page.waitForFunction(()=>!document.querySelector('[aria-busy="true"]'));return {...value,seconds:(performance.now()-t)/1000};}
 item.preloaded=await search('professional failed to turn up');item.preloaded_count=item.preloaded.reviews.length;delete item.preloaded.reviews;
 item.no_generation=await page.getByRole('button',{name:'Generate AI Insights',exact:true}).count()===0;
 await page.locator('summary').filter({hasText:'Upload a separate research CSV'}).click();
 await page.getByLabel('Research upload type').selectOption('synthetic');
 const csv='text,rating_value,rating_scale_min,rating_scale_max,source_created_at,source_url\nMy cleaning appointment was cancelled. Violet16c research marker.,1,1,5,2025-01-03T10:00:00Z,https://example.com/review/1\nMy cleaning appointment was cancelled. Violet16c research marker.,1,1,5,2025-01-03T10:00:00Z,\nThe refund was denied. Violet16c refund marker.,,,,,\nExcellent cleaning service. Violet16c happy marker.,5,1,5,2025-03-01T10:00:00Z,\n';
 await page.getByLabel('Research CSV file').setInputFiles({name:'research-demo.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await page.getByRole('checkbox').check();
 const uploadResponse=page.waitForResponse(r=>r.url().endsWith('/api/demo/research')&&r.request().headers()['content-type']?.includes('multipart'));
 await page.getByRole('button',{name:'Prepare research dataset',exact:true}).click();item.upload=await (await uploadResponse).json();await page.waitForFunction(()=>!document.querySelector('[aria-busy="true"]'));
 await page.getByLabel('Research scope').selectOption('uploaded');const own=await search('Violet16c');item.uploaded_reviews=own.reviews.length;item.synthetic=own.reviews.every(r=>r.dataset_types.includes('synthetic'));item.missing_metadata=own.reviews.some(r=>r.rating===null&&r.date===null&&r.urls.length===0);
 await page.locator('summary').filter({hasText:'Filter reviews before retrieval'}).click();await page.getByLabel('Filter rating').fill('5');item.rating_filter=(await search('Violet16c')).reviews.map(r=>r.rating);await page.getByRole('button',{name:'Clear filters',exact:true}).click();
 await page.getByLabel('Research scope').selectOption('preloaded');item.preloaded_excludes_upload=(await search('Violet16c')).reviews.length===0;
 await page.getByLabel('Research scope').selectOption('both');const both=await search('Violet16c');item.both={eligible:both.eligible,matched:both.matched,uploaded_shown:both.reviews.every(r=>r.datasets.includes('uploaded'))};
 item.unrelated=(await search('intergalactic quantum rocket launch')).reviews.length===0;
 await page.getByLabel('Research scope').selectOption('uploaded');await page.locator('select').filter({has:page.locator('option[value="keyword"]')}).selectOption('keyword');item.keyword=(await search('Violet16c refund marker')).reviews.length;
 await page.reload({waitUntil:'networkidle'});await page.getByRole('heading',{name:'Customer Research Assistant',exact:true}).waitFor();await page.getByLabel('Research scope').selectOption('uploaded');item.restored_upload=(await search('Violet16c')).reviews.length;
 item.overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);await page.screenshot({path:`../artifacts/research/task16c/assistant-${width}.png`,fullPage:false});
 await page.getByRole('link',{name:'Dashboard',exact:true}).click();item.dashboard_preserved=(await page.locator('[aria-label="Analysis snapshot"] code').textContent())===snapshot;item.discovery_hidden=!(await page.getByRole('button',{name:'Run AI Discovery',exact:true}).isVisible());
 const anonymous=await browser.newContext();item.unauthorized=(await anonymous.request.post('http://127.0.0.1:3000/api/demo/research',{headers:{Origin:'http://127.0.0.1:3000'},data:{action:'datasets'}})).status();await anonymous.close();
 await page.evaluate(()=>fetch('/api/demo/session',{method:'DELETE'}));await context.close();
}}catch(e){results.failure=e.stack;}finally{await writeFile('../artifacts/research/task16c/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));await browser.close();}
