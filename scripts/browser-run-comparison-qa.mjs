// GitHub CI only: rendered archive comparisons and downloadable review evidence.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(path=>existsSync(path));
const artifacts=process.env.QA_COMPARISON_ARTIFACTS||'/tmp/eleven-zero-zero-qa/run-comparison';
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
const home=process.env.QA_URL||'http://localhost:4173/';
const evidence={url:home,reports:[],views:[]},errors=[];
let page;
try {
  const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'light',reducedMotion:'reduce'});
  page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(home);await page.locator('#tournament-difficulty').waitFor();
  // Produce real archived results through the public controls. Three reports
  // leave a selectable alternative while the other column's report is disabled.
  for(const [index,[difficulty,format,mode]] of [
    ['normal','swiss','classic'],['master','round-robin','expert'],['grandmaster','swiss','classic'],
  ].entries()){
    if(index){
      await page.locator('[data-action="reset"]').first().click();
      await page.locator('[data-action="confirm-reset"]').click();
    }
    await page.locator('#tournament-difficulty').selectOption(difficulty);
    await page.locator('#tournament-format').selectOption(format);
    await page.locator(`[data-action="mode"][data-mode="${mode}"]`).click();
    await page.locator('[data-action="quick-sim"]').click();
    await page.locator('[data-action="share"]').waitFor();
    await page.waitForFunction(count=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')||'{}').runs?.length===count,index+1);
  }
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')||'{}').records?.length===3);
  await page.evaluate(()=>document.fonts.ready);
  const reports=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs);
  const byDifficulty=Object.fromEntries(reports.map(run=>[run.difficulty,run]));
  assert.equal(new Set(reports.map(run=>run.seed)).size,3);
  evidence.reports=reports.map(({id,difficulty,format='swiss',mode,seed,rank})=>({id,difficulty,format,mode,seed,rank}));
  const snapshot=()=>page.evaluate(async()=>({
    storage:Object.fromEntries(['11-0-0:save:v4','11-0-0:best-runs:v2','11-0-0:career:v2'].map(key=>[key,localStorage.getItem(key)])),
    game:JSON.stringify((await import(new URL('app-state.js',location.href).href)).ui.state),
  }));
  const before=await snapshot();
  await page.getByRole('button',{name:'Best runs',exact:true}).click();
  await page.locator('[data-action="compare-runs"]').click();
  assert.equal(await page.locator('.run-comparison').count(),1);
  const choose=async(side,id)=>{
    const selector=`#compare-run-${side}`;
    if(await page.locator(selector).inputValue()===id)return;
    await page.locator(selector).selectOption(id);
    assert.equal(await page.locator(selector).inputValue(),id);
    assert.equal(await page.locator(selector).evaluate(element=>element===document.activeElement),true,`${selector} retains real browser focus`);
  };
  const selectPair=async(left,right)=>{
    if(await page.locator('#compare-run-1').inputValue()===left.id){
      const current=await page.locator('#compare-run-0').inputValue();
      await choose(1,reports.find(run=>run.id!==current&&run.id!==left.id).id);
    }
    await choose(0,left.id);await choose(1,right.id);
    for(const [side,run] of [left,right].entries()){
      const selector=page.locator(`#compare-run-${side}`);
      assert.equal(await selector.locator('option').count(),3);
      assert.equal(await selector.locator(`option[value="${[right,left][side].id}"]`).isDisabled(),true);
      const card=page.locator('section[aria-labelledby="compare-results"] > .run-compare-grid > article').nth(side);
      const values=await card.evaluate(element=>Object.fromEntries([...element.querySelector(':scope > dl').children].map(row=>[row.querySelector('dt').textContent,row.querySelector('dd').textContent])));
      assert.equal(values.Difficulty,{normal:'Normal',master:'Master',grandmaster:'Grandmaster'}[run.difficulty]);
      assert.equal(values.Format,run.format==='round-robin'?'Early round robin':'Modern Swiss');
      assert.equal(values.Seed,String(run.seed));
      assert.equal(values['Finishing position'],`Place ${run.rank} of ${run.standings.length}`);
    }
  };
  const matrix=[
    [1440,'light','normal','master'],[1440,'dark','grandmaster','normal'],
    [390,'light','normal','grandmaster'],[390,'dark','master','normal'],
    [320,'light','master','grandmaster'],[320,'dark','grandmaster','master'],
  ];
  for(const [width,theme,a,b] of matrix){
    const view={width,height:width>640?1000:900,theme,left:byDifficulty[a].id,right:byDifficulty[b].id};evidence.views.push(view);
    await page.setViewportSize({width,height:view.height});await page.emulateMedia({colorScheme:theme});
    await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
    await selectPair(byDifficulty[a],byDifficulty[b]);
    await page.locator('#compare-run-0').focus();await page.keyboard.press('Tab');
    assert.equal(await page.locator('#compare-run-1').evaluate(element=>element===document.activeElement),true);
    // Open both columns' actual usage tables before checking their rendered widths.
    for(const side of [0,1])await page.locator('section[aria-labelledby="compare-squads"] > .run-compare-grid > section').nth(side).locator('.run-compare-player details summary').first().click();
    view.grids=await page.locator('.run-comparison .run-compare-grid').evaluateAll(grids=>grids.map(grid=>[...grid.children].map(element=>{
      const {x,y,width,height}=element.getBoundingClientRect();return {x,y,width,height};
    })));
    for(const [left,right] of view.grids){
      assert.ok(left.width>0&&right.width>0);
      if(width>640){
        assert.ok(right.x>=left.x+left.width-1,`${width}px comparison columns sit side by side`);
        assert.ok(Math.abs(left.y-right.y)<1,`${width}px paired cards share a row`);
      }else{
        assert.ok(Math.abs(left.x-right.x)<1,`${width}px paired cards share a column`);
        assert.ok(right.y>=left.y+left.height-1,`${width}px Run B follows Run A without overlap`);
      }
    }
    view.overflow=await page.locator('#dialog').evaluate(dialog=>{
      const nodes=[document.documentElement,dialog,...dialog.querySelectorAll('.run-comparison, .run-compare-grid, .run-compare-card, .run-compare-player, select, table, th, td')];
      return nodes.filter(element=>element.clientWidth>0&&element.scrollWidth>element.clientWidth+1).map(element=>({tag:element.tagName,class:element.className,width:element.clientWidth,scrollWidth:element.scrollWidth}));
    });
    assert.deepEqual(view.overflow,[],`${width}px ${theme} comparison content is not horizontally clipped`);
    const frames=[['overview','.run-comparison'],['squad','.run-compare-player'],['fatigue','.run-compare-player table'],['rounds','#compare-rounds']];
    view.screenshots=[];
    for(const [name,selector] of frames){
      if(name==='overview'){await page.locator('#compare-run-0').focus();await page.keyboard.press('Tab');}
      await page.locator(selector).first().evaluate(element=>element.scrollIntoView({block:'start'}));
      const file=`comparison-${width}-${theme}-${name}.png`;
      await page.screenshot({path:join(artifacts,file)});view.screenshots.push(file);
    }
    assert.deepEqual(await snapshot(),before,'viewing, selecting and inspecting comparisons preserves active progress and archives');
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#dialog').isVisible(),false);
  assert.equal(await page.getByRole('button',{name:'Best runs',exact:true}).evaluate(element=>element===document.activeElement),true);
  assert.deepEqual(await snapshot(),before);assert.deepEqual(errors,[]);
  console.log(`Archived-run comparison QA passed: ${home}; three retained reports, six desktop/mobile/theme views, native selector focus, measured layout/overflow, read-only archives and 24 screenshots.`);
}catch(error){
  evidence.failure=error.stack||String(error);
  if(page)await page.screenshot({path:join(artifacts,'comparison-failure.png')}).catch(()=>{});
  throw error;
}finally{
  evidence.pageErrors=errors;
  await writeFile(join(artifacts,'comparison-evidence.json'),JSON.stringify(evidence,null,2));
  await browser.close();
}
