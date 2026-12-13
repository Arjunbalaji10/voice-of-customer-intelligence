import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const out='../artifacts/research/task16h/before';await mkdir(out,{recursive:true});
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),results=[];
try {
await page.goto('http://127.0.0.1:3000/demo',{waitUntil:'networkidle'});
await page.waitForFunction(()=>!document.querySelector('#discovery button').disabled);
await page.getByRole('link',{name:'Research Assistant',exact:true}).click();
await page.waitForSelector('#research-question');
results.push({scopeOptions:await page.getByLabel('Research scope').locator('option').evaluateAll(nodes=>nodes.map(n=>({text:n.textContent,disabled:n.disabled})))});
await page.screenshot({path:out+'/assistant.png',fullPage:true});
for(const query of ['refund delays','professional did not arrive']) {
await page.locator('#research-question').fill(query);const start=performance.now();
const pending=page.waitForResponse(r=>r.url().endsWith('/api/demo/research')&&r.request().postData()?.includes('"query"'),{timeout:195000});
await page.locator('#research-question').press('Enter');const response=await pending,data=await response.json();
await page.waitForFunction(()=>document.querySelector('.research-search-panel')?.getAttribute('aria-busy')==='false');
results.push({query,status:response.status(),count:data.reviews?.length,seconds:(performance.now()-start)/1000});
}
for(const name of ['Root Cause Investigation','Product Opportunities','Research Quality & Limitations']){await page.getByRole('link',{name,exact:true}).click();await page.screenshot({path:out+'/'+name.replaceAll(/[^a-z]/gi,'-')+'.png',fullPage:true});}
}catch(e){results.push({error:e.stack});}finally{await writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));await browser.close();}
