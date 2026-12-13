import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const results={views:[],errors:[],console:[]};
await mkdir('../artifacts/research/task16d',{recursive:true});
try{for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:1000}});page.on('pageerror',e=>results.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')results.console.push(m.text());});
 await page.goto('http://127.0.0.1:3000/demo',{waitUntil:'networkidle',timeout:120000});
 const labels=['Dashboard','Customer Analytics','Customer Research','AI Discovery Engine','Research Assistant','Root Cause Investigation','Product Opportunities','Data Sources','How It Works','Research Quality and Limitations','Reports and Exports','AI Performance Evaluation'];
 for(const label of labels){await page.getByRole('link',{name:label,exact:true}).click();await page.waitForTimeout(400);const current=page.locator('nav a[aria-current="page"]');if(await current.textContent()!==label)throw Error('Inactive '+label);results.views.push({width,label,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});if(label==='Data Sources'){if(!await page.getByRole('heading',{name:'Contribution to analyzed feedback'}).isVisible())throw Error('Source summary missing');await page.screenshot({path:`../artifacts/research/task16d/sources-${width}.png`,fullPage:true});}if(label==='How It Works')await page.screenshot({path:`../artifacts/research/task16d/workflow-${width}.png`,fullPage:true});}
 await page.getByRole('link',{name:'Data Sources',exact:true}).click();await page.getByRole('heading',{name:'Data Sources',exact:true}).waitFor();await page.reload({waitUntil:'networkidle'});if(!await page.getByRole('heading',{name:'Data Sources',exact:true}).isVisible())throw Error('Hash restoration failed');await page.close();
}}catch(e){results.failure=e.stack;}finally{await writeFile('../artifacts/research/task16d/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));await browser.close();}
