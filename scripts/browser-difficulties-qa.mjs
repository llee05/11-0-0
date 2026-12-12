// GitHub CI only. Exercise all fields at desktop/mobile sizes and static subpaths.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>existsSync(p));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
const home=process.env.QA_URL||'http://localhost:4173/';
try {
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(home);
  await page.locator('#tournament-difficulty').waitFor();
  if(process.env.QA_DIFFICULTY_OFFLINE==='1'){
    await page.getByRole('button',{name:'Saves & offline'}).click();
    await page.getByRole('button',{name:'Make available offline'}).click();
    await page.waitForFunction(()=>document.querySelector('#offline-status')?.textContent.includes('available offline on this device'),{},{timeout:35000});
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await page.keyboard.press('Escape');await context.setOffline(true);await page.reload();
    await page.locator('#tournament-difficulty').waitFor();
  }
  for(const format of ['swiss','round-robin'])for(const difficulty of ['normal','master','grandmaster']){
    if(await page.locator('[data-action="confirm-reset"]').count())await page.locator('[data-action="confirm-reset"]').click();
    await page.locator('#tournament-format').selectOption(format);
    await page.locator('#tournament-difficulty').selectOption(difficulty);
    await page.waitForFunction(d=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).difficulty===d,difficulty);
    assert.equal(await page.locator('#tournament-difficulty').evaluate(el=>el===document.activeElement),true);
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:900});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.reload();await page.locator('#tournament-difficulty').waitFor();
    assert.equal(await page.locator('#tournament-difficulty').inputValue(),difficulty);
    await page.locator('[data-action="quick-sim"]').click();
    await page.getByRole('button',{name:'Copy result'}).waitFor();
    await page.waitForFunction(d=>JSON.parse(localStorage.getItem('11-0-0:career:v2')||'{}').records?.some(r=>r.difficulty===d),difficulty);
    const game=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
    await page.getByRole('button',{name:'Full standings',exact:true}).click();
    await page.locator('.team-roster-link').first().click();
    assert.equal(await page.locator('.field-roster > div').count(),5);
    await page.locator('.field-roster [data-action="archive-country"]').first().click();
    assert.equal(await page.locator('.source-roster > div').count(),5);
    await page.keyboard.press('Escape');
    assert.equal(game.tournament.difficulty,difficulty);assert.equal(game.tournament.teams.length,format==='swiss'?50:12);
    await page.locator('nav [data-action="career"]').click();
    await page.locator('#career-difficulty').selectOption(difficulty);
    assert.equal(await page.locator('.career-metrics strong').first().textContent(),format==='swiss'?'1':'2');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Best runs',exact:true}).click();
    await page.locator('#history-difficulty').selectOption(difficulty);
    assert.equal(await page.locator('.run-card').count(),format==='swiss'?1:2);
    const active=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
    await page.locator('#history-difficulty').selectOption(difficulty==='normal'?'master':'normal');
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),active);
    await page.keyboard.press('Escape');
    await page.locator('[data-action="reset"]').first().click();
  }
  await page.locator('[data-action="confirm-reset"]').click();
  // Three daily streams; selecting one never changes the active game.
  await page.locator('.replay-links [data-action="daily"]').click();
  const seeds=[];
  for(const d of ['normal','master','grandmaster']){
    await page.locator('#daily-difficulty').selectOption(d);
    seeds.push(await page.locator('#dialog .daily-stamp').textContent());
  }
  assert.equal(new Set(seeds).size,3);
  await page.locator('#daily-difficulty').selectOption('master');
  await page.locator('[data-action="daily-confirm"]').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).challenge?.difficulty==='master');
  assert.equal(await page.locator('#tournament-difficulty').count(),0);
  const legacy=await page.evaluate(()=>{
    const run=JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs.find(r=>r.difficulty==='grandmaster');
    const record=JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.find(r=>r.id===run.id);
    delete run.difficulty;delete record.difficulty;
    return {history:JSON.stringify({version:1,runs:[run]}),career:JSON.stringify({version:1,records:[record]})};
  });
  assert.deepEqual(errors,[]);await context.close();
  const migration=await browser.newContext(),migrated=await migration.newPage();
  await migration.addInitScript(({history,career})=>{
    localStorage.setItem('11-0-0:best-runs:v1',history);localStorage.setItem('11-0-0:career:v1',career);
  },legacy);
  await migrated.goto(home);await migrated.locator('#tournament-difficulty').waitFor();
  await migrated.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')||'{}').records?.length===1);
  await migrated.getByRole('button',{name:'Best runs',exact:true}).click();
  await migrated.locator('#history-difficulty').selectOption('grandmaster');assert.equal(await migrated.locator('.run-card').count(),1);
  await migrated.keyboard.press('Escape');await migrated.locator('nav [data-action="career"]').click();
  await migrated.locator('#career-difficulty').selectOption('grandmaster');assert.equal(await migrated.locator('.career-metrics strong').first().textContent(),'1');
  assert.equal(await migrated.evaluate(()=>localStorage.getItem('11-0-0:best-runs:v1')),legacy.history);
  assert.equal(await migrated.evaluate(()=>localStorage.getItem('11-0-0:career:v1')),legacy.career);
  await migration.close();
  console.log(`Difficulty QA passed: ${home}; all six fields, saved selection, records, daily streams and mobile widths.`);
}finally{await browser.close();}
