import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const page=await browser.newPage();
const consoleErrors=[];
page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
await page.route('**/api/demo/session',r=>r.fulfill({status:403,contentType:'application/json',body:'{"error":"Layout test without interactive session"}'}));
await page.goto('http://127.0.0.1:3000/demo',{waitUntil:'networkidle'});
for(const width of [1440,390]){await page.setViewportSize({width,height:1000});await page.screenshot({path:`../artifacts/task14b/layout-${width}.png`,fullPage:true});console.log(JSON.stringify({width,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),dashboard:await page.locator('.executive-view').isVisible()}));}
console.log(JSON.stringify({consoleErrors,unexpectedConsoleErrors:consoleErrors.filter(s=>!s.includes('403 (Forbidden)'))}));
await browser.close();
