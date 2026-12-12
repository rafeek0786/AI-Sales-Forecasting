// Actual local API/native forecast/browser integration. No mocked sales or model outputs.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../frontend/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||undefined});
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:false,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const shots=path.resolve(__dirname,'../docs/screenshots');await fs.mkdir(shots,{recursive:true});
 const state=()=>page.evaluate(async()=>await(await fetch('/api/state')).json());
 try{
  await page.goto('http://127.0.0.1:8602');
  const brand='MarketMind AI – Small Business Sales Intelligence Platform';
  assert.equal(await page.title(),brand);
  const home=page.getByRole('button',{name:brand+' overview',exact:true});
  assert.equal(await home.innerText(),brand);
  for(const width of [1440,720,390,320]){
   await page.setViewportSize({width,height:1000});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Brand must reflow at '+width+'px');
   assert(await home.evaluate(el=>{const box=el.getBoundingClientRect();return el.scrollWidth<=el.clientWidth+1&&box.left>=0&&box.right<=innerWidth+1}),'Full brand must fit at '+width+'px');
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Run forecast evaluation',exact:true}).waitFor();
  const initial=await state();assert.equal(initial.dataset.source,'synthetic_demo');assert.equal(initial.forecast,null);assert.equal(initial.summary.transactions,960);assert.equal(initial.summary.missing_days,0);
  assert((await page.locator('body').innerText()).toLowerCase().includes('synthetic'));
  await page.screenshot({path:path.join(shots,'premium-overview-desktop.png')});
  await page.getByRole('button',{name:'Run forecast evaluation',exact:true}).click();
  await page.getByText('Actual chronological evaluation and forecast completed.',{exact:true}).waitFor({timeout:120000});
  const fitted=await state(),result=fitted.forecast;assert(result.comparison.length>=2);assert.equal(result.forecast.length,initial.scope.horizon);
  const best=result.comparison.reduce((a,b)=>a.training_rolling_mae<b.training_rolling_mae?a:b);assert.equal(result.selected_model,best.model);
  assert(result.forecast.every(x=>Number.isFinite(x.forecast_revenue)));assert(result.validation.length>=14);
  await page.getByText(result.selected_model,{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Forecast terminal',exact:true}).click();
  const chart=page.locator('.revenue-chart svg').first();await chart.focus();await chart.press('End');
  await page.getByText(/Forecast, not observed/).first().waitFor();
  await page.screenshot({path:path.join(shots,'premium-forecast-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'Product intelligence',exact:true}).click();
  await page.getByRole('heading',{name:'Understand what drives your top line.',exact:true}).waitFor();
  await page.screenshot({path:path.join(shots,'premium-products-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'Model evidence',exact:true}).click();
  await page.getByRole('heading',{name:'Actual model comparison',exact:true}).waitFor();
  await page.screenshot({path:path.join(shots,'premium-models-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'Reports & data',exact:true}).click();
  await page.getByText('960 matching records · Page 1 of 96',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByText('960 matching records · Page 2 of 96',{exact:true}).waitFor();
  await page.getByRole('textbox',{name:'Search transaction records'}).fill('Coffee');
  await page.getByText('240 matching records · Page 1 of 24',{exact:true}).waitFor();
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Download JSON',exact:true}).click();const downloaded=await event;assert.equal(downloaded.suggestedFilename(),'sales_intelligence_evaluation.json');
  for(const kind of ['evaluation.json','forecast.csv','comparison.csv','report.html','historical.csv','transactions.csv']){const response=await page.request.get('http://127.0.0.1:8602/api/export/'+kind);assert(response.ok());const bytes=await response.body();assert(bytes.length>100);if(kind==='evaluation.json'){const exported=JSON.parse(bytes.toString());assert.equal(exported.selected_model,result.selected_model);assert.equal(exported.source,'synthetic_demo');}else assert(bytes.toString().includes('synthetic_demo'));}
  await page.getByRole('button',{name:'Revenue overview',exact:true}).click();
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(shots,'premium-overview-mobile.png')});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'390px must reflow');
  for(const label of ['Forecast terminal','Product intelligence','Model evidence','Reports & data','Revenue overview']){await page.getByRole('button',{name:label,exact:true}).click();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile '+label+' must reflow');assert(await page.locator('.panel').evaluateAll(nodes=>nodes.every(node=>{const box=node.getBoundingClientRect();return box.left>=-1&&box.right<=innerWidth+1})),'Mobile panels must fit in '+label);}
  await page.setViewportSize({width:720,height:450});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'720px equivalent 200% reflow must not overflow');
  await page.getByRole('button',{name:'Import CSV',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Import sales dataset'});await dialog.waitFor();await page.keyboard.press('Shift+Tab');assert(await dialog.evaluate(el=>el.contains(document.activeElement)),'Import must contain keyboard focus');
  await page.getByLabel('Sales dataset CSV').setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('date,revenue\ninvalid,3\n')});await page.getByRole('button',{name:'Validate & import',exact:true}).click();await dialog.getByRole('alert').waitFor();
  const afterInvalid=await state();assert.equal(afterInvalid.dataset.id,initial.dataset.id);assert(afterInvalid.forecast,'Invalid upload must retain current forecast');await page.keyboard.press('Escape');
  await page.getByLabel('Forecast horizon',{exact:true}).fill('14');assert(await page.getByRole('button',{name:'Re-run evaluation',exact:true}).isDisabled());await page.getByRole('button',{name:'Apply scope',exact:true}).click();
  await page.getByText('Scope applied. Previous forecasts were cleared; run a new evaluation for this exact history.',{exact:true}).waitFor();assert.equal((await state()).forecast,null);assert.equal((await page.request.get('http://127.0.0.1:8602/api/export/forecast.csv')).status(),409);
  const sample=await page.request.get('http://127.0.0.1:8602/api/export/sample.csv');const csv=(await sample.text()).split('\n').filter(row=>!row.startsWith('2025-01-02,')).join('\n');
  await page.getByRole('button',{name:'Import CSV',exact:true}).click();await page.getByLabel('Sales dataset CSV').setInputFiles({name:'synthetic-gap-fixture.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await page.getByRole('button',{name:'Validate & import',exact:true}).click();await dialog.waitFor({state:'hidden'});
  const gaps=await state();assert.equal(gaps.dataset.source,'uploaded_private');assert.equal(gaps.summary.missing_days,1);assert.equal(gaps.summary.mean_daily_revenue,null);assert(gaps.history.some(row=>row.observed===false&&row.revenue===null));assert.equal(gaps.forecast,null);await page.getByText('Private upload · provenance unverified',{exact:true}).waitFor();
  await page.getByLabel('Missing dates policy').selectOption('Explicitly treat missing days as zero sales');await page.getByRole('button',{name:'Apply scope',exact:true}).click();await page.getByText('Scope applied. Previous forecasts were cleared; run a new evaluation for this exact history.',{exact:true}).waitFor();
  const assumed=await state();assert(assumed.history.some(row=>row.observed===false&&row.revenue===0));assert.equal(assumed.forecast,null);

  const contrast=await page.evaluate(()=>{const lum=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);return ['.workspace-heading p','.eyebrow','.panel-head .kicker','.terminal-footer'].map(selector=>{const node=document.querySelector(selector);let el=node,bg='rgb(11,17,32)';while(el){const c=getComputedStyle(el).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'){bg=c;break}el=el.parentElement}const a=lum(getComputedStyle(node).color),b=lum(bg);return {selector,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}})});assert(contrast.every(row=>row.ratio>=4.5),JSON.stringify(contrast));console.log('Measured text contrast:',JSON.stringify(contrast));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({status:'passed',source:'actual local API and native chronological forecasting',history_days:initial.summary.calendar_days,candidates:result.comparison.length,horizon:result.forecast.length,screenshots:5,native_file_save:'not tested; actual download event/filename and authenticated export bytes verified'}));
 }catch(e){const dir=path.resolve(__dirname,'../test-results');await fs.mkdir(dir,{recursive:true});await page.screenshot({path:path.join(dir,'premium-failure.png'),fullPage:true});console.error('Actual browser state:',JSON.stringify({body:(await page.locator('body').innerText()).slice(0,7000),errors}));throw e}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
