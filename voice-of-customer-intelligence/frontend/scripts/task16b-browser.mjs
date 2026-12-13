import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const results={viewports:[],errors:[],consoleErrors:[]};
await mkdir('../artifacts/research/task16b',{recursive:true});
try{for(const width of [1440,390]){
 const context=await browser.newContext({viewport:{width,height:1000}}),page=await context.newPage();
 page.on('pageerror',e=>results.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')results.consoleErrors.push(m.text());});
 const start=performance.now();await page.goto('http://127.0.0.1:3000/demo',{waitUntil:'networkidle',timeout:120000});
 const item={width,seconds:(performance.now()-start)/1000};results.viewports.push(item);
 await page.getByRole('heading',{name:'Customer ratings',exact:true}).waitFor();
 item.rating_text=await page.getByRole('heading',{name:'Customer ratings',exact:true}).locator('..').innerText();
 item.monthly=await page.getByRole('heading',{name:'Monthly review and complaint trends',exact:true}).locator('..').innerText();
 await page.getByRole('link',{name:'Customer Research',exact:true}).click();
 await page.getByRole('heading',{name:'Theme, service, source and rating comparisons',exact:true}).waitFor();
 item.groups=[];
 for(const title of ['Theme distribution and sentiment by theme','Service category comparison','Source platform comparison','Rating-group comparison']){
  const summary=page.locator('summary').filter({hasText:title});await summary.click();
  const section=summary.locator('..');item.groups.push({title,rows:await section.locator('tbody tr').count(),text:await section.innerText()});
 }
 const table=page.locator('#research .analytics-table').last();await table.focus();
 item.keyboard_scroll_region=await table.getAttribute('tabindex');
 item.complaint_share_visible=await table.locator('th').nth(3).isVisible();
 item.document_overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await page.screenshot({path:`../artifacts/research/task16b/research-${width}.png`,fullPage:false});
 item.feature_requests=await page.getByText('Manually reviewed explicit feature requests · non-exhaustive sample',{exact:true}).isVisible();
 item.expectations=await page.getByText('What do customers expect once a booking is complete? (1102 supporting records)',{exact:true}).isVisible();
 const response=await context.request.get('http://127.0.0.1:3000/artifacts/research/task16b/reviewed_research_supplement.json');item.private_supplement_status=response.status();
 await page.evaluate(()=>fetch('/api/demo/session',{method:'DELETE'}));await context.close();
}}catch(e){results.failure=e.stack;}finally{await writeFile('../artifacts/research/task16b/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));await browser.close();}
