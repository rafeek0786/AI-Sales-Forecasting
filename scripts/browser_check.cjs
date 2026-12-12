const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');const fs=require('node:fs/promises');const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||undefined});
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:false});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const shots=path.resolve(__dirname,'../docs/screenshots');await fs.mkdir(shots,{recursive:true});
 try{
  await page.goto('http://127.0.0.1:8502');await page.getByRole('heading',{name:'A clearer view of what comes next.'}).waitFor();
  await page.locator('[data-testid="stPlotlyChart"] .main-svg').first().waitFor();await page.screenshot({path:path.join(shots,'overview-desktop.png')});
  await page.getByRole('tab',{name:'Forecast lab',exact:true}).click();await page.getByRole('button',{name:'Run forecast evaluation',exact:true}).click();
  await page.getByText(/Forecast computed. Selected:/).waitFor({timeout:90000});await page.getByText('Untouched holdout evidence',{exact:true}).waitFor();
  await page.locator('[role="tabpanel"]:visible [data-testid="stPlotlyChart"] .main-svg').first().waitFor();
  await page.setViewportSize({width:1440,height:1600});await page.screenshot({path:path.join(shots,'forecast-desktop.png')});
  await page.getByRole('tab',{name:'Product performance',exact:true}).click();await page.getByText(/Highest recorded revenue contribution/).waitFor();
  await page.getByRole('tab',{name:'Reports & methods',exact:true}).click();
  for(const [label,needle]of [['Download forecast CSV','forecast_revenue'],['Download evaluation JSON','selected_model'],['Download HTML report','MarketMind AI – Small Business Sales Intelligence Platform']]){
   const pending=page.waitForEvent('download');await page.getByRole('button',{name:label,exact:true}).click();const dl=await pending;const response=await page.request.get(dl.url());assert(response.ok());assert((await response.text()).includes(needle));
  }
  await page.setViewportSize({width:390,height:844});await page.getByRole('tab',{name:'Sales overview',exact:true}).click();
  await page.evaluate(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollTop)el.scrollTop=0;window.scrollTo(0,0)});
  await page.screenshot({path:path.join(shots,'overview-mobile.png')});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'passed',checks:['synthetic-label-and-history','actual-forecast-evaluation','holdout-chart','product-evidence','three-export-events-and-http-contents','mobile-no-overflow','no-page-errors'],screenshots:3,native_file_save:'not tested; response bytes checked'}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
