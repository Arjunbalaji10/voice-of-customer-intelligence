import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const results={viewports:[],errors:[],consoleErrors:[]};
await mkdir('../artifacts/research/task16a-validation',{recursive:true});
try{
for(const width of [1440,390]){
 const context=await browser.newContext({viewport:{width,height:1000}}),page=await context.newPage();
 page.on('pageerror',e=>results.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')results.consoleErrors.push(m.text());});
 const start=performance.now();await page.goto('http://127.0.0.1:3000/demo',{waitUntil:'networkidle',timeout:120000});
 await page.getByRole('heading',{name:'Seven consolidated customer problems',exact:true}).waitFor();
 const check={width,initialization_seconds:(performance.now()-start)/1000,sections:[],overflow:[]};
 results.viewports.push(check);
 check.problem_rows=await page.locator('.research-table').first().locator('tbody tr').count();
 check.sentiment_qualification=await page.locator('.qualification').innerText();
 await page.locator('.rejection-panel > summary').click();await page.locator('.rejection-panel > details > summary').first().click();
 check.rejection_explanation=await page.locator('.rejection-panel > details').first().innerText();
 await page.screenshot({path:`../artifacts/research/task16a-validation/dashboard-${width}.png`,fullPage:true});
 for(const [label,hash] of [['Customer Research','research'],['AI Discovery Engine','discovery'],['Root Cause Analysis','root-cause'],['Business Recommendations','recommendations'],['Ask AI','ask-ai'],['Reports & Exports','reports'],['Limitations','limitations'],['Dashboard','overview']]){
   await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('link',{name:label,exact:true}).click();
   await page.waitForFunction(h=>document.querySelector('main').dataset.section===h,hash);
   check.sections.push({label,active:await page.getByRole('link',{name:label,exact:true}).getAttribute('aria-current')});
   check.overflow.push({label,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});
   if(hash==='recommendations'){
     check.recommendation_cards=await page.locator('[data-view="recommendations"] > .voc-panel').count();
     await page.locator('[data-view="recommendations"] .evidence-reader > summary').first().click();
     await page.locator('[data-view="recommendations"] .evidence-reader figure').first().waitFor({timeout:30000});
     check.evidence_metadata=await page.locator('[data-view="recommendations"] .evidence-reader figcaption').first().innerText();
     check.saved_links=await page.locator('[data-view="recommendations"] .evidence-reader a').count();
   }
   if(hash==='root-cause')check.root_explanations=await page.locator('#root-cause').innerText().then(t=>t.includes('Unknown:')&&t.includes('Additional evidence required'));
   if(hash==='limitations'){await page.locator('#limitations > details > summary').first().click();check.limitations=await page.locator('#limitations').innerText();}
 }
 await page.getByRole('link',{name:'AI Performance Evaluation',exact:true}).click();await page.waitForURL('**/demo/evaluation');
 check.evaluation_nav=await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('link',{name:'AI Performance Evaluation',exact:true}).getAttribute('aria-current');
 check.evaluation_overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('link',{name:'Dashboard',exact:true}).click();
 if(width===1440&&!process.argv.includes("--layout-only")){await page.getByRole('link',{name:'Ask AI',exact:true}).click();await page.waitForFunction(()=>{const input=document.querySelector('#dataset-question');return !!input&&!input.disabled;},null,{timeout:30000});await page.locator('#dataset-question').fill('How many reviews are negative?');await page.getByRole('button',{name:'Search local evidence',exact:true}).click();await page.locator('.voc-answer').first().waitFor({timeout:180000});check.local_answer=await page.locator('.voc-answer').first().innerText().then(t=>t.split('\n').slice(0,4).join(' '));await page.locator('.voc-answer .evidence-reader > summary').first().click();await page.locator('.voc-answer .evidence-reader figure').first().waitFor({timeout:30000});check.ask_original_metadata=await page.locator('.voc-answer .evidence-reader figcaption').first().innerText();}
 const anonymous=await browser.newContext();
 check.unauthorized_evidence=(await anonymous.request.post('http://127.0.0.1:3000/api/demo/data',{headers:{Origin:'http://127.0.0.1:3000'},data:{action:'records',revision:'invalid',ids:[]}})).status();
 check.cross_origin=(await context.request.post('http://127.0.0.1:3000/api/demo/data',{headers:{Origin:'http://evil.example'},data:{action:'records',revision:'invalid',ids:[]}})).status();
 check.private_static=(await context.request.get('http://127.0.0.1:3000/artifacts/research/task14c-20261212/research_evidence.csv')).status();await anonymous.close();
 await page.evaluate(()=>fetch('/api/demo/session',{method:'DELETE'}));await context.close();
}
}catch(e){results.failure=e.stack;}finally{await writeFile(`../artifacts/research/task16a-validation/${process.argv.includes('--layout-only')?'layout-results':'browser-results'}.json`,JSON.stringify(results,null,2));console.log(JSON.stringify(results));await browser.close();}
